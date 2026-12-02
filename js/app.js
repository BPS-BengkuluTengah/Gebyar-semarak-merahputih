(() => {
"use strict";
const C = window.APP_CONFIG || {};
const $ = (s, r = document) => r.querySelector(s);
const view = $("#view");
const p2 = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(16).slice(2));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ls = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v))
};
const deviceId = ls.get("gsmp_device") || (() => { const i = uuid(); ls.set("gsmp_device", i); return i; })();
const LOGO = "assets/logo-bps.svg";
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
const JENIS = ["Makanan dan minuman", "Rokok / tembakau", "Bukan makanan dan minuman, rokok/tembakau (barang/jasa)"];
const PEKERJAAN = ["Petani / nelayan", "Pedagang / wiraswasta", "PNS / TNI / Polri", "Karyawan swasta", "Guru / dosen", "Pelajar / mahasiswa", "Ibu rumah tangga", "Buruh", "Pensiunan", "Belum / tidak bekerja", "Lainnya"];
const S_IDENT = [
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: today },
  { k: "nama_pelaku", l: "Nama pelaku usaha", t: "text", req: 1, h: "Dikodekan saat rilis; hanya untuk administrasi internal." },
  { k: "nama_usaha", l: "Nama usaha", t: "text", req: 1 },
  { k: "jenis_usaha", l: "Jenis usaha", t: "select", o: JENIS, req: 1 },
  { k: "kegiatan_usaha", l: "Kegiatan usaha", t: "textarea", req: 1, h: "Jelaskan kegiatan usaha yang dilakukan." },
  { g: "Asal pemilik usaha" },
  { k: "asal_desa", l: "Desa", t: "text", req: 1, half: 1 },
  { k: "asal_kecamatan", l: "Kecamatan", t: "text", req: 1, half: 1 },
  { k: "asal_kabupaten", l: "Kabupaten", t: "text", req: 1, half: 1 },
  { k: "asal_provinsi", l: "Provinsi", t: "text", req: 1, half: 1 },
  { g: "Kontak & domisili" },
  { k: "no_hp", l: "No. HP", t: "tel", req: 1, h: "Untuk verifikasi dan konfirmasi data." },
  { k: "asal_domisili", l: "Asal domisili", t: "text", req: 1, h: "Wilayah tempat tinggal saat ini." },
  { k: "lama_usaha", l: "Lama usaha (tahun)", t: "number", step: "0.5", min: 0, req: 1 }
];
const S_KAR = [
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: today },
  { k: "rencana_lama_usaha", l: "Rencana lama usaha di bazar (hari)", t: "number", min: 1, req: 1 },
  { g: "Tenaga kerja" },
  { k: "tk_reguler", l: "Pekerja reguler (orang)", t: "number", min: 0, req: 1, half: 1 },
  { k: "tk_tambahan", l: "Pekerja tambahan (orang)", t: "number", min: 0, req: 1, half: 1 },
  { g: "Pendapatan & omzet" },
  { k: "pendapatan_harian", l: "Pendapatan per hari (Rp)", t: "money", req: 1 },
  { k: "omzet_harian", l: "Omzet harian bazar UMKM (Rp/hari)", t: "money", req: 1 },
  { k: "omzet_total_bazar", l: "Total omzet bazar (akumulasi, Rp)", t: "readonly", calc: "totalOmzet" },
  { k: "jumlah_transaksi", l: "Jumlah transaksi per hari", t: "number", min: 0, req: 1 },
  { g: "Pengeluaran" },
  { k: "pengeluaran_harian", l: "Total pengeluaran harian (Rp)", t: "money", req: 1 },
  { g: "Biaya operasional (Rp)" },
  { k: "op_sewa_lahan", l: "Sewa lahan", t: "money", half: 1 },
  { k: "op_internet", l: "Internet", t: "money", half: 1 },
  { k: "op_listrik", l: "Listrik", t: "money", half: 1 },
  { k: "op_parkir", l: "Parkir", t: "money", half: 1 },
  { k: "op_kebersihan", l: "Kebersihan", t: "money", half: 1 },
  { g: "Biaya usaha (Rp)" },
  { k: "bu_bahan_baku", l: "Bahan baku", t: "money", half: 1 },
  { k: "bu_sewa", l: "Sewa", t: "money", half: 1 },
  { k: "bu_transportasi", l: "Transportasi", t: "money", half: 1 },
  { k: "bu_upah", l: "Upah", t: "money", half: 1 },
  { k: "bu_operasional", l: "Operasional lainnya", t: "money", half: 1 },
  { g: "Lainnya" },
  { k: "metode_pembayaran", l: "Metode pembayaran", t: "checks", o: ["Tunai (cash)", "Transfer / QRIS / bank"], req: 1 },
  { k: "metode_pengumpulan", l: "Metode pengumpulan data", t: "select", o: ["Wawancara langsung", "Pengisian mandiri"], def: "Wawancara langsung", req: 1 }
];
const S_PENG = [
  { k: "tanggal", l: "Tanggal", t: "readonly", auto: today },
  { k: "nama", l: "Nama lengkap", t: "text", req: 1 },
  { k: "jenis_kelamin", l: "Jenis kelamin", t: "radio", o: ["Laki-laki", "Perempuan"], req: 1 },
  { k: "umur", l: "Umur (tahun)", t: "number", min: 1, max: 120, req: 1 },
  { g: "Domisili" },
  { k: "dom_desa", l: "Desa", t: "text", req: 1, half: 1 },
  { k: "dom_kecamatan", l: "Kecamatan", t: "text", req: 1, half: 1 },
  { k: "dom_kabupaten", l: "Kabupaten / kota", t: "text", req: 1 },
  { k: "pekerjaan", l: "Pekerjaan", t: "select", o: PEKERJAAN, req: 1 },
  { g: "Kunjungan" },
  { k: "ukuran_rombongan", l: "Ukuran rombongan (orang)", t: "number", min: 1, req: 1, half: 1 },
  { k: "frekuensi_kunjungan", l: "Frekuensi kunjungan (kali)", t: "number", min: 1, req: 1, half: 1 },
  { k: "lama_jam", l: "Lama kunjungan (jam)", t: "number", min: 0, half: 1, req: 1 },
  { k: "lama_menit", l: "Lama kunjungan (menit)", t: "number", min: 0, max: 59, half: 1, req: 1 },
  { g: "Pengeluaran selama di bazar (Rp)" },
  { k: "pg_makan_minum", l: "Makanan & minuman", t: "money", half: 1 },
  { k: "pg_belanja", l: "Belanja produk UMKM", t: "money", half: 1 },
  { k: "pg_transport", l: "Transportasi", t: "money", half: 1 },
  { k: "pg_parkir", l: "Parkir", t: "money", half: 1 },
  { k: "pg_lainnya", l: "Lainnya", t: "money", half: 1 },
  { k: "pg_total", l: "Total pengeluaran (Rp)", t: "readonly", calc: "sumPeng" },
  { g: "Penilaian" },
  { k: "beli_produk_lokal", l: "Membeli produk UMKM lokal?", t: "radio", o: ["Ya", "Tidak"], req: 1 },
  { k: "nilai_produk_lokal", l: "Nilai pembelian produk lokal (Rp)", t: "money" },
  { k: "kepuasan", l: "Kepuasan", t: "radio", o: ["Sangat puas", "Puas", "Kurang puas", "Tidak puas"], req: 1 },
  { k: "tujuan", l: "Tujuan berkunjung", t: "checks", o: ["Menonton acara / hiburan", "Belanja / bazar UMKM / pasar murah", "Jalan-jalan", "Lainnya"], req: 1 }
];

/* ---------- Form renderer ---------- */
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
  const hint = f.h ? `<span class="h">${esc(f.h)}</span>` : "";
  const lab = esc(f.l) + (f.req ? " *" : "");
  const nm = `name="${f.k}"`;
  let ctl;
  switch (f.t) {
    case "readonly": ctl = `<input ${nm} readonly value="${esc(f.auto ? f.auto() : "")}">`; break;
    case "textarea": ctl = `<textarea ${nm} rows="3" ${f.req ? "required" : ""}></textarea>`; break;
    case "select": ctl = `<select ${nm} ${f.req ? "required" : ""}><option value="">— pilih —</option>${f.o.map(o => `<option ${o === f.def ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`; break;
    case "radio": case "checks": {
      const type = f.t === "radio" ? "radio" : "checkbox";
      return `<div class="f" data-grp="${f.k}"><div class="t">${lab}</div><div class="opts">${f.o.map(o => `<label><input type="${type}" name="${f.k}" value="${esc(o)}">${esc(o)}</label>`).join("")}</div></div>`;
    }
    case "money": ctl = `<input ${nm} type="text" inputmode="numeric" data-money placeholder="0" ${f.req ? "required" : ""}>`; break;
    case "number": ctl = `<input ${nm} type="number" inputmode="decimal" ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""} ${f.step ? `step="${f.step}"` : 'step="any"'} ${f.req ? "required" : ""}>`; break;
    default: ctl = `<input ${nm} type="${f.t}" ${f.req ? "required" : ""} autocomplete="off">`;
  }
  return `<label class="f">${lab}${hint}${ctl}</label>`;
}
const rp = v => Number(String(v ?? "").replace(/\D/g, "")) || 0;
const num = v => { const n = Number(String(v ?? "").replace(/[^\d.-]/g, "")); return isFinite(n) ? n : 0; };
function collect(form, schema) {
  const data = {}, errs = [];
  for (const f of schema) {
    if (f.g) continue;
    let v;
    if (f.t === "radio") v = (form.querySelector(`input[name="${f.k}"]:checked`) || {}).value || "";
    else if (f.t === "checks") v = [...form.querySelectorAll(`input[name="${f.k}"]:checked`)].map(i => i.value).join("; ");
    else { const el = form.elements[f.k]; v = el ? el.value.trim() : ""; }
    if (f.req && !v) errs.push(f.l);
    data[f.k] = f.t === "number" && v !== "" ? num(v) : (f.t === "money" && v !== "") || (f.t === "readonly" && f.calc) ? rp(v) : v;
  }
  return { data, errs };
}
function bindForm(form, extra = {}) {
  form.addEventListener("input", e => {
    const t = e.target;
    if (t.dataset && t.dataset.money !== undefined) {
      const d = t.value.replace(/\D/g, "");
      t.value = d ? Number(d).toLocaleString("id-ID") : "";
    }
    recalc(form, extra);
  });
  recalc(form, extra);
}
function recalc(form, extra) {
  const g = k => rp((form.elements[k] || {}).value);
  const set = (k, v) => { if (form.elements[k]) form.elements[k].value = v.toLocaleString("id-ID"); };
  if (form.elements.pg_total) set("pg_total", ["pg_makan_minum", "pg_belanja", "pg_transport", "pg_parkir", "pg_lainnya"].reduce((a, k) => a + g(k), 0));
  if (form.elements.omzet_total_bazar) set("omzet_total_bazar", (extra.prevOmzet || 0) + g("omzet_harian"));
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
function locBox() {
  return `<div class="loc" id="locBox">${ic("pin")}<span id="locTxt">Mengambil lokasi otomatis…</span><button type="button" id="locRetry" hidden>Coba lagi</button></div>`;
}
async function startLoc() {
  const txt = $("#locTxt"), box = $("#locBox"), btn = $("#locRetry");
  if (!txt) return;
  box.className = "loc"; txt.textContent = "Mengambil lokasi otomatis…"; btn.hidden = true;
  loc = await getLoc();
  if (!$("#locTxt")) return;
  if (loc) { box.className = "loc ok"; txt.textContent = `Lokasi tercatat (akurasi ±${loc.acc} m)`; btn.hidden = true; }
  else { box.className = "loc bad"; txt.textContent = "Lokasi belum tersedia. Aktifkan GPS dan izinkan akses lokasi."; btn.hidden = false; btn.onclick = startLoc; }
}

/* ---------- Penyimpanan & antrean ---------- */
const getQ = () => ls.get("gsmp_queue", []);
const setQ = q => { ls.set("gsmp_queue", q); updStatus(); };
function enqueue(type, email, data) {
  const rec = { id: uuid(), type, date: today(), ts: new Date().toISOString(), email: email || "", device: deviceId, lat: loc ? loc.lat : "", lng: loc ? loc.lng : "", acc: loc ? loc.acc : "", data };
  const q = getQ(); q.push(rec); setQ(q);
  sync();
  return rec;
}
let syncing = false;
async function sync(manual) {
  if (syncing || !navigator.onLine || !C.APPS_SCRIPT_URL) { if (manual) toast(!C.APPS_SCRIPT_URL ? "URL Apps Script belum diatur" : "Sedang offline"); return; }
  syncing = true;
  try {
    for (const rec of getQ()) {
      let j;
      try {
        const r = await fetch(C.APPS_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(rec) });
        j = await r.json();
      } catch { break; }
      if (j && (j.ok || j.status === "duplicate")) setQ(getQ().filter(x => x.id !== rec.id));
      else { rec.err = (j && j.message) || "ditolak"; }
    }
  } finally { syncing = false; updStatus(); }
}
async function serverStatus(email) {
  if (!C.APPS_SCRIPT_URL || !navigator.onLine) return null;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`${C.APPS_SCRIPT_URL}?action=status&email=${encodeURIComponent(email)}`, { signal: ctl.signal });
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}
function updStatus() {
  const on = navigator.onLine;
  document.body.classList.toggle("offline", !on);
  $("#netTxt").textContent = on ? "Online" : "Offline — data disimpan di perangkat";
  const n = getQ().length, b = $("#pendingBtn");
  b.hidden = n === 0; b.textContent = `${n} data belum terkirim`;
}
function toast(m) { alert(m); }
$("#pendingBtn").onclick = () => sync(true);
addEventListener("online", () => { updStatus(); sync(); });
addEventListener("offline", updStatus);

/* ---------- State pedagang ---------- */
const mKey = e => "gsmp_m_" + e.toLowerCase();
const getM = e => ls.get(mKey(e), { identitas: false, kar: {} });
const setM = (e, m) => ls.set(mKey(e), m);
const validEmail = e => /^[^\s@]+@(gmail|googlemail)\.com$/i.test(e);

/* ---------- Tampilan ---------- */
let deferredInstall = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; const b = $("#installBtn"); if (b) b.hidden = false; });
const brand = sub => sub ? `<div class="who"><span>${esc(sub)}</span><button type="button" class="lnk" data-act="logout">Ganti akun</button></div>` : "";
const back = () => `<button class="back" data-go="">${ic("go")} Beranda</button>`;

function vHome() {
  view.innerHTML = `
  <section class="hero">
    <img src="${LOGO}" alt="Logo BPS">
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

/* --- Pedagang --- */
let emailSession = "";
function vLogin() {
  const saved = ls.get("gsmp_email", "");
  view.innerHTML = `${back()}
  <div class="ph"><h1>Masuk pedagang</h1><p>Gunakan akun Gmail Anda. Email dipakai sebagai ID unik pedagang.</p></div>
  <div class="panel pad"><div id="gbtn" style="margin-bottom:12px"></div>
    <form id="lf"><label class="f">Gmail<input name="email" type="email" inputmode="email" autocomplete="email" placeholder="nama@gmail.com" value="${esc(saved)}" required></label>
    <div class="err" id="le"></div><button class="btn">Lanjut</button></form></div>`;
  $("#lf").onsubmit = async e => {
    e.preventDefault();
    const em = e.target.email.value.trim().toLowerCase();
    if (!validEmail(em)) { $("#le").textContent = "Masukkan alamat Gmail yang valid (@gmail.com)."; return; }
    await loginAs(em);
  };
  initGoogle();
}
async function loginAs(em) {
  emailSession = em; ls.set("gsmp_email", em);
  const m = getM(em);
  const s = await serverStatus(em);
  if (s && s.ok) {
    if (s.identitas) m.identitas = true;
    (s.tanggal_kar || []).forEach(d => { if (!m.kar[d]) m.kar[d] = m.kar[d] || 0; });
    setM(em, m);
  }
  vMerchant();
}
function initGoogle() {
  if (!C.GOOGLE_CLIENT_ID || !navigator.onLine) return;
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = () => {
    google.accounts.id.initialize({ client_id: C.GOOGLE_CLIENT_ID, callback: r => {
      try { const pl = JSON.parse(atob(r.credential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); if (pl.email) loginAs(pl.email.toLowerCase()); } catch { }
    } });
    google.accounts.id.renderButton($("#gbtn"), { theme: "outline", size: "large", text: "signin_with", locale: "id" });
  };
  document.head.appendChild(s);
}
function vMerchant() {
  if (!emailSession) return vLogin();
  const m = getM(emailSession);
  if (!m.identitas) return vIdentitas();
  if (m.kar[today()] !== undefined) return vDone("pedagang", true);
  return vKarakteristik();
}
function formShell(title, sub, schema, extra, onSubmit, o = {}) {
  const steps = o.step ? `<div class="steps">${[1, 2].map(n => `<i class="${n <= o.step ? "on" : ""}"></i>`).join("")}</div><p class="stepl">Langkah ${o.step} dari 2</p>` : "";
  view.innerHTML = `${back()}${brand(emailSession)}
  <div class="ph"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${steps}${o.pre || ""}${locBox()}
  <div class="panel"><form id="ff" novalidate>${renderFields(schema)}<div class="err" id="fe"></div></form></div>
  <p class="hint" style="margin:10px 2px 0">Kolom bertanda * wajib diisi.</p>
  <div class="bar"><button class="btn" id="sb" form="ff">Simpan</button></div>`;
  const form = $("#ff");
  bindForm(form, extra);
  startLoc();
  form.onsubmit = async e => {
    e.preventDefault();
    const { data, errs } = collect(form, schema);
    if (errs.length) { $("#fe").textContent = "Lengkapi: " + errs.join(", "); $("#fe").scrollIntoView({ block: "center" }); return; }
    $("#sb").disabled = true;
    if (!loc) loc = await getLoc(5000);
    onSubmit(data);
  };
}
function vIdentitas() {
  formShell("Identitas usaha", "Diisi satu kali saja, pada hari pertama.", S_IDENT, {}, data => {
    enqueue("identitas", emailSession, data);
    const m = getM(emailSession); m.identitas = true; m.profil = { nama_usaha: data.nama_usaha }; setM(emailSession, m);
    vKarakteristik(true);
  }, { step: 1 });
}
function vKarakteristik(first) {
  const m = getM(emailSession);
  const prev = Object.values(m.kar).reduce((a, b) => a + rp(b), 0);
  formShell("Karakteristik usaha", (first ? "Identitas tersimpan. " : "") + "Diisi satu kali setiap hari.", S_KAR, { prevOmzet: prev }, data => {
    enqueue("karakteristik", emailSession, data);
    m.kar[today()] = data.omzet_harian; setM(emailSession, m);
    vDone("pedagang");
  }, first ? { step: 2 } : {});
}

/* --- Pengunjung --- */
function appUrl() {
  const base = C.PUBLIC_URL || (location.origin + location.pathname.replace(/index\.html$/, ""));
  return base + (base.includes("?") ? "&" : "?") + "role=pengunjung";
}
function qrSvg(text) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}
function qrPanel() {
  const url = appUrl();
  return `<div class="panel qrp" id="qrp"><div class="q" id="qrq" title="Ketuk untuk memperbesar">${qrSvg(url)}</div><div><b>QR Code form pengunjung</b><p>Pindai dengan kamera HP untuk membuka form ini.</p><small>${esc(url)}</small></div></div>`;
}
function vPengunjung() {
  const limited = C.BATAS_PENGUNJUNG_PER_HARI && ls.get("gsmp_vis", {})[today()];
  if (limited) { view.innerHTML = `${back()}<div class="ph"><h1>Form pengunjung</h1></div>${qrPanel()}${doneHtml("pengunjung", true)}`; bindQr(); return; }
  formShell("Form pengunjung", "Diisi satu kali per hari.", S_PENG, {}, data => {
    enqueue("pengunjung", "", data);
    const v = ls.get("gsmp_vis", {}); v[today()] = 1; ls.set("gsmp_vis", v);
    vDone("pengunjung");
  }, { pre: qrPanel() });
  bindQr();
}
function bindQr() { const q = $("#qrq"); if (q) q.onclick = () => $("#qrp").classList.toggle("big"); }
function doneHtml(role, already) {
  return `<div class="panel done"><div class="ring">${ic("check")}</div><h2>${already ? "Sudah mengisi hari ini" : "Terima kasih"}</h2>
  <p>${already ? "Form hanya dapat diisi sekali dalam sehari. " : "Data Anda tersimpan. "}${role === "pedagang" ? "Silakan kembali besok untuk mengisi karakteristik usaha harian." : "Selamat menikmati Gebyar Semarak Merah Putih."}</p>
  ${navigator.onLine ? "" : '<p class="hint">Anda sedang offline. Data akan terkirim otomatis saat tersambung.</p>'}
  <button class="btn sec" data-go="">Kembali ke beranda</button></div>`;
}
function vDone(role, already) {
  view.innerHTML = `${role === "pedagang" ? brand(emailSession) : ""}${doneHtml(role, already)}`;
}

/* ---------- Router ---------- */
function route() {
  const h = (location.hash || "#").slice(1);
  document.body.dataset.view = h || "home";
  window.scrollTo(0, 0);
  if (h === "pedagang") return emailSession ? vMerchant() : vLogin();
  if (h === "pengunjung") return vPengunjung();
  vHome();
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-act=logout]")) { emailSession = ""; vLogin(); return; }
  const b = e.target.closest("[data-go]");
  if (!b) return;
  const g = b.dataset.go;
  if (location.hash === "#" + g || (!g && !location.hash)) route(); else location.hash = g;
});
addEventListener("hashchange", route);
const q = new URLSearchParams(location.search);
if (q.get("role") === "pengunjung") history.replaceState(null, "", location.pathname + "#pengunjung");
updStatus(); route(); sync();
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
})();
