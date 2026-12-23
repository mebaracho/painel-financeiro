// Avisos que dá para dispensar (decidido pela Madu): todo aviso das Pendências do Início ganha um X.
// Os avisos aparecem só no Início: no Mês, cada bloco já mostra a sua parte.
// - O grave (vermelho) some só até fechar o site: fica no sessionStorage e volta numa visita nova.
// - Os outros ficam dispensados no banco (config/avisos), valendo em todo aparelho, e voltam quando
//   passam a dizer outra coisa (a chave nasce do mês, do nível e do texto).
// Os dispensados ficam em "N avisos dispensados", com "Voltar a mostrar". Tudo tem Desfazer.
// Os dados são inventados (tests/dados.js). Hoje é 11 de dezembro de 2026.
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

async function comPagina(opcoes, teste) {
  const ctx = await abrirPagina(navegador, url, { rota: "#/inicio", docs: comLancamentos(), ...opcoes });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const limpa = (t) => t.replace(/\s+/g, " ").trim();
async function ate(cond) {
  for (let i = 0; i < 60 && !(await cond()); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}
// Os avisos das Pendências do Início (#ipend), separados em à vista e dispensados.
const avisos = (page, caixa) =>
  page.evaluate((caixa_) => {
    const el = document.getElementById(caixa_);
    const titulo = (a) => a.querySelector(".aviso__titulo").textContent.replace(/\s+/g, " ").trim();
    const dispensados = el.querySelector('details[data-avisos="dispensados"]');
    const todos = [...el.querySelectorAll(".aviso")];
    return {
      aVista: todos.filter((a) => !dispensados || !dispensados.contains(a)).map(titulo),
      dispensados: dispensados ? [...dispensados.querySelectorAll(".aviso")].map(titulo) : [],
      resumo: dispensados ? dispensados.querySelector("summary").textContent.trim() : "",
    };
  }, caixa);
// Espera a mensagem do canto (ela só aparece depois de o banco responder).
const mensagem = async (page, trecho) => {
  await ate(() => page.locator("#regmsg").innerText().then((x) => x.includes(trecho)));
  return limpa(await page.locator("#regmsg").innerText());
};
const xDe = (page, caixa, comeco) =>
  page.locator(`#${caixa} [data-aviso-dispensar][aria-label^="Dispensar o aviso: ${comeco}"]`).first();
const primeiroDeAtencao = (page, caixa) =>
  page.evaluate(
    (caixa_) =>
      document
        .querySelector(`#${caixa_} [data-aviso-dispensar][data-aviso-nivel="md"]`)
        .getAttribute("aria-label")
        .replace("Dispensar o aviso: ", ""),
    caixa,
  );
const abreMais = (page, caixa) =>
  page.evaluate((caixa_) => {
    for (const d of document.querySelectorAll(`#${caixa_} details[data-avisos]`)) d.open = true;
  }, caixa);

describe("Avisos com X", () => {
  it("os avisos ficam só no Início: o Mês não mostra nenhum", async () => {
    await comPagina({ rota: "#/mes" }, async ({ page }) => {
      assert.equal(await page.locator("#v-mes .aviso").count(), 0);
      assert.equal(await page.locator("#malerts").count(), 0);
    });
  });

  it("todo aviso do Início tem um X que diz qual aviso some, com 44px de alvo", async () => {
    await comPagina({}, async ({ page }) => {
      const r = await page.evaluate(() =>
        [...document.querySelectorAll("#ipend .aviso")].map((a) => {
          const x = a.querySelector("[data-aviso-dispensar]");
          const t = a.querySelector(".aviso__titulo").textContent.replace(/^[^:]+:\s*/, "").trim();
          return { t, rotulo: x && x.getAttribute("aria-label"), titulo: x && x.title };
        }),
      );
      assert.ok(r.length >= 3, "dezembro tem avisos");
      for (const a of r) assert.equal(a.rotulo, "Dispensar o aviso: " + a.t);
      assert.equal(r[0].titulo, "Dispensar até a próxima visita", "o grave avisa que volta");
      assert.ok(r.slice(1).every((a) => a.titulo === "Dispensar"));
      const caixa = await xDe(page, "ipend", "Conta Santander").boundingBox();
      assert.ok(caixa.width >= 44 && caixa.height >= 44, `X com ${caixa.width}x${caixa.height}`);
    });
  });

  it("dispensar um aviso de atenção guarda no banco, mostra Desfazer e põe o aviso nos dispensados", async () => {
    await comPagina({}, async ({ page, valoresGravados }) => {
      const t = await primeiroDeAtencao(page, "ipend");
      await abreMais(page, "ipend");
      await xDe(page, "ipend", t).click();
      const msg = await mensagem(page, "Aviso dispensado");
      const r = await avisos(page, "ipend");
      assert.ok(!r.aVista.some((x) => x.includes(t)), "o aviso saiu da lista");
      assert.deepEqual(r.dispensados.map((x) => x.includes(t)), [true]);
      assert.equal(r.resumo, "1 aviso dispensado");
      await ate(() => !!valoresGravados["config/avisos"]);
      const lista = valoresGravados["config/avisos"].lista;
      assert.equal(lista.length, 1);
      assert.equal(lista[0].k, "2026-12");
      assert.match(lista[0].c, /^[0-9a-z]+$/);
      assert.match(msg, /Aviso dispensado.*volta se a situação mudar.*Desfazer/);
      const abertos = await page.evaluate(() => [...document.querySelectorAll("#ipend details[data-avisos][open]")].map((d) => d.dataset.avisos));
      assert.ok(abertos.includes("mais"), "a lista que estava aberta continua aberta");
      assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-aviso-dispensar")), true, "o foco vai para o próximo X");

      await page.click("[data-reg-desfazer]");
      await ate(() => valoresGravados["config/avisos"].lista.length === 0);
      assert.deepEqual(valoresGravados["config/avisos"].lista, []);
      const depois = await avisos(page, "ipend");
      assert.ok(depois.aVista.some((x) => x.includes(t)), "Desfazer traz o aviso de volta");
      assert.equal(depois.resumo, "");
    });
  });

  it("o dispensado continua escondido numa visita nova, até dizer outra coisa", async () => {
    let guardado, t;
    await comPagina({}, async ({ page, valoresGravados }) => {
      t = await primeiroDeAtencao(page, "ipend");
      await abreMais(page, "ipend");
      await xDe(page, "ipend", t).click();
      await ate(() => !!valoresGravados["config/avisos"]);
      guardado = valoresGravados["config/avisos"];
    });
    const docs = { ...comLancamentos(), "config/avisos": guardado };
    await comPagina({ docs }, async ({ page }) => {
      const r = await avisos(page, "ipend");
      assert.ok(!r.aVista.some((x) => x.includes(t)), "o aviso continua dispensado");
      assert.ok(r.dispensados.some((x) => x.includes(t)), "está nos dispensados");
    });
    // A mesma chave guardada para outro texto (ou outro mês) não esconde nada: o aviso volta.
    const outro = { lista: guardado.lista.map((x) => ({ ...x, c: x.c + "z" })) };
    await comPagina({ docs: { ...comLancamentos(), "config/avisos": outro } }, async ({ page }) => {
      const r = await avisos(page, "ipend");
      assert.ok(r.aVista.some((x) => x.includes(t)), "com outro texto, o aviso aparece de novo");
      assert.equal(r.resumo, "");
    });
    const outroMes = { lista: guardado.lista.map((x) => ({ ...x, k: "2026-11" })) };
    await comPagina({ docs: { ...comLancamentos(), "config/avisos": outroMes } }, async ({ page }) => {
      const r = await avisos(page, "ipend");
      assert.ok(r.aVista.some((x) => x.includes(t)), "cada mês tem os seus avisos");
    });
  });

  it("Voltar a mostrar tira o aviso do banco", async () => {
    await comPagina({}, async ({ page, valoresGravados }) => {
      const t = await primeiroDeAtencao(page, "ipend");
      await abreMais(page, "ipend");
      await xDe(page, "ipend", t).click();
      await mensagem(page, "Aviso dispensado");
      await abreMais(page, "ipend");
      await page.click('#ipend [data-aviso-voltar]');
      await ate(() => valoresGravados["config/avisos"].lista.length === 0);
      assert.deepEqual(valoresGravados["config/avisos"].lista, []);
      assert.match(await mensagem(page, "Aviso de volta"), /Aviso de volta/);
      const r = await avisos(page, "ipend");
      assert.ok(r.aVista.some((x) => x.includes(t)));
      assert.deepEqual(r.dispensados, []);
    });
  });

  it("o grave some só até fechar o site: não grava no banco e volta numa visita nova", async () => {
    await comPagina({}, async ({ page, gravados }) => {
      await xDe(page, "ipend", "Conta Santander").click();
      let r = await avisos(page, "ipend");
      assert.ok(!r.aVista.some((x) => x.includes("Conta Santander")));
      assert.ok(r.dispensados.some((x) => x.includes("Conta Santander")));
      assert.match(await mensagem(page, "Aviso escondido"), /Aviso escondido até a próxima visita.*próxima visita.*Desfazer/);
      assert.ok(!gravados.includes("config/avisos"), "o grave não vai para o banco");
      // Recarregar a página é a mesma visita: continua escondido.
      await page.reload();
      await page.waitForFunction(() => !document.body.classList.contains("carregando"));
      r = await avisos(page, "ipend");
      assert.ok(!r.aVista.some((x) => x.includes("Conta Santander")), "recarregar não traz o grave de volta");
    });
    // Outra aba (outra visita): o grave volta.
    await comPagina({}, async ({ page }) => {
      const r = await avisos(page, "ipend");
      assert.ok(r.aVista[0].includes("Conta Santander"), "numa visita nova, o grave volta");
    });
  });

  it("no Início, a Pepita conta todos os graves, mas só os avisos de atenção que estão à vista", async () => {
    await comPagina({ rota: "#/inicio" }, async ({ page }) => {
      const fala = () => page.locator("#ipend .fala__balao").innerText();
      assert.equal(await fala(), "Tem 1 coisa para resolver primeiro.");
      await xDe(page, "ipend", "Conta Santander").click();
      assert.equal(await fala(), "Tem 1 coisa para resolver primeiro.", "o grave escondido continua existindo");
    });
    // Dispensar todos os de atenção não esconde o grave da conta da Pepita.
    await comPagina({ rota: "#/inicio" }, async ({ page, valoresGravados }) => {
      await abreMais(page, "ipend");
      const n = await page.locator('#ipend [data-aviso-dispensar][data-aviso-nivel="md"]').count();
      assert.ok(n >= 2);
      for (let i = 0; i < n; i++) {
        await abreMais(page, "ipend");
        await page.locator('#ipend [data-aviso-dispensar][data-aviso-nivel="md"]').first().click();
        await ate(() => valoresGravados["config/avisos"] && valoresGravados["config/avisos"].lista.length === i + 1);
      }
      await ate(() => valoresGravados["config/avisos"] && valoresGravados["config/avisos"].lista.length === n);
      assert.equal(valoresGravados["config/avisos"].lista.length, n);
      assert.equal(await page.locator("#ipend .fala__balao").innerText(), "Tem 1 coisa para resolver primeiro.");
      assert.equal((await avisos(page, "ipend")).resumo, `${n} avisos dispensados`);
    });
  });

  it("sem grave, dispensar um aviso de atenção muda a conta da Pepita", async () => {
    const d = comLancamentos();
    d["meses/2026-12"] = { ...d["meses/2026-12"], saldoSantander: 100 };
    await comPagina({ rota: "#/inicio", docs: d }, async ({ page }) => {
      const fala = () => page.locator("#ipend .fala__balao").innerText();
      const antes = await fala();
      const m = antes.match(/^Tem (\d+) coisas? pedindo atenção\.$/);
      assert.ok(m, `sem grave, a Pepita fala da atenção: "${antes}"`);
      await abreMais(page, "ipend");
      await page.locator('#ipend [data-aviso-dispensar][data-aviso-nivel="md"]').first().click();
      await mensagem(page, "Aviso dispensado");
      const n = +m[1] - 1;
      assert.equal(await fala(), n === 0 ? "Nada grave para resolver." : n === 1 ? "Tem 1 coisa pedindo atenção." : `Tem ${n} coisas pedindo atenção.`);
    });
  });

  it("se o banco não gravar, o aviso volta e a mensagem diz o que houve", async () => {
    await comPagina({}, async ({ page, erros }) => {
      await page.route("**/rest/v1/docs**", (r) =>
        r.request().method() === "GET"
          ? r.fallback()
          : r.fulfill({ status: 500, contentType: "application/json", body: '{"message":"falhou"}' }),
      );
      const t = await primeiroDeAtencao(page, "ipend");
      await abreMais(page, "ipend");
      await xDe(page, "ipend", t).click();
      assert.match(await mensagem(page, "Não deu"), /Não deu para dispensar agora.*conexão/);
      const r = await avisos(page, "ipend");
      assert.ok(r.aVista.some((x) => x.includes(t)), "o aviso voltou para a lista");
      assert.deepEqual(r.dispensados, []);
      // O 500 foi provocado pelo teste: tira só ele da lista de erros do console.
      erros.splice(0, erros.length, ...erros.filter((e) => !e.includes("status of 500")));
    });
  });
});
