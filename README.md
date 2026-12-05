# Gebyar Semarak Merah Putih, BPS Kabupaten Bengkulu Tengah

Web app (PWA) survei dampak ekonomi Bazar UMKM & Kuliner. Dapat di-install, berjalan **offline**, dan
data dikirim otomatis ke Google Spreadsheet (beberapa sheet) lewat Google Apps Script saat ada sinyal.
Buku panduan pengguna (PDF): `docs/Buku-Panduan-Gebyar-Semarak-Merah-Putih.pdf` (masih menggambarkan versi 2: masuk dengan Gmail).

## Alur
- **Beranda:** logo BPS, "BPS Kabupaten Bengkulu Tengah", judul **Gebyar Semarak Merah Putih**, pilihan **Pelaku usaha** / **Pengunjung**.
- **Pelaku usaha: cukup nomor HP** (tanpa Gmail/email).
  - Hari pertama: ketik nomor HP → **Identitas usaha** (sekali saja, tombol *Lanjut*) → **Karakteristik usaha**.
  - Hari berikutnya: aplikasi (juga bila dibuka dari ikon) **langsung membuka form harian**, **sekali per hari**.
  - **HP baru / HP hilang:** ketik nomor HP yang sama → usaha ditemukan di server → langsung form harian, tanpa mengisi identitas lagi.
  - **Satu HP untuk beberapa usaha** (HP anak atau HP petugas): tombol **Ganti usaha** / **Isi untuk usaha lain**. Semua usaha di HP itu tampil di daftar "Usaha di HP ini"; satu nomor HP boleh punya beberapa usaha.
  - Pendaftaran yang terputus (aplikasi tertutup saat mengisi identitas) bisa **dilanjutkan** dari layar masuk tanpa mengetik nomor lagi.
  - Usaha dikenali dengan **kode usaha** (`U-XXXXXXX`) dari nomor HP + nama usaha, dihitung di HP (juga saat offline) dan di server dengan rumus yang sama.
  - **Asal pemilik usaha:** Kabupaten/Kota **dipilih dari daftar** (luar provinsi: ketik nama kabupaten/kota) dan Desa/Kelurahan.
  - **Jenis usaha** dua kelompok: *Makanan dan minuman, rokok dan tembakau* (rincian: makanan / minuman / rokok dan tembakau, boleh lebih dari satu) atau *Bukan makanan dan minuman, rokok dan tembakau (barang/jasa)* (rincian: barang atau jasa). Rincian disimpan di kolom `jenis_usaha_rinci`.
  - **Omzet lalu pendapatan** dengan penjelasan singkat; setiap isian rupiah menampilkan **terbilang** ("Dua juta lima ratus ribu rupiah") untuk menangkap kelebihan nol.
  - **Tenaga kerja:** pekerja dibayar dan pekerja tidak dibayar.
  - **Pengeluaran per hari:** a. biaya tenaga kerja (upah pekerja yang dibayar), b. biaya produksi (bahan baku usaha), c. biaya operasional (sewa lapak, internet, listrik, parkir, kebersihan). Total dihitung otomatis (a + b + c).
  - **Metode pengumpulan** (pengisian mandiri / wawancara langsung) wajib dipilih.
  - Sebelum data harian disimpan muncul **ringkasan konfirmasi** (dengan terbilang) dan peringatan angka janggal: pendapatan atau pengeluaran lebih besar dari omzet, angka di atas Rp 20 juta per hari, lebih dari 2.000 transaksi, omzet tanpa transaksi.
- **Pengunjung:** QR Code ke form (bisa disalin/dibagikan) + form pengunjung (sekali per hari per perangkat).
  - **Nama boleh dikosongkan.** Domisili: Kabupaten/Kota dan Kecamatan **dipilih dari daftar** (Bengkulu Tengah dan Kota Bengkulu); kabupaten lain/luar provinsi diketik.
  - Pengeluaran di atas Rp 5 juta (atau nilai produk lokal lebih besar dari total) meminta konfirmasi.
- Lokasi (GPS) diambil otomatis pada setiap form (GPS, lalu jaringan bila GPS gagal); tetap bisa disimpan walau lokasi belum tersedia.
- Validasi di perangkat (wajib isi, rentang angka, no HP), penanda progres kolom wajib, total dihitung otomatis.
- **Draf otomatis:** isian yang belum disimpan dipulihkan bila aplikasi tertutup atau HP mati.
- **Panduan "Cara mengisi"**: tombol di beranda, layar masuk, dan setiap form. Isinya penjelasan dengan bahasa sehari-hari (arti omzet, pendapatan bersih, transaksi, pekerja, biaya, dan contoh hitungannya), cara ganti HP, isian pengunjung, dan apa yang terjadi kalau tidak ada sinyal. Bisa dibuka tanpa sinyal. Bagian yang sesuai langsung terbuka, dan tombol Kembali membawa pengguna ke form yang sama dengan isian yang masih utuh.
- **Pengingat harian (notifikasi)**: setelah menyimpan data harian, pelaku usaha ditawari "Nyalakan pengingat". Bila izin diberikan, HP memunculkan satu pemberitahuan per hari (jam 9 pagi sampai 9 malam) kalau ada usaha di HP itu yang belum mengisi hari ini. Ketuk pemberitahuan untuk langsung membuka form.
  - Memakai Periodic Background Sync, jadi **hanya berjalan di Chrome Android dengan aplikasi yang sudah dipasang** di layar utama. Jamnya diatur oleh Chrome (kira-kira sekali atau dua kali sehari, tergantung seberapa sering aplikasi dipakai), jadi tidak bisa dijamin tepat waktu. Di iPhone tidak tersedia.
  - Pengingat utama tetap tautan **Kirim WA** di sheet `Rekap_Harian`.
- **Mode ringan** otomatis untuk HP lemah atau bila "kurangi gerakan" aktif (paksa: `localStorage.gsmp_lite = "1"` atau `"0"`).

## Keandalan data (offline dan online)
- Setiap data lebih dulu disimpan di HP (localStorage + salinan IndexedDB), baru dikirim. Banner di atas layar menunjukkan mode offline, proses kirim, dan konfirmasi terkirim.
- Kirim otomatis saat online, saat aplikasi dibuka kembali, dan dicoba ulang dengan jeda bertahap bila sinyal buruk atau server sibuk.
- **Background Sync:** bila aplikasi sudah ditutup, service worker mengirim data yang tertinggal begitu sinyal kembali (Chrome/Android), sesuai urutan pengisian.
- Pengiriman idempoten: id unik per data + kunci per hari (kode usaha + tanggal), jadi kirim ulang tidak membuat baris ganda, juga bila usaha mengisi dari dua HP.
- Balasan galat sementara dari server diulang; data baru ditandai "ditolak" setelah 6 kali gagal atau bila server menyatakan tidak sah (tetap tersimpan di HP, dapat dikirim manual lewat tombol "N belum terkirim").
- **Masa peralihan:** bila Apps Script belum diperbarui ke versi 5, data pelaku usaha yang mendaftar dengan nomor HP **ditahan aman di HP** (tidak dihitung gagal) dan terkirim otomatis setelah Apps Script diperbarui. Akun Gmail lama tetap berjalan dan otomatis mendapat kode usaha.
- Pembaruan aplikasi yang terputus sinyal (berkas lama dan baru bercampur di cache HP) dideteksi dan diperbaiki sendiri.
- Versi baru sampai sendiri ke HP yang pernah membuka aplikasi: begitu aplikasi dibuka dengan internet, versi baru diunduh dan halaman dimuat ulang otomatis. Kalau pengguna sedang mengetik isian, muat ulang ditunda sampai pindah layar, dan isian tetap tersimpan.
- Semua isian teks dikirim berawalan apostrof sehingga Google Sheets menyimpannya sebagai teks (nol di depan no HP tidak hilang, tanggal tidak berubah tipe, isian berawalan `=` tidak dijalankan sebagai rumus).

## Pemasangan
1. Buat Google Spreadsheet → Extensions › Apps Script → tempel seluruh isi `apps-script/Code.gs` → jalankan `setup` sekali dan beri izin (ikut menjalankan `selfTest`; lihat Execution log, semua baris harus **OK**).
2. Deploy › New deployment › Web app (Execute as: Me; Access: Anyone) → salin URL `/exec` ke `js/config.js` (`APPS_SCRIPT_URL`).
3. **Setelah memperbarui `Code.gs` (urutannya penting):**
   1. Tempel kode baru, simpan.
   2. Pilih fungsi `setup` → **Run** → beri izin bila diminta (versi 5 butuh izin pemicu waktu untuk memperbarui rekap otomatis). Tunggu sampai selesai: di Log eksekusi semua baris berakhiran **OK** (di spreadsheet muncul "Sistem siap. Semua pemeriksaan OK.").
   3. Deploy › Manage deployments › ikon pensil › Version: *New version* › Deploy (URL tidak berubah).
   4. **Cek versi yang aktif:** buka URL `/exec` di browser. Harus tampil `{"ok":true,"app":"Gebyar Semarak Merah Putih","v":5}`.
4. Hosting statis HTTPS (GitHub Pages/Netlify/dsb.) dari folder ini. Buka sekali saat online agar tersimpan untuk offline, lalu "Pasang aplikasi".
5. Logo ada di `assets/logo-bps.png` (lengkap) dan `assets/logo-mark.png` (lambang untuk header/ikon). Bila diganti, naikkan `CACHE` di `sw.js`.
6. (Opsional) Untuk WebView/APK, bungkus URL hosting dengan TWA/Bubblewrap atau WebView sederhana.

## Spreadsheet
- Sheet data: `Identitas_Usaha`, `Karakteristik_Usaha`, `Pengunjung`, `Log_Error`. Kolom isian dibuat lengkap dan berurutan oleh `setup`.
  **Data lama tidak pernah dihapus atau diubah:** pembaruan hanya menambah kolom dan sheet.
- **Kolom turunan** (header biru, dihitung server, juga untuk data lama):
  - `kode_usaha` di Identitas dan Karakteristik: pengenal usaha (menggantikan email). Data lama diisi dari nomor HP + nama usaha.
  - `asal_kabupaten_baku`, `dom_kabupaten_baku`, `dom_kecamatan_baku`: nama wilayah yang dibakukan (mis. "benteng", "Bengkulu tengah", "Kab. Benteng" → **Bengkulu Tengah**). Pakai kolom ini untuk rekap dan grafik.
- **`Rekap_Harian`**: daftar semua usaha dengan status **Sudah/Belum** mengisi hari ini (yang belum di atas), asal kabupaten/kota, nomor HP, jumlah hari mengisi, dan tautan **Kirim WA** berisi pesan pengingat beserta tautan aplikasi.
- **`Dashboard`** (monitoring lengkap, font Inter dan Poppins, tanpa garis kisi):
  - **Kartu angka utama**: usaha terdaftar dan asalnya, yang mengisi hari ini, total dan nilai tengah omzet, pendapatan bersih, pengeluaran, pekerja, transaksi, pengunjung, belanja pengunjung, kepuasan, pembelian produk lokal.
  - **Pelaku usaha**: pengisian harian, **asal kabupaten/kota pelaku usaha**, omzet menurut asal, jenis usaha, omzet/pendapatan/pengeluaran per hari, struktur pengeluaran, 10 usaha dengan omzet tertinggi, metode pembayaran, metode pengumpulan, tenaga kerja dan transaksi.
  - **Pengunjung**: per hari, asal kabupaten/kota, kecamatan (Bengkulu Tengah), jenis kelamin, kelompok umur, pekerjaan, tujuan, kepuasan, rincian belanja, profil kunjungan, pembelian produk UMKM lokal.
  - **Kualitas data**: ringkasan pemantauan (belum mengisi hari ini, tidak mengisi dua hari, belum pernah mengisi, angka janggal, galat) dan daftar isian yang perlu dikonfirmasi.
  - Setiap tabel punya batang kecil (teks, tanpa rumus) dan grafik di sebelahnya. Grafik membaca langsung tabel di kirinya, jadi ikut berubah saat data diperbarui.
- Rekap dan dashboard **diperbarui otomatis** setiap 10 menit bila ada data baru (dan saat hari berganti).
- Menu **Gebyar** (muncul saat spreadsheet dibuka):
  - Perbarui rekap & dashboard sekarang
  - Rapikan data lama (kode usaha & wilayah)
  - Rapikan tampilan tabel (header berwarna, lebar kolom, format Rp, filter, kolom teknis `id`/`kunci`/`perangkat` disembunyikan)
  - Tampilkan kolom teknis
  - Siapkan ulang sistem (`setup`)
  - Cek sistem (`selfTest`)

## Struktur berkas
| Berkas | Fungsi |
|---|---|
| `index.html`, `css/style.css` | Kerangka dan tampilan (kaca, animasi, mode ringan) |
| `js/app.js` | Logika aplikasi: masuk dengan nomor HP, daftar usaha, form, validasi, terbilang, draf, antrean |
| `js/core.js` | Inti bersama halaman dan service worker: kode usaha, format kirim, outbox IndexedDB, klasifikasi balasan server |
| `js/config.js` | Pengaturan (URL Apps Script, batas pengunjung, URL publik) |
| `sw.js` | Cache offline, Background Sync, dan pengingat harian |
| `apps-script/Code.gs` | Server penerima data (Google Apps Script): validasi, anti-ganda, kode usaha, wilayah baku, rekap, dashboard |

## Catatan
- Batas "sekali sehari" ditegakkan di perangkat (offline) dan di server (kunci kode usaha+tanggal / perangkat+tanggal). Atur `BATAS_PENGUNJUNG_PER_HARI: false` bila satu perangkat dipakai petugas mewawancarai banyak pengunjung; server ikut menerima semuanya.
- Pelaku usaha sebaiknya memakai **nomor HP dan nama usaha yang sama** setiap kali; nama usaha tidak membedakan huruf besar/kecil dan tanda baca.
- Daftar kabupaten dan kecamatan di `js/app.js` harus sama dengan di `apps-script/Code.gs`.
- Hari mengikuti jam HP; pastikan jam otomatis aktif. Bila aplikasi terbuka saat tengah malam, layar "selesai" otomatis berganti ke form hari baru.
- Data yang masih menunggu kirim hanya ada di HP itu (tombol "N belum terkirim" di pojok atas). Jangan hapus data browser atau uninstall sebelum terkirim.
- Nama pelaku usaha disimpan apa adanya; lakukan pengkodean saat rilis data.
- Spreadsheet memuat nama, nomor HP, dan lokasi: batasi berbagi hanya untuk petugas berwenang. Akses "Anyone" hanya untuk Web app penerima data.
