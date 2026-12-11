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

Entre no site com o link que chega por e-mail, vá em **Atualizar dados > Backup > Importar backup** e escolha o arquivo `painel-backup.json`. O backup **não** fica neste repositório.

## Backup

Use **Baixar backup** de vez em quando. O arquivo tem todos os seus números, então guarde em lugar privado.
