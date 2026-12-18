// O resumo do ano no Início e a tela Ano (resultado de cada mês, entradas e saídas, já comprometido, renda prevista).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { docs, comRendaPrevista, comMesNegativo } = require("./dados");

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

  it("leva até a tela Ano", () =>
    comPagina({ docs }, async ({ page }) => {
      await page.click('#v-inicio a[href="#/ano"]');
      await page.waitForFunction(() => document.querySelector('[data-view="ano"]').offsetParent);
      assert.equal(await page.evaluate(() => location.hash), "#/ano");
    }));
});

const noAno = (opcoes, teste) => comPagina({ rota: "#/ano", ...opcoes }, teste);

describe("tela Ano: topo", () => {
  it("o h1 é Ano, com o período e o alternador de anos", () =>
    noAno({ docs }, async ({ page }) => {
      assert.equal(await texto(page, "#v-ano h1"), "Ano");
      assert.equal(await texto(page, "#aperiodo"), "Março a dezembro de 2026 · dezembro em andamento");
      const anos = await page.$$eval("#aanos button", (b) => b.map((x) => `${x.textContent}${x.getAttribute("aria-pressed") === "true" ? "*" : ""}`));
      assert.deepEqual(anos, ["2026*", "2027"]);
    }));

  it("trocar o ano muda a tela, e um ano sem números diz isso em vez de mostrar zero", () =>
    noAno({ docs }, async ({ page }) => {
      await page.click('#aanos button[data-y="2027"]');
      assert.match(await texto(page, "#aperiodo"), /Sem meses fechados em 2027/);
      assert.match(await texto(page, "#ares"), /Ainda não há meses fechados/);
      assert.equal(await page.getAttribute("#ares .fala__pepita", "src"), "pepita/neutra.svg");
      assert.match(await texto(page, "#afluxo"), /Sem meses fechados em 2027/);
      assert.equal(await page.locator("#ares .coluna").count(), 0);
    }));
});

describe("tela Ano: entradas e saídas", () => {
  it("desenha a diferença: um trecho 'sobrou' quando entrou mais do que saiu", () =>
    noAno({ docs }, async ({ page }) => {
      const dif = page.locator("#afluxo .fluxo__trilho .fluxo__parte--sobrou");
      assert.equal(await dif.count(), 1);
      assert.match(await dif.getAttribute("title"), /Sobrou: R\$\s?7\.150/);
      assert.match(await texto(page, "#afluxo .fluxo__diferenca"), /Sobrou R\$\s?7\.150,00 no ano \(24% do que entrou\)/);
      assert.equal(await page.locator("#afluxo .fluxo__trilho .fluxo__parte--faltou").count(), 0);
      assert.match(await texto(page, "#ano-fluxo-t"), /Entradas e saídas de 2026/);
    }));

  it("desenha um trecho 'faltou' quando saiu mais do que entrou", () =>
    noAno({ docs: { ...docs, "meses/2026-03": { ...docs["meses/2026-03"], santander: 90000 } } }, async ({ page }) => {
      assert.equal(await page.locator("#afluxo .fluxo__trilho .fluxo__parte--faltou").count(), 1);
      assert.equal(await page.locator("#afluxo .fluxo__trilho .fluxo__parte--sobrou").count(), 0);
      assert.match(await texto(page, "#afluxo .fluxo__diferenca"), /Faltou R\$/);
    }));

  it("as saídas são divididas por banco, e o nome do banco aparece junto da cor", () =>
    noAno({ docs }, async ({ page }) => {
      const saidas = await page.getAttribute("#afluxo .fluxo__linha:nth-child(2) .fluxo__trilho", "aria-label");
      assert.match(saidas, /^Saídas: Santander, cartão R\$/);
      assert.match(await texto(page, "#afluxo .legenda"), /Santander.*Inter.*Banco do Brasil/);
    }));
});

describe("tela Ano: resultado de cada mês", () => {
  it("tem escala, linha do zero e o valor escrito em cada mês", () =>
    noAno({ docs, largura: 1280 }, async ({ page }) => {
      assert.equal(await page.locator("#ares .coluna").count(), 10);
      assert.ok((await page.locator("#ares .colunas__marca").count()) >= 3, "poucas marcas na escala");
      assert.equal(await page.locator("#ares .colunas__linha--zero").count(), 1);
      for (const v of await page.locator("#ares .coluna__valor").allTextContents()) assert.match(v, /R\$/);
    }));

  it("a altura das barras é proporcional ao valor e fica acima/abaixo do zero", () =>
    noAno({ docs: comMesNegativo(), largura: 1280 }, async ({ page }) => {
      const m = await page.evaluate(() => {
        const zero = document.querySelector("#ares .colunas__linha--zero").getBoundingClientRect().top;
        return [...document.querySelectorAll("#ares .coluna")].map((b) => {
          const r = b.querySelector(".coluna__barra").getBoundingClientRect();
          return { k: b.dataset.k, alt: r.height, acima: r.bottom <= zero + 2, abaixo: r.top >= zero - 2, val: b.querySelector(".coluna__valor").textContent };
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

  it("a Pepita resume o ano e muda de cara quando um mês fecha no vermelho", async () => {
    await noAno({ docs }, async ({ page }) => {
      assert.equal(await page.getAttribute("#ares .fala__pepita", "src"), "pepita/feliz.svg");
      assert.match(await texto(page, "#ares .fala__balao"), /Sobrou dinheiro em todos os 10 meses/);
    });
    await noAno({ docs: comMesNegativo() }, async ({ page }) => {
      assert.equal(await page.getAttribute("#ares .fala__pepita", "src"), "pepita/surpresa.svg");
      assert.match(await texto(page, "#ares .fala__balao"), /Sobrou dinheiro em 9 de 10 meses\. Julho fechou no vermelho\./);
    });
  });

  it("um mês sem números no meio do ano aparece como 'sem extrato', nunca como zero", () =>
    noAno({ docs: Object.fromEntries(Object.entries(docs).filter(([k]) => k !== "meses/2026-05")) }, async ({ page }) => {
      const mai = page.locator('#ares .coluna[data-k="2026-05"]');
      assert.equal(await mai.count(), 1);
      assert.match(await mai.getAttribute("class"), /coluna--sem-dados/);
      assert.match(await mai.getAttribute("aria-label"), /sem extrato/);
      assert.match(await texto(page, "#aperiodo"), /sem números de maio/);
    }));

  it("no celular vira uma lista de barras horizontais, com linhas de 44px e valores à direita", () =>
    noAno({ docs, largura: 390 }, async ({ page }) => {
      const linhas = await page.$$eval("#ares .coluna", (bs) => bs.map((b) => {
        const r = b.getBoundingClientRect();
        const v = b.querySelector(".coluna__valor").getBoundingClientRect();
        const m = b.querySelector(".coluna__mes").getBoundingClientRect();
        return { alt: r.height, valorADireita: v.left > m.left + 60 };
      }));
      assert.equal(linhas.length, 10);
      for (const l of linhas) {
        assert.ok(l.alt >= 44, `linha com ${l.alt}px`);
        assert.ok(l.valorADireita);
      }
    }));

  it("clicar numa coluna abre o mês", () =>
    noAno({ docs, largura: 1280 }, async ({ page }) => {
      await page.click('#ares .coluna[data-k="2026-05"]');
      await page.waitForFunction(() => document.querySelector('[data-view="mes"]').offsetParent);
      assert.match(await texto(page, "#mlabel"), /Maio 2026/);
    }));

  it("mês em andamento é listrado e explica", () =>
    noAno({ docs }, async ({ page }) => {
      assert.equal(await page.locator('#ares .coluna--previsto[data-k="2026-12"]').count(), 1);
      assert.match(await page.getAttribute('#ares .coluna[data-k="2026-12"]', "aria-label"), /em andamento/);
      assert.match(await texto(page, "#ares .nota-previsto"), /dezembro está em andamento/);
    }));
});

describe("tela Ano: já comprometido", () => {
  it("lista os 6 próximos meses, cada um com total, barra e o que tem dentro; só o primeiro aberto", () =>
    noAno({ docs }, async ({ page }) => {
      assert.equal(await page.locator("#acomp details.linha-detalhe").count(), 6);
      assert.equal(await page.locator("#acomp details.linha-detalhe[open]").count(), 1);
      const primeiro = await texto(page, "#acomp details.linha-detalhe >> nth=0");
      assert.match(primeiro, /Janeiro 2027/);
      assert.match(primeiro, /R\$/);
      assert.equal(await page.locator("#acomp .medidor__trilho").count(), 6);
    }));

  it("cada compromisso mostra o banco, e as parcelas dizem qual é", () =>
    noAno({ docs }, async ({ page }) => {
      const compra = page.locator("#acomp details.linha-detalhe").first().locator(".lancamento", { hasText: "Compra" });
      assert.equal(await compra.locator(".lancamento__meta").textContent(), "Parcela 7 de 12 · Inter, cartão");
      assert.match(await compra.locator(".lancamento__valor").textContent(), /R\$\s?75,00/);
      assert.equal(await compra.locator(".marca-banco.banco--inter").count(), 1);
      assert.doesNotMatch(await texto(page, "#acomp"), /~/);
    }));

  it("os detalhes dos outros meses só aparecem ao abrir", () =>
    noAno({ docs }, async ({ page }) => {
      const fev = page.locator("#acomp details.linha-detalhe").nth(1);
      assert.equal(await fev.locator(".lancamentos").isVisible(), false);
      await fev.locator("summary").click();
      assert.equal(await fev.locator(".lancamentos").isVisible(), true);
    }));

  it("o aviso do Mês leva até aqui", () =>
    comPagina({ docs, rota: "#/mes" }, async ({ page }) => {
      const link = page.locator('#malerts a[href="#ano-comprometido"]');
      assert.ok((await link.count()) >= 1, "o aviso de comprometido não aponta para a tela Ano");
    }));
});

describe("renda prevista (N2): o que não tem comprovante aparece como previsto", () => {
  it("o resumo avisa quanto da renda do ano é prevista", () =>
    comPagina({ docs: comRendaPrevista() }, async ({ page }) => {
      assert.match(await texto(page, "#gaviso"), /Inclui R\$\s?2\.900 de renda prevista/);
      assert.match(await texto(page, "#gapoio"), /R\$\s?2\.900 previstos/);
    }));

  it("as entradas do Ano têm um trecho listrado e a nota de previsto", () =>
    noAno({ docs: comRendaPrevista() }, async ({ page }) => {
      assert.equal(await page.locator("#afluxo .fluxo__linha:first-child .listrado-previsto").count(), 1, "trecho previsto na barra Entradas");
      assert.match(await texto(page, "#afluxo .nota-previsto"), /Previsto: R\$\s?2\.900,00 de renda/);
    }));

  it("o mês correspondente fica listrado no gráfico", () =>
    noAno({ docs: comRendaPrevista() }, async ({ page }) => {
      assert.equal(await page.locator('#ares .coluna--previsto[data-k="2026-06"]').count(), 1);
      assert.match(await page.getAttribute('#ares .coluna[data-k="2026-06"]', "aria-label"), /renda prevista/);
    }));

  it("a tela Mês mostra a mesma informação", () =>
    noAno({ docs: comRendaPrevista() }, async ({ page }) => {
      await page.click('#ares .coluna[data-k="2026-06"]');
      await page.waitForFunction(() => document.querySelector('[data-view="mes"]').offsetParent);
      assert.match(await texto(page, "#mstat"), /renda prevista/);
    }));

  it("sem nada previsto, não aparece aviso de renda prevista", () =>
    noAno({ docs }, async ({ page }) => {
      assert.doesNotMatch(await texto(page, "#gaviso"), /renda prevista/);
      assert.equal(await page.locator("#afluxo .listrado-previsto").count(), 0);
    }));
});
