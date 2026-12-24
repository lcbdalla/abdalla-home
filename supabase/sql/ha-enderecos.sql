-- Controle da Casa: endereço do Wi-Fi do rancho e endereço externo do Home Assistant.
-- Rodar uma vez no Supabase > SQL Editor. O app funciona igual a hoje enquanto as colunas não existirem ou estiverem vazias.
-- Ordem de tentativa no app: url_local, url_externa, base_url (Nabu Casa).
-- O base_url NÃO muda: visitantes, convites e o controle-proxy continuam usando ele.
-- As regras de acesso (RLS) da tabela já valem para as colunas novas: só a família lê.

alter table public.ha_config
  add column if not exists url_local   text,
  add column if not exists url_externa text;

-- Só https: o token do Home Assistant nunca pode ir por endereço sem proteção.
alter table public.ha_config drop constraint if exists ha_config_so_https;
alter table public.ha_config add constraint ha_config_so_https
  check (coalesce(url_local, 'https://') ~ '^https://' and coalesce(url_externa, 'https://') ~ '^https://');

-- Preencher SÓ no SQL Editor (este arquivo é público: não gravar os endereços aqui). Cada linha pode ser rodada separada.
-- update public.ha_config set url_externa = 'https://ENDERECO-EXTERNO' where id = 'default';
-- update public.ha_config set url_local   = 'https://ENDERECO-LOCAL'   where id = 'default';

-- Para voltar atrás a qualquer momento:
-- update public.ha_config set url_local = null, url_externa = null where id = 'default';
