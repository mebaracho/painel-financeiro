// Regras "usar sempre para" (fase 8b): no Conferir do Atualizar dados, a caixa "Usar sempre para X" faz a
// descrição ir sempre para a categoria escolhida. Números, acentos e sinais não contam. As regras ficam em
// config/regras, aparecem em "Suas regras" (com Mudar, Apagar e Desfazer) e valem também no Registrar gasto.
// Tudo é inventado (tests/dados.js e o OFX daqui de baixo).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { medirPagina } = require("./medidas");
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

// Os dados de teste, com as regras dadas (lista de [descrição, categoria]).
const comRegras = (lista = []) => {
  const d = comLancamentos();
  if (lista.length)
    d["config/regras"] = {
      lista: lista.map(([desc, cat]) => ({
        chave: desc.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim(),
        desc,
        cat,
      })),
    };
  return d;
};
async function comPagina(opcoes, teste) {
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", docs: comRegras(), ...opcoes });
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
// Fatura inventada do Santander com 2 gastos novos.
const FATURA = Buffer.from(
  "<OFX><SIGNONMSGSRSV1><SONRS><FI><ORG>SANTANDER</FI></SONRS></SIGNONMSGSRSV1><CREDITCARDMSGSRSV1><CCSTMTRS><BANKTRANLIST><DTSTART>20261130<DTEND>20261210\n" +
    "<STMTTRN>\n<DTPOSTED>20261207\n<TRNAMT>-12.50\n<FITID>R1\n<MEMO>PADARIA DO BAIRRO 0712\n</STMTTRN>\n" +
    "<STMTTRN>\n<DTPOSTED>20261208\n<TRNAMT>-23.90\n<FITID>R2\n<MEMO>UBER *TRIP 5678\n</STMTTRN>\n" +
    "</BANKTRANLIST></CCSTMTRS></CREDITCARDMSGSRSV1></OFX>",
);
async function ateConferir(page) {
  await page.click(".mes__acoes [data-arquivos]");
  await page.setInputFiles("#arq-input", [{ name: "fatura.ofx", mimeType: "application/octet-stream", buffer: FATURA }]);
  await ate(() => page.locator('#arquivos .selo:has-text("Lido")').count().then((c) => c === 1));
  await page.click("[data-arq-continuar]");
}
const padaria = '#arquivos [data-arq-cat="santander:R1"]';
const regraDaPadaria = '#arquivos [data-arq-regra="santander:R1"]';

describe("criar a regra no Conferir", () => {
  it("a caixa vem desmarcada; marcada, grava a regra junto, e o Desfazer tira as duas coisas", () =>
    comPagina({}, async ({ page, gravados, valoresGravados, apagados }) => {
      await ateConferir(page);
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Usar sempre para PADARIA DO BAIRRO 0712/);
      assert.equal(await page.isChecked(regraDaPadaria), false);
      await page.selectOption(padaria, "Alimentação (necessidade)");
      await page.check(regraDaPadaria);
      await page.click("[data-arq-gravar]");
      await ate(() => gravados.includes("config/regras"));
      assert.deepEqual(valoresGravados["config/regras"], {
        lista: [{ chave: "padaria do bairro", desc: "PADARIA DO BAIRRO 0712", cat: "Alimentação (necessidade)" }],
      });
      assert.match(await texto(page, "#regmsg"), /2 lançamentos novos · 1 regra nova/);
      await page.click("[data-reg-desfazer]");
      await ate(() => valoresGravados["config/regras"].lista.length === 0);
      assert.deepEqual(valoresGravados["config/regras"], { lista: [] });
      await ate(() => apagados.filter((p) => p.startsWith("lancamentos/")).length === 2);
      assert.equal(apagados.filter((p) => p.startsWith("lancamentos/")).length, 2);
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("Arquivos desfeitos")));
      assert.match(await texto(page, "#regmsg"), /e as regras novas também/);
    }));

  it("sem a caixa marcada, nenhuma regra é gravada", () =>
    comPagina({}, async ({ page, gravados }) => {
      await ateConferir(page);
      await page.selectOption(padaria, "Alimentação (necessidade)");
      await page.click("[data-arq-gravar]");
      await ate(() => gravados.length >= 2);
      assert.ok(!gravados.includes("config/regras"));
    }));

  it("marcada sem categoria, pede a categoria e não grava nada", () =>
    comPagina({}, async ({ page, gravados }) => {
      await ateConferir(page);
      await page.check(regraDaPadaria);
      await page.click("[data-arq-gravar]");
      assert.match(await texto(page, "#arquivos .campo__erro"), /Escolha a categoria de PADARIA DO BAIRRO 0712 para usar sempre\./);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.arqCat), "santander:R1");
      assert.equal(await page.isChecked(regraDaPadaria), true, "a caixa continua marcada");
      assert.deepEqual(gravados, []);
    }));
});

describe("a regra em uso", () => {
  it("no Conferir, o gasto chega com a categoria e o selo, sem a caixa; números e sinais não contam", () =>
    comPagina({ docs: comRegras([["Uber trip 1234", "Mobilidade"]]) }, async ({ page }) => {
      await ateConferir(page);
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Pela sua regra 1/);
      assert.equal(await page.inputValue('#arquivos [data-arq-cat="santander:R2"]'), "Mobilidade");
      await page.click('#arquivos summary:has-text("Pela sua regra")');
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Pela sua regra.*Pela sua regra/);
      assert.equal(await page.locator('#arquivos [data-arq-regra="santander:R2"]').count(), 0);
    }));

  it("no Registrar gasto, a regra vem antes da última escolha e diz de onde veio", () =>
    comPagina({ rota: "#/inicio", docs: comRegras([["Mercado", "Casa"]]) }, async ({ page }) => {
      await page.click("#iregistrar");
      await page.fill("#g-desc", "MERCADO!");
      assert.equal(await page.inputValue("#g-cat"), "Casa");
      assert.match(await texto(page, "#g-cat-ajuda"), /Pela sua regra: “Mercado” vai sempre para Casa\./);
    }));

  it("regra com uma categoria que não existe mais é ignorada", () =>
    comPagina({ docs: comRegras([["Uber trip", "Categoria apagada"]]) }, async ({ page }) => {
      assert.equal(await page.locator("[data-arq-regras]").count(), 0);
      await ateConferir(page);
      assert.doesNotMatch(await texto(page, "#arquivos .painel__corpo"), /Pela sua regra/);
    }));
});

describe("Suas regras", () => {
  const DUAS = [
    ["Uber trip", "Mobilidade"],
    ["Padaria do bairro", "Alimentação (necessidade)"],
  ];

  it("sem regras, o link não aparece; com regras, mostra quantas e abre a lista", () =>
    comPagina({ docs: comRegras(DUAS) }, async ({ page }) => {
      await page.click(".mes__acoes [data-arquivos]");
      assert.equal(await texto(page, "[data-arq-regras]"), "Suas regras (2)");
      await page.click("[data-arq-regras]");
      assert.equal(await texto(page, "#arquivos-t"), "Suas regras");
      assert.equal(await page.evaluate(() => document.activeElement.id), "arquivos-t");
      const c = await texto(page, "#arquivos .painel__corpo");
      assert.match(c, /Uber trip Vai sempre para Mobilidade/);
      assert.match(c, /Padaria do bairro Vai sempre para Alimentação \(necessidade\)/);
      await page.click('#arquivos .painel__pe [data-arq-regras-voltar]');
      assert.equal(await texto(page, "#arquivos-t"), "Atualizar dados");
      assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-arq-regras")), true);
    }));

  it("Mudar troca a categoria, com Desfazer", () =>
    comPagina({ docs: comRegras(DUAS) }, async ({ page, valoresGravados }) => {
      await page.click(".mes__acoes [data-arquivos]");
      await page.click("[data-arq-regras]");
      await page.click('[aria-label="Mudar a regra de Uber trip"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), "regra-cat");
      await page.selectOption("#regra-cat", "Viagem");
      await page.click("[data-regra-salvar]");
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("Regra mudada")));
      assert.equal(valoresGravados["config/regras"].lista.find((g) => g.chave === "uber trip").cat, "Viagem");
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Uber trip Vai sempre para Viagem/);
      assert.match(await texto(page, "#regmsg"), /Regra mudada Uber trip vai sempre para Viagem/);
      await page.click("[data-reg-desfazer]");
      await ate(() => valoresGravados["config/regras"].lista.find((g) => g.chave === "uber trip").cat === "Mobilidade");
      await ate(() => texto(page, "#arquivos .painel__corpo").then((c) => c.includes("Uber trip Vai sempre para Mobilidade")));
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Uber trip Vai sempre para Mobilidade/);
    }));

  it("Mudar sem categoria pede para escolher ou apagar; Cancelar fecha sem gravar", () =>
    comPagina({ docs: comRegras(DUAS) }, async ({ page, gravados }) => {
      await page.click(".mes__acoes [data-arquivos]");
      await page.click("[data-arq-regras]");
      await page.click('[aria-label="Mudar a regra de Uber trip"]');
      await page.selectOption("#regra-cat", "");
      await page.click("[data-regra-salvar]");
      assert.match(await texto(page, "#arquivos .campo__erro"), /Escolha a categoria\. Para não usar mais esta regra, apague\./);
      await page.click("[data-regra-cancelar]");
      assert.equal(await page.locator("#regra-cat").count(), 0);
      assert.deepEqual(gravados, []);
    }));

  it("Apagar tira a regra, com Desfazer", () =>
    comPagina({ docs: comRegras(DUAS) }, async ({ page, valoresGravados }) => {
      await page.click(".mes__acoes [data-arquivos]");
      await page.click("[data-arq-regras]");
      await page.click('[aria-label="Apagar a regra de Uber trip"]');
      await ate(() => texto(page, "#regmsg").then((m) => m.includes("Regra apagada")));
      assert.deepEqual(valoresGravados["config/regras"].lista.map((g) => g.desc), ["Padaria do bairro"]);
      assert.doesNotMatch(await texto(page, "#arquivos .painel__corpo"), /Uber trip Vai sempre/);
      assert.match(await texto(page, "#regmsg"), /Regra apagada Uber trip não vai mais sozinho para Mobilidade/);
      await page.click("[data-reg-desfazer]");
      await ate(() => valoresGravados["config/regras"].lista.length === 2);
      await ate(() => texto(page, "#arquivos .painel__corpo").then((c) => c.includes("Uber trip Vai sempre")));
      assert.match(await texto(page, "#arquivos .painel__corpo"), /Uber trip Vai sempre para Mobilidade/);
    }));

  for (const largura of [1280, 390])
    it(`fonte, alvos e contraste da lista em ${largura}px`, () =>
      comPagina({ docs: comRegras(DUAS), largura, altura: 844 }, async ({ page }) => {
        await page.click(".mes__acoes [data-arquivos]");
        await page.click("[data-arq-regras]");
        await page.click('[aria-label="Mudar a regra de Uber trip"]');
        const m = await page.evaluate(medirPagina);
        assert.deepEqual([...new Set(m.contraste)], [], "contraste");
        assert.deepEqual([...new Set(m.fonte)], [], "fonte");
        assert.deepEqual([...new Set(m.alvo)], [], "alvo");
        const { l, c } = await page.evaluate(() => ({ l: document.documentElement.clientWidth, c: document.documentElement.scrollWidth }));
        assert.ok(c <= l, `conteúdo com ${c}px numa tela de ${l}px`);
      }));
});
