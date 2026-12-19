# Panduan Mengaktifkan Monev RPS dan Monev Kurikulum di Server

Dashboard Monitoring dan Evaluasi Pembelajaran Program Studi — Pusat Pengembangan Pendidikan,
Poltekkes Kemenkes Makassar. Pelaksana: Kepala Pusat Pengembangan Pendidikan (pemilik akun Google
yang memiliki Google Sheet BasisData dan Apps Script).

## Mengapa menu masih menampilkan "Fitur … belum aktif di server"

Halaman situs (GitHub Pages) sudah memuat menu Monev RPS dan Monev Kurikulum, tetapi Apps Script yang
sedang berjalan masih versi lama dan belum mengenal aksi `rpsList`, `kurikulumList`, dan seterusnya.
GitHub **tidak** memperbarui Apps Script secara otomatis. Server baru aktif setelah langkah di bawah dijalankan.

## Cara utama: otomatis dari GitHub

Sejak Desember 2026, workflow `.github/workflows/deploy-apps-script.yml` memperbarui Apps Script setiap kali
`apps-script/Code.gs` berubah di cabang `main` (atau dijalankan manual: tab **Actions → Perbarui server
Apps Script → Run workflow**). Workflow menempel `Code.gs`, mempertahankan manifest di server, membuat
**Versi baru pada deployment yang sama** (URL `/exec` tetap), lalu menguji server.

Penyiapan satu kali oleh pemilik akun Apps Script:

1. Aktifkan **Google Apps Script API** di https://script.google.com/home/usersettings.
2. Buat kredensial clasp (alat resmi Google untuk Apps Script) tanpa memasang apa pun di komputer:
   buka https://shell.cloud.google.com (Google Cloud Shell, masuk dengan akun pemilik Apps Script), lalu ketik
   `npx @google/clasp@3.4.1 login --no-localhost`. Buka tautan yang muncul, klik **Izinkan**, salin alamat
   `http://localhost:8888/?...` dari bilah alamat dan tempel ke Cloud Shell. Ketik `cat ~/.clasprc.json`,
   salin seluruh isinya ke rahasia GitHub **`CLASPRC_JSON`** (repositori → Settings → Secrets and variables →
   Actions → New repository secret), lalu ketik `rm ~/.clasprc.json` di Cloud Shell.
3. Simpan **ID skrip** (Apps Script → Setelan proyek → ID Skrip) sebagai rahasia **`APPS_SCRIPT_ID`**.
4. Setiap kali kode menambah jenis izin Google baru (mis. Drive), jalankan sekali fungsi izin terkait
   (`izinkanDrive`) di editor Apps Script; workflow memberi peringatan bila server meminta izin.

Keamanan: kredensial hanya tersimpan sebagai rahasia terenkripsi GitHub, tidak pernah ditulis ke repositori
publik, dan tidak tersedia untuk PR dari fork. Bila kredensial perlu dicabut: https://myaccount.google.com/permissions
→ hapus akses "clasp". Token yang tidak dipakai 6 bulan dapat kedaluwarsa; ulangi langkah 2 bila workflow gagal login.
Batas Apps Script: 200 versi per proyek; workflow hanya berjalan bila `Code.gs` berubah.

## Cara manual (cadangan bila workflow gagal) — ± 10 menit

1. **Salin kode terbaru.** Buka `apps-script/Code.gs` di repositori (cabang `main` setelah PR digabung),
   klik **Raw**, lalu pilih semua (Ctrl+A) dan salin (Ctrl+C).
2. **Tempel ke Apps Script.** Buka Google Sheet **BasisData** → menu **Ekstensi → Apps Script** → berkas
   **Kode.gs**. Hapus seluruh isinya, tempel kode baru, lalu klik **Simpan** (ikon disket).
3. **Jalankan `izinkanDrive` sekali.** Pada daftar fungsi di bilah atas pilih `izinkanDrive` → **Jalankan**.
   - Google meminta izin baru (akses Google Drive). Pilih akun Bapak → **Lanjutan** → **Buka … (tidak aman)**
     → **Izinkan**. Peringatan ini wajar untuk skrip milik sendiri.
   - Fungsi ini membuat folder Drive **"Monev Pembelajaran — Berkas RPS"** (tempat berkas RPS, SK, dokumen
     kurikulum, dan laporan workshop) serta sheet **Dosen**, **MataKuliah**, **RPS**, dan **Kurikulum**.
   - Log eksekusi harus menampilkan "Sheet Dosen, MataKuliah, RPS, dan Kurikulum siap."
4. **Terbitkan versi baru pada deployment yang sama.** **Terapkan → Kelola deployment** → pilih deployment
   aplikasi web yang sedang dipakai → ikon **pensil (Edit)** → **Versi: Versi baru** → **Terapkan**.
   **Jangan** memilih "Deployment baru", karena URL `/exec` akan berubah dan situs kehilangan server.
5. **Periksa.** Buka https://askar-cmd.github.io/monevpembelajaran/ → tekan Ctrl+Shift+R → masuk sebagai
   Kapusbangdik → menu **Monev RPS** dan **Monev Kurikulum** harus tampil tanpa pesan "belum aktif".

## Sesudah aktif: urutan penggunaan

| Urutan | Pelaksana | Kegiatan |
|---|---|---|
| 1 | Kapusbangdik | Monev RPS → impor **mata kuliah berjalan** semester ini (tempel dari ekspor jadwal SIAKAD). |
| 2 | Kapusbangdik / Ketua Jurusan / Ketua Program Studi | Monev RPS → **Daftar dosen**: daftarkan dosen (NIDN, nama, homebase). |
| 3 | Dosen | Masuk dengan **NIDN + PIN awal 1234**, wajib mengganti PIN, lalu unggah RPS (PDF/DOCX ≤ 8 MB). |
| 4 | Ketua Program Studi (Ketua Jurusan bila pengampunya Ketua Program Studi) | Telaah RPS: kesesuaian Template RPS OBE, 13 komponen, keputusan *Disetujui* / *Perlu revisi*. |
| 5 | Ketua Program Studi | Monev Kurikulum → isi jumlah sks lulus, tahun kurikulum, nomor dan tanggal SK, pejabat yang menetapkan, semester mulai digunakan, tanggal mulai/selesai workshop; unggah SK, dokumen kurikulum, dan laporan workshop. |
| 6 | Ketua Jurusan dan pimpinan | Pantau rekap, beri catatan, unduh rekap. |

## Catatan penting

- **NIDN berawalan 0.** Bila dosen didaftarkan langsung dengan mengetik di sheet Dosen, kolom A sudah
  diformat teks oleh `izinkanDrive`. Server juga mengembalikan nol di depan bila sel terbaca sebagai angka.
- **Isi sheet Dosen dan berkas di Drive tidak boleh ditulis ke repositori** (repositori publik).
- **Bila muncul galat izin Drive** ("You do not have permission to call DriveApp…"): jalankan ulang
  `izinkanDrive` dan pastikan Versi baru sudah diterbitkan. Bila proyek Apps Script memakai berkas
  `appsscript.json` dengan daftar `oauthScopes` tetap, tambahkan `https://www.googleapis.com/auth/drive`.
- **Batas berkas** 8 MB per berkas; Kaprodi dapat mengunggah tiga berkas kurikulum sekaligus.
- Data lama (Isian, Pejabat, Akun, catatan) **tidak** tersentuh oleh langkah di atas.

## Uji yang sudah dilakukan sebelum PR

Simulasi Apps Script (tiruan SpreadsheetApp/DriveApp) atas 24 alur: simpan kurikulum dengan tiga berkas,
penolakan tahun kurikulum ganda dan penyimpanan oleh selain Kaprodi, daftar dan catatan kurikulum oleh
Ketua Jurusan, unduh berkas oleh Kapusbangdik, pendaftaran dosen, login dan ganti PIN dosen, impor mata
kuliah, unggah RPS, telaah revisi → unggah v2 → disetujui, catatan Ketua Jurusan, larangan menghapus RPS
yang telah disetujui. Semua lolos. Belum diuji: server Apps Script sungguhan (dilakukan pada langkah 5).
