// Tela Reserva (fase 5a): quanto tem guardado, os objetivos (com meta, prazo e plano), o que está
// sem objetivo e o histórico do ano. Todos os números são inventados (tests/dados.js).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comLancamentos, comObjetivos } = require("./dados");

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
const visivel = (page, sel) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
const cartao = (page, nome) => visivel(page, `.res__obj:has(h3:text-is("${nome}"))`);
async function gravado(page, ctx) {
  await page.waitForFunction(() => !document.querySelector("[data-form-objetivo]"));
  return ctx.valoresGravados["config/objetivos"];
}

describe("tela Reserva", () => {
  it("entra no menu, com endereço próprio e um h1", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(await page.locator('.navegacao--lateral a[href="#/reserva"]').count(), 1);
      assert.equal(await page.locator('.navegacao--barra a[href="#/reserva"]').count(), 1);
      assert.equal(await page.locator('.navegacao--barra .navegacao__item').count(), 4, "no celular, 4 telas como no desenho");
      assert.equal(await page.title(), "Reserva · Pepita");
      assert.equal(await page.locator("#v-reserva h1").textContent(), "Reserva");
      assert.equal(await page.getAttribute('.navegacao--lateral a[href="#/reserva"]', "aria-current"), "page");
    }));

  it("o total vem do extrato, com o guardado no mês, o plano, o resgatado e o que está sem objetivo", () =>
    comPagina({}, async ({ page }) => {
      const t = await visivel(page, "#rsaldo");
      assert.match(t, /Na reserva, nos 4 objetivos R\$\s?3\.000,00 saldo de dezembro 2026/);
      assert.match(t, /Guardado em dezembro R\$\s?100,00 de R\$\s?300,00 do plano/);
      assert.match(t, /Resgatado em 2026 R\$\s?200,00 em maio/);
      assert.match(t, /Sem objetivo R\$\s?1\.000,00 ainda não dividido entre os objetivos/);
    }));

  it("a Pepita diz quem está no ritmo e quem precisa de mais", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(await page.getAttribute("#rsaldo .fala__pepita", "src"), "pepita/surpresa.svg");
      assert.match(await visivel(page, "#rsaldo .fala__balao"), /^Curso está no ritmo\. Passeio precisa de mais por mês para chegar a tempo\.$/);
    }));
});

describe("objetivos", () => {
  it("a meta de 6 meses é calculada com a média do que saiu nos meses fechados", () =>
    comPagina({}, async ({ page }) => {
      const t = await cartao(page, "Segurança");
      assert.match(t, /6 meses do que sai em média \(R\$\s?2\.260,00 por mês\)/);
      assert.match(t, /R\$\s?1\.000,00 de R\$\s?13\.560,00 Prioridade Sem prazo/);
      assert.match(t, /7% guardado · R\$\s?150,00 por mês/);
      assert.match(t, /Hoje cobre 13 dias sem renda\. Com R\$\s?150,00 por mês, completa em dezembro de 2033\./);
    }));

  it("cada objetivo mostra o ícone escolhido", () =>
    comPagina({}, async ({ page }) => {
      const icones = await page.$$eval(".res__obj .res__obj-icone svg", (svgs) => svgs.map((x) => x.querySelectorAll("path,circle").length));
      assert.equal(icones.length, 4);
      assert.ok(icones.every((q) => q > 0), "ícone vazio");
    }));

  it("no ritmo, abaixo do ritmo e sem prazo; Fora do prazo não existe mais", () =>
    comPagina({}, async ({ page }) => {
      const curso = await cartao(page, "Curso");
      assert.match(curso, /Até junho de 2027/);
      assert.match(curso, /R\$\s?700,00 de R\$\s?1\.000,00 No ritmo/);
      assert.match(curso, /Com R\$\s?100,00 por mês, chega em março de 2027\./);
      const passeio = await cartao(page, "Passeio");
      assert.match(passeio, /Abaixo do ritmo/);
      assert.doesNotMatch(passeio, /Fora do prazo/);
      assert.match(passeio, /só chega em outubro de 2034\. Para chegar em dezembro de 2027, guarde R\$\s?392,00 por mês\./);
      assert.equal(await page.locator('.res__obj:has(h3:text-is("Passeio")) .medidor--aviso').count(), 1);
      const sofa = await cartao(page, "Sofá");
      assert.match(sofa, /Prazo a definir/);
      assert.match(sofa, /Sem prazo/);
      assert.match(sofa, /sem plano por mês/);
      assert.match(sofa, /Use o lápis para combinar quanto guardar por mês\./);
    }));

  it("quem chega na meta deixa a Pepita apaixonada", () => {
    const d = comObjetivos();
    d["reserva/m5"] = { data: "2026-07-10", objetivo: "curso", valor: 300 };
    return comPagina({ docs: d }, async ({ page }) => {
      assert.equal(await page.getAttribute("#rsaldo .fala__pepita", "src"), "pepita/apaixonada.svg");
      assert.match(await visivel(page, "#rsaldo .fala__balao"), /Curso chegou na meta!/);
      assert.match(await cartao(page, "Curso"), /Chegou na meta/);
    });
  });

  it("se os objetivos passam do extrato, a Pepita avisa e o Sem objetivo fica negativo", () => {
    const d = comObjetivos();
    d["reserva/m5"] = { data: "2026-07-10", objetivo: "sofa", valor: 1500 };
    return comPagina({ docs: d }, async ({ page }) => {
      assert.match(await visivel(page, "#rsaldo .fala__balao"), /somam R\$\s?500,00 a mais do que o extrato/);
      assert.match(await visivel(page, "#rsaldo"), /Sem objetivo R\$\s?500,00 os objetivos passam do extrato/);
    });
  });

  it("sem objetivos: a tela diz o que fazer, e nada vira zero", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      assert.equal(await page.getAttribute("#rsaldo .fala__pepita", "src"), "pepita/neutra.svg");
      assert.match(await visivel(page, "#rsaldo"), /Na reserva sem extrato/);
      assert.match(await visivel(page, "#robjs"), /Nenhum objetivo ainda/);
      assert.equal(await page.locator('[data-editar-objetivo="novo"]').count(), 1);
    }));
});

describe("criar, mudar e apagar objetivos", () => {
  it("Novo objetivo confere os campos antes de gravar", () =>
    comPagina({}, async ({ page, gravados }) => {
      await page.click('[data-editar-objetivo="novo"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), "ob-nome");
      await page.click("[data-form-objetivo] [type=submit]");
      assert.match(await visivel(page, "#ob-nome-erro"), /Escreva um nome/);
      assert.match(await visivel(page, "#ob-meta-erro"), /Escreva quanto quer juntar/);
      assert.equal(await page.getAttribute("#ob-nome", "aria-invalid"), "true");
      assert.equal(await page.evaluate(() => document.activeElement.id), "ob-nome");
      await page.fill("#ob-nome", "Bicicleta");
      await page.fill("#ob-meta", "800");
      await page.selectOption("#ob-prazo-mes", "06");
      await page.selectOption("#ob-prazo-ano", "2026");
      await page.click("[data-form-objetivo] [type=submit]");
      assert.match(await visivel(page, "#ob-prazo-erro"), /Escolha um mês depois de dezembro de 2026/);
      assert.equal(await page.inputValue("#ob-nome"), "Bicicleta", "o que foi digitado continua no campo");
      assert.ok(!gravados.includes("config/objetivos"));
    }));

  it("criar grava o objetivo com o plano a partir do mês seguinte, e dá para desfazer", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar-objetivo="novo"]');
      await page.fill("#ob-nome", "Bicicleta");
      await page.selectOption("#ob-icone", "car");
      await page.fill("#ob-meta", "800");
      await page.selectOption("#ob-prazo-mes", "06");
      await page.selectOption("#ob-prazo-ano", "2027");
      await page.fill("#ob-plano", "120");
      await page.click("[data-form-objetivo] [type=submit]");
      const g = await gravado(page, ctx);
      const novo = g.lista.find((o) => o.nome === "Bicicleta");
      assert.equal(g.lista.length, 5);
      assert.deepEqual(
        { icone: novo.icone, meta: novo.meta, prazo: novo.prazo, seisMeses: novo.seisMeses, planos: novo.planos },
        { icone: "car", meta: 800, prazo: "2027-06", seisMeses: false, planos: [{ de: "2027-01", valor: 120 }] },
      );
      assert.match(await visivel(page, "#romsg"), /Objetivo Bicicleta criado\. Desfazer/);
      assert.match(await cartao(page, "Bicicleta"), /R\$\s?0,00 de R\$\s?800,00/);
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Mudar o objetivo Bicicleta");
      await page.click("#romsg button");
      await page.waitForFunction(() => !document.querySelector('.res__obj h3') || ![...document.querySelectorAll(".res__obj h3")].some((h) => h.textContent === "Bicicleta"));
      assert.equal(ctx.valoresGravados["config/objetivos"].lista.length, 4);
    }));

  it("6 meses do que sai esconde a meta e o prazo", () =>
    comPagina({}, async ({ page }) => {
      await page.click('[data-editar-objetivo="novo"]');
      await page.fill("#ob-nome", "Outra segurança");
      await page.selectOption("#ob-tipo", "seis");
      assert.equal(await page.isHidden("#ob-meta-campo"), true);
      assert.equal(await page.isHidden("#ob-prazo-grupo"), true);
      assert.match(await visivel(page, "#ob-seis-ajuda"), /calculada sozinha/);
      assert.equal(await page.inputValue("#ob-nome"), "Outra segurança", "trocar o tipo não apaga o nome");
      assert.equal(await page.evaluate(() => document.activeElement.id), "ob-tipo");
    }));

  it("mudar o plano vale do mês seguinte; o mês de hoje não muda", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar-objetivo="curso"]');
      assert.equal(await page.inputValue("#ob-nome"), "Curso");
      assert.equal(await page.inputValue("#ob-meta"), "1000");
      assert.match(await visivel(page, "#ob-plano-ajuda"), /Hoje é R\$\s?100,00\. O valor novo vale a partir de janeiro de 2027; dezembro não muda\./);
      await page.fill("#ob-plano", "200");
      await page.click("[data-form-objetivo] [type=submit]");
      const g = await gravado(page, ctx);
      assert.deepEqual(g.lista.find((o) => o.id === "curso").planos, [{ de: "2026-01", valor: 100 }, { de: "2027-01", valor: 200 }]);
      assert.match(await cartao(page, "Curso"), /R\$\s?100,00 por mês/, "dezembro continua com o plano de antes");
    }));

  it("deixar o plano em branco não muda o plano", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar-objetivo="curso"]');
      await page.fill("#ob-nome", "Curso de inglês");
      await page.click("[data-form-objetivo] [type=submit]");
      const g = await gravado(page, ctx);
      const o = g.lista.find((x) => x.id === "curso");
      assert.equal(o.nome, "Curso de inglês");
      assert.deepEqual(o.planos, [{ de: "2026-01", valor: 100 }]);
    }));

  it("apagar avisa para onde vai o saldo, e Esc fecha sem gravar", () =>
    comPagina({}, async (ctx) => {
      const { page, gravados } = ctx;
      await page.click('[data-editar-objetivo="curso"]');
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("[data-form-objetivo]").count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.editarObjetivo), "curso");
      assert.ok(!gravados.includes("config/objetivos"));
      await page.click('[data-editar-objetivo="curso"]');
      await page.click("[data-apagar-objetivo]");
      const g = await gravado(page, ctx);
      assert.equal(g.lista.length, 3);
      assert.match(await visivel(page, "#romsg"), /Objetivo Curso apagado\. Os R\$\s?700,00 dele voltam para Sem objetivo\./);
      assert.match(await visivel(page, "#rsaldo"), /Sem objetivo R\$\s?1\.700,00/);
    }));
});

describe("guardado e resgatado no ano", () => {
  it("um mês por linha, do mais novo ao mais antigo, pelo extrato", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(await page.textContent("#reserva-historico-t"), "Guardado e resgatado em 2026");
      assert.equal(await page.locator("#rhist tbody tr").count(), 10);
      const linhas = await page.$$eval("#rhist tbody tr", (trs) => trs.map((t) => t.innerText.replace(/\s+/g, " ").trim()));
      assert.match(linhas[0], /^Dezembro Em aberto R\$\s?100,00 sem extrato R\$\s?3\.000,00$/);
      assert.match(linhas[7], /^Maio R\$\s?200,00 −\u2060?R\$\s?200,00 R\$\s?1\.100,00$/);
      assert.match(linhas[8], /^Abril R\$\s?300,00 nada R\$\s?1\.100,00$/);
    }));
});

describe("com objetivos, o Guardar na reserva é a soma dos planos", () => {
  it("no Mês, o combinado usa a soma e o lápis leva para a Reserva", () =>
    comPagina({ rota: "#/mes" }, async ({ page }) => {
      assert.match(await visivel(page, "#metlist"), /Guardar na reserva R\$\s?100,00 de R\$\s?300,00/);
      assert.equal(await page.locator('#metlist [data-editar="guardar"]').count(), 0);
      assert.equal(await page.getAttribute('#metlist a[href="#/reserva"]', "title"), "Mudar na Reserva");
      await page.click('[data-editar="novo"]');
      const opcoes = await page.$$eval("#cb-alvo option", (os) => os.map((o) => o.textContent));
      assert.ok(!opcoes.includes("Guardar na reserva"));
    }));

  it("h2 da seção em tipo-titulo-2 e os nomes dos objetivos (h3) em tipo-titulo-3", () =>
    comPagina({}, async ({ page }) => {
      const estilo = (sel) =>
        page.locator(sel).first().evaluate((el) => {
          const c = getComputedStyle(el);
          return `${parseFloat(c.fontSize)} ${c.fontWeight} ${c.fontFamily.split(",")[0].replace(/"/g, "")}`;
        });
      assert.equal(await estilo("#objetivos-t"), "24 700 Bricolage Grotesque");
      assert.equal(await estilo("#robjs h3"), "20 600 Nunito");
    }));

  it("a data do topo é igual à do Início", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(await visivel(page, "#rperiodo"), "Dezembro de 2026 · até hoje, dia 11");
    }));

  it("no Início, o panorama mostra uma barra por objetivo", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      assert.equal(await page.locator("#ipano .inicio__objetivos .medidor").count(), 4);
      assert.match(await visivel(page, "#ipano .inicio__objetivos"), /Curso R\$\s?700,00 de R\$\s?1\.000,00/);
    }));
});

describe("no celular", () => {
  it("em 390px nada passa da tela, e o histórico mostra 3 meses até pedir todos", () =>
    comPagina({ largura: 390 }, async ({ page }) => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "rolagem lateral");
      const visiveis = () => page.$$eval("#rhist tbody tr", (trs) => trs.filter((t) => t.offsetParent).length);
      assert.equal(await visiveis(), 3);
      await page.click("[data-ver-todos]");
      assert.equal(await visiveis(), 10);
      assert.equal(await page.getAttribute("[data-ver-todos]", "aria-expanded"), "true");
      await page.click('[data-editar-objetivo="curso"]');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "rolagem lateral com o formulário");
    }));
});
