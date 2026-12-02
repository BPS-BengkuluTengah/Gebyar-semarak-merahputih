# Gebyar Semarak Merah Putih — BPS Kabupaten Bengkulu Tengah

Web app (PWA) survei dampak ekonomi Bazar UMKM & Kuliner. Dapat di-install, berjalan **offline**, dan
data dikirim otomatis ke Google Spreadsheet (beberapa sheet) lewat Google Apps Script saat ada sinyal.

## Fitur
- Beranda: logo BPS, "BPS Kabupaten Bengkulu Tengah", judul **Gebyar Semarak Merah Putih**, pilihan **Pedagang** / **Pengunjung**.
- **Pedagang:** masuk dengan Gmail (diingat di perangkat, besok langsung ke form; tombol "Ganti akun" tersedia).
  - Hari pertama: **Identitas Usaha** (sekali saja) lalu **Karakteristik Usaha**.
  - Hari berikutnya: langsung **Karakteristik Usaha**, **sekali per hari**. Pedagang yang pindah HP dikenali lewat server.
  - **Jenis usaha** dua kelompok: *Makanan dan minuman, rokok dan tembakau* (rincian: makanan / minuman / rokok dan tembakau, boleh lebih dari satu) atau *Bukan makanan dan minuman, rokok dan tembakau (barang/jasa)* (rincian: barang atau jasa). Rincian disimpan di kolom `jenis_usaha_rinci`.
- **Pengunjung:** QR Code ke form + form pengunjung (sekali per hari per perangkat).
- Lokasi (GPS) diambil otomatis pada setiap form; tetap bisa disimpan walau GPS belum tersedia.
- Validasi di perangkat (wajib isi, rentang angka, no HP), kolom total dihitung otomatis.
- Offline-first: antrean lokal + service worker; sinkron otomatis saat online dan dicoba ulang tiap 45 detik bila sinyal buruk. Pengiriman idempoten, tidak ada data ganda.

## Pemasangan
1. Buat Google Spreadsheet → Extensions › Apps Script → tempel `apps-script/Code.gs` → jalankan `setup` sekali.
2. Deploy › New deployment › Web app (Execute as: Me; Access: Anyone) → salin URL `/exec` ke `js/config.js` (`APPS_SCRIPT_URL`).
   **Setelah memperbarui `Code.gs`:** tempel kode baru, jalankan `setup` lagi, lalu Deploy › Manage deployments › ikon pensil › Version: *New version* › Deploy (URL tidak berubah).
3. Hosting statis HTTPS (GitHub Pages/Netlify/dsb.) dari folder ini. Buka sekali saat online agar tersimpan untuk offline, lalu "Pasang aplikasi".
4. Logo ada di `assets/logo-bps.png` (lengkap) dan `assets/logo-mark.png` (lambang untuk header/ikon). Bila diganti, naikkan `CACHE` di `sw.js`.
5. (Opsional) Untuk WebView/APK, bungkus URL hosting dengan TWA/Bubblewrap atau WebView sederhana.

Sheet yang dibuat: `Identitas_Usaha`, `Karakteristik_Usaha`, `Pengunjung`, `Log_Error`. Kolom baru ditambahkan otomatis di sisi kanan.
Semua isian teks disimpan sebagai teks (nol di depan no HP tidak hilang, tanggal tidak berubah tipe, isian berawalan `=` tidak dijalankan sebagai rumus).

## Catatan
- Batas "sekali sehari" ditegakkan di perangkat (offline) dan di server (kunci email+tanggal / perangkat+tanggal). Atur `BATAS_PENGUNJUNG_PER_HARI: false` bila satu perangkat dipakai petugas mewawancarai banyak pengunjung; server ikut menerima semuanya.
- Email Gmail disamakan (titik dan `+tag` diabaikan) agar satu akun = satu ID pedagang.
- Hari mengikuti jam HP; pastikan jam otomatis aktif.
- Data yang masih menunggu kirim hanya ada di HP itu (tombol "N belum terkirim" di pojok atas). Jangan hapus data browser atau uninstall sebelum terkirim.
- Nama pelaku usaha disimpan apa adanya; lakukan pengkodean saat rilis data.
