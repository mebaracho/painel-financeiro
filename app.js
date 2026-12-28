{
  const MES = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  const CATS = [
    ["Contas da casa", "Necessidades"],
    ["Casa", "Necessidades"],
    ["Assinaturas", "Necessidades"],
    ["Saúde", "Necessidades"],
    ["Mobilidade", "Necessidades"],
    ["Alimentação (necessidade)", "Necessidades"],
    ["Pet", "Necessidades"],
    ["Educação", "Necessidades"],
    ["Dívidas", "Necessidades"],
    ["Alimentação (desejo)", "Desejos"],
    ["Vestimenta", "Desejos"],
    ["E-commerce", "Desejos"],
    ["Estética e cosméticos", "Desejos"],
    ["Cultura e lazer", "Desejos"],
    ["Formatura", "Desejos"],
    ["Viagem", "Desejos"],
    ["Outros", "Desejos"],
  ];
  // Nomes antigos de categoria que mudaram (quadro Categorias do canvas). Valem só na leitura: o banco não muda.
  const NOME_NOVO_DA_CATEGORIA = { "Roupa de trabalho": "Vestimenta" };
  // Os vales do Caju e o campo do saldo de cada um no "Fechar o mês".
  const VALES = [
    ["VA", "cajuVA"],
    ["VR", "cajuVR"],
    ["VT", "cajuVT"],
    ["Saúde", "cajuSaude"],
    ["Cultura", "cajuCultura"],
    ["Educação", "cajuEducacao"],
  ];
  // "Caju" sozinho é dos gastos antigos, antes de cada vale ter o seu nome.
  const isCaju = (meio) => /^Caju( |$)/.test(meio || "");
  /* Os lançamentos sem categoria: uma fonte só para o Início, o Mês e a Revisão. O Caju fica fora,
     porque é benefício e não entra no resultado do mês. */
  const semCategoriaDe = (L) => L.filter((x) => !isCaju(x.meio) && !x.cat);
  const CAMPOS_DE_ENTRADA = ["salario", "bolsa", "reembolso", "outras"];
  const FIELDS = [
    ["salario", "Entradas", "Salário"],
    ["bolsa", "Entradas", "Bolsa"],
    ["reembolso", "Entradas", "Reembolso das contas da casa"],
    ["outras", "Entradas", "Outras (família, presentes)"],
    ["santander", "Santander", "Fatura do cartão que vence no mês"],
    ["casa", "Santander", "Conta: contas da casa"],
    ["pix", "Santander", "Conta: Pix e débito"],
    ["juros", "Santander", "Conta: juros e IOF"],
    ["outros", "Santander", "Conta: outros débitos"],
    ["saldoSantanderIni", "Santander", "Saldo no início do mês"],
    ["saldoSantander", "Santander", "Saldo no fim (ou hoje)"],
    ["interCartao", "Inter", "Fatura do cartão que vence no mês"],
    ["interConta", "Inter", "Conta: Pix e débito"],
    ["saldoInter", "Inter", "Saldo no fim"],
    ["bbCartao", "Banco do Brasil", "Fatura do cartão que vence no mês"],
    ["bbConta", "Banco do Brasil", "Conta: tarifas e débitos"],
    ["saldoBB", "Banco do Brasil", "Saldo no fim"],
    ...VALES.map(([v, campo]) => [campo, "Caju", "Saldo do vale " + v]),
    ["resgate", "Reserva", "Resgatado no mês"],
    ["aplicado", "Reserva", "Guardado no mês"],
    ["reserva", "Reserva", "Saldo"],
  ];
  const DEF = {
    tetoSantander: 0,
    tetoInter: 0,
    reservaMeta: 0,
    reservaPrazo: "",
    ecommerce: 0,
    aportes: [],
    grupos: { Necessidades: 0, Desejos: 0, Futuro: 0 },
  };
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  /* Valor negativo usa o sinal de menos de verdade (−) preso ao número: U+2060 impede a quebra de linha entre eles. */
  const sinal = (t) => t.replace(/^-/, "\u2212\u2060");
  const brl = (v) => sinal(fmt.format(v || 0));
  /* Dinheiro em centavos inteiros: o valor que aparece na tela é o mesmo usado nas contas (399,996 vira 400,00). */
  const emCentavos = (v) => Math.round(n(v) * 100) / 100;
  const fmt0 = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
  const brl0 = (v) => sinal(fmt0.format(v || 0));
  const n = (v) => (typeof v === "number" && isFinite(v) ? v : 0);
  const parse = (s) => {
    s = String(s)
      .trim()
      .replace(/\s|R\$/g, "");
    if (!s) return null;
    if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
    const v = Number(s);
    return isFinite(v) ? v : NaN;
  };
  const toIn = (v) => (typeof v === "number" ? String(v).replace(".", ",") : "");
  const today = new Date();
  const curKey = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0");
  const MIN = "2026-03";
  // Quantos meses vão de a até b ("2026-07" até "2027-06" = 11).
  const mesesEntre = (a, b) =>
    (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  const addM = (k, d) => {
    let [y, m] = k.split("-").map(Number);
    m += d;
    while (m > 12) {
      m -= 12;
      y++;
    }
    while (m < 1) {
      m += 12;
      y--;
    }
    return y + "-" + String(m).padStart(2, "0");
  };
  const mesDe = (x) => {
    if (x.mes) return x.mes;
    const d = String(x.data || "");
    if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return "";
    const k = d.slice(0, 7),
      day = +d.slice(8, 10);
    if (x.meio === "Cartão Santander") return addM(k, day <= 29 ? 1 : 2);
    if (x.meio === "Cartão Inter") return addM(k, day <= 18 ? 0 : 1);
    return k;
  };
  const lab = (k) => {
    const [y, m] = k.split("-").map(Number);
    return MES[m - 1] + " " + y;
  };
  const short = (k) => {
    if (!/^\d{4}-\d{2}$/.test(String(k || ""))) return "";
    const [y, m] = k.split("-").map(Number);
    return MES[m - 1].slice(0, 3) + "/" + String(y).slice(2);
  };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const S = {
    year: null,
    years: [],
    meses: {},
    lanc: [],
    metas: null,
    comp: null,
    ready: false,
    cur: null,
    db: null,
    editando: null, // o combinado com o formulário aberto: {k, chave, valor, alvo, erro}
    objetivos: null, // config/objetivos
    movs: [], // movimentos da reserva (reserva/<id>)
    objEditando: null, // o objetivo com o formulário aberto: {id, campos, erros}
    resForm: null, // Guardar, Resgatar ou Dividir aberto: {tipo, campos, erros}
    reg: null, // Registrar gasto aberto: {passo, campos, erros, voltarPara, catTocada}
    arq: null, // Atualizar dados aberto (o painel dos arquivos): {passo, arquivos, escolhas, bancos, erros, voltarPara}
    regras: null, // config/regras: {lista: [{chave, desc, cat}]}, as regras "usar sempre para"
    entradas: null, // config/entradas: {lista: [{chave, tipo}]}, o que é cada entrada (Salário, Bolsa...)
    avisos: null, // config/avisos: {lista: [{c, k}]}, os avisos dispensados (menos os graves)
    semCatAberto: false, // a lista "Sem categoria" do Para onde foi está aberta
    divisao: null, // config/divisao: {pessoa, minhaParte}, com quem as contas da casa são divididas (só no banco)
    editandoDivisao: false, // o formulário "Dividir as contas da casa" está aberto
    erroDivisao: null, // {campo: mensagem} do formulário da divisão
  };
  const metas = () =>
    Object.assign({}, DEF, S.metas || {}, {
      grupos: Object.assign({}, DEF.grupos, (S.metas || {}).grupos || {}),
    });
  /* Um combinado pode mudar de valor com o tempo. O valor novo vale do mês seguinte ao que está na tela. config/metas.combinados guarda, para cada combinado, as mudanças {de: AAAA-MM, valor};
   valor null quer dizer "tirado". O valor de um mês é o da última mudança até ele. Sem mudança, vale o valor
   de antes (tetoSantander, tetoInter e grupos). Os combinados antigos do Caju continuam guardados no banco,
   mas não aparecem mais. */
  const ultimaAte = (lista, k) =>
    (lista || [])
      .filter((x) => x.de <= k)
      .sort((a, b) => (a.de < b.de ? -1 : 1))
      .pop();
  function metasDoMes(k) {
    const m = metas(),
      mud = (S.metas || {}).combinados || {};
    const valor = (chave, antes) => {
      const u = ultimaAte(mud[chave], k);
      return emCentavos(u ? (u.valor === null ? 0 : u.valor) : antes);
    };
    const chaves = (prefixo) =>
      Object.keys(mud)
        .filter((ch) => ch.startsWith(prefixo))
        .map((ch) => ch.slice(prefixo.length));
    m.tetoSantander = valor("cartao:Santander", m.tetoSantander);
    m.tetoInter = valor("cartao:Inter", m.tetoInter);
    m.grupos = Object.fromEntries(
      Object.entries(m.grupos).map(([g, v]) => [g, valor("grupo:" + g, v)]),
    );
    m.categorias = {};
    for (const c of chaves("categoria:")) {
      const v = valor("categoria:" + c, 0);
      if (v > 0) m.categorias[c] = v;
    }
    return m;
  }
  const RF = { salario: 0, bolsa: 0 };
  const fx = (f, k) => (typeof f[k] === "number" ? f[k] : RF[k]);
  const has = (f, k) => typeof f?.[k] === "number";
  const bank = (f) => {
    if (!f) return null;
    const ip = has(f, "interCartao") || has(f, "interConta"),
      bp = has(f, "bbCartao") || has(f, "bbConta");
    return {
      sc: n(f.santander),
      so: n(f.casa) + n(f.pix) + n(f.juros) + n(f.outros),
      ic: ip ? n(f.interCartao) : null,
      io: ip ? n(f.interConta) : null,
      ix: ip ? 0 : n(f.inter),
      bc: bp ? n(f.bbCartao) : null,
      bo: bp ? n(f.bbConta) : null,
      bx: bp ? 0 : n(f.bb),
    };
  };
  /* ep = parte da entrada que é PREVISÃO: salário/bolsa que faltam no mês e foram completados com a renda base. Nunca é comprovante. */
  const tot = (f) => {
    const e = fx(f, "salario") + fx(f, "bolsa") + n(f.reembolso) + n(f.outras),
      ep = (has(f, "salario") ? 0 : RF.salario) + (has(f, "bolsa") ? 0 : RF.bolsa),
      s = ((b) => b.sc + b.so + n(b.ic) + n(b.io) + b.ix + n(b.bc) + n(b.bo) + b.bx)(bank(f));
    return { e, s, l: e - s, ep };
  };
  const nomeDoMes = (x) => MES[+x.slice(5) - 1];
  const mesPorExtenso = (x) => `${cap(nomeDoMes(x))} de ${x.slice(0, 4)}`;
  const listar = (a) =>
    a.length > 1 ? a.slice(0, -1).join(", ") + " e " + a[a.length - 1] : a[0] || "";

  /* Tudo que a Visão geral soma para um ano: só meses fechados (os "em aberto" ficam de fora). */
  function resumoDoAno(Y) {
    const ks = Object.keys(S.meses)
      .filter((x) => x >= MIN && x.slice(0, 4) === Y && !S.meses[x].aberto)
      .sort();
    const A = {
      e: 0,
      ep: 0,
      sc: 0,
      so: 0,
      ic: 0,
      io: 0,
      ix: 0,
      bc: 0,
      bo: 0,
      bx: 0,
      casa: 0,
      pix: 0,
      juros: 0,
      outros: 0,
      res: 0,
      apl: 0,
    };
    // Entradas por banco (o banco escolhido para cada entrada no "Fechar o mês"); "sem" = sem banco escolhido.
    // Em cada banco, "v" é o que tem comprovante e "p" a renda prevista.
    const ent = {
      santander: { v: 0, p: 0 },
      inter: { v: 0, p: 0 },
      bb: { v: 0, p: 0 },
      sem: { v: 0, p: 0 },
    };
    let temInter = false,
      temBB = false;
    for (const x of ks) {
      const f = S.meses[x],
        b = bank(f),
        t = tot(f);
      A.e += t.e;
      A.ep += t.ep;
      A.sc += b.sc;
      A.so += b.so;
      A.ic += n(b.ic);
      A.io += n(b.io);
      A.ix += b.ix;
      A.bc += n(b.bc);
      A.bo += n(b.bo);
      A.bx += b.bx;
      if (b.ic !== null) temInter = true;
      if (b.bc !== null) temBB = true;
      for (const q of ["casa", "pix", "juros", "outros"]) A[q] += n(f[q]);
      A.res += n(f.resgate);
      A.apl += n(f.aplicado);
      for (const id of CAMPOS_DE_ENTRADA) {
        const e = valorDaEntrada(f, id);
        if (!e || !e.v) continue;
        const b = (f.bancos || {})[id];
        ent[b in ent && b !== "sem" ? b : "sem"][e.prev ? "p" : "v"] += e.v;
      }
    }
    const saiu = A.sc + A.so + A.ic + A.io + A.ix + A.bc + A.bo + A.bx;
    const buracos = [];
    for (let m = ks[0]; ks.length && m < ks[ks.length - 1]; m = addM(m, 1))
      if (!ks.includes(m)) buracos.push(nomeDoMes(m));
    const incompletos = ks.filter((x) => S.meses[x].previsto);
    return { ks, A, ent, saiu, sobra: A.e - saiu, temInter, temBB, buracos, incompletos };
  }

  /* Os botões de ano do alternador da tela Ano. */
  const botoesDosAnos = (classe) => {
    const Y = String(S.year);
    return (S.years || [])
      .map(
        (y) =>
          `<button type="button"${classe ? ` class="${classe}"` : ""} data-y="${esc(y)}" aria-pressed="${y === Y}">${esc(y)}</button>`,
      )
      .join("");
  };

  /* O que já está comprometido em cada um dos próximos 6 meses, a partir do mês de hoje. */
  const proximosMeses = () =>
    [1, 2, 3, 4, 5, 6].map((d) => {
      const mk = addM(curKey, d),
        itens = S.compFn(mk);
      return { mk, itens, soma: itens.reduce((t, x) => t + x.v, 0) };
    });

  /* O período do ano, igual no Início e no Ano: "2026", "Março de 2026" ou "Março a dezembro de 2026". */
  function periodoDoAno({ ks, buracos, incompletos }, Y) {
    const anoInteiro =
      ks[0] === Y + "-01" &&
      ks[ks.length - 1] === Y + "-12" &&
      !buracos.length &&
      !incompletos.length;
    if (anoInteiro) return Y;
    if (ks.length === 1) return `${cap(nomeDoMes(ks[0]))} de ${Y}`;
    return `${cap(nomeDoMes(ks[0]))} a ${nomeDoMes(ks[ks.length - 1])} de ${Y}`;
  }

  /* As marcas da escala de um gráfico: números redondos (1, 2 ou 5 vezes 10, 100…), sempre com o zero. */
  function marcasDaEscala(minimo, maximo) {
    const bruto = Math.max(maximo - minimo, 1) / 5,
      pot = 10 ** Math.floor(Math.log10(bruto)),
      f = bruto / pot;
    const passo = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pot,
      marcas = [];
    for (let v = Math.ceil(minimo / passo) * passo; v <= maximo + 1e-9; v += passo)
      marcas.push(Math.round(v));
    return marcas.includes(0) ? marcas : [...marcas, 0].sort((x, y) => x - y);
  }

  /* ================= Tela Ano ================= */
  const BANCO = {
    Santander: ["santander", "Santander"],
    Inter: ["inter", "Inter"],
    BB: ["bb", "Banco do Brasil"],
  };
  const plural = (n, um, varios) => n + " " + (n === 1 ? um : varios);
  const fala = (expressao, frase) =>
    `<div class="fala"><img class="fala__pepita" src="pepita/${expressao}.svg" alt="" width="96" height="96"><p class="fala__balao">${esc(frase)}</p></div>`;
  const semDados = (titulo, texto) =>
    `<div class="vazio"><p class="vazio__titulo">${esc(titulo)}</p><p class="vazio__texto">${esc(texto)}</p></div>`;

  function anoTopo(r, Y) {
    $("aanos").innerHTML = botoesDosAnos("alternador__opcao");
    if (!r.ks.length) {
      $("aperiodo").textContent = "Sem meses fechados em " + Y + " ainda";
      return;
    }
    const partes = [periodoDoAno(r, Y)];
    // No ano de hoje, a data é igual à das outras telas; um mês passado ainda aberto continua dito.
    if (Y === curKey.slice(0, 4)) partes.push(ateHoje());
    const abertos = r.incompletos.filter((x) => x !== curKey);
    if (abertos.length) partes.push(listar(abertos.map(nomeDoMes)) + " em andamento");
    if (r.buracos.length) partes.push("sem números de " + listar(r.buracos));
    $("aperiodo").textContent = partes.join(" · ");
  }

  /* A frase da Pepita sobre o ano, e a cara dela: feliz, surpresa (algum mês no vermelho), triste (o ano no vermelho). */
  function fraseDoAno(dados, sobra) {
    if (!dados.length) return ["neutra", "Ainda não há meses fechados neste ano."];
    const neg = dados.filter((d) => d.v < 0),
      total = dados.length,
      nomes = (l) => cap(listar(l.map((d) => nomeDoMes(d.x))));
    const melhor = dados.reduce((a, d) => (d.v > a.v ? d : a));
    const melhorMes =
      total > 1 && melhor.v > 0 ? ` ${cap(nomeDoMes(melhor.x))} foi o melhor mês.` : "";
    if (total === 1)
      return neg.length
        ? ["triste", `${nomes(dados)} fechou no vermelho.`]
        : ["feliz", `Sobrou dinheiro em ${nomeDoMes(dados[0].x)}.`];
    if (sobra < 0)
      return [
        "triste",
        `Faltou dinheiro em ${neg.length} de ${total} meses, e no ano saiu mais do que entrou.`,
      ];
    if (neg.length)
      return [
        "surpresa",
        `Sobrou dinheiro em ${total - neg.length} de ${total} meses. ${nomes(neg)} ${neg.length > 1 ? "fecharam" : "fechou"} no vermelho.${melhorMes}`,
      ];
    return ["feliz", `Sobrou dinheiro em todos os ${total} meses.${melhorMes}`];
  }

  /* "Resultado de cada mês": uma coluna por mês, do primeiro ao último mês fechado do ano.
   --v é o tamanho da barra e --zero onde fica a linha do zero, de 0 a 1 na altura do gráfico. */
  function anoResultado(r, k) {
    const dados = r.ks.map((x) => {
      const t = tot(S.meses[x]);
      return { x, v: t.l, renda: t.ep > 0, andamento: !!S.meses[x].previsto };
    });
    const [expressao, frase] = fraseDoAno(dados, r.sobra);
    if (!dados.length) {
      $("ares").innerHTML = fala(expressao, frase);
      return;
    }
    const vals = dados.map((d) => d.v),
      lo = Math.min(0, ...vals),
      hi = Math.max(0, ...vals),
      faixa = hi - lo || 1,
      fr = (v) => ((v - lo) / faixa).toFixed(4);
    const marcas = marcasDaEscala(lo, hi);
    const escala = marcas
      .map((m) => `<span class="colunas__marca" style="--y:${fr(m)}">${esc(brl0(m))}</span>`)
      .join("");
    const grade = marcas
      .map(
        (m) =>
          `<span class="colunas__linha${m === 0 ? " colunas__linha--zero" : ""}" style="--y:${fr(m)}"></span>`,
      )
      .join("");
    const meses = [];
    for (let m = r.ks[0]; m <= r.ks[r.ks.length - 1]; m = addM(m, 1)) meses.push(m);
    const colunas = meses
      .map((x) => {
        const d = dados.find((y) => y.x === x),
          atual = x === k ? ' aria-current="true"' : "",
          mes = `<span class="coluna__mes" aria-hidden="true">${esc(nomeDoMes(x).slice(0, 3))}</span>`;
        if (!d) {
          const t = `${cap(lab(x))}: sem extrato`;
          return `<li><a class="coluna coluna--sem-dados" href="#/mes" data-k="${esc(x)}" aria-label="${esc(t)}" title="${esc(t)}"${atual}><span class="coluna__area" aria-hidden="true"></span><span class="coluna__valor" aria-hidden="true">Sem extrato</span>${mes}</a></li>`;
        }
        const previsto = d.andamento || d.renda;
        const quanto =
          d.v === 0 ? "empatou" : `${d.v < 0 ? "faltou" : "sobrou"} ${brl(Math.abs(d.v))}`;
        const porque = d.andamento ? ", em andamento" : d.renda ? ", com renda prevista" : "";
        const t = `${cap(lab(x))}: ${quanto}${porque}`;
        return `<li><a class="coluna${d.v < 0 ? " coluna--negativa" : ""}${previsto ? " coluna--previsto" : ""}" href="#/mes" data-k="${esc(x)}" style="--v:${(Math.abs(d.v) / faixa).toFixed(4)}" aria-label="${esc(t)}" title="${esc(t)}"${atual}><span class="coluna__area" aria-hidden="true"><span class="coluna__barra"></span></span><span class="coluna__valor" aria-hidden="true">${esc(brl0(d.v))}${previsto ? "*" : ""}</span>${mes}</a></li>`;
      })
      .join("");
    const amostra = (estilo, texto, classe = "") =>
      `<li class="legenda__item"><span class="fluxo__amostra${classe}" style="${estilo}" aria-hidden="true"></span>${texto}</li>`;
    const andamento = dados.filter((d) => d.andamento),
      renda = dados.filter((d) => d.renda && !d.andamento);
    const legenda =
      (vals.some((v) => v >= 0) ? amostra("background:var(--grafico-positivo)", "Sobrou") : "") +
      (vals.some((v) => v < 0) ? amostra("background:var(--grafico-negativo)", "Faltou") : "") +
      (andamento.length || renda.length
        ? amostra("--c:var(--texto-suave)", "Ainda pode mudar", " tracejado-previsto")
        : "");
    const pode = [
      ...andamento.map((d) => nomeDoMes(d.x) + " está em andamento"),
      ...renda.map((d) => nomeDoMes(d.x) + " tem renda prevista"),
    ];
    $("ares").innerHTML =
      fala(expressao, frase) +
      `<div class="colunas" style="--zero:${fr(0)};--altura:220px"><div class="colunas__escala" aria-hidden="true">${escala}</div><div class="colunas__grade" aria-hidden="true">${grade}</div><ol class="colunas__lista">${colunas}</ol></div>` +
      `<ul class="legenda">${legenda}</ul>` +
      (pode.length ? `<p class="nota-previsto">Ainda pode mudar: ${esc(listar(pode))}.</p>` : "");
  }

  /* "Entradas e saídas": duas barras na mesma escala, as duas divididas por banco (cartão cheio, conta listrada).
   As entradas chegam na conta, então são listradas (a entrada sem banco escolhido também, numa cor neutra);
   a renda prevista fica só com o contorno tracejado. A diferença é desenhada:
   um trecho verde "sobrou" no fim das saídas, ou um trecho tracejado "faltou" no fim das entradas. */
  function anoFluxo(r, Y) {
    $("ano-fluxo-t").textContent = "Entrou e saiu em " + Y;
    if (!r.ks.length) {
      $("afluxo").innerHTML = semDados(
        "Sem meses fechados em " + Y,
        "Quando o primeiro mês fechar, o que entrou e o que saiu aparece aqui.",
      );
      return;
    }
    const { A, ent, saiu, sobra, temInter, temBB } = r;
    const escala = Math.max(A.e, saiu, 1),
      tam = (v) => ((v / escala) * 100).toFixed(2) + "%";
    const parte = ([classe, nome, v]) =>
      `<span class="fluxo__parte ${classe}" style="--tam:${tam(v)}" title="${esc(nome)}: ${esc(brl(v))}"></span>`;
    const ENTRADAS = [
      ["banco--santander listrado-conta", "Santander, conta", ent.santander.v],
      ["banco--santander tracejado-previsto", "Santander, renda prevista", ent.santander.p],
      ["banco--inter listrado-conta", "Inter, conta", ent.inter.v],
      ["banco--inter tracejado-previsto", "Inter, renda prevista", ent.inter.p],
      ["banco--bb listrado-conta", "Banco do Brasil, conta", ent.bb.v],
      ["banco--bb tracejado-previsto", "Banco do Brasil, renda prevista", ent.bb.p],
      ["ano__entrada listrado-conta", "Sem banco escolhido", ent.sem.v],
      ["ano__entrada tracejado-previsto", "Sem banco escolhido, renda prevista", ent.sem.p],
      ["fluxo__parte--faltou", "Faltou", -sobra],
    ].filter((x) => x[2] > 0);
    const SAIDAS = [
      ["banco--santander", "Santander, cartão", A.sc],
      ["banco--santander listrado-conta", "Santander, conta", A.so],
      ["banco--inter", "Inter, cartão", A.ic],
      ["banco--inter listrado-conta", "Inter, conta", A.io],
      ["banco--inter", "Inter, conta e cartão sem extrato separado", A.ix],
      ["banco--bb", "Banco do Brasil, cartão", A.bc],
      ["banco--bb listrado-conta", "Banco do Brasil, conta", A.bo],
      ["banco--bb", "Banco do Brasil, conta e cartão sem extrato separado", A.bx],
      ["fluxo__parte--sobrou", "Sobrou", sobra],
    ].filter((x) => x[2] > 0);
    const descreve = (l) => l.map((x) => x[1] + " " + brl(x[2])).join("; ");
    const linha = (rotulo, partes, total, previsto) =>
      `<div class="fluxo__linha"><span class="fluxo__rotulo">${rotulo}</span><div class="fluxo__trilho" role="img" aria-label="${esc(rotulo + ": " + descreve(partes))}">${partes.map(parte).join("")}</div><span class="fluxo__total valor${previsto ? " valor--previsto" : ""}">${esc(brl(total))}</span></div>`;
    const pct = A.e > 0 ? Math.round((Math.abs(sobra) / A.e) * 100) : 0;
    const diferenca = sobra
      ? `<p class="fluxo__diferenca"><span class="fluxo__amostra ${sobra > 0 ? "fluxo__parte--sobrou" : "fluxo__parte--faltou"}" aria-hidden="true"></span><span>${sobra > 0 ? "Sobrou" : "Faltou"} <b class="valor${A.ep > 0 ? " valor--previsto" : ""}">${esc(brl(Math.abs(sobra)))}</b> no ano (${pct}% do que entrou)</span></p>`
      : "";
    const bancos = [
      ["santander", "Santander", A.sc + A.so > 0],
      ["inter", "Inter", temInter || A.ix > 0],
      ["bb", "Banco do Brasil", temBB || A.bx > 0],
    ];
    const entrou = (c) => ent[c].v + ent[c].p > 0;
    // A legenda começa dizendo o que cada marca quer dizer; cada banco mostra as suas duas marcas ao lado do nome.
    const legenda =
      `<li class="legenda__item legenda__chave">Cheio é cartão, listrado é conta:</li>` +
      bancos
        .filter((b) => b[2] || entrou(b[0]))
        .map(
          ([c, nome]) =>
            `<li class="legenda__item banco--${c}"><span class="marca-banco" aria-hidden="true"></span><span class="marca-banco marca-banco--conta" aria-hidden="true"></span>${nome}</li>`,
        )
        .join("") +
      (entrou("sem")
        ? `<li class="legenda__item"><span class="fluxo__amostra ano__entrada listrado-conta" aria-hidden="true"></span>Entrada sem banco escolhido</li>`
        : "") +
      (A.ep > 0
        ? `<li class="legenda__item"><span class="fluxo__amostra ano__entrada tracejado-previsto" aria-hidden="true"></span>Tracejado é previsto</li>`
        : "");
    const semExtrato = bancos.filter((b) => !b[2]).map((b) => b[1]);
    const notas = [
      semExtrato.length ? `${listar(semExtrato)}: sem extrato em ${Y}.` : "",
      entrou("sem")
        ? `${brl(ent.sem.v + ent.sem.p)} de entradas ainda sem banco escolhido: escolha o banco de cada entrada no Fechar o mês.`
        : "",
      A.apl > 0 ? `Além disso, ${brl(A.apl)} foram guardados na reserva.` : "",
      A.res > 0 ? `Além disso, ${brl(A.res)} foram resgatados da reserva.` : "",
    ].filter(Boolean);
    $("afluxo").innerHTML =
      `<div class="fluxo">${linha("Entrou", ENTRADAS, A.e, A.ep > 0)}${linha("Saiu", SAIDAS, saiu, false)}${diferenca}</div>` +
      `<ul class="legenda">${legenda}</ul>` +
      notas.map((t) => `<p class="ano__nota">${esc(t)}</p>`).join("") +
      (A.ep > 0
        ? `<p class="nota-previsto">Previsto: ${esc(brl(A.ep))} de renda vêm da renda base até chegar o extrato.</p>`
        : "");
  }

  /* "Já comprometido nos próximos 6 meses": uma linha por mês (detalhes ao abrir). A barra compara os meses entre si. */
  function anoComprometido() {
    if (!S.compFn) {
      $("acomp").innerHTML = "";
      return;
    }
    const linhas = proximosMeses(),
      maior = Math.max(1, ...linhas.map((l) => l.soma));
    const item = (x) => {
      const [classe, nome] = BANCO[x.b] || [];
      let meta;
      if (x.src === "fatura") meta = `Fatura que já está no app · ${nome}, cartão`;
      else if (x.src === "parcela")
        meta = `Parcela ${x.parcela[0]} de ${x.parcela[1]} · ${nome}, cartão`;
      else if (x.src === "conta")
        meta = `Conta que chegou · vence dia ${+x.vence.slice(8, 10)}${x.minha ? ` · sua parte (${porcento(x.minha)}) de ${brl(x.total)}` : ""}${x.meio ? ` · débito automático, ${x.meio}` : ""}`;
      else
        meta =
          (x.src === "var" ? "Todo mês, valor estimado" : "Todo mês") +
          (nome ? ` · ${nome}, cartão` : x.meio ? ` · ${x.meio}` : "");
      const marca = x.deOnde
        ? marcaDoMeio(x.deOnde)
        : classe
          ? `<span class="marca-banco banco--${classe}" aria-hidden="true"></span>`
          : `<span class="marca-banco ano__sem-banco" aria-hidden="true"></span>`;
      return `<li class="lancamento">${marca}<span class="lancamento__texto"><span class="lancamento__descricao">${esc(x.nome)}</span><span class="lancamento__meta">${esc(meta)}</span></span><span class="lancamento__valor valor">${esc(brl(x.v))}</span></li>`;
    };
    $("acomp").innerHTML = `<div class="linhas">${linhas
      .map((l, i) => {
        const conta = (fn) => l.itens.filter(fn).length;
        const partes = [
          [conta((x) => x.src === "fixo" || x.src === "var"), "conta fixa", "contas fixas"],
          [conta((x) => x.src === "conta"), "conta que chegou", "contas que chegaram"],
          [conta((x) => x.src === "parcela"), "parcela", "parcelas"],
          [conta((x) => x.src === "fatura"), "fatura", "faturas"],
        ]
          .filter((p) => p[0])
          .map((p) => plural(...p));
        const corpo = l.itens.length
          ? `<ul class="lancamentos">${l.itens.map(item).join("")}</ul>`
          : semDados("Nada marcado ainda", "Nenhuma conta fixa, parcela ou fatura neste mês.");
        return `<details class="linha-detalhe"${i === 0 ? " open" : ""}><summary><span class="linha-detalhe__titulo">${esc(cap(lab(l.mk)))}</span><span class="medidor__trilho ano__trilho" aria-hidden="true"><span class="medidor__barra" style="--pct:${Math.round((l.soma / maior) * 100)}%"></span></span><span class="linha-detalhe__resumo"><b class="valor">${esc(brl(l.soma))}</b><span class="ano__sep"> · </span><span class="ano__partes">${esc(partes.length ? listar(partes) : "nada marcado")}</span></span></summary><div class="linha-detalhe__corpo">${corpo}</div></details>`;
      })
      .join("")}</div>`;
  }

  function renderAno(k) {
    const Y = String(S.year);
    bloco("anos", "aperiodo", () => anoTopo(resumoDoAno(Y), Y), "Período indisponível");
    bloco("resultado de cada mês", "ares", () => anoResultado(resumoDoAno(Y), k));
    bloco("entrou e saiu", "afluxo", () => anoFluxo(resumoDoAno(Y), Y));
    bloco("já comprometido", "acomp", () => anoComprometido());
  }
  /* ================= Tela Início ================= */
  // Ícones Lucide (os mesmos arquivos de design-system/icones), para o que é desenhado pelo JavaScript.
  const ICONE = {
    "octagon-alert":
      '<path d="M12 16h.01"/><path d="M12 8v4"/><path d="M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"/>',
    "triangle-alert":
      '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    "circle-check": '<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
    pencil:
      '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    "circle-alert":
      '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
    "piggy-bank":
      '<path d="M11 17h3v2a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a3.16 3.16 0 0 0 2-2h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-1a5 5 0 0 0-2-4V3a4 4 0 0 0-3.2 1.6l-.3.4H11a6 6 0 0 0-6 6v1a5 5 0 0 0 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1z"/><path d="M16 10h.01"/><path d="M2 8v1a2 2 0 0 0 2 2h1"/>',
    "shield-check":
      '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    plane:
      '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2"/>',
    truck:
      '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    house:
      '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    "arrow-up-right": '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    "arrow-left": '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    "undo-2":
      '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>',
    "trash-2":
      '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    "file-text":
      '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    "key-round":
      '<path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>',
    upload:
      '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  };
  const icone = (nome, classe = "") =>
    `<svg${classe ? ` class="${classe}"` : ""} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONE[nome]}</svg>`;
  const ajuda = (rotulo, texto) =>
    `<details class="ajuda"><summary aria-label="Ajuda: ${esc(rotulo)}"></summary><div class="ajuda__balao"><p>${esc(texto)}</p></div></details>`;
  // Um link com seta. Para uma seção ("#dinheiro"), leva até ela; com hoje, abre antes o mês de hoje (links do Início).
  // Para outra tela ("#/ano"), só troca de tela.
  const irPara = (texto, alvo, hoje = true) =>
    `<a class="link-botao" href="${alvo}"${alvo.startsWith("#/") ? "" : ` data-go="${alvo}"${hoje ? " data-hoje" : ""}`}>${esc(texto)} ${icone("arrow-right")}</a>`;
  const semExtrato = (classe = "") =>
    `<span class="valor valor--sem-dados${classe}">sem extrato</span>`;

  /* O combinado de reserva do mês: o último aporte do cronograma que já começou. */
  const aporteDoMes = (m, k) => {
    // Com objetivos cadastrados, o combinado de guardar é a soma do que cada objetivo pede no mês.
    if (objetivos().length)
      return emCentavos(objetivos().reduce((a, o) => a + planoDoObjetivo(o, k), 0));
    const ap = (m.aportes || DEF.aportes)
      .filter((a) => a.de <= k)
      .sort((a, b) => (a.de < b.de ? -1 : 1))
      .pop();
    return ap ? emCentavos(ap.valor) : 0;
  };

  /* Livre para gastar: entradas do mês − o que já saiu − contas fixas que ainda vão
   sair este mês, pelo dia cadastrado − o que falta guardar do aporte do mês. Sempre é previsão.
   As contas fixas no cartão não entram: caem numa fatura que vence depois.
   Os gastos registrados depois do último Fechar o mês também descontam: o extrato ainda não tem. */
  function livreParaGastar({ k, m, f, t, C, L = [] }) {
    const dia = today.getDate(),
      hoje = hojeISO();
    // A conta de luz do mês, lida do arquivo, desconta até o vencimento e substitui a conta fixa de luz.
    // A conta que já tem o pagamento (no extrato ou registrado à mão) já saiu: não desconta de novo.
    const contas = contasSemLancamento(k, C, L);
    const substituidos = new Set(
      contasDoMes(k, C)
        .map((x) => x.substitui)
        .filter(Boolean),
    );
    // Num mês que já passou, nenhuma conta ainda vai sair: o que saiu já está no extrato.
    const fixos =
      k < curKey
        ? 0
        : (C.fixos || [])
            .filter(
              (x) =>
                x.bolso === "Salário" &&
                x.meio !== "Santander" &&
                x.meio !== "Inter" &&
                n(x.dia) > dia &&
                !substituidos.has(x.item),
            )
            .reduce((a, x) => a + n(x.valor), 0) +
          contas.filter((x) => x.vence > hoje).reduce((a, x) => a + n(x.valor), 0);
    const guardar = Math.max(0, aporteDoMes(m, k) - n(f.aplicado));
    const registrados = L.filter((x) => !isCaju(x.meio) && aindaSemExtrato(x, f)).reduce(
      (a, x) => a + n(x.valor),
      0,
    );
    return {
      entrou: t.e,
      saiu: t.s,
      fixos,
      guardar,
      registrados,
      livre: t.e - t.s - fixos - guardar - registrados,
    };
  }
  // O Livre para gastar nunca é negativo: não dá para gastar o que não sobrou. O quanto
  // falta já aparece no Resultado do mês; a conta completa fica no "?".
  const livreQueSobra = (livre) => Math.max(0, livre);
  // Um gasto registrado à mão depois do último Fechar o mês: o extrato ainda não tem.
  const aindaSemExtrato = (x, f) =>
    !!x.registradoEm && !!f && (!f.atualizadoEm || x.registradoEm > f.atualizadoEm);

  /* Os combinados que já dá para medir no mês: o teto de cada cartão e os grupos com gastos lançados.
   Sem extrato ou sem lançamentos, o combinado fica de fora (não dá para saber se está apertado). */
  function combinadosDoMes({ m, f, L, fora }) {
    const lista = [];
    if (f && has(f, "santander") && m.tetoSantander > 0)
      lista.push(["Cartão Santander", n(f.santander), m.tetoSantander]);
    const inter =
      f && has(f, "interCartao") ? f.interCartao : f && has(f, "inter") ? f.inter : null;
    if (inter !== null && m.tetoInter > 0) lista.push(["Cartão Inter", inter, m.tetoInter]);
    // Necessidades e Desejos não são combinados: o limite de cada grupo fica no Para onde foi.
    for (const [cat, de] of Object.entries(m.categorias || {}))
      if (L.some((x) => !isCaju(x.meio) && x.cat === cat)) lista.push([cat, fora(cat), de]);
    return lista
      .map(([nome, gasto, de]) => {
        const pct = Math.round((gasto / de) * 100);
        return { nome, gasto, de, pct, nivel: pct >= 100 ? "perigo" : pct >= 80 ? "aviso" : "" };
      })
      .sort((a, b) => b.pct - a.pct);
  }

  const medidor = ({ nome, gasto, de, pct, nivel, limite }) => {
    const selo =
      nivel === "perigo"
        ? `<span class="selo selo--perigo">${icone("octagon-alert")}${limite ? "Passou do limite" : "Passou do combinado"}</span>`
        : nivel === "aviso"
          ? `<span class="selo selo--aviso">${icone("triangle-alert")}Perto do limite</span>`
          : "";
    const resto = passouDoCombinado(gasto, de)
      ? "Passou " + brl(emCentavos(gasto) - emCentavos(de))
      : "Faltam " + brl(emCentavos(de) - emCentavos(gasto));
    const passou = passouDoCombinado(gasto, de),
      banco = BANCO_DO_COMBINADO[nome];
    // O combinado de um cartão tem a cor do banco; a situação fica no selo.
    return `<div class="medidor${nivel ? " medidor--" + nivel : ""}${passou ? " medidor--passou" : ""}${banco ? ` medidor--banco banco--${banco}` : ""}"><div class="medidor__topo"><span class="medidor__nome">${esc(nome)}</span><span class="medidor__valor"><span class="valor">${esc(brl(gasto))}</span> <span class="medidor__de">de <span class="valor">${esc(brl(de))}</span></span></span></div><div class="medidor__trilho" role="meter" aria-label="${esc(nome)}: ${pct}% do combinado${passou ? ", passou " + esc(brl(emCentavos(gasto) - emCentavos(de))) : ""}" aria-valuemin="0" aria-valuemax="${de}" aria-valuenow="${gasto}"><span class="medidor__barra" style="${estiloDaBarra(gasto, de, pct)}"></span></div><div class="medidor__pe"><span>${esc(resto)}</span>${selo}</div></div>`;
  };

  const BANCO_DO_COMBINADO = {
    "Cartão Santander": "santander",
    "Cartão Inter": "inter",
    "Cartão BB": "bb",
  };
  /* Passou do combinado: a barra inteira vira o gasto e --limite marca onde o combinado acaba, para mostrar
     quanto passou, e não só uma barra cheia (pedido da Madu). Classe medidor--passou no design system. */
  const passouDoCombinado = (gasto, de) => de > 0 && emCentavos(gasto) > emCentavos(de);
  const estiloDaBarra = (gasto, de, pct) =>
    passouDoCombinado(gasto, de)
      ? `--limite:${((de / gasto) * 100).toFixed(1)}%`
      : `--pct:${Math.min(pct, 100)}%`;

  /* Rosca: como um total se divide (as categorias de um grupo no Para onde foi).
     Até 5 fatias, da maior para a menor, em tons de lilás do mais escuro ao mais claro; o resto vira "Outras".
     O desenho é só imagem (aria-hidden); a lista ao lado traz nome, valor e parte de cada fatia. */
  const rosca = (itens, cor = "") => {
    const ord = [...itens].sort((a, b) => b[1] - a[1]);
    const resto = ord.slice(4);
    const fatias =
      ord.length > 5
        ? [
            ...ord.slice(0, 4),
            [`Outras (${resto.length})`, resto.reduce((a, [, v]) => a + v, 0), "outras"],
          ]
        : ord;
    const total = fatias.reduce((a, [, v]) => a + v, 0) || 1;
    const C = 2 * Math.PI * 40,
      folga = fatias.length > 1 ? 1.5 : 0; // a falha entre as fatias, na cor do fundo
    const parte = (v) => {
      const p = Math.round((v / total) * 100);
      return p === 0 && v > 0 ? "<1%" : p + "%";
    };
    let inicio = 0;
    const desenho = fatias
      .map(([nome, v, outras], i) => {
        const tam = (v / total) * C,
          traco = Math.max(tam - folga, 0.6);
        const fatia = `<circle class="rosca__fatia rosca__fatia--${outras ? "outras" : i + 1}" cx="50" cy="50" r="40" stroke-dasharray="${traco.toFixed(2)} ${(C - traco).toFixed(2)}" stroke-dashoffset="${(-inicio).toFixed(2)}"><title>${esc(nome)}: ${esc(brl(v))} (${parte(v)})</title></circle>`;
        inicio += tam;
        return fatia;
      })
      .join("");
    const lista = fatias
      .map(
        ([nome, v, outras], i) =>
          `<li class="rosca__item rosca__item--${outras ? "outras" : i + 1}"><span class="rosca__amostra" aria-hidden="true"></span><span>${esc(nome)}</span><span class="rosca__valor valor">${esc(brl(v))}</span><span class="rosca__parte">${parte(v)}</span></li>`,
      )
      .join("");
    return `<div class="rosca${cor ? " rosca--" + cor : ""}"><div class="rosca__grafico" aria-hidden="true"><svg data-grafico viewBox="0 0 100 100"><circle class="rosca__fundo" cx="50" cy="50" r="40"></circle>${desenho}</svg></div><ul class="rosca__lista">${lista}</ul></div>`;
  };

  // Um combinado ainda sem dados no mês: a barra vazia e o "sem extrato" ou "sem lançamentos", nunca zero.
  const medidorVazio = (nome, de, vazio) =>
    `<div class="medidor medidor--sem-dados"><div class="medidor__topo"><span class="medidor__nome">${esc(nome)}</span><span class="medidor__valor"><span class="medidor__de">combinado de <span class="valor">${esc(brl(de))}</span></span></span></div><div class="medidor__trilho" role="meter" aria-label="${esc(nome)}: ${esc(vazio)}" aria-valuemin="0" aria-valuemax="${de}" aria-valuenow="0"><span class="medidor__barra" style="--pct:0%"></span></div><div class="medidor__pe"><span class="valor valor--sem-dados">${esc(vazio)}</span></div></div>`;

  /* A data no topo das telas, igual em todas: "Dezembro de 2026 · até hoje, dia 22". */
  const ateHoje = () => `até hoje, dia ${today.getDate()}`;
  const periodoDeHoje = () => `${cap(nomeDoMes(curKey))} de ${curKey.slice(0, 4)} · ${ateHoje()}`;
  function inicioTopo() {
    $("iperiodo").textContent = periodoDeHoje();
  }

  /* "Como está o mês": a frase da Pepita, o resultado até hoje e o livre para gastar. */
  /* O banco cuja conta está no negativo (no cheque especial), pelo saldo do Fechar o mês, ou null. */
  function contaNoChequeEspecial(f) {
    const conta = [
      ["saldoSantander", "Santander"],
      ["saldoInter", "Inter"],
      ["saldoBB", "Banco do Brasil"],
    ].find(([campo]) => has(f, campo) && n(f[campo]) < 0);
    return conta ? conta[1] : null;
  }

  function inicioMes(c) {
    const mes = nomeDoMes(curKey);
    $("inicio-mes-t").textContent = "Como está " + mes;
    const { f } = c;
    if (!f) {
      $("imes").innerHTML =
        fala(
          "neutra",
          `Ainda não há números de ${mes}. Quando você preencher o mês, eu conto como ele está.`,
        ) +
        `<div class="inicio__destaques"><div class="destaque"><p class="destaque__rotulo">Resultado do mês até hoje</p>${semExtrato(" destaque__valor")}</div><div class="destaque destaque--secundario"><p class="destaque__rotulo">Livre para gastar</p>${semExtrato(" destaque__valor")}</div></div>` +
        `<p>${irPara("Fechar o mês", "#fechar")}</p>`;
      return;
    }
    const { t } = c,
      L = livreParaGastar(c),
      apertados = combinadosDoMes(c);
    const passou = apertados.find((x) => x.nivel === "perigo"),
      perto = apertados.find((x) => x.nivel === "aviso");
    // Na frase, "o cartão Inter" e "Necessidades" leem melhor do que "Cartão Inter".
    const nome = (x) => x && x.nome.replace(/^Cartão /, "o cartão ");
    /* A fala cita só o problema mais grave: cheque especial, depois combinado estourado.
       Fala do mês, sem "você"; o convite a agir ("vale olhar") é o único lugar com a pessoa. */
    const cheque = contaNoChequeEspecial(f),
      Mes = cap(mes);
    let expressao, frase;
    if (t.l < 0)
      [expressao, frase] = cheque
        ? [
            "triste",
            `${Mes} está no vermelho e a conta ${cheque} entrou no cheque especial. Esse é o primeiro ponto a resolver.`,
          ]
        : passou
          ? [
              "triste",
              `${Mes} está no vermelho e ${nome(passou)} passou do combinado. Vale olhar ele primeiro.`,
            ]
          : ["triste", `${Mes} está no vermelho: saiu mais do que entrou.`];
    else if (cheque)
      [expressao, frase] = [
        "triste",
        `${Mes} está no azul, mas a conta ${cheque} entrou no cheque especial. Esse é o primeiro ponto a resolver.`,
      ];
    else if (L.livre < 0)
      [expressao, frase] = [
        "triste",
        `${Mes} está no azul, mas as contas que ainda vão sair passam do que sobra.`,
      ];
    else if (passou)
      [expressao, frase] = [
        "surpresa",
        `${Mes} está no azul, mas ${nome(passou)} passou do combinado. Vale olhar ele primeiro.`,
      ];
    else if (perto)
      [expressao, frase] = [
        "surpresa",
        `${Mes} está no azul, mas ${nome(perto)} está perto do combinado.`,
      ];
    else
      [expressao, frase] = ["feliz", `${Mes} está no azul e tudo dentro do combinado até agora.`];
    const previsto = t.ep > 0 || !!f.previsto;
    const valor = (v, prev) =>
      `<p class="destaque__valor valor${prev ? " valor--previsto" : ""}${v < 0 ? " valor--negativo" : ""}">${esc(brl(v))}</p>`;
    const conta = `O que entrou no mês (${brl(L.entrou)}) menos o que já saiu (${brl(L.saiu)}), menos as contas que ainda vão sair (${brl(L.fixos)}), menos o que falta guardar na reserva (${brl(L.guardar)})${L.registrados > 0 ? `, menos os gastos registrados que o extrato ainda não tem (${brl(L.registrados)})` : ""}.${L.livre < 0 ? ` A conta dá ${brl(L.livre)}: como não dá para gastar o que não sobrou, fica em ${brl(0)}.` : ""}`;
    const porque = [];
    if (!has(f, "salario") && RF.salario) porque.push(`o salário de ${mes} ainda não tem extrato`);
    if (!has(f, "bolsa") && RF.bolsa) porque.push(`a bolsa de ${mes} ainda não tem extrato`);
    if (f.previsto) porque.push("o mês ainda está em andamento");
    const faltam = faltamDo(f);
    if (faltam.length)
      porque.push(`ainda ${variosFaltam(faltam) ? "faltam" : "falta"} ${listar(faltam)}`);
    porque.push("o Livre para gastar conta com as contas que ainda vão sair");
    if (L.registrados > 0) porque.push("há gastos registrados que o extrato ainda não tem");
    const conquista = conquistaDaVez();
    $("imes").innerHTML =
      fala(expressao, frase) +
      (conquista ? conquistaDS(conquista) : "") +
      `<div class="inicio__destaques"><div class="destaque"><p class="destaque__rotulo">Resultado do mês até hoje</p>${valor(t.l, previsto)}</div>` +
      `<div class="destaque destaque--secundario"><div class="inicio__rotulo"><p class="destaque__rotulo">Livre para gastar</p>${ajuda("como o Livre para gastar é calculado", conta)}</div>${valor(livreQueSobra(L.livre), true)}</div></div>` +
      `<p class="nota-previsto">Previsto: ${esc(listar(porque))}.</p>`;
  }

  function inicioCombinados(c) {
    const top = combinadosDoMes(c).slice(0, 3);
    $("icomb").innerHTML =
      (top.length
        ? top.map(medidor).join("")
        : semDados(
            "Nenhum combinado para medir ainda",
            "Os combinados aparecem quando o mês tiver extrato da fatura ou gastos lançados.",
          )) + `<p>${irPara("Ver todos os combinados", "#dinheiro")}</p>`;
  }

  /* Pendências: os mesmos avisos do Mês de hoje. Só o grave aparece inteiro; o resto fica no "Mais N avisos". */
  const NIVEL = {
    hi: ["perigo", "Grave", "octagon-alert"],
    md: ["aviso", "Atenção", "triangle-alert"],
    in: ["info", "Para saber", "info"],
    ok: ["sucesso", "Tudo certo", "circle-check"],
  };
  /* Avisos dispensados. A chave nasce do mês, do nível e do texto: se o aviso passa a dizer outra coisa,
     a chave muda e ele volta. O grave fica escondido só até fechar o site (sessionStorage); os outros
     ficam guardados no banco (config/avisos), valendo em todo aparelho. */
  const chaveDoAviso = (k, a) => {
    let h = 5381;
    for (const ch of `${k}|${a.lv}|${a.t}|${a.d || ""}`) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
    return h.toString(36);
  };
  const GRAVES_ESCONDIDOS = "pepita:graves-escondidos";
  const gravesEscondidos = () => {
    try {
      return JSON.parse(sessionStorage.getItem(GRAVES_ESCONDIDOS)) || [];
    } catch (e) {
      return [];
    }
  };
  const guardaGraves = (lista) => {
    try {
      sessionStorage.setItem(GRAVES_ESCONDIDOS, JSON.stringify(lista));
    } catch (e) {}
  };
  const avisosDispensados = () => (S.avisos && S.avisos.lista) || [];
  const dispensado = (a) =>
    a.lv === "hi"
      ? gravesEscondidos().includes(a.k + ":" + a.c)
      : avisosDispensados().some((x) => x.c === a.c && x.k === a.k);
  /* Conquistas: uma por vez, no Início, logo abaixo da fala do mês. Cada uma aparece até ser dispensada (o X)
     e depois nunca mais: a chave fica em config/avisos, com k = "conquista". Nada de comparar meses nem de ranking. */
  const CONQUISTA = "conquista";
  const conquistaDispensada = (c) =>
    avisosDispensados().some((x) => x.k === CONQUISTA && x.c === c);
  // A reserva cresceu: 3 meses seguidos com dinheiro guardado no extrato, terminando neste mês ou no anterior.
  const reservaCresceuTresMeses = () =>
    [0, 1].some((atras) =>
      [0, 1, 2].every((i) => {
        const x = addM(curKey, -atras - i);
        return x >= MIN && n((S.meses[x] || {}).aplicado) > 0;
      }),
    );
  // A primeira sobra: o Livre para gastar deste mês passou de zero, e nenhum mês antes (desde março de 2026) teve sobra.
  const temSobra = (k) => livreQueSobra(livreParaGastar(contextoDoMes(k)).livre) > 0;
  const primeiraSobra = () =>
    S.meses[curKey] &&
    temSobra(curKey) &&
    !Object.keys(S.meses).some((x) => x >= MIN && x < curKey && temSobra(x));
  function conquistaDaVez() {
    const media = mediaDoQueSai(),
      lista = [];
    for (const s of objetivos().map((o) => situacaoDoObjetivo(o, media))) {
      if (s.estado === "chegou")
        lista.push({
          c: "meta:" + s.o.id,
          expressao: "apaixonada",
          texto: `${s.o.nome}: meta alcançada! Esse objetivo está completo.`,
        });
      else if (s.meta > 0 && s.saldo >= s.meta / 2)
        lista.push({
          c: "metade:" + s.o.id,
          expressao: "feliz",
          texto: `${s.o.nome} chegou na metade. Já dá para ver o fim.`,
        });
    }
    if (!conquistaDispensada("reserva-3-meses") && reservaCresceuTresMeses())
      lista.push({
        c: "reserva-3-meses",
        expressao: "feliz",
        texto: "A reserva cresceu três meses seguidos.",
      });
    if (!conquistaDispensada("primeira-sobra") && primeiraSobra())
      lista.push({
        c: "primeira-sobra",
        expressao: "feliz",
        texto: "Pela primeira vez o Livre para gastar tem sobra. Gostei de ver.",
      });
    return lista.find((x) => !conquistaDispensada(x.c)) || null;
  }
  const conquistaDS = (q) =>
    `<div class="fala fala--pequena" role="status"><img class="fala__pepita" src="pepita/${q.expressao}.svg" alt="" width="64" height="64"><p class="fala__balao">${esc(q.texto)}</p><button type="button" class="botao botao--discreto botao--icone fala__fechar" data-conquista="${esc(q.c)}" aria-label="${esc("Dispensar a conquista: " + q.texto)}" title="Dispensar">${icone("x")}</button></div>`;
  const avisoDS = (a, hoje = true, foiDispensado = false) => {
    const [classe, palavra, ic] = NIVEL[a.lv];
    const dados = `data-aviso-chave="${a.c}" data-aviso-mes="${a.k}" data-aviso-nivel="${a.lv}"`;
    const voltar = foiDispensado
      ? `<button type="button" class="link-botao" data-aviso-voltar ${dados}>Voltar a mostrar</button>`
      : "";
    const fechar = foiDispensado
      ? ""
      : `<button type="button" class="botao botao--discreto botao--icone aviso__fechar" data-aviso-dispensar ${dados} aria-label="${esc("Dispensar o aviso: " + a.t)}" title="${a.lv === "hi" ? "Dispensar até a próxima visita" : "Dispensar"}">${icone("x")}</button>`;
    return `<div class="aviso aviso--${classe}">${icone(ic, "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">${palavra}:</span> ${esc(a.t)}</p>${a.d ? `<p class="aviso__texto">${esc(a.d)}</p>` : ""}${a.h ? irPara(a.acao || "Ver no Mês", a.h, hoje) : ""}${voltar}</div>${a.ajuda ? ajuda(...a.ajuda) : ""}${fechar}</div>`;
  };
  function inicioPendencias(c) {
    const A = avisosDoMes(c),
      graves = A.filter((a) => a.lv === "hi"),
      atencao = A.filter((a) => a.lv === "md" && !dispensado(a));
    const [expressao, frase] = graves.length
      ? [
          "triste",
          graves.length === 1
            ? "Tem 1 coisa para resolver primeiro."
            : `Tem ${graves.length} coisas para resolver primeiro.`,
        ]
      : atencao.length
        ? [
            "surpresa",
            atencao.length === 1
              ? "Tem 1 coisa pedindo atenção."
              : `Tem ${atencao.length} coisas pedindo atenção.`,
          ]
        : ["feliz", "Nada grave para resolver."];
    $("ipend").innerHTML =
      `<div class="fala fala--pequena"><img class="fala__pepita" src="pepita/${expressao}.svg" alt="" width="64" height="64"><p class="fala__balao">${esc(frase)}</p></div>` +
      listaDeAvisos(A, true);
  }

  /* Panorama do ano: os totais do ano (repetidos no Ano, a pedido da Madu), entradas e saídas de cada mês e a reserva. */
  function inicioPanorama() {
    const Y = curKey.slice(0, 4),
      r = resumoDoAno(Y);
    $("inicio-panorama-t").textContent = "Panorama de " + Y;
    if (!r.ks.length) {
      $("ipano").innerHTML = semDados(
        "Sem meses fechados em " + Y,
        "Quando o primeiro mês fechar, o panorama do ano aparece aqui.",
      );
      return;
    }
    const { A, saiu, sobra } = r;
    const v = valorEm;
    const numeros =
      numero("Entrou", v(A.e, A.ep > 0 ? " valor--previsto" : "")) +
      numero("Saiu", v(saiu)) +
      numero(
        sobra < 0 ? "Faltou" : "Sobrou",
        v(Math.abs(sobra), sobra < 0 ? " valor--negativo" : ""),
      );
    // Reserva por objetivo: uma barra por objetivo, com o saldo e a meta.
    const media = mediaDoQueSai();
    const barras = objetivos()
      .map((o) => situacaoDoObjetivo(o, media))
      .map(({ o, saldo, meta, pct, estado }) => {
        const nivel =
          estado === "fora-do-prazo"
            ? " medidor--aviso"
            : meta === null
              ? " medidor--sem-dados"
              : "";
        // Cada objetivo é um link: abre a Reserva já no cartão dele.
        return `<li><a class="medidor medidor--link${nivel}" href="#/reserva" data-objetivo="${esc(o.id)}"><div class="medidor__topo"><span class="medidor__nome">${esc(o.nome)}</span><span class="medidor__valor"><span class="valor">${esc(brl(saldo))}</span> <span class="medidor__de">de ${meta === null ? semExtrato() : `<span class="valor">${esc(brl(meta))}</span>`}</span></span></div><div class="medidor__trilho" role="meter" aria-label="${esc(o.nome)}: ${meta === null ? "sem meta" : pct + "% da meta"}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(pct, 100)}"><span class="medidor__barra" style="--pct:${Math.min(pct, 100)}%"></span></div></a></li>`;
      });
    const reservaPorObjetivo = barras.length
      ? `<ul class="inicio__objetivos">${barras.join("")}</ul><p>${irPara("Ver a reserva", "#/reserva")}</p>`
      : semDados(
          "Nenhum objetivo ainda",
          "Crie os objetivos na tela Reserva: cada um com meta, prazo e quanto guardar por mês.",
        ) + `<p>${irPara("Ir para a Reserva", "#/reserva")}</p>`;
    // Entradas e saídas de cada mês, do primeiro ao último mês fechado (mês sem números fica vazio).
    const meses = [];
    for (let x = r.ks[0]; x <= r.ks[r.ks.length - 1]; x = addM(x, 1)) meses.push(x);
    const dados = meses.map((x) =>
      r.ks.includes(x) ? { x, ...tot(S.meses[x]), andamento: !!S.meses[x].previsto } : { x },
    );
    const maior = Math.max(1, ...dados.filter((d) => d.e !== undefined).flatMap((d) => [d.e, d.s]));
    const marcas = marcasDaEscala(0, maior),
      passo = marcas[1] - marcas[0] || maior,
      topo = Math.ceil(maior / passo) * passo;
    // A escala é só para quem vê: o leitor de tela ouve o valor de cada mês no link.
    const mil = (x) => (x === 0 ? "0" : (x / 1000).toLocaleString("pt-BR") + " mil");
    const grade = [];
    for (let x = topo; x >= 0; x -= passo)
      grade.push(
        `<span class="pares__linha${x === 0 ? " pares__linha--zero" : ""}" style="--y:${(x / topo).toFixed(3)}" aria-hidden="true"><span>${mil(x)}</span></span>`,
      );
    let temPrevisto = false;
    const colunas = dados
      .map((d) => {
        const atual = d.x === curKey ? ' aria-current="true"' : "",
          rotulo = `<span class="pares__rotulo">${esc(nomeDoMes(d.x).slice(0, 3))}</span>`;
        if (d.e === undefined)
          return `<li><a class="pares__mes" href="#/mes" data-k="${esc(d.x)}" aria-label="${esc(cap(lab(d.x)))}: sem extrato. Abrir o mês"${atual}><span class="pares__par"></span>${rotulo}</a></li>`;
        const pe = d.ep > 0 || d.andamento,
          ps = d.andamento;
        if (pe) temPrevisto = true;
        const dif = d.e - d.s;
        const t = `${cap(lab(d.x))}: entrou ${brl(d.e)}${pe ? " (previsto)" : ""}, saiu ${brl(d.s)}, ${dif < 0 ? "faltou" : "sobrou"} ${brl(Math.abs(dif))}`;
        const barra = (tipo, val, prev) =>
          `<span class="pares__barra pares__barra--${tipo}${prev ? " pares__barra--previsto" : ""}" style="--v:${(val / topo).toFixed(3)}"></span>`;
        return `<li><a class="pares__mes" href="#/mes" data-k="${esc(d.x)}" aria-label="${esc(t)}. Abrir o mês" title="${esc(t)}"${atual}><span class="pares__par">${barra("entrada", d.e, pe)}${barra("saida", d.s, ps)}</span>${rotulo}</a></li>`;
      })
      .join("");
    const amostra = (classe, texto) =>
      `<li class="legenda__item"><span class="pares__amostra ${classe}" aria-hidden="true"></span>${texto}</li>`;
    const legenda =
      amostra("pares__barra--entrada", "Entrou") +
      amostra("pares__barra--saida", "Saiu") +
      (temPrevisto ? amostra("pares__barra--entrada pares__barra--previsto", "Previsto") : "");
    $("ipano").innerHTML =
      `<dl class="numeros inicio__numeros">${numeros}</dl>` +
      `<div class="inicio__graficos"><figure class="inicio__grafico"><figcaption class="inicio__grafico-titulo">Entrou e saiu por mês</figcaption><ul class="legenda">${legenda}</ul><div class="pares">${grade.join("")}<ul class="pares__lista">${colunas}</ul></div><p>${irPara("Ver o ano", "#/ano")}</p></figure>` +
      `<figure class="inicio__grafico"><figcaption class="inicio__grafico-titulo">Reserva por objetivo</figcaption>${reservaPorObjetivo}</figure></div>` +
      (temPrevisto
        ? `<p class="nota-previsto">Previsto: ${esc(listar(dados.filter((d) => d.ep > 0 || d.andamento).map((d) => nomeDoMes(d.x) + (d.andamento ? " ainda está em andamento" : " usa a renda base"))))}.</p>`
        : "");
    // Cada mês tem pelo menos 44px; quando não cabem, a lista rola para o lado e começa no fim (o mês de hoje).
    const lista = $("ipano").querySelector(".pares__lista");
    if (lista) lista.scrollLeft = lista.scrollWidth;
  }

  /* ===== Reserva por objetivo (fase 5) =====
   config/objetivos guarda {lista: [{id, nome, icone, meta, seisMeses, prazo, planos: [{de, valor}]}]}.
   Os movimentos (Guardar, Resgatar e Dividir) ficam em reserva/<id>: {data, objetivo, valor}; valor negativo é resgate.
   O total da reserva sempre vem do extrato (o campo "reserva" do mês). O que os objetivos não explicam
   aparece como "Sem objetivo". Nomes e metas dos objetivos só existem no banco. */
  const ICONES_DO_OBJETIVO = [
    ["piggy-bank", "Cofrinho"],
    ["shield-check", "Escudo"],
    ["car", "Carro"],
    ["plane", "Avião"],
    ["truck", "Caminhão"],
    ["house", "Casa"],
  ];
  const objetivos = () => ((S.objetivos || {}).lista || []).filter((o) => o && o.id);
  const planoDoObjetivo = (o, k) => {
    const u = ultimaAte(o.planos, k);
    return u && u.valor !== null ? n(u.valor) : 0;
  };
  const saldoDoObjetivo = (o) =>
    S.movs.filter((x) => x.objetivo === o.id).reduce((a, x) => a + n(x.valor), 0);
  // Média do que saiu nos meses já fechados (com extrato, nada previsto). Sem mês fechado, não dá para saber.
  function mediaDoQueSai() {
    const ks = Object.keys(S.meses).filter(
      (x) => x >= MIN && x <= curKey && !emAndamento(S.meses[x]),
    );
    if (!ks.length) return null;
    return { media: ks.reduce((a, x) => a + tot(S.meses[x]).s, 0) / ks.length, meses: ks.length };
  }
  const metaDoObjetivo = (o, media) =>
    o.seisMeses ? (media ? Math.round(6 * media.media * 100) / 100 : null) : n(o.meta);
  // O saldo da reserva no extrato mais recente até hoje.
  function totalDaReserva() {
    const k = Object.keys(S.meses)
      .filter((x) => x >= MIN && x <= curKey && has(S.meses[x], "reserva"))
      .sort()
      .pop();
    return k ? { valor: n(S.meses[k].reserva), k } : null;
  }
  const porExtenso = (k) => `${nomeDoMes(k)} de ${k.slice(0, 4)}`;
  // Tudo o que a tela precisa saber de um objetivo: saldo, meta, plano, quando chega e se está no prazo.
  function situacaoDoObjetivo(o, media) {
    const saldo = saldoDoObjetivo(o),
      meta = metaDoObjetivo(o, media),
      plano = planoDoObjetivo(o, curKey);
    const s = {
      o,
      saldo,
      meta,
      plano,
      pct: meta > 0 ? Math.round((saldo / meta) * 100) : 0,
      prioridade: !!o.seisMeses,
    };
    if (meta === null) return { ...s, estado: "sem-meta" };
    if (meta > 0 && saldo >= meta) return { ...s, estado: "chegou" };
    const falta = Math.max(0, meta - saldo);
    s.chega = plano > 0 ? addM(curKey, Math.ceil(falta / plano)) : null;
    // A Reserva financeira (6 meses do que sai) é a prioridade e não tem prazo.
    if (o.seisMeses || !o.prazo) return { ...s, estado: "sem-prazo" };
    const meses = Math.max(1, mesesEntre(curKey, o.prazo));
    s.precisa = Math.ceil(falta / meses);
    return { ...s, estado: s.chega && s.chega <= o.prazo ? "no-prazo" : "fora-do-prazo" };
  }

  function reservaTopo() {
    $("rperiodo").textContent = periodoDeHoje();
  }

  function reservaSaldo() {
    const total = totalDaReserva(),
      media = mediaDoQueSai(),
      lista = objetivos().map((o) => situacaoDoObjetivo(o, media));
    const somados = lista.reduce((a, s) => a + s.saldo, 0),
      sem = total ? total.valor - somados : null;
    const nome = (s) => s.o.nome;
    let expressao, frase;
    if (!lista.length)
      [expressao, frase] = [
        "neutra",
        "Ainda não há objetivos. Crie um em Novo objetivo para saber para que você está guardando.",
      ];
    else if (sem !== null && sem < -0.005)
      [expressao, frase] = [
        "surpresa",
        `Os objetivos somam ${brl(-sem)} a mais do que o extrato. Confira o saldo da reserva no Fechar o mês.`,
      ];
    else {
      const chegou = lista.filter((s) => s.estado === "chegou"),
        fora = lista.filter((s) => s.estado === "fora-do-prazo"),
        ok = lista.filter((s) => s.estado === "no-prazo");
      if (chegou.length)
        [expressao, frase] = [
          "apaixonada",
          `${listar(chegou.map(nome))} ${chegou.length > 1 ? "chegaram" : "chegou"} na meta!`,
        ];
      else if (fora.length)
        [expressao, frase] = [
          "surpresa",
          (ok.length
            ? `${listar(ok.map(nome))} ${ok.length > 1 ? "estão" : "está"} no ritmo. `
            : "") +
            `${listar(fora.map(nome))} ${fora.length > 1 ? "precisam" : "precisa"} de mais por mês para chegar a tempo.`,
        ];
      else if (ok.length)
        [expressao, frase] = [
          "feliz",
          `${listar(ok.map(nome))} ${ok.length > 1 ? "estão" : "está"} no ritmo.`,
        ];
      else [expressao, frase] = ["feliz", "Cada real guardado tem um objetivo."];
    }
    const f = S.meses[curKey],
      plano = aporteDoMes(metasDoMes(curKey), curKey);
    const Y = curKey.slice(0, 4),
      doAno = Object.keys(S.meses).filter(
        (x) => x >= MIN && x.slice(0, 4) === Y && x <= curKey && has(S.meses[x], "resgate"),
      );
    const resgatados = doAno.filter((x) => n(S.meses[x].resgate) > 0);
    const resgatado = doAno.reduce((a, x) => a + n(S.meses[x].resgate), 0);
    const qtos = lista.length;
    // De quais objetivos saíram os resgates desses meses (pelos registros de Resgatar).
    const deQuem = (ks) => [
      ...new Set(
        S.movs
          .filter((m) => n(m.valor) < 0 && ks.includes(String(m.data || "").slice(0, 7)))
          .map((m) => (objetivos().find((o) => o.id === m.objetivo) || {}).nome)
          .filter(Boolean),
      ),
    ];
    $("rsaldo").innerHTML =
      fala(expressao, frase) +
      `<div class="res__saldo"><div class="destaque"><p class="destaque__rotulo">${qtos ? `Na reserva, ${qtos === 1 ? "em 1 objetivo" : `nos ${qtos} objetivos`}` : "Na reserva"}</p>${total ? `<p class="destaque__valor valor">${esc(brl(total.valor))}</p><p class="destaque__nota">saldo de ${esc(lab(total.k))}</p>` : semExtrato(" destaque__valor")}</div>` +
      `<dl class="numeros res__numeros">` +
      numero(
        "Guardado em " + nomeDoMes(curKey),
        has(f, "aplicado") ? valorEm(f.aplicado) : semExtrato(),
        plano > 0 ? `de ${brl(plano)} do plano` : "",
      ) +
      numero(
        "Resgatado em " + Y,
        doAno.length ? valorEm(resgatado) : semExtrato(),
        resgatados.length
          ? "em " +
              listar(resgatados.map(nomeDoMes)) +
              (deQuem(resgatados).length ? ", de " + listar(deQuem(resgatados)) : "")
          : "",
      ) +
      (sem !== null && Math.abs(sem) > 0.005 && qtos
        ? numero(
            "Sem objetivo",
            valorEm(Math.abs(sem), sem < 0 ? " valor--negativo" : ""),
            sem < 0 ? "os objetivos passam do extrato" : "ainda não dividido entre os objetivos",
          )
        : "") +
      `</dl></div>` +
      (sem !== null && sem > 0.005 && qtos && !(S.resForm && S.resForm.tipo === "dividir")
        ? `<p class="res__dividir"><button type="button" class="link-botao" data-reserva-form="dividir">Dividir entre os objetivos ${icone("arrow-right")}</button></p>`
        : "");
  }

  /* A situação de um objetivo em selos, sempre com ícone e palavra, em dois eixos: a prioridade (só a Reserva
     financeira) e o ritmo até o prazo. Usado pela Reserva e pela Revisão. */
  const SELOS_DO_OBJETIVO = {
    chegou: ["sucesso", "circle-check", "Chegou na meta"],
    "no-prazo": ["sucesso", "circle-check", "No ritmo"],
    "fora-do-prazo": ["aviso", "triangle-alert", "Abaixo do ritmo"],
  };
  const seloDoObjetivo = ({ estado, prioridade }) => {
    const sl = SELOS_DO_OBJETIVO[estado];
    return (
      (prioridade ? `<span class="selo selo--info">${icone("info")}Prioridade</span>` : "") +
      (sl
        ? `<span class="selo selo--${sl[0]}">${icone(sl[1])}${sl[2]}</span>`
        : `<span class="selo selo--sem-dados">${estado === "sem-meta" ? "Sem meta" : "Sem prazo"}</span>`)
    );
  };
  function cartaoDoObjetivo(s, media) {
    const { o, saldo, meta, plano, pct, estado } = s;
    const id = "obj-" + o.id;
    const icone_ = (ICONES_DO_OBJETIVO.find((x) => x[0] === o.icone) || ICONES_DO_OBJETIVO[0])[0];
    const prazo = o.seisMeses
      ? `6 meses do que sai em média (${media ? brl(media.media) + " por mês" : "sem extrato"})`
      : o.prazo
        ? "Até " + porExtenso(o.prazo)
        : "Prazo a definir";
    const selo = `<span class="res__selos">${seloDoObjetivo(s)}</span>`;
    const porMes = plano > 0 ? brl(plano) + " por mês" : "sem plano por mês";
    const notas = [];
    if (o.seisMeses && media && saldo > 0)
      notas.push(`Hoje cobre ${Math.floor((saldo / media.media) * 30)} dias sem renda.`);
    if (estado === "chegou") notas.push("Meta alcançada! Esse objetivo está completo.");
    else if (estado === "sem-meta")
      notas.push("A meta aparece quando houver um mês fechado para calcular a média do que sai.");
    else if (!plano) notas.push("Use o lápis para combinar quanto guardar por mês.");
    else if (estado === "fora-do-prazo")
      notas.push(
        `Com ${brl(plano)} por mês, ${s.chega ? "só chega em " + porExtenso(s.chega) : "não chega"}. Para chegar em ${porExtenso(o.prazo)}, guarde ${brl(s.precisa)} por mês.`,
      );
    else if (s.chega)
      notas.push(
        `Com ${brl(plano)} por mês, ${o.seisMeses ? "completa" : "chega"} em ${porExtenso(s.chega)}.`,
      );
    const nivel =
      estado === "fora-do-prazo"
        ? " medidor--aviso"
        : estado === "sem-meta"
          ? " medidor--sem-dados"
          : "";
    const valorMeta = meta === null ? semExtrato() : `<span class="valor">${esc(brl(meta))}</span>`;
    const aberto = !!editandoObjetivo(o.id);
    return (
      `<article class="cartao res__obj" aria-labelledby="${esc(id)}"><header class="cartao__cabeca"><div class="res__obj-nome"><span class="res__obj-icone" aria-hidden="true">${icone(icone_)}</span><div><h3 class="cartao__titulo cartao__titulo--3" id="${esc(id)}">${esc(o.nome)}</h3><p class="res__obj-prazo">${esc(prazo)}</p></div></div><button type="button" class="botao botao--discreto botao--icone" data-editar-objetivo="${esc(o.id)}" aria-label="Mudar o objetivo ${esc(o.nome)}" title="Mudar" aria-expanded="${aberto}">${icone("pencil")}</button></header>` +
      `<div class="cartao__corpo"><div class="medidor${nivel}"><div class="medidor__topo"><span class="medidor__valor"><span class="valor res__obj-saldo">${esc(brl(saldo))}</span> <span class="medidor__de">de ${valorMeta}</span></span>${selo}</div><div class="medidor__trilho" role="meter" aria-label="${esc(o.nome)}: ${meta === null ? "sem meta" : pct + "% guardado"}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(pct, 100)}"><span class="medidor__barra" style="--pct:${Math.min(pct, 100)}%"></span></div><div class="medidor__pe"><span>${meta === null ? "" : pct + "% guardado · "}${esc(porMes)}</span></div></div>` +
      (notas.length ? `<p class="res__obj-nota">${esc(notas.join(" "))}</p>` : "") +
      movimentosDoObjetivo(o) +
      (aberto ? formDoObjetivo(o) : "") +
      `</div></article>`
    );
  }

  const editandoObjetivo = (id) => S.objEditando && S.objEditando.id === id;
  /* O formulário do objetivo (lápis e Novo objetivo). O valor por mês novo vale do mês seguinte, como nos combinados. */
  function formDoObjetivo(o) {
    const e = S.objEditando,
      novo = e.id === "novo",
      d = e.campos;
    const prox = porExtenso(addM(curKey, 1));
    const erro = (campo) =>
      e.erros[campo]
        ? `<p class="campo__erro" id="ob-${campo}-erro">${icone("circle-alert")}${esc(e.erros[campo])}</p>`
        : "";
    const inv = (campo, ajuda) => {
      const desc = [ajuda, e.erros[campo] ? `ob-${campo}-erro` : ""].filter(Boolean).join(" ");
      return (
        (desc ? ` aria-describedby="${desc}"` : "") + (e.erros[campo] ? ' aria-invalid="true"' : "")
      );
    };
    const anos = [];
    for (let a = +curKey.slice(0, 4); a <= +curKey.slice(0, 4) + 15; a++) anos.push(a);
    const opcao = (v, t, sel) =>
      `<option value="${esc(v)}"${sel ? " selected" : ""}>${esc(t)}</option>`;
    return (
      `<form class="mes__comb-form res__form" data-form-objetivo="${esc(e.id)}" novalidate>` +
      `<div class="campo"><label class="campo__rotulo" for="ob-nome">Nome</label><input type="text" class="controle" id="ob-nome" maxlength="40" value="${esc(d.nome)}"${inv("nome")}>${erro("nome")}</div>` +
      `<div class="campo"><label class="campo__rotulo" for="ob-icone">Ícone</label><div class="res__icone-escolha"><span class="res__obj-icone" aria-hidden="true" id="ob-icone-ver">${icone(d.icone)}</span><span class="controle-selecao"><select class="controle" id="ob-icone">${ICONES_DO_OBJETIVO.map(([v, t]) => opcao(v, t, d.icone === v)).join("")}</select></span></div></div>` +
      `<fieldset class="grupo-campos res__meta"><legend class="grupo-campos__legenda">Meta</legend>` +
      `<div class="campo"><label class="campo__rotulo" for="ob-tipo">Como calcular</label><span class="controle-selecao"><select class="controle" id="ob-tipo">${opcao("fixa", "Um valor que eu escolho", !d.seisMeses)}${opcao("seis", "6 meses do que sai em média", d.seisMeses)}</select></span></div>` +
      `<div class="campo"${d.seisMeses ? " hidden" : ""} id="ob-meta-campo"><label class="campo__rotulo" for="ob-meta">Quanto quer juntar</label><span class="controle-prefixo"><span class="controle-prefixo__sinal" aria-hidden="true">R$</span><input type="text" inputmode="decimal" class="controle" id="ob-meta" value="${esc(d.meta)}"${inv("meta")}></span>${erro("meta")}</div>` +
      `<p class="campo__ajuda"${d.seisMeses ? "" : " hidden"} id="ob-seis-ajuda">A meta é calculada sozinha: 6 × a média do que saiu nos meses fechados.</p></fieldset>` +
      `<fieldset class="grupo-campos res__prazo"${d.seisMeses ? " hidden" : ""} id="ob-prazo-grupo"><legend class="grupo-campos__legenda">Prazo</legend><div class="res__prazo-campos"><div class="campo"><label class="campo__rotulo" for="ob-prazo-mes">Mês</label><span class="controle-selecao"><select class="controle" id="ob-prazo-mes">${opcao("", "Sem prazo", !d.prazoMes)}${MES.map((m, i) => opcao(String(i + 1).padStart(2, "0"), cap(m), d.prazoMes === String(i + 1).padStart(2, "0"))).join("")}</select></span></div><div class="campo"><label class="campo__rotulo" for="ob-prazo-ano">Ano</label><span class="controle-selecao"><select class="controle" id="ob-prazo-ano"${d.prazoMes ? "" : " disabled"}${inv("prazo")}>${anos.map((a) => opcao(a, a, String(a) === d.prazoAno)).join("")}</select></span></div></div>${erro("prazo")}</fieldset>` +
      `<div class="campo"><label class="campo__rotulo" for="ob-plano">Quanto guardar por mês</label><span class="controle-prefixo"><span class="controle-prefixo__sinal" aria-hidden="true">R$</span><input type="text" inputmode="decimal" class="controle" id="ob-plano" value="${esc(d.plano)}"${inv("plano", "ob-plano-ajuda")}></span><p class="campo__ajuda" id="ob-plano-ajuda">${esc(novo ? `Vale a partir de ${prox}. Deixe em branco se ainda não sabe.` : `Hoje é ${brl(planoDoObjetivo(o, curKey))}. O valor novo vale a partir de ${prox}; ${nomeDoMes(curKey)} não muda.`)}</p>${erro("plano")}</div>` +
      `<div class="mes__acoes"><button type="submit" class="botao">${novo ? "Criar objetivo" : "Salvar"}</button><button type="button" class="botao botao--secundario" data-cancelar-objetivo>Cancelar</button>` +
      (novo
        ? ""
        : `<button type="button" class="botao botao--coral" data-apagar-objetivo>${icone("trash-2")}Apagar objetivo</button>`) +
      `</div></form>`
    );
  }

  function reservaObjetivos() {
    const media = mediaDoQueSai(),
      lista = objetivos().map((o) => situacaoDoObjetivo(o, media));
    $("robjs").innerHTML =
      (lista.length
        ? `<div class="res__grade">${lista.map((s) => cartaoDoObjetivo(s, media)).join("")}</div>`
        : semDados(
            "Nenhum objetivo ainda",
            "Cada objetivo diz para que o dinheiro está sendo guardado, com meta, prazo e quanto guardar por mês.",
          )) +
      (editandoObjetivo("novo")
        ? `<article class="cartao res__obj" aria-labelledby="obj-novo-t"><header class="cartao__cabeca"><h3 class="cartao__titulo" id="obj-novo-t">Novo objetivo</h3></header><div class="cartao__corpo">${formDoObjetivo({ planos: [] })}</div></article>`
        : `<button type="button" class="botao botao--secundario res__novo" data-editar-objetivo="novo" aria-expanded="false">${icone("plus")}Novo objetivo</button>`);
  }

  function reservaHistorico() {
    const Y = curKey.slice(0, 4);
    $("reserva-historico-t").textContent = "Guardado e resgatado em " + Y;
    const ks = [];
    for (let x = curKey; x >= MIN && x.slice(0, 4) === Y; x = addM(x, -1)) ks.push(x);
    if (!ks.length) {
      $("rhist").innerHTML = semDados(
        "Sem meses em " + Y,
        "Os meses aparecem aqui conforme passam.",
      );
      return;
    }
    const celula = (f, campo, rotulo, negativo) => {
      let v;
      if (!has(f, campo)) v = semExtrato();
      else if (negativo && !(n(f[campo]) > 0)) v = `<span class="res__nada">nada</span>`;
      else v = valorEm(negativo ? -n(f[campo]) : n(f[campo]));
      return `<td class="tabela__num" data-rotulo="${rotulo}">${v}</td>`;
    };
    const linhas = ks
      .map((x, i) => {
        const f = S.meses[x];
        const selo =
          x === curKey && emAndamento(f) ? ` <span class="selo selo--info">Em aberto</span>` : "";
        return `<tr${x === curKey ? ' aria-current="true"' : ""}${i >= 3 ? ' class="res__antigo"' : ""}><th scope="row">${esc(cap(nomeDoMes(x)))}${selo}</th>${celula(f, "aplicado", "Guardou")}${celula(f, "resgate", "Resgatou", true)}${celula(f, "reserva", "No fim do mês")}</tr>`;
      })
      .join("");
    $("rhist").classList.toggle("res__hist--todos", !!S.histTodos);
    $("rhist").innerHTML =
      `<div class="tabela-rolagem" tabindex="0" role="region" aria-label="Guardado e resgatado em ${esc(Y)}"><table class="tabela res__tabela"><caption class="sr-only">Quanto foi guardado e resgatado em cada mês de ${esc(Y)}, e quanto ficou na reserva no fim do mês</caption><thead><tr><th scope="col">Mês</th><th scope="col" class="tabela__num">Guardou</th><th scope="col" class="tabela__num">Resgatou</th><th scope="col" class="tabela__num">No fim do mês</th></tr></thead><tbody>${linhas}</tbody></table></div>` +
      (ks.length > 3
        ? `<button type="button" class="link-botao res__todos" aria-expanded="${!!S.histTodos}" data-ver-todos>${S.histTodos ? "Ver só os 3 últimos" : `Ver os ${ks.length} meses`}</button>`
        : "");
  }

  /* Guardar, Resgatar e Dividir: registram para qual objetivo foi o dinheiro.
   O total do mês continua vindo do extrato, no Fechar o mês. Cada registro vira reserva/<id>. */
  const NOMES_DO_MOVIMENTO = { guardar: "Guardado", resgatar: "Resgatado", dividir: "Dividido" };
  const diaPorExtenso = (d) => {
    const [y, m, dd] = String(d).split("-");
    return `${+dd} ${MES[+m - 1].slice(0, 3)} ${y}`;
  };
  // O que já entrou e saiu de um objetivo, do mais novo para o mais antigo, com apagar (e desfazer).
  function movimentosDoObjetivo(o) {
    const L = S.movs
      .filter((m) => m.objetivo === o.id)
      .sort((a, b) => (String(a.data) < String(b.data) ? 1 : -1));
    if (!L.length) return "";
    const item = (m) => {
      const v = n(m.valor),
        nome = NOMES_DO_MOVIMENTO[m.tipo] || (v < 0 ? "Resgatado" : "Guardado");
      return `<li class="lancamento"><span class="lancamento__texto"><span class="lancamento__descricao">${esc(nome)}</span><span class="lancamento__meta">${esc(m.data ? diaPorExtenso(m.data) : "sem data")}</span></span><span class="lancamento__valor valor">${esc(brl(v))}</span><span class="lancamento__acoes"><button type="button" class="botao botao--discreto botao--icone" data-apagar-mov="${esc(m.id)}" aria-label="Apagar o registro de ${esc(brl(Math.abs(v)))} em ${esc(o.nome)}">${icone("trash-2")}</button></span></li>`;
    };
    return `<details class="res__movs"><summary class="link-botao">${L.length === 1 ? "Ver o registro" : `Ver os ${L.length} registros`}</summary><ul class="lancamentos">${L.map(item).join("")}</ul></details>`;
  }
  // O que está sem objetivo: o total do extrato menos o que os objetivos já têm.
  function semObjetivo() {
    const total = totalDaReserva();
    if (!total) return null;
    return total.valor - objetivos().reduce((a, o) => a + saldoDoObjetivo(o), 0);
  }
  const TITULOS_DA_RESERVA = {
    guardar: ["Guardar na reserva", "Guardar"],
    resgatar: ["Resgatar da reserva", "Resgatar"],
    dividir: ["Dividir entre os objetivos", "Dividir"],
  };
  function reservaForm() {
    for (const b of document.querySelectorAll("#racoes [data-reserva-form]"))
      b.setAttribute(
        "aria-expanded",
        String(!!(S.resForm && S.resForm.tipo === b.dataset.reservaForm)),
      );
    const F = S.resForm;
    if (!F) {
      $("rform").innerHTML = "";
      return;
    }
    const [titulo, acao] = TITULOS_DA_RESERVA[F.tipo],
      objs = objetivos(),
      c = F.campos;
    const cartao = (corpo) =>
      `<article class="cartao" aria-labelledby="rform-t"><header class="cartao__cabeca"><h2 class="cartao__titulo" id="rform-t">${esc(titulo)}</h2></header><div class="cartao__corpo">${corpo}</div></article>`;
    if (!objs.length) {
      $("rform").innerHTML = cartao(
        semDados(
          "Crie um objetivo primeiro",
          "Guardar e resgatar dizem para qual objetivo foi o dinheiro.",
        ) +
          `<div class="mes__acoes"><button type="button" class="botao" data-editar-objetivo="novo">${icone("plus")}Novo objetivo</button><button type="button" class="botao botao--secundario" data-cancelar-reserva>Cancelar</button></div>`,
      );
      return;
    }
    const erro = (campo) =>
      F.erros[campo]
        ? `<p class="campo__erro" id="rf-${campo}-erro">${icone("circle-alert")}${esc(F.erros[campo])}</p>`
        : "";
    const desc = (campo, ajuda) => {
      const ids = [ajuda, F.erros[campo] ? `rf-${campo}-erro` : ""].filter(Boolean).join(" ");
      return (
        (ids ? ` aria-describedby="${ids}"` : "") + (F.erros[campo] ? ' aria-invalid="true"' : "")
      );
    };
    const reais = (id, rotulo, valor, campo, ajuda = "") =>
      `<div class="campo"><label class="campo__rotulo" for="${id}">${esc(rotulo)}</label><span class="controle-prefixo"><span class="controle-prefixo__sinal" aria-hidden="true">R$</span><input type="text" inputmode="decimal" class="controle" id="${id}" value="${esc(valor || "")}"${desc(campo, ajuda)}></span>${erro(campo)}</div>`;
    let corpo;
    if (F.tipo === "dividir") {
      const sem = semObjetivo() || 0;
      const resto =
        sem - Object.values(c.partes).reduce((a, v) => a + (parse(v) > 0 ? parse(v) : 0), 0);
      corpo =
        `<p class="mes__texto">Estão sem objetivo <b class="valor">${esc(brl(sem))}</b>. Escreva quanto vai para cada objetivo. O total da reserva não muda.</p>` +
        objs.map((o) => reais("rf-p-" + o.id, o.nome, c.partes[o.id], "p-" + o.id)).join("") +
        `<p class="mes__texto" id="rf-resto" role="status">${esc(textoDoResto(resto))}</p>` +
        erro("geral");
    } else {
      const resgatar = F.tipo === "resgatar";
      corpo =
        reais("rf-valor", "Quanto", c.valor, "valor") +
        `<div class="campo"><label class="campo__rotulo" for="rf-objetivo">${resgatar ? "De qual objetivo" : "Para qual objetivo"}</label><span class="controle-selecao"><select class="controle" id="rf-objetivo">${objs.map((o) => `<option value="${esc(o.id)}"${c.objetivo === o.id ? " selected" : ""}>${esc(resgatar ? `${o.nome} (tem ${brl(saldoDoObjetivo(o))})` : o.nome)}</option>`).join("")}</select></span></div>` +
        `<div class="campo"><label class="campo__rotulo" for="rf-data">Quando</label><input type="date" class="controle" id="rf-data" value="${esc(c.data)}" min="${MIN}-01" max="${hojeISO()}"${desc("data")}>${erro("data")}</div>` +
        `<p class="campo__ajuda">Isto diz para qual objetivo foi o dinheiro. O total do mês continua vindo do extrato, no Fechar o mês.</p>`;
    }
    $("rform").innerHTML = cartao(
      `<form class="mes__comb-form res__form" data-form-reserva novalidate>${corpo}<div class="mes__acoes"><button type="submit" class="botao">${esc(acao)}</button><button type="button" class="botao botao--secundario" data-cancelar-reserva>Cancelar</button></div></form>`,
    );
  }
  const textoDoResto = (resto) =>
    resto > 0.005
      ? `Falta dividir ${brl(resto)}.`
      : resto < -0.005
        ? `Passou ${brl(-resto)} do que está sem objetivo.`
        : "Tudo dividido.";

  /* ================= Registrar gasto =================
   Painel à direita no computador e tela inteira no celular, em 3 passos: quanto e o quê, como pagou e
   conferir. Nada é gravado antes do último passo. */
  const BANCOS_DO_REGISTRO = [
    // [id, nome, meio no cartão, meio na conta]
    ["santander", "Santander", "Cartão Santander", "Conta Santander"],
    ["inter", "Inter", "Cartão Inter", "Conta Inter"],
    ["bb", "Banco do Brasil", "Cartão BB", "Conta BB"],
    ["caju", "Caju"],
  ];
  // Em qual fatura cai uma compra no cartão (a mesma conta do mesDe). O cartão BB ainda não tem os dias no painel.
  const FATURA_DO_CARTAO = {
    "Cartão Santander": { banco: "Santander", fecha: 29, vence: 5 },
    "Cartão Inter": { banco: "Inter", fecha: 18, vence: 25 },
  };
  const semAcento = (t) =>
    String(t || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const diaISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const ontemISO = () => {
    const d = new Date(today);
    d.setDate(d.getDate() - 1);
    return diaISO(d);
  };
  const quandoDoMes = (k) => (k.slice(0, 4) === curKey.slice(0, 4) ? nomeDoMes(k) : porExtenso(k));
  // A categoria da última vez em que a mesma descrição (ou a mesma primeira palavra) apareceu.
  /* Regras "usar sempre para": a descrição, sem acento, números e sinais, vai sempre para a mesma categoria.
     Assim "UBER *TRIP 1234" e "Uber trip 5678" caem na mesma regra. Nascem no Conferir do Atualizar dados. */
  const chaveDaRegra = (desc) =>
    semAcento(desc)
      .replace(/[^a-z]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const listaDeRegras = () => (S.regras && Array.isArray(S.regras.lista) ? S.regras.lista : []);
  // Só valem as regras com categoria que ainda existe.
  const regras = () => listaDeRegras().filter((g) => CATS.some((c) => c[0] === g.cat));
  const regraPara = (desc) => {
    const k = chaveDaRegra(desc);
    return (k && regras().find((g) => g.chave === k)) || null;
  };
  function sugereCategoria(desc) {
    const regra = regraPara(desc);
    if (regra) return { cat: regra.cat, desc: regra.desc, regra: true };
    const d = semAcento(desc);
    if (d.length < 3) return null;
    const primeira = d.split(/\s+/)[0];
    const quando = (x) => x.registradoEm || x.data || "";
    const recentes = S.lanc.filter((x) => x.cat).sort((a, b) => (quando(a) < quando(b) ? 1 : -1));
    const achou =
      recentes.find((x) => semAcento(x.desc) === d) ||
      (primeira.length >= 3 &&
        recentes.find((x) => semAcento(x.desc).split(/\s+/)[0] === primeira));
    return achou ? { cat: achou.cat, desc: achou.desc } : null;
  }
  // O último banco usado num gasto registrado, para o painel começar nele.
  function ultimoBanco() {
    const ult = S.lanc
      .filter((x) => x.registradoEm)
      .sort((a, b) => (a.registradoEm < b.registradoEm ? 1 : -1))[0];
    if (!ult) return null;
    if (isCaju(ult.meio))
      return { banco: "caju", forma: "cartao", vale: ult.meio.slice(5) || "VA" };
    const b = BANCOS_DO_REGISTRO.find((x) => x[2] === ult.meio || x[3] === ult.meio);
    return b ? { banco: b[0], forma: ult.meio === b[3] ? "conta" : "cartao" } : null;
  }
  const meioDoRegistro = (c) => {
    if (c.banco === "caju") return "Caju " + c.vale;
    const b = BANCOS_DO_REGISTRO.find((x) => x[0] === c.banco);
    return b ? b[c.forma === "conta" ? 3 : 2] : "";
  };
  const dataDoRegistro = (c) =>
    c.quando === "hoje" ? hojeISO() : c.quando === "ontem" ? ontemISO() : c.data;
  // Só compra no cartão pode ser parcelada.
  const parcelado = (c) => c.banco !== "caju" && c.forma === "cartao" && c.parcelas === "parcelado";
  // As parcelas em centavos: todas iguais, e a diferença do arredondamento vai na primeira.
  function parcelasDe(total, vezes) {
    const centavos = Math.round(total * 100),
      cada = Math.floor(centavos / vezes);
    return { primeira: (centavos - cada * (vezes - 1)) / 100, cada: cada / 100 };
  }
  const gastoDoRegistro = (c) => {
    const g = {
      data: dataDoRegistro(c),
      desc: c.desc.trim(),
      cat: c.cat,
      meio: meioDoRegistro(c),
      valor: parse(c.valor),
      registradoEm: new Date().toISOString(),
    };
    if (!parcelado(c)) return g;
    // Parcelado: o lançamento é a 1ª parcela; as outras viram compromissos dos meses seguintes.
    const vezes = +c.vezes;
    return { ...g, valor: parcelasDe(g.valor, vezes).primeira, parcela: [1, vezes] };
  };
  // Para onde vai a compra: a fatura do cartão, a conta ou o vale do Caju.
  function ondeCai(c) {
    const data = dataDoRegistro(c),
      meio = meioDoRegistro(c);
    if (c.banco === "caju")
      return [`Sai do vale ${c.vale} do Caju.`, "O Caju fica fora do resultado do mês."];
    const F = FATURA_DO_CARTAO[meio];
    if (F) {
      const k = mesDe({ data, meio }),
        dia = +data.slice(8, 10);
      return [
        `${parcelado(c) ? "A 1ª parcela cai" : "Cai"} na fatura do ${F.banco} que vence em ${F.vence} de ${quandoDoMes(k)}.`,
        dia > F.fecha
          ? `O ${F.banco} fecha dia ${F.fecha}. Como a compra foi depois disso, ela vai para essa fatura.`
          : `O ${F.banco} fecha dia ${F.fecha}. Compras a partir do dia ${F.fecha + 1} vão para a fatura de ${quandoDoMes(addM(k, 1))}.`,
      ];
    }
    if (meio === "Cartão BB")
      return [
        "Ainda não sei em qual fatura do Banco do Brasil isso cai.",
        `Os dias de fechamento e vencimento do cartão BB ainda não estão no painel. Por enquanto, a compra entra em ${quandoDoMes(data.slice(0, 7))}.`,
      ];
    const b = BANCOS_DO_REGISTRO.find((x) => x[0] === c.banco);
    return [`Sai da conta do ${b ? b[1] : "banco"} em ${quandoDoMes(data.slice(0, 7))}.`, ""];
  }
  const TITULOS_DO_REGISTRO = ["Registrar gasto", "Como pagou", "Conferir"];
  const ajudaDaCategoria = (R) =>
    R.sugestao && R.sugestao.regra && R.campos.cat === R.sugestao.cat
      ? `${icone("tag")}Pela sua regra: “${esc(R.sugestao.desc)}” vai sempre para ${esc(R.sugestao.cat)}.`
      : R.sugestao && R.campos.cat === R.sugestao.cat
        ? `${icone("info")}Sugerida porque da última vez “${esc(R.sugestao.desc)}” foi ${esc(R.sugestao.cat)}.`
        : R.campos.cat
          ? ""
          : "Sem categoria, o gasto aparece nas Pendências para você escolher depois.";
  function registrarPainel() {
    const R = S.reg,
      el = $("registrar");
    for (const b of document.querySelectorAll("[data-registrar]"))
      b.setAttribute("aria-expanded", String(!!R && R.voltarPara === b));
    document.body.classList.toggle("com-painel", !!(R || S.arq));
    $("app").inert = !!(R || S.arq) && matchMedia("(max-width: 600px)").matches;
    if (!R) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }
    const c = R.campos,
      E = R.erros;
    const erro = (campo) =>
      E[campo]
        ? `<p class="campo__erro" id="g-${campo}-erro">${icone("circle-alert")}${esc(E[campo])}</p>`
        : "";
    const desc = (campo, ajuda = "") => {
      const ids = [ajuda, E[campo] ? `g-${campo}-erro` : ""].filter(Boolean).join(" ");
      return (ids ? ` aria-describedby="${ids}"` : "") + (E[campo] ? ' aria-invalid="true"' : "");
    };
    const alternador = (rotulo, id, campo, opcoes) =>
      `<div class="campo"><span class="campo__rotulo" id="${id}">${esc(rotulo)}</span><div class="alternador" role="group" aria-labelledby="${id}">${opcoes.map(([v, t]) => `<button type="button" class="alternador__opcao" data-reg-campo="${campo}" data-valor="${v}" aria-pressed="${c[campo] === v}">${esc(t)}</button>`).join("")}</div></div>`;
    const aviso = (tipo, ic, titulo, texto, nivel = "") =>
      `<div class="aviso aviso--${tipo}">${icone(ic, "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo">${nivel ? `<span class="aviso__nivel">${nivel}</span> ` : ""}${esc(titulo)}</p>${texto ? `<p class="aviso__texto">${esc(texto)}</p>` : ""}</div></div>`;
    if (R.editar) return editarPainel(R, el, { erro, desc, alternador });
    const n3 = TITULOS_DO_REGISTRO.length;
    const progresso = `<div class="progresso"><span class="progresso__texto">Passo ${R.passo} de ${n3}</span><span class="progresso__pontos" aria-hidden="true">${TITULOS_DO_REGISTRO.map((_, i) => `<span class="progresso__ponto${i + 1 < R.passo ? " progresso__ponto--feito" : ""}${i + 1 === R.passo ? " progresso__ponto--agora" : ""}"></span>`).join("")}</span></div>`;
    let corpo = "",
      pe = "";
    if (R.passo === 1) {
      const ajudaCat = `<p class="campo__ajuda" id="g-cat-ajuda" aria-live="polite">${ajudaDaCategoria(R)}</p>`;
      const opcoes = (g) =>
        `<optgroup label="${g}">${CATS.filter((x) => x[1] === g)
          .map((x) => `<option${c.cat === x[0] ? " selected" : ""}>${esc(x[0])}</option>`)
          .join("")}</optgroup>`;
      corpo =
        `<div class="campo"><label class="campo__rotulo" for="g-valor">Quanto foi</label><span class="controle-prefixo reg__valor"><span class="controle-prefixo__sinal" aria-hidden="true">R$</span><input type="text" inputmode="decimal" autocomplete="off" class="controle" id="g-valor" data-reg-texto="valor" value="${esc(c.valor)}"${desc("valor")}></span>${erro("valor")}</div>` +
        `<div class="campo"><label class="campo__rotulo" for="g-desc">Com o quê</label><input type="text" autocomplete="off" class="controle" id="g-desc" data-reg-texto="desc" value="${esc(c.desc)}"${desc("desc")}>${erro("desc")}</div>` +
        `<div class="campo"><label class="campo__rotulo" for="g-cat">Categoria</label><span class="controle-selecao"><select class="controle" id="g-cat" data-reg-texto="cat" aria-describedby="g-cat-ajuda"><option value=""${c.cat ? "" : " selected"}>Sem categoria</option>${opcoes("Necessidades")}${opcoes("Desejos")}</select></span>${ajudaCat}</div>` +
        alternador("Quando", "g-quando", "quando", [
          ["hoje", "Hoje"],
          ["ontem", "Ontem"],
          ["outro", "Outro dia"],
        ]) +
        (c.quando === "outro"
          ? `<div class="campo"><label class="campo__rotulo" for="g-data">Dia da compra</label><input type="date" class="controle" id="g-data" data-reg-texto="data" value="${esc(c.data)}" min="${MIN}-01" max="${hojeISO()}"${desc("data")}>${erro("data")}</div>`
          : "");
      pe = `<button type="submit" class="botao">Como pagou${icone("arrow-right")}</button>`;
    } else if (R.passo === 2) {
      const opcao = ([id, nome]) =>
        `<label class="opcao"><input type="radio" name="g-banco" value="${id}" data-reg-campo="banco"${c.banco === id ? " checked" : ""}><span class="marca-banco banco--${id}" aria-hidden="true"></span><span>${esc(nome)}</span></label>`;
      const [titulo, texto] = ondeCai(c);
      corpo =
        `<fieldset class="grupo-campos opcoes reg__bancos"><legend class="grupo-campos__legenda">Banco</legend>${BANCOS_DO_REGISTRO.map(opcao).join("")}</fieldset>` +
        (c.banco === "caju"
          ? `<div class="campo"><label class="campo__rotulo" for="g-vale">Qual vale</label><span class="controle-selecao"><select class="controle" id="g-vale" data-reg-texto="vale">${VALES.map(([v]) => `<option${c.vale === v ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></span></div>`
          : alternador("Pagou com", "g-forma", "forma", [
              ["cartao", "Cartão"],
              ["conta", "Conta (Pix ou débito)"],
            ]) +
            (c.forma === "cartao"
              ? alternador("Parcelas", "g-parc", "parcelas", [
                  ["vista", "À vista"],
                  ["parcelado", "Parcelado"],
                ]) +
                (parcelado(c)
                  ? `<div class="campo"><label class="campo__rotulo" for="g-vezes">Em quantas vezes</label><input type="text" inputmode="numeric" autocomplete="off" class="controle reg__vezes" id="g-vezes" data-reg-texto="vezes" value="${esc(c.vezes)}" aria-describedby="g-vezes-ajuda${E.vezes ? " g-vezes-erro" : ""}"${E.vezes ? ' aria-invalid="true"' : ""}><p class="campo__ajuda" id="g-vezes-ajuda">De 2 a 24. A 1ª parcela entra agora; as outras vão para O que já está comprometido, na tela Ano.</p>${erro("vezes")}</div>`
                  : "")
              : "")) +
        aviso("info", "info", titulo, texto) +
        (R.doUltimo
          ? `<p class="reg__lembra">${icone("clock")}Começa no último banco que você usou.</p>`
          : "");
      pe = `<button type="button" class="botao botao--secundario" data-reg-voltar>Voltar</button><button type="submit" class="botao">Conferir${icone("arrow-right")}</button>`;
    } else {
      const g = gastoDoRegistro(c),
        k = mesDe(g),
        caju = isCaju(g.meio);
      const quando = c.quando === "hoje" ? "Hoje" : c.quando === "ontem" ? "Ontem" : "";
      const dia = `${quando ? quando + ", " : ""}${+g.data.slice(8, 10)} de ${nomeDoMes(g.data.slice(0, 7))}`;
      const b = BANCOS_DO_REGISTRO.find((x) => x[0] === c.banco);
      const vezes = parcelado(c) ? +c.vezes : 1,
        total = parse(c.valor),
        partes = parcelasDe(total, vezes);
      const comoPagou = caju
        ? `Caju, vale ${c.vale}`
        : `${b[1]}, ${c.forma === "conta" ? "conta" : "cartão"}, ${vezes > 1 ? `em ${vezes} vezes` : "à vista"}`;
      const linha = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
      corpo =
        `<div class="cartao reg__cartao"><dl class="reg__resumo">` +
        linha("Quanto", `<span class="valor">${esc(brl(total))}</span>`) +
        linha("Com o quê", esc(g.desc)) +
        linha(
          "Categoria",
          g.cat
            ? `<span class="categoria">${icone("tag")}${esc(g.cat)}</span>`
            : `<span class="selo selo--aviso">${icone("triangle-alert")}Sem categoria</span>`,
        ) +
        linha("Quando", esc(dia)) +
        linha(
          "Como pagou",
          `<span class="tabela__banco banco--${c.banco}"><span class="marca-banco${c.forma === "conta" && !caju ? " marca-banco--conta" : ""}" aria-hidden="true"></span>${esc(comoPagou)}</span>`,
        ) +
        (vezes > 1
          ? linha(
              "Parcelas",
              esc(
                `1ª de ${brl(partes.primeira)} em ${quandoDoMes(k)} e mais ${vezes - 1} de ${brl(partes.cada)} até ${quandoDoMes(addM(k, vezes - 1))}`,
              ),
            )
          : "") +
        `</dl></div>`;
      if (!caju && g.cat) {
        // O combinado da categoria, se houver (Necessidades e Desejos não são combinados).
        const antes = combinadosDoMes(contextoDoMes(k)),
          depois = combinadosDoMes(contextoDoMes(k, [g]));
        const d = depois.find((x) => x.nome === g.cat);
        if (d) {
          const a = antes.find((x) => x.nome === d.nome);
          const fica = `Fica em ${brl(d.gasto)} de ${brl(d.de)} em ${quandoDoMes(k)}.`;
          if (d.nivel === "perigo")
            corpo += aviso(
              "aviso",
              "triangle-alert",
              a && a.nivel === "perigo"
                ? `${d.nome} já tinha passado do combinado.`
                : `${d.nome} vai passar do combinado.`,
              `${fica} Dá para registrar mesmo assim: o aviso é só para você saber.`,
              "Atenção:",
            );
          else if (d.nivel === "aviso")
            corpo += aviso(
              "aviso",
              "triangle-alert",
              `${d.nome} vai ficar perto do combinado.`,
              `${fica} Dá para registrar mesmo assim.`,
              "Atenção:",
            );
          else
            corpo += `<p class="mes__texto">Combinado de ${esc(d.nome)}: ${esc(fica.replace(/^Fica/, "fica"))}</p>`;
        }
      }
      if (caju) {
        const f = S.meses[curKey],
          campo = (VALES.find(([v]) => v === c.vale) || [])[1];
        if (f && has(f, campo)) {
          const ja = S.lanc
            .filter((x) => x.meio === g.meio && aindaSemExtrato(x, f))
            .reduce((a, x) => a + n(x.valor), 0);
          const antes = n(f[campo]) - ja;
          corpo += `<div class="cartao reg__cartao"><p class="reg__rotulo">Saldo do vale ${esc(c.vale)}</p><p class="reg__antes-depois"><span class="valor reg__antes">${esc(brl(antes))}</span>${icone("arrow-right")}<span class="valor valor--previsto reg__depois">${esc(brl(antes - g.valor))}</span></p></div>`;
        }
      } else if (k === curKey && S.meses[curKey]) {
        const antes = livreQueSobra(livreParaGastar(contextoDoMes(curKey)).livre),
          depois = livreQueSobra(livreParaGastar(contextoDoMes(curKey, [g])).livre);
        // Já sem nada livre, o antes e o depois seriam iguais (R$ 0,00): diz isso em palavras.
        corpo +=
          antes > 0
            ? `<div class="cartao reg__cartao"><p class="reg__rotulo">Livre para gastar em ${esc(nomeDoMes(curKey))}</p><p class="reg__antes-depois"><span class="valor reg__antes">${esc(brl(antes))}</span>${icone("arrow-right")}<span class="valor valor--previsto reg__depois">${esc(brl(depois))}</span></p></div>`
            : `<p class="mes__texto">${esc(cap(nomeDoMes(curKey)))} já não tem nada livre para gastar: este gasto aumenta o que falta.</p>`;
      } else if (k > curKey)
        corpo += `<p class="mes__texto">Cai em ${esc(quandoDoMes(k))}: o Livre para gastar de ${esc(nomeDoMes(curKey))} não muda.</p>`;
      corpo += erro("geral");
      pe = `<button type="button" class="botao botao--secundario" data-reg-voltar>Voltar</button><button type="submit" class="botao">${icone("check")}<span>Registrar ${esc(brl(total))}</span></button>`;
    }
    const voltar =
      R.passo > 1
        ? `<button type="button" class="botao botao--secundario botao--icone" data-reg-voltar aria-label="Voltar ao passo anterior">${icone("arrow-left")}</button>`
        : "";
    el.innerHTML =
      `<form class="reg" data-form-registrar novalidate>` +
      `<div class="painel__cab">${voltar}<h2 class="painel__titulo" id="registrar-t" tabindex="-1">${TITULOS_DO_REGISTRO[R.passo - 1]}</h2><button type="button" class="botao botao--discreto botao--icone" data-reg-fechar aria-label="Fechar sem registrar" title="Fechar sem registrar">${icone("x")}</button></div>` +
      `<div class="painel__corpo">${progresso}${corpo}</div>` +
      `<div class="painel__pe">${pe}</div></form>`;
    el.hidden = false;
  }

  /* Editar lançamento: o mesmo painel do Registrar gasto, numa tela só e já preenchido. O que veio do extrato ou
     da fatura (pelo Atualizar dados) só muda o nome e a categoria: valor, dia e banco são do comprovante.
     Parcelado também não muda valor, dia nem banco, porque as outras parcelas dependem deles. */
  function editarPainel(R, el, { erro, desc, alternador }) {
    const c = R.campos,
      x = R.editar.antes,
      trava = R.editar.trava;
    const opcoes = (g) =>
      `<optgroup label="${g}">${CATS.filter((y) => y[1] === g)
        .map((y) => `<option${c.cat === y[0] ? " selected" : ""}>${esc(y[0])}</option>`)
        .join("")}</optgroup>`;
    const linha = (dt, dd) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`;
    let corpo =
      `<div class="campo"><label class="campo__rotulo" for="g-desc">Com o quê</label><input type="text" autocomplete="off" class="controle" id="g-desc" data-reg-texto="desc" value="${esc(c.desc)}"${desc("desc")}>${erro("desc")}</div>` +
      `<div class="campo"><label class="campo__rotulo" for="g-cat">Categoria</label><span class="controle-selecao"><select class="controle" id="g-cat" data-reg-texto="cat" aria-describedby="g-cat-ajuda"><option value=""${c.cat ? "" : " selected"}>Sem categoria</option>${opcoes("Necessidades")}${opcoes("Desejos")}</select></span><p class="campo__ajuda" id="g-cat-ajuda" aria-live="polite">${ajudaDaCategoria(R)}</p></div>`;
    if (trava) {
      const dia = x.data
        ? `${+x.data.slice(8, 10)} de ${nomeDoMes(x.data.slice(0, 7))}`
        : "sem data";
      corpo +=
        `<div class="cartao reg__cartao"><dl class="reg__resumo">` +
        linha("Quanto", `<span class="valor">${esc(brl(n(x.valor)))}</span>`) +
        linha("Quando", esc(dia)) +
        linha(
          "Como pagou",
          `<span class="tabela__banco">${marcaDoMeio(x.meio)}${esc(nomeDoMeio(x.meio))}</span>`,
        ) +
        (Array.isArray(x.parcela)
          ? linha("Parcela", esc(`${x.parcela[0]} de ${x.parcela[1]}`))
          : "") +
        `</dl></div><p class="reg__lembra">${icone("lock")}${esc(trava)}</p>`;
    } else {
      const opcao = ([id, nome]) =>
        `<label class="opcao"><input type="radio" name="g-banco" value="${id}" data-reg-campo="banco"${c.banco === id ? " checked" : ""}><span class="marca-banco banco--${id}" aria-hidden="true"></span><span>${esc(nome)}</span></label>`;
      corpo +=
        `<div class="campo"><label class="campo__rotulo" for="g-valor">Quanto foi</label><span class="controle-prefixo reg__valor"><span class="controle-prefixo__sinal" aria-hidden="true">R$</span><input type="text" inputmode="decimal" autocomplete="off" class="controle" id="g-valor" data-reg-texto="valor" value="${esc(c.valor)}"${desc("valor")}></span>${erro("valor")}</div>` +
        `<div class="campo"><label class="campo__rotulo" for="g-data">Dia da compra</label><input type="date" class="controle" id="g-data" data-reg-texto="data" value="${esc(c.data)}" min="${MIN}-01" max="${hojeISO()}"${desc("data")}>${erro("data")}</div>` +
        `<fieldset class="grupo-campos opcoes reg__bancos"><legend class="grupo-campos__legenda">Banco</legend>${BANCOS_DO_REGISTRO.map(opcao).join("")}</fieldset>` +
        (c.banco === "caju"
          ? `<div class="campo"><label class="campo__rotulo" for="g-vale">Qual vale</label><span class="controle-selecao"><select class="controle" id="g-vale" data-reg-texto="vale">${VALES.map(([v]) => `<option${c.vale === v ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></span></div>`
          : alternador("Pagou com", "g-forma", "forma", [
              ["cartao", "Cartão"],
              ["conta", "Conta (Pix ou débito)"],
            ]));
    }
    corpo += erro("geral");
    el.innerHTML =
      `<form class="reg" data-form-registrar novalidate>` +
      `<div class="painel__cab"><h2 class="painel__titulo" id="registrar-t" tabindex="-1">Editar lançamento</h2><button type="button" class="botao botao--discreto botao--icone" data-reg-fechar aria-label="Fechar sem salvar">${icone("x")}</button></div>` +
      `<div class="painel__corpo">${corpo}</div>` +
      `<div class="painel__pe"><button type="button" class="botao botao--secundario" data-reg-fechar>Cancelar</button><button type="submit" class="botao">${icone("check")}<span>Salvar</span></button></div></form>`;
    el.hidden = false;
  }

  function renderReserva() {
    bloco("período de hoje", "rperiodo", () => reservaTopo(), "Período indisponível");
    bloco("guardar e resgatar", "rform", () => reservaForm());
    bloco("quanto você tem guardado", "rsaldo", () => reservaSaldo());
    bloco("objetivos", "robjs", () => reservaObjetivos());
    bloco("guardado e resgatado", "rhist", () => reservaHistorico());
  }

  function renderInicio() {
    const c = contextoDoMes(curKey);
    bloco("período de hoje", "iperiodo", () => inicioTopo(), "Período indisponível");
    bloco("como está o mês", "imes", () => inicioMes(c));
    bloco("combinados mais apertados", "icomb", () => inicioCombinados(c));
    bloco("pendências", "ipend", () => inicioPendencias(c));
    bloco("panorama do ano", "ipano", () => inicioPanorama());
  }

  /* ---- Tela Mês ----
   render() só organiza: calcula os números do mês uma vez (contextoDoMes) e chama uma função por bloco.
   Cada bloco roda dentro de bloco(): se um deles quebrar, só ele mostra o aviso (com saída para tentar de novo)
   e o resto da tela continua funcionando. */
  function bloco(nome, alvo, fn, curto) {
    try {
      fn();
    } catch (e) {
      console.error("Erro no bloco «" + nome + "»:", e);
      const el = $(alvo);
      if (!el) return;
      el.hidden = false;
      if (curto) {
        el.textContent = curto;
        return;
      }
      // O aviso de perigo do design system: diz o que houve, que o resto funciona e dá a saída.
      const aviso = `<div class="aviso aviso--perigo" role="alert" data-erro-bloco>${icone("octagon-alert", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Grave:</span> Não deu para mostrar «${esc(nome)}».</p><p class="aviso__texto">O resto da tela continua funcionando.</p><div class="aviso__acoes"><button type="button" class="botao" data-tentar>Tentar de novo</button></div></div></div>`;
      el.innerHTML = el.tagName === "TBODY" ? `<tr><td colspan="6">${aviso}</td></tr>` : aviso;
    }
  }
  // Tudo o que mais de um bloco precisa saber sobre o mês aberto.
  function contextoDoMes(k, extra = []) {
    const m = metasDoMes(k),
      f = S.meses[k],
      L = S.lanc.concat(extra).filter((x) => mesDe(x) === k);
    const t = f ? tot(f) : { e: 0, s: 0, l: 0 };
    const sum = (fn) => L.filter(fn).reduce((a, x) => a + n(x.valor), 0);
    const C = S.comp || { parcelas: [], fixos: [] };
    const contas = contasSemLancamento(k, C, L),
      somaDasContas = contas.reduce((a, x) => a + n(x.valor), 0);
    /* Contas da casa divididas: só a parte dela conta em Contas da casa; a parte da outra
       pessoa fica A receber. Vale para a conta ainda sem lançamento e para o pagamento que veio pelo extrato. */
    const d = divisao(),
      aReceber = d
        ? contasDoMes(k, C).map((x) => {
            const l = lancamentoDaConta(x, L);
            return {
              x,
              valor: parteDoOutro(x, d),
              emContasDaCasa: !l || l.cat === "Contas da casa",
            };
          })
        : [],
      somaDoOutro = aReceber.filter((r) => r.emContasDaCasa).reduce((a, r) => a + r.valor, 0);
    return {
      k,
      m,
      f,
      L,
      t,
      contas, // as contas da casa lidas dos arquivos que vencem no mês e ainda não têm lançamento
      aReceber, // a parte da outra pessoa em cada conta da casa do mês: [{x, valor, emContasDaCasa}]
      // gasto de uma categoria fora do Caju; as contas da casa sem lançamento contam em Contas da casa,
      // menos a parte de quem divide a casa
      fora: (c) =>
        sum((x) => x.cat === c && !isCaju(x.meio)) +
        (c === "Contas da casa" ? somaDasContas - somaDoOutro : 0),
      ob: f && f.obs ? String(f.obs) : "",
      C,
    };
  }
  /* As contas da casa (luz, gás, internet) lidas dos arquivos são comprovante: entram em Necessidades › Contas da
     casa no mês do vencimento. Quando o extrato traz o pagamento (um lançamento do mesmo valor,
     até 7 dias do vencimento, em Contas da casa, sem categoria ou com o nome da empresa), vale só o lançamento. */
  const contasDoMes = (k, C) =>
    (C.contas || []).filter((x) => x.vence && x.vence.slice(0, 7) === k);
  function lancamentoDaConta(x, L) {
    const dias = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
    return L.find(
      (l) =>
        !isCaju(l.meio) &&
        Math.abs(n(l.valor) - n(x.valor)) < 0.005 &&
        l.data &&
        dias(l.data, x.vence) <= 7 &&
        (l.cat === "Contas da casa" ||
          !l.cat ||
          semAcento(l.desc || "").includes(semAcento(x.empresa || "-"))),
    );
  }
  const contasSemLancamento = (k, C, L) =>
    contasDoMes(k, C).filter((x) => !lancamentoDaConta(x, L));
  /* Com quem as contas da casa (luz, gás e internet lidas dos arquivos) são divididas. O nome e as partes só
     existem no banco (config/divisao), nunca no código. minhaParte é a parte da Madu, em %. */
  function divisao() {
    const d = S.divisao,
      minha = d ? n(d.minhaParte) : 0;
    return d && String(d.pessoa || "").trim() && minha > 0 && minha < 100
      ? { pessoa: String(d.pessoa).trim(), minha }
      : null;
  }
  const parteDoOutro = (x, d) => Math.round(n(x.valor) * (100 - d.minha)) / 100;
  const porcento = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
  function ajustaAnos() {
    const ys = [
      ...new Set(
        Object.keys(S.meses)
          .filter((x) => x >= MIN)
          .map((x) => x.slice(0, 4))
          .concat(curKey.slice(0, 4)),
      ),
    ].sort();
    if (!ys.includes(String(S.year)))
      S.year = ys.includes(curKey.slice(0, 4)) ? curKey.slice(0, 4) : ys[ys.length - 1];
    S.years = ys;
  }
  /* ================= Tela Mês ================= */
  // Cada banco, com o campo da fatura, os campos da conta e o saldo no "Fechar o mês".
  // Santander fecha dia 29 e vence dia 5; Inter fecha dia 18 e vence dia 25; o BB ainda não tem os dias cadastrados.
  const BANCOS_DO_MES = [
    {
      id: "santander",
      nome: "Santander",
      fatura: "santander",
      conta: ["casa", "pix", "juros", "outros"],
      saldo: "saldoSantander",
      fecha: 29,
      vence: 5,
    },
    {
      id: "inter",
      nome: "Inter",
      fatura: "interCartao",
      conta: ["interConta"],
      junto: "inter",
      saldo: "saldoInter",
      fecha: 18,
      vence: 25,
    },
    {
      id: "bb",
      nome: "Banco do Brasil",
      fatura: "bbCartao",
      conta: ["bbConta"],
      junto: "bb",
      saldo: "saldoBB",
    },
  ];
  const NOME_DA_ENTRADA = {
    salario: "o salário",
    bolsa: "a bolsa",
    reembolso: "o reembolso",
    outras: "as outras entradas",
  };
  const pad2 = (x) => String(x).padStart(2, "0");
  const hojeISO = () => curKey + "-" + pad2(today.getDate());
  const emAndamento = (f) => !!(f && (f.previsto || f.aberto));
  /* O que ainda falta chegar no mês: o que a Madu marcou no Fechar o mês e, sozinho, cada banco sem nenhum número.
     Sem número, o painel não sabe quanto saiu do banco: ele falta, nunca vira zero. Zero digitado é comprovante. */
  const bancoSemNumero = (f, b) => ![b.fatura, ...b.conta, b.junto].some((c) => c && has(f, c));
  const citaOBanco = (item, b) =>
    semAcento(item).includes(semAcento(b.nome)) ||
    (b.id === "bb" && /\bbb\b/.test(semAcento(item)));
  const faltamDo = (f) => {
    if (!f) return [];
    const marcados = Array.isArray(f.faltam) ? f.faltam.filter(Boolean) : [];
    const semNumero = BANCOS_DO_MES.filter(
      (b) => bancoSemNumero(f, b) && !marcados.some((x) => citaOBanco(x, b)),
    ).map((b, i) => (i ? "do " : "") + b.nome);
    // "os números do Inter e do Banco do Brasil": um item só.
    return semNumero.length ? marcados.concat("os números do " + listar(semNumero)) : marcados;
  };
  // "Falta" ou "faltam": "os números do Inter" já é plural.
  const variosFaltam = (lista) => lista.length > 1 || lista.some((x) => /^os /.test(x));
  const numero = (rotulo, valor, nota = "") =>
    `<div class="numeros__item"><dt class="numeros__rotulo">${rotulo}</dt><dd class="numeros__valor">${valor}</dd>${nota ? `<dd class="numeros__nota">${esc(nota)}</dd>` : ""}</div>`;
  const valorEm = (x, classe = "") => `<span class="valor${classe}">${esc(brl(x))}</span>`;

  /* O valor de uma entrada do mês. Salário e bolsa sem extrato usam a renda base, sempre como previsão. */
  const valorDaEntrada = (f, id) =>
    has(f, id)
      ? { v: f[id], prev: false }
      : (id === "salario" || id === "bolsa") && RF[id] > 0
        ? { v: RF[id], prev: true }
        : null;

  /* Quanto entrou em cada banco, pelo banco que a Madu escolheu para cada entrada no "Fechar o mês". */
  function entradasPorBanco(f) {
    const por = {},
      sem = [];
    for (const id of CAMPOS_DE_ENTRADA) {
      const e = valorDaEntrada(f, id);
      if (!e || !e.v) continue;
      const b = (f.bancos || {})[id];
      if (!BANCOS_DO_MES.some((x) => x.id === b)) {
        sem.push({ id, ...e });
        continue;
      }
      por[b] = por[b] || { v: 0, prev: false };
      por[b].v += e.v;
      por[b].prev = por[b].prev || e.prev;
    }
    return { por, sem };
  }

  /* O que foi guardado na reserva no mês: o campo "Guardado no mês" do extrato. Antes dele existir, vinha dos
   lançamentos da antiga categoria "Reserva/Investimento". Sem nenhum dos dois, não dá para saber (null). */
  function guardadoNoMes({ f, L }) {
    if (has(f, "aplicado")) return f.aplicado;
    const antigos = L.filter((x) => x.cat === "Reserva/Investimento");
    return antigos.length ? antigos.reduce((a, x) => a + n(x.valor), 0) : null;
  }

  /* O topo: o mês escolhido e a situação dele num selo. */
  function mesTopo({ k, f }) {
    const andamento = emAndamento(f);
    const selo = !f
      ? `<span class="selo selo--sem-dados">Sem números</span>`
      : andamento && k === curKey
        ? `<span class="tela__periodo"><span class="mes__sep" aria-hidden="true">· </span>${ateHoje()}</span><span class="selo selo--info">${icone("info")}Em aberto</span>`
        : andamento
          ? `<span class="selo selo--info">${icone("info")}Em aberto</span>`
          : `<span class="selo selo--sucesso">${icone("circle-check")}Fechado</span>`;
    $("mstat").innerHTML = selo;
  }

  /* O topo do Mês: um destaque por tela. O Resultado usa tipo-destaque; Entrou e Saiu, tipo-numero. */
  const valorDestaque = (v, classe = "") =>
    `<p class="destaque__valor valor${classe}">${esc(brl(v))}</p>`;
  const destaquesDoMes = (rotulo, resultado, entrou, saiu) =>
    `<div class="mes__destaques"><div class="destaque mes__resultado"><p class="destaque__rotulo">${esc(rotulo)}</p>${resultado}</div>` +
    `<div class="destaque destaque--secundario"><p class="destaque__rotulo">Entrou</p>${entrou}</div>` +
    `<div class="destaque destaque--secundario"><p class="destaque__rotulo">Saiu</p>${saiu}</div></div>`;

  /* "Como está o mês": a frase da Pepita, o que entrou, o que saiu, o resultado e os avisos do mês. */
  function mesComo(c) {
    const { k, f, t } = c,
      mes = nomeDoMes(k);
    $("mes-como-t").textContent = "Como está " + mes;
    if (!f) {
      $("mcomo").innerHTML =
        fala(
          "neutra",
          k > curKey
            ? `${cap(mes)} ainda não começou. Os números aparecem quando você preencher o mês.`
            : `Ainda não há números de ${mes}. Quando você preencher o mês, eu conto como ele está.`,
        ) +
        destaquesDoMes(
          "Resultado",
          semExtrato(" destaque__valor"),
          semExtrato(" destaque__valor"),
          semExtrato(" destaque__valor"),
        );
      return;
    }
    const andamento = emAndamento(f),
      faltam = faltamDo(f),
      passou = combinadosDoMes(c).find((x) => x.nivel === "perigo"),
      nome = (x) => x.nome.replace(/^Cartão /, "o cartão ");
    const base = andamento
      ? `${cap(mes)} está ${t.l < 0 ? "no vermelho" : "no azul"} até agora`
      : t.l < 0
        ? `${cap(mes)} fechou ${brl(-t.l)} no vermelho`
        : `${cap(mes)} fechou no azul`;
    const [expressao, frase] =
      t.l < 0
        ? ["triste", base + "."]
        : faltam.length
          ? [
              "surpresa",
              `${base}, mas ainda ${variosFaltam(faltam) ? "faltam" : "falta"} ${listar(faltam)}.`,
            ]
          : passou
            ? ["surpresa", `${base}, mas ${nome(passou)} passou do combinado.`]
            : ["feliz", base + "."];
    const previsto = t.ep > 0 || andamento;
    const porque = [];
    if (!has(f, "salario") && RF.salario) porque.push(`o salário de ${mes} ainda não tem extrato`);
    if (!has(f, "bolsa") && RF.bolsa) porque.push(`a bolsa de ${mes} ainda não tem extrato`);
    if (andamento) porque.push("o mês ainda está em andamento");
    $("mcomo").innerHTML =
      fala(expressao, frase) +
      // O que falta já está na frase da Pepita: o número do Saiu fica sem legenda (pedido da Madu).
      destaquesDoMes(
        andamento ? "Resultado do mês até hoje" : t.l < 0 ? "Faltou" : "Sobrou",
        valorDestaque(
          andamento ? t.l : Math.abs(t.l),
          (previsto ? " valor--previsto" : "") + (t.l < 0 ? " valor--negativo" : ""),
        ),
        valorDestaque(t.e, t.ep > 0 ? " valor--previsto" : ""),
        valorDestaque(t.s),
      ) +
      (previsto && porque.length
        ? `<p class="nota-previsto">Previsto: ${esc(listar(porque))}.</p>`
        : "");
  }

  /* Os avisos do mês, do mesmo jeito que nas Pendências do Início: o grave inteiro, o resto em "Mais N avisos". */
  function listaDeAvisos(todos, hoje) {
    const A = todos.filter((a) => !dispensado(a)),
      fora = todos.filter(dispensado);
    const aVista = A.filter((a) => a.lv === "hi").length
        ? A.filter((a) => a.lv === "hi")
        : A.slice(0, 1),
      resto = A.filter((a) => !aVista.includes(a));
    const selos = ["hi", "md", "in", "ok"]
      .map((lv) => [lv, resto.filter((a) => a.lv === lv).length])
      .filter(([, q]) => q)
      .map(([lv, q]) => {
        const [classe, palavra, ic] = NIVEL[lv];
        return `<span class="selo selo--${classe}">${icone(ic)}${q} ${palavra.toLowerCase()}</span>`;
      })
      .join("");
    const aviso = (a) => avisoDS(a, hoje);
    return (
      `<div class="avisos">${aVista.map(aviso).join("")}` +
      (resto.length
        ? `<details class="avisos-mais" data-avisos="mais"><summary class="avisos-mais__resumo">${resto.length === 1 ? "Mais 1 aviso" : `Mais ${resto.length} avisos`} ${selos}</summary><div class="avisos-mais__lista">${resto.map(aviso).join("")}</div></details>`
        : "") +
      (fora.length
        ? `<details class="avisos-mais" data-avisos="dispensados"><summary class="avisos-mais__resumo">${fora.length === 1 ? "1 aviso dispensado" : `${fora.length} avisos dispensados`}</summary><div class="avisos-mais__lista">${fora.map((a) => avisoDS(a, hoje, true)).join("")}</div></details>`
        : "") +
      `</div>`
    );
  }
  /* "A receber": a parte de quem divide a casa em cada conta da casa do mês, com "Recebi".
     O resultado do mês continua vindo do extrato: o débito inteiro sai, e o que a pessoa devolve entra como
     Reembolso das contas da casa. Sem conta da casa no mês, o cartão some. */
  function mesAReceber(c) {
    const { k, f, C } = c,
      mes = nomeDoMes(k),
      contas = contasDoMes(k, C),
      d = divisao();
    $("receber").hidden = !contas.length;
    if (!contas.length) {
      $("mreceber").innerHTML = "";
      return;
    }
    if (!d || S.editandoDivisao) {
      const atual = S.divisao || {};
      const erro = S.erroDivisao || {};
      const campo = (id, rotulo, valor, ajuda, extra = "") =>
        `<div class="campo"><label class="campo__rotulo" for="${id}">${rotulo}</label><input class="controle" id="${id}" value="${esc(valor)}"${extra}${erro[id] ? ` aria-invalid="true" aria-describedby="${id}-erro"` : ajuda ? ` aria-describedby="${id}-ajuda"` : ""}>${erro[id] ? `<p class="campo__erro" id="${id}-erro">${icone("circle-alert")}${esc(erro[id])}</p>` : ajuda ? `<p class="campo__ajuda" id="${id}-ajuda">${esc(ajuda)}</p>` : ""}</div>`;
      $("mreceber").innerHTML =
        `<form class="mes__divisao" id="divisao-form" novalidate><p class="mes__texto">Luz, gás e internet lidas dos arquivos podem ser divididas com quem mora com você. A sua parte entra em Contas da casa; a outra fica a receber.</p>` +
        campo("dv-pessoa", "Com quem você divide", atual.pessoa || "", "", ' autocomplete="off"') +
        campo(
          "dv-minha",
          "A sua parte (%)",
          atual.minhaParte ? String(atual.minhaParte).replace(".", ",") : "",
          "A outra pessoa fica com o resto.",
          ' inputmode="decimal" autocomplete="off"',
        ) +
        `<div class="mes__acoes"><button type="submit" class="botao">Salvar a divisão</button>${d ? '<button type="button" class="botao botao--secundario" data-divisao-cancelar>Cancelar</button>' : ""}</div></form>`;
      return;
    }
    const linhas = contas
      .map((x) => {
        const valor = parteDoOutro(x, d);
        const acao = x.recebido
          ? `<span class="selo selo--sucesso">${icone("circle-check")}Recebido</span><button type="button" class="link-botao" data-receber="${esc(x.chave)}" data-receber-volta>Desmarcar</button>`
          : `<button type="button" class="botao botao--secundario" data-receber="${esc(x.chave)}">Recebi</button>`;
        return `<li class="mes__receber-item"><span><span class="mes__receber-nome">${esc(`${x.item} (${x.empresa})`)}</span><span class="mes__receber-meta">vence ${esc(diaEMes(x.vence))} · ${esc(brl(n(x.valor)))} no total</span></span><span class="valor">${esc(brl(valor))}</span><span class="mes__receber-acao">${acao}</span></li>`;
      })
      .join("");
    const falta = contas.filter((x) => !x.recebido).reduce((a, x) => a + parteDoOutro(x, d), 0);
    const reembolso = f ? n(f.reembolso) : 0;
    const dica =
      falta > 0 && reembolso > 0
        ? `<div class="aviso aviso--info">${icone("info", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Para saber:</span> entrou ${esc(brl(reembolso))} de reembolso das contas da casa em ${esc(mes)}</p><p class="aviso__texto">Se foi de ${esc(d.pessoa)}, marque as contas como recebidas.</p></div></div>`
        : "";
    $("mreceber").innerHTML =
      `<p class="mes__texto">${esc(d.pessoa)} fica com ${porcento(100 - d.minha)} de cada conta da casa; a sua parte (${porcento(d.minha)}) está em Contas da casa. <button type="button" class="link-botao" data-divisao-mudar>${icone("pencil")}Mudar a divisão</button></p>` +
      `<ul class="mes__receber">${linhas}</ul>` +
      `<p class="mes__receber-total">${falta > 0 ? `Falta receber <b class="valor">${esc(brl(falta))}</b>` : "Tudo recebido."}</p>` +
      dica;
  }
  /* Extratos e faturas: uma linha por banco, com o que entrou e saiu da conta, a fatura do mês e o saldo. */
  function mesExtratos(c) {
    const { k, f } = c;
    const andamento = emAndamento(f);
    $("mfatura-col").textContent = "Fatura de " + nomeDoMes(k);
    $("msaldo-col").textContent = andamento ? "Saldo hoje" : "Saldo no fim";
    if (!f) {
      $("mbancos").innerHTML = BANCOS_DO_MES.map(
        (b) =>
          `<tr id="bancos-${b.id}"><td data-rotulo="Banco"><span class="tabela__banco banco--${b.id}"><span class="marca-banco" aria-hidden="true"></span>${esc(b.nome)}</span></td>${["Entrou na conta", "Saiu da conta", "Fatura de " + nomeDoMes(k), "Saldo"].map((r) => `<td class="tabela__num" data-rotulo="${esc(r)}">${semExtrato()}</td>`).join("")}</tr>`,
      ).join("");
      $("mentradas").innerHTML = "";
      return;
    }
    const { por, sem } = entradasPorBanco(f);
    const celula = (conteudo, meta = "") =>
      meta
        ? `<span class="mes__celula">${conteudo}<span class="mes__meta">${meta}</span></span>`
        : conteudo;
    const linhas = BANCOS_DO_MES.map((b) => {
      const entrou = por[b.id]
        ? valorEm(por[b.id].v, por[b.id].prev ? " valor--previsto" : "")
        : sem.length
          ? semExtrato()
          : valorEm(0);
      const juntos =
        b.junto && has(f, b.junto) && !has(f, b.fatura) && !b.conta.some((x) => has(f, x));
      const saiu = b.conta.some((x) => has(f, x))
        ? valorEm(b.conta.reduce((a, x) => a + n(f[x]), 0))
        : juntos
          ? `<span class="mes__meta">junto com a fatura</span>`
          : semExtrato();
      let fatura;
      if (has(f, b.fatura) || juntos) {
        const v = juntos ? f[b.junto] : f[b.fatura];
        const partes = [];
        if (juntos) partes.push("conta e cartão juntos");
        else if (b.vence) {
          const vencimento = k + "-" + pad2(b.vence);
          partes.push((vencimento < hojeISO() ? "venceu dia " : "vence dia ") + b.vence);
          const fechamento = (b.fecha >= b.vence ? addM(k, -1) : k) + "-" + pad2(b.fecha);
          partes.push(
            fechamento < hojeISO() && !f.aberto
              ? `<span class="selo selo--sucesso">Fechada</span>`
              : `<span class="selo selo--info">Em aberto</span>`,
          );
        }
        fatura = celula(valorEm(v), partes.join(" · "));
      } else fatura = celula(semExtrato());
      const saldo = has(f, b.saldo)
        ? valorEm(f[b.saldo], f[b.saldo] < 0 ? " valor--negativo" : "")
        : semExtrato();
      return `<tr id="bancos-${b.id}"><td data-rotulo="Banco"><span class="tabela__banco banco--${b.id}"><span class="marca-banco" aria-hidden="true"></span>${esc(b.nome)}</span></td><td class="tabela__num" data-rotulo="Entrou na conta">${entrou}</td><td class="tabela__num" data-rotulo="Saiu da conta">${saiu}</td><td class="tabela__num" data-rotulo="Fatura de ${esc(nomeDoMes(k))}">${fatura}</td><td class="tabela__num" data-rotulo="${andamento ? "Saldo hoje" : "Saldo no fim"}">${saldo}</td></tr>`;
    });
    $("mbancos").innerHTML = linhas.join("");
    $("mentradas").innerHTML = sem.length
      ? `<p class="mes__texto">Sem banco escolhido: ${esc(listar(sem.map((e) => `${NOME_DA_ENTRADA[e.id]} (${brl(e.v)}${e.prev ? ", previsto" : ""})`)))}.</p>${irPara("Escolher o banco", "#fechar", false)}`
      : "";
  }

  /* Fechar o mês: só dá quando o mês acabou e não falta nenhum extrato. Travado, diz o que falta. */
  function mesFechar(c) {
    const { k, f } = c,
      mes = nomeDoMes(k);
    let titulo, texto, acao;
    if (!f) {
      titulo = "Fechar " + mes;
      texto = `Ainda não há números de ${mes}. Preencha os extratos e as faturas.`;
      acao = `<a class="botao botao--secundario" href="#fechar" data-go="#fechar">Preencher o mês</a>`;
    } else if (!emAndamento(f)) {
      titulo = cap(mes) + " está fechado";
      texto = "Os números foram conferidos com os extratos e as faturas.";
      acao = `<a class="botao botao--secundario" href="#fechar" data-go="#fechar">Corrigir valores</a>`;
    } else {
      const falta = [];
      if (k >= curKey) falta.push("o mês acabar");
      const faltam = faltamDo(f);
      if (faltam.length) falta.push(`chegar${variosFaltam(faltam) ? "em" : ""} ${listar(faltam)}`);
      if (f.aberto) falta.push("a fatura fechar");
      titulo = "Fechar " + mes;
      texto = falta.length
        ? `Dá para fechar quando ${listar(falta)}.`
        : `${cap(mes)} acabou e não falta nenhum extrato. Feche para marcar os números como conferidos.`;
      acao = falta.length
        ? `<button type="button" class="botao botao--secundario" disabled aria-describedby="mfechar-texto">${icone("lock")}<span>Fechar o mês</span></button>`
        : `<button type="button" class="botao" id="mfechar">${icone("circle-check")}<span>Fechar o mês</span></button>`;
    }
    $("mfechar-caixa").innerHTML =
      `<div><p class="mes__fechar-titulo">${esc(titulo)}</p><p class="mes__fechar-texto" id="mfechar-texto">${esc(texto)}</p><p class="msg" id="mfmsg" role="status"></p></div>${acao}`;
  }

  /* Para onde foi: os grupos do 50/30/20 com as categorias de cada um. Só o que saiu dos bancos (o Caju fica fora). */
  function mesGrupos(c) {
    const { k, m, f, L, t, fora } = c,
      mes = nomeDoMes(k);
    const grupo = (g) => {
      const cats = CATS.filter((x) => x[1] === g).map((x) => x[0]);
      const itens = cats.map((x) => [x, fora(x)]).filter(([, v]) => v > 0);
      const gasto = itens.reduce((a, [, v]) => a + v, 0),
        de = m.grupos[g];
      return { g, itens, gasto, de };
    };
    const linha = ({ g, itens, gasto, de }, corpo, vazio) => {
      const pct = de > 0 ? Math.round((gasto / de) * 100) : 0;
      const nivel = !itens.length
        ? "sem-dados"
        : g === "Futuro"
          ? ""
          : pct >= 100
            ? "perigo"
            : pct >= 80
              ? "aviso"
              : "";
      // O Futuro não "passa": guardar mais que o limite é bom, então a barra só enche.
      const passou = g !== "Futuro" && passouDoCombinado(gasto, de);
      const trilho = `<span class="medidor${nivel ? " medidor--" + nivel : ""}${passou ? " medidor--passou" : ""}"><span class="medidor__trilho" role="meter" aria-label="${esc(g)}: ${itens.length ? pct + "% do limite" : vazio}${passou ? ", passou " + esc(brl(emCentavos(gasto) - emCentavos(de))) : ""}" aria-valuemin="0" aria-valuemax="${de}" aria-valuenow="${gasto}"><span class="medidor__barra" style="${passou ? estiloDaBarra(gasto, de, pct) : `--pct:${Math.min(pct, 100)}%`}"></span></span></span>`;
      const resumo = itens.length
        ? `<b class="valor">${esc(brl(gasto))}</b>${de > 0 ? `<span class="mes__sep"> · </span><span class="mes__partes">de ${esc(brl(de))}</span>` : ""}`
        : `<span class="mes__vazio">${esc(vazio)}</span>${de > 0 ? `<span class="mes__sep"> · </span><span class="mes__partes">de ${esc(brl(de))}</span>` : ""}`;
      const chave = "grupo:" + g;
      const mudar = editando(chave)
        ? formDoCombinado(c, chave, de)
        : `<button type="button" class="link-botao" data-editar="${esc(chave)}" aria-expanded="false">${icone("pencil")}Mudar o limite de ${esc(g)}</button>`;
      return `<details class="linha-detalhe"${editando(chave) ? " open" : ""}><summary><span class="linha-detalhe__titulo">${esc(g)}</span>${trilho}<span class="linha-detalhe__resumo">${resumo}</span></summary><div class="linha-detalhe__corpo">${corpo}${mudar}</div></details>`;
    };
    const lista = (itens) =>
      `<ul class="mes__cats">${itens.map(([x, v]) => `<li class="mes__cat"><span>${esc(x)}</span><span class="valor">${esc(brl(v))}</span></li>`).join("")}</ul>`;
    const nec = grupo("Necessidades"),
      des = grupo("Desejos");
    const guardado = n(guardadoNoMes(c));
    const fut = {
      g: "Futuro",
      itens: guardado > 0 ? [["Guardado na reserva", guardado]] : [],
      gasto: guardado,
      de: m.grupos.Futuro,
    };
    const semLanc = `Nada lançado em ${mes}.`;
    let html =
      linha(
        nec,
        nec.itens.length ? rosca(nec.itens) : `<p class="mes__texto">${esc(semLanc)}</p>`,
        "sem lançamentos",
      ) +
      linha(
        des,
        // Cada grupo com a sua cor: Necessidades em lilás, Desejos em petróleo.
        des.itens.length
          ? rosca(des.itens, "petroleo")
          : `<p class="mes__texto">${esc(semLanc)}</p>`,
        "sem lançamentos",
      ) +
      linha(
        fut,
        fut.itens.length
          ? lista(fut.itens)
          : `<p class="mes__texto">Nada guardado na reserva em ${esc(mes)}.</p>`,
        "nada guardado ainda",
      );
    /* Duas coisas que ainda não dizem para onde foi o dinheiro, cada uma com o seu nome:
       os lançamentos sem categoria, que abrem com o seletor para escolher ali mesmo, e o que saiu do extrato e da
       fatura e ainda não virou lançamento, que pede o arquivo do banco ou o Registrar gasto. */
    const explicado =
      L.filter((x) => !isCaju(x.meio) && CATS.some((y) => y[0] === x.cat)).reduce(
        (a, x) => a + n(x.valor),
        0,
      ) + c.contas.reduce((a, x) => a + n(x.valor), 0);
    const semCategoria = semCategoriaDe(L).sort((a, b) =>
      a.data < b.data ? 1 : a.data > b.data ? -1 : 0,
    );
    const somaSemCategoria = semCategoria.reduce((a, x) => a + n(x.valor), 0);
    if (semCategoria.length)
      html += `<details class="linha-detalhe mes__semcat-lista" data-semcat${S.semCatAberto ? " open" : ""}><summary><span class="linha-detalhe__titulo"><span class="selo selo--aviso">${icone("triangle-alert")}Sem categoria</span></span><span></span><span class="linha-detalhe__resumo"><b class="valor">${esc(brl(somaSemCategoria))}</b><span class="mes__sep"> · </span><span class="mes__partes">${esc(plural(semCategoria.length, "lançamento", "lançamentos"))}</span></span></summary><div class="linha-detalhe__corpo"><p class="mes__texto">Escolha a categoria de cada um para saber para onde foi o dinheiro.</p><ul class="lancamentos">${semCategoria.map((x) => itemDeLancamento(x, { seloSemCategoria: false })).join("")}</ul></div></details>`;
    const semLancamento = f ? t.s - explicado - somaSemCategoria : 0;
    if (f && semLancamento > 0.005)
      html += `<div class="mes__semcat"><span class="selo selo--aviso">${icone("triangle-alert")}Sem lançamento</span><span class="valor">${esc(brl(semLancamento))}</span><span class="mes__texto">saíram dos bancos e ainda não viraram lançamento.</span><span class="mes__semcat-acoes"><button type="button" class="link-botao" data-arquivos aria-expanded="false" aria-controls="arquivos">Atualizar dados ${icone("arrow-right")}</button>${irPara("Registrar gasto", "#addf", false)}</span></div>`;
    // A mensagem de "agora é tal categoria", com o Desfazer, fica fora da lista: ela some quando acaba.
    $("grplist").innerHTML =
      `<div class="linhas">${html}</div><p class="msg" id="mscmsg" role="status"></p>`;
  }

  /* Combinados: o teto de cada cartão, os de categoria e de grupo e o quanto guardar. Os vales do Caju não
     entram: são limites fixos que a empresa põe; o saldo de cada vale fica no bloco Caju. */
  // O nome de um combinado a partir da chave guardada no banco ("cartao:Inter", "categoria:Vestimenta"...).
  const nomeDoCombinado = (chave) => {
    const [tipo, alvo] = [chave.slice(0, chave.indexOf(":")), chave.slice(chave.indexOf(":") + 1)];
    if (chave === "guardar") return "Guardar na reserva";
    if (tipo === "cartao") return "Cartão " + alvo;
    return alvo;
  };
  const proximoMes = (k) => {
    const p = addM(k, 1);
    return `${nomeDoMes(p)} de ${p.slice(0, 4)}`;
  };
  /* O formulário que abre no lápis (mudar ou tirar um combinado) e no "Novo combinado". Só um fica aberto
   de cada vez (S.editando). O valor novo vale do mês seguinte ao da tela; o mês da tela não muda. */
  function formDoCombinado(c, chave, atual) {
    const novo = chave === "novo",
      mes = nomeDoMes(c.k),
      quando = `vale a partir de ${proximoMes(c.k)}; ${mes} não muda.`;
    const opcoes = novo ? opcoesDoNovoCombinado(c) : "";
    const erro = S.editando.erro || "";
    return (
      `<form class="mes__comb-form" data-form-combinado="${esc(chave)}" novalidate>` +
      (novo
        ? `<div class="campo"><label class="campo__rotulo" for="cb-alvo">Para o quê</label><span class="controle-selecao"><select class="controle" id="cb-alvo">${opcoes}</select></span></div>`
        : "") +
      `<div class="campo"><label class="campo__rotulo" for="cb-valor">${novo ? "Quanto por mês" : `Novo ${chave.startsWith("grupo:") ? "limite" : "combinado"} para ${esc(nomeDoMes(addM(c.k, 1)))}`}</label><span class="controle-prefixo"><span class="controle-prefixo__sinal" aria-hidden="true">R$</span><input type="text" inputmode="decimal" class="controle" id="cb-valor" value="${esc(S.editando.valor || "")}" aria-describedby="cb-ajuda${erro ? " cb-erro" : ""}"${erro ? ' aria-invalid="true"' : ""}></span>` +
      `<p class="campo__ajuda" id="cb-ajuda">${esc(novo ? cap(quando) : `Hoje é ${brl(atual)}. O valor novo ${quando}`)}</p>` +
      (erro ? `<p class="campo__erro" id="cb-erro">${icone("circle-alert")}${esc(erro)}</p>` : "") +
      `</div><div class="mes__acoes"><button type="submit" class="botao">${novo ? "Criar combinado" : "Salvar"}</button><button type="button" class="botao botao--secundario" data-cancelar-combinado>Cancelar</button>` +
      (novo || chave.startsWith("grupo:") // os grupos do 50/30/20 sempre existem: só muda o valor
        ? ""
        : `<button type="button" class="botao botao--coral" data-tirar-combinado>${icone("trash-2")}Tirar este combinado</button>`) +
      `</div></form>`
    );
  }
  // No "Novo combinado", só aparece o que ainda não tem combinado no mês.
  function opcoesDoNovoCombinado({ k, m }) {
    const grupo = (rotulo, itens) =>
      itens.length
        ? `<optgroup label="${esc(rotulo)}">${itens.map((ch) => `<option value="${esc(ch)}"${S.editando.alvo === ch ? " selected" : ""}>${esc(nomeDoCombinado(ch))}</option>`).join("")}</optgroup>`
        : "";
    return (
      grupo(
        "Categorias",
        CATS.map((x) => x[0])
          .filter((x) => !(m.categorias[x] > 0))
          .map((x) => "categoria:" + x),
      ) +
      grupo(
        "Cartões",
        [
          ["Santander", m.tetoSantander],
          ["Inter", m.tetoInter],
        ]
          .filter(([, v]) => !(v > 0))
          .map(([b]) => "cartao:" + b),
      ) +
      grupo("Reserva", aporteDoMes(m, k) > 0 || objetivos().length ? [] : ["guardar"])
    );
  }
  const lapis = (chave) => {
    const aberto = !!(S.editando && S.editando.chave === chave);
    return `<button type="button" class="botao botao--discreto botao--icone" data-editar="${esc(chave)}" aria-label="Mudar o combinado de ${esc(nomeDoCombinado(chave))}" title="Mudar" aria-expanded="${aberto}">${icone("pencil")}</button>`;
  };
  const editando = (chave) => S.editando && S.editando.chave === chave;

  /* Os combinados de cartão e de categoria de um mês: [chave, gasto (null = sem dados), combinado, texto sem dados].
   Usados pela tela Mês e pela Revisão. */
  function itensDosCombinados(c) {
    const { m, f, L, fora } = c;
    const itens = [];
    const fatura = (campos) => {
      for (const x of campos) if (f && has(f, x)) return f[x];
      return null;
    };
    if (m.tetoSantander > 0)
      itens.push(["cartao:Santander", fatura(["santander"]), m.tetoSantander, "sem extrato"]);
    if (m.tetoInter > 0)
      itens.push(["cartao:Inter", fatura(["interCartao", "inter"]), m.tetoInter, "sem extrato"]);
    for (const [cat, de] of Object.entries(m.categorias)) {
      const tem = L.some((x) => !isCaju(x.meio) && x.cat === cat);
      itens.push(["categoria:" + cat, tem ? fora(cat) : null, de, "sem lançamentos"]);
    }
    return itens;
  }
  function mesCombinados(c) {
    const { k, m } = c;
    const itens = itensDosCombinados(c);
    const ap = aporteDoMes(m, k);
    if (ap > 0) itens.push(["guardar", guardadoNoMes(c), ap, "sem extrato", true]);
    const umMedidor = ([chave, gasto, de, vazio, guardar]) => {
      const nome = nomeDoCombinado(chave);
      if (gasto === null) return medidorVazio(nome, de, vazio);
      const pct = Math.round((gasto / de) * 100);
      if (guardar) {
        const feito = gasto >= de;
        return `<div class="medidor"><div class="medidor__topo"><span class="medidor__nome">${esc(nome)}</span><span class="medidor__valor"><span class="valor">${esc(brl(gasto))}</span> <span class="medidor__de">de <span class="valor">${esc(brl(de))}</span></span></span></div><div class="medidor__trilho" role="meter" aria-label="${esc(nome)}: ${pct}% do combinado" aria-valuemin="0" aria-valuemax="${de}" aria-valuenow="${gasto}"><span class="medidor__barra" style="--pct:${Math.min(pct, 100)}%"></span></div><div class="medidor__pe"><span>${feito ? "Guardado" : "Faltam " + esc(brl(emCentavos(de) - emCentavos(gasto)))}</span>${feito ? `<span class="selo selo--sucesso">${icone("circle-check")}Feito</span>` : ""}</div></div>`;
      }
      return medidor({
        nome,
        gasto,
        de,
        pct,
        nivel: pct >= 100 ? "perigo" : pct >= 80 ? "aviso" : "",
      });
    };
    const lista = itens.length
      ? `<div class="mes__combs">${itens
          .map(
            (it) =>
              `<div class="mes__comb">${umMedidor(it)}${it[0] === "guardar" && objetivos().length ? `<a class="botao botao--discreto botao--icone" href="#/reserva" aria-label="Mudar na Reserva: o plano é a soma dos objetivos" title="Mudar na Reserva">${icone("pencil")}</a>` : lapis(it[0])}</div>` +
              (editando(it[0]) ? formDoCombinado(c, it[0], it[2]) : ""),
          )
          .join("")}</div>`
      : semDados(
          "Nenhum combinado ainda",
          "Use Novo combinado para combinar quanto gastar (ou guardar) por mês.",
        );
    $("metlist").innerHTML =
      lista +
      (editando("novo")
        ? formDoCombinado(c, "novo", 0)
        : `<button type="button" class="botao botao--secundario mes__novo" data-editar="novo" aria-expanded="false">${icone("plus")}Novo combinado</button>`);
    $("mpend").hidden = !!m.aceitas;
  }

  /* Lançamentos do mês, do mais novo para o mais antigo. Os 5 primeiros à vista, o resto ao abrir. */
  const BANCO_DO_MEIO = {
    "Cartão Santander": ["santander", "Santander, cartão"],
    "Cartão Inter": ["inter", "Inter, cartão"],
    "Cartão BB": ["bb", "Banco do Brasil, cartão"],
    "Conta Santander": ["santander", "Santander, conta"],
    "Conta Inter": ["inter", "Inter, conta"],
    "Conta BB": ["bb", "Banco do Brasil, conta"],
  };
  const nomeDoMeio = (meio) =>
    meio === "Caju"
      ? "Caju, vale não informado"
      : BANCO_DO_MEIO[meio]
        ? BANCO_DO_MEIO[meio][1]
        : meio || "";
  // A bolinha do banco de um lançamento: cheia no cartão, listrada na conta, lilás no Caju.
  const marcaDoMeio = (meio) =>
    isCaju(meio)
      ? `<span class="marca-banco banco--caju" aria-hidden="true"></span>`
      : BANCO_DO_MEIO[meio]
        ? `<span class="marca-banco banco--${BANCO_DO_MEIO[meio][0]}${/^Conta /.test(meio) ? " marca-banco--conta" : ""}" aria-hidden="true"></span>`
        : `<span class="marca-banco" aria-hidden="true"></span>`;
  // Escolher a categoria de um lançamento, com as categorias por grupo. O atributo diz qual tela gravou.
  const seletorDeCategoria = (atributo, x, id = "") =>
    `<select class="controle"${id ? ` id="${esc(id)}"` : ""} ${atributo}="${esc(x.id)}" aria-label="Escolher a categoria de ${esc(x.desc)}"><option value="">Escolher categoria</option>${[
      "Necessidades",
      "Desejos",
    ]
      .map(
        (g) =>
          `<optgroup label="${g}">${CATS.filter((c) => c[1] === g)
            .map((c) => `<option${c[0] === x.cat ? " selected" : ""}>${esc(c[0])}</option>`)
            .join("")}</optgroup>`,
      )
      .join("")}</select>`;
  /* Um lançamento na lista: a bolinha do banco, a descrição, a data e o meio, o valor e a categoria. Sem
     categoria, o seletor deixa escolher ali mesmo. Usado pela lista do Mês e pelo "Sem categoria" do Para onde foi
     (que já diz no título que é sem categoria: lá o selo não se repete). */
  function itemDeLancamento(x, { seloSemCategoria = true } = {}) {
    const d = String(x.data || ""),
      dia = d ? `${+d.slice(8, 10)} ${nomeDoMes(d.slice(0, 7)).slice(0, 3)}` : "";
    const marca = marcaDoMeio(x.meio);
    const categoria = x.cat
      ? `<span class="categoria">${icone("tag")}${esc(x.cat)}</span>`
      : `${seloSemCategoria ? `<span class="selo selo--aviso">${icone("triangle-alert")}Sem categoria</span>` : ""}<span class="controle-selecao mes__escolher">${seletorDeCategoria("data-cat-de", x)}</span>`;
    return `<li class="lancamento">${marca}<span class="lancamento__texto"><span class="lancamento__descricao">${esc(x.desc)}</span><span class="lancamento__meta">${esc([dia, nomeDoMeio(x.meio), Array.isArray(x.parcela) ? `parcela ${x.parcela[0]} de ${x.parcela[1]}` : "", n(x.valor) < 0 ? "estorno" : ""].filter(Boolean).join(" · "))}</span></span><span class="lancamento__valor valor">${esc(brl(-n(x.valor)))}</span><span class="lancamento__categoria">${categoria}</span><span class="lancamento__acoes"><button type="button" class="botao botao--discreto botao--icone" data-editar-lanc="${esc(x.id)}" aria-label="Editar lançamento ${esc(x.desc)}" title="Editar">${icone("pencil")}</button><button type="button" class="botao botao--discreto botao--icone" data-del="${esc(x.id)}" aria-label="Apagar lançamento ${esc(x.desc)}" title="Apagar">${icone("trash-2")}</button></span></li>`;
  }
  function mesListaDeLancamentos({ k, L }) {
    const mes = nomeDoMes(k);
    if (!L.length) {
      $("mlanc").innerHTML = semDados(
        "Nenhum lançamento em " + mes,
        "Use Registrar gasto para explicar para onde foi o dinheiro.",
      );
      return;
    }
    const ordem = L.slice().sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
    const item = (x) => itemDeLancamento(x);
    const aVista = ordem.slice(0, 5),
      resto = ordem.slice(5);
    // Os outros lançamentos só entram na tela quando o "Ver os outros" abre (com 90, a página fica leve).
    // Eles continuam nos totais e nos combinados, que vêm de todos os lançamentos do mês.
    const aberto = S.lancAberto === k;
    restoDosLancamentos = () => resto.map(item).join("");
    $("mlanc").innerHTML =
      `<ul class="lancamentos">${aVista.map(item).join("")}</ul>` +
      (resto.length
        ? `<details class="mes__mais" data-lanc-mais${aberto ? " open" : ""}><summary class="link-botao">Ver ${resto.length === 1 ? "o outro lançamento" : `os outros ${resto.length} lançamentos`}</summary><ul class="lancamentos">${aberto ? restoDosLancamentos() : ""}</ul></details>`
        : "");
  }
  let restoDosLancamentos = () => "";
  $("mlanc").addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (!d.matches || !d.matches("[data-lanc-mais]")) return;
      S.lancAberto = d.open ? S.cur : null;
      const ul = d.querySelector(".lancamentos");
      if (d.open && !ul.children.length) ul.innerHTML = restoDosLancamentos();
    },
    true,
  );

  /* Caju: o saldo de cada vale (copiado do app do Caju no "Fechar o mês") e quanto saiu de cada um no mês. */
  function mesCaju({ f, L }) {
    $("mcaju-texto").textContent =
      `Saldo de cada vale ${emAndamento(f) || !f ? "hoje" : "no fim do mês"}. Fica fora do resultado do mês.`;
    const gasto = (meio) => L.filter((x) => x.meio === meio).reduce((a, x) => a + n(x.valor), 0);
    let algumPendente = false;
    const vales = VALES.map(([v, campo]) => {
      const g = gasto("Caju " + v);
      // Gastos registrados depois do último Fechar o mês ainda não estão no saldo copiado do app do Caju.
      const pendente = L.filter((x) => x.meio === "Caju " + v && aindaSemExtrato(x, f)).reduce(
        (a, x) => a + n(x.valor),
        0,
      );
      if (has(f, campo) && pendente > 0) algumPendente = true;
      return numero(
        esc(v),
        has(f, campo)
          ? valorEm(n(f[campo]) - pendente, pendente > 0 ? " valor--previsto" : "")
          : semExtrato(),
        g > 0 ? `gastou ${brl(g)}` : "nada lançado", // o mês já está no topo da tela
      );
    }).join("");
    const semVale = gasto("Caju");
    $("cajulist").innerHTML =
      `<dl class="numeros mes__vales">${vales}</dl>` +
      (algumPendente
        ? `<p class="nota-previsto">Previsto: o saldo já desconta os gastos registrados que o Caju ainda não mostrava no último Fechar o mês.</p>`
        : "") +
      (semVale > 0
        ? `<p class="mes__texto">${esc(brl(semVale))} lançados no Caju sem o vale informado.</p>`
        : "");
  }

  /* Notas do mês: o texto livre e os itens marcados [CONFIRMAR] ou [A DEFINIR], que não são fatos. */
  const MARCA_DE_CONFIRMAR = /\s*\[(CONFIRMAR|A DEFINIR)\]\s*/;
  function mesNotas({ k, f, ob }) {
    const campo = $("mnota"),
      podeEditar = !!f;
    // O que foi decidido na revisão do mês anterior aparece aqui, no mês em que vale.
    const kr = addM(k, -1),
      rv = (S.meses[kr] || {}).revisao || {};
    $("mdecidido").innerHTML =
      rv.feita && rv.decisoes
        ? `<div class="mes__decidido"><p class="mes__fechar-titulo">Decidido na revisão de ${esc(nomeDoMes(kr))}</p><p class="mes__decidido-texto">${esc(rv.decisoes)}</p></div>`
        : "";
    if (document.activeElement !== campo && !rascunhoDaNota[k]) campo.value = ob;
    campo.disabled = !podeEditar;
    $("mnota-salvar").disabled = !podeEditar;
    $("mnota-marcar").disabled = !podeEditar;
    $("mnota-ajuda").textContent = podeEditar
      ? "Quer conferir algo depois? Escreva numa linha e use Marcar para confirmar."
      : "As notas ficam disponíveis quando o mês tiver números.";
    const itens = ob
      .split("\n")
      .map((linha, i) => [linha, i])
      .filter(([linha]) => MARCA_DE_CONFIRMAR.test(linha));
    $("mconfirmar").innerHTML = itens.length
      ? itens
          .map(
            ([linha, i]) =>
              `<label class="marcar"><input type="checkbox" data-confirmar="${i}"><span>${esc(linha.replace(MARCA_DE_CONFIRMAR, " ").trim())}</span></label>`,
          )
          .join("")
      : `<p class="mes__texto">Nada a confirmar em ${esc(nomeDoMes(k))}.</p>`;
  }
  const rascunhoDaNota = {};
  // Define S.compFn(mês): o que já está comprometido num mês (faturas, parcelas e contas fixas). Usada pelos avisos e pela Visão geral.
  function mesCompromissos({ C }) {
    const tdy = new Date().toISOString().slice(0, 10),
      BK = [
        ["Santander", "santander"],
        ["Inter", "interCartao"],
        ["BB", "bbCartao"],
      ],
      pad = (x) => String(x).padStart(2, "0");
    S.compFn = (mk) => {
      const F = S.meses[mk] || {},
        it = [],
        known = {};
      for (const [b, key] of BK) {
        const v = has(F, key) ? F[key] : b === "Inter" && has(F, "inter") ? F.inter : null;
        known[b] = v;
        if (v !== null)
          it.push({
            t: "Fatura " + b + (F.aberto || F.previsto ? " (até hoje)" : ""),
            nome: "Fatura " + BANCO[b][1] + (F.aberto || F.previsto ? " (até hoje)" : ""),
            v,
            b,
            src: "fatura",
          });
        else
          (C.parcelas || [])
            .filter((p) => (p.meio || "Santander") === b && p.de && p.de <= mk && p.ate >= mk)
            .forEach((p) =>
              it.push({
                t: p.item + " (parcela)",
                nome: p.item,
                v: n(p.valor),
                b,
                src: "parcela",
                parcela: [mesesEntre(p.de, mk) + 1, mesesEntre(p.de, p.ate) + 1],
              }),
            );
      }
      // As contas lidas dos arquivos (luz, gás e internet): no mês do vencimento, no lugar da conta fixa que
      // substituem. Com a divisão da casa, entra só a sua parte; a da outra pessoa fica em "A receber".
      const contas = (C.contas || []).filter((x) => x.vence && x.vence.slice(0, 7) === mk);
      const substituidos = new Set(contas.map((x) => x.substitui).filter(Boolean));
      const d = divisao();
      for (const x of contas)
        it.push({
          t: x.item,
          nome: `${x.item} (${x.empresa})`,
          v: d ? Math.round((n(x.valor) - parteDoOutro(x, d)) * 100) / 100 : n(x.valor),
          total: n(x.valor),
          minha: d ? d.minha : null,
          b: "",
          meio: x.meio ? nomeDoMeio(x.meio) : "",
          src: "conta",
          vence: x.vence,
          deOnde: x.meio || "",
        });
      for (const x of (C.fixos || []).filter(
        (x) => x.bolso === "Salário" && !substituidos.has(x.item),
      )) {
        if (x.meio === "Santander" || x.meio === "Inter") {
          const d = n(x.dia) || 1;
          const cm =
            x.meio === "Santander"
              ? d <= 29
                ? addM(mk, -1)
                : addM(mk, -2)
              : d <= 18
                ? mk
                : addM(mk, -1);
          const dt = cm + "-" + pad(d);
          if (known[x.meio] !== null && dt <= tdy) continue;
          it.push({
            t: x.item,
            nome: x.item,
            v: n(x.valor),
            b: x.meio,
            src: x.tipo === "variável" ? "var" : "fixo",
          });
        } else
          it.push({
            t: x.item,
            nome: x.item,
            v: n(x.valor),
            b: "",
            meio: x.meio || "",
            src: x.tipo === "variável" ? "var" : "fixo",
          });
      }
      return it;
    };
  }
  /* Os avisos de um mês: hi (grave), md (atenção) e in (para saber), nesta ordem.
   Cada um diz o que fazer (acao) e leva até a seção certa (h). Aparecem só nas Pendências do Início (decidido
   pela Madu): no Mês, cada bloco já mostra a sua parte. Um aviso por assunto, só com o que a tela ainda não diz:
   o resultado, os combinados que passaram, o comprometido, a renda prevista e o mês sem números já aparecem nos
   próprios blocos. */
  // A explicação do cheque especial, no "?" dos avisos dele.
  const AJUDA_DO_CHEQUE = [
    "o que é cheque especial",
    "Cheque especial: quando a conta fica negativa, o banco empresta a diferença e cobra juros. IOF é um imposto cobrado sobre o valor que você usa do limite.",
  ];
  function avisosDoMes({ k, f, ob, fora, L = [], aReceber = [] }) {
    const A = [],
      add = (lv, t, d, v, h, acao, ajuda) =>
        A.push({ lv, t, d, v, h, acao, ...(ajuda && { ajuda }) });
    if (f) {
      const t2 = tot(f),
        sfa = has(f, "saldoSantander") ? f.saldoSantander : null,
        juros = n(f.juros);
      // O cheque especial é um assunto só: o saldo negativo e os juros que ele já cobrou ficam no mesmo aviso.
      if (sfa !== null && sfa < 0)
        add(
          "hi",
          "Conta Santander no cheque especial",
          `Hoje em ${brl(sfa)}.` +
            (juros > 0
              ? ` Este mês, ${brl(juros)} de juros e IOF.`
              : " Juros de 8% ao mês sobre o que ficar negativo."),
          "",
          "#bancos-santander",
          "Ver o Santander",
          AJUDA_DO_CHEQUE,
        );
      else if (juros > 0)
        add(
          "md",
          "Juros e IOF do cheque especial",
          `${brl(n(f.juros))} foram para juros e IOF por causa do cheque especial.`,
          "",
          "#bancos-santander",
          "Ver o Santander",
          AJUDA_DO_CHEQUE,
        );
      if (n(f.resgate) > 1)
        add(
          "in",
          "Tirou dinheiro da reserva",
          `${brl(n(f.resgate))} saíram da reserva. Não é gasto, mas a reserva diminuiu.`,
          "",
          "#combinados",
          "Ver os combinados",
        );
      const cf = (ob.match(/\[CONFIRMAR\]/g) || []).length;
      if (cf)
        add(
          "in",
          cf === 1 ? "1 valor a confirmar" : cf + " valores a confirmar",
          "Estão marcados na nota do mês.",
          "",
          "#notas",
          "Ver as notas",
        );
      // As regras da Madu: comida e transporte saem do Caju; roupa só com a sobra do salário.
      const rota = ["Mobilidade", "Alimentação (necessidade)", "Alimentação (desejo)"].reduce(
        (a, x) => a + fora(x),
        0,
      );
      if (rota > 0)
        add(
          "md",
          "Comida ou transporte fora do Caju",
          `${brl(rota)} em Mobilidade e Alimentação saíram dos bancos, e não do Caju.`,
          "",
          "#lancamentos",
          "Ver os lançamentos",
        );
      const roupa = fora("Vestimenta");
      if (roupa > 0 && t2.l < 0)
        add(
          "md",
          "Vestimenta num mês sem sobra",
          `${brl(roupa)} em Vestimenta, mas o mês está no vermelho. Combinado seu: roupa só com a sobra do salário.`,
          "",
          "#lancamentos",
          "Ver os lançamentos",
        );
      const semCat = semCategoriaDe(L).length;
      if (semCat)
        add(
          "md",
          semCat === 1 ? "1 gasto sem categoria" : `${semCat} gastos sem categoria`,
          "Escolha a categoria em Para onde foi o dinheiro.",
          "",
          "#dinheiro",
          "Escolher as categorias",
        );
      // A parte de quem divide a casa que ainda não voltou: uma pendência para saber, só no Início.
      const falta = aReceber.filter((r) => !r.x.recebido).reduce((a, r) => a + r.valor, 0);
      if (falta > 0)
        add(
          "in",
          `${brl(falta)} a receber de ${divisao().pessoa}`,
          `A parte que cabe a ${divisao().pessoa} nas contas da casa de ${nomeDoMes(k)}.`,
          "",
          "#receber",
          "Ver o que falta receber",
        );
      const faltam = faltamDo(f);
      if (f.previsto && faltam.length)
        add(
          "md",
          "Ainda faltam extratos: " + listar(faltam),
          `Sem eles, o resultado de ${nomeDoMes(k)} ainda não está completo.`,
          "",
          "#fechar",
          "Fechar o mês",
        );
    }
    // A revisão a dois do mês que acabou: aparece quando ele está fechado e ainda não foi revisado.
    const kr = addM(curKey, -1),
      fr = S.meses[kr],
      rv = (fr && fr.revisao) || {};
    if (k === curKey && kr >= MIN && fr && !emAndamento(fr) && !rv.feita)
      add(
        "in",
        `${cap(nomeDoMes(kr))} fechou. Que tal revisar a dois?`,
        rv.rascunho
          ? `Vocês pararam no passo ${Math.round(n(rv.passo)) || 1} de 5. Leva uns 10 minutos.`
          : "Leva uns 10 minutos.",
        "",
        "#/revisao",
        rv.rascunho ? "Continuar a revisão" : "Revisar " + nomeDoMes(kr),
      );
    for (const a of A) {
      a.k = k;
      a.c = chaveDoAviso(k, a);
    }
    return A.sort((x, y) => ORDEM_DOS_AVISOS[x.lv] - ORDEM_DOS_AVISOS[y.lv]);
  }
  const ORDEM_DOS_AVISOS = { hi: 0, md: 1, ok: 2, in: 3 };
  /* ---- Formulário "Fechar o mês" ----
   O que a Madu digitou e ainda não salvou fica guardado em rascunhos[mês]. Assim, nada se perde quando a tela
   é redesenhada (voltar para a aba, adicionar um lançamento, trocar de mês e voltar). Só os campos mexidos entram
   no rascunho: os outros mostram o que está no banco, mesmo que tenha mudado em outro aparelho. */
  const rascunhos = {};
  const CLASSE_DO_BANCO = { Santander: "santander", Inter: "inter", "Banco do Brasil": "bb" };
  const camposDoFormulario = () => [...$("ffields").querySelectorAll("input,textarea,select")];
  function guardaRascunho(k, el) {
    if (!el.id) return;
    const r = (rascunhos[k] ||= {});
    r[el.id] = el.type === "checkbox" ? el.checked : el.value;
  }
  function aplicaRascunho(k) {
    const r = rascunhos[k];
    if (!r) return;
    camposDoFormulario().forEach((el) => {
      if (!(el.id in r)) return;
      if (el.type === "checkbox") el.checked = r[el.id];
      else el.value = r[el.id];
    });
  }
  // "3 de 7 preenchidos" em cada grupo, e o aviso de alterações não salvas.
  function atualizaStatusDoFormulario(k) {
    $("ffields")
      .querySelectorAll("fieldset[data-grupo]")
      .forEach((g) => {
        const campos = [...g.querySelectorAll("input")]; // os bancos das entradas não contam: não são valores
        g.querySelector("[data-contador]").textContent =
          campos.filter((c) => c.value.trim() !== "").length +
          " de " +
          campos.length +
          " preenchidos";
      });
    $("fstatus").textContent = rascunhos[k]
      ? "Tem alterações que ainda não foram salvas. Use Salvar mês para não perder."
      : "";
    $("fdescartar").hidden = !rascunhos[k];
  }
  function mesFormularios({ k, f, m }) {
    const foco =
      document.activeElement && $("ffields").contains(document.activeElement)
        ? {
            id: document.activeElement.id,
            ini: document.activeElement.selectionStart,
            fim: document.activeElement.selectionEnd,
          }
        : null;
    // Salário e bolsa NÃO vêm preenchidos com a renda base: isso transformaria previsão em comprovante.
    // Se o mês ainda não tem o valor e há renda base, ela aparece só como sugestão, que a pessoa aceita se quiser.
    // A renda base é explicada no "?" da primeira sugestão; a segunda fica logo abaixo.
    let explicouRendaBase = false;
    const explicaRendaBase = () => {
      if (explicouRendaBase) return "";
      explicouRendaBase = true;
      return ajuda(
        "o que é a renda base",
        "O salário e a bolsa de sempre. Eu uso para prever o mês até chegar o extrato.",
      );
    };
    const campo = ([id, , l]) => {
      const entrada = `<label>${esc(l)}<input id="f_${id}" inputmode="decimal" value="${esc(toIn(typeof f?.[id] === "number" ? f[id] : null))}"></label>`;
      const sugestao =
        (id === "salario" || id === "bolsa") && typeof f?.[id] !== "number" && RF[id] > 0;
      const comSugestao = sugestao
        ? `<div class="fechar__campo">${entrada}<div class="campo__sugestao"><span>Renda base: ${esc(brl(RF[id]))}</span><button type="button" class="link-botao" data-usar="f_${id}" data-valor="${esc(toIn(RF[id]))}" aria-label="Usar a renda base em ${esc(l)}: ${esc(brl(RF[id]))}">Usar</button>${explicaRendaBase()}</div></div>`
        : entrada;
      return CAMPOS_DE_ENTRADA.includes(id) ? comSugestao + bancoDaEntrada(id) : comSugestao;
    };
    // Em qual banco cada entrada cai. Sem escolha neste mês, vem a do último mês que tem uma (a Madu confere ao salvar).
    const bancoAnterior = (id) => {
      const antes = Object.keys(S.meses)
        .filter((x) => x < k && S.meses[x].bancos && S.meses[x].bancos[id])
        .sort()
        .pop();
      return antes ? S.meses[antes].bancos[id] : "";
    };
    const bancoDaEntrada = (id) => {
      const atual = (f && f.bancos && f.bancos[id]) || bancoAnterior(id);
      const nome = (FIELDS.find((x) => x[0] === id) || [])[2] || id;
      return `<label>Banco: ${esc(nome.toLowerCase())}<select id="fb_${id}"><option value="">Escolher</option>${BANCOS_DO_MES.map((b) => `<option value="${b.id}"${b.id === atual ? " selected" : ""}>${esc(b.nome)}</option>`).join("")}</select></label>`;
    };
    const grupo = (g) =>
      `<fieldset class="grupo-campos fechar__grupo" data-grupo="${esc(g)}"><legend class="grupo-campos__legenda">${CLASSE_DO_BANCO[g] ? `<span class="marca-banco banco--${CLASSE_DO_BANCO[g]}" aria-hidden="true"></span>` : ""}${esc(g)}<span class="fechar__contador" data-contador></span></legend><div class="fields">${FIELDS.filter(
        (x) => x[1] === g,
      )
        .map(campo)
        .join("")}</div></fieldset>`;
    $("ffields").innerHTML =
      [...new Set(FIELDS.map((x) => x[1]))].map(grupo).join("") +
      `<fieldset class="grupo-campos fechar__grupo"><legend class="grupo-campos__legenda">Situação do mês</legend><label class="marcar"><input type="checkbox" id="f_prev"${f?.previsto ? " checked" : ""}> O mês ainda está em andamento</label><label>Ainda faltam (um por linha)<textarea id="f_falt" rows="3" placeholder="contas da casa">${esc((f?.faltam || []).join("\n"))}</textarea></label><label>Observação<textarea id="f_obs" rows="6">${esc(f?.obs || "")}</textarea></label></fieldset>`;
    aplicaRascunho(k);
    atualizaStatusDoFormulario(k);
    if (foco) {
      const el = document.getElementById(foco.id);
      if (el) {
        el.focus();
        try {
          el.setSelectionRange(foco.ini, foco.fim);
        } catch (e) {}
      }
    }
  }
  function render() {
    const k = S.cur;
    for (const el of document.querySelectorAll("[data-mes-nome]"))
      el.textContent = mesPorExtenso(k);
    for (const el of document.querySelectorAll('[data-passo="-1"]')) el.disabled = k <= MIN;
    $("ftitle").textContent = "Fechar " + lab(k);
    ajustaAnos();
    if (!S.ready) return;
    document.body.classList.remove("carregando");
    if (S.editando && S.editando.k !== k) S.editando = null;
    const c = contextoDoMes(k);
    mesCompromissos(c);
    bloco("situação do mês", "mstat", () => mesTopo(c), "Situação indisponível");
    bloco("como está o mês", "mcomo", () => mesComo(c));
    bloco("extratos e faturas", "mbancos", () => mesExtratos(c));
    bloco("fechar o mês", "mfechar-caixa", () => mesFechar(c));
    bloco("para onde foi", "grplist", () => mesGrupos(c));
    bloco("combinados", "metlist", () => mesCombinados(c));
    bloco("a receber", "mreceber", () => mesAReceber(c));
    bloco("lançamentos do mês", "mlanc", () => mesListaDeLancamentos(c));
    bloco("Caju", "cajulist", () => mesCaju(c));
    bloco("notas do mês", "mconfirmar", () => mesNotas(c));
    renderInicio();
    renderAno(k);
    renderReserva();
    bloco("revisão do mês", "rev-passo", renderRevisao);
    bloco("formulários", "ffields", () => mesFormularios(c));
  }

  /* ---- A receber: a divisão das contas da casa e o "Recebi" ---- */
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "divisao-form") return;
    e.preventDefault();
    const pessoa = $("dv-pessoa").value.trim(),
      minha = Number($("dv-minha").value.replace("%", "").replace(",", ".").trim());
    const erro = {};
    if (!pessoa) erro["dv-pessoa"] = "Escreva com quem você divide as contas.";
    if (!(minha > 0 && minha < 100))
      erro["dv-minha"] = "Escreva a sua parte: um número entre 0 e 100, como 40 ou 40,5.";
    if (Object.keys(erro).length) {
      S.erroDivisao = erro;
      $("dv-pessoa").value = pessoa;
      render();
      $(Object.keys(erro)[0]).focus();
      return;
    }
    const antes = S.divisao;
    S.erroDivisao = null;
    S.editandoDivisao = false;
    try {
      await S.db.doc("config/divisao").set({ pessoa, minhaParte: minha });
      S.divisao = { pessoa, minhaParte: minha };
      render();
      mostraDesfazer(
        "Divisão salva",
        `${pessoa} fica com ${porcento(100 - minha)} de cada conta da casa.`,
        antes
          ? async () => {
              await S.db.doc("config/divisao").set(antes);
              S.divisao = antes;
              render();
            }
          : null,
        {
          ok: ["Divisão desfeita", "A divisão voltou a ser como era."],
          erro: ["Não deu para desfazer agora", "Mude a divisão de novo em A receber."],
        },
      );
    } catch (err) {
      console.error(err);
      S.editandoDivisao = true;
      render();
      mostraDesfazer(
        "Não deu para salvar a divisão",
        naoSalvou(err, "Confira a conexão e tente de novo."),
        null,
        undefined,
        true,
      );
    }
  });
  document.addEventListener("click", async (e) => {
    if (e.target.closest("[data-divisao-mudar]")) {
      S.editandoDivisao = true;
      render();
      $("dv-pessoa").focus();
      return;
    }
    if (e.target.closest("[data-divisao-cancelar]")) {
      S.editandoDivisao = false;
      S.erroDivisao = null;
      render();
      $("receber-t").focus();
      return;
    }
    const b = e.target.closest("[data-receber]");
    if (!b) return;
    const chave = b.dataset.receber,
      recebido = !b.hasAttribute("data-receber-volta");
    const antes = (S.comp && S.comp.contas) || [];
    const depois = antes.map((x) =>
      x.chave === chave ? { ...x, recebido: recebido ? hojeISO() : "" } : x,
    );
    const conta = antes.find((x) => x.chave === chave);
    try {
      await S.db.doc("config/compromissos").set({ ...S.comp, contas: depois });
      S.comp = { ...S.comp, contas: depois };
      render();
      const alvo = document.querySelector(`[data-receber="${CSS.escape(chave)}"]`);
      if (alvo) alvo.focus();
      mostraDesfazer(
        recebido ? "Marcado como recebido" : "Voltou para a receber",
        conta ? `${conta.item} (${conta.empresa})` : "",
        async () => {
          await S.db.doc("config/compromissos").set({ ...S.comp, contas: antes });
          S.comp = { ...S.comp, contas: antes };
          render();
        },
        {
          ok: ["Desfeito", "A conta voltou a ser como era."],
          erro: ["Não deu para desfazer agora", "Use o botão da conta em A receber."],
        },
      );
    } catch (err) {
      console.error(err);
      mostraDesfazer(
        "Não deu para marcar agora",
        naoSalvou(err, "Confira a conexão e tente de novo."),
        null,
        undefined,
        true,
      );
    }
  });
  // Os seletores de mês (no Mês e no Fechar o mês) andam juntos: os dois mostram S.cur.
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-passo]");
    if (!b) return;
    const passo = +b.dataset.passo;
    if (passo < 0 && S.cur <= MIN) return;
    S.cur = addM(S.cur, passo);
    render();
  });
  const trocaAno = (e) => {
    const b = e.target.closest("[data-y]");
    if (b) {
      S.year = b.dataset.y;
      render();
    }
  };
  $("aanos").addEventListener("click", trocaAno);
  // Clicar numa coluna abre aquele mês: o link já leva para #/mes, aqui só se escolhe qual mês.
  // O mesmo no Panorama do Início: cada mês de "Entradas e saídas por mês" abre aquele mês.
  $("ipano").addEventListener("click", (e) => {
    const c = e.target.closest(".pares__mes[data-k]");
    if (c) {
      S.cur = c.dataset.k;
      render();
    }
    // E cada objetivo da "Reserva por objetivo" abre a Reserva já no cartão dele, com o foco no título.
    const o = e.target.closest("[data-objetivo]");
    const titulo = o && $("obj-" + o.dataset.objetivo);
    if (titulo) {
      e.preventDefault();
      showView(titulo);
      titulo.tabIndex = -1;
      titulo.closest(".res__obj").scrollIntoView({ block: "start" });
      titulo.focus({ preventScroll: true });
    }
  });
  $("ares").addEventListener("click", (e) => {
    const c = e.target.closest(".coluna[data-k]");
    if (c) {
      S.cur = c.dataset.k;
      render();
    }
  });
  S.cur = curKey;
  for (const el of document.querySelectorAll("[data-mes-nome]"))
    el.textContent = mesPorExtenso(S.cur);
  const live = () => S.db && S.ready;
  // ---- dados no Supabase: tabela docs(user_id, path, data) com acesso só do próprio usuário
  /* Quando nada está sendo salvo, o status do menu diz o motivo em poucas palavras e um aviso em cima da tela
     diz o que fazer. Some sozinho quando o banco volta a responder. */
  const ESTADO_DOS_DADOS = {
    ok: "Dados sincronizados",
    rede: "Sem conexão",
    servidor: "Banco sem resposta",
    login: "Login vencido",
  };
  /* Quando a gravação foi recusada porque o registro mudou em outro aparelho (ou outra aba), a mensagem diz
     isso, e não "tente de novo": o site já leu a versão nova, e salvar de novo é uma escolha consciente. */
  const OUTRO_APARELHO =
    "Isto mudou em outro aparelho. Para não apagar o que foi feito lá, nada foi salvo. Confira e salve de novo.";
  const naoSalvou = (erro, texto) => (erro && erro.conflito ? OUTRO_APARELHO : texto);
  const FALHA_DOS_DADOS = {
    rede: [
      "aviso",
      "triangle-alert",
      "Atenção:",
      "Sem conexão com a internet.",
      "O que você salvar agora não vai para o banco. Quando a internet voltar, salve de novo.",
    ],
    servidor: [
      "aviso",
      "triangle-alert",
      "Atenção:",
      "O banco não respondeu.",
      "O que você salvou agora pode não ter ido. Tente de novo daqui a pouco.",
    ],
    login: [
      "perigo",
      "octagon-alert",
      "Grave:",
      "Seu login venceu.",
      "O que você salvar agora não vai para o banco. Copie o que digitou e entre de novo.",
    ],
  };
  function mostraFalhaDosDados(motivo) {
    $("sync").textContent = ESTADO_DOS_DADOS[motivo || "ok"];
    const el = $("falha-dados");
    el.hidden = !motivo;
    if (!motivo) return (el.innerHTML = "");
    const [tipo, ic, nivel, titulo, texto] = FALHA_DOS_DADOS[motivo];
    el.innerHTML = `<div class="aviso aviso--${tipo}" role="alert">${icone(ic, "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">${nivel}</span> ${titulo}</p><p class="aviso__texto">${texto}</p>${motivo === "login" ? '<div class="aviso__acoes"><button type="button" class="botao" data-entrar-de-novo>Sair e entrar de novo</button></div>' : ""}</div></div>`;
  }
  $("falha-dados").addEventListener("click", (e) => {
    if (e.target.closest("[data-entrar-de-novo]")) $("logout").click();
  });
  function mkdb(sb, uid) {
    let cache = {},
      versao = {}, // a hora da última mudança de cada registro, como o banco informou na leitura
      loaded = false,
      lendo = null, // a leitura em andamento: quem pedir de novo espera por ela, sem outra chamada
      lidoEm = 0;
    const subs = [];
    // Cada parte dos dados atualiza o seu pedaço e, no fim, a tela é desenhada uma vez só (antes eram 11).
    const db = { depois: null };
    const fire = () => {
      if (!loaded) return;
      for (const f of subs.concat(db.depois || [])) {
        try {
          f();
        } catch (e) {
          console.error("Erro ao desenhar o painel:", e);
        }
      }
    };
    /* O Supabase entrega no máximo 1.000 linhas por pedido e corta o resto sem avisar. Então a leitura vai em
       partes, em ordem de path, até chegar ao total que ele informa. Com até 1.000 registros, é um pedido só. */
    const POR_PEDIDO = 1000;
    const lerTudo = async () => {
      const linhas = [];
      for (;;) {
        const { data, count } = await comLogin(() =>
          sb
            .from("docs")
            .select("path,data,updated_at", { count: "exact" })
            .order("path")
            .range(linhas.length, linhas.length + POR_PEDIDO - 1),
        );
        linhas.push(...data);
        const acabou =
          typeof count === "number" ? linhas.length >= count : data.length < POR_PEDIDO;
        if (acabou || !data.length) return linhas;
      }
    };
    const load = () =>
      (lendo ||= (async () => {
        const data = await lerTudo();
        cache = {};
        versao = {};
        data.forEach((r) => {
          cache[r.path] = r.data;
          versao[r.path] = r.updated_at;
        });
        loaded = true;
        lidoEm = Date.now();
        fire();
      })().finally(() => (lendo = null)));
    // Ao voltar para a janela, lê de novo (para ver o que mudou em outro aparelho), mas não se acabou de ler.
    const RELER_DEPOIS_DE = 60000;
    const reload = () =>
      Date.now() - lidoEm < RELER_DEPOIS_DE ? lendo || Promise.resolve() : load();
    /* O status do menu diz a verdade: sem conexão ou com o login vencido, nada que for salvo vai para o banco.
       Com o login vencido, tenta renovar uma vez antes de desistir. Quando volta a funcionar, volta o normal. */
    // Pelo código da resposta: 401 é login vencido; sem resposta nenhuma é falta de internet; o resto é o banco.
    const motivoDaFalha = (r) =>
      r.status === 401 || /^PGRST30/.test(r.error.code || "") || /jwt/i.test(r.error.message || "")
        ? "login"
        : !r.status
          ? "rede"
          : "servidor";
    let falhando = null;
    const mostraEstado = (motivo) => {
      if (motivo === falhando) return;
      falhando = motivo;
      mostraFalhaDosDados(motivo);
    };
    const comLogin = async (pedido) => {
      let r = await pedido();
      if (r.error && motivoDaFalha(r) === "login") {
        const renovou = await sb.auth.refreshSession().then(
          (x) => !x.error,
          () => false,
        );
        if (renovou) r = await pedido();
      }
      // Já existe no banco (23505): o banco respondeu, então não é falha de conexão. Quem pediu decide.
      if (r.error && r.error.code !== "23505") {
        mostraEstado(motivoDaFalha(r));
        throw r.error;
      }
      if (falhando) mostraEstado(null);
      return r;
    };
    /* Duas abas ou dois aparelhos: cada gravação só vale se o registro ainda estiver como foi lido. Se mudou
       em outro lugar, nada é gravado por cima: o site lê de novo e quem chamou mostra o aviso. */
    const conflito = () =>
      Object.assign(new Error("Isto mudou em outro aparelho."), { conflito: true });
    const mudouEmOutroLugar = async () => {
      await load().catch(() => {});
      throw conflito();
    };
    // Uma gravação de cada vez em cada registro, para a segunda já saber a versão que a primeira deixou.
    const fila = {};
    const naFila = (path, f) =>
      (fila[path] = (fila[path] || Promise.resolve()).catch(() => {}).then(f));
    const put = (path, d) =>
      naFila(path, async () => {
        const agora = new Date().toISOString();
        const r = await comLogin(() =>
          path in versao
            ? sb
                .from("docs")
                .update({ data: d, updated_at: agora })
                .eq("path", path)
                .eq("updated_at", versao[path])
                .select("path")
            : sb
                .from("docs")
                .insert({ user_id: uid, path, data: d, updated_at: agora })
                .select("path"),
        );
        // Nenhuma linha mudou (outro lugar mudou ou apagou) ou já existia (outro lugar criou).
        if (r.error || !r.data || !r.data.length) return mudouEmOutroLugar();
        cache[path] = d;
        versao[path] = agora;
        fire();
      });
    const del = (path) =>
      naFila(path, async () => {
        const conhecido = path in versao;
        const r = await comLogin(() => {
          const q = sb.from("docs").delete().eq("path", path);
          return (conhecido ? q.eq("updated_at", versao[path]) : q).select("path");
        });
        // Nada apagado: se outro lugar já apagou, está certo; se mudou, não apaga o que mudou.
        if (conhecido && (!r.data || !r.data.length)) {
          await load().catch(() => {});
          if (path in cache) throw conflito();
        }
        delete cache[path];
        delete versao[path];
        fire();
      });
    const docsOf = (name) =>
      Object.keys(cache)
        .filter((p) => p.startsWith(name + "/") && p.split("/").length === 2)
        .map((p) => ({ id: p.slice(name.length + 1), data: () => cache[p] }));
    return Object.assign(db, {
      load,
      reload,
      semConexao: () => mostraEstado("rede"),
      all: () => Object.assign({}, cache),
      put,
      collection: (name) => ({
        onSnapshot: (cb) => {
          const f = () => cb({ docs: docsOf(name) });
          subs.push(f);
          fire();
        },
        add: async (d) =>
          put(name + "/" + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)), d),
      }),
      doc: (path) => ({
        onSnapshot: (cb) => {
          const f = () => cb({ exists: path in cache, data: () => cache[path] });
          subs.push(f);
          fire();
        },
        set: (d) => put(path, d),
        delete: () => del(path),
      }),
    });
  }
  const gate = (t, u) => {
    $("gate").hidden = false;
    $("gtitle").textContent = t;
    $("gsub").textContent = u;
  };
  // Link do e-mail vencido ou já usado: o Supabase devolve "#error=...&error_code=otp_expired" no endereço.
  // Lemos o aviso e limpamos o endereço, para a pessoa saber o que houve e o que fazer.
  function avisoDoLinkDeLogin() {
    if (!new URLSearchParams(location.hash.slice(1)).get("error")) return "";
    history.replaceState(null, "", location.pathname + location.search);
    return "Esse link venceu ou já foi usado (cada link vale uma vez só). Peça um novo abaixo.";
  }
  function showLogin(sb, aviso) {
    document.body.classList.add("out");
    $("login").hidden = false;
    gate("Entre para ver seus dados", "Só você tem acesso aos números deste painel.");
    $("sync").textContent = "Desconectada";
    if (aviso) $("loginmsg").textContent = aviso;
    $("loginf").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = $("lemail").value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        $("loginmsg").textContent = "Confira o e-mail. Exemplo: nome@gmail.com";
        return;
      }
      $("loginbtn").disabled = true;
      $("loginmsg").textContent = "Enviando…";
      const { error } = await sb.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false },
      });
      $("loginbtn").disabled = false;
      $("loginmsg").textContent = error
        ? "Não deu para enviar o link. Confira se o e-mail está certo e tente de novo."
        : "Pronto. Abra o link que chegou no seu e-mail neste mesmo navegador.";
    });
  }
  async function exportar() {
    if (!live()) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            app: "painel-financeiro",
            versao: 1,
            exportado: new Date().toISOString().slice(0, 10),
            docs: S.db.all(),
          },
          null,
          1,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "painel-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  /* Confere um backup ANTES de gravar qualquer coisa. Devolve a lista de problemas em português
   (vazia = tudo certo). Assim o painel nunca fica com a importação pela metade. */
  function problemasDoBackup(docs) {
    const out = [],
      isObj = (v) => v && typeof v === "object" && !Array.isArray(v),
      isNum = (v) => typeof v === "number" && Number.isFinite(v),
      isMes = (v) => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
    const checaNumeros = (onde, d, chaves, nome) => {
      for (const k of chaves)
        if (d[k] != null && !isNum(d[k])) out.push(`${onde}: "${nome(k)}" deveria ser um número`);
    };
    const nomeCampo = (k) => (FIELDS.find((f) => f[0] === k) || [k, "", k])[2];
    for (const k of Object.keys(docs)) {
      const d = docs[k];
      if (!REGISTRO_DO_BACKUP.test(k)) continue;
      if (!isObj(d)) {
        out.push(`${k}: o conteúdo deveria ser um conjunto de campos`);
        continue;
      }
      if (k.startsWith("meses/")) {
        if (!isMes(k.slice(6))) out.push(`${k}: nome de mês inválido (esperado AAAA-MM)`);
        checaNumeros(
          k,
          d,
          FIELDS.map((f) => f[0]),
          nomeCampo,
        );
      } else if (k === "config/renda") checaNumeros(k, d, ["salario", "bolsa"], (x) => x);
      else if (k === "config/metas") {
        checaNumeros(k, d, ["tetoSantander", "tetoInter", "reservaMeta", "ecommerce"], (x) => x);
        if (d.reservaPrazo && !isMes(d.reservaPrazo))
          out.push(`O prazo da reserva em ${k} está num formato que eu não conheço.`);
        if (
          d.aportes != null &&
          !(
            Array.isArray(d.aportes) &&
            d.aportes.every((a) => isObj(a) && isMes(a.de) && isNum(a.valor))
          )
        )
          out.push(`${k}: "aportes" deveria ser uma lista de {de: AAAA-MM, valor: número}`);
        if (
          d.combinados != null &&
          !(
            isObj(d.combinados) &&
            Object.values(d.combinados).every(
              (l) =>
                Array.isArray(l) &&
                l.every((x) => isObj(x) && isMes(x.de) && (x.valor === null || isNum(x.valor))),
            )
          )
        )
          out.push(
            `${k}: "combinados" deveria ter, para cada combinado, uma lista de {de: AAAA-MM, valor: número ou null}`,
          );
      } else if (k === "config/objetivos") {
        const ok = (o) =>
          isObj(o) &&
          typeof o.id === "string" &&
          typeof o.nome === "string" &&
          (o.meta == null || isNum(o.meta)) &&
          (!o.prazo || isMes(o.prazo)) &&
          (o.planos == null ||
            (Array.isArray(o.planos) &&
              o.planos.every((x) => isObj(x) && isMes(x.de) && isNum(x.valor))));
        if (!(Array.isArray(d.lista) && d.lista.every(ok)))
          out.push(
            `${k}: "lista" deveria ter objetivos com id, nome, meta (número), prazo (AAAA-MM) e planos {de, valor}`,
          );
      } else if (k.startsWith("reserva/")) {
        if (!isNum(d.valor)) out.push(`${k}: "valor" deveria ser um número`);
        if (typeof d.objetivo !== "string")
          out.push(`${k}: "objetivo" deveria ser o id de um objetivo`);
      }
    }
    return out;
  }
  /* ---- Importar backup ----
   1) lê e confere o arquivo (nada é gravado); 2) mostra um resumo na própria tela e pede o ok;
   3) grava guardando o que existia, para dar para desfazer. */
  const REGISTRO_DO_BACKUP = /^(meses|lancamentos|reserva|config)\/[\w-]+$/;
  const NOMES_DE_CONFIG = {
    metas: "metas",
    compromissos: "compromissos",
    renda: "renda base",
    objetivos: "objetivos da reserva",
  };
  // Conta o que o arquivo traz, sem mostrar valores: só os nomes dos meses, quantos lançamentos e quais configurações.
  function resumoDoBackup(docs, existentes) {
    const ks = Object.keys(docs).filter((k) => REGISTRO_DO_BACKUP.test(k));
    const descreve = (lista) => {
      const meses = lista
        .filter((k) => k.startsWith("meses/"))
        .map((k) => k.slice(6))
        .sort()
        .map(lab);
      const lanc = lista.filter((k) => k.startsWith("lancamentos/")).length;
      const conf = lista
        .filter((k) => k.startsWith("config/"))
        .map((k) => NOMES_DE_CONFIG[k.slice(7)] || k.slice(7));
      return [
        meses.length && "meses: " + meses.join(", "),
        lanc && (lanc === 1 ? "1 lançamento" : lanc + " lançamentos"),
        conf.length && "configurações: " + conf.join(", "),
      ]
        .filter(Boolean)
        .join(" · ");
    };
    const novos = ks.filter((k) => !(k in existentes)),
      substituem = ks.filter((k) => k in existentes);
    return {
      ks,
      novos: { n: novos.length, texto: descreve(novos) },
      substituem: { n: substituem.length, texto: descreve(substituem) },
    };
  }
  let importacaoPendente = null;
  function fechaResumoDaImportacao() {
    importacaoPendente = null;
    $("bresumo").hidden = true;
    $("bresumo").innerHTML = "";
  }
  function mostraResumoDaImportacao(r) {
    const linha = (rotulo, x) =>
      x.n
        ? `<li><b>${esc(rotulo)}:</b> ${x.n} ${x.n === 1 ? "registro" : "registros"} (${esc(x.texto)})</li>`
        : "";
    $("bresumo").innerHTML =
      `${icone("info", "aviso__icone")}<div class="aviso__corpo"><h3 class="aviso__titulo" id="bres-t" tabindex="-1"><span class="aviso__nivel">Para saber:</span> Confira antes de importar</h3><p class="aviso__texto">O arquivo tem ${r.ks.length} ${r.ks.length === 1 ? "registro" : "registros"}. Nada foi gravado ainda.</p><ul>${linha("Novos", r.novos)}${linha("Já existem e serão substituídos pelos do arquivo", r.substituem)}</ul><p class="aviso__texto">O que não está no arquivo continua como está. Depois de importar, dá para desfazer.</p><div class="aviso__acoes"><button type="button" class="botao" id="bok">Importar ${r.ks.length} ${r.ks.length === 1 ? "registro" : "registros"}</button><button type="button" class="botao botao--discreto" id="bcancela">Cancelar</button></div></div>`;
    $("bresumo").hidden = false;
    $("bres-t").focus();
  }
  async function importar(file) {
    fechaResumoDaImportacao();
    if (!live()) {
      $("bmsg").textContent = "Seus dados ainda não carregaram.";
      return;
    }
    let j;
    try {
      j = JSON.parse(await file.text());
    } catch (e) {
      $("bmsg").textContent = "Esse arquivo não é um backup do painel.";
      return;
    }
    const docs = j && j.app === "painel-financeiro" && j.docs;
    if (!docs || typeof docs !== "object") {
      $("bmsg").textContent = "Esse arquivo não é um backup do painel.";
      return;
    }
    const probs = problemasDoBackup(docs);
    if (probs.length) {
      $("bmsg").textContent =
        `Nada foi importado: o arquivo tem ${probs.length} valor(es) fora do formato. Primeiro: ${probs[0]}.`;
      console.warn("Backup recusado:", probs);
      return;
    }
    const r = resumoDoBackup(docs, S.db.all());
    if (!r.ks.length) {
      $("bmsg").textContent = "Nada foi importado: o arquivo não tem registros do painel.";
      return;
    }
    importacaoPendente = { docs, ks: r.ks };
    $("bmsg").textContent = "";
    mostraResumoDaImportacao(r);
  }
  async function desfazerImportacao(feitos, antes) {
    for (const k of feitos) {
      if (k in antes) await S.db.put(k, antes[k]);
      else await S.db.doc(k).delete();
    }
    $("bmsg").textContent = "Importação desfeita: tudo voltou ao que era antes.";
  }
  async function gravarImportacao() {
    const p = importacaoPendente;
    if (!p || !live()) return;
    fechaResumoDaImportacao();
    const antes = S.db.all(),
      feitos = [],
      desfazer = () => desfazerImportacao(feitos, antes);
    $("bmsg").textContent = "Importando…";
    try {
      for (const k of p.ks) {
        await S.db.put(k, p.docs[k]);
        feitos.push(k);
      }
      undoMsg("bmsg", `Importados ${p.ks.length} registros.`, desfazer, 60000);
    } catch (e) {
      console.error("Importação:", e);
      undoMsg(
        "bmsg",
        "A importação parou no meio" +
          (e && e.message ? " (" + e.message + ")" : "") +
          ". Tente de novo: o que já entrou não duplica. Se preferir, desfaça o que já entrou.",
        desfazer,
        60000,
      );
    }
  }
  $("bresumo").addEventListener("click", (e) => {
    if (e.target.closest("#bok")) gravarImportacao();
    else if (e.target.closest("#bcancela")) {
      fechaResumoDaImportacao();
      $("bmsg").textContent = "Importação cancelada. Nada foi alterado.";
      $("bexp").focus();
    }
  });

  function undoMsg(id, t, fn, ms = 10000) {
    const el = $(id);
    el.textContent = t + " ";
    const b = document.createElement("button");
    b.type = "button";
    b.className = "botao botao--discreto";
    b.dataset.desfazer = "";
    b.textContent = "Desfazer";
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch (e) {
        // O botão fica, para dar para tentar de novo sem procurar onde.
        el.textContent = "Não deu para desfazer agora. ";
        b.textContent = "Tentar de novo";
        b.disabled = false;
        el.appendChild(b);
        clearTimeout(el._t);
        el._t = setTimeout(() => b.isConnected && b.remove(), ms);
      }
    };
    el.appendChild(b);
    clearTimeout(el._t);
    el._t = setTimeout(() => {
      if (b.isConnected) b.remove();
    }, ms);
  }
  document.addEventListener("keydown", (e) => {
    if (
      (e.key !== "ArrowLeft" && e.key !== "ArrowRight") ||
      e.target.closest("input,textarea,select") ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey
    )
      return;
    // A seta do teclado usa o seletor da tela que está aberta.
    const tela = document.querySelector("[data-view]:not([hidden])");
    const seta =
      tela &&
      tela.querySelector(
        e.key === "ArrowLeft"
          ? '[data-passo="-1"]'
          : e.key === "ArrowRight"
            ? '[data-passo="1"]'
            : null,
      );
    if (seta) seta.click();
  });
  // Apagar um lançamento na lista do Mês. A mensagem aparece ao lado da lista.
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del]");
    if (!b || !live()) return;
    const msg = "mlmsg";
    const old = S.lanc.find((x) => x.id === b.dataset.del);
    const parcelas =
      old && old.parcelamento
        ? ((S.comp && S.comp.parcelas) || []).find((p) => p.id === old.parcelamento)
        : null;
    try {
      await S.db.doc("lancamentos/" + b.dataset.del).delete();
      if (parcelas) await tiraParcelamento(parcelas.id);
      undoMsg(
        msg,
        "Lançamento “" +
          (old?.desc || "") +
          "” apagado" +
          (parcelas ? ", com as outras parcelas." : "."),
        async () => {
          if (!old) return;
          const c = Object.assign({}, old);
          delete c.id;
          await S.db.doc("lancamentos/" + old.id).set(c);
          if (parcelas) {
            const C = S.comp || { parcelas: [], fixos: [] };
            await S.db
              .doc("config/compromissos")
              .set({ ...C, parcelas: [...(C.parcelas || []), parcelas] });
          }
          $(msg).textContent = "Lançamento de volta.";
        },
      );
    } catch (err) {
      $(msg).textContent = naoSalvou(err, "Não deu para apagar agora. Tente de novo.");
    }
  });
  // Fechar o mês: marca os números como conferidos. Dá para desfazer.
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#mfechar") || !live()) return;
    const key = S.cur,
      antes = S.meses[key];
    if (!antes) return;
    const depois = Object.assign({}, antes, { previsto: false });
    delete depois.faltam;
    delete depois.aberto;
    try {
      await S.db.doc("meses/" + key).set(depois);
      undoMsg("mfmsg", cap(lab(key)) + " fechado.", async () => {
        await S.db.doc("meses/" + key).set(antes);
        $("mfmsg").textContent = "Voltou a ficar em aberto.";
      });
    } catch (err) {
      $("mfmsg").textContent = naoSalvou(err, "Não deu para fechar agora. Tente de novo.");
    }
  });
  // Notas do mês: salvar o texto e confirmar um item (tira a marca [CONFIRMAR] daquela linha).
  async function salvaNota(texto, mensagem) {
    const key = S.cur,
      antes = S.meses[key];
    if (!antes || !live()) return;
    try {
      await S.db.doc("meses/" + key).set(Object.assign({}, antes, { obs: texto }));
      delete rascunhoDaNota[key];
      undoMsg("mnmsg", mensagem, async () => {
        await S.db.doc("meses/" + key).set(antes);
        $("mnmsg").textContent = "Voltou ao que era antes.";
      });
    } catch (err) {
      $("mnmsg").textContent = naoSalvou(
        err,
        "Não deu para salvar agora. O que você escreveu continua na tela.",
      );
    }
  }
  // Marcar para confirmar: põe [CONFIRMAR] no começo da linha onde está o cursor. A linha só vai para
  // A confirmar depois de Salvar notas, como qualquer mudança na nota.
  $("mnota-marcar").addEventListener("click", () => {
    const campo = $("mnota"),
      texto = campo.value,
      cursor = campo.selectionStart ?? texto.length,
      inicio = texto.lastIndexOf("\n", cursor - 1) + 1,
      fim = texto.indexOf("\n", cursor) === -1 ? texto.length : texto.indexOf("\n", cursor);
    campo.focus();
    if (MARCA_DE_CONFIRMAR.test(texto.slice(inicio, fim))) {
      $("mnmsg").textContent = "Esta linha já está marcada para confirmar.";
      return;
    }
    const marca = "[CONFIRMAR] ";
    campo.value = texto.slice(0, inicio) + marca + texto.slice(inicio);
    campo.setSelectionRange(cursor + marca.length, cursor + marca.length);
    campo.dispatchEvent(new Event("input"));
  });
  $("mnota").addEventListener("input", () => {
    rascunhoDaNota[S.cur] = true;
    $("mnmsg").textContent =
      "Tem alterações que ainda não foram salvas. Use Salvar notas para não perder.";
  });
  $("mnota-form").addEventListener("submit", (e) => {
    e.preventDefault();
    salvaNota($("mnota").value.trim(), "Notas salvas.");
  });
  $("mconfirmar").addEventListener("change", (e) => {
    const i = e.target.dataset && e.target.dataset.confirmar;
    if (i === undefined) return;
    const linhas = String(S.meses[S.cur]?.obs || "").split("\n");
    linhas[+i] = linhas[+i].replace(MARCA_DE_CONFIRMAR, " ").trim();
    salvaNota(linhas.join("\n"), "Item confirmado.");
  });
  $("ff").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!live()) {
      $("fmsg").textContent = "Seus dados ainda não carregaram.";
      return;
    }
    const o = {};
    for (const [id] of FIELDS) {
      const v = parse($("f_" + id).value);
      if (Number.isNaN(v)) {
        const fx0 = FIELDS.find((x) => x[0] === id) || [id, "", id];
        $("fmsg").textContent =
          "“" + fx0[1] + " · " + fx0[2] + "” não parece um valor. Use só números, como 1234,56.";
        $("f_" + id).setAttribute("aria-invalid", "true");
        $("f_" + id).focus();
        return;
      }
      if (v !== null) o[id] = v;
    }
    const bancos = {};
    for (const id of CAMPOS_DE_ENTRADA) {
      const b = $("fb_" + id).value;
      if (b) bancos[id] = b;
    }
    if (Object.keys(bancos).length) o.bancos = bancos;
    o.previsto = $("f_prev").checked;
    o.obs = $("f_obs").value.trim();
    o.atualizadoEm = new Date().toISOString(); // gastos registrados depois disso ainda não estão no extrato
    const fa = $("f_falt")
      .value.split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    if (fa.length) o.faltam = fa;
    const key = S.cur,
      prev = S.meses[key] ? JSON.parse(JSON.stringify(S.meses[key])) : null,
      rascunho = rascunhos[key];
    if (prev && prev.aberto) o.aberto = true;
    if (prev && prev.revisao) o.revisao = prev.revisao; // a revisão do mês não se perde ao salvar os números
    delete rascunhos[key]; // some antes de gravar: a tela se redesenha assim que o dado chega
    try {
      await S.db.doc("meses/" + key).set(o);
      undoMsg("fmsg", cap(lab(key)) + " salvo.", async () => {
        prev ? await S.db.doc("meses/" + key).set(prev) : await S.db.doc("meses/" + key).delete();
        $("fmsg").textContent = "Voltou ao que era antes.";
      });
    } catch (err) {
      if (rascunho) {
        rascunhos[key] = rascunho;
        // Se mudou em outro aparelho, a tela já foi redesenhada com o que está no banco: o digitado volta por cima.
        if (S.cur === key) aplicaRascunho(key);
        atualizaStatusDoFormulario(key);
      }
      $("fmsg").textContent = naoSalvou(
        err,
        "Não deu para salvar agora. O que você digitou continua na tela.",
      );
    }
  });
  $("ffields").addEventListener("input", (e) => {
    e.target.removeAttribute("aria-invalid");
    guardaRascunho(S.cur, e.target);
    atualizaStatusDoFormulario(S.cur);
    $("fmsg").textContent = "";
  });
  $("ffields").addEventListener("click", (e) => {
    const b = e.target.closest("[data-usar]");
    if (!b) return;
    const campo = $(b.dataset.usar);
    campo.value = b.dataset.valor;
    campo.dispatchEvent(new Event("input", { bubbles: true })); // atualiza o rascunho e a contagem
    campo.focus();
  });
  $("fdescartar").addEventListener("click", () => {
    delete rascunhos[S.cur];
    $("fmsg").textContent = "Voltou ao que está salvo.";
    render();
  });
  /* Fechar a aba (ou recarregar) com algo digitado e ainda não salvo: o navegador pergunta antes. Vale para os
     números do Fechar o mês, as notas e um Registrar gasto começado. */
  const temAlgoPorSalvar = () =>
    Object.keys(rascunhos).length > 0 ||
    Object.values(rascunhoDaNota).some(Boolean) ||
    !!(
      S.reg &&
      !S.reg.editar &&
      (String(S.reg.campos.valor || "").trim() || String(S.reg.campos.desc || "").trim())
    );
  addEventListener("beforeunload", (e) => {
    if (!temAlgoPorSalvar()) return;
    e.preventDefault();
    e.returnValue = "";
  });
  /* Guardar, Resgatar e Dividir: o formulário abre no alto da Reserva. */
  let voltarPara = null; // o botão que abriu o formulário, para devolver o foco ao fechar
  function abreReserva(tipo, origem) {
    const objs = objetivos();
    const primeiro =
      tipo === "resgatar"
        ? (objs.find((o) => saldoDoObjetivo(o) > 0) || objs[0] || {}).id
        : (objs[0] || {}).id;
    S.resForm = {
      tipo,
      erros: {},
      campos: { valor: "", objetivo: primeiro || "", data: hojeISO(), partes: {} },
    };
    voltarPara = origem;
    render();
    const el = document.querySelector("#rform input, #rform button");
    if (el) el.focus();
    $("rform").scrollIntoView({ block: "nearest" });
  }
  function fechaReserva() {
    S.resForm = null;
    render();
    const alvo =
      voltarPara && voltarPara.isConnected
        ? voltarPara
        : document.querySelector('#racoes [data-reserva-form="guardar"]');
    if (alvo) alvo.focus();
  }
  function lerCamposDaReserva() {
    const c = S.resForm.campos,
      v = (id) => ($(id) ? $(id).value : undefined);
    if (v("rf-valor") !== undefined) c.valor = v("rf-valor");
    if (v("rf-objetivo") !== undefined) c.objetivo = v("rf-objetivo");
    if (v("rf-data") !== undefined) c.data = v("rf-data");
    for (const o of objetivos())
      if (v("rf-p-" + o.id) !== undefined) c.partes[o.id] = v("rf-p-" + o.id);
    return c;
  }
  const novoId = () =>
    crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2);
  async function gravaMovimentos(movs, texto) {
    const ids = movs.map(() => novoId());
    try {
      await Promise.all(movs.map((m, i) => S.db.doc("reserva/" + ids[i]).set(m)));
      S.resForm = null;
      render();
      undoMsg("rmsg", texto, async () => {
        await Promise.all(ids.map((id) => S.db.doc("reserva/" + id).delete()));
      });
      const alvo =
        voltarPara && voltarPara.isConnected
          ? voltarPara
          : document.querySelector('#racoes [data-reserva-form="guardar"]');
      if (alvo) alvo.focus();
    } catch (e) {
      S.resForm.erros = {
        geral: naoSalvou(e, "Não deu para salvar agora. Tente de novo."),
        valor: naoSalvou(e, "Não deu para salvar agora. Tente de novo."),
      };
      render();
    }
  }
  document.addEventListener("click", async (e) => {
    const abrir = e.target.closest("[data-reserva-form]");
    if (abrir) {
      if (S.resForm && S.resForm.tipo === abrir.dataset.reservaForm) return fechaReserva();
      return abreReserva(abrir.dataset.reservaForm, abrir);
    }
    if (e.target.closest("[data-cancelar-reserva]")) return fechaReserva();
    const apagar = e.target.closest("[data-apagar-mov]");
    if (apagar && live()) {
      const m = S.movs.find((x) => x.id === apagar.dataset.apagarMov);
      if (!m) return;
      const { id, ...dados } = m;
      const o = objetivos().find((x) => x.id === m.objetivo) || { nome: "o objetivo" };
      try {
        await S.db.doc("reserva/" + id).delete();
        undoMsg(
          "romsg",
          `Registro de ${brl(Math.abs(n(m.valor)))} em ${o.nome} apagado.`,
          async () => {
            await S.db.doc("reserva/" + id).set(dados);
          },
        );
      } catch (err) {
        $("romsg").textContent = naoSalvou(err, "Não deu para apagar agora. Tente de novo.");
      }
    }
  });
  document.addEventListener("input", (e) => {
    if (!S.resForm || !e.target.closest("[data-form-reserva]")) return;
    const c = lerCamposDaReserva();
    if (S.resForm.tipo === "dividir" && $("rf-resto")) {
      const sem = semObjetivo() || 0;
      const resto =
        sem - Object.values(c.partes).reduce((a, v) => a + (parse(v) > 0 ? parse(v) : 0), 0);
      $("rf-resto").textContent = textoDoResto(resto);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.resForm && e.target.closest("[data-form-reserva]")) {
      e.preventDefault();
      fechaReserva();
    }
  });
  document.addEventListener("submit", async (e) => {
    if (!e.target.closest("[data-form-reserva]") || !S.resForm) return;
    e.preventDefault();
    if (!live()) return;
    const F = S.resForm,
      c = lerCamposDaReserva(),
      erros = {};
    const mostra = (primeiro) => {
      F.erros = erros;
      render();
      const el = $(primeiro);
      if (el) el.focus();
    };
    if (F.tipo === "dividir") {
      const sem = semObjetivo() || 0,
        movs = [];
      let soma = 0,
        ruim = null;
      for (const o of objetivos()) {
        const t = String(c.partes[o.id] || "").trim();
        if (!t) continue;
        const v = parse(t);
        if (!(v >= 0)) {
          erros["p-" + o.id] = "Escreva um valor, como 250,00, ou deixe em branco.";
          ruim = ruim || "rf-p-" + o.id;
          continue;
        }
        if (v > 0) {
          soma += v;
          movs.push({ data: hojeISO(), objetivo: o.id, valor: v, tipo: "dividir" });
        }
      }
      if (ruim) return mostra(ruim);
      if (!movs.length) erros.geral = "Escreva quanto vai para pelo menos um objetivo.";
      else if (soma > sem + 0.005)
        erros.geral = `Isso passa ${brl(soma - sem)} do que está sem objetivo (${brl(sem)}).`;
      if (erros.geral) return mostra("rf-p-" + objetivos()[0].id);
      return gravaMovimentos(
        movs,
        `${brl(soma)} ${movs.length === 1 ? `foram para ${objetivos().find((o) => o.id === movs[0].objetivo).nome}` : `divididos entre ${movs.length} objetivos`}.`,
      );
    }
    const v = parse(c.valor),
      o = objetivos().find((x) => x.id === c.objetivo);
    if (!(v > 0)) erros.valor = "Escreva quanto, como 100,00.";
    else if (F.tipo === "resgatar" && o && v > saldoDoObjetivo(o) + 0.005)
      erros.valor = `${o.nome} tem ${brl(saldoDoObjetivo(o))}. Resgate até esse valor.`;
    if (!c.data) erros.data = "Escolha o dia.";
    else if (c.data > hojeISO()) erros.data = "Escolha hoje ou um dia que já passou.";
    else if (c.data < MIN + "-01") erros.data = `Os dados começam em ${porExtenso(MIN)}.`;
    if (Object.keys(erros).length) return mostra(erros.valor ? "rf-valor" : "rf-data");
    const resgatar = F.tipo === "resgatar";
    return gravaMovimentos(
      [{ data: c.data, objetivo: o.id, valor: resgatar ? -v : v, tipo: F.tipo }],
      resgatar ? `${brl(v)} resgatados de ${o.nome}.` : `${brl(v)} guardados em ${o.nome}.`,
    );
  });

  // Tira dos compromissos as parcelas de um gasto parcelado (pelo id do lançamento).
  async function tiraParcelamento(id) {
    const C = S.comp || { parcelas: [], fixos: [] };
    await S.db
      .doc("config/compromissos")
      .set({ ...C, parcelas: (C.parcelas || []).filter((p) => p.id !== id) });
  }
  /* ================= Atualizar dados =================
   O site lê no navegador os arquivos que o banco manda: OFX (formato padrão, igual em todos os bancos) e PDF
   (com a senha digitada na hora; a senha não é salva e não sai do aparelho). Painel à direita no computador e
   tela inteira no celular, como o Registrar gasto. Nada é gravado antes do Conferir.
   O OFX, o extrato e a fatura do Santander em PDF, a fatura do Inter em PDF e o extrato do Inter em CSV viram
   lançamentos; as contas de luz (Enel), gás (Comgás) e internet (Claro) viram compromissos. Formato que o site
   ainda não conhece: ele oferece "Copiar o texto sem números" (todo algarismo vira 9) para mandar a quem
   cuida do site.
   Fase 9: os extratos e as faturas também preenchem os números do Fechar o mês (Extratos e faturas). */
  const TITULOS_DOS_ARQUIVOS = ["Atualizar dados", "Arquivo com senha", "Conferir antes de gravar"];
  const NOME_DO_BANCO = { santander: "Santander", inter: "Inter", bb: "Banco do Brasil" };
  const MEIO_DO_BANCO = { santander: "Santander", inter: "Inter", bb: "BB" };
  const LIMITE_DO_ARQUIVO = 15 * 1024 * 1024;
  const semNumeros = (texto) => texto.replace(/\d/g, "9");
  const tipoDoArquivo = (f) => {
    const ext = (f.name.split(".").pop() || "").toLowerCase();
    if (ext === "pdf" || f.type === "application/pdf") return "pdf";
    if (ext === "ofx") return "ofx";
    if (ext === "csv" || f.type === "text/csv") return "csv";
    if ((f.type || "").startsWith("image/") || /^(jpe?g|png|heic|webp|gif)$/.test(ext))
      return "imagem";
    return "outro";
  };
  // O texto de um arquivo de texto. O OFX antigo diz no cabeçalho se usa a codificação do Windows.
  async function textoDoArquivo(f) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const cabeca = new TextDecoder("latin1").decode(bytes.slice(0, 400));
    const windows = /CHARSET:\s*(1252|ISO-8859-1)|ENCODING:\s*USASCII/i.test(cabeca);
    const texto = new TextDecoder(windows ? "windows-1252" : "utf-8").decode(bytes);
    // CSV salvo pelo Excel costuma vir na codificação do Windows: o acento vira "�" no UTF-8.
    return texto.includes("\uFFFD") ? new TextDecoder("windows-1252").decode(bytes) : texto;
  }

  /* ---- OFX: as transações, o banco e o período ---- */
  const BANCO_DO_CODIGO = { "033": "santander", "077": "inter", "001": "bb" };
  function lerOFX(texto) {
    if (!/<OFX>/i.test(texto) || !/<STMTTRN>/i.test(texto)) return null;
    const campo = (bloco, nome) => {
      const m = bloco.match(new RegExp("<" + nome + ">([^<\\r\\n]*)", "i"));
      return m ? m[1].trim() : "";
    };
    const dia = (v) =>
      /^\d{8}/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : "";
    const numeroOFX = (v) => {
      const s = String(v).trim();
      return Number(
        s.includes(",") && !s.includes(".") ? s.replace(",", ".") : s.replace(/,/g, ""),
      );
    };
    const codigo = campo(texto, "BANKID")
      .replace(/^0+(?=\d{3})/, "")
      .padStart(3, "0");
    const org = (campo(texto, "ORG") + " " + campo(texto, "FID")).toUpperCase();
    const banco =
      BANCO_DO_CODIGO[codigo] ||
      (/SANTANDER/.test(org)
        ? "santander"
        : /\bINTER\b/.test(org)
          ? "inter"
          : /BANCO DO BRASIL|\bBB\b/.test(org)
            ? "bb"
            : null);
    const transacoes = texto
      .split(/<STMTTRN>/i)
      .slice(1)
      .map((b) => b.split(/<\/STMTTRN>/i)[0])
      .map((b) => ({
        fitid: campo(b, "FITID"),
        data: dia(campo(b, "DTPOSTED")),
        valor: numeroOFX(campo(b, "TRNAMT")),
        desc: (campo(b, "MEMO") || campo(b, "NAME")).replace(/\s+/g, " ").trim() || "Sem descrição",
      }))
      .filter((x) => x.data && Number.isFinite(x.valor) && x.valor !== 0);
    if (!transacoes.length) return null;
    const datas = transacoes.map((x) => x.data).sort();
    const saldo = texto.split(/<LEDGERBAL>/i)[1];
    const saldoFinal =
      saldo && Number.isFinite(numeroOFX(campo(saldo, "BALAMT"))) && dia(campo(saldo, "DTASOF"))
        ? { valor: numeroOFX(campo(saldo, "BALAMT")), data: dia(campo(saldo, "DTASOF")) }
        : null;
    return {
      banco,
      saldoFinal,
      cartao: /<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i.test(texto),
      inicio: dia(campo(texto, "DTSTART")) || datas[0],
      fim: dia(campo(texto, "DTEND")) || datas[datas.length - 1],
      transacoes,
    };
  }
  const periodo = (ini, fim) => {
    const d = (x) => `${+x.slice(8, 10)} de ${nomeDoMes(x.slice(0, 7))}`;
    return ini.slice(0, 7) === fim.slice(0, 7)
      ? `${+ini.slice(8, 10)} a ${d(fim)}`
      : `${d(ini)} a ${d(fim)}`;
  };
  const diasEntre = (a, b) => Math.abs((new Date(a + "T12:00") - new Date(b + "T12:00")) / 864e5);

  /* ---- Extratos e faturas em PDF e CSV. Cada leitor devolve o mesmo formato do OFX (banco, cartão, período e
     transações com o sinal do OFX: gasto negativo, entrada positiva), para o Conferir tratar tudo igual.
     "totais" são os números que o próprio documento diz: o Conferir compara com a soma das linhas lidas.
     "titular" é o nome lido do documento, só na memória do navegador: serve para achar o PIX para você mesma. */
  const DINHEIRO = /\d{1,3}(?:\.\d{3})*,\d{2}/;
  const reais = (s) => Number(String(s).replace(/\./g, "").replace(",", "."));
  const MESES_POR_EXTENSO = [
    "janeiro",
    "fevereiro",
    "marco",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];
  // "nov", "novembro" (sem acento) → "11"
  const mesDoNome = (nome) => {
    const i = MESES_POR_EXTENSO.findIndex((m) => m.startsWith(String(nome).slice(0, 3)));
    return i < 0 ? "" : pad2(i + 1);
  };
  const ultimoDia = (k) => {
    const [y, m] = k.split("-").map(Number);
    return `${k}-${pad2(new Date(y, m, 0).getDate())}`;
  };
  // Linhas que o PDF repete em toda página (cabeçalho e rodapé do Santander) e não são lançamentos.
  const linhaDePagina = (s) =>
    /^--- pagina|^extrato_pf|^balp_|^pagina: ?\d|^extrato consolidado|^data \| descricao|^data descricao/.test(
      s,
    );

  // Extrato da conta do Santander ("Extrato Consolidado Inteligente"), um mês por arquivo.
  function lerExtratoSantander(texto) {
    const linhas = texto.split("\n").map((l) => l.trim()),
      sem = linhas.map(semAcento);
    if (
      !sem.some((l) => l.startsWith("extrato consolidado")) ||
      !sem.some((l) => l.includes("santander"))
    )
      return null;
    const mesAno = sem
      .map((l) =>
        l.match(new RegExp(`(?:^|resumo - )(${MESES_POR_EXTENSO.join("|")})\\/(\\d{4})$`)),
      )
      .find(Boolean);
    const inicioMov = sem.findIndex((l) => l === "movimentacao");
    if (!mesAno || inicioMov < 0) return null;
    const k = `${mesAno[2]}-${mesDoNome(mesAno[1])}`;
    const total = (rotulo) => {
      const l = sem.find((x) => x.includes(rotulo));
      const m = l && l.match(new RegExp(`${rotulo}\\s*\\|?\\s*(${DINHEIRO.source})`));
      return m ? reais(m[1]) : null;
    };
    const iNome = sem.findIndex((l) => l === "nome");
    const transacoes = [],
      saldos = [];
    let data = "",
      ultima = null;
    for (let i = inicioMov + 1; i < linhas.length; i++) {
      const s = sem[i];
      if (
        /^saldos por periodo|^debito automatico em conta|^comprovantes de pagamento|^se voce nao tem limite/.test(
          s,
        )
      )
        break;
      if (!s || linhaDePagina(s) || s === `${mesAno[1]}/${mesAno[2]}`) continue;
      if (/^saldo (em|anterior)\b/.test(s)) {
        const m = linhas[i].match(new RegExp(`(${DINHEIRO.source})(-?)\\s*$`));
        if (m) saldos.push((m[2] ? -1 : 1) * reais(m[1]));
        ultima = null;
        continue;
      }
      let l = linhas[i];
      const dia = l.match(/^(\d{2})\/(\d{2})(?:\s*\|\s*|\s+)(?!\d{2}:\d{2})/);
      const fim = l.match(
        new RegExp(
          `(?:^|[\\s|])(${DINHEIRO.source})(-?)(?:\\s*\\|?\\s*(?:${DINHEIRO.source})-?)?\\s*$`,
        ),
      );
      if (!fim) {
        // Linha de detalhe: o nome de quem recebeu o PIX, a empresa do débito. CNPJ, período e hora não entram.
        if (
          ultima &&
          !ultima.detalhe &&
          !/^cnpj\b|^cpf\b|^periodo:|^\d{2}\/\d{2}\s+\d{2}:\d{2}/.test(s)
        ) {
          ultima.desc += " " + l.replace(/\s*\|\s*/g, " ");
          ultima.detalhe = true;
        }
        continue;
      }
      if (dia) {
        const ano = +dia[2] > +k.slice(5) ? +mesAno[2] - 1 : +mesAno[2];
        data = `${ano}-${dia[2]}-${dia[1]}`;
        l = l.slice(dia[0].length);
      }
      if (!data) continue;
      const desc = l
        .slice(0, l.length - fim[0].length)
        .replace(/[\s|]*(?:-|\d{4,})?[\s|]*$/, "")
        .replace(/\s*\|\s*/g, " ")
        .trim();
      ultima = {
        fitid: "",
        data,
        valor: (fim[2] ? -1 : 1) * reais(fim[1]),
        desc: desc || "Sem descrição",
      };
      transacoes.push(ultima);
    }
    transacoes.forEach((t) => delete t.detalhe);
    return {
      banco: "santander",
      cartao: false,
      inicio: `${k}-01`,
      fim: ultimoDia(k),
      transacoes: transacoes.filter((t) => t.valor),
      totais: { entradas: total("total de creditos"), saidas: total("total de debitos") },
      saldos: saldos.length ? { inicio: saldos[0], fim: saldos[saldos.length - 1] } : null,
      titular: iNome >= 0 ? linhas[iNome + 1] || "" : "",
    };
  }

  // Fatura do cartão do Santander. As compras vêm em duas colunas por página: cada linha pode ter mais de uma.
  function lerFaturaSantander(texto) {
    const linhas = texto.split("\n").map((l) => l.trim()),
      sem = linhas.map(semAcento);
    const ini = sem.findIndex((l) => l.startsWith("detalhamento da fatura"));
    const iTotal = sem.findIndex((l) => l.includes("total a pagar") && l.includes("vencimento"));
    if (ini < 0 || iTotal < 0 || !sem.some((l) => l.includes("santander"))) return null;
    const venc = (linhas[iTotal + 1] || "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (!venc) return null;
    const aPagar = (linhas[iTotal + 1] || "").match(new RegExp(`R\\$\\s*(${DINHEIRO.source})`));
    const vence = `${venc[3]}-${venc[2]}-${venc[1]}`,
      mes = vence.slice(0, 7);
    let fimDet = sem.findIndex((l, i) => i > ini && l.startsWith("resumo da fatura"));
    if (fimDet < 0) fimDet = linhas.length;
    const ITEM = new RegExp(
      `(?<![\\d/.,])(\\d{2})\\/(\\d{2})\\s+([^|]*?[^\\s|])\\s*(?:\\|\\s*)?(?:(\\d{2})\\/(\\d{2})\\s*(?:\\|\\s*)?)?(-?)(${DINHEIRO.source})(?![\\d/])`,
      "g",
    );
    const transacoes = [];
    for (let i = ini + 1; i < fimDet; i++) {
      if (linhaDePagina(sem[i])) continue;
      for (const m of linhas[i].matchAll(ITEM)) {
        const ano = +m[2] > +venc[2] ? +venc[3] - 1 : +venc[3];
        const parcela = m[4] ? ` (parcela ${+m[4]} de ${+m[5]})` : "";
        // Compra é gasto (negativo, como no OFX); pagamento e estorno vêm com "-" e são positivos.
        transacoes.push({
          fitid: "",
          data: `${ano}-${m[2]}-${m[1]}`,
          valor: (m[6] ? 1 : -1) * reais(m[7]),
          desc: m[3].replace(/\s+/g, " ") + parcela,
          mes,
          parcela: !!parcela,
        });
      }
    }
    const total = (rotulo) => {
      const l = sem.find((x, i) => i >= fimDet && x.includes(rotulo));
      const m = l && l.match(new RegExp(`${rotulo}\\s*\\|?\\s*(${DINHEIRO.source})`));
      return m ? reais(m[1]) : null;
    };
    const somaOuNada = (...v) => (v.some((x) => x === null) ? null : v.reduce((s, x) => s + x, 0));
    const datas = transacoes
      .filter((t) => !t.parcela && t.valor < 0)
      .map((t) => t.data)
      .sort();
    return {
      banco: "santander",
      cartao: true,
      vence,
      totalAPagar: aPagar ? reais(aPagar[1]) : null,
      inicio: datas[0] || vence,
      fim: datas[datas.length - 1] || vence,
      transacoes: transacoes.filter((t) => t.valor),
      totais: {
        saidas: somaOuNada(
          total("total despesas/debitos no brasil"),
          total("total despesas/debitos no exterior"),
        ),
        entradas: somaOuNada(total("total de pagamentos"), total("total de creditos")),
      },
    };
  }

  // Fatura do cartão do Inter. Cada compra é uma linha "21 de nov. 2026 | DESCRIÇÃO | beneficiário | R$ 23,50";
  // pagamento e estorno vêm com "+". As compras parceladas da "Próxima fatura" não entram.
  function lerFaturaInter(texto) {
    const linhas = texto.split("\n").map((l) => l.trim()),
      sem = linhas.map(semAcento);
    const ini = sem.findIndex((l) => l.startsWith("despesas da fatura"));
    if (
      ini < 0 ||
      !sem.some((l) => /bancointer|banco inter\b|conta inter\b|app do inter\b/.test(l))
    )
      return null;
    const DATA = /(\d{2})\/(\d{2})\/(\d{4})/;
    // Vencimento: a data na linha de "Data de Vencimento"; senão, a do cabeçalho de cada página
    // ("0000****0000 | vencimento | total").
    const iVenc = sem.findIndex((l) => l.startsWith("data de vencimento"));
    const cabecalho = linhas.find((l) => /\*{4}\d{4}\s*\|\s*\d{2}\/\d{2}\/\d{4}/.test(l));
    const venc =
      [linhas[iVenc], linhas[iVenc + 1], linhas[iVenc + 2]]
        .map((l) => iVenc >= 0 && l && l.match(DATA))
        .find(Boolean) ||
      (cabecalho && cabecalho.match(DATA));
    if (!venc) return null;
    const vence = `${venc[3]}-${venc[2]}-${venc[1]}`,
      mes = vence.slice(0, 7);
    // O valor em reais da primeira linha que começa com o rótulo e tem valor (o cabeçalho
    // "DESPESAS DO MÊS | VALOR ANTECIPADO | FATURA ATUAL" não tem).
    const REAIS = new RegExp(`r\\$\\s*(${DINHEIRO.source})`);
    const valorDe = (rotulo) => {
      const m = sem.map((x) => x.startsWith(rotulo) && x.match(REAIS)).find(Boolean);
      return m ? reais(m[1]) : null;
    };
    let fim = sem.findIndex((l, i) => i > ini && l.startsWith("proxima fatura"));
    if (fim < 0) fim = linhas.length;
    const ITEM = new RegExp(
      `^(\\d{1,2}) de ([a-z]{3})\\.?\\s+(\\d{4})\\s*\\|?\\s*(.*?)\\s*\\|?\\s*(\\+)?\\s*r\\$\\s*(${DINHEIRO.source})$`,
    );
    const transacoes = [];
    for (let i = ini + 1; i < fim; i++) {
      const m = sem[i].match(ITEM);
      if (!m || !mesDoNome(m[2])) continue;
      // A descrição sai da linha original (com maiúsculas e acentos): tudo entre a data e o valor.
      const meio = linhas[i]
        .replace(/^\d{1,2} de [^\s|]+\s+\d{4}\s*\|?\s*/, "")
        .replace(/\s*\|?\s*\+?\s*R\$\s*[\d.,]+$/, "");
      const partes = meio
        .split("|")
        .map((x) => x.trim())
        .filter((x) => x && x !== "-");
      let desc = partes.join(" ").replace(/\s+-$/, "").replace(/\s+/g, " ");
      const parc = desc.match(/\s*\(parcela (\d+) de (\d+)\)/i);
      if (parc) desc = desc.replace(parc[0], "") + ` (parcela ${+parc[1]} de ${+parc[2]})`;
      // Compra é gasto (negativo, como no OFX); pagamento e estorno ("+") são positivos.
      transacoes.push({
        fitid: "",
        data: `${m[3]}-${mesDoNome(m[2])}-${pad2(+m[1])}`,
        valor: (m[5] ? 1 : -1) * reais(m[6]),
        desc: desc || "Sem descrição",
        mes,
        parcela: !!parc,
      });
    }
    const datas = transacoes
      .filter((t) => !t.parcela && t.valor < 0)
      .map((t) => t.data)
      .sort();
    // Juros e encargos entram na fatura sem uma linha própria: viram um lançamento, para a soma bater.
    const despesas = valorDe("despesas do mes"),
      juros = valorDe("valor total de juros e encargos");
    if (juros > 0 && !transacoes.some((t) => /juros|encargo|\biof\b/i.test(t.desc)))
      transacoes.push({
        fitid: "",
        data: vence,
        valor: -juros,
        desc: "Juros e encargos da fatura",
        mes,
        parcela: false,
      });
    const doCabecalho = cabecalho && semAcento(cabecalho).match(REAIS);
    const aPagar = valorDe("fatura atual") ?? (doCabecalho ? reais(doCabecalho[1]) : null);
    return {
      banco: "inter",
      cartao: true,
      vence,
      totalAPagar: aPagar,
      inicio: datas[0] || vence,
      fim: datas[datas.length - 1] || vence,
      transacoes: transacoes.filter((t) => t.valor),
      totais: { saidas: despesas === null ? null : despesas + (juros || 0) },
    };
  }

  // Extrato da conta em CSV no formato do Inter ("Data Lançamento;Histórico;Descrição;Valor;Saldo").
  // O arquivo não diz o banco: o Conferir pergunta, já com o Inter marcado.
  function lerCSVInter(texto) {
    const linhas = texto.split(/\r?\n/).map((l) => l.trim());
    const iCab = linhas.findIndex((l) =>
      /^data lancamento;historico;descricao;valor;saldo/.test(
        semAcento(l).replace(/\s*;\s*/g, ";"),
      ),
    );
    if (iCab < 0) return null;
    const per = linhas
      .slice(0, iCab)
      .map((l) => l.match(/(\d{2})\/(\d{2})\/(\d{4})\s*a\s*(\d{2})\/(\d{2})\/(\d{4})/))
      .find(Boolean);
    const transacoes = [];
    let titular = "";
    for (const l of linhas.slice(iCab + 1)) {
      const c = l.split(";").map((x) => x.trim());
      const d = (c[0] || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      const v = (c[3] || "").match(new RegExp(`^(-?)(${DINHEIRO.source}|\\d+,\\d{2})$`));
      if (!d || !v) continue;
      const desc = [c[1], c[2]].filter(Boolean).join(" ").replace(/\s+/g, " ");
      const saldo = (c[4] || "").match(new RegExp(`^(-?)(${DINHEIRO.source}|\\d+,\\d{2})$`));
      // "Pagamento Fatura - NOME": o nome no cartão é o da dona da conta.
      const dono = desc.match(/pagamento fatura\s*-\s*(.+)$/i);
      if (dono) titular = dono[1];
      transacoes.push({
        fitid: "",
        data: `${d[3]}-${d[2]}-${d[1]}`,
        valor: (v[1] ? -1 : 1) * reais(v[2]),
        desc: desc || "Sem descrição",
        ...(saldo ? { saldo: (saldo[1] ? -1 : 1) * reais(saldo[2]) } : {}),
      });
    }
    if (!transacoes.length) return null;
    const datas = transacoes.map((t) => t.data).sort();
    return {
      banco: null,
      bancoProvavel: "inter",
      cartao: false,
      inicio: per ? `${per[3]}-${per[2]}-${per[1]}` : datas[0],
      fim: per ? `${per[6]}-${per[5]}-${per[4]}` : datas[datas.length - 1],
      transacoes: transacoes.filter((t) => t.valor),
      titular,
    };
  }

  // O que fica de fora do extrato da conta: o pagamento da fatura (os gastos do cartão vêm da fatura) e o
  // dinheiro que vai para outra conta sua. O nome vem do próprio documento.
  const pagamentoDeFatura = (desc) =>
    /\bpag(amento|to)?\.? (de |da )?(cartao|fatura)\b/.test(semAcento(desc));
  const soLetras = (t) =>
    semAcento(t)
      .replace(/[^a-z]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  function paraVoceMesma(desc, titular) {
    const nome = soLetras(titular);
    if (!nome || nome.split(" ").length < 2) return false;
    const resto = soLetras(desc).replace(
      /^(pix|ted|doc|transf[a-z]*)( (enviad[oa]|recebid[oa]|para|de|entre contas))*\s*/,
      "",
    );
    if (resto.length >= 8 && nome.startsWith(resto)) return true;
    const r = resto.split(" "),
      p = nome.split(" ");
    return r.length >= 2 && r[0] === p[0] && r[r.length - 1] === p[p.length - 1];
  }

  /* ---- Conta de luz da Enel (São Paulo). Lida pelo texto do PDF: a linha de títulos
     "REFERÊNCIA | DATA DE VENCIMENTO | VALOR DO DOCUMENTO" e, logo abaixo, os valores.
     "Débito Automático BANCO X" diz de qual conta ela sai sozinha. ---- */
  const CONTA_DO_DEBITO = [
    [/^santander/, "Conta Santander"],
    [/^inter\b/, "Conta Inter"],
    [/^do brasil/, "Conta BB"],
  ];
  function lerContaDeLuz(texto) {
    const linhas = texto.split("\n"),
      sem = linhas.map(semAcento);
    if (!sem.some((l) => /\benel\b/.test(l))) return null;
    const i = sem.findIndex(
      (l) => l.includes("data de vencimento") && l.includes("valor do documento"),
    );
    if (i < 0 || !linhas[i + 1]) return null;
    // Pela forma de cada valor, sem depender das colunas: as datas (dia/mês/ano) vêm na ordem dos títulos,
    // a referência é o mês/ano sozinho e o valor vem depois do "R$".
    const valores = linhas[i + 1],
      datas = [...valores.matchAll(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g)],
      titulosDeData = ["data de emissao", "data de vencimento"]
        .filter((t) => sem[i].includes(t))
        .sort((a, b) => sem[i].indexOf(a) - sem[i].indexOf(b));
    const vence = datas[titulosDeData.indexOf("data de vencimento")],
      ref = valores.replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, " ").match(/\b(\d{2})\/(\d{4})\b/),
      valor = parse((valores.match(/R\$\s*([\d.]+,\d{2})/) || [])[1] || "");
    if (!ref || !vence || !(valor > 0)) return null;
    // "Sua conta não está em débito automático?" aparece em toda conta: vale só "Débito Automático BANCO ...".
    const debito = sem.map((l) => l.match(/debito automatico banco (.+)/)).find(Boolean);
    const conta = debito && CONTA_DO_DEBITO.find(([r]) => r.test(debito[1].trim()));
    return {
      tipo: "luz",
      empresa: "Enel",
      ref: `${ref[2]}-${ref[1]}`,
      vence: `${vence[3]}-${vence[2]}-${vence[1]}`,
      valor,
      meio: conta ? conta[1] : "",
      debito: !!debito,
    };
  }
  /* ---- Conta de gás da Comgás. Embaixo, "Mês de Referência | Vencimento | Valor Total a Pagar" e, numa das
     linhas seguintes, "nov/2026 | 05.12.2026 | R$ 99,99". Diz que é débito automático, mas não diz o banco. ---- */
  function lerContaDeGas(texto) {
    const sem = texto.split("\n").map(semAcento);
    if (!sem.some((l) => /\bcomgas\b|companhia de gas de sao paulo/.test(l))) return null;
    const i = sem.findIndex(
      (l) =>
        l.includes("mes de referencia") && l.includes("vencimento") && l.includes("valor total"),
    );
    if (i < 0) return null;
    const linha = sem
      .slice(i + 1, i + 4)
      .find((l) => /\d{2}[./]\d{2}[./]\d{4}/.test(l) && /r\$\s*[\d.]+,\d{2}/.test(l));
    if (!linha) return null;
    const vence = linha.match(/(\d{2})[./](\d{2})[./](\d{4})/),
      valor = reais(linha.match(/r\$\s*([\d.]+,\d{2})/)[1]),
      ref =
        linha.match(/\b([a-z]{3})\/(\d{4})\b/) ||
        sem.map((l) => l.match(/mes ref\.?\s*([a-z]{3})\/(\d{4})/)).find(Boolean);
    if (!ref || !mesDoNome(ref[1]) || !(valor > 0)) return null;
    // O carimbo "DÉBITO AUTOMÁTICO" no fim da conta (o "Para cadastramento em Débito Automático" vem em toda conta).
    const debito = sem.some(
      (l, k) =>
        (l === "debito" && sem[k + 1] === "automatico") ||
        /debito automatico conta de gas .*liquidada/.test(l),
    );
    return {
      tipo: "gas",
      empresa: "Comgás",
      ref: `${ref[2]}-${mesDoNome(ref[1])}`,
      vence: `${vence[3]}-${vence[2]}-${vence[1]}`,
      valor,
      meio: "",
      debito,
    };
  }
  /* ---- Conta de internet da Claro (NET). Embaixo, "Mês Referência | Vencimento | Valor" e, logo abaixo,
     "... | Novembro/2026 05/12/2026 | 99,99". "Forma de Pagamento" diz se é boleto ou débito automático. ---- */
  function lerContaDeInternet(texto) {
    const sem = texto.split("\n").map(semAcento);
    if (
      !sem.some((l) => /\bclaro\b/.test(l)) ||
      !sem.some((l) => /net ?servicos|claro nxt|claro\.com\.br/.test(l))
    )
      return null;
    let ref, vence, valor;
    const i = sem.findIndex(
      (l) => l.includes("mes referencia") && l.includes("vencimento") && l.includes("valor"),
    );
    const linha = i >= 0 ? sem[i + 1] || "" : "";
    const r = linha.match(new RegExp(`\\b(${MESES_POR_EXTENSO.join("|")})[/ ](\\d{4})\\b`));
    const v = linha.match(/(\d{2})\/(\d{2})\/(\d{4})/),
      d = linha.match(/([\d.]+,\d{2})\s*$/);
    if (r && v && d) [ref, vence, valor] = [`${r[2]}-${mesDoNome(r[1])}`, v, reais(d[1])];
    else {
      // A nota fiscal: "Código cliente | Vencimento | Valor Total" e "Competência | Referência" (MM/AAAA).
      const j = sem.findIndex((l) => l.includes("vencimento") && l.includes("valor total"));
      const k = sem.findIndex((l) => l.includes("competencia") && l.includes("referencia"));
      const lv = j >= 0 ? sem[j + 1] || "" : "",
        lr = k >= 0 ? sem[k + 1] || "" : "";
      const v2 = lv.match(/(\d{2})\/(\d{2})\/(\d{4})/),
        d2 = lv.match(/r\$\s*([\d.]+,\d{2})/),
        r2 = lr.match(/(\d{2})\/(\d{4})\s*$/);
      if (!v2 || !d2 || !r2) return null;
      [ref, vence, valor] = [`${r2[2]}-${r2[1]}`, v2, reais(d2[1])];
    }
    if (!(valor > 0)) return null;
    const iForma = sem.findIndex((l) => l.includes("forma de pagamento"));
    const debito = iForma >= 0 && /debito automatico/.test(sem[iForma + 1] || "");
    const encargos = sem
      .map((l) => l.match(/total cobrancas adicionais\s*\|?\s*([\d.]+,\d{2})/))
      .find(Boolean);
    return {
      tipo: "internet",
      empresa: "Claro",
      ref,
      vence: `${vence[3]}-${vence[2]}-${vence[1]}`,
      valor,
      meio: "",
      debito,
      encargos: encargos ? reais(encargos[1]) : 0,
    };
  }
  const lerContaDaCasa = (texto) =>
    lerContaDeLuz(texto) || lerContaDeGas(texto) || lerContaDeInternet(texto);
  // Cada conta da casa: o nome dela e como achar a conta fixa que ela substitui (o site confere).
  const TIPOS_DE_CONTA = {
    luz: { nome: "conta de luz", fixo: /\b(luz|energia|enel)\b/ },
    gas: { nome: "conta de gás", fixo: /\b(gas|comgas)\b/ },
    internet: { nome: "conta de internet", fixo: /\b(internet|claro|net|fibra|wi ?fi)\b/ },
  };
  const tipoDaConta = (c) => TIPOS_DE_CONTA[c.tipo || "luz"];
  const contasDaCasa = () => (S.comp && Array.isArray(S.comp.contas) ? S.comp.contas : []);
  const fixoDaConta = (c) =>
    ((S.comp && S.comp.fixos) || []).find((x) => tipoDaConta(c).fixo.test(semAcento(x.item))) ||
    null;
  const diaEMes = (iso) => `${+iso.slice(8, 10)} de ${nomeDoMes(iso.slice(0, 7))}`;

  /* ---- PDF: abre com o pdf.js (só quando a pessoa escolhe um PDF) e monta as linhas como aparecem na página ---- */
  let pdfjs = null;
  async function carregaPdfjs() {
    if (!pdfjs) {
      pdfjs = await import(new URL("vendor/pdfjs/pdf.min.mjs", location.href).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "vendor/pdfjs/pdf.worker.min.mjs",
        location.href,
      ).href;
    }
    return pdfjs;
  }
  // Devolve o texto, linha a linha, com " | " entre colunas. Senha errada ou faltando: erro com o código do pdf.js.
  async function textoDoPdf(bytes, senha) {
    const lib = await carregaPdfjs();
    const tarefa = lib.getDocument({
      data: bytes.slice(0), // o pdf.js toma posse da cópia; o original fica para tentar de novo
      password: senha,
      isEvalSupported: false,
    });
    const linhas = [];
    try {
      const pdf = await tarefa.promise;
      for (let p = 1; p <= pdf.numPages; p++) {
        const itens = (await (await pdf.getPage(p)).getTextContent()).items
          .filter((i) => i.str && i.str.trim())
          .map((i) => ({
            x: i.transform[4],
            y: i.transform[5],
            fim: i.transform[4] + i.width,
            s: i.str.trim(),
          }))
          .sort((a, b) => b.y - a.y || a.x - b.x);
        const grupos = [];
        for (const it of itens) {
          const g = grupos[grupos.length - 1];
          if (g && Math.abs(g.y - it.y) <= 2) g.itens.push(it);
          else grupos.push({ y: it.y, itens: [it] });
        }
        if (pdf.numPages > 1) linhas.push(`--- página ${p} ---`);
        for (const g of grupos) {
          g.itens.sort((a, b) => a.x - b.x);
          let linha = "";
          g.itens.forEach((it, i) => {
            if (i) linha += it.x - g.itens[i - 1].fim > 8 ? " | " : " ";
            linha += it.s;
          });
          linhas.push(linha);
        }
      }
    } finally {
      tarefa.destroy(); // fecha o arquivo, com senha certa ou errada
    }
    return linhas.join("\n");
  }

  /* ---- Ler o que a pessoa escolheu ---- */
  async function leArquivo(a, f) {
    if (f.size > LIMITE_DO_ARQUIVO)
      return Object.assign(a, { estado: "erro", meta: "Arquivo grande demais (mais de 15 MB)." });
    if (a.tipo === "imagem")
      return Object.assign(a, {
        estado: "erro",
        meta: "É uma imagem, sem texto para ler.",
        imagem: true,
      });
    if (a.tipo === "outro")
      return Object.assign(a, {
        estado: "erro",
        meta: "Eu ainda não sei ler este tipo de arquivo. Use um PDF, OFX ou CSV.",
      });
    if (a.tipo === "ofx") {
      const ofx = lerOFX(await textoDoArquivo(f));
      if (!ofx)
        return Object.assign(a, {
          estado: "erro",
          meta: "Não consegui ler este OFX: não achei nenhuma transação. Confira se é o extrato do mês certo.",
        });
      return Object.assign(a, { estado: "lido", ofx });
    }
    if (a.tipo === "csv") {
      const texto = await textoDoArquivo(f);
      const csv = lerCSVInter(texto);
      if (csv) return Object.assign(a, { estado: "lido", ofx: csv });
      return Object.assign(a, {
        estado: "nao-sei",
        texto,
        meta: "Eu ainda não conheço este CSV.",
      });
    }
    a.bytes = new Uint8Array(await f.arrayBuffer());
    return abrePdf(a);
  }
  async function abrePdf(a, senha) {
    try {
      const texto = await textoDoPdf(a.bytes, senha);
      a.bytes = null; // aberto: não precisa mais guardar o arquivo
      const extrato =
        lerExtratoSantander(texto) || lerFaturaSantander(texto) || lerFaturaInter(texto);
      if (extrato) return Object.assign(a, { estado: "lido", ofx: extrato, meta: "" });
      const conta = lerContaDaCasa(texto);
      if (conta) return Object.assign(a, { estado: "lido", conta, meta: "" });
      if (!texto.trim())
        return Object.assign(a, {
          estado: "erro",
          meta: "Este PDF não tem texto: parece uma imagem escaneada.",
        });
      return Object.assign(a, {
        estado: "nao-sei",
        texto,
        meta: "Eu ainda não sei ler o formato deste banco.",
      });
    } catch (e) {
      if (e && e.name === "PasswordException")
        return Object.assign(a, {
          estado: "senha",
          meta: "PDF com senha",
          senhaErrada: e.code === 2 && senha !== undefined,
        });
      a.bytes = null;
      return Object.assign(a, { estado: "erro", meta: "Não consegui abrir este PDF." });
    }
  }
  async function recebeArquivos(lista) {
    const A = S.arq;
    if (!A) return;
    const novos = [...lista].map((f) => ({
      id: novoId(),
      nome: f.name,
      tipo: tipoDoArquivo(f),
      estado: "lendo",
      meta: "Lendo…",
      f,
    }));
    A.arquivos.push(...novos);
    A.erro = "";
    arquivosPainel();
    for (const a of novos) {
      try {
        await leArquivo(a, a.f);
      } catch (e) {
        Object.assign(a, { estado: "erro", meta: "Não consegui ler este arquivo." });
      }
      delete a.f;
      if (S.arq === A) arquivosPainel();
    }
    const msg = S.arq === A && $("arq-msg"); // só existe no passo 1
    if (msg) msg.textContent = plural(novos.length, "arquivo lido", "arquivos lidos") + ".";
  }

  /* ---- Conferir: o que cada OFX traz, o que já estava no painel e a categoria de cada gasto novo ---- */
  function analisaOFX(a) {
    const A = S.arq,
      banco = A.bancos[a.id] || a.ofx.banco || a.ofx.bancoProvavel;
    if (!banco) return { banco: null };
    // O nome da dona da conta: do próprio arquivo ou de outro arquivo aberto junto.
    const titular =
      a.ofx.titular ||
      (prontos().find((x) => x.ofx && x.ofx.titular) || { ofx: {} }).ofx.titular ||
      "";
    const meio = (a.ofx.cartao ? "Cartão " : "Conta ") + MEIO_DO_BANCO[banco];
    const usados = new Set(),
      vistos = {};
    const novos = [],
      ja = [],
      juntar = [];
    let entradas = 0,
      qtdEntradas = 0,
      antigas = 0;
    const faturas = { qtd: 0, valor: 0 },
      transferencias = { qtd: 0, valor: 0 },
      caixinha = { qtd: 0, valor: 0 },
      devolvido = { qtd: 0, valor: 0 },
      estornos = [];
    // Cada linha do arquivo e o que ela é: os números do mês saem daqui (fase 9).
    const movimentos = [];
    for (const t of a.ofx.transacoes) {
      // O painel começa em MIN. Na fatura em PDF, vale o mês da fatura (a parcela pode ser de compra antiga).
      if ((t.mes || t.data.slice(0, 7)) < MIN) {
        antigas++;
        continue;
      }
      const valor = Math.round(Math.abs(t.valor) * 100) / 100;
      /* A reserva fica na caixinha do Inter: guardar e resgatar não são gasto nem entrada. Ficam fora do resultado
         do mês e vão para Guardado no mês e Resgatado no mês. */
      if (!a.ofx.cartao && banco === "inter" && movimentoDaCaixinha(t.desc)) {
        caixinha.qtd++;
        caixinha.valor += valor;
        movimentos.push({ t, valor, tipo: t.valor < 0 ? "guardou" : "resgatou" });
        continue;
      }
      // O dinheiro que passou de uma conta sua para outra, nos dois sentidos, fica de fora.
      if (!a.ofx.cartao && paraVoceMesma(t.desc, titular)) {
        transferencias.qtd++;
        transferencias.valor += valor;
        movimentos.push({ t, valor, tipo: "voce" });
        continue;
      }
      if (t.valor > 0) {
        entradas += valor;
        qtdEntradas++;
        const base = t.fitid || `${t.data}|${valor}|${t.desc}`;
        vistos["entrada:" + base] = (vistos["entrada:" + base] || 0) + 1;
        const n2 = vistos["entrada:" + base];
        movimentos.push({
          t,
          valor,
          tipo: "entrada",
          chave: `${banco}:entrada:${base}${!t.fitid && n2 > 1 ? "#" + n2 : ""}`,
        });
        /* Estorno no cartão: a fatura já vem com ele descontado. Ele vira um lançamento negativo, para a compra
           devolvida deixar de contar no Para onde foi. O pagamento da fatura continua de fora. */
        if (a.ofx.cartao && !pagamentoNoCartao(t.desc)) {
          devolvido.qtd++;
          devolvido.valor += valor;
          const chave = `${banco}:estorno:${base}${!t.fitid && n2 > 1 ? "#" + n2 : ""}`;
          const linha = {
            chave,
            data: t.data,
            desc: t.desc,
            valor: -valor,
            meio,
            ...(t.mes ? { mes: t.mes } : {}),
          };
          if (S.lanc.some((x) => x.fitid === chave)) ja.push(linha);
          else estornos.push(linha);
        }
        continue;
      }
      if (!a.ofx.cartao && pagamentoDeFatura(t.desc)) {
        faturas.qtd++;
        faturas.valor += valor;
        movimentos.push({ t, valor, tipo: "fatura" });
        continue;
      }
      movimentos.push({ t, valor, tipo: "saida" });
      // Sem código no arquivo, a linha ganha um feito da data, do valor e da descrição.
      const base = t.fitid || `${t.data}|${valor}|${t.desc}`;
      vistos[base] = (vistos[base] || 0) + 1;
      const chave = `${banco}:${base}${!t.fitid && vistos[base] > 1 ? "#" + vistos[base] : ""}`;
      const linha = {
        chave,
        data: t.data,
        desc: t.desc,
        valor,
        meio,
        ...(t.mes ? { mes: t.mes } : {}),
      };
      if (S.lanc.some((x) => x.fitid === chave)) {
        ja.push(linha);
        continue;
      }
      const mao = S.lanc.find(
        (x) =>
          !x.fitid &&
          !usados.has(x.id) &&
          x.meio === meio &&
          Math.abs(n(x.valor) - valor) < 0.005 &&
          x.data &&
          diasEntre(x.data, t.data) <= 3,
      );
      if (mao) {
        usados.add(mao.id);
        juntar.push({ ...linha, lanc: mao });
        continue;
      }
      const sugestao = sugereCategoria(t.desc);
      novos.push({
        ...linha,
        sugestao,
        cat: chave in A.escolhas ? A.escolhas[chave] : sugestao ? sugestao.cat : "",
      });
    }
    // O estorno fica na categoria da compra devolvida: a que já está no painel ou a que vem no mesmo arquivo.
    for (const l of estornos) {
      const compra = compraDoEstorno(l, S.lanc.concat(novos));
      const sugestao = compra
        ? { cat: compra.cat, desc: compra.desc }
        : sugereCategoria(l.desc.replace(/^estorno\s*(de\s*)?/i, ""));
      novos.push({
        ...l,
        sugestao,
        cat: l.chave in A.escolhas ? A.escolhas[l.chave] : sugestao ? sugestao.cat : "",
      });
    }
    return {
      banco,
      meio,
      novos,
      ja,
      juntar,
      entradas,
      qtdEntradas,
      antigas,
      faturas,
      transferencias,
      caixinha,
      devolvido,
      movimentos,
    };
  }
  // Guardar ou resgatar na caixinha do Inter, pela descrição do extrato.
  const movimentoDaCaixinha = (desc) => /\bcaixinha|\baplicac|\bresgate/.test(semAcento(desc));
  // No cartão, o que entra é o pagamento da fatura ou um estorno.
  const pagamentoNoCartao = (desc) => /\bpag(amento|to)?\b|\bpgto\b/.test(semAcento(desc));
  /* A compra que o estorno devolve: no mesmo cartão, do mesmo valor, de antes do estorno e com categoria. Com mais
     de uma, vale a de nome parecido; sem nome parecido, só quando há uma só. */
  function compraDoEstorno(e, lista) {
    const iguais = lista.filter(
      (x) =>
        x.meio === e.meio &&
        x.cat &&
        n(x.valor) > 0 &&
        Math.abs(n(x.valor) + e.valor) < 0.005 &&
        (!x.data || x.data <= e.data),
    );
    const nome = soLetras(e.desc).replace(/^estorno( de)? /, "");
    return (
      iguais.find((x) => {
        const outro = soLetras(x.desc);
        return nome.length >= 3 && (outro.includes(nome) || nome.includes(outro));
      }) || (iguais.length === 1 ? iguais[0] : null)
    );
  }
  const prontos = () => (S.arq ? S.arq.arquivos.filter((a) => a.estado === "lido") : []);
  const ofxProntos = () => prontos().filter((a) => a.ofx);
  // Uma conta da casa (luz, gás, internet): nova, já nos compromissos (mesma empresa e referência) ou de antes
  // do começo do painel. Quando o arquivo não diz o banco, vale a escolha no Conferir ou a da última conta igual.
  function analisaConta(a) {
    const c = a.conta,
      chave = `${c.tipo || "luz"}:${semAcento(c.empresa)}:${c.ref}`;
    const ja = contasDaCasa().some((x) => x.chave === chave);
    const antiga = c.vence < MIN + "-01";
    const anterior = contasDaCasa()
      .filter((x) => x.empresa === c.empresa && x.meio)
      .sort((x, y) => (x.vence < y.vence ? -1 : 1))
      .pop();
    const escolhido = S.arq && a.id in S.arq.meios ? S.arq.meios[a.id] : null;
    const meio = c.meio || (escolhido !== null ? escolhido : anterior ? anterior.meio : "");
    return { chave, nova: !ja && !antiga, ja, antiga, fixo: fixoDaConta(c), meio };
  }
  const CONTAS_PARA_PAGAR = [
    ["Conta Santander", "santander", "Santander"],
    ["Conta Inter", "inter", "Inter"],
    ["Conta BB", "bb", "Banco do Brasil"],
  ];
  function conferirConta(a, idx) {
    const c = a.conta,
      r = analisaConta(a),
      mesVence = c.vence.slice(0, 7),
      dia = +c.vence.slice(8, 10),
      nome = tipoDaConta(c).nome,
      conta = r.meio ? nomeDoMeio(r.meio).replace(", conta", "") : "";
    const pagamento = c.debito
      ? conta
        ? `Débito automático na conta ${conta}: sai sozinha no dia ${dia}.`
        : "Débito automático, mas a conta não diz de qual banco."
      : conta
        ? `Sem débito automático: pague pela conta ${conta} até o dia ${dia}.`
        : "Sem débito automático: pague até o vencimento.";
    // O arquivo não diz o banco: a pergunta fica à vista, com a última escolha marcada, para dar para trocar.
    const escolha =
      c.meio || !r.nova
        ? ""
        : `<fieldset class="grupo-campos opcoes"><legend class="grupo-campos__legenda">De qual conta sai?</legend>${CONTAS_PARA_PAGAR.map(
            ([meio, id, banco]) =>
              `<label class="opcao"><input type="radio" name="arq-meio-${idx}" data-arq-meio="${esc(a.id)}" value="${meio}"${r.meio === meio ? " checked" : ""}><span class="marca-banco banco--${id} marca-banco--conta" aria-hidden="true"></span><span>${banco}</span></label>`,
          ).join(
            "",
          )}<label class="opcao"><input type="radio" name="arq-meio-${idx}" data-arq-meio="${esc(a.id)}" value=""${r.meio ? "" : " checked"}><span>Ainda não sei</span></label></fieldset>`;
    let situacao;
    if (r.ja)
      situacao = `<p class="arquivo__meta">Esta conta já está nos compromissos. Nada muda.</p>`;
    else if (r.antiga)
      situacao = `<p class="arquivo__meta">Vence antes de ${porExtenso(MIN)}, quando o painel começa: fica de fora.</p>`;
    else
      situacao =
        `<p class="arquivo__meta">Entra em Necessidades, em Contas da casa, em ${porExtenso(mesVence)}, e desconta do Livre para gastar até o vencimento. Quando o extrato trouxer o pagamento, conta uma vez só.</p>` +
        (r.fixo
          ? `<div class="aviso aviso--info">${icone("info", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Para saber:</span> substitui a conta fixa “${esc(r.fixo.item)}” em ${esc(porExtenso(mesVence))}.</p><p class="aviso__texto">O valor da conta (${esc(brl(c.valor))}) entra no lugar do valor estimado (${esc(brl(n(r.fixo.valor)))}) só nesse mês.</p></div></div>`
          : "");
    const encargos = c.encargos
      ? `<div class="aviso aviso--aviso">${icone("triangle-alert", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Atenção:</span> inclui ${esc(brl(c.encargos))} de multa e juros por atraso.</p><p class="aviso__texto">É de uma conta paga depois do vencimento. Pagando esta em dia, eles não voltam.</p></div></div>`
      : "";
    return (
      `<section class="arq__doc" aria-label="${esc(a.nome)}"><h3 class="arq__doc-titulo">${esc(`${cap(nome)} da ${c.empresa}`)}</h3><p class="arquivo__meta">${esc(`Referência ${porExtenso(c.ref)} · ${a.nome}`)}</p>` +
      `<dl class="numeros arq__numeros">${numero("Valor", valorEm(c.valor))}${numero("Vence", esc(diaEMes(c.vence)))}</dl>` +
      `<p class="arquivo__meta">${esc(pagamento)}</p>${escolha}${encargos}${situacao}</section>`
    );
  }

  /* ---- O painel ---- */
  function linhaDoArquivo(a) {
    const SELO = {
      lendo: ["info", "clock", "Lendo…"],
      lido: ["sucesso", "circle-check", "Lido"],
      senha: ["aviso", "key-round", "Pede senha"],
      pulado: ["sem-dados", "", "Pulado"],
      "nao-sei": ["info", "info", "Ainda não sei ler"],
      erro: ["perigo", "circle-alert", "Não deu"],
    }[a.estado];
    let meta = a.meta || "";
    if (a.estado === "lido" && a.conta) {
      meta = `${cap(tipoDaConta(a.conta).nome)}, ${a.conta.empresa} · vence ${diaEMes(a.conta.vence)} · ${brl(a.conta.valor)}`;
    } else if (a.estado === "lido") {
      const r = analisaOFX(a);
      meta = r.banco
        ? `${NOME_DO_BANCO[r.banco]}, ${a.ofx.cartao ? "cartão" : "conta"} · ${plural(a.ofx.transacoes.length, "transação", "transações")}`
        : `OFX · ${plural(a.ofx.transacoes.length, "transação", "transações")} · banco a escolher no Conferir`;
    }
    const acoes = [];
    if (a.estado === "senha" || a.estado === "pulado")
      acoes.push(
        `<button type="button" class="link-botao" data-arq-senha="${esc(a.id)}">Digitar a senha</button>`,
      );
    if (a.estado === "nao-sei")
      acoes.push(
        `<button type="button" class="link-botao" data-arq-copiar="${esc(a.id)}">${icone("copy")}Copiar o texto sem números</button>`,
      );
    if (a.imagem)
      acoes.push(
        `<button type="button" class="link-botao" data-arq-registrar>Registrar à mão ${icone("arrow-right")}</button>`,
      );
    const texto =
      a.estado === "nao-sei"
        ? `<p class="arquivo__meta">Para eu aprender a ler este banco, copie o texto sem números e mande para quem cuida do site. Todo algarismo vira 9: valores, CPF, conta e cartão não aparecem. Nomes e endereços continuam no texto: apague antes de mandar.</p><details class="arq__texto"><summary class="link-botao">Ver o texto que vai ser copiado</summary><pre class="arq__pre">${esc(semNumeros(a.texto))}</pre></details>`
        : "";
    const selo =
      SELO[0] === "sem-dados"
        ? `<span class="selo selo--sem-dados">${SELO[2]}</span>`
        : `<span class="selo selo--${SELO[0]}">${icone(SELO[1])}${SELO[2]}</span>`;
    return `<li class="arquivo">${icone("file-text", "arquivo__icone")}<span class="arquivo__texto"><span class="arquivo__nome">${esc(a.nome)}</span><span class="arquivo__meta">${esc(meta)}</span></span><span class="arq__lado">${selo}${a.estado === "lendo" ? "" : `<button type="button" class="botao botao--discreto botao--icone" data-arq-tirar="${esc(a.id)}" aria-label="Tirar ${esc(a.nome)} da lista" title="Tirar da lista">${icone("x")}</button>`}</span>${texto || acoes.length ? `<div class="arq__extra">${acoes.length ? `<span class="arquivo__acoes">${acoes.join("")}</span>` : ""}${texto}</div>` : ""}</li>`;
  }
  function linhaParaConferir(l, i, comSeletor) {
    const dia = `${+l.data.slice(8, 10)} ${nomeDoMes(l.data.slice(0, 7)).slice(0, 3)}`;
    const pelaRegra = l.sugestao && l.sugestao.regra && l.cat === l.sugestao.cat;
    // A caixa "Usar sempre para" só aparece quando a descrição dá uma regra e ela ainda não existe.
    const podeRegra = comSeletor && !(l.sugestao && l.sugestao.regra) && chaveDaRegra(l.desc);
    const categoria = comSeletor
      ? `<span class="controle-selecao">${seletorDeCategoria("data-arq-cat", { id: l.chave, desc: l.desc, cat: l.cat }, "arq-cat-" + i)}</span>` +
        (pelaRegra
          ? `<span class="selo selo--info arq__selo">${icone("tag")}Pela sua regra</span>`
          : "") +
        (podeRegra
          ? `<label class="marcar arq__regra"><input type="checkbox" id="arq-regra-${i}" data-arq-regra="${esc(l.chave)}"${S.arq.regrar[l.chave] ? " checked" : ""}><span>Usar sempre para ${esc(l.desc)}</span></label>`
          : "")
      : l.lanc
        ? `<span class="arquivo__meta">Registrado à mão: ganha o código do extrato, sem duplicar.</span>`
        : `<span class="arquivo__meta">Já está no painel.</span>`;
    return `<li class="lancamento">${marcaDoMeio(l.meio)}<span class="lancamento__texto"><span class="lancamento__descricao">${esc(l.desc)}</span><span class="lancamento__meta">${esc(dia + " · " + nomeDoMeio(l.meio) + (l.valor < 0 ? " · estorno" : ""))}</span></span><span class="lancamento__valor valor">${esc(brl(-l.valor))}</span><span class="lancamento__categoria arq__categoria">${categoria}</span></li>`;
  }
  const DO_BANCO = { santander: "do Santander", inter: "do Inter", bb: "do Banco do Brasil" };
  // Pagamento de fatura e PIX para você mesma: ficam de fora, e o Conferir diz quantos e quanto.
  function foraDoExtrato(r) {
    const linha = ({ qtd, valor }, um, varios, porque) =>
      qtd
        ? `<p class="arquivo__meta">${esc(`${plural(qtd, um, varios)} (${brl(valor)}) ${qtd === 1 ? "fica" : "ficam"} de fora: ${porque}`)}</p>`
        : "";
    return (
      linha(
        r.faturas,
        "pagamento de fatura",
        "pagamentos de fatura",
        "os gastos do cartão vêm da fatura.",
      ) +
      linha(
        r.caixinha,
        "movimento da caixinha",
        "movimentos da caixinha",
        "são a reserva. Entram em Guardado e Resgatado no mês.",
      ) +
      linha(
        r.transferencias,
        "transferência entre suas contas",
        "transferências entre suas contas",
        "o dinheiro só passou de uma conta sua para outra. Se foi para a reserva, registre em Guardar.",
      )
    );
  }
  // A soma das linhas lidas contra os totais que o próprio documento diz. Se não bater, pode faltar linha.
  function conferenciaDosTotais(a) {
    const T = a.ofx.totais;
    if (!T) return "";
    const soma = (sinal) =>
      a.ofx.transacoes.reduce(
        (s, t) => s + (Math.sign(t.valor) === sinal ? Math.abs(t.valor) : 0),
        0,
      );
    const partes = [
      ["saidas", -1, a.ofx.cartao ? "Gastos" : "Saiu"],
      ["entradas", 1, a.ofx.cartao ? "Pagamentos e estornos" : "Entrou"],
    ].filter(([k]) => typeof T[k] === "number");
    if (!partes.length) return "";
    const doc = a.ofx.cartao ? "a fatura" : "o extrato";
    const erradas = partes.filter(([k, sinal]) => Math.abs(soma(sinal) - T[k]) > 0.005);
    if (!erradas.length)
      return `<div class="aviso aviso--sucesso">${icone("circle-check", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Confere:</span> a soma das linhas bate com ${esc(doc)}.</p><p class="aviso__texto">${esc(cap(listar(partes.map(([k, , rot]) => `${rot.toLowerCase()} ${brl(T[k])}`))) + ".")}</p></div></div>`;
    return `<div class="aviso aviso--aviso" role="alert">${icone("triangle-alert", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Atenção:</span> a soma das linhas não bate com ${esc(doc)}.</p><p class="aviso__texto">${esc(
      erradas
        .map(([k, sinal, rot]) => `${rot}: ${doc} diz ${brl(T[k])} e eu li ${brl(soma(sinal))}.`)
        .join(" "),
    )} Pode faltar alguma linha. Confira no PDF antes de gravar.</p></div></div>`;
  }
  /* ---- Os números do mês (fase 9): o que os arquivos preenchem no Fechar o mês. O arquivo é o comprovante,
     então vale sobre o que estava digitado, e o Conferir mostra o antes e o depois. ---- */
  const CAMPO_DA_FATURA = { santander: "santander", inter: "interCartao", bb: "bbCartao" };
  const CAMPO_DO_SALDO = { santander: "saldoSantander", inter: "saldoInter", bb: "saldoBB" };
  const CAMPO_DA_CONTA = { inter: "interConta", bb: "bbConta" }; // no Santander, a conta se divide em 4
  const TIPOS_DE_ENTRADA = [
    ["salario", "Salário"],
    ["bolsa", "Bolsa"],
    ["reembolso", "Reembolso das contas da casa"],
    ["outras", "Outras (família, presentes)"],
    ["nao", "Não contar"],
  ];
  // As saídas da conta do Santander, nos 4 campos do Fechar o mês, pela descrição.
  const parteDaContaSantander = (desc) => {
    const d = semAcento(desc);
    if (/\bjuros\b|\biof\b|encargo/.test(d)) return "juros";
    if (
      /\bdeb(ito)?\.? aut|energia eletrica|conta (de )?(luz|gas|agua)|\bcomgas\b|\benel\b|sabesp/.test(
        d,
      )
    )
      return "casa";
    if (/\bpix\b|\bcompra\b|debito (visa|elo|master)|cartao de debito|\btransf|\bted\b/.test(d))
      return "pix";
    return "outros";
  };
  // O que é uma entrada: a escolha feita agora; "crédito de salário" é Salário; senão, a escolha da última vez
  // para a mesma descrição; senão, Outras.
  const lembrancasDeEntrada = () =>
    S.entradas && Array.isArray(S.entradas.lista) ? S.entradas.lista : [];
  function tipoDaEntrada(e) {
    if (S.arq && e.chave in S.arq.entradas) return S.arq.entradas[e.chave];
    const d = semAcento(e.desc);
    if (/salario|proventos|folha de pag/.test(d)) return "salario";
    const lembrada = lembrancasDeEntrada().find((x) => x.chave === chaveDaRegra(e.desc));
    if (lembrada && TIPOS_DE_ENTRADA.some(([t]) => t === lembrada.tipo)) return lembrada.tipo;
    if (/\bbolsa\b|\bcnpq\b|\bcapes\b|\bfapesp\b/.test(d)) return "bolsa";
    return "outras";
  }
  // Por mês: {campos, bancos (de cada entrada), entradas (para escolher o que é), ate (mês em andamento)}.
  function numerosDosArquivos() {
    const meses = {},
      notas = [];
    const mes = (k) => (meses[k] = meses[k] || { campos: {}, bancos: {}, entradas: [], ate: "" });
    for (const a of ofxProntos()) {
      const r = analisaOFX(a),
        o = a.ofx;
      if (!r.banco) continue;
      const nome = `${NOME_DO_BANCO[r.banco]}, ${o.cartao ? "cartão" : "conta"}`;
      if (o.cartao) {
        if (o.vence && typeof o.totalAPagar === "number") {
          if (o.vence.slice(0, 7) >= MIN)
            mes(o.vence.slice(0, 7)).campos[CAMPO_DA_FATURA[r.banco]] = o.totalAPagar;
        } else
          notas.push(
            `${nome}: o arquivo não diz em que mês a fatura vence, então o valor da fatura continua vindo do Fechar o mês.`,
          );
        continue;
      }
      for (let k = o.inicio.slice(0, 7); k <= o.fim.slice(0, 7); k = addM(k, 1)) {
        if (k < MIN) continue;
        // Um mês que já passou só entra inteiro. O mês de agora entra até o último dia do arquivo.
        if (o.inicio > k + "-01" || (o.fim < ultimoDia(k) && k !== curKey)) {
          notas.push(
            `${nome}: o arquivo não tem ${porExtenso(k)} inteiro, então os números desse mês ficam como estão.`,
          );
          continue;
        }
        const M = mes(k);
        if (k === curKey && o.fim < ultimoDia(k) && o.fim > M.ate) M.ate = o.fim;
        const doMes = r.movimentos.filter((m) => m.t.data.slice(0, 7) === k);
        const saidas = doMes.filter((m) => m.tipo === "saida");
        if (r.banco === "santander") {
          for (const c of ["casa", "pix", "juros", "outros"]) M.campos[c] = 0;
          for (const m of saidas) M.campos[parteDaContaSantander(m.t.desc)] += m.valor;
        } else M.campos[CAMPO_DA_CONTA[r.banco]] = saidas.reduce((soma, m) => soma + m.valor, 0);
        // A caixinha: só quando houve movimento no mês, para não apagar o que foi digitado.
        for (const [tipo, campo] of [
          ["guardou", "aplicado"],
          ["resgatou", "resgate"],
        ]) {
          const doTipo = doMes.filter((m) => m.tipo === tipo);
          if (doTipo.length) M.campos[campo] = doTipo.reduce((soma, m) => soma + m.valor, 0);
        }
        // O saldo: o do extrato do Santander, o da última linha do mês no CSV ou o saldo final do OFX.
        if (o.saldos && o.inicio.slice(0, 7) === k) {
          M.campos.saldoSantanderIni = o.saldos.inicio;
          M.campos[CAMPO_DO_SALDO[r.banco]] = o.saldos.fim;
        } else if (o.saldoFinal && o.saldoFinal.data.slice(0, 7) === k)
          M.campos[CAMPO_DO_SALDO[r.banco]] = o.saldoFinal.valor;
        else {
          const comSaldo = o.transacoes.filter((t) => t.data.slice(0, 7) === k && "saldo" in t);
          if (comSaldo.length) {
            // O CSV pode vir do mais novo para o mais antigo: vale a linha do último dia.
            const ultimo = comSaldo.reduce((x, t) => (t.data > x.data ? t : x));
            const doDia = comSaldo.filter((t) => t.data === ultimo.data);
            const crescente = o.transacoes[0].data <= o.transacoes[o.transacoes.length - 1].data;
            M.campos[CAMPO_DO_SALDO[r.banco]] = (
              crescente ? doDia[doDia.length - 1] : doDia[0]
            ).saldo;
          }
        }
        for (const m of doMes.filter((x) => x.tipo === "entrada"))
          M.entradas.push({
            chave: m.chave,
            data: m.t.data,
            desc: m.t.desc,
            valor: m.valor,
            banco: r.banco,
          });
      }
    }
    // As entradas viram os campos Salário, Bolsa, Reembolso e Outras, com o banco onde caiu mais dinheiro.
    for (const M of Object.values(meses)) {
      const porBanco = {};
      for (const e of M.entradas) {
        const tipo = tipoDaEntrada(e);
        if (tipo === "nao") continue;
        M.campos[tipo] = (M.campos[tipo] || 0) + e.valor;
        porBanco[tipo] = porBanco[tipo] || {};
        porBanco[tipo][e.banco] = (porBanco[tipo][e.banco] || 0) + e.valor;
      }
      for (const [tipo, bancos] of Object.entries(porBanco))
        M.bancos[tipo] = Object.entries(bancos).sort((x, y) => y[1] - x[1])[0][0];
      for (const c of Object.keys(M.campos)) M.campos[c] = Math.round(M.campos[c] * 100) / 100;
    }
    return { meses, notas };
  }
  // O que muda no mês: só os campos com valor diferente do que estava (e os bancos das entradas).
  function mudancasDoMes(k, M) {
    const F = S.meses[k] || {};
    const campos = Object.entries(M.campos).map(([id, valor]) => ({
      id,
      valor,
      antes: typeof F[id] === "number" ? F[id] : null,
    }));
    const bancos = Object.entries(M.bancos).filter(([id, b]) => !F.bancos || F.bancos[id] !== b);
    return {
      campos,
      muda:
        campos.some((c) => c.antes === null || Math.abs(c.antes - c.valor) > 0.005) ||
        bancos.length > 0,
    };
  }
  function conferirNumeros(idx) {
    const { meses, notas } = numerosDosArquivos();
    const rotulo = (id) => {
      const f = FIELDS.find((x) => x[0] === id);
      return f[1] === "Entradas" ? f[2] : `${f[1]} · ${f[2]}`;
    };
    const secoes = Object.keys(meses)
      .sort()
      .map((k, i) => {
        const M = meses[k],
          { campos } = mudancasDoMes(k, M);
        const linhas = campos
          .map(({ id, valor, antes }) => {
            const igual = antes !== null && Math.abs(antes - valor) < 0.005;
            return `<tr><th scope="row">${esc(rotulo(id))}</th><td class="tabela__num" data-rotulo="Do arquivo">${esc(brl(valor))}</td><td class="tabela__num" data-rotulo="Antes">${antes === null ? `<span class="valor valor--sem-dados">sem valor</span>` : igual ? "igual" : esc(brl(antes))}</td></tr>`;
          })
          .join("");
        const entradas = M.entradas.length
          ? `<h4 class="arq__subtitulo">O que é cada entrada?</h4><ul class="lancamentos">${M.entradas
              .map(
                (e, j) =>
                  `<li class="lancamento">${marcaDoMeio("Conta " + MEIO_DO_BANCO[e.banco])}<span class="lancamento__texto"><span class="lancamento__descricao">${esc(e.desc)}</span><span class="lancamento__meta">${esc(`${+e.data.slice(8, 10)} ${nomeDoMes(e.data.slice(0, 7)).slice(0, 3)} · ${NOME_DO_BANCO[e.banco]}, conta`)}</span></span><span class="lancamento__valor valor">${esc(brl(e.valor))}</span><span class="lancamento__categoria arq__categoria"><span class="controle-selecao"><select class="controle" id="arq-entrada-${idx}-${i}-${j}" data-arq-entrada="${esc(e.chave)}" aria-label="O que é a entrada ${esc(e.desc)}">${TIPOS_DE_ENTRADA.map(([t, nome]) => `<option value="${t}"${tipoDaEntrada(e) === t ? " selected" : ""}>${esc(nome)}</option>`).join("")}</select></span></span></li>`,
              )
              .join("")}</ul>`
          : "";
        return (
          `<section class="arq__doc" aria-label="Números de ${esc(porExtenso(k))}"><h3 class="arq__doc-titulo">Números de ${esc(porExtenso(k))}</h3>` +
          `<p class="arquivo__meta">${esc(`Vão para o Fechar o mês${M.ate ? `, até ${diaEMes(M.ate)}` : ""}. O arquivo é o comprovante: vale sobre o que estava digitado.`)}</p>` +
          `<div class="tabela-rolagem" tabindex="0" role="region" aria-label="Números de ${esc(porExtenso(k))} que vêm dos arquivos"><table class="tabela tabela--empilha"><caption class="sr-only">Os números de ${esc(porExtenso(k))} que vêm dos arquivos e o que estava antes</caption><thead><tr><th scope="col">Campo</th><th scope="col" class="tabela__num">Do arquivo</th><th scope="col" class="tabela__num">Antes</th></tr></thead><tbody>${linhas}</tbody></table></div>` +
          entradas +
          `</section>`
        );
      })
      .join("");
    return secoes + notas.map((t) => `<p class="arquivo__meta">${esc(t)}</p>`).join("");
  }
  function conferirDocumento(a, idx) {
    const r = analisaOFX(a),
      titulo = a.ofx.cartao ? "Fatura do cartão" : "Extrato da conta";
    const quando = a.ofx.vence
      ? `Vence em ${diaEMes(a.ofx.vence)} de ${a.ofx.vence.slice(0, 4)}`
      : periodo(a.ofx.inicio, a.ofx.fim);
    const cab = `<h3 class="arq__doc-titulo">${esc(r.banco ? `${titulo} ${DO_BANCO[r.banco]}` : titulo)}</h3><p class="arquivo__meta">${esc(quando + " · " + a.nome)}</p>`;
    // O arquivo não diz o banco: a escolha fica à vista, marcada, para dar para trocar.
    let escolha = "";
    if (!a.ofx.banco) {
      const erro = S.arq.erros["banco-" + a.id];
      escolha =
        `<fieldset class="grupo-campos opcoes"${erro ? ` aria-describedby="arq-banco-erro-${idx}"` : ""}><legend class="grupo-campos__legenda">De qual banco é este arquivo?</legend>${Object.entries(
          NOME_DO_BANCO,
        )
          .map(
            ([id, nome]) =>
              `<label class="opcao"><input type="radio" name="arq-banco-${idx}" data-arq-banco="${esc(a.id)}" value="${id}"${r.banco === id ? " checked" : ""}><span class="marca-banco banco--${id}" aria-hidden="true"></span><span>${nome}</span></label>`,
          )
          .join("")}</fieldset>` +
        (erro
          ? `<p class="campo__erro" id="arq-banco-erro-${idx}">${icone("circle-alert")}${esc(erro)}</p>`
          : "");
    }
    if (!r.banco)
      return `<section class="arq__doc" aria-label="${esc(a.nome)}">${cab}${escolha}</section>`;
    const semSugestao = r.novos.filter((l) => !l.sugestao),
      comRegra = r.novos.filter((l) => l.sugestao && l.sugestao.regra),
      comSugestao = r.novos.filter((l) => l.sugestao && !l.sugestao.regra);
    const gastos = r.novos.filter((l) => l.valor > 0),
      total = gastos.reduce((s, l) => s + l.valor, 0);
    const pagos = { qtd: r.qtdEntradas - r.devolvido.qtd, valor: r.entradas - r.devolvido.valor };
    const lista = (itens, comSeletor, base) =>
      `<ul class="lancamentos">${itens.map((l, i) => linhaParaConferir(l, `${idx}-${base}-${i}`, comSeletor)).join("")}</ul>`;
    return (
      `<section class="arq__doc" aria-label="${esc(a.nome)}">${cab}${escolha}` +
      `<dl class="numeros arq__numeros">${numero("Gastos novos", `${gastos.length} · ${valorEm(total)}`)}${numero("Já estavam no painel", `${r.ja.length + r.juntar.length} · não duplica`)}</dl>` +
      (r.antigas
        ? `<p class="arquivo__meta">${esc(`${plural(r.antigas, "transação", "transações")} de antes de ${porExtenso(MIN)} ${r.antigas === 1 ? "fica" : "ficam"} de fora: o painel começa aí.`)}</p>`
        : "") +
      (a.ofx.cartao
        ? (pagos.qtd
            ? `<p class="arquivo__meta">${esc(`${plural(pagos.qtd, "pagamento da fatura", "pagamentos da fatura")} (${brl(pagos.valor)}) ${pagos.qtd === 1 ? "fica" : "ficam"} de fora.`)}</p>`
            : "") +
          (r.devolvido.qtd
            ? `<p class="arquivo__meta">${esc(`${plural(r.devolvido.qtd, "estorno", "estornos")} (${brl(r.devolvido.valor)}) ${r.devolvido.qtd === 1 ? "vira lançamento e desconta" : "viram lançamento e descontam"} da categoria da compra devolvida.`)}</p>`
            : "")
        : r.qtdEntradas
          ? `<p class="arquivo__meta">${esc(`${plural(r.qtdEntradas, "entrada", "entradas")} (${brl(r.entradas)}) não ${r.qtdEntradas === 1 ? "vira" : "viram"} lançamento: ${r.qtdEntradas === 1 ? "entra" : "entram"} nos números do mês.`)}</p>`
          : "") +
      foraDoExtrato(r) +
      conferenciaDosTotais(a) +
      (semSugestao.length
        ? `<div class="rev__secao"><h4 class="arq__subtitulo">Escolha a categoria (${semSugestao.length})</h4><p class="arquivo__meta">Pode deixar sem categoria e escolher depois, na lista de lançamentos do Mês.</p>${lista(semSugestao, true, "s")}</div>`
        : "") +
      (comRegra.length
        ? `<details class="linha-detalhe"><summary><span class="linha-detalhe__titulo">Pela sua regra</span><span class="linha-detalhe__resumo">${comRegra.length}</span></summary><div class="linha-detalhe__corpo"><p class="arquivo__meta">Trocar aqui muda só este gasto. Para mudar a regra, use Suas regras, no primeiro passo.</p>${lista(comRegra, true, "g")}</div></details>`
        : "") +
      (comSugestao.length
        ? `<details class="linha-detalhe"><summary><span class="linha-detalhe__titulo">Pelas suas escolhas anteriores</span><span class="linha-detalhe__resumo">${comSugestao.length}</span></summary><div class="linha-detalhe__corpo">${lista(comSugestao, true, "c")}</div></details>`
        : "") +
      (r.ja.length + r.juntar.length
        ? `<details class="linha-detalhe"><summary><span class="linha-detalhe__titulo">Já estavam no painel</span><span class="linha-detalhe__resumo">${r.ja.length + r.juntar.length}</span></summary><div class="linha-detalhe__corpo">${lista(r.juntar.concat(r.ja), false, "j")}</div></details>`
        : "") +
      `</section>`
    );
  }
  // Suas regras: cada uma com Mudar e Apagar. Mudar abre a categoria na própria linha.
  function corpoDasRegras() {
    const A = S.arq,
      lista = regras();
    const linha = (g) => {
      const editando = A.regraEditando === g.chave;
      return (
        `<li class="arquivo">${icone("tag", "arquivo__icone")}<span class="arquivo__texto"><span class="arquivo__nome">${esc(g.desc)}</span><span class="arquivo__meta">Vai sempre para ${esc(g.cat)}</span></span>` +
        `<span class="arq__lado"><button type="button" class="botao botao--discreto botao--icone" data-regra-mudar="${esc(g.chave)}" aria-label="Mudar a regra de ${esc(g.desc)}" title="Mudar"${editando ? ' aria-expanded="true"' : ""}>${icone("pencil")}</button><button type="button" class="botao botao--discreto botao--icone" data-regra-apagar="${esc(g.chave)}" aria-label="Apagar a regra de ${esc(g.desc)}" title="Apagar">${icone("trash-2")}</button></span>` +
        (editando
          ? `<div class="arq__extra"><span class="controle-selecao">${seletorDeCategoria("data-regra-cat", { id: g.chave, desc: g.desc, cat: g.cat }, "regra-cat")}</span><span class="mes__acoes"><button type="button" class="botao" data-regra-salvar="${esc(g.chave)}">Salvar</button><button type="button" class="botao botao--secundario" data-regra-cancelar="${esc(g.chave)}">Cancelar</button></span></div>`
          : "") +
        `</li>`
      );
    };
    return (
      `<p class="arquivo__meta arq__intro">Cada regra põe a categoria sozinha nos gastos com a mesma descrição. Números, acentos e sinais não contam: “Uber trip 1234” e “UBER *TRIP 5678” caem na mesma regra.</p>` +
      (lista.length
        ? `<ul class="arquivos">${lista.map(linha).join("")}</ul>`
        : `<p class="arquivo__meta">Nenhuma regra ainda. Marque “Usar sempre para” ao conferir um arquivo.</p>`) +
      `<p class="msg" id="arq-msg" role="status"></p>` +
      (A.erro
        ? `<p class="campo__erro" role="alert">${icone("circle-alert")}${esc(A.erro)}</p>`
        : "")
    );
  }
  // Grava a lista nova de regras, com Desfazer. Na falha, a lista volta e o painel diz.
  async function salvaRegras(lista, titulo, detalhe) {
    const A = S.arq,
      antes = listaDeRegras();
    S.regras = { lista };
    A.regraEditando = null;
    A.erro = "";
    arquivosPainel();
    try {
      await S.db.doc("config/regras").set({ lista });
    } catch (e) {
      S.regras = { lista: antes };
      A.erro = naoSalvou(e, "Não deu para salvar a regra agora. Tente de novo.");
      arquivosPainel();
      return false;
    }
    mostraDesfazer(
      titulo,
      detalhe,
      async () => {
        await S.db.doc("config/regras").set({ lista: antes });
        S.regras = { lista: antes };
        if (S.arq && S.arq.regrasAbertas) arquivosPainel();
      },
      {
        ok: ["Regra desfeita", "A regra voltou a ser como era."],
        erro: ["Não deu para desfazer agora", "Mude a regra de novo em Suas regras."],
      },
    );
    return true;
  }
  function arquivosPainel() {
    const A = S.arq,
      el = $("arquivos");
    for (const b of document.querySelectorAll("[data-arquivos]"))
      b.setAttribute("aria-expanded", String(!!A && A.voltarPara === b));
    document.body.classList.toggle("com-painel", !!(A || S.reg));
    $("app").inert = !!(A || S.reg) && matchMedia("(max-width: 600px)").matches;
    if (!A) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }
    const ativo = document.activeElement,
      foco = ativo && el.contains(ativo) && ativo.id ? ativo.id : null;
    const progresso = `<div class="progresso"><span class="progresso__texto">Passo ${A.passo} de 3</span><span class="progresso__pontos" aria-hidden="true">${[1, 2, 3].map((i) => `<span class="progresso__ponto${i < A.passo ? " progresso__ponto--feito" : ""}${i === A.passo ? " progresso__ponto--agora" : ""}"></span>`).join("")}</span></div>`;
    const erroGeral = A.erro
      ? `<p class="campo__erro" role="alert">${icone("circle-alert")}${esc(A.erro)}</p>`
      : "";
    let corpo = "",
      pe = "";
    if (A.regrasAbertas) {
      el.innerHTML =
        `<div class="painel__cab"><button type="button" class="botao botao--secundario botao--icone" data-arq-regras-voltar aria-label="Voltar para os arquivos">${icone("arrow-left")}</button><h2 class="painel__titulo" id="arquivos-t" tabindex="-1">Suas regras</h2><button type="button" class="botao botao--discreto botao--icone" data-arq-fechar aria-label="Fechar" title="Fechar">${icone("x")}</button></div>` +
        `<div class="painel__corpo">${corpoDasRegras()}</div><div class="painel__pe"><button type="button" class="botao botao--secundario" data-arq-regras-voltar>Voltar para os arquivos</button></div>`;
      el.hidden = false;
      if (foco && $(foco)) $(foco).focus({ preventScroll: true });
      return;
    }
    if (A.passo === 1) {
      corpo =
        `<div class="soltar${A.sobre ? " soltar--sobre" : ""}" data-arq-soltar>${icone("upload", "soltar__icone")}<p class="soltar__titulo">${A.sobre ? "Solte para enviar" : "Escolha os arquivos do banco"}</p><div class="com-ajuda"><p class="soltar__texto">PDF, OFX ou CSV. Pode mandar vários de uma vez.</p>${ajuda("o que são OFX e CSV", "São formatos de extrato que o app do banco oferece para baixar.")}</div><input type="file" id="arq-input" multiple accept=".pdf,.ofx,.csv,application/pdf,text/csv" hidden><button type="button" class="botao" id="arq-escolher">${icone("upload")}Escolher arquivos</button></div>` +
        (regras().length
          ? `<button type="button" class="link-botao arq__regras" data-arq-regras>${icone("tag")}Suas regras (${regras().length})</button>`
          : "") +
        `<a class="link-botao arq__digitar" href="#/fechar" data-arq-digitar>Prefere digitar? Fechar o mês ${icone("arrow-right")}</a>` +
        (A.arquivos.length
          ? `<section class="rev__secao" aria-labelledby="arq-lista-t"><h3 class="arq__subtitulo" id="arq-lista-t">Arquivos</h3><ul class="arquivos">${A.arquivos.map(linhaDoArquivo).join("")}</ul></section>`
          : "") +
        `<p class="msg" id="arq-msg" role="status"></p>${erroGeral}`;
      pe = A.arquivos.length
        ? `<button type="button" class="botao" data-arq-continuar>Continuar${icone("arrow-right")}</button>`
        : "";
    } else if (A.passo === 2) {
      const a = A.arquivos.find((x) => x.id === A.senhaDe);
      const erro = a && a.senhaErrada ? "Senha errada. Confira e tente de novo." : "";
      corpo =
        `<ul class="arquivos"><li class="arquivo">${icone("file-text", "arquivo__icone")}<span class="arquivo__texto"><span class="arquivo__nome">${esc(a ? a.nome : "")}</span><span class="arquivo__meta">PDF com senha</span></span></li></ul>` +
        `<div class="campo"><label class="campo__rotulo" for="arq-senha">Senha do arquivo</label><input type="password" class="controle" id="arq-senha" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="arq-senha-ajuda${erro ? " arq-senha-erro" : ""}"${erro ? ' aria-invalid="true"' : ""}>` +
        (erro
          ? `<p class="campo__erro" id="arq-senha-erro">${icone("circle-alert")}${erro}</p>`
          : "") +
        `<p class="campo__ajuda" id="arq-senha-ajuda">É a senha que o banco põe no PDF. Ela é usada só agora, neste aparelho, e não fica salva.</p></div>` +
        (erro
          ? ""
          : `<div class="aviso aviso--info">${icone("info", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Para saber:</span> se a senha estiver errada, eu aviso e você tenta de novo.</p></div></div>`);
      pe = `<button type="button" class="botao botao--secundario" data-arq-pular>Pular este arquivo</button><button type="button" class="botao" data-arq-abrir${A.abrindo ? ' disabled aria-busy="true"' : ""}>${A.abrindo ? "Abrindo…" : "Abrir arquivo"}</button>`;
    } else {
      const docs = prontos(),
        extratos = ofxProntos();
      let idx = 0;
      corpo =
        docs
          .map((a) => (a.conta ? conferirConta(a, idx++) : conferirDocumento(a, idx++)))
          .join("") +
        conferirNumeros(idx) +
        erroGeral;
      const contas = extratos.map((a) => analisaOFX(a)).filter((r) => r.banco);
      const novos = contas.reduce((s, r) => s + r.novos.length, 0),
        juntar = contas.reduce((s, r) => s + r.juntar.length, 0),
        contasNovas = docs.filter((a) => a.conta && analisaConta(a).nova);
      const numeros = Object.entries(numerosDosArquivos().meses).filter(
        ([k, M]) => mudancasDoMes(k, M).muda,
      );
      const partes = [
        numeros.length
          ? numeros.length === 1
            ? `os números de ${nomeDoMes(numeros[0][0])}`
            : `os números de ${numeros.length} meses`
          : "",
        novos ? plural(novos, "lançamento", "lançamentos") : "",
        contasNovas.length
          ? contasNovas.length === 1
            ? `a ${tipoDaConta(contasNovas[0].conta).nome}`
            : `${contasNovas.length} contas da casa`
          : "",
      ].filter(Boolean);
      const rotulo = A.salvando
        ? "Gravando…"
        : partes.length > 1
          ? "Gravar tudo" // cada parte já diz no Conferir quanto grava; o rótulo longo não cabe no botão
          : partes.length
            ? `Gravar ${partes[0]}`
            : juntar
              ? "Juntar com o que já estava"
              : "Nada novo para gravar";
      pe = `<button type="button" class="botao botao--secundario" data-arq-voltar>Voltar</button><button type="button" class="botao" data-arq-gravar${A.salvando || (!partes.length && !juntar && contas.length === extratos.length) ? " disabled" : ""}${A.salvando ? ' aria-busy="true"' : ""}>${icone("check")}<span>${rotulo}</span></button>`;
    }
    const voltar =
      A.passo > 1
        ? `<button type="button" class="botao botao--secundario botao--icone" data-arq-voltar aria-label="Voltar para os arquivos">${icone("arrow-left")}</button>`
        : "";
    el.innerHTML =
      `<div class="painel__cab">${voltar}<h2 class="painel__titulo" id="arquivos-t" tabindex="-1">${TITULOS_DOS_ARQUIVOS[A.passo - 1]}</h2><button type="button" class="botao botao--discreto botao--icone" data-arq-fechar aria-label="Fechar sem gravar" title="Fechar sem gravar">${icone("x")}</button></div>` +
      `<div class="painel__corpo">${progresso}${corpo}</div>` +
      `<div class="painel__pe">${pe}</div>`;
    el.hidden = false;
    if (foco && $(foco)) $(foco).focus({ preventScroll: true });
  }
  function abreArquivos(origem) {
    if (S.reg) fechaRegistro();
    S.arq = {
      passo: 1,
      arquivos: [],
      escolhas: {},
      bancos: {},
      meios: {},
      entradas: {},
      erros: {},
      erro: "",
      senhaDe: null,
      voltarPara: origem,
      regrar: {}, // gastos com "Usar sempre para" marcado, pela chave do arquivo
      regrasAbertas: false, // a lista Suas regras à vista
      regraEditando: null, // a regra com a categoria aberta para mudar
    };
    arquivosPainel();
    $("arquivos-t").focus();
  }
  function fechaArquivos() {
    const origem = S.arq && S.arq.voltarPara;
    S.arq = null; // os arquivos lidos e os PDFs abertos saem da memória
    arquivosPainel();
    if (origem && origem.isConnected) origem.focus();
  }
  function passoDosArquivos(passo) {
    S.arq.passo = passo;
    S.arq.erro = "";
    arquivosPainel();
    if (passo === 2 && $("arq-senha")) $("arq-senha").focus();
    else $("arquivos-t").focus();
  }
  const proximaSenha = () => S.arq.arquivos.find((a) => a.estado === "senha");
  async function abreComSenha() {
    const A = S.arq,
      a = A.arquivos.find((x) => x.id === A.senhaDe),
      campo = $("arq-senha");
    if (!a || !campo || A.abrindo) return;
    const senha = campo.value;
    campo.value = ""; // a senha não fica nem no campo
    if (!senha) {
      a.senhaErrada = true;
      arquivosPainel();
      $("arq-senha").focus();
      return;
    }
    A.abrindo = true;
    arquivosPainel();
    await abrePdf(a, senha);
    A.abrindo = false;
    if (S.arq !== A) return;
    if (a.estado === "senha") {
      arquivosPainel();
      $("arq-senha").focus();
      return;
    }
    const outra = proximaSenha();
    if (outra) {
      A.senhaDe = outra.id;
      passoDosArquivos(2);
    } else passoDosArquivos(1);
  }
  async function gravaArquivos() {
    const A = S.arq;
    if (!live() || A.salvando) return;
    const docs = ofxProntos();
    A.erros = {};
    for (const a of docs)
      if (!analisaOFX(a).banco)
        A.erros["banco-" + a.id] = "Escolha o banco para conferir este arquivo.";
    if (Object.keys(A.erros).length) {
      arquivosPainel();
      const r = $("arquivos").querySelector("[data-arq-banco]");
      if (r) r.focus();
      return;
    }
    const contas = docs.map((a) => ({ a, r: analisaOFX(a) }));
    // As regras marcadas: precisam de categoria. Uma por descrição; a nova troca a antiga.
    const marcadas = contas.flatMap(({ r }) => r.novos).filter((l) => A.regrar[l.chave]);
    const semCategoria = marcadas.find((l) => !l.cat);
    if (semCategoria) {
      A.erro = `Escolha a categoria de ${semCategoria.desc} para usar sempre.`;
      arquivosPainel();
      const sel = $("arquivos").querySelector(`[data-arq-cat="${CSS.escape(semCategoria.chave)}"]`);
      if (sel) {
        const d = sel.closest("details");
        if (d) d.open = true;
        sel.focus();
      }
      return;
    }
    const regrasAntes = listaDeRegras();
    const novasRegras = {};
    for (const l of marcadas)
      novasRegras[chaveDaRegra(l.desc)] = { chave: chaveDaRegra(l.desc), desc: l.desc, cat: l.cat };
    const qtdRegras = Object.keys(novasRegras).length;
    // As contas da casa novas (luz, gás, internet) viram compromissos do mês do vencimento.
    const luzes = prontos()
      .filter((a) => a.conta && analisaConta(a).nova)
      .map((a) => {
        const r = analisaConta(a);
        return {
          chave: r.chave,
          item: cap(tipoDaConta(a.conta).nome),
          empresa: a.conta.empresa,
          ref: a.conta.ref,
          vence: a.conta.vence,
          valor: a.conta.valor,
          meio: r.meio,
          substitui: r.fixo ? r.fixo.item : "",
          origem: "arquivo",
        };
      });
    // Os números do mês que mudam (fase 9) e o que é cada entrada, lembrado para a próxima vez.
    const { meses: numeros } = numerosDosArquivos();
    const mesesQueMudam = Object.keys(numeros)
      .sort()
      .filter((k) => mudancasDoMes(k, numeros[k]).muda);
    const lembrancasAntes = lembrancasDeEntrada();
    const lembrar = {};
    for (const k of mesesQueMudam)
      for (const e of numeros[k].entradas)
        lembrar[chaveDaRegra(e.desc)] = { chave: chaveDaRegra(e.desc), tipo: tipoDaEntrada(e) };
    const agora = new Date().toISOString();
    const novos = [],
      juntados = [];
    for (const { r } of contas) {
      for (const l of r.novos)
        novos.push({
          id: novoId(),
          dados: {
            data: l.data,
            desc: l.desc,
            cat: l.cat || "",
            meio: l.meio,
            valor: l.valor,
            registradoEm: agora,
            fitid: l.chave,
            origem: "arquivo",
            ...(l.mes ? { mes: l.mes } : {}),
          },
        });
      for (const l of r.juntar) {
        const { id, ...antes } = l.lanc;
        juntados.push({ id, antes, depois: { ...antes, fitid: l.chave } });
      }
    }
    A.salvando = true;
    arquivosPainel();
    const feitos = [];
    try {
      for (const x of novos) {
        await S.db.doc("lancamentos/" + x.id).set(x.dados);
        feitos.push(
          Object.assign(() => S.db.doc("lancamentos/" + x.id).delete(), { lancamento: true }),
        );
      }
      for (const x of juntados) {
        await S.db.doc("lancamentos/" + x.id).set(x.depois);
        feitos.push(() => S.db.doc("lancamentos/" + x.id).set(x.antes));
      }
      if (luzes.length) {
        const C = S.comp || { parcelas: [], fixos: [] };
        await S.db.doc("config/compromissos").set({ ...C, contas: contasDaCasa().concat(luzes) });
        feitos.push(() => S.db.doc("config/compromissos").set(C));
      }
      for (const k of mesesQueMudam) {
        const antes = S.meses[k] ? structuredClone(S.meses[k]) : null,
          M = numeros[k];
        await S.db.doc("meses/" + k).set({
          ...(antes || {}),
          ...M.campos,
          ...(Object.keys(M.bancos).length
            ? { bancos: { ...((antes && antes.bancos) || {}), ...M.bancos } }
            : {}),
        });
        feitos.push(() =>
          antes ? S.db.doc("meses/" + k).set(antes) : S.db.doc("meses/" + k).delete(),
        );
      }
      if (Object.keys(lembrar).length) {
        await S.db.doc("config/entradas").set({
          lista: lembrancasAntes.filter((x) => !lembrar[x.chave]).concat(Object.values(lembrar)),
        });
        feitos.push(() => S.db.doc("config/entradas").set({ lista: lembrancasAntes }));
      }
      if (qtdRegras) {
        await S.db.doc("config/regras").set({
          lista: regrasAntes
            .filter((g) => !novasRegras[g.chave])
            .concat(Object.values(novasRegras)),
        });
        feitos.push(() => S.db.doc("config/regras").set({ lista: regrasAntes }));
      }
    } catch (e) {
      // Nada pela metade: o que já tinha sido gravado volta. Sem internet, nem isso dá: então a mensagem diz o que ficou.
      let ficaram = 0,
        ficouLancamento = 0;
      for (const desfaz of feitos.reverse())
        await desfaz().catch(() => {
          ficaram++;
          if (desfaz.lancamento) ficouLancamento++;
        });
      A.salvando = false;
      A.erro = !ficaram
        ? naoSalvou(e, "Não deu para gravar agora. Nada foi gravado: tente de novo.")
        : `Não deu para gravar tudo. Parte já entrou${ficouLancamento ? ` (${ficouLancamento} de ${novos.length} ${novos.length === 1 ? "lançamento" : "lançamentos"})` : ""} e não deu para tirar. Tente de novo: o que já entrou não se repete.`;
      arquivosPainel();
      return;
    }
    const nomes = listar([
      ...new Set(
        contas.map(({ a, r }) => `${NOME_DO_BANCO[r.banco]}, ${a.ofx.cartao ? "cartão" : "conta"}`),
      ),
    ]);
    const detalhe = [
      contas.length
        ? `${nomes} · ${plural(novos.length, "lançamento novo", "lançamentos novos")}`
        : "",
      qtdRegras ? plural(qtdRegras, "regra nova", "regras novas") : "",
      mesesQueMudam.length
        ? `números de ${listar(mesesQueMudam.map((k) => porExtenso(k)))} no Fechar o mês`
        : "",
      luzes.length
        ? luzes.length === 1
          ? `${luzes[0].item.toLowerCase()} de ${brl(luzes[0].valor)} nos compromissos de ${porExtenso(luzes[0].vence.slice(0, 7))}`
          : `${luzes.length} contas da casa nos compromissos`
        : "",
    ].filter(Boolean);
    fechaArquivos();
    mostraDesfazer(
      "Tudo gravado",
      cap(detalhe.join(" · ")),
      async () => {
        for (const desfaz of feitos.slice().reverse()) await desfaz();
      },
      {
        ok: [
          "Arquivos desfeitos",
          `O que veio dos arquivos saiu do painel${qtdRegras ? ", e as regras novas também" : ""}.`,
        ],
        erro: ["Não deu para desfazer agora", "Apague os lançamentos na lista do Mês."],
      },
    );
  }

  document.addEventListener("click", async (e) => {
    const abrir = e.target.closest("[data-arquivos]");
    if (abrir) {
      if (S.arq && S.arq.voltarPara === abrir) return fechaArquivos();
      return abreArquivos(abrir);
    }
    if (!S.arq || !e.target.closest("#arquivos")) return;
    const A = S.arq;
    if (e.target.closest("[data-arq-fechar]")) return fechaArquivos();
    if (e.target.closest("[data-arq-digitar]")) return fechaArquivos(); // o link segue para o Fechar o mês
    if (e.target.closest("#arq-escolher")) return $("arq-input").click();
    if (e.target.closest("[data-arq-voltar]")) return passoDosArquivos(1);
    const tirar = e.target.closest("[data-arq-tirar]");
    if (tirar) {
      const a = A.arquivos.find((x) => x.id === tirar.dataset.arqTirar);
      A.arquivos = A.arquivos.filter((x) => x !== a);
      arquivosPainel();
      $("arq-msg").textContent = a ? `${a.nome} saiu da lista.` : "";
      $("arq-escolher").focus();
      return;
    }
    const senha = e.target.closest("[data-arq-senha]");
    if (senha) {
      A.senhaDe = senha.dataset.arqSenha;
      return passoDosArquivos(2);
    }
    if (e.target.closest("[data-arq-pular]")) {
      const a = A.arquivos.find((x) => x.id === A.senhaDe);
      if (a)
        Object.assign(a, { estado: "pulado", meta: "PDF com senha · pulado", senhaErrada: false });
      const outra = proximaSenha();
      if (outra) {
        A.senhaDe = outra.id;
        return passoDosArquivos(2);
      }
      return passoDosArquivos(1);
    }
    if (e.target.closest("[data-arq-abrir]")) return abreComSenha();
    if (e.target.closest("[data-arq-continuar]")) {
      if (A.arquivos.some((a) => a.estado === "lendo")) {
        A.erro = "Espere terminar de ler os arquivos.";
        return arquivosPainel();
      }
      const outra = proximaSenha();
      if (outra) {
        A.senhaDe = outra.id;
        return passoDosArquivos(2);
      }
      if (!prontos().length) {
        A.erro = A.arquivos.some((a) => a.estado === "nao-sei")
          ? "Ainda não há o que conferir: eu ainda não sei ler estes arquivos. Por enquanto, digite os valores em Fechar o mês."
          : "Nenhum arquivo pronto para conferir. Escolha um OFX ou um PDF.";
        arquivosPainel();
        return;
      }
      return passoDosArquivos(3);
    }
    if (e.target.closest("[data-arq-gravar]")) return gravaArquivos();
    if (e.target.closest("[data-arq-regras]")) {
      A.regrasAbertas = true;
      A.erro = "";
      arquivosPainel();
      return $("arquivos-t").focus();
    }
    if (e.target.closest("[data-arq-regras-voltar]")) {
      A.regrasAbertas = false;
      A.regraEditando = null;
      A.erro = "";
      arquivosPainel();
      const link = $("arquivos").querySelector("[data-arq-regras]");
      return (link || $("arquivos-t")).focus();
    }
    const mudar = e.target.closest("[data-regra-mudar]");
    if (mudar) {
      const chave = mudar.dataset.regraMudar;
      A.regraEditando = A.regraEditando === chave ? null : chave;
      A.erro = "";
      arquivosPainel();
      return A.regraEditando
        ? $("regra-cat").focus()
        : $("arquivos")
            .querySelector(`[data-regra-mudar="${CSS.escape(chave)}"]`)
            .focus();
    }
    const cancelar = e.target.closest("[data-regra-cancelar]");
    if (cancelar) {
      A.regraEditando = null;
      arquivosPainel();
      return $("arquivos")
        .querySelector(`[data-regra-mudar="${CSS.escape(cancelar.dataset.regraCancelar)}"]`)
        .focus();
    }
    const salvar = e.target.closest("[data-regra-salvar]");
    if (salvar) {
      const chave = salvar.dataset.regraSalvar,
        cat = $("regra-cat").value,
        g = listaDeRegras().find((x) => x.chave === chave);
      if (!g) return;
      if (!cat) {
        A.erro = "Escolha a categoria. Para não usar mais esta regra, apague.";
        arquivosPainel();
        return $("regra-cat").focus();
      }
      await salvaRegras(
        listaDeRegras().map((x) => (x.chave === chave ? { ...x, cat } : x)),
        "Regra mudada",
        `${g.desc} vai sempre para ${cat}`,
      );
      const b = $("arquivos").querySelector(`[data-regra-mudar="${CSS.escape(chave)}"]`);
      return (b || $("arquivos-t")).focus();
    }
    const apagar = e.target.closest("[data-regra-apagar]");
    if (apagar) {
      const chave = apagar.dataset.regraApagar,
        g = listaDeRegras().find((x) => x.chave === chave);
      if (!g) return;
      await salvaRegras(
        listaDeRegras().filter((x) => x.chave !== chave),
        "Regra apagada",
        `${g.desc} não vai mais sozinho para ${g.cat}`,
      );
      return $("arquivos-t").focus();
    }
    const copiar = e.target.closest("[data-arq-copiar]");
    if (copiar) {
      const a = A.arquivos.find((x) => x.id === copiar.dataset.arqCopiar);
      try {
        await navigator.clipboard.writeText(semNumeros(a.texto));
        $("arq-msg").textContent =
          `Texto de ${a.nome} copiado, sem números. Agora é só mandar para quem cuida do site.`;
      } catch (err) {
        $("arq-msg").textContent =
          "Não deu para copiar. Abra Ver o texto que vai ser copiado e copie de lá.";
      }
      return;
    }
    if (e.target.closest("[data-arq-registrar]")) {
      const origem = A.voltarPara;
      fechaArquivos();
      return abreRegistro(origem);
    }
  });
  document.addEventListener("change", (e) => {
    if (!S.arq) return;
    if (e.target.id === "arq-input") {
      const lista = e.target.files;
      if (lista && lista.length) recebeArquivos(lista);
      return;
    }
    if (e.target.dataset.arqRegra !== undefined) {
      S.arq.regrar[e.target.dataset.arqRegra] = e.target.checked;
      return;
    }
    if (e.target.dataset.arqCat !== undefined) {
      S.arq.escolhas[e.target.dataset.arqCat] = e.target.value;
      return;
    }
    if (e.target.dataset.arqEntrada !== undefined) {
      // Muda os números do mês: desenha de novo e devolve o foco ao mesmo seletor.
      S.arq.entradas[e.target.dataset.arqEntrada] = e.target.value;
      const id = e.target.id;
      arquivosPainel();
      if ($(id)) $(id).focus();
      return;
    }
    if (e.target.dataset.arqMeio !== undefined) {
      S.arq.meios[e.target.dataset.arqMeio] = e.target.value;
      return;
    }
    if (e.target.dataset.arqBanco) {
      S.arq.bancos[e.target.dataset.arqBanco] = e.target.value;
      const { arqBanco } = e.target.dataset,
        valor = e.target.value;
      delete S.arq.erros["banco-" + arqBanco];
      arquivosPainel();
      const r = $("arquivos").querySelector(`[data-arq-banco="${arqBanco}"][value="${valor}"]`);
      if (r) r.focus();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!S.arq || !e.target.closest("#arquivos")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      fechaArquivos();
    } else if (e.key === "Enter" && e.target.id === "arq-senha") {
      e.preventDefault();
      abreComSenha();
    }
  });
  // Arrastar arquivos para a área de soltar (atalho: o botão é o caminho principal).
  const soltarAlvo = (e) =>
    S.arq && S.arq.passo === 1 && e.target.closest && e.target.closest("[data-arq-soltar]");
  document.addEventListener("dragover", (e) => {
    if (!soltarAlvo(e)) return;
    e.preventDefault();
    if (!S.arq.sobre) {
      S.arq.sobre = true;
      arquivosPainel();
    }
  });
  document.addEventListener("dragleave", (e) => {
    if (
      !S.arq ||
      !S.arq.sobre ||
      (e.relatedTarget &&
        e.target.closest &&
        e.target.closest("[data-arq-soltar]")?.contains(e.relatedTarget))
    )
      return;
    S.arq.sobre = false;
    arquivosPainel();
  });
  document.addEventListener("drop", (e) => {
    if (!soltarAlvo(e)) return;
    e.preventDefault();
    S.arq.sobre = false;
    recebeArquivos(e.dataTransfer.files);
  });

  /* Registrar gasto: abrir, andar entre os passos, conferir e gravar. Esc e o x fecham sem gravar. */
  function abreRegistro(origem) {
    if (S.arq) {
      S.arq = null; // um painel de cada vez
      arquivosPainel();
    }
    const ult = ultimoBanco();
    S.reg = {
      passo: 1,
      erros: {},
      voltarPara: origem,
      catTocada: false,
      sugestao: null,
      doUltimo: !!ult,
      campos: {
        valor: "",
        desc: "",
        cat: "",
        quando: "hoje",
        data: hojeISO(),
        banco: ult ? ult.banco : "santander",
        forma: ult ? ult.forma : "cartao",
        vale: (ult && ult.vale) || "VA",
        parcelas: "vista",
        vezes: "",
      },
    };
    registrarPainel();
    $("g-valor").focus();
  }
  // O banco, a forma e o vale de um meio guardado ("Cartão Inter", "Conta BB", "Caju VA").
  function camposDoMeio(meio) {
    const m = String(meio || "");
    if (isCaju(m)) return { banco: "caju", forma: "cartao", vale: m.replace(/^Caju\s*/, "") || "" };
    const b = BANCOS_DO_REGISTRO.find((x) => x[2] === m || x[3] === m);
    return b
      ? { banco: b[0], forma: b[3] === m ? "conta" : "cartao", vale: "VA" }
      : { banco: "", forma: /pix|d[ée]bito/i.test(m) ? "conta" : "cartao", vale: "VA" };
  }
  function abreEdicao(id, origem) {
    const x = S.lanc.find((l) => l.id === id);
    if (!x) return;
    if (S.arq) {
      S.arq = null; // um painel de cada vez
      arquivosPainel();
    }
    const doArquivo = x.origem === "arquivo" || !!x.fitid,
      [, nomeDoBanco] = BANCO_DO_MEIO[x.meio] || [];
    const trava = doArquivo
      ? `Valor, dia e banco vêm ${/^Cartão /.test(x.meio) ? "da fatura" : "do extrato"}${nomeDoBanco ? " do " + nomeDoBanco.split(",")[0] : ""} e não mudam aqui.`
      : Array.isArray(x.parcela)
        ? "Valor, dia e banco de uma compra parcelada não mudam aqui. Para mudar, apague e registre de novo."
        : "";
    const campos = {
      valor: n(x.valor).toFixed(2).replace(".", ","),
      desc: x.desc || "",
      cat: x.cat || "",
      quando: "outro",
      data: String(x.data || "").slice(0, 10),
      ...camposDoMeio(x.meio),
      parcelas: "vista",
      vezes: "",
    };
    S.reg = {
      editar: { id, antes: x, trava, inicio: { ...campos } },
      passo: 1,
      erros: {},
      voltarPara: origem,
      catTocada: true, // editando, a categoria não muda sozinha enquanto o nome é escrito
      sugestao: null,
      campos,
    };
    registrarPainel();
    $("g-desc").focus();
  }
  function fechaRegistro() {
    const origem = S.reg && S.reg.voltarPara;
    S.reg = null;
    registrarPainel();
    if (origem && origem.isConnected) origem.focus();
  }
  function vaiParaPasso(passo) {
    S.reg.passo = passo;
    S.reg.erros = {};
    registrarPainel();
    $("registrar-t").focus();
  }
  let tempoDoDesfazer = null;
  // depois: o que dizer quando o Desfazer dá certo e quando não dá. Sem ele, fala do Registrar gasto.
  const DEPOIS_DO_REGISTRO = {
    ok: ["Registro desfeito", "O gasto saiu dos lançamentos."],
    erro: ["Não deu para desfazer agora", "Tente apagar o gasto na lista de lançamentos."],
  };
  /* erro: a barra fica coral, com o ícone de alerta. Com fn, o botão vira "Tentar de novo" (o mesmo desfazer). */
  function mostraDesfazer(titulo, detalhe, fn, depois = DEPOIS_DO_REGISTRO, erro = false) {
    const el = $("regmsg");
    clearTimeout(tempoDoDesfazer);
    el.innerHTML =
      `<div class="desfazer desfazer--flutuante${erro ? " desfazer--erro" : ""}" style="--duracao: 10s"><span class="desfazer__icone">${icone(erro ? "circle-alert" : "circle-check")}</span><span class="desfazer__texto"><span class="desfazer__titulo">${esc(titulo)}</span><span class="desfazer__detalhe">${esc(detalhe)}</span></span>` +
      (fn
        ? `<button type="button" class="botao desfazer__acao" data-reg-desfazer>${icone("undo-2")}${erro ? "Tentar de novo" : "Desfazer"}</button><button type="button" class="botao botao--icone desfazer__fechar" data-reg-fechar-aviso aria-label="Fechar" title="Fechar">${icone("x")}</button><span class="desfazer__tempo" aria-hidden="true"></span>`
        : "") +
      `</div>`;
    el.desfazer = fn;
    el.depois = depois;
    const some = () => {
      if (el.matches(":hover, :focus-within")) tempoDoDesfazer = setTimeout(some, 2000);
      else el.innerHTML = "";
    };
    tempoDoDesfazer = setTimeout(some, fn ? 10000 : 4000);
  }
  /* Dispensar um aviso (X) e Voltar a mostrar. A tela muda na hora; se o banco não gravar, volta como estava. */
  async function mudaAviso(b, esconder) {
    const { avisoChave: c, avisoMes: k, avisoNivel: lv } = b.dataset;
    if (lv === "hi") {
      const lista = gravesEscondidos().filter((x) => x !== k + ":" + c);
      if (esconder) lista.push(k + ":" + c);
      guardaGraves(lista);
      render();
      return;
    }
    const antes = avisosDispensados(),
      limite = addM(curKey, -12),
      lista = antes.filter(
        (x) => !(x.c === c && x.k === k) && (x.k >= limite || x.k === CONQUISTA),
      );
    if (esconder) lista.push({ c, k });
    S.avisos = { lista };
    render();
    try {
      await S.db.doc("config/avisos").set({ lista });
    } catch (err) {
      S.avisos = { lista: antes };
      render();
      throw err;
    }
  }
  // Dispensar uma conquista: some de vez, com Desfazer. O foco vai para o título do bloco.
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-conquista]");
    if (!b) return;
    const copia = {
      dataset: { avisoChave: b.dataset.conquista, avisoMes: CONQUISTA, avisoNivel: "ok" },
    };
    try {
      await mudaAviso(copia, true);
    } catch (err) {
      return mostraDesfazer(
        "Não deu para dispensar agora",
        naoSalvou(err, "Verifique a conexão e tente outra vez."),
        null,
        undefined,
        true,
      );
    }
    $("inicio-mes-t").focus?.();
    mostraDesfazer(
      "Conquista dispensada",
      "Ela não aparece de novo.",
      () => mudaAviso(copia, false),
      {
        ok: ["Conquista de volta", "Ela aparece de novo no Início."],
        erro: ["Não deu para desfazer agora", "Tente de novo."],
      },
    );
  });
  // Depois de redesenhar, o foco vai para o próximo X da mesma caixa (ou para a lista dos dispensados).
  function focoDepoisDoAviso(caixa, i) {
    const el = caixa && $(caixa);
    if (!el) return;
    const visiveis = (sel) =>
      [...el.querySelectorAll(sel)].filter((x) =>
        x.checkVisibility ? x.checkVisibility() : x.offsetParent,
      );
    const xs = visiveis("[data-aviso-dispensar]");
    const alvo = xs[Math.min(i, xs.length - 1)] || visiveis("summary").pop();
    if (alvo) alvo.focus();
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-aviso-dispensar], [data-aviso-voltar]");
    if (!b) return;
    const esconder = b.hasAttribute("data-aviso-dispensar"),
      grave = b.dataset.avisoNivel === "hi",
      caixa = b.closest("#ipend"),
      id = caixa ? caixa.id : null,
      i = caixa ? [...caixa.querySelectorAll("[data-aviso-dispensar]")].indexOf(b) : 0,
      abertos = caixa
        ? [...caixa.querySelectorAll("details[data-avisos][open]")].map((d) => d.dataset.avisos)
        : [];
    const reabre = () => {
      if (!id) return;
      for (const nome of abertos) {
        const d = $(id).querySelector(`details[data-avisos="${nome}"]`);
        if (d) d.open = true;
      }
    };
    const copia = { dataset: Object.assign({}, b.dataset) };
    try {
      await mudaAviso(copia, esconder);
    } catch (err) {
      reabre();
      mostraDesfazer(
        esconder ? "Não deu para dispensar agora" : "Não deu para mostrar de novo agora",
        naoSalvou(err, "Verifique a conexão e tente outra vez."),
        null,
        undefined,
        true,
      );
      return;
    }
    reabre();
    if (esconder) focoDepoisDoAviso(id, Math.max(i, 0));
    else focoDepoisDoAviso(id, 0);
    const desfaz = () => mudaAviso(copia, !esconder).then(reabre);
    if (!esconder) return mostraDesfazer("Aviso de volta", "Ele aparece de novo na lista.");
    mostraDesfazer(
      grave ? "Aviso escondido até a próxima visita" : "Aviso dispensado",
      grave
        ? "Ele volta na próxima visita, enquanto o problema continuar."
        : "Ele volta se a situação mudar. Para ver de novo, abra os avisos dispensados.",
      desfaz,
      {
        ok: ["Aviso de volta", "Ele aparece de novo na lista."],
        erro: ["Não deu para desfazer agora", "Abra os avisos dispensados e use Voltar a mostrar."],
      },
    );
  });
  document.addEventListener("click", async (e) => {
    const editar = e.target.closest("[data-editar-lanc]");
    if (editar) {
      if (S.reg && S.reg.voltarPara === editar) return fechaRegistro();
      return abreEdicao(editar.dataset.editarLanc, editar);
    }
    const abrir = e.target.closest("[data-registrar]");
    if (abrir) {
      if (S.reg && S.reg.voltarPara === abrir) return fechaRegistro();
      return abreRegistro(abrir);
    }
    if (e.target.closest("[data-reg-desfazer]")) {
      const el = $("regmsg"),
        fn = el.desfazer,
        depois = el.depois || DEPOIS_DO_REGISTRO;
      el.desfazer = null;
      try {
        await fn();
        mostraDesfazer(...depois.ok);
      } catch (err) {
        mostraDesfazer(...depois.erro, fn, depois, true);
      }
      return;
    }
    if (e.target.closest("[data-reg-fechar-aviso]")) {
      clearTimeout(tempoDoDesfazer);
      $("regmsg").innerHTML = "";
      return;
    }
    if (!S.reg) return;
    if (e.target.closest("[data-reg-fechar]")) return fechaRegistro();
    if (e.target.closest("[data-reg-voltar]")) return vaiParaPasso(S.reg.passo - 1);
    const op = e.target.closest("button[data-reg-campo]");
    if (op) {
      S.reg.campos[op.dataset.regCampo] = op.dataset.valor;
      registrarPainel();
      const mesmo = document.querySelector(
        `#registrar [data-reg-campo="${op.dataset.regCampo}"][data-valor="${op.dataset.valor}"]`,
      );
      if (op.dataset.regCampo === "quando" && op.dataset.valor === "outro" && $("g-data"))
        $("g-data").focus();
      else if (mesmo) mesmo.focus();
    }
  });
  document.addEventListener("input", (e) => {
    const campo = e.target.dataset && e.target.dataset.regTexto;
    if (!S.reg || !campo) return;
    const R = S.reg;
    R.campos[campo] = e.target.value;
    if (campo === "cat") R.catTocada = true;
    if (campo === "desc" && !R.catTocada) {
      // Sugere a categoria enquanto a descrição é escrita, sem tirar o foco do campo.
      R.sugestao = sugereCategoria(e.target.value);
      R.campos.cat = R.sugestao ? R.sugestao.cat : "";
      $("g-cat").value = R.campos.cat;
    }
    if (campo === "desc" || campo === "cat") $("g-cat-ajuda").innerHTML = ajudaDaCategoria(R);
  });
  document.addEventListener("change", (e) => {
    if (!S.reg || !e.target.closest("#registrar")) return;
    const campo = e.target.dataset.regCampo || e.target.dataset.regTexto;
    if (campo !== "banco" && campo !== "vale") return;
    S.reg.campos[campo] = e.target.value;
    S.reg.doUltimo = false;
    registrarPainel();
    const el =
      campo === "banco"
        ? document.querySelector("#registrar input[name=g-banco]:checked")
        : $("g-vale");
    if (el) el.focus();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.reg && e.target.closest("#registrar")) {
      e.preventDefault();
      fechaRegistro();
    }
  });
  document.addEventListener("submit", async (e) => {
    if (!e.target.closest("[data-form-registrar]") || !S.reg) return;
    e.preventDefault();
    const R = S.reg,
      c = R.campos,
      erros = {};
    if (R.editar) return salvaEdicao(R);
    if (R.passo === 1) {
      if (!(parse(c.valor) > 0)) erros.valor = "Escreva quanto foi, como 64,00.";
      if (!c.desc.trim()) erros.desc = "Escreva com o quê, como Jantar com amigos.";
      if (c.quando === "outro") {
        if (!c.data) erros.data = "Escolha o dia da compra.";
        else if (c.data > hojeISO()) erros.data = "Escolha hoje ou um dia que já passou.";
        else if (c.data < MIN + "-01") erros.data = `Os dados começam em ${porExtenso(MIN)}.`;
      }
      if (Object.keys(erros).length) {
        R.erros = erros;
        registrarPainel();
        $(erros.valor ? "g-valor" : erros.desc ? "g-desc" : "g-data").focus();
        return;
      }
      return vaiParaPasso(2);
    }
    if (R.passo === 2) {
      const v = String(c.vezes).trim();
      if (parcelado(c) && !(/^\d+$/.test(v) && +v >= 2 && +v <= 24)) {
        R.erros = { vezes: "Escreva em quantas vezes, de 2 a 24." };
        registrarPainel();
        $("g-vezes").focus();
        return;
      }
      return vaiParaPasso(3);
    }
    if (!live()) {
      R.erros = { geral: "Seus dados ainda não carregaram. Tente de novo em instantes." };
      return registrarPainel();
    }
    const g = gastoDoRegistro(c),
      id = novoId(),
      k = mesDe(g);
    // Parcelado: as parcelas entram nos compromissos, ligadas ao lançamento pelo mesmo id.
    const vezes = g.parcela ? g.parcela[1] : 1,
      total = parse(c.valor);
    if (vezes > 1) g.parcelamento = id;
    try {
      await S.db.doc("lancamentos/" + id).set(g);
      if (vezes > 1) {
        const C = S.comp || { parcelas: [], fixos: [] };
        const nova = {
          id,
          item: g.desc,
          meio: { santander: "Santander", inter: "Inter", bb: "BB" }[c.banco],
          de: k,
          ate: addM(k, vezes - 1),
          valor: parcelasDe(total, vezes).cada,
        };
        try {
          await S.db
            .doc("config/compromissos")
            .set({ ...C, parcelas: [...(C.parcelas || []), nova] });
        } catch (err) {
          await S.db.doc("lancamentos/" + id).delete();
          throw err;
        }
      }
    } catch (err) {
      R.erros = { geral: naoSalvou(err, "Não deu para registrar agora. Tente de novo.") };
      registrarPainel();
      return;
    }
    fechaRegistro();
    mostraDesfazer(
      "Gasto registrado",
      vezes > 1
        ? `${g.desc} · ${brl(total)} em ${vezes} vezes · 1ª parcela em ${quandoDoMes(k)}`
        : `${g.desc} · ${brl(g.valor)} · entra em ${quandoDoMes(k)}`,
      async () => {
        await S.db.doc("lancamentos/" + id).delete();
        if (vezes > 1) await tiraParcelamento(id);
      },
    );
  });
  /* Salvar a edição: só o que mudou; o resto do lançamento (de onde veio, quando foi registrado) fica. */
  async function salvaEdicao(R) {
    const c = R.campos,
      { id, antes, trava, inicio } = R.editar,
      erros = {};
    if (!c.desc.trim()) erros.desc = "Escreva com o quê, como Jantar com amigos.";
    if (!trava) {
      if (!(parse(c.valor) > 0)) erros.valor = "Escreva quanto foi, como 64,00.";
      if (!c.data) erros.data = "Escolha o dia da compra.";
      else if (c.data > hojeISO()) erros.data = "Escolha hoje ou um dia que já passou.";
      else if (c.data < MIN + "-01") erros.data = `Os dados começam em ${porExtenso(MIN)}.`;
    }
    if (Object.keys(erros).length) {
      R.erros = erros;
      registrarPainel();
      $(erros.desc ? "g-desc" : erros.valor ? "g-valor" : "g-data").focus();
      return;
    }
    if (!live()) {
      R.erros = { geral: "Seus dados ainda não carregaram. Tente de novo em instantes." };
      return registrarPainel();
    }
    const { id: _, ...dados } = antes;
    const novo = { ...dados, desc: c.desc.trim(), cat: c.cat };
    if (!trava) {
      novo.valor = parse(c.valor);
      novo.data = c.data;
      const mudouMeio = ["banco", "forma", "vale"].some((q) => c[q] !== inicio[q]);
      if (mudouMeio) novo.meio = meioDoRegistro(c);
      // O mês vem do dia e do meio; um "mes" fixo só vale enquanto os dois não mudam.
      if (mudouMeio || c.data !== inicio.data) delete novo.mes;
    }
    const mudou = ["desc", "cat", "valor", "data", "meio"].some((q) => novo[q] !== dados[q]);
    if (!mudou) return fechaRegistro();
    novo.editadoEm = new Date().toISOString();
    // Parcelado: o nome das outras parcelas acompanha o do lançamento.
    const C = S.comp || { parcelas: [], fixos: [] },
      comParcelas =
        antes.parcelamento &&
        novo.desc !== dados.desc &&
        (C.parcelas || []).some((p) => p.id === antes.parcelamento);
    try {
      await S.db.doc("lancamentos/" + id).set(novo);
      if (comParcelas)
        await S.db.doc("config/compromissos").set({
          ...C,
          parcelas: C.parcelas.map((p) =>
            p.id === antes.parcelamento ? { ...p, item: novo.desc } : p,
          ),
        });
    } catch (err) {
      R.erros = { geral: naoSalvou(err, "Não deu para salvar agora. Tente de novo.") };
      registrarPainel();
      return;
    }
    fechaRegistro();
    mostraDesfazer(
      "Lançamento salvo",
      `${novo.desc} · ${brl(n(novo.valor))} · entra em ${quandoDoMes(mesDe(novo))}`,
      async () => {
        await S.db.doc("lancamentos/" + id).set(dados);
        if (comParcelas) await S.db.doc("config/compromissos").set(C);
      },
      {
        ok: ["Edição desfeita", "O lançamento voltou a ser como era."],
        erro: ["Não deu para desfazer agora", "Abra o lançamento no lápis e corrija à mão."],
      },
    );
  }
  // Lançamento sem categoria: escolher a categoria na lista do Mês ou no "Sem categoria" do Para onde foi.
  // No Para onde foi, a lista continua aberta e o foco vai para o próximo lançamento sem categoria.
  document.addEventListener("change", async (e) => {
    const id = e.target.dataset && e.target.dataset.catDe;
    if (!id || !e.target.value || !live()) return;
    const x = S.lanc.find((l) => l.id === id);
    if (!x) return;
    const noParaOndeFoi = !!e.target.closest("[data-semcat]");
    const posicao = noParaOndeFoi
      ? [...document.querySelectorAll("[data-semcat] [data-cat-de]")].indexOf(e.target)
      : -1;
    const msg = () => (noParaOndeFoi ? "mscmsg" : "mlmsg");
    const { id: _, ...dados } = x;
    try {
      await S.db.doc("lancamentos/" + id).set({ ...dados, cat: e.target.value });
      if (noParaOndeFoi) {
        const resto = document.querySelectorAll("[data-semcat] [data-cat-de]");
        const proximo = resto[Math.min(posicao, resto.length - 1)];
        if (proximo) proximo.focus();
        else {
          // Acabaram os sem categoria: o foco vai para o título do bloco.
          const titulo = $("dinheiro-t");
          titulo.setAttribute("tabindex", "-1");
          titulo.focus({ preventScroll: true });
        }
      }
      undoMsg(msg(), `“${x.desc}” agora é ${e.target.value}.`, async () => {
        await S.db.doc("lancamentos/" + id).set(dados);
      });
    } catch (err) {
      $(msg()).textContent = naoSalvou(err, "Não deu para salvar agora. Tente de novo.");
    }
  });
  // A lista "Sem categoria" do Para onde foi lembra se está aberta: escolher uma categoria redesenha a tela.
  document.addEventListener(
    "toggle",
    (e) => {
      if (e.target.matches && e.target.matches("[data-semcat]")) S.semCatAberto = e.target.open;
    },
    true,
  );

  /* ================= Revisão do mês =================
   Uma vez por mês, a dois, sobre o mês que acabou (o anterior ao de hoje). Tela própria, em 5 passos e o Pronto.
   Só muda o que vocês escolherem: a categoria do que ficou sem, o valor de um combinado (do mês seguinte em diante:
   o mês revisado nunca muda) e as decisões, que aparecem nas notas do mês seguinte. O passo em que pararam fica
   salvo em meses/AAAA-MM.revisao; ao concluir, fica revisao.feita. */
  const NOMES_DOS_PASSOS = (k) => [
    "O que falta",
    "Resultado",
    "Combinados",
    "Reserva",
    cap(nomeDoMes(addM(k, 1))),
  ];
  const TOTAL_DE_PASSOS = 5;
  const mesDaRevisao = () => addM(curKey, -1);
  const dataCurta = (iso) => {
    const d = new Date(iso);
    return `${d.getDate()} ${MES[d.getMonth()].slice(0, 3)}`;
  };
  // O estado da revisão aberta. Começa de onde vocês pararam, se houver um rascunho salvo.
  function estadoDaRevisao() {
    const k = mesDaRevisao();
    if (S.rev && S.rev.k === k) return S.rev;
    const r = (S.meses[k] || {}).revisao || {};
    const rasc = r.rascunho || null;
    S.rev = {
      k,
      passo: rasc ? Math.min(TOTAL_DE_PASSOS, Math.max(1, Math.round(n(r.passo)) || 1)) : 1,
      feitos: rasc && Array.isArray(r.feitos) ? r.feitos.filter((x) => x >= 1 && x <= 5) : [],
      escolhas: rasc && rasc.escolhas ? JSON.parse(JSON.stringify(rasc.escolhas)) : {},
      nota: rasc && typeof rasc.nota === "string" ? rasc.nota : null, // null: o texto vem das escolhas
      cats: [], // lançamentos categorizados nesta revisão: {id, antes}
      erros: {},
      erro: "",
      salvando: false,
      pronto: null, // o resumo depois de concluir
    };
    return S.rev;
  }
  // Os combinados do mês revisado, com os grupos Necessidades e Desejos. O de guardar fica no passo Reserva.
  function combinadosDaRevisao(c) {
    const itens = itensDosCombinados(c).map(([chave, gasto, de, vazio]) => ({
      chave,
      gasto,
      de,
      vazio,
    }));
    for (const g of ["Necessidades", "Desejos"]) {
      const de = n(c.m.grupos[g]);
      if (!(de > 0)) continue;
      const cats = CATS.filter((x) => x[1] === g).map((x) => x[0]);
      const tem = c.L.some((x) => !isCaju(x.meio) && cats.includes(x.cat));
      itens.push({
        chave: "grupo:" + g,
        gasto: tem ? cats.reduce((a, x) => a + c.fora(x), 0) : null,
        de,
        vazio: "sem lançamentos",
      });
    }
    return itens;
  }
  const passou = (it) => it.gasto !== null && it.gasto > it.de + 0.005;
  const escolhaDe = (r, chave) => r.escolhas[chave] || { acao: "manter", valor: "" };
  const valorNovo = (e) =>
    e.acao === "mudar" && parse(e.valor) !== null ? emCentavos(parse(e.valor)) : null;
  const valorInvalido = (e) => e.acao === "mudar" && !(valorNovo(e) > 0);
  // As decisões que já vêm escritas no passo do mês seguinte, a partir do que vocês escolheram nos Combinados.
  function decisoesDasEscolhas(r, itens) {
    return itens
      .filter(passou)
      .map((it) => {
        const nome = nomeDoCombinado(it.chave),
          v = valorNovo(escolhaDe(r, it.chave));
        return v > 0 && Math.abs(v - it.de) > 0.005
          ? `${nome} passa de ${brl(it.de)} para ${brl(v)}.`
          : `Manter ${nome} em ${brl(it.de)}.`;
      })
      .join("\n");
  }
  const notaDaRevisao = (r, itens) => (r.nota === null ? decisoesDasEscolhas(r, itens) : r.nota);
  // Para cada banco: tem o extrato da conta e a fatura do mês? Sem os números, nada está completo.
  function bancosDaRevisao(f) {
    return BANCOS_DO_MES.map((b) => {
      const junto = b.junto && has(f, b.junto);
      const conta = junto || b.conta.some((x) => has(f, x)),
        fatura = junto || has(f, b.fatura);
      return { b, conta, fatura };
    });
  }

  /* ---- Cada passo desenha o seu conteúdo ---- */
  const linhaOk = (texto, falta) =>
    `<li class="rev__ok${falta ? " rev__ok--falta" : ""}">${icone(falta ? "triangle-alert" : "circle-check")}<span>${esc(texto)}</span></li>`;
  const subtitulo = (texto, id) => `<h3 class="rev__subtitulo" id="${id}">${esc(texto)}</h3>`;
  function revisaoPasso1(r, c) {
    const { k, f, L } = c,
      mes = nomeDoMes(k);
    const linhas = [];
    let falta = false;
    if (!f) {
      falta = true;
      linhas.push(
        linhaOk(`${cap(mes)} ainda não tem números: faltam os extratos e as faturas.`, true),
      );
    } else {
      for (const { b, conta, fatura } of bancosDaRevisao(f)) {
        const partes = [!conta && "o extrato da conta", !fatura && "a fatura"].filter(Boolean);
        if (partes.length) falta = true;
        linhas.push(
          linhaOk(
            partes.length ? `${b.nome}: falta ${listar(partes)}` : `${b.nome}: extrato e fatura`,
            partes.length > 0,
          ),
        );
      }
      for (const x of faltamDo(f)) {
        falta = true;
        linhas.push(linhaOk("Falta: " + x, true));
      }
      if (emAndamento(f)) {
        falta = true;
        linhas.push(
          linhaOk(`${cap(mes)} ainda está em aberto. Feche o mês quando tudo chegar.`, true),
        );
      }
    }
    const ids = new Set(r.cats.map((x) => x.id));
    // Os que ainda estão sem categoria e os que ganharam uma agora, nesta Revisão (para dar para trocar).
    const semCat = L.filter((x) => !isCaju(x.meio) && (!x.cat || ids.has(x.id)));
    const pendentes = semCategoriaDe(L).length;
    const fraseInicial =
      falta || pendentes
        ? `Antes de olhar os números, vamos ver se ${mes} está completo.`
        : `${cap(mes)} está completo. Pode seguir para o resultado.`;
    const jaFeita = ((f || {}).revisao || {}).feita;
    const lista = semCat.length
      ? `<ul class="lancamentos">${semCat
          .map((x) => {
            const d = x.data || "",
              dia = d ? `${+d.slice(8, 10)} ${nomeDoMes(d.slice(0, 7)).slice(0, 3)}` : "";
            return `<li class="lancamento">${marcaDoMeio(x.meio)}<span class="lancamento__texto"><span class="lancamento__descricao">${esc(x.desc)}</span><span class="lancamento__meta">${esc([dia, nomeDoMeio(x.meio)].filter(Boolean).join(" · "))}</span></span><span class="lancamento__valor valor">${esc(brl(-n(x.valor)))}</span><span class="lancamento__categoria rev__categoria"><span class="controle-selecao">${seletorDeCategoria("data-rev-cat", x, "rev-cat-" + x.id)}</span></span></li>`;
          })
          .join("")}</ul>`
      : `<ul class="rev__lista">${linhaOk(`Nada sem categoria em ${mes}.`)}</ul>`;
    return (
      (jaFeita
        ? `<div class="aviso aviso--info">${icone("info", "aviso__icone")}<div class="aviso__corpo"><p class="aviso__titulo"><span class="aviso__nivel">Para saber:</span> ${esc(cap(mes))} já foi revisado em ${esc(dataCurta(jaFeita))}.</p><p class="aviso__texto">Revisar de novo muda só o que vocês escolherem.</p></div></div>`
        : "") +
      fala(falta || pendentes ? "neutra" : "feliz", fraseInicial) +
      `<section class="rev__secao" aria-labelledby="rev-bancos-t">${subtitulo("Extratos e faturas", "rev-bancos-t")}<ul class="rev__lista">${linhas.join("")}</ul>` +
      (falta
        ? `<button type="button" class="link-botao" data-arquivos data-rev-mes aria-expanded="false" aria-controls="arquivos">Atualizar dados de ${esc(mes)} ${icone("arrow-right")}</button><p class="rev__nota">Dá para revisar mesmo assim: o que faltar aparece como “sem extrato”, nunca como zero.</p>`
        : "") +
      `</section>` +
      `<section class="rev__secao" aria-labelledby="rev-semcat-t">${subtitulo(`Sem categoria (${pendentes})`, "rev-semcat-t")}${lista}` +
      (pendentes
        ? `<p class="rev__nota">Dá para escolher agora ou deixar para depois. O que ficar sem categoria continua nas Pendências.</p>`
        : "") +
      `<p class="msg" id="rev-cat-msg" role="status"></p></section>`
    );
  }
  function revisaoPasso2(r, c) {
    const { k, f, t, fora } = c,
      mes = nomeDoMes(k);
    if (!f)
      return (
        fala(
          "neutra",
          `${cap(mes)} ainda não tem números. O resultado aparece quando os extratos chegarem.`,
        ) +
        `<dl class="numeros">${numero("Resultado", semExtrato())}${numero("Entrou", semExtrato())}${numero("Saiu", semExtrato())}</dl>`
      );
    const pesou = CATS.map(([x]) => [x, fora(x)])
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])[0];
    const motivo = pesou ? ` O que mais pesou foi ${pesou[0]}.` : "";
    const aberto = emAndamento(f) ? " (até agora)" : "";
    const porPouco = t.l >= 0 && t.e > 0 && t.l < t.e * 0.05;
    const [expressao, frase] =
      t.l < 0
        ? [
            "triste",
            `${cap(mes)} fechou no vermelho${aberto}: saiu ${brl(-t.l)} a mais do que entrou.${motivo}`,
          ]
        : porPouco
          ? ["surpresa", `${cap(mes)} fechou no azul${aberto}, mas por pouco.${motivo}`]
          : ["feliz", `${cap(mes)} fechou no azul${aberto}: sobrou ${brl(t.l)}.${motivo}`];
    const previsto = t.ep > 0 ? " valor--previsto" : "";
    // Cada grupo soma só os gastos lançados nele. Sem nenhum lançamento no grupo, não dá para saber: nunca 0%.
    const grupo = (g) => {
      const cats = CATS.filter((x) => x[1] === g).map((x) => x[0]);
      return c.L.some((x) => !isCaju(x.meio) && cats.includes(x.cat))
        ? cats.reduce((a, x) => a + fora(x), 0)
        : null;
    };
    const explicado = c.L.filter((x) => !isCaju(x.meio) && CATS.some((y) => y[0] === x.cat)).reduce(
      (a, x) => a + n(x.valor),
      0,
    );
    const semLanc = t.s - explicado;
    const guardado = guardadoNoMes(c);
    const pct = (v) => (t.e > 0 ? Math.round((v / t.e) * 100) + "%" : null);
    const linha = (nome, v, alvo, vazio) => {
      const p = v === null ? null : pct(v);
      return `<li><span>${esc(nome)}</span><span>${p === null ? `<span class="valor valor--sem-dados">${esc(vazio)}</span>` : `<b class="valor">${p}</b>`} de ${alvo}</span></li>`;
    };
    return (
      fala(expressao, frase) +
      `<dl class="numeros">${numero(t.l < 0 ? "Faltou" : "Sobrou", valorEm(Math.abs(t.l), previsto))}${numero("Entrou", valorEm(t.e, previsto), t.ep > 0 ? "Com a renda prevista: o salário ou a bolsa ainda sem extrato." : "")}${numero("Saiu", valorEm(t.s))}</dl>` +
      `<section class="rev__secao" aria-labelledby="rev-503020-t"><div class="com-ajuda">${subtitulo("Como ficou o 50/30/20", "rev-503020-t")}${ajuda("o que é o 50/30/20", "Uma regra comum para dividir o que entra: metade para Necessidades, 30% para Desejos e 20% para o Futuro, que é a reserva.")}</div><p class="rev__nota">Quanto de tudo o que entrou foi para cada grupo, pelos lançamentos.</p><ul class="rev__grupos">` +
      linha("Necessidades", grupo("Necessidades"), "50%", "sem lançamentos") +
      linha("Desejos", grupo("Desejos"), "30%", "sem lançamentos") +
      linha("Futuro", guardado, "20%", "sem extrato") +
      `</ul>` +
      (semLanc > 0.005
        ? `<p class="rev__nota">${esc(brl(semLanc))} do que saiu ainda não tem lançamento, então fica fora desta conta.</p>`
        : "") +
      `</section>`
    );
  }
  function revisaoPasso3(r, c) {
    const { k } = c,
      mes = nomeDoMes(k),
      seguinte = nomeDoMes(addM(k, 1));
    const itens = combinadosDaRevisao(c);
    if (!itens.length)
      return fala(
        "neutra",
        "Ainda não há combinados. Dá para criar um na tela Mês, em Novo combinado.",
      );
    const passaram = itens.filter(passou),
      outros = itens.filter((it) => !passou(it));
    // Necessidades e Desejos têm limite, não combinado: aparecem à parte, em "Limites dos grupos".
    const eGrupo = (it) => it.chave.startsWith("grupo:");
    const combsQ = passaram.filter((it) => !eGrupo(it)).length,
      gruposQ = passaram.length - combsQ;
    const partes = [
      combsQ && (combsQ === 1 ? "um combinado" : `${combsQ} combinados`),
      gruposQ && (gruposQ === 1 ? "um limite de grupo" : `${gruposQ} limites de grupo`),
    ].filter(Boolean);
    const frase = !passaram.length
      ? `Todos os combinados de ${mes} ficaram dentro${itens.some(eGrupo) ? ", e os limites dos grupos também" : ""}. Nada para decidir aqui.`
      : `${cap(listar(partes))} ${passaram.length === 1 ? "passou" : "passaram"}. Decidam juntos o que fazer em ${seguinte}.`;
    const umMedidor = (it) => {
      const nome = nomeDoCombinado(it.chave);
      if (it.gasto === null) return medidorVazio(nome, it.de, it.vazio);
      const pct = Math.round((it.gasto / it.de) * 100);
      return medidor({
        nome,
        gasto: it.gasto,
        de: it.de,
        pct,
        nivel: pct > 100 ? "perigo" : pct >= 80 ? "aviso" : "",
        limite: eGrupo(it),
      });
    };
    const decisao = (it, i) => {
      const e = escolhaDe(r, it.chave),
        nome = nomeDoCombinado(it.chave),
        erro = r.erros[it.chave];
      const alt = `<div class="alternador rev__decisao" role="group" aria-label="O que fazer com ${esc(nome)}">${[
        ["manter", "Manter"],
        ["mudar", "Mudar o valor"],
      ]
        .map(
          ([a, rot]) =>
            `<button type="button" class="alternador__opcao" data-rev-acao="${a}" data-rev-chave="${esc(it.chave)}" aria-pressed="${e.acao === a}">${rot}</button>`,
        )
        .join("")}</div>`;
      if (e.acao !== "mudar") return alt;
      const id = "rev-valor-" + i;
      return (
        alt +
        `<div class="campo rev__novo"><label class="campo__rotulo" for="${id}">Novo ${eGrupo(it) ? "limite" : "combinado"} para ${esc(seguinte)}</label><span class="controle-prefixo"><span class="controle-prefixo__sinal" aria-hidden="true">R$</span><input class="controle" id="${id}" inputmode="decimal" autocomplete="off" data-rev-valor="${esc(it.chave)}" value="${esc(e.valor)}" aria-describedby="${id}-ajuda${erro ? ` ${id}-erro` : ""}"${erro ? ' aria-invalid="true"' : ""}></span>` +
        (erro
          ? `<p class="campo__erro" id="${id}-erro">${icone("circle-alert")}${esc(erro)}</p>`
          : "") +
        `<p class="campo__ajuda" id="${id}-ajuda">Hoje é ${esc(brl(it.de))}. O valor novo vale a partir de ${esc(seguinte)}; ${esc(mes)} não muda.</p></div>`
      );
    };
    const dentro = outros.filter((it) => it.gasto !== null).length,
      semDadosQ = outros.length - dentro;
    return (
      fala(passaram.length ? "surpresa" : "feliz", frase) +
      (combsQ
        ? `<div class="rev__combs">${passaram.map((it, i) => (eGrupo(it) ? "" : `<div class="rev__comb">${umMedidor(it)}${decisao(it, i)}</div>`)).join("")}</div>`
        : "") +
      (gruposQ
        ? subtitulo("Limites dos grupos", "rev-limites") +
          `<div class="rev__combs">${passaram.map((it, i) => (eGrupo(it) ? `<div class="rev__comb">${umMedidor(it)}${decisao(it, i)}</div>` : "")).join("")}</div>`
        : "") +
      (outros.length
        ? `<details class="linha-detalhe rev__dentro"${passaram.length ? "" : " open"}><summary><span class="linha-detalhe__titulo">${passaram.length ? "Os outros" : "Os combinados"}${outros.some(eGrupo) ? (passaram.length ? " combinados e limites" : " e os limites") : passaram.length ? " combinados" : ""}</span><span class="linha-detalhe__resumo">${esc([dentro && `${dentro} dentro`, semDadosQ && `${semDadosQ} sem dados`].filter(Boolean).join(" · "))}</span></summary><div class="linha-detalhe__corpo rev__combs">${outros.map(umMedidor).join("")}</div></details>`
        : "")
    );
  }
  function revisaoPasso4(r, c) {
    const { k, m } = c,
      mes = nomeDoMes(k);
    const guardado = guardadoNoMes(c),
      plano = aporteDoMes(m, k),
      media = mediaDoQueSai(),
      lista = objetivos().map((o) => situacaoDoObjetivo(o, media));
    const noPrazo = lista.filter((s) => s.estado === "no-prazo").map((s) => s.o.nome),
      fora = lista.filter((s) => s.estado === "fora-do-prazo").map((s) => s.o.nome);
    const sobreObjetivos = fora.length
      ? noPrazo.length
        ? ` ${listar(noPrazo)} ${noPrazo.length > 1 ? "continuam" : "continua"} no ritmo; ${listar(fora)} não.`
        : ` ${listar(fora)} ${fora.length > 1 ? "estão" : "está"} abaixo do ritmo.`
      : noPrazo.length
        ? ` ${listar(noPrazo)} ${noPrazo.length > 1 ? "continuam" : "continua"} no ritmo.`
        : "";
    const [expressao, frase] =
      guardado === null
        ? [
            "neutra",
            `Ainda não dá para saber quanto foi guardado em ${mes}: falta o extrato da reserva.${sobreObjetivos}`,
          ]
        : [
            fora.length ? "surpresa" : "feliz",
            `${guardado > 0 ? `Vocês guardaram ${brl(guardado)}` : "Nada foi guardado"} em ${mes}.${sobreObjetivos}`,
          ];
    const nome = `Guardado em ${mes}`;
    let medida;
    if (guardado === null) medida = plano > 0 ? medidorVazio(nome, plano, "sem extrato") : "";
    else if (plano > 0) {
      const pct = Math.round((guardado / plano) * 100),
        feito = guardado >= plano - 0.005;
      medida = `<div class="medidor${feito ? "" : " medidor--aviso"}"><div class="medidor__topo"><span class="medidor__nome">${esc(nome)}</span><span class="medidor__valor"><span class="valor">${esc(brl(guardado))}</span> <span class="medidor__de">de <span class="valor">${esc(brl(plano))}</span></span></span></div><div class="medidor__trilho" role="meter" aria-label="${esc(nome)}: ${pct}% do plano" aria-valuemin="0" aria-valuemax="${plano}" aria-valuenow="${guardado}"><span class="medidor__barra" style="--pct:${Math.min(pct, 100)}%"></span></div><div class="medidor__pe"><span>${feito ? "Guardado o plano todo" : "Faltaram " + esc(brl(plano - guardado)) + " para o plano"}</span>${feito ? `<span class="selo selo--sucesso">${icone("circle-check")}Feito</span>` : ""}</div></div>`;
    } else medida = `<dl class="numeros">${numero(esc(nome), valorEm(guardado))}</dl>`;
    const objs = lista.length
      ? `<ul class="rev__objs">${lista
          .map((s) => {
            const ic = (ICONES_DO_OBJETIVO.find((x) => x[0] === s.o.icone) ||
              ICONES_DO_OBJETIVO[0])[0];
            return `<li class="rev__obj"><span class="rev__obj-nome"><span class="res__obj-icone" aria-hidden="true">${icone(ic)}</span>${esc(s.o.nome)}</span><span class="res__selos">${seloDoObjetivo(s)}</span></li>`;
          })
          .join("")}</ul>`
      : `<p class="rev__nota">Ainda não há objetivos. Dá para criar um na tela Reserva.</p>`;
    const link =
      fora.length === 1
        ? irPara("Ajustar " + fora[0], "#/reserva")
        : irPara("Ver a Reserva", "#/reserva");
    return fala(expressao, frase) + medida + objs + link;
  }
  function revisaoPasso5(r, c) {
    const { k } = c,
      nk = addM(k, 1),
      seguinte = nomeDoMes(nk);
    const comp = (S.compFn ? S.compFn(nk) : []).slice().sort((a, b) => b.v - a.v);
    const aVista = comp.slice(0, 3),
      resto = comp.length - aVista.length;
    const meta = (x) =>
      x.src === "fatura"
        ? "fatura"
        : x.src === "parcela" && x.parcela
          ? `parcela ${x.parcela[0]} de ${x.parcela[1]}`
          : x.src === "conta" && x.minha
            ? `sua parte (${porcento(x.minha)}) de ${brl(x.total)}`
            : x.b
              ? BANCO[x.b][1]
              : x.meio || "conta fixa";
    const lista = aVista.length
      ? `<ul class="rev__comps">${aVista
          .map(
            (x) =>
              `<li class="rev__comp">${x.b ? `<span class="marca-banco banco--${BANCO[x.b][0]}" aria-hidden="true"></span>` : `<span class="marca-banco" aria-hidden="true"></span>`}<span class="rev__comp-texto"><span>${esc(x.nome)}</span><span class="rev__comp-meta">${esc(meta(x))}</span></span><span class="valor">${esc(brl(x.v))}</span></li>`,
          )
          .join("")}</ul>` +
        irPara(
          resto
            ? resto === 1
              ? "Ver o outro compromisso"
              : `Ver os outros ${resto} compromissos`
            : "Ver no Ano",
          "#/ano",
        )
      : `<p class="rev__nota">Nada marcado para ${esc(seguinte)} ainda.</p>`;
    const nota = notaDaRevisao(r, combinadosDaRevisao(c));
    const semMes = !c.f;
    return (
      fala("neutra", `Isto já está marcado para ${seguinte}. Anotem o que vocês decidiram.`) +
      `<section class="rev__secao" aria-labelledby="rev-comp-t">${subtitulo("Já comprometido", "rev-comp-t")}${lista}</section>` +
      `<div class="campo"><label class="campo__rotulo" for="rev-nota">O que vocês decidiram</label><textarea class="controle" id="rev-nota" rows="4" aria-describedby="rev-nota-ajuda">${esc(nota)}</textarea><p class="campo__ajuda" id="rev-nota-ajuda">${
        semMes
          ? `${esc(cap(nomeDoMes(k)))} ainda não tem números, então as decisões não ficam salvas. Os combinados mudados, sim.`
          : `Já vem com as escolhas dos passos anteriores. Aparece nas notas de ${esc(seguinte)}.`
      }</p></div>`
    );
  }
  function revisaoPronto(r) {
    const p = r.pronto,
      mes = nomeDoMes(r.k),
      seguinte = nomeDoMes(addM(r.k, 1));
    const linhas = [];
    if (p.cats)
      linhas.push(linhaOk(plural(p.cats, "lançamento categorizado", "lançamentos categorizados")));
    for (const x of p.mudancas)
      linhas.push(
        linhaOk(`${nomeDoCombinado(x.chave)}: combinado de ${seguinte} passa para ${brl(x.valor)}`),
      );
    if (p.salvouMes) {
      if (p.nota) linhas.push(linhaOk(`Decisões salvas nas notas de ${seguinte}`));
      linhas.push(linhaOk(`${cap(mes)} marcado como revisado em ${dataCurta(p.quando)}`));
    } else
      linhas.push(
        linhaOk(`${cap(mes)} não foi marcado como revisado: ainda não tem números.`, true),
      );
    if (p.naoRevisados.length)
      linhas.push(linhaOk(`Não revisado: ${listar(p.naoRevisados)}`, true));
    return (
      fala("feliz", `Pronto! ${cap(mes)} está revisado. Até a revisão de ${seguinte}.`) +
      `<ul class="rev__lista">${linhas.join("")}</ul>` +
      `<a class="botao rev__inicio" href="#/inicio">${icone("house")}Voltar ao Início</a>`
    );
  }
  const PASSOS_DA_REVISAO = [
    null,
    revisaoPasso1,
    revisaoPasso2,
    revisaoPasso3,
    revisaoPasso4,
    revisaoPasso5,
  ];
  const SEGUIR = [
    null,
    "Ver o resultado",
    "Ver os combinados",
    "Ver a reserva",
    "Ver o próximo mês",
    "Concluir a revisão",
  ];

  /* A tela: topo, a lista de passos (computador), o passo atual e os botões presos embaixo. */
  function renderRevisao() {
    const r = estadoDaRevisao(),
      c = contextoDoMes(r.k),
      mes = nomeDoMes(r.k),
      nomes = NOMES_DOS_PASSOS(r.k),
      pronto = r.passo > TOTAL_DE_PASSOS;
    // Guarda o campo em foco para devolver depois de redesenhar (a tela se redesenha quando um dado chega).
    const ativo = document.activeElement,
      foco =
        ativo && $("v-revisao").contains(ativo) && ativo.id
          ? { id: ativo.id, ini: ativo.selectionStart, fim: ativo.selectionEnd }
          : null;
    $("rev-mes").textContent = "Revisar " + mes;
    $("rev-depois").hidden = pronto;
    const estado = (i) =>
      pronto || r.feitos.includes(i)
        ? "Feito"
        : i === r.passo
          ? "Agora"
          : r.feitos.some((x) => x > i) || r.passo > i
            ? "Não revisado"
            : "A fazer";
    $("rev-passos").innerHTML = nomes
      .map((nome, j) => {
        const i = j + 1,
          e = estado(i),
          feito = e === "Feito";
        return `<li><button type="button" class="passos__item${feito ? " passos__item--feito" : ""}" data-rev-passo="${i}"${i === r.passo ? ' aria-current="step"' : ""}><span class="passos__num" aria-hidden="true">${feito ? icone("check") : i}</span><span class="passos__texto"><span class="passos__nome">${esc(nome)}</span><span class="passos__estado">${e}</span></span></button></li>`;
      })
      .join("");
    const titulo = pronto
      ? "Revisão feita"
      : r.passo === 2
        ? "Resultado de " + mes
        : nomes[r.passo - 1];
    const progresso = pronto
      ? ""
      : `<div class="progresso rev__progresso"><span class="progresso__texto">Passo ${r.passo} de ${TOTAL_DE_PASSOS}</span><span class="progresso__pontos" aria-hidden="true">${nomes
          .map(
            (_, j) =>
              `<span class="progresso__ponto${j + 1 === r.passo ? " progresso__ponto--agora" : estado(j + 1) === "Feito" ? " progresso__ponto--feito" : ""}"></span>`,
          )
          .join("")}</span></div>`;
    const corpo = pronto ? revisaoPronto(r) : PASSOS_DA_REVISAO[r.passo](r, c);
    const pe = pronto
      ? ""
      : `<div class="rev__pe">${r.erro ? `<p class="campo__erro rev__erro" role="alert">${icone("circle-alert")}${esc(r.erro)}</p>` : ""}${
          r.passo > 1
            ? `<button type="button" class="botao botao--secundario" data-rev-ir="${r.passo - 1}">Voltar</button>`
            : ""
        }<button type="button" class="botao" ${r.passo === TOTAL_DE_PASSOS ? "data-rev-concluir" : `data-rev-ir="${r.passo + 1}"`}${r.salvando ? ' disabled aria-busy="true"' : ""}>${r.salvando ? "Salvando…" : SEGUIR[r.passo]}${icone(r.passo === TOTAL_DE_PASSOS ? "check" : "arrow-right")}</button></div>`;
    $("rev-passo").innerHTML =
      `<h2 class="rev__titulo" id="rev-passo-t" tabindex="-1">${esc(titulo)}</h2>${progresso}${corpo}${pe}`;
    if (foco) {
      const el = $(foco.id);
      if (el) {
        el.focus({ preventScroll: true });
        if (foco.ini != null && el.setSelectionRange) el.setSelectionRange(foco.ini, foco.fim);
      }
    }
  }
  // Guarda o passo e as escolhas no mês revisado, para continuar depois. Sem os números do mês, não guarda:
  // criar o mês só com isso faria ele aparecer com zeros.
  // Os salvamentos vão um de cada vez, em fila: assim um salvamento antigo nunca chega depois do Concluir.
  let filaDaRevisao = Promise.resolve(true);
  function guardaProgresso() {
    const p = filaDaRevisao.then(async () => {
      const r = S.rev,
        antes = r && S.meses[r.k];
      if (!antes || !live() || r.passo > TOTAL_DE_PASSOS) return false;
      const revisao = Object.assign({}, antes.revisao || {}, {
        passo: r.passo,
        feitos: r.feitos.slice(),
        rascunho: JSON.parse(JSON.stringify({ escolhas: r.escolhas, nota: r.nota })),
      });
      await S.db.doc("meses/" + r.k).set(Object.assign({}, antes, { revisao }));
      return true;
    });
    filaDaRevisao = p.catch(() => false);
    return p;
  }
  const focaPasso = () => {
    scrollTo(0, 0);
    const h = $("rev-passo-t");
    if (h) h.focus({ preventScroll: true });
  };
  function vaiParaPassoDaRevisao(n_, marcarFeito) {
    const r = S.rev;
    if (marcarFeito && !r.feitos.includes(r.passo)) r.feitos.push(r.passo);
    r.passo = n_;
    r.erro = "";
    render();
    focaPasso();
    guardaProgresso().catch(() => {}); // o passo fica salvo em silêncio; "Continuar depois" avisa se falhar
  }
  // Valida os valores novos dos combinados. Devolve a chave do primeiro com erro.
  function confereCombinados(r, c) {
    r.erros = {};
    let primeiro = null;
    for (const it of combinadosDaRevisao(c).filter(passou)) {
      if (valorInvalido(escolhaDe(r, it.chave))) {
        r.erros[it.chave] = "Escreva o valor novo, como 450,00.";
        primeiro = primeiro || it.chave;
      }
    }
    return primeiro;
  }
  const focaErroDaRevisao = () => {
    const el = $("rev-passo").querySelector('[aria-invalid="true"]');
    if (el) el.focus();
  };
  async function concluiRevisao() {
    const r = S.rev;
    if (!live() || r.salvando) return;
    const c = contextoDoMes(r.k),
      itens = combinadosDaRevisao(c);
    if (confereCombinados(r, c)) {
      r.passo = 3;
      render();
      focaErroDaRevisao();
      return;
    }
    r.salvando = true;
    r.erro = "";
    render();
    await filaDaRevisao; // espera o último passo guardado chegar, para não ser sobrescrito
    const nk = addM(r.k, 1);
    const mudancas = itens
      .filter(passou)
      .map((it) => ({ chave: it.chave, valor: valorNovo(escolhaDe(r, it.chave)), de: it.de }))
      .filter((x) => x.valor > 0 && Math.abs(x.valor - x.de) > 0.005);
    const nota = notaDaRevisao(r, itens).trim();
    const metasAntes = S.metas || {},
      mesAntes = S.meses[r.k] ? JSON.parse(JSON.stringify(S.meses[r.k])) : null,
      cats = r.cats.slice(),
      quando = new Date().toISOString();
    const feitos = [...new Set(r.feitos.concat(TOTAL_DE_PASSOS))].sort();
    const nomes = NOMES_DOS_PASSOS(r.k);
    const naoRevisados = nomes.filter((_, j) => !feitos.includes(j + 1));
    try {
      if (mudancas.length) {
        const todos = Object.assign({}, metasAntes.combinados || {});
        for (const x of mudancas)
          todos[x.chave] = (todos[x.chave] || [])
            .filter((y) => y.de !== nk)
            .concat({ de: nk, valor: x.valor });
        await S.db.doc("config/metas").set(Object.assign({}, metasAntes, { combinados: todos }));
      }
      if (mesAntes) {
        const revisao = { feita: quando, feitos };
        if (nota) revisao.decisoes = nota;
        await S.db.doc("meses/" + r.k).set(Object.assign({}, mesAntes, { revisao }));
      }
    } catch (e) {
      r.salvando = false;
      r.erro = naoSalvou(e, "Não deu para salvar a revisão agora. Nada se perdeu: tente de novo.");
      render();
      return;
    }
    r.salvando = false;
    r.feitos = feitos;
    r.passo = TOTAL_DE_PASSOS + 1;
    r.pronto = { mudancas, nota, cats: cats.length, salvouMes: !!mesAntes, quando, naoRevisados };
    render();
    focaPasso();
    const k = r.k,
      mes = cap(nomeDoMes(k));
    mostraDesfazer(
      "Revisão salva",
      `${mes} · ${mudancas.length ? plural(mudancas.length, "combinado mudado", "combinados mudados") : "nenhum combinado mudado"}`,
      async () => {
        if (mudancas.length) await S.db.doc("config/metas").set(metasAntes);
        if (mesAntes) await S.db.doc("meses/" + k).set(mesAntes);
        for (const x of cats) await S.db.doc("lancamentos/" + x.id).set(x.antes);
        S.rev = null; // a revisão volta para onde estava antes
        render();
      },
      {
        ok: ["Revisão desfeita", `${mes} voltou a ficar como antes da revisão.`],
        erro: ["Não deu para desfazer agora", "Os combinados podem ser mudados na tela Mês."],
      },
    );
  }
  document.addEventListener("click", async (e) => {
    if (!e.target.closest("#v-revisao") || !S.rev) return;
    const r = S.rev;
    const passo = e.target.closest("[data-rev-passo]");
    if (passo) return vaiParaPassoDaRevisao(+passo.dataset.revPasso, false);
    const ir = e.target.closest("[data-rev-ir]");
    if (ir) {
      const para = +ir.dataset.revIr;
      if (r.passo === 3 && para > 3 && confereCombinados(r, contextoDoMes(r.k))) {
        render();
        return focaErroDaRevisao();
      }
      return vaiParaPassoDaRevisao(para, para > r.passo);
    }
    if (e.target.closest("[data-rev-concluir]")) return concluiRevisao();
    const acao = e.target.closest("[data-rev-acao]");
    if (acao) {
      const chave = acao.dataset.revChave,
        atual = escolhaDe(r, chave);
      r.escolhas[chave] = { acao: acao.dataset.revAcao, valor: atual.valor };
      delete r.erros[chave];
      render();
      const campo = $("rev-passo").querySelector(`[data-rev-valor="${CSS.escape(chave)}"]`);
      if (campo && acao.dataset.revAcao === "mudar") campo.focus();
      else {
        const b = $("rev-passo").querySelector(
          `[data-rev-acao="${acao.dataset.revAcao}"][data-rev-chave="${CSS.escape(chave)}"]`,
        );
        if (b) b.focus();
      }
      return;
    }
    if (e.target.closest("[data-rev-mes]")) {
      S.cur = r.k; // o mês da revisão vira o mês da tela
      render();
      // O botão foi redesenhado: o painel passa a voltar para o novo.
      const novo = $("rev-passo").querySelector("[data-rev-mes]");
      if (S.arq && novo) {
        S.arq.voltarPara = novo;
        arquivosPainel();
      }
      return;
    }
    if (e.target.closest("#rev-depois")) {
      try {
        const salvou = await guardaProgresso();
        location.hash = "#/inicio";
        mostraDesfazer(
          salvou ? "Revisão guardada" : "Revisão guardada só nesta aba",
          salvou
            ? `Vocês voltam ao passo ${r.passo} pelas Pendências do Início.`
            : `${cap(nomeDoMes(r.k))} ainda não tem números. Se fecharem a aba, a revisão recomeça.`,
          null,
        );
      } catch (err) {
        r.erro = naoSalvou(err, "Não deu para guardar agora. Tente de novo.");
        render();
      }
    }
  });
  document.addEventListener("input", (e) => {
    if (!S.rev) return;
    const chave = e.target.dataset && e.target.dataset.revValor;
    if (chave) {
      S.rev.escolhas[chave] = { acao: "mudar", valor: e.target.value };
      if (S.rev.erros[chave]) {
        delete S.rev.erros[chave];
        e.target.removeAttribute("aria-invalid");
      }
      return;
    }
    if (e.target.id === "rev-nota") S.rev.nota = e.target.value;
  });
  // Escolher a categoria de um lançamento no passo O que falta: grava na hora e entra no Desfazer da revisão.
  document.addEventListener("change", async (e) => {
    const id = e.target.dataset && e.target.dataset.revCat;
    if (!id || !live() || !S.rev) return;
    const x = S.lanc.find((l) => l.id === id);
    if (!x) return;
    const { id: _, ...dados } = x;
    const ja = S.rev.cats.find((y) => y.id === id);
    if (!ja) S.rev.cats.push({ id, antes: dados });
    try {
      await S.db.doc("lancamentos/" + id).set({ ...dados, cat: e.target.value });
      $("rev-cat-msg").textContent = e.target.value
        ? `“${x.desc}” agora é ${e.target.value}.`
        : `“${x.desc}” voltou a ficar sem categoria.`;
    } catch (err) {
      if (!ja) S.rev.cats = S.rev.cats.filter((y) => y.id !== id);
      $("rev-cat-msg").textContent = naoSalvou(err, "Não deu para salvar agora. Tente de novo.");
    }
  });

  /* Objetivos da reserva: o lápis e o Novo objetivo abrem o formulário no próprio cartão. */
  function abreObjetivo(id) {
    const o = objetivos().find((x) => x.id === id);
    const [pa, pm] = o && o.prazo ? o.prazo.split("-") : ["", ""];
    S.objEditando = {
      id,
      erros: {},
      campos: {
        nome: o ? o.nome : "",
        icone: o && o.icone ? o.icone : ICONES_DO_OBJETIVO[0][0],
        seisMeses: !!(o && o.seisMeses),
        meta: o && !o.seisMeses ? toIn(o.meta) : "",
        prazoMes: pm,
        prazoAno: pa || String(+curKey.slice(0, 4) + 1),
        plano: "",
      },
    };
    render();
    const el = $("ob-nome");
    if (el) el.focus();
  }
  function fechaObjetivo() {
    const id = S.objEditando && S.objEditando.id;
    S.objEditando = null;
    render();
    const b = id && document.querySelector(`[data-editar-objetivo="${CSS.escape(id)}"]`);
    if (b) b.focus();
  }
  // Guarda o que já foi digitado, para não perder nada quando a tela se redesenha.
  function lerCamposDoObjetivo() {
    const c = S.objEditando.campos,
      v = (id) => ($(id) ? $(id).value : "");
    Object.assign(c, {
      nome: v("ob-nome"),
      icone: v("ob-icone") || c.icone,
      seisMeses: v("ob-tipo") === "seis",
      meta: v("ob-meta"),
      prazoMes: v("ob-prazo-mes"),
      prazoAno: v("ob-prazo-ano") || c.prazoAno,
      plano: v("ob-plano"),
    });
    return c;
  }
  async function gravaObjetivos(lista, texto, foco) {
    const antes = S.objetivos;
    try {
      await S.db.doc("config/objetivos").set(Object.assign({}, antes || {}, { lista }));
      S.objEditando = null;
      render();
      undoMsg("romsg", texto, async () => {
        if (antes) await S.db.doc("config/objetivos").set(antes);
        else await S.db.doc("config/objetivos").delete();
      });
      const b = foco && document.querySelector(`[data-editar-objetivo="${CSS.escape(foco)}"]`);
      if (b) b.focus();
    } catch (e) {
      S.objEditando.erros = { nome: naoSalvou(e, "Não deu para salvar agora. Tente de novo.") };
      render();
    }
  }
  document.addEventListener("click", async (e) => {
    const abrir = e.target.closest("[data-editar-objetivo]");
    if (abrir) {
      if (editandoObjetivo(abrir.dataset.editarObjetivo)) return fechaObjetivo();
      return abreObjetivo(abrir.dataset.editarObjetivo);
    }
    if (e.target.closest("[data-cancelar-objetivo]")) return fechaObjetivo();
    if (e.target.closest("[data-apagar-objetivo]") && S.objEditando && live()) {
      const o = objetivos().find((x) => x.id === S.objEditando.id);
      if (!o) return;
      const saldo = saldoDoObjetivo(o);
      await gravaObjetivos(
        objetivos().filter((x) => x.id !== o.id),
        `Objetivo ${o.nome} apagado.${Math.abs(saldo) > 0.005 ? ` Os ${brl(saldo)} dele voltam para Sem objetivo.` : ""}`,
        "novo",
      );
    }
    if (e.target.closest("[data-ver-todos]")) {
      S.histTodos = !S.histTodos;
      reservaHistorico();
      $("rhist").querySelector("[data-ver-todos]").focus();
    }
  });
  document.addEventListener("change", (e) => {
    if (!S.objEditando || !e.target.closest("[data-form-objetivo]")) return;
    if (["ob-tipo", "ob-prazo-mes"].includes(e.target.id)) {
      const id = e.target.id;
      lerCamposDoObjetivo();
      render();
      if ($(id)) $(id).focus();
    } else if (e.target.id === "ob-icone") $("ob-icone-ver").innerHTML = icone(e.target.value);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.objEditando && e.target.closest("[data-form-objetivo]")) {
      e.preventDefault();
      fechaObjetivo();
    }
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-form-objetivo]");
    if (!form || !S.objEditando) return;
    e.preventDefault();
    if (!live()) return;
    const c = lerCamposDoObjetivo(),
      novo = S.objEditando.id === "novo",
      erros = {};
    const nome = c.nome.trim();
    if (!nome) erros.nome = "Escreva um nome, como Bicicleta.";
    const meta = c.seisMeses ? null : parse(c.meta);
    if (!c.seisMeses && !(meta > 0)) erros.meta = "Escreva quanto quer juntar, como 2.000,00.";
    const prazo = !c.seisMeses && c.prazoMes ? `${c.prazoAno}-${c.prazoMes}` : "";
    if (prazo && prazo <= curKey) erros.prazo = `Escolha um mês depois de ${porExtenso(curKey)}.`;
    const plano = c.plano.trim() === "" ? null : parse(c.plano);
    if (plano !== null && !(plano >= 0))
      erros.plano = "Escreva um valor, como 250,00, ou deixe em branco.";
    if (Object.keys(erros).length) {
      S.objEditando.erros = erros;
      render();
      const primeiro = {
        nome: "ob-nome",
        meta: "ob-meta",
        prazo: "ob-prazo-ano",
        plano: "ob-plano",
      }[Object.keys(erros)[0]];
      if ($(primeiro)) $(primeiro).focus();
      return;
    }
    const de = addM(curKey, 1),
      antigo = objetivos().find((x) => x.id === S.objEditando.id) || { planos: [] };
    const o = Object.assign({}, antigo, {
      id: novo ? (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)) : antigo.id,
      nome,
      icone: c.icone,
      seisMeses: c.seisMeses,
      meta,
      prazo,
    });
    if (plano !== null)
      o.planos = (antigo.planos || []).filter((x) => x.de !== de).concat({ de, valor: plano });
    const lista = novo ? objetivos().concat(o) : objetivos().map((x) => (x.id === o.id ? o : x));
    await gravaObjetivos(
      lista,
      novo ? `Objetivo ${nome} criado.` : `Objetivo ${nome} salvo.`,
      o.id,
    );
  });

  /* Combinados: o lápis abre o formulário, que muda ou tira o combinado do mês seguinte em diante.
   A mensagem com Desfazer aparece embaixo do cartão de onde veio (Combinados ou Para onde foi). */
  const msgDoCombinado = (chave) => (chave.startsWith("grupo:") ? "mgmsg" : "mcmsg");
  const focaCombinado = (chave) => {
    const el =
      chave === "novo"
        ? $("cb-alvo")
        : document.getElementById("cb-valor") ||
          document.querySelector(`[data-editar="${CSS.escape(chave)}"]`);
    if (el) el.focus();
  };
  function fechaCombinado() {
    const chave = S.editando && S.editando.chave;
    S.editando = null;
    render();
    if (chave) {
      const b = document.querySelector(`[data-editar="${CSS.escape(chave)}"]`);
      if (b) b.focus();
    }
  }
  async function salvaCombinado(chave, valor, msg) {
    if (valor !== null) valor = emCentavos(valor); // grava em centavos inteiros
    const de = addM(S.cur, 1),
      antes = S.metas || {},
      depois = Object.assign({}, antes),
      nome = nomeDoCombinado(chave),
      quando = "a partir de " + proximoMes(S.cur);
    if (chave === "guardar")
      depois.aportes = (antes.aportes || [])
        .filter((a) => a.de !== de)
        .concat({ de, valor: valor === null ? 0 : valor });
    else {
      const todos = Object.assign({}, antes.combinados || {});
      todos[chave] = (todos[chave] || []).filter((x) => x.de !== de).concat({ de, valor });
      depois.combinados = todos;
    }
    const texto =
      valor === null
        ? `${nome} sai dos combinados ${quando}.`
        : S.editando && S.editando.chave === "novo"
          ? `Novo combinado: ${nome}, ${brl(valor)} por mês ${quando}.`
          : `${nome} passa a ${brl(valor)} ${quando}.`;
    try {
      await S.db.doc("config/metas").set(depois);
      S.editando = null;
      render();
      undoMsg(msg, texto, async () => {
        await S.db.doc("config/metas").set(antes);
      });
    } catch (e) {
      S.editando.erro = naoSalvou(e, "Não deu para salvar agora. Tente de novo.");
      render();
      focaCombinado(S.editando.chave);
    }
  }
  document.addEventListener("click", async (e) => {
    const abrir = e.target.closest("[data-editar]");
    if (abrir) {
      const chave = abrir.dataset.editar;
      if (editando(chave)) return fechaCombinado();
      S.editando = { k: S.cur, chave, valor: "", alvo: "", erro: "" };
      render();
      focaCombinado(chave);
      return;
    }
    if (e.target.closest("[data-cancelar-combinado]")) return fechaCombinado();
    if (e.target.closest("[data-tirar-combinado]") && S.editando && live()) {
      const chave = S.editando.chave;
      await salvaCombinado(chave, null, msgDoCombinado(chave));
    }
  });
  document.addEventListener("input", (e) => {
    if (!S.editando) return;
    if (e.target.id === "cb-valor") S.editando.valor = e.target.value;
  });
  document.addEventListener("change", (e) => {
    if (S.editando && e.target.id === "cb-alvo") S.editando.alvo = e.target.value;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.editando && e.target.closest("[data-form-combinado]")) {
      e.preventDefault();
      fechaCombinado();
    }
  });
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-form-combinado]");
    if (!form || !S.editando) return;
    e.preventDefault();
    if (!live()) return;
    const chave = S.editando.chave === "novo" ? $("cb-alvo").value : S.editando.chave;
    const v = parse($("cb-valor").value);
    if (v === null || isNaN(v) || v <= 0) {
      S.editando.alvo = S.editando.chave === "novo" ? chave : "";
      S.editando.erro = "Escreva um valor maior que zero, como 400,00.";
      render();
      $("cb-valor").focus();
      return;
    }
    await salvaCombinado(chave, v, msgDoCombinado(chave));
  });
  $("maccept").addEventListener("click", async () => {
    if (!live()) return;
    try {
      await S.db.doc("config/metas").set(Object.assign({}, S.metas || metas(), { aceitas: true }));
      undoMsg("mamsg", "Metas aceitas.", async () => {
        await S.db.doc("config/metas").set(Object.assign({}, S.metas, { aceitas: false }));
      });
    } catch (e) {
      $("mamsg").textContent = naoSalvou(e, "Não deu para salvar agora. Tente de novo.");
    }
  });
  // Links que levam a uma seção (data-go). Com data-hoje, abrem o Mês no mês de hoje (links do Início).
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-go]");
    if (!a) return;
    const el = document.querySelector(a.dataset.go);
    if (!el) return;
    e.preventDefault();
    if (a.hasAttribute("data-hoje") && S.cur !== curKey) {
      S.cur = curKey;
      render();
    }
    window.showView && showView(el);
    if (el.tagName === "DETAILS") {
      el.hidden = false;
      el.open = true;
    }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-tentar]")) render();
  });
  $("bexp").addEventListener("click", exportar);
  $("bimp").addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (f) importar(f);
    e.target.value = "";
  });
  (async () => {
    const C = window.PAINEL_CONFIG || {};
    if (!C.supabaseUrl || !C.supabaseKey || !window.supabase) {
      document.body.classList.add("out");
      gate(
        "Site ainda não configurado",
        "Preencha config.js com o endereço e a chave pública do seu projeto no Supabase.",
      );
      $("sync").textContent = "Sem conexão com os dados";
      return;
    }
    const aviso = avisoDoLinkDeLogin(),
      sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey);
    let {
      data: { session },
    } = await sb.auth.getSession();
    if (!session) {
      showLogin(sb, aviso);
      return;
    }
    $("logout").hidden = false;
    $("logout").onclick = async () => {
      await sb.auth.signOut();
      location.reload();
    };
    const db = mkdb(sb, session.user.id);
    S.db = db;
    const timer = setTimeout(() => {
      document.body.classList.remove("carregando");
      $("sync").textContent = "Os dados estão demorando. Podem estar desatualizados.";
      if (!S.ready) {
        $("mcomo").textContent =
          $("iperiodo").textContent =
          $("aperiodo").textContent =
            "Seus dados ainda não chegaram. Verifique a conexão e recarregue a página.";
      }
    }, 10000);
    let got = {
      m: false,
      l: false,
      a: false,
      c: false,
      r: false,
      o: false,
      v: false,
      g: false,
      e: false,
      x: false,
      d: false,
    };
    let desenhar = false;
    const done = (key) => {
      got[key] = true;
      if (Object.values(got).every(Boolean) && !S.ready) {
        S.ready = true;
        clearTimeout(timer);
        $("sync").textContent = "Dados sincronizados";
      }
      if (S.ready) desenhar = true;
    };
    db.depois = () => {
      if (!desenhar) return;
      desenhar = false;
      render();
    };
    const err = (e) => {
      clearTimeout(timer);
      document.body.classList.remove("carregando");
      $("sync").textContent = "Não foi possível ler os dados agora.";
    };
    db.collection("meses").onSnapshot((s) => {
      const o = {};
      s.docs.forEach((d) => {
        if (/^\d{4}-\d{2}$/.test(d.id)) o[d.id] = Object.assign({}, d.data());
      });
      S.meses = o;
      done("m");
    }, err);
    db.collection("lancamentos").onSnapshot((s) => {
      S.lanc = s.docs.map((d) => {
        const x = Object.assign({ id: d.id }, d.data());
        if (NOME_NOVO_DA_CATEGORIA[x.cat]) x.cat = NOME_NOVO_DA_CATEGORIA[x.cat];
        return x;
      });
      done("l");
    }, err);
    db.doc("config/metas").onSnapshot((s) => {
      S.metas = s.exists ? s.data() : null;
      done("a");
    }, err);
    db.doc("config/compromissos").onSnapshot((s) => {
      S.comp = s.exists ? s.data() : null;
      done("c");
    }, err);
    db.doc("config/objetivos").onSnapshot((s) => {
      S.objetivos = s.exists ? s.data() : null;
      done("o");
    }, err);
    db.collection("reserva").onSnapshot((s) => {
      S.movs = s.docs.map((d) => Object.assign({ id: d.id }, d.data()));
      done("v");
    }, err);
    db.doc("config/regras").onSnapshot((s) => {
      S.regras = s.exists ? s.data() : null;
      done("g");
    }, err);
    db.doc("config/entradas").onSnapshot((s) => {
      S.entradas = s.exists ? s.data() : null;
      done("e");
    }, err);
    db.doc("config/avisos").onSnapshot((s) => {
      S.avisos = s.exists ? s.data() : null;
      done("x");
    }, err);
    db.doc("config/divisao").onSnapshot((s) => {
      S.divisao = s.exists ? s.data() : null;
      done("d");
    }, err);
    db.doc("config/renda").onSnapshot((s) => {
      const r = s.exists ? s.data() : {};
      RF.salario = n(r.salario);
      RF.bolsa = n(r.bolsa);
      done("r");
    }, err);
    db.load().catch(err);
    addEventListener("focus", () => db.reload().catch(() => {}));
    // Sem internet, o status avisa na hora. Quando ela volta, lê de novo (e o status volta ao normal).
    addEventListener("offline", () => db.semConexao());
    addEventListener("online", () => db.load().catch(() => {}));
  })().catch(() => {
    $("sync").textContent = "Não foi possível ler os dados agora.";
  });
}
{
  const VIEWS = ["inicio", "mes", "ano", "reserva", "fechar", "revisao"],
    views = [...document.querySelectorAll("[data-view]")];
  let cur = null;
  const TITULOS = {
    inicio: "Início",
    mes: "Mês",
    ano: "Ano",
    reserva: "Reserva",
    fechar: "Fechar o mês",
    revisao: "Revisão do mês",
  };
  // Endereços antigos, de antes da Pepita: quem tem o link salvo cai na tela certa.
  const ANTIGAS = { geral: "inicio", atualizar: "fechar" };
  const NOME = document.querySelector(".navegacao__marca").textContent.trim();
  const show = (v, focar) => {
    if (ANTIGAS[v]) {
      v = ANTIGAS[v];
      history.replaceState(null, "", "#/" + v);
    }
    if (!VIEWS.includes(v)) v = "inicio";
    document.title = TITULOS[v] + " · " + NOME;
    views.forEach((el) => (el.hidden = el.dataset.view !== v));
    document.querySelectorAll(".navegacao__item").forEach((a) => {
      const on = a.getAttribute("href") === "#/" + v;
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (cur !== v) {
      cur = v;
      scrollTo(0, 0);
      if (focar) {
        const alvo = views.find((el) => el.dataset.view === v).querySelector("h1,h2");
        if (alvo) {
          alvo.tabIndex = -1;
          alvo.focus({ preventScroll: true });
        }
      }
    }
  };
  window.showView = (el) => {
    const w = el.closest("[data-view]");
    if (!w) return;
    if (location.hash !== "#/" + w.dataset.view) history.pushState(null, "", "#/" + w.dataset.view);
    show(w.dataset.view, false);
  };
  const route = (focar) => show((location.hash.match(/^#\/(\w+)/) || [])[1], focar === true);
  addEventListener("hashchange", () => route(true));
  route();

  /* Balões do "?": só um aberto por vez, fecham com Esc e ao clicar fora, e nunca saem da tela. */
  // Vale também para os balões que o JavaScript desenha depois (como o do Livre para gastar).
  const AJUDA = "details.ajuda";
  const ajudas = () => [...document.querySelectorAll(AJUDA)];
  document.addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (!d.matches || !d.matches(AJUDA)) return;
      const hp = d.querySelector(".ajuda__balao");
      hp.style.transform = "";
      delete hp.dataset.posicionado;
      if (!d.open) return;
      ajudas().forEach((o) => {
        if (o !== d) o.open = false;
      });
      const r = hp.getBoundingClientRect(),
        m = 8,
        w = document.documentElement.clientWidth;
      const desloca = r.right > w - m ? w - m - r.right : r.left < m ? m - r.left : 0;
      if (desloca) hp.style.transform = `translateX(${desloca}px)`;
      hp.dataset.posicionado = ""; // já está dentro da tela
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const a = ajudas().find((d) => d.open);
    if (a) {
      a.open = false;
      a.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", (e) => {
    ajudas().forEach((d) => {
      if (d.open && !d.contains(e.target)) d.open = false;
    });
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.dataset.go) return;
    const h = a.getAttribute("href");
    if (h.startsWith("#/")) return;
    const el = document.getElementById(h.slice(1));
    if (!el) return;
    e.preventDefault();
    showView(el);
    el.scrollIntoView({ behavior: "smooth" });
  });
}
