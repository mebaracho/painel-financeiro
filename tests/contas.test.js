// Conta de luz (fase 8b): no Atualizar dados, o PDF da conta da Enel vira um compromisso do mês do
// vencimento, com o valor exato. Ele aparece em "O que já está comprometido", desconta do Livre para gastar até o
// vencimento e, se houver uma conta fixa de luz, entra no lugar dela só naquele mês (decidido pela Madu).
// A conta também é comprovante: entra em Necessidades › Contas da casa no mês do vencimento, e o pagamento que
// chega pelo extrato não conta de novo (decidido pela Madu em 22/12).
// Tudo é inventado: os PDFs saem de tests/arquivos/gera-pdfs.py. Hoje é 11 de dezembro de 2026.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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

const CONTA = {
  chave: "luz:enel:2026-11",
  item: "Conta de luz",
  empresa: "Enel",
  ref: "2026-11",
  vence: "2026-12-15",
  valor: 187.43,
  meio: "Conta Santander",
  substitui: "",
  origem: "arquivo",
};
const LUZ_FIXA = { bolso: "Salário", item: "Conta de luz", meio: "Pix/débito", dia: 20, valor: 150, tipo: "variável" };
// Os dados de teste com mudanças nos compromissos.
const comCompromissos = (mudar = (c) => c) => {
  const d = comLancamentos();
  d["config/compromissos"] = mudar(structuredClone(d["config/compromissos"]));
  return d;
};
async function comPagina(opcoes, teste) {
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", docs: comCompromissos(), ...opcoes });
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
const conteudo = (page, sel) => page.locator(sel).first().textContent().then(limpa);
async function ate(cond) {
  for (let i = 0; i < 60 && !(await cond()); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}
const pdf = (nome) => ({ name: nome, mimeType: "application/pdf", buffer: fs.readFileSync(path.join(__dirname, "arquivos", nome)) });
async function envia(page, nome, senha) {
  await page.click(".mes__acoes [data-arquivos]");
  await page.setInputFiles("#arq-input", [pdf(nome)]);
  await ate(() => page.locator('#arquivos .selo:has-text("Lendo")').count().then((c) => c === 0));
  if (senha) {
    await page.click("[data-arq-continuar]");
    await page.fill("#arq-senha", senha);
    await page.click("[data-arq-abrir]");
    await ate(() => page.locator('#arquivos .selo:has-text("Lido")').count().then((c) => c === 1));
  }
}

describe("ler a conta de luz", () => {
  it("abre com a senha, reconhece a conta e mostra valor, vencimento e o débito automático", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "conta-de-luz.pdf", "1234");
      assert.match(await texto(page, "#arquivos .arquivo"), /Conta de luz, Enel · vence 15 de dezembro · R\$ 187,43 Lido/);
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Conta de luz da Enel/);
      assert.match(c, /Referência novembro de 2026 · conta-de-luz\.pdf/);
      assert.match(c, /Valor R\$ 187,43/);
      assert.match(c, /Vence 15 de dezembro/);
      assert.match(c, /Débito automático na conta Santander: sai sozinha no dia 15\./);
      assert.match(c, /Entra em Necessidades, em Contas da casa, em dezembro de 2026/);
      assert.doesNotMatch(c, /Extratos e faturas não mudam/, "esse aviso é só para extratos");
      assert.equal(await texto(page, "[data-arq-gravar]"), "Gravar a conta de luz");
    }));

  it("sem a linha do débito automático, pede para pagar até o vencimento", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "conta-de-luz-sem-debito.pdf");
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Referência dezembro de 2026/);
      assert.match(c, /Sem débito automático: pague até o vencimento\./);
      assert.match(c, /em janeiro de 2027/);
    }));
});

describe("gravar nos compromissos", () => {
  it("grava a conta no mês do vencimento sem mexer no resto, e o Desfazer tira", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "conta-de-luz.pdf", "1234");
      await page.click("[data-arq-continuar]");
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["config/compromissos"]);
      const C = valoresGravados["config/compromissos"];
      assert.deepEqual(C.contas, [CONTA]);
      assert.deepEqual(C.fixos, comLancamentos()["config/compromissos"].fixos, "as contas fixas continuam");
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("Tudo gravado")));
      assert.match(await texto(page, "#regmsg"), /Conta de luz de R\$ 187,43 nos compromissos de dezembro de 2026/);
      await page.click("[data-reg-desfazer]");
      await ate(() => !valoresGravados["config/compromissos"].contas);
      assert.equal(valoresGravados["config/compromissos"].contas, undefined);
    }));

  it("a mesma conta de novo não entra duas vezes", () =>
    comPagina({ docs: comCompromissos((c) => ({ ...c, contas: [CONTA] })) }, async ({ page, gravados }) => {
      await envia(page, "conta-de-luz.pdf", "1234");
      await page.click("[data-arq-continuar]");
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Esta conta já está nos compromissos\. Nada muda\./);
      assert.equal(await texto(page, "[data-arq-gravar]"), "Nada novo para gravar");
      assert.ok(await page.locator("[data-arq-gravar]").isDisabled());
      assert.deepEqual(gravados, []);
    }));

  it("com uma conta fixa de luz, diz qual vai substituir e grava isso", () =>
    comPagina({ docs: comCompromissos((c) => ({ ...c, fixos: [...c.fixos, LUZ_FIXA] })) }, async ({ page, valoresGravados }) => {
      await envia(page, "conta-de-luz.pdf", "1234");
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /substitui a conta fixa “Conta de luz” em dezembro de 2026\./);
      assert.match(c, /O valor da conta \(R\$ 187,43\) entra no lugar do valor estimado \(R\$ 150,00\) só nesse mês\./);
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["config/compromissos"]);
      assert.equal(valoresGravados["config/compromissos"].contas[0].substitui, "Conta de luz");
    }));
});

describe("a conta nos números", () => {
  const COM_FIXA = () => comCompromissos((c) => ({ ...c, fixos: [...c.fixos, LUZ_FIXA], contas: [{ ...CONTA, substitui: "Conta de luz" }] }));

  // "O que já está comprometido" começa no mês que vem: a conta de dezembro, que vence em janeiro.
  const DE_JANEIRO = () =>
    comCompromissos((c) => ({
      ...c,
      fixos: [...c.fixos, LUZ_FIXA],
      contas: [{ ...CONTA, chave: "luz:enel:2026-12", ref: "2026-12", vence: "2027-01-14", substitui: "Conta de luz" }],
    }));

  it("aparece em O que já está comprometido no mês do vencimento, no lugar da conta fixa de luz", () =>
    comPagina({ rota: "#/ano", docs: DE_JANEIRO() }, async ({ page }) => {
      const janeiro = await conteudo(page, "#acomp details.linha-detalhe >> nth=0");
      assert.match(janeiro, /^Janeiro 2027/);
      assert.match(janeiro, /1 conta que chegou/);
      assert.match(janeiro, /Conta de luz \(Enel\)Conta que chegou · vence dia 14 · débito automático, Santander, contaR\$ 187,43/);
      assert.doesNotMatch(janeiro, /valor estimado/, "em janeiro, a conta fixa de luz não conta");
      const fevereiro = await conteudo(page, "#acomp details.linha-detalhe >> nth=1");
      assert.match(fevereiro, /Conta de luzTodo mês, valor estimado · Pix\/débitoR\$ 150,00/, "nos outros meses, continua");
    }));

  it("desconta do Livre para gastar até o vencimento, sem a conta fixa de luz", () =>
    comPagina({ rota: "#/inicio", docs: COM_FIXA() }, async ({ page }) => {
      assert.match(await conteudo(page, "#imes"), /menos as contas que ainda vão sair \(R\$ 187,43\)/);
    }));

  it("paga antes do vencimento, não desconta de novo (o pagamento já está no que saiu)", () => {
    const d = COM_FIXA();
    d["lancamentos/luz-paga"] = { data: "2026-12-10", desc: "ENEL PAGAMENTO", valor: 187.43, cat: "Contas da casa", meio: "Conta Santander" };
    return comPagina({ rota: "#/inicio", docs: d }, async ({ page }) => {
      assert.match(await conteudo(page, "#imes"), /menos as contas que ainda vão sair \(R\$ 0,00\)/);
    });
  });

  it("depois do vencimento, para de descontar (o débito entra pelo extrato)", () =>
    comPagina({ rota: "#/inicio", docs: comCompromissos((c) => ({ ...c, contas: [{ ...CONTA, vence: "2026-12-10" }] })) }, async ({ page }) => {
      assert.match(await conteudo(page, "#imes"), /menos as contas que ainda vão sair \(R\$ 0,00\)/);
    }));

  // A conta é comprovante: entra em Necessidades › Contas da casa no mês do vencimento (decidido pela Madu).
  const contasDaCasaNoMes = async (page) => {
    await page.locator("#grplist details.linha-detalhe", { hasText: "Necessidades" }).first().locator("summary").click();
    return conteudo(page, "#grplist");
  };
  it("a conta da casa entra em Necessidades, em Contas da casa, no mês do vencimento", () =>
    comPagina({ rota: "#/mes", docs: comCompromissos((c) => ({ ...c, contas: [CONTA] })) }, async ({ page }) => {
      assert.match(await contasDaCasaNoMes(page), /Contas da casa\s*R\$\s?187,43/);
    }));

  it("quando o extrato traz o pagamento, a conta não conta duas vezes", () => {
    const d = comCompromissos((c) => ({ ...c, contas: [CONTA] }));
    d["lancamentos/deb-luz"] = { data: "2026-12-15", desc: "DEBITO AUT ENEL", valor: 187.43, cat: "Contas da casa", meio: "Pix/débito" };
    return comPagina({ rota: "#/mes", docs: d }, async ({ page }) => {
      const texto = await contasDaCasaNoMes(page);
      assert.match(texto, /Contas da casa\s*R\$\s?187,43/);
      assert.doesNotMatch(texto, /374,86/);
    });
  });
});
