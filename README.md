# Painel financeiro

Site estático (HTML) publicado no GitHub Pages. Os dados ficam no Supabase, protegidos por login: o código deste repositório não guarda nenhum número.

## Configurar o Supabase (uma vez, uns 10 minutos)

1. Crie uma conta em supabase.com e clique em **New project**. Escolha a região São Paulo, se aparecer. Guarde a senha do banco num lugar seguro (o site não usa).
2. No projeto, abra **SQL Editor > New query**, cole o conteúdo de `schema.sql` e clique em **Run**.
3. Em **Authentication > Users**, clique em **Add user > Create new user**, use o seu e-mail e marque **Auto Confirm User**.
4. Em **Authentication > Sign In / Providers**, desligue **Allow new users to sign up**. Assim só o seu usuário consegue entrar.
5. Em **Authentication > URL Configuration**, coloque o endereço do site no GitHub Pages em **Site URL** e em **Redirect URLs**.
6. Em **Project Settings > API**, copie a **Project URL** e a chave **anon / publishable** e cole em `config.js`.

A chave anon pode ficar pública. Quem protege os dados é a regra da tabela (RLS): cada usuário só lê e escreve as próprias linhas.

## Trazer os dados

Entre no site com o link que chega por e-mail, vá em **Fechar o mês > Backup > Importar backup** (na tela Mês, em Digitar os números) e escolha o arquivo `painel-backup.json`. O backup **não** fica neste repositório.

## Backup

Use **Baixar backup** de vez em quando. O arquivo tem todos os seus números, então guarde em lugar privado.

## Estrutura dos arquivos

| Arquivo | O que tem |
|---|---|
| `index.html` | A estrutura da página (textos e blocos das 3 telas) |
| `style.css` | Todo o visual: cores, tamanhos, celular e computador |
| `app.js` | A lógica: login, leitura e gravação no Supabase, cálculos e desenho das telas |
| `config.js` | URL e chave pública do Supabase |
| `schema.sql` | A tabela do banco, para colar no SQL Editor |
| `tests/` | Teste que abre o painel de verdade, com dados inventados |

Não há etapa de instalação ou compilação para o site: é só abrir os arquivos.

## Rodar o teste

Precisa do Node.js e do Google Chrome instalados.

```
cd tests
npm install
npm test
```

O teste sobe um servidor próprio, usa um Supabase de mentira e só dados inventados. Nada sai do seu computador.

## Formatar o código

O `app.js` é formatado automaticamente pelo prettier (configuração em `.prettierrc`). Isso só muda a aparência do arquivo, nunca o que ele faz.

```
cd tests
npm run formatar      # arruma o app.js
npm run formatacao    # só confere, sem mexer
```
