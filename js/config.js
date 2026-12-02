// ====== KONFIGURASI — ubah sesuai kebutuhan ======
window.APP_CONFIG = {
  // URL Web App Google Apps Script (hasil Deploy > Aplikasi web). Kosongkan = data hanya tersimpan di perangkat.
  APPS_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbxTDFWHUu9hW3B_s07KxHvqggOAQa8ZBUfmo-XWAN4aYZW8EwI78-LeklQTFXIe9th_PA/exec",
  // (Opsional) Google OAuth Client ID agar email Gmail terisi otomatis lewat tombol "Masuk dengan Google".
  GOOGLE_CLIENT_ID: "",
  // Batasi 1 pengisian form pengunjung per perangkat per hari (sesuai ketentuan). Set false jika petugas
  // mewawancarai banyak pengunjung dengan satu perangkat.
  BATAS_PENGUNJUNG_PER_HARI: true,
  // URL publik aplikasi untuk QR Code. Kosongkan = otomatis memakai alamat halaman saat ini.
  PUBLIC_URL: ""
};
