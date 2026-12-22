// Revisão do mês (fase 7): tela própria, a dois, sobre o mês que acabou. 5 passos (o que falta, resultado,
// combinados, reserva, mês seguinte) e o Pronto. Só muda o que for escolhido: a categoria do que ficou sem,
// o valor de um combinado (do mês seguinte em diante) e as decisões, que aparecem nas notas do mês seguinte.
// Todos os números são inventados (tests/dados.js). Hoje é 11 de dezembro de 2026: a revisão é de novembro.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { medirPagina } = require("./medidas");
const { comRevisao } = require("./dados");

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
  const ctx = await abrirPagina(navegador, url, { rota: "#/revisao", docs: comRevisao(), ...opcoes });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const limpa = (t) => t.replace(/\s+/g, " ").trim();
const texto = (page, sel) => page.locator(sel).first().innerText().then(limpa);
const conteudo = (page, sel) => page.locator(sel).first().textContent().then(limpa);
const seguir = (page) => page.click("#rev-passo .rev__pe .botao:last-child");
const passo = (page, n) => page.click(`[data-rev-passo="${n}"]`);
async function ate(cond) {
  for (let i = 0; i < 50 && !cond(); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}
// Novembro com mudanças nos documentos de teste.
const comNovembro = (mudar) => {
  const d = comRevisao();
  const f = mudar({ ...d["meses/2026-11"] });
  if (f) d["meses/2026-11"] = f;
  else delete d["meses/2026-11"]; // novembro sem números
  return d;
};

describe("o aviso nas Pendências", () => {
  it("aparece quando o mês anterior fechou e ainda não foi revisado, e leva à revisão", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      const p = await conteudo(page, "#ipend");
      assert.match(p, /Novembro fechou\. Que tal revisar a dois\?/);
      assert.match(p, /Leva uns 10 minutos\./);
      assert.equal(await page.getAttribute('#ipend a:has-text("Revisar novembro")', "href"), "#/revisao");
    }));

  it("não aparece com novembro em aberto", () =>
    comPagina({ rota: "#/inicio", docs: comNovembro((f) => ({ ...f, previsto: true })) }, async ({ page }) => {
      assert.doesNotMatch(await conteudo(page, "#ipend"), /revisar a dois/);
    }));

  it("não aparece depois de revisado", () =>
    comPagina(
      { rota: "#/inicio", docs: comNovembro((f) => ({ ...f, revisao: { feita: "2026-12-05T12:00:00.000Z" } })) },
      async ({ page }) => {
        assert.doesNotMatch(await conteudo(page, "#ipend"), /revisar a dois/);
      },
    ));

  it("diz em que passo vocês pararam", () =>
    comPagina(
      { rota: "#/inicio", docs: comNovembro((f) => ({ ...f, revisao: { passo: 3, feitos: [1, 2], rascunho: { escolhas: {}, nota: null } } })) },
      async ({ page }) => {
        const p = await conteudo(page, "#ipend");
        assert.match(p, /Vocês pararam no passo 3 de 5/);
        assert.match(p, /Continuar a revisão/);
      },
    ));
});

describe("a tela", () => {
  it("tem título, um h1, a Pepita e a lista dos 5 passos", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(await page.title(), "Revisão do mês · Pepita");
      assert.equal(await texto(page, "#v-revisao h1"), "Revisar novembro");
      assert.equal(await page.locator("#v-revisao h1").count(), 1);
      assert.equal(await page.isVisible("#rev-passo .fala__pepita"), true);
      const nomes = await page.locator("#rev-passos .passos__nome").allInnerTexts();
      assert.deepEqual(nomes, ["O que falta", "Resultado", "Combinados", "Reserva", "Dezembro"]);
      assert.equal(await page.getAttribute('[data-rev-passo="1"]', "aria-current"), "step");
      assert.equal(await texto(page, "#rev-passo-t"), "O que falta");
    }));

  it("não entra no menu", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(await page.locator('.navegacao__item[href="#/revisao"]').count(), 0);
      assert.equal(await page.locator(".navegacao__item[aria-current]").count(), 0);
    }));

  for (const [largura, altura] of [[1280, 900], [390, 800]])
    it(`em ${largura}px: texto legível, fontes de 14px e alvos de 44px em todos os passos`, () =>
      comPagina({ largura, altura }, async ({ page }) => {
        for (let n = 1; n <= 5; n++) {
          const m = await page.evaluate(medirPagina);
          assert.deepEqual([...new Set(m.contraste)], [], `passo ${n}: contraste`);
          assert.deepEqual([...new Set(m.fonte)], [], `passo ${n}: fonte`);
          assert.deepEqual([...new Set(m.alvo)], [], `passo ${n}: alvo`);
          assert.deepEqual(m.titulos.filter((t) => t.pulo), [], `passo ${n}: nível de título pulado`);
          const { l, c } = await page.evaluate(() => ({ l: document.documentElement.clientWidth, c: document.documentElement.scrollWidth }));
          assert.ok(c <= l, `passo ${n}: conteúdo com ${c}px numa tela de ${l}px`);
          if (n < 5) await seguir(page);
        }
      }));

  it("no celular, mostra o progresso no lugar da lista de passos", () =>
    comPagina({ largura: 390, altura: 800 }, async ({ page }) => {
      assert.equal(await page.isVisible("#rev-passos"), false);
      assert.match(await texto(page, "#rev-passo .progresso"), /Passo 1 de 5/);
    }));
});

describe("passo 1: o que falta", () => {
  it("confere os extratos e as faturas de cada banco", () =>
    comPagina({}, async ({ page }) => {
      const t = await texto(page, "#rev-passo");
      assert.match(t, /Santander: extrato e fatura/);
      assert.match(t, /Inter: extrato e fatura/);
      assert.match(t, /Banco do Brasil: extrato e fatura/);
      assert.equal(await page.locator("[data-rev-mes]").count(), 0, "nada falta: sem link para atualizar");
    }));

  it("diz o que falta e leva ao Atualizar dados no mês da revisão", () =>
    comPagina({ docs: comNovembro(({ santander, ...f }) => f) }, async ({ page }) => {
      assert.match(await texto(page, "#rev-passo"), /Santander: falta a fatura/);
      const botao = page.locator("[data-rev-mes]");
      assert.match(await botao.innerText(), /^Atualizar dados de novembro/);
      await botao.click();
      await page.waitForFunction(() => !document.getElementById("arquivos").hidden);
      assert.equal(await texto(page, "#arquivos-t"), "Atualizar dados");
      assert.equal(await page.locator("[data-rev-mes]").getAttribute("aria-expanded"), "true");
      assert.match(await page.textContent("#ftitle"), /nov/i, "o mês da tela vira o da revisão");
    }));

  it("lista o que ficou sem categoria e grava a categoria escolhida na hora", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      assert.match(await texto(page, "#rev-passo"), /Sem categoria \(2\)/);
      await page.selectOption("#rev-cat-n1", "Outros");
      assert.ok(await ate(() => ctx.valoresGravados["lancamentos/n1"]), "não gravou o lançamento");
      assert.equal(ctx.valoresGravados["lancamentos/n1"].cat, "Outros");
      assert.match(await texto(page, "#rev-passo"), /Sem categoria \(1\)/);
      assert.equal(await page.inputValue("#rev-cat-n1"), "Outros", "o lançamento continua à vista com a escolha");
    }));

  it("conta o sem categoria pela mesma regra do Início e do Mês: o Caju fica fora", () => {
    const docs = comRevisao();
    docs["lancamentos/n9"] = { data: "2026-11-25", desc: "Almoço", cat: "", meio: "Caju VR", valor: 32 };
    return comPagina({ docs }, async ({ page }) => {
      assert.match(await texto(page, "#rev-passo"), /Sem categoria \(2\)/);
      assert.equal(await page.locator("#rev-cat-n9").count(), 0, "o lançamento do Caju não aparece na lista");
    });
  });
});

describe("passo 2: resultado", () => {
  it("abre com a frase e mostra Sobrou, Entrou e Saiu", () =>
    comPagina({}, async ({ page }) => {
      await seguir(page);
      assert.equal(await texto(page, "#rev-passo-t"), "Resultado de novembro");
      const t = await texto(page, "#rev-passo");
      assert.match(t, /Novembro fechou no azul: sobrou R\$ 540,00\. O que mais pesou foi Alimentação \(desejo\)\./);
      assert.match(t, /Sobrou R\$ 540,00/);
      assert.match(t, /Entrou R\$ 3\.000,00/);
      assert.match(t, /Saiu R\$ 2\.460,00/);
    }));

  it("no 50/30/20, grupo sem lançamentos aparece como sem lançamentos, nunca como 0%", () =>
    comPagina({}, async ({ page }) => {
      await seguir(page);
      const g = await texto(page, ".rev__grupos");
      assert.match(g, /Necessidades sem lançamentos de 50%/);
      assert.match(g, /Desejos 7% de 30%/);
      assert.match(g, /Futuro 10% de 20%/);
      assert.match(await texto(page, "#rev-passo"), /do que saiu ainda não tem lançamento/);
    }));

  it("sem os números do mês, mostra sem extrato", () =>
    comPagina({ docs: comNovembro(() => undefined) }, async ({ page }) => {
      await seguir(page);
      const t = await texto(page, "#rev-passo");
      assert.match(t, /ainda não tem números/);
      assert.match(t, /Resultado sem extrato/);
    }));
});

describe("passo 3: combinados", () => {
  it("abre os que passaram, com Manter escolhido, e guarda os outros", () =>
    comPagina({}, async ({ page }) => {
      await passo(page, 3);
      const t = await texto(page, "#rev-passo");
      assert.match(t, /3 combinados passaram\. Decidam juntos o que fazer em dezembro\./);
      assert.equal(await page.locator(".rev__comb").count(), 3);
      assert.equal(await page.locator('.rev__comb [data-rev-acao="manter"][aria-pressed="true"]').count(), 3);
      assert.match(await texto(page, ".rev__dentro summary"), /Os outros combinados e limites 2 dentro · 1 sem dados/);
      assert.equal(await page.locator("#rev-limites").count(), 0);
    }));

  it("um grupo que passou aparece à parte, em Limites dos grupos", () => {
    const d = comRevisao();
    d["config/metas"] = { ...d["config/metas"], grupos: { ...d["config/metas"].grupos, Desejos: 10 } };
    return comPagina({ docs: d }, async ({ page }) => {
      await passo(page, 3);
      const t = await texto(page, "#rev-passo");
      assert.match(t, /3 combinados e um limite de grupo passaram\. Decidam juntos o que fazer em dezembro\./);
      assert.equal(await texto(page, "#rev-limites"), "Limites dos grupos");
      const grupo = page.locator("#rev-limites + .rev__combs .rev__comb");
      assert.equal(await grupo.count(), 1);
      assert.match(limpa(await grupo.innerText()), /Desejos.*Passou do limite/);
      await page.click('[data-rev-chave="grupo:Desejos"][data-rev-acao="mudar"]');
      assert.match(await texto(page, "#rev-limites + .rev__combs .rev__novo"), /Novo limite para dezembro/);
    });
  });

  it("Mudar o valor abre o campo ali mesmo, com o valor de hoje e quando vale", () =>
    comPagina({}, async ({ page }) => {
      await passo(page, 3);
      await page.click('[data-rev-chave="cartao:Santander"][data-rev-acao="mudar"]');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.revValor), "cartao:Santander");
      const campo = await texto(page, ".rev__novo");
      assert.match(campo, /Novo combinado para dezembro/);
      assert.match(campo, /Hoje é R\$ 1\.200,00\. O valor novo vale a partir de dezembro; novembro não muda\./);
    }));

  it("não segue sem o valor novo: mostra o erro e volta o foco ao campo", () =>
    comPagina({}, async ({ page }) => {
      await passo(page, 3);
      await page.click('[data-rev-chave="cartao:Santander"][data-rev-acao="mudar"]');
      await seguir(page);
      assert.equal(await texto(page, "#rev-passo-t"), "Combinados");
      assert.match(await texto(page, ".rev__novo"), /Escreva o valor novo, como 450,00\./);
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-invalid")), "true");
    }));
});

describe("passos 4 e 5: reserva e o mês seguinte", () => {
  it("a Reserva mostra o guardado no mês e a situação de cada objetivo", () =>
    comPagina({}, async ({ page }) => {
      await passo(page, 4);
      const t = await texto(page, "#rev-passo");
      assert.match(t, /Vocês guardaram R\$ 300,00 em novembro\. Curso continua no ritmo; Passeio não\./);
      assert.match(t, /Guardado em novembro R\$ 300,00 de R\$ 300,00/);
      assert.match(await texto(page, ".rev__objs"), /Segurança Prioridade Sem prazo Curso No ritmo Passeio Abaixo do ritmo Sofá Sem prazo/);
      assert.equal(await page.getAttribute('#rev-passo a:has-text("Ajustar Passeio")', "href"), "#/reserva");
    }));

  it("dezembro mostra o que já está comprometido e as decisões já escritas", () =>
    comPagina({}, async ({ page }) => {
      await passo(page, 3);
      await page.click('[data-rev-chave="cartao:Santander"][data-rev-acao="mudar"]');
      await page.fill('[data-rev-valor="cartao:Santander"]', "1500");
      await passo(page, 5);
      assert.equal(await texto(page, "#rev-passo-t"), "Dezembro");
      assert.equal(await page.locator(".rev__comp").count(), 3);
      const nota = limpa(await page.inputValue("#rev-nota"));
      assert.match(nota, /Cartão Santander passa de R\$ 1\.200,00 para R\$ 1\.500,00\./);
      assert.match(nota, /Manter Cartão Inter em R\$ 400,00\./);
    }));
});

describe("pular, parar e continuar", () => {
  it("pular um passo deixa ele como Não revisado", () =>
    comPagina({}, async ({ page }) => {
      await passo(page, 4);
      const estados = await page.locator("#rev-passos .passos__estado").allInnerTexts();
      assert.deepEqual(estados, ["Não revisado", "Não revisado", "Não revisado", "Agora", "A fazer"]);
    }));

  it("seguir marca o passo como Feito e guarda onde vocês pararam", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await seguir(page);
      assert.equal(await texto(page, '[data-rev-passo="1"] .passos__estado'), "Feito");
      assert.ok(await ate(() => ctx.valoresGravados["meses/2026-11"]), "não guardou o passo");
      const rv = ctx.valoresGravados["meses/2026-11"].revisao;
      assert.equal(rv.passo, 2);
      assert.deepEqual(rv.feitos, [1]);
      assert.ok(rv.rascunho);
      assert.equal(ctx.valoresGravados["meses/2026-11"].santander, 1340, "os números do mês continuam iguais");
    }));

  it("volta ao passo em que vocês pararam, com as escolhas", () =>
    comPagina(
      {
        docs: comNovembro((f) => ({
          ...f,
          revisao: { passo: 3, feitos: [1, 2], rascunho: { escolhas: { "cartao:Inter": { acao: "mudar", valor: "450" } }, nota: null } },
        })),
      },
      async ({ page }) => {
        assert.equal(await texto(page, "#rev-passo-t"), "Combinados");
        assert.equal(await page.inputValue('[data-rev-valor="cartao:Inter"]'), "450");
        assert.equal(await texto(page, '[data-rev-passo="2"] .passos__estado'), "Feito");
      },
    ));

  it("Continuar depois guarda e volta ao Início", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await passo(page, 2);
      await page.click("#rev-depois");
      await page.waitForFunction(() => location.hash === "#/inicio");
      assert.match(await texto(page, "#regmsg"), /Revisão guardada/);
      assert.equal(ctx.valoresGravados["meses/2026-11"].revisao.passo, 2);
      assert.match(await conteudo(page, "#ipend"), /Continuar a revisão/);
    }));

  it("sem os números do mês, não cria o mês só para guardar o passo", () =>
    comPagina({ docs: comNovembro(() => undefined) }, async (ctx) => {
      await seguir(ctx.page);
      await ctx.page.waitForTimeout(200);
      assert.equal(ctx.gravados.includes("meses/2026-11"), false);
    }));
});

describe("concluir e desfazer", () => {
  async function concluir(page) {
    await page.selectOption("#rev-cat-n1", "Outros");
    await seguir(page); // resultado
    await seguir(page); // combinados
    await page.click('[data-rev-chave="cartao:Santander"][data-rev-acao="mudar"]');
    await page.fill('[data-rev-valor="cartao:Santander"]', "1500");
    await seguir(page); // reserva
    await seguir(page); // dezembro
    await seguir(page); // concluir
    await page.waitForFunction(() => document.querySelector("#rev-passo-t")?.textContent === "Revisão feita");
  }

  it("grava o combinado do mês seguinte, marca o mês como revisado e mostra o resumo", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await concluir(page);
      const metas = ctx.valoresGravados["config/metas"];
      assert.deepEqual(metas.combinados["cartao:Santander"], [{ de: "2026-12", valor: 1500 }]);
      assert.deepEqual(metas.combinados["categoria:Cultura e lazer"], [{ de: "2026-03", valor: 80 }], "os outros combinados não mudam");
      const rv = ctx.valoresGravados["meses/2026-11"].revisao;
      assert.ok(rv.feita);
      assert.equal(rv.rascunho, undefined);
      assert.match(limpa(rv.decisoes), /Cartão Santander passa de R\$ 1\.200,00 para R\$ 1\.500,00\./);
      const t = await texto(page, "#rev-passo");
      assert.match(t, /Pronto! Novembro está revisado\./);
      assert.match(t, /1 lançamento categorizado/);
      assert.match(t, /Cartão Santander: combinado de dezembro passa para R\$ 1\.500,00/);
      assert.match(t, /Novembro marcado como revisado em 11 dez/);
      assert.equal(await page.isVisible("#rev-depois"), false);
      assert.match(await texto(page, "#regmsg"), /Revisão salva Novembro · 1 combinado mudado/);
    }));

  it("as decisões aparecem nas notas de dezembro e o aviso some", () =>
    comPagina({}, async ({ page }) => {
      await concluir(page);
      await page.click('a:has-text("Voltar ao Início")');
      await page.waitForFunction(() => location.hash === "#/inicio");
      assert.doesNotMatch(await conteudo(page, "#ipend"), /revisar a dois/);
      await page.goto(url + "#/mes");
      assert.match(await texto(page, "#mdecidido"), /Decidido na revisão de novembro Cartão Santander passa de R\$ 1\.200,00 para R\$ 1\.500,00\./);
    }));

  it("Desfazer volta os combinados, o mês e as categorias", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      const metasAntes = comRevisao()["config/metas"];
      await concluir(page);
      await page.click("[data-reg-desfazer]");
      await page.waitForFunction(() => /Revisão desfeita/.test(document.querySelector("#regmsg").textContent));
      assert.deepEqual(ctx.valoresGravados["config/metas"], metasAntes);
      assert.equal((ctx.valoresGravados["meses/2026-11"].revisao || {}).feita, undefined);
      assert.equal(ctx.valoresGravados["lancamentos/n1"].cat, "");
      assert.equal(await texto(page, "#rev-passo-t"), "Dezembro", "a revisão volta ao passo em que estava antes de concluir");
    }));

  it("salvar o Fechar o mês não apaga a revisão", () =>
    comPagina(
      { rota: "#/fechar", docs: comNovembro((f) => ({ ...f, revisao: { feita: "2026-12-05T12:00:00.000Z", decisoes: "Uma decisão." } })) },
      async (ctx) => {
        const { page } = ctx;
        await page.click('#v-fechar [data-passo="-1"]');
        await page.click("#fsave");
        assert.ok(await ate(() => ctx.valoresGravados["meses/2026-11"]), "não salvou o mês");
        assert.equal(ctx.valoresGravados["meses/2026-11"].revisao.decisoes, "Uma decisão.");
      },
    ));
});
