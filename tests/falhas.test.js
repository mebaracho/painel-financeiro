// O que acontece quando algo dá errado: muitos dados, internet caindo, login vencido, aba fechada com coisa
// por salvar. Dados inventados, Supabase de mentira (que, como o de verdade, entrega até 1.000 linhas por pedido).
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
  const ctx = await abrirPagina(navegador, url, { docs, ...opcoes });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const limpa = (t) => (t || "").replace(/\s+/g, " ").trim();

// 2.500 lançamentos inventados em novembro de 2026, mais os dados de sempre.
function comMuitosLancamentos() {
  const d = comLancamentos();
  for (let i = 0; i < 2500; i++)
    d[`lancamentos/m${String(i).padStart(4, "0")}`] = { data: "2026-11-10", desc: `Compra inventada ${i}`, cat: "Lazer", meio: "Pix/débito", valor: 1 };
  return d;
}

describe("mais de 1.000 registros", () => {
  it("lê tudo, em partes, e nenhum mês ou configuração fica de fora", () => {
    const dados = comMuitosLancamentos();
    return comPagina({ rota: "#/fechar", docs: dados }, async ({ page, requisicoes }) => {
      const leituras = requisicoes.filter((u) => u.includes("/rest/v1/docs")).length;
      assert.ok(leituras >= 3, `esperava ler em pelo menos 3 partes, foram ${leituras}`);
      // O backup é a cópia do que o site leu: tem de ter tudo.
      const [arquivo] = await Promise.all([page.waitForEvent("download"), page.click("#bexp")]);
      const destino = path.join(os.tmpdir(), "teste-falhas-" + process.pid + ".json");
      await arquivo.saveAs(destino);
      const lido = JSON.parse(fs.readFileSync(destino, "utf8")).docs;
      fs.unlinkSync(destino);
      assert.equal(Object.keys(lido).length, Object.keys(dados).length);
      assert.deepEqual(Object.keys(lido).sort(), Object.keys(dados).sort());
    });
  });

  it("com poucos registros, continua lendo uma vez só", () =>
    comPagina({ rota: "#/inicio" }, async ({ requisicoes }) => {
      assert.equal(requisicoes.filter((u) => u.includes("/rest/v1/docs")).length, 1);
    }));
});
