// Tela Mês: como está o mês, avisos, extratos e faturas, Fechar o mês, para onde foi, combinados, lançamentos, Caju e notas.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { comLancamentos, docs } = require("./dados");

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
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", ...opcoes });
  try {
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
// O texto como aparece na tela (sem o que está escondido, como o balão de ajuda fechado).
const visivel = (page, sel) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
const comMes = (k, extra) => ({ ...docs, [`meses/${k}`]: { ...docs[`meses/${k}`], ...extra } });

describe("topo e como está o mês", () => {
  it("o título é Mês, com o mês escolhido, a situação e o Registrar gasto", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.textContent("#v-mes h1"), "Mês");
      assert.equal(await visivel(page, "#mlabel"), "Dezembro de 2026");
      assert.match(await visivel(page, "#mstat"), /^·? ?até hoje, dia 11 Em aberto$/);
      assert.equal(await page.isVisible("#v-mes .tela__topo [data-registrar]"), true);
    }));

  it("a Pepita diz o que falta, e os números mostram entrou, saiu e o resultado previsto", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await visivel(page, "#mes-como-t"), "Como está dezembro");
      const como = await visivel(page, "#mcomo");
      assert.match(como, /Dezembro está no azul até agora, mas ainda faltam contas da casa e fatura do BB/);
      assert.match(como, /Entrou R\$\s?3\.000,00/);
      assert.match(como, /Saiu R\$\s?2\.510,00/);
      assert.doesNotMatch(como, /Saiu R\$\s?2\.510,00 Sem/); // o que falta fica só na frase da Pepita
      assert.match(como, /Resultado do mês até hoje R\$\s?490,00/);
      assert.equal(await page.locator("#mcomo img[src*='surpresa']").count(), 1);
      assert.equal(await page.locator("#mcomo .valor--previsto").count(), 1);
    }));

  it("um destaque por tela: o Resultado usa tipo-destaque; Entrou e Saiu usam tipo-numero", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.locator("#mcomo .destaque:not(.destaque--secundario)").count(), 1);
      assert.match(await visivel(page, "#mcomo .destaque:not(.destaque--secundario)"), /^Resultado/);
      const px = (sel) => page.locator(sel).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      assert.equal(await px("#mcomo .destaque--secundario .destaque__valor"), 48);
      assert.ok((await px("#mcomo .mes__resultado .destaque__valor")) > 48);
    }));

  it("mês fechado: a Pepita fica feliz e o selo diz Fechado", () =>
    comPagina({ docs: comMes("2026-11", { saldoSantander: 300, juros: 0, santander: 900, interCartao: 300 }) }, async ({ page }) => {
      await page.click("#prev");
      assert.match(await visivel(page, "#mstat"), /Fechado/);
      assert.match(await visivel(page, "#mcomo"), /Novembro fechou no azul/);
      assert.match(await visivel(page, "#mcomo .mes__resultado"), /^Sobrou R\$/, "mês fechado diz Sobrou, não Resultado");
      assert.doesNotMatch(await visivel(page, "#mstat"), /até hoje/, "o \"até hoje\" é só do mês de hoje");
      assert.equal(await page.locator("#mcomo img[src*='feliz']").count(), 1);
    }));

  it("mês sem números: nada vira zero, as notas ficam travadas e o Fechar leva a preencher", () =>
    comPagina({ docs }, async ({ page }) => {
      await page.click("#next");
      await page.click("#next");
      assert.equal(await visivel(page, "#mlabel"), "Fevereiro de 2027");
      assert.match(await visivel(page, "#mstat"), /Sem números/);
      assert.match(await visivel(page, "#mcomo"), /Fevereiro ainda não começou/);
      assert.doesNotMatch(await visivel(page, "#v-mes"), /R\$\s?0,00/);
      assert.equal(await page.locator("#mcomo .valor--sem-dados").count(), 3);
      assert.equal(await page.isDisabled("#mnota"), true);
      assert.equal(await page.isDisabled("#mnota-marcar"), true);
      assert.equal(await page.locator('#mfechar-caixa a[href="#fechar"]').count(), 1);
    }));
});

// Os avisos ficam só nas Pendências do Início (decidido pela Madu): no Mês, cada bloco já mostra a sua parte.
describe("banco sem nenhum número no mês", () => {
  // Sem número, o painel não sabe quanto saiu do banco: ele falta, nunca vira zero.
  const semOs = (k, campos, extra = {}) => {
    const f = { ...docs[`meses/${k}`], ...extra };
    for (const c of campos) delete f[c];
    return { ...docs, [`meses/${k}`]: f };
  };
  it("entra sozinho no que falta, na fala da Pepita e no Fechar o mês", () =>
    comPagina({ docs: semOs("2026-12", ["interCartao", "interConta"]) }, async ({ page }) => {
      assert.match(await visivel(page, "#mcomo .fala"), /mas ainda faltam contas da casa, fatura do BB e os números do Inter\.$/);
      assert.match(await visivel(page, "#mfechar-texto"), /chegarem contas da casa, fatura do BB e os números do Inter/);
    }));

  it("zero digitado é comprovante: o banco não falta", () =>
    comPagina({ docs: semOs("2026-12", [], { interCartao: 0, interConta: 0 }) }, async ({ page }) => {
      assert.doesNotMatch(await visivel(page, "#mcomo .fala"), /Inter/);
    }));

  it("o que já está marcado como faltando não se repete", () =>
    comPagina({ docs: semOs("2026-12", ["bbCartao", "bbConta"]) }, async ({ page }) => {
      const fala = await visivel(page, "#mcomo .fala");
      assert.match(fala, /fatura do BB/);
      assert.doesNotMatch(fala, /Banco do Brasil/);
    }));
});

describe("avisos do mês (nas Pendências do Início)", () => {
  const noInicio = (o, t) => comPagina({ rota: "#/inicio", ...o }, t);
  // Dezembro sem nada fora do lugar, e novembro já revisado (senão aparece o convite da Revisão).
  const mesSemProblema = (extra = {}) => {
    const d = comMes("2026-12", { saldoSantander: 300, santander: 900, interCartao: 300, juros: 0, previsto: false, faltam: [], ...extra });
    d["meses/2026-11"] = { ...d["meses/2026-11"], revisao: { feita: true } };
    return d;
  };

  it("o Mês não mostra avisos", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      assert.equal(await page.locator("#mes-como .aviso").count(), 0);
    }));

  it("o grave aparece inteiro e o resto vira 'Mais N avisos'", () =>
    noInicio({ docs: comLancamentos() }, async ({ page }) => {
      const visiveis = page.locator("#ipend .avisos > .aviso");
      assert.equal(await visiveis.count(), 1);
      assert.ok(await visiveis.first().evaluate((e) => e.classList.contains("aviso--perigo")), "o aviso à vista deveria ser o grave");
      const mais = page.locator("#ipend details.avisos-mais");
      assert.match(await mais.locator("summary").innerText(), /^Mais \d+ avisos/);
      assert.equal(await mais.evaluate((e) => e.open), false, "a lista começa fechada");
      assert.ok((await mais.locator("summary").boundingBox()).height >= 44, "alvo de toque abaixo de 44px");
      await mais.locator("summary").click();
      assert.equal(await mais.locator(".aviso").first().isVisible(), true);
    }));

  it("a regra do Caju vira aviso quando é quebrada", () =>
    noInicio({ docs: comLancamentos() }, async ({ page }) => {
      await page.locator("#ipend details.avisos-mais summary").click();
      assert.match(await visivel(page, "#ipend"), /Comida ou transporte fora do Caju/);
    }));

  it("um aviso leva à seção certa do Mês", () =>
    noInicio({ docs }, async ({ page }) => {
      await page.locator("#ipend .link-botao", { hasText: "Ver o Santander" }).first().click();
      assert.equal(await page.locator("#bancos-santander").isVisible(), true);
      assert.equal(await visivel(page, "#mlabel"), "Dezembro de 2026");
    }));

  it("sem nada grave, só o primeiro aviso fica à vista", () =>
    noInicio({ docs: mesSemProblema({ juros: 5, resgate: 500 }) }, async ({ page }) => {
      assert.equal(await page.locator("#ipend .aviso--perigo").count(), 0);
      assert.equal(await page.locator("#ipend .avisos > .aviso").count(), 1);
      assert.equal(await page.locator("#ipend .avisos > .aviso--aviso").count(), 1);
    }));

  // Sem nada fora do lugar, não aparece aviso nenhum: o Resultado e a Pepita já dizem que está tudo bem
  // (decidido pela Madu: aviso não repete o que a tela já mostra).
  it("sem nada fora do lugar, não aparece aviso nenhum", () =>
    noInicio({ docs: mesSemProblema() }, async ({ page }) => {
      assert.equal(await page.locator("#ipend .aviso").count(), 0);
      assert.equal(await page.locator("#ipend .avisos-mais").count(), 0);
    }));

  it("cheque especial e juros viram um aviso só, e os avisos não repetem o que a tela já mostra", () =>
    noInicio({ docs }, async ({ page }) => {
      const mais = page.locator("#ipend details.avisos-mais summary");
      if (await mais.count()) await mais.click();
      const avisos = await visivel(page, "#ipend");
      assert.match(avisos, /Conta Santander no cheque especial.*R\$\s?5,00 de juros e IOF/s);
      assert.doesNotMatch(avisos, /Juros e IOF do cheque especial/);
      for (const repetido of [/Saiu mais do que entrou/, /Vai faltar dinheiro/, /acima do teto/, /Já comprometido/, /está previst/, /Nada fora do lugar/])
        assert.doesNotMatch(avisos, repetido);
    }));

  it("o aviso do cheque especial explica o termo no \"?\", antes do X", () =>
    noInicio({ docs }, async ({ page }) => {
      const aviso = page.locator("#ipend .aviso", { hasText: "Conta Santander no cheque especial" });
      const ajuda = aviso.locator("details.ajuda");
      assert.equal(await ajuda.locator("summary").getAttribute("aria-label"), "Ajuda: o que é cheque especial");
      assert.equal(await aviso.locator("details.ajuda + .aviso__fechar").count(), 1);
      await ajuda.locator("summary").click();
      assert.match(await visivel(page, "#ipend"), /IOF é um imposto cobrado sobre o valor que você usa do limite\./);
    }));
});

describe("extratos e faturas", () => {
  it("uma linha por banco, com a fatura do mês, o vencimento e o saldo", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.locator("#mbancos tr").count(), 3);
      const santander = await visivel(page, "#bancos-santander");
      assert.match(santander, /R\$\s?405,00/); // saiu da conta: casa + pix + juros
      assert.match(santander, /R\$\s?1\.380,00 venceu dia 5 · Fechada/);
      assert.match(santander, /−\u2060?R\$\s?50,00/);
      assert.match(await visivel(page, "#bancos-inter"), /vence dia 25 · Em aberto/);
      assert.equal(await visivel(page, "#mfatura-col"), "Fatura de dezembro");
      assert.equal(await visivel(page, "#msaldo-col"), "Saldo hoje");
    }));

  it("sem banco escolhido, as entradas aparecem como sem extrato e o site diz o que fazer", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.locator('#mbancos td[data-rotulo="Entrou na conta"] .valor--sem-dados').count(), 3);
      assert.match(await visivel(page, "#mentradas"), /Sem banco escolhido: o salário \(R\$\s?2\.000,00\)/);
      assert.equal(await page.locator('#mentradas a[href="#fechar"]').count(), 1);
    }));

  it("com o banco de cada entrada escolhido, cada banco mostra quanto entrou", () =>
    comPagina({ docs: comMes("2026-12", { bancos: { salario: "santander", bolsa: "bb", outras: "inter" } }) }, async ({ page }) => {
      const entrou = (b) => visivel(page, `#bancos-${b} td[data-rotulo="Entrou na conta"]`);
      assert.match(await entrou("santander"), /R\$\s?2\.000,00/);
      assert.match(await entrou("inter"), /R\$\s?100,00/);
      assert.match(await entrou("bb"), /R\$\s?900,00/);
      assert.equal(await visivel(page, "#mentradas").catch(() => ""), "");
    }));

  it("o Fechar o mês fica travado e diz o que falta", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.match(await visivel(page, "#mfechar-texto"), /Dá para fechar quando o mês acabar e chegarem contas da casa e fatura do BB/);
      assert.equal(await page.locator("#mfechar-caixa button[disabled]").count(), 1);
    }));

  it("um mês que acabou sem nada faltando pode ser fechado, e dá para desfazer", () =>
    comPagina({ docs: comMes("2026-11", { previsto: true }) }, async ({ page, valoresGravados }) => {
      await page.click("#prev");
      assert.match(await visivel(page, "#mstat"), /Em aberto/);
      await page.click("#mfechar");
      await page.waitForFunction(() => /fechado/.test(document.getElementById("mfmsg")?.textContent || ""));
      assert.equal(valoresGravados["meses/2026-11"].previsto, false);
      assert.equal(valoresGravados["meses/2026-11"].santander, docs["meses/2026-11"].santander, "os números continuam os mesmos");
      await page.click("#mfmsg [data-desfazer]");
      await page.waitForFunction(() => /em aberto/.test(document.getElementById("mfmsg")?.textContent || ""));
      assert.equal(valoresGravados["meses/2026-11"].previsto, true);
    }));
});

describe("para onde foi e combinados", () => {
  it("explica que conta pelos lançamentos, e o Saiu pelas contas e faturas", () =>
    comPagina({}, async ({ page }) => {
      assert.equal(
        await visivel(page, "#dinheiro .mes__base"),
        "Aqui contamos o que você gastou nos lançamentos. Em “Saiu”, o que saiu das contas e faturas.",
      );
      assert.equal(
        await page.$eval("#dinheiro .mes__base", (e) => getComputedStyle(e).fontSize),
        "14px",
      );
    }));

  it("cada grupo abre numa rosca com as categorias, e Necessidades e Desejos têm cores diferentes", () => {
    const d = comLancamentos();
    d["lancamentos/z1"] = { data: "2026-12-04", desc: "LOJA INVENTADA", valor: 80, cat: "Vestimenta", meio: "Cartão Inter" };
    return comPagina({ docs: d }, async ({ page }) => {
      for (const g of ["Necessidades", "Desejos"])
        await page.locator("#grplist details.linha-detalhe", { hasText: g }).first().locator("summary").click();
      const roscas = await page.$$eval("#grplist .rosca", (e) => e.map((x) => x.className));
      assert.deepEqual(roscas, ["rosca", "rosca rosca--petroleo"]);
      assert.match(await visivel(page, "#grplist"), /Vestimenta\s*R\$\s?80,00\s*100%/);
    });
  });

  it("os grupos do 50/30/20 abrem com as categorias, e o que não virou lançamento é sem lançamento", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      assert.equal(await page.locator("#grplist details.linha-detalhe").count(), 3);
      const nec = page.locator("#grplist details.linha-detalhe").first();
      assert.match(await nec.locator("summary").innerText(), /Necessidades/);
      await nec.locator("summary").click();
      assert.match(await visivel(page, "#grplist details[open]"), /Mobilidade R\$\s?30,00/);
      assert.doesNotMatch(await visivel(page, "#grplist details[open]"), /Alimentação/, "o que foi pago com o Caju fica de fora");
      assert.match(await visivel(page, "#grplist .mes__semcat"), /Sem lançamento R\$\s?2\.480,00 saíram dos bancos e ainda não viraram lançamento/);
      assert.equal(await page.locator("#grplist [data-semcat]").count(), 0, "sem lançamento sem categoria, a lista não aparece");
      assert.equal(await page.locator("#grplist .mes__semcat [data-arquivos]").count(), 1, "o Atualizar dados está ali");
    }));

  // Dois lançamentos sem categoria (inventados) e um do Caju, que fica fora do Para onde foi.
  const comSemCategoria = () => ({
    ...comLancamentos(),
    "lancamentos/s1": { data: "2026-12-07", desc: "LOJA SEM CATEGORIA", meio: "Cartão Inter", valor: 50 },
    "lancamentos/s2": { data: "2026-12-02", desc: "PADARIA SEM CATEGORIA", meio: "Pix/débito", valor: 30 },
    "lancamentos/s3": { data: "2026-12-03", desc: "ALMOCO NO VALE", meio: "Caju VR", valor: 25 },
  });

  it("separa os lançamentos sem categoria do que ainda não virou lançamento", () =>
    comPagina({ docs: comSemCategoria() }, async ({ page }) => {
      const lista = page.locator("#grplist [data-semcat]");
      assert.match(await visivel(page, "#grplist [data-semcat] summary"), /Sem categoria R\$\s?80,00 · 2 lançamentos/);
      assert.match(await visivel(page, "#grplist .mes__semcat"), /Sem lançamento R\$\s?2\.400,00/, "a soma dos sem categoria sai daqui");
      await lista.locator("summary").click();
      const descricoes = await lista.locator(".lancamento__descricao").allInnerTexts();
      assert.deepEqual(descricoes, ["LOJA SEM CATEGORIA", "PADARIA SEM CATEGORIA"], "do mais novo para o mais antigo, sem o Caju");
      assert.equal(await lista.locator(".selo").count(), 1, "o selo fica só no título, não se repete em cada linha");
    }));

  it("escolher a categoria ali mesmo grava, deixa a lista aberta e leva o foco ao próximo", () =>
    comPagina({ docs: comSemCategoria() }, async ({ page, valoresGravados }) => {
      await page.click("#grplist [data-semcat] summary");
      await page.selectOption('#grplist [data-cat-de="s1"]', "Vestimenta");
      await page.waitForFunction(() => /agora é Vestimenta/.test(document.getElementById("mscmsg").textContent));
      assert.equal(valoresGravados["lancamentos/s1"].cat, "Vestimenta");
      assert.equal(await page.locator("#grplist [data-semcat][open]").count(), 1, "a lista continua aberta");
      assert.match(await visivel(page, "#grplist [data-semcat] summary"), /Sem categoria R\$\s?30,00 · 1 lançamento/);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.catDe), "s2", "o foco vai para o próximo");
      assert.match(await visivel(page, "#grplist .mes__semcat"), /Sem lançamento R\$\s?2\.400,00/, "o que não virou lançamento não muda");

      await page.selectOption('#grplist [data-cat-de="s2"]', "Alimentação (desejo)");
      await page.waitForFunction(() => !document.querySelector("#grplist [data-semcat]"));
      assert.equal(await page.evaluate(() => document.activeElement.id), "dinheiro-t", "acabou: o foco vai para o título do bloco");
      assert.match(await visivel(page, "#mscmsg"), /agora é Alimentação \(desejo\)\. Desfazer/);
    }));

  it("os combinados mostram o teto dos cartões e o quanto guardar, sem os vales do Caju", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      const comb = await visivel(page, "#metlist");
      assert.match(comb, /Cartão Santander R\$\s?1\.380,00 de R\$\s?1\.200,00/);
      assert.doesNotMatch(comb, /Caju/, "os combinados antigos do Caju ficam guardados, mas não aparecem");
      assert.match(comb, /Guardar na reserva R\$\s?100,00 de R\$\s?50,00/);
      assert.match(await visivel(page, "#grplist"), /Futuro R\$\s?100,00/, "o guardado é o mesmo no Para onde foi");
    }));
});

describe("lançamentos", () => {
  it("mostra os 5 mais recentes; os outros só entram na tela ao abrir, e todos contam nos totais", async () => {
    const d = comLancamentos();
    for (let i = 0; i < 20; i++)
      d[`lancamentos/z${i}`] = { data: `2026-12-${String(1 + (i % 10)).padStart(2, "0")}`, desc: `Gasto ${i}`, cat: "Mobilidade", meio: "Conta Inter", valor: 10 };
    return comPagina({ docs: d }, async ({ page }) => {
      const grupos = await visivel(page, "#grplist");
      assert.equal(await page.locator("#mlanc .lancamento").count(), 5);
      assert.equal(await visivel(page, "#mlanc .mes__mais summary"), "Ver os outros 18 lançamentos");
      await page.click("#mlanc .mes__mais summary");
      await page.locator("#mlanc .lancamento").nth(22).waitFor();
      assert.equal(await page.locator("#mlanc .lancamento").count(), 23);
      assert.equal(await visivel(page, "#grplist"), grupos, "os totais não dependem do que está aberto");
      assert.match(grupos, /Necessidades R\$\s?230,00/, "os 20 de Mobilidade (R$ 200) contam");
    });
  });

  it("do mais novo para o mais antigo, com o banco, a data e a categoria", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      const descricoes = await page.$$eval("#mlanc .lancamento__descricao", (e) => e.map((x) => x.textContent));
      assert.deepEqual(descricoes, ["Aporte", "Corrida de carro", "Mercado"]);
      assert.match(await visivel(page, "#mlanc .lancamento >> nth=1"), /Corrida de carro 4 dez · Inter, cartão −\u2060?R\$\s?30,00 Mobilidade/);
      assert.match(await visivel(page, "#mlanc .lancamento >> nth=2"), /Caju, vale não informado/);
    }));

  it("apagar um lançamento pede confirmação pelo Desfazer", () =>
    comPagina({ docs: comLancamentos() }, async ({ page, apagados }) => {
      await page.click('#mlanc [data-del="a2"]');
      await page.waitForFunction(() => /apagado/.test(document.getElementById("mlmsg").textContent));
      assert.deepEqual(apagados, ["lancamentos/a2"]);
      assert.equal(await page.locator("#mlmsg [data-desfazer]").count(), 1);
    }));

  it("um nome antigo de categoria aparece com o nome novo", () =>
    comPagina({ docs: { ...comLancamentos(), "lancamentos/a3": { data: "2026-11-28", desc: "Camiseta", cat: "Roupa de trabalho", meio: "Pix/débito", valor: 80 } } }, async ({ page }) => {
      await page.click("#prev");
      assert.match(await visivel(page, "#mlanc"), /Camiseta .* Vestimenta/);
    }));

  it("mês sem lançamentos diz o que fazer", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.match(await visivel(page, "#mlanc"), /Nenhum lançamento em dezembro/);
    }));
});

describe("Caju", () => {
  it("cada vale mostra o saldo e quanto saiu dele no mês", () =>
    comPagina({ docs: { ...comMes("2026-12", { cajuVA: 310 }), "lancamentos/v1": { data: "2026-12-02", desc: "Almoço", cat: "Alimentação (necessidade)", meio: "Caju VR", valor: 42 } } }, async ({ page }) => {
      assert.equal(await page.locator("#cajulist .numeros__item").count(), 6);
      assert.match(await visivel(page, "#cajulist .numeros__item >> nth=0"), /VA R\$\s?310,00 nada lançado/);
      assert.match(await visivel(page, "#cajulist .numeros__item >> nth=1"), /VR sem extrato gastou R\$\s?42,00/);
      assert.doesNotMatch(await visivel(page, "#cajulist"), /em dezembro/, "o mês já está no topo da tela");
    }));
});

describe("notas do mês", () => {
  it("os itens [CONFIRMAR] aparecem em A confirmar, e confirmar tira a marca", () =>
    comPagina({ docs: comLancamentos() }, async ({ page, valoresGravados }) => {
      assert.equal(await page.inputValue("#mnota"), "Nota inventada. [CONFIRMAR] um valor.");
      assert.match(await visivel(page, "#mconfirmar"), /Nota inventada\. um valor\./);
      await page.check("#mconfirmar input");
      await page.waitForFunction(() => /confirmado/.test(document.getElementById("mnmsg").textContent));
      assert.equal(valoresGravados["meses/2026-12"].obs, "Nota inventada. um valor.");
      assert.equal(valoresGravados["meses/2026-12"].santander, docs["meses/2026-12"].santander, "os números continuam os mesmos");
    }));

  it("salvar as notas guarda o texto do mês", () =>
    comPagina({ docs }, async ({ page, valoresGravados }) => {
      await page.fill("#mnota", "Uma nota inventada.");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => /salvas/.test(document.getElementById("mnmsg").textContent));
      assert.equal(valoresGravados["meses/2026-12"].obs, "Uma nota inventada.");
    }));

  it("Marcar para confirmar põe a marca na linha do cursor, e ela vai para A confirmar ao salvar", () =>
    comPagina({ docs }, async ({ page, valoresGravados }) => {
      await page.fill("#mnota", "Primeira linha.\nConferir a conta de luz.");
      await page.evaluate(() => document.getElementById("mnota").setSelectionRange(20, 20));
      await page.click("#mnota-marcar");
      assert.equal(await page.inputValue("#mnota"), "Primeira linha.\n[CONFIRMAR] Conferir a conta de luz.");
      assert.match(await visivel(page, "#mnmsg"), /Use Salvar notas para não perder/);
      await page.click("#mnota-marcar");
      assert.match(await visivel(page, "#mnmsg"), /já está marcada/);
      assert.equal(await page.inputValue("#mnota"), "Primeira linha.\n[CONFIRMAR] Conferir a conta de luz.", "não marca duas vezes");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => /salvas/.test(document.getElementById("mnmsg").textContent));
      assert.equal(valoresGravados["meses/2026-12"].obs, "Primeira linha.\n[CONFIRMAR] Conferir a conta de luz.");
      assert.match(await visivel(page, "#mconfirmar"), /Conferir a conta de luz\./);
    }));
});

describe("no celular", () => {
  for (const largura of [320, 390]) {
    it(`em ${largura}px, nada passa da largura da tela`, () =>
      comPagina({ docs: comLancamentos(), largura }, async ({ page }) => {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "rolagem lateral");
        assert.ok((await page.locator("#next").boundingBox()).x + 44 <= largura, "a seta do próximo mês saiu da tela");
      }));
  }
});

describe("esqueleto de carregamento (U18)", () => {
  it("some quando os dados chegam", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.evaluate(() => document.body.classList.contains("carregando")), false);
    }));

  it("aparece no lugar dos blocos vazios enquanto carrega", () =>
    comPagina({ docs }, async ({ page }) => {
      await page.evaluate(() => { document.body.classList.add("carregando"); document.getElementById("mcomo").innerHTML = ""; });
      assert.equal(await page.locator("#mcomo").evaluate((e) => getComputedStyle(e, "::before").minHeight), "88px");
      assert.equal(await page.locator("#mcomo").evaluate((e) => getComputedStyle(e, "::before").animationName), "esqueleto-brilho"); // o mesmo brilho do .esqueleto do design system
    }));

  it("respeita quem pede menos movimento", () =>
    comPagina({ docs }, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate(() => { document.body.classList.add("carregando"); document.getElementById("mcomo").innerHTML = ""; });
      assert.equal(await page.locator("#mcomo").evaluate((e) => getComputedStyle(e, "::before").animationName), "none");
    }));
});
