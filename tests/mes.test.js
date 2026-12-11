// Testes da Fase 4: tela Mês (resumo sob o título, avisos por gravidade, barra do celular, esqueleto de carregamento).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comLancamentos, docs } = require("./dados");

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

describe("resumo do mês logo abaixo do título (U12)", () => {
  it("título, situação e explicação vêm nessa ordem, antes dos avisos", () =>
    comPagina({ docs: comLancamentos(), rota: "#/mes" }, async ({ page }) => {
      const y = (sel) => page.locator(sel).evaluate((e) => e.getBoundingClientRect().top);
      const [titulo, situacao, explicacao, avisos] = [await y("#title"), await y("#mstat"), await y("#subt"), await y("#malerts")];
      assert.ok(titulo < situacao && situacao < explicacao && explicacao < avisos, `ordem errada: ${[titulo, situacao, explicacao, avisos]}`);
      assert.match(await page.locator("#mstat").innerText(), /Incompleto/);
    }));
});

describe("avisos por gravidade (U11)", () => {
  it("o grave aparece inteiro e o resto vira 'Mais N avisos'", () =>
    comPagina({ docs: comLancamentos(), rota: "#/mes" }, async ({ page }) => {
      const visiveis = page.locator("#malerts > .al");
      assert.equal(await visiveis.count(), 1);
      assert.ok(await visiveis.first().evaluate((e) => e.classList.contains("hi")), "o aviso à vista deveria ser o grave");
      const mais = page.locator("#malerts details.maisav");
      assert.equal(await mais.count(), 1);
      assert.match(await mais.locator("summary").innerText(), /^Mais \d+ avisos$/);
      assert.equal(await mais.locator(".al").count(), 5);
      assert.equal(await mais.evaluate((e) => e.open), false, "a lista começa fechada");
      assert.equal(await mais.locator("summary").evaluate((e) => e.getBoundingClientRect().height >= 44), true, "alvo de toque abaixo de 44px");
      await mais.locator("summary").click();
      assert.equal(await mais.locator(".al").first().isVisible(), true);
    }));

  it("um aviso que leva a outra parte da tela continua funcionando dentro da lista", () =>
    comPagina({ docs: comLancamentos(), rota: "#/mes" }, async ({ page }) => {
      await page.locator("#malerts details.maisav summary").click();
      await page.locator("#malerts details.maisav a.al", { hasText: "Juros e IOF" }).click();
      assert.equal(await page.locator("#bancos-santander").isVisible(), true);
    }));

  it("sem nada grave, só o primeiro aviso fica à vista", () => {
    // Novembro sem cheque especial, mas com juros pagos e dinheiro tirado da reserva: dois avisos de atenção.
    const semGrave = { ...docs, "meses/2026-11": { ...docs["meses/2026-11"], saldoSantander: 300, santander: 900, interCartao: 300, resgate: 500 } };
    return comPagina({ docs: semGrave, rota: "#/mes" }, async ({ page }) => {
      await page.click("#prev");
      assert.match(await page.locator("#mlabel").innerText(), /Novembro/);
      assert.equal(await page.locator("#malerts > .al.hi").count(), 0);
      assert.equal(await page.locator("#malerts > .al").count(), 1);
      assert.equal(await page.locator("#malerts > .al.md").count(), 1);
      assert.equal(await page.locator("#malerts .maisav summary").innerText(), "Mais 1 aviso");
    });
  });

  it("sem aviso extra, não aparece a lista 'Mais'", () => {
    const tranquilo = { ...docs, "meses/2026-11": { ...docs["meses/2026-11"], saldoSantander: 300, santander: 900, interCartao: 300, juros: 0 } };
    return comPagina({ docs: tranquilo, rota: "#/mes" }, async ({ page }) => {
      await page.click("#prev");
      assert.equal(await page.locator("#malerts > .al.ok").count(), 1);
      assert.equal(await page.locator("#malerts .maisav").count(), 0);
    });
  });
});

describe("barra do mês no celular (U13)", () => {
  for (const largura of [360, 390, 430]) {
    it(`seletor e "Fechar o mês" na mesma linha em ${largura}px, sem rolagem lateral`, () =>
      comPagina({ docs: comLancamentos(), rota: "#/mes", largura }, async ({ page }) => {
        const [mon, botao] = await Promise.all(["#top .mon", "#goclose"].map((s) => page.locator(s).evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, right: r.right }; })));
        assert.ok(botao.top < mon.bottom && mon.top < botao.bottom, "o botão caiu para outra linha");
        assert.ok(botao.right <= largura, "o botão passou da largura da tela");
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "rolagem lateral");
      }));
  }
  it("o chip de situação não fica mais na barra", () =>
    comPagina({ docs: comLancamentos(), rota: "#/mes" }, async ({ page }) => {
      assert.equal(await page.locator("#top #mstat").count(), 0);
    }));
});

describe("esqueleto de carregamento (U18)", () => {
  it("some quando os dados chegam", () =>
    comPagina({ docs, rota: "#/mes" }, async ({ page }) => {
      assert.equal(await page.evaluate(() => document.body.classList.contains("carregando")), false);
    }));

  it("aparece no lugar dos blocos vazios enquanto carrega", () =>
    comPagina({ docs, rota: "#/mes" }, async ({ page }) => {
      // volta ao estado de antes dos dados: classe ligada e blocos vazios
      await page.evaluate(() => { document.body.classList.add("carregando"); document.getElementById("banklist").innerHTML = ""; });
      const altura = await page.locator("#banklist").evaluate((e) => getComputedStyle(e, "::before").minHeight);
      assert.equal(altura, "88px");
      const anim = await page.locator("#banklist").evaluate((e) => getComputedStyle(e, "::before").animationName);
      assert.equal(anim, "brilho");
    }));

  it("respeita quem pede menos movimento", () =>
    comPagina({ docs, rota: "#/mes" }, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => { document.body.classList.add("carregando"); document.getElementById("banklist").innerHTML = ""; });
      const anim = await page.locator("#banklist").evaluate((e) => getComputedStyle(e, "::before").animationName);
      assert.equal(anim, "none");
    }));
});
