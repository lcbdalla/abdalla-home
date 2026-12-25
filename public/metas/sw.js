// Busca sempre a versão mais nova na internet; sem internet, usa a última guardada. Só cuida dos arquivos desta pasta.
const CACHE = "metas-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request, { cache: "no-cache" }); if (r.ok) await c.put(e.request, r.clone()); return r; }
    catch (erro) { const g = await c.match(e.request, { ignoreSearch: true }); if (g) return g; throw erro; }
  })());
});
