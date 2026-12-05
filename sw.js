importScripts("js/config.js", "js/core.js");

const CACHE = "gsmp-v11";
const ASSETS = ["./", "index.html", "css/style.css", "js/app.js", "js/core.js", "js/config.js", "js/qrcode.js", "manifest.webmanifest",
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
    // tanpa jaringan dan tanpa cache: halaman (navigasi) jatuh ke index.html, berkas lain cukup gagal (jangan diganti HTML)
    return (await net) || (r.mode === "navigate" ? await c.match("index.html") : null) || new Response("Offline", { status: 503 });
  }));
});

// Background Sync: data yang tertinggal di outbox dikirim walau aplikasi sudah ditutup, begitu sinyal kembali.
async function flushOutbox() {
  // urut waktu pengisian (identitas lebih dulu dari karakteristik usaha yang sama), bukan urutan acak id
  const recs = (await GSMP.all()).filter(r => !r.err && !r.done)
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)) || (a.type === "identitas" ? -1 : 0) - (b.type === "identitas" ? -1 : 0));
  let retry = false;
  for (const rec of recs) {
    const res = await GSMP.post(rec, 45000, "sw");
    const kind = GSMP.classify(res, rec);
    if (kind === "ok" || kind === "dup") { await GSMP.put({ id: rec.id, done: true }); continue; }   // penanda "sudah terkirim"; halaman yang membersihkan
    if (kind === "reject") { await GSMP.put(Object.assign({}, rec, { err: (res && res.message) || "ditolak" })); continue; }
    retry = true;
    if (kind === "hold") continue;                       // server belum diperbarui: simpan, coba lagi nanti (tidak dihitung gagal)
    if (!res || kind === "busy") break;                  // jaringan putus / server sibuk: berhenti dan coba lagi nanti
    const fails = (rec.fails || 0) + 1;                  // server menjawab galat: hitung, jangan diulang selamanya
    await GSMP.put(Object.assign({}, rec, fails >= GSMP.MAX_FAILS ? { err: "galat server" } : { fails }));
  }
  const cs = await self.clients.matchAll({ includeUncontrolled: true });
  cs.forEach(c => c.postMessage({ type: "outbox" }));
  if (retry) throw new Error("retry");                    // browser menjadwalkan ulang
}
self.addEventListener("sync", e => { if (e.tag === "gsmp-outbox") e.waitUntil(flushOutbox()); });
