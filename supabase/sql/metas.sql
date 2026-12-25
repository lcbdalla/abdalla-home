-- App Minhas Metas (public/metas). Rodar uma vez no Supabase > SQL Editor.
-- Cada pessoa só enxerga o que é seu. As metas em si são cadastradas direto no banco (fora do repositório, que é público).
create table if not exists public.metas (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id      text not null,
  area    text not null check (area in ('saude','pessoal','profissional')),
  nome    text not null,
  tipo    text not null check (tipo in ('evitar','fazer','cardio','unica','aguardando')),
  alvo    int,
  detalhe text,
  ordem   int not null default 0,
  primary key (user_id, id)
);
-- Um registro = dia marcado ("evitar": errou; "fazer": fez; "unica": dia em que concluiu).
create table if not exists public.metas_marcas (
  user_id uuid not null default auth.uid(),
  meta_id text not null,
  dia     date not null,
  primary key (user_id, meta_id, dia),
  foreign key (user_id, meta_id) references public.metas(user_id, id) on delete cascade
);
alter table public.metas enable row level security;
alter table public.metas_marcas enable row level security;
revoke all on public.metas, public.metas_marcas from anon, authenticated;
grant select on public.metas to authenticated;
grant select, insert, delete on public.metas_marcas to authenticated;

drop policy if exists "metas proprias" on public.metas;
create policy "metas proprias" on public.metas for select to authenticated using (user_id = auth.uid() and is_ativo());
drop policy if exists "marcas ler" on public.metas_marcas;
create policy "marcas ler" on public.metas_marcas for select to authenticated using (user_id = auth.uid() and is_ativo());
drop policy if exists "marcas gravar" on public.metas_marcas;
create policy "marcas gravar" on public.metas_marcas for insert to authenticated with check (user_id = auth.uid() and is_ativo());
drop policy if exists "marcas apagar" on public.metas_marcas;
create policy "marcas apagar" on public.metas_marcas for delete to authenticated using (user_id = auth.uid() and is_ativo());
