-- "Quem ligou e desligou": guarda, por 24 horas, quem tocou em qual aparelho pelo app.
-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run. Pode rodar de novo sem problema.
create table if not exists public.acionamentos (
  id        bigint generated always as identity primary key,
  entity_id text not null check (entity_id ~ '^[a-z_]+\.[a-z0-9_]{1,120}$'),
  nome      text not null,
  ligou     boolean, -- true ligou/abriu, false desligou/fechou, null não se sabe
  em        timestamptz not null default now()
);
create index if not exists acionamentos_em on public.acionamentos (em);
alter table public.acionamentos enable row level security;
revoke all on public.acionamentos from anon, authenticated;
grant select on public.acionamentos to authenticated;
drop policy if exists "acionamentos leitura admin" on public.acionamentos;
create policy "acionamentos leitura admin" on public.acionamentos for select to authenticated
  using (public.is_admin() and public.is_ativo());

-- O nome e a hora saem do servidor (ninguém grava no nome de outro). Cada toque apaga o que passou de 24 h.
create or replace function public.registrar_acionamento(p_entity text, p_ligou boolean default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_ativo() then return; end if;
  delete from public.acionamentos where em < now() - interval '24 hours';
  insert into public.acionamentos (entity_id, nome, ligou)
    select p_entity, coalesce(nullif(trim(p.nome), ''), 'Sem nome'), p_ligou from public.perfis p where p.id = auth.uid();
end $$;
revoke all on function public.registrar_acionamento(text, boolean) from public, anon;
grant execute on function public.registrar_acionamento(text, boolean) to authenticated;
notify pgrst, 'reload schema';
