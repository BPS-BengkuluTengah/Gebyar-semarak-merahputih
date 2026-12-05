/**
 * Gebyar Semarak Merah Putih: server Google Apps Script (versi 5).
 *
 * MEMASANG / MEMPERBARUI (urutannya penting):
 *  1. Di spreadsheet: Ekstensi > Apps Script. Hapus semua kode lama, tempel SELURUH isi berkas ini, lalu Simpan.
 *  2. Pilih fungsi `setup` di samping tombol Jalankan, lalu klik Jalankan. Izinkan akses bila diminta.
 *     Lihat Log eksekusi: semua baris harus OK. setup tidak menghapus data apa pun. Yang dilakukan:
 *       - menambah kolom baru di sebelah kanan (kode usaha dan wilayah baku),
 *       - mengisi kolom baru itu untuk data lama,
 *       - membuat sheet Rekap_Harian dan Dashboard,
 *       - memasang pembaruan otomatis rekap dan dashboard tiap 10 menit.
 *  3. Terapkan > Kelola deployment > ikon pensil > Versi: Versi baru > Terapkan. URL aplikasi web tetap sama.
 *  Cek: buka URL /exec di browser, harus tampil "v":5.
 *
 * Tidak ada data ganda:
 *   identitas     : satu per kode usaha (dibuat dari nomor HP + nama usaha)
 *   karakteristik : satu per kode usaha per tanggal (kiriman aplikasi lama yang memakai email dipetakan ke kode usahanya)
 *   pengunjung    : satu per perangkat per tanggal (bila batas aktif), kalau tidak satu per id
 */
var VERSION = 5;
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
var REKAP = 'Rekap_Harian', DASH = 'Dashboard';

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
 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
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
        cJ = I.col('jenis_usaha_rinci');
    I.rows.forEach(function (v) {
      var hp = unq_(v[cH]), nm = unq_(v[cN]);
      if (!validKode_(unq_(v[cK])) && !hp && !nm) return;   // baris kosong
      var kode = validKode_(unq_(v[cK])) ? unq_(v[cK]) : kodeUsaha_(hp, nm);
      var em = cE >= 0 ? canon_(unq_(v[cE])) : '';
      if (em && !byEmail[em]) byEmail[em] = kode;
      if (byKode[kode]) return;
      var u = { kode: kode, nama_usaha: nm, nama_pelaku: unq_(v[cP]), no_hp: normHp_(hp), email: em, rinci: unq_(v[cJ]), tanggal: {} };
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
  var ss = SpreadsheetApp.getActive(), urut = [DASH, REKAP];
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
  try { tulisRekap_(ix); } catch (x) { err.push('rekap: ' + x); }
  try { tulisDashboard_(ix); } catch (x) { err.push('dashboard: ' + x); }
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
  var head = ['No', 'Hari ini', 'Nama usaha', 'Nama pelaku', 'No HP', 'Jumlah hari mengisi', 'Terakhir mengisi', 'Pengingat', 'Kode usaha'];
  sh.getRange(5, 1, 1, head.length).setValues([head]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#c8102e')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sh.setRowHeight(5, 34);
  sh.setFrozenRows(5);
  [44, 80, 220, 170, 125, 95, 95, 95, 95].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (!list.length) { sh.getRange(6, 1).setValue('Belum ada pelaku usaha yang terdaftar.').setFontColor('#6b5f64'); return; }
  if (sh.getMaxRows() < list.length + 6) sh.insertRowsAfter(sh.getMaxRows(), list.length + 6 - sh.getMaxRows());
  var body = list.map(function (r, i) {
    return [i + 1, r.st, cell_(r.u.nama_usaha), cell_(r.u.nama_pelaku), cell_(r.u.no_hp), r.n, cell_(r.akhir ? tglPendek_(r.akhir) : '-'), '',
            cell_(r.u.kode)];
  });
  var rg = sh.getRange(6, 1, body.length, head.length);
  rg.setValues(body).setVerticalAlignment('middle').setFontSize(10)
    .setBorder(true, true, true, true, true, true, '#e5d5d8', SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(6, 2, body.length, 1).setBackgrounds(list.map(function (r) { return [r.st === 'Sudah' ? '#dcfce7' : '#fee2e2']; }))
    .setFontColors(list.map(function (r) { return [r.st === 'Sudah' ? '#14532d' : '#991b1b']; })).setFontWeight('bold').setHorizontalAlignment('center');
  [1, 6, 7, 9].forEach(function (c) { sh.getRange(6, c, body.length, 1).setHorizontalAlignment('center'); });
  sh.getRange(6, 8, body.length, 1).setRichTextValues(list.map(function (r) {
    var url = r.st === 'Belum' ? waUrl_(r.u) : '';
    var b = SpreadsheetApp.newRichTextValue().setText(url ? 'Kirim WA' : '-');
    if (url) b.setLinkUrl(url);
    return [b.build()];
  })).setHorizontalAlignment('center');
  try { sh.setTabColor('#15803d'); } catch (x) {}
}

/** Sheet Dashboard: angka ringkasan + tabel kecil + grafik bawaan Google Sheets. */
function tulisDashboard_(ix) {
  var sh = lembar_(DASH), hari = hariIni_();
  var P = baca_(SHEETS.pengunjung.name), K = ix.K;
  var pc = function (h) { return P ? P.col(h) : -1; }, kc = function (h) { return K ? K.col(h) : -1; };
  var num = function (v) { return typeof v === 'number' ? v : (Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')) || 0); };

  // ---- pengunjung ----
  var pv = P ? P.rows.filter(function (v) { return unq_(v[pc('id')]) || unq_(v[pc('tanggal')]); }) : [];
  var perHariP = {}, uangHariP = {}, belanja = [], puas = {}, tujuan = {}, kerja = {}, kab = {}, kecBT = {}, beliYa = 0, beliN = 0;
  var komp = [['Makanan & minuman', 'pg_makan_minum'], ['Belanja produk UMKM', 'pg_belanja'], ['Transportasi', 'pg_transport'],
              ['Parkir', 'pg_parkir'], ['Lainnya', 'pg_lainnya']].map(function (x) { return [x[0], x[1], 0]; });
  pv.forEach(function (v) {
    var t = fmt_(v[pc('tanggal')]);
    perHariP[t] = (perHariP[t] || 0) + 1;
    var tot = num(v[pc('pg_total')]);
    belanja.push(tot); uangHariP[t] = (uangHariP[t] || 0) + tot;
    tambah_(puas, unq_(v[pc('kepuasan')]));
    pisah_(unq_(v[pc('tujuan')])).forEach(function (x) { tambah_(tujuan, x); });
    tambah_(kerja, unq_(v[pc('pekerjaan')]));
    var kb = unq_(v[pc('dom_kabupaten_baku')]) || bakuKab_(unq_(v[pc('dom_kabupaten')]), unq_(v[pc('dom_kecamatan')]), unq_(v[pc('dom_desa')]));
    tambah_(kab, kb || '(tidak diisi)');
    if (kb === 'Bengkulu Tengah') tambah_(kecBT, unq_(v[pc('dom_kecamatan_baku')]) || bakuKec_(unq_(v[pc('dom_kecamatan')]), kb) || '(tidak diisi)');
    var b = unq_(v[pc('beli_produk_lokal')]);
    if (b) { beliN++; if (b === 'Ya') beliYa++; }
    komp.forEach(function (k) { k[2] += num(v[pc(k[1])]); });
  });
  var puasN = 0; Object.keys(puas).forEach(function (k) { puasN += puas[k]; });

  // ---- pelaku usaha ----
  // satu isian per usaha per hari (baris ganda peninggalan versi lama dihitung sekali)
  var seenK = {};
  var kv = K ? K.rows.filter(function (v) {
    var t = fmt_(v[kc('tanggal')]), id = unq_(v[kc('id')]);
    if (!id && !t) return false;
    var em = kc('email') >= 0 ? canon_(unq_(v[kc('email')])) : '';
    var kode = validKode_(unq_(v[kc('kode_usaha')])) ? unq_(v[kc('kode_usaha')]) : (ix.byEmail[em] || em || id);
    if (seenK[kode + '|' + t]) return false;
    seenK[kode + '|' + t] = 1;
    return true;
  }) : [];
  var perHariK = {}, omzetHari = {}, omzet = [], bayar = {};
  kv.forEach(function (v) {
    var t = fmt_(v[kc('tanggal')]);
    perHariK[t] = (perHariK[t] || 0) + 1;
    var o = num(v[kc('omzet_harian')]);
    omzet.push(o); omzetHari[t] = (omzetHari[t] || 0) + o;
    pisah_(unq_(v[kc('metode_pembayaran')])).forEach(function (x) { tambah_(bayar, x); });
  });
  var rinci = {}, mengisiHariIni = 0;
  ix.usaha.forEach(function (u) {
    pisah_(u.rinci).forEach(function (x) { tambah_(rinci, x); });
    if (u.tanggal[hari]) mengisiHariIni++;
  });

  judulLembar_(sh, 'Dashboard Gebyar Semarak Merah Putih',
    'Diperbarui ' + tglPanjang_(hari) + ' pukul ' + jamIni_() + ' WIB · otomatis tiap 10 menit · ' + pv.length + ' pengunjung, ' + kv.length + ' isian usaha');
  var sum = function (a) { var s = 0; a.forEach(function (x) { s += x; }); return s; };
  var pct = function (a, b) { return b ? a / b : 0; };
  var kpi = [
    ['Pengunjung tercatat', pv.length, '#,##0'],
    ['Pengunjung hari ini', perHariP[hari] || 0, '#,##0'],
    ['Pengunjung asal Bengkulu Tengah', pct(kab['Bengkulu Tengah'] || 0, pv.length), '0.0%'],
    ['Total belanja pengunjung tercatat', sum(belanja), '"Rp" #,##0'],
    ['Belanja per pengunjung (median)', median_(belanja), '"Rp" #,##0'],
    ['Pengunjung puas atau sangat puas', pct((puas['Sangat puas'] || 0) + (puas['Puas'] || 0), puasN), '0.0%'],
    ['Pengunjung membeli produk UMKM lokal', pct(beliYa, beliN), '0.0%'],
    ['Pelaku usaha terdaftar', ix.usaha.length, '#,##0'],
    ['Pelaku usaha mengisi hari ini', mengisiHariIni, '#,##0'],
    ['Total omzet usaha tercatat (' + kv.length + ' isian)', sum(omzet), '"Rp" #,##0'],
    ['Omzet harian per usaha (median)', median_(omzet), '"Rp" #,##0']
  ];
  sh.getRange(4, 1, 1, 2).setValues([['Ringkasan', 'Nilai']]).setFontWeight('bold').setFontColor('#ffffff').setBackground('#c8102e');
  sh.getRange(5, 1, kpi.length, 2).setValues(kpi.map(function (k) { return [k[0], k[1]]; }))
    .setBorder(true, true, true, true, true, true, '#e5d5d8', SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(5, 2, kpi.length, 1).setNumberFormats(kpi.map(function (k) { return [k[2]]; })).setFontWeight('bold').setHorizontalAlignment('right');
  sh.getRange(5 + kpi.length, 1).setValue('Median: nilai tengah, tidak terpengaruh satu-dua isian yang sangat besar. Angka usaha berasal dari isian pelaku usaha yang masuk.')
    .setFontColor('#6b5f64').setFontSize(9);

  var tanggal = {};
  Object.keys(perHariP).concat(Object.keys(perHariK)).forEach(function (t) { if (/^\d{4}-\d{2}-\d{2}$/.test(t)) tanggal[t] = 1; });
  var tgl = Object.keys(tanggal).sort();
  var urutKepuasan = ['Sangat puas', 'Puas', 'Kurang puas', 'Tidak puas'];
  var bagian = [
    { judul: 'Pengunjung dan pelaku usaha per hari', jenis: 'column', head: ['Tanggal', 'Pengunjung', 'Usaha mengisi'],
      rows: tgl.map(function (t) { return [tglPendek_(t), perHariP[t] || 0, perHariK[t] || 0]; }) },
    { judul: 'Uang beredar tercatat per hari (Rp)', jenis: 'column', rp: true, head: ['Tanggal', 'Belanja pengunjung', 'Omzet usaha'],
      rows: tgl.map(function (t) { return [tglPendek_(t), uangHariP[t] || 0, omzetHari[t] || 0]; }) },
    { judul: 'Asal pengunjung (kabupaten/kota)', jenis: 'bar', head: ['Kabupaten/kota', 'Pengunjung'], rows: urut_(kab) },
    { judul: 'Kecamatan asal pengunjung dari Bengkulu Tengah', jenis: 'bar', head: ['Kecamatan', 'Pengunjung'], rows: urut_(kecBT) },
    { judul: 'Kepuasan pengunjung', jenis: 'pie', head: ['Kepuasan', 'Pengunjung'],
      rows: urutKepuasan.filter(function (k) { return puas[k]; }).map(function (k) { return [k, puas[k]]; })
        .concat(urut_(puas).filter(function (r) { return urutKepuasan.indexOf(r[0]) < 0; })) },
    { judul: 'Tujuan berkunjung', jenis: 'bar', head: ['Tujuan', 'Pengunjung'], rows: urut_(tujuan) },
    { judul: 'Pekerjaan pengunjung', jenis: 'bar', head: ['Pekerjaan', 'Pengunjung'], rows: urut_(kerja) },
    { judul: 'Rincian belanja pengunjung (Rp)', jenis: 'bar', rp: true, head: ['Jenis belanja', 'Total'],
      rows: komp.filter(function (k) { return k[2] > 0; }).map(function (k) { return [k[0], k[2]]; }) },
    { judul: 'Jenis usaha yang terdaftar', jenis: 'pie', head: ['Jenis', 'Usaha'], rows: urut_(rinci) },
    { judul: 'Metode pembayaran di usaha', jenis: 'pie', head: ['Metode', 'Isian'], rows: urut_(bayar) }
  ];
  var r = 5 + kpi.length + 3, grafik = [];
  sh.setColumnWidth(1, 300); sh.setColumnWidth(2, 150); sh.setColumnWidth(3, 150); sh.setColumnWidth(4, 24);
  bagian.forEach(function (b) {
    sh.getRange(r, 1).setValue(b.judul).setFontWeight('bold').setFontColor('#c8102e').setFontSize(12);
    sh.getRange(r + 1, 1, 1, b.head.length).setValues([b.head]).setFontWeight('bold').setBackground('#f3e8ea');
    if (b.rows.length) {
      if (sh.getMaxRows() < r + b.rows.length + 20) sh.insertRowsAfter(sh.getMaxRows(), r + b.rows.length + 20 - sh.getMaxRows());
      sh.getRange(r + 2, 1, b.rows.length, b.head.length).setValues(b.rows.map(function (x) { return x.map(function (y) { return typeof y === 'string' ? cell_(y) : y; }); }));
      if (b.rp) sh.getRange(r + 2, 2, b.rows.length, b.head.length - 1).setNumberFormat('"Rp" #,##0');
      grafik.push({ jenis: b.jenis, judul: b.judul, baris: r + 1, n: b.rows.length + 1, kolom: b.head.length, jangkar: r });
    } else {
      sh.getRange(r + 2, 1).setValue('Belum ada data').setFontColor('#6b5f64');
    }
    r += Math.max(b.rows.length + 4, 19);
  });
  // grafik dibuat ulang hanya bila tata letaknya berubah (nilai di sel yang sama diperbarui otomatis oleh Sheets)
  var sig = JSON.stringify(grafik.map(function (g) { return [g.jenis, g.baris, g.n, g.kolom]; }));
  var props = PropertiesService.getScriptProperties(), ada = sh.getCharts();
  if (props.getProperty('dash_sig') !== sig || ada.length !== grafik.length) {
    ada.forEach(function (c) { sh.removeChart(c); });
    grafik.forEach(function (g) { sh.insertChart(buatGrafik_(sh, g)); });
    props.setProperty('dash_sig', sig);
  }
  try { sh.setTabColor('#0a5ca8'); } catch (x) {}
}
function buatGrafik_(sh, g) {
  var T = Charts.ChartType;
  var b = sh.newChart().setChartType(g.jenis === 'pie' ? T.PIE : (g.jenis === 'bar' ? T.BAR : T.COLUMN))
    .addRange(sh.getRange(g.baris, 1, g.n, g.kolom)).setNumHeaders(1).setPosition(g.jangkar, 5, 0, 0)
    .setOption('title', g.judul).setOption('width', 640).setOption('height', 340).setOption('colors', WARNA_)
    .setOption('legend', { position: g.jenis === 'pie' ? 'right' : (g.kolom > 2 ? 'top' : 'none') });
  if (g.jenis === 'pie') b.setOption('pieHole', 0.45);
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
