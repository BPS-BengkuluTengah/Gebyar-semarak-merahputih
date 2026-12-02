const CACHE = "gsmp-v8";
const ASSETS = ["./", "index.html", "css/style.css", "js/app.js", "js/config.js", "js/qrcode.js", "manifest.webmanifest",
  "assets/logo-bps.png", "assets/logo-mark.png", "assets/icon-192.png", "assets/icon-512.png", "assets/icon-maskable-512.png"];
// cache: "reload" -> selalu ambil berkas terbaru dari server (lewati cache HTTP browser/GitHub Pages)
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Stale-while-revalidate untuk berkas situs sendiri; tanpa jaringan tetap dilayani dari cache.
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;
  const key = new Request(u.origin + u.pathname);
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(key);
    const net = fetch(r).then(res => {
      if (res.ok && res.type === "basic") c.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (await c.match("index.html")) || new Response("Offline", { status: 503 });
  }));
});
