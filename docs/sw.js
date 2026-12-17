// Guarda o app para abrir mesmo sem internet; a lista é sempre buscada nova quando há conexão.
const CACHE = "ppci-rs-v3";
const ARQS = ["./", "index.html", "style.css", "app.js", "offline.js", "logo.png", "icon-192.png", "manifest.webmanifest", "legislacao.json"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQS)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});
