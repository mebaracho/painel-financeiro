// Acessibilidade além do contraste e dos tamanhos (esses ficam em visual.test.js): teclado no celular, o que o
// leitor de tela ouve e tabelas que rolam. Dados inventados, Supabase de mentira.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { docs, comLancamentos, comObjetivos, comRevisao } = require("./dados");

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
  const ctx = await abrirPagina(navegador, url, { docs, ...opcoes });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}

const TELAS = [
  ["#/inicio", docs],
  ["#/mes", comLancamentos()],
  ["#/ano", docs],
  ["#/reserva", comObjetivos()],
  ["#/revisao", comRevisao()],
  ["#/fechar", docs],
];

describe("teclado no celular", () => {
  for (const [rota, dados] of TELAS)
    it(`${rota}: o Tab nunca para num controle escondido atrás do menu de baixo`, () =>
      comPagina({ rota, docs: dados, largura: 390, altura: 800 }, async ({ page }) => {
        const escondidos = [];
        let primeiro = null;
        for (let i = 0; i < 150; i++) {
          await page.keyboard.press("Tab");
          const s = await page.evaluate(() => {
            const a = document.activeElement;
            if (!a || a === document.body) return null;
            const r = a.getBoundingClientRect();
            const menu = document.querySelector(".navegacao--barra").getBoundingClientRect();
            const nome = (a.getAttribute("aria-label") || a.textContent || a.id).replace(/\s+/g, " ").trim().slice(0, 40);
            // Escondido = o controle está fora do menu e o meio dele fica embaixo do menu.
            const meio = r.top + r.height / 2;
            const atras = !a.closest(".navegacao--barra") && meio > menu.top && meio < menu.bottom;
            return { chave: a.tagName + "|" + a.id + "|" + nome, nome, atras };
          });
          if (!s) continue;
          if (s.chave === primeiro) break; // deu a volta na tela
          primeiro = primeiro || s.chave;
          if (s.atras) escondidos.push(s.nome);
        }
        assert.deepEqual(escondidos, []);
      }));
});

describe("o que o leitor de tela ouve", () => {
  for (const [rota, dados] of TELAS)
    it(`${rota}: aria-expanded é sempre "true" ou "false"`, () =>
      comPagina({ rota, docs: dados }, async ({ page }) => {
        const errados = await page.evaluate(() =>
          [...document.querySelectorAll("[aria-expanded]")]
            .filter((e) => !["true", "false"].includes(e.getAttribute("aria-expanded")))
            .map((e) => e.outerHTML.slice(0, 80)),
        );
        assert.deepEqual(errados, []);
      }));

  it("o lápis de Mudar diz que está aberto quando o combinado está sendo mudado", () =>
    comPagina({ rota: "#/mes" }, async ({ page }) => {
      const lapis = page.locator('button[data-editar="cartao:Santander"]');
      assert.equal(await lapis.getAttribute("aria-expanded"), "false");
      await lapis.click();
      assert.equal(await page.locator('button[data-editar="cartao:Santander"]').getAttribute("aria-expanded"), "true");
    }));

  it('o asterisco do valor previsto é lido como "previsto"', () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      const valor = page.locator("#imes .valor--previsto").first();
      assert.match(await valor.ariaSnapshot(), /R\$\s*490,00, previsto/);
    }));

  it("os números da escala do Panorama ficam só para quem vê", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      const linhas = page.locator("#ipano .pares__linha");
      assert.ok((await linhas.count()) > 1);
      assert.equal(await page.locator('#ipano .pares__linha:not([aria-hidden="true"])').count(), 0);
      assert.doesNotMatch(await page.locator("#ipano .pares").ariaSnapshot(), /\d mil/);
    }));

  it("os painéis são diálogos, não blocos laterais", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      const tags = await page.evaluate(() => ["registrar", "arquivos"].map((id) => document.getElementById(id).tagName));
      assert.deepEqual(tags, ["DIV", "DIV"]);
    }));
});

describe("tabela que rola para o lado", () => {
  it("toda área que rola tem foco, papel de região e nome", () =>
    comPagina({ rota: "#/reserva", docs: comObjetivos() }, async ({ page }) => {
      const areas = await page.evaluate(() =>
        [...document.querySelectorAll(".tabela-rolagem")].map((e) => [e.getAttribute("tabindex"), e.getAttribute("role"), !!e.getAttribute("aria-label")]),
      );
      assert.ok(areas.length >= 2, "esperava a tabela de Extratos e faturas e a da Reserva");
      for (const a of areas) assert.deepEqual(a, ["0", "region", true]);
    }));

  it("com o painel aberto no computador, as setas rolam a tabela de Extratos e faturas", () =>
    comPagina({ rota: "#/mes", largura: 1280 }, async ({ page }) => {
      await page.click(".mes__acoes [data-arquivos]");
      await page.waitForSelector("#arquivos:not([hidden])");
      const area = page.locator("#extratos .tabela-rolagem");
      const larguras = await area.evaluate((e) => [e.scrollWidth, e.clientWidth]);
      assert.ok(larguras[0] > larguras[1], "a tabela deveria estar rolando para o lado");
      await area.focus();
      for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
      // A rolagem pelas setas é animada: espera ela andar.
      const rolou = await page
        .waitForFunction(() => document.querySelector("#extratos .tabela-rolagem").scrollLeft > 0, null, { timeout: 3000 })
        .then(() => true, () => false);
      assert.ok(rolou, "as setas não rolaram a tabela");
      // O Chrome já deixa rolar sozinho; o Safari precisa do tabindex. E o leitor de tela diz o que é a área.
      assert.match(await area.ariaSnapshot(), /region "Extratos e faturas de cada banco"/);
    }));
});
