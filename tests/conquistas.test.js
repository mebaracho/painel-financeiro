// Conquistas da Pepita no Início: uma por vez, logo abaixo da fala do mês, cada uma só até ser dispensada.
// Todos os números são inventados (tests/dados.js).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { docs, comObjetivos } = require("./dados");

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

async function noInicio(d, teste) {
  const ctx = await abrirPagina(navegador, url, { rota: "#/inicio", docs: d });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const conquista = (page) => page.locator("#imes .fala--pequena");
const texto = (page) => conquista(page).innerText().then((t) => t.replace(/\s+/g, " ").trim());
const copia = (d) => JSON.parse(JSON.stringify(d));

// Sem objetivos e sem nada guardado: nenhuma conquista de reserva.
const semReserva = () => copia(docs);
// Guardou nos 3 últimos meses.
const guardouTresMeses = (valores = [300, 300, 300]) => {
  const d = semReserva();
  ["2026-10", "2026-11", "2026-12"].forEach((k, i) => (d["meses/" + k].aplicado = valores[i]));
  return d;
};
// Todos os meses antes de dezembro ficaram sem sobra (saiu muito pelo cartão).
const semSobraAntes = () => {
  const d = semReserva();
  for (let m = 3; m <= 11; m++) d[`meses/2026-${String(m).padStart(2, "0")}`].santander = 6000;
  return d;
};

describe("conquistas no Início", () => {
  it("a reserva cresceu três meses seguidos: Pepita feliz, logo abaixo da fala do mês", () =>
    noInicio(guardouTresMeses(), async ({ page }) => {
      assert.equal(await conquista(page).count(), 1, "uma conquista por vez");
      assert.match(await texto(page), /^A reserva cresceu três meses seguidos\.$/);
      assert.equal(await conquista(page).locator(".fala__pepita").getAttribute("src"), "pepita/feliz.svg");
      assert.equal(await page.locator("#imes > .fala + .fala--pequena").count(), 1, "logo abaixo da fala do mês");
    }));

  it("só conta mês com dinheiro guardado de verdade", () =>
    noInicio(guardouTresMeses([300, 0, 300]), async ({ page }) => {
      assert.equal(await conquista(page).count(), 0);
    }));

  it("o X dispensa de vez, grava em config/avisos e tem Desfazer", () =>
    noInicio(guardouTresMeses(), async ({ page, valoresGravados }) => {
      const x = conquista(page).locator("[data-conquista]");
      assert.equal(await x.getAttribute("aria-label"), "Dispensar a conquista: A reserva cresceu três meses seguidos.");
      await x.click();
      await page.waitForFunction(() => !document.querySelector("#imes [data-conquista]"));
      await page.waitForFunction(() => /Conquista dispensada/.test(document.getElementById("regmsg").textContent));
      assert.deepEqual(valoresGravados["config/avisos"].lista, [{ c: "reserva-3-meses", k: "conquista" }]);
      await page.click("#regmsg [data-reg-desfazer]");
      await page.waitForFunction(() => document.querySelector("#imes [data-conquista]"));
      assert.deepEqual(valoresGravados["config/avisos"].lista, []);
    }));

  it("dispensada, não volta mais, nem mais de um ano depois", () => {
    const d = guardouTresMeses();
    d["config/avisos"] = { lista: [{ c: "reserva-3-meses", k: "conquista" }, { c: "antigo", k: "2025-01" }] };
    return noInicio(d, async ({ page }) => {
      assert.equal(await conquista(page).count(), 0);
    });
  });

  it("pela primeira vez o Livre para gastar tem sobra", () =>
    noInicio(semSobraAntes(), async ({ page }) => {
      assert.match(await texto(page), /^Pela primeira vez o Livre para gastar tem sobra\. Gostei de ver\.$/);
    }));

  it("se um mês antes já teve sobra, não é a primeira vez", () => {
    const d = semSobraAntes();
    d["meses/2026-06"].santander = 900;
    return noInicio(d, async ({ page }) => {
      assert.equal(await conquista(page).count(), 0);
    });
  });

  it("num mês que já passou, nenhuma conta fixa ainda vai sair: a sobra dele conta", () => {
    // Junho sobrou R$ 100. A conta fixa do dia 20 já tinha saído em junho: não desconta de novo.
    const d = semSobraAntes();
    d["meses/2026-06"].santander = 1830;
    d["config/compromissos"].fixos.push({ bolso: "Salário", item: "Aluguel inventado", meio: "Pix/débito", dia: 20, valor: 300 });
    return noInicio(d, async ({ page }) => {
      assert.equal(await conquista(page).count(), 0, "junho já teve sobra: dezembro não é a primeira vez");
    });
  });

  it("objetivo na metade: o nome dele e Pepita feliz", () => {
    const d = comObjetivos();
    for (let m = 3; m <= 12; m++) delete d[`meses/2026-${String(m).padStart(2, "0")}`].aplicado;
    return noInicio(d, async ({ page }) => {
      assert.match(await texto(page), /chegou na metade\. Já dá para ver o fim\.$/);
      assert.equal(await conquista(page).locator(".fala__pepita").getAttribute("src"), "pepita/feliz.svg");
    });
  });

  it("objetivo completo: a única conquista com a Pepita apaixonada", () => {
    const d = comObjetivos();
    d["reserva/m5"] = { data: "2026-07-10", objetivo: "curso", valor: 300 };
    return noInicio(d, async ({ page }) => {
      assert.equal(await texto(page), "Curso: meta alcançada! Esse objetivo está completo.");
      assert.equal(await conquista(page).locator(".fala__pepita").getAttribute("src"), "pepita/apaixonada.svg");
    });
  });
});
