(() => {
"use strict";
const C = window.APP_CONFIG || {};
const VER = "1.2";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.prototype.slice.call(r.querySelectorAll(s));
const view = $("#view");
const p2 = n => String(n).padStart(2, "0");
const dstr = d => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
const today = () => dstr(new Date());
const nowLocal = () => { const d = new Date(); return dstr(d) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()); };
const uuid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : "id-" + Date.now().toString(36) + "-" + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ESC[c]);
const rp = v => Number(String(v == null ? "" : v).replace(/\D/g, "")) || 0;
const fmtRp = n => Number(n).toLocaleString("id-ID");
const parseDec = v => { const s = String(v).trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
function normDate(s) {
  s = String(s == null ? "" : s).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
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
  }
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
  dl: '<path d="M12 4v11"/><path d="M7.5 11L12 15.5 16.5 11"/><path d="M5 20h14"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

/* ---------- Skema form ---------- */
// Jenis usaha: dua kelompok. Kelompok pertama dirinci (makanan / minuman / rokok-tembakau, boleh lebih dari satu),
// kelompok kedua dirinci barang atau jasa.
const KAT_PANGAN = "Makanan dan minuman, rokok dan tembakau";
const KAT_LAIN = "Bukan makanan dan minuman, rokok dan tembakau (barang/jasa)";
const PEKERJAAN = ["Petani / nelayan", "Pedagang / wiraswasta", "PNS / TNI / Polri", "Karyawan swasta", "Guru / dosen", "Pelajar / mahasiswa", "Ibu rumah tangga", "Buruh", "Pensiunan", "Belum / tidak bekerja", "Lainnya"];
const S_IDENT = [
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: today },
  { k: "nama_pelaku", l: "Nama pelaku usaha", t: "text", req: 1, h: "Dikodekan saat rilis; hanya untuk administrasi internal." },
  { k: "nama_usaha", l: "Nama usaha", t: "text", req: 1 },
  { g: "Jenis usaha" },
  { k: "jenis_usaha", l: "Kelompok usaha", t: "radio", o: [KAT_PANGAN, KAT_LAIN], req: 1, stack: 1 },
  { k: "jenis_dijual", l: "Yang dijual", t: "checks", o: ["Makanan", "Minuman", "Rokok dan tembakau"], req: 1, stack: 1, h: "Boleh pilih lebih dari satu.", showIf: { k: "jenis_usaha", v: KAT_PANGAN } },
  { k: "jenis_barang_jasa", l: "Barang atau jasa?", t: "radio", o: ["Barang", "Jasa"], req: 1, showIf: { k: "jenis_usaha", v: KAT_LAIN } },
  { k: "kegiatan_usaha", l: "Kegiatan usaha", t: "textarea", req: 1, h: "Jelaskan kegiatan usaha yang dilakukan." },
  { g: "Asal pemilik usaha" },
  { k: "asal_desa", l: "Desa", t: "text", req: 1, half: 1 },
  { k: "asal_kecamatan", l: "Kecamatan", t: "text", req: 1, half: 1 },
  { k: "asal_kabupaten", l: "Kabupaten", t: "text", req: 1, half: 1 },
  { k: "asal_provinsi", l: "Provinsi", t: "text", req: 1, half: 1 },
  { g: "Kontak & domisili" },
  { k: "no_hp", l: "No. HP", t: "tel", req: 1, h: "Untuk verifikasi dan konfirmasi data." },
  { k: "asal_domisili", l: "Asal domisili", t: "text", req: 1, h: "Wilayah tempat tinggal saat ini." },
  { k: "lama_usaha", l: "Lama usaha (tahun)", t: "dec", min: 0, max: 100, req: 1, h: "Contoh: 2 atau 0,5 untuk enam bulan." }
];
const OP = ["op_sewa_lahan", "op_internet", "op_listrik", "op_parkir", "op_kebersihan"];
const BU = ["bu_bahan_baku", "bu_sewa", "bu_transportasi", "bu_upah", "bu_operasional"];
const S_KAR = [
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: today },
  { k: "rencana_lama_usaha", l: "Rencana lama usaha di bazar (hari)", t: "int", min: 1, max: 60, req: 1 },
  { g: "Tenaga kerja" },
  { k: "tk_reguler", l: "Pekerja reguler (orang)", t: "int", min: 0, max: 500, req: 1, half: 1 },
  { k: "tk_tambahan", l: "Pekerja tambahan (orang)", t: "int", min: 0, max: 500, req: 1, half: 1 },
  { g: "Pendapatan & omzet" },
  { k: "pendapatan_harian", l: "Pendapatan per hari (Rp)", t: "money", req: 1 },
  { k: "omzet_harian", l: "Omzet harian bazar UMKM (Rp/hari)", t: "money", req: 1 },
  { k: "omzet_total_bazar", l: "Total omzet bazar (akumulasi, Rp)", t: "readonly", calc: { base: "prevOmzet", sum: ["omzet_harian"] } },
  { k: "jumlah_transaksi", l: "Jumlah transaksi per hari", t: "int", min: 0, max: 100000, req: 1 },
  { g: "Pengeluaran" },
  { k: "pengeluaran_harian", l: "Total pengeluaran harian (Rp)", t: "money", req: 1 },
  { g: "Biaya operasional (Rp)" },
  { k: "op_sewa_lahan", l: "Sewa lahan", t: "money", half: 1 },
  { k: "op_internet", l: "Internet", t: "money", half: 1 },
  { k: "op_listrik", l: "Listrik", t: "money", half: 1 },
  { k: "op_parkir", l: "Parkir", t: "money", half: 1 },
  { k: "op_kebersihan", l: "Kebersihan", t: "money", half: 1 },
  { k: "op_total", l: "Total biaya operasional (Rp)", t: "readonly", calc: { sum: OP } },
  { g: "Biaya usaha (Rp)" },
  { k: "bu_bahan_baku", l: "Bahan baku", t: "money", half: 1 },
  { k: "bu_sewa", l: "Sewa", t: "money", half: 1 },
  { k: "bu_transportasi", l: "Transportasi", t: "money", half: 1 },
  { k: "bu_upah", l: "Upah", t: "money", half: 1 },
  { k: "bu_operasional", l: "Operasional lainnya", t: "money", half: 1 },
  { k: "bu_total", l: "Total biaya usaha (Rp)", t: "readonly", calc: { sum: BU } },
  { g: "Lainnya" },
  { k: "metode_pembayaran", l: "Metode pembayaran", t: "checks", o: ["Tunai (cash)", "Transfer / QRIS / bank"], req: 1, h: "Boleh pilih lebih dari satu." },
  { k: "metode_pengumpulan", l: "Metode pengumpulan data", t: "select", o: ["Wawancara langsung", "Pengisian mandiri"], def: "Wawancara langsung", req: 1 }
];
const S_PENG = [
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: today },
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
  { k: "pg_total", l: "Total pengeluaran (Rp)", t: "readonly", calc: { sum: ["pg_makan_minum", "pg_belanja", "pg_transport", "pg_parkir", "pg_lainnya"] } },
  { g: "Penilaian" },
  { k: "beli_produk_lokal", l: "Membeli produk UMKM lokal?", t: "radio", o: ["Ya", "Tidak"], req: 1 },
  { k: "nilai_produk_lokal", l: "Nilai pembelian produk lokal (Rp)", t: "money", req: 1, minv: 1, showIf: { k: "beli_produk_lokal", v: "Ya" } },
  { k: "kepuasan", l: "Kepuasan", t: "radio", o: ["Sangat puas", "Puas", "Kurang puas", "Tidak puas"], req: 1 },
  { k: "tujuan", l: "Tujuan berkunjung", t: "checks", o: ["Menonton acara / hiburan", "Belanja / bazar UMKM / pasar murah", "Jalan-jalan", "Lainnya"], req: 1, stack: 1, h: "Boleh pilih lebih dari satu." }
];

/* ---------- Form: render, baca, validasi ---------- */
function renderFields(schema) {
  let out = "", open = false;
  const flush = () => { if (open) { out += "</div>"; open = false; } };
  for (const f of schema) {
    if (f.g) { flush(); out += `<h3 class="sec">${esc(f.g)}</h3>`; continue; }
    if (f.half && !open) { out += '<div class="row">'; open = true; }
    if (!f.half) flush();
    out += fieldHtml(f);
  }
  flush();
  return out;
}
function fieldHtml(f) {
  const lab = esc(f.l) + (f.req ? ' <b class="rq" aria-hidden="true">*</b>' : "");
  const hint = f.h ? `<span class="h">${esc(f.h)}</span>` : "";
  const cond = f.showIf ? ` data-if-k="${esc(f.showIf.k)}" data-if-v="${esc(f.showIf.v)}" hidden` : "";
  const req = f.req ? ' aria-required="true"' : "";
  const em = '<span class="em" role="alert"></span>';
  if (f.t === "radio" || f.t === "checks") {
    const type = f.t === "radio" ? "radio" : "checkbox";
    return `<div class="f" data-f="${f.k}" role="${f.t === "radio" ? "radiogroup" : "group"}" aria-labelledby="lb_${f.k}"${req}${cond}><div class="t" id="lb_${f.k}">${lab}</div>${hint}<div class="opts${f.stack ? " stack" : ""}">${f.o.map(o => `<label><input type="${type}" name="${f.k}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join("")}</div>${em}</div>`;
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
  return `<label class="f" data-f="${f.k}"${cond}>${lab}${hint}${ctl}${em}</label>`;
}
function rawByKey(form, k) {
  const els = form.querySelectorAll('[name="' + k + '"]');
  if (!els.length) return "";
  const t = els[0].type;
  if (t === "radio") { const c = form.querySelector('input[name="' + k + '"]:checked'); return c ? c.value : ""; }
  if (t === "checkbox") return $$('input[name="' + k + '"]:checked', form).map(i => i.value).join("; ");
  return String(els[0].value).trim();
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
  schema.forEach(f => { if (!f.g) raws[f.k] = rawByKey(form, f.k); });
  const data = {}, errs = [];
  for (const f of schema) {
    if (f.g) continue;
    if (f.showIf && raws[f.showIf.k] !== f.showIf.v) { data[f.k] = f.t === "money" ? 0 : ""; continue; }
    const msg = check(f, raws[f.k]);
    if (msg) errs.push({ k: f.k, l: f.l, msg });
    data[f.k] = convert(f, raws[f.k]);
  }
  return { data, errs };
}
function refresh(form, schema, extra) {
  for (const f of schema) {
    if (!f.calc) continue;
    const el = form.elements[f.k];
    if (!el) continue;
    let t = f.calc.base ? (extra[f.calc.base] || 0) : 0;
    f.calc.sum.forEach(k => { t += rp(rawByKey(form, k)); });
    el.value = fmtRp(t);
  }
  $$("[data-if-k]", form).forEach(el => { el.hidden = rawByKey(form, el.getAttribute("data-if-k")) !== el.getAttribute("data-if-v"); });
  $$(".opts label", form).forEach(l => { const i = l.querySelector("input"); l.classList.toggle("on", !!(i && i.checked)); });
}
function wire(form, schema, extra) {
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
    refresh(form, schema, extra);
  };
  form.addEventListener("input", onInput);
  form.addEventListener("change", onInput);
  // Enter di kolom isian pindah ke kolom berikutnya (tidak mengirim form yang belum lengkap)
  form.addEventListener("keydown", e => {
    const t = e.target;
    if (e.key !== "Enter" || t.tagName !== "INPUT" || t.type === "radio" || t.type === "checkbox") return;
    e.preventDefault();
    const items = $$("input:not([readonly]):not([type=radio]):not([type=checkbox]),select,textarea", form).filter(x => x.offsetParent !== null);
    const i = items.indexOf(e.target);
    if (i >= 0 && i < items.length - 1) items[i + 1].focus(); else e.target.blur();
  });
  refresh(form, schema, extra);
}
function showErrors(form, errs) {
  $$(".f.bad", form).forEach(w => { w.classList.remove("bad"); });
  $$(".em", form).forEach(m => { m.textContent = ""; });
  errs.forEach(er => {
    const w = $('[data-f="' + er.k + '"]', form);
    if (!w) return;
    w.classList.add("bad");
    const m = $(".em", w);
    if (m) m.textContent = er.msg;
  });
  const first = errs[0];
  $("#fe").textContent = errs.length === 1 ? `Periksa isian: ${first.l} (${first.msg}).` : `Periksa ${errs.length} isian yang belum benar, mulai dari: ${first.l}.`;
  const w = $('[data-f="' + first.k + '"]', form);
  if (w) {
    w.scrollIntoView({ block: "center", behavior: "smooth" });
    const c = w.querySelector("input,select,textarea");
    if (c) setTimeout(() => { try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); } }, 300);
  }
}

/* ---------- Lokasi otomatis ---------- */
let loc = null;
function getLoc(timeout = 15000) {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      p => res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
      () => res(null), { enableHighAccuracy: true, timeout, maximumAge: 60000 });
  });
}
const locBox = () => `<div class="loc" id="locBox">${ic("pin")}<span id="locTxt">Mengambil lokasi otomatis…</span><button type="button" id="locRetry" hidden>Coba lagi</button></div>`;
async function startLoc() {
  const txt = $("#locTxt"), box = $("#locBox"), btn = $("#locRetry");
  if (!txt) return;
  box.className = "loc"; txt.textContent = "Mengambil lokasi otomatis…"; btn.hidden = true;
  loc = await getLoc();
  if (!$("#locTxt")) return;
  if (loc) { box.className = "loc ok"; txt.textContent = `Lokasi tercatat (akurasi ±${loc.acc} m)`; btn.hidden = true; }
  else { box.className = "loc bad"; txt.textContent = "Lokasi belum tersedia. Aktifkan GPS dan izinkan akses lokasi."; btn.hidden = false; btn.onclick = startLoc; }
}

/* ---------- Antrean & sinkronisasi ---------- */
const getQ = () => ls.get("gsmp_queue", []);
function setQ(q) { const ok = ls.set("gsmp_queue", q); updStatus(); return ok; }
function enqueue(type, email, data) {
  const date = today();
  data.tanggal = date;
  const rec = { id: uuid(), type, date, ts: nowLocal(), email: email || "", device: deviceId, ver: VER,
    lat: loc ? loc.lat : "", lng: loc ? loc.lng : "", acc: loc ? loc.acc : "", data };
  if (type === "pengunjung") rec.batas = !!C.BATAS_PENGUNJUNG_PER_HARI;
  const q = getQ(); q.push(rec);
  askPersist();
  if (!setQ(q)) toast("Penyimpanan perangkat penuh atau dinonaktifkan. Jangan tutup aplikasi sebelum data terkirim.");
  sync();
  return rec;
}
let syncing = false, retryT = null;
async function postRec(rec) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(C.APPS_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(rec), signal: ctl.signal });
    return await r.json();
  } catch (e) { return null; } finally { clearTimeout(t); }
}
async function sync(manual) {
  if (!C.APPS_SCRIPT_URL) { if (manual) toast("URL Apps Script belum diatur."); return; }
  if (!navigator.onLine) { if (manual) toast("Perangkat sedang offline. Data akan terkirim saat tersambung."); return; }
  if (syncing) return;
  syncing = true;
  let sent = 0, rejected = 0, failed = false;
  const tried = {};
  try {
    for (;;) {
      const rec = getQ().find(r => !tried[r.id] && (manual || !r.err));
      if (!rec) break;
      tried[rec.id] = 1;
      const res = await postRec(rec);
      if (!res) { failed = true; break; }
      if (res.ok || res.status === "duplicate") { setQ(getQ().filter(x => x.id !== rec.id)); sent++; }
      else if (res.status === "busy") { failed = true; break; }
      else { rejected++; setQ(getQ().map(x => x.id === rec.id ? Object.assign({}, x, { err: res.message || "ditolak" }) : x)); }
    }
  } finally { syncing = false; updStatus(); armRetry(); }
  if (manual) {
    if (failed) toast("Belum bisa terhubung ke server. Coba lagi saat sinyal lebih baik.");
    else if (rejected) toast(`${sent} data terkirim, ${rejected} data ditolak server. Hubungi petugas BPS.`);
    else toast(sent ? `${sent} data berhasil terkirim.` : "Tidak ada data yang menunggu.");
  }
}
function armRetry() {
  if (retryT || !getQ().some(r => !r.err)) return;
  retryT = setTimeout(() => { retryT = null; sync(); }, 45000);
}
async function serverStatus(email) {
  if (!C.APPS_SCRIPT_URL || !navigator.onLine) return null;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(`${C.APPS_SCRIPT_URL}?action=status&email=${encodeURIComponent(email)}`, { signal: ctl.signal });
    return await r.json();
  } catch (e) { return null; } finally { clearTimeout(t); }
}
function syncNoteText() {
  const n = getQ().length;
  if (!C.APPS_SCRIPT_URL) return "Data tersimpan di perangkat ini.";
  if (!n) return "Data sudah terkirim ke server.";
  return navigator.onLine ? "Mengirim data ke server… jika gagal, akan dicoba lagi otomatis." : "Sedang offline. Data tersimpan di perangkat dan terkirim otomatis saat tersambung.";
}
function updStatus() {
  const on = navigator.onLine;
  document.body.classList.toggle("offline", !on);
  $("#netTxt").textContent = on ? "Online" : "Offline";
  const n = getQ().length, b = $("#pendingBtn");
  b.hidden = n === 0; b.textContent = `${n} belum terkirim`;
  const note = $("#syncNote");
  if (note) note.textContent = syncNoteText();
}
let toastT = null;
function toast(msg) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 5000);
}
$("#pendingBtn").onclick = () => sync(true);
const updBtn = $("#updBtn");
if (updBtn) updBtn.onclick = () => location.reload();
addEventListener("online", () => { updStatus(); sync(); });
addEventListener("offline", updStatus);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { updStatus(); sync(); } });

/* ---------- Pedagang: akun & status ---------- */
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
  (s.kar || []).forEach(x => { const d = normDate(x && x.t); if (d && m.kar[d] === undefined) m.kar[d] = rp(x.o); });
  (s.tanggal_kar || []).forEach(t => { const d = normDate(t); if (d && m.kar[d] === undefined) m.kar[d] = 0; });
  setM(em, m);
  return true;
}

/* ---------- Tampilan umum ---------- */
let deferredInstall = null, screen = "";
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; const b = $("#installBtn"); if (b) b.hidden = false; });
const brand = sub => sub ? `<div class="who"><span>${esc(sub)}</span><button type="button" class="lnk" data-act="logout">Ganti akun</button></div>` : "";
const back = () => `<button class="back" data-go="">${ic("go")} Beranda</button>`;
const vLoading = msg => { screen = "loading"; view.innerHTML = `<div class="loading" role="status"><span class="spin"></span><p>${esc(msg)}</p></div>`; };

function vHome() {
  screen = "home";
  view.innerHTML = `
  <section class="hero">
    <img src="${LOGO}" alt="Logo BPS Kabupaten Bengkulu Tengah">
    <div class="org">BPS Kabupaten Bengkulu Tengah</div>
    <h1>Gebyar Semarak <em>Merah Putih</em></h1>
    <p>Survei dampak ekonomi Bazar UMKM dan Kuliner.</p>
  </section>
  <div class="roles">
    <button class="role" data-go="pedagang"><span class="tile">${ic("store")}</span><span><b>Pedagang</b><small>Identitas dan karakteristik usaha</small></span><span class="go">${ic("go")}</span></button>
    <button class="role" data-go="pengunjung"><span class="tile">${ic("users")}</span><span><b>Pengunjung</b><small>Form pengunjung bazar</small></span><span class="go">${ic("go")}</span></button>
  </div>
  <button class="btn sec inst" id="installBtn" ${deferredInstall ? "" : "hidden"}>${ic("dl")} Pasang aplikasi di perangkat</button>
  <p class="note">Bisa dipakai tanpa sinyal. Data tersimpan di perangkat dan terkirim otomatis saat tersambung.</p>`;
  const ib = $("#installBtn");
  ib.onclick = async () => { if (deferredInstall) { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; ib.hidden = true; } };
  if (!deferredInstall && /iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone) {
    view.insertAdjacentHTML("beforeend", `<p class="note">iPhone: ketuk Bagikan, lalu Tambah ke Layar Utama.</p>`);
  }
}

/* ---------- Form: kerangka bersama ---------- */
function formShell(title, sub, schema, extra, onSubmit, o = {}) {
  screen = "form";
  const steps = o.step ? `<div class="steps">${[1, 2].map(n => `<i class="${n <= o.step ? "on" : ""}"></i>`).join("")}</div><p class="stepl">Langkah ${o.step} dari 2</p>` : "";
  view.innerHTML = `${back()}${o.who ? brand(o.who) : ""}
  <div class="ph"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${steps}${o.pre || ""}${locBox()}
  <div class="panel"><form id="ff" novalidate autocomplete="off">${renderFields(schema)}<div class="err" id="fe" role="alert"></div></form></div>
  <p class="hint" style="margin:10px 2px 0">Kolom bertanda * wajib diisi.</p>
  <div class="bar"><button class="btn" id="sb" form="ff">Simpan</button></div>`;
  const form = $("#ff"), btn = $("#sb");
  wire(form, schema, extra);
  startLoc();
  let busy = false;
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    const { data, errs } = collect(form, schema);
    const all = errs.length ? errs : (o.check ? o.check(data) : []);
    if (all.length) { showErrors(form, all); return; }
    busy = true; btn.disabled = true; btn.textContent = "Menyimpan…";
    try {
      if (!loc) loc = await getLoc(5000);
      const ok = onSubmit(data);
      if (ok === false) throw new Error("gagal");
    } catch (err) {
      busy = false; btn.disabled = false; btn.textContent = "Simpan";
      toast("Data belum tersimpan. Coba tekan Simpan lagi.");
    }
  };
}

/* ---------- Pedagang ---------- */
function vLogin() {
  screen = "login";
  view.innerHTML = `${back()}
  <div class="ph"><h1>Masuk pedagang</h1><p>Gunakan akun Gmail Anda. Email dipakai sebagai ID unik pedagang. Cukup masuk satu kali di perangkat ini.</p></div>
  <div class="panel pad"><div id="gbtn" style="margin-bottom:12px"></div>
    <form id="lf" novalidate><label class="f">Gmail<input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" placeholder="nama@gmail.com" value="${esc(ls.get("gsmp_email", ""))}"></label>
    <div class="err" id="le" role="alert"></div><button class="btn">Lanjut</button></form></div>`;
  $("#lf").onsubmit = async e => {
    e.preventDefault();
    const em = e.target.email.value.trim();
    if (!isGmail(em) || canonEmail(em).length < 11) { $("#le").textContent = "Masukkan alamat Gmail yang valid (diakhiri @gmail.com)."; return; }
    await loginAs(em);
  };
  initGoogle();
}
async function loginAs(em) {
  emailSession = canonEmail(em);
  ls.set("gsmp_email", emailSession);
  const t = ++routeToken;
  vLoading("Memeriksa data pedagang…");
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
// Masuk otomatis: email terakhir diingat, jadi besok pedagang langsung ke form harian.
async function enterMerchant(token) {
  if (!emailSession) { const saved = ls.get("gsmp_email", ""); if (isEmail(saved)) emailSession = saved; }
  if (!emailSession) return vLogin();
  const em = emailSession;
  if (!getM(em).identitas && C.APPS_SCRIPT_URL && navigator.onLine) {
    vLoading("Memeriksa data pedagang…");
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
  if (m.kar[today()] !== undefined) return vDone("pedagang", true);
  return vKarakteristik();
}
function vIdentitas() {
  formShell("Identitas usaha", "Diisi satu kali saja, pada hari pertama.", S_IDENT, {}, data => {
    // satu kolom rincian: makanan/minuman/rokok atau barang/jasa
    data.jenis_usaha_rinci = data.jenis_dijual || data.jenis_barang_jasa || "";
    delete data.jenis_dijual; delete data.jenis_barang_jasa;
    const rec = enqueue("identitas", emailSession, data);
    if (!rec) return false;
    const m = getM(emailSession); m.identitas = true; setM(emailSession, m);
    vKarakteristik(true);
  }, { step: 1, who: emailSession });
}
function vKarakteristik(first) {
  const kar = getM(emailSession).kar;
  const prev = Object.keys(kar).reduce((a, d) => a + rp(kar[d]), 0);
  formShell("Karakteristik usaha", (first ? "Identitas tersimpan. " : "") + "Diisi satu kali setiap hari.", S_KAR, { prevOmzet: prev }, data => {
    const rec = enqueue("karakteristik", emailSession, data);
    if (!rec) return false;
    const m = getM(emailSession); m.kar[rec.date] = data.omzet_harian; setM(emailSession, m);
    vDone("pedagang");
  }, Object.assign({ who: emailSession }, first ? { step: 2 } : {}));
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
  return `<div class="panel qrp" id="qrp">${svg ? `<div class="q" id="qrq" title="Ketuk untuk memperbesar">${svg}</div>` : ""}<div><b>QR Code form pengunjung</b><p>Pindai dengan kamera HP untuk membuka form ini.</p><small>${esc(url)}</small></div></div>`;
}
function bindQr() { const q = $("#qrq"); if (q) q.onclick = () => $("#qrp").classList.toggle("big"); }
function vPengunjung() {
  const limited = C.BATAS_PENGUNJUNG_PER_HARI && ls.get("gsmp_vis", {})[today()];
  if (limited) {
    screen = "done";
    view.innerHTML = `${back()}<div class="ph"><h1>Form pengunjung</h1></div>${qrPanel()}${doneHtml("pengunjung", true)}`;
    bindQr(); updStatus(); return;
  }
  formShell("Form pengunjung", C.BATAS_PENGUNJUNG_PER_HARI ? "Diisi satu kali per hari." : "Isi sesuai jawaban pengunjung.", S_PENG, {}, data => {
    const rec = enqueue("pengunjung", "", data);
    if (!rec) return false;
    const v = ls.get("gsmp_vis", {}); v[rec.date] = 1; ls.set("gsmp_vis", v);
    vDone("pengunjung");
  }, { pre: qrPanel(), check: d => ((Number(d.lama_jam) || 0) * 60 + (Number(d.lama_menit) || 0)) > 0 ? [] : [{ k: "lama_menit", l: "Lama kunjungan", msg: "tidak boleh 0 jam 0 menit" }] });
  bindQr();
}
function doneHtml(role, already) {
  const again = role === "pengunjung" && !C.BATAS_PENGUNJUNG_PER_HARI && !already;
  return `<div class="panel done"><div class="ring">${ic("check")}</div><h2>${already ? "Sudah mengisi hari ini" : "Terima kasih"}</h2>
  <p>${already ? "Form hanya dapat diisi sekali dalam sehari. " : "Data Anda tersimpan. "}${role === "pedagang" ? "Silakan kembali besok untuk mengisi karakteristik usaha harian." : (already ? "" : "Selamat menikmati Gebyar Semarak Merah Putih.")}</p>
  <p class="hint" id="syncNote">${esc(syncNoteText())}</p>
  ${again ? '<button class="btn" data-go="pengunjung" style="margin-bottom:10px">Isi untuk pengunjung berikutnya</button>' : ""}
  <button class="btn sec" data-go="">Kembali ke beranda</button></div>`;
}
function vDone(role, already) {
  screen = "done";
  view.innerHTML = `${role === "pedagang" ? brand(emailSession) : ""}${doneHtml(role, already)}`;
}

/* ---------- Router ---------- */
let routeToken = 0;
function route() {
  const raw = (location.hash || "").replace(/^#\/?/, "");
  const h = raw === "pedagang" || raw === "pengunjung" ? raw : "";
  document.body.dataset.view = h || "home";
  const token = ++routeToken;
  window.scrollTo(0, 0);
  if (h === "pedagang") return enterMerchant(token);
  if (h === "pengunjung") return vPengunjung();
  vHome();
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-act=logout]")) {
    emailSession = ""; ls.set("gsmp_email", ""); routeToken++;
    vLogin(); return;
  }
  const b = e.target.closest("[data-go]");
  if (!b) return;
  const g = b.dataset.go, cur = (location.hash || "").replace(/^#/, "");
  if (cur === g) route(); else location.hash = g;
});
addEventListener("hashchange", route);
if (new URLSearchParams(location.search).get("role") === "pengunjung") history.replaceState(null, "", location.pathname + "#pengunjung");
updStatus(); route(); sync(); armRetry();

/* ---------- Service worker & pembaruan ---------- */
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController && updBtn) updBtn.hidden = false; });
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
}
})();
