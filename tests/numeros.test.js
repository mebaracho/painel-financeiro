// Os números do mês vindos dos arquivos (fase 9): o extrato e a fatura preenchem o Fechar o mês no Conferir,
// no mesmo Gravar e com Desfazer. O arquivo vale sobre o que estava digitado, e o Conferir mostra o antes. Cada
// entrada ganha "O que é?", e a escolha fica lembrada para a mesma descrição (decidido pela Madu).
// Tudo é inventado: os arquivos saem de tests/arquivos/gera-pdfs.py. Hoje é 11 de dezembro de 2026.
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

async function comPagina(opcoes, teste) {
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", docs: comLancamentos(), ...opcoes });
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
const arquivo = (nome) => ({
  name: nome,
  mimeType: nome.endsWith(".csv") ? "text/csv" : "application/pdf",
  buffer: fs.readFileSync(path.join(__dirname, "arquivos", nome)),
});
async function envia(page, nome, senha) {
  await page.click(".mes__acoes [data-arquivos]");
  await page.setInputFiles("#arq-input", [arquivo(nome)]);
  await ate(() => page.locator('#arquivos .selo:has-text("Lendo")').count().then((c) => c === 0));
  if (senha) {
    await page.click("[data-arq-continuar]");
    await page.fill("#arq-senha", senha);
    await page.click("[data-arq-abrir]");
    await ate(() => page.locator('#arquivos .selo:has-text("Lido")').count().then((c) => c === 1));
  }
  await page.click("[data-arq-continuar]");
}
const numeros = (page, mes) => texto(page, `#arquivos section[aria-label="Números de ${mes}"]`);
const comDados = (mudar) => {
  const d = comLancamentos();
  mudar(d);
  return d;
};

describe("extrato do Santander nos números do mês", () => {
  it("mostra cada campo de novembro com o que estava antes", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "extrato-santander.pdf", "1234");
      const N = await numeros(page, "novembro de 2026");
      assert.match(N, /Vão para o Fechar o mês\. O arquivo é o comprovante: vale sobre o que estava digitado\./);
      assert.match(N, /Santander · Conta: contas da casa R\$ 187,43 R\$ 100,00/);
      assert.match(N, /Santander · Conta: Pix e débito R\$ 473,40 R\$ 300,00/);
      assert.match(N, /Santander · Conta: juros e IOF R\$ 13,90 R\$ 5,00/);
      assert.match(N, /Santander · Conta: outros débitos R\$ 0,00 sem valor/);
      assert.match(N, /Santander · Saldo no início do mês −\u2060R\$ 120,00 sem valor/);
      assert.match(N, /Santander · Saldo no fim \(ou hoje\) R\$ 255,27 −\u2060R\$ 50,00/);
      assert.match(N, /Salário R\$ 3\.000,00 R\$ 2\.000,00/);
      assert.match(N, /O que é cada entrada\? CREDITO DE SALARIO 3 nov · Santander, conta R\$ 3\.000,00/);
      assert.equal(await page.locator("[data-arq-entrada]").inputValue(), "salario", "crédito de salário já vem como Salário");
      assert.equal(await texto(page, "[data-arq-gravar]"), "Gravar tudo");
    }));

  it("grava em novembro sem apagar os outros campos, com o banco do salário, e o Desfazer volta", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      const antes = comLancamentos()["meses/2026-11"];
      await envia(page, "extrato-santander.pdf", "1234");
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["meses/2026-11"]);
      assert.deepEqual(valoresGravados["meses/2026-11"], {
        ...antes,
        casa: 187.43,
        pix: 473.4,
        juros: 13.9,
        outros: 0,
        saldoSantanderIni: -120,
        saldoSantander: 255.27,
        salario: 3000,
        bancos: { salario: "santander" },
      });
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("Tudo gravado")));
      assert.match(await texto(page, "#regmsg"), /números de novembro de 2026 no Fechar o mês/);
      await page.click("[data-reg-desfazer]");
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("desfeitos")));
      assert.deepEqual(valoresGravados["meses/2026-11"], antes);
    }));
});

describe("fatura e CSV nos números do mês", () => {
  it("a fatura do Santander preenche a fatura do mês em que vence", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "fatura-santander.pdf");
      assert.match(await numeros(page, "dezembro de 2026"), /Santander · Fatura do cartão que vence no mês R\$ 539,70 R\$ 1\.380,00/);
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["meses/2026-12"]);
      assert.equal(valoresGravados["meses/2026-12"].santander, 539.7);
      assert.equal(valoresGravados["meses/2026-12"].interCartao, comLancamentos()["meses/2026-12"].interCartao);
    }));

  it("o CSV do Inter preenche a conta e o saldo, e a entrada vira o que você escolher, lembrado para a próxima", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "extrato-inter.csv");
      const N = await numeros(page, "novembro de 2026");
      assert.match(N, /Inter · Conta: Pix e débito R\$ 180,00 R\$ 200,00/, "sem o pagamento da fatura e sem a transferência");
      assert.match(N, /Inter · Saldo no fim −\u2060R\$ 1\.030,00 sem valor/);
      assert.match(N, /Outras \(família, presentes\) R\$ 500,00 R\$ 100,00/);
      await page.selectOption("[data-arq-entrada]", "reembolso");
      assert.equal(await page.locator("[data-arq-entrada]").inputValue(), "reembolso");
      assert.ok(await page.locator("[data-arq-entrada]").evaluate((el) => el === document.activeElement), "o foco fica no seletor");
      const depois = await numeros(page, "novembro de 2026");
      assert.match(depois, /Reembolso das contas da casa R\$ 500,00 sem valor/);
      assert.doesNotMatch(await texto(page, '#arquivos section[aria-label="Números de novembro de 2026"] table'), /Outras/);
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["meses/2026-11"] && !!valoresGravados["config/entradas"]);
      const novembro = valoresGravados["meses/2026-11"];
      assert.deepEqual([novembro.interConta, novembro.saldoInter, novembro.reembolso, novembro.outras], [180, -1030, 500, 100]);
      assert.deepEqual(novembro.bancos, { reembolso: "inter" });
      assert.deepEqual(valoresGravados["config/entradas"], { lista: [{ chave: "pix recebido pessoa inventada", tipo: "reembolso" }] });
    }));

  it("a caixinha do Inter fica fora do resultado e vai para Guardado e Resgatado no mês", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      // A reserva fica na caixinha do Inter (decidido pela Madu): guardar e resgatar não são gasto nem entrada.
      const csv = [
        "Extrato Conta Corrente ",
        "Período ;01/11/2026 a 30/11/2026",
        "",
        "Data Lançamento;Histórico;Descrição;Valor;Saldo",
        "03/11/2026;Pix recebido;Pessoa Inventada;500,00;500,00",
        "05/11/2026;Pix enviado ;Clinica Exemplo Ltda;-180,00;320,00",
        "10/11/2026;Aplicação;Caixinha Viagem;-200,00;120,00",
        "20/11/2026;Resgate;Caixinha Viagem;50,00;170,00",
      ].join("\n");
      await page.click(".mes__acoes [data-arquivos]");
      await page.setInputFiles("#arq-input", [{ name: "extrato-inter.csv", mimeType: "text/csv", buffer: Buffer.from(csv) }]);
      await ate(() => page.locator('#arquivos .selo:has-text("Lendo")').count().then((c) => c === 0));
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /2 movimentos da caixinha \(R\$ 250,00\) ficam de fora: são a reserva\. Entram em Guardado e Resgatado no mês\./);
      const N = await numeros(page, "novembro de 2026");
      assert.match(N, /Inter · Conta: Pix e débito R\$ 180,00 R\$ 200,00/, "guardar na caixinha não é gasto");
      assert.match(N, /Outras \(família, presentes\) R\$ 500,00 R\$ 100,00/, "resgatar não é entrada");
      assert.match(N, /Reserva · Guardado no mês R\$ 200,00/);
      assert.match(N, /Reserva · Resgatado no mês R\$ 50,00/);
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["meses/2026-11"]);
      const novembro = valoresGravados["meses/2026-11"];
      assert.deepEqual([novembro.interConta, novembro.aplicado, novembro.resgate, novembro.outras], [180, 200, 50, 500]);
    }));

  it("a escolha lembrada já vem marcada, e Não contar deixa a entrada fora dos números", () =>
    comPagina(
      { docs: comDados((d) => (d["config/entradas"] = { lista: [{ chave: "pix recebido pessoa inventada", tipo: "bolsa" }] })) },
      async ({ page }) => {
        await envia(page, "extrato-inter.csv");
        assert.equal(await page.locator("[data-arq-entrada]").inputValue(), "bolsa");
        assert.match(await numeros(page, "novembro de 2026"), /Bolsa R\$ 500,00 R\$ 900,00/);
        await page.selectOption("[data-arq-entrada]", "nao");
        const tabela = await texto(page, '#arquivos section[aria-label="Números de novembro de 2026"] table');
        assert.doesNotMatch(tabela, /Bolsa|Outras|Reembolso/);
      },
    ));

  it("quando os números já são os mesmos, mostra igual e não grava o mês de novo", () =>
    comPagina({ docs: comDados((d) => (d["meses/2026-12"] = { ...d["meses/2026-12"], santander: 539.7 })) }, async ({ page, gravados }) => {
      await envia(page, "fatura-santander.pdf");
      assert.match(await numeros(page, "dezembro de 2026"), /Santander · Fatura do cartão que vence no mês R\$ 539,70 igual/);
      assert.equal(await texto(page, "[data-arq-gravar]"), "Gravar 8 lançamentos");
      await page.click("[data-arq-gravar]");
      await ate(() => gravados.length >= 8);
      assert.ok(!gravados.includes("meses/2026-12"));
    }));
});
