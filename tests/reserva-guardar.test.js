// Reserva (fase 5b): Guardar, Resgatar e Dividir entre os objetivos, e os registros de cada objetivo.
// Os registros dizem para qual objetivo foi o dinheiro; o total do mês continua vindo do extrato.
// Todos os números são inventados (tests/dados.js): Segurança tem 1.000, Curso 700, Passeio 300,
// Sofá 0 e há 1.000 sem objetivo.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comObjetivos } = require("./dados");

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
  const ctx = await abrirPagina(navegador, url, { rota: "#/reserva", docs: comObjetivos(), ...opcoes });
  try {
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const texto = (page, sel) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
const registros = (ctx) => Object.entries(ctx.valoresGravados).filter(([p]) => p.startsWith("reserva/"));
async function ate(cond) {
  for (let i = 0; i < 50 && !cond(); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}
const enviar = (page) => page.click("[data-form-reserva] [type=submit]");

describe("Guardar", () => {
  it("abre o formulário no topo da Reserva, com o foco no valor", () =>
    comPagina({}, async ({ page }) => {
      const botao = page.locator('#racoes [data-reserva-form="guardar"]');
      assert.equal(await botao.getAttribute("aria-expanded"), "false");
      await botao.click();
      assert.equal(await botao.getAttribute("aria-expanded"), "true");
      assert.equal(await texto(page, "#rform-t"), "Guardar na reserva");
      assert.equal(await page.evaluate(() => document.activeElement.id), "rf-valor");
      assert.equal(await page.inputValue("#rf-data"), "2026-12-11", "começa no dia de hoje");
    }));

  it("grava valor, objetivo e dia, e dá para desfazer", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#racoes [data-reserva-form="guardar"]');
      await page.fill("#rf-valor", "150,00");
      await page.selectOption("#rf-objetivo", "curso");
      await page.fill("#rf-data", "2026-12-05");
      await enviar(page);
      await page.waitForSelector("#rmsg [data-desfazer]");
      const novos = registros(ctx);
      assert.equal(novos.length, 1);
      assert.deepEqual(novos[0][1], { data: "2026-12-05", objetivo: "curso", valor: 150, tipo: "guardar" });
      assert.match(await texto(page, "#rmsg"), /R\$ 150,00 guardados em Curso\./);
      assert.equal(await page.locator("[data-form-reserva]").count(), 0, "o formulário fecha");
      await page.click("#rmsg [data-desfazer]");
      assert.ok(await ate(() => ctx.apagados.includes(novos[0][0])), "o desfazer apaga o registro");
    }));

  it("explica o erro no campo quando falta o valor ou o dia está errado", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#racoes [data-reserva-form="guardar"]');
      await enviar(page);
      assert.match(await texto(page, "[data-form-reserva]"), /Escreva quanto, como 100,00\./);
      assert.equal(await page.getAttribute("#rf-valor", "aria-invalid"), "true");
      assert.equal(await page.evaluate(() => document.activeElement.id), "rf-valor");
      await page.fill("#rf-valor", "100");
      await page.fill("#rf-data", "2027-01-10");
      await enviar(page);
      assert.match(await texto(page, "[data-form-reserva]"), /Escolha hoje ou um dia que já passou\./);
      await page.fill("#rf-data", "2026-01-10");
      await enviar(page);
      assert.match(await texto(page, "[data-form-reserva]"), /Os dados começam em março de 2026\./);
      assert.equal(registros(ctx).length, 0, "nada é gravado com erro");
    }));

  it("Cancelar e Esc fecham sem gravar e devolvem o foco ao botão", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#racoes [data-reserva-form="guardar"]');
      await page.click("[data-cancelar-reserva]");
      assert.equal(await page.locator("[data-form-reserva]").count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.reservaForm), "guardar");
      await page.click('#racoes [data-reserva-form="resgatar"]');
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("[data-form-reserva]").count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.reservaForm), "resgatar");
      assert.equal(registros(ctx).length, 0);
    }));
});

describe("Resgatar", () => {
  it("mostra quanto cada objetivo tem e grava o valor como saída", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#racoes [data-reserva-form="resgatar"]');
      assert.equal(await texto(page, "#rform-t"), "Resgatar da reserva");
      assert.match(await texto(page, '#rf-objetivo option[value="seg"]'), /Segurança \(tem R\$ 1\.000,00\)/);
      await page.fill("#rf-valor", "200");
      await enviar(page);
      await page.waitForSelector("#rmsg [data-desfazer]");
      const [[, dado]] = registros(ctx);
      assert.deepEqual(dado, { data: "2026-12-11", objetivo: "seg", valor: -200, tipo: "resgatar" });
      assert.match(await texto(page, "#rmsg"), /R\$ 200,00 resgatados de Segurança\./);
    }));

  it("não deixa resgatar mais do que o objetivo tem", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#racoes [data-reserva-form="resgatar"]');
      await page.selectOption("#rf-objetivo", "passeio");
      await page.fill("#rf-valor", "400");
      await enviar(page);
      assert.match(await texto(page, "[data-form-reserva]"), /Passeio tem R\$ 300,00\. Resgate até esse valor\./);
      assert.equal(registros(ctx).length, 0);
    }));

  it("o resgatado do ano diz de qual objetivo saiu", () =>
    comPagina({}, async ({ page }) => {
      assert.match(await texto(page, "#rsaldo"), /Resgatado em 2026 R\$ 200,00 em maio, de Segurança/);
    }));
});

describe("Dividir entre os objetivos", () => {
  it("aparece quando há dinheiro sem objetivo e mostra quanto falta dividir", () =>
    comPagina({}, async ({ page }) => {
      await page.click('#rsaldo [data-reserva-form="dividir"]');
      assert.equal(await texto(page, "#rform-t"), "Dividir entre os objetivos");
      assert.equal(await page.locator('[data-form-reserva] input[id^="rf-p-"]').count(), 4, "um campo por objetivo");
      assert.equal(await texto(page, "#rf-resto"), "Falta dividir R$ 1.000,00.");
      await page.fill("#rf-p-seg", "600");
      assert.equal(await texto(page, "#rf-resto"), "Falta dividir R$ 400,00.");
      await page.fill("#rf-p-curso", "600");
      assert.match(await texto(page, "#rf-resto"), /R\$ 200,00/);
    }));

  it("não deixa dividir mais do que está sem objetivo", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#rsaldo [data-reserva-form="dividir"]');
      await page.fill("#rf-p-seg", "800");
      await page.fill("#rf-p-curso", "300");
      await enviar(page);
      assert.match(await texto(page, "[data-form-reserva]"), /Isso passa R\$ 100,00 do que está sem objetivo \(R\$ 1\.000,00\)\./);
      await page.fill("#rf-p-seg", "");
      await page.fill("#rf-p-curso", "");
      await enviar(page);
      assert.match(await texto(page, "[data-form-reserva]"), /Escreva quanto vai para pelo menos um objetivo\./);
      assert.equal(registros(ctx).length, 0);
    }));

  it("grava um registro por objetivo, com o dia de hoje", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#rsaldo [data-reserva-form="dividir"]');
      await page.fill("#rf-p-seg", "600");
      await page.fill("#rf-p-sofa", "400");
      await enviar(page);
      await page.waitForSelector("#rmsg [data-desfazer]");
      const dados = registros(ctx).map(([, d]) => d).sort((a, b) => a.objetivo.localeCompare(b.objetivo));
      assert.deepEqual(dados, [
        { data: "2026-12-11", objetivo: "seg", valor: 600, tipo: "dividir" },
        { data: "2026-12-11", objetivo: "sofa", valor: 400, tipo: "dividir" },
      ]);
      assert.match(await texto(page, "#rmsg"), /R\$ 1\.000,00 divididos entre 2 objetivos\./);
    }));
});

describe("registros de cada objetivo", () => {
  it("o cartão lista os registros e dá para apagar um, com desfazer", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      const seg = page.locator('.res__obj:has(h3:text-is("Segurança"))');
      await seg.locator(".res__movs summary").click();
      assert.match(await texto(page, '.res__obj:has(h3:text-is("Segurança")) .res__movs summary'), /Ver os 2 registros/);
      await seg.locator('[data-apagar-mov="m4"]').click();
      await page.waitForSelector("#romsg [data-desfazer]");
      assert.ok(ctx.apagados.includes("reserva/m4"));
      assert.match(await texto(page, "#romsg"), /Registro de R\$ 200,00 em Segurança apagado\./);
      await page.click("#romsg [data-desfazer]");
      assert.ok(await ate(() => ctx.valoresGravados["reserva/m4"]), "o desfazer grava o registro de volta");
      assert.equal(ctx.valoresGravados["reserva/m4"].valor, -200);
    }));

  it("sem objetivos, Guardar pede para criar um objetivo primeiro", () => {
    const docs = comObjetivos();
    delete docs["config/objetivos"];
    for (const p of Object.keys(docs)) if (p.startsWith("reserva/")) delete docs[p];
    return comPagina({ docs }, async ({ page }) => {
      await page.click('#racoes [data-reserva-form="guardar"]');
      assert.match(await texto(page, "#rform"), /Crie um objetivo primeiro/);
      assert.equal(await page.locator("#rform [data-form-reserva] #rf-valor").count(), 0);
    });
  });
});

describe("no celular", () => {
  it("os botões e o formulário cabem em 390px, sem rolar para o lado", () =>
    comPagina({ largura: 390, altura: 844 }, async ({ page }) => {
      await page.click('#racoes [data-reserva-form="resgatar"]');
      const largura = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(largura <= 390, `a página tem ${largura}px de largura`);
      for (const sel of ['#racoes [data-reserva-form="guardar"]', "[data-form-reserva] [type=submit]"]) {
        const caixa = await page.locator(sel).boundingBox();
        assert.ok(caixa.height >= 44, `${sel} tem ${caixa.height}px de altura`);
      }
    }));
});
