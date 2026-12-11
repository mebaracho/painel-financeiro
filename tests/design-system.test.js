// Design system: confere a vitrine (design-system/index.html) e se os componentes só usam tokens que existem.
// A vitrine não tem login nem dados, então a página é aberta direto, sem o Supabase de mentira.
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { iniciarServidor, abrirNavegador } = require("./helpers");
const { medirPagina } = require("./medidas");

const PASTA = path.join(__dirname, "..", "design-system");
const unicos = (lista) => [...new Set(lista)];

let servidor, url, navegador;
before(async () => {
  ({ servidor, url } = await iniciarServidor());
  navegador = await abrirNavegador();
});
after(async () => {
  await navegador.close();
  servidor.close();
});

async function abrirVitrine(largura, altura) {
  const page = await navegador.newPage({ viewport: { width: largura, height: altura } });
  const erros = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(url + "design-system/index.html");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  return { page, erros };
}

for (const [largura, altura] of [[1280, 900], [390, 800]]) {
  describe(`vitrine do design system, ${largura}px`, () => {
    it("texto legível, fontes de 14px ou mais e alvos de toque de 44px", async () => {
      const { page, erros } = await abrirVitrine(largura, altura);
      try {
        const m = await page.evaluate(medirPagina);
        assert.deepEqual(unicos(m.contraste), [], "texto com contraste abaixo do mínimo");
        assert.deepEqual(unicos(m.fonte), [], "fonte menor que 14px");
        assert.deepEqual(unicos(m.alvo), [], "alvo de toque menor que 44px");
        assert.deepEqual(erros, [], "o console da página mostrou erros");
      } finally {
        await page.close();
      }
    });

    it("cabe na largura da tela e carrega a fonte Figtree", async () => {
      const { page } = await abrirVitrine(largura, altura);
      try {
        const largo = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(largo <= largura, `a página passa da largura da tela: ${largo}px`);
        const fonte = await page.evaluate(() => document.fonts.check("16px Figtree"));
        assert.ok(fonte, "a fonte Figtree não carregou");
      } finally {
        await page.close();
      }
    });
  });
}

describe("tokens do design system", () => {
  const tokens = fs.readFileSync(path.join(PASTA, "tokens.css"), "utf8");
  const componentes = fs.readFileSync(path.join(PASTA, "componentes.css"), "utf8");
  const definidas = (css) => new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const usadas = (css) => new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]));

  it("toda variável usada nos componentes existe nos tokens (ou no próprio componente)", () => {
    const existem = new Set([...definidas(tokens), ...definidas(componentes)]);
    const faltando = [...usadas(componentes)].filter((v) => !existem.has(v));
    assert.deepEqual(faltando, [], "variáveis usadas que não foram definidas");
  });

  it("toda variável usada nos tokens existe nos tokens", () => {
    const existem = definidas(tokens);
    const faltando = [...usadas(tokens)].filter((v) => !existem.has(v));
    assert.deepEqual(faltando, [], "papéis apontando para cores que não existem");
  });

  it("os componentes não têm cor solta: toda cor vem de um token", () => {
    const semComentarios = componentes.replace(/\/\*[\s\S]*?\*\//g, "");
    const soltas = semComentarios.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) || [];
    assert.deepEqual(soltas, [], "cor escrita direto no componentes.css");
  });
});
