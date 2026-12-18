// Teste de caracterização: congela o que cada bloco da tela mostra, em vários meses, para refatorar sem medo.
// Se uma mudança ALTERAR o desenho de propósito, regenere com:  ATUALIZAR_GOLDEN=1 npm test
// e leia o diff de tests/golden/mes.json antes de commitar. Os dados são todos inventados.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comLancamentos } = require("./dados");

const ARQUIVO = path.join(__dirname, "golden", "mes.json");
const BLOCOS = ["title", "subt", "mstat", "flow", "banklist", "metlist", "mpend", "cajuh", "cajulist", "grplist", "alerts", "malerts", "mnotes", "mobs", "aportes", "ltb", "ffields", "mfields", "iperiodo", "imes", "icomb", "ipend", "ipano", "aperiodo", "aanos", "ares", "afluxo", "acomp"];
// De dezembro de 2026 (mês atual nos testes): quantos passos para trás (-) ou para frente (+).
const CENARIOS = { "maio-fechado": -7, "dezembro-previsto": 0, "janeiro-aberto": 1, "fevereiro-sem-dados": 2, "marco-primeiro": -9 };

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

async function fotografar(passos) {
  const ctx = await abrirPagina(navegador, url, { docs: comLancamentos(), rota: "#/mes" });
  try {
    const botao = passos < 0 ? "#prev" : "#next";
    for (let i = 0; i < Math.abs(passos); i++) await ctx.page.click(botao);
    const foto = await ctx.page.evaluate((ids) => Object.fromEntries(ids.map((id) => {
      const e = document.getElementById(id);
      return [id, { html: e.innerHTML, oculto: e.hidden, fundo: e.style.background }];
    })), BLOCOS);
    assert.deepEqual(ctx.erros, []);
    return foto;
  } finally {
    await ctx.page.close();
  }
}

describe("caracterização da tela Mês", () => {
  for (const [nome, passos] of Object.entries(CENARIOS)) {
    it(nome, async () => {
      const atual = await fotografar(passos);
      const guardado = fs.existsSync(ARQUIVO) ? JSON.parse(fs.readFileSync(ARQUIVO, "utf8")) : {};
      if (process.env.ATUALIZAR_GOLDEN) {
        guardado[nome] = atual;
        fs.writeFileSync(ARQUIVO, JSON.stringify(guardado, null, 1) + "\n");
        return;
      }
      assert.ok(guardado[nome], `sem foto guardada de "${nome}": rode com ATUALIZAR_GOLDEN=1`);
      for (const id of BLOCOS) assert.deepEqual(atual[id], guardado[nome][id], `o bloco #${id} mudou em "${nome}"`);
    });
  }
});
