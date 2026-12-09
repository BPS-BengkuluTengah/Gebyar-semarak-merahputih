(function () {
"use strict";
// js/core.js dimuat lebih dulu oleh index.html. Bila belum termuat (HTML lama di cache) atau yang termuat masih
// versi lama (pembaruan aplikasi di HP terputus sinyal, cache bercampur), ambil versi terbaru dulu, baru mulai.
if (window.GSMP && window.GSMP.kodeUsaha) boot();
else muatInti();

async function muatInti() {
  setTimeout(() => { if (window.GSMP) boot(); }, 6000);   // sinyal sangat lemah: jangan biarkan layar kosong, pakai fungsi cadangan
  if (window.GSMP && navigator.onLine) {
    // buang core.js lama dari cache service worker agar diambil ulang dari jaringan
    try { for (const k of await caches.keys()) await (await caches.open(k)).delete(new URL("js/core.js", location.href).href); } catch (e) { /* cache tidak tersedia */ }
  }
  const s = document.createElement("script");
  s.src = "js/core.js?v=3";                              // ?v= melewati cache HTTP browser
  s.onload = s.onerror = boot;
  document.head.appendChild(s);
}
// Salinan fungsi kode usaha dari js/core.js. Hanya dipakai bila core.js versi lama masih termuat (HP offline saat pembaruan).
function cadanganInti() {
  const normHp = s => { let d = String(s == null ? "" : s).replace(/\D/g, ""); if (d.indexOf("62") === 0) d = "0" + d.slice(2); else if (d.charAt(0) === "8") d = "0" + d; return d; };
  const normNama = s => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/^\s+|\s+$/g, "");
  const kodeUsaha = (hp, nama) => {
    const s = normHp(hp) + "|" + normNama(nama); let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24); h = h >>> 0; }
    let c = h.toString(36).toUpperCase(); while (c.length < 7) c = "0" + c;
    return "U-" + c;
  };
  return { normHp, normNama, kodeUsaha, hpValid: s => /^0\d{8,13}$/.test(normHp(s)) };
}

function boot() {
if (boot.done) return;
boot.done = true;
const C = window.APP_CONFIG || {};
const G = window.GSMP;
if (!G) {
  document.getElementById("view").innerHTML = '<p class="note" style="padding:16px">Aplikasi belum terbuka sempurna. Nyalakan internet, lalu tutup dan buka lagi aplikasinya.</p>';
  return;
}
if (!G.kodeUsaha) Object.assign(G, cadanganInti());
const VER = "3.0";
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
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.2-2.4 3.6"/><path d="M12 17.2h.01"/>',
  bell: '<path d="M6 9.5a6 6 0 0112 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5z"/><path d="M10 19.5a2 2 0 004 0"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

/* ---------- Skema form ---------- */
// Jenis usaha: dua kelompok. Kelompok pertama dirinci (makanan / minuman / rokok-tembakau, boleh lebih dari satu),
// kelompok kedua dirinci barang atau jasa.
const KAT_PANGAN = "Makanan dan minuman, rokok dan tembakau";
const KAT_LAIN = "Bukan makanan dan minuman, rokok dan tembakau (barang/jasa)";
const PEKERJAAN = ["Petani / nelayan", "Pelaku usaha / wiraswasta", "PNS / TNI / Polri", "Karyawan swasta", "Guru / dosen", "Pelajar / mahasiswa", "Ibu rumah tangga", "Buruh", "Pensiunan", "Belum / tidak bekerja", "Lainnya"];
// Wilayah dipilih dari daftar (bukan diketik) agar rekap dan grafik tidak terpecah oleh salah ketik.
// Nama harus sama dengan daftar di apps-script/Code.gs (KAB, KEC, LUAR).
const LUAR = "Luar Provinsi Bengkulu";
const KAB = ["Bengkulu Tengah", "Kota Bengkulu", "Bengkulu Selatan", "Bengkulu Utara", "Kaur", "Kepahiang", "Lebong", "Mukomuko", "Rejang Lebong", "Seluma", LUAR];
const KEC_BT = ["Bang Haji", "Karang Tinggi", "Merigi Kelindang", "Merigi Sakti", "Pagar Jati", "Pematang Tiga", "Pondok Kelapa", "Pondok Kubang", "Semidang Lagan", "Taba Penanjung", "Talang Empat"];
const KEC_KOTA = ["Gading Cempaka", "Kampung Melayu", "Muara Bangkahulu", "Ratu Agung", "Ratu Samban", "Selebar", "Singaran Pati", "Sungai Serut", "Teluk Segara"];
const H_LAIN = "Contoh: Kota Jambi, Kabupaten Musi Rawas.";
const S_IDENT = [
  { g: "Data usaha" },
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: longDate },
  { k: "nama_pelaku", l: "Nama pelaku usaha", t: "text", req: 1, h: "Nama tidak akan ditampilkan ke publik, hanya untuk catatan petugas." },
  { k: "nama_usaha", l: "Nama usaha", t: "text", req: 1 },
  { g: "Jenis usaha" },
  { k: "jenis_usaha", l: "Kelompok usaha", t: "radio", o: [KAT_PANGAN, KAT_LAIN], req: 1, stack: 1 },
  { k: "jenis_dijual", l: "Yang dijual", t: "checks", o: ["Makanan", "Minuman", "Rokok dan tembakau"], req: 1, stack: 1, h: "Boleh pilih lebih dari satu.", showIf: { k: "jenis_usaha", v: KAT_PANGAN } },
  { k: "jenis_barang_jasa", l: "Barang atau jasa?", t: "radio", o: ["Barang", "Jasa"], req: 1, showIf: { k: "jenis_usaha", v: KAT_LAIN } },
  { k: "kegiatan_usaha", l: "Kegiatan usaha", t: "textarea", req: 1, h: "Ceritakan singkat. Contoh: jualan bakso dan es teh." },
  { g: "Asal pemilik usaha" },
  { k: "asal_kabupaten", l: "Kabupaten/Kota", t: "select", o: KAB, req: 1 },
  { k: "asal_kabupaten_lain", l: "Nama kabupaten/kota", t: "text", req: 1, h: H_LAIN, showIf: { k: "asal_kabupaten", v: LUAR } },
  { k: "asal_desa", l: "Desa/Kelurahan", t: "text", req: 1 },
  { g: "Kontak & domisili" },
  { k: "no_hp", l: "No. HP", t: "tel", req: 1, h: "Pakai nomor yang sama setiap kali mengisi. Boleh nomor anak atau keluarga." },
  { k: "asal_domisili", l: "Tempat tinggal sekarang", t: "text", req: 1, h: "Contoh: nama desa atau kelurahan tempat tinggal." },
  { k: "lama_usaha", l: "Sudah berapa tahun usaha ini berjalan?", t: "dec", min: 0, max: 100, req: 1, h: "Contoh: 2. Kalau baru enam bulan, tulis 0,5." }
];
const S_KAR = [
  { g: "Informasi umum" },
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: longDate },
  { k: "rencana_lama_usaha", l: "Rencana berjualan di bazar ini (berapa hari)", t: "int", min: 1, max: 60, req: 1 },
  { g: "Tenaga kerja" },
  { k: "tk_dibayar", l: "Pekerja yang digaji (orang)", t: "int", min: 0, max: 500, req: 1, half: 1 },
  { k: "tk_tidak_dibayar", l: "Pekerja tidak digaji (orang)", t: "int", min: 0, max: 500, req: 1, half: 1 },
  { g: "Omzet & pendapatan" },
  { k: "omzet_harian", l: "Omzet hari ini (Rp)", t: "money", req: 1, h: "Semua uang yang masuk dari penjualan hari ini, sebelum dikurangi biaya." },
  { k: "pendapatan_harian", l: "Pendapatan bersih hari ini (Rp)", t: "money", req: 1, h: "Untung bersihnya, yaitu omzet dikurangi modal dan biaya hari ini. Biasanya lebih kecil dari omzet." },
  { k: "jumlah_transaksi", l: "Jumlah transaksi hari ini", t: "int", min: 0, max: 100000, req: 1, h: "Berapa kali ada pembeli yang membayar hari ini." },
  { g: "Pengeluaran hari ini (Rp)" },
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
  { k: "pengeluaran_harian", l: "Total pengeluaran hari ini (a + b + c)", t: "readonly", calc: ["biaya_tenaga_kerja", "biaya_produksi", "op_total"] },
  { g: "Lainnya" },
  { k: "metode_pembayaran", l: "Metode pembayaran", t: "checks", o: ["Tunai (cash)", "Transfer / QRIS / bank"], req: 1, h: "Boleh pilih lebih dari satu." },
  { k: "metode_pengumpulan", l: "Metode pengumpulan data", t: "radio", o: ["Pengisian mandiri", "Wawancara langsung"], req: 1, stack: 1,
    h: "Pengisian mandiri: Anda atau keluarga mengisi sendiri. Wawancara langsung: petugas BPS yang mengisi sambil bertanya." }
];
const S_PENG = [
  { g: "Data pengunjung" },
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: longDate },
  { k: "nama", l: "Nama", t: "text", h: "Boleh dikosongkan." },
  { k: "jenis_kelamin", l: "Jenis kelamin", t: "radio", o: ["Laki-laki", "Perempuan"], req: 1 },
  { k: "umur", l: "Umur (tahun)", t: "int", min: 1, max: 120, req: 1 },
  { g: "Domisili" },
  { k: "dom_kabupaten", l: "Kabupaten/Kota", t: "select", o: KAB, req: 1 },
  { k: "dom_kabupaten_lain", l: "Nama kabupaten/kota", t: "text", req: 1, h: H_LAIN, showIf: { k: "dom_kabupaten", v: LUAR } },
  // tiga isian kecamatan, hanya satu yang tampil; digabung menjadi dom_kecamatan saat disimpan
  { k: "kec_bt", l: "Kecamatan", t: "select", o: KEC_BT, req: 1, showIf: { k: "dom_kabupaten", v: "Bengkulu Tengah" } },
  { k: "kec_kota", l: "Kecamatan", t: "select", o: KEC_KOTA, req: 1, showIf: { k: "dom_kabupaten", v: "Kota Bengkulu" } },
  { k: "kec_lain", l: "Kecamatan", t: "text", req: 1, showIf: { k: "dom_kabupaten", nin: ["", "Bengkulu Tengah", "Kota Bengkulu"] } },
  { k: "dom_desa", l: "Desa/Kelurahan", t: "text", req: 1 },
  { k: "pekerjaan", l: "Pekerjaan", t: "select", o: PEKERJAAN, req: 1 },
  { g: "Kunjungan" },
  { k: "ukuran_rombongan", l: "Datang bersama berapa orang? (termasuk Anda)", t: "int", min: 1, max: 500, req: 1, half: 1 },
  { k: "frekuensi_kunjungan", l: "Sudah berapa kali datang ke bazar ini? (termasuk hari ini)", t: "int", min: 1, max: 365, req: 1, half: 1 },
  { k: "lama_jam", l: "Lama di bazar (jam)", t: "int", min: 0, max: 24, req: 1, half: 1 },
  { k: "lama_menit", l: "Lama di bazar (menit)", t: "int", min: 0, max: 59, req: 1, half: 1 },
  { g: "Uang yang dibelanjakan di bazar hari ini (Rp)" },
  { k: "pg_makan_minum", l: "Makanan & minuman", t: "money", half: 1 },
  { k: "pg_belanja", l: "Belanja produk UMKM", t: "money", half: 1 },
  { k: "pg_transport", l: "Transportasi", t: "money", half: 1 },
  { k: "pg_parkir", l: "Parkir", t: "money", half: 1 },
  { k: "pg_lainnya", l: "Lainnya", t: "money", half: 1 },
  { k: "pg_total", l: "Total pengeluaran (Rp)", t: "readonly", calc: ["pg_makan_minum", "pg_belanja", "pg_transport", "pg_parkir", "pg_lainnya"] },
  { g: "Penilaian" },
  { k: "beli_produk_lokal", l: "Apakah membeli produk UMKM lokal?", t: "radio", o: ["Ya", "Tidak"], req: 1 },
  { k: "nilai_produk_lokal", l: "Total belanja produk lokal (Rp)", t: "money", req: 1, minv: 1, showIf: { k: "beli_produk_lokal", v: "Ya" } },
  { k: "kepuasan", l: "Kepuasan", t: "radio", o: ["Sangat puas", "Puas", "Kurang puas", "Tidak puas"], req: 1 },
  { k: "tujuan", l: "Datang ke bazar untuk apa?", t: "checks", o: ["Menonton acara / hiburan", "Belanja / bazar UMKM / pasar murah", "Jalan-jalan", "Lainnya"], req: 1, stack: 1, h: "Boleh pilih lebih dari satu." }
];

/* ---------- Terbilang: angka rupiah dalam kata, supaya kelebihan/kekurangan nol langsung terlihat ---------- */
const SATUAN = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
function terbilang(n) {
  n = Math.floor(Number(n) || 0);
  const lanjut = (sisa) => sisa ? " " + terbilang(sisa) : "";
  if (n < 12) return SATUAN[n];
  if (n < 20) return terbilang(n - 10) + " belas";
  if (n < 100) return terbilang(Math.floor(n / 10)) + " puluh" + lanjut(n % 10);
  if (n < 200) return "seratus" + lanjut(n - 100);
  if (n < 1000) return terbilang(Math.floor(n / 100)) + " ratus" + lanjut(n % 100);
  if (n < 2000) return "seribu" + lanjut(n - 1000);
  if (n < 1e6) return terbilang(Math.floor(n / 1000)) + " ribu" + lanjut(n % 1000);
  if (n < 1e9) return terbilang(Math.floor(n / 1e6)) + " juta" + lanjut(n % 1e6);
  if (n < 1e12) return terbilang(Math.floor(n / 1e9)) + " miliar" + lanjut(n % 1e9);
  return terbilang(Math.floor(n / 1e12)) + " triliun" + lanjut(n % 1e12);
}
const kataRp = n => n > 0 ? (s => s.charAt(0).toUpperCase() + s.slice(1))(terbilang(n)) + " rupiah" : "";
function setTbl(el, n) {
  const s = el && el.parentNode ? el.parentNode.querySelector(".tbl") : null;
  if (!s) return;
  const t = kataRp(n);
  if (s.textContent !== t) s.textContent = t;
  s.classList.toggle("big", n >= 10000000);
}
// syarat tampil: { k, v } sama dengan, { k, nin: [...] } bukan salah satu dari
const lolos = (si, v) => si.nin ? si.nin.indexOf(v) < 0 : v === si.v;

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
  const cond = f.showIf ? ` data-if="${esc(JSON.stringify(f.showIf))}" hidden` : "";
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
    case "readonly": ctl = `<input ${nm} readonly tabindex="-1" value="${esc(f.auto ? f.auto() : "")}">` + (f.calc ? '<span class="tbl"></span>' : ""); break;
    case "textarea": ctl = `<textarea ${nm} rows="3" maxlength="500"${req}></textarea>`; break;
    case "select": ctl = `<select ${nm}${req}><option value="">Pilih</option>${f.o.map(o => `<option${o === f.def ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`; break;
    case "money": ctl = `<input ${nm} type="text" inputmode="numeric" autocomplete="off" placeholder="0" maxlength="18" data-kind="money"${req}><span class="tbl"></span>`; break;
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
    case "tel": return G.hpValid(raw) && /^[\d\s\-+().]+$/.test(raw) ? null : "nomor HP tidak valid";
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
    case "tel": return G.normHp(raw);
    default: return raw;
  }
}
function collect(form, schema) {
  const raws = {};
  schema.forEach(f => { if (f.k) raws[f.k] = rawByKey(form, f.k); });
  const data = {}, errs = [];
  for (const f of schema) {
    if (!f.k) continue;
    if (f.showIf && !lolos(f.showIf, raws[f.showIf.k])) { data[f.k] = f.t === "money" ? 0 : ""; continue; }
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
    setTbl(el, t);
  }
  $$("[data-kind=money]", form).forEach(el => setTbl(el, rp(el.value)));
  $$("[data-if]", form).forEach(el => {
    let si = null; try { si = JSON.parse(el.getAttribute("data-if")); } catch (e) { /* abaikan */ }
    if (si) el.hidden = !lolos(si, rawByKey(form, si.k));
  });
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
  try { const p = await navigator.permissions.query({ name: "geolocation" }); if (p.state === "denied") return "Izin lokasi belum diberikan. Ketuk ikon gembok di samping alamat web, lalu izinkan Lokasi."; } catch (e) { /* abaikan */ }
  return "Lokasi belum didapat. Nyalakan GPS di HP, lalu izinkan aplikasi memakai lokasi.";
}
const locBox = () => `<div class="loc wait" id="locBox">${ic("pin")}<span id="locTxt">Mengambil lokasi otomatis…</span><button type="button" id="locRetry" hidden>Coba lagi</button></div>`;
async function startLoc() {
  const txt = $("#locTxt"), box = $("#locBox"), btn = $("#locRetry");
  if (!txt) return;
  box.className = "loc wait"; txt.textContent = "Mengambil lokasi otomatis…"; btn.hidden = true;
  loc = await getLoc(false);
  if (!$("#locTxt")) return;
  if (loc) { box.className = "loc ok"; txt.textContent = `Lokasi tercatat (akurasi ±${loc.acc} m)`; btn.hidden = true; petaMini(loc); }
  else { box.className = "loc bad"; txt.textContent = await locHelp(); btn.hidden = false; btn.onclick = startLoc; }
}

/* Peta kecil yang diperbesar di sekitar titik lokasi: ubin OpenStreetMap disusun sendiri (tanpa pustaka, ringan).
   Tanpa internet ubin gagal dimuat, peta disembunyikan, lokasi tetap tercatat seperti biasa. */
function petaMini(p) {
  const box = $("#locBox"); if (!box || !p || !isFinite(p.lat) || !isFinite(p.lng)) return;
  const lama = $("#petaMini"); if (lama) lama.remove();
  const z = p.acc <= 60 ? 18 : p.acc <= 200 ? 17 : 16, n = 2 ** z, rad = p.lat * Math.PI / 180;
  const x = (p.lng + 180) / 360 * n, y = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n;
  const el = document.createElement("div");
  el.className = "peta"; el.id = "petaMini";
  const W = box.clientWidth || 320, ex = Math.ceil(W / 2 / 256), ey = 1;
  const x0 = Math.floor(x) - ex, y0 = Math.floor(y) - ey;
  let ubin = "";
  for (let j = 0; j <= ey * 2; j++) for (let i = 0; i <= ex * 2; i++) {
    const tx = ((x0 + i) % n + n) % n, ty = y0 + j;
    if (ty < 0 || ty >= n) continue;
    ubin += `<img alt="" draggable="false" style="left:${i * 256}px;top:${j * 256}px" src="https://tile.openstreetmap.org/${z}/${tx}/${ty}.png">`;
  }
  const mpp = 156543.03392 * Math.cos(rad) / n, r = Math.max(10, Math.min(120, Math.round(p.acc / mpp)));
  const url = `https://www.google.com/maps?q=${p.lat},${p.lng}`;
  el.innerHTML = `<div class="peta-ubin" style="left:calc(50% - ${Math.round((x - x0) * 256)}px);top:calc(50% - ${Math.round((y - y0) * 256)}px)">${ubin}</div>
    <i class="peta-akurasi" style="width:${r * 2}px;height:${r * 2}px" aria-hidden="true"></i><i class="peta-pin" aria-hidden="true"></i>
    <a class="peta-buka" href="${url}" target="_blank" rel="noopener">Buka di Google Maps</a><span class="peta-atr">© OpenStreetMap</span>`;
  let gagal = 0, muat = 0; const imgs = el.querySelectorAll("img");
  imgs.forEach(im => {
    im.onload = () => { if (++muat === 1) el.classList.add("siap"); };
    im.onerror = () => { im.remove(); if (++gagal === imgs.length) el.remove(); };
  });
  el.setAttribute("role", "img"); el.setAttribute("aria-label", `Peta lokasi Anda, akurasi sekitar ${p.acc} meter`);
  box.after(el);
}

/* ---------- Antrean & sinkronisasi ---------- */
const getQ = () => ls.get("gsmp_queue", []);
function setQ(q) { const ok = ls.set("gsmp_queue", q); updStatus(); return ok; }
// semua data yang menunggu sedang ditahan karena server belum siap menerima (bukan masalah sinyal)
const semuaDitahan = () => { const q = getQ().filter(r => !r.err); return q.length > 0 && q.every(r => r.tahan); };
const stripIdb = r => { const c = Object.assign({}, r); delete c.idb; return c; };
function markQ(id, patch) {
  let upd = null;
  setQ(getQ().map(r => { if (r.id !== id) return r; upd = Object.assign({}, r, patch); return upd; }));
  if (upd && upd.idb) G.put(stripIdb(upd)).catch(() => { });
}
// a = usaha pengirim ({ kode, email }) untuk data pelaku usaha; null untuk pengunjung
function enqueue(type, a, data) {
  const date = today();
  data.tanggal = date;
  const rec = { id: uuid(), type, date, ts: nowLocal(), email: (a && a.email) || "", kode: (a && a.kode) || "", device: deviceId, ver: VER,
    lat: loc ? loc.lat : "", lng: loc ? loc.lng : "", acc: loc ? loc.acc : "", data };
  if (type === "pengunjung") rec.batas = !!C.BATAS_PENGUNJUNG_PER_HARI;
  const q = getQ(); q.push(rec);
  askPersist();
  if (!setQ(q)) toast("Memori HP penuh, jadi data belum bisa disimpan di HP. Jangan tutup aplikasi sampai data terkirim.");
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
    for (const r of getQ()) {
      if (!r.idb && !byId[r.id]) { await G.put(stripIdb(r)); markQ(r.id, { idb: true }); }
      else if (!r.err && byId[r.id] && byId[r.id].err && !byId[r.id].done) await G.put(stripIdb(r));   // dibuka lagi untuk dikirim ulang (lihat ULANG)
    }
  } catch (e) { /* IndexedDB tidak tersedia: antrean halaman tetap berjalan sendiri */ }
  updStatus();
}
let syncing = false, retryT = null, failRounds = 0, syncFailed = false;
async function sync(manual) {
  if (!C.APPS_SCRIPT_URL) { if (manual) toast("URL Apps Script belum diatur."); return; }
  if (!navigator.onLine) { if (manual) toast("HP sedang tidak ada sinyal. Data akan terkirim sendiri begitu ada sinyal."); return; }
  if (syncing) return;
  syncing = true; syncFailed = false; updStatus();
  let sent = 0, rejected = 0, dups = 0, held = 0, failed = false;
  const tried = {};
  try {
    for (;;) {
      const rec = getQ().find(r => !tried[r.id] && (manual || !r.err));
      if (!rec) break;
      tried[rec.id] = 1;
      const first = !rec.sent;
      if (first) markQ(rec.id, { sent: true });
      const res = await G.post(rec), kind = G.classify(res, rec);
      if (kind === "ok" || kind === "dup") {
        setQ(getQ().filter(x => x.id !== rec.id)); G.del(rec.id).catch(() => { });
        sent++; if (kind === "dup" && first && rec.type !== "identitas") dups++;   // identitas ganda = usaha sudah terdaftar, bukan masalah
      } else if (kind === "reject") {
        rejected++; markQ(rec.id, { err: (res && res.message) || "ditolak" });
      } else if (kind === "hold") { held++; failed = true; if (!rec.tahan) markQ(rec.id, { tahan: 1 }); }   // server belum diperbarui: data tetap di HP, dikirim lagi nanti
      else if (kind === "busy" || !res) { failed = true; break; }
      else {                                              // galat sementara di server: hitung, jangan diulang selamanya
        const f = (rec.fails || 0) + 1;
        if (f >= G.MAX_FAILS) { rejected++; markQ(rec.id, { err: "galat server", fails: f }); } else { markQ(rec.id, { fails: f }); failed = true; }
      }
    }
  } finally { syncing = false; syncFailed = failed; failRounds = failed ? failRounds + 1 : 0; updStatus(); armRetry(); }
  if (dups) toast("Data hari ini sudah pernah tercatat sebelumnya, jadi tidak dihitung dua kali.");
  if (manual) {
    if (held) toast("Data usaha tersimpan aman di HP. Nanti terkirim sendiri, tidak perlu diisi ulang.");
    else if (failed) toast("Belum bisa terhubung ke server. Coba lagi nanti saat sinyal lebih bagus.");
    else if (rejected) toast(`${sent} data terkirim, tapi ${rejected} data ditolak server. Mohon kabari petugas BPS.`);
    else toast(sent ? `${sent} data berhasil terkirim.` : "Semua data sudah terkirim.");
  }
}
function armRetry() {
  if (retryT || !getQ().some(r => !r.err)) return;
  const delay = Math.min(300000, 20000 * Math.pow(2, Math.max(0, failRounds - 1)));
  retryT = setTimeout(() => { retryT = null; sync(); }, delay);
}
// GET ke Apps Script (cari usaha, status usaha). null bila offline, waktu habis, atau balasan rusak.
async function getJSON(params, ms) {
  if (!C.APPS_SCRIPT_URL || !navigator.onLine) return null;
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, t = ctl ? setTimeout(() => ctl.abort(), ms || 9000) : null;
  try {
    const url = C.APPS_SCRIPT_URL + (C.APPS_SCRIPT_URL.indexOf("?") >= 0 ? "&" : "?") + new URLSearchParams(params).toString();
    const r = await fetch(url, { signal: ctl ? ctl.signal : undefined });
    const j = await r.json();
    return j && typeof j === "object" ? j : null;
  } catch (e) { return null; } finally { if (t) clearTimeout(t); }
}

/* ---------- Status jaringan, banner, toast ---------- */
function syncState() {
  const n = getQ().length;
  if (!C.APPS_SCRIPT_URL) return { cls: "", html: "Data tersimpan di perangkat ini" };
  if (!n) return { cls: "ok", html: ic("check") + " Data sudah terkirim ke server" };
  if (!navigator.onLine) return { cls: "", html: ic("offline") + " Sedang offline. Data aman di HP dan terkirim sendiri begitu ada sinyal" };
  if (syncing) return { cls: "", html: '<span class="spin"></span> Mengirim ke server…' };
  if (semuaDitahan()) return { cls: "", html: ic("check") + " Data tersimpan aman di HP dan nanti terkirim sendiri" };
  return { cls: "", html: ic("warn") + " Menunggu sinyal. Nanti dicoba kirim lagi" };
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
  if (!on) { st = "off"; icon = ic("offline"); msg = n ? `Mode offline · ${n} data aman di HP dan terkirim sendiri begitu ada sinyal.` : "Mode offline · Tetap bisa mengisi dan menyimpan. Data dikirim nanti saat ada sinyal."; }
  else if (syncing && n) { st = "sync"; icon = '<span class="spin"></span>'; msg = `Mengirim ${n} data ke server…`; }
  else if (n && syncFailed && semuaDitahan()) { st = "sync"; icon = ic("check"); msg = `${n} data tersimpan aman di HP dan nanti terkirim sendiri.`; }
  else if (n && syncFailed) { st = "warn"; icon = ic("warn"); msg = `Belum terhubung ke server · ${n} data menunggu dan akan dicoba kirim lagi.`; }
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
if (updBtn) updBtn.onclick = () => { flushDraft(); location.reload(); };
let perluMuatUlang = false;
function muatUlangBilaAman(pindah) {   // pindah: pengguna sedang meninggalkan layar ini (isian sudah disimpan sebagai draf)
  if (!perluMuatUlang) return false;
  const sibuk = (!pindah && ((screen === "form" && activeForm && activeForm.touched) || screen === "done")) || screen === "loading" ||
    syncing || !!document.querySelector(".sheet-wrap");
  let baru = 0;
  try { baru = Number(sessionStorage.getItem("gsmp_muat_ulang")) || 0; } catch (e) { /* abaikan */ }
  if (sibuk || Date.now() - baru < 15000) { if (updBtn) updBtn.hidden = false; return false; }   // jangan berulang-ulang
  try { sessionStorage.setItem("gsmp_muat_ulang", String(Date.now())); } catch (e) { /* abaikan */ }
  flushDraft();
  location.reload();
  return true;
}
// cek pembaruan setiap kali aplikasi dibuka lagi dari latar belakang
function cekPembaruan() { try { navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => { }); } catch (e) { /* abaikan */ } }
addEventListener("online", () => { failRounds = 0; updStatus(); sync(); regSync(); });
addEventListener("offline", updStatus);
function tampilHariKe() {
  const el = document.getElementById("hariKe"), C = self.APP_CONFIG || {};
  if (!el || !C.ACARA_MULAI || !C.ACARA_SELESAI) return;
  const tgl = t => { const [y, m, d] = t.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  const n = new Date(), kini = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  const mulai = tgl(C.ACARA_MULAI), total = Math.round((tgl(C.ACARA_SELESAI) - mulai) / 864e5) + 1;
  const ke = Math.round((kini - mulai) / 864e5) + 1;
  if (ke < 1) { const sisa = 1 - ke; el.textContent = sisa === 1 ? "Acara dimulai besok" : "Acara dimulai " + sisa + " hari lagi"; }
  else if (ke > total) el.textContent = "Acara telah selesai. Terima kasih";
  else { el.innerHTML = "<span>Pelaksanaan hari ke-<b>" + ke + "</b> dari " + total + "</span>" + '<i aria-hidden="true"></i>'; el.querySelector("i").style.setProperty("--p", Math.round(ke / total * 100) + "%"); }
  el.hidden = false;
}
tampilHariKe();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) tampilHariKe();
  if (document.hidden) { flushDraft(); return; }
  if (muatUlangBilaAman()) return;
  if ("serviceWorker" in navigator) cekPembaruan();
  updStatus(); sync();
  if (screen === "done" && renderDate !== today()) route();    // hari berganti saat aplikasi terbuka
});
addEventListener("pagehide", flushDraft);

/* ---------- Pelaku usaha: usaha yang tersimpan di perangkat ---------- */
// Tanpa Gmail: pelaku usaha dikenali dari nomor HP + nama usaha (kode usaha, lihat js/core.js).
// Satu HP boleh dipakai untuk beberapa usaha (HP anak, HP petugas BPS). Daftar usaha di HP ini:
//   gsmp_usaha = [{ kode, nama_usaha, nama_pelaku, no_hp, email }]   (email hanya untuk akun Gmail dari versi lama)
//   gsmp_aktif = kode (atau email akun lama) usaha yang sedang dibuka
//   gsmp_m_<kode atau email> = { identitas: sudah?, kar: { "yyyy-mm-dd": 1 } }
const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ""));
const isKode = k => /^U-[0-9A-Z]{7}$/.test(String(k || ""));
const aidOf = a => (a && (a.kode || a.email)) || "";
const mKey = id => "gsmp_m_" + id;
const getM = id => { const m = ls.get(mKey(id), null) || {}; return { identitas: !!m.identitas, kar: m.kar || {} }; };
const setM = (id, m) => { ls.set(mKey(id), m); statusIngat(); };
const getList = () => { const l = ls.get("gsmp_usaha", []); return Array.isArray(l) ? l.filter(a => a && (isKode(a.kode) || isEmail(a.email))) : []; };
const labelAkun = a => a ? (a.nama_usaha || a.email || a.no_hp || "Usaha") : "";
let akun = null;   // usaha yang sedang dibuka
/** Simpan usaha ke daftar perangkat (paling baru di atas). lamaId: id lama (email) yang kini punya kode: statusnya disatukan. */
function simpanAkun(a, lamaId, aktifkan) {
  const id = aidOf(a);
  const list = getList().filter(x => aidOf(x) !== id && !(lamaId && aidOf(x) === lamaId));
  list.unshift(a);
  ls.set("gsmp_usaha", list.slice(0, 80));
  if (lamaId && lamaId !== id) {
    const mo = getM(lamaId), mn = getM(id);
    setM(id, { identitas: mo.identitas || mn.identitas, kar: Object.assign({}, mo.kar, mn.kar) });
  }
  if (aktifkan !== false) { akun = a; ls.set("gsmp_aktif", id); }
  statusIngat();
  return a;
}
function bukaAkun(id) { akun = getList().find(a => aidOf(a) === id) || null; ls.set("gsmp_aktif", akun ? id : ""); return akun; }
function tutupAkun() { akun = null; ls.set("gsmp_aktif", ""); }
// Pengguna versi lama (masuk dengan Gmail) otomatis pindah ke daftar usaha: tidak perlu mendaftar ulang.
(function migrasiAkunLama() {
  if (ls.get("gsmp_migrasi_v3", 0)) return;
  const em = String(ls.get("gsmp_email", "") || "");
  if (isEmail(em) && !getList().some(a => a.email === em)) {
    ls.set("gsmp_usaha", [{ kode: "", email: em, nama_usaha: "", nama_pelaku: "", no_hp: "" }].concat(getList()));
    if (!ls.get("gsmp_aktif", "")) ls.set("gsmp_aktif", em);
  }
  ls.set("gsmp_migrasi_v3", 1);
})();
bukaAkun(ls.get("gsmp_aktif", ""));
function updWho() { const s = $(".who span"); if (s && akun) s.textContent = labelAkun(akun); }

/** Samakan status usaha dengan server: identitas sudah ada? karakteristik tanggal berapa saja? Akun Gmail lama mendapat kode usahanya. */
async function cekServer(a) {
  if (!a) return false;
  const s = a.kode ? await getJSON({ action: "akun", kode: a.kode }) : await getJSON({ action: "status", email: a.email });
  if (!s || !s.ok || !Array.isArray(s.tanggal_kar)) return false;     // tidak ada jawaban, atau server versi lama belum mengenal action=akun
  const aktif = !!akun && aidOf(akun) === aidOf(a);
  let cur = a;
  if (!a.kode && isKode(s.kode)) cur = simpanAkun(Object.assign({}, a, { kode: s.kode, nama_usaha: s.nama_usaha || a.nama_usaha }), aidOf(a), aktif);
  else if (!a.nama_usaha && s.nama_usaha) cur = simpanAkun(Object.assign({}, a, { nama_usaha: s.nama_usaha }), null, aktif);
  const id = aidOf(cur), m = getM(id);
  if (s.identitas || s.ada) m.identitas = true;
  s.tanggal_kar.forEach(t => { const d = normDate(t); if (d && m.kar[d] === undefined) m.kar[d] = 1; });
  setM(id, m);
  if (aktif) updWho();
  return true;
}

/* ---------- Tampilan umum ---------- */
let deferredInstall = null, screen = "", renderDate = today();
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; const b = $("#installBtn"); if (b) b.hidden = false; });
const brand = sub => sub ? `<div class="who"><span>${esc(sub)}</span><button type="button" class="lnk" data-act="ganti">Ganti usaha</button></div>` : "";
const back = () => `<button class="back" data-go="">${ic("go")} Beranda</button>`;
const tombolPanduan = () => `<button type="button" class="lnk pandu" data-go="panduan">${ic("help")} Cara mengisi</button>`;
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
    <div class="logos"><div class="appicon a1"><img src="assets/logo-mark.png" alt="Logo BPS" width="244" height="186"></div><i class="lsep" aria-hidden="true"></i><div class="appicon a2 pemkab"><img src="assets/logo-pemkab.png" alt="Logo Pemerintah Kabupaten Bengkulu Tengah" width="228" height="300"></div></div>
    <div class="org">BPS Kabupaten Bengkulu Tengah</div>
    <h1>Gebyar Semarak <em>Merah Putih</em></h1>
    <p>Survei dampak ekonomi Bazar UMKM dan Kuliner.</p>
  </section>
  <h2 class="cap">Pilih sesuai peran Anda</h2>
  <div class="roles big">
    <button class="role" data-go="pelaku-usaha"><span class="tile">${ic("store")}</span><span><b>Pelaku usaha</b><small>Untuk pemilik usaha atau stan di bazar</small></span><span class="go">${ic("go")}</span></button>
    <button class="role" data-go="pengunjung"><span class="tile">${ic("users")}</span><span><b>Pengunjung</b><small>Untuk yang datang ke bazar</small></span><span class="go">${ic("go")}</span></button>
  </div>
  <div class="roles">
    <button class="role pandu-btn" data-go="panduan"><span class="tile">${ic("help")}</span><span><b>Cara mengisi</b><small>Panduan singkat, langkah demi langkah</small></span><span class="go">${ic("go")}</span></button>
    <button class="role inst" id="installBtn" ${deferredInstall ? "" : "hidden"}><span class="tile">${ic("dl")}</span><span><b>Pasang aplikasi</b><small>Taruh di layar utama HP supaya mudah dibuka</small></span><span class="go">${ic("go")}</span></button>
  </div>`);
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
    w.innerHTML = `<div class="sheet-bd"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="shT"><h2 id="shT">${esc(cfg.title)}</h2><p class="s">${esc(cfg.sub || "")}</p><ul class="sum">${cfg.rows.map(r => `<li><span>${esc(r[0])}</span><b>${esc(r[1])}</b>${r[2] ? `<small>${esc(r[2])}</small>` : ""}</li>`).join("")}</ul>${warns ? `<div class="warns">${warns}</div>` : ""}<div class="acts"><button type="button" class="btn sec" id="sheetNo">Periksa lagi</button><button type="button" class="btn" id="sheetOk">${esc(cfg.ok || "Ya, simpan")}</button></div></div>`;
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
  screen = "form"; ulangForm = o.again || null;
  const steps = o.step ? `<div class="steps">${[1, 2].map(n => `<i class="${n <= o.step ? "on" : ""}"></i>`).join("")}</div><p class="stepl">Langkah ${o.step} dari 2</p>` : "";
  setView(`${back()}${o.who ? brand(o.who) : ""}
  <div class="ph"><h1>${esc(title)}</h1><p>${esc(sub)}</p>${tombolPanduan()}</div>${steps}${o.pre || ""}${locBox()}<div id="draftSlot"></div>
  <form id="ff" novalidate autocomplete="off">${renderFields(schema)}<div class="err" id="fe" role="alert"></div></form>
  <p class="hint">Yang bertanda * harus diisi.</p>
  <div class="bar"><div class="bar-in"><div class="meter" id="meter"><span id="mtxt"></span><i class="trk"><b></b></i></div><button class="btn" id="sb" form="ff">${esc(o.btn || "Simpan")}</button></div></div>`);
  const form = $("#ff"), btn = $("#sb");
  activeForm = { form, id: o.draft, touched: false };
  if (o.draft && loadDraft(form, o.draft)) {
    $("#draftSlot").innerHTML = '<div class="draftbar"><span>Isian yang tadi sudah dikembalikan.</span><button type="button" id="draftReset">Mulai dari awal</button></div>';
    $("#draftReset").onclick = () => { clearDraft(o.draft); if (o.again) o.again(); };
  } else if (o.prefill) {
    Object.keys(o.prefill).forEach(k => { const el = form.elements[k]; if (el && !el.readOnly && o.prefill[k]) el.value = o.prefill[k]; });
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
    const cf = o.confirm ? o.confirm(data) : null;      // null = tidak perlu konfirmasi
    if (cf && !(await confirmSheet(cf))) return;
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
// Pendaftaran yang terputus (aplikasi tertutup saat mengisi identitas): drafnya bisa dilanjutkan tanpa mengetik nomor lagi.
function drafDaftar() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const m = String(localStorage.key(i) || "").match(/^gsmp_draft_ident:hp:(0\d{8,13})$/);
      const d = m ? ls.get(m[0], null) : null;
      if (d && d.v && Date.now() - d.t <= DRAFT_TTL) out.push({ hp: m[1], nama: String(d.v.nama_usaha || "").trim(), t: d.t });
    }
  } catch (e) { /* penyimpanan tidak tersedia */ }
  return out.sort((a, b) => b.t - a.t).slice(0, 3);
}
// Langkah masuk: nomor HP -> (cari di server) pilih usaha yang sudah terdaftar, atau daftar baru.
function vMasuk(pesan) {
  screen = "masuk";
  const list = getList(), t = today(), dd = drafDaftar();
  const items = list.map(a => {
    const id = aidOf(a), sudah = getM(id).kar[t] !== undefined;
    const ket = [a.no_hp || (a.email ? "Akun lama (Gmail)" : ""), sudah ? "sudah mengisi hari ini" : ""].filter(Boolean).join(" · ");
    return `<button type="button" class="role akun" data-act="pilih" data-id="${esc(id)}"><span class="tile${sudah ? " ok" : ""}">${ic(sudah ? "check" : "store")}</span><span><b>${esc(labelAkun(a))}</b><small>${esc(ket)}</small></span><span class="go">${ic("go")}</span></button>`;
  }).join("");
  const drafs = dd.map(d => `<button type="button" class="role akun" data-act="daftar" data-hp="${esc(d.hp)}"><span class="tile">${ic("store")}</span><span><b>${esc(d.nama || "Usaha baru")}</b><small>${esc(d.hp)} · pendaftaran belum selesai</small></span><span class="go">${ic("go")}</span></button>`).join("");
  const ada = list.length || dd.length;
  setView(`${back()}
  <div class="ph"><h1>Pelaku usaha</h1><p>${list.length ? "Ketuk nama usaha untuk mengisi data hari ini. Untuk usaha lain, masukkan nomor HP di bawah." : dd.length ? "Ketuk untuk melanjutkan pendaftaran. Untuk usaha lain, masukkan nomor HP di bawah." : "Masukkan nomor HP Anda. Cukup sekali saja, besok aplikasi langsung membuka form harian."}</p>${tombolPanduan()}</div>
  ${dd.length ? `<h2 class="lbl">Lanjutkan pendaftaran</h2><div class="roles akuns" id="drafDaftar">${drafs}</div>` : ""}
  ${list.length ? `<h2 class="lbl">Usaha di HP ini</h2><div class="roles akuns" id="usahaHp">${items}</div>` : ""}
  ${ada ? `<h2 class="lbl">Usaha lain</h2>` : ""}
  <form id="mf" class="grp" novalidate autocomplete="off">
    <label class="f" data-f="hp">Nomor HP pelaku usaha<span class="h">Nomor yang dipakai waktu mendaftar. Boleh nomor anak atau keluarga.</span><input name="hp" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="08xxxxxxxxxx"><span class="em" role="alert"></span></label>
    ${pesan ? `<div class="err" role="alert">${esc(pesan)}</div>` : ""}
    <button class="btn" id="mfb" style="margin-bottom:14px">Lanjut</button>
  </form>`);
  const f = $("#mf");
  f.onsubmit = e => { e.preventDefault(); lanjutHp(f.hp.value); };
  f.hp.oninput = () => { const w = $('[data-f="hp"]', f); w.classList.remove("bad"); };
}
async function lanjutHp(raw) {
  const hp = G.normHp(raw), w = $('[data-f="hp"]');
  if (!G.hpValid(hp) || !/^[\d\s\-+().]+$/.test(String(raw).trim())) {
    if (w) { w.classList.add("bad"); $(".em", w).textContent = "Nomor HP belum benar. Contoh: 081234567890"; }
    buzz(40); return;
  }
  const lokal = getList().filter(a => a.no_hp && G.normHp(a.no_hp) === hp);
  if (!C.APPS_SCRIPT_URL || !navigator.onLine) return vPilih(hp, lokal, [], C.APPS_SCRIPT_URL ? "offline" : "lokal");
  const t = ++routeToken;
  vLoading("Mencari usaha dengan nomor " + hp + "…");
  const res = await getJSON({ action: "cari", hp }, 12000);
  if (t !== routeToken) return;
  if (!res) return vPilih(hp, lokal, [], "gagal");
  if (!Array.isArray(res.usaha)) return vPilih(hp, lokal, [], "lama");   // server versi lama: belum bisa mencari
  vPilih(hp, lokal, res.usaha.filter(u => u && isKode(u.kode)), "ok");
}
// st: ok | gagal (server tidak menjawab) | offline | lama (server belum diperbarui) | lokal (tanpa server)
function vPilih(hp, lokal, server, st) {
  const ada = {}, calon = [];
  server.forEach(u => { if (!ada[u.kode]) { ada[u.kode] = 1; calon.push({ kode: u.kode, nama_usaha: u.nama_usaha || "", dari: "server" }); } });
  lokal.forEach(a => { const id = aidOf(a); if (!ada[id] && !(a.kode && ada[a.kode])) { ada[id] = 1; calon.push(Object.assign({ dari: "lokal" }, a)); } });
  if (!calon.length && (st === "ok" || st === "lama" || st === "lokal")) return vIdentitas(hp);   // nomor baru: langsung daftar
  screen = "pilih";
  const info = {
    ok: calon.length === 1 ? "Usaha Anda sudah terdaftar dengan nomor ini. Ketuk namanya untuk lanjut." : "Ada beberapa usaha dengan nomor ini. Ketuk usaha Anda.",
    gagal: "Belum bisa memeriksa ke server, mungkin sinyalnya lemah. Coba lagi sebentar. Kalau usaha ini belum pernah didaftarkan, langsung daftar saja.",
    offline: "Sedang tidak ada sinyal. Kalau usaha ini sudah pernah didaftarkan dari HP lain, tunggu ada sinyal dulu lalu coba lagi, supaya tidak terdaftar dua kali.",
    lama: "", lokal: ""
  }[st];
  setView(`${back()}<div class="who"><span>Nomor ${esc(hp)}</span><button type="button" class="lnk" data-act="ganti">Ganti nomor</button></div>
  <div class="ph"><h1>${calon.length ? "Pilih usaha" : "Daftarkan usaha"}</h1>${info ? `<p>${esc(info)}</p>` : ""}</div>
  ${calon.length ? `<div class="roles akuns">${calon.map((c, i) => `<button type="button" class="role akun" data-calon="${i}"><span class="tile">${ic("store")}</span><span><b>${esc(c.nama_usaha || c.email || "Usaha")}</b><small>${esc(c.dari === "server" ? "Terdaftar" : "Tersimpan di HP ini")}</small></span><span class="go">${ic("go")}</span></button>`).join("")}</div>` : ""}
  ${st === "gagal" || st === "offline" ? `<button type="button" class="btn" id="cobaLagi" style="margin-top:16px">Coba lagi</button>` : ""}
  <button type="button" class="btn sec" id="daftarBaru" style="margin-top:12px">${calon.length ? "Daftarkan usaha lain dengan nomor ini" : "Daftarkan usaha baru"}</button>`);
  $$("[data-calon]").forEach(b => { b.onclick = () => pakaiUsaha(calon[Number(b.dataset.calon)], hp); });
  const cl = $("#cobaLagi"); if (cl) cl.onclick = () => lanjutHp(hp);
  $("#daftarBaru").onclick = () => vIdentitas(hp);
}
async function pakaiUsaha(c, hp) {
  let a;
  if (c.dari === "lokal") { a = Object.assign({}, c); delete a.dari; }
  else {
    const lama = getList().find(x => x.kode === c.kode);
    a = Object.assign({ email: "", nama_pelaku: "", no_hp: hp }, lama || {}, { kode: c.kode, nama_usaha: c.nama_usaha || (lama && lama.nama_usaha) || "" });
    const m = getM(c.kode); m.identitas = true; setM(c.kode, m);   // sudah terdaftar di server
  }
  simpanAkun(a);
  const t = ++routeToken;
  vLoading("Membuka data usaha…");
  await cekServer(a);
  if (t !== routeToken) return;
  vMerchant();
}
// Masuk otomatis: usaha terakhir diingat, jadi hari berikutnya langsung ke form harian.
async function enterMerchant(token) {
  if (!akun) return vMasuk();
  const a = akun;
  if (!getM(aidOf(a)).identitas && C.APPS_SCRIPT_URL && navigator.onLine) {
    vLoading("Memeriksa data usaha…");
    await cekServer(a);
    if (token !== routeToken) return;
    return vMerchant();
  }
  vMerchant();
  // cek di latar belakang: sudah mengisi hari ini dari perangkat lain?
  cekServer(a).then(ok => {
    if (ok && token === routeToken && akun && screen === "form" && getM(aidOf(akun)).kar[today()] !== undefined) vMerchant();
  });
}
function vMerchant() {
  if (!akun) return vMasuk();
  const m = getM(aidOf(akun));
  if (!m.identitas) return vIdentitas(akun.no_hp || "");
  if (m.kar[today()] !== undefined) return vDone("pelaku", true);
  return vKarakteristik();
}
function vIdentitas(hp) {
  const lama = akun && !getM(aidOf(akun)).identitas ? akun : null;   // usaha di HP ini yang belum mengisi identitas (mis. akun Gmail lama)
  const did = "ident:" + (lama ? aidOf(lama) : "hp:" + G.normHp(hp || ""));
  formShell("Identitas usaha", "Cukup diisi sekali, hanya di hari pertama.", S_IDENT, data => {
    // satu kolom rincian: makanan/minuman/rokok atau barang/jasa
    data.jenis_usaha_rinci = data.jenis_dijual || data.jenis_barang_jasa || "";
    delete data.jenis_dijual; delete data.jenis_barang_jasa;
    const a = { kode: G.kodeUsaha(data.no_hp, data.nama_usaha), email: lama ? lama.email || "" : "", nama_usaha: data.nama_usaha, nama_pelaku: data.nama_pelaku, no_hp: data.no_hp };
    const rec = enqueue("identitas", a, data);
    if (!rec) return false;
    simpanAkun(a, lama ? aidOf(lama) : null);
    const m = getM(a.kode); m.identitas = true; setM(a.kode, m);
    if (m.kar[today()] !== undefined) return vDone("pelaku", true);
    vKarakteristik(true);
  }, { step: 1, who: lama ? labelAkun(lama) : (hp ? "Nomor " + G.normHp(hp) : ""), btn: "Lanjut", busy: "Memproses…", draft: did,
    again: () => vIdentitas(hp), prefill: hp ? { no_hp: G.normHp(hp) } : null });
}
function vKarakteristik(first) {
  const a = akun;
  const rupiah = n => "Rp " + fmtRp(n);
  formShell("Karakteristik usaha", (first ? "Identitas sudah tersimpan. " : "") + "Isi sekali setiap hari, paling pas menjelang tutup.", S_KAR, data => {
    const cur = akun || a;
    const rec = enqueue("karakteristik", cur, data);
    if (!rec) return false;
    const id = aidOf(cur), m = getM(id); m.kar[rec.date] = 1; setM(id, m);
    vDone("pelaku");
  }, Object.assign({
    who: labelAkun(a), draft: "kar:" + aidOf(a) + ":" + today(), again: () => vKarakteristik(first),
    confirm: d => {
      const warns = [];
      if (d.pendapatan_harian > d.omzet_harian) warns.push("Pendapatan lebih besar dari omzet. Biasanya pendapatan lebih kecil, karena omzet masih dikurangi biaya. Coba cek lagi.");
      if (d.pengeluaran_harian > d.omzet_harian) warns.push("Pengeluaran hari ini lebih besar dari omzet. Kalau memang sedang rugi, tidak apa-apa.");
      [["omzet_harian", "Omzet"], ["pendapatan_harian", "Pendapatan"], ["pengeluaran_harian", "Pengeluaran"]].forEach(x => {
        if (d[x[0]] > 20000000) warns.push(x[1] + " di atas Rp 20 juta sehari. Coba cek lagi jumlah nolnya.");
      });
      if (d.jumlah_transaksi > 2000) warns.push("Lebih dari 2.000 transaksi dalam sehari. Benar begitu?");
      if (d.omzet_harian === 0 && d.jumlah_transaksi > 0) warns.push("Omzet Rp 0, tapi ada transaksi. Coba cek lagi.");
      if (d.omzet_harian > 0 && d.jumlah_transaksi === 0) warns.push("Ada omzet, tapi jumlah transaksinya 0. Coba cek lagi.");
      return { title: "Simpan data hari ini?", sub: "Cek dulu angka dan tulisannya. Setelah disimpan, data tidak bisa diubah lagi dari aplikasi.", ok: "Ya, simpan", warns,
        rows: [["Omzet hari ini", rupiah(d.omzet_harian), kataRp(d.omzet_harian)], ["Pendapatan", rupiah(d.pendapatan_harian), kataRp(d.pendapatan_harian)],
          ["Jumlah transaksi", d.jumlah_transaksi + " transaksi"], ["Pekerja", d.tk_dibayar + " digaji, " + d.tk_tidak_dibayar + " tidak digaji"],
          ["Total pengeluaran", rupiah(d.pengeluaran_harian), kataRp(d.pengeluaran_harian)]] };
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
  return `<div class="qrp" id="qrp">${svg ? `<div class="q" id="qrq" title="Ketuk untuk memperbesar">${svg}</div>` : ""}<div><b>QR Code form pengunjung</b><p>Arahkan kamera HP ke kode ini untuk membuka form pengunjung.</p><small>${esc(url)}</small><div class="qa"><button type="button" class="mini" data-act="copy">Salin tautan</button>${share}</div></div></div>`;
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
  formShell("Form pengunjung", C.BATAS_PENGUNJUNG_PER_HARI ? "Cukup diisi sekali sehari." : "Isi sesuai jawaban pengunjung.", S_PENG, data => {
    data.dom_kecamatan = data.kec_bt || data.kec_kota || data.kec_lain || "";
    delete data.kec_bt; delete data.kec_kota; delete data.kec_lain;
    const rec = enqueue("pengunjung", null, data);
    if (!rec) return false;
    const v = ls.get("gsmp_vis", {}); v[rec.date] = 1; ls.set("gsmp_vis", v);
    vDone("pengunjung");
  }, { pre: qrPanel(), draft: "peng:" + today(), again: vPengunjung,
    check: d => ((Number(d.lama_jam) || 0) * 60 + (Number(d.lama_menit) || 0)) > 0 ? [] : [{ k: "lama_menit", l: "Lama di bazar", msg: "belum diisi, tidak boleh 0 jam 0 menit" }],
    // konfirmasi hanya bila angkanya janggal (kemungkinan salah ketik nol)
    confirm: d => {
      const warns = [];
      if (d.pg_total > 5000000) warns.push("Total pengeluaran di atas Rp 5 juta. Coba cek lagi jumlah nolnya.");
      if (d.nilai_produk_lokal > 5000000) warns.push("Belanja produk lokal di atas Rp 5 juta. Coba cek lagi jumlah nolnya.");
      if (d.nilai_produk_lokal > d.pg_total) warns.push("Belanja produk lokal lebih besar dari total pengeluaran. Coba cek lagi.");
      if (!warns.length) return null;
      return { title: "Periksa angka pengeluaran", sub: "Pastikan jumlah nolnya benar sebelum disimpan.", ok: "Sudah benar, simpan", warns,
        rows: [["Total pengeluaran", "Rp " + fmtRp(d.pg_total), kataRp(d.pg_total)]].concat(d.nilai_produk_lokal ? [["Produk lokal", "Rp " + fmtRp(d.nilai_produk_lokal), kataRp(d.nilai_produk_lokal)]] : []) };
    } });
  bindQr();
}
function confettiHtml() {
  if (LITE) return "";
  const cols = ["#c8102e", "#e8475c", "#c7c7cc", "#ff9aa8", "#a50d25", "#e5e5ea"];   // merah putih
  let s = "";
  for (let i = 0; i < 18; i++) s += `<i style="--x:${Math.round(Math.random() * 100)}%;--c:${cols[i % 6]};--d:${(Math.random() * 0.5).toFixed(2)}s;--dx:${Math.round(Math.random() * 160 - 80)}px;--r:${Math.round(Math.random() * 540 - 270)}deg"></i>`;
  return `<div class="confetti" aria-hidden="true">${s}</div>`;
}
function doneHtml(role, already) {
  const again = role === "pengunjung" && !C.BATAS_PENGUNJUNG_PER_HARI && !already;
  const s = syncState();
  return `<div class="done">${already ? "" : confettiHtml()}<div class="ring${already ? " lock" : ""}"><div class="disc"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div></div>
  <h2>${already ? "Sudah mengisi hari ini" : "Terima kasih"}</h2>
  <p>${already ? "Form ini cukup diisi sekali sehari. " : "Data Anda sudah tersimpan. "}${role === "pelaku" ? "Sampai jumpa besok, jangan lupa isi lagi ya." : (already ? "" : "Selamat menikmati Gebyar Semarak Merah Putih.")}</p>
  <div class="syncline ${s.cls}" id="syncNote">${s.html}</div>
  ${role === "pelaku" && !already ? kartuIngat() : ""}
  ${again ? '<button class="btn" data-go="pengunjung">Isi untuk pengunjung berikutnya</button>' : ""}
  ${role === "pelaku" ? '<button class="btn sec" data-act="ganti">Isi untuk usaha lain</button>' : ""}
  <button class="btn sec" data-go="">Kembali ke beranda</button></div>`;
}
function vDone(role, already) {
  screen = "done";
  setView(`${role === "pelaku" ? brand(labelAkun(akun)) : ""}${doneHtml(role, already)}`);
  if (!already) { buzz(30); updStatus(); }
}

/* ---------- Panduan pengisian ---------- */
let asalPanduan = "";   // layar sebelum panduan dibuka, untuk tombol Kembali
let ulangForm = null, kembaliForm = null, ruteLalu = "";   // form yang sedang terbuka: dibuka lagi (dengan drafnya) sepulang dari panduan
const PANDUAN = [
  { id: "mulai", untuk: "pelaku", j: "Pelaku usaha: hari pertama", isi: `<ol>
    <li>Ketuk <b>Pelaku usaha</b> di halaman depan.</li>
    <li>Ketik nomor HP Anda, lalu ketuk <b>Lanjut</b>. Boleh pakai nomor anak atau keluarga, asal nomornya tetap sama setiap hari.</li>
    <li>Isi <b>data usaha</b>: nama, jenis usaha, asal, dan lainnya. Ini cukup sekali saja.</li>
    <li>Setelah itu isi <b>data hari ini</b>, lalu ketuk <b>Simpan</b>. Selesai.</li></ol>` },
  { id: "harian", untuk: "pelaku", j: "Hari-hari berikutnya", isi: `<ul>
    <li>Buka aplikasi seperti biasa. Form data hari ini langsung muncul, tidak perlu ketik nomor HP lagi.</li>
    <li>Isi <b>sekali sehari</b>. Paling pas menjelang tutup, supaya angka jualan hari itu sudah lengkap.</li>
    <li>Kalau sudah mengisi, muncul tulisan <b>Sudah mengisi hari ini</b>. Besok bisa isi lagi.</li></ul>` },
  { id: "arti", untuk: "pelaku", j: "Arti setiap isian data harian", isi: `<dl>
    <dt>Omzet hari ini</dt><dd>Semua uang yang masuk dari penjualan hari ini, belum dikurangi apa pun. Contoh: laku 50 mangkuk bakso seharga Rp 15.000, omzetnya Rp 750.000.</dd>
    <dt>Pendapatan bersih</dt><dd>Untungnya saja, yaitu omzet dikurangi modal dan biaya hari ini. Contoh: omzet Rp 750.000, belanja bahan Rp 300.000, upah Rp 100.000, sewa Rp 50.000. Pendapatan bersihnya Rp 300.000.</dd>
    <dt>Jumlah transaksi</dt><dd>Berapa kali ada pembeli yang membayar. Satu orang beli 3 porsi lalu bayar sekali, dihitung 1.</dd>
    <dt>Pekerja yang digaji</dt><dd>Orang yang membantu jualan hari ini dan mendapat upah.</dd>
    <dt>Pekerja tidak digaji</dt><dd>Orang yang ikut membantu tanpa upah, misalnya anggota keluarga.</dd>
    <dt>Upah pekerja</dt><dd>Uang yang dibayarkan ke pekerja untuk hari ini. Kalau tidak ada, tulis 0.</dd>
    <dt>Bahan baku</dt><dd>Belanja bahan untuk dagangan hari ini, misalnya daging, tepung, minyak, atau gelas plastik. Kalau tidak ada, tulis 0.</dd>
    <dt>Biaya operasional</dt><dd>Sewa lapak, pulsa atau internet, listrik, parkir, dan kebersihan untuk hari ini. Yang tidak ada biarkan kosong.</dd>
    <dt>Rencana berjualan di bazar</dt><dd>Berapa hari Anda berencana ikut bazar ini, dari awal sampai selesai.</dd>
    <dt>Metode pengumpulan data</dt><dd>Pilih <b>Pengisian mandiri</b> kalau Anda isi sendiri. Pilih <b>Wawancara langsung</b> kalau petugas BPS yang mengisikan.</dd></dl>` },
  { id: "cek", untuk: "pelaku", j: "Cek angka sebelum menyimpan", isi: `<ul>
    <li>Di bawah setiap isian rupiah muncul tulisan angkanya, misalnya <i>Dua juta lima ratus ribu rupiah</i>. Baca sekali supaya jumlah nolnya pas.</li>
    <li>Sebelum tersimpan, muncul ringkasan. Kalau ada yang keliru, ketuk <b>Periksa lagi</b>.</li>
    <li>Data yang sudah disimpan tidak bisa diubah dari aplikasi. Kalau terlanjur salah, kabari petugas BPS.</li></ul>` },
  { id: "ganti", untuk: "pelaku", j: "Ganti HP, atau satu HP untuk beberapa usaha", isi: `<ul>
    <li><b>HP baru atau aplikasi terhapus:</b> buka aplikasi, lalu ketik nomor HP yang sama. Usaha Anda akan ditemukan, jadi tidak perlu isi data usaha lagi. Langkah ini butuh sinyal.</li>
    <li><b>Satu HP untuk beberapa usaha</b> (misalnya HP anak atau HP petugas): ketuk <b>Ganti usaha</b> di bagian atas form, lalu pilih usahanya atau ketik nomor HP usaha lain.</li></ul>` },
  { id: "pengunjung", untuk: "pengunjung", j: "Untuk pengunjung", isi: `<ul>
    <li>Ketuk <b>Pengunjung</b> di halaman depan, atau arahkan kamera HP ke kode QR di lokasi bazar.</li>
    <li>Nama boleh dikosongkan.</li>
    <li><b>Datang bersama berapa orang:</b> hitung semua, termasuk Anda. Kalau datang sendiri, isi 1.</li>
    <li><b>Sudah berapa kali datang:</b> hitung bersama hari ini. Kalau baru pertama kali, isi 1.</li>
    <li><b>Uang yang dibelanjakan:</b> perkiraan uang yang Anda keluarkan di bazar hari ini, misalnya untuk makan, belanja, ongkos, dan parkir.</li>
    <li>Form pengunjung cukup diisi sekali sehari.</li></ul>` },
  { id: "sinyal", untuk: "", j: "Kalau tidak ada sinyal", isi: `<ul>
    <li>Tetap isi dan simpan seperti biasa. Data disimpan dulu di HP.</li>
    <li>Begitu ada sinyal, data terkirim sendiri. Tidak perlu isi ulang.</li>
    <li>Kalau di pojok kanan atas ada tombol <b>belum terkirim</b>, ketuk tombol itu saat ada sinyal untuk mengirim sekarang.</li>
    <li>Jangan hapus data browser atau hapus aplikasi sebelum semua data terkirim.</li></ul>` },
  { id: "ingat", untuk: "pelaku", j: "Pengingat harian", isi: `<ul>
    <li>Setelah menyimpan data, aplikasi bisa menawarkan pengingat. Ketuk <b>Nyalakan pengingat</b>, lalu pilih <b>Izinkan</b>.</li>
    <li>Kalau data hari itu belum diisi, HP akan memunculkan pemberitahuan. Jamnya diatur sendiri oleh HP, jadi bisa berbeda-beda.</li>
    <li>Pengingat ini hanya bisa di HP Android yang aplikasinya sudah dipasang di layar utama. Di iPhone belum bisa.</li></ul>` },
  { id: "bantuan", untuk: "", j: "Butuh bantuan?", isi: `<p>Tanya saja petugas BPS di lokasi bazar. Petugas juga bisa membantu mengisikan.</p>` }
];
function vPanduan() {
  screen = "panduan";
  const buka = asalPanduan === "pengunjung" ? "pengunjung" : asalPanduan === "pelaku-usaha" ? (akun ? "arti" : "mulai") : "";
  setView(`<button class="back" data-go="${esc(asalPanduan)}">${ic("go")} ${asalPanduan ? "Kembali" : "Beranda"}</button>
  <div class="ph"><h1>Cara mengisi</h1><p>Ketuk judul di bawah untuk membaca penjelasannya.</p></div>
  <div class="pand">${PANDUAN.map(b => `<details id="p-${b.id}"${b.id === buka ? " open" : ""}><summary>${esc(b.j)}</summary><div class="pi">${b.isi}</div></details>`).join("")}</div>
  <button class="btn sec" data-go="${esc(asalPanduan)}" style="margin-top:16px">${asalPanduan ? "Kembali mengisi" : "Kembali ke beranda"}</button>`);
}

/* ---------- Pengingat harian (notifikasi) ----------
   Halaman menyimpan ringkasan status ke cache "gsmp-status"; service worker membacanya saat Chrome menjalankan
   Periodic Background Sync, lalu memunculkan pemberitahuan bila ada usaha yang belum mengisi hari ini.
   Hanya untuk aplikasi yang sudah dipasang di Android (Chrome); waktunya ditentukan browser. */
const ingatBisa = () => "serviceWorker" in navigator && "Notification" in window && "caches" in window &&
  typeof ServiceWorkerRegistration !== "undefined" && "periodicSync" in ServiceWorkerRegistration.prototype;
const ingatAktif = () => ls.get("gsmp_ingat", 0) === 1 && "Notification" in window && Notification.permission === "granted";
function statusIngat() {
  try {
    if (!("caches" in window)) return;
    const usaha = getList().map(a => Object.keys(getM(aidOf(a)).kar).sort().pop() || "");
    const st = { ingat: ingatAktif(), usaha, t: Date.now() };
    caches.open("gsmp-status").then(async c => {
      const lama = await c.match("status").then(r => r ? r.json() : null).catch(() => null);
      if (lama && lama.diingatkan) st.diingatkan = lama.diingatkan;   // jangan sampai diingatkan dua kali sehari
      await c.put("status", new Response(JSON.stringify(st), { headers: { "Content-Type": "application/json" } }));
    }).catch(() => { });
  } catch (e) { /* abaikan */ }
}
async function daftarIngat() {
  const r = await navigator.serviceWorker.ready;
  await r.periodicSync.register("gsmp-ingat", { minInterval: 12 * 3600 * 1000 });
}
async function nyalakanIngat() {
  let izin = Notification.permission;
  if (izin !== "granted") { try { izin = await Notification.requestPermission(); } catch (e) { izin = "denied"; } }
  if (izin !== "granted") {
    ls.set("gsmp_ingat_tunda", Date.now() + 7 * 864e5);
    toast("Pengingat tidak dinyalakan karena izin pemberitahuan tidak diberikan.");
    return false;
  }
  ls.set("gsmp_ingat", 1); statusIngat();
  try { await daftarIngat(); toast("Pengingat sudah menyala. HP akan mengingatkan kalau data hari itu belum diisi."); }
  catch (e) { toast("Pengingat menyala setelah aplikasi dipasang di layar utama. Ketuk \"Pasang aplikasi\" di halaman depan."); }
  return true;
}
function kartuIngat() {
  if (!ingatBisa() || ls.get("gsmp_ingat", 0) === 1 && Notification.permission === "granted") return "";
  if (Notification.permission === "denied" || Date.now() < ls.get("gsmp_ingat_tunda", 0)) return "";
  return `<div class="ingat" id="ingat"><span class="tile">${ic("bell")}</span><div><b>Mau diingatkan setiap hari?</b><p>HP akan memberi tahu kalau data hari itu belum diisi.</p>
  <div class="qa"><button type="button" class="btn" data-act="ingat-ya">Nyalakan pengingat</button><button type="button" class="btn sec" data-act="ingat-nanti">Nanti saja</button></div></div></div>`;
}

/* ---------- Router ---------- */
let routeToken = 0;
function route() {
  let raw = (location.hash || "").replace(/^#\/?/, "");
  if (raw === "pedagang") { raw = "pelaku-usaha"; history.replaceState(null, "", "#pelaku-usaha"); } // tautan lama
  const h = raw === "pelaku-usaha" || raw === "pengunjung" || raw === "panduan" ? raw : "";
  if (perluMuatUlang && h !== "panduan" && muatUlangBilaAman(true)) return;   // versi baru menunggu: pasang saat pindah layar
  const dariPanduan = ruteLalu === "panduan"; ruteLalu = h;
  if (h !== "panduan") asalPanduan = h;
  document.body.dataset.view = h || "home";
  const token = ++routeToken;
  window.scrollTo(0, 0);
  if (h !== "panduan") {
    const f = kembaliForm; kembaliForm = null;
    if (f && dariPanduan && f.h === h) return f.fn();   // kembali ke form yang sama, isian dipulihkan dari draf
  }
  if (h === "pelaku-usaha") return enterMerchant(token);
  if (h === "pengunjung") return vPengunjung();
  if (h === "panduan") return vPanduan();
  vHome();
}
document.addEventListener("click", async e => {
  const cur = (location.hash || "").replace(/^#\/?/, "");
  if (e.target.closest("[data-act=ganti]")) {          // ganti usaha / nomor: kembali ke layar masuk (usaha lain tetap tersimpan)
    flushDraft(); tutupAkun();
    if (cur === "pelaku-usaha") route(); else location.hash = "pelaku-usaha";
    return;
  }
  const pl = e.target.closest("[data-act=pilih]");
  if (pl) {
    bukaAkun(pl.dataset.id);
    if (cur === "pelaku-usaha") route(); else location.hash = "pelaku-usaha";
    return;
  }
  const dl = e.target.closest("[data-act=daftar]");
  if (dl) { ++routeToken; tutupAkun(); vIdentitas(dl.dataset.hp); return; }   // lanjutkan pendaftaran yang terputus
  if (e.target.closest("[data-act=copy]")) { toast(await copyText(appUrl()) ? "Tautan form pengunjung disalin." : "Tautan tidak bisa disalin otomatis. Silakan salin dari tulisan di bawah kode QR."); return; }
  if (e.target.closest("[data-act=share]")) { try { await navigator.share({ title: "Gebyar Semarak Merah Putih", text: "Isi form pengunjung bazar", url: appUrl() }); } catch (err) { /* dibatalkan */ } return; }
  if (e.target.closest("[data-act=ingat-ya]")) { const k = $("#ingat"); if (k) k.remove(); nyalakanIngat(); return; }
  if (e.target.closest("[data-act=ingat-nanti]")) { ls.set("gsmp_ingat_tunda", Date.now() + 3 * 864e5); const k = $("#ingat"); if (k) k.remove(); return; }
  const b = e.target.closest("[data-go]");
  if (!b) return;
  flushDraft();   // isian yang belum disimpan tetap ada saat kembali dari panduan
  if (b.dataset.go === "panduan") kembaliForm = screen === "form" && ulangForm ? { h: cur, fn: ulangForm } : null;
  const g = b.dataset.go;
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
// Dibuka dari ikon aplikasi atau tautan utama di HP yang sudah punya usaha: langsung ke form harian pelaku usaha.
else if (!location.hash && akun) history.replaceState(null, "", location.pathname + location.search + "#pelaku-usaha");

/* ---------- Mulai ---------- */
function setHH() { const t = $("#top"); if (t) document.documentElement.style.setProperty("--hh", t.offsetHeight + "px"); }
addEventListener("resize", setHH); addEventListener("load", setHH); setHH();
if (window.ResizeObserver && $("#top")) new ResizeObserver(setHH).observe($("#top"));   // tinggi header berubah saat tombol "belum terkirim" muncul
// Data usaha yang sempat ditolak karena masalah pengiriman (server atau berkas aplikasi versi lama, mis. "email tidak valid"
// sebelum Apps Script diperbarui): buka lagi agar terkirim otomatis.
const ULANG = /email tidak valid|kode usaha tidak valid/i;
const perluUlang = r => r.err && !r.email && r.type !== "pengunjung" && ULANG.test(r.err);
if (getQ().some(perluUlang)) setQ(getQ().map(r => perluUlang(r) ? Object.assign({}, r, { err: "", fails: 0 }) : r));
updStatus(); route(); sync(); armRetry(); reconcile(); if (getQ().length) regSync();
statusIngat();
if (ingatAktif() && ingatBisa()) daftarIngat().catch(() => { });   // daftar ulang tiap dibuka (mis. setelah aplikasi baru dipasang)

/* ---------- Service worker & pembaruan ---------- */
if ("serviceWorker" in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  // Versi baru aktif: muat ulang sendiri bila aman. Saat sedang mengetik, layar konfirmasi terbuka, atau data sedang dikirim,
  // tunggu sampai pengguna pindah layar atau membuka aplikasi lagi (tombol "Versi baru, muat ulang" tetap tersedia).
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) { perluMuatUlang = true; muatUlangBilaAman(); } });
  navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.type === "outbox") reconcile(); });
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
}
}
})();
