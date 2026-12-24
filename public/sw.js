// Service worker do Abdalla Home.
// - Libera o "Instalar app" (PWA).
// - Recebe os lembretes de tarefa (web push) e mostra a notificação, mesmo com o app fechado.
// - Guarda os arquivos DESTA versão, para o app abrir sem internet.
// A lista e a versão são preenchidas no build (vite.config.js). Uma versão nova só substitui a guardada
// depois de baixada inteira: ou abre a antiga completa, ou a nova completa, nunca uma mistura.
const VERSAO = "dev";
const ARQUIVOS = [];
const CACHE = "abdalla-" + VERSAO;
const RAIZ = self.registration.scope;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(ARQUIVOS.map((a) => new Request(RAIZ + a, { cache: "reload" })));
    // Logo depois de publicar, a página que chega ainda pode ser a anterior: aí falha e tenta de novo na próxima abertura.
    const html = await (await c.match(RAIZ + "index.html")).text();
    if (ARQUIVOS.some((a) => /^assets\/index-.*\.(js|css)$/.test(a) && !html.includes(a))) { await caches.delete(CACHE); throw new Error("página de outra versão"); }
  })());
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("abdalla-") && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// A PÁGINA vem sempre fresca da rede, para nunca abrir versão velha depois de uma publicação. Sem internet,
// ou se ela não responder em 2,5 s, abre a guardada (e a barra "Nova versão" avisa se houver outra).
async function pagina(req, url) {
  const parar = new AbortController();
  const rede = fetch(req, { cache: "no-store", signal: parar.signal });
  rede.catch(() => {});
  // "?v=" é o botão Atualizar: espera a rede, senão reabriria a versão velha.
  const limite = url.searchParams.has("v") ? [] : [new Promise((ok) => setTimeout(ok, 2500))];
  try { const r = await Promise.race([rede, ...limite]); if (r && r.status < 500) return r; } catch { /* sem internet */ }
  const guardada = await (await caches.open(CACHE)).match(RAIZ + "index.html");
  if (!guardada) return rede;
  parar.abort(); // senão o pedido fica pendurado, segurando a conexão
  return guardada;
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url), limpo = url.origin + url.pathname;
  if (e.request.method !== "GET" || !limpo.startsWith(RAIZ)) return;
  const nome = limpo.slice(RAIZ.length);
  if (e.request.mode === "navigate") { if (nome === "" || nome === "index.html") e.respondWith(pagina(e.request, url)); return; }
  // Código, estilo e ícones desta versão: do aparelho. O resto (ex.: version.json) segue direto para a rede.
  if (ARQUIVOS.includes(nome)) e.respondWith(caches.open(CACHE).then((c) => c.match(limpo)).then((r) => r || fetch(e.request)));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  const titulo = d.titulo || "Abdalla Home";
  const opcoes = {
    body: d.corpo || "Você tem uma tarefa em breve.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: d.tag || "lembrete",
    data: { url: d.url || "./" },
  };
  e.waitUntil(self.registration.showNotification(titulo, opcoes));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const alvo = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      for (const j of janelas) { if ("focus" in j) return j.focus(); }
      if (self.clients.openWindow) return self.clients.openWindow(alvo);
    })
  );
});
