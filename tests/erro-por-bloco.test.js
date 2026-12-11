// Fase 4 (U19): se UM bloco da tela Mês quebrar, só ele mostra o aviso; o resto continua funcionando.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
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

// Dado inventado com formato errado: "parcelas" deveria ser uma lista, e aqui é um objeto.
const comParcelasQuebradas = { ...docs, "config/compromissos": { parcelas: {}, fixos: [] } };

describe("erro por bloco", () => {
  it("um bloco quebrado mostra aviso com saída e não derruba o resto", async () => {
    const { page, erros } = await abrirPagina(navegador, url, { docs: comParcelasQuebradas, rota: "#/mes" });
    try {
      const aviso = page.locator("#malerts .erro-bloco");
      assert.equal(await aviso.count(), 1, "o bloco de avisos deveria mostrar o aviso de erro");
      assert.match(await aviso.innerText(), /Não deu para mostrar/);
      assert.equal(await aviso.getByRole("button", { name: "Tentar de novo" }).count(), 1, "falta a saída (Tentar de novo)");
      // o resto da tela segue desenhado
      assert.match(await page.locator("#title").innerText(), /\S/);
      assert.ok((await page.locator("#banklist .bk").count()) === 3, "os bancos deveriam continuar na tela");
      assert.ok((await page.locator("#metlist .row, #metlist > *").count()) > 0, "as metas deveriam continuar na tela");
      // o erro técnico vai para o console (para quem for investigar), não some em silêncio
      assert.ok(erros.some((e) => /Erro no bloco/.test(e)), "o erro deveria ser registrado no console");
      // o botão tem o tamanho mínimo de toque
      const caixa = await aviso.getByRole("button").boundingBox();
      assert.ok(caixa.height >= 44, `botão com ${caixa.height}px de altura`);
      // clicar em "Tentar de novo" redesenha sem travar a página
      await aviso.getByRole("button").click();
      assert.equal(await page.locator("#malerts .erro-bloco").count(), 1);
    } finally {
      await page.close();
    }
  });

  it("com dados normais nenhum aviso de erro aparece", async () => {
    const { page, erros } = await abrirPagina(navegador, url, { docs, rota: "#/mes" });
    try {
      assert.equal(await page.locator(".erro-bloco").count(), 0);
      assert.deepEqual(erros, []);
    } finally {
      await page.close();
    }
  });
});
