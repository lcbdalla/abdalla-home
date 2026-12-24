// Conexão direta com o Home Assistant por mais de um endereço: primeiro o do rancho (Wi-Fi), depois a nuvem.
// Todos levam ao MESMO Home Assistant e usam o mesmo token. Conferência: node src/conexaoHA.teste.mjs

const LIMITE_LOCAL = 1500; // no Wi-Fi do rancho responde em milésimos; fora dele não pode atrasar a abertura
const LIMITE_NUVEM = 8000, LIMITE_ULTIMO = 20000; // o último da lista pode esperar mais: não há outro para tentar
const LIMITE_TOKEN = 8000;

// Endereços cadastrados em ha_config, na ordem de tentativa. url_local e url_externa são opcionais.
// O token só vai para estes, e só por https: endereço http, repetido ou mal escrito é ignorado.
export function listarEnderecos(cfg) {
  const lista = [];
  for (const [bruto, onde] of [[cfg?.url_local, "Local"], [cfg?.url_externa, "Nuvem"], [cfg?.base_url, "Nuvem"]]) {
    let u; try { u = new URL(String(bruto || "").trim()); } catch { continue; }
    if (u.protocol === "https:" && !lista.some((e) => e.base === u.origin)) lista.push({ base: u.origin, onde });
  }
  return lista;
}

// Abre UM endereço. Com token: termina autenticado. Sem token: só confere se o Home Assistant responde ali.
export function abrirHA(base, { token, limite, sinal } = {}) {
  return new Promise((ok, falha) => {
    if (sinal?.aborted) { falha(new Error("cancelado")); return; }
    let ws, relogio;
    const fim = (erro) => {
      clearTimeout(relogio); sinal?.removeEventListener("abort", cancelar);
      if (ws) ws.onmessage = ws.onerror = ws.onclose = null;
      if (!erro) { ok(ws); return; }
      try { ws?.close(); } catch { /* ok */ }
      falha(erro);
    };
    const cancelar = () => fim(new Error("cancelado"));
    try { ws = new WebSocket(base.replace(/^https:/, "wss:") + "/api/websocket"); } catch (e) { fim(e); return; }
    sinal?.addEventListener("abort", cancelar);
    relogio = setTimeout(() => fim(new Error("demorou")), limite);
    ws.onerror = ws.onclose = () => fim(new Error("sem conexão"));
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.type === "auth_required") {
        if (!token) { fim(); return; }
        clearTimeout(relogio); relogio = setTimeout(() => fim(new Error("demorou")), LIMITE_TOKEN);
        ws.send(JSON.stringify({ type: "auth", access_token: token }));
      } else if (m.type === "auth_ok") fim();
      else if (m.type === "auth_invalid") fim(Object.assign(new Error("token recusado"), { tokenRecusado: true }));
    };
  });
}

// Um de cada vez, na ordem. Token recusado para tudo: é o mesmo Home Assistant nos outros endereços.
export async function conectarEmOrdem(enderecos, token, sinal) {
  let erro = new Error("sem endereço");
  for (const [i, e] of enderecos.entries()) {
    const limite = e.limite ?? (e.onde === "Local" ? LIMITE_LOCAL : i < enderecos.length - 1 ? LIMITE_NUVEM : LIMITE_ULTIMO);
    try { return { ...e, ws: await abrirHA(e.base, { token, limite, sinal }) }; }
    catch (x) { erro = x; if (x.tokenRecusado || sinal?.aborted) break; }
  }
  throw erro;
}

// O Chrome (147+) pergunta à pessoa se o site pode acessar a rede local. "prompt" = ainda não respondeu.
// Navegador sem essa permissão: "granted" (é só tentar).
export async function permissaoRedeLocal() {
  for (const name of ["local-network", "local-network-access"]) {
    try { return (await navigator.permissions.query({ name })).state; } catch { /* nome desconhecido */ }
  }
  return "granted";
}

// Local respondendo? Com a pergunta do Chrome na tela, espera a pessoa responder (até 1 min).
export async function localResponde(base, sinal) {
  const perm = await permissaoRedeLocal();
  if (perm === "denied") return false;
  try { (await abrirHA(base, { limite: perm === "prompt" ? 60000 : LIMITE_LOCAL, sinal })).close(); return true; } catch { return false; }
}
