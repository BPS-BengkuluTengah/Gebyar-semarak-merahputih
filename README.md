# Gebyar Semarak Merah Putih — BPS Kabupaten Bengkulu Tengah

Web app (PWA) survei dampak ekonomi Bazar UMKM & Kuliner. Dapat di-install, berjalan **offline**, dan
data dikirim otomatis ke Google Spreadsheet (beberapa sheet) lewat Google Apps Script saat ada sinyal.
Buku panduan pengguna (PDF): `docs/Buku-Panduan-Gebyar-Semarak-Merah-Putih.pdf`.

## Alur
- **Beranda:** logo BPS, "BPS Kabupaten Bengkulu Tengah", judul **Gebyar Semarak Merah Putih**, pilihan **Pelaku usaha** / **Pengunjung**.
- **Pelaku usaha:** masuk dengan Gmail (diingat di perangkat; besok langsung ke form, tombol "Ganti akun" tersedia).
  - Hari pertama: **Identitas usaha** (sekali saja, tombol *Lanjut*) lalu **Karakteristik usaha**.
  - Hari berikutnya: langsung **Karakteristik usaha**, **sekali per hari**. Pelaku usaha yang pindah HP dikenali lewat server.
  - **Asal pemilik usaha:** Desa/Kelurahan dan Kabupaten/Kota.
  - **Jenis usaha** dua kelompok: *Makanan dan minuman, rokok dan tembakau* (rincian: makanan / minuman / rokok dan tembakau, boleh lebih dari satu) atau *Bukan makanan dan minuman, rokok dan tembakau (barang/jasa)* (rincian: barang atau jasa). Rincian disimpan di kolom `jenis_usaha_rinci`.
  - **Tenaga kerja:** pekerja dibayar dan pekerja tidak dibayar.
  - **Pengeluaran per hari:** a. biaya tenaga kerja (upah pekerja yang dibayar), b. biaya produksi (bahan baku usaha), c. biaya operasional (sewa lapak, internet, listrik, parkir, kebersihan). Total dihitung otomatis (a + b + c).
  - Sebelum data harian disimpan muncul **ringkasan konfirmasi** dengan peringatan wajar (mis. pendapatan lebih besar dari omzet), karena isian tidak dapat diubah dari aplikasi.
- **Pengunjung:** QR Code ke form (bisa disalin/dibagikan) + form pengunjung (sekali per hari per perangkat).
- Lokasi (GPS) diambil otomatis pada setiap form (GPS, lalu jaringan bila GPS gagal); tetap bisa disimpan walau lokasi belum tersedia.
- Validasi di perangkat (wajib isi, rentang angka, no HP), penanda progres kolom wajib, total dihitung otomatis.
- **Draf otomatis:** isian yang belum disimpan dipulihkan bila aplikasi tertutup atau HP mati.
- Tampilan kaca (glassmorphism) beranimasi; **mode ringan** otomatis untuk HP lemah atau bila "kurangi gerakan" aktif
  (paksa: `localStorage.gsmp_lite = "1"` atau `"0"`).

## Keandalan data (offline dan online)
- Setiap data lebih dulu disimpan di HP (localStorage + salinan IndexedDB), baru dikirim. Banner di atas layar menunjukkan mode offline, proses kirim, dan konfirmasi terkirim.
- Kirim otomatis saat online, saat aplikasi dibuka kembali, dan dicoba ulang dengan jeda bertahap bila sinyal buruk atau server sibuk.
- **Background Sync:** bila aplikasi sudah ditutup, service worker mengirim data yang tertinggal begitu sinyal kembali (Chrome/Android).
- Pengiriman idempoten: id unik per data + kunci per hari, jadi kirim ulang tidak membuat baris ganda.
- Balasan galat sementara dari server diulang; data baru ditandai "ditolak" setelah 6 kali gagal atau bila server menyatakan tidak sah (tetap tersimpan di HP, dapat dikirim manual lewat tombol "N belum terkirim").
- Semua isian teks dikirim berawalan apostrof sehingga Google Sheets menyimpannya sebagai teks (nol di depan no HP tidak hilang, tanggal tidak berubah tipe, isian berawalan `=` tidak dijalankan sebagai rumus). Ini berlaku juga pada Apps Script versi lama.

## Pemasangan
1. Buat Google Spreadsheet → Extensions › Apps Script → tempel seluruh isi `apps-script/Code.gs` → jalankan `setup` sekali (ikut menjalankan `selfTest`; lihat Execution log, semua baris harus **OK**).
2. Deploy › New deployment › Web app (Execute as: Me; Access: Anyone) → salin URL `/exec` ke `js/config.js` (`APPS_SCRIPT_URL`).
3. **Setelah memperbarui `Code.gs`:** tempel kode baru, jalankan `setup` lagi, lalu Deploy › Manage deployments › ikon pensil › Version: *New version* › Deploy (URL tidak berubah).
   **Cek versi yang aktif:** buka URL `/exec` di browser. Harus tampil `{"ok":true,"app":"Gebyar Semarak Merah Putih","v":4}`. Jika tidak ada `"v"`, yang aktif masih kode lama; aplikasi tetap menyimpan data dengan benar, tetapi pembatas pengunjung, validasi server, dan urutan kolom baru berlaku setelah diperbarui.
4. Hosting statis HTTPS (GitHub Pages/Netlify/dsb.) dari folder ini. Buka sekali saat online agar tersimpan untuk offline, lalu "Pasang aplikasi".
5. Logo ada di `assets/logo-bps.png` (lengkap) dan `assets/logo-mark.png` (lambang untuk header/ikon). Bila diganti, naikkan `CACHE` di `sw.js`.
6. (Opsional) Untuk WebView/APK, bungkus URL hosting dengan TWA/Bubblewrap atau WebView sederhana.

Sheet yang dibuat: `Identitas_Usaha`, `Karakteristik_Usaha`, `Pengunjung`, `Log_Error`. Kolom isian dibuat lengkap dan berurutan oleh `setup`.
**Tampilan tabel:** menu **Gebyar › Rapikan tampilan tabel** (muncul otomatis saat spreadsheet dibuka; juga dijalankan oleh `setup`) memberi header berwarna, lebar kolom, format Rp, baris selang-seling, filter, dan menyembunyikan kolom teknis (`id`, `kunci`, `perangkat`; buka lagi lewat **Tampilkan kolom teknis**).
**Mulai dari kosong** (misalnya setelah uji coba): hapus ketiga sheet data, lalu jalankan `setup`.

## Struktur berkas
| Berkas | Fungsi |
|---|---|
| `index.html`, `css/style.css` | Kerangka dan tampilan (kaca, animasi, mode ringan) |
| `js/app.js` | Logika aplikasi: form, validasi, draf, antrean, tampilan |
| `js/core.js` | Inti bersama halaman dan service worker: format kirim, outbox IndexedDB, klasifikasi balasan server |
| `js/config.js` | Pengaturan (URL Apps Script, batas pengunjung, URL publik) |
| `sw.js` | Cache offline dan Background Sync |
| `apps-script/Code.gs` | Server penerima data (Google Apps Script) |

## Catatan
- Batas "sekali sehari" ditegakkan di perangkat (offline) dan di server (kunci email+tanggal / perangkat+tanggal). Atur `BATAS_PENGUNJUNG_PER_HARI: false` bila satu perangkat dipakai petugas mewawancarai banyak pengunjung; server ikut menerima semuanya.
- Email Gmail disamakan (titik dan `+tag` diabaikan) agar satu akun = satu ID pelaku usaha.
- Hari mengikuti jam HP; pastikan jam otomatis aktif. Bila aplikasi terbuka saat tengah malam, layar "selesai" otomatis berganti ke form hari baru.
- Data yang masih menunggu kirim hanya ada di HP itu (tombol "N belum terkirim" di pojok atas). Jangan hapus data browser atau uninstall sebelum terkirim.
- Nama pelaku usaha disimpan apa adanya; lakukan pengkodean saat rilis data.
- Spreadsheet memuat nama, nomor HP, dan lokasi: batasi berbagi hanya untuk petugas berwenang. Akses "Anyone" hanya untuk Web app penerima data.
