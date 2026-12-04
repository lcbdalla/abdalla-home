-- Convite de GRUPO: o mesmo link abre o Portão Principal várias vezes no período (5 h),
-- no máximo 1 vez por minuto, sem destrancar a porta da casa. Precisa do convites.sql antes.
-- Rodar UMA vez no Supabase > SQL Editor > New query > colar > Run.
alter table public.convites add column if not exists grupo boolean not null default false;
notify pgrst, 'reload schema';
