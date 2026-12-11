-- Rode uma vez no Supabase: SQL Editor > New query > cole e clique em Run.
create table if not exists public.docs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);

alter table public.docs enable row level security;

-- Cada pessoa só lê e escreve as próprias linhas.
create policy "docs_own" on public.docs
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
