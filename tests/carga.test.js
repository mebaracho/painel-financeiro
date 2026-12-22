// Ao abrir, o painel lê a tabela docs uma vez só. Voltar para a janela logo depois não lê de novo;
// depois de um minuto, lê (para ver o que mudou em outro aparelho) e desenha a tela uma vez.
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
const leituras = (r) => r.filter((u) => u.includes("/rest/v1/docs")).length;
const foco = (page) => page.evaluate(() => (dispatchEvent(new Event("blur")), dispatchEvent(new Event("focus"))));

describe("leituras da tabela docs", () => {
  it("uma leitura ao abrir; voltar para a janela logo depois não lê de novo", async () => {
    const { page, requisicoes, erros } = await abrirPagina(navegador, url, { rota: "#/inicio", docs: comObjetivos() });
    try {
      await page.waitForFunction(() => !document.body.classList.contains("carregando"));
      await foco(page);
      await foco(page);
      await page.waitForTimeout(300);
      assert.equal(leituras(requisicoes), 1);
      assert.deepEqual(erros, []);
    } finally {
      await page.close();
    }
  });

  it("depois de um minuto, voltar para a janela lê de novo e desenha a tela uma vez", async () => {
    const { page, requisicoes, erros } = await abrirPagina(navegador, url, { rota: "#/inicio", docs: comObjetivos() });
    try {
      await page.waitForFunction(() => !document.body.classList.contains("carregando"));
      await page.evaluate(() => {
        window.__desenhos = 0;
        new MutationObserver((l) => (window.__desenhos += l.length)).observe(document.getElementById("imes"), { childList: true });
      });
      await page.clock.setFixedTime(new Date("2026-12-11T12:05:00"));
      await foco(page);
      await page.waitForFunction(() => window.__desenhos > 0);
      await page.waitForTimeout(300);
      assert.equal(leituras(requisicoes), 2);
      assert.equal(await page.evaluate(() => window.__desenhos), 1);
      assert.deepEqual(erros, []);
    } finally {
      await page.close();
    }
  });
});
