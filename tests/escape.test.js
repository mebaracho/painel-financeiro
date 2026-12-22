// Texto de dado nunca vira HTML: descrição de lançamento, categoria, combinado, objetivo, nota, regra, conta da
// casa, compromisso e o nome de quem divide as contas aparecem como texto, mesmo com < e > no meio.
// Todos os dados são inventados (tests/dados.js); o texto abaixo imita uma tentativa de injetar HTML.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comObjetivos, comRevisao } = require("./dados");

const P = `<b data-xss>X</b><img data-xss src="x" onerror="window.__xss=1">`;

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

// Dezembro com o texto em todo campo que a pessoa escreve ou que vem de um arquivo.
function comTextoPerigoso(base = comObjetivos()) {
  const d = base;
  d["lancamentos/x1"] = { data: "2026-12-07", desc: "Loja " + P, cat: "Cultura e lazer", meio: "Cartão Inter", valor: 500 };
  d["lancamentos/x2"] = { data: "2026-12-08", desc: "Sem nome " + P, cat: "", meio: "Conta Inter", valor: 20 };
  d["lancamentos/x3"] = { data: "2026-12-09", desc: "Outra", cat: "Categoria " + P, meio: "Cartão Santander", valor: 10 };
  d["meses/2026-12"] = { ...d["meses/2026-12"], obs: "Nota " + P + " [CONFIRMAR] item " + P };
  d["meses/2026-11"] = { ...d["meses/2026-11"], revisao: { feita: true, decisoes: "Decidido " + P } };
  d["config/objetivos"].lista[1].nome = "Objetivo " + P;
  d["config/metas"] = {
    ...d["config/metas"],
    combinados: { "categoria:Cultura e lazer": [{ de: "2026-03", valor: 50 }], ["categoria:Combinado " + P]: [{ de: "2026-03", valor: 10 }] },
  };
  d["config/regras"] = { lista: [{ chave: "loja", desc: "Regra " + P, cat: "Cultura e lazer" }] };
  d["config/divisao"] = { pessoa: "Pessoa " + P, minhaParte: 40 };
  d["config/compromissos"] = {
    fixos: [{ bolso: "Salário", item: "Fixo " + P, meio: "Santander " + P, dia: 8, valor: 50 }],
    parcelas: [{ item: "Parcela " + P, meio: "Inter", de: "2026-07", ate: "2027-06", valor: 75 }],
    contas: [
      { chave: "luz:enel:2026-12", item: "Conta " + P, empresa: "Empresa " + P, ref: "2026-12", vence: "2026-12-20", valor: 100, meio: "Conta Santander", origem: "arquivo" },
    ],
  };
  return d;
}

async function semInjecao(page, onde) {
  await page.waitForFunction(() => !document.body.classList.contains("carregando"));
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({
    injetado: document.querySelectorAll("[data-xss]").length,
    rodou: !!window.__xss,
    texto: document.body.innerText.includes("data-xss"),
  }));
  assert.equal(r.injetado, 0, `${onde}: o texto virou HTML`);
  assert.equal(r.rodou, false, `${onde}: o script do texto rodou`);
  return r.texto;
}

describe("texto de dado nunca vira HTML", () => {
  for (const rota of ["#/inicio", "#/mes", "#/ano", "#/reserva"])
    it(`na tela ${rota}`, async () => {
      const { page } = await abrirPagina(navegador, url, { rota, docs: comTextoPerigoso() });
      try {
        const apareceComoTexto = await semInjecao(page, rota);
        if (rota !== "#/ano") assert.ok(apareceComoTexto, `${rota}: o texto devia aparecer escrito`);
        if (rota === "#/mes") {
          // Abre o que fica fechado: os grupos do Para onde foi, o Sem categoria e as regras do Atualizar dados.
          for (const d of await page.locator("#mes details").all()) await d.evaluate((e) => (e.open = true));
          await page.click("[data-arquivos]");
          await page.click("[data-arq-regras]");
          await semInjecao(page, "Mês, com tudo aberto e as regras");
        }
      } finally {
        await page.close();
      }
    });

  it("na Revisão do mês, em todos os passos", async () => {
    const d = comTextoPerigoso(comRevisao());
    d["meses/2026-11"] = { ...d["meses/2026-11"], revisao: undefined };
    d["lancamentos/x4"] = { data: "2026-11-20", desc: "Novembro " + P, cat: "", meio: "Conta Inter", valor: 15 };
    const { page } = await abrirPagina(navegador, url, { rota: "#/revisao", docs: d });
    try {
      for (let passo = 1; passo <= 5; passo++) {
        await page.click(`[data-rev-passo="${passo}"]`);
        await semInjecao(page, "Revisão, passo " + passo);
      }
    } finally {
      await page.close();
    }
  });
});
