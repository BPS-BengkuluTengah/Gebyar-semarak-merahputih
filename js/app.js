(function () {
"use strict";
// js/core.js dimuat lebih dulu oleh index.html. Bila HTML lama di cache belum memuatnya, muat sendiri lalu mulai.
if (window.GSMP) boot();
else { const s = document.createElement("script"); s.src = "js/core.js"; s.onload = boot; document.head.appendChild(s); }

function boot() {
const C = window.APP_CONFIG || {};
const G = window.GSMP;
const VER = "2.0";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.prototype.slice.call(r.querySelectorAll(s));
const view = $("#view");
const LITE = document.documentElement.classList.contains("lite");
const p2 = n => String(n).padStart(2, "0");
const dstr = d => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
const today = () => dstr(new Date());
const nowLocal = () => { const d = new Date(); return dstr(d) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()); };
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BLN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const longDate = () => { const d = new Date(); return HARI[d.getDay()] + ", " + d.getDate() + " " + BLN[d.getMonth()] + " " + d.getFullYear(); };
const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : "id-" + Date.now().toString(36) + "-" + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ESC[c]);
const rp = v => Number(String(v == null ? "" : v).replace(/\D/g, "")) || 0;
const fmtRp = n => Number(n).toLocaleString("id-ID");
const parseDec = v => { const s = String(v).trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* tidak didukung */ } };
const BULAN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function normDate(s) {
  s = String(s == null ? "" : s).trim().replace(/^'/, "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Apps Script versi lama mengirim "Wed Dec 02 2026 00:00:00 GMT+0700 (...)": ambil tanggalnya apa adanya,
  // jangan dikonversi ke zona waktu perangkat (bisa bergeser sehari).
  const m = s.match(/^[A-Za-z]{3}\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})/);
  if (m && BULAN[m[1].toLowerCase()]) return m[3] + "-" + p2(BULAN[m[1].toLowerCase()]) + "-" + p2(m[2]);
  const d = new Date(s);
  return isNaN(d.getTime()) ? "" : dstr(d);
}

/* ---------- Penyimpanan (localStorage dengan cadangan memori) ---------- */
const mem = {};
const ls = {
  get(k, d) {
    if (k in mem) return mem[k];
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); delete mem[k]; return true; } catch (e) { mem[k] = v; return false; }
  },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }
};
let deviceId = ls.get("gsmp_device", "");
if (!deviceId) { deviceId = uuid(); ls.set("gsmp_device", deviceId); }
let persistAsked = false;
function askPersist() {
  if (persistAsked || !(navigator.storage && navigator.storage.persist)) return;
  persistAsked = true;
  navigator.storage.persist().catch(() => { });
}

/* ---------- Ikon & logo ---------- */
const LOGO = "assets/logo-bps.png";
const P = {
  store: '<path d="M3 9l1.6-5h14.8L21 9"/><path d="M4.5 9v11h15V9"/><path d="M9.5 20v-6h5v6"/><path d="M3 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14c2.7 0 4.5 1.8 4.5 4.5"/>',
  go: '<path d="M9 6l6 6-6 6"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  dl: '<path d="M12 4v11"/><path d="M7.5 11L12 15.5 16.5 11"/><path d="M5 20h14"/>',
  warn: '<path d="M12 3.5l9.5 16.5h-19L12 3.5z"/><path d="M12 10v4.5"/><path d="M12 17.6h.01"/>',
  offline: '<path d="M12 20h.01"/><path d="M8.5 16.4a5 5 0 017 0"/><path d="M5 12.9a10 10 0 015.2-2.7"/><path d="M19 12.9a10 10 0 00-2-1.5"/><path d="M2 8.8a15 15 0 014.2-2.6"/><path d="M22 8.8A15 15 0 0010.7 5"/><path d="M2 2l20 20"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

/* ---------- Skema form ---------- */
// Jenis usaha: dua kelompok. Kelompok pertama dirinci (makanan / minuman / rokok-tembakau, boleh lebih dari satu),
// kelompok kedua dirinci barang atau jasa.
const KAT_PANGAN = "Makanan dan minuman, rokok dan tembakau";
const KAT_LAIN = "Bukan makanan dan minuman, rokok dan tembakau (barang/jasa)";
const PEKERJAAN = ["Petani / nelayan", "Pelaku usaha / wiraswasta", "PNS / TNI / Polri", "Karyawan swasta", "Guru / dosen", "Pelajar / mahasiswa", "Ibu rumah tangga", "Buruh", "Pensiunan", "Belum / tidak bekerja", "Lainnya"];
const S_IDENT = [
  { g: "Data usaha" },
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: longDate },
  { k: "nama_pelaku", l: "Nama pelaku usaha", t: "text", req: 1, h: "Dikodekan saat rilis; hanya untuk administrasi internal." },
  { k: "nama_usaha", l: "Nama usaha", t: "text", req: 1 },
  { g: "Jenis usaha" },
  { k: "jenis_usaha", l: "Kelompok usaha", t: "radio", o: [KAT_PANGAN, KAT_LAIN], req: 1, stack: 1 },
  { k: "jenis_dijual", l: "Yang dijual", t: "checks", o: ["Makanan", "Minuman", "Rokok dan tembakau"], req: 1, stack: 1, h: "Boleh pilih lebih dari satu.", showIf: { k: "jenis_usaha", v: KAT_PANGAN } },
  { k: "jenis_barang_jasa", l: "Barang atau jasa?", t: "radio", o: ["Barang", "Jasa"], req: 1, showIf: { k: "jenis_usaha", v: KAT_LAIN } },
  { k: "kegiatan_usaha", l: "Kegiatan usaha", t: "textarea", req: 1, h: "Jelaskan kegiatan usaha yang dilakukan." },
  { g: "Asal pemilik usaha" },
  { k: "asal_desa", l: "Desa/Kelurahan", t: "text", req: 1, half: 1 },
  { k: "asal_kabupaten", l: "Kabupaten/Kota", t: "text", req: 1, half: 1 },
  { g: "Kontak & domisili" },
  { k: "no_hp", l: "No. HP", t: "tel", req: 1, h: "Untuk verifikasi dan konfirmasi data." },
  { k: "asal_domisili", l: "Asal domisili", t: "text", req: 1, h: "Wilayah tempat tinggal saat ini." },
  { k: "lama_usaha", l: "Lama usaha (tahun)", t: "dec", min: 0, max: 100, req: 1, h: "Contoh: 2 atau 0,5 untuk enam bulan." }
];
const S_KAR = [
  { g: "Informasi umum" },
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: longDate },
  { k: "rencana_lama_usaha", l: "Rencana lama usaha di bazar (hari)", t: "int", min: 1, max: 60, req: 1 },
  { g: "Tenaga kerja" },
  { k: "tk_dibayar", l: "Pekerja dibayar (orang)", t: "int", min: 0, max: 500, req: 1, half: 1 },
  { k: "tk_tidak_dibayar", l: "Pekerja tidak dibayar (orang)", t: "int", min: 0, max: 500, req: 1, half: 1 },
  { g: "Pendapatan & omzet" },
  { k: "pendapatan_harian", l: "Pendapatan per hari (Rp)", t: "money", req: 1 },
  { k: "omzet_harian", l: "Omzet harian bazar UMKM (Rp/hari)", t: "money", req: 1 },
  { k: "jumlah_transaksi", l: "Jumlah transaksi per hari", t: "int", min: 0, max: 100000, req: 1 },
  { g: "Pengeluaran per hari (Rp)" },
  { sg: "a. Biaya tenaga kerja" },
  { k: "biaya_tenaga_kerja", l: "Upah pekerja yang dibayar", t: "money", req: 1 },
  { sg: "b. Biaya produksi" },
  { k: "biaya_produksi", l: "Bahan baku usaha", t: "money", req: 1 },
  { sg: "c. Biaya operasional" },
  { k: "op_sewa_lapak", l: "Sewa lapak", t: "money", half: 1 },
  { k: "op_internet", l: "Internet", t: "money", half: 1 },
  { k: "op_listrik", l: "Listrik", t: "money", half: 1 },
  { k: "op_parkir", l: "Parkir", t: "money", half: 1 },
  { k: "op_kebersihan", l: "Kebersihan", t: "money", half: 1 },
  { k: "op_total", l: "Total biaya operasional (Rp)", t: "readonly", calc: ["op_sewa_lapak", "op_internet", "op_listrik", "op_parkir", "op_kebersihan"] },
  { k: "pengeluaran_harian", l: "Total pengeluaran harian (a + b + c)", t: "readonly", calc: ["biaya_tenaga_kerja", "biaya_produksi", "op_total"] },
  { g: "Lainnya" },
  { k: "metode_pembayaran", l: "Metode pembayaran", t: "checks", o: ["Tunai (cash)", "Transfer / QRIS / bank"], req: 1, h: "Boleh pilih lebih dari satu." },
  { k: "metode_pengumpulan", l: "Metode pengumpulan data", t: "select", o: ["Wawancara langsung", "Pengisian mandiri"], def: "Wawancara langsung", req: 1 }
];
const S_PENG = [
  { g: "Data pengunjung" },
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: longDate },
  { k: "nama", l: "Nama lengkap", t: "text", req: 1 },
  { k: "jenis_kelamin", l: "Jenis kelamin", t: "radio", o: ["Laki-laki", "Perempuan"], req: 1 },
  { k: "umur", l: "Umur (tahun)", t: "int", min: 1, max: 120, req: 1 },
  { g: "Domisili" },
  { k: "dom_desa", l: "Desa", t: "text", req: 1, half: 1 },
  { k: "dom_kecamatan", l: "Kecamatan", t: "text", req: 1, half: 1 },
  { k: "dom_kabupaten", l: "Kabupaten / kota", t: "text", req: 1 },
  { k: "pekerjaan", l: "Pekerjaan", t: "select", o: PEKERJAAN, req: 1 },
  { g: "Kunjungan" },
  { k: "ukuran_rombongan", l: "Ukuran rombongan (orang)", t: "int", min: 1, max: 500, req: 1, half: 1 },
  { k: "frekuensi_kunjungan", l: "Frekuensi kunjungan (kali)", t: "int", min: 1, max: 365, req: 1, half: 1 },
  { k: "lama_jam", l: "Lama kunjungan (jam)", t: "int", min: 0, max: 24, req: 1, half: 1 },
  { k: "lama_menit", l: "Lama kunjungan (menit)", t: "int", min: 0, max: 59, req: 1, half: 1 },
  { g: "Pengeluaran selama di bazar (Rp)" },
  { k: "pg_makan_minum", l: "Makanan & minuman", t: "money", half: 1 },
  { k: "pg_belanja", l: "Belanja produk UMKM", t: "money", half: 1 },
  { k: "pg_transport", l: "Transportasi", t: "money", half: 1 },
  { k: "pg_parkir", l: "Parkir", t: "money", half: 1 },
  { k: "pg_lainnya", l: "Lainnya", t: "money", half: 1 },
  { k: "pg_total", l: "Total pengeluaran (Rp)", t: "readonly", calc: ["pg_makan_minum", "pg_belanja", "pg_transport", "pg_parkir", "pg_lainnya"] },
  { g: "Penilaian" },
  { k: "beli_produk_lokal", l: "Membeli produk UMKM lokal?", t: "radio", o: ["Ya", "Tidak"], req: 1 },
  { k: "nilai_produk_lokal", l: "Nilai pembelian produk lokal (Rp)", t: "money", req: 1, minv: 1, showIf: { k: "beli_produk_lokal", v: "Ya" } },
  { k: "kepuasan", l: "Kepuasan", t: "radio", o: ["Sangat puas", "Puas", "Kurang puas", "Tidak puas"], req: 1 },
  { k: "tujuan", l: "Tujuan berkunjung", t: "checks", o: ["Menonton acara / hiburan", "Belanja / bazar UMKM / pasar murah", "Jalan-jalan", "Lainnya"], req: 1, stack: 1, h: "Boleh pilih lebih dari satu." }
];

/* ---------- Form: render, baca, validasi ---------- */
function renderFields(schema) {
  let out = "", open = false, grp = false, n = 0;
  const flush = () => { if (open) { out += "</div>"; open = false; } };
  const closeGrp = () => { flush(); if (grp) { out += "</section>"; grp = false; } };
  const openGrp = t => { out += `<section class="grp" style="--gi:${n++}"><h3 class="sec"><span>${esc(t)}</span><span class="gc">${ic("check")}</span></h3>`; grp = true; };
  for (const f of schema) {
    if (f.g) { closeGrp(); openGrp(f.g); continue; }
    if (!grp) openGrp("Data");
    if (f.sg) { flush(); out += `<h4 class="sub">${esc(f.sg)}</h4>`; continue; }
    if (f.half && !open) { out += '<div class="row">'; open = true; }
    if (!f.half) flush();
    out += fieldHtml(f);
  }
  closeGrp();
  return out;
}
function fieldHtml(f) {
  const lab = esc(f.l) + (f.req ? ' <b class="rq" aria-hidden="true">*</b>' : "");
  const hint = f.h ? `<span class="h">${esc(f.h)}</span>` : "";
  const cond = f.showIf ? ` data-if-k="${esc(f.showIf.k)}" data-if-v="${esc(f.showIf.v)}" hidden` : "";
  const req = f.req ? ' aria-required="true"' : "";
  const dreq = f.req && f.t !== "readonly" ? ' data-req="1"' : "";
  const em = '<span class="em" role="alert"></span>';
  if (f.t === "radio" || f.t === "checks") {
    const type = f.t === "radio" ? "radio" : "checkbox";
    return `<div class="f" data-f="${f.k}"${dreq} role="${f.t === "radio" ? "radiogroup" : "group"}" aria-labelledby="lb_${f.k}"${req}${cond}><div class="t" id="lb_${f.k}">${lab}</div>${hint}<div class="opts${f.stack ? " stack" : ""}">${f.o.map(o => `<label><input type="${type}" name="${f.k}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join("")}</div>${em}</div>`;
  }
  const nm = `name="${f.k}"`;
  let ctl;
  switch (f.t) {
    case "readonly": ctl = `<input ${nm} readonly tabindex="-1" value="${esc(f.auto ? f.auto() : "")}">`; break;
    case "textarea": ctl = `<textarea ${nm} rows="3" maxlength="500"${req}></textarea>`; break;
    case "select": ctl = `<select ${nm}${req}><option value="">— pilih —</option>${f.o.map(o => `<option${o === f.def ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`; break;
    case "money": ctl = `<input ${nm} type="text" inputmode="numeric" autocomplete="off" placeholder="0" maxlength="18" data-kind="money"${req}>`; break;
    case "int": ctl = `<input ${nm} type="text" inputmode="numeric" autocomplete="off" maxlength="9" data-kind="int"${req}>`; break;
    case "dec": ctl = `<input ${nm} type="text" inputmode="decimal" autocomplete="off" maxlength="7" data-kind="dec"${req}>`; break;
    case "tel": ctl = `<input ${nm} type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="08xxxxxxxxxx"${req}>`; break;
    default: ctl = `<input ${nm} type="text" maxlength="120" autocomplete="off" autocapitalize="words"${req}>`;
  }
  return `<label class="f" data-f="${f.k}"${dreq}${cond}>${lab}${hint}${ctl}${em}</label>`;
}
function rawByKey(form, k) {
  const els = form.querySelectorAll('[name="' + k + '"]');
  if (!els.length) return "";
  const e0 = els[0], t = e0.type;
  if (t === "radio") { const c = form.querySelector('input[name="' + k + '"]:checked'); return c ? c.value : ""; }
  if (t === "checkbox") return $$('input[name="' + k + '"]:checked', form).map(i => i.value).join("; ");
  if (e0.dataset && e0.dataset.val !== undefined) return e0.dataset.val;     // total otomatis: nilai akhir, bukan yang sedang dianimasikan
  return String(e0.value).trim();
}
function check(f, raw) {
  if (f.t === "readonly") return null;
  if (raw === "") return f.req ? "wajib diisi" : null;
  switch (f.t) {
    case "int": case "dec": {
      const n = f.t === "int" ? (/^\d+$/.test(raw) ? Number(raw) : NaN) : parseDec(raw);
      if (isNaN(n)) return "isi dengan angka";
      if (f.min != null && n < f.min) return "minimal " + f.min;
      if (f.max != null && n > f.max) return "maksimal " + f.max;
      return null;
    }
    case "money": return f.minv != null && rp(raw) < f.minv ? "harus lebih dari 0" : null;
    case "tel": return /^\+?\d{9,15}$/.test(raw.replace(/[\s\-().]/g, "")) ? null : "nomor HP tidak valid";
    case "text": case "textarea": return raw.length < 2 ? "terlalu pendek" : null;
    default: return null;
  }
}
function convert(f, raw) {
  switch (f.t) {
    case "money": return rp(raw);
    case "int": return raw === "" ? "" : Number(raw);
    case "dec": return raw === "" ? "" : parseDec(raw);
    case "readonly": return f.calc ? rp(raw) : raw;
    case "tel": return raw.replace(/[\s\-().]/g, "");
    default: return raw;
  }
}
function collect(form, schema) {
  const raws = {};
  schema.forEach(f => { if (f.k) raws[f.k] = rawByKey(form, f.k); });
  const data = {}, errs = [];
  for (const f of schema) {
    if (!f.k) continue;
    if (f.showIf && raws[f.showIf.k] !== f.showIf.v) { data[f.k] = f.t === "money" ? 0 : ""; continue; }
    const msg = check(f, raws[f.k]);
    if (msg) errs.push({ k: f.k, l: f.l, msg });
    data[f.k] = convert(f, raws[f.k]);
  }
  return { data, errs };
}
// total otomatis dengan hitung-naik halus
function setCalc(el, n) {
  const prev = Number(el.dataset.val || 0);
  el.dataset.val = String(n);
  cancelAnimationFrame(el._raf);
  if (LITE || prev === n || !el.isConnected) { el.value = fmtRp(n); return; }
  const t0 = performance.now(), dur = 340;
  const tick = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.value = fmtRp(Math.round(prev + (n - prev) * e));
    if (k < 1) el._raf = requestAnimationFrame(tick);
  };
  el._raf = requestAnimationFrame(tick);
}
function isFilled(w) {
  const cb = w.querySelectorAll("input[type=radio],input[type=checkbox]");
  if (cb.length) return Array.prototype.some.call(cb, i => i.checked);
  const el = w.querySelector("input,select,textarea");
  return !!(el && String(el.value).trim() !== "");
}
function refresh(form, schema) {
  for (const f of schema) {
    if (!f.calc) continue;
    const el = form.elements[f.k];
    if (!el) continue;
    let t = 0;
    f.calc.forEach(k => { t += rp(rawByKey(form, k)); });
    setCalc(el, t);
  }
  $$("[data-if-k]", form).forEach(el => { el.hidden = rawByKey(form, el.getAttribute("data-if-k")) !== el.getAttribute("data-if-v"); });
  $$(".opts label", form).forEach(l => { const i = l.querySelector("input"); l.classList.toggle("on", !!(i && i.checked)); });
  // progres kolom wajib, per kartu dan keseluruhan
  let need = 0, have = 0;
  $$(".grp", form).forEach(g => {
    let n = 0, h = 0;
    $$("[data-req]", g).forEach(w => { if (w.hidden) return; n++; if (isFilled(w)) h++; });
    g.classList.toggle("complete", n > 0 && n === h);
    need += n; have += h;
  });
  const m = $("#meter");
  if (m) {
    const full = need === have;
    m.style.setProperty("--p", need ? (have / need).toFixed(3) : "1");
    m.classList.toggle("full", full);
    $("#mtxt").textContent = full ? "Semua kolom wajib terisi" : have + " dari " + need + " kolom wajib terisi";
    const sb = $("#sb"); if (sb && !sb.classList.contains("busy")) sb.classList.toggle("ready", full);
  }
}

/* ---------- Draf otomatis ---------- */
const DRAFT_TTL = 36 * 3600 * 1000;
const dKey = id => "gsmp_draft_" + id;
let activeForm = null;
function saveDraft(form, id) {
  const v = {};
  $$("[name]", form).forEach(el => {
    if (el.readOnly) return;
    if (el.type === "radio") { if (el.checked) v[el.name] = el.value; }
    else if (el.type === "checkbox") { if (el.checked) (v[el.name] = v[el.name] || []).push(el.value); }
    else v[el.name] = el.value;
  });
  ls.set(dKey(id), { t: Date.now(), v });
}
function loadDraft(form, id) {
  const d = ls.get(dKey(id), null);
  if (!d || !d.v || Date.now() - d.t > DRAFT_TTL) return false;
  let n = 0;
  Object.keys(d.v).forEach(name => {
    const els = $$('[name="' + name + '"]', form);
    if (!els.length || els[0].readOnly) return;
    const val = d.v[name];
    if (els[0].type === "radio") els.forEach(e => { e.checked = e.value === val; });
    else if (els[0].type === "checkbox") els.forEach(e => { e.checked = Array.isArray(val) && val.indexOf(e.value) >= 0; });
    else els[0].value = val;
    n++;
  });
  return n > 0;
}
const clearDraft = id => { if (id) ls.del(dKey(id)); };
function flushDraft() { if (activeForm && activeForm.touched && activeForm.id) saveDraft(activeForm.form, activeForm.id); }

function wire(form, schema, o) {
  const byKey = {}; schema.forEach(f => { if (f.k) byKey[f.k] = f; });
  let dt = null;
  const onInput = e => {
    const t = e.target, kind = t.dataset ? t.dataset.kind : "";
    if (kind === "money") { const d = t.value.replace(/\D/g, "").slice(0, 12); t.value = d ? fmtRp(Number(d)) : ""; }
    else if (kind === "int") t.value = t.value.replace(/\D/g, "");
    else if (kind === "dec") {
      let v = t.value.replace(/[^\d.,]/g, "");
      const i = v.search(/[.,]/);
      if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/[.,]/g, "");
      t.value = v;
    }
    const w = t.closest ? t.closest(".f") : null;
    if (w) w.classList.remove("bad");
    refresh(form, schema);
    if (o.draft && activeForm && activeForm.form === form) {
      activeForm.touched = true; clearTimeout(dt);
      // hanya simpan bila form ini masih aktif: setelah data tersimpan atau pindah layar, draf tidak boleh "hidup" lagi
      dt = setTimeout(() => { if (activeForm && activeForm.form === form && activeForm.id) saveDraft(form, activeForm.id); }, 450);
    }
  };
  form.addEventListener("input", onInput);
  form.addEventListener("change", onInput);
  // periksa format saat pindah kolom (kolom kosong baru ditandai saat Simpan)
  form.addEventListener("focusout", e => {
    const w = e.target.closest && e.target.closest("[data-f]");
    const f = w && byKey[w.dataset.f];
    if (!f || f.t === "radio" || f.t === "checks" || f.t === "readonly") return;
    const raw = rawByKey(form, f.k), msg = raw === "" ? null : check(f, raw);
    w.classList.toggle("bad", !!msg);
    const m = $(".em", w); if (m) m.textContent = msg || "";
  });
  // Enter di kolom isian pindah ke kolom berikutnya (tidak mengirim form yang belum lengkap)
  form.addEventListener("keydown", e => {
    const t = e.target;
    if (e.key !== "Enter" || t.tagName !== "INPUT" || t.type === "radio" || t.type === "checkbox") return;
    e.preventDefault();
    const items = $$("input:not([readonly]):not([type=radio]):not([type=checkbox]),select,textarea", form).filter(x => x.offsetParent !== null);
    const i = items.indexOf(t);
    if (i >= 0 && i < items.length - 1) items[i + 1].focus(); else t.blur();
  });
  refresh(form, schema);
}
function showErrors(form, errs) {
  $$(".f.bad", form).forEach(w => { w.classList.remove("bad"); });
  $$(".em", form).forEach(m => { m.textContent = ""; });
  void form.offsetWidth;
  errs.forEach(er => {
    const w = $('[data-f="' + er.k + '"]', form);
    if (!w) return;
    w.classList.add("bad");
    const m = $(".em", w);
    if (m) m.textContent = er.msg;
  });
  const first = errs[0];
  $("#fe").textContent = errs.length === 1 ? `Periksa isian: ${first.l} (${first.msg}).` : `Periksa ${errs.length} isian yang belum benar, mulai dari: ${first.l}.`;
  buzz(40);
  const w = $('[data-f="' + first.k + '"]', form);
  if (w) {
    w.scrollIntoView({ block: "center", behavior: LITE ? "auto" : "smooth" });
    const c = w.querySelector("input,select,textarea");
    if (c) setTimeout(() => { try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); } }, 300);
  }
}

/* ---------- Lokasi otomatis (dua tahap: GPS, lalu jaringan) ---------- */
let loc = null;
function geo(opts) {
  return new Promise(res => {
    try {
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
        () => res(null), opts);
    } catch (e) { res(null); }
  });
}
async function getLoc(fast) {
  if (!navigator.geolocation) return null;
  const a = await geo({ enableHighAccuracy: true, timeout: fast ? 3000 : 12000, maximumAge: 120000 });
  return a || geo({ enableHighAccuracy: false, timeout: fast ? 3000 : 8000, maximumAge: 600000 });
}
async function locHelp() {
  try { const p = await navigator.permissions.query({ name: "geolocation" }); if (p.state === "denied") return "Izin lokasi ditolak. Aktifkan lewat ikon gembok di kolom alamat browser."; } catch (e) { /* abaikan */ }
  return "Lokasi belum tersedia. Aktifkan GPS dan izinkan akses lokasi.";
}
const locBox = () => `<div class="loc wait" id="locBox">${ic("pin")}<span id="locTxt">Mengambil lokasi otomatis…</span><button type="button" id="locRetry" hidden>Coba lagi</button></div>`;
async function startLoc() {
  const txt = $("#locTxt"), box = $("#locBox"), btn = $("#locRetry");
  if (!txt) return;
  box.className = "loc wait"; txt.textContent = "Mengambil lokasi otomatis…"; btn.hidden = true;
  loc = await getLoc(false);
  if (!$("#locTxt")) return;
  if (loc) { box.className = "loc ok"; txt.textContent = `Lokasi tercatat (akurasi ±${loc.acc} m)`; btn.hidden = true; }
  else { box.className = "loc bad"; txt.textContent = await locHelp(); btn.hidden = false; btn.onclick = startLoc; }
}

/* ---------- Antrean & sinkronisasi ---------- */
const getQ = () => ls.get("gsmp_queue", []);
function setQ(q) { const ok = ls.set("gsmp_queue", q); updStatus(); return ok; }
const stripIdb = r => { const c = Object.assign({}, r); delete c.idb; return c; };
function markQ(id, patch) {
  let upd = null;
  setQ(getQ().map(r => { if (r.id !== id) return r; upd = Object.assign({}, r, patch); return upd; }));
  if (upd && upd.idb) G.put(stripIdb(upd)).catch(() => { });
}
function enqueue(type, email, data) {
  const date = today();
  data.tanggal = date;
  const rec = { id: uuid(), type, date, ts: nowLocal(), email: email || "", device: deviceId, ver: VER,
    lat: loc ? loc.lat : "", lng: loc ? loc.lng : "", acc: loc ? loc.acc : "", data };
  if (type === "pengunjung") rec.batas = !!C.BATAS_PENGUNJUNG_PER_HARI;
  const q = getQ(); q.push(rec);
  askPersist();
  if (!setQ(q)) toast("Penyimpanan perangkat penuh atau dinonaktifkan. Jangan tutup aplikasi sebelum data terkirim.");
  // salinan di IndexedDB agar service worker dapat mengirimnya (Background Sync) walau aplikasi ditutup
  G.put(stripIdb(rec)).then(() => markQ(rec.id, { idb: true })).catch(() => { });
  sync(); regSync();
  return rec;
}
function regSync() {
  try { if ("serviceWorker" in navigator) navigator.serviceWorker.ready.then(r => r.sync && r.sync.register("gsmp-outbox")).catch(() => { }); } catch (e) { /* tidak didukung */ }
}
// samakan antrean halaman dengan outbox: buang yang sudah dikirim service worker, salin yang belum ada
async function reconcile() {
  try {
    const items = await G.all(), byId = {};
    items.forEach(r => { byId[r.id] = r; });
    const gone = items.filter(r => r.done).map(r => r.id);
    const q = getQ(), keep = q.filter(r => gone.indexOf(r.id) < 0);
    if (keep.length !== q.length) setQ(keep);
    for (const id of gone) await G.del(id);
    for (const r of getQ()) if (!r.idb && !byId[r.id]) { await G.put(stripIdb(r)); markQ(r.id, { idb: true }); }
  } catch (e) { /* IndexedDB tidak tersedia: antrean halaman tetap berjalan sendiri */ }
  updStatus();
}
let syncing = false, retryT = null, failRounds = 0, syncFailed = false;
async function sync(manual) {
  if (!C.APPS_SCRIPT_URL) { if (manual) toast("URL Apps Script belum diatur."); return; }
  if (!navigator.onLine) { if (manual) toast("Perangkat sedang offline. Data akan terkirim saat tersambung."); return; }
  if (syncing) return;
  syncing = true; syncFailed = false; updStatus();
  let sent = 0, rejected = 0, dups = 0, failed = false;
  const tried = {};
  try {
    for (;;) {
      const rec = getQ().find(r => !tried[r.id] && (manual || !r.err));
      if (!rec) break;
      tried[rec.id] = 1;
      const first = !rec.sent;
      if (first) markQ(rec.id, { sent: true });
      const res = await G.post(rec), kind = G.classify(res);
      if (kind === "ok" || kind === "dup") {
        setQ(getQ().filter(x => x.id !== rec.id)); G.del(rec.id).catch(() => { });
        sent++; if (kind === "dup" && first) dups++;
      } else if (kind === "reject") {
        rejected++; markQ(rec.id, { err: (res && res.message) || "ditolak" });
      } else if (kind === "busy" || !res) { failed = true; break; }
      else {                                              // galat sementara di server: hitung, jangan diulang selamanya
        const f = (rec.fails || 0) + 1;
        if (f >= G.MAX_FAILS) { rejected++; markQ(rec.id, { err: "galat server", fails: f }); } else { markQ(rec.id, { fails: f }); failed = true; }
      }
    }
  } finally { syncing = false; syncFailed = failed; failRounds = failed ? failRounds + 1 : 0; updStatus(); armRetry(); }
  if (dups) toast("Data hari ini sudah pernah tercatat untuk akun atau perangkat ini, jadi tidak dicatat dua kali.");
  if (manual) {
    if (failed) toast("Belum bisa terhubung ke server. Coba lagi saat sinyal lebih baik.");
    else if (rejected) toast(`${sent} data terkirim, ${rejected} data ditolak server. Hubungi petugas BPS.`);
    else toast(sent ? `${sent} data berhasil terkirim.` : "Tidak ada data yang menunggu.");
  }
}
function armRetry() {
  if (retryT || !getQ().some(r => !r.err)) return;
  const delay = Math.min(300000, 20000 * Math.pow(2, Math.max(0, failRounds - 1)));
  retryT = setTimeout(() => { retryT = null; sync(); }, delay);
}
async function serverStatus(email) {
  if (!C.APPS_SCRIPT_URL || !navigator.onLine) return null;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(`${C.APPS_SCRIPT_URL}?action=status&email=${encodeURIComponent(email)}`, { signal: ctl.signal });
    return await r.json();
  } catch (e) { return null; } finally { clearTimeout(t); }
}

/* ---------- Status jaringan, banner, toast ---------- */
function syncState() {
  const n = getQ().length;
  if (!C.APPS_SCRIPT_URL) return { cls: "", html: "Data tersimpan di perangkat ini" };
  if (!n) return { cls: "ok", html: ic("check") + " Data sudah terkirim ke server" };
  if (!navigator.onLine) return { cls: "", html: ic("offline") + " Sedang offline. Data tersimpan di HP dan terkirim otomatis saat tersambung" };
  if (syncing) return { cls: "", html: '<span class="spin"></span> Mengirim ke server…' };
  return { cls: "", html: ic("warn") + " Menunggu sinyal. Dicoba lagi otomatis" };
}
let lastN = 0, okUntil = 0, nbT = null;
function updStatus() {
  const on = navigator.onLine, q = getQ(), n = q.length, rej = q.filter(r => r.err).length;
  document.body.classList.toggle("offline", !on);
  document.body.classList.toggle("pend", n > 0);
  document.body.dataset.sync = syncing ? "on" : "";
  $("#netTxt").textContent = syncing ? "Mengirim" : (on ? "Online" : "Offline");
  const b = $("#pendingBtn");
  b.hidden = n === 0;
  b.textContent = rej ? `${n} belum terkirim · ${rej} ditolak` : `${n} belum terkirim`;
  if (n > lastN) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
  if (lastN > 0 && n === 0 && on) { okUntil = Date.now() + 3300; clearTimeout(nbT); nbT = setTimeout(updStatus, 3400); }
  lastN = n;
  let st = "", msg = "", icon = "";
  if (!on) { st = "off"; icon = ic("offline"); msg = n ? `Mode offline · ${n} data tersimpan di HP dan terkirim otomatis saat tersambung.` : "Mode offline · Anda tetap bisa mengisi dan menyimpan. Data terkirim saat ada sinyal."; }
  else if (syncing && n) { st = "sync"; icon = '<span class="spin"></span>'; msg = `Mengirim ${n} data ke server…`; }
  else if (n && syncFailed) { st = "warn"; icon = ic("warn"); msg = `Belum terhubung ke server · ${n} data menunggu dan dicoba lagi otomatis.`; }
  else if (Date.now() < okUntil) { st = "ok"; icon = ic("check"); msg = "Semua data sudah terkirim ke server."; }
  const nb = $("#netbar");
  if (nb) {
    if (st) { nb.dataset.st = st; $("#nbTxt").textContent = msg; $("#nbIc").innerHTML = icon; nb.classList.add("show"); }
    else nb.classList.remove("show");
  }
  const sl = $("#syncNote");
  if (sl) { const s = syncState(); sl.className = "syncline " + s.cls; sl.innerHTML = s.html; }
}
let toastT = null;
function toast(msg) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.innerHTML = ic("warn") + "<span>" + esc(msg) + "</span>"; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 5200);
}
$("#pendingBtn").onclick = () => sync(true);
const updBtn = $("#updBtn");
if (updBtn) updBtn.onclick = () => location.reload();
addEventListener("online", () => { failRounds = 0; updStatus(); sync(); regSync(); });
addEventListener("offline", updStatus);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { flushDraft(); return; }
  updStatus(); sync();
  if (screen === "done" && renderDate !== today()) route();    // hari berganti saat aplikasi terbuka
});
addEventListener("pagehide", flushDraft);

/* ---------- Pelaku usaha: akun & status ---------- */
const mKey = e => "gsmp_m_" + e;
const getM = e => { const m = ls.get(mKey(e), null) || {}; return { identitas: !!m.identitas, kar: m.kar || {} }; };
const setM = (e, m) => ls.set(mKey(e), m);
const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isGmail = e => /^[^\s@]+@(gmail|googlemail)\.com$/i.test(e);
// Gmail tidak membedakan titik dan tanda "+"; samakan agar satu akun = satu ID.
function canonEmail(e) {
  e = String(e || "").trim().toLowerCase();
  const m = e.match(/^([^@\s]+)@(gmail\.com|googlemail\.com)$/);
  if (!m) return e;
  const local = m[1].split("+")[0].replace(/\./g, "");
  return local ? local + "@gmail.com" : e;
}
let emailSession = "";
async function mergeServer(em) {
  const s = await serverStatus(em);
  if (!s || !s.ok) return false;
  const m = getM(em);
  if (s.identitas) m.identitas = true;
  (s.tanggal_kar || []).forEach(t => { const d = normDate(t); if (d && m.kar[d] === undefined) m.kar[d] = 1; });
  setM(em, m);
  return true;
}

/* ---------- Tampilan umum ---------- */
let deferredInstall = null, screen = "", renderDate = today();
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; const b = $("#installBtn"); if (b) b.hidden = false; });
const brand = sub => sub ? `<div class="who"><span>${esc(sub)}</span><button type="button" class="lnk" data-act="logout">Ganti akun</button></div>` : "";
const back = () => `<button class="back" data-go="">${ic("go")} Beranda</button>`;
function setView(html) {
  activeForm = null;
  view.classList.remove("enter");
  view.innerHTML = html;
  let i = 0;
  Array.prototype.forEach.call(view.children, el => { el.style.setProperty("--i", i++); });
  void view.offsetWidth;
  view.classList.add("enter");
  document.body.dataset.screen = screen;
  renderDate = today();
  const h = $("h1", view);
  if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) { /* abaikan */ } }
}
const vLoading = msg => { screen = "loading"; setView(`<div class="loading" role="status"><img src="assets/logo-mark.png" alt=""><p>${esc(msg)}</p></div>`); };

function vHome() {
  screen = "home";
  setView(`
  <section class="hero">
    <img src="${LOGO}" alt="Logo BPS Kabupaten Bengkulu Tengah">
    <div class="org">BPS Kabupaten Bengkulu Tengah</div>
    <h1>Gebyar Semarak <em>Merah Putih</em></h1>
    <p>Survei dampak ekonomi Bazar UMKM dan Kuliner.</p>
    <div class="pills"><span class="pill">${ic("bolt")} Bisa offline</span><span class="pill">${ic("pin")} Lokasi otomatis</span><span class="pill">${ic("shield")} Sekali sehari</span></div>
  </section>
  <div class="roles">
    <button class="role" data-go="pelaku-usaha"><span class="tile">${ic("store")}</span><span><b>Pelaku usaha</b><small>Identitas dan karakteristik usaha</small></span><span class="go">${ic("go")}</span></button>
    <button class="role" data-go="pengunjung"><span class="tile">${ic("users")}</span><span><b>Pengunjung</b><small>Form pengunjung bazar</small></span><span class="go">${ic("go")}</span></button>
  </div>
  <button class="btn sec inst" id="installBtn" ${deferredInstall ? "" : "hidden"}>${ic("dl")} Pasang aplikasi di perangkat</button>
  <p class="note">Bisa dipakai tanpa sinyal. Data tersimpan di perangkat dan terkirim otomatis saat tersambung.</p>`);
  const ib = $("#installBtn");
  ib.onclick = async () => { if (deferredInstall) { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; ib.hidden = true; } };
  if (!deferredInstall && /iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone) {
    view.insertAdjacentHTML("beforeend", `<p class="note">iPhone: ketuk Bagikan, lalu Tambah ke Layar Utama.</p>`);
  }
}

/* ---------- Sheet konfirmasi ---------- */
function confirmSheet(cfg) {
  return new Promise(resolve => {
    const w = document.createElement("div");
    w.className = "sheet-wrap";
    const warns = (cfg.warns || []).map(t => `<div class="w">${ic("warn")}<span>${esc(t)}</span></div>`).join("");
    w.innerHTML = `<div class="sheet-bd"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shT"><h2 id="shT">${esc(cfg.title)}</h2><p class="s">${esc(cfg.sub || "")}</p><ul class="sum">${cfg.rows.map(r => `<li><span>${esc(r[0])}</span><b>${esc(r[1])}</b></li>`).join("")}</ul>${warns ? `<div class="warns">${warns}</div>` : ""}<div class="acts"><button type="button" class="btn sec" id="sheetNo">Periksa lagi</button><button type="button" class="btn" id="sheetOk">${esc(cfg.ok || "Ya, simpan")}</button></div></div>`;
    document.body.appendChild(w);
    const prev = document.activeElement;
    let finished = false;
    const onKey = e => { if (e.key === "Escape") close(false); };
    const close = v => {
      if (finished) return;
      finished = true; document.removeEventListener("keydown", onKey);
      w.classList.add("out");
      setTimeout(() => { w.remove(); if (prev && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (e) { /* abaikan */ } } resolve(v); }, LITE ? 0 : 240);
    };
    document.addEventListener("keydown", onKey);
    $("#sheetNo", w).onclick = () => close(false);
    $(".sheet-bd", w).onclick = () => close(false);
    $("#sheetOk", w).onclick = () => close(true);
    setTimeout(() => { try { $("#sheetOk", w).focus({ preventScroll: true }); } catch (e) { /* abaikan */ } }, 80);
  });
}

/* ---------- Form: kerangka bersama ---------- */
function formShell(title, sub, schema, onSubmit, o = {}) {
  screen = "form";
  const steps = o.step ? `<div class="steps">${[1, 2].map(n => `<i class="${n <= o.step ? "on" : ""}"></i>`).join("")}</div><p class="stepl">Langkah ${o.step} dari 2</p>` : "";
  setView(`${back()}${o.who ? brand(o.who) : ""}
  <div class="ph"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${steps}${o.pre || ""}${locBox()}<div id="draftSlot"></div>
  <form id="ff" novalidate autocomplete="off">${renderFields(schema)}<div class="err" id="fe" role="alert"></div></form>
  <p class="hint">Kolom bertanda * wajib diisi.</p>
  <div class="bar"><div class="bar-in"><div class="meter" id="meter"><span id="mtxt"></span><i class="trk"><b></b></i></div><button class="btn" id="sb" form="ff">${esc(o.btn || "Simpan")}</button></div></div>`);
  const form = $("#ff"), btn = $("#sb");
  activeForm = { form, id: o.draft, touched: false };
  if (o.draft && loadDraft(form, o.draft)) {
    $("#draftSlot").innerHTML = '<div class="draftbar"><span>Draf terakhir dipulihkan.</span><button type="button" id="draftReset">Mulai dari awal</button></div>';
    $("#draftReset").onclick = () => { clearDraft(o.draft); if (o.again) o.again(); };
  }
  wire(form, schema, o);
  startLoc();
  let busy = false;
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    const { data, errs } = collect(form, schema);
    const all = errs.length ? errs : (o.check ? o.check(data) : []);
    if (all.length) { showErrors(form, all); return; }
    if (o.confirm && !(await confirmSheet(o.confirm(data)))) return;
    busy = true; btn.disabled = true; btn.classList.remove("ready"); btn.classList.add("busy"); btn.textContent = o.busy || "Menyimpan…";
    try {
      if (!loc) loc = await getLoc(true);
      const ok = onSubmit(data);
      if (ok === false) throw new Error("gagal");
      clearDraft(o.draft);
    } catch (err) {
      busy = false; btn.disabled = false; btn.classList.remove("busy"); btn.textContent = o.btn || "Simpan";
      refresh(form, schema);
      toast("Data belum tersimpan. Coba tekan Simpan lagi.");
    }
  };
}

/* ---------- Pelaku usaha ---------- */
function vLogin() {
  screen = "login";
  setView(`${back()}
  <div class="ph"><h1>Masuk pelaku usaha</h1><p>Gunakan akun Gmail Anda. Email dipakai sebagai ID unik pelaku usaha. Cukup masuk satu kali di perangkat ini.</p></div>
  <div class="grp"><div id="gbtn" style="margin-bottom:12px"></div>
    <form id="lf" novalidate><label class="f">Gmail<input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" placeholder="nama@gmail.com" value="${esc(ls.get("gsmp_email", ""))}"></label>
    <div class="err" id="le" role="alert"></div><button class="btn" style="margin-bottom:12px">Lanjut</button></form></div>`);
  $("#lf").onsubmit = async e => {
    e.preventDefault();
    const em = e.target.email.value.trim();
    if (!isGmail(em) || canonEmail(em).length < 11) { $("#le").textContent = "Masukkan alamat Gmail yang valid (diakhiri @gmail.com)."; buzz(40); return; }
    await loginAs(em);
  };
  initGoogle();
}
async function loginAs(em) {
  emailSession = canonEmail(em);
  ls.set("gsmp_email", emailSession);
  const t = ++routeToken;
  vLoading("Memeriksa data pelaku usaha…");
  await mergeServer(emailSession);
  if (t !== routeToken) return;
  vMerchant();
}
function initGoogle() {
  if (!C.GOOGLE_CLIENT_ID || !navigator.onLine) return;
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = () => {
    google.accounts.id.initialize({ client_id: C.GOOGLE_CLIENT_ID, callback: r => {
      try {
        const pl = JSON.parse(atob(r.credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
        if (pl.email) loginAs(pl.email);
      } catch (e) { /* abaikan */ }
    } });
    google.accounts.id.renderButton($("#gbtn"), { theme: "outline", size: "large", text: "signin_with", locale: "id" });
  };
  document.head.appendChild(s);
}
// Masuk otomatis: email terakhir diingat, jadi besok pelaku usaha langsung ke form harian.
async function enterMerchant(token) {
  if (!emailSession) { const saved = ls.get("gsmp_email", ""); if (isEmail(saved)) emailSession = saved; }
  if (!emailSession) return vLogin();
  const em = emailSession;
  if (!getM(em).identitas && C.APPS_SCRIPT_URL && navigator.onLine) {
    vLoading("Memeriksa data pelaku usaha…");
    await mergeServer(em);
    if (token !== routeToken) return;
    return vMerchant();
  }
  vMerchant();
  // cek di latar belakang: sudah mengisi hari ini dari perangkat lain?
  mergeServer(em).then(ok => {
    if (ok && token === routeToken && screen === "form" && getM(em).kar[today()] !== undefined) vMerchant();
  });
}
function vMerchant() {
  if (!emailSession) return vLogin();
  const m = getM(emailSession);
  if (!m.identitas) return vIdentitas();
  if (m.kar[today()] !== undefined) return vDone("pelaku", true);
  return vKarakteristik();
}
function vIdentitas() {
  formShell("Identitas usaha", "Diisi satu kali saja, pada hari pertama.", S_IDENT, data => {
    // satu kolom rincian: makanan/minuman/rokok atau barang/jasa
    data.jenis_usaha_rinci = data.jenis_dijual || data.jenis_barang_jasa || "";
    delete data.jenis_dijual; delete data.jenis_barang_jasa;
    const rec = enqueue("identitas", emailSession, data);
    if (!rec) return false;
    const m = getM(emailSession); m.identitas = true; setM(emailSession, m);
    vKarakteristik(true);
  }, { step: 1, who: emailSession, btn: "Lanjut", busy: "Memproses…", draft: "ident:" + emailSession, again: vIdentitas });
}
function vKarakteristik(first) {
  formShell("Karakteristik usaha", (first ? "Identitas tersimpan. " : "") + "Diisi satu kali setiap hari.", S_KAR, data => {
    const rec = enqueue("karakteristik", emailSession, data);
    if (!rec) return false;
    const m = getM(emailSession); m.kar[rec.date] = 1; setM(emailSession, m);
    vDone("pelaku");
  }, Object.assign({
    who: emailSession, draft: "kar:" + emailSession + ":" + today(), again: () => vKarakteristik(first),
    confirm: d => {
      const rupiah = n => "Rp " + fmtRp(n), warns = [];
      if (d.pendapatan_harian > d.omzet_harian) warns.push("Pendapatan lebih besar dari omzet. Pastikan angkanya sudah benar.");
      if (d.pengeluaran_harian > d.omzet_harian) warns.push("Pengeluaran lebih besar dari omzet hari ini.");
      if (d.omzet_harian > 100000000) warns.push("Omzet di atas Rp 100 juta per hari. Periksa jumlah nolnya.");
      if (d.omzet_harian === 0 && d.jumlah_transaksi > 0) warns.push("Omzet Rp 0 tetapi ada transaksi.");
      if (d.omzet_harian > 0 && d.jumlah_transaksi === 0) warns.push("Ada omzet tetapi jumlah transaksi 0.");
      return { title: "Simpan data hari ini?", sub: "Setelah disimpan, isian tidak dapat diubah dari aplikasi.", ok: "Ya, simpan", warns,
        rows: [["Omzet harian", rupiah(d.omzet_harian)], ["Pendapatan", rupiah(d.pendapatan_harian)], ["Jumlah transaksi", d.jumlah_transaksi + " transaksi"],
          ["Pekerja", d.tk_dibayar + " dibayar, " + d.tk_tidak_dibayar + " tidak dibayar"], ["Total pengeluaran", rupiah(d.pengeluaran_harian)]] };
    }
  }, first ? { step: 2 } : {}));
}

/* ---------- Pengunjung ---------- */
function appUrl() {
  const base = C.PUBLIC_URL || (location.origin + location.pathname.replace(/index\.html$/, ""));
  return base + (base.includes("?") ? "&" : "?") + "role=pengunjung";
}
function qrSvg(text) {
  try { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
  catch (e) { return ""; }
}
function qrPanel() {
  const url = appUrl(), svg = qrSvg(url);
  const share = navigator.share ? `<button type="button" class="mini" data-act="share">Bagikan</button>` : "";
  return `<div class="qrp" id="qrp">${svg ? `<div class="q" id="qrq" title="Ketuk untuk memperbesar">${svg}</div>` : ""}<div><b>QR Code form pengunjung</b><p>Pindai dengan kamera HP untuk membuka form ini.</p><small>${esc(url)}</small><div class="qa"><button type="button" class="mini" data-act="copy">Salin tautan</button>${share}</div></div></div>`;
}
function bindQr() { const q = $("#qrq"); if (q) q.onclick = () => $("#qrp").classList.toggle("big"); }
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    try { const a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); const ok = document.execCommand("copy"); a.remove(); return ok; } catch (e2) { return false; }
  }
}
function vPengunjung() {
  const limited = C.BATAS_PENGUNJUNG_PER_HARI && ls.get("gsmp_vis", {})[today()];
  if (limited) {
    screen = "done";
    setView(`${back()}<div class="ph"><h1>Form pengunjung</h1></div>${qrPanel()}${doneHtml("pengunjung", true)}`);
    bindQr(); updStatus(); return;
  }
  formShell("Form pengunjung", C.BATAS_PENGUNJUNG_PER_HARI ? "Diisi satu kali per hari." : "Isi sesuai jawaban pengunjung.", S_PENG, data => {
    const rec = enqueue("pengunjung", "", data);
    if (!rec) return false;
    const v = ls.get("gsmp_vis", {}); v[rec.date] = 1; ls.set("gsmp_vis", v);
    vDone("pengunjung");
  }, { pre: qrPanel(), draft: "peng:" + today(), again: vPengunjung,
    check: d => ((Number(d.lama_jam) || 0) * 60 + (Number(d.lama_menit) || 0)) > 0 ? [] : [{ k: "lama_menit", l: "Lama kunjungan", msg: "tidak boleh 0 jam 0 menit" }] });
  bindQr();
}
function confettiHtml() {
  if (LITE) return "";
  const cols = ["#c8102e", "#f58220", "#0a5ca8", "#15803d", "#ff5c6c", "#fbbf24"];
  let s = "";
  for (let i = 0; i < 24; i++) s += `<i style="--x:${Math.round(Math.random() * 100)}%;--c:${cols[i % 6]};--d:${(Math.random() * 0.5).toFixed(2)}s;--dx:${Math.round(Math.random() * 160 - 80)}px;--r:${Math.round(Math.random() * 540 - 270)}deg"></i>`;
  return `<div class="confetti" aria-hidden="true">${s}</div>`;
}
function doneHtml(role, already) {
  const again = role === "pengunjung" && !C.BATAS_PENGUNJUNG_PER_HARI && !already;
  const s = syncState();
  return `<div class="done">${already ? "" : confettiHtml()}<div class="ring${already ? " lock" : ""}"><div class="disc"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div></div>
  <h2>${already ? "Sudah mengisi hari ini" : "Terima kasih"}</h2>
  <p>${already ? "Form hanya dapat diisi sekali dalam sehari. " : "Data Anda tersimpan. "}${role === "pelaku" ? "Silakan kembali besok untuk mengisi karakteristik usaha harian." : (already ? "" : "Selamat menikmati Gebyar Semarak Merah Putih.")}</p>
  <div class="syncline ${s.cls}" id="syncNote">${s.html}</div>
  ${again ? '<button class="btn" data-go="pengunjung">Isi untuk pengunjung berikutnya</button>' : ""}
  <button class="btn sec" data-go="">Kembali ke beranda</button></div>`;
}
function vDone(role, already) {
  screen = "done";
  setView(`${role === "pelaku" ? brand(emailSession) : ""}${doneHtml(role, already)}`);
  if (!already) { buzz(30); updStatus(); }
}

/* ---------- Router ---------- */
let routeToken = 0;
function route() {
  let raw = (location.hash || "").replace(/^#\/?/, "");
  if (raw === "pedagang") { raw = "pelaku-usaha"; history.replaceState(null, "", "#pelaku-usaha"); } // tautan lama
  const h = raw === "pelaku-usaha" || raw === "pengunjung" ? raw : "";
  document.body.dataset.view = h || "home";
  const token = ++routeToken;
  window.scrollTo(0, 0);
  if (h === "pelaku-usaha") return enterMerchant(token);
  if (h === "pengunjung") return vPengunjung();
  vHome();
}
document.addEventListener("click", async e => {
  if (e.target.closest("[data-act=logout]")) {
    emailSession = ""; ls.set("gsmp_email", ""); routeToken++;
    vLogin(); return;
  }
  if (e.target.closest("[data-act=copy]")) { toast(await copyText(appUrl()) ? "Tautan form pengunjung disalin." : "Tidak bisa menyalin. Salin tautan secara manual."); return; }
  if (e.target.closest("[data-act=share]")) { try { await navigator.share({ title: "Gebyar Semarak Merah Putih", text: "Isi form pengunjung bazar", url: appUrl() }); } catch (err) { /* dibatalkan */ } return; }
  const b = e.target.closest("[data-go]");
  if (!b) return;
  const g = b.dataset.go, cur = (location.hash || "").replace(/^#/, "");
  if (cur === g) route(); else location.hash = g;
});
// riak sentuh pada tombol
document.addEventListener("pointerdown", e => {
  if (LITE) return;
  const el = e.target.closest && e.target.closest(".btn,.role");
  if (!el || el.disabled) return;
  const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height), sp = document.createElement("span");
  sp.className = "ripple";
  sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  el.appendChild(sp);
  setTimeout(() => sp.remove(), 700);
});
addEventListener("hashchange", route);
if (new URLSearchParams(location.search).get("role") === "pengunjung") history.replaceState(null, "", location.pathname + "#pengunjung");

/* ---------- Mulai ---------- */
function setHH() { const t = $("#top"); if (t) document.documentElement.style.setProperty("--hh", t.offsetHeight + "px"); }
addEventListener("resize", setHH); addEventListener("load", setHH); setHH();
if (window.ResizeObserver && $("#top")) new ResizeObserver(setHH).observe($("#top"));   // tinggi header berubah saat tombol "belum terkirim" muncul
updStatus(); route(); sync(); armRetry(); reconcile(); if (getQ().length) regSync();

/* ---------- Service worker & pembaruan ---------- */
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController && updBtn) updBtn.hidden = false; });
  navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.type === "outbox") reconcile(); });
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
}
}
})();
