const CACHE = "gsmp-v6";
const ASSETS = ["./", "index.html", "css/style.css", "js/app.js", "js/config.js", "js/qrcode.js", "manifest.webmanifest",
  "assets/logo-bps.png", "assets/logo-mark.png", "assets/icon-192.png", "assets/icon-512.png", "assets/icon-maskable-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => {
    const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); } return res; }).catch(() => hit || caches.match("index.html"));
    return hit || net;
  }));
});
