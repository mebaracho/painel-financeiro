// Testes da Fase 1: problemas que "quebravam" o painel, principalmente no celular.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina, telasVisiveis } = require("./helpers");
const { docs } = require("./dados");

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

async function comPagina(opcoes, teste) {
  const ctx = await abrirPagina(navegador, url, opcoes);
  try {
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}

const LARGURAS_CELULAR = [390, 320];

for (const largura of LARGURAS_CELULAR) {
  describe(`celular de ${largura}px`, () => {
    const abrir = (teste, rota = "") => comPagina({ docs, largura, altura: 800, rota }, teste);

    it("mostra o status dos dados e o botão Sair, ao alcance do toque", () =>
      abrir(async ({ page }) => {
        for (const rota of ["#/inicio", "#/mes", "#/fechar"]) {
          await page.evaluate((r) => (location.hash = r), rota);
          assert.equal(await page.isVisible("#sync"), true, `status invisível em ${rota}`);
          assert.equal(await page.isVisible("#logout"), true, `Sair invisível em ${rota}`);
          const caixa = await page.locator("#logout").boundingBox();
          assert.ok(caixa.height >= 32 && caixa.width >= 44, `Sair pequeno demais: ${JSON.stringify(caixa)}`);
        }
      }));

    it("marca a tela atual no menu e mantém o menu (preso embaixo) visível ao rolar", () =>
      abrir(async ({ page }) => {
        const atual = page.locator('.navegacao--barra a[aria-current="page"]');
        assert.equal(await atual.count(), 1);
        assert.match(await atual.textContent(), /Início/);
        const fundo = (el) => el.evaluate((e) => getComputedStyle(e).backgroundColor);
        const outro = page.locator('.navegacao--barra a:not([aria-current])').first();
        assert.notEqual(await fundo(atual), await fundo(outro), "a tela atual precisa ter outro fundo");
        await page.evaluate(() => scrollTo(0, 1500));
        const caixa = await page.locator(".navegacao--barra").evaluate((e) => e.getBoundingClientRect().toJSON());
        assert.ok(caixa.top >= 0 && caixa.bottom <= 800, `o menu saiu da tela (${JSON.stringify(caixa)})`);
      }));

    it("abre todos os balões do ? dentro da tela", () =>
      abrir(async ({ page }) => {
        for (const rota of ["#/inicio", "#/mes", "#/ano"]) {
          await page.evaluate((r) => (location.hash = r), rota);
          const balao = "[data-view]:not([hidden]) :is(details.help, details.ajuda):not([hidden] *)"; // cartões escondidos (ex.: A receber sem conta) ficam de fora
          const total = await page.locator(balao).count();
          assert.ok(total > 0);
          for (let i = 0; i < total; i++) {
            const d = page.locator(balao).nth(i);
            await d.locator("summary").scrollIntoViewIfNeeded();
            await d.locator("summary").click();
            // O balão é posicionado um instante depois de abrir; espera ficar pronto e confere.
            await d.locator(":is(.hp, .ajuda__balao).pronto").waitFor({ timeout: 2000 });
            const c = await d.locator(".hp, .ajuda__balao").boundingBox();
            assert.ok(c.x >= 0 && c.x + c.width <= largura, `balão ${i} de ${rota} fora da tela: ${JSON.stringify(c)}`);
            await page.keyboard.press("Escape"); // quem lê fecha um balão antes de abrir o próximo
          }
        }
      }));

    it("alvos de toque do ? e do menu têm pelo menos 44px", () =>
      abrir(async ({ page }) => {
        const medir = async (sel) => (await page.locator(sel).first().boundingBox());
        const q = await medir("[data-view]:not([hidden]) :is(details.help, details.ajuda) summary");
        assert.ok(q.width >= 44 && q.height >= 44, `? com ${q.width}x${q.height}`);
        for (const a of await page.locator(".navegacao--barra a").all()) {
          assert.ok((await a.boundingBox()).height >= 44, "link do menu baixo demais");
        }
      }));
  });
}

describe("balões do ? (qualquer tela)", () => {
  it("fecham com Esc e ao clicar fora, e só um fica aberto", () =>
    comPagina({ docs, largura: 1280, rota: "#/ano" }, async ({ page }) => {
      const resumos = page.locator("[data-view]:not([hidden]) :is(details.help, details.ajuda) summary");
      assert.ok((await resumos.count()) >= 2);
      await resumos.nth(0).click();
      await resumos.nth(1).click();
      assert.equal(await page.locator(":is(details.help, details.ajuda)[open]").count(), 1, "dois abertos ao mesmo tempo");
      await page.keyboard.press("Escape");
      assert.equal(await page.locator(":is(details.help, details.ajuda)[open]").count(), 0, "Esc não fechou");
      await resumos.nth(0).click();
      await page.mouse.click(5, 5);
      assert.equal(await page.locator(":is(details.help, details.ajuda)[open]").count(), 0, "clique fora não fechou");
    }));
});

describe("valores negativos", () => {
  it("o sinal de menos nunca fica sozinho no fim de uma linha", () =>
    comPagina({ docs, largura: 320, rota: "#/mes" }, async ({ page }) => {
      const separados = await page.evaluate(() => {
        const achados = [];
        const w = document.createTreeWalker(document.querySelector("[data-view]:not([hidden])"), NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode()); ) {
          for (let i = 0; i < n.data.length; i++) {
            if (n.data[i] !== "−") continue;
            const r = document.createRange();
            r.setStart(n, i);
            r.setEnd(n, Math.min(n.data.length, i + 4));
            const linhas = new Set([...r.getClientRects()].map((q) => Math.round(q.top)));
            if (linhas.size > 1) achados.push(n.data.slice(Math.max(0, i - 20), i + 12));
          }
        }
        return achados;
      });
      assert.deepEqual(separados, []);
    }));

  it("usa o sinal de menos de verdade, preso ao número", () =>
    comPagina({ docs, rota: "#/mes" }, async ({ page }) => {
      const texto = await page.evaluate(() => document.body.innerText);
      assert.ok(!/-R\$/.test(texto), "ainda há hífen colado em R$");
    }));
});

describe("títulos honestos", () => {
  it("o Ano diz o período somado e que o último mês está em andamento", () =>
    comPagina({ docs, rota: "#/ano" }, async ({ page }) => {
      const periodo = await page.textContent("#aperiodo");
      assert.match(periodo, /^Março a dezembro de 2026/);
      assert.match(periodo, /dezembro em andamento/);
    }));

  it("dá para saber quando faltam meses no meio do período", () => {
    const { mesesSemMarco } = require("./dados");
    return comPagina({ docs: mesesSemMarco(["meses/2026-05"]), largura: 1280, rota: "#/ano" }, async ({ page }) => {
      assert.match(await page.textContent("#aperiodo"), /sem números de maio/i);
    });
  });
});

describe("acessibilidade ao trocar de tela", () => {
  it("o título da aba muda e o foco vai para o título da nova tela", () =>
    comPagina({ docs, largura: 1280 }, async ({ page }) => {
      const abaGeral = await page.title();
      await page.click('.navegacao--lateral a[href="#/mes"]');
      await page.waitForFunction(() => document.querySelector('[data-view="mes"]').offsetParent);
      assert.notEqual(await page.title(), abaGeral);
      assert.match(await page.title(), /Mês/);
      const foco = await page.evaluate(() => document.activeElement.tagName + "#" + document.activeElement.id);
      assert.equal(foco, "H1#title");
      await page.evaluate(() => (location.hash = "#/fechar"));
      await page.waitForFunction(() => document.querySelector('[data-view="fechar"]').offsetParent);
      assert.match(await page.title(), /^Fechar o mês · /);
      assert.match(await page.evaluate(() => document.activeElement.tagName), /^H[12]$/);
    }));

  it("não rouba o foco quando a página abre", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
    }));

  it("os menus têm nomes diferentes e as mensagens são anunciadas", () =>
    comPagina({ docs }, async ({ page }) => {
      const nomes = await page.$$eval("nav", (n) => n.map((x) => x.getAttribute("aria-label")));
      assert.equal(new Set(nomes).size, nomes.length, `nomes repetidos: ${nomes}`);
      const semAviso = await page.$$eval(".msg", (m) => m.filter((x) => x.getAttribute("role") !== "status" && x.getAttribute("role") !== "alert").map((x) => x.id));
      assert.deepEqual(semAviso, []);
      assert.equal(await page.getAttribute("#sync", "role"), "status");
    }));
});
