// O que acontece quando algo dá errado: muitos dados, internet caindo, login vencido, aba fechada com coisa
// por salvar. Dados inventados, Supabase de mentira (que, como o de verdade, entrega até 1.000 linhas por pedido).
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { iniciarServidor, abrirNavegador, abrirPagina, sessaoFalsa } = require("./helpers");
const { docs, comLancamentos, comObjetivos } = require("./dados");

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
  const ctx = await abrirPagina(navegador, url, { docs, ...opcoes });
  try {
    await ctx.page.waitForFunction(() => !document.body.classList.contains("carregando"));
    await teste(ctx);
    assert.deepEqual(ctx.erros, [], "o console da página mostrou erros");
  } finally {
    await ctx.page.close();
  }
}
const limpa = (t) => (t || "").replace(/\s+/g, " ").trim();

// 2.500 lançamentos inventados em novembro de 2026, mais os dados de sempre.
function comMuitosLancamentos() {
  const d = comLancamentos();
  for (let i = 0; i < 2500; i++)
    d[`lancamentos/m${String(i).padStart(4, "0")}`] = { data: "2026-11-10", desc: `Compra inventada ${i}`, cat: "Lazer", meio: "Pix/débito", valor: 1 };
  return d;
}

describe("mais de 1.000 registros", () => {
  it("lê tudo, em partes, e nenhum mês ou configuração fica de fora", () => {
    const dados = comMuitosLancamentos();
    return comPagina({ rota: "#/fechar", docs: dados }, async ({ page, requisicoes }) => {
      const leituras = requisicoes.filter((u) => u.includes("/rest/v1/docs")).length;
      assert.ok(leituras >= 3, `esperava ler em pelo menos 3 partes, foram ${leituras}`);
      // O backup é a cópia do que o site leu: tem de ter tudo.
      const [arquivo] = await Promise.all([page.waitForEvent("download"), page.click("#bexp")]);
      const destino = path.join(os.tmpdir(), "teste-falhas-" + process.pid + ".json");
      await arquivo.saveAs(destino);
      const lido = JSON.parse(fs.readFileSync(destino, "utf8")).docs;
      fs.unlinkSync(destino);
      assert.equal(Object.keys(lido).length, Object.keys(dados).length);
      assert.deepEqual(Object.keys(lido).sort(), Object.keys(dados).sort());
    });
  });

  it("com poucos registros, continua lendo uma vez só", () =>
    comPagina({ rota: "#/inicio" }, async ({ requisicoes }) => {
      assert.equal(requisicoes.filter((u) => u.includes("/rest/v1/docs")).length, 1);
    }));
});

// Faz o banco responder do jeito pedido só nas gravações (as leituras seguem normais).
const gravacoes = (page, responde) =>
  page.route("**/*.supabase.co/rest/v1/docs**", (r) => (r.request().method() === "GET" ? r.fallback() : responde(r)));
const json = (r, status, corpo) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(corpo) });
// Os erros que o próprio teste provoca não contam como erro da página.
const semOsProvocados = (erros) => erros.splice(0, erros.length, ...erros.filter((e) => !/status of (400|401|500)|ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e)));
const status = (page) => page.innerText("#sync").then(limpa);
const aviso = (page) => page.innerText("#falha-dados").then(limpa);

describe("o status do menu diz a verdade", () => {
  it("sem internet ao salvar, avisa; quando a internet volta, salva e volta ao normal", () =>
    comPagina({ rota: "#/mes" }, async ({ page, erros }) => {
      assert.equal(await status(page), "Dados sincronizados");
      await gravacoes(page, (r) => r.abort("internetdisconnected"));
      await page.fill("#mnota", "Nota inventada nova");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => document.getElementById("sync").textContent === "Sem conexão");
      assert.equal(await aviso(page), "Atenção: Sem conexão com a internet. O que você salvar agora não vai para o banco. Quando a internet voltar, salve de novo.");
      assert.equal(await page.getAttribute("#falha-dados .aviso", "role"), "alert");
      assert.equal(await page.inputValue("#mnota"), "Nota inventada nova", "o texto continua na tela");
      await page.unroute("**/*.supabase.co/rest/v1/docs**");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => document.getElementById("sync").textContent === "Dados sincronizados");
      assert.ok(await page.locator("#falha-dados").isHidden(), "o aviso some quando volta a salvar");
      semOsProvocados(erros);
    }));

  it("avisa assim que o aparelho fica sem internet", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      await page.evaluate(() => dispatchEvent(new Event("offline")));
      assert.equal(await status(page), "Sem conexão");
      assert.ok(await page.locator("#falha-dados").isVisible());
    }));

  it("quando o banco dá erro, diz que o banco não respondeu (e não que falta internet)", () =>
    comPagina({ rota: "#/mes" }, async ({ page, erros }) => {
      await gravacoes(page, (r) => json(r, 500, { message: "falhou" }));
      await page.fill("#mnota", "Nota inventada nova");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => document.getElementById("sync").textContent === "Banco sem resposta");
      assert.match(await aviso(page), /^Atenção: O banco não respondeu\. O que você salvou agora pode não ter ido\./);
      semOsProvocados(erros);
    }));

  it("com o login vencido, renova sozinho e salva", () =>
    comPagina({ rota: "#/mes" }, async ({ page, erros, valoresGravados }) => {
      let recusou = false;
      await page.route("**/auth/v1/token**", (r) => json(r, 200, sessaoFalsa()));
      await gravacoes(page, (r) => {
        if (recusou) return r.fallback();
        recusou = true;
        return json(r, 401, { code: "PGRST301", message: "JWT expired" });
      });
      await page.fill("#mnota", "Nota inventada nova");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => /Desfazer/.test(document.getElementById("mnmsg").textContent));
      assert.equal(valoresGravados["meses/2026-12"].obs, "Nota inventada nova");
      assert.equal(await status(page), "Dados sincronizados");
      semOsProvocados(erros);
    }));

  it("se não der para renovar o login, diz o que fazer", () =>
    comPagina({ rota: "#/mes" }, async ({ page, erros }) => {
      await page.route("**/auth/v1/token**", (r) => json(r, 400, { error: "invalid_grant", error_description: "Refresh Token Not Found" }));
      await gravacoes(page, (r) => json(r, 401, { code: "PGRST301", message: "JWT expired" }));
      await page.fill("#mnota", "Nota inventada nova");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => document.getElementById("sync").textContent === "Login vencido");
      assert.equal(await aviso(page), "Grave: Seu login venceu. O que você salvar agora não vai para o banco. Copie o que digitou e entre de novo. Sair e entrar de novo");
      // O botão do aviso sai da conta (e a página recarrega na tela de entrar).
      const [saida] = await Promise.all([page.waitForRequest("**/auth/v1/logout**"), page.click("[data-entrar-de-novo]")]);
      assert.ok(saida);
      semOsProvocados(erros);
    }));
});

// Fatura do Santander em OFX, inventada: 4 compras novas.
const FATURA = Buffer.from(
  "OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\nCHARSET:1252\n\n<OFX><SIGNONMSGSRSV1><SONRS><STATUS><CODE>0</STATUS><FI><ORG>SANTANDER<FID>033</FI></SONRS></SIGNONMSGSRSV1>" +
    "<CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><CURDEF>BRL<CCACCTFROM><ACCTID>9999</CCACCTFROM><BANKTRANLIST><DTSTART>20261130<DTEND>20261210\n" +
    [["03", 11, "A"], ["04", 22, "B"], ["05", 33, "C"], ["06", 44, "D"]]
      .map(([d, v, l]) => `<STMTTRN>\n<TRNTYPE>DEBIT\n<DTPOSTED>202612${d}120000[-3:BRT]\n<TRNAMT>-${v}.00\n<FITID>Z${l}\n<MEMO>LOJA ${l} INVENTADA\n</STMTTRN>`)
      .join("\n") +
    "\n</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>",
  "latin1",
);
async function ateOConferir(page) {
  await page.click(".mes__acoes [data-arquivos]");
  await page.waitForSelector("#arquivos:not([hidden])");
  await page.setInputFiles("#arq-input", { name: "fatura.ofx", mimeType: "application/octet-stream", buffer: FATURA });
  await page.click("[data-arq-continuar]");
  await page.waitForSelector("[data-arq-gravar]");
}
const lojasGravadas = (valores) =>
  Object.entries(valores)
    .filter(([p, v]) => p.startsWith("lancamentos/") && v && /INVENTADA/.test(v.desc))
    .map(([, v]) => v.desc)
    .sort();
const erroDoPainel = (page) => page.innerText("#arquivos").then(limpa);

describe("Gravar do Atualizar dados quando a internet cai no meio", () => {
  it("se a internet cai e não volta, diz o que já entrou; tentar de novo não repete nada", () =>
    comPagina({ rota: "#/mes", docs: comLancamentos() }, async ({ page, erros, valoresGravados }) => {
      await ateOConferir(page);
      assert.equal(limpa(await page.textContent("[data-arq-gravar]")), "Gravar 4 lançamentos");
      let passaram = 0;
      await gravacoes(page, (r) => (passaram++ < 2 ? r.fallback() : r.abort("internetdisconnected")));
      await page.click("[data-arq-gravar]");
      await page.waitForFunction(() => /Não deu/.test(document.getElementById("arquivos").textContent));
      assert.ok(
        (await erroDoPainel(page)).includes(
          "Não deu para gravar tudo. Parte já entrou (2 de 4 lançamentos) e não deu para tirar. Tente de novo: o que já entrou não se repete.",
        ),
      );
      await page.unroute("**/*.supabase.co/rest/v1/docs**");
      assert.equal(limpa(await page.textContent("[data-arq-gravar]")), "Gravar 2 lançamentos");
      await page.click("[data-arq-gravar]");
      await page.waitForFunction(() => !/Não deu/.test(document.getElementById("arquivos").textContent) || document.getElementById("arquivos").hidden);
      assert.deepEqual(lojasGravadas(valoresGravados), ["LOJA A INVENTADA", "LOJA B INVENTADA", "LOJA C INVENTADA", "LOJA D INVENTADA"]);
      semOsProvocados(erros);
    }));

  it("se só uma gravação falha e o resto responde, tira o que entrou e diz que nada foi gravado", () =>
    comPagina({ rota: "#/mes", docs: comLancamentos() }, async ({ page, erros, apagados }) => {
      await ateOConferir(page);
      let gravou = 0;
      await gravacoes(page, (r) => (r.request().method() === "DELETE" || gravou++ < 2 ? r.fallback() : json(r, 500, { message: "falhou" })));
      await page.click("[data-arq-gravar]");
      await page.waitForFunction(() => /Não deu/.test(document.getElementById("arquivos").textContent));
      assert.ok((await erroDoPainel(page)).includes("Não deu para gravar agora. Nada foi gravado: tente de novo."));
      assert.equal(apagados.filter((p) => p.startsWith("lancamentos/")).length, 2, "os 2 que tinham entrado saíram");
      semOsProvocados(erros);
    }));
});

describe("fechar a aba com algo por salvar", () => {
  /* Pergunta se o site pede para o navegador confirmar antes de sair (o evento beforeunload cancelado).
     O navegador sem janela dos testes não mostra a caixa de confirmação; o navegador de verdade mostra. */
  const pedeConfirmacao = (page) =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      dispatchEvent(e);
      return e.defaultPrevented;
    });

  it("pede confirmação quando há nota escrita e não salva", () =>
    comPagina({ rota: "#/mes" }, async ({ page }) => {
      await page.fill("#mnota", "Nota inventada nova");
      assert.equal(await pedeConfirmacao(page), true);
    }));

  it("pede confirmação quando há números do Fechar o mês não salvos", () =>
    comPagina({ rota: "#/fechar" }, async ({ page }) => {
      await page.fill("#f_santander", "1500");
      assert.equal(await pedeConfirmacao(page), true);
    }));

  it("pede confirmação quando um Registrar gasto foi começado", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      await page.click("#iregistrar");
      await page.fill("#g-valor", "64,00");
      assert.equal(await pedeConfirmacao(page), true);
    }));

  it("não pede nada quando está tudo salvo, nem com o Registrar gasto aberto e vazio", () =>
    comPagina({ rota: "#/inicio" }, async ({ page }) => {
      assert.equal(await pedeConfirmacao(page), false);
      await page.click("#iregistrar");
      assert.equal(await pedeConfirmacao(page), false);
    }));

  it("depois de salvar a nota, ou de descartar os números do mês, não pede mais", () =>
    comPagina({ rota: "#/mes" }, async ({ page }) => {
      await page.fill("#mnota", "Nota inventada nova");
      await page.click("#mnota-salvar");
      await page.waitForFunction(() => /Desfazer/.test(document.getElementById("mnmsg").textContent));
      assert.equal(await pedeConfirmacao(page), false);
      await page.goto(url + "#/fechar");
      await page.fill("#f_santander", "1500");
      await page.click("#fdescartar");
      assert.equal(await pedeConfirmacao(page), false);
    }));
});

describe("Desfazer que não deu certo", () => {
  it("nas notas, o botão fica como Tentar de novo, e tentar de novo desfaz", () =>
    comPagina({ rota: "#/mes" }, async ({ page, erros, valoresGravados }) => {
      const antes = docs["meses/2026-12"].obs;
      await page.fill("#mnota", "Nota inventada nova");
      await page.click("#mnota-salvar");
      await page.waitForSelector("#mnmsg [data-desfazer]");
      await gravacoes(page, (r) => r.abort("internetdisconnected"));
      await page.click("#mnmsg [data-desfazer]");
      await page.waitForFunction(() => /Não deu para desfazer/.test(document.getElementById("mnmsg").textContent));
      assert.equal(limpa(await page.innerText("#mnmsg")), "Não deu para desfazer agora. Tentar de novo");
      await page.unroute("**/*.supabase.co/rest/v1/docs**");
      await page.click("#mnmsg [data-desfazer]");
      await page.waitForFunction(() => /Voltou ao que era antes/.test(document.getElementById("mnmsg").textContent));
      assert.equal(valoresGravados["meses/2026-12"].obs, antes);
      semOsProvocados(erros);
    }));

  it("na barra do Registrar gasto, fica coral com Tentar de novo, e tentar de novo desfaz", () =>
    comPagina({ rota: "#/inicio" }, async ({ page, erros, apagados }) => {
      await page.click("#iregistrar");
      await page.fill("#g-valor", "64,00");
      await page.fill("#g-desc", "Mercado");
      for (let i = 0; i < 3; i++) await page.click("#registrar [type=submit]");
      await page.waitForSelector("#regmsg [data-reg-desfazer]");
      assert.ok(!(await page.locator("#regmsg .desfazer--erro").count()));
      await gravacoes(page, (r) => r.abort("internetdisconnected"));
      await page.click("#regmsg [data-reg-desfazer]");
      await page.waitForSelector("#regmsg .desfazer--erro");
      assert.match(limpa(await page.innerText("#regmsg")), /^Não deu para desfazer agora .* Tentar de novo$/);
      // O ícone é o de alerta (o círculo com a exclamação), não o visto de sucesso.
      assert.equal(await page.locator('#regmsg .desfazer__icone line[y1="8"]').count(), 1);
      await page.unroute("**/*.supabase.co/rest/v1/docs**");
      await page.click("#regmsg [data-reg-desfazer]");
      await page.waitForFunction(() => /Registro desfeito/.test(document.getElementById("regmsg").textContent));
      assert.equal(apagados.filter((p) => p.startsWith("lancamentos/")).length, 1);
      assert.ok(!(await page.locator("#regmsg .desfazer--erro").count()));
      semOsProvocados(erros);
    }));
});

/* Duas abas (ou dois aparelhos) com o mesmo banco. Este banco falso guarda a versão de cada registro (a hora
   da última mudança) e, como o Supabase, só muda ou apaga a linha quando os filtros do pedido batem. */
function bancoCompartilhado(iniciais) {
  let relogio = 0;
  const versaoNova = () => `2026-12-11T12:00:${String(++relogio).padStart(2, "0")}+00:00`;
  const linhas = {};
  for (const [p, data] of Object.entries(JSON.parse(JSON.stringify(iniciais)))) linhas[p] = { data, updated_at: versaoNova() };
  const responde = (r) => {
    const req = r.request(),
      q = new URL(req.url()).searchParams;
    const filtro = (nome) => (q.get(nome) || "").replace(/^eq\./, "");
    const bate = (p) => (!q.has("path") || p === filtro("path")) && (!q.has("updated_at") || linhas[p].updated_at === filtro("updated_at"));
    if (req.method() === "GET") return json(r, 200, Object.entries(linhas).map(([path, l]) => ({ path, ...l })));
    if (req.method() === "DELETE") {
      const foram = Object.keys(linhas).filter(bate);
      foram.forEach((p) => delete linhas[p]);
      return json(r, 200, foram.map((path) => ({ path })));
    }
    const corpo = req.postDataJSON();
    if (req.method() === "PATCH") {
      const foram = Object.keys(linhas).filter(bate);
      foram.forEach((p) => (linhas[p] = { data: corpo.data, updated_at: corpo.updated_at }));
      return json(r, 200, foram.map((path) => ({ path })));
    }
    if (corpo.path in linhas) return json(r, 409, { code: "23505", message: "duplicate key value violates unique constraint" });
    linhas[corpo.path] = { data: corpo.data, updated_at: corpo.updated_at };
    return json(r, 201, [{ path: corpo.path }]);
  };
  return {
    dados: (p) => linhas[p] && linhas[p].data,
    // Outro aparelho mexe no registro sem passar por nenhuma das abas.
    mudaPorFora: (p, data) => (linhas[p] = { data, updated_at: versaoNova() }),
    apagaPorFora: (p) => delete linhas[p],
    // Liga a aba a este banco e lê de novo, para ela começar com as versões dele.
    liga: async (page) => {
      await page.route("**/*.supabase.co/rest/v1/docs**", responde);
      await page.reload();
      await page.waitForFunction(() => !document.body.classList.contains("carregando") && document.getElementById("gate").hidden);
    },
  };
}
async function duasAbas(iniciais, rotaA, rotaB, teste) {
  const banco = bancoCompartilhado(iniciais);
  const A = await abrirPagina(navegador, url, { docs: iniciais, rota: rotaA });
  const B = await abrirPagina(navegador, url, { docs: iniciais, rota: rotaB });
  try {
    await banco.liga(A.page);
    await banco.liga(B.page);
    await teste(A, B, banco);
    // O 409 do "já existe" aparece no console como recurso que falhou: é o próprio teste que provoca.
    for (const aba of [A, B]) assert.deepEqual(aba.erros.filter((e) => !/status of 409/.test(e)), [], "o console da página mostrou erros");
  } finally {
    await A.page.close();
    await B.page.close();
  }
}
const OUTRO_APARELHO = /Isto mudou em outro aparelho\. Para não apagar o que foi feito lá, nada foi salvo\. Confira e salve de novo\./;

describe("duas abas ou dois aparelhos", () => {
  it("uma aba não grava o mês por cima da nota que a outra salvou; salvar de novo junta as duas", () =>
    duasAbas(docs, "#/mes", "#/fechar", async (A, B, banco) => {
      await A.page.fill("#mnota", "Nota inventada da aba A");
      await A.page.click("#mnota-salvar");
      await A.page.waitForFunction(() => /salva/i.test(document.getElementById("mnmsg").textContent));
      assert.equal(banco.dados("meses/2026-12").obs, "Nota inventada da aba A");

      await B.page.fill("#f_santander", "1234");
      await B.page.click("#fsave");
      await B.page.waitForFunction(() => /outro aparelho/.test(document.getElementById("fmsg").textContent));
      assert.match(limpa(await B.page.textContent("#fmsg")), OUTRO_APARELHO);
      assert.equal(banco.dados("meses/2026-12").obs, "Nota inventada da aba A", "a nota da aba A continua no banco");
      assert.equal(await B.page.inputValue("#f_santander"), "1234", "o que foi digitado continua no campo");

      await B.page.click("#fsave");
      await B.page.waitForFunction(() => !/outro aparelho/.test(document.getElementById("fmsg").textContent));
      const mes = banco.dados("meses/2026-12");
      assert.equal(mes.obs, "Nota inventada da aba A");
      assert.equal(mes.santander, 1234);
    }));

  it("duas abas criam o primeiro objetivo ao mesmo tempo: o da outra não some", () =>
    duasAbas(docs, "#/reserva", "#/reserva", async (A, B, banco) => {
      for (const [aba, nome] of [[A, "Objetivo inventado A"], [B, "Objetivo inventado B"]]) {
        await aba.page.click('[data-editar-objetivo="novo"]');
        await aba.page.fill("#ob-nome", nome);
        await aba.page.fill("#ob-meta", "800");
        await aba.page.click("[data-form-objetivo] [type=submit]");
      }
      await A.page.waitForFunction(() => !document.querySelector("[data-form-objetivo]"));
      await B.page.waitForFunction(() => /outro aparelho/.test((document.getElementById("ob-nome-erro") || {}).textContent || ""));
      assert.match(limpa(await B.page.textContent("#ob-nome-erro")), OUTRO_APARELHO);
      assert.deepEqual(banco.dados("config/objetivos").lista.map((o) => o.nome), ["Objetivo inventado A"]);
      // A aba B já leu de novo: o objetivo da A aparece nela, e criar de novo junta os dois.
      assert.match(limpa(await B.page.textContent("[data-view=reserva]")), /Objetivo inventado A/);
      await B.page.click("[data-form-objetivo] [type=submit]");
      await B.page.waitForFunction(() => !document.querySelector("[data-form-objetivo]"));
      assert.deepEqual(banco.dados("config/objetivos").lista.map((o) => o.nome).sort(), ["Objetivo inventado A", "Objetivo inventado B"]);
    }));

  it("mudar um objetivo que mudou em outro aparelho não grava por cima", () =>
    duasAbas(comObjetivos(), "#/reserva", "#/reserva", async (A, B, banco) => {
      const antes = banco.dados("config/objetivos");
      banco.mudaPorFora("config/objetivos", { ...antes, lista: antes.lista.map((o, i) => (i ? o : { ...o, nome: "Mudado no celular" })) });
      const id = antes.lista[0].id;
      await B.page.click(`[data-editar-objetivo="${id}"]`);
      await B.page.fill("#ob-nome", "Mudado no computador");
      await B.page.click("[data-form-objetivo] [type=submit]");
      await B.page.waitForFunction(() => /outro aparelho/.test((document.getElementById("ob-nome-erro") || {}).textContent || ""));
      assert.equal(banco.dados("config/objetivos").lista[0].nome, "Mudado no celular");
    }));

  it("apagar: se mudou em outro aparelho, não apaga; se já foi apagado lá, só some da lista", () =>
    duasAbas(comLancamentos(), "#/mes", "#/mes", async (A, B, banco) => {
      banco.mudaPorFora("lancamentos/a2", { ...banco.dados("lancamentos/a2"), desc: "Corrida corrigida no celular" });
      await B.page.click('#mlanc [data-del="a2"]');
      await B.page.waitForFunction(() => /outro aparelho/.test(document.getElementById("mlmsg").textContent));
      assert.equal(banco.dados("lancamentos/a2").desc, "Corrida corrigida no celular", "o lançamento mudado continua no banco");
      assert.match(limpa(await B.page.textContent("#mlanc")), /Corrida corrigida no celular/);

      banco.apagaPorFora("lancamentos/a1");
      await A.page.click('#mlanc [data-del="a1"]');
      await A.page.waitForFunction(() => /apagado/.test(document.getElementById("mlmsg").textContent));
      assert.equal(await A.page.locator('#mlanc [data-del="a1"]').count(), 0);
    }));
});
