// Registrar gasto (fase 6a): painel em 3 passos (quanto e o quê, como pagou, conferir), que grava um
// lançamento. Gastos registrados depois do último Fechar o mês descontam do Livre para gastar até o
// extrato chegar. Todos os números são inventados (tests/dados.js). Hoje é 11 de dezembro de 2026.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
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
  const ctx = await abrirPagina(navegador, url, { rota: "#/inicio", docs: comLancamentos(), ...opcoes });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const texto = (page, sel) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
const foco = (page) => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.regCampo || "");
const seguir = (page) => page.click("#registrar [type=submit]");
const lancamentosGravados = (ctx) => Object.entries(ctx.valoresGravados).filter(([p]) => p.startsWith("lancamentos/"));
async function ate(cond) {
  for (let i = 0; i < 50 && !cond(); i++) await new Promise((r) => setTimeout(r, 50));
  return cond();
}
// Preenche o passo 1 e vai até o passo 2.
async function passo1(page, { valor = "64,00", desc = "Jantar com amigos" } = {}) {
  await page.click("#iregistrar");
  await page.fill("#g-valor", valor);
  await page.fill("#g-desc", desc);
  await seguir(page);
}
const banco = (page, nome) => page.click(`#registrar label.opcao:has-text("${nome}")`);

describe("abrir e fechar", () => {
  it("abre do Início com o foco no valor e o passo 1 de 3", () =>
    comPagina({}, async ({ page }) => {
      await page.click("#iregistrar");
      assert.equal(await page.isVisible("#registrar"), true);
      assert.equal(await texto(page, "#registrar-t"), "Registrar gasto");
      assert.match(await texto(page, "#registrar .progresso"), /Passo 1 de 3/);
      assert.equal(await foco(page), "g-valor");
      assert.equal(await page.getAttribute("#registrar", "role"), "dialog");
    }));

  it("também abre do Mês", () =>
    comPagina({ rota: "#/mes" }, async ({ page }) => {
      await page.click("#v-mes [data-registrar]");
      assert.equal(await page.isVisible("#registrar"), true);
    }));

  it("Esc e o x fecham sem gravar e devolvem o foco ao botão", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click("#iregistrar");
      await page.fill("#g-valor", "10");
      await page.keyboard.press("Escape");
      assert.equal(await page.isVisible("#registrar"), false);
      assert.equal(await foco(page), "iregistrar");
      await page.click("#iregistrar");
      await page.click("[data-reg-fechar]");
      assert.equal(await page.isVisible("#registrar"), false);
      assert.equal(await page.getAttribute("#iregistrar", "aria-expanded"), "false");
      assert.equal(lancamentosGravados(ctx).length, 0);
    }));

  it("Voltar volta ao passo anterior sem perder o que foi escrito", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page);
      assert.equal(await texto(page, "#registrar-t"), "Como pagou");
      await page.click("#registrar .painel__pe [data-reg-voltar]");
      assert.equal(await texto(page, "#registrar-t"), "Registrar gasto");
      assert.equal(await page.inputValue("#g-desc"), "Jantar com amigos");
    }));
});

describe("passo 1: quanto e o quê", () => {
  it("explica o que falta, com o foco no primeiro campo com erro", () =>
    comPagina({}, async ({ page }) => {
      await page.click("#iregistrar");
      await seguir(page);
      assert.match(await texto(page, "#registrar"), /Escreva quanto foi, como 64,00\./);
      assert.match(await texto(page, "#registrar"), /Escreva com o quê, como Jantar com amigos\./);
      assert.equal(await page.getAttribute("#g-valor", "aria-invalid"), "true");
      assert.equal(await foco(page), "g-valor");
    }));

  it("Outro dia pede a data, que não pode ser no futuro nem antes de março de 2026", () =>
    comPagina({}, async ({ page }) => {
      await page.click("#iregistrar");
      await page.fill("#g-valor", "20");
      await page.fill("#g-desc", "Pão");
      await page.click('[data-reg-campo="quando"][data-valor="outro"]');
      assert.equal(await foco(page), "g-data");
      await page.fill("#g-data", "2026-12-20");
      await seguir(page);
      assert.match(await texto(page, "#registrar"), /Escolha hoje ou um dia que já passou\./);
      await page.fill("#g-data", "2026-02-10");
      await seguir(page);
      assert.match(await texto(page, "#registrar"), /Os dados começam em março de 2026\./);
    }));

  it("sugere a categoria da última vez em que a descrição apareceu, e dá para trocar", () =>
    comPagina({}, async ({ page }) => {
      await page.click("#iregistrar");
      await page.fill("#g-desc", "Mercado do bairro");
      assert.equal(await page.inputValue("#g-cat"), "Alimentação (necessidade)");
      assert.match(await texto(page, "#g-cat-ajuda"), /Sugerida porque da última vez “Mercado” foi Alimentação \(necessidade\)\./);
      await page.selectOption("#g-cat", "Cultura e lazer");
      await page.fill("#g-desc", "Mercado");
      assert.equal(await page.inputValue("#g-cat"), "Cultura e lazer", "depois de escolher à mão, a sugestão não troca a categoria");
    }));

  it("sem sugestão, fica sem categoria e explica que vai para as Pendências", () =>
    comPagina({}, async ({ page }) => {
      await page.click("#iregistrar");
      await page.fill("#g-desc", "Presente");
      assert.equal(await page.inputValue("#g-cat"), "");
      assert.match(await texto(page, "#g-cat-ajuda"), /aparece nas Pendências/);
    }));
});

describe("passo 2: como pagou", () => {
  it("cartão Inter: diz em qual fatura cai", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page);
      await banco(page, "Inter");
      assert.match(await texto(page, "#registrar .aviso"), /Cai na fatura do Inter que vence em 25 de dezembro\. O Inter fecha dia 18\. Compras a partir do dia 19 vão para a fatura de janeiro de 2027\./);
    }));

  it("cartão Santander: vence no mês seguinte", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page);
      await banco(page, "Santander");
      assert.match(await texto(page, "#registrar .aviso"), /Cai na fatura do Santander que vence em 5 de janeiro de 2027\./);
    }));

  it("compra no Inter depois do dia 18 vai para a fatura seguinte", () =>
    comPagina({}, async ({ page }) => {
      await page.click("#iregistrar");
      await page.fill("#g-valor", "20");
      await page.fill("#g-desc", "Livro");
      await page.click('[data-reg-campo="quando"][data-valor="outro"]');
      await page.fill("#g-data", "2026-11-20");
      await seguir(page);
      await banco(page, "Inter");
      assert.match(await texto(page, "#registrar .aviso"), /vence em 25 de dezembro\. O Inter fecha dia 18\. Como a compra foi depois disso/);
    }));

  it("cartão BB: ainda não sabe a fatura e diz por quê", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page);
      await banco(page, "Banco do Brasil");
      assert.match(await texto(page, "#registrar .aviso"), /Ainda não sei em qual fatura do Banco do Brasil isso cai\..*entra em dezembro/);
    }));

  it("conta: sai da conta no mês da compra", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page);
      await banco(page, "Santander");
      await page.click('[data-reg-campo="forma"][data-valor="conta"]');
      assert.match(await texto(page, "#registrar .aviso"), /Sai da conta do Santander em dezembro\./);
    }));

  it("Caju: pede o vale no lugar de cartão ou conta", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page);
      await banco(page, "Caju");
      assert.equal(await page.locator('#registrar [data-reg-campo="forma"]').count(), 0);
      await page.selectOption("#g-vale", "VR");
      assert.match(await texto(page, "#registrar .aviso"), /Sai do vale VR do Caju\. O Caju fica fora do resultado do mês\./);
    }));

  it("começa no último banco usado num gasto registrado", () => {
    const d = comLancamentos();
    d["lancamentos/r1"] = { data: "2026-12-09", desc: "Farmácia", cat: "Saúde", meio: "Conta Inter", valor: 15, registradoEm: "2026-12-09T10:00:00.000Z" };
    return comPagina({ docs: d }, async ({ page }) => {
      await passo1(page);
      assert.equal(await page.isChecked('#registrar input[name=g-banco][value="inter"]'), true);
      assert.equal(await page.getAttribute('[data-reg-campo="forma"][data-valor="conta"]', "aria-pressed"), "true");
      assert.match(await texto(page, "#registrar .reg__lembra"), /Começa no último banco que você usou\./);
    });
  });
});

describe("passo 3: conferir e gravar", () => {
  it("mostra o resumo e o Livre para gastar antes e depois", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page, { desc: "Mercado" });
      await banco(page, "Inter");
      await seguir(page);
      assert.equal(await texto(page, "#registrar-t"), "Conferir");
      assert.match(await texto(page, "#registrar .reg__resumo"), /Quanto R\$ 64,00 Com o quê Mercado Categoria Alimentação \(necessidade\) Quando Hoje, 11 de dezembro Como pagou Inter, cartão, à vista/);
      // Necessidades e Desejos não são combinados (o limite do grupo fica no Para onde foi).
      assert.doesNotMatch(await texto(page, "#registrar"), /Combinado de Necessidades/);
      assert.match(await texto(page, "#registrar"), /Livre para gastar em dezembro R\$ 440,00 R\$ 376,00/);
      assert.match(await texto(page, "#registrar [type=submit]"), /Registrar R\$ 64,00/);
    }));

  it("avisa quando vai passar do combinado da categoria, mas deixa registrar", () => {
    const d = comLancamentos();
    d["config/metas"] = { ...d["config/metas"], combinados: { "categoria:Cultura e lazer": [{ de: "2026-01", valor: 100 }] } };
    return comPagina({ docs: d }, async ({ page }) => {
      await page.click("#iregistrar");
      await page.fill("#g-valor", "900");
      await page.fill("#g-desc", "Show");
      await page.selectOption("#g-cat", "Cultura e lazer");
      await seguir(page);
      await seguir(page);
      assert.match(await texto(page, "#registrar .aviso"), /Atenção: Cultura e lazer vai passar do combinado\./);
      assert.equal(await page.isEnabled("#registrar [type=submit]"), true);
    });
  });

  it("grava o lançamento, fecha o painel e dá para desfazer", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await passo1(page, { desc: "Mercado" });
      await banco(page, "Inter");
      await seguir(page);
      await seguir(page);
      await page.waitForSelector("#regmsg .desfazer");
      const [[caminho, g]] = lancamentosGravados(ctx);
      assert.deepEqual(
        { ...g, registradoEm: typeof g.registradoEm },
        { data: "2026-12-11", desc: "Mercado", cat: "Alimentação (necessidade)", meio: "Cartão Inter", valor: 64, registradoEm: "string" },
      );
      assert.equal(await page.isVisible("#registrar"), false);
      assert.equal(await foco(page), "iregistrar");
      assert.match(await texto(page, "#regmsg"), /Gasto registrado Mercado · R\$ 64,00 · entra em dezembro/);
      await page.click("#regmsg [data-reg-desfazer]");
      assert.ok(await ate(() => ctx.apagados.includes(caminho)), "o desfazer apaga o lançamento");
    }));

  it("sem categoria, grava assim mesmo e aparece nas Pendências", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await passo1(page, { desc: "Presente" });
      await banco(page, "Inter"); // cai na fatura de dezembro
      await seguir(page);
      assert.match(await texto(page, "#registrar .reg__resumo"), /Sem categoria/);
      await seguir(page);
      await page.waitForSelector("#regmsg .desfazer");
      assert.equal(lancamentosGravados(ctx)[0][1].cat, "");
      await page.waitForFunction(() => /1 gasto sem categoria/.test(document.getElementById("ipend").textContent));
    }));
});

describe("Registrar gasto sem nada livre", () => {
  it("diz em palavras que não sobra nada, sem o antes e depois em R$ 0,00", () => {
    const d = comLancamentos();
    d["meses/2026-12"] = { ...d["meses/2026-12"], santander: 6000 };
    return comPagina({ docs: d }, async ({ page }) => {
      await passo1(page, { desc: "Mercado" });
      await banco(page, "Inter");
      await seguir(page);
      const t = await texto(page, "#registrar");
      assert.match(t, /Dezembro já não tem nada livre para gastar: este gasto aumenta o que falta\./);
      assert.doesNotMatch(t, /Livre para gastar em dezembro R\$/);
    });
  });
});

describe("Livre para gastar e o extrato", () => {
  const registrado = (quando) => {
    const d = comLancamentos();
    d["meses/2026-12"] = { ...d["meses/2026-12"], atualizadoEm: "2026-12-08T12:00:00.000Z" };
    d["lancamentos/r1"] = { data: "2026-12-07", desc: "Cinema", cat: "Cultura e lazer", meio: "Cartão Inter", valor: 64, registradoEm: quando };
    return d;
  };
  it("um gasto registrado depois do último Fechar o mês desconta, como previsão", () =>
    comPagina({ docs: registrado("2026-12-09T12:00:00.000Z") }, async ({ page }) => {
      assert.match(await texto(page, "#imes"), /Livre para gastar R\$ 376,00/);
      assert.equal(await page.locator("#imes .destaque:has-text('Livre para gastar') .valor--previsto").count(), 1);
      assert.match(await texto(page, "#imes .nota-previsto"), /há gastos registrados que o extrato ainda não tem/);
    }));

  it("um gasto registrado antes do último Fechar o mês já está no extrato e não desconta de novo", () =>
    comPagina({ docs: registrado("2026-12-07T12:00:00.000Z") }, async ({ page }) => {
      assert.match(await texto(page, "#imes"), /Livre para gastar R\$ 440,00/);
      assert.doesNotMatch(await texto(page, "#imes .nota-previsto"), /gastos registrados/);
    }));

  it("salvar o Fechar o mês anota quando foi salvo", () =>
    comPagina({ rota: "#/fechar" }, async (ctx) => {
      await ctx.page.click("#fsave");
      assert.ok(await ate(() => ctx.valoresGravados["meses/2026-12"]));
      assert.match(ctx.valoresGravados["meses/2026-12"].atualizadoEm, /^\d{4}-\d{2}-\d{2}T/);
    }));

  it("no Caju, o saldo do vale desconta o gasto registrado, com asterisco", () => {
    const d = comLancamentos();
    d["meses/2026-12"] = { ...d["meses/2026-12"], cajuVR: 300, atualizadoEm: "2026-12-08T12:00:00.000Z" };
    d["lancamentos/r1"] = { data: "2026-12-10", desc: "Almoço", cat: "Alimentação (necessidade)", meio: "Caju VR", valor: 40, registradoEm: "2026-12-10T12:00:00.000Z" };
    return comPagina({ docs: d, rota: "#/mes" }, async ({ page }) => {
      assert.match(await texto(page, "#cajulist"), /VR R\$ 260,00/);
      assert.equal(await page.locator("#cajulist .numeros__item:has-text('VR') .valor--previsto").count(), 1);
      assert.match(await texto(page, "#cajulist .nota-previsto"), /desconta os gastos registrados/);
    });
  });
});

describe("lançamento sem categoria na lista do Mês", () => {
  it("dá para escolher a categoria ali mesmo, com desfazer", () => {
    const d = comLancamentos();
    d["lancamentos/r1"] = { data: "2026-12-10", desc: "Presente", cat: "", meio: "Conta Inter", valor: 50, registradoEm: "2026-12-10T12:00:00.000Z" };
    return comPagina({ docs: d, rota: "#/mes" }, async (ctx) => {
      const { page } = ctx;
      assert.match(await page.textContent("#grplist"), /Sem categoria/); // no Mês, o Para onde foi mostra (não vira aviso)
      await page.selectOption('#mlanc [data-cat-de="r1"]', "Cultura e lazer");
      assert.ok(await ate(() => ctx.valoresGravados["lancamentos/r1"]));
      assert.equal(ctx.valoresGravados["lancamentos/r1"].cat, "Cultura e lazer");
      await page.waitForSelector("#mlmsg [data-desfazer]");
      assert.match(await texto(page, "#mlmsg"), /“Presente” agora é Cultura e lazer\./);
    });
  });
});

describe("no celular", () => {
  it("o painel ocupa a tela, a tela de trás fica inerte e nada rola para o lado", () =>
    comPagina({ largura: 390, altura: 844, rota: "#/mes" }, async ({ page }) => {
      await page.click("#v-mes [data-registrar]");
      const caixa = await page.locator("#registrar").boundingBox();
      assert.equal(Math.round(caixa.width), 390);
      assert.equal(await page.evaluate(() => document.getElementById("app").inert), true);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
      for (const sel of ["#registrar [type=submit]", "[data-reg-fechar]", '[data-reg-campo="quando"][data-valor="hoje"]']) {
        const b = await page.locator(sel).boundingBox();
        assert.ok(b.height >= 44, `${sel} tem ${b.height}px de altura`);
      }
      await page.keyboard.press("Escape");
      assert.equal(await page.evaluate(() => document.getElementById("app").inert), false);
    }));
});

// docs sem lançamentos também funciona (nada para sugerir, começa no Santander).
describe("sem lançamentos", () => {
  it("começa no Santander, cartão", () =>
    comPagina({ docs }, async ({ page }) => {
      await passo1(page);
      assert.equal(await page.isChecked('#registrar input[name=g-banco][value="santander"]'), true);
      assert.equal(await page.locator("#registrar .reg__lembra").count(), 0);
    }));
});

describe("parcelado (fase 6b)", () => {
  async function ateParcelas(page, { banco: nome = "Inter", vezes = "6" } = {}) {
    await page.click("#iregistrar");
    await page.fill("#g-valor", "1200,10");
    await page.fill("#g-desc", "Geladeira");
    await page.selectOption("#g-cat", "Casa");
    await seguir(page);
    await banco(page, nome);
    await page.click('[data-reg-campo="parcelas"][data-valor="parcelado"]');
    if (vezes !== null) await page.fill("#g-vezes", vezes);
  }
  const parcelaGravada = (ctx, id) =>
    ((ctx.valoresGravados["config/compromissos"] || {}).parcelas || []).find((p) => p.id === id);

  it("só aparece para cartão: na conta e no Caju não tem parcelas", () =>
    comPagina({}, async ({ page }) => {
      await passo1(page);
      await banco(page, "Inter");
      assert.equal(await page.locator('[data-reg-campo="parcelas"]').count(), 2);
      await page.click('[data-reg-campo="forma"][data-valor="conta"]');
      assert.equal(await page.locator('[data-reg-campo="parcelas"]').count(), 0);
      await banco(page, "Caju");
      assert.equal(await page.locator('[data-reg-campo="parcelas"]').count(), 0);
    }));

  it("pede em quantas vezes, de 2 a 24", () =>
    comPagina({}, async ({ page }) => {
      await ateParcelas(page, { vezes: "1" });
      await seguir(page);
      assert.match(await texto(page, "#registrar"), /Escreva em quantas vezes, de 2 a 24\./);
      assert.equal(await foco(page), "g-vezes");
      await page.fill("#g-vezes", "30");
      await seguir(page);
      assert.equal(await texto(page, "#registrar-t"), "Como pagou");
      await page.fill("#g-vezes", "6");
      await seguir(page);
      assert.equal(await texto(page, "#registrar-t"), "Conferir");
    }));

  it("diz onde cai a 1ª parcela e, no Conferir, quanto é cada uma e até quando", () =>
    comPagina({}, async ({ page }) => {
      await ateParcelas(page);
      assert.match(await texto(page, "#registrar .aviso"), /A 1ª parcela cai na fatura do Inter que vence em 25 de dezembro\./);
      await seguir(page);
      const resumo = await texto(page, "#registrar .reg__resumo");
      assert.match(resumo, /Quanto R\$ 1\.200,10/);
      assert.match(resumo, /Inter, cartão, em 6 vezes/);
      assert.match(resumo, /Parcelas 1ª de R\$ 200,05 em dezembro e mais 5 de R\$ 200,01 até maio de 2027/);
      assert.match(await texto(page, "#registrar"), /Livre para gastar em dezembro R\$ 440,00 R\$ 239,95/, "só a 1ª parcela sai em dezembro");
      assert.match(await texto(page, "#registrar [type=submit]"), /Registrar R\$ 1\.200,10/);
    }));

  it("grava a 1ª parcela como lançamento e as outras nos compromissos; o desfazer tira as duas", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await ateParcelas(page);
      await seguir(page);
      await seguir(page);
      await page.waitForSelector("#regmsg .desfazer");
      const [[caminho, g]] = lancamentosGravados(ctx);
      const id = caminho.slice("lancamentos/".length);
      assert.equal(g.valor, 200.05);
      assert.deepEqual(g.parcela, [1, 6]);
      assert.equal(g.parcelamento, id);
      assert.ok(await ate(() => parcelaGravada(ctx, id)));
      assert.deepEqual(parcelaGravada(ctx, id), { id, item: "Geladeira", meio: "Inter", de: "2026-12", ate: "2027-05", valor: 200.01 });
      assert.equal(ctx.valoresGravados["config/compromissos"].parcelas.length, 2, "a parcela que já existia continua");
      assert.match(await texto(page, "#regmsg"), /Geladeira · R\$ 1\.200,10 em 6 vezes · 1ª parcela em dezembro/);
      await page.click("#regmsg [data-reg-desfazer]");
      assert.ok(await ate(() => ctx.apagados.includes(caminho)));
      assert.ok(await ate(() => !parcelaGravada(ctx, id)), "o desfazer tira as parcelas dos compromissos");
    }));

  it("as outras parcelas aparecem no Ano, em O que já está comprometido", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await ateParcelas(page);
      await seguir(page);
      await seguir(page);
      await page.waitForSelector("#regmsg .desfazer");
      await page.click('.navegacao--lateral a[href="#/ano"]');
      await page.waitForFunction(() => /Geladeira/.test(document.getElementById("acomp").textContent));
      assert.match(await page.textContent("#acomp"), /GeladeiraParcela 2 de 6 · Inter, cartão/);
    }));

  it("apagar o lançamento no Mês tira as outras parcelas, e o desfazer devolve tudo", () => {
    const d = comLancamentos();
    d["lancamentos/p1"] = { data: "2026-12-10", desc: "Sofá", cat: "Casa", meio: "Cartão Inter", valor: 100, parcela: [1, 3], parcelamento: "p1", registradoEm: "2026-12-10T12:00:00.000Z" };
    d["config/compromissos"] = { ...d["config/compromissos"], parcelas: [...d["config/compromissos"].parcelas, { id: "p1", item: "Sofá", meio: "Inter", de: "2026-12", ate: "2027-02", valor: 100 }] };
    return comPagina({ docs: d, rota: "#/mes" }, async (ctx) => {
      const { page } = ctx;
      assert.match(await texto(page, "#mlanc"), /Sofá 10 dez · Inter, cartão · parcela 1 de 3/);
      await page.click('[data-del="p1"]');
      await page.waitForSelector("#mlmsg [data-desfazer]");
      assert.ok(ctx.apagados.includes("lancamentos/p1"));
      assert.ok(await ate(() => ctx.valoresGravados["config/compromissos"]));
      assert.equal(parcelaGravada(ctx, "p1"), undefined);
      assert.match(await texto(page, "#mlmsg"), /Lançamento “Sofá” apagado, com as outras parcelas\./);
      await page.click("#mlmsg [data-desfazer]");
      assert.ok(await ate(() => ctx.valoresGravados["lancamentos/p1"]));
      assert.ok(await ate(() => parcelaGravada(ctx, "p1")), "as parcelas voltam");
    });
  });
});
