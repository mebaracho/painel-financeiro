// A tela Início (o mês de hoje, combinados, pendências e o panorama do ano) e a tela Ano (resultado de cada mês, entradas e saídas, já comprometido, renda prevista).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { docs, comRendaPrevista, comMesNegativo, comLancamentos, comObjetivos } = require("./dados");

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
// O texto como aparece na tela (sem o que está escondido, como o balão de ajuda fechado).
const visivel = (page, sel) => page.innerText(sel).then((t) => t.replace(/\s+/g, " ").trim());

describe("tela Início", () => {
  it("um destaque por tela: só o Resultado usa tipo-destaque; o Livre para gastar usa tipo-numero (48px)", () =>
    comPagina({ docs: comLancamentos(), largura: 1280 }, async ({ page }) => {
      assert.equal(await page.locator("#imes .destaque:not(.destaque--secundario)").count(), 1);
      const tamanho = (sel) =>
        page.locator(sel).first().evaluate((el) => {
          const c = getComputedStyle(el);
          return { px: parseFloat(c.fontSize), peso: c.fontWeight, linha: parseFloat(c.lineHeight) / parseFloat(c.fontSize) };
        });
      const resultado = await tamanho("#imes .destaque:not(.destaque--secundario) .destaque__valor");
      const livre = await tamanho("#imes .destaque--secundario .destaque__valor");
      assert.match(await visivel(page, "#imes .destaque--secundario"), /Livre para gastar/);
      assert.equal(livre.px, 48);
      assert.equal(livre.peso, "700");
      assert.ok(Math.abs(livre.linha - 1.1) < 0.01, "entrelinha 1,1");
      assert.ok(resultado.px > livre.px, "o Resultado é maior que o Livre para gastar");
    }));

  it("no celular o Livre para gastar encolhe para 32px e continua menor que o Resultado", () =>
    comPagina({ docs: comLancamentos(), largura: 390 }, async ({ page }) => {
      const px = (sel) => page.locator(sel).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      const resultado = await px("#imes .destaque:not(.destaque--secundario) .destaque__valor");
      const livre = await px("#imes .destaque--secundario .destaque__valor");
      assert.equal(livre, 32);
      assert.equal(resultado, 48);
    }));

  it("pesos: h1 em tipo-titulo-1 (700), valores comuns em 600 e a nota do previsto com no máximo 68 caracteres", () =>
    comPagina({ docs }, async ({ page }) => {
      const h1s = await page.$$eval("h1", (l) => l.map((h) => h.classList.contains("tipo-titulo-1")));
      assert.ok(h1s.length >= 7 && h1s.every(Boolean), "todo h1 tem a classe tipo-titulo-1");
      const estilo = (sel, prop) => page.locator(sel).first().evaluate((el, p) => getComputedStyle(el)[p], prop);
      assert.equal(await estilo("[data-view=inicio] h1", "fontWeight"), "700");
      assert.equal(await estilo("#ipano .numeros__valor", "fontWeight"), "600");
      assert.notEqual(await estilo("#ipano .nota-previsto", "maxWidth"), "none");
    }));

  it("diz o mês de hoje e até que dia os números vão", () =>
    comPagina({ docs }, async ({ page }) => {
      assert.equal(await page.textContent("[data-view=inicio] h1"), "Início");
      assert.equal(await visivel(page, "#iperiodo"), "Dezembro de 2026 · até hoje, dia 11");
    }));

  // Com a conta no positivo, a fala cita o combinado estourado (o cheque especial vem antes, no teste mais abaixo).
  const semCheque = (extra = {}) => ({
    ...comLancamentos(),
    "meses/2026-12": { ...comLancamentos()["meses/2026-12"], saldoSantander: 100, ...extra },
  });
  it("como está o mês: a Pepita, o Resultado e o Livre para gastar, os dois como previstos", () =>
    comPagina({ docs: semCheque() }, async ({ page }) => {
      const mes = await visivel(page, "#imes");
      assert.match(mes, /Dezembro está no azul, mas o cartão Santander passou do combinado\. Vale olhar ele primeiro\./);
      assert.doesNotMatch(mes, /Você/, "a fala fala do mês, sem \"você\"");
      assert.match(mes, /Resultado do mês até hoje R\$\s?490,00/);
      assert.match(mes, /Livre para gastar R\$\s?440,00/);
      assert.equal(await page.locator("#imes .fala img[src*='surpresa']").count(), 1, "a Pepita fica surpresa");
      assert.equal(await page.locator("#imes .valor--previsto").count(), 2);
      assert.match(await visivel(page, "#imes .nota-previsto"), /em andamento/);
    }));

  it("no vermelho, o Livre para gastar fica em R$ 0,00 e o ? diz quanto a conta deu", () =>
    comPagina(
      { docs: semCheque({ santander: 6000 }) },
      async ({ page }) => {
        const mes = await visivel(page, "#imes");
        assert.match(mes, /Resultado do mês até hoje −\u2060?R\$\s?\d/, "o quanto falta fica no Resultado");
        assert.match(mes, /Livre para gastar R\$\s?0,00/);
        assert.match(mes, /Dezembro está no vermelho e o cartão Santander passou do combinado\. Vale olhar ele primeiro\./);
        assert.equal(await page.locator("#imes .destaque:has-text('Livre para gastar') .valor--negativo").count(), 0);
        await page.locator("#imes details.ajuda").last().locator("summary").click();
        assert.match(await visivel(page, "#imes details.ajuda[open]"), /A conta dá −\u2060?R\$\s?[\d.]+,\d{2}: como não dá para gastar o que não sobrou, fica em R\$\s?0,00\./);
      },
    ));

  it("o ? do Livre para gastar mostra a conta com os números", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      const ajudas = page.locator("#imes details.ajuda");
      await ajudas.last().locator("summary").click();
      assert.match(await visivel(page, "#imes details.ajuda[open]"), /R\$/);
    }));

  it("o resultado do mês é o maior número da tela", () =>
    comPagina({ docs, largura: 390 }, async ({ page }) => {
      const tam = (sel) => page.$eval(sel, (e) => parseFloat(getComputedStyle(e).fontSize));
      assert.ok((await tam("#imes .destaque__valor")) >= 32, "número do resultado pequeno demais");
    }));

  it("mês sem números: a Pepita fica neutra, nada vira zero e o link leva a Fechar o mês", () =>
    comPagina({ docs: Object.fromEntries(Object.entries(docs).filter(([k]) => k !== "meses/2026-12")) }, async ({ page }) => {
      const mes = await visivel(page, "#imes");
      assert.match(mes, /Ainda não há números de dezembro/);
      assert.doesNotMatch(mes, /R\$\s?0,00/);
      assert.equal(await page.locator("#imes .valor--sem-dados").count(), 2);
      assert.equal(await page.locator('#imes a[href="#fechar"]').count(), 1);
    }));

  it("combinados mais apertados: o mais estourado vem primeiro", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      const nomes = await page.$$eval("#icomb .medidor__nome", (e) => e.map((x) => x.textContent.trim()));
      assert.deepEqual(nomes.slice(0, 2), ["Cartão Santander", "Cartão Inter"]);
      // Necessidades e Desejos não são combinados: o limite de cada grupo fica no Para onde foi.
      assert.ok(!nomes.some((x) => x === "Necessidades" || x === "Desejos"), `grupo nos combinados: ${nomes}`);
      assert.match(await visivel(page, "#icomb"), /Passou do combinado/);
      assert.equal(await page.locator('#icomb a[href="#dinheiro"]').count(), 1);
    }));

  it("combinado que passou: a barra inteira é o gasto e marca onde o combinado acaba", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      const primeiro = page.locator("#icomb .medidor").first();
      assert.match(await primeiro.getAttribute("class"), /medidor--passou/);
      const barra = primeiro.locator(".medidor__barra");
      const limite = parseFloat(await barra.evaluate((e) => e.style.getPropertyValue("--limite")));
      assert.ok(limite > 0 && limite < 100, `o combinado deveria ser parte da barra, veio ${limite}%`);
      const [larguraBarra, larguraTrilho] = await barra.evaluate((e) => [e.offsetWidth, e.parentElement.clientWidth]);
      assert.equal(larguraBarra, larguraTrilho, "a barra de quem passou ocupa o trilho inteiro");
      assert.match(await primeiro.locator('[role="meter"]').getAttribute("aria-label"), /passou R\$/);
    }));

  it("o combinado de cada cartão tem a cor do banco", () =>
    comPagina({ docs: comLancamentos() }, async ({ page }) => {
      const classe = (nome) =>
        page.locator("#icomb .medidor", { has: page.locator(".medidor__nome", { hasText: nome }) }).first().getAttribute("class");
      assert.match(await classe("Cartão Santander"), /medidor--banco banco--santander/);
      assert.match(await classe("Cartão Inter"), /medidor--banco banco--inter/);
      // a situação continua no selo, com ícone e palavra
      assert.match(await visivel(page, "#icomb"), /Passou do combinado/);
    }));

  it("pendências: o grave aparece inteiro e o resto fica em 'Mais N avisos'", () =>
    comPagina({ docs }, async ({ page }) => {
      const pend = await visivel(page, "#ipend");
      assert.match(pend, /Tem 1 coisa para resolver primeiro/);
      assert.match(pend, /Grave: Conta Santander no cheque especial/);
      assert.match(pend, /Hoje em −\u2060?R\$\s?50,00\. Este mês, R\$\s?5,00 de juros e IOF/);
      assert.match(pend, /Mais 2 avisos/); // os extratos que faltam e o convite para revisar novembro (fase 7)
      assert.equal(await page.locator("#ipend details.avisos-mais[open]").count(), 0);
    }));

  it("a fala cita só o mais grave: o cheque especial vem antes do combinado, no vermelho e no azul", async () => {
    const mes = comLancamentos()["meses/2026-12"];
    const casos = [
      [{ ...mes, santander: 6000, saldoSantander: -200 }, /^Dezembro está no vermelho e a conta Santander entrou no cheque especial\. Esse é o primeiro ponto a resolver\.$/],
      [{ ...mes, saldoSantander: -200 }, /^Dezembro está no azul, mas a conta Santander entrou no cheque especial\. Esse é o primeiro ponto a resolver\.$/],
    ];
    for (const [m, frase] of casos)
      await comPagina({ docs: { ...comLancamentos(), "meses/2026-12": m } }, async ({ page }) => {
        assert.match(await visivel(page, "#imes .fala__balao"), frase);
      });
  });

  it("panorama do ano: os totais, uma coluna dupla por mês e o mês de hoje marcado", () =>
    comPagina({ docs }, async ({ page }) => {
      const pano = await visivel(page, "#ipano");
      assert.match(pano, /Entrou R\$\s?30\.000,00/);
      assert.match(pano, /Saiu R\$\s?22\.850,00/);
      assert.match(pano, /Sobrou R\$\s?7\.150,00/);
      assert.doesNotMatch(pano, /Na reserva/, "o atalho Ir para a Reserva já cobre");
      assert.equal(await page.locator("#ipano .pares__mes").count(), 10); // março a dezembro
      assert.equal(await page.getAttribute("#ipano .pares__mes[aria-current]", "data-k"), "2026-12");
    }));

  it("panorama: clicar num mês abre aquele mês na tela Mês", () =>
    comPagina({ docs }, async ({ page }) => {
      await page.click('#ipano .pares__mes[data-k="2026-09"]');
      await page.waitForFunction(() => location.hash === "#/mes");
      assert.match(await visivel(page, "#mlabel"), /setembro/i);
    }));

  it("panorama no celular: cada mês tem pelo menos 44px e a lista começa no mês de hoje", () =>
    comPagina({ docs, largura: 390 }, async ({ page }) => {
      const larguras = await page.$$eval("#ipano .pares__mes", (e) => e.map((x) => x.getBoundingClientRect().width));
      assert.ok(Math.min(...larguras) >= 44, `mês estreito demais: ${Math.min(...larguras)}px`);
      const hoje = await page.$eval("#ipano .pares__mes[aria-current]", (e) => {
        const r = e.getBoundingClientRect(), l = e.closest(".pares__lista").getBoundingClientRect();
        return r.left >= l.left - 1 && r.right <= l.right + 1;
      });
      assert.ok(hoje, "o mês de hoje deveria aparecer sem rolar");
    }));

  it("reserva por objetivo: clicar num objetivo abre a Reserva no cartão dele", () =>
    comPagina({ docs: comObjetivos() }, async ({ page }) => {
      await page.click('#ipano [data-objetivo="passeio"]');
      await page.waitForFunction(() => location.hash === "#/reserva");
      await page.waitForFunction(() => document.activeElement && document.activeElement.id === "obj-passeio");
      assert.equal(await page.$eval("#obj-passeio", (e) => e.textContent.trim()), "Passeio");
    }));

  it("resultado negativo do ano diz 'Faltou'", () =>
    comPagina({ docs: { ...docs, "meses/2026-03": { ...docs["meses/2026-03"], santander: 90000 } } }, async ({ page }) => {
      assert.match(await visivel(page, "#ipano"), /Faltou/);
    }));

  it("Registrar gasto abre o painel ao lado, sem sair do Início", () =>
    comPagina({ docs }, async ({ page }) => {
      await page.click("#iregistrar");
      assert.equal(await page.isVisible("#registrar"), true);
      assert.equal(await page.evaluate(() => location.hash), "#/inicio");
      assert.equal(await page.getAttribute("#iregistrar", "aria-expanded"), "true");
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
      assert.equal(await texto(page, "#aperiodo"), "Março a dezembro de 2026 · até hoje, dia 11");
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
      assert.match(await texto(page, "#ano-fluxo-t"), /Entrou e saiu em 2026/);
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
      assert.match(saidas, /^Saiu: Santander, cartão R\$/);
      assert.match(await texto(page, "#afluxo .legenda"), /^Cheio é cartão, listrado é conta:\s*Santander.*Inter.*Banco do Brasil/);
    }));

  it("as entradas também são divididas pelo banco de cada entrada", () => {
    const comBancos = structuredClone(docs);
    for (const [k, v] of Object.entries(comBancos))
      if (k.startsWith("meses/")) v.bancos = { salario: "santander", bolsa: "inter", outras: "bb" };
    return noAno({ docs: comBancos }, async ({ page }) => {
      const entradas = await page.getAttribute("#afluxo .fluxo__linha:nth-child(1) .fluxo__trilho", "aria-label");
      assert.match(entradas, /^Entrou: Santander, conta R\$.*Inter, conta R\$.*Banco do Brasil, conta R\$/);
      assert.doesNotMatch(entradas, /sem banco/i);
      assert.equal(await page.locator("#afluxo .fluxo__linha:nth-child(1) .listrado-conta.banco--santander").count(), 1);
    });
  });

  it("entrada sem banco escolhido aparece como tal, numa cor neutra, sem chutar o banco", () =>
    noAno({ docs }, async ({ page }) => {
      const entradas = await page.getAttribute("#afluxo .fluxo__linha:nth-child(1) .fluxo__trilho", "aria-label");
      assert.match(entradas, /Sem banco escolhido R\$/);
      assert.match(await texto(page, "#afluxo .legenda"), /Entrada sem banco escolhido/);
      assert.match(await texto(page, "#afluxo"), /escolha o banco de cada entrada no Fechar o mês/);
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
      assert.match(await texto(page, "#mlabel"), /Maio de 2026/);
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

  // O comprometido mora aqui: as Pendências não repetem em aviso (decidido pela Madu).
  it("as Pendências não repetem o comprometido em aviso", () =>
    comPagina({ docs, rota: "#/inicio" }, async ({ page }) => {
      assert.equal(await page.locator('#ipend a[href="#ano-comprometido"]').count(), 0);
    }));
});

describe("renda prevista (N2): o que não tem comprovante aparece como previsto", () => {
  it("o panorama do Início marca as entradas como previstas e diz por quê", () =>
    comPagina({ docs: comRendaPrevista() }, async ({ page }) => {
      assert.equal(await page.locator("#ipano .numeros .valor--previsto").count() >= 1, true);
      assert.match(await visivel(page, "#ipano .nota-previsto"), /junho usa a renda base/);
      assert.equal(await page.locator('#ipano .pares__mes[data-k="2026-06"] .pares__barra--previsto').count(), 1);
    }));

  it("as entradas do Ano têm um trecho listrado e a nota de previsto", () =>
    noAno({ docs: comRendaPrevista() }, async ({ page }) => {
      assert.equal(await page.locator("#afluxo .fluxo__linha:first-child .tracejado-previsto").count(), 1, "trecho previsto na barra Entrou");
      const previsto = await page.locator("#afluxo .legenda .tracejado-previsto").evaluate((el) => {
        const c = getComputedStyle(el);
        return { fundo: c.backgroundImage, contorno: c.outlineStyle };
      });
      assert.deepEqual(previsto, { fundo: "none", contorno: "dashed" }, "previsto: só o contorno tracejado, sem listras");
      assert.match(await texto(page, "#afluxo .legenda"), /Tracejado é previsto/);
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
      assert.match(await texto(page, "#mcomo .nota-previsto"), /salário de junho ainda não tem extrato/);
      assert.ok((await page.locator("#mcomo .valor--previsto").count()) > 0, "o valor previsto deveria aparecer marcado");
    }));

  it("sem nada previsto, não aparece aviso de renda prevista", () =>
    noAno({ docs }, async ({ page }) => {
      assert.equal(await page.locator("#afluxo .tracejado-previsto").count(), 0);
    }));
});
