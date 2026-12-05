/* Inti bersama (halaman dan service worker): kode usaha, format kirim, outbox IndexedDB, klasifikasi balasan server. */
(function (g) {
  "use strict";
  var C = function () { return g.APP_CONFIG || {}; };

  // ---- Kode usaha: nomor HP + nama usaha. SAMA PERSIS dengan apps-script/Code.gs (kodeUsaha_). ----
  // Dihitung di HP (juga saat offline) sehingga identitas dan karakteristik harian selalu terhubung ke usaha yang sama.
  function normHp(s) {
    var d = String(s == null ? "" : s).replace(/\D/g, "");
    if (d.indexOf("62") === 0) d = "0" + d.slice(2); else if (d.charAt(0) === "8") d = "0" + d;
    return d;
  }
  function hpValid(s) { return /^0\d{8,13}$/.test(normHp(s)); }
  function normNama(s) { return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/^\s+|\s+$/g, ""); }
  function kodeUsaha(hp, nama) {
    var s = normHp(hp) + "|" + normNama(nama), h = 0x811c9dc5;   // FNV-1a 32 bit
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24); h = h >>> 0; }
    var c = h.toString(36).toUpperCase();
    while (c.length < 7) c = "0" + c;
    return "U-" + c;
  }

  // Awalan apostrof membuat Google Sheets menyimpan isian sebagai TEKS (apostrof tidak tampil):
  // nol di depan no HP tidak hilang, tanggal tidak berubah tipe, isian berawalan "=" tidak jadi rumus.
  // Terbukti di spreadsheet asli, termasuk pada Apps Script versi lama. Server versi baru membuangnya lebih dulu.
  function txt(v) { return (typeof v === "string" && v !== "") ? "'" + v : v; }
  function wire(rec, via) {
    var d = {};
    Object.keys(rec.data || {}).forEach(function (k) { d[k] = txt(rec.data[k]); });
    return { id: rec.id, type: rec.type, date: txt(rec.date), ts: txt(rec.ts), email: rec.email || "", kode: rec.kode || "", device: rec.device,
      ver: rec.ver, lat: rec.lat, lng: rec.lng, acc: rec.acc, batas: rec.batas, via: via, data: d };
  }

  // ---- Outbox IndexedDB (dibaca juga oleh service worker untuk Background Sync) ----
  var DB = "gsmp-outbox", ST = "recs";
  function open() {
    return new Promise(function (res, rej) {
      if (!g.indexedDB) return rej(new Error("no idb"));
      var r = g.indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(ST, { keyPath: "id" }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(ST, mode), s = t.objectStore(ST), out;
        try { out = fn(s); } catch (e) { db.close(); rej(e); return; }
        t.oncomplete = function () { db.close(); res(out && "result" in out ? out.result : undefined); };
        t.onerror = t.onabort = function () { db.close(); rej(t.error); };
      });
    });
  }
  var put = function (rec) { return tx("readwrite", function (s) { return s.put(rec); }); };
  var del = function (id) { return tx("readwrite", function (s) { return s.delete(id); }); };
  var all = function () { return tx("readonly", function (s) { return s.getAll(); }); };

  // ---- Kirim satu data ke Apps Script. Mengembalikan objek JSON, atau null bila jaringan/balasan bermasalah ----
  function post(rec, ms, via) {
    var url = C().APPS_SCRIPT_URL;
    if (!url) return Promise.resolve(null);
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, ms || 45000) : null;
    return fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(wire(rec, via)), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .catch(function () { return null; })
      .then(function (x) { if (t) clearTimeout(t); return x; });
  }
  // ok: tersimpan | dup: sudah ada | busy: server sibuk | reject: data tidak sah (tetap di perangkat) | retry: coba lagi nanti
  // hold: data usaha tanpa email ditolak server versi lama (sebelum Apps Script diperbarui): simpan, kirim lagi nanti
  function classify(res, rec) {
    if (!res || typeof res !== "object") return "retry";
    if (res.ok && res.status === "duplicate") return "dup";
    if (res.ok) return "ok";
    if (res.status === "busy") return "busy";
    if (res.status === "invalid") {
      if (rec && !rec.email && rec.type !== "pengunjung" && /email/i.test(String(res.message || ""))) return "hold";
      return "reject";
    }
    return "retry";
  }
  g.GSMP = { txt: txt, wire: wire, put: put, del: del, all: all, post: post, classify: classify, MAX_FAILS: 6,
    normHp: normHp, hpValid: hpValid, normNama: normNama, kodeUsaha: kodeUsaha };
})(typeof self !== "undefined" ? self : this);
