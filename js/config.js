// ====== KONFIGURASI — ubah sesuai kebutuhan ======
window.APP_CONFIG = {
  // URL Web App Google Apps Script (hasil Deploy > Aplikasi web). Kosongkan = data hanya tersimpan di perangkat.
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbzmX0p4hpdmyuswBp3mhiR5gECvHvgT_2FQx4eTypMPHVs0eNz0EzH4AnwUc87QqGQq/exec",
  // (Opsional) Google OAuth Client ID agar email Gmail terisi otomatis lewat tombol "Masuk dengan Google".
  GOOGLE_CLIENT_ID: "",
  // Batasi 1 pengisian form pengunjung per perangkat per hari (sesuai ketentuan). Set false jika petugas
  // mewawancarai banyak pengunjung dengan satu perangkat (server ikut menerima semuanya, tanpa batas).
  BATAS_PENGUNJUNG_PER_HARI: true,
  // URL publik aplikasi untuk QR Code. Kosongkan = otomatis memakai alamat halaman saat ini.
  PUBLIC_URL: ""
};
