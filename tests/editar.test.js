// Editar lançamento (decidido pela Madu): o lápis ao lado da lixeira abre o painel do Registrar gasto, numa
// tela só e já preenchido. O que veio do extrato ou da fatura só muda o nome e a categoria; valor, dia e banco
// são do comprovante. Tudo é inventado (tests/dados.js). Hoje é 11 de dezembro de 2026.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comLancamentos } = require("./dados");

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

const DO_EXTRATO = {
  data: "2026-12-07",
  desc: "LOJA EXEMPLO",
  cat: "",
  meio: "Cartão Inter",
  valor: 45.5,
  origem: "arquivo",
  fitid: "x1",
  registradoEm: "2026-12-08T10:00:00.000Z",
};
const dados = () => ({ ...comLancamentos(), "lancamentos/e1": DO_EXTRATO });
async function comPagina(teste) {
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", docs: dados() });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const limpa = (t) => t.replace(/\s+/g, " ").trim();
const texto = (page, sel) => page.locator(sel).first().innerText().then(limpa);
async function ate(cond) {
  for (let i = 0; i < 60 && !(await cond()); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}
const abrir = async (page, id) => {
  const b = page.locator(`#mlanc [data-editar-lanc="${id}"]`);
  if (!(await b.isVisible())) await page.click("#mlanc .mes__mais summary");
  await b.click();
};

describe("Editar lançamento", () => {
  it("cada lançamento tem o lápis, com o nome escrito para leitor de tela", () =>
    comPagina(async ({ page }) => {
      const b = page.locator('#mlanc [data-editar-lanc="a2"]');
      assert.equal(await b.getAttribute("aria-label"), "Editar lançamento Corrida de carro");
    }));

  it("o lápis abre o painel preenchido, com o foco no nome", () =>
    comPagina(async ({ page }) => {
      await abrir(page, "a2");
      assert.equal(await texto(page, "#registrar-t"), "Editar lançamento");
      assert.equal(await page.inputValue("#g-desc"), "Corrida de carro");
      assert.equal(await page.inputValue("#g-cat"), "Mobilidade");
      assert.equal(await page.inputValue("#g-valor"), "30,00");
      assert.equal(await page.inputValue("#g-data"), "2026-12-04");
      assert.equal(await page.isChecked('#registrar input[name=g-banco][value="inter"]'), true);
      assert.equal(await page.evaluate(() => document.activeElement.id), "g-desc");
    }));

  it("salvar grava só o que mudou e mantém o resto do lançamento; dá para desfazer", () =>
    comPagina(async ({ page, valoresGravados }) => {
      await abrir(page, "a2");
      await page.fill("#g-desc", "Corrida até o trabalho");
      await page.fill("#g-valor", "32,40");
      await page.click("#registrar [type=submit]");
      assert.ok(await ate(() => valoresGravados["lancamentos/a2"]?.desc === "Corrida até o trabalho"));
      const g = valoresGravados["lancamentos/a2"];
      assert.equal(g.valor, 32.4);
      assert.equal(g.meio, "Cartão Inter");
      assert.equal(g.cat, "Mobilidade");
      assert.equal(g.data, "2026-12-04");
      assert.ok(g.editadoEm);
      assert.ok(await ate(async () => !(await page.isVisible("#registrar"))));
      assert.match(await texto(page, "#regmsg"), /Lançamento salvo/);
      await page.click("#regmsg [data-reg-desfazer]");
      assert.ok(await ate(() => valoresGravados["lancamentos/a2"]?.desc === "Corrida de carro"));
      assert.equal(valoresGravados["lancamentos/a2"].valor, 30);
    }));

  it("trocar o banco e a forma muda o meio", () =>
    comPagina(async ({ page, valoresGravados }) => {
      await abrir(page, "a2");
      await page.click('#registrar label.opcao:has-text("Santander")');
      await page.click('#registrar [data-reg-campo="forma"][data-valor="conta"]');
      await page.click("#registrar [type=submit]");
      assert.ok(await ate(() => valoresGravados["lancamentos/a2"]?.meio === "Conta Santander"));
    }));

  it("valor vazio mostra o erro no campo e não grava", () =>
    comPagina(async ({ page, valoresGravados }) => {
      await abrir(page, "a2");
      await page.fill("#g-valor", "");
      await page.click("#registrar [type=submit]");
      assert.match(await texto(page, "#g-valor-erro"), /Escreva quanto foi/);
      assert.equal(await page.getAttribute("#g-valor", "aria-invalid"), "true");
      assert.equal(valoresGravados["lancamentos/a2"], undefined);
    }));

  it("do extrato: só nome e categoria mudam; valor, dia e banco ficam travados, com o porquê", () =>
    comPagina(async ({ page, valoresGravados }) => {
      await abrir(page, "e1");
      assert.equal(await page.locator("#g-valor").count(), 0);
      assert.equal(await page.locator("#g-data").count(), 0);
      assert.equal(await page.locator("#registrar input[name=g-banco]").count(), 0);
      assert.match(await texto(page, "#registrar"), /Valor, dia e banco vêm da fatura do Inter e não mudam aqui/);
      assert.match(await texto(page, "#registrar .reg__resumo"), /R\$\s?45,50/);
      await page.fill("#g-desc", "Loja do bairro");
      await page.selectOption("#g-cat", "Mobilidade");
      await page.click("#registrar [type=submit]");
      assert.ok(await ate(() => valoresGravados["lancamentos/e1"]?.desc === "Loja do bairro"));
      const g = valoresGravados["lancamentos/e1"];
      assert.equal(g.cat, "Mobilidade");
      assert.equal(g.valor, 45.5);
      assert.equal(g.fitid, "x1");
      assert.equal(g.origem, "arquivo");
      assert.equal(g.registradoEm, DO_EXTRATO.registradoEm);
    }));

  it("sem mudança, Salvar só fecha o painel, sem gravar", () =>
    comPagina(async ({ page, valoresGravados }) => {
      await abrir(page, "a2");
      await page.click("#registrar [type=submit]");
      assert.equal(await page.isVisible("#registrar"), false);
      assert.equal(valoresGravados["lancamentos/a2"], undefined);
    }));

  it("Cancelar e Esc fecham sem gravar, e o foco volta para o lápis", () =>
    comPagina(async ({ page, valoresGravados }) => {
      await abrir(page, "a2");
      await page.fill("#g-desc", "Outra coisa");
      await page.click('#registrar .painel__pe [data-reg-fechar]');
      assert.equal(await page.isVisible("#registrar"), false);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.editarLanc), "a2");
      await abrir(page, "a2");
      await page.keyboard.press("Escape");
      assert.equal(await page.isVisible("#registrar"), false);
      assert.equal(valoresGravados["lancamentos/a2"], undefined);
    }));
});
