-- 1) Colaborador do setor "Área externa": no Controle da Casa, só as LUZES do pavimento "Área Externa".
--    Setor "Casa" (e os demais): continua como está hoje (Equipe > "O que pode controlar").
-- 2) url_ponte: endereço da ponte dentro do rancho. VAZIO = nada muda. Preenchido = colaborador e
--    visitante passam a controlar a casa só pela rede do rancho (a nuvem recusa os dois).
-- Rodar UMA vez no Supabase > SQL Editor > New query > colar > Run.

create or replace function public.so_luz_externa()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis p where p.id = auth.uid() and p.papel = 'colaborador' and p.setor = 'Área externa');
$$;

-- Luz da área externa. Bombas, cascata, chafariz, filtro, tomada, portão, ar, som etc. ficam de fora.
create or replace function public.eh_luz_externa(amb uuid, tipo text, entidade text, nome text)
returns boolean language sql stable security definer set search_path = public as $$
  select tipo = 'interruptor' and entidade ~ '^(light|switch)\.'
    and (coalesce(nome, '') ~* '^(luz|luzes|ilumina|refletor|poste|arandela|balizador)' -- "Luz do Portão" é luz
      or (coalesce(nome, '') || ' ' || entidade) !~* '(borda|cascata|filtro|hidro|aquec|coifa|chafariz|bomba|motor|irriga|tomada|port[aã]o)')
    and entidade !~ '^switch\.piscina_rele_[1-4]$'
    and exists (select 1 from public.ambientes a join public.pavimentos v on v.id = a.pavimento_id
                where a.id = amb and v.nome = 'Área Externa');
$$;

drop policy if exists "equipamentos area externa so luz" on public.controle_equipamentos;
create policy "equipamentos area externa so luz" on public.controle_equipamentos as restrictive
  for select to authenticated using (not public.so_luz_externa() or public.eh_luz_externa(ambiente_id, tipo, entity_id, nome));

drop policy if exists "ambientes area externa" on public.ambientes;
create policy "ambientes area externa" on public.ambientes as restrictive
  for select to authenticated using (
    not public.so_luz_externa()
    or exists (select 1 from public.pavimentos v where v.id = pavimento_id and v.nome = 'Área Externa'));

alter table public.ha_config add column if not exists url_ponte text;
alter table public.ha_config drop constraint if exists ha_config_ponte_https;
alter table public.ha_config add constraint ha_config_ponte_https check (coalesce(url_ponte, 'https://') ~ '^https://');

-- Só o endereço da ponte (sem token), para quem está ativo e pode controlar. A ha_config continua fechada.
create or replace function public.endereco_ponte()
returns text language sql stable security definer set search_path = public as $$
  select h.url_ponte from public.ha_config h
  where h.id = 'default' and exists (select 1 from public.perfis p where p.id = auth.uid() and p.ativo
    and p.pode_controle and (p.expira_em is null or p.expira_em > now()));
$$;
revoke all on function public.endereco_ponte() from public, anon;
grant execute on function public.endereco_ponte() to authenticated;

notify pgrst, 'reload schema';

-- LIGAR (só depois da ponte instalada e testada; preencher aqui no SQL Editor, este arquivo é público):
-- update public.ha_config set url_ponte = 'https://ENDERECO-LOCAL/ponte' where id = 'default';
-- DESLIGAR a qualquer momento (volta a ser como antes):
-- update public.ha_config set url_ponte = null where id = 'default';
