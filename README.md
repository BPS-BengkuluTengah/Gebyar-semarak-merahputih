# Gebyar Semarak Merah Putih — BPS Kabupaten Bengkulu Tengah

Web app (PWA) survei dampak ekonomi Bazar UMKM & Kuliner. Dapat di-install, berjalan **offline**, dan
data dikirim otomatis ke Google Spreadsheet (beberapa sheet) lewat Google Apps Script saat ada sinyal.

## Fitur
- Beranda: logo BPS, "BPS Kabupaten Bengkulu Tengah", judul **Gebyar Semarak Merah Putih**, pilihan **Pedagang** / **Pengunjung**.
- Pedagang: login Gmail (otomatis via Google Sign-In bila `GOOGLE_CLIENT_ID` diisi) → **Identitas Usaha** (sekali saja) → **Karakteristik Usaha** (sekali per hari).
- Pengunjung: QR Code ke form + form pengunjung (sekali per hari per perangkat).
- Lokasi (GPS) diambil otomatis pada setiap form; tetap bisa disimpan walau GPS belum tersedia.
- Offline-first: service worker + antrean lokal; sinkron otomatis saat online (tombol "data belum terkirim" untuk kirim manual). Pengiriman idempoten, tidak ada data ganda.

## Pemasangan
1. Buat Google Spreadsheet → Extensions › Apps Script → tempel `apps-script/Code.gs` → jalankan `setup` sekali.
2. Deploy › New deployment › Web app (Execute as: Me; Access: Anyone) → salin URL ke `js/config.js` (`APPS_SCRIPT_URL`).
3. Hosting statis HTTPS (GitHub Pages/Netlify/dsb.) dari folder ini. Buka sekali saat online agar tersimpan untuk offline, lalu "Pasang aplikasi".
4. Ganti `assets/logo-bps.svg` dengan logo resmi BPS (file placeholder saat ini). Bila ganti nama/format, ubah juga `LOGO` di `js/app.js` dan daftar `ASSETS` di `sw.js` (naikkan `CACHE`).
5. (Opsional) Untuk WebView/APK, bungkus URL hosting dengan TWA/Bubblewrap atau WebView sederhana.

Sheet yang dibuat: `Identitas_Usaha`, `Karakteristik_Usaha`, `Pengunjung`, `Log_Error`.

## Catatan
- Batas "sekali sehari" ditegakkan di perangkat (offline) dan di server (kunci email+tanggal / perangkat+tanggal). Atur `BATAS_PENGUNJUNG_PER_HARI: false` bila satu perangkat dipakai petugas mewawancarai banyak pengunjung.
- Nama pelaku usaha disimpan apa adanya; lakukan pengkodean saat rilis data.
