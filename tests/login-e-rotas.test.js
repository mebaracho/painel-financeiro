// Fase 6: o login pelo link do e-mail (o endereço volta com "#access_token=...") e o roteador por "#/tela".
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { iniciarServidor, abrirNavegador, abrirPagina, sessaoFalsa } = require("./helpers");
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
// A troca de tela acontece um instante depois do clique (o navegador avisa a mudança de endereço); por isso espera.
const esperaTela = (page, nome) => page.waitForFunction((n) => [...document.querySelectorAll("[data-view]")].filter((e) => !e.hidden).map((e) => e.dataset.view).join() === n, nome);
const telaAtual = (page) => page.evaluate(() => [...document.querySelectorAll("[data-view]")].filter((e) => !e.hidden).map((e) => e.dataset.view));

// O que o Supabase põe no endereço quando você clica no link do e-mail.
const enderecoDoLink = () => {
  const s = sessaoFalsa();
  return `#access_token=${s.access_token}&expires_in=3600&refresh_token=r&token_type=bearer&type=magiclink`;
};

describe("login pelo link do e-mail (N9)", () => {
  it("entra, mostra o Início, limpa os dados do endereço e guarda o login", () =>
    comPagina({ viaLink: true, docs, rota: enderecoDoLink() }, async ({ page }) => {
      assert.deepEqual(await telaAtual(page), ["inicio"]);
      assert.ok(!(await page.evaluate(() => location.hash)).includes("access_token"), "o token não pode ficar no endereço");
      assert.match(await page.locator("#imes").innerText(), /R\$/, "o Início deveria ter os números");
      assert.equal(await page.locator("#logout").isVisible(), true);
      assert.ok(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))), "o login deveria ficar guardado");
    }));

  it("depois de entrar, o menu e as rotas continuam funcionando", () =>
    comPagina({ viaLink: true, docs, rota: enderecoDoLink() }, async ({ page }) => {
      await page.locator(".navegacao--lateral a[href='#/mes']").click();
      await esperaTela(page, "mes");
      assert.equal(await page.evaluate(() => location.hash), "#/mes");
      await page.reload();
      assert.deepEqual(await telaAtual(page), ["mes"], "recarregar mantém a tela e o login");
    }));

  it("link vencido ou já usado: explica o que houve e oferece pedir outro", () =>
    comPagina({ logada: false, rota: "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired" }, async ({ page }) => {
      assert.equal(await page.locator("#login").isVisible(), true);
      assert.match(await page.locator("#loginmsg").innerText(), /link.*(venceu|já foi usado)/i);
      assert.ok(!(await page.evaluate(() => location.hash)).includes("error"), "o aviso não precisa ficar no endereço");
    }));
});

describe("rotas por endereço", () => {
  const casos = [["#/inicio", "inicio", "Início"], ["#/geral", "inicio", "Início"], ["#/mes", "mes", "Mês"], ["#/fechar", "fechar", "Fechar o mês"], ["#/atualizar", "fechar", "Fechar o mês"], ["", "inicio", "Início"], ["#/nao-existe", "inicio", "Início"], ["#coisa-solta", "inicio", "Início"]];
  for (const [rota, tela, titulo] of casos) {
    it(`"${rota || "(sem endereço)"}" abre ${tela}, com o título certo na aba`, () =>
      comPagina({ docs, rota }, async ({ page }) => {
        assert.deepEqual(await telaAtual(page), [tela]);
        assert.match(await page.title(), new RegExp(`^${titulo} · `));
      }));
  }

  it("o botão voltar do navegador volta para a tela anterior", () =>
    comPagina({ docs, rota: "#/inicio" }, async ({ page }) => {
      await page.locator(".navegacao--lateral a[href='#/mes']").click();
      await esperaTela(page, "mes");
      await page.locator(".mes__atualizar").click();
      await esperaTela(page, "fechar");
      await page.goBack();
      await esperaTela(page, "mes");
      await page.goBack();
      await esperaTela(page, "inicio");
      assert.equal(await page.locator(".navegacao--lateral a[aria-current=page]").getAttribute("href"), "#/inicio");
    }));

  // Os avisos ficam só nas Pendências do Início; o link de cada um leva à seção certa, na tela Mês.
  it("um aviso das Pendências leva para a tela Mês", () =>
    comPagina({ docs, rota: "#/inicio" }, async ({ page }) => {
      await page.locator("#ipend .aviso a").first().click();
      await esperaTela(page, "mes");
      assert.deepEqual(await telaAtual(page), ["mes"]);
      assert.equal(await page.evaluate(() => location.hash), "#/mes");
    }));
});
