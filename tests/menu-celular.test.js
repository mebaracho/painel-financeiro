// No celular, o menu de baixo fica fixo. Rolando até o fim, o último cartão de cada tela aparece inteiro
// acima dele (nada fica escondido atrás do menu). Dados inventados (tests/dados.js).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comObjetivos } = require("./dados");

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

describe("menu de baixo no celular", () => {
  for (const rota of ["#/inicio", "#/mes", "#/ano", "#/reserva"])
    it(`em ${rota}, o fim da tela fica acima do menu`, async () => {
      const { page, erros } = await abrirPagina(navegador, url, { rota, docs: comObjetivos(), largura: 390, altura: 844 });
      try {
        await page.waitForFunction(() => !document.body.classList.contains("carregando"));
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(100);
        const r = await page.evaluate(() => {
          const menu = document.querySelector(".navegacao--barra").getBoundingClientRect();
          const tela = [...document.querySelectorAll("[data-view]")].find((e) => e.offsetParent);
          const cartoes = [...tela.querySelectorAll(".cartao")].filter((e) => e.offsetParent);
          return { menu: menu.top, fim: Math.max(...cartoes.map((e) => e.getBoundingClientRect().bottom)) };
        });
        assert.ok(r.fim <= r.menu, `o último cartão termina em ${r.fim}px e o menu começa em ${r.menu}px`);
        assert.deepEqual(erros, []);
      } finally {
        await page.close();
      }
    });
});
