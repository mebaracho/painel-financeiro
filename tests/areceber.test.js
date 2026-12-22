// A receber (decidido pela Madu): as contas da casa lidas dos arquivos (luz, gás e internet) são divididas com
// quem mora com ela. A parte dela entra em Necessidades › Contas da casa; a parte da outra pessoa fica A receber
// no mês da conta, com "Recebi". O nome e as partes só existem no banco (config/divisao).
// Tudo é inventado: a pessoa se chama Alex e a divisão é 40% / 60%. Hoje é 11 de dezembro de 2026.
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
const DIVISAO = { pessoa: "Alex", minhaParte: 40 };
const dados = ({ contas = [CONTA], divisao = DIVISAO } = {}) => {
  const d = comLancamentos();
  d["config/compromissos"] = { ...structuredClone(d["config/compromissos"]), contas };
  if (divisao) d["config/divisao"] = divisao;
  return d;
};
async function comPagina(opcoes, teste) {
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", ...opcoes });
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
async function ate(cond) {
  for (let i = 0; i < 60 && !(await cond()); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}

describe("A receber", () => {
  it("sem conta da casa no mês, o cartão não aparece", () =>
    comPagina({ docs: dados({ contas: [] }) }, async ({ page }) => {
      assert.equal(await page.locator("#receber").isVisible(), false);
    }));

  it("com a divisão, a sua parte vai para Contas da casa e a outra fica a receber", () =>
    comPagina({ docs: dados() }, async ({ page }) => {
      const cartao = await conteudo(page, "#receber");
      assert.match(cartao, /Alex fica com 60% de cada conta da casa; a sua parte \(40%\) está em Contas da casa/);
      assert.match(cartao, /Conta de luz \(Enel\)\s*vence 15 de dezembro · R\$\s?187,43 no total\s*R\$\s?112,46/);
      assert.match(cartao, /Falta receber R\$\s?112,46/);
      await page.locator("#grplist details.linha-detalhe", { hasText: "Necessidades" }).first().locator("summary").click();
      assert.match(await conteudo(page, "#grplist"), /Contas da casa\s*R\$\s?74,97/);
    }));

  it("quando o extrato traz o pagamento inteiro, Contas da casa continua só com a sua parte", () => {
    const d = dados();
    d["lancamentos/deb-luz"] = { data: "2026-12-15", desc: "DEBITO AUT ENEL", valor: 187.43, cat: "Contas da casa", meio: "Pix/débito" };
    return comPagina({ docs: d }, async ({ page }) => {
      await page.locator("#grplist details.linha-detalhe", { hasText: "Necessidades" }).first().locator("summary").click();
      assert.match(await conteudo(page, "#grplist"), /Contas da casa\s*R\$\s?74,97/);
    });
  });

  it("Recebi grava o dia, mostra Recebido e dá para desfazer", () =>
    comPagina({ docs: dados() }, async ({ page, valoresGravados }) => {
      await page.click('#receber [data-receber="luz:enel:2026-11"]');
      assert.ok(await ate(() => !!valoresGravados["config/compromissos"]));
      assert.equal(valoresGravados["config/compromissos"].contas[0].recebido, "2026-12-11");
      await page.waitForFunction(() => document.querySelector("#receber").textContent.includes("Tudo recebido"));
      assert.match(await conteudo(page, "#receber"), /Recebido.*Tudo recebido\./);
      await page.click("[data-reg-desfazer]");
      assert.ok(await ate(() => !valoresGravados["config/compromissos"].contas[0].recebido));
    }));

  it("sem divisão, pergunta com quem divide e grava no banco", () =>
    comPagina({ docs: dados({ divisao: null }) }, async ({ page, valoresGravados }) => {
      await page.fill("#dv-pessoa", "Alex");
      await page.fill("#dv-minha", "40,5");
      await page.click('#divisao-form button[type="submit"]');
      assert.ok(await ate(() => !!valoresGravados["config/divisao"]));
      assert.deepEqual(valoresGravados["config/divisao"], { pessoa: "Alex", minhaParte: 40.5 });
      await page.waitForFunction(() => document.querySelector("#receber").textContent.includes("Mudar a divisão"));
      assert.match(await conteudo(page, "#receber"), /Alex fica com 59,5%/);
    }));

  it("parte fora de 0 a 100 mostra o erro no campo, com ícone e texto", () =>
    comPagina({ docs: dados({ divisao: null }) }, async ({ page, valoresGravados }) => {
      await page.fill("#dv-pessoa", "Alex");
      await page.fill("#dv-minha", "150");
      await page.click('#divisao-form button[type="submit"]');
      assert.equal(await page.getAttribute("#dv-minha", "aria-invalid"), "true");
      assert.match(await conteudo(page, "#dv-minha-erro"), /um número entre 0 e 100/);
      assert.equal(await page.evaluate(() => document.activeElement.id), "dv-minha");
      assert.equal(valoresGravados["config/divisao"], undefined);
    }));

  it("no comprometido dos próximos meses, a conta entra só com a sua parte", () =>
    comPagina(
      { rota: "#/ano", docs: dados({ contas: [{ ...CONTA, chave: "luz:enel:2026-12", ref: "2026-12", vence: "2027-01-15" }] }) },
      async ({ page }) => {
        const janeiro = await conteudo(page, "#acomp details.linha-detalhe");
        assert.match(janeiro, /Conta de luz \(Enel\)/);
        assert.match(janeiro, /sua parte \(40%\) de R\$\s?187,43/);
        assert.match(janeiro, /R\$\s?74,97/);
        assert.doesNotMatch(janeiro, /-R\$\s?187,43|R\$\s?187,43\s*$/);
      },
    ));

  it("sem divisão, o comprometido mostra a conta inteira", () =>
    comPagina(
      {
        rota: "#/ano",
        docs: dados({ divisao: null, contas: [{ ...CONTA, chave: "luz:enel:2026-12", ref: "2026-12", vence: "2027-01-15" }] }),
      },
      async ({ page }) => {
        const janeiro = await conteudo(page, "#acomp details.linha-detalhe");
        assert.doesNotMatch(janeiro, /sua parte/);
        assert.match(janeiro, /R\$\s?187,43/);
      },
    ));

  it("as Pendências do Início dizem quanto falta receber e levam ao cartão", () =>
    comPagina({ rota: "#/inicio", docs: dados() }, async ({ page }) => {
      const mais = page.locator("#ipend details.avisos-mais summary");
      if (await mais.count()) await mais.click();
      assert.match(await conteudo(page, "#ipend"), /R\$\s?112,46 a receber de Alex/);
      assert.equal(await page.locator('#ipend [href="#receber"]').count(), 1);
    }));
});
