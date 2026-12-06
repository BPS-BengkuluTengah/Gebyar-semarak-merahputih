// ====== KONFIGURASI: ubah sesuai kebutuhan ======
self.APP_CONFIG = {
  // URL Web App Google Apps Script (hasil Deploy > Aplikasi web). Kosongkan = data hanya tersimpan di perangkat.
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbz5Qn9VFeNqgjKBu6V9aWZSZTwMi4_qR9wDlgDdw8G06eWkRFIkFLo4cMoRYd45Gsqxow/exec",
  // Batasi 1 pengisian form pengunjung per perangkat per hari (sesuai ketentuan). Set false jika petugas
  // mewawancarai banyak pengunjung dengan satu perangkat (server ikut menerima semuanya, tanpa batas).
  BATAS_PENGUNJUNG_PER_HARI: true,
  // URL publik aplikasi untuk QR Code. Kosongkan = otomatis memakai alamat halaman saat ini.
  PUBLIC_URL: "",
  // Jadwal acara untuk penanda "Hari ke-..." di bagian bawah layar (format TAHUN-BULAN-TANGGAL).
  ACARA_MULAI: "2026-12-01",
  ACARA_SELESAI: "2026-12-10"
};
