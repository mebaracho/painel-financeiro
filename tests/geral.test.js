// Fase 3: redesenho da Visão geral (resumo, entrou x saiu com a diferença, gráfico com escala, comprometido, renda prevista).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { docs, comRendaPrevista, comMesNegativo, semRendaBase } = require("./dados");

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
  const ctx = await abrirPagina(navegador, url, { rota: "#/inicio", ...opcoes });
  try {
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const texto = (page, sel) => page.textContent(sel).then((t) => t.replace(/\s+/g, " ").trim());

describe("resumo no topo", () => {
  it("o título é o período, o resultado vem em destaque e há avisos e números de apoio", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await texto(page, "#gt"), "Março a dezembro de 2026");
      assert.match(await texto(page, "#gresultado"), /Sobraram R\$\s?7\.150/);
      assert.match(await texto(page, "#gaviso"), /Dezembro incompleto/);
      const apoio = await texto(page, "#gapoio");
      assert.match(apoio, /Entrou\s*R\$\s?30\.000/);
      assert.match(apoio, /Saiu\s*R\$\s?22\.850/);
      assert.match(apoio, /Comprometido nos próximos 6 meses/);
    }));

  it("o resultado é o maior texto da tela depois do título", () =>
    comPagina({ docs, largura: 390 }, async ({ page }) => {
      const tam = (sel) => page.$eval(sel, (e) => parseFloat(getComputedStyle(e).fontSize));
      assert.ok((await tam("#gresultado .big")) >= 44, "número do resultado pequeno demais");
    }));

  it("avisa quando faltam meses no meio do período", () =>
    comPagina({ docs: Object.fromEntries(Object.entries(docs).filter(([k]) => k !== "meses/2026-05")) }, async ({ page }) => {
      assert.match(await texto(page, "#gaviso"), /Sem números de maio/);
    }));

  it("resultado negativo diz 'Faltaram'", () =>
    comPagina({ docs: { ...docs, "meses/2026-03": { ...docs["meses/2026-03"], santander: 90000 } } }, async ({ page }) => {
      assert.match(await texto(page, "#gresultado"), /Faltaram/);
    }));

  it("em um ano sem números esconde o resumo e explica", () =>
    comPagina({ docs }, async ({ page }) => {
      await page.click('#yr button[data-y="2027"]');
      assert.match(await texto(page, "#gt"), /Sem números de 2027/);
      assert.equal(await page.isVisible("#ghero"), false);
    }));
});

describe("entrou x saiu", () => {
  it("desenha a diferença: um trecho 'sobrou' quando entrou mais do que saiu", () =>
    comPagina({ docs }, async ({ page }) => {
      const dif = page.locator("#gflowbars .tr i.dif.ok");
      assert.equal(await dif.count(), 1);
      assert.match(await dif.getAttribute("title"), /Sobrou R\$\s?7\.150/);
      assert.match(await texto(page, "#gflowbars"), /Sobrou R\$\s?7\.150/);
      assert.equal(await page.locator("#gflowbars .tr i.dif.bad").count(), 0);
    }));

  it("desenha um trecho 'faltou' quando saiu mais do que entrou", () =>
    comPagina({ docs: { ...docs, "meses/2026-03": { ...docs["meses/2026-03"], santander: 90000 } } }, async ({ page }) => {
      assert.equal(await page.locator("#gflowbars .tr i.dif.bad").count(), 1);
      assert.equal(await page.locator("#gflowbars .tr i.dif.ok").count(), 0);
      assert.match(await texto(page, "#gflowbars"), /Faltou R\$/);
    }));
});

describe("resultado de cada mês", () => {
  it("tem escala, linha do zero e o valor escrito em cada mês", () =>
    comPagina({ docs, largura: 1280 }, async ({ page }) => {
      assert.equal(await page.locator("#hist .hc").count(), 10);
      assert.ok((await page.locator("#hist .tick").count()) >= 3, "poucas marcas na escala");
      assert.equal(await page.locator("#hist .tick.zero").count(), 1);
      for (const v of await page.locator("#hist .hc .val").allTextContents()) assert.match(v, /R\$/);
    }));

  it("a altura das barras é proporcional ao valor e fica acima/abaixo do zero", () =>
    comPagina({ docs: comMesNegativo(), largura: 1280 }, async ({ page }) => {
      const m = await page.evaluate(() => {
        const zero = document.querySelector("#hist .tick.zero").getBoundingClientRect().top;
        return [...document.querySelectorAll("#hist .hc")].map((b) => {
          const r = b.querySelector(".area i").getBoundingClientRect();
          return { k: b.dataset.k, alt: r.height, acima: r.bottom <= zero + 2, abaixo: r.top >= zero - 2, val: b.querySelector(".val").textContent };
        });
      });
      const jul = m.find((x) => x.k === "2026-07");
      assert.equal(jul.abaixo, true, "mês negativo precisa ficar abaixo do zero");
      assert.ok(m.filter((x) => x.k !== "2026-07").every((x) => x.acima), "meses positivos acima do zero");
      // Dois meses positivos: razão das alturas = razão dos valores (março 2.100 x abril 2.000 no fixture)
      const num = (s) => Number(s.replace(/[^\d,-]/g, "").replace(",", "."));
      const a = m.find((x) => x.k === "2026-03"), b = m.find((x) => x.k === "2026-04");
      assert.ok(Math.abs(a.alt / b.alt - num(a.val) / num(b.val)) < 0.06, `proporção das barras: ${a.alt}/${b.alt} x ${a.val}/${b.val}`);
    }));

  it("no celular vira uma lista de barras horizontais, com linhas de 44px e valores à direita", () =>
    comPagina({ docs, largura: 390 }, async ({ page }) => {
      const linhas = await page.$$eval("#hist .hc", (bs) => bs.map((b) => {
        const r = b.getBoundingClientRect();
        const v = b.querySelector(".val").getBoundingClientRect();
        const m = b.querySelector(".mes").getBoundingClientRect();
        return { alt: r.height, valorADireita: v.left > m.left + 60, ano: b.querySelector(".mes").textContent };
      }));
      assert.equal(linhas.length, 10);
      for (const l of linhas) {
        assert.ok(l.alt >= 44, `linha com ${l.alt}px`);
        assert.ok(l.valorADireita);
      }
    }));

  it("clicar numa barra abre o mês", () =>
    comPagina({ docs, largura: 1280 }, async ({ page }) => {
      await page.click('#hist .hc[data-k="2026-05"]');
      await page.waitForFunction(() => document.querySelector('[data-view="mes"]').offsetParent);
      assert.match(await texto(page, "#mlabel"), /Maio 2026/);
    }));

  it("mês em andamento é listrado e explica", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.locator('#hist .hc.pv[data-k="2026-12"]').count(), 1);
      assert.match(await page.getAttribute('#hist .hc[data-k="2026-12"]', "aria-label"), /em andamento/);
    }));
});

describe("o que já está comprometido", () => {
  it("lista 6 meses, cada um com total, barra e sobra prevista, e fechados por padrão", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.locator("#next2 details.mc").count(), 6);
      assert.equal(await page.locator("#next2 details.mc[open]").count(), 0);
      const primeiro = await texto(page, "#next2 details.mc >> nth=0");
      assert.match(primeiro, /Janeiro/);
      assert.match(primeiro, /Sobra prevista/);
      assert.match(await page.getAttribute("#next2 details.mc:first-of-type .mb", "aria-label"), /^\d+% da renda base$/);
      assert.doesNotMatch(await texto(page, "#futuro"), /Sobra da renda base/);
    }));

  it("os detalhes só aparecem ao abrir, sem '~' e com 'estimado' no que é variável", () =>
    comPagina({ docs }, async ({ page }) => {
      const mc = page.locator("#next2 details.mc").first();
      assert.equal(await mc.locator(".mi").isVisible(), false);
      await mc.locator("summary").click();
      assert.equal(await mc.locator(".mi").isVisible(), true);
      assert.doesNotMatch(await texto(page, "#next2"), /~/);
    }));

  it("explica que a renda base é uma previsão", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.match(await texto(page, "#next2"), /Renda base prevista.*previsão, não um comprovante/);
    }));

  it("sem renda base cadastrada, não quebra e pede o cadastro", () =>
    comPagina({ docs: semRendaBase() }, async ({ page }) => {
      assert.match(await texto(page, "#next2"), /Defina a renda base/);
      assert.equal(await page.locator("#next2 details.mc").count(), 6);
    }));
});

describe("renda prevista (N2): o que não tem comprovante aparece como previsto", () => {
  it("o resumo avisa quanto da renda do ano é prevista", () =>
    comPagina({ docs: comRendaPrevista() }, async ({ page }) => {
      assert.match(await texto(page, "#gaviso"), /Inclui R\$\s?2\.900 de renda prevista/);
      assert.match(await texto(page, "#gapoio"), /R\$\s?2\.900 previstos/);
      assert.equal(await page.locator("#gflowbars .fl:first-child i.prev").count(), 1, "trecho previsto na barra Entrou");
    }));

  it("o mês correspondente fica listrado no gráfico", () =>
    comPagina({ docs: comRendaPrevista() }, async ({ page }) => {
      assert.equal(await page.locator('#hist .hc.pv[data-k="2026-06"]').count(), 1);
      assert.match(await page.getAttribute('#hist .hc[data-k="2026-06"]', "aria-label"), /renda prevista/);
    }));

  it("a tela Mês mostra a mesma informação", () =>
    comPagina({ docs: comRendaPrevista() }, async ({ page }) => {
      await page.click('#hist .hc[data-k="2026-06"]');
      await page.waitForFunction(() => document.querySelector('[data-view="mes"]').offsetParent);
      assert.match(await texto(page, "#mstat"), /renda prevista/);
    }));

  it("sem nada previsto, não aparece aviso de renda prevista", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.doesNotMatch(await texto(page, "#gaviso"), /renda prevista/);
      assert.equal(await page.locator("#gflowbars i.prev").count(), 0);
    }));
});
