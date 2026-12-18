// Teste de fumaça: abre o painel num navegador de verdade e confere o essencial.
// Rodar:  cd tests && npm install && npm test
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { iniciarServidor, abrirNavegador, abrirPagina, telasVisiveis } = require("./helpers");
const { docs, comAportes, backupInventado } = require("./dados");

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

/** Abre uma página, roda o teste e garante que ela fecha e que o console ficou sem erros. */
async function comPagina(opcoes, teste) {
  const ctx = await abrirPagina(navegador, url, opcoes);
  try {
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}

describe("sem login", () => {
  it("mostra o portão de entrada e nenhuma tela de dados", () =>
    comPagina({ logada: false }, async ({ page }) => {
      assert.equal(await page.isVisible("#login"), true);
      assert.deepEqual(await telasVisiveis(page), []);
    }));
});

for (const [nome, largura, altura] of [["computador", 1280, 900], ["celular", 390, 800]]) {
  describe(`com login, no ${nome}`, () => {
    const abrir = (teste, rota = "") => comPagina({ docs, largura, altura, rota }, teste);

    it("começa no Início, com o mês de hoje e o Registrar gasto", () =>
      abrir(async ({ page }) => {
        assert.deepEqual(await telasVisiveis(page), ["inicio"]);
        assert.equal(await page.textContent("[data-view=inicio] h1"), "Início");
        assert.match(await page.textContent("#iperiodo"), /Dezembro de 2026/);
        assert.equal(await page.isVisible("#iregistrar"), true);
      }));

    it("a tela Ano desenha uma coluna por mês de 2026 e os 6 próximos meses comprometidos", () =>
      abrir(async ({ page }) => {
        assert.deepEqual(await telasVisiveis(page), ["ano"]);
        assert.equal(await page.$$eval("#ares .coluna", (b) => b.length), 10); // março a dezembro
        assert.equal(await page.$$eval("#acomp details.linha-detalhe", (b) => b.length), 6);
      }, "#/ano"));

    it("em 2027 avisa que ainda não há números", () =>
      abrir(async ({ page }) => {
        await page.click('#aanos button[data-y="2027"]');
        assert.match(await page.textContent("#aperiodo"), /Sem meses fechados em 2027/);
      }, "#/ano"));

    it("clicar num mês do Ano abre a tela Mês", () =>
      abrir(async ({ page }) => {
        await page.click("#ares .coluna >> nth=1");
        await page.waitForFunction(() => document.querySelector('[data-view="mes"]').offsetParent);
        assert.deepEqual(await telasVisiveis(page), ["mes"]);
        assert.equal(await page.evaluate(() => location.hash), "#/mes");
      }, "#/ano"));

    it("não deixa voltar antes de março de 2026", () =>
      abrir(async ({ page }) => {
        for (let i = 0; i < 12; i++) await page.click("#prev", { force: true });
        assert.match(await page.textContent("#mlabel"), /mar/i);
        assert.equal(await page.$eval("#prev", (b) => b.disabled), true);
        await page.keyboard.press("ArrowLeft");
        assert.match(await page.textContent("#mlabel"), /mar/i);
      }, "#/mes"));

    it("deixa avançar sem limite", () =>
      abrir(async ({ page }) => {
        for (let i = 0; i < 24; i++) await page.click("#next");
        assert.match(await page.textContent("#mlabel"), /2028/);
      }, "#/mes"));

    it("a tela Atualizar dados tem o seu seletor de mês, que anda junto com o do Mês", () =>
      abrir(async ({ page }) => {
        assert.deepEqual(await telasVisiveis(page), ["atualizar"]);
        const nome = page.locator("#v-atualizar [data-mes-nome]");
        assert.equal(await nome.textContent(), "Dezembro de 2026");
        await page.click('#v-atualizar [data-passo="-1"]');
        assert.equal(await nome.textContent(), "Novembro de 2026");
        assert.equal(await page.textContent("#mlabel"), "Novembro de 2026");
      }, "#/atualizar"));
  });
}

describe("aportes (Guardar na reserva)", () => {
  it("cada mês usa o aporte que vale nele", () =>
    comPagina({ docs: comAportes([{ de: "2000-01", valor: 11 }, { de: "2027-03", valor: 22 }]), rota: "#/mes" }, async ({ page }) => {
      assert.match(await page.textContent("#metlist"), /Guardar na reserva.*R\$\s?11,00/s);
      for (let i = 0; i < 3; i++) await page.click("#next");
      assert.equal(await page.textContent("#mlabel"), "Março de 2027");
      assert.match(await page.textContent("#metlist"), /Guardar na reserva.*R\$\s?22,00/s);
    }));

  it("sem aportes, Guardar na reserva não aparece", () =>
    comPagina({ docs: comAportes([]), rota: "#/mes" }, async ({ page }) => {
      assert.doesNotMatch(await page.textContent("#metlist"), /Guardar na reserva/);
    }));
});

describe("importação de backup", () => {
  const arquivoTemporario = (conteudo) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "painel-teste-"));
    const arq = path.join(dir, "backup.json");
    fs.writeFileSync(arq, typeof conteudo === "string" ? conteudo : JSON.stringify(conteudo));
    return arq;
  };

  it("grava todos os registros do arquivo e avisa quantos foram", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      await page.setInputFiles("#bimp", arquivoTemporario(backupInventado()));
      await page.click("#bok"); // o resumo na tela pede o ok antes de gravar
      await page.waitForFunction(() => /Importados/.test(document.getElementById("bmsg").textContent));
      assert.match(await page.textContent("#bmsg"), /Importados 3 registros/);
      assert.deepEqual(gravados.sort(), ["config/renda", "meses/2026-03", "meses/2026-04"]);
    }));

  it("recusa um arquivo que não é backup do painel", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      await page.setInputFiles("#bimp", arquivoTemporario({ qualquer: "coisa" }));
      await page.waitForFunction(() => /não é um backup/.test(document.getElementById("bmsg").textContent));
      assert.deepEqual(gravados, []);
    }));

  it("recusa tudo se algum valor estiver fora do formato (texto no lugar de número)", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      const ruim = backupInventado();
      ruim.docs["meses/2026-03"] = { ...ruim.docs["meses/2026-03"], salario: "duas mil" };
      await page.setInputFiles("#bimp", arquivoTemporario(ruim));
      await page.waitForFunction(() => /Nada foi importado/.test(document.getElementById("bmsg").textContent));
      assert.match(await page.textContent("#bmsg"), /Salário.*deveria ser um número/);
      assert.deepEqual(gravados, [], "não pode gravar nem os registros bons");
    }));

  it("recusa combinados com formato errado", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      const ruim = backupInventado(["config/metas"]);
      ruim.docs["config/metas"] = { ...ruim.docs["config/metas"], combinados: { "cartao:Inter": [{ de: "2027-01", valor: "muito" }] } };
      await page.setInputFiles("#bimp", arquivoTemporario(ruim));
      await page.waitForFunction(() => /Nada foi importado/.test(document.getElementById("bmsg").textContent));
      assert.match(await page.textContent("#bmsg"), /combinados/);
      assert.deepEqual(gravados, []);
    }));

  it("recusa aportes com formato errado", () =>
    comPagina({ docs, rota: "#/atualizar" }, async ({ page, gravados }) => {
      const ruim = backupInventado(["config/metas"]);
      ruim.docs["config/metas"] = { ...ruim.docs["config/metas"], aportes: [{ de: "janeiro", valor: 10 }] };
      await page.setInputFiles("#bimp", arquivoTemporario(ruim));
      await page.waitForFunction(() => /Nada foi importado/.test(document.getElementById("bmsg").textContent));
      assert.deepEqual(gravados, []);
    }));
});

describe("página", () => {
  it("pede para os buscadores não indexarem", () =>
    comPagina({ logada: false }, async ({ page }) => {
      assert.match(await page.getAttribute('meta[name="robots"]', "content"), /noindex/);
    }));

  it("usa as fontes Nunito e Bricolage Grotesque guardadas no próprio site, sem pedir nada ao Google", () =>
    comPagina({ logada: false }, async ({ page, requisicoes }) => {
      await page.evaluate(() => document.fonts.ready);
      const carregadas = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family));
      assert.ok(carregadas.some((f) => /Nunito/.test(f)), "a Nunito não carregou");
      assert.ok(carregadas.some((f) => /Bricolage Grotesque/.test(f)), "a Bricolage Grotesque não carregou");
      const hosts = new Set(requisicoes.map((u) => new URL(u).hostname));
      assert.ok(![...hosts].some((h) => /google|gstatic/.test(h)), `pedidos ao Google: ${[...hosts]}`);
      assert.ok(requisicoes.some((u) => u.endsWith("/fonts/nunito-latin.woff2")));
      assert.ok(requisicoes.some((u) => u.endsWith("/fonts/bricolage-latin.woff2")));
    }));
});
