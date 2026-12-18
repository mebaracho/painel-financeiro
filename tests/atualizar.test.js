// Testes da Fase 5: tela Atualizar dados (formulário em grupos com rascunho, importação com resumo e desfazer).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { docs, comLancamentos } = require("./dados");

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
const arquivoTemporario = (conteudo) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "painel-teste-"));
  const arq = path.join(dir, "backup.json");
  fs.writeFileSync(arq, JSON.stringify(conteudo));
  return arq;
};
// Backup inventado: 2 registros que já existem (março e a renda base) e 2 novos (um mês e um lançamento).
const backupMisto = () => ({
  app: "painel-financeiro", versao: 1, exportado: "2026-12-11",
  docs: {
    "meses/2026-03": docs["meses/2026-03"],
    "config/renda": docs["config/renda"],
    "meses/2027-05": { santander: 100 },
    "lancamentos/novo1": { data: "2027-05-02", desc: "Teste", cat: "Mobilidade", meio: "Caju", valor: 10 },
  },
});

describe("importação com resumo e desfazer (U23)", () => {
  it("mostra o resumo na tela, sem gravar nada e sem usar a janelinha do navegador", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      await page.setInputFiles("#bimp", arquivoTemporario(backupMisto()));
      const resumo = page.locator("#bresumo");
      await resumo.waitFor({ state: "visible" });
      const texto = await resumo.innerText();
      assert.match(texto, /4 registros/);
      assert.match(texto, /Nada foi gravado ainda/);
      assert.match(texto, /Novos:.*2 registros.*maio 2027.*1 lançamento/s);
      assert.match(texto, /substituídos.*2 registros.*março 2026.*renda base/s);
      assert.ok(!/R\$|\d+,\d\d/.test(texto), "o resumo não deve mostrar valores");
      assert.deepEqual(gravados, [], "nada pode ser gravado antes do ok");
      assert.equal(await page.evaluate(() => window.__confirms), 0, "não deve usar confirm()");
      assert.equal(await page.evaluate(() => document.activeElement.id), "bres-t", "o foco deve ir para o resumo");
    }));

  it("cancelar não grava nada", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      await page.setInputFiles("#bimp", arquivoTemporario(backupMisto()));
      await page.click("#bcancela");
      assert.equal(await page.locator("#bresumo").isHidden(), true);
      assert.match(await page.textContent("#bmsg"), /cancelada.*Nada foi alterado/);
      assert.deepEqual(gravados, []);
    }));

  it("importar grava tudo e desfazer devolve o que existia e apaga o que era novo", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados, apagados }) => {
      await page.setInputFiles("#bimp", arquivoTemporario(backupMisto()));
      await page.click("#bok");
      await page.waitForFunction(() => /Importados 4 registros/.test(document.getElementById("bmsg").textContent));
      assert.deepEqual(gravados.slice().sort(), ["config/renda", "lancamentos/novo1", "meses/2026-03", "meses/2027-05"]);
      await page.getByRole("button", { name: "Desfazer" }).click();
      await page.waitForFunction(() => /Importação desfeita/.test(document.getElementById("bmsg").textContent));
      assert.deepEqual(apagados.slice().sort(), ["lancamentos/novo1", "meses/2027-05"], "só o que era novo é apagado");
      assert.equal(gravados.filter((k) => k === "meses/2026-03").length, 2, "o registro antigo foi regravado");
    }));
});

describe("formulário Fechar o mês em grupos (U22)", () => {
  it("cada grupo mostra quantos campos já têm valor", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page }) => {
      const grupo = page.locator('fieldset[data-grupo="Inter"]');
      assert.match(await grupo.locator(".cont").innerText(), /^2 de 3 preenchidos$/);
      await grupo.locator("input").nth(2).fill("10");
      assert.match(await grupo.locator(".cont").innerText(), /^3 de 3 preenchidos$/);
    }));

  it("o que foi digitado não se perde quando a tela é redesenhada", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page }) => {
      await page.fill("#f_reembolso", "123");
      assert.match(await page.textContent("#fstatus"), /não foram salvas/);
      await page.evaluate(() => dispatchEvent(new Event("focus"))); // voltar para a aba recarrega os dados
      await page.waitForTimeout(400);
      assert.equal(await page.inputValue("#f_reembolso"), "123");
      // trocar de mês e voltar também mantém
      await page.click('#v-atualizar [data-passo="-1"]');
      assert.equal(await page.inputValue("#f_reembolso"), "");
      await page.click('#v-atualizar [data-passo="1"]');
      assert.equal(await page.inputValue("#f_reembolso"), "123");
    }));

  it("não tira o cursor do campo em que a pessoa está digitando", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page }) => {
      await page.click("#f_reembolso");
      await page.keyboard.type("45");
      await page.evaluate(() => dispatchEvent(new Event("focus")));
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => document.activeElement.id), "f_reembolso");
      await page.keyboard.type("6");
      assert.equal(await page.inputValue("#f_reembolso"), "456");
    }));

  it("descartar volta ao que está salvo", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page }) => {
      await page.fill("#f_reembolso", "99");
      await page.click("#fdescartar");
      assert.equal(await page.inputValue("#f_reembolso"), "");
      assert.equal(await page.locator("#fdescartar").isHidden(), true);
    }));

  it("valor inválido marca o campo e diz o que fazer; salvar limpa o aviso de rascunho", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      await page.fill("#f_reembolso", "abc");
      await page.click("#fsave");
      assert.equal(await page.getAttribute("#f_reembolso", "aria-invalid"), "true");
      assert.match(await page.textContent("#fmsg"), /não parece um valor.*1234,56/);
      assert.equal(await page.evaluate(() => document.activeElement.id), "f_reembolso");
      assert.deepEqual(gravados, []);
      await page.fill("#f_reembolso", "50");
      assert.equal(await page.getAttribute("#f_reembolso", "aria-invalid"), null, "digitar tira o aviso do campo");
      await page.click("#fsave");
      await page.waitForFunction(() => /salvo/.test(document.getElementById("fmsg").textContent));
      assert.deepEqual(gravados, ["meses/2026-12"]);
      assert.equal(await page.textContent("#fstatus"), "");
    }));

  it("a nota explica que em branco vira 'sem extrato', nunca zero", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page }) => {
      assert.match(await page.locator("#fechar .note").first().innerText(), /em branco.*sem extrato.*nunca zero/s);
    }));

  it("no celular os campos ficam em duas colunas e sem rolagem lateral", () =>
    comPagina({ docs, rota: "#/atualizar", largura: 390 }, async ({ page }) => {
      const topos = await page.locator('fieldset[data-grupo="Santander"] .fields label').evaluateAll((l) => l.slice(0, 2).map((e) => Math.round(e.getBoundingClientRect().top)));
      assert.equal(topos[0], topos[1], "os dois primeiros campos deveriam estar lado a lado");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }));
});

describe("lançamentos com nomes visíveis", () => {
  it("cada campo tem rótulo e o botão de apagar diz qual lançamento", () =>
    comPagina({ docs: comLancamentos(), rota: "#/atualizar" }, async ({ page }) => {
      for (const nome of ["Data", "Descrição", "Categoria", "Meio", "Valor (R$)"]) {
        assert.equal(await page.locator("#addf label", { hasText: nome }).first().isVisible(), true, `falta o rótulo "${nome}"`);
      }
      assert.equal(await page.getByRole("button", { name: "Apagar lançamento Mercado" }).count(), 1);
    }));
});

describe("renda base só como sugestão (Fase 6)", () => {
  // Dezembro sem salário e sem bolsa lançados: a renda base (do banco) existe, mas não é comprovante.
  const { salario, bolsa, ...semRenda } = docs["meses/2026-12"];
  const dezSemRenda = { ...docs, "meses/2026-12": semRenda };

  it("salário e bolsa vêm em branco, com a renda base oferecida para usar", () =>
    comPagina({ docs: dezSemRenda, rota: "#/atualizar" }, async ({ page }) => {
      assert.equal(await page.inputValue("#f_salario"), "");
      assert.equal(await page.inputValue("#f_bolsa"), "");
      const botao = page.getByRole("button", { name: /Renda base: R\$\s*2\.000,00 · usar/ });
      assert.equal(await botao.count(), 1);
      assert.equal((await botao.boundingBox()).height >= 44, true, "alvo de toque abaixo de 44px");
    }));

  it("clicar em 'usar' preenche o campo e conta como alteração não salva", () =>
    comPagina({ docs: dezSemRenda, rota: "#/atualizar" }, async ({ page }) => {
      await page.getByRole("button", { name: /Renda base: R\$\s*2\.000,00 · usar/ }).click();
      assert.equal(await page.inputValue("#f_salario"), "2000");
      assert.match(await page.textContent("#fstatus"), /não foram salvas/);
      assert.match(await page.locator('fieldset[data-grupo="Entradas"] .cont').innerText(), /^2 de 4/); // "Outras" já tinha valor; o salário entra agora
    }));

  it("salvar sem usar a sugestão NÃO grava salário nem bolsa", () =>
    comPagina({ docs: dezSemRenda, rota: "#/atualizar" }, async ({ page, valoresGravados }) => {
      await page.click("#fsave");
      await page.waitForFunction(() => /salvo/.test(document.getElementById("fmsg").textContent));
      const gravado = valoresGravados["meses/2026-12"];
      assert.ok(gravado, "o mês deveria ter sido gravado");
      assert.ok(!("salario" in gravado) && !("bolsa" in gravado), "previsão não pode virar comprovante");
    }));

  it("mês que já tem salário e bolsa não mostra sugestão", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page }) => {
      assert.equal(await page.inputValue("#f_salario"), "2000");
      assert.equal(await page.locator(".sugestao").count(), 0);
    }));
});
