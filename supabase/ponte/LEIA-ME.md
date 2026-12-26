# Ponte local do Controle da Casa

Colaborador e visitante controlam a casa só pela rede do rancho. A ponte é o mesmo arquivo
`supabase/functions/controle-proxy/index.ts`, rodando com Deno no servidor que já atende o endereço
local do Home Assistant. Este repositório é público: endereços e tokens não entram aqui.

- O app manda o login da pessoa; a ponte confere no Supabase (regras do banco) e guarda a resposta por 30 s.
- O comando vai direto da ponte para o Home Assistant. O token fica só no servidor.
- Precisa de internet no rancho para conferir o login. Sem internet, só a família ("Usar sem internet").

## Ordem para ligar
1. Supabase: rodar `supabase/sql/area-externa-e-ponte.sql` (nada muda ainda para quem já usa).
2. Supabase: publicar de novo a função `controle-proxy`.
3. Home Assistant: criar um usuário só para a ponte, não administrador, e o token dele.
4. Servidor: trocar antes a chave de acesso (SSH); instalar o Deno, copiar `index.ts` para `/opt/ponte/`, criar `/etc/ponte.env` e o serviço.
   Baixar as bibliotecas uma vez, com o mesmo DENO_DIR do serviço: `DENO_DIR=/opt/ponte/cache deno cache /opt/ponte/index.ts`.
5. Caddy: acrescentar o caminho `/ponte`.
6. Conferir antes de preencher `ha_config.url_ponte`:
   - o serviço sobe com DynamicUser e lê o cache; memória no próprio servidor;
   - celular no Wi-Fi ABDALLA e no AUTOMACAO funciona; no 4G e no Teleport é recusado;
   - colaborador e visitante de teste NÃO conseguem alterar o próprio perfil (equipe-admin-pleno.sql valendo no banco);
   - a conexão local da família continua funcionando depois de recarregar o Caddy.

Voltar atrás: `update public.ha_config set url_ponte = null where id = 'default';`

## /etc/ponte.env (dono root, modo 600)
```
SUPABASE_URL=...
# chave pública do app; nunca a service_role (comentário só em linha própria)
SUPABASE_ANON_KEY=...
HA_URL=http://IP-DO-HOME-ASSISTANT:8123
HA_TOKEN=...
DENO_DIR=/opt/ponte/cache
```

## /etc/systemd/system/ponte.service
```
[Unit]
Description=Ponte local do Abdalla Home
After=network-online.target
Wants=network-online.target

[Service]
EnvironmentFile=/etc/ponte.env
ExecStart=/usr/local/bin/deno run --cached-only --no-prompt --v8-flags=--max-old-space-size=160 --allow-env --allow-net=127.0.0.1:8787,IP-DO-HOME-ASSISTANT:8123,PROJETO.supabase.co /opt/ponte/index.ts
DynamicUser=yes
ProtectSystem=strict
ProtectHome=yes
NoNewPrivileges=yes
MemoryMax=250M
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

## Caddy: dentro do site do endereço local
```
handle /ponte {
	@fora not remote_ip 192.168.110.0/24 192.168.120.0/24   # só os Wi-Fi dos celulares; conferir com a rede
	respond @fora 403
	reverse_proxy 127.0.0.1:8787
}
handle {
	# o reverse_proxy do Home Assistant que já existe
}
```
Manter no bloco do Home Assistant as linhas `header_up -X-Forwarded-*`, e o `tls` fora dos `handle`.
O usuário da ponte não é administrador: por ela, o botão que recarrega a mesa de som é recusado pelo HA.

Se um dia um túnel (Cloudflare) passar por este Caddy, ele chega como IP interno: bloquear `/ponte`
nesse nome. A ponte também recusa pedidos com o cabeçalho `CF-Connecting-IP`.
