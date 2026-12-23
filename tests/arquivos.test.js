// Atualizar dados (fase 8a): o site lê no navegador o OFX e o PDF que o banco manda. O OFX vira
// lançamentos depois do Conferir, sem duplicar o que já estava; o PDF abre com a senha digitada na hora e, como
// o site ainda não conhece o formato de nenhum banco, oferece "Copiar o texto sem números".
// Tudo é inventado: os OFX estão aqui embaixo e os PDFs saem de tests/arquivos/gera-pdfs.py.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { medirPagina } = require("./medidas");
const { comLancamentos: docs } = require("./dados"); // a Camiseta (lancamentos/a3) foi registrada à mão no cartão Santander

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
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", docs: docs(), ...opcoes });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const limpa = (t) => t.replace(/\s+/g, " ").trim();
const conteudo = (page, sel) => page.locator(sel).first().textContent().then(limpa);
const texto = (page, sel) => page.locator(sel).first().innerText().then(limpa);
const textos = (page, sel) => page.locator(sel).allInnerTexts().then((l) => l.map(limpa));
async function ate(cond) {
  for (let i = 0; i < 60 && !(await cond()); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}

// Um OFX inventado. transacoes: [tipo, data AAAAMMDD, valor, descrição, código ou ""].
function ofx({ banco = "033", cartao = true, transacoes }) {
  const linhas = transacoes
    .map(
      ([data, valor, memo, fitid]) =>
        `<STMTTRN>\n<TRNTYPE>${valor < 0 ? "DEBIT" : "CREDIT"}\n<DTPOSTED>${data}120000[-3:BRT]\n<TRNAMT>${valor.toFixed(2)}\n${fitid ? `<FITID>${fitid}\n` : ""}<MEMO>${memo}\n</STMTTRN>`,
    )
    .join("\n");
  const conta = cartao
    ? `<CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><CURDEF>BRL<CCACCTFROM><ACCTID>9999</CCACCTFROM>`
    : `<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKACCTFROM><BANKID>${banco}<ACCTID>9999</BANKACCTFROM>`;
  const fim = cartao ? `</CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1>` : `</STMTRS></STMTTRNRS></BANKMSGSRSV1>`;
  const org = cartao && banco === "033" ? "<FI><ORG>SANTANDER<FID>033</FI>" : "";
  return Buffer.from(
    `OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\nCHARSET:1252\n\n<OFX><SIGNONMSGSRSV1><SONRS><STATUS><CODE>0</STATUS>${org}</SONRS></SIGNONMSGSRSV1>${conta}<BANKTRANLIST><DTSTART>20261130<DTEND>20261210\n${linhas}\n</BANKTRANLIST>${fim}</OFX>`,
    "latin1",
  );
}
// Fatura do Santander: a Camiseta já foi registrada à mão (lancamentos/a3), a Padaria é nova, o pagamento fica de fora.
const FATURA = ofx({
  transacoes: [
    ["20261205", -80, "CAMISETA LOJA", "F1"],
    ["20261207", -12.5, "PADARIA DO BAIRRO", "F2"],
    ["20261201", 500, "PAGAMENTO RECEBIDO", "F3"],
    ["20260215", -40, "COMPRA ANTIGA", "F0"],
  ],
});
const arquivo = (name, buffer, mimeType = "application/octet-stream") => ({ name, mimeType, buffer });
const pdf = (nome) => arquivo(nome, fs.readFileSync(path.join(__dirname, "arquivos", nome)), "application/pdf");

async function abrePainel(page) {
  await page.click(".mes__acoes [data-arquivos]");
  await page.waitForSelector("#arquivos:not([hidden])");
}
async function envia(page, ...arquivos) {
  await page.setInputFiles("#arq-input", arquivos);
  await ate(() => page.locator("#arquivos .arquivo").count().then((c) => c >= arquivos.length));
  await ate(() => page.locator('#arquivos .selo:has-text("Lendo")').count().then((c) => c === 0));
}

describe("abrir e fechar", () => {
  it("o botão do Mês abre o painel com o foco no título, e Esc fecha devolvendo o foco", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(await page.getAttribute(".mes__acoes [data-arquivos]", "aria-expanded"), "false");
      await abrePainel(page);
      assert.equal(await page.evaluate(() => document.activeElement.id), "arquivos-t");
      assert.equal(await conteudo(page, "#arquivos-t"), "Atualizar dados");
      assert.match(await conteudo(page, "#arquivos"), /Passo 1 de 3/);
      assert.match(await conteudo(page, "#arquivos .soltar"), /PDF, OFX ou CSV/);
      assert.equal(await page.getAttribute(".mes__acoes [data-arquivos]", "aria-expanded"), "true");
      assert.ok(await page.evaluate(() => document.body.classList.contains("com-painel")));
      await page.keyboard.press("Escape");
      assert.ok(await page.locator("#arquivos").isHidden());
      assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-arquivos")), true);
      assert.ok(!(await page.evaluate(() => document.body.classList.contains("com-painel"))));
    }));

  it("abrir o Registrar gasto fecha o painel de arquivos (um painel de cada vez)", () =>
    comPagina({}, async ({ page }) => {
      await abrePainel(page);
      await page.evaluate(() => document.querySelector("[data-registrar]").click());
      assert.ok(await page.locator("#arquivos").isHidden());
      assert.ok(await page.locator("#registrar").isVisible());
    }));
});

describe("OFX", () => {
  it("lê a fatura, junta o que já estava registrado à mão e deixa o pagamento de fora", () =>
    comPagina({}, async ({ page }) => {
      await abrePainel(page);
      await envia(page, arquivo("fatura.ofx", FATURA));
      assert.match(await texto(page, "#arquivos .arquivo"), /fatura\.ofx Santander, cartão · 4 transações Lido/);
      await page.click("[data-arq-continuar]");
      assert.equal(await conteudo(page, "#arquivos-t"), "Conferir antes de gravar");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Fatura do cartão do Santander/);
      assert.match(c, /30 de novembro a 10 de dezembro/);
      assert.match(c, /Gastos novos 1 · R\$ 12,50/);
      assert.match(c, /Já estavam no painel 1 · não duplica/);
      assert.match(c, /1 pagamento ou estorno \(R\$ 500,00\) fica de fora\./);
      assert.match(c, /Escolha a categoria \(1\)/);
      assert.match(c, /1 transação de antes de março de 2026 fica de fora: o painel começa aí\./);
      assert.match(c, /Santander, cartão: o arquivo não diz em que mês a fatura vence, então o valor da fatura continua vindo do Fechar o mês\./);
      assert.equal(await conteudo(page, "[data-arq-gravar]"), "Gravar 1 lançamento");
    }));

  it("grava o novo com a categoria escolhida, marca o que já estava e o Desfazer volta tudo", () =>
    comPagina({}, async ({ page, gravados, valoresGravados, apagados }) => {
      await abrePainel(page);
      await envia(page, arquivo("fatura.ofx", FATURA));
      await page.click("[data-arq-continuar]");
      await page.selectOption("#arquivos [data-arq-cat]", "Alimentação (desejo)");
      await page.click("[data-arq-gravar]");
      await ate(() => gravados.length >= 2);
      const novo = gravados.find((p) => p !== "lancamentos/a3");
      assert.match(novo, /^lancamentos\//);
      const v = valoresGravados[novo];
      assert.deepEqual(
        { data: v.data, desc: v.desc, cat: v.cat, meio: v.meio, valor: v.valor, fitid: v.fitid, origem: v.origem },
        {
          data: "2026-12-07",
          desc: "PADARIA DO BAIRRO",
          cat: "Alimentação (desejo)",
          meio: "Cartão Santander",
          valor: 12.5,
          fitid: "santander:F2",
          origem: "arquivo",
        },
      );
      assert.ok(v.registradoEm);
      assert.equal(valoresGravados["lancamentos/a3"].fitid, "santander:F1");
      assert.equal(valoresGravados["lancamentos/a3"].desc, "Camiseta", "o registrado à mão mantém a descrição");
      assert.ok(await page.locator("#arquivos").isHidden());
      assert.match(await texto(page, "#regmsg"), /Tudo gravado Santander, cartão · 1 lançamento novo/);
      await page.click("[data-reg-desfazer]");
      await ate(() => apagados.includes(novo));
      assert.ok(apagados.includes(novo));
      await ate(() => !("fitid" in valoresGravados["lancamentos/a3"]));
      assert.ok(!("fitid" in valoresGravados["lancamentos/a3"]), "o lançamento à mão perde o código de novo");
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("Arquivos desfeitos")));
      assert.match(await texto(page, "#regmsg"), /Arquivos desfeitos/);
    }));

  it("o mesmo arquivo de novo não duplica nada", () => {
    const d = docs();
    d["lancamentos/a3"] = { ...d["lancamentos/a3"], fitid: "santander:F1" };
    d["lancamentos/x9"] = { data: "2026-12-07", desc: "PADARIA DO BAIRRO", cat: "", meio: "Cartão Santander", valor: 12.5, fitid: "santander:F2" };
    return comPagina({ docs: d }, async ({ page, gravados }) => {
      await abrePainel(page);
      await envia(page, arquivo("fatura.ofx", FATURA));
      await page.click("[data-arq-continuar]");
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Gastos novos 0 · R\$ 0,00/);
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Já estavam no painel 2/);
      assert.equal(await conteudo(page, "[data-arq-gravar]"), "Nada novo para gravar");
      assert.ok(await page.locator("[data-arq-gravar]").isDisabled());
      assert.deepEqual(gravados, []);
    });
  });

  it("sugere a categoria pelo que já foi escolhido antes", () => {
    const d = docs();
    d["lancamentos/p1"] = { data: "2026-11-02", desc: "Padaria do bairro", cat: "Alimentação (necessidade)", meio: "Conta Inter", valor: 9 };
    return comPagina({ docs: d }, async ({ page }) => {
      await abrePainel(page);
      await envia(page, arquivo("fatura.ofx", FATURA));
      await page.click("[data-arq-continuar]");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.doesNotMatch(c, /Escolha a categoria/);
      assert.match(c, /Pelas suas escolhas anteriores 1/);
      assert.equal(await page.locator("#arquivos details [data-arq-cat]").inputValue(), "Alimentação (necessidade)");
    });
  });

  it("sem o banco no arquivo, pede para escolher antes de gravar", () =>
    comPagina({}, async ({ page, gravados }) => {
      await abrePainel(page);
      const extrato = ofx({ banco: "999", cartao: false, transacoes: [["20261208", -25, "FARMACIA", ""], ["20261209", 1000, "SALARIO", ""]] });
      await envia(page, arquivo("extrato.ofx", extrato));
      assert.match(await texto(page, "#arquivos .arquivo"), /banco a escolher no Conferir/);
      await page.click("[data-arq-continuar]");
      assert.match(await texto(page, "#arquivos .painel__corpo"), /De qual banco é este arquivo\?/);
      await page.click("[data-arq-gravar]");
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Escolha o banco para conferir este arquivo\./);
      assert.deepEqual(gravados, []);
      await page.click('#arquivos [data-arq-banco][value="inter"]');
      assert.ok(await page.locator('#arquivos [data-arq-banco][value="inter"]').isChecked(), "a escolha continua visível para trocar");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Extrato da conta do Inter/);
      assert.match(c, /1 entrada \(R\$ 1\.000,00\) não vira lançamento: entra nos números do mês\./);
      assert.match(c, /Números de dezembro de 2026/, "dezembro é o mês de agora: entra até o último dia do arquivo");
      assert.match(c, /Inter, conta: o arquivo não tem novembro de 2026 inteiro/);
      assert.equal(await conteudo(page, "[data-arq-gravar]"), "Gravar tudo");
    }));
});

describe("PDF", () => {
  it("pede a senha, avisa a senha errada e, com a certa, oferece copiar o texto sem números", () =>
    comPagina({}, async ({ page, requisicoes, gravados }) => {
      await page.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => (window.__copiado = t) } }),
      );
      await abrePainel(page);
      await envia(page, pdf("com-senha.pdf"));
      assert.match(await texto(page, "#arquivos .arquivo"), /Pede senha/);
      await page.click("[data-arq-continuar]");
      assert.equal(await conteudo(page, "#arquivos-t"), "Arquivo com senha");
      assert.equal(await page.evaluate(() => document.activeElement.id), "arq-senha");
      assert.equal(await page.getAttribute("#arq-senha", "type"), "password");
      assert.match(await conteudo(page, "#arquivos"), /não fica salva/);
      await page.fill("#arq-senha", "0000");
      await page.click("[data-arq-abrir]");
      await ate(() => page.locator("#arq-senha-erro").count().then((c) => c > 0));
      assert.match(await conteudo(page, "#arq-senha-erro"), /Senha errada\. Confira e tente de novo\./);
      assert.equal(await page.inputValue("#arq-senha"), "", "a senha errada não fica no campo");
      await page.fill("#arq-senha", "1234");
      await page.keyboard.press("Enter");
      await ate(() => page.locator("[data-arq-copiar]").count().then((c) => c > 0));
      assert.equal(await conteudo(page, "#arquivos-t"), "Atualizar dados");
      assert.match(await texto(page, "#arquivos .arquivo"), /Ainda não sei ler/);
      await page.click("[data-arq-copiar]");
      const copiado = await page.evaluate(() => window.__copiado);
      assert.match(copiado, /Extrato de conta corrente/);
      assert.doesNotMatch(copiado, /[0-8]/, "nenhum algarismo além do 9");
      assert.match(await conteudo(page, "#arq-msg"), /copiado, sem números/);
      assert.equal(await page.locator("#arquivos .arq__pre").textContent(), copiado);
      // A senha não sai do aparelho e não fica guardada.
      assert.ok(!requisicoes.some((r) => r.includes("1234")));
      assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes("1234"));
      assert.deepEqual(gravados, []);
      await page.click("[data-arq-continuar]");
      assert.match(await conteudo(page, "#arquivos .campo__erro"), /eu ainda não sei ler estes arquivos\. Por enquanto, digite os valores em Fechar o mês\./);
    }));

  it("pular o arquivo com senha deixa digitar depois", () =>
    comPagina({}, async ({ page }) => {
      await abrePainel(page);
      await envia(page, pdf("com-senha.pdf"));
      await page.click("[data-arq-continuar]");
      await page.click("[data-arq-pular]");
      assert.match(await texto(page, "#arquivos .arquivo"), /Pulado/);
      await page.click("[data-arq-senha]");
      assert.equal(await conteudo(page, "#arquivos-t"), "Arquivo com senha");
    }));

  it("PDF sem senha abre direto, e PDF sem texto avisa", () =>
    comPagina({}, async ({ page }) => {
      await abrePainel(page);
      await envia(page, pdf("extrato-inventado.pdf"), pdf("sem-texto.pdf"));
      const itens = await textos(page, "#arquivos .arquivo");
      assert.match(itens[0], /Ainda não sei ler/);
      assert.match(itens[1], /Este PDF não tem texto: parece uma imagem escaneada\. Não deu/);
    }));
});

describe("o que o site não lê", () => {
  it("imagem leva ao Registrar gasto, e outro tipo diz quais servem", () =>
    comPagina({}, async ({ page }) => {
      await abrePainel(page);
      await envia(page, arquivo("print.png", Buffer.from([137, 80, 78, 71]), "image/png"), arquivo("notas.docx", Buffer.from("x")));
      const itens = await textos(page, "#arquivos .arquivo");
      assert.match(itens[1], /Eu ainda não sei ler este tipo de arquivo\. Use um PDF, OFX ou CSV\./);
      await page.click("[data-arq-registrar]");
      assert.ok(await page.locator("#arquivos").isHidden());
      assert.ok(await page.locator("#registrar").isVisible());
    }));

  it("tirar um arquivo da lista", () =>
    comPagina({}, async ({ page }) => {
      await abrePainel(page);
      await envia(page, arquivo("fatura.ofx", FATURA));
      await page.click("[data-arq-tirar]");
      assert.equal(await page.locator("#arquivos .arquivo").count(), 0);
      assert.match(await conteudo(page, "#arq-msg"), /fatura\.ofx saiu da lista\./);
    }));
});

describe("acessibilidade", () => {
  for (const largura of [1280, 390])
    it(`fonte, alvos, contraste e largura em ${largura}px`, () =>
      comPagina({ largura, altura: 844 }, async ({ page }) => {
        await abrePainel(page);
        await envia(page, arquivo("fatura.ofx", FATURA), pdf("extrato-inventado.pdf"));
        const confere = async (nome) => {
          const m = await page.evaluate(medirPagina);
          assert.deepEqual([...new Set(m.contraste)], [], `${nome}: contraste`);
          assert.deepEqual([...new Set(m.fonte)], [], `${nome}: fonte`);
          assert.deepEqual([...new Set(m.alvo)], [], `${nome}: alvo`);
          const { l, c } = await page.evaluate(() => ({ l: document.documentElement.clientWidth, c: document.documentElement.scrollWidth }));
          assert.ok(c <= l, `${nome}: conteúdo com ${c}px numa tela de ${l}px`);
        };
        await confere("arquivos");
        await page.click("[data-arq-continuar]");
        await confere("conferir");
        if (largura === 390) {
          const r = await page.locator("#arquivos").boundingBox();
          assert.equal(Math.round(r.width), 390, "no celular o painel ocupa a tela");
        }
      }));
});

// Um nome só (decidido pela Madu): "Atualizar dados" é o painel dos arquivos, aberto pelo menu e pelo Mês.
// A tela que antes tinha esse nome passou a se chamar "Fechar o mês" (#/fechar), com o formulário e o Backup.
describe("Atualizar dados: um lugar só", () => {
  it("o item do menu é um botão que abre o painel e fica marcado enquanto ele está aberto", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      const item = page.locator(".navegacao--lateral button.navegacao__item[data-arquivos]");
      assert.equal(await conteudo(page, ".navegacao--lateral button.navegacao__item[data-arquivos]"), "Atualizar dados");
      assert.equal(await item.getAttribute("aria-expanded"), "false");
      await item.click();
      await page.waitForFunction(() => !document.getElementById("arquivos").hidden);
      assert.equal(await conteudo(page, "#arquivos-t"), "Atualizar dados");
      assert.equal(await item.getAttribute("aria-expanded"), "true");
      const caixa = await item.boundingBox();
      assert.ok(caixa.height >= 44, "alvo de 44px");
      await page.click("[data-arq-fechar]");
      assert.equal(await item.getAttribute("aria-expanded"), "false");
    }));

  it("no Mês, o botão se chama Atualizar dados e o outro leva a Digitar os números", () =>
    comPagina({ rota: "#/mes" }, async ({ page }) => {
      assert.equal(await conteudo(page, "#v-mes .mes__acoes [data-arquivos]"), "Atualizar dados");
      assert.equal(await conteudo(page, "#v-mes .mes__atualizar"), "Digitar os números");
      await page.click("#v-mes .mes__atualizar");
      await page.waitForFunction(() => document.querySelector('[data-view="fechar"]').offsetParent);
      assert.equal(await conteudo(page, "#v-fechar h1"), "Fechar o mês");
    }));

  it("Prefere digitar? fecha o painel e abre o Fechar o mês", () =>
    comPagina({ rota: "#/mes" }, async ({ page }) => {
      await page.click("#v-mes .mes__acoes [data-arquivos]");
      await page.waitForFunction(() => !document.getElementById("arquivos").hidden);
      await page.click("[data-arq-digitar]");
      await page.waitForFunction(() => location.hash === "#/fechar");
      await page.waitForFunction(() => document.querySelector('[data-view="fechar"]').offsetParent);
      assert.equal(await page.evaluate(() => document.getElementById("arquivos").hidden), true);
      assert.match(await page.title(), /^Fechar o mês · /);
    }));
});
