// Combinados editáveis (fase 4b): o lápis, o Novo combinado, o Tirar, os grupos do 50/30/20
// e o valor que vale em cada mês. O valor novo vale do mês seguinte ao da tela; o mês da tela não muda.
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
  const ctx = await abrirPagina(navegador, url, { rota: "#/mes", docs: comLancamentos(), ...opcoes });
  try {
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const visivel = (page, sel) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, " ").trim());
const comMetas = (extra) => {
  const d = comLancamentos();
  d["config/metas"] = { ...d["config/metas"], ...extra };
  return d;
};
// Espera o site gravar config/metas e devolve o que foi gravado.
async function metasGravadas(page, ctx) {
  await page.waitForFunction(() => !document.querySelector("[data-form-combinado]"));
  return ctx.valoresGravados["config/metas"];
}
const proximoMes = (page) => page.click("#next");
const mesAnterior = (page) => page.click("#prev");

describe("lápis dos combinados", () => {
  it("cada combinado tem um lápis com o nome dele", () =>
    comPagina({}, async ({ page }) => {
      for (const nome of ["Cartão Santander", "Cartão Inter", "Guardar na reserva"])
        assert.equal(await page.locator(`#metlist [aria-label="Mudar o combinado de ${nome}"]`).count(), 1, nome);
      assert.equal(await page.locator("#metlist [data-editar]").count(), 4, "3 lápis e o Novo combinado");
    }));

  it("abre o formulário, diz a partir de quando vale e põe o foco no valor", () =>
    comPagina({}, async ({ page }) => {
      await page.click('[data-editar="cartao:Inter"]');
      const form = await visivel(page, "[data-form-combinado]");
      assert.match(form, /Novo combinado para janeiro/);
      assert.match(form, /Hoje é R\$\s?400,00\. O valor novo vale a partir de janeiro de 2027; dezembro não muda\./);
      assert.match(form, /Tirar este combinado/);
      assert.equal(await page.evaluate(() => document.activeElement.id), "cb-valor");
      assert.equal(await page.getAttribute('[data-editar="cartao:Inter"]', "aria-expanded"), "true");
      assert.equal(await page.locator("[data-form-combinado]").count(), 1, "só um formulário aberto");
    }));

  it("valor vazio ou zero mostra o erro, com ícone e palavra, e não grava nada", () =>
    comPagina({}, async ({ page, gravados }) => {
      await page.click('[data-editar="cartao:Inter"]');
      await page.click("[data-form-combinado] [type=submit]");
      assert.match(await visivel(page, "#cb-erro"), /Escreva um valor maior que zero/);
      assert.equal(await page.locator("#cb-erro svg").count(), 1);
      assert.equal(await page.getAttribute("#cb-valor", "aria-invalid"), "true");
      assert.equal(await page.evaluate(() => document.activeElement.id), "cb-valor");
      await page.fill("#cb-valor", "0");
      await page.click("[data-form-combinado] [type=submit]");
      assert.match(await visivel(page, "#cb-erro"), /maior que zero/);
      assert.ok(!gravados.includes("config/metas"));
    }));

  it("salvar vale do mês seguinte, o mês da tela não muda e dá para desfazer", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar="cartao:Inter"]');
      await page.fill("#cb-valor", "450");
      await page.click("[data-form-combinado] [type=submit]");
      const m = await metasGravadas(page, ctx);
      assert.deepEqual(m.combinados, { "cartao:Inter": [{ de: "2027-01", valor: 450 }] });
      assert.equal(m.tetoInter, 400, "o valor de antes continua guardado para os meses anteriores");
      assert.match(await visivel(page, "#mcmsg"), /Cartão Inter passa a R\$\s?450,00 a partir de janeiro de 2027\. Desfazer/);
      assert.match(await visivel(page, "#metlist"), /Cartão Inter R\$\s?420,00 de R\$\s?400,00/, "dezembro não muda");
      await proximoMes(page);
      assert.match(await visivel(page, "#metlist"), /Cartão Inter combinado de R\$\s?450,00/);
      await mesAnterior(page);
      await page.click("#mcmsg button");
      await page.waitForFunction(() => /Desfeito|desfeit/i.test(document.getElementById("mcmsg").textContent) || !document.querySelector("#mcmsg button"));
      assert.equal(ctx.valoresGravados["config/metas"].combinados, undefined, "o Desfazer volta ao que era");
    }));

  it("Tirar este combinado: some do mês seguinte em diante e continua no mês da tela", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar="cartao:Santander"]');
      await page.click("[data-tirar-combinado]");
      const m = await metasGravadas(page, ctx);
      assert.deepEqual(m.combinados, { "cartao:Santander": [{ de: "2027-01", valor: null }] });
      assert.match(await visivel(page, "#mcmsg"), /Cartão Santander sai dos combinados a partir de janeiro de 2027/);
      assert.match(await visivel(page, "#metlist"), /Cartão Santander/);
      await proximoMes(page);
      assert.doesNotMatch(await visivel(page, "#metlist"), /Cartão Santander/);
    }));

  it("Cancelar e Esc fecham o formulário e devolvem o foco ao lápis", () =>
    comPagina({}, async ({ page, gravados }) => {
      await page.click('[data-editar="cartao:Santander"]');
      await page.fill("#cb-valor", "999");
      await page.click("[data-cancelar-combinado]");
      assert.equal(await page.locator("[data-form-combinado]").count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.editar), "cartao:Santander");
      await page.click('[data-editar="cartao:Santander"]');
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("[data-form-combinado]").count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.editar), "cartao:Santander");
      assert.ok(!gravados.includes("config/metas"));
    }));

  it("trocar de mês fecha o formulário", () =>
    comPagina({}, async ({ page }) => {
      await page.click('[data-editar="cartao:Santander"]');
      await proximoMes(page);
      assert.equal(await page.locator("[data-form-combinado]").count(), 0);
    }));

  it("mudar o Guardar na reserva grava no plano de aportes", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar="guardar"]');
      await page.fill("#cb-valor", "80");
      await page.click("[data-form-combinado] [type=submit]");
      const m = await metasGravadas(page, ctx);
      assert.deepEqual(m.aportes, [{ de: "2026-01", valor: 50 }, { de: "2027-01", valor: 80 }]);
      assert.equal(m.combinados, undefined);
    }));
});

describe("Novo combinado", () => {
  it("só oferece o que ainda não tem combinado e começa no mês seguinte", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar="novo"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), "cb-alvo");
      const opcoes = await page.$$eval("#cb-alvo option", (os) => os.map((o) => o.textContent));
      assert.ok(opcoes.includes("Vestimenta"));
      assert.ok(!opcoes.some((o) => o.includes("Caju")), "os vales do Caju não viram combinado");
      for (const ja of ["Cartão Santander", "Cartão Inter", "Guardar na reserva"])
        assert.ok(!opcoes.includes(ja), ja + " já tem combinado");
      assert.match(await visivel(page, "[data-form-combinado]"), /Vale a partir de janeiro de 2027; dezembro não muda\./);
      assert.equal(await page.locator("[data-tirar-combinado]").count(), 0);
      await page.selectOption("#cb-alvo", "categoria:Vestimenta");
      await page.fill("#cb-valor", "300");
      await page.click("[data-form-combinado] [type=submit]");
      const m = await metasGravadas(page, ctx);
      assert.deepEqual(m.combinados, { "categoria:Vestimenta": [{ de: "2027-01", valor: 300 }] });
      assert.match(await visivel(page, "#mcmsg"), /Novo combinado: Vestimenta, R\$\s?300,00 por mês a partir de janeiro de 2027/);
      assert.doesNotMatch(await visivel(page, "#metlist"), /Vestimenta/, "dezembro não muda");
      await proximoMes(page);
      assert.match(await visivel(page, "#metlist"), /Vestimenta R\$\s?80,00 de R\$\s?300,00/);
    }));

  it("valor errado não perde o que foi escolhido", () =>
    comPagina({}, async ({ page }) => {
      await page.click('[data-editar="novo"]');
      await page.selectOption("#cb-alvo", "categoria:Casa");
      await page.click("[data-form-combinado] [type=submit]");
      assert.match(await visivel(page, "#cb-erro"), /maior que zero/);
      assert.equal(await page.inputValue("#cb-alvo"), "categoria:Casa");
    }));
});

describe("grupos do 50/30/20", () => {
  it("têm limite, não combinado: mudam por um link dentro do grupo, sem Tirar", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('#grplist details:has([data-editar="grupo:Desejos"]) summary');
      assert.equal(await visivel(page, '[data-editar="grupo:Desejos"]'), "Mudar o limite de Desejos");
      await page.click('[data-editar="grupo:Desejos"]');
      assert.match(await visivel(page, "#grplist [data-form-combinado]"), /Novo limite para janeiro/);
      assert.equal(await page.locator("#grplist [data-form-combinado]").count(), 1);
      assert.equal(await page.locator("[data-tirar-combinado]").count(), 0);
      assert.match(await visivel(page, "#grplist [data-form-combinado]"), /Hoje é R\$\s?900,00/);
      await page.fill("#cb-valor", "1000");
      await page.click("[data-form-combinado] [type=submit]");
      const m = await metasGravadas(page, ctx);
      assert.deepEqual(m.combinados, { "grupo:Desejos": [{ de: "2027-01", valor: 1000 }] });
      assert.match(await visivel(page, "#mgmsg"), /Desejos passa a R\$\s?1\.000,00 a partir de janeiro de 2027/);
      assert.match(await page.textContent("#grplist"), /de R\$\s?900,00/, "dezembro não muda");
      await proximoMes(page);
      assert.match(await page.textContent("#grplist"), /de R\$\s?1\.000,00/);
    }));
});

describe("mudanças guardadas no banco", () => {
  it("cada mês usa o valor da última mudança até ele", () =>
    comPagina(
      {
        docs: comMetas({
          combinados: {
            "cartao:Santander": [{ de: "2027-01", valor: 900 }],
            "categoria:Assinaturas": [{ de: "2026-12", valor: 60 }, { de: "2027-01", valor: null }],
          },
        }),
      },
      async ({ page }) => {
        let comb = await visivel(page, "#metlist");
        assert.match(comb, /Cartão Santander R\$\s?1\.380,00 de R\$\s?1\.200,00/);
        assert.match(comb, /Assinaturas combinado de R\$\s?60,00 sem lançamentos/);
        await mesAnterior(page);
        assert.doesNotMatch(await visivel(page, "#metlist"), /Assinaturas/, "antes da primeira mudança não tem combinado");
        await proximoMes(page);
        await proximoMes(page);
        comb = await visivel(page, "#metlist");
        assert.match(comb, /Cartão Santander R\$\s?800,00 de R\$\s?900,00/);
        assert.doesNotMatch(comb, /Assinaturas/, "tirado em janeiro");
      },
    ));

  it("um combinado de categoria que passou aparece no Início", () =>
    comPagina(
      { docs: comMetas({ combinados: { "categoria:Mobilidade": [{ de: "2026-12", valor: 20 }] } }), rota: "#/inicio" },
      async ({ page }) => {
        assert.match(await visivel(page, "#icomb"), /Mobilidade/);
      },
    ));
});

describe("no celular", () => {
  it("em 390px, o formulário aberto não passa da largura da tela", () =>
    comPagina({ largura: 390 }, async ({ page }) => {
      await page.click('[data-editar="cartao:Santander"]');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "rolagem lateral");
      for (const sel of ["#cb-valor", "[data-form-combinado] [type=submit]", "[data-tirar-combinado]"]) {
        const caixa = await page.locator(sel).boundingBox();
        assert.ok(caixa.height >= 44, sel + " com menos de 44px");
      }
    }));
});

describe("centavos inteiros", () => {
  // O valor que aparece é o mesmo usado na conta: 399,995 aparece como R$ 400,00, então conta como 400,00.
  it("um combinado guardado com fração de centavo conta como aparece", () => {
    const d = comMetas({ tetoInter: 399.995 });
    d["meses/2026-12"] = { ...d["meses/2026-12"], interCartao: 1748.98 };
    return comPagina({ rota: "#/inicio", docs: d }, async ({ page }) => {
      const inter = page.locator("#icomb .medidor", { has: page.locator(".medidor__nome", { hasText: "Cartão Inter" }) });
      const t = (await inter.innerText()).replace(/\s+/g, " ");
      assert.match(t, /R\$\s?1\.748,98 de R\$\s?400,00/);
      assert.match(t, /Passou R\$\s?1\.348,98/);
    });
  });

  it("o valor digitado é gravado em centavos inteiros", () =>
    comPagina({}, async (ctx) => {
      const { page } = ctx;
      await page.click('[data-editar="cartao:Inter"]');
      await page.fill("#cb-valor", "449,995");
      await page.click("[data-form-combinado] [type=submit]");
      const m = await metasGravadas(page, ctx);
      assert.deepEqual(m.combinados, { "cartao:Inter": [{ de: "2027-01", valor: 450 }] });
    }));

  it("a soma dos grupos continua igual à renda", () => {
    const renda = 3012;
    const d = comMetas({ grupos: { Necessidades: renda * 0.5, Desejos: renda * 0.3, Futuro: renda * 0.2 } });
    return comPagina({ docs: d }, async ({ page }) => {
      const de = await page.$$eval("#grplist .medidor__trilho[aria-valuemax]", (e) => e.map((x) => +x.getAttribute("aria-valuemax")));
      assert.equal(de.length, 3);
      assert.equal(Math.round(de.reduce((a, x) => a + x, 0) * 100) / 100, renda);
    });
  });
});
