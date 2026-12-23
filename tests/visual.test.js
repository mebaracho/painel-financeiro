// Fase 2: sistema visual. Confere contraste, tamanho de fonte, alvos de toque, títulos, cores e ícone,
// nos modos claro e escuro, no computador e no celular.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina } = require("./helpers");
const { medirPagina } = require("./medidas");
const { docs } = require("./dados");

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
  const ctx = await abrirPagina(navegador, url, opcoes);
  try {
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}

const ROTAS = ["#/inicio", "#/mes", "#/ano", "#/fechar", "#/revisao"];
const unicos = (lista) => [...new Set(lista)];

// A Pepita só tem tema claro, de propósito: com o celular no modo escuro, o site continua igual (teste abaixo).
for (const esquema of ["light"]) {
  for (const [largura, altura] of [[1280, 900], [390, 800]]) {
    describe(`${esquema === "light" ? "modo claro" : "modo escuro"}, ${largura}px`, () => {
      for (const rota of ROTAS) {
        it(`${rota}: texto legível, fontes de 14px ou mais e alvos de toque de 44px`, () =>
          comPagina({ docs, largura, altura, rota, esquema }, async ({ page }) => {
            const m = await page.evaluate(medirPagina);
            assert.deepEqual(unicos(m.contraste), [], "texto com contraste abaixo do mínimo");
            assert.deepEqual(unicos(m.fonte), [], "fonte menor que 14px");
            assert.deepEqual(unicos(m.alvo), [], "alvo de toque menor que 44px");
          }));
      }
    });
  }

  describe(`cores de gráficos e status, ${esquema === "light" ? "modo claro" : "modo escuro"}`, () => {
    it("contornos e cores dos bancos têm 3:1 contra todos os fundos; vermelho de erro, 4,5:1", () =>
      comPagina({ docs, esquema }, async ({ page }) => {
        const falhas = await page.evaluate(() => {
          const rgb = (varCss, prop) => {
            const i = document.createElement("i");
            i.style[prop] = `var(${varCss})`;
            document.body.append(i);
            const v = getComputedStyle(i)[prop === "color" ? "color" : "backgroundColor"];
            i.remove();
            return v.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
          };
          const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          const razao = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
          const fundos = ["--superficie", "--fundo"].map((v) => [v, rgb(v, "backgroundColor")]);
          const sai = [];
          const exigir = (token, minimo) => {
            if (!getComputedStyle(document.documentElement).getPropertyValue(token).trim()) { sai.push(`${token} não está definido`); return; }
            const cor = rgb(token, "color");
            for (const [nome, fundo] of fundos) {
              const r = razao(cor, fundo);
              if (r < minimo) sai.push(`${token} sobre ${nome}: ${r.toFixed(2)}:1 (mínimo ${minimo})`);
            }
          };
          ["--sucesso-borda", "--perigo-borda", "--aviso-borda", "--info-borda", "--fill-neutro-borda", "--banco-santander", "--banco-inter", "--banco-bb", "--banco-caju"].forEach((t) => exigir(t, 3));
          exigir("--perigo-texto", 4.5);
          return sai;
        });
        assert.deepEqual(falhas, []);
      }));
  });
}

describe("tema", () => {
  it("o site continua claro quando o sistema está no modo escuro", () =>
    comPagina({ docs, esquema: "dark" }, async ({ page }) => {
      const fundo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.equal(fundo, "rgb(255, 250, 242)");
    }));
});

describe("hierarquia de títulos", () => {
  for (const rota of ROTAS) {
    it(`${rota}: um único h1 e nenhum nível pulado`, () =>
      comPagina({ docs, rota }, async ({ page }) => {
        const { titulos } = await page.evaluate(medirPagina);
        assert.equal(titulos.filter((t) => t.nivel === 1).length, 1, `h1 na tela: ${JSON.stringify(titulos)}`);
        assert.deepEqual(titulos.filter((t) => t.pulo), [], "nível de título pulado");
      }));
  }
});

describe("identidade", () => {
  it("o nome do app é o mesmo no menu e na aba, e o ícone existe", () =>
    comPagina({ docs }, async ({ page }) => {
      const marca = (await page.textContent(".navegacao__marca")).trim();
      assert.match(await page.title(), new RegExp(` · ${marca}$`));
      const href = await page.getAttribute('link[rel="icon"]', "href");
      assert.ok(href, "falta <link rel=icon>");
      const status = await page.evaluate((h) => fetch(h).then((r) => r.status), href);
      assert.equal(status, 200);
    }));

  it("o contorno do status 'ok' é verde, e não amarelado", () =>
    comPagina({ docs }, async ({ page }) => {
      const [r, g, b] = await page.evaluate(() => {
        const i = document.createElement("i");
        i.style.color = "var(--sucesso-borda)";
        document.body.append(i);
        return getComputedStyle(i).color.match(/\d+/g).slice(0, 3).map(Number);
      });
      assert.ok(g > r + 15 && g > b + 15, `rgb(${r},${g},${b}) não parece verde`);
    }));
});

describe("sem rolagem lateral no celular", () => {
  for (const largura of [320, 390]) {
    for (const rota of ROTAS) {
      it(`${rota} em ${largura}px cabe na largura da tela`, () =>
        comPagina({ docs, largura, altura: 800, rota }, async ({ page }) => {
          const { largura: l, conteudo } = await page.evaluate(() => ({ largura: document.documentElement.clientWidth, conteudo: document.documentElement.scrollWidth }));
          assert.ok(conteudo <= l, `conteúdo com ${conteudo}px numa tela de ${l}px`);
        }));
    }
  }
});
