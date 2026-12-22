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

    it("cabe na largura da tela e carrega as fontes de título e de texto", async () => {
      const { page } = await abrirVitrine(largura, altura);
      try {
        const largo = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(largo <= largura, `a página passa da largura da tela: ${largo}px`);
        // Confere que o arquivo de cada fonte chegou de verdade (status "loaded"),
        // e não só que o nome existe.
        const carregadas = await page.evaluate(async () => {
          await document.fonts.ready;
          return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replace(/"/g, ""));
        });
        for (const nome of ["Bricolage Grotesque", "Nunito"]) {
          assert.ok(carregadas.includes(nome), `a fonte ${nome} não carregou`);
        }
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

  it("os componentes não têm raio nem distância entre itens soltos: vêm da escala", () => {
    const semComentarios = componentes.replace(/\/\*[\s\S]*?\*\//g, "");
    const regras = [...semComentarios.matchAll(/(border-radius|gap|row-gap|column-gap)\s*:\s*([^;}]+)/g)];
    const soltas = regras
      .filter(([, , valor]) => /\d+(\.\d+)?(px|rem|em)\b/.test(valor.replace(/var\([^)]*\)/g, "")))
      .map(([regra]) => regra.trim());
    assert.deepEqual(soltas, [], "raio ou gap escrito direto no componentes.css: use --raio-* ou --espaco-*");
  });
});

describe("ícones do design system (Lucide)", () => {
  const vitrine = fs.readFileSync(path.join(PASTA, "index.html"), "utf8");
  const pastaIcones = path.join(PASTA, "icones");
  // O desenho de um arquivo da Lucide, sem espaços entre as tags, para comparar com o que está na vitrine.
  const desenho = (svg) => svg.replace(/^[\s\S]*?<svg\b[^>]*>|<\/svg>[\s\S]*$/g, "").replace(/>\s+</g, "><").replace(/\s*\/>/g, "/>").trim();
  const arquivos = Object.fromEntries(
    fs.readdirSync(pastaIcones).filter((f) => f.endsWith(".svg"))
      .map((f) => [f.replace(/\.svg$/, ""), desenho(fs.readFileSync(path.join(pastaIcones, f), "utf8"))])
  );

  it("a pasta de ícones tem a licença da Lucide", () => {
    assert.ok(fs.existsSync(path.join(pastaIcones, "LICENSE")), "falta design-system/icones/LICENSE");
  });

  it("todo ícone da vitrine é um arquivo Lucide da pasta icones, sem mudanças no desenho", () => {
    const svgs = [...vitrine.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)].map((m) => m[0]);
    assert.ok(svgs.length > 0);
    const problemas = [];
    for (const svg of svgs) {
      if (/^<svg\b[^>]*\bdata-grafico\b/.test(svg)) continue; // desenho de gráfico (ex.: a rosca), não é ícone
      const nome = (svg.match(/data-icone="([^"]+)"/) || [])[1];
      if (!nome) { problemas.push("ícone sem data-icone: " + svg.slice(0, 80)); continue; }
      if (!(nome in arquivos)) { problemas.push("ícone fora da pasta icones: " + nome); continue; }
      if (desenho(svg) !== arquivos[nome]) problemas.push("desenho diferente do arquivo: " + nome);
      if (!/stroke-width="2"/.test(svg)) problemas.push("traço diferente de 2: " + nome);
    }
    assert.deepEqual(problemas, []);
  });
});
