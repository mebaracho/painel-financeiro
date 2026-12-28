// Peças compartilhadas pelos testes: servidor local, navegador e Supabase de mentira.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright-core");

const RAIZ = path.join(__dirname, "..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };
// Dia fixo para o teste dar o mesmo resultado em qualquer dia (o painel usa a data de hoje).
const HOJE = new Date("2026-12-11T12:00:00");

/** Serve os arquivos do site numa porta livre. */
function iniciarServidor() {
  const servidor = http.createServer((req, res) => {
    const nome = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const arquivo = path.normalize(path.join(RAIZ, nome === "/" ? "index.html" : nome));
    if (!arquivo.startsWith(RAIZ) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": TIPOS[path.extname(arquivo)] || "application/octet-stream" });
    fs.createReadStream(arquivo).pipe(res);
  });
  return new Promise((ok) => servidor.listen(0, "127.0.0.1", () => ok({ servidor, url: `http://127.0.0.1:${servidor.address().port}/` })));
}

const abrirNavegador = () => chromium.launch({ channel: process.env.NAVEGADOR || "chrome" });

const base64url = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

// Como o Supabase de verdade: no máximo 1.000 linhas por pedido (o resto é cortado sem erro), em ordem de path
// quando pedido, com offset e limit, e o total em content-range quando o pedido traz Prefer: count=exact.
const MAXIMO_POR_PEDIDO = 1000;
// A hora da última mudança que o banco falso informa para os registros que já existiam.
const VERSAO_INICIAL = "2026-12-01T12:00:00+00:00";
function lerComoOSupabase(rota_, docs) {
  const req = rota_.request(),
    q = new URL(req.url()).searchParams;
  let linhas = Object.entries(docs).map(([path, data]) => ({ path, data, updated_at: VERSAO_INICIAL }));
  if (/path\.asc/.test(q.get("order") || "")) linhas.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const total = linhas.length,
    de = +q.get("offset") || 0,
    quantas = Math.min(q.has("limit") ? +q.get("limit") : Infinity, MAXIMO_POR_PEDIDO);
  linhas = linhas.slice(de, de + quantas);
  const headers = { "access-control-expose-headers": "content-range" };
  headers["content-range"] = (linhas.length ? `${de}-${de + linhas.length - 1}` : "*") + (/count=exact/.test(req.headers()["prefer"] || "") ? `/${total}` : "/*");
  return rota_.fulfill({ status: 200, contentType: "application/json", headers, body: JSON.stringify(linhas) });
}

/** Chave de login falsa, só para o painel achar que há alguém logada. */
function sessaoFalsa() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({ sub: "u1", exp, role: "authenticated" })}.x`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user: { id: "u1", aud: "authenticated", role: "authenticated", email: "teste@exemplo.com" } };
}

/**
 * Abre uma página com o Supabase simulado.
 * - logada: false mostra a tela de login.
 * - viaLink: true = ninguém está logada ainda, mas o endereço traz os dados do link do e-mail (em "rota").
 * - docs: registros que o "banco" devolve.
 * Devolve a página, a lista de erros do console e os registros que o painel gravou.
 */
async function abrirPagina(navegador, url, { logada = true, viaLink = false, docs = {}, largura = 1280, altura = 900, rota = "", esquema = "light" } = {}) {
  const page = await navegador.newPage({ viewport: { width: largura, height: altura } });
  const erros = [];
  const gravados = [];
  const apagados = [];
  const valoresGravados = {}; // último conteúdo gravado em cada caminho
  const requisicoes = [];
  page.on("request", (r) => requisicoes.push(r.url()));
  page.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  page.on("pageerror", (e) => erros.push(`pageerror: ${e.message}`));
  await page.emulateMedia({ colorScheme: esquema });
  await page.clock.setFixedTime(HOJE);
  if (logada && !viaLink) {
    await page.addInitScript((s) => {
      localStorage.setItem("sb-zyrmbigjvetvutgubzgw-auth-token", JSON.stringify(s));
      window.__confirms = 0;
      window.confirm = () => { window.__confirms++; return true; };
    }, sessaoFalsa());
  }
  await page.route("**/*.supabase.co/**", (rota_) => {
    const req = rota_.request();
    const json = (status, corpo) => rota_.fulfill({ status, contentType: "application/json", body: JSON.stringify(corpo) });
    if (req.url().includes("/auth/v1/user")) return json(200, sessaoFalsa().user);
    if (!req.url().includes("/rest/v1/docs")) return json(200, {});
    if (req.method() === "GET") return lerComoOSupabase(rota_, docs);
    // Mudar (PATCH) e apagar (DELETE) dizem o caminho no endereço; criar (POST), no corpo. Devolve a linha
    // afetada, como o Supabase faz com .select(): o painel confere que a gravação valeu.
    const doEndereco = decodeURIComponent((req.url().match(/path=eq\.([^&]+)/) || [])[1] || "");
    if (req.method() === "DELETE") {
      apagados.push(doEndereco);
      return json(200, [{ path: doEndereco }]);
    }
    const corpo = req.postDataJSON();
    const linhas = (Array.isArray(corpo) ? corpo : [corpo]).map((l) => ({ ...l, path: l.path || doEndereco }));
    linhas.forEach((l) => { gravados.push(l.path); valoresGravados[l.path] = l.data; });
    return json(req.method() === "PATCH" ? 200 : 201, linhas.map((l) => ({ path: l.path })));
  });
  await page.goto(url + rota);
  // Pronta = a tela de dados apareceu (logada) ou o portão de entrada apareceu (sem login).
  await page.waitForFunction((logada_) => {
    const gate = document.getElementById("gate");
    const telas = [...document.querySelectorAll("[data-view]")].filter((e) => e.offsetParent);
    return logada_ ? gate.hidden && telas.length > 0 : !gate.hidden;
  }, logada || viaLink);
  return { page, erros, gravados, apagados, valoresGravados, requisicoes };
}

const telasVisiveis = (page) =>
  page.evaluate(() => [...document.querySelectorAll("[data-view]")].filter((e) => e.offsetParent).map((e) => e.dataset.view));

module.exports = { iniciarServidor, abrirNavegador, abrirPagina, telasVisiveis, sessaoFalsa, VERSAO_INICIAL };
