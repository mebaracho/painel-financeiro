// Extratos e faturas em PDF e CSV (fase 8b): o Atualizar dados lê o extrato e a fatura do Santander em
// PDF, a fatura do Inter em PDF e o extrato do Inter em CSV, e as contas de gás (Comgás) e de internet (Claro). Cada documento vira as
// mesmas transações do OFX: o Conferir é o mesmo. O pagamento de fatura e o PIX para a própria dona da conta
// ficam de fora; gás e internet viram compromissos, como a conta de luz (decidido pela Madu).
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

const comCompromissos = (mudar = (c) => c) => {
  const d = comLancamentos();
  d["config/compromissos"] = mudar(structuredClone(d["config/compromissos"]));
  return d;
};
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
}
const lancamentosGravados = (valoresGravados) =>
  Object.entries(valoresGravados)
    .filter(([p]) => p.startsWith("lancamentos/"))
    .map(([, v]) => v);

describe("extrato da conta do Santander em PDF", () => {
  it("lê as 2 páginas e deixa de fora as entradas, o pagamento da fatura e o PIX entre suas contas", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "extrato-santander.pdf", "1234");
      assert.match(await texto(page, "#arquivos .arquivo"), /Santander, conta · 9 transações Lido/);
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Extrato da conta do Santander/);
      assert.match(c, /1 a 30 de novembro · extrato-santander\.pdf/);
      assert.match(c, /Gastos novos 5 · R\$ 674,73/);
      assert.match(c, /1 entrada \(R\$ 3\.000,00\) não vira lançamento: entra nos números do mês\./);
      assert.match(c, /1 pagamento de fatura \(R\$ 1\.800,00\) fica de fora: os gastos do cartão vêm da fatura\./);
      assert.match(c, /2 transferências entre suas contas \(R\$ 450,00\) ficam de fora: o dinheiro só passou de uma conta sua para outra\. Se foi para a reserva, registre em Guardar\./);
      assert.match(c, /Confere: a soma das linhas bate com o extrato\. Saiu R\$ 2\.774,73 e entrou R\$ 3\.150,00\./);
      for (const desc of ["PIX ENVIADO Loja Inventada Ltda", "JUROS SALDO UTILIZ ATE LIMITE", "IOF ADICIONAL - AUTOMATICO", "DEBITO AUT. CTA ENERGIA ELETRICA ENEL ENERGIA", "PIX ENVIADO PADARIA EXEMPLO"])
        assert.ok(c.includes(desc), `faltou ${desc}`);
      assert.doesNotMatch(c, /CNPJ|PERIODO|CARTAO VISA|ENEL \| 123/, "detalhes e o quadro de débito automático não viram gasto");
    }));

  it("grava os gastos na conta Santander, e o mesmo arquivo de novo não duplica", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "extrato-santander.pdf", "1234");
      await page.click("[data-arq-continuar]");
      await page.click("[data-arq-gravar]");
      await ate(() => lancamentosGravados(valoresGravados).length === 5);
      const L = lancamentosGravados(valoresGravados);
      assert.equal(L.length, 5);
      assert.ok(L.every((l) => l.meio === "Conta Santander" && l.origem === "arquivo" && !("mes" in l)));
      assert.deepEqual(
        L.map((l) => [l.data, l.valor]).sort(),
        [["2026-11-03", 1.5], ["2026-11-03", 12.4], ["2026-11-03", 450], ["2026-11-10", 187.43], ["2026-11-12", 23.4]],
      );
    }));

  it("avisa quando a soma das linhas não bate com o total do extrato", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "extrato-santander-soma-errada.pdf");
      await page.click("[data-arq-continuar]");
      const aviso = await texto(page, "#arquivos .aviso--aviso");
      assert.match(aviso, /Atenção: a soma das linhas não bate com o extrato\./);
      assert.match(aviso, /Saiu: o extrato diz R\$ 2\.700,00 e eu li R\$ 2\.774,73\. Pode faltar alguma linha\. Confira no PDF antes de gravar\./);
    }));
});

describe("fatura do cartão do Santander em PDF", () => {
  it("lê as duas colunas, as parcelas, deixa de fora o pagamento e lança o estorno", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "fatura-santander.pdf");
      assert.match(await texto(page, "#arquivos .arquivo"), /Santander, cartão · 10 transações Lido/);
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Fatura do cartão do Santander/);
      assert.match(c, /Vence em 5 de dezembro de 2026 · fatura-santander\.pdf/);
      assert.match(c, /Gastos novos 8 · R\$ 599,60/);
      assert.match(c, /1 pagamento da fatura \(R\$ 1\.100,00\) fica de fora\./);
      assert.match(c, /1 estorno \(R\$ 59,90\) vira lançamento e desconta da categoria da compra devolvida\./);
      assert.match(c, /LOJA INVENTADA 3 nov · Santander, cartão · estorno R\$ 59,90/);
      assert.match(c, /Confere: a soma das linhas bate com a fatura\. Gastos R\$ 599,60 e pagamentos e estornos R\$ 1\.159,90\./);
      assert.ok(c.includes("LOJA DE MOVEIS TESTE (parcela 5 de 10)"));
      assert.ok(c.includes("CURSO EXEMPLO (parcela 10 de 10)"), "parcela de compra antiga entra: vale o mês da fatura");
      assert.doesNotMatch(c, /antes de março de 2026/);
    }));

  it("grava tudo no mês da fatura, mesmo a parcela de compra antiga", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "fatura-santander.pdf");
      await page.click("[data-arq-continuar]");
      await page.click("[data-arq-gravar]");
      await ate(() => lancamentosGravados(valoresGravados).length === 9);
      const L = lancamentosGravados(valoresGravados);
      assert.equal(L.length, 9, "8 gastos e 1 estorno");
      assert.equal(L.find((l) => l.desc === "LOJA INVENTADA").valor, -59.9);
      assert.ok(L.every((l) => l.meio === "Cartão Santander" && l.mes === "2026-12"));
      const curso = L.find((l) => l.desc.startsWith("CURSO EXEMPLO"));
      assert.deepEqual([curso.data, curso.valor], ["2026-02-20", 80]);
      assert.equal(L.find((l) => l.desc === "UBER *TRIP").data, "2026-11-28");
    }));
});

describe("estorno no cartão", () => {
  // A compra devolvida já está no painel: o estorno ganha a categoria dela e desconta no Para onde foi.
  const comACompra = () => {
    const d = comLancamentos();
    d["lancamentos/devolvida"] = { data: "2026-11-01", desc: "LOJA INVENTADA", valor: 59.9, cat: "Vestimenta", meio: "Cartão Santander" };
    return d;
  };
  it("fica na categoria da compra devolvida", () =>
    comPagina({ docs: comACompra() }, async ({ page, valoresGravados }) => {
      await envia(page, "fatura-santander.pdf");
      await page.click("[data-arq-continuar]");
      const sel = page.locator('#arquivos select[aria-label="Escolher a categoria de LOJA INVENTADA"]');
      assert.equal(await sel.inputValue(), "Vestimenta");
      await page.click("[data-arq-gravar]");
      await ate(() => lancamentosGravados(valoresGravados).length === 9);
      const e = lancamentosGravados(valoresGravados).find((l) => l.desc === "LOJA INVENTADA");
      assert.deepEqual([e.valor, e.cat, e.mes], [-59.9, "Vestimenta", "2026-12"]);
    }));

  it("desconta da categoria no Para onde foi e aparece como estorno na lista", () => {
    const d = comACompra();
    d["lancamentos/estorno"] = { data: "2026-11-03", desc: "LOJA INVENTADA", valor: -59.9, cat: "Vestimenta", meio: "Cartão Santander", mes: "2026-12", fitid: "santander:estorno:x" };
    return comPagina({ docs: d }, async ({ page }) => {
      const desejos = await page.evaluate(() => {
        const l = [...document.querySelectorAll("#grplist .mes__cat, #grplist li")].map((x) => x.textContent.replace(/\s+/g, " "));
        return l.filter((t) => t.includes("Vestimenta"));
      });
      assert.ok(desejos.every((t) => !/59,90/.test(t)), "a compra devolvida não conta em Vestimenta: " + desejos.join(" | "));
      await page.click("[data-lanc-mais] summary").catch(() => {});
      const lista = await texto(page, "#mlanc");
      assert.match(lista, /LOJA INVENTADA 3 nov · Santander, cartão · estorno R\$ 59,90/);
    });
  });
});

describe("fatura do cartão do Inter em PDF", () => {
  it("lê os dois cartões, a parcela e os juros, e deixa de fora o pagamento e a próxima fatura", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "fatura-inter.pdf", "1234");
      assert.match(await texto(page, "#arquivos .arquivo"), /Inter, cartão · 7 transações Lido/);
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Fatura do cartão do Inter/);
      assert.match(c, /Vence em 25 de dezembro de 2026 · fatura-inter\.pdf/);
      assert.match(c, /Gastos novos 6 · R\$ 612,40/);
      assert.match(c, /1 pagamento da fatura \(R\$ 1\.050,00\) fica de fora\./);
      assert.match(c, /Confere: a soma das linhas bate com a fatura\. Gastos R\$ 612,40\./);
      assert.ok(c.includes("LOJA DE MOVEIS (parcela 6 de 10)"));
      assert.ok(c.includes("PIX NO CREDITO PESSOA INVENTADA"), "o beneficiário entra na descrição");
      assert.ok(c.includes("Juros e encargos da fatura"), "os juros viram um lançamento");
      assert.ok(!c.includes("parcela 7 de 10"), "a parcela da próxima fatura não entra");
    }));

  it("grava tudo no mês da fatura, no cartão do Inter", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "fatura-inter.pdf", "1234");
      await page.click("[data-arq-continuar]");
      await page.click("[data-arq-gravar]");
      await ate(() => lancamentosGravados(valoresGravados).length === 6);
      const L = lancamentosGravados(valoresGravados);
      assert.equal(L.length, 6);
      assert.ok(L.every((l) => l.meio === "Cartão Inter" && l.mes === "2026-12"));
      const loja = L.find((l) => l.desc.startsWith("LOJA DE MOVEIS"));
      assert.deepEqual([loja.data, loja.valor], ["2026-07-15", 120]);
      assert.equal(L.find((l) => l.desc === "MERCADO EXEMPLO").data, "2026-12-14");
      await ate(() => !!valoresGravados["meses/2026-12"]);
      assert.equal(valoresGravados["meses/2026-12"].interCartao, 612.4, "a fatura preenche o Fechar o mês");
    }));
});

describe("extrato da conta do Inter em CSV", () => {
  it("pergunta o banco com o Inter marcado e acha o PIX para você pelo nome no pagamento da fatura", () =>
    comPagina({}, async ({ page }) => {
      await envia(page, "extrato-inter.csv");
      assert.match(await texto(page, "#arquivos .arquivo"), /Inter, conta · 4 transações Lido/);
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Extrato da conta do Inter/);
      assert.ok(await page.locator('[data-arq-banco][value="inter"]').isChecked(), "o Inter vem marcado");
      assert.match(c, /Gastos novos 1 · R\$ 180,00/);
      assert.match(c, /Pix enviado Clinica Exemplo Ltda/);
      assert.match(c, /1 pagamento de fatura \(R\$ 1\.250,00\) fica de fora/);
      assert.match(c, /1 transferência entre suas contas \(R\$ 100,00\) fica de fora/);
      assert.match(c, /1 entrada \(R\$ 500,00\) não vira lançamento/);
    }));

  it("trocando o banco, grava na conta escolhida", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "extrato-inter.csv");
      await page.click("[data-arq-continuar]");
      await page.check('[data-arq-banco][value="bb"]');
      await page.click("[data-arq-gravar]");
      await ate(() => lancamentosGravados(valoresGravados).length === 1);
      assert.equal(lancamentosGravados(valoresGravados)[0].meio, "Conta BB");
    }));
});

describe("contas de gás e de internet", () => {
  const GAS = {
    chave: "gas:comgas:2026-11",
    item: "Conta de gás",
    empresa: "Comgás",
    ref: "2026-11",
    vence: "2026-12-18",
    valor: 48.2,
    meio: "Conta Santander",
    substitui: "",
    origem: "arquivo",
  };

  it("a conta de gás pergunta de qual conta sai e grava a escolha", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "conta-de-gas.pdf");
      assert.match(await texto(page, "#arquivos .arquivo"), /Conta de gás, Comgás · vence 18 de dezembro · R\$ 48,20 Lido/);
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Conta de gás da Comgás/);
      assert.match(c, /Referência novembro de 2026/);
      assert.match(c, /Débito automático, mas a conta não diz de qual banco\./);
      assert.match(c, /De qual conta sai\?/);
      assert.ok(await page.locator('[data-arq-meio][value=""]').isChecked(), "começa em Ainda não sei");
      assert.equal(await texto(page, "[data-arq-gravar]"), "Gravar a conta de gás");
      await page.check('[data-arq-meio][value="Conta Santander"]');
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["config/compromissos"]);
      assert.deepEqual(valoresGravados["config/compromissos"].contas, [GAS]);
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("Tudo gravado")));
      assert.match(await texto(page, "#regmsg"), /Conta de gás de R\$ 48,20 nos compromissos de dezembro de 2026/);
    }));

  it("da próxima vez, a conta da última conta de gás já vem marcada, e a conta fixa de gás é substituída", () =>
    comPagina(
      {
        docs: comCompromissos((c) => ({
          ...c,
          fixos: [...c.fixos, { bolso: "Salário", item: "Gás", meio: "Pix/débito", dia: 15, valor: 40 }],
          contas: [{ ...GAS, chave: "gas:comgas:2026-10", ref: "2026-10", vence: "2026-11-18", meio: "Conta Inter" }],
        })),
      },
      async ({ page }) => {
        await envia(page, "conta-de-gas.pdf");
        await page.click("[data-arq-continuar]");
        assert.ok(await page.locator('[data-arq-meio][value="Conta Inter"]').isChecked());
        const c = await texto(page, "#arquivos .painel__corpo");
        assert.match(c, /Débito automático na conta Inter: sai sozinha no dia 18\./);
        assert.match(c, /substitui a conta fixa “Gás” em dezembro de 2026\./);
      },
    ));

  it("a conta de internet em boleto avisa da multa e dos juros", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await envia(page, "conta-de-internet.pdf");
      assert.match(await texto(page, "#arquivos .arquivo"), /Conta de internet, Claro · vence 20 de dezembro · R\$ 104,20 Lido/);
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Conta de internet da Claro/);
      assert.match(c, /Sem débito automático: pague até o vencimento\./);
      assert.match(c, /Atenção: inclui R\$ 4,30 de multa e juros por atraso\./);
      await page.check('[data-arq-meio][value="Conta BB"]');
      assert.match(await texto(page, "#arquivos .painel__corpo"), /De qual conta sai\?/);
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["config/compromissos"]);
      const [conta] = valoresGravados["config/compromissos"].contas;
      assert.deepEqual(
        [conta.chave, conta.item, conta.vence, conta.valor, conta.meio],
        ["internet:claro:2026-11", "Conta de internet", "2026-12-20", 104.2, "Conta BB"],
      );
    }));

  it("as duas contas juntas: um botão só e as duas nos compromissos", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await page.click(".mes__acoes [data-arquivos]");
      await page.setInputFiles("#arq-input", [arquivo("conta-de-gas.pdf"), arquivo("conta-de-internet.pdf")]);
      await ate(() => page.locator('#arquivos .selo:has-text("Lido")').count().then((c) => c === 2));
      await page.click("[data-arq-continuar]");
      assert.equal(await texto(page, "[data-arq-gravar]"), "Gravar 2 contas da casa");
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["config/compromissos"]);
      assert.deepEqual(valoresGravados["config/compromissos"].contas.map((x) => x.item), ["Conta de gás", "Conta de internet"]);
    }));

  it("lançamentos e conta juntos: o botão diz Gravar tudo e grava os dois", () =>
    comPagina({}, async ({ page, valoresGravados }) => {
      await page.click(".mes__acoes [data-arquivos]");
      await page.setInputFiles("#arq-input", [arquivo("fatura-santander.pdf"), arquivo("conta-de-internet.pdf")]);
      await ate(() => page.locator('#arquivos .selo:has-text("Lido")').count().then((c) => c === 2));
      await page.click("[data-arq-continuar]");
      assert.equal(await texto(page, "[data-arq-gravar]"), "Gravar tudo");
      await page.click("[data-arq-gravar]");
      await ate(() => !!valoresGravados["config/compromissos"] && lancamentosGravados(valoresGravados).length === 9);
      assert.equal(lancamentosGravados(valoresGravados).length, 9);
      assert.equal(valoresGravados["config/compromissos"].contas.length, 1);
    }));
});
