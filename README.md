# Gebyar Semarak Merah Putih — BPS Kabupaten Bengkulu Tengah

Web app (PWA) survei dampak ekonomi Bazar UMKM & Kuliner. Dapat di-install, berjalan **offline**, dan
data dikirim otomatis ke Google Spreadsheet (beberapa sheet) lewat Google Apps Script saat ada sinyal.

## Alur
- **Beranda:** logo BPS, "BPS Kabupaten Bengkulu Tengah", judul **Gebyar Semarak Merah Putih**, pilihan **Pelaku usaha** / **Pengunjung**.
- **Pelaku usaha:** masuk dengan Gmail (diingat di perangkat; besok langsung ke form, tombol "Ganti akun" tersedia).
  - Hari pertama: **Identitas usaha** (sekali saja, tombol *Lanjut*) lalu **Karakteristik usaha**.
  - Hari berikutnya: langsung **Karakteristik usaha**, **sekali per hari**. Pelaku usaha yang pindah HP dikenali lewat server.
  - **Asal pemilik usaha:** Desa/Kelurahan dan Kabupaten/Kota.
  - **Jenis usaha** dua kelompok: *Makanan dan minuman, rokok dan tembakau* (rincian: makanan / minuman / rokok dan tembakau, boleh lebih dari satu) atau *Bukan makanan dan minuman, rokok dan tembakau (barang/jasa)* (rincian: barang atau jasa). Rincian disimpan di kolom `jenis_usaha_rinci`.
  - **Tenaga kerja:** pekerja dibayar dan pekerja tidak dibayar.
  - **Pengeluaran per hari:** a. biaya tenaga kerja (upah pekerja yang dibayar), b. biaya produksi (bahan baku usaha), c. biaya operasional (sewa lapak, internet, listrik, parkir, kebersihan). Total dihitung otomatis (a + b + c).
- **Pengunjung:** QR Code ke form + form pengunjung (sekali per hari per perangkat).
- Lokasi (GPS) diambil otomatis pada setiap form; tetap bisa disimpan walau GPS belum tersedia.
- Validasi di perangkat (wajib isi, rentang angka, no HP), total dihitung otomatis.
- Offline-first: antrean lokal + service worker; sinkron otomatis saat online dan dicoba ulang tiap 45 detik bila sinyal buruk. Pengiriman idempoten, tidak ada data ganda.

## Pemasangan
1. Buat Google Spreadsheet → Extensions › Apps Script → tempel seluruh isi `apps-script/Code.gs` → jalankan `setup` sekali.
2. Deploy › New deployment › Web app (Execute as: Me; Access: Anyone) → salin URL `/exec` ke `js/config.js` (`APPS_SCRIPT_URL`).
3. **Setelah memperbarui `Code.gs`:** tempel kode baru, jalankan `setup` lagi, lalu Deploy › Manage deployments › ikon pensil › Version: *New version* › Deploy (URL tidak berubah).
   **Cek versi yang aktif:** buka URL `/exec` di browser. Harus tampil `{"ok":true,"app":"Gebyar Semarak Merah Putih","v":3}`. Jika tidak ada `"v"`, yang aktif masih kode lama (nomor HP kehilangan angka 0 di depan, tanggal berubah tipe, kolom tidak berurutan).
4. Hosting statis HTTPS (GitHub Pages/Netlify/dsb.) dari folder ini. Buka sekali saat online agar tersimpan untuk offline, lalu "Pasang aplikasi".
5. Logo ada di `assets/logo-bps.png` (lengkap) dan `assets/logo-mark.png` (lambang untuk header/ikon). Bila diganti, naikkan `CACHE` di `sw.js`.
6. (Opsional) Untuk WebView/APK, bungkus URL hosting dengan TWA/Bubblewrap atau WebView sederhana.

Sheet yang dibuat: `Identitas_Usaha`, `Karakteristik_Usaha`, `Pengunjung`, `Log_Error`. Kolom isian dibuat lengkap dan berurutan oleh `setup`.
**Mulai dari kosong** (misalnya setelah uji coba): hapus ketiga sheet data, lalu jalankan `setup`.
Semua isian teks disimpan sebagai teks (nol di depan no HP tidak hilang, tanggal tidak berubah tipe, isian berawalan `=` tidak dijalankan sebagai rumus).

## Catatan
- Batas "sekali sehari" ditegakkan di perangkat (offline) dan di server (kunci email+tanggal / perangkat+tanggal). Atur `BATAS_PENGUNJUNG_PER_HARI: false` bila satu perangkat dipakai petugas mewawancarai banyak pengunjung; server ikut menerima semuanya.
- Email Gmail disamakan (titik dan `+tag` diabaikan) agar satu akun = satu ID pelaku usaha.
- Hari mengikuti jam HP; pastikan jam otomatis aktif.
- Data yang masih menunggu kirim hanya ada di HP itu (tombol "N belum terkirim" di pojok atas). Jangan hapus data browser atau uninstall sebelum terkirim.
- Nama pelaku usaha disimpan apa adanya; lakukan pengkodean saat rilis data.
