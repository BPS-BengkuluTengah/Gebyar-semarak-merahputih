importScripts("js/config.js", "js/core.js");

const CACHE = "gsmp-v19";
const STATUS = "gsmp-status";   // ringkasan status dari halaman untuk pengingat harian (jangan dihapus saat pembaruan)
const ASSETS = ["./", "index.html", "css/style.css", "js/app.js", "js/core.js", "js/config.js", "js/qrcode.js", "manifest.webmanifest",
  "assets/logo-bps.png", "assets/logo-mark.png", "assets/icon-192.png", "assets/icon-512.png", "assets/icon-maskable-512.png",
  "assets/fonts/jakarta-var.woff2", "assets/logo-pemkab.png"];

// cache: "reload" -> selalu ambil berkas terbaru dari server (lewati cache HTTP browser/GitHub Pages)
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== STATUS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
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

// Pengingat harian: Chrome (aplikasi terpasang di Android) membangunkan service worker kira-kira dua kali sehari.
// Bila ada usaha di HP ini yang belum mengisi hari ini, munculkan satu pemberitahuan per hari, antara jam 9 pagi dan 9 malam.
const p2 = n => String(n).padStart(2, "0");
const hariIni = () => { const d = new Date(); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
async function bacaStatus() {
  try { const r = await (await caches.open(STATUS)).match("status"); return r ? await r.json() : null; } catch (e) { return null; }
}
async function simpanStatus(st) {
  const c = await caches.open(STATUS);
  await c.put("status", new Response(JSON.stringify(st), { headers: { "Content-Type": "application/json" } }));
}
async function ingatkan() {
  try { await flushOutbox(); } catch (e) { /* kirim yang tertinggal sekalian; gagal pun tidak apa-apa */ }
  const st = await bacaStatus(), hari = hariIni(), jam = new Date().getHours();
  if (!st || !st.ingat || !Array.isArray(st.usaha) || !st.usaha.length) return;
  if (jam < 9 || jam >= 21 || st.diingatkan === hari) return;
  if (st.usaha.every(t => t >= hari)) return;                       // semua usaha sudah mengisi hari ini
  const cs = await self.clients.matchAll({ type: "window" });
  if (cs.some(c => c.visibilityState === "visible")) return;          // aplikasi sedang dibuka: tidak perlu diingatkan
  await self.registration.showNotification("Data usaha hari ini belum diisi", {
    body: "Yuk isi sebentar sebelum tutup. Ketuk di sini untuk membuka formnya.",
    icon: "assets/icon-192.png", badge: "assets/icon-192.png", tag: "gsmp-ingat", renotify: false,
    data: { url: "./#pelaku-usaha" }
  });
  st.diingatkan = hari;
  await simpanStatus(st);
}
self.addEventListener("periodicsync", e => { if (e.tag === "gsmp-ingat") e.waitUntil(ingatkan()); });
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./#pelaku-usaha", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (!c) return self.clients.openWindow(url);
    return c.focus().catch(() => { }).then(() => c.navigate ? c.navigate(url) : null).catch(() => { });
  }));
});
