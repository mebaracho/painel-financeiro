// Medições feitas DENTRO do navegador (a função é enviada para a página, por isso não pode usar variáveis de fora).
// Devolve listas de problemas em português: texto com pouco contraste, fonte pequena, alvo de toque pequeno e títulos.
function medirPagina() {
  const luminancia = ([r, g, b]) => {
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const lerCor = (s) => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { c: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 };
  };
  const misturar = (frente, fundo, a) => frente.map((v, i) => v * a + fundo[i] * (1 - a));
  // Cor de fundo "de verdade" de um elemento: empilha os fundos dos ancestrais (ignora os que não desenham caixa).
  const fundoDe = (el) => {
    const pilha = [];
    for (let e = el; e; e = e.parentElement) {
      if (getComputedStyle(e).display === "contents") continue;
      const bg = lerCor(getComputedStyle(e).backgroundColor);
      if (bg && bg.a > 0) { pilha.push(bg); if (bg.a >= 1) break; }
    }
    let cor = [255, 255, 255];
    for (const b of pilha.reverse()) cor = misturar(b.c, cor, b.a);
    return cor;
  };
  const visivel = (e) => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && e.offsetParent !== null;
  };
  const nome = (e) => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${typeof e.className === "string" && e.className ? "." + e.className.split(" ")[0] : ""}`;
  const saida = { contraste: [], fonte: [], alvo: [], titulos: [] };

  // Texto: contraste mínimo 4,5:1 (3:1 para texto grande) e fonte mínima de 14px.
  // Exceção até a Fase 3: rótulos do gráfico de barras (.hc), que será redesenhado.
  const percurso = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const vistos = new Set();
  for (let n; (n = percurso.nextNode()); ) {
    const e = n.parentElement;
    if (!n.data.trim() || !e || vistos.has(e) || !visivel(e) || e.closest("script,style")) continue;
    vistos.add(e);
    const cs = getComputedStyle(e);
    const tamanho = parseFloat(cs.fontSize);
    const grande = tamanho >= 24 || (tamanho >= 18.66 && +cs.fontWeight >= 700);
    const cor = lerCor(cs.color);
    const fundo = fundoDe(e);
    const l1 = luminancia(misturar(cor.c, fundo, cor.a));
    const l2 = luminancia(fundo);
    const razao = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const trecho = `${nome(e)} "${n.data.trim().slice(0, 24)}"`;
    if (razao < (grande ? 3 : 4.5)) saida.contraste.push(`${razao.toFixed(2)}:1 ${trecho}`);
    if (tamanho < 14 && !e.closest(".hc")) saida.fonte.push(`${tamanho}px ${trecho}`);
  }

  // Alvos de toque: 44px nas duas direções (a caixa de marcar vale pelo rótulo dela).
  // Exceção até a Fase 3: as barras do gráfico (.hc).
  const seletor = 'button,summary,select,input:not([type=hidden]):not([type=file]),a.pill,.mnav a,.side a,a.al,[role=button]';
  for (const e of document.querySelectorAll(seletor)) {
    if (!visivel(e) || e.closest(".hc")) continue;
    const alvo = e.type === "checkbox" ? e.closest("label") || e : e;
    const r = alvo.getBoundingClientRect();
    if (r.width < 44 || r.height < 44) saida.alvo.push(`${Math.round(r.width)}x${Math.round(r.height)} ${nome(e)} "${(e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 20)}"`);
  }

  // Títulos da tela visível: um h1 só e nenhum nível pulado.
  let anterior = 0;
  const titulos = [...document.querySelectorAll("[data-view]:not([hidden]) :is(h1,h2,h3,h4)")].filter(visivel);
  for (const h of titulos) {
    const nivel = +h.tagName[1];
    saida.titulos.push({ nivel, texto: h.textContent.trim().slice(0, 30), pulo: anterior > 0 && nivel > anterior + 1 });
    anterior = nivel;
  }
  return saida;
}

module.exports = { medirPagina };
