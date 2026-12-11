/**
 * Gebyar Semarak Merah Putih: server Google Apps Script (versi 6).
 *
 * SATU-SATUNYA kode server untuk aplikasi survei DAN dashboard web (Vercel, ?action=dashboard).
 * Jangan menempel Kode.gs dari repo lain ke proyek ini: kode lama (versi 4) mewajibkan email sehingga kiriman
 * pelaku usaha yang memakai nomor HP ditolak, dan pembaruan rekap/dashboard/peta berhenti (terjadi 9-10 Des 2026).
 * File whatsapp.gs (pengingat WA via Fonnte) tetap terpisah di proyek yang sama.
 *
 * MEMASANG / MEMPERBARUI (urutannya penting):
 *  1. Di spreadsheet: Ekstensi > Apps Script. Hapus semua kode lama, tempel SELURUH isi berkas ini, lalu Simpan.
 *  2. Pilih fungsi `setup` di samping tombol Jalankan, lalu klik Jalankan. Izinkan akses bila diminta.
 *     Lihat Log eksekusi: semua baris harus OK. setup tidak menghapus data apa pun. Yang dilakukan:
 *       - menambah kolom baru di sebelah kanan (kode usaha dan wilayah baku),
 *       - mengisi kolom baru itu untuk data lama,
 *       - membuat sheet Rekap_Harian dan Dashboard,
 *       - membuat sheet Peta_Lokasi (peta sebaran stan + peta satelit diperbesar per usaha),
 *       - memasang pembaruan otomatis rekap, dashboard, dan peta tiap 10 menit.
 *  3. Terapkan > Kelola deployment > ikon pensil > Versi: Versi baru > Terapkan. URL aplikasi web tetap sama.
 *  Cek: buka URL /exec di browser, harus tampil "v":6.
 *
 * Tidak ada data ganda:
 *   identitas     : satu per kode usaha (dibuat dari nomor HP + nama usaha)
 *   karakteristik : satu per kode usaha per tanggal (kiriman aplikasi lama yang memakai email dipetakan ke kode usahanya)
 *   pengunjung    : satu per perangkat per tanggal (bila batas aktif), kalau tidak satu per id
 */
var VERSION = 6;
var APP_URL = 'https://bps-bengkulutengah.github.io/Gebyar-semarak-merahputih/';
// cols = urutan kolom isian; kolom yang belum ada ditambahkan di kanan (kolom lama tidak pernah digeser atau dihapus).
var SHEETS = {
  identitas: {
    name: 'Identitas_Usaha',
    cols: ['nama_pelaku', 'nama_usaha', 'jenis_usaha', 'jenis_usaha_rinci', 'kegiatan_usaha', 'asal_desa', 'asal_kabupaten',
           'no_hp', 'asal_domisili', 'lama_usaha', 'asal_kabupaten_lain', 'asal_kabupaten_baku', 'kode_usaha']
  },
  karakteristik: {
    name: 'Karakteristik_Usaha',
    cols: ['rencana_lama_usaha', 'tk_dibayar', 'tk_tidak_dibayar', 'pendapatan_harian', 'omzet_harian', 'jumlah_transaksi',
           'biaya_tenaga_kerja', 'biaya_produksi', 'op_sewa_lapak', 'op_internet', 'op_listrik', 'op_parkir', 'op_kebersihan',
           'op_total', 'pengeluaran_harian', 'metode_pembayaran', 'metode_pengumpulan', 'kode_usaha']
  },
  pengunjung: {
    name: 'Pengunjung',
    cols: ['nama', 'jenis_kelamin', 'umur', 'dom_desa', 'dom_kecamatan', 'dom_kabupaten', 'pekerjaan', 'ukuran_rombongan',
           'frekuensi_kunjungan', 'lama_jam', 'lama_menit', 'pg_makan_minum', 'pg_belanja', 'pg_transport', 'pg_parkir',
           'pg_lainnya', 'pg_total', 'beli_produk_lokal', 'nilai_produk_lokal', 'kepuasan', 'tujuan',
           'dom_kabupaten_lain', 'dom_kabupaten_baku', 'dom_kecamatan_baku']
  }
};
var COMMON = ['id', 'kunci', 'diterima', 'tanggal', 'waktu_input', 'email', 'perangkat', 'lat', 'lng', 'akurasi_m'];
var TURUNAN = ['kode_usaha', 'asal_kabupaten_baku', 'dom_kabupaten_baku', 'dom_kecamatan_baku'];   // selalu dihitung server
var MAX_BODY = 30000;
var REKAP = 'Rekap_Harian', DASH = 'Dashboard', PETA = 'Peta_Lokasi';

/* ===================== Menerima data ===================== */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (x) { return out({ ok: false, status: 'busy', message: 'server sibuk, coba lagi' }); }
  try {
    var raw = e && e.postData ? e.postData.contents : '';
    if (!raw || raw.length > MAX_BODY) return out({ ok: false, status: 'invalid', message: 'data tidak valid' });
    var r = JSON.parse(raw);
    normalize_(r);
    var bad = validate_(r);
    if (bad) return out({ ok: false, status: 'invalid', message: bad });
    r.email = r.email ? canon_(r.email) : '';
    r.kode = validKode_(r.kode) ? String(r.kode) : '';

    var cfg = SHEETS[r.type];
    var sh = getSheet_(cfg.name);
    var data = {};
    Object.keys(r.data).forEach(function (k) { if (/^[a-z0-9_]{1,40}$/.test(k) && TURUNAN.indexOf(k) < 0) data[k] = r.data[k]; });
    var kunci = lengkapi_(r, data);
    var headers = ensureHeaders_(sh, COMMON.concat(cfg.cols, Object.keys(data)));
    var last = sh.getLastRow();
    if (last > 1 && sudahAda_(sh, headers, last, r, kunci, data)) return out({ ok: true, status: 'duplicate', kode: data.kode_usaha || '' });
    var base = { id: r.id, kunci: kunci, diterima: new Date(), tanggal: r.date, waktu_input: r.ts, email: r.email,
                 perangkat: r.device, lat: r.lat, lng: r.lng, akurasi_m: r.acc };
    var row = headers.map(function (h) { return cell_(h in base ? base[h] : (h in data ? data[h] : '')); });
    if (last + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
    sh.getRange(last + 1, 1, 1, row.length).setValues([row]);
    tandaiBerubah_();
    return out({ ok: true, status: 'saved', kode: data.kode_usaha || '' });
  } catch (err) {
    try { logError_(String(err), e && e.postData ? e.postData.contents : ''); } catch (x) {}
    return out({ ok: false, status: 'error', message: String(err) });
  } finally { lock.releaseLock(); }
}

/** Mengisi kolom turunan (kode usaha, wilayah baku) dan mengembalikan kunci anti-ganda. */
function lengkapi_(r, data) {
  if (r.type === 'identitas') {
    var kode = r.kode || kodeUsaha_(data.no_hp, data.nama_usaha);
    data.kode_usaha = kode;
    data.asal_kabupaten_baku = bakuKab_(data.asal_kabupaten, '', data.asal_desa);
    return kode;
  }
  if (r.type === 'karakteristik') {
    var k = r.kode || (r.email ? kodeDariEmail_(r.email) : '');
    data.kode_usaha = k;
    return k ? k + '|' + r.date : r.email + '|' + r.date;
  }
  data.dom_kabupaten_baku = bakuKab_(data.dom_kabupaten, data.dom_kecamatan, data.dom_desa);
  data.dom_kecamatan_baku = bakuKec_(data.dom_kecamatan, data.dom_kabupaten_baku);
  return r.batas === false ? r.id : r.device + '|' + r.date;
}

/** Apakah data ini sudah tercatat (id sama, kunci sama, atau usaha/tanggal yang sama)? */
function sudahAda_(sh, headers, last, r, kunci, data) {
  var vals = sh.getRange(2, 1, last - 1, headers.length).getValues();
  var cId = headers.indexOf('id'), cK = headers.indexOf('kunci'), cKode = headers.indexOf('kode_usaha'),
      cTgl = headers.indexOf('tanggal'), cEm = headers.indexOf('email'), cHp = headers.indexOf('no_hp'), cNm = headers.indexOf('nama_usaha');
  var emailUsaha = null;   // email akun lama milik usaha ini (dibaca hanya bila perlu)
  for (var i = 0; i < vals.length; i++) {
    var v = vals[i];
    if (unq_(v[cId]) === String(r.id)) return true;
    if (unq_(v[cK]).replace(/\|'/g, '|') === kunci) return true;      // kunci lama bisa memuat apostrof di tengah
    var rk = cKode >= 0 ? unq_(v[cKode]) : '', re = cEm >= 0 ? canon_(unq_(v[cEm])) : '';
    if (r.type === 'identitas') {
      if (!validKode_(rk) && (unq_(v[cHp]) || unq_(v[cNm]))) rk = kodeUsaha_(unq_(v[cHp]), unq_(v[cNm]));   // baris lama belum dirapikan
      if (rk === data.kode_usaha) return true;
      if (r.email && re === r.email) return true;   // satu akun Gmail lama = satu usaha
    } else if (r.type === 'karakteristik') {
      if (cTgl < 0 || fmt_(v[cTgl]) !== r.date) continue;
      if (data.kode_usaha && rk === data.kode_usaha) return true;
      if (r.email && re === r.email) return true;
      if (data.kode_usaha && !validKode_(rk) && re) {   // baris aplikasi lama (email) yang kode usahanya belum terisi
        if (emailUsaha === null) {
          emailUsaha = {};
          var be = indeks_().byEmail;
          Object.keys(be).forEach(function (em) { if (be[em] === data.kode_usaha) emailUsaha[em] = 1; });
        }
        if (emailUsaha[re]) return true;
      }
    }
  }
  return false;
}

/* ===================== Membaca status (GET) =====================
 *  (tanpa parameter)        → ping + versi
 *  ?action=cari&hp=08...    → usaha yang terdaftar dengan nomor HP itu (kode + nama usaha saja)
 *  ?action=akun&kode=U-...  → apakah identitas ada + tanggal karakteristik yang sudah diisi
 *  ?action=status&email=... → (aplikasi lama) sama seperti akun, berdasarkan email, plus kode usahanya
 *  ?action=dashboard        → data statistik untuk dashboard web, tanpa kolom yang bisa mengenali orang
 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.action === 'dashboard') return out(dataDashboard_());
    if (p.action === 'cari' && p.hp) return out(cariHp_(p.hp));
    if (p.action === 'akun' && validKode_(p.kode)) return out(statusAkun_(String(p.kode), ''));
    if (p.action === 'status' && p.email) return out(statusAkun_('', canon_(p.email)));
  } catch (err) {
    try { logError_('GET ' + String(err), JSON.stringify(p)); } catch (x) {}
    return out({ ok: false, status: 'error', message: String(err) });
  }
  return out({ ok: true, app: 'Gebyar Semarak Merah Putih', v: VERSION });
}
function cariHp_(hp) {
  var n = normHp_(hp), res = { ok: true, v: VERSION, usaha: [] };
  if (!/^0\d{8,13}$/.test(n)) return res;
  indeks_().usaha.forEach(function (u) { if (u.no_hp === n) res.usaha.push({ kode: u.kode, nama_usaha: u.nama_usaha }); });
  return res;
}
function statusAkun_(kode, email) {
  var ix = indeks_();
  if (!kode && email) kode = ix.byEmail[email] || '';
  var u = kode ? ix.byKode[kode] : null, tgl = {};
  if (u) Object.keys(u.tanggal).forEach(function (t) { tgl[t] = 1; });
  if (ix.K) {
    var kK = ix.K.col('kode_usaha'), kE = ix.K.col('email'), kT = ix.K.col('tanggal');
    ix.K.rows.forEach(function (v) {
      var rk = unq_(v[kK]), re = kE >= 0 ? canon_(unq_(v[kE])) : '';
      if ((kode && rk === kode) || (email && re === email)) { var t = fmt_(v[kT]); if (t) tgl[t] = 1; }
    });
  }
  return { ok: true, v: VERSION, identitas: !!u, ada: !!u, kode: kode, nama_usaha: u ? u.nama_usaha : '', tanggal_kar: Object.keys(tgl).sort() };
}

/** Daftar usaha terdaftar (unik per kode) + tanggal karakteristik masing-masing. */
function indeks_() {
  var I = baca_(SHEETS.identitas.name), K = baca_(SHEETS.karakteristik.name);
  var usaha = [], byKode = {}, byEmail = {};
  if (I) {
    var cK = I.col('kode_usaha'), cH = I.col('no_hp'), cN = I.col('nama_usaha'), cP = I.col('nama_pelaku'), cE = I.col('email'),
        cJ = I.col('jenis_usaha_rinci'), cB = I.col('asal_kabupaten_baku'), cA = I.col('asal_kabupaten'), cL = I.col('asal_kabupaten_lain'),
        cD = I.col('asal_desa');
    I.rows.forEach(function (v) {
      var hp = unq_(v[cH]), nm = unq_(v[cN]);
      if (!validKode_(unq_(v[cK])) && !hp && !nm) return;   // baris kosong
      var kode = validKode_(unq_(v[cK])) ? unq_(v[cK]) : kodeUsaha_(hp, nm);
      var em = cE >= 0 ? canon_(unq_(v[cE])) : '';
      if (em && !byEmail[em]) byEmail[em] = kode;
      if (byKode[kode]) return;
      var u = { kode: kode, nama_usaha: nm, nama_pelaku: unq_(v[cP]), no_hp: normHp_(hp), email: em, rinci: unq_(v[cJ]),
        kab: asalUsaha_(cB >= 0 ? unq_(v[cB]) : '', cA >= 0 ? unq_(v[cA]) : '', cL >= 0 ? unq_(v[cL]) : '', cD >= 0 ? unq_(v[cD]) : ''), tanggal: {} };
      byKode[kode] = u; usaha.push(u);
    });
  }
  if (K) {
    var kK = K.col('kode_usaha'), kE = K.col('email'), kT = K.col('tanggal');
    K.rows.forEach(function (v) {
      var kode = validKode_(unq_(v[kK])) ? unq_(v[kK]) : (kE >= 0 ? byEmail[canon_(unq_(v[kE]))] || '' : '');
      var t = fmt_(v[kT]);
      if (kode && byKode[kode] && t) byKode[kode].tanggal[t] = 1;
    });
  }
  return { usaha: usaha, byKode: byKode, byEmail: byEmail, I: I, K: K };
}
/** Asal kabupaten/kota pelaku usaha untuk rekap: nama baku; luar provinsi ditulis dengan nama daerahnya. */
function asalUsaha_(baku, kab, lain, desa) {
  var k = baku || bakuKab_(kab, '', desa);
  if (k !== LUAR) return k;
  var nm = String(lain || (kab !== LUAR ? kab : '') || '').replace(/^\s+|\s+$/g, '');
  return nm ? 'Luar provinsi (' + judul_(nm.toLowerCase()) + ')' : 'Luar provinsi';
}
function kodeDariEmail_(email) { return indeks_().byEmail[email] || ''; }

/** Isi sheet sebagai { sh, heads, rows, col(nama) } atau null bila belum ada. */
function baca_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) return null;
  var lc = sh.getLastColumn(), lr = sh.getLastRow();
  if (!lc || !lr) return null;
  var heads = sh.getRange(1, 1, 1, lc).getValues()[0].map(function (h) { return String(h); });
  var rows = lr > 1 ? sh.getRange(2, 1, lr - 1, lc).getValues() : [];
  return { sh: sh, heads: heads, rows: rows, col: function (h) { return heads.indexOf(h); } };
}

/* ===================== Kode usaha ===================== */
// SAMA PERSIS dengan js/core.js dan js/app.js: kode yang dihitung di HP (bahkan saat offline) cocok dengan kode di server.
function normHp_(s) {
  var d = String(s == null ? '' : s).replace(/\D/g, '');
  if (d.indexOf('62') === 0) d = '0' + d.slice(2); else if (d.charAt(0) === '8') d = '0' + d;
  return d;
}
function normNama_(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/^\s+|\s+$/g, ''); }
function kodeUsaha_(hp, nama) {
  var s = normHp_(hp) + '|' + normNama_(nama), h = 0x811c9dc5;   // FNV-1a 32 bit
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24); h = h >>> 0; }
  var c = h.toString(36).toUpperCase();
  while (c.length < 7) c = '0' + c;
  return 'U-' + c;
}
function validKode_(k) { return /^U-[0-9A-Z]{7}$/.test(String(k == null ? '' : k)); }

/* ===================== Wilayah baku ===================== */
var LUAR = 'Luar Provinsi Bengkulu';
var KAB = ['Bengkulu Tengah', 'Kota Bengkulu', 'Bengkulu Selatan', 'Bengkulu Utara', 'Kaur', 'Kepahiang', 'Lebong', 'Mukomuko',
           'Rejang Lebong', 'Seluma'];
var KEC = {
  'Bengkulu Tengah': ['Bang Haji', 'Karang Tinggi', 'Merigi Kelindang', 'Merigi Sakti', 'Pagar Jati', 'Pematang Tiga', 'Pondok Kelapa',
                      'Pondok Kubang', 'Semidang Lagan', 'Taba Penanjung', 'Talang Empat'],
  'Kota Bengkulu': ['Gading Cempaka', 'Kampung Melayu', 'Muara Bangkahulu', 'Ratu Agung', 'Ratu Samban', 'Selebar', 'Singaran Pati',
                    'Sungai Serut', 'Teluk Segara']
};
// ibu kota kabupaten yang kadang ditulis di kolom kabupaten
var IBUKOTA = { curup: 'Rejang Lebong', argamakmur: 'Bengkulu Utara', manna: 'Bengkulu Selatan', tais: 'Seluma', bintuhan: 'Kaur',
                tubei: 'Lebong', muaraaman: 'Lebong', karangtinggi: 'Bengkulu Tengah' };
// kelurahan di Kota Bengkulu yang kerap ditulis di kolom kecamatan
var KEL_KOTA = { bentiring: 'Muara Bangkahulu', bentiringpermai: 'Muara Bangkahulu', kandanglimun: 'Muara Bangkahulu',
                 pematanggubernur: 'Muara Bangkahulu', rawamakmur: 'Muara Bangkahulu', panorama: 'Singaran Pati',
                 lingkartimur: 'Singaran Pati', timurindah: 'Singaran Pati', sidomulyo: 'Gading Cempaka' };

/** huruf kecil, tanpa tanda baca dan kata administratif ("Kab.", "Kecamatan", "Desa", ...) */
function bersih_(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(kabupaten|kab|kecamatan|kec|kelurahan|kel|desa|provinsi|prov|indonesia)\b/g, ' ')
    .replace(/\bkrg\b/g, 'karang').replace(/\s+/g, ' ').replace(/^ | $/g, '');
}
function jarak_(a, b) {   // jarak Levenshtein
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  var p = [], i, j;
  for (j = 0; j <= b.length; j++) p[j] = j;
  for (i = 1; i <= a.length; i++) {
    var c = [i];
    for (j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
/** nama dari daftar yang paling mirip (salah ketik kecil, spasi hilang, kata tambahan di belakang), atau '' */
function cocok_(s, daftar) {
  var t = String(s).replace(/ /g, '');
  if (t.length < 3) return '';
  var best = '', bd = 99, tie = false;
  for (var i = 0; i < daftar.length; i++) {
    var d = daftar[i].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (t === d) return daftar[i];
    var dist = jarak_(t, d);
    // "Pondok Kelapa Benteng" (kata tambahan di belakang) atau "Kepahi" (terpotong): dianggap hampir sama
    if ((t.length >= 8 && t.indexOf(d) === 0) || (t.length >= 5 && d.indexOf(t) === 0)) dist = Math.min(dist, 1);
    if (dist < bd) { bd = dist; best = daftar[i]; tie = false; } else if (dist === bd) tie = true;
  }
  var batas = t.length >= 8 ? 2 : (t.length >= 5 ? 1 : 0);
  return bd <= batas && !tie ? best : '';
}
function judul_(s) { return String(s).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }

/** Kabupaten/kota baku. kec dan desa dipakai untuk menebak tulisan "Bengkulu" saja. */
function bakuKab_(kab, kec, desa) {
  var raw = String(kab == null ? '' : kab).replace(/^\s+|\s+$/g, '');
  if (!raw) return '';
  if (raw === LUAR || KAB.indexOf(raw) >= 0) return raw;
  var kota = /\bkota\b/.test(raw.toLowerCase().replace(/[^a-z0-9]+/g, ' '));
  var s = bersih_(raw).replace(/\bkota\b/g, ' ').replace(/\s+/g, ' ').replace(/^ | $/g, '');
  var t = s.replace(/ /g, '');
  if (!t) return kota ? 'Kota Bengkulu' : '';
  if (t === 'benteng') return 'Bengkulu Tengah';
  if (jarak_(t, 'bengkulu') <= 1) {
    if (kota) return 'Kota Bengkulu';
    // hanya "Bengkulu": bila kecamatan/desanya di Bengkulu Tengah, anggap Bengkulu Tengah; selain itu Kota Bengkulu
    if (cocok_(bersih_(kec), KEC['Bengkulu Tengah']) || cocok_(bersih_(desa), KEC['Bengkulu Tengah'])) return 'Bengkulu Tengah';
    return 'Kota Bengkulu';
  }
  if (jarak_(t, 'kotabengkulu') <= 2) return 'Kota Bengkulu';
  var lain = KAB.filter(function (k) { return k !== 'Kota Bengkulu'; });
  var m = cocok_(s, lain);
  if (m) return m;
  if (t.indexOf('tengah') >= 0 && t.charAt(0) === 'b') return 'Bengkulu Tengah';
  if (IBUKOTA[t]) return IBUKOTA[t];
  if (cocok_(s, KEC['Bengkulu Tengah'])) return 'Bengkulu Tengah';   // nama kecamatan ditulis di kolom kabupaten
  if (cocok_(s, KEC['Kota Bengkulu'])) return 'Kota Bengkulu';
  return LUAR;
}
/** Kecamatan baku: dicocokkan dengan daftar kecamatan Bengkulu Tengah dan Kota Bengkulu; lainnya dirapikan huruf besarnya. */
function bakuKec_(kec, kabBaku) {
  var s = bersih_(kec);
  if (!s) return '';
  var t = s.replace(/ /g, ''), bt = KEC['Bengkulu Tengah'], kt = KEC['Kota Bengkulu'];
  if (kabBaku === 'Bengkulu Tengah') return cocok_(s, bt) || cocok_(s, kt) || KEL_KOTA[t] || judul_(s);
  if (kabBaku === 'Kota Bengkulu') return cocok_(s, kt) || KEL_KOTA[t] || cocok_(s, bt) || judul_(s);
  return judul_(s);
}

/* ===================== Utilitas ===================== */
/** Aplikasi mengirim teks berawalan apostrof (agar Sheets menyimpannya sebagai teks). Buang dulu sebelum diperiksa. */
function unq_(v) { return typeof v === 'string' ? v.replace(/^'/, '') : (v === null || v === undefined ? '' : String(v)); }
function normalize_(r) {
  if (!r || typeof r !== 'object') return;
  ['id', 'date', 'ts', 'email', 'kode', 'device'].forEach(function (k) { if (typeof r[k] === 'string') r[k] = r[k].replace(/^'/, ''); });
  if (r.data && typeof r.data === 'object') {
    Object.keys(r.data).forEach(function (k) { if (typeof r.data[k] === 'string') r.data[k] = r.data[k].replace(/^'/, ''); });
  }
}
function validate_(r) {
  if (!r || typeof r !== 'object') return 'format salah';
  if (!SHEETS[r.type]) return 'tipe tidak dikenal';
  if (!r.id || String(r.id).length > 80) return 'id tidak valid';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date))) return 'tanggal tidak valid';
  if (!r.device || String(r.device).length > 80) return 'perangkat tidak valid';
  if (!r.data || typeof r.data !== 'object' || Object.keys(r.data).length > 80) return 'data tidak valid';
  if (r.type !== 'pengunjung') {
    if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.email))) return 'email tidak valid';
    if (!r.email && !validKode_(r.kode)) return 'kode usaha tidak valid';
  }
  return null;
}

/** Gmail tidak membedakan titik dan "+tag": samakan agar satu akun = satu ID (aplikasi versi lama). */
function canon_(e) {
  e = String(e || '').trim().toLowerCase();
  var m = e.match(/^([^@\s]+)@(gmail\.com|googlemail\.com)$/);
  if (!m) return e;
  var local = m[1].split('+')[0].replace(/\./g, '');
  return local ? local + '@gmail.com' : e;
}

/**
 * Semua teks ditulis dengan SATU awalan apostrof (disembunyikan Sheets) supaya tetap berupa teks:
 * nol di depan nomor HP tidak hilang, "2026-12-02" tidak berubah jadi tanggal, dan isian yang
 * diawali = + - @ tidak dijalankan sebagai rumus. Angka tetap disimpan sebagai angka.
 */
function cell_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (Object.prototype.toString.call(v) === '[object Date]') return v;
  return "'" + String(v);
}
function fmt_(d) {
  if (typeof d === 'string') return d.replace(/^'/, '');
  if (Object.prototype.toString.call(d) === '[object Date]') {
    return Utilities.formatDate(d, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  }
  return d === null || d === undefined ? '' : String(d);
}
function getSheet_(name) { var ss = SpreadsheetApp.getActive(); return ss.getSheetByName(name) || ss.insertSheet(name); }
function ensureHeaders_(sh, wanted) {
  var cur = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].filter(String) : [];
  var changed = false;
  wanted.forEach(function (h) {
    if (cur.indexOf(h) < 0) {
      cur.push(h); changed = true;
      if (h === 'diterima') { try { sh.getRange(2, cur.length, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd hh:mm:ss'); } catch (x) {} }
    }
  });
  if (changed) {
    try { if (cur.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), cur.length - sh.getMaxColumns()); } catch (x) {}
    sh.getRange(1, 1, 1, cur.length).setValues([cur]).setFontWeight('bold');
    sh.setFrozenRows(1);
    try { formatSheet_(sh); } catch (x) {}   // kolom baru ikut dirapikan (kosmetik; tak boleh menggagalkan penulisan data)
  }
  return cur;
}
function logError_(msg, payload) {
  var sh = getSheet_('Log_Error');
  if (!sh.getLastRow()) sh.appendRow(['waktu', 'error', 'payload']);
  sh.appendRow([new Date(), String(msg).slice(0, 500), String(payload).slice(0, 2000)]);
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tandaiBerubah_() { try { PropertiesService.getScriptProperties().setProperty('perlu_perbarui', '1'); } catch (x) {} }
function toast_(msg) { try { SpreadsheetApp.getActive().toast(msg, 'Gebyar', 8); } catch (x) {} }

/* ===================== Pemasangan ===================== */
/** Jalankan sekali setelah menempel kode ini (aman dijalankan berulang; tidak menghapus data). */
function setup() {
  var ss = SpreadsheetApp.getActive(), hasil = [];
  try { ss.setSpreadsheetTimeZone('Asia/Jakarta'); } catch (x) {}
  Object.keys(SHEETS).forEach(function (k) {
    var sh = getSheet_(SHEETS[k].name);
    var hs = ensureHeaders_(sh, COMMON.concat(SHEETS[k].cols));
    try { sh.getRange(2, hs.indexOf('diterima') + 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('yyyy-mm-dd hh:mm:ss'); } catch (x) {}
  });
  if (!getSheet_('Log_Error').getLastRow()) getSheet_('Log_Error').appendRow(['waktu', 'error', 'payload']);
  try { hasil = hasil.concat(selfTest()); } catch (x) { hasil.push('selfTest: GAGAL (' + x + ')'); }
  try { isiTurunan_(); hasil.push('Data lama dirapikan (kode usaha dan wilayah baku): OK'); } catch (x) { hasil.push('Merapikan data lama: GAGAL (' + x + ')'); }
  try { rapikanTampilan(); } catch (x) { hasil.push('Merapikan tampilan: GAGAL (' + x + ')'); }
  try {
    var gagal = perbaruiSemua_();
    hasil.push('Rekap_Harian dan Dashboard: ' + (gagal.length ? 'GAGAL (' + gagal.join(' | ') + ')' : 'OK'));
  } catch (x) { hasil.push('Rekap_Harian dan Dashboard: GAGAL (' + x + ')'); }
  try { pasangPemicu_(); hasil.push('Pembaruan otomatis tiap 10 menit: OK'); } catch (x) { hasil.push('Pembaruan otomatis: GAGAL (' + x + ')'); }
  try { urutkanSheet_(); } catch (x) {}
  Logger.log(hasil.join('\n'));
  toast_(hasil.every(function (h) { return / OK$/.test(h); }) ? 'Sistem siap. Semua pemeriksaan OK.' : 'Ada pemeriksaan yang GAGAL. Lihat Log eksekusi.');
  return hasil;
}
function pasangPemicu_() {
  var ada = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'perbaruiOtomatis'; });
  if (!ada) ScriptApp.newTrigger('perbaruiOtomatis').timeBased().everyMinutes(10).create();
}
/** Rekap_Harian dan Dashboard di depan, lalu sheet data. */
function urutkanSheet_() {
  var ss = SpreadsheetApp.getActive(), urut = [DASH, REKAP, PETA];
  for (var i = urut.length - 1; i >= 0; i--) {
    var sh = ss.getSheetByName(urut[i]);
    if (sh) { ss.setActiveSheet(sh); ss.moveActiveSheet(1); }
  }
}

/**
 * Uji mandiri: (1) Google Sheets menyimpan teks berawalan apostrof sebagai teks; (2) kode usaha dan wilayah baku
 * dihitung sama seperti di aplikasi. Hasil di Log eksekusi. Sheet sementara dihapus lagi.
 */
function selfTest() {
  var ss = SpreadsheetApp.getActive(), name = '_uji_sementara', res = [];
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  try {
    sh.getRange(1, 1, 1, 4).setValues([["'0812000123", "'2026-12-02", "'=1+1", 12345]]);
    var v = sh.getRange(1, 1, 1, 4).getValues()[0];
    res.push('No HP tetap teks: ' + (v[0] === '0812000123' ? 'OK' : 'GAGAL (' + v[0] + ')'));
    res.push('Tanggal tetap teks: ' + (v[1] === '2026-12-02' ? 'OK' : 'GAGAL (' + v[1] + ')'));
    res.push('Rumus tidak dijalankan: ' + (v[2] === '=1+1' ? 'OK' : 'GAGAL (' + v[2] + ')'));
    res.push('Angka tetap angka: ' + (typeof v[3] === 'number' ? 'OK' : 'GAGAL'));
  } finally { ss.deleteSheet(sh); }
  var k = kodeUsaha_('0812-3456-7890', 'Warung Budi');
  res.push('Kode usaha sama dengan aplikasi: ' + (k === 'U-0615MFG' && kodeUsaha_('+62 812 3456 7890', 'WARUNG  budi!') === k ? 'OK' : 'GAGAL (' + k + ')'));
  res.push('Wilayah baku: ' + (bakuKab_('KAB. BENGKULU TENGAH') === 'Bengkulu Tengah' && bakuKab_('Bengkulu (Kota)') === 'Kota Bengkulu' &&
    bakuKec_('krg tinggi', 'Bengkulu Tengah') === 'Karang Tinggi' ? 'OK' : 'GAGAL'));
  Logger.log(res.join('\n'));
  return res;
}

/* ===================== Mengisi kolom turunan untuk data lama ===================== */
/**
 * Mengisi kode_usaha (identitas & karakteristik) dan kolom wilayah baku. Data asli tidak diubah: yang ditulis hanya
 * kolom turunan. Aman dijalankan berulang. Juga dijalankan otomatis bersama pembaruan rekap/dashboard.
 */
function isiTurunan_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return 0;
  try {
    var ss = SpreadsheetApp.getActive(), n = 0;
    Object.keys(SHEETS).forEach(function (k) {
      var sh = ss.getSheetByName(SHEETS[k].name);
      if (sh && sh.getLastColumn()) ensureHeaders_(sh, COMMON.concat(SHEETS[k].cols));
    });
    var byEmail = {};
    var I = baca_(SHEETS.identitas.name);
    if (I && I.rows.length) {
      var cK = I.col('kode_usaha'), cH = I.col('no_hp'), cN = I.col('nama_usaha'), cE = I.col('email'),
          cA = I.col('asal_kabupaten'), cD = I.col('asal_desa');
      var kode = [], baku = [];
      I.rows.forEach(function (v) {
        var k = validKode_(unq_(v[cK])) ? unq_(v[cK]) : (unq_(v[cH]) || unq_(v[cN]) ? kodeUsaha_(unq_(v[cH]), unq_(v[cN])) : '');
        kode.push(k); baku.push(bakuKab_(unq_(v[cA]), '', unq_(v[cD])));
        var em = cE >= 0 ? canon_(unq_(v[cE])) : '';
        if (em && !byEmail[em]) byEmail[em] = k;
      });
      n += tulisKolom_(I, 'kode_usaha', kode) + tulisKolom_(I, 'asal_kabupaten_baku', baku);
    }
    var K = baca_(SHEETS.karakteristik.name);
    if (K && K.rows.length) {
      var kK = K.col('kode_usaha'), kE = K.col('email');
      n += tulisKolom_(K, 'kode_usaha', K.rows.map(function (v) {
        var cur = unq_(v[kK]);
        return validKode_(cur) ? cur : (kE >= 0 ? byEmail[canon_(unq_(v[kE]))] || '' : '');
      }));
    }
    var P = baca_(SHEETS.pengunjung.name);
    if (P && P.rows.length) {
      var pk = P.col('dom_kabupaten'), pc = P.col('dom_kecamatan'), pd = P.col('dom_desa'), kab = [], kec = [];
      P.rows.forEach(function (v) {
        var b = bakuKab_(unq_(v[pk]), unq_(v[pc]), unq_(v[pd]));
        kab.push(b); kec.push(bakuKec_(unq_(v[pc]), b));
      });
      n += tulisKolom_(P, 'dom_kabupaten_baku', kab) + tulisKolom_(P, 'dom_kecamatan_baku', kec);
    }
    return n;
  } finally { lock.releaseLock(); }
}
/** Menulis satu kolom turunan bila ada yang berubah, setelah memastikan urutan baris belum diubah sejak dibaca. */
function tulisKolom_(T, name, vals) {
  var c = T.col(name);
  if (c < 0 || !vals.length) return 0;
  var beda = false;
  for (var i = 0; i < vals.length; i++) if (unq_(T.rows[i][c]) !== String(vals[i])) { beda = true; break; }
  if (!beda) return 0;
  var idc = T.col('id');
  if (idc >= 0) {
    var now = T.sh.getRange(2, idc + 1, vals.length, 1).getValues();
    for (var j = 0; j < vals.length; j++) if (unq_(now[j][0]) !== unq_(T.rows[j][idc])) return 0;   // disortir pengguna: coba lagi nanti
  }
  T.sh.getRange(2, c + 1, vals.length, 1).setValues(vals.map(function (x) { return [cell_(x)]; }));
  for (var k = 0; k < vals.length; k++) T.rows[k][c] = vals[k];
  return 1;
}

/* ===================== Rekap harian & dashboard ===================== */
var BLN_ = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
var BULAN_ = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var HARI_ = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
var WARNA_ = ['#c8102e', '#0a5ca8', '#f58220', '#15803d', '#6b5f64', '#fbbf24', '#8b5cf6', '#0d9488'];
function tz_() { return SpreadsheetApp.getActive().getSpreadsheetTimeZone() || 'Asia/Jakarta'; }
function hariIni_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function jamIni_() { return Utilities.formatDate(new Date(), tz_(), 'HH:mm'); }
function tglPendek_(s) { var p = String(s).split('-'); return p.length === 3 ? Number(p[2]) + ' ' + BLN_[Number(p[1]) - 1] : String(s); }
function tglPanjang_(s) {
  var p = String(s).split('-'), d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  return HARI_[d.getDay()] + ', ' + Number(p[2]) + ' ' + BULAN_[Number(p[1]) - 1] + ' ' + p[0];
}

/** Pemicu tiap 10 menit: hanya bekerja bila ada data baru atau hari sudah berganti. */
function perbaruiOtomatis() {
  try { perbaikanSekali_(); } catch (x) { try { logError_('Perbaikan data: ' + x, ''); } catch (y) {} }
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty('perlu_perbarui') !== '1' && p.getProperty('hari_rekap') === hariIni_()) return;
  perbaruiSemua_();
}
function perbaruiSekarang() {
  var err = perbaruiSemua_();
  toast_(err.length ? 'Sebagian gagal diperbarui (lihat sheet Log_Error): ' + err.join(' | ') : 'Rekap harian dan dashboard sudah diperbarui.');
}
function rapikanDataLama() {
  var n = isiTurunan_();
  var err = perbaruiSemua_();
  toast_((n ? 'Kode usaha dan wilayah baku sudah diisi. Kolom data asli tidak diubah.' : 'Data sudah rapi, tidak ada yang perlu diisi.') +
    (err.length ? ' Rekap/dashboard: ' + err.join(' | ') : ''));
}
/** Memperbarui kolom turunan, Rekap_Harian, dan Dashboard. Mengembalikan daftar kegagalan (kosong = semua berhasil). */
function perbaruiSemua_() {
  var p = PropertiesService.getScriptProperties(), err = [];
  p.setProperty('perlu_perbarui', '0');   // data yang masuk selama proses ini akan menandai ulang
  try { isiTurunan_(); } catch (x) { err.push('kolom turunan: ' + x); }
  var ix = indeks_();
  try { ix.bersih = usahaBersih_(ix); tulisBersih_(ix); } catch (x) { err.push('data bersih: ' + x); }
  try { tulisRekap_(ix); } catch (x) { err.push('rekap: ' + x); }
  try { tulisDashboard_(ix); } catch (x) { err.push('dashboard: ' + x); }
  try { tulisPeta_(ix); } catch (x) { err.push('peta: ' + x); }
  p.setProperty('hari_rekap', hariIni_());
  if (err.length) { try { logError_('Pembaruan rekap/dashboard: ' + err.join(' | '), ''); } catch (y) {} }
  return err;
}
function lembar_(name) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  try { sh.getBandings().forEach(function (b) { b.remove(); }); } catch (x) {}
  try { var f = sh.getFilter(); if (f) f.remove(); } catch (x) {}
  return sh;
}
function judulLembar_(sh, judul, sub) {
  sh.getRange(1, 1).setValue(judul).setFontSize(16).setFontWeight('bold').setFontColor('#c8102e');
  sh.getRange(2, 1).setValue(sub).setFontColor('#6b5f64');
  sh.setRowHeight(1, 32);
}
function waUrl_(u) {
  var hp = normHp_(u.no_hp);
  if (!/^0\d{8,13}$/.test(hp)) return '';
  var pesan = 'Halo, Bapak/Ibu ' + (u.nama_pelaku || '') + '. Kami dari BPS Bengkulu Tengah mau mengingatkan, data usaha ' +
    (u.nama_usaha || '') + ' untuk hari ini belum diisi. Bisa diisi lewat tautan ini ya: ' + APP_URL + '#pelaku-usaha\n\nCukup sebentar saja. Terima kasih banyak.';
  return 'https://wa.me/62' + hp.slice(1) + '?text=' + encodeURIComponent(pesan);
}

/* ===================== Peta lokasi ===================== */
/**
 * Sheet Peta_Lokasi: peta sebaran semua stan di atas, lalu satu baris per usaha berisi peta satelit yang diperbesar
 * di titik stannya dan tautan Buka di Google Maps. Lokasi yang dipakai adalah yang paling akurat dari semua kiriman usaha itu.
 * Gambar peta hanya dibuat ulang bila titiknya berubah, jadi pembaruan tiap 10 menit tetap ringan.
 */
var PETA_MAKS_BARU = 60;   // batas gambar baru per pembaruan; sisanya menyusul di pembaruan berikutnya
function perbaruiPeta() {
  var hasil = tulisPeta_(indeks_());
  toast_('Peta lokasi diperbarui: ' + hasil.titik + ' usaha punya titik lokasi' + (hasil.gagal ? ', ' + hasil.gagal + ' gambar peta gagal dibuat (coba lagi nanti)' : '') + '.');
}
function koord_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : NaN;
  var s = unq_(v).replace(/\s/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
/** Titik terbaik (akurasi terkecil) per kode usaha dari sheet identitas dan karakteristik. */
function lokasiUsaha_(ix) {
  var best = {};
  [ix.I, ix.K].forEach(function (T) {
    if (!T) return;
    var cK = T.col('kode_usaha'), cE = T.col('email'), cH = T.col('no_hp'), cN = T.col('nama_usaha'),
        cLa = T.col('lat'), cLn = T.col('lng'), cA = T.col('akurasi_m'), cT = T.col('tanggal');
    if (cLa < 0 || cLn < 0) return;
    T.rows.forEach(function (v) {
      var kode = cK >= 0 && validKode_(unq_(v[cK])) ? unq_(v[cK]) : '';
      if (!kode && cE >= 0) kode = ix.byEmail[canon_(unq_(v[cE]))] || '';
      if (!kode && cH >= 0 && cN >= 0 && unq_(v[cH])) kode = kodeUsaha_(unq_(v[cH]), unq_(v[cN]));
      if (!kode || !ix.byKode[kode]) return;
      var la = koord_(v[cLa]), ln = koord_(v[cLn]), a = cA >= 0 ? koord_(v[cA]) : NaN;
      if (!isFinite(la) || !isFinite(ln) || Math.abs(la) > 90 || Math.abs(ln) > 180 || (la === 0 && ln === 0)) return;
      if (!isFinite(a) || a < 0) a = 9999;
      var b = best[kode];
      if (!b || a <= b.acc) best[kode] = { lat: la, lng: ln, acc: Math.round(a), tgl: cT >= 0 ? fmt_(v[cT]) : '' };
    });
  });
  return best;
}
function gambarPeta_(peta, judul) {
  var blob = peta.getBlob();
  var url = 'data:' + (blob.getContentType() || 'image/png') + ';base64,' + Utilities.base64Encode(blob.getBytes());
  return SpreadsheetApp.newCellImage().setSourceUrl(url).setAltTextTitle(judul).build();
}
function petaTitik_(t, judul) {
  var m = Maps.newStaticMap().setSize(600, 360).setMapType(Maps.StaticMap.Type.HYBRID).setZoom(t.acc <= 60 ? 19 : t.acc <= 200 ? 18 : 16)
    .setCenter(t.lat, t.lng).setMarkerStyle(Maps.StaticMap.MarkerSize.MID, Maps.StaticMap.Color.RED, null).addMarker(t.lat, t.lng);
  return gambarPeta_(m, judul);
}
var LABEL_PETA_ = '123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/**
 * Urutan baris tetap (usaha lama di baris yang sama, usaha baru di bawah) dan gambar hanya ditulis bila titiknya berubah,
 * jadi sheet ini tidak pernah dikosongkan ulang dan gambar yang sudah ada tidak perlu dibuat lagi.
 */
function tulisPeta_(ix) {
  var ss = SpreadsheetApp.getActive(), lok = lokasiUsaha_(ix), P = PropertiesService.getScriptProperties();
  var MULAI = 7, NK = 9;   // baris pertama data; kolom 9 (tersembunyi) = titik yang dipakai gambar di kolom 5
  var sh = ss.getSheetByName(PETA), baruDibuat = !sh;
  if (!sh) sh = ss.insertSheet(PETA);
  var lastR = sh.getLastRow(), lama = [];
  if (lastR >= MULAI) lama = sh.getRange(MULAI, 1, lastR - MULAI + 1, NK).getValues().map(function (v) { return { kode: String(v[3]), tanda: String(v[8]) }; });
  // urutan: usaha yang sudah ada di sheet tetap di barisnya, usaha baru ditambahkan di bawah
  var urut = [], ada = {};
  lama.forEach(function (o) { if (validKode_(o.kode) && lok[o.kode] && ix.byKode[o.kode] && !ada[o.kode]) { ada[o.kode] = 1; urut.push(o.kode); } });
  ix.usaha.forEach(function (u) { if (lok[u.kode] && !ada[u.kode]) { ada[u.kode] = 1; urut.push(u.kode); } });
  var tanpa = ix.usaha.length - urut.length;

  if (baruDibuat || sh.getRange(6, 1).getValue() !== 'Label') {
    sh.getRange(4, 1, 1, 8).merge();
    sh.setRowHeight(4, 420);
    sh.getRange(6, 1, 1, NK).setValues([['Label', 'Nama usaha', 'Pemilik', 'Kode usaha', 'Peta (diperbesar)', 'Akurasi', 'Tanggal titik', 'Google Maps', 'tanda']])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground('#c8102e');
    [56, 170, 140, 100, 320, 120, 100, 90].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    sh.hideColumns(NK);
    P.setProperty('peta_umum', '');
  }
  judulLembar_(sh, 'Peta Lokasi Stan', 'Lokasi paling akurat dari kiriman tiap usaha. Ketuk "Buka" untuk melihat di Google Maps. Diperbarui ' + jamIni_() + '.');
  sh.getRange(3, 1).setValue(urut.length + ' usaha punya titik lokasi' + (tanpa ? ', ' + tanpa + ' belum (lokasi tidak diizinkan di HP).' : '.')).setFontColor('#6b5f64');
  sh.getRange(5, 1).setValue('Huruf/angka pada penanda di peta sebaran = kolom "Label". Titik dengan akurasi lebih dari 200 m tidak ikut di peta sebaran.').setFontColor('#6b5f64').setFontSize(9);
  cukupBaris_(sh, MULAI + urut.length + 2);

  var gagal = 0, baru = 0, label = {};
  urut.forEach(function (k, i) { label[k] = i < LABEL_PETA_.length ? LABEL_PETA_.charAt(i) : ''; });

  // peta sebaran: titik yang cukup akurat dan berada di sekitar area bazar
  var akurat = urut.filter(function (k) { return lok[k].acc <= 200; });
  if (akurat.length) {
    var num = function (a, b) { return a - b; };
    var las = akurat.map(function (k) { return lok[k].lat; }).sort(num), lns = akurat.map(function (k) { return lok[k].lng; }).sort(num);
    var cLa = las[Math.floor(las.length / 2)], cLn = lns[Math.floor(lns.length / 2)];
    akurat = akurat.filter(function (k) { return Math.abs(lok[k].lat - cLa) < 0.01 && Math.abs(lok[k].lng - cLn) < 0.01; });
  }
  var tandaUmum = akurat.map(function (k) { return label[k] + lok[k].lat + ',' + lok[k].lng; }).join('|');
  if (P.getProperty('peta_umum') !== tandaUmum) {
    if (!akurat.length) { sh.getRange(4, 1).setValue('Belum ada titik lokasi yang cukup akurat.'); P.setProperty('peta_umum', tandaUmum); }
    else {
      try {
        var m = Maps.newStaticMap().setSize(640, 420).setMapType(Maps.StaticMap.Type.HYBRID);
        akurat.forEach(function (k) { m.setMarkerStyle(Maps.StaticMap.MarkerSize.MID, Maps.StaticMap.Color.RED, label[k] || null).addMarker(lok[k].lat, lok[k].lng); });
        sh.getRange(4, 1).setValue(gambarPeta_(m, 'Peta sebaran stan'));
        P.setProperty('peta_umum', tandaUmum);
      } catch (x) { gagal++; sh.getRange(4, 1).setValue('Peta sebaran belum bisa dibuat, dicoba lagi nanti. (' + x + ')'); }
    }
  }

  urut.forEach(function (k, i) {
    var u = ix.byKode[k], t = lok[k], r = MULAI + i, tanda = t.lat + ',' + t.lng, o = lama[i];
    sh.getRange(r, 1, 1, 4).setValues([[label[k], u.nama_usaha, u.nama_pelaku, k]]);
    sh.getRange(r, 6, 1, 2).setValues([['±' + t.acc + ' m' + (t.acc > 200 ? ' (kurang akurat)' : ''), t.tgl]]);
    sh.getRange(r, 8).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Buka').setLinkUrl('https://www.google.com/maps?q=' + tanda).build());
    if (o && o.kode === k && o.tanda === tanda) return;   // gambar di baris ini sudah sesuai
    if (baru >= PETA_MAKS_BARU) { sh.getRange(r, 5).setValue('Menyusul…'); sh.getRange(r, 9).setValue(''); return; }
    baru++;
    try { sh.getRange(r, 5).setValue(petaTitik_(t, 'Lokasi ' + u.nama_usaha)); sh.getRange(r, 9).setValue(tanda); }
    catch (x) { gagal++; sh.getRange(r, 5).setValue('Peta gagal dibuat, dicoba lagi nanti'); sh.getRange(r, 9).setValue(''); }
  });
  if (lastR >= MULAI + urut.length) sh.getRange(MULAI + urut.length, 1, lastR - MULAI - urut.length + 1, NK).clearContent();
  if (urut.length) {
    sh.setRowHeights(MULAI, urut.length, 190);
    sh.getRange(MULAI, 1, urut.length, NK).setVerticalAlignment('middle');
    sh.getRange(MULAI, 1, urut.length, 1).setHorizontalAlignment('center').setFontWeight('bold').setFontColor('#c8102e');
  }
  if (gagal) logError_('Peta lokasi: ' + gagal + ' gambar gagal dibuat', '');
  return { titik: urut.length, gagal: gagal };
}

/** Sheet Rekap_Harian: semua usaha terdaftar, yang BELUM mengisi hari ini di atas, lengkap dengan nomor HP. */
function tulisRekap_(ix) {
  var sh = lembar_(REKAP), hari = hariIni_(), sudah = 0;
  var list = ix.usaha.map(function (u) {
    var tg = Object.keys(u.tanggal).sort(), isi = !!u.tanggal[hari];
    if (isi) sudah++;
    return { st: isi ? 'Sudah' : 'Belum', u: u, n: tg.length, akhir: tg.length ? tg[tg.length - 1] : '' };
  });
  list.sort(function (a, b) {
    if (a.st !== b.st) return a.st === 'Belum' ? -1 : 1;
    var x = String(a.u.nama_usaha).toLowerCase(), y = String(b.u.nama_usaha).toLowerCase();
    return x < y ? -1 : (x > y ? 1 : 0);
  });
  judulLembar_(sh, 'Rekap harian pelaku usaha', tglPanjang_(hari) + ' · diperbarui ' + jamIni_() + ' WIB · otomatis tiap 10 menit');
  sh.getRange(3, 1).setValue('Terdaftar ' + list.length + ' usaha · sudah mengisi hari ini ' + sudah + ' · belum ' + (list.length - sudah))
    .setFontWeight('bold');
  var head = ['No', 'Hari ini', 'Nama usaha', 'Nama pelaku', 'Asal kabupaten/kota', 'No HP', 'Jumlah hari mengisi', 'Terakhir mengisi', 'Pengingat', 'Kode usaha'];
  try { sh.setHiddenGridlines(true); } catch (x) {}
  cukupBaris_(sh, list.length + 6);
  sh.getRange(1, 1, list.length + 6, head.length).setFontFamily(FONT).setVerticalAlignment('middle');
  sh.getRange(1, 1).setFontFamily(FONT_JUDUL);
  sh.getRange(5, 1, 1, head.length).setValues([head]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#c8102e')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(5, 38);
  sh.setFrozenRows(5);
  [44, 80, 220, 170, 170, 125, 95, 95, 95, 95].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (!list.length) { sh.getRange(6, 1).setValue('Belum ada pelaku usaha yang terdaftar.').setFontColor('#6b5f64'); return; }
  if (sh.getMaxRows() < list.length + 6) sh.insertRowsAfter(sh.getMaxRows(), list.length + 6 - sh.getMaxRows());
  var body = list.map(function (r, i) {
    return [i + 1, r.st, cell_(r.u.nama_usaha), cell_(r.u.nama_pelaku), cell_(r.u.kab || '-'), cell_(r.u.no_hp), r.n,
            cell_(r.akhir ? tglPendek_(r.akhir) : '-'), '', cell_(r.u.kode)];
  });
  var rg = sh.getRange(6, 1, body.length, head.length);
  rg.setValues(body).setVerticalAlignment('middle').setFontSize(10)
    .setBorder(true, true, true, true, true, true, '#e5d5d8', SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(6, 2, body.length, 1).setBackgrounds(list.map(function (r) { return [r.st === 'Sudah' ? '#dcfce7' : '#fee2e2']; }))
    .setFontColors(list.map(function (r) { return [r.st === 'Sudah' ? '#14532d' : '#991b1b']; })).setFontWeight('bold').setHorizontalAlignment('center');
  [1, 7, 8, 10].forEach(function (c) { sh.getRange(6, c, body.length, 1).setHorizontalAlignment('center'); });
  sh.setRowHeights(6, body.length, 26);
  sh.getRange(6, 9, body.length, 1).setRichTextValues(list.map(function (r) {
    var url = r.st === 'Belum' ? waUrl_(r.u) : '';
    var b = SpreadsheetApp.newRichTextValue().setText(url ? 'Kirim WA' : '-');
    if (url) b.setLinkUrl(url);
    return [b.build()];
  })).setHorizontalAlignment('center');
  try { sh.setTabColor('#15803d'); } catch (x) {}
}

/* ===================== Dashboard ===================== */
// Tata letak: kolom A tepi, kolom B sampai M kisi 12 kolom sama lebar. Kartu angka 3 kolom, tabel di kiri (B-F), grafik atau
// tabel kedua di kanan (H-M). Grafik memakai sel tabel di sebelahnya, jadi angkanya ikut berubah saat data diperbarui.
var FONT = 'Inter', FONT_JUDUL = 'Poppins';
var W_ = { merah: '#c8102e', merahTua: '#8f0b21', tinta: '#1f1a1c', abu: '#6b6266', abuMuda: '#9a9094', garis: '#ece3e5',
  latar: '#f6f2f3', putih: '#ffffff', lembut: '#fbeff1', hijau: '#15803d', hijauMuda: '#dcfce7', merahMuda: '#fee2e2', biru: '#0a5ca8', oranye: '#f58220' };
// Kolom: A tepi, B label (lebar), C sampai L sama lebar. Tabel kiri B-E, grafik atau tabel kanan G-L.
// Label dan angka tabel kiri bersebelahan (B, C, D...), jadi grafik membaca langsung satu rentang tabel yang terlihat.
var KOL_DASH = 12, LEBAR_LABEL = 200, LEBAR_KISI = 100, KANAN = 7;
var KARTU_ = [[2, 2], [4, 3], [7, 3], [10, 3]];   // [kolom awal, lebar] empat kartu per baris
var RP = '"Rp" #,##0', ANGKA = '#,##0', PERSEN = '0.0%', DES1 = '#,##0.0';

function batang_(v, maks) {
  if (!(v > 0) || !(maks > 0)) return '';
  var n = Math.max(1, Math.round(v / maks * 12)), s = '';
  for (var i = 0; i < n; i++) s += '\u2588';
  return s;
}
function cukupBaris_(sh, n) { if (sh.getMaxRows() < n) sh.insertRowsAfter(sh.getMaxRows(), n - sh.getMaxRows()); }
function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var s = unq_(v).replace(/[^\d\-]/g, '');
  return s ? (Number(s) || 0) : 0;
}
function jumlah_(a) { var s = 0; a.forEach(function (x) { s += x; }); return s; }
function rata_(a) { return a.length ? jumlah_(a) / a.length : 0; }
function bagi_(a, b) { return b ? a / b : 0; }
function rpPendek_(n) {
  n = Math.round(n || 0);
  if (Math.abs(n) >= 1e9) return 'Rp ' + (n / 1e9).toFixed(1).replace('.', ',') + ' M';
  if (Math.abs(n) >= 1e6) return 'Rp ' + (n / 1e6).toFixed(1).replace('.', ',') + ' jt';
  if (Math.abs(n) >= 1e3) return 'Rp ' + Math.round(n / 1e3) + ' rb';
  return 'Rp ' + n;
}
function ribuan_(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function pctTeks_(x) { return (Math.round(x * 1000) / 10).toString().replace('.', ',') + '%'; }

/** Kumpulkan semua angka dashboard dari sheet data. */
function hitungDashboard_(ix) {
  var hari = hariIni_(), P = baca_(SHEETS.pengunjung.name), K = ix.K;
  var pc = function (h) { return P ? P.col(h) : -1; }, kc = function (h) { return K ? K.col(h) : -1; };
  var ambil = function (v, i) { return i >= 0 ? v[i] : ''; };
  var D = { hari: hari, usaha: ix.usaha };

  // ---- pelaku usaha: dari data bersih (isian ganda, uji coba, omzet 0 tidak dihitung; uang disesuaikan, lihat usahaBersih_) ----
  var kv = (ix.bersih || usahaBersih_(ix)).filter(function (x) { return x.pakai; }).map(function (x) {
    return { t: x.t, kode: x.kode, u: x.u, omzet: x.omzet, pend: x.pendapatan, keluar: x.pengeluaran, trx: x.trx, tkB: x.tkB, tkT: x.tkT,
      upah: x.upah, bahan: x.bahan, sewa: x.sewa, inet: x.inet, listrik: x.listrik, parkir: x.parkir, bersih: x.bersih, bayar: x.bayar, kumpul: x.kumpul };
  });
  D.kv = kv;
  D.kvHari = kv.filter(function (x) { return x.t === hari; });
  D.mengisiHariIni = ix.usaha.filter(function (u) { return u.tanggal[hari]; }).length;
  return hitungPengunjung_(D, P, pc, ambil);
}
function hitungPengunjung_(D, P, pc, ambil) {
  var pv = [];
  if (P) P.rows.forEach(function (v) {
    if (!unq_(ambil(v, pc('id'))) && !unq_(ambil(v, pc('tanggal')))) return;
    var g = function (h) { return num_(ambil(v, pc(h))); }, s = function (h) { return unq_(ambil(v, pc(h))); };
    var kb = s('dom_kabupaten_baku') || bakuKab_(s('dom_kabupaten'), s('dom_kecamatan'), s('dom_desa'));
    pv.push({ t: fmt_(ambil(v, pc('tanggal'))), kab: kb, kec: kb === 'Bengkulu Tengah' ? (s('dom_kecamatan_baku') || bakuKec_(s('dom_kecamatan'), kb)) : '',
      jk: s('jenis_kelamin'), umur: g('umur'), kerja: s('pekerjaan'), romb: g('ukuran_rombongan'), frek: g('frekuensi_kunjungan'),
      menit: g('lama_jam') * 60 + g('lama_menit'), total: g('pg_total'), makan: g('pg_makan_minum'), belanja: g('pg_belanja'),
      transport: g('pg_transport'), parkir: g('pg_parkir'), lain: g('pg_lainnya'), beli: s('beli_produk_lokal'), lokal: g('nilai_produk_lokal'),
      puas: s('kepuasan'), tujuan: pisah_(s('tujuan')) });
  });
  D.pv = pv;
  D.pvHari = pv.filter(function (x) { return x.t === D.hari; });
  return D;
}

/** Sheet Dashboard. */
function tulisDashboard_(ix) {
  var sh = lembarDash_(), D = hitungDashboard_(ix), hari = D.hari, kv = D.kv, pv = D.pv, U = D.usaha;
  siapkanDash_(sh);
  var grafik = [], r = 1;

  // ---- kepala ----
  sh.getRange(1, 1, 3, KOL_DASH).setBackground(W_.merah);
  sh.setRowHeight(1, 14); sh.setRowHeight(2, 40); sh.setRowHeight(3, 24); sh.setRowHeight(4, 14);
  sh.getRange(2, 2, 2, KOL_DASH - 1).mergeAcross();
  sh.getRange(2, 2).setValue('Dashboard Monitoring Gebyar Semarak Merah Putih').setFontFamily(FONT_JUDUL).setFontSize(18)
    .setFontWeight('bold').setFontColor(W_.putih);
  sh.getRange(3, 2).setValue('BPS Kabupaten Bengkulu Tengah  ·  Survei dampak ekonomi Bazar UMKM dan Kuliner  ·  Diperbarui ' +
    tglPanjang_(hari) + ' pukul ' + jamIni_() + ' WIB, otomatis tiap 10 menit').setFontSize(10).setFontColor('#ffe4e8');
  sh.getRange(1, 1, 3, KOL_DASH).setVerticalAlignment('middle');
  r = 5;

  // ---- kartu angka utama ----
  var nU = U.length, isiH = D.mengisiHariIni, omzet = kv.map(function (x) { return x.omzet; });
  var totOmzet = jumlah_(omzet), totPend = jumlah_(kv.map(function (x) { return x.pend; })), totKeluar = jumlah_(kv.map(function (x) { return x.keluar; }));
  var kabU = {}; U.forEach(function (u) { tambah_(kabU, u.kab || '(tidak diisi)'); });
  var omzetHari = jumlah_(D.kvHari.map(function (x) { return x.omzet; }));
  var tkB = kv.map(function (x) { return x.tkB; }), tkT = kv.map(function (x) { return x.tkT; });
  var belanja = pv.map(function (x) { return x.total; }), totBelanja = jumlah_(belanja);
  var puas = {}, puasN = 0; pv.forEach(function (x) { if (x.puas) { tambah_(puas, x.puas); puasN++; } });
  var beliN = 0, beliYa = 0; pv.forEach(function (x) { if (x.beli) { beliN++; if (x.beli === 'Ya') beliYa++; } });
  var bt = pv.filter(function (x) { return x.kab === 'Bengkulu Tengah'; }).length;
  var keluarTerbesar = urut_({ 'upah pekerja': jumlah_(kv.map(function (x) { return x.upah; })), 'bahan baku': jumlah_(kv.map(function (x) { return x.bahan; })),
    'operasional': jumlah_(kv.map(function (x) { return x.sewa + x.inet + x.listrik + x.parkir + x.bersih; })) })[0];

  var E = null; try { E = estimasiTim_(); } catch (x) {}
  if (E) {
    var p = E.periode.split('/');
    r = judulGrup_(sh, r, 'Estimasi seluruh bazar', 'Laporan aktual + taksiran hari tanpa laporan, ' + tglPendek_(p[0]) + '–' + tglPendek_(p[1]) + ' ' + p[1].slice(0, 4) +
      ' (sheet ' + ESTIMASI_ + '; cara hitung di Metodologi_Estimasi)');
    r = kartuBaris_(sh, r, [
      { l: 'ESTIMASI OMZET', v: E.omzet, f: RP, k: 'tercatat dari laporan ' + rpPendek_(totOmzetLapor_(E)) + ' saja', a: W_.biru },
      { l: 'ESTIMASI PENDAPATAN', v: E.pend, f: RP, k: 'omzet − pengeluaran · ' + pctTeks_(bagi_(E.pend, E.omzet)) + ' dari omzet', a: W_.hijau },
      { l: 'ESTIMASI PENGELUARAN', v: E.keluar, f: RP, k: pctTeks_(bagi_(E.keluar, E.omzet)) + ' dari omzet', a: W_.oranye },
      { l: 'PORSI TAKSIRAN', v: bagi_(E.omzet - totOmzetLapor_(E), E.omzet), f: PERSEN, k: 'bagian omzet yang berasal dari taksiran', a: W_.merah }
    ]);
  }
  r = judulGrup_(sh, r, 'Ringkasan', 'Angka utama seluruh hari bazar');
  r = kartuBaris_(sh, r, [
    { l: 'PELAKU USAHA TERDAFTAR', v: nU, f: ANGKA, k: 'dari ' + Object.keys(kabU).filter(function (k) { return k !== '(tidak diisi)'; }).length + ' asal kabupaten/kota', a: W_.merah },
    { l: 'MENGISI HARI INI', v: isiH, f: ANGKA, k: pctTeks_(bagi_(isiH, nU)) + ' dari terdaftar · belum ' + (nU - isiH), a: isiH >= nU && nU ? W_.hijau : W_.oranye, kw: isiH >= nU && nU ? W_.hijau : W_.merah },
    { l: 'TOTAL OMZET TERCATAT', v: totOmzet, f: RP, k: kv.length + ' isian · hari ini ' + rpPendek_(omzetHari), a: W_.biru },
    { l: 'OMZET PER USAHA PER HARI', v: median_(omzet), f: RP, k: 'nilai tengah · rata-rata ' + rpPendek_(rata_(omzet)), a: W_.biru }
  ]);
  r = kartuBaris_(sh, r, [
    { l: 'TOTAL PENDAPATAN BERSIH', v: totPend, f: RP, k: 'sekitar ' + pctTeks_(bagi_(totPend, totOmzet)) + ' dari omzet', a: W_.hijau },
    { l: 'TOTAL PENGELUARAN USAHA', v: totKeluar, f: RP, k: keluarTerbesar && keluarTerbesar[1] ? 'terbesar: ' + keluarTerbesar[0] : 'belum ada data', a: W_.oranye },
    { l: 'PEKERJA PER USAHA PER HARI', v: rata_(tkB) + rata_(tkT), f: DES1, k: 'digaji ' + (Math.round(rata_(tkB) * 10) / 10).toString().replace('.', ',') + ' · tidak digaji ' + (Math.round(rata_(tkT) * 10) / 10).toString().replace('.', ','), a: W_.merah },
    { l: 'TRANSAKSI PER USAHA PER HARI', v: median_(kv.map(function (x) { return x.trx; })), f: ANGKA, k: 'nilai tengah · total ' + ribuan_(jumlah_(kv.map(function (x) { return x.trx; }))) + ' transaksi', a: W_.biru }
  ]);
  r = kartuBaris_(sh, r, [
    { l: 'PENGUNJUNG TERCATAT', v: pv.length, f: ANGKA, k: 'hari ini ' + D.pvHari.length + ' pengunjung', a: W_.merah },
    { l: 'TOTAL BELANJA PENGUNJUNG', v: totBelanja, f: RP, k: 'per orang ' + rpPendek_(median_(belanja)) + ' (nilai tengah)', a: W_.biru },
    { l: 'PENGUNJUNG PUAS', v: bagi_((puas['Sangat puas'] || 0) + (puas['Puas'] || 0), puasN), f: PERSEN, k: 'puas atau sangat puas, dari ' + puasN + ' jawaban', a: W_.hijau },
    { l: 'MEMBELI PRODUK UMKM LOKAL', v: bagi_(beliYa, beliN), f: PERSEN, k: 'asal Bengkulu Tengah ' + pctTeks_(bagi_(bt, pv.length)), a: W_.oranye }
  ]);

  // ---- data tabel ----
  var tglSet = {};
  kv.concat(pv).forEach(function (x) { if (/^\d{4}-\d{2}-\d{2}$/.test(x.t)) tglSet[x.t] = 1; });
  var tgl = Object.keys(tglSet).sort();
  var per = function (arr, f) { var o = {}; arr.forEach(function (x) { o[x.t] = (o[x.t] || 0) + f(x); }); return o; };
  var nK = per(kv, function () { return 1; }), oK = per(kv, function (x) { return x.omzet; }), pK = per(kv, function (x) { return x.pend; }),
      eK = per(kv, function (x) { return x.keluar; }), nP = per(pv, function () { return 1; }), bP = per(pv, function (x) { return x.total; });
  var dist = function (o, total) { return urut_(o).map(function (x) { return [x[0], x[1], bagi_(x[1], total)]; }); };

  // asal kabupaten pelaku usaha + omzetnya
  var omzetKab = {}, hariKab = {};
  kv.forEach(function (x) { var k = x.u ? (x.u.kab || '(tidak diisi)') : '(tanpa data usaha)'; omzetKab[k] = (omzetKab[k] || 0) + x.omzet; hariKab[k] = (hariKab[k] || 0) + 1; });
  var rinci = {}; U.forEach(function (u) { pisah_(u.rinci).forEach(function (x) { tambah_(rinci, x); }); if (!pisah_(u.rinci).length) tambah_(rinci, '(tidak diisi)'); });
  var komp = [['Upah pekerja', 'upah'], ['Bahan baku', 'bahan'], ['Sewa lapak', 'sewa'], ['Internet', 'inet'], ['Listrik', 'listrik'], ['Parkir', 'parkir'], ['Kebersihan', 'bersih']]
    .map(function (k) { return [k[0], jumlah_(kv.map(function (x) { return x[k[1]]; }))]; }).filter(function (k) { return k[1] > 0; });
  var bayar = {}; kv.forEach(function (x) { x.bayar.forEach(function (b) { tambah_(bayar, b); }); });
  var kumpul = {}; kv.forEach(function (x) { tambah_(kumpul, x.kumpul || '(tidak diisi)'); });
  var perUsaha = {};
  kv.forEach(function (x) { if (!x.u) return; var p = perUsaha[x.kode] = perUsaha[x.kode] || { u: x.u, n: 0, o: 0 }; p.n++; p.o += x.omzet; });
  var top = Object.keys(perUsaha).map(function (k) { return perUsaha[k]; }).sort(function (a, b) { return b.o - a.o; }).slice(0, 10)
    .map(function (p) { return [p.u.nama_usaha || p.u.kode, p.u.kab || '-', p.n, p.o]; });

  // pengunjung
  var kabP = {}, kecP = {}, jk = {}, kerja = {}, tujuan = {}, umur = {};
  var KU = ['Di bawah 17', '17 sampai 25', '26 sampai 35', '36 sampai 45', '46 sampai 55', '56 ke atas'];
  pv.forEach(function (x) {
    tambah_(kabP, x.kab || '(tidak diisi)');
    if (x.kab === 'Bengkulu Tengah') tambah_(kecP, x.kec || '(tidak diisi)');
    tambah_(jk, x.jk || '(tidak diisi)'); tambah_(kerja, x.kerja || '(tidak diisi)');
    x.tujuan.forEach(function (t) { tambah_(tujuan, t); });
    if (x.umur > 0) tambah_(umur, KU[x.umur < 17 ? 0 : x.umur <= 25 ? 1 : x.umur <= 35 ? 2 : x.umur <= 45 ? 3 : x.umur <= 55 ? 4 : 5]);
  });
  var urutPuas = ['Sangat puas', 'Puas', 'Cukup puas', 'Kurang puas', 'Tidak puas'];
  var puasRows = urutPuas.filter(function (k) { return puas[k]; }).map(function (k) { return [k, puas[k], bagi_(puas[k], puasN)]; })
    .concat(urut_(puas).filter(function (x) { return urutPuas.indexOf(x[0]) < 0; }).map(function (x) { return [x[0], x[1], bagi_(x[1], puasN)]; }));
  var kompP = [['Makan dan minum', 'makan'], ['Belanja produk UMKM', 'belanja'], ['Transportasi', 'transport'], ['Parkir', 'parkir'], ['Lainnya', 'lain']]
    .map(function (k) { return [k[0], jumlah_(pv.map(function (x) { return x[k[1]]; }))]; }).filter(function (k) { return k[1] > 0; });
  var totKompP = jumlah_(kompP.map(function (k) { return k[1]; })), totKomp = jumlah_(komp.map(function (k) { return k[1]; }));
  var lokal = pv.filter(function (x) { return x.beli === 'Ya'; }).map(function (x) { return x.lokal; });

  // kualitas data
  var cek = [];
  kv.forEach(function (x) {
    var nama = x.u ? (x.u.nama_usaha || x.u.kode) : '(tanpa data usaha)', c = [];
    if (x.pend > x.omzet) c.push('pendapatan lebih besar dari omzet');
    if (x.omzet === 0 && x.trx > 0) c.push('omzet 0 tapi ada transaksi');
    if (x.omzet > 0 && x.trx === 0) c.push('ada omzet tapi transaksi 0');
    if (x.omzet > 20000000) c.push('omzet di atas Rp 20 juta');
    if (x.keluar > 20000000) c.push('pengeluaran di atas Rp 20 juta');
    if (x.trx > 2000) c.push('lebih dari 2.000 transaksi');
    if (c.length) cek.push([nama, x.t ? tglPendek_(x.t) : '-', c.join(', ')]);
  });
  var log = baca_('Log_Error');
  var belumPernah = U.filter(function (u) { return !Object.keys(u.tanggal).length; }).length;
  var kemarin = Utilities.formatDate(new Date(new Date().getTime() - 864e5), tz_(), 'yyyy-MM-dd');
  var absen2 = U.filter(function (u) { return Object.keys(u.tanggal).length && !u.tanggal[hari] && !u.tanggal[kemarin]; }).length;

  var B = [
    { grup: 'Pelaku usaha', ket: 'Dari isian harian pelaku usaha di aplikasi' },
    { kiri: { judul: 'Pengisian harian', head: ['Tanggal', 'Usaha mengisi', 'Dari terdaftar'], f: [ANGKA, PERSEN], bar: 1,
        rows: tgl.map(function (t) { return [tglPendek_(t), nK[t] || 0, bagi_(nK[t] || 0, nU)]; }) },
      grafik: { jenis: 'column', seri: 1, warna: [W_.merah] } },
    { kiri: { judul: 'Asal kabupaten/kota pelaku usaha', head: ['Kabupaten/kota', 'Usaha', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(kabU, nU) },
      grafik: { jenis: 'bar', seri: 1, warna: [W_.biru] } },
    { kiri: { judul: 'Omzet menurut asal pelaku usaha', head: ['Kabupaten/kota', 'Total omzet', 'Isian'], f: [RP, ANGKA],
        rows: urut_(omzetKab).map(function (x) { return [x[0], x[1], hariKab[x[0]]]; }) },
      grafik: { jenis: 'bar', seri: 1, warna: [W_.oranye] } },
    { kiri: { judul: 'Jenis usaha terdaftar', head: ['Jenis', 'Usaha', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(rinci, nU) },
      grafik: { jenis: 'pie', seri: 1 } },
    { kiri: { judul: 'Omzet, pendapatan, dan pengeluaran per hari', head: ['Tanggal', 'Omzet', 'Pendapatan', 'Pengeluaran'], f: [RP, RP, RP],
        rows: tgl.map(function (t) { return [tglPendek_(t), oK[t] || 0, pK[t] || 0, eK[t] || 0]; }) },
      grafik: { jenis: 'column', seri: 3, warna: [W_.biru, W_.hijau, W_.oranye] } },
    { kiri: { judul: 'Struktur pengeluaran usaha', head: ['Komponen', 'Total', 'Persen'], f: [RP, PERSEN], bar: 1,
        rows: komp.sort(function (a, b) { return b[1] - a[1]; }).map(function (k) { return [k[0], k[1], bagi_(k[1], totKomp)]; }) },
      grafik: { jenis: 'pie', seri: 1 } },
    { kiri: { judul: '10 usaha dengan omzet tertinggi', head: ['Nama usaha', 'Asal', 'Hari isi', 'Total omzet'], span: [1, 1, 1, 1], f: [null, ANGKA, RP], rows: top },
      kanan: { judul: 'Metode pembayaran', head: ['Metode', 'Isian', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(bayar, kv.length) } },
    { kiri: { judul: 'Metode pengumpulan data', head: ['Metode', 'Isian', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(kumpul, kv.length) },
      kanan: { judul: 'Tenaga kerja dan transaksi', head: ['Uraian', 'Nilai'], f: [DES1], fBaris: [DES1, DES1, DES1, RP], rows: [
        ['Pekerja digaji per usaha per hari', rata_(tkB)], ['Pekerja tidak digaji per usaha per hari', rata_(tkT)],
        ['Transaksi per usaha per hari (rata-rata)', rata_(kv.map(function (x) { return x.trx; }))],
        ['Omzet per transaksi', bagi_(totOmzet, jumlah_(kv.map(function (x) { return x.trx; })))]], lebar: 1 } },

    { grup: 'Pengunjung', ket: 'Dari form pengunjung' },
    { kiri: { judul: 'Pengunjung per hari', head: ['Tanggal', 'Pengunjung', 'Total belanja'], f: [ANGKA, RP],
        rows: tgl.map(function (t) { return [tglPendek_(t), nP[t] || 0, bP[t] || 0]; }) },
      grafik: { jenis: 'column', seri: 1, warna: [W_.merah] } },
    { kiri: { judul: 'Asal pengunjung (kabupaten/kota)', head: ['Kabupaten/kota', 'Pengunjung', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(kabP, pv.length) },
      grafik: { jenis: 'bar', seri: 1, warna: [W_.biru] } },
    { kiri: { judul: 'Kecamatan asal pengunjung dari Bengkulu Tengah', head: ['Kecamatan', 'Pengunjung', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(kecP, bt) },
      grafik: { jenis: 'bar', seri: 1, warna: [W_.merah] } },
    { kiri: { judul: 'Jenis kelamin pengunjung', head: ['Jenis kelamin', 'Pengunjung', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(jk, pv.length) },
      grafik: { jenis: 'pie', seri: 1 } },
    { kiri: { judul: 'Kelompok umur pengunjung', head: ['Umur (tahun)', 'Pengunjung', 'Persen'], f: [ANGKA, PERSEN], bar: 1,
        rows: KU.filter(function (k) { return umur[k]; }).map(function (k) { return [k, umur[k], bagi_(umur[k], pv.length)]; }) },
      grafik: { jenis: 'column', seri: 1, warna: [W_.oranye] } },
    { kiri: { judul: 'Pekerjaan pengunjung', head: ['Pekerjaan', 'Pengunjung', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(kerja, pv.length) },
      grafik: { jenis: 'bar', seri: 1, warna: [W_.biru] } },
    { kiri: { judul: 'Tujuan berkunjung', head: ['Tujuan', 'Pengunjung', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: dist(tujuan, pv.length) },
      grafik: { jenis: 'bar', seri: 1, warna: [W_.hijau] } },
    { kiri: { judul: 'Kepuasan pengunjung', head: ['Kepuasan', 'Pengunjung', 'Persen'], f: [ANGKA, PERSEN], bar: 1, rows: puasRows },
      grafik: { jenis: 'pie', seri: 1, warna: [W_.hijau, '#4ade80', W_.oranye, W_.merah, W_.abu] } },
    { kiri: { judul: 'Rincian belanja pengunjung', head: ['Jenis belanja', 'Total', 'Persen'], f: [RP, PERSEN], bar: 1,
        rows: kompP.sort(function (a, b) { return b[1] - a[1]; }).map(function (k) { return [k[0], k[1], bagi_(k[1], totKompP)]; }) },
      grafik: { jenis: 'pie', seri: 1 } },
    { kiri: { judul: 'Profil kunjungan', head: ['Uraian', 'Nilai'], lebar: 1, f: [DES1], rows: pv.length ? [
        ['Rata-rata ukuran rombongan (orang)', rata_(pv.map(function (x) { return x.romb; }))],
        ['Lama kunjungan, nilai tengah (menit)', median_(pv.map(function (x) { return x.menit; }))],
        ['Rata-rata kunjungan ke bazar (kali)', rata_(pv.map(function (x) { return x.frek; }))],
        ['Baru pertama kali datang (persen)', bagi_(pv.filter(function (x) { return x.frek === 1; }).length, pv.length) * 100]] : [] },
      kanan: { judul: 'Pembelian produk UMKM lokal', head: ['Uraian', 'Nilai'], lebar: 1, f: [RP], rows: pv.length ? [
        ['Pengunjung yang membeli (orang)', beliYa], ['Total pembelian produk lokal', jumlah_(lokal)],
        ['Pembelian per pembeli, nilai tengah', median_(lokal)], ['Pembelian per pembeli, rata-rata', rata_(lokal)]] : [], fBaris: [ANGKA, RP, RP, RP] } },

    { grup: 'Kualitas data', ket: 'Untuk petugas: isian yang sebaiknya dikonfirmasi ke pelaku usaha' },
    { kiri: { judul: 'Ringkasan pemantauan', head: ['Uraian', 'Jumlah'], lebar: 1, f: [ANGKA], rows: [
        ['Usaha belum mengisi hari ini', nU - isiH], ['Usaha tidak mengisi kemarin dan hari ini', absen2],
        ['Usaha terdaftar yang belum pernah isi data harian', belumPernah], ['Isian harian dengan angka janggal', cek.length],
        ['Isian harian tanpa data usaha', kv.filter(function (x) { return !x.u; }).length],
        ['Catatan galat di sheet Log_Error', log ? Math.max(log.rows.length, 0) : 0]] },
      kanan: { judul: 'Isian yang perlu dicek', head: ['Usaha', 'Tanggal', 'Catatan'], span: [2, 1, 3], f: [null, null], rows: cek.slice(-12).reverse(), wrap: true } }
  ];

  r += 1;
  B.forEach(function (b) {
    if (b.grup) { r = judulGrup_(sh, r, b.grup, b.ket); return; }
    var hKiri = b.kiri ? tabel_(sh, r, 2, b.kiri) : 0, hKanan = 0;
    if (b.kanan) hKanan = tabel_(sh, r, KANAN, b.kanan);
    else if (b.grafik && b.kiri.rows.length) {
      var tinggiBaris = 15;
      grafik.push({ jenis: b.grafik.jenis, judul: b.kiri.judul, baris: r + 1, n: b.kiri.rows.length + 1, seri: b.grafik.seri, warna: b.grafik.warna, jangkar: r, tinggi: tinggiBaris * 21 + (hKiri > tinggiBaris ? 0 : 0) });
      hKanan = tinggiBaris;
    }
    r += Math.max(hKiri, hKanan) + 1;
  });
  cukupBaris_(sh, r + 2);
  sh.getRange(r, 2).setValue('Nilai tengah (median): angka di urutan tengah, tidak terpengaruh satu-dua isian yang sangat besar. Angka usaha berasal dari isian pelaku usaha yang sudah masuk; usaha yang belum mengisi tidak ikut terhitung.')
    .setFontSize(9).setFontColor(W_.abu);
  sh.getRange(r, 2, 1, KOL_DASH - 1).mergeAcross();
  sh.getRange(r, 2).setWrap(true); sh.setRowHeight(r, 34);

  // grafik dibuat ulang hanya bila tata letaknya berubah (nilai di sel yang sama diperbarui otomatis oleh Sheets)
  var sig = 'v8' + JSON.stringify(grafik.map(function (g) { return [g.jenis, g.baris, g.n, g.seri]; }));
  var props = PropertiesService.getScriptProperties(), ada = sh.getCharts();
  if (props.getProperty('dash_sig') !== sig || ada.length !== grafik.length) {
    ada.forEach(function (c) { sh.removeChart(c); });
    grafik.forEach(function (g) { sh.insertChart(buatGrafik_(sh, g)); });
    props.setProperty('dash_sig', sig);
  }
  try { sh.setTabColor(W_.merah); } catch (x) {}
}

/**
 * Sheet Dashboard siap ditulis. Bila ada grafik yang rusak (mis. rentangnya terhapus) Sheets menolak getCharts:
 * sheet Dashboard dibuat ulang. Isinya hanya hitungan dari sheet data, jadi aman.
 */
function lembarDash_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(DASH);
  if (sh) {
    try { sh.getCharts(); }
    catch (x) {
      var idx = sh.getIndex();
      ss.deleteSheet(sh);
      ss.insertSheet(DASH, Math.max(idx - 1, 0));
      PropertiesService.getScriptProperties().setProperty('dash_sig', '');
    }
  }
  return lembar_(DASH);
}
function siapkanDash_(sh) {
  // grafik dibuang dulu sebelum kolom dihapus, supaya tidak ada grafik yang rentangnya hilang
  if (sh.getMaxColumns() > KOL_DASH) {
    sh.getCharts().forEach(function (c) { sh.removeChart(c); });
    PropertiesService.getScriptProperties().setProperty('dash_sig', '');
  }
  if (sh.getMaxColumns() < KOL_DASH) sh.insertColumnsAfter(sh.getMaxColumns(), KOL_DASH - sh.getMaxColumns());
  else if (sh.getMaxColumns() > KOL_DASH) sh.deleteColumns(KOL_DASH + 1, sh.getMaxColumns() - KOL_DASH);   // termasuk kolom bantu versi sebelumnya
  cukupBaris_(sh, 420);
  var semua = sh.getRange(1, 1, sh.getMaxRows(), KOL_DASH);
  semua.breakApart();
  semua.setFontFamily(FONT).setFontSize(10).setFontColor(W_.tinta).setBackground(W_.latar).setVerticalAlignment('middle').setWrap(false);
  try { sh.setHiddenGridlines(true); } catch (x) {}
  sh.setColumnWidth(1, 18);
  sh.setColumnWidth(2, LEBAR_LABEL);
  for (var c = 3; c <= KOL_DASH; c++) sh.setColumnWidth(c, LEBAR_KISI);
  sh.setRowHeights(1, sh.getMaxRows(), 21);
  sh.setFrozenRows(0);
}
function judulGrup_(sh, r, judul, ket) {
  cukupBaris_(sh, r + 3);
  sh.setRowHeight(r, 34);
  sh.getRange(r, 2, 1, KOL_DASH - 1).mergeAcross();
  var t = SpreadsheetApp.newRichTextValue().setText(judul + (ket ? '   ' + ket : ''))
    .setTextStyle(0, judul.length, SpreadsheetApp.newTextStyle().setFontFamily(FONT_JUDUL).setFontSize(15).setBold(true).setForegroundColor(W_.merahTua).build());
  if (ket) t.setTextStyle(judul.length, judul.length + 3 + ket.length, SpreadsheetApp.newTextStyle().setFontSize(10).setForegroundColor(W_.abu).build());
  sh.getRange(r, 2).setRichTextValue(t.build()).setVerticalAlignment('bottom');
  sh.getRange(r, 2, 1, KOL_DASH - 1).setBorder(null, null, true, null, null, null, W_.merah, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sh.setRowHeight(r + 1, 10);
  return r + 2;
}
/** Satu baris berisi empat kartu angka (tiap kartu 3 kolom x 3 baris). */
function kartuBaris_(sh, r, kartu) {
  cukupBaris_(sh, r + 4);
  var lebar = KOL_DASH - 1, nilai = [[], [], []], fmt = [], warna = [];
  kartu.forEach(function (k, i) {
    var w = KARTU_[i][1];
    for (var j = 0; j < w; j++) {
      nilai[0].push(j ? '' : k.l); nilai[1].push(j ? '' : k.v); nilai[2].push(j ? '' : (k.k || ''));
      fmt.push(j ? ANGKA : k.f); warna.push(j ? W_.abu : (k.kw || W_.abu));
    }
  });
  sh.getRange(r, 2, 3, lebar).setValues(nilai).setBackground(W_.putih).setHorizontalAlignment('left');
  sh.getRange(r + 1, 2, 1, lebar).setNumberFormats([fmt]).setFontFamily(FONT_JUDUL).setFontSize(19).setFontWeight('bold');
  sh.getRange(r, 2, 1, lebar).setFontSize(8).setFontWeight('bold').setFontColor(W_.abuMuda).setVerticalAlignment('bottom');
  sh.getRange(r + 2, 2, 1, lebar).setFontSize(9).setFontColors([warna]).setVerticalAlignment('top');
  sh.setRowHeight(r, 26); sh.setRowHeight(r + 1, 36); sh.setRowHeight(r + 2, 24); sh.setRowHeight(r + 3, 12);
  kartu.forEach(function (k, i) {
    var c = KARTU_[i][0], kr = sh.getRange(r, c, 3, KARTU_[i][1]);
    kr.mergeAcross();
    kr.setBorder(true, true, true, true, null, null, W_.garis, SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(r, c, 3, 1).setBorder(null, true, null, null, null, null, k.a || W_.merah, SpreadsheetApp.BorderStyle.SOLID_THICK);
  });
  return r + 4;
}
/**
 * Tabel di kartu putih. c = kolom awal (2 kiri, 7 kanan). b.head = [label, nilai...], b.span = lebar kolom tiap isian (bawaan label 1 di kiri, 2 di kanan,
 * nilai 1), b.bar = 1 menambah kolom batang teks dari nilai pertama. Mengembalikan jumlah baris yang dipakai.
 */
function tabel_(sh, r, c, b) {
  var kiri = c === 2, lbl = b.lebar ? (kiri ? 3 : 4) : (kiri ? 1 : 2);   // kolom B sudah lebar; di kanan label memakai 2 kolom
  var span = b.span || [lbl].concat(b.head.slice(1).map(function () { return 1; }));
  var lebar = jumlah_(span) + (b.bar ? 1 : 0), n = b.rows.length;
  cukupBaris_(sh, r + n + 4);
  var kotak = sh.getRange(r, c, n + 2 + (n ? 0 : 1), lebar);
  kotak.setBackground(W_.putih).setBorder(true, true, true, true, null, null, W_.garis, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(r, c).setValue(b.judul).setFontFamily(FONT_JUDUL).setFontSize(11).setFontWeight('bold').setFontColor(W_.tinta);
  sh.getRange(r, c, 1, lebar).mergeAcross();
  sh.setRowHeight(r, 30);
  // baris judul kolom + isi, ditulis per kolom isian (kolom gabungan diisi kosong)
  var lebarkan = function (row) {
    var o = [];
    row.forEach(function (v, i) { o.push(typeof v === 'string' ? cell_(v) : v); for (var s = 1; s < span[i]; s++) o.push(''); });
    if (b.bar) o.push('');
    return o;
  };
  var head = lebarkan(b.head);
  sh.getRange(r + 1, c, 1, lebar).setValues([head]).setBackground(W_.lembut).setFontColor(W_.merahTua).setFontWeight('bold').setFontSize(9);
  if (!n) {
    sh.getRange(r + 2, c).setValue('Belum ada data').setFontColor(W_.abu);
    sh.getRange(r + 1, c, 2, lebar).mergeAcross();
    sh.getRange(r + 1, c).setValue(b.head[0]);
    return 4;
  }
  var isi = sh.getRange(r + 2, c, n, lebar);
  isi.setValues(b.rows.map(lebarkan)).setFontSize(10);
  sh.getRange(r + 1, c, n + 1, lebar).setBorder(null, null, null, null, null, true, '#f3ecee', SpreadsheetApp.BorderStyle.SOLID);
  // gabungkan kolom yang lebarnya lebih dari 1
  var x = c;
  span.forEach(function (s, i) {
    if (s > 1) sh.getRange(r + 1, x, n + 1, s).mergeAcross();
    if (i > 0) {
      var f = b.fBaris && i === 1 ? b.fBaris.map(function (z) { return [z]; }) : null;
      var kolomIsi = sh.getRange(r + 2, x, n, s);
      if (f) kolomIsi.setNumberFormats(f.map(function (z) { var a = [z[0]]; for (var q = 1; q < s; q++) a.push(z[0]); return a; }));
      else if (b.f && b.f[i - 1]) kolomIsi.setNumberFormat(b.f[i - 1]);
      sh.getRange(r + 1, x, n + 1, s).setHorizontalAlignment(typeof b.rows[0][i] === 'number' ? 'right' : 'left');
    }
    x += s;
  });
  // teks panjang (mis. nama daerah luar provinsi) dibungkus; tinggi baris menyesuaikan
  sh.getRange(r + 2, c, n, lebar).setWrap(true);
  if (b.wrap) sh.getRange(r + 2, c, n, lebar).setFontSize(9);
  try { sh.autoResizeRows(r + 2, n); } catch (x) {}
  if (b.bar) {   // batang teks (tanpa rumus, jadi tidak bergantung pada pengaturan bahasa spreadsheet)
    var maks = 0;
    b.rows.forEach(function (row) { maks = Math.max(maks, Number(row[1]) || 0); });
    sh.getRange(r + 2, x, n, 1).setValues(b.rows.map(function (row) { return [batang_(Number(row[1]) || 0, maks)]; }))
      .setFontColor(W_.merah).setFontSize(8).setHorizontalAlignment('left').setWrap(false);
  }
  sh.getRange(r + 1 + n, c, 1, lebar).setBorder(null, null, true, null, null, null, W_.garis, SpreadsheetApp.BorderStyle.SOLID);
  return n + 3;
}
function buatGrafik_(sh, g) {
  var T = Charts.ChartType;
  var b = sh.newChart().setChartType(g.jenis === 'pie' ? T.PIE : (g.jenis === 'bar' ? T.BAR : T.COLUMN))
    .addRange(sh.getRange(g.baris, 2, g.n, 1 + g.seri)).setNumHeaders(1)   // label di B, angka mulai C: satu rentang bersambung
    .setPosition(g.jangkar, KANAN, 6, 2)
    .setOption('title', g.judul).setOption('width', 6 * LEBAR_KISI - 12).setOption('height', g.tinggi || 310)
    .setOption('fontName', FONT).setOption('backgroundColor', W_.putih)
    .setOption('titleTextStyle', { color: W_.tinta, fontSize: 12, bold: true })
    .setOption('colors', g.warna || [W_.merah, W_.biru, W_.oranye, W_.hijau, '#8b5cf6', W_.abu, '#fbbf24', '#0d9488'])
    .setOption('legend', { position: g.jenis === 'pie' ? 'right' : (g.seri > 1 ? 'top' : 'none') });
  if (g.jenis === 'pie') b.setOption('pieHole', 0.5);
  return b.build();
}
function tambah_(o, k) { if (k) o[k] = (o[k] || 0) + 1; }
function pisah_(s) { return String(s || '').split(/;\s*/).map(function (x) { return x.replace(/^\s+|\s+$/g, ''); }).filter(String); }
function urut_(o) {
  return Object.keys(o).map(function (k) { return [k, o[k]]; })
    .sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0)); });
}
function median_(a) {
  if (!a.length) return 0;
  var s = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/* ===================== Tampilan tabel data ===================== */
var RUPIAH = ['pendapatan_harian', 'omzet_harian', 'biaya_tenaga_kerja', 'biaya_produksi', 'op_sewa_lapak', 'op_internet', 'op_listrik',
              'op_parkir', 'op_kebersihan', 'op_total', 'pengeluaran_harian', 'pg_makan_minum', 'pg_belanja', 'pg_transport', 'pg_parkir',
              'pg_lainnya', 'pg_total', 'nilai_produk_lokal'];
var LEBAR = { id: 90, kunci: 120, diterima: 135, tanggal: 85, waktu_input: 135, email: 190, perangkat: 100, lat: 80, lng: 85, akurasi_m: 75,
              nama_pelaku: 150, nama_usaha: 160, nama: 160, jenis_usaha: 230, jenis_usaha_rinci: 150, kegiatan_usaha: 280, no_hp: 115,
              asal_desa: 130, asal_kabupaten: 130, asal_domisili: 130, metode_pembayaran: 190, metode_pengumpulan: 150, tujuan: 240,
              dom_desa: 120, dom_kecamatan: 120, dom_kabupaten: 130, pekerjaan: 160, kode_usaha: 100, asal_kabupaten_lain: 140,
              asal_kabupaten_baku: 150, dom_kabupaten_lain: 140, dom_kabupaten_baku: 150, dom_kecamatan_baku: 150 };
var BULAT_ = ['tk_dibayar', 'tk_tidak_dibayar', 'jumlah_transaksi', 'ukuran_rombongan', 'umur'];
var TEKS_PANJANG = ['jenis_usaha', 'kegiatan_usaha', 'metode_pembayaran', 'tujuan'];
var TEKNIS = ['id', 'kunci', 'perangkat'];   // kolom teknis: disembunyikan (data tetap ada; bisa dibuka lagi lewat menu Tampilkan kolom)
function warnaHeader_(key) { return TURUNAN.indexOf(key) >= 0 ? '#0a5ca8' : (COMMON.indexOf(key) >= 0 ? '#6b5f64' : '#c8102e'); }

/** Merapikan satu sheet: header berwarna, lebar kolom, format rupiah/angka, baris selang-seling, header beku, filter. */
function formatSheet_(sh) {
  var lastCol = sh.getLastColumn();
  if (!lastCol) return;
  var heads = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var rows = Math.max(sh.getMaxRows(), 2);
  var all = sh.getRange(1, 1, rows, lastCol);
  all.setFontFamily('Arial').setFontSize(10).setVerticalAlignment('middle').setFontColor('#1b1417');
  var hd = sh.getRange(1, 1, 1, lastCol);
  hd.setFontWeight('bold').setFontColor('#ffffff').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(1, 38);
  sh.setFrozenRows(1);
  heads.forEach(function (h, i) {
    var c = i + 1, key = String(h);
    if (LEBAR[key]) sh.setColumnWidth(c, LEBAR[key]); else sh.setColumnWidth(c, RUPIAH.indexOf(key) >= 0 ? 120 : 105);
    var body = sh.getRange(2, c, rows - 1, 1);
    if (RUPIAH.indexOf(key) >= 0) body.setNumberFormat('"Rp" #,##0').setHorizontalAlignment('right');
    else if (key === 'lat' || key === 'lng') body.setNumberFormat('0.000000').setHorizontalAlignment('right');
    else if (key === 'diterima') body.setNumberFormat('dd/mm/yyyy hh:mm:ss').setHorizontalAlignment('center');
    else if (key === 'tanggal' || key === 'waktu_input' || key === 'kode_usaha') body.setHorizontalAlignment('center');
    else if (BULAT_.indexOf(key) >= 0) body.setNumberFormat('#,##0').setHorizontalAlignment('center');   // jumlah orang/transaksi, bukan rupiah
    else if (['akurasi_m', 'umur', 'lama_usaha', 'rencana_lama_usaha', 'tk_dibayar', 'tk_tidak_dibayar', 'jumlah_transaksi', 'ukuran_rombongan',
              'frekuensi_kunjungan', 'lama_jam', 'lama_menit'].indexOf(key) >= 0) body.setHorizontalAlignment('center');
    else body.setHorizontalAlignment('left');
    body.setWrap(TEKS_PANJANG.indexOf(key) >= 0);
  });
  // baris selang-seling (menyambung otomatis ke baris baru)
  sh.getBandings().forEach(function (b) { b.remove(); });
  var bd = sh.getRange(1, 1, rows, lastCol).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  bd.setHeaderRowColor('#c8102e').setFirstRowColor('#ffffff').setSecondRowColor('#fdf1f2');
  // merah = isian form, abu-abu = kolom sistem, biru = dihitung otomatis (kode usaha, wilayah baku)
  heads.forEach(function (h, i) { sh.getRange(1, i + 1).setBackground(warnaHeader_(String(h))); });
  sh.getRange(1, 1, rows, lastCol).setBorder(true, true, true, true, true, true, '#e5d5d8', SpreadsheetApp.BorderStyle.SOLID);
  try { if (!sh.getFilter()) sh.getRange(1, 1, rows, lastCol).createFilter(); } catch (x) {}
  heads.forEach(function (h, i) { if (TEKNIS.indexOf(String(h)) >= 0) { try { sh.hideColumns(i + 1); } catch (x) {} } });
  try { sh.setTabColor(sh.getName() === 'Log_Error' ? '#6b5f64' : '#c8102e'); } catch (x) {}
}

/** Menu di spreadsheet. Muncul otomatis saat spreadsheet dibuka. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Gebyar')
    .addItem('Perbarui rekap & dashboard sekarang', 'perbaruiSekarang')
    .addItem('Perbarui peta lokasi sekarang', 'perbaruiPeta')
    .addItem('Rapikan data lama (kode usaha & wilayah)', 'rapikanDataLama')
    .addItem('Rapikan tampilan tabel', 'rapikanTampilan')
    .addItem('Tampilkan kolom teknis', 'tampilkanKolomTeknis')
    .addSeparator()
    .addItem('Siapkan ulang sistem (setup)', 'setup')
    .addItem('Cek sistem (selfTest)', 'jalankanSelfTest')
    .addToUi();
}
function rapikanTampilan() {
  var ss = SpreadsheetApp.getActive(), n = 0;
  Object.keys(SHEETS).forEach(function (k) { var sh = ss.getSheetByName(SHEETS[k].name); if (sh) { formatSheet_(sh); n++; } });
  var le = ss.getSheetByName('Log_Error'); if (le && le.getLastColumn()) { formatSheet_(le); n++; }
  toast_('Tampilan ' + n + ' sheet dirapikan.');
}
function tampilkanKolomTeknis() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach(function (k) {
    var sh = ss.getSheetByName(SHEETS[k].name); if (!sh || !sh.getLastColumn()) return;
    sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].forEach(function (h, i) { if (TEKNIS.indexOf(String(h)) >= 0) sh.showColumns(i + 1); });
  });
}
function jalankanSelfTest() {
  var r = selfTest();
  try { SpreadsheetApp.getActive().toast(r.join(' | '), 'Hasil selfTest', 15); } catch (x) {}
}

/* ===================== Data untuk dashboard web (Vercel) =====================
 * GET ?action=dashboard → isi tiga sheet data untuk grafik dashboard.
 * Kolom yang bisa mengenali orang TIDAK dikirim: nama, nomor HP, email, titik lokasi, desa, kode usaha, perangkat.
 * Dashboard hanya memakai kolom statistik (tanggal, jenis usaha, pendapatan, data pengunjung, dll).
 */
var DASH_SEMBUNYI_ = { kunci: 1, email: 1, no_hp: 1, perangkat: 1, diterima: 1, nama: 1, nama_pelaku: 1, nama_usaha: 1,
  lat: 1, lng: 1, akurasi_m: 1, kode_usaha: 1, status_kirim: 1, asal_desa: 1, dom_desa: 1, tanggal: 1, waktu_input: 1 };
var DASH_EMAIL_UJI_ = { 'test@gmail.com': 1, 'belajarbersama2903@gmail.com': 1, 'ucupm911@gmail.com': 1 };
function dataDashboard_() {
  var ss = SpreadsheetApp.getActive();
  var res = { ok: true, app: 'Gebyar Semarak Merah Putih', v: VERSION, generatedAt: new Date().toISOString(), sheets: {} };
  var bersih = {};
  try { usahaBersih_(indeks_()).forEach(function (x) { bersih[x.baris] = x; }); } catch (x) {}
  [SHEETS.identitas.name, SHEETS.karakteristik.name, SHEETS.pengunjung.name].forEach(function (name) {
    var sh = ss.getSheetByName(name), rows = [];
    res.sheets[name] = rows;
    if (!sh || sh.getLastRow() < 2) return;
    var values = sh.getDataRange().getValues(), heads = values[0].map(String);
    for (var r = 1; r < values.length; r++) {
      var v = values[r];
      if (!v.some(function (c) { return c !== '' && c !== null; })) continue;
      var raw = {};
      heads.forEach(function (h, i) { if (h) raw[h] = v[i]; });
      var email = canon_(unq_(raw.email)), nama = unq_(raw.nama_pelaku || raw.nama || '').trim().toLowerCase(),
          usaha = unq_(raw.nama_usaha || '').trim().toLowerCase();
      var uji = Boolean(DASH_EMAIL_UJI_[email] || email.indexOf('test') !== -1 || ['test', 'aku', 'hhh'].indexOf(nama) >= 0 ||
        ['test', 'aku', 'uuuh'].indexOf(usaha) >= 0);
      var asal = unq_(raw.kode_usaha) || email, key = '';
      if (asal) key = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, asal).slice(0, 5)
        .map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
      var o = { _row: r + 1, _is_test: uji, id: unq_(raw.id), usaha_key: key,
                tanggal: raw.tanggal ? fmt_(raw.tanggal) : '', waktu_input: unq_(raw.waktu_input) };
      heads.forEach(function (h, i) {
        if (!h || DASH_SEMBUNYI_[h] || h === 'id') return;
        var x = v[i];
        o[h] = (x === null || x === undefined) ? '' : (typeof x === 'string' ? unq_(x) : x);
      });
      var b = name === SHEETS.karakteristik.name ? bersih[r + 1] : null;
      if (b) {   // angka uang dari Data_Bersih_Usaha; baris yang tidak dihitung ditandai _is_test agar dashboard web melewatinya
        if (!b.pakai) { o._is_test = true; o._alasan = b.alasan; }
        else {
          o.pendapatan_harian_dilaporkan = o.pendapatan_harian;
          o.omzet_harian = b.omzet; o.pendapatan_harian = b.pendapatan; o.pengeluaran_harian = b.pengeluaran;
          KOMPONEN_.forEach(function (k) { if (k[1] in o) o[k[1]] = b[k[0]]; });
          o._disesuaikan = b.catatan.length > 0;
        }
      }
      rows.push(o);
    }
  });
  try {
    var E = estimasiTim_();
    if (E) {
      res.sheets.Karakteristik_Usaha_Estimasi = E.rows.map(function (x) {
        return { tanggal: x.t, usaha_key: x.key, status_data: x.status, aktif: x.aktif, omzet_harian: x.omzet, pendapatan_harian: x.pend,
                 pengeluaran_harian: x.keluar, jumlah_transaksi: x.trx, biaya_tenaga_kerja: x.upah, biaya_produksi: x.bahan, op_total: x.op };
      });
      res.estimasi = { sumber: ESTIMASI_, periode: E.periode, baris: E.rows.length,
        catatan: 'Estimasi bersyarat (skenario moderat): laporan aktual + taksiran untuk hari tanpa laporan. Pendapatan = omzet − pengeluaran.' };
    }
  } catch (x) {}
  return res;
}

/* ===================== Estimasi seluruh bazar (imputasi tim) =====================
 * Sheet Karakteristik_Usaha_Imputasi berisi 64 usaha × 9 hari (1–9 Des 2026): laporan aktual ditambah taksiran
 * untuk hari tanpa laporan, disusun tim (lihat sheet Metodologi_Estimasi). Server hanya membaca, tidak mengubahnya.
 */
// dibaca oleh dataDashboard_ dan tulisDashboard_
var ESTIMASI_ = 'Karakteristik_Usaha_Imputasi';
function estimasiTim_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ESTIMASI_);
  if (!sh || sh.getLastRow() < 2) return null;
  var v = sh.getDataRange().getValues(), hr = 0;
  for (var j = 0; j < Math.min(10, v.length); j++) { if (v[j].map(String).indexOf('tanggal') >= 0) { hr = j; break; } }   // judul kolom bisa di bawah baris judul
  var H = v[hr].map(String), c = function (h) { return H.indexOf(h); };
  var g = function (r, h) { var i = c(h); return i >= 0 ? num_(r[i]) : 0; };
  var rows = [], tgl = {};
  for (var i = hr + 1; i < v.length; i++) {
    var r = v[i], t = c('tanggal') >= 0 ? fmt_(r[c('tanggal')]) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) continue;
    var kode = c('kode_usaha') >= 0 ? String(r[c('kode_usaha')] || '') : '';
    var key = kode ? Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, kode).slice(0, 5)
      .map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('') : '';
    tgl[t] = 1;
    rows.push({ t: t, key: key, status: c('status_data') >= 0 ? String(r[c('status_data')] || '') : '', aktif: g(r, 'aktif_skenario') ? 1 : 0,
      omzet: g(r, 'omzet_harian'), pend: g(r, 'pendapatan_harian'), keluar: g(r, 'pengeluaran_harian'), trx: g(r, 'jumlah_transaksi'),
      upah: g(r, 'biaya_tenaga_kerja'), bahan: g(r, 'biaya_produksi'), op: g(r, 'op_total') });
  }
  if (!rows.length) return null;
  var d = Object.keys(tgl).sort();
  var tot = function (k, f) { return jumlah_(rows.filter(f || function () { return true; }).map(function (x) { return x[k]; })); };
  return { rows: rows, periode: d[0] + '/' + d[d.length - 1], omzet: tot('omzet'), pend: tot('pend'), keluar: tot('keluar'), trx: tot('trx'),
    omzetAktual: tot('omzet', function (x) { return statusAktual_(x.status); }) };
}

/* ===================== Perbaikan data sekali jalan (10 Desember 2026) =====================
 * Membereskan kerusakan saat server sempat tertimpa kode versi lama (9-10 Des 2026). Berjalan otomatis SATU KALI
 * lewat pemicu 10 menit (bisa juga dijalankan manual: fungsi perbaikiData). Aman diulang: hanya mengubah yang perlu.
 *  1. Mengembalikan judul kolom "diterima" yang terhapus (sheet Pengunjung, kolom C).
 *  2. Menghapus baris kembar (id dan seluruh isi sama; hanya jam diterima server yang boleh berbeda).
 *  3. Mengisi lagi jam diterima Karakteristik_Usaha dari salinan di Sheet3.
 *  4. Menyeragamkan nomor HP ke format 08... seperti yang dikirim aplikasi.
 *  5. Merapikan ulang tampilan tabel (format angka/rupiah per kolom).
 * Catatan hasil ditulis di sheet Log_Error dengan awalan INFO.
 */
var PERBAIKAN_ = 'perbaikan_20261210';
function perbaikanSekali_() {
  var p = PropertiesService.getScriptProperties();
  if (p.getProperty(PERBAIKAN_) === 'selesai') return;
  perbaikiData();
  p.setProperty(PERBAIKAN_, 'selesai');
  p.setProperty('perlu_perbarui', '1');
}
function adalahTanggal_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }
function keTanggal_(v) {   // Date, atau teks "dd/mm/yyyy hh:mm:ss"
  if (adalahTanggal_(v)) return v;
  var m = String(v || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
}
function judulKolom_(sh) { return sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : []; }
/** Apakah ada rumus di sheet lain yang menunjuk ke sheet ini? (kalau ada, baris tidak dihapus agar rumus tidak rusak) */
function dirujukRumus_(nama) {
  var ss = SpreadsheetApp.getActive(), pola = new RegExp("'?" + nama + "'?!", 'i');
  return ss.getSheets().some(function (sh) {
    if (sh.getName() === nama || !sh.getLastRow() || !sh.getLastColumn()) return false;
    return sh.getDataRange().getFormulas().some(function (r) { return r.some(function (f) { return f && pola.test(f); }); });
  });
}
function perbaikiData() {
  var ss = SpreadsheetApp.getActive(), log = [];
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    // 1. judul kolom "diterima" yang terhapus
    Object.keys(SHEETS).forEach(function (k) {
      var sh = ss.getSheetByName(SHEETS[k].name);
      if (!sh || sh.getLastRow() < 2) return;
      var h = judulKolom_(sh);
      if (h.indexOf('diterima') >= 0 || h[2] !== '') return;
      var n = Math.min(sh.getLastRow() - 1, 100), v = sh.getRange(2, 3, n, 1).getValues();
      var tgl = v.filter(function (x) { return adalahTanggal_(x[0]); }).length;
      if (tgl >= n * 0.8) { sh.getRange(1, 3).setValue('diterima'); log.push(sh.getName() + ': judul kolom C dikembalikan menjadi "diterima"'); }
    });
    // 2. baris kembar persis (id sama dan seluruh isi sama)
    Object.keys(SHEETS).forEach(function (k) {
      var sh = ss.getSheetByName(SHEETS[k].name);
      if (!sh || sh.getLastRow() < 3) return;
      var h = judulKolom_(sh), cId = h.indexOf('id'), cDt = h.indexOf('diterima');
      if (cId < 0) return;
      var v = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getValues(), lihat = {}, hapus = [];
      v.forEach(function (row, i) {
        var id = unq_(row[cId]);
        if (!id) return;
        var isi = JSON.stringify(row.filter(function (x, j) { return j !== cDt; }));   // jam terima server boleh beda beberapa milidetik
        if (lihat[id] === undefined) lihat[id] = isi; else if (lihat[id] === isi) hapus.push(i + 2);
      });
      if (!hapus.length) return;
      if (dirujukRumus_(sh.getName())) { log.push(sh.getName() + ': ' + hapus.length + ' baris kembar TIDAK dihapus karena sheet ini dirujuk rumus di sheet lain (baris ' + hapus.join(', ') + ')'); return; }
      hapus.reverse().forEach(function (r) { sh.deleteRow(r); });
      log.push(sh.getName() + ': ' + hapus.length + ' baris kembar dihapus (baris ' + hapus.reverse().join(', ') + ')');
    });
    // 3. jam diterima Karakteristik_Usaha dari Sheet3
    var K = ss.getSheetByName(SHEETS.karakteristik.name), S3 = ss.getSheetByName('Sheet3');
    if (K && S3 && K.getLastRow() > 1 && S3.getLastRow() > 1) {
      var sv = S3.getRange(1, 1, S3.getLastRow(), S3.getLastColumn()).getValues(), sh0 = sv[0].map(String);
      var sId = sh0.indexOf('id'), sDt = sh0.indexOf('diterima');
      if (sDt < 0 && sh0[2] === '') sDt = 2;
      var kh = judulKolom_(K), kId = kh.indexOf('id'), kDt = kh.indexOf('diterima');
      if (sId >= 0 && sDt >= 0 && kId >= 0 && kDt >= 0) {
        var peta = {};
        for (var i = 1; i < sv.length; i++) { var t = keTanggal_(sv[i][sDt]); if (t) peta[unq_(sv[i][sId])] = t; }
        var n = K.getLastRow() - 1, ids = K.getRange(2, kId + 1, n, 1).getValues(), dts = K.getRange(2, kDt + 1, n, 1).getValues(), isi = 0;
        for (var j = 0; j < n; j++) {
          var w = peta[unq_(ids[j][0])];
          if ((dts[j][0] === '' || dts[j][0] === null) && w) { dts[j][0] = w; isi++; }
        }
        if (isi) { K.getRange(2, kDt + 1, n, 1).setValues(dts); log.push(K.getName() + ': ' + isi + ' jam diterima diisi lagi dari Sheet3'); }
      }
    }
    // 4. nomor HP kembali ke format 08... (kode usaha tidak berubah karena dihitung dari nomor yang sudah dinormalkan)
    var I = ss.getSheetByName(SHEETS.identitas.name);
    if (I && I.getLastRow() > 1) {
      var cH = judulKolom_(I).indexOf('no_hp');
      if (cH >= 0) {
        var rg = I.getRange(2, cH + 1, I.getLastRow() - 1, 1), hp = rg.getValues(), ubah = 0;
        hp.forEach(function (r) {
          var s = unq_(r[0]).trim(), nrm = normHp_(s);
          if (s && (nrm !== s || typeof r[0] === 'number') && /^0\d{8,13}$/.test(nrm)) ubah++;
          r[0] = s && /^0\d{8,13}$/.test(nrm) ? nrm : r[0];
        });
        // format Teks biasa dulu: tanpa ini Sheets mengubah "0853..." menjadi angka 853... (nol depan hilang)
        if (ubah) { rg.setNumberFormat('@'); rg.setValues(hp); log.push(I.getName() + ': ' + ubah + ' nomor HP diseragamkan ke format 08... (disimpan sebagai teks)'); }
      }
    }
  } finally { lock.releaseLock(); }
  // 5. tampilan tabel
  try { rapikanTampilan(); log.push('Tampilan tabel dirapikan ulang'); } catch (x) { log.push('Merapikan tampilan: GAGAL (' + x + ')'); }
  var ringkas = 'INFO perbaikan data 10 Des 2026: ' + (log.length ? log.join(' | ') : 'tidak ada yang perlu diperbaiki');
  try { logError_(ringkas, ''); } catch (x) {}
  Logger.log(ringkas);
  return log;
}

/* ===================== Data bersih pelaku usaha =====================
 * Isian uang pelaku usaha sering tidak saling cocok (hanya 20 dari 70 laporan per 10 Des 2026 yang memenuhi
 * pendapatan bersih = omzet − pengeluaran). Data asli di Karakteristik_Usaha TIDAK diubah; versi bersihnya ditulis ke sheet
 * Data_Bersih_Usaha lengkap dengan catatan per baris, dan dipakai oleh sheet Dashboard serta dashboard web (?action=dashboard).
 * Aturan (berurutan):
 *  1. Isian ganda (usaha + tanggal sama), data uji coba, dan omzet Rp 0 tidak dihitung.
 *  2. Angka uang di atas 0 tetapi di bawah Rp 1.000 dianggap kurang tiga nol (Rp 50 → Rp 50.000).
 *  3. Pendapatan bersih yang dilaporkan dipakai bila lebih kecil dari omzet; pengeluaran harian = omzet − pendapatan
 *     (rincian biaya sering memuat stok/sewa untuk beberapa hari, atau sebaliknya tidak lengkap).
 *  4. Bila pendapatan ≥ omzet tetapi rincian biaya < omzet: pendapatan = omzet − rincian biaya.
 *  5. Bila keduanya tidak masuk akal: pendapatan = omzet × margin tengah laporan yang konsisten.
 * Hasilnya selalu: omzet = pendapatan bersih + pengeluaran harian.
 */
var BERSIH = 'Data_Bersih_Usaha';
var KOMPONEN_ = [['upah', 'biaya_tenaga_kerja', 'Upah'], ['bahan', 'biaya_produksi', 'Bahan baku'], ['sewa', 'op_sewa_lapak', 'Sewa lapak'],
  ['inet', 'op_internet', 'Internet'], ['listrik', 'op_listrik', 'Listrik'], ['parkir', 'op_parkir', 'Parkir'], ['bersih', 'op_kebersihan', 'Kebersihan']];
function rpTeks_(n) { return 'Rp ' + ribuan_(n); }
function usahaBersih_(ix) {
  var K = ix.K, out = [];
  if (!K) return out;
  var kc = function (h) { return K.col(h); }, ambil = function (v, i) { return i >= 0 ? v[i] : ''; }, seen = {};
  K.rows.forEach(function (v, i) {
    var t = fmt_(ambil(v, kc('tanggal'))), id = unq_(ambil(v, kc('id')));
    if (!id && !t) return;
    var em = kc('email') >= 0 ? canon_(unq_(v[kc('email')])) : '';
    var kd = unq_(ambil(v, kc('kode_usaha'))), kode = validKode_(kd) ? kd : (ix.byEmail[em] || '');
    var u = kode ? ix.byKode[kode] : null, g = function (h) { return num_(ambil(v, kc(h))); };
    var x = { baris: i + 2, id: id, t: t, kode: kode, u: u, em: em, trx: g('jumlah_transaksi'), tkB: g('tk_dibayar'), tkT: g('tk_tidak_dibayar'),
      bayar: pisah_(unq_(ambil(v, kc('metode_pembayaran')))), kumpul: unq_(ambil(v, kc('metode_pengumpulan'))),
      omzetAsli: g('omzet_harian'), pendAsli: g('pendapatan_harian'), keluarAsli: g('pengeluaran_harian'), catatan: [], pakai: true, alasan: '' };
    var nol3 = function (a, label) {
      if (a > 0 && a < 1000) { x.catatan.push(label + ' ' + rpTeks_(a) + ' dibaca ' + rpTeks_(a * 1000) + ' (kurang tiga nol)'); return a * 1000; }
      return a;
    };
    x.omzet = nol3(x.omzetAsli, 'Omzet');
    x.pendLapor = nol3(x.pendAsli, 'Pendapatan');
    x.rinci = 0;
    KOMPONEN_.forEach(function (k) { x[k[0]] = nol3(g(k[1]), k[2]); x.rinci += x[k[0]]; });
    var kunci = (kode || em || id) + '|' + t;
    var nmU = u ? String(u.nama_usaha || '').trim().toLowerCase() : '';
    if (seen[kunci]) { x.pakai = false; x.alasan = 'Isian ganda: usaha dan tanggal yang sama sudah tercatat'; }
    else if (DASH_EMAIL_UJI_[em] || em.indexOf('test') !== -1 || ['test', 'aku', 'uuuh'].indexOf(nmU) >= 0) {
      x.pakai = false; x.alasan = 'Data uji coba (ada di daftar uji coba dashboard' + (u ? '' : '; akun tidak terhubung ke usaha terdaftar') + ')';
    } else if (x.omzet <= 0) {
      x.pakai = false; x.alasan = 'Omzet Rp 0 (tidak ada penjualan); biaya ' + rpTeks_(x.rinci) + ' kemungkinan persiapan, tidak dihitung sebagai biaya harian';
    }
    if (!seen[kunci]) seen[kunci] = 1;
    out.push(x);
  });
  var cocok = function (x) { return x.pendLapor >= 0 && x.pendLapor < x.omzet && Math.abs(x.omzet - x.rinci - x.pendLapor) <= Math.max(0.1 * x.omzet, 1000); };
  var margin = median_(out.filter(function (x) { return x.pakai && cocok(x); }).map(function (x) { return x.pendLapor / x.omzet; }));
  if (!(margin > 0 && margin < 1)) margin = median_(out.filter(function (x) { return x.pakai && x.pendLapor >= 0 && x.pendLapor < x.omzet; })
    .map(function (x) { return x.pendLapor / x.omzet; })) || 0.5;
  out.forEach(function (x) {
    x.margin = margin;
    if (!x.pakai) { x.pendapatan = 0; x.pengeluaran = 0; return; }
    var o = x.omzet, p = x.pendLapor, r = x.rinci;
    if (p >= 0 && (p < o || (p === o && r === 0))) {
      x.pendapatan = p; x.pengeluaran = o - p;
      var beda = r - (o - p);
      if (Math.abs(beda) > Math.max(0.1 * o, 1000)) x.catatan.push(beda > 0
        ? 'Rincian biaya ' + rpTeks_(r) + ' lebih besar dari omzet − pendapatan; kemungkinan termasuk stok/sewa untuk beberapa hari. Pengeluaran hari ini dihitung ' + rpTeks_(o - p)
        : 'Rincian biaya hanya ' + rpTeks_(r) + '; sebagian biaya kemungkinan tidak dirinci. Pengeluaran hari ini dihitung ' + rpTeks_(o - p));
    } else if (r < o) {
      x.pendapatan = o - r; x.pengeluaran = r;
      x.catatan.push('Pendapatan bersih dilaporkan ' + rpTeks_(p) + ' (tidak lebih kecil dari omzet); dihitung ulang: omzet − rincian biaya = ' + rpTeks_(o - r));
    } else {
      x.pendapatan = Math.round(o * margin / 1000) * 1000; x.pengeluaran = o - x.pendapatan;
      x.catatan.push('Pendapatan ' + rpTeks_(p) + ' dan rincian biaya ' + rpTeks_(r) + ' tidak masuk akal terhadap omzet ' + rpTeks_(o) +
        '; memakai margin tengah ' + pctTeks_(margin) + ' dari laporan yang konsisten');
    }
  });
  return out;
}
function tulisBersih_(ix) {
  var ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName(BERSIH)) { try { ss.insertSheet(BERSIH, 3); } catch (x) {} }
  var sh = lembar_(BERSIH), list = (ix.bersih || usahaBersih_(ix)).slice();
  list.sort(function (a, b) { return a.t < b.t ? -1 : (a.t > b.t ? 1 : a.baris - b.baris); });
  var pakai = list.filter(function (x) { return x.pakai; }), ubah = pakai.filter(function (x) { return x.catatan.length; }).length;
  var tot = function (k) { return jumlah_(pakai.map(function (x) { return x[k]; })); };
  var margin = list.length ? list[0].margin : 0;
  judulLembar_(sh, 'Data bersih pelaku usaha', 'Dipakai oleh sheet Dashboard dan dashboard web · data asli di Karakteristik_Usaha tidak diubah · diperbarui ' +
    jamIni_() + ' WIB, otomatis tiap 10 menit');
  sh.getRange(3, 1).setValue(pakai.length + ' laporan dihitung (' + ubah + ' disesuaikan) · ' + (list.length - pakai.length) + ' tidak dihitung · omzet ' +
    rpTeks_(tot('omzet')) + ' = pendapatan bersih ' + rpTeks_(tot('pendapatan')) + ' + pengeluaran ' + rpTeks_(tot('pengeluaran'))).setFontWeight('bold');
  sh.getRange(4, 1).setValue('Aturan: (1) isian ganda, uji coba, dan omzet Rp 0 tidak dihitung; (2) angka di bawah Rp 1.000 dianggap kurang tiga nol; ' +
    '(3) pendapatan bersih memakai jawaban pelaku usaha bila lebih kecil dari omzet, dan pengeluaran harian = omzet − pendapatan; ' +
    '(4) bila pendapatan ≥ omzet: pendapatan = omzet − rincian biaya; (5) bila keduanya tidak masuk akal: margin tengah ' + pctTeks_(margin) +
    ' dari laporan yang konsisten. Rincian upah/bahan/operasional hanya dikoreksi salah ketiknya.').setFontColor('#6b5f64').setFontSize(9);
  var head = ['Baris asal', 'Tanggal', 'Nama usaha', 'Kode usaha', 'Status', 'Omzet', 'Pendapatan bersih (dilaporkan)', 'Pendapatan bersih (dipakai)',
    'Rincian biaya (dilaporkan)', 'Pengeluaran harian (dipakai)', 'Upah', 'Bahan baku', 'Operasional', 'Transaksi', 'Catatan'];
  var R0 = 6;
  cukupBaris_(sh, list.length + R0 + 1);
  try { sh.setHiddenGridlines(true); } catch (x) {}
  sh.getRange(1, 1, list.length + R0 + 1, head.length).setFontFamily(FONT).setVerticalAlignment('middle');
  sh.getRange(1, 1).setFontFamily(FONT_JUDUL);
  sh.getRange(R0, 1, 1, head.length).setValues([head]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#c8102e')
    .setHorizontalAlignment('center').setWrap(true);
  sh.setRowHeight(R0, 42);
  sh.setFrozenRows(R0);
  [70, 80, 200, 95, 150, 105, 115, 115, 115, 115, 95, 95, 95, 80, 460].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (!list.length) return;
  var body = list.map(function (x) {
    var op = x.sewa + x.inet + x.listrik + x.parkir + x.bersih;
    var st = !x.pakai ? 'Tidak dihitung' : (x.catatan.length ? 'Dihitung, disesuaikan' : 'Dihitung');
    return [x.baris, tglPendek_(x.t), cell_(x.u ? x.u.nama_usaha : '(tanpa data usaha)'), cell_(x.kode || '-'), st, x.omzet, x.pendAsli,
      x.pakai ? x.pendapatan : '', x.keluarAsli, x.pakai ? x.pengeluaran : '', x.upah, x.bahan, op, x.trx, cell_(x.pakai ? x.catatan.join(' · ') : x.alasan)];
  });
  var rg = sh.getRange(R0 + 1, 1, body.length, head.length);
  rg.setValues(body).setFontSize(10).setBorder(true, true, true, true, true, true, '#e5d5d8', SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(R0 + 1, 6, body.length, 8).setNumberFormat(RP);
  sh.getRange(R0 + 1, 14, body.length, 1).setNumberFormat(ANGKA);
  sh.getRange(R0 + 1, 15, body.length, 1).setWrap(true);
  [1, 2, 4, 5, 14].forEach(function (c) { sh.getRange(R0 + 1, c, body.length, 1).setHorizontalAlignment('center'); });
  [8, 10].forEach(function (c) { sh.getRange(R0 + 1, c, body.length, 1).setFontWeight('bold'); });
  sh.getRange(R0 + 1, 5, body.length, 1).setBackgrounds(body.map(function (b) {
    return [b[4] === 'Dihitung' ? '#dcfce7' : (b[4] === 'Tidak dihitung' ? '#e5e7eb' : '#fef3c7')]; }));
  try { sh.getRange(R0, 1, body.length + 1, head.length).createFilter(); } catch (x) {}
  try { sh.setTabColor('#0a5ca8'); } catch (x) {}
}
/** Omzet yang berasal dari laporan sungguhan di dalam tabel estimasi (status Aktual atau Aktual / imputasi). */
function totOmzetLapor_(E) {
  return jumlah_(E.rows.filter(function (x) { return statusAktual_(x.status); }).map(function (x) { return x.omzet; }));
}
/** Status baris estimasi yang berasal dari laporan sungguhan ("Aktual", "Aktual / imputasi", "AKTUAL/CAMPURAN", ...). */
function statusAktual_(s) { return String(s || '').trim().toLowerCase().indexOf('aktual') === 0; }

