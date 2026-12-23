/**
 * BACKEND MONEV PEMBELAJARAN PRODI — Google Apps Script
 * Pusat Pengembangan Pendidikan, Poltekkes Kemenkes Makassar
 *
 * Penyimpanan: Google Sheet (sheet "Akun", "Isian", "Pejabat", "CatatanKajur", "Log").
 * Login: NIP pejabat yang sedang menjabat + PIN (PIN awal 123456 wajib diganti).
 *   Ketua Program Studi → isi instrumen; Ketua Jurusan → dashboard jurusannya + catatan;
 *   Direktur, Wakil Direktur I, Kapus Penjaminan Mutu, Kapus Penelitian dan Pengabdian kepada Masyarakat, Kapusbangdik → seluruh dashboard + catatan pimpinan;
 *   Kapusbangdik juga mencatat pergantian pejabat. Kunci admin (ADMIN_KEY) = akses darurat.
 * Cara pasang: lihat README.md bagian "Mengaktifkan server".
 *   1. Buat Google Sheet baru → Ekstensi → Apps Script → tempel berkas ini.
 *   2. Jalankan fungsi setup() sekali (izinkan akses).
 *   3. Deploy → New deployment → Web app → Execute as: Me,
 *      Who has access: Anyone → salin URL ke assets/js/config.js (apiUrl).
 */

const PRODI = [
  ["d3-kep-mks", "D-III Keperawatan Makassar", "Keperawatan"], ["d3-kep-pare", "D-III Keperawatan Parepare", "Keperawatan"], ["str-kep", "Sarjana Terapan Keperawatan", "Keperawatan"],
  ["d3-bidan", "D-III Kebidanan", "Kebidanan"], ["str-bidan", "Sarjana Terapan Kebidanan", "Kebidanan"], ["profesi-bidan", "Pendidikan Profesi Bidan", "Kebidanan"],
  ["d3-farmasi", "D-III Farmasi", "Farmasi"], ["str-farmasi", "Sarjana Terapan Farmasi", "Farmasi"],
  ["d3-fisio", "D-III Fisioterapi", "Fisioterapi"], ["str-fisio", "Sarjana Terapan Fisioterapi", "Fisioterapi"], ["profesi-fisio", "Profesi Fisioterapi", "Fisioterapi"],
  ["d3-gizi", "D-III Gizi", "Gizi"], ["str-gizi", "Sarjana Terapan Gizi dan Dietetika", "Gizi"], ["profesi-dietisien", "Profesi Dietisien", "Gizi"],
  ["d3-sanitasi", "D-III Sanitasi", "Kesehatan Lingkungan"], ["str-sanling", "Sarjana Terapan Sanitasi Lingkungan", "Kesehatan Lingkungan"],
  ["d3-tlm", "D-III Teknologi Laboratorium Medis", "Teknologi Laboratorium Medis"], ["str-tlm", "Sarjana Terapan Teknologi Laboratorium Medis", "Teknologi Laboratorium Medis"],
  ["d3-kesgi", "D-III Kesehatan Gigi", "Kesehatan Gigi"], ["str-terapi-gigi", "Sarjana Terapan Terapi Gigi", "Kesehatan Gigi"]
];
const JURUSAN = ["Keperawatan", "Kebidanan", "Farmasi", "Fisioterapi", "Gizi", "Kesehatan Lingkungan", "Teknologi Laboratorium Medis", "Kesehatan Gigi"];
/* Jabatan pimpinan yang dapat login (kunci dipakai pada sheet Pejabat tipe "pimpinan" dan sheet Akun "pimpinan:<kunci>") */
const PIMPINAN = { direktur: "Direktur", wadir1: "Wakil Direktur I Bidang Akademik", kapusbangdik: "Kepala Pusat Pengembangan Pendidikan", kapusmutu: "Kepala Pusat Penjaminan Mutu", kapusppm: "Kepala Pusat Penelitian dan Pengabdian kepada Masyarakat" };
/* Pimpinan awal (informasi Kapusbangdik, 7 November 2026). NIP tidak ditulis di repositori (publik); NIP diisi melalui
 * menu Pejabat atau langsung pada sheet Pejabat. Ditulis ke sheet Pejabat oleh setup() bila belum ada. */
const PIMPINAN_AWAL = [
  ["direktur", "Addi Mardi Harnanto, MN", ""],
  ["wadir1", "Dr. Siti Nurul Fajriah, S.Pd., S.Ft.Physio., M.Kes", ""],
  ["kapusbangdik", "M. Askar, S.Kep., Ns., M.Kes", ""],
  ["kapusmutu", "Zaenab, SKM., M.Kes", ""],
  ["kapusppm", "Adriyani Adam, SKM., M.Kes", ""]
];
const jurusanProdi_ = id => (PRODI.find(p => p[0] === id) || [])[2] || "";
const CHUNK = 45000; // batas aman isi sel Google Sheets (maks 50.000 karakter)
/* PIN awal standar untuk semua program studi. Ketua Program Studi WAJIB menggantinya pada login pertama. */
const PIN_STANDAR = "123456";
/* Semester yang sudah diarsipkan: isian tidak dapat diubah lagi (data laporan terkunci). */
const SEMESTER_TERKUNCI = ["genap-2025-2026"];

/* Periode pengisian (ditetapkan Kapusbangdik, 19 Desember 2026): semester Ganjil 1 Agustus s.d. 4 Januari;
 * semester Genap 1 Februari s.d. 4 Agustus (waktu Makassar).
 * Di luar periode, penyimpanan isian ditolak; perbaikan data sesudahnya melalui usulan koreksi. */
function periodeSemester_(sem) {
  const m = /^(ganjil|genap)-(\d{4})-(\d{4})$/.exec(String(sem || "")); if (!m) return null;
  return m[1] === "ganjil" ? { mulai: m[2] + "-08-01", batas: m[3] + "-01-04" } : { mulai: m[3] + "-02-01", batas: m[3] + "-08-04" };
}

/* Jabatan pimpinan yang ditambahkan sesudah setup() mendapat baris akun ber-PIN awal saat pejabatnya disimpan */
function lengkapiAkunPimpinan_() {
  const sh = SpreadsheetApp.getActive().getSheetByName("Akun"), ada = sh.getDataRange().getValues().map(r => String(r[0]));
  Object.keys(PIMPINAN).forEach(k => {
    if (ada.indexOf("pimpinan:" + k) >= 0) return;
    sh.appendRow(["pimpinan:" + k, PIMPINAN[k], PIN_STANDAR, true]);
    sh.getRange(sh.getLastRow(), 3).setNumberFormat("@").setValue(PIN_STANDAR);
  });
}

/* ---------------- setup awal ---------------- */
function setup() {
  const ss = SpreadsheetApp.getActive();
  const akun = ss.getSheetByName("Akun") || ss.insertSheet("Akun");
  if (akun.getLastRow() < 2) {
    akun.clear();
    akun.appendRow(["prodiId", "Program Studi", "PIN", "Aktif (TRUE/FALSE)"]);
    PRODI.forEach(p => akun.appendRow([p[0], p[1], PIN_STANDAR, true]));
    akun.setFrozenRows(1); akun.autoResizeColumns(1, 4);
  }
  const ada = akun.getDataRange().getValues().map(r => r[0]);
  JURUSAN.map(j => ["jurusan:" + j, "Ketua Jurusan " + j]).concat(Object.keys(PIMPINAN).map(k => ["pimpinan:" + k, PIMPINAN[k]]))
    .forEach(a => { if (ada.indexOf(a[0]) < 0) akun.appendRow([a[0], a[1], PIN_STANDAR, true]); });
  const ck = ss.getSheetByName("CatatanKajur") || ss.insertSheet("CatatanKajur");
  if (ck.getLastRow() < 1) { ck.appendRow(["semester", "prodiId", "nama Ketua Jurusan", "catatan", "waktu"]); ck.setFrozenRows(1); }
  const kr = ss.getSheetByName("Koreksi") || ss.insertSheet("Koreksi");
  if (kr.getLastRow() < 1) { kr.appendRow(["semester", "prodiId", "diajukanOleh", "diajukanAt", "status", "catatanKaprodi", "payload", "keputusanOleh", "keputusanAt", "catatanKapusbangdik"]); kr.setFrozenRows(1); }
  const kc = ss.getSheetByName("KontrolCatatan") || ss.insertSheet("KontrolCatatan");
  if (kc.getLastRow() < 1) { kc.appendRow(["id", "semester", "prodiId", "tipe", "pemberi", "tanggal", "catatan", "status", "tanggalTindakLanjut", "bukti", "keterangan", "tanggapanProdi", "tanggalTanggapan"]); kc.setFrozenRows(1); }
  else {
    const hdr = kc.getRange(1,1,1,kc.getLastColumn()).getValues()[0];
    if (hdr.indexOf("tanggapanProdi") < 0) {
      const c = kc.getLastColumn() + 1;
      kc.getRange(1, c).setValue("tanggapanProdi");
      kc.getRange(1, c + 1).setValue("tanggalTanggapan");
    }
  }
  getCatatanPimpinanSheet_();
  const isian = ss.getSheetByName("Isian") || ss.insertSheet("Isian");
  if (isian.getLastRow() < 1) {
    isian.appendRow(["semester", "prodiId", "status", "updatedAt", "catatanPimpinan", "reviewedAt", "jumlahBagian", "payload_1"]);
    isian.setFrozenRows(1);
  }
  const pj = ss.getSheetByName("Pejabat") || ss.insertSheet("Pejabat");
  if (pj.getLastRow() < 1) { pj.appendRow(["tipe (prodi/jurusan/pimpinan)", "kunci (prodiId/nama jurusan/jabatan)", "nama", "nip", "mulai (TMT)", "sampai", "nomor SK", "tautan SK", "sumber", "dicatat"]); pj.setFrozenRows(1); }
  const adaPj = pj.getDataRange().getValues().filter(r => r[0] === "pimpinan").map(r => String(r[1]));
  PIMPINAN_AWAL.forEach(a => { if (adaPj.indexOf(a[0]) < 0) {
    const inSk = (a[0] === "kapusbangdik" || a[0] === "kapusmutu" || a[0] === "kapusppm" || a[0] === "wadir1");
    pj.appendRow(["pimpinan", a[0], a[1], a[2], inSk ? "2026-07-24" : "", "", inSk ? "KP.03.01/F.XII/4760/2026" : "", inSk ? "https://drive.google.com/file/d/1s7SwjF_JmmY0zShJ0iQnz9aS3AFKYZi5/view?usp=drive_link" : "", inSk ? "SK Direktur Poltekkes Kemenkes Makassar Nomor KP.03.01/F.XII/4760/2026 (pejabat pengelola periode 2026-2030)" : "Informasi Kapusbangdik, 7 November 2026", ""]);
    pj.getRange(pj.getLastRow(), 4).setNumberFormat("@").setValue(a[2]);
  } });
  const log = ss.getSheetByName("Log") || ss.insertSheet("Log");
  if (log.getLastRow() < 1) log.appendRow(["waktu", "aksi", "semester", "prodiId", "keterangan"]);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty("ADMIN_KEY")) props.setProperty("ADMIN_KEY", randomKey_());
  Logger.log("Kunci akses pimpinan (ADMIN_KEY): " + props.getProperty("ADMIN_KEY"));
  Logger.log("Login: NIP pejabat yang sedang menjabat (sheet Pejabat) + PIN (sheet Akun). PIN awal " + PIN_STANDAR + " wajib diganti pada login pertama.");
}
function gantiKunciPimpinan() { const k = randomKey_(); PropertiesService.getScriptProperties().setProperty("ADMIN_KEY", k); Logger.log("Kunci baru: " + k); }
function randomPin_() { return String(Math.floor(100000 + Math.random() * 900000)); }
/* Kembalikan PIN satu akun ke PIN standar (lupa PIN atau serah terima jabatan). Nama akun sesuai kolom A sheet Akun:
 *   resetPin("d3-tlm")  ·  resetPin("jurusan:Gizi")  ·  resetPin("pimpinan:direktur") */
function resetPin(akun) { return resetPinProdi(akun); }
function resetPinProdi(prodiId) {
  const sh = SpreadsheetApp.getActive().getSheetByName("Akun"), v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (v[i][0] === prodiId) { sh.getRange(i + 1, 3).setNumberFormat("@").setValue(PIN_STANDAR); Logger.log(prodiId + " PIN dikembalikan ke PIN standar"); return; }
  Logger.log("Akun tidak ditemukan: " + prodiId);
}
function randomKey_() { return Utilities.getUuid().replace(/-/g, "").slice(0, 16); }

/* ---------------- koreksi (helper) ---------------- */
function getKoreksiSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("Koreksi");
  if (!sh) { sh = ss.insertSheet("Koreksi"); sh.appendRow(["semester", "prodiId", "diajukanOleh", "diajukanAt", "status", "catatanKaprodi", "payload", "keputusanOleh", "keputusanAt", "catatanKapusbangdik"]); sh.setFrozenRows(1); }
  if (sh.getLastRow() < 1) { sh.appendRow(["semester", "prodiId", "diajukanOleh", "diajukanAt", "status", "catatanKaprodi", "payload", "keputusanOleh", "keputusanAt", "catatanKapusbangdik"]); sh.setFrozenRows(1); }
  return sh;
}

/* ---------------- pengumuman untuk Ketua Program Studi dan dosen ---------------- */
/* Sheet Pengumuman: satu baris per pengumuman. Sheet PengumumanBaca: satu baris per konfirmasi baca (tanpa NIP).
 * Kolom sasaran: "semua" (Ketua Program Studi semua prodi) atau "id1,id2" (Ketua Program Studi prodi terpilih);
 * awalan "dosen" menambahkan semua dosen: "dosen" (hanya dosen), "dosen|semua", "dosen|id1,id2".
 * Konfirmasi baca dosen dicatat dengan kunci "dosen:<NIDN>" di kolom prodiId; NIDN tidak pernah dikirim ke klien. */
const KOLOM_PENGUMUMAN = ["id", "dibuat", "oleh", "judul", "isi", "sasaran", "berlakuSampai", "aktif", "diubah"];
function getPengumumanSheet_() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName("Pengumuman") || ss.insertSheet("Pengumuman");
  if (sh.getLastRow() < 1) { sh.appendRow(KOLOM_PENGUMUMAN); sh.setFrozenRows(1); }
  return sh;
}
function getBacaSheet_() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName("PengumumanBaca") || ss.insertSheet("PengumumanBaca");
  if (sh.getLastRow() < 1) { sh.appendRow(["idPengumuman", "prodiId", "dibacaOleh", "waktu"]); sh.setFrozenRows(1); }
  return sh;
}
function bacaPengumuman_() {
  const v = getPengumumanSheet_().getDataRange().getValues(), list = [];
  for (let i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    list.push({ id: String(v[i][0]), dibuat: iso_(v[i][1]), oleh: String(v[i][2] || ""), judul: String(v[i][3] || ""), isi: String(v[i][4] || ""),
      sasaran: String(v[i][5] || "semua"), berlakuSampai: v[i][6] instanceof Date ? Utilities.formatDate(v[i][6], "Asia/Makassar", "yyyy-MM-dd") : String(v[i][6] || ""),
      aktif: String(v[i][7]).toUpperCase() !== "FALSE", diubah: iso_(v[i][8]), baris: i + 1 });
  }
  return list;
}
function sasaranUrai_(s) { s = String(s || "semua"); const m = /^dosen(?:\|(.*))?$/.exec(s); return m ? { dosen: true, prodi: m[1] || "" } : { dosen: false, prodi: s }; }
function sasaranProdi_(p, prodiId) { const s = sasaranUrai_(p.sasaran).prodi; return s === "semua" || (!!s && s.split(",").indexOf(prodiId) >= 0); }
function sasaranDosen_(p) { return sasaranUrai_(p.sasaran).dosen; }
const KUNCI_BACA_DOSEN = "dosen:";
function berlaku_(p) { const t = Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd"); return p.aktif && (!p.berlakuSampai || p.berlakuSampai >= t); }
function daftarBaca_() {
  const v = getBacaSheet_().getDataRange().getValues(), m = {};
  for (let i = 1; i < v.length; i++) { if (!v[i][0]) continue; (m[v[i][0]] = m[v[i][0]] || []).push({ prodiId: String(v[i][1]), oleh: String(v[i][2] || ""), waktu: iso_(v[i][3]) }); }
  return m;
}
function kapusbangdik_(q) { const m = manajemen_(q); return m && (m.role === "admin" || m.jabatanKey === "kapusbangdik") ? m : null; }

/* ================================================================
 * MONEV RPS (unggahan dosen) DAN MONEV KURIKULUM
 * ----------------------------------------------------------------
 * Sheet "Dosen": daftar dosen yang dapat login untuk mengunggah RPS dengan NIDN (atau NUPTK/NIDK bagi yang
 *   belum memiliki NIDN) + PIN. PIN awal dosen 123456 (dosen lama: 1234) dan wajib diganti pada login pertama (NIDN bersifat publik
 *   di PDDikti). Didaftarkan oleh Kapusbangdik, Ketua Jurusan, atau Ketua Program Studi (homebase jurusannya).
 *   Isi sheet ini TIDAK PERNAH ditulis ke repositori (publik).
 * Sheet "MataKuliah": mata kuliah yang berjalan per semester beserta dosen pengampunya (diimpor Kapusbangdik
 *   dari SIAKAD); menjadi acuan "RPS yang wajib diunggah" dan cakupan monitoring.
 * Sheet "RPS": satu baris per mata kuliah per program studi per semester. Berkas RPS disimpan di
 *   folder Google Drive milik akun pemilik skrip (tidak dibagikan publik); hanya dapat diunduh melalui
 *   aplikasi oleh dosen pemilik, Ketua Program Studi, Ketua Jurusan terkait, dan pimpinan.
 * Sheet "KontrakKuliah": sama dengan sheet "RPS" (kolom dan alur sama) untuk kontrak kuliah; berkasnya di subfolder
 *   "Kontrak Kuliah" pada folder berkas RPS. Aksi rps* dengan parameter jenis=kontrak.
 * Kunci dokumen (kolom "kunci" pada sheet RPS dan KontrakKuliah): dokumen terkunci tidak dapat diubah atau dihapus dosen.
 *   Persetujuan penelaah otomatis mengunci; penelaah dapat mengunci atau membuka kunci lewat aksi rpsKunci.
 * Sheet "Kurikulum": dokumen kurikulum yang diunggah Ketua Program Studi (SK penetapan, dokumen kurikulum,
 *   laporan workshop kurikulum) beserta datanya. Satu baris per kurikulum; kurikulum baru tidak menghapus yang lama.
 * Fungsi DriveApp memerlukan izin baru: setelah menempel kode ini, jalankan izinkanDrive() sekali.
 * ================================================================ */
const KOLOM_DOSEN = ["nidn", "nama", "homebase (jurusan atau prodiId)", "PIN", "aktif (TRUE/FALSE)", "dicatat oleh", "waktu"];
const KOLOM_MK = ["semester", "prodiId", "kodeMk", "namaMk", "sks", "semesterMk", "kelas", "nidnDosen (pisahkan dengan koma)", "namaDosen", "diimpor"];
const PIN_DOSEN = "1234"; // PIN awal dosen lama; dosen baru dan hasil reset memakai PIN_STANDAR (123456)
const pinAwalDosen_ = p => { p = String(p || "").trim(); return p === PIN_DOSEN || p === PIN_STANDAR; };
const KOLOM_RPS = ["id", "semester", "prodiId", "kodeMk", "namaMk", "sks", "semesterMk", "nipDosen", "namaDosen", "dosenTim", "fileId", "fileNama", "fileMime", "versi", "diunggahAt", "status", "cekDosen", "telaah", "catatanKajur", "catatanPimpinan", "riwayat", "disetorAt", "kunci"];
const KOLOM_KURIKULUM = ["id", "prodiId", "tahunKurikulum", "sksLulus", "nomorSk", "tanggalSk", "pejabatPenetap", "semesterMulai", "workshopMulai", "workshopSelesai", "berkas", "status", "diperbarui", "oleh", "catatan", "riwayat"];
const JENIS_BERKAS_KURIKULUM = { sk: "SK penetapan kurikulum", kurikulum: "Dokumen kurikulum", workshop: "Laporan workshop kurikulum" };
const JUMLAH_KOMPONEN_RPS = 13;
/* Dokumen pembelajaran yang diunggah dosen dengan alur yang sama (unggah, telaah Ketua Program Studi, masukan,
 * perbaikan, tim pengajar). Aksi rps* menerima parameter jenis ("rps" bawaan, atau "kontrak"); setiap jenis
 * memakai sheet sendiri dengan kolom yang sama (KOLOM_RPS). */
const JENIS_DOK = {
  rps: { sheet: "RPS", label: "RPS", komponen: JUMLAH_KOMPONEN_RPS, awalanId: "R", folder: "", log: "rps" },
  kontrak: { sheet: "KontrakKuliah", label: "Kontrak kuliah", komponen: 10, awalanId: "KK", folder: "Kontrak Kuliah", log: "kontrak" }
};
const jenis_ = q => JENIS_DOK[q && q.jenis] ? q.jenis : "rps";
const MAKS_BERKAS_RPS = 8 * 1024 * 1024; // 8 MB
const MIME_RPS = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"];

/* Jalankan SEKALI setelah menempel Code.gs versi Monev RPS/Kurikulum: meminta izin Google Drive, membuat folder berkas,
 * dan menyiapkan sheet Dosen, MataKuliah, RPS, dan Kurikulum (bila belum ada). Aman dijalankan ulang. */
function izinkanDrive() {
  const f = folderRps_();
  [["Dosen", KOLOM_DOSEN], ["MataKuliah", KOLOM_MK], ["RPS", KOLOM_RPS], ["KontrakKuliah", KOLOM_RPS], ["Kurikulum", KOLOM_KURIKULUM], ["PedomanFormulir", KOLOM_DOKUMEN], ["KategoriDokumen", ["kategori"]]].forEach(x => {
    const sh = lembar_(x[0], x[1]);
    if (x[0] === "Dosen") sh.getRange("A:A").setNumberFormat("@"); // NIDN berawalan 0 tidak boleh hilang
  });
  Logger.log("Folder berkas RPS dan kurikulum: " + f.getName() + " — " + f.getUrl());
  Logger.log("Sheet Dosen, MataKuliah, RPS, dan Kurikulum siap. Lanjutkan: Terapkan → Kelola deployment → Versi baru.");
}
function lembar_(nama, kolom) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(nama) || ss.insertSheet(nama);
  if (sh.getLastRow() < 1) { sh.appendRow(kolom); sh.setFrozenRows(1); }
  return sh;
}
/* NIDN 10 digit sering berawalan 0; bila sel terbaca sebagai angka (diketik manual di sheet), nol di depan dikembalikan */
const idDosen_ = x => typeof x === "number" ? String(x).padStart(10, "0") : String(x || "").replace(/\s+/g, "");
const validIdDosen_ = x => /^\d{10,18}$/.test(idDosen_(x));
function bacaDosen_() {
  const v = lembar_("Dosen", KOLOM_DOSEN).getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) if (v[i][0] !== "") out.push({ nip: idDosen_(v[i][0]), nama: String(v[i][1] || ""), homebase: String(v[i][2] || ""), pin: String(v[i][3] || "").trim(), aktif: String(v[i][4]).toUpperCase() !== "FALSE", baris: i + 1 });
  return out;
}
function dosen_(nip) { const n = idDosen_(nip); return validIdDosen_(n) ? bacaDosen_().find(d => d.nip === n) || null : null; }
/* Dosen sah: NIDN terdaftar dan aktif, dengan PIN pribadi (PIN awal 123456/1234 hanya untuk login pertama dan mengganti PIN) */
function dosenAuth_(nidn, pin) {
  const d = dosen_(nidn), p = String(pin || "").trim();
  return d && d.aktif && !pinAwalDosen_(p) && d.pin === p ? d : null;
}
/* homebase dosen = nama jurusan atau prodiId; dikembalikan nama jurusannya */
const jurusanHomebase_ = h => JURUSAN.indexOf(h) >= 0 ? h : jurusanProdi_(h);
/* pengelola daftar dosen: Kapusbangdik (semua), Ketua Jurusan (jurusannya), Ketua Program Studi (jurusan prodinya) */
function pengelolaDosen_(q) {
  if (q.prodiId && checkPin_(q.prodiId, q.pin, q.nip)) return { jurusan: jurusanProdi_(q.prodiId), oleh: "Ketua Program Studi " + q.prodiId };
  const m = manajemen_(q); if (!m) return null;
  if (m.role === "kajur") return { jurusan: m.jurusan, oleh: m.jabatan };
  return m.role === "admin" || m.jabatanKey === "kapusbangdik" ? { jurusan: null, oleh: m.jabatan || "Kapusbangdik" } : null;
}
function bacaMk_(sem) {
  const v = lembar_("MataKuliah", KOLOM_MK).getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) if (v[i][0] === sem) out.push({ semester: sem, prodiId: String(v[i][1]), kodeMk: String(v[i][2] || ""), namaMk: String(v[i][3] || ""), sks: String(v[i][4] || ""), semesterMk: String(v[i][5] || ""), kelas: String(v[i][6] || ""), nidn: (typeof v[i][7] === "number" ? idDosen_(v[i][7]) : String(v[i][7] || "")).split(/[,;\s]+/).map(x => idDosen_(x)).filter(Boolean), namaDosen: String(v[i][8] || "") });
  return out;
}
function folderRps_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("RPS_FOLDER_ID");
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* folder terhapus: buat ulang */ } }
  const f = DriveApp.createFolder("Monev Pembelajaran — Berkas RPS");
  props.setProperty("RPS_FOLDER_ID", f.getId());
  return f;
}
function subfolder_(induk, nama) { const it = induk.getFoldersByName(nama); return it.hasNext() ? it.next() : induk.createFolder(nama); }
const json_ = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
function bacaRps_(jenis) {
  jenis = JENIS_DOK[jenis] ? jenis : "rps";
  const v = lembar_(JENIS_DOK[jenis].sheet, KOLOM_RPS).getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i]; if (!r[0]) continue;
    out.push({ id: String(r[0]), semester: String(r[1]), prodiId: String(r[2]), kodeMk: String(r[3] || ""), namaMk: String(r[4] || ""), sks: String(r[5] || ""), semesterMk: String(r[6] || ""),
      nipDosen: idDosen_(r[7]), namaDosen: String(r[8] || ""), dosenTim: String(r[9] || ""), fileId: String(r[10] || ""), fileNama: String(r[11] || ""), fileMime: String(r[12] || ""),
      versi: Number(r[13]) || 0, diunggahAt: iso_(r[14]), status: String(r[15] || ""), cekDosen: json_(r[16], []), telaah: json_(r[17], null),
      catatanKajur: json_(r[18], null), catatanPimpinan: json_(r[19], []), riwayat: json_(r[20], []), disetorAt: iso_(r[21]), kunci: json_(r[22], null), jenis: jenis, baris: i + 1 });
  }
  return out;
}
function tulisRps_(x) {
  const sh = lembar_(JENIS_DOK[x.jenis || "rps"].sheet, KOLOM_RPS);
  const row = [x.id, x.semester, x.prodiId, x.kodeMk, x.namaMk, x.sks, x.semesterMk, x.nipDosen, x.namaDosen, x.dosenTim, x.fileId, x.fileNama, x.fileMime, x.versi, x.diunggahAt, x.status,
    JSON.stringify(x.cekDosen || []), x.telaah ? JSON.stringify(x.telaah) : "", x.catatanKajur ? JSON.stringify(x.catatanKajur) : "", JSON.stringify(x.catatanPimpinan || []), JSON.stringify((x.riwayat || []).slice(-30)), x.disetorAt || "", x.kunci ? JSON.stringify(x.kunci) : ""];
  /* sheet yang dibuat sebelum ada kolom "kunci": lengkapi judul kolomnya */
  if (sh.getLastColumn() < KOLOM_RPS.length) sh.getRange(1, 1, 1, KOLOM_RPS.length).setValues([KOLOM_RPS]);
  if (x.baris) sh.getRange(x.baris, 1, 1, row.length).setValues([row]);
  else { sh.appendRow(row); x.baris = sh.getLastRow(); }
  sh.getRange(x.baris, 8).setNumberFormat("@").setValue(x.nipDosen);
}
const kunciMk_ = (kode, nama) => (String(kode || "").trim() || String(nama || "").trim()).toLowerCase().replace(/\s+/g, " ");
/* Tim pengajar: dosen yang tercatat sebagai pengampu mata kuliah yang sama (program studi + kode/nama MK) pada daftar
 * mata kuliah berjalan (impor SIAKAD). Satu RPS cukup diunggah satu anggota tim; seluruh anggota tim dapat melihat RPS,
 * masukan penelaah, dan mengunggah perbaikannya. mk = hasil bacaMk_ (opsional, agar tidak dibaca berulang). */
function anggotaTim_(x, nip, mk) {
  if (!x || !nip) return false;
  if (x.nipDosen === nip) return true;
  const k = kunciMk_(x.kodeMk, x.namaMk);
  return (mk || bacaMk_(x.semester)).some(m => m.prodiId === x.prodiId && kunciMk_(m.kodeMk, m.namaMk) === k && m.nidn.indexOf(nip) >= 0);
}
/* Siapa yang boleh melihat satu RPS: dosen pemilik dan anggota tim pengajarnya, Ketua Program Studi prodinya, Ketua Jurusan jurusannya, pimpinan */
function bolehLihatRps_(q, x) {
  if (q.prodiId === x.prodiId && checkPin_(x.prodiId, q.pin, q.nip)) return true;
  const m = manajemen_(q);
  if (m) return m.role !== "kajur" || jurusanProdi_(x.prodiId) === m.jurusan;
  const d = dosenAuth_(q.nip, q.pin);
  return !!d && anggotaTim_(x, d.nip);
}
const tanpaBaris_ = x => { const y = Object.assign({}, x); delete y.baris; return y; };
/* Aturan telaah (Kapusbangdik, 19 Desember 2026): bila dosen pengampu atau pengembang RPS/kontrak kuliah adalah
 * Ketua Program Studi yang sedang menjabat, penelaahnya Ketua Jurusan, dan Ketua Program Studi tidak menelaah dokumennya sendiri.
 * Pencocokan memakai nama (tanpa gelar) karena Ketua Program Studi masuk dengan NIP, sedangkan dosen dengan NIDN. */
function intiNama_(s) {
  let t = String(s || "").split(",")[0].toLowerCase().replace(/[^a-z\s.]/g, " ").replace(/\s+/g, " ").trim(), lama;
  do { lama = t; t = t.replace(/^(prof|dr|drg|ir|hj|h|apt|ns)\.?\s+/, ""); } while (t !== lama);
  return t.replace(/\./g, " ").replace(/\s+/g, " ").trim();
}
const hurufSaja_ = s => " " + String(s || "").toLowerCase().replace(/[^a-z]+/g, " ").replace(/\s+/g, " ").trim() + " ";
function pengampuKaprodi_(x, reg, mk) {
  const k = kaprodiAktif_(x.prodiId, reg); if (!k || !k.nama) return false;
  const inti = intiNama_(k.nama); if (!inti) return false;
  if (intiNama_(x.namaDosen) === inti) return true;
  if (inti.indexOf(" ") < 0) return false; /* nama satu kata: hanya kecocokan penuh dengan pengunggah */
  const kunci = kunciMk_(x.kodeMk, x.namaMk);
  const tim = [x.dosenTim].concat((mk || []).filter(m => m.prodiId === x.prodiId && kunciMk_(m.kodeMk, m.namaMk) === kunci).map(m => m.namaDosen)).join(" ; ");
  return hurufSaja_(tim).indexOf(" " + inti + " ") >= 0;
}
/* Kunci dokumen (Kapusbangdik, 22 Desember 2026): dosen tidak dapat mengubah dokumen yang terkunci. x.kunci mencatat
 * keputusan terakhir penelaah; tanpa catatan (dokumen sebelum fitur ini ada), dokumen yang disetujui dianggap terkunci. */
const terkunci_ = x => x.kunci ? !!x.kunci.terkunci : x.status === "disetujui";
const pesanTerkunci_ = (x, J) => J.label + " ini sudah dikunci" + (x.kunci && x.kunci.jabatan ? " oleh " + x.kunci.jabatan : "") + " sehingga tidak dapat diubah. Hubungi Ketua Program Studi (atau Ketua Jurusan bila pengampunya Ketua Program Studi) untuk membuka kunci";
/* Penelaah yang sah untuk satu dokumen: Ketua Program Studi, atau Ketua Jurusan bila pengampunya Ketua Program Studi.
 * Mengembalikan { error } atau { admin, oleh, jabatan }. tugas = kata benda untuk pesan penolakan ("Telaah", "Kunci"). */
function penelaahSah_(b, x, J, tugas) {
  if (isAdmin_(b.key)) return { admin: true, oleh: "Admin", jabatan: "Admin" };
  if (pengampuKaprodi_(x, readPejabat_(), bacaMk_(x.semester))) {
    const kj = manajemen_(b);
    if (!(kj && kj.role === "kajur" && jurusanProdi_(x.prodiId) === kj.jurusan))
      return { error: J.label + " ini diampu Ketua Program Studi, sehingga ditelaah dan dikunci oleh Ketua Jurusan " + jurusanProdi_(x.prodiId) };
    return { oleh: kj.nama || "", jabatan: kj.jabatan };
  }
  if (!(b.prodiId === x.prodiId && checkPin_(x.prodiId, b.pin, b.nip))) return { error: tugas + " " + J.label + " hanya oleh Ketua Program Studi " + x.prodiId };
  const k = kaprodiAktif_(x.prodiId);
  return { oleh: k ? k.nama : "", jabatan: "Ketua Program Studi" };
}
/* tandai setiap dokumen dengan penelaahnya: penelaahKajur = true bila pengampunya Ketua Program Studi */
function tandaiPenelaah_(list, sem) {
  const reg = readPejabat_(), mk = bacaMk_(sem);
  return list.map(x => Object.assign(tanpaBaris_(x), { penelaahKajur: pengampuKaprodi_(x, reg, mk), terkunci: terkunci_(x) }));
}

function bacaKurikulum_() {
  const v = lembar_("Kurikulum", KOLOM_KURIKULUM).getDataRange().getValues(), out = [];
  const tgl = x => x instanceof Date ? Utilities.formatDate(x, "Asia/Makassar", "yyyy-MM-dd") : String(x || "");
  for (let i = 1; i < v.length; i++) {
    const r = v[i]; if (!r[0]) continue;
    out.push({ id: String(r[0]), prodiId: String(r[1]), tahunKurikulum: String(r[2] || ""), sksLulus: String(r[3] || ""), nomorSk: String(r[4] || ""), tanggalSk: tgl(r[5]), pejabatPenetap: String(r[6] || ""),
      semesterMulai: String(r[7] || ""), workshopMulai: tgl(r[8]), workshopSelesai: tgl(r[9]), berkas: json_(r[10], {}), status: String(r[11] || "berlaku"), diperbarui: iso_(r[12]), oleh: String(r[13] || ""),
      catatan: json_(r[14], []), riwayat: json_(r[15], []), baris: i + 1 });
  }
  return out;
}
function tulisKurikulum_(x) {
  const sh = lembar_("Kurikulum", KOLOM_KURIKULUM);
  const row = [x.id, x.prodiId, x.tahunKurikulum, x.sksLulus, x.nomorSk, x.tanggalSk, x.pejabatPenetap, x.semesterMulai, x.workshopMulai, x.workshopSelesai, JSON.stringify(x.berkas || {}), x.status, x.diperbarui, x.oleh, JSON.stringify(x.catatan || []), JSON.stringify((x.riwayat || []).slice(-30))];
  if (!x.baris) { sh.appendRow([x.id]); x.baris = sh.getLastRow(); }
  const rg = sh.getRange(x.baris, 1, 1, row.length); rg.setNumberFormat("@"); rg.setValues([row]);
}
function bolehLihatKurikulum_(q, x) {
  if (q.prodiId === x.prodiId && checkPin_(x.prodiId, q.pin, q.nip)) return true;
  const m = manajemen_(q); return !!m && (m.role !== "kajur" || jurusanProdi_(x.prodiId) === m.jurusan);
}
/* simpan satu berkas unggahan (base64) ke folder Drive; mengembalikan { id, nama, mime, waktu } */
function simpanBerkas_(f, folder, namaDasar) {
  const mime = String(f.mime || "");
  if (MIME_RPS.indexOf(mime) < 0) throw new Error("Berkas harus PDF atau Word (DOCX/DOC)");
  const bytes = Utilities.base64Decode(String(f.base64));
  if (bytes.length > MAKS_BERKAS_RPS) throw new Error("Ukuran berkas melebihi 8 MB");
  const nama = namaDasar + "." + (mime === "application/pdf" ? "pdf" : mime === "application/msword" ? "doc" : "docx");
  const file = folder.createFile(Utilities.newBlob(bytes, mime, nama));
  return { id: file.getId(), nama: nama, mime: mime, waktu: new Date().toISOString() };
}

/* ================================================================
 * PEDOMAN DAN FORMULIR (Desember 2026)
 * ----------------------------------------------------------------
 * Kapusbangdik menambah, mengubah, menyembunyikan, mengurutkan, dan menghapus dokumen acuan (mis. Pedoman
 * Penyelenggaraan Pendidikan, Form RPS, Form Kontrak Kuliah). Semua pengguna yang sudah masuk (dosen, Ketua
 * Program Studi, Ketua Jurusan, pimpinan) dapat melihat daftar dan mengunduhnya.
 * Sheet "PedomanFormulir": satu baris per dokumen. Berkas disimpan di subfolder "Pedoman dan Formulir" pada folder
 * "Monev Pembelajaran — Berkas RPS" (Drive akun pemilik skrip, tidak dibagikan publik); diunduh melalui aplikasi.
 * Sebagai ganti berkas, dokumen boleh berupa tautan https (mis. tautan Google Drive yang sudah dibagikan).
 * Hak tulis diperiksa di server (kapusbangdik_), bukan hanya disembunyikan di tampilan.
 * ================================================================ */
const KOLOM_DOKUMEN = ["id", "kategori", "judul", "keterangan", "fileId", "fileNama", "fileMime", "ukuran", "tautan", "urutan", "aktif", "diunggah", "diubah", "oleh"];
/* kategori awal; sesudahnya kategori dikelola Kapusbangdik di sheet "KategoriDokumen" (tambah, ganti nama, urutkan, hapus) */
const KATEGORI_DOKUMEN = ["Pedoman", "SK Direktur", "Standar Operasional Prosedur (SOP)", "Formulir", "Lainnya"];
function lembarKategori_() {
  const sh = lembar_("KategoriDokumen", ["kategori"]);
  if (sh.getLastRow() < 2) KATEGORI_DOKUMEN.forEach(k => sh.appendRow([k]));
  return sh;
}
/* daftar kategori menurut urutan baris sheet */
function bacaKategori_() { return lembarKategori_().getDataRange().getValues().slice(1).map(r => String(r[0] || "").trim()).filter(Boolean); }
function tulisKategori_(list) {
  const sh = lembarKategori_();
  if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  list.forEach(k => sh.appendRow([k]));
}
const namaKategoriSah_ = s => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length >= 2 && s.length <= 60 && !/[<>"]/.test(s) ? s : ""; };
const MAKS_BERKAS_DOKUMEN = 10 * 1024 * 1024; // 10 MB
const MIME_DOKUMEN = {
  "application/pdf": "pdf", "application/msword": "doc", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx"
};
function folderDokumen_() { return subfolder_(folderRps_(), "Pedoman dan Formulir"); }
function bacaDokumen_() {
  const v = lembar_("PedomanFormulir", KOLOM_DOKUMEN).getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) {
    const r = v[i]; if (!r[0]) continue;
    out.push({ id: String(r[0]), kategori: String(r[1] || "Lainnya"), judul: String(r[2] || ""), keterangan: String(r[3] || ""), fileId: String(r[4] || ""), fileNama: String(r[5] || ""),
      fileMime: String(r[6] || ""), ukuran: Number(r[7]) || 0, tautan: String(r[8] || ""), urutan: Number(r[9]) || 0, aktif: String(r[10]).toUpperCase() !== "FALSE",
      diunggah: iso_(r[11]), diubah: iso_(r[12]), oleh: String(r[13] || ""), baris: i + 1 });
  }
  return out;
}
function tulisDokumen_(x) {
  const sh = lembar_("PedomanFormulir", KOLOM_DOKUMEN);
  const row = [x.id, x.kategori, x.judul, x.keterangan, x.fileId, x.fileNama, x.fileMime, x.ukuran, x.tautan, x.urutan, x.aktif, x.diunggah, x.diubah, x.oleh];
  if (x.baris) sh.getRange(x.baris, 1, 1, row.length).setValues([row]);
  else { sh.appendRow(row); x.baris = sh.getLastRow(); }
}
/* urut: kategori (sesuai urutan sheet KategoriDokumen), lalu nomor urut, lalu judul */
function urutDokumen_(list, kat) {
  kat = kat || bacaKategori_();
  const ki = k => { const i = kat.indexOf(k); return i < 0 ? 99 : i; };
  return list.sort((a, b) => ki(a.kategori) - ki(b.kategori) || a.urutan - b.urutan || a.judul.localeCompare(b.judul));
}
/* pengguna yang sudah masuk dengan kredensial sah: pimpinan/Ketua Jurusan/admin, Ketua Program Studi, atau dosen */
function penggunaSah_(q) {
  if (manajemen_(q)) return true;
  if (q.prodiId && checkPin_(q.prodiId, q.pin, q.nip)) return true;
  return !!dosenAuth_(q.nip, q.pin);
}
const tautanSah_ = s => /^https:\/\/[^\s"'<>]{4,1500}$/i.test(String(s || "").trim());
function dokumenUntukKlien_(x) { const y = tanpaBaris_(x); delete y.fileId; y.adaBerkas = !!x.fileId; return y; }

function getDokumen_(p) {
  if (p.action === "dokumenList") {
    if (!penggunaSah_(p)) return { ok: false, error: "Silakan masuk terlebih dahulu" };
    const kelola = !!kapusbangdik_(p);
    const data = urutDokumen_(bacaDokumen_()).filter(x => kelola || x.aktif).map(dokumenUntukKlien_);
    return { ok: true, kelola: kelola, kategori: bacaKategori_(), data: data };
  }
  if (p.action === "dokumenBerkas") {
    if (!penggunaSah_(p)) return { ok: false, error: "Silakan masuk terlebih dahulu" };
    const x = bacaDokumen_().find(r => r.id === String(p.id || ""));
    if (!x || !x.fileId || (!x.aktif && !kapusbangdik_(p))) return { ok: false, error: "Dokumen tidak ditemukan" };
    const b = DriveApp.getFileById(x.fileId).getBlob();
    return { ok: true, nama: x.fileNama, mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
  }
  return null;
}

/* Kapusbangdik: tambah kategori (nama), ganti nama (lama -> nama; dokumen ikut pindah), geser (nama, arah), hapus (nama, hanya bila kosong) */
function postKategori_(b) {
  const kat = bacaKategori_(), idx = k => kat.findIndex(x => x.toLowerCase() === String(k || "").trim().toLowerCase());
  if (b.action === "kategoriSimpan") {
    const nama = namaKategoriSah_(b.nama);
    if (!nama) return { ok: false, error: "Nama kategori 2 s.d. 60 karakter" };
    if (b.lama) {
      const i = kat.indexOf(String(b.lama));
      if (i < 0) return { ok: false, error: "Kategori tidak ditemukan" };
      const j = idx(nama); if (j >= 0 && j !== i) return { ok: false, error: "Kategori \"" + kat[j] + "\" sudah ada" };
      const lama = kat[i]; kat[i] = nama; tulisKategori_(kat);
      const sh = lembar_("PedomanFormulir", KOLOM_DOKUMEN);
      bacaDokumen_().filter(x => x.kategori === lama).forEach(x => sh.getRange(x.baris, 2).setValue(nama));
      log_("kategori-ubah", "", "", lama + " -> " + nama);
      return { ok: true, kategori: kat };
    }
    if (idx(nama) >= 0) return { ok: false, error: "Kategori \"" + kat[idx(nama)] + "\" sudah ada" };
    if (kat.length >= 30) return { ok: false, error: "Jumlah kategori paling banyak 30" };
    kat.push(nama); tulisKategori_(kat);
    log_("kategori-tambah", "", "", nama);
    return { ok: true, kategori: kat };
  }
  const i = kat.indexOf(String(b.nama || ""));
  if (i < 0) return { ok: false, error: "Kategori tidak ditemukan" };
  if (b.action === "kategoriHapus") {
    const n = bacaDokumen_().filter(x => x.kategori === kat[i]).length;
    if (n) return { ok: false, error: "Kategori \"" + kat[i] + "\" masih berisi " + n + " dokumen. Pindahkan dokumennya ke kategori lain lebih dulu." };
    if (kat.length <= 1) return { ok: false, error: "Sisakan paling sedikit satu kategori" };
    const nama = kat.splice(i, 1)[0]; tulisKategori_(kat);
    log_("kategori-hapus", "", "", nama);
    return { ok: true, kategori: kat };
  }
  const j = b.arah === "naik" ? i - 1 : i + 1;
  if (j >= 0 && j < kat.length) { const t = kat[i]; kat[i] = kat[j]; kat[j] = t; tulisKategori_(kat); }
  return { ok: true, kategori: kat };
}

function postDokumen_(b) {
  if (["dokumenSimpan", "dokumenHapus", "dokumenGeser", "kategoriSimpan", "kategoriGeser", "kategoriHapus"].indexOf(b.action) < 0) return null;
  const k = kapusbangdik_(b);
  if (!k) return { ok: false, error: "Pengelolaan pedoman dan formulir hanya oleh Kapusbangdik" };
  if (b.action.indexOf("kategori") === 0) return postKategori_(b);
  const semua = bacaDokumen_(), now = new Date().toISOString(), oleh = k.jabatan || "Kapusbangdik";
  if (b.action === "dokumenSimpan") {
    let x = b.id ? semua.find(r => r.id === String(b.id)) : null;
    if (b.id && !x) return { ok: false, error: "Dokumen tidak ditemukan" };
    const judul = String(b.judul || "").trim().slice(0, 200), keterangan = String(b.keterangan || "").trim().slice(0, 500);
    const kategori = bacaKategori_().indexOf(b.kategori) >= 0 ? b.kategori : "";
    if (judul.length < 3) return { ok: false, error: "Judul dokumen wajib diisi" };
    if (!kategori) return { ok: false, error: "Pilih kategori dokumen" };
    const tautan = String(b.tautan || "").trim();
    if (tautan && !tautanSah_(tautan)) return { ok: false, error: "Tautan harus diawali https://" };
    const f = b.file && b.file.base64 ? b.file : null;
    if (!x) {
      const urutan = semua.filter(r => r.kategori === kategori).reduce((m, r) => Math.max(m, r.urutan), 0) + 1;
      x = { id: "D" + Utilities.formatDate(new Date(), "Asia/Makassar", "yyMMddHHmmss") + Math.floor(Math.random() * 900 + 100), fileId: "", fileNama: "", fileMime: "", ukuran: 0, urutan: urutan, aktif: true, diunggah: now };
    } else if (x.kategori !== kategori) x.urutan = semua.filter(r => r.kategori === kategori && r.id !== x.id).reduce((m, r) => Math.max(m, r.urutan), 0) + 1;
    if (!f && !tautan && !x.fileId) return { ok: false, error: "Pilih berkas untuk diunggah, atau isi tautan dokumen" };
    let fileLama = "";
    if (f) {
      const mime = String(f.mime || ""), ext = MIME_DOKUMEN[mime];
      if (!ext) return { ok: false, error: "Berkas harus PDF, Word, Excel, atau PowerPoint" };
      const bytes = Utilities.base64Decode(String(f.base64));
      if (!bytes.length) return { ok: false, error: "Berkas kosong" };
      if (bytes.length > MAKS_BERKAS_DOKUMEN) return { ok: false, error: "Ukuran berkas melebihi 10 MB" };
      const dasar = String(f.nama || judul).replace(/\.[^.]+$/, "").replace(/[^\w .()-]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 100) || "Dokumen";
      const nama = dasar + "." + ext;
      const file = folderDokumen_().createFile(Utilities.newBlob(bytes, mime, nama));
      fileLama = x.fileId;
      Object.assign(x, { fileId: file.getId(), fileNama: nama, fileMime: mime, ukuran: bytes.length, diunggah: now });
    }
    Object.assign(x, { kategori: kategori, judul: judul, keterangan: keterangan, tautan: tautan, aktif: b.aktif === false ? false : (b.aktif === true ? true : x.aktif), diubah: now, oleh: oleh });
    /* dokumen bertautan tanpa berkas baru: berkas lama dilepas bila Kapusbangdik memilih memakai tautan saja */
    if (!f && tautan && b.hapusBerkas && x.fileId) { fileLama = x.fileId; Object.assign(x, { fileId: "", fileNama: "", fileMime: "", ukuran: 0 }); }
    tulisDokumen_(x);
    if (fileLama) { try { DriveApp.getFileById(fileLama).setTrashed(true); } catch (e) { /* berkas lama sudah tidak ada */ } }
    log_(b.id ? "dokumen-ubah" : "dokumen-tambah", "", "", x.id + " " + judul);
    return { ok: true, data: dokumenUntukKlien_(x) };
  }
  const x = semua.find(r => r.id === String(b.id || ""));
  if (!x) return { ok: false, error: "Dokumen tidak ditemukan" };
  if (b.action === "dokumenHapus") {
    lembar_("PedomanFormulir", KOLOM_DOKUMEN).deleteRow(x.baris);
    if (x.fileId) { try { DriveApp.getFileById(x.fileId).setTrashed(true); } catch (e) { /* berkas sudah tidak ada */ } }
    log_("dokumen-hapus", "", "", x.id + " " + x.judul);
    return { ok: true };
  }
  /* dokumenGeser: tukar urutan dengan dokumen sebelum/sesudahnya dalam kategori yang sama */
  const satu = urutDokumen_(semua.filter(r => r.kategori === x.kategori));
  satu.forEach((r, i) => r.urutan = i + 1); // rapikan nomor urut lebih dulu
  const i = satu.findIndex(r => r.id === x.id), j = b.arah === "naik" ? i - 1 : i + 1;
  if (j < 0 || j >= satu.length) return { ok: true };
  const t = satu[i].urutan; satu[i].urutan = satu[j].urutan; satu[j].urutan = t;
  const sh = lembar_("PedomanFormulir", KOLOM_DOKUMEN);
  satu.forEach(r => sh.getRange(r.baris, 10).setValue(r.urutan));
  return { ok: true };
}

/* ---------------- Akun dan PIN (Kapusbangdik) ----------------
 * Kapusbangdik melihat semua akun login (pejabat dan dosen) beserta status PIN-nya, lalu dapat mengembalikan
 * PIN akun mana pun ke PIN standar 123456 bila pengguna lupa PIN. PIN tidak pernah dikirim ke aplikasi. */
function daftarAkunPin_() {
  const reg = readPejabat_(), v = SpreadsheetApp.getActive().getSheetByName("Akun").getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) {
    const akun = String(v[i][0] || ""); if (!akun) continue;
    let jenis = "prodi", jabatan = "Ketua Program Studi " + String(v[i][1] || akun), list = reg.prodi[akun];
    if (akun.indexOf("jurusan:") === 0) { jenis = "jurusan"; jabatan = "Ketua Jurusan " + akun.slice(8); list = reg.jurusan[akun.slice(8)]; }
    else if (akun.indexOf("pimpinan:") === 0) { jenis = "pimpinan"; jabatan = PIMPINAN[akun.slice(9)] || akun.slice(9); list = reg.pimpinan[akun.slice(9)]; }
    const a = aktif_(list);
    out.push({ jenis: jenis, akun: akun, jabatan: jabatan, nama: a ? a.nama : "", nip: a ? a.nip : "", pinAwal: String(v[i][2]).trim() === PIN_STANDAR, aktif: String(v[i][3]).toUpperCase() !== "FALSE" });
  }
  bacaDosen_().forEach(d => out.push({ jenis: "dosen", akun: "dosen:" + d.nip, jabatan: "Dosen", homebase: d.homebase, nama: d.nama, nip: d.nip, pinAwal: pinAwalDosen_(d.pin), aktif: d.aktif }));
  return out;
}

function getModul_(p) {
  if (p.action === "akunPinList") {
    if (!kapusbangdik_(p)) return { ok: false, error: "Daftar akun hanya untuk Kepala Pusat Pengembangan Pendidikan" };
    return { ok: true, pinStandar: PIN_STANDAR, data: daftarAkunPin_() };
  }
  const gd = getDokumen_(p); if (gd) return gd;
  if (p.action === "dosenList") {
    const g = pengelolaDosen_(p); if (!g) return { ok: false, error: "Akses ditolak" };
    const data = bacaDosen_().filter(d => !g.jurusan || jurusanHomebase_(d.homebase) === g.jurusan).map(d => ({ nidn: d.nip, nama: d.nama, homebase: d.homebase, aktif: d.aktif, pinAwal: pinAwalDosen_(d.pin) }));
    return { ok: true, data: data, jurusan: g.jurusan || "" };
  }
  if (p.action === "mkList") {
    if (!valid_(p.semester)) return { ok: false, error: "Semester tidak valid" };
    const semua = bacaMk_(p.semester);
    if (p.prodiId && checkPin_(p.prodiId, p.pin, p.nip)) return { ok: true, data: semua.filter(x => x.prodiId === p.prodiId) };
    if (p.mode === "dosen") { const d = dosenAuth_(p.nip, p.pin); if (!d) return { ok: false, error: "NIDN/PIN dosen tidak valid" }; return { ok: true, data: semua.filter(x => x.nidn.indexOf(d.nip) >= 0) }; }
    const m = manajemen_(p); if (!m) return { ok: false, error: "Silakan masuk terlebih dahulu" };
    return { ok: true, data: semua.filter(x => m.role !== "kajur" || jurusanProdi_(x.prodiId) === m.jurusan) };
  }
  if (p.action === "rpsList") {
    if (!valid_(p.semester)) return { ok: false, error: "Semester tidak valid" };
    const semua = bacaRps_(jenis_(p)).filter(x => x.semester === p.semester);
    if (p.prodiId && checkPin_(p.prodiId, p.pin, p.nip)) return { ok: true, peran: "prodi", jenis: jenis_(p), data: tandaiPenelaah_(semua.filter(x => x.prodiId === p.prodiId), p.semester) };
    if (p.mode === "dosen") {
      const d = dosenAuth_(p.nip, p.pin); if (!d) return { ok: false, error: "NIDN/PIN dosen tidak valid" };
      const mk = bacaMk_(p.semester);
      return { ok: true, peran: "dosen", jenis: jenis_(p), data: semua.filter(x => anggotaTim_(x, d.nip, mk)).map(x => Object.assign(tanpaBaris_(x), { milikSendiri: x.nipDosen === d.nip, terkunci: terkunci_(x) })) };
    }
    const m = manajemen_(p); if (!m) return { ok: false, error: "Silakan masuk terlebih dahulu" };
    return { ok: true, peran: m.role, jenis: jenis_(p), data: tandaiPenelaah_(semua.filter(x => m.role !== "kajur" || jurusanProdi_(x.prodiId) === m.jurusan), p.semester) };
  }
  if (p.action === "rpsBerkas") {
    const x = bacaRps_(jenis_(p)).find(r => r.id === String(p.id || ""));
    if (!x || !x.fileId) return { ok: false, error: "Berkas " + JENIS_DOK[jenis_(p)].label + " tidak ditemukan" };
    if (!bolehLihatRps_(p, x)) return { ok: false, error: "Akses ditolak" };
    const b = DriveApp.getFileById(x.fileId).getBlob();
    return { ok: true, nama: x.fileNama, mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
  }
  if (p.action === "kurikulumList") {
    const semua = bacaKurikulum_();
    if (p.prodiId && checkPin_(p.prodiId, p.pin, p.nip)) return { ok: true, peran: "prodi", data: semua.filter(x => x.prodiId === p.prodiId).map(tanpaBaris_) };
    const m = manajemen_(p); if (!m) return { ok: false, error: "Silakan masuk terlebih dahulu" };
    return { ok: true, peran: m.role, data: semua.filter(x => m.role !== "kajur" || jurusanProdi_(x.prodiId) === m.jurusan).map(tanpaBaris_) };
  }
  if (p.action === "kurikulumBerkas") {
    const x = bacaKurikulum_().find(r => r.id === String(p.id || "")), f = x && x.berkas[p.jenis];
    if (!f || !f.id) return { ok: false, error: "Berkas tidak ditemukan" };
    if (!bolehLihatKurikulum_(p, x)) return { ok: false, error: "Akses ditolak" };
    const b = DriveApp.getFileById(f.id).getBlob();
    return { ok: true, nama: f.nama, mime: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
  }
  return null;
}

function postModul_(b) {
  if (b.action === "resetPinAkun") {
    /* akun: kolom A sheet Akun (prodiId, "jurusan:<nama>", "pimpinan:<kunci>") atau "dosen:<NIDN>" */
    const m = kapusbangdik_(b); if (!m) return { ok: false, error: "Reset PIN hanya oleh Kepala Pusat Pengembangan Pendidikan" };
    const akun = String(b.akun || "").trim(), oleh = m.nama || m.jabatan || "Admin";
    if (akun.indexOf("dosen:") === 0) {
      const d = dosen_(akun.slice(6)); if (!d) return { ok: false, error: "Dosen tidak ditemukan" };
      lembar_("Dosen", KOLOM_DOSEN).getRange(d.baris, 4).setNumberFormat("@").setValue(PIN_STANDAR);
      log_("reset-pin", "", akun, "oleh " + oleh);
      return { ok: true, nama: d.nama };
    }
    const sh = SpreadsheetApp.getActive().getSheetByName("Akun"), v = sh.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) if (String(v[i][0]) === akun) {
      sh.getRange(i + 1, 3).setNumberFormat("@").setValue(PIN_STANDAR);
      log_("reset-pin", "", akun, "oleh " + oleh);
      return { ok: true };
    }
    return { ok: false, error: "Akun tidak ditemukan" };
  }
  const pd = postDokumen_(b); if (pd) return pd;
  if (b.action === "dosenSimpan") {
    /* data: satu atau banyak { nidn, nama, homebase (nama jurusan atau prodiId), aktif } */
    const g = pengelolaDosen_(b); if (!g) return { ok: false, error: "Pendaftaran dosen hanya oleh Kapusbangdik, Ketua Jurusan, atau Ketua Program Studi" };
    const ids = PRODI.map(x => x[0]), list = Array.isArray(b.data) ? b.data : [b.data || {}];
    const sh = lembar_("Dosen", KOLOM_DOSEN), ada = bacaDosen_(), now = new Date().toISOString();
    let baru = 0, ubah = 0; const tolak = [];
    list.slice(0, 600).forEach(d => {
      const nip = idDosen_(d.nidn || d.nip), nama = String(d.nama || "").trim().slice(0, 150);
      const hb = String(d.homebase || g.jurusan || "").trim();
      if (!validIdDosen_(nip)) { tolak.push((d.nidn || d.nama || "?") + ": NIDN harus 10–18 digit angka"); return; }
      if (nama.length < 3) { tolak.push(nip + ": nama wajib diisi"); return; }
      if (JURUSAN.indexOf(hb) < 0 && ids.indexOf(hb) < 0) { tolak.push(nip + ": homebase harus nama jurusan atau program studi yang dikenal"); return; }
      if (g.jurusan && jurusanHomebase_(hb) !== g.jurusan) { tolak.push(nip + ": homebase di luar jurusan Anda"); return; }
      const lama = ada.find(x => x.nip === nip);
      if (lama && g.jurusan && jurusanHomebase_(lama.homebase) !== g.jurusan) { tolak.push(nip + ": sudah terdaftar pada jurusan lain; hubungi Pusbangdik"); return; }
      const aktif = d.aktif === false ? false : true;
      if (lama) { sh.getRange(lama.baris, 2, 1, 2).setValues([[nama, hb]]); sh.getRange(lama.baris, 5, 1, 3).setValues([[aktif, g.oleh, now]]); ubah++; }
      else { sh.appendRow(["", nama, hb, "", aktif, g.oleh, now]); const r = sh.getLastRow(); sh.getRange(r, 1).setNumberFormat("@").setValue(nip); sh.getRange(r, 4).setNumberFormat("@").setValue(PIN_STANDAR); ada.push({ nip: nip, homebase: hb, baris: r }); baru++; }
    });
    log_("dosen-simpan", "", "", baru + " baru, " + ubah + " diubah, " + tolak.length + " ditolak");
    return { ok: true, baru: baru, ubah: ubah, tolak: tolak };
  }
  if (b.action === "dosenResetPin") {
    const d = dosen_(b.nidn); if (!d) return { ok: false, error: "Dosen tidak ditemukan" };
    if (!kapusbangdik_(b)) return { ok: false, error: "Reset PIN hanya oleh Kepala Pusat Pengembangan Pendidikan" };
    lembar_("Dosen", KOLOM_DOSEN).getRange(d.baris, 4).setNumberFormat("@").setValue(PIN_STANDAR);
    log_("dosen-reset-pin", "", d.homebase, "");
    return { ok: true };
  }
  if (b.action === "mkImpor") {
    /* Kapusbangdik: ganti daftar mata kuliah berjalan satu semester (seluruhnya, atau hanya program studi yang ada di data) */
    if (!kapusbangdik_(b)) return { ok: false, error: "Impor mata kuliah hanya oleh Kapusbangdik" };
    if (!valid_(b.semester)) return { ok: false, error: "Semester tidak valid" };
    const ids = PRODI.map(x => x[0]), data = (Array.isArray(b.data) ? b.data : []).filter(x => ids.indexOf(x.prodiId) >= 0 && String(x.namaMk || "").trim());
    if (!data.length) return { ok: false, error: "Tidak ada baris mata kuliah yang valid" };
    const prodiBaru = {}; data.forEach(x => prodiBaru[x.prodiId] = 1);
    const sh = lembar_("MataKuliah", KOLOM_MK), v = sh.getDataRange().getValues();
    const sisa = v.slice(1).filter(r => r[0] && !(r[0] === b.semester && (b.semuaProdi || prodiBaru[r[1]])));
    const now = new Date().toISOString();
    const baru = sisa.concat(data.map(x => [b.semester, x.prodiId, String(x.kodeMk || ""), String(x.namaMk).trim(), String(x.sks || ""), String(x.semesterMk || ""), String(x.kelas || ""), (x.nidn || []).map(idDosen_).join(","), String(x.namaDosen || ""), now]));
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, KOLOM_MK.length).clearContent();
    if (baru.length) { const r = sh.getRange(2, 1, baru.length, KOLOM_MK.length); r.setNumberFormat("@"); r.setValues(baru); }
    log_("mk-impor", b.semester, "", data.length + " mata kuliah, " + Object.keys(prodiBaru).length + " program studi");
    return { ok: true, n: data.length };
  }
  if (b.action === "rpsUnggah") {
    const d = dosenAuth_(b.nip, b.pin); if (!d) return { ok: false, error: "NIDN/PIN dosen tidak valid" };
    if (!valid_(b.semester) || SEMESTER_TERKUNCI.indexOf(b.semester) >= 0) return { ok: false, error: "Semester sudah ditutup; RPS tidak dapat diunggah" };
    if (PRODI.map(x => x[0]).indexOf(b.prodiId) < 0) return { ok: false, error: "Program studi tidak dikenal" };
    const namaMk = String(b.namaMk || "").trim().slice(0, 200), kodeMk = String(b.kodeMk || "").trim().slice(0, 30);
    if (namaMk.length < 3) return { ok: false, error: "Nama mata kuliah wajib diisi" };
    const J = JENIS_DOK[jenis_(b)], semua = bacaRps_(jenis_(b)), k = kunciMk_(kodeMk, namaMk);
    let x = b.id ? semua.find(r => r.id === String(b.id)) : null;
    if (b.id && !x) return { ok: false, error: "Data RPS tidak ditemukan" };
    if (x && !anggotaTim_(x, d.nip)) return { ok: false, error: J.label + " ini diunggah oleh dosen lain yang bukan anggota tim pengajar Anda" };
    if (x && terkunci_(x)) return { ok: false, error: pesanTerkunci_(x, J) };
    const kembar = semua.find(r => r !== x && r.semester === b.semester && r.prodiId === b.prodiId && kunciMk_(r.kodeMk, r.namaMk) === k);
    if (kembar) return { ok: false, error: J.label + " mata kuliah ini untuk program studi tersebut sudah diunggah oleh " + kembar.namaDosen + ". Satu mata kuliah cukup satu " + J.label.toLowerCase().replace("rps", "RPS") + (anggotaTim_(kembar, d.nip) ? "; dokumen itu sudah tampil di halaman Anda sebagai dokumen tim pengajar." : " (diunggah dosen koordinator).") };
    const now = new Date().toISOString();
    if (!x) x = { id: J.awalanId + Utilities.formatDate(new Date(), "Asia/Makassar", "yyMMddHHmmss") + Math.floor(Math.random() * 900 + 100), jenis: jenis_(b), semester: b.semester, prodiId: b.prodiId, nipDosen: d.nip, versi: 0, riwayat: [], catatanPimpinan: [], fileId: "" };
    Object.assign(x, { kodeMk: kodeMk, namaMk: namaMk, sks: String(b.sks || "").slice(0, 10), semesterMk: String(b.semesterMk || "").slice(0, 10), namaDosen: x.namaDosen || d.nama, dosenTim: String(b.dosenTim || "").slice(0, 500),
      cekDosen: (Array.isArray(b.cekDosen) ? b.cekDosen : []).slice(0, J.komponen).map(v => !!v) });
    const f = b.file;
    if (f && f.base64) {
      const mime = String(f.mime || "");
      if (MIME_RPS.indexOf(mime) < 0) return { ok: false, error: "Berkas " + J.label + " harus PDF atau Word (DOCX/DOC)" };
      const bytes = Utilities.base64Decode(String(f.base64));
      if (bytes.length > MAKS_BERKAS_RPS) return { ok: false, error: "Ukuran berkas melebihi 8 MB" };
      const ext = mime === "application/pdf" ? "pdf" : mime === "application/msword" ? "doc" : "docx";
      x.versi += 1;
      const nama = (J.folder ? [J.awalanId] : []).concat([b.semester, b.prodiId, (kodeMk || namaMk).replace(/[^\w.-]+/g, "_").slice(0, 60), "v" + x.versi]).join("_") + "." + ext;
      const fol = subfolder_(subfolder_(J.folder ? subfolder_(folderRps_(), J.folder) : folderRps_(), b.semester), b.prodiId);
      const file = fol.createFile(Utilities.newBlob(bytes, mime, nama));
      Object.assign(x, { fileId: file.getId(), fileNama: nama, fileMime: mime, diunggahAt: now });
      if (!x.disetorAt) x.disetorAt = now; // tanggal penyetoran pertama; tidak berubah saat revisi
      x.riwayat.push({ aksi: "unggah", versi: x.versi, oleh: d.nama, waktu: now });
    } else if (!x.fileId) return { ok: false, error: "Pilih berkas " + J.label + " (PDF/DOCX) untuk diunggah" };
    else x.riwayat.push({ aksi: "ubah data", versi: x.versi, oleh: d.nama, waktu: now });
    x.status = "diajukan";
    x.kunci = null; // versi baru: tidak terkunci sampai penelaah menyetujui atau menguncinya
    tulisRps_(x);
    log_(J.log + "-unggah", b.semester, b.prodiId, x.id + " v" + x.versi);
    return { ok: true, data: tanpaBaris_(x) };
  }
  if (b.action === "rpsHapus") {
    const d = dosenAuth_(b.nip, b.pin); if (!d) return { ok: false, error: "NIDN/PIN dosen tidak valid" };
    const J = JENIS_DOK[jenis_(b)], x = bacaRps_(jenis_(b)).find(r => r.id === String(b.id || ""));
    if (!x || x.nipDosen !== d.nip) return { ok: false, error: "Data " + J.label + " tidak ditemukan" };
    if (terkunci_(x)) return { ok: false, error: pesanTerkunci_(x, J) };
    if (x.status === "disetujui") return { ok: false, error: J.label + " yang sudah disetujui tidak dapat dihapus" };
    lembar_(J.sheet, KOLOM_RPS).deleteRow(x.baris);
    log_(J.log + "-hapus", x.semester, x.prodiId, x.id + " (berkas tetap tersimpan di Drive)");
    return { ok: true };
  }
  if (b.action === "rpsTelaah") {
    const J = JENIS_DOK[jenis_(b)], x = bacaRps_(jenis_(b)).find(r => r.id === String(b.id || ""));
    if (!x) return { ok: false, error: "Data " + J.label + " tidak ditemukan" };
    const pn = penelaahSah_(b, x, J, "Telaah"); if (pn.error) return { ok: false, error: pn.error };
    if (["disetujui", "revisi"].indexOf(b.keputusan) < 0) return { ok: false, error: "Keputusan tidak valid" };
    const cek = (Array.isArray(b.cek) ? b.cek : []).slice(0, J.komponen).map(v => !!v);
    if (cek.length !== J.komponen) return { ok: false, error: "Lengkapi seluruh komponen telaah" };
    const catatan = String(b.catatan || "").trim().slice(0, 5000);
    /* RPS: kesesuaian dengan Template RPS OBE institusi; kontrak kuliah: kesesuaian dengan RPS mata kuliahnya */
    if (["sesuai", "sebagian", "tidak"].indexOf(b.template) < 0) return { ok: false, error: x.jenis === "kontrak" ? "Pilih penilaian kesesuaian kontrak kuliah dengan RPS" : "Pilih penilaian kesesuaian dengan Template RPS OBE" };
    if (b.keputusan === "revisi" && catatan.length < 5) return { ok: false, error: "Tuliskan catatan perbaikan untuk dosen" };
    const now = new Date().toISOString();
    x.telaah = { template: b.template, cek: cek, skor: Math.round(cek.filter(Boolean).length / cek.length * 1000) / 10, keputusan: b.keputusan, catatan: catatan, oleh: pn.oleh, jabatan: pn.jabatan, waktu: now, versi: x.versi };
    x.status = b.keputusan;
    /* disetujui = terkunci; perlu revisi = kunci terbuka agar dosen dapat mengunggah perbaikan */
    x.kunci = { terkunci: b.keputusan === "disetujui", oleh: pn.oleh, jabatan: pn.jabatan, waktu: now };
    x.riwayat.push({ aksi: b.keputusan === "disetujui" ? "disetujui" : "perlu revisi", versi: x.versi, oleh: x.telaah.oleh, waktu: now });
    tulisRps_(x);
    log_(J.log + "-telaah", x.semester, x.prodiId, x.id + " " + b.keputusan);
    return { ok: true, data: tanpaBaris_(x) };
  }
  if (b.action === "rpsKunci") {
    /* kunci: true = kunci, false = buka kunci. Status telaah tidak berubah; status baru gugur bila dosen mengunggah lagi. */
    const J = JENIS_DOK[jenis_(b)], x = bacaRps_(jenis_(b)).find(r => r.id === String(b.id || ""));
    if (!x) return { ok: false, error: "Data " + J.label + " tidak ditemukan" };
    const pn = penelaahSah_(b, x, J, "Kunci"); if (pn.error) return { ok: false, error: pn.error };
    if (typeof b.kunci !== "boolean") return { ok: false, error: "Perintah kunci tidak valid" };
    if (b.kunci === terkunci_(x)) return { ok: false, error: J.label + (b.kunci ? " ini sudah terkunci" : " ini tidak terkunci") };
    if (b.kunci && x.status === "revisi") return { ok: false, error: J.label + " yang perlu revisi tidak dapat dikunci karena menunggu perbaikan dosen" };
    const now = new Date().toISOString();
    x.kunci = { terkunci: b.kunci, oleh: pn.oleh, jabatan: pn.jabatan, waktu: now };
    x.riwayat.push({ aksi: b.kunci ? "dikunci" : "kunci dibuka", versi: x.versi, oleh: pn.oleh, waktu: now });
    tulisRps_(x);
    log_(J.log + (b.kunci ? "-kunci" : "-buka-kunci"), x.semester, x.prodiId, x.id);
    return { ok: true, data: tanpaBaris_(x) };
  }
  if (b.action === "rpsCatatan") {
    const m = manajemen_(b); if (!m) return { ok: false, error: "Akses Ketua Jurusan atau pimpinan diperlukan" };
    const J = JENIS_DOK[jenis_(b)], x = bacaRps_(jenis_(b)).find(r => r.id === String(b.id || ""));
    if (!x) return { ok: false, error: "Data " + J.label + " tidak ditemukan" };
    const now = new Date().toISOString(), teks = String(b.catatan || "").trim().slice(0, 5000);
    if (m.role === "kajur") {
      if (jurusanProdi_(x.prodiId) !== m.jurusan) return { ok: false, error: "Program studi di luar jurusan Anda" };
      x.catatanKajur = teks ? { catatan: teks, oleh: m.nama || "", jabatan: m.jabatan, waktu: now } : null;
    } else {
      x.catatanPimpinan = (x.catatanPimpinan || []).filter(e => e.jabatanKey !== m.jabatanKey);
      if (teks) x.catatanPimpinan.push({ jabatanKey: m.jabatanKey, jabatan: m.jabatan, oleh: m.nama || "", catatan: teks, waktu: now });
    }
    tulisRps_(x);
    log_(J.log + "-catatan", x.semester, x.prodiId, x.id + " " + m.jabatan);
    return { ok: true, data: tanpaBaris_(x) };
  }
  if (b.action === "kurikulumSimpan") {
    /* Ketua Program Studi: data kurikulum + unggahan SK, dokumen kurikulum, dan laporan workshop */
    if (!valid_(b.prodiId) || !checkPin_(b.prodiId, b.pin, b.nip)) return { ok: false, error: "NIP/PIN tidak valid atau masa jabatan telah berakhir" };
    const d = b.data || {}, semua = bacaKurikulum_();
    let x = d.id ? semua.find(r => r.id === String(d.id)) : null;
    if (d.id && (!x || x.prodiId !== b.prodiId)) return { ok: false, error: "Data kurikulum tidak ditemukan" };
    const tahun = String(d.tahunKurikulum || "").trim(), sks = Number(d.sksLulus);
    if (!/^\d{4}$/.test(tahun)) return { ok: false, error: "Tahun kurikulum harus 4 digit (mis. 2025)" };
    if (!(sks > 0 && sks <= 300)) return { ok: false, error: "Jumlah sks lulus tidak valid" };
    if (String(d.nomorSk || "").trim().length < 3) return { ok: false, error: "Nomor SK penetapan wajib diisi" };
    if (String(d.pejabatPenetap || "").trim().length < 3) return { ok: false, error: "Nama pejabat yang menetapkan wajib diisi" };
    if (!String(d.semesterMulai || "").trim()) return { ok: false, error: "Semester mulai digunakan wajib diisi" };
    const tg = t => /^\d{4}-\d{2}-\d{2}$/.test(String(t || "")) ? String(t) : "";
    if (tg(d.workshopMulai) && tg(d.workshopSelesai) && tg(d.workshopSelesai) < tg(d.workshopMulai)) return { ok: false, error: "Tanggal selesai workshop tidak boleh sebelum tanggal mulai" };
    const k = kaprodiAktif_(b.prodiId), now = new Date().toISOString();
    if (!x) {
      if (semua.some(r => r.prodiId === b.prodiId && r.tahunKurikulum === tahun)) return { ok: false, error: "Kurikulum " + tahun + " sudah ada; ubah data yang sudah ada" };
      x = { id: "K" + Utilities.formatDate(new Date(), "Asia/Makassar", "yyMMddHHmmss") + Math.floor(Math.random() * 90 + 10), prodiId: b.prodiId, berkas: {}, catatan: [], riwayat: [], status: "berlaku" };
    }
    Object.assign(x, { tahunKurikulum: tahun, sksLulus: String(sks), nomorSk: String(d.nomorSk).trim().slice(0, 200), tanggalSk: tg(d.tanggalSk), pejabatPenetap: String(d.pejabatPenetap).trim().slice(0, 200),
      semesterMulai: String(d.semesterMulai).trim().slice(0, 60), workshopMulai: tg(d.workshopMulai), workshopSelesai: tg(d.workshopSelesai), diperbarui: now, oleh: k ? k.nama : "" });
    const fol = subfolder_(subfolder_(subfolder_(folderRps_(), "Kurikulum"), b.prodiId), tahun);
    try {
      Object.keys(JENIS_BERKAS_KURIKULUM).forEach(j => {
        const f = (b.berkas || {})[j]; if (!f || !f.base64) return;
        x.berkas[j] = simpanBerkas_(f, fol, [b.prodiId, "kurikulum", tahun, j, Utilities.formatDate(new Date(), "Asia/Makassar", "yyyyMMdd-HHmm")].join("_"));
        x.riwayat.push({ aksi: "unggah " + JENIS_BERKAS_KURIKULUM[j], oleh: x.oleh, waktu: now });
      });
    } catch (err) { return { ok: false, error: err.message }; }
    if (d.berlaku) semua.filter(r => r.prodiId === b.prodiId && r.id !== x.id && r.status === "berlaku").forEach(r => { r.status = "tidak berlaku"; tulisKurikulum_(r); });
    if (d.berlaku) x.status = "berlaku";
    x.riwayat.push({ aksi: "simpan data", oleh: x.oleh, waktu: now });
    tulisKurikulum_(x);
    log_("kurikulum-simpan", tahun, b.prodiId, x.id);
    return { ok: true, data: tanpaBaris_(x) };
  }
  if (b.action === "kurikulumCatatan") {
    const m = manajemen_(b); if (!m) return { ok: false, error: "Akses Ketua Jurusan atau pimpinan diperlukan" };
    const x = bacaKurikulum_().find(r => r.id === String(b.id || ""));
    if (!x) return { ok: false, error: "Data kurikulum tidak ditemukan" };
    if (m.role === "kajur" && jurusanProdi_(x.prodiId) !== m.jurusan) return { ok: false, error: "Program studi di luar jurusan Anda" };
    const teks = String(b.catatan || "").trim().slice(0, 5000);
    x.catatan = (x.catatan || []).filter(e => e.jabatanKey !== (m.jabatanKey || m.akun));
    if (teks) x.catatan.push({ jabatanKey: m.jabatanKey || m.akun, jabatan: m.jabatan, oleh: m.nama || "", catatan: teks, waktu: new Date().toISOString() });
    tulisKurikulum_(x);
    log_("kurikulum-catatan", x.tahunKurikulum, x.prodiId, m.jabatan);
    return { ok: true, data: tanpaBaris_(x) };
  }
  return null;
}

/* ---------------- kontrol catatan (helper) ---------------- */
function perbaikiHeaderKontrol() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName("KontrolCatatan");
  if (!sh) return;
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  // hapus kolom kosong yang tidak diharapkan
  for (let i = hdr.length - 1; i >= 0; i--) {
    if (String(hdr[i] || "").trim() === "") sh.deleteColumn(i + 1);
  }
  // pastikan header lengkap
  const h2 = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const need = ["id", "semester", "prodiId", "tipe", "pemberi", "tanggal", "catatan", "status", "tanggalTindakLanjut", "bukti", "keterangan", "tanggapanProdi", "tanggalTanggapan"];
  need.forEach((name, idx) => {
    if (h2[idx] !== name) sh.getRange(1, idx + 1).setValue(name);
  });
  Logger.log("Header KontrolCatatan diperbaiki.");
}

function syncKontrolDariCatatan() {
  const ss = SpreadsheetApp.getActive();
  const isian = ss.getSheetByName("Isian");
  const ck = ss.getSheetByName("CatatanKajur");
  const sh = getKontrolSheet_();
  const existing = sh.getDataRange().getValues();
  function ada(sem, pid, tipe, cat) {
    for (let i = 1; i < existing.length; i++) {
      if (existing[i][1] === sem && existing[i][2] === pid && existing[i][3] === tipe && String(existing[i][6]) === String(cat || "")) return true;
    }
    return false;
  }
  let n = 0;
  if (isian) {
    const v = isian.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      const sem = v[i][0], pid = v[i][1], cat = v[i][4];
      if (sem && pid && cat) {
        if (!ada(sem, pid, "pimpinan", cat)) {
          sh.appendRow([Utilities.getUuid(), sem, pid, "pimpinan", "Pimpinan", v[i][5] || new Date().toISOString(), String(cat).slice(0,5000), "belum", "", "", "", "", ""]);
          n++;
        }
      }
    }
  }
  if (ck) {
    const v = ck.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) {
      const sem = v[i][0], pid = v[i][1], nama = v[i][2], cat = v[i][3], waktu = v[i][4];
      if (sem && pid && cat) {
        if (!ada(sem, pid, "kajur", cat)) {
          sh.appendRow([Utilities.getUuid(), sem, pid, "kajur", nama || "Ketua Jurusan", waktu || new Date().toISOString(), String(cat).slice(0,5000), "belum", "", "", "", "", ""]);
          n++;
        }
      }
    }
  }
  Logger.log("Sync selesai: " + n + " catatan ditambahkan ke KontrolCatatan.");
}

function getKontrolSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("KontrolCatatan");
  if (!sh) { sh = ss.insertSheet("KontrolCatatan"); sh.appendRow(["id", "semester", "prodiId", "tipe", "pemberi", "tanggal", "catatan", "status", "tanggalTindakLanjut", "bukti", "keterangan", "tanggapanProdi", "tanggalTanggapan"]); sh.setFrozenRows(1); }
  if (sh.getLastRow() < 1) { sh.appendRow(["id", "semester", "prodiId", "tipe", "pemberi", "tanggal", "catatan", "status", "tanggalTindakLanjut", "bukti", "keterangan", "tanggapanProdi", "tanggalTanggapan"]); sh.setFrozenRows(1); }
  const hdr = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0];
  if (hdr.indexOf("tanggapanProdi") < 0) { const c = sh.getLastColumn()+1; sh.getRange(1,c).setValue("tanggapanProdi"); sh.getRange(1,c+1).setValue("tanggalTanggapan"); }
  return sh;
}
function upsertKontrol_(sem, pid, tipe, pemberi, catatan) {
  const sh = getKontrolSheet_();
  const v = sh.getDataRange().getValues();
  let r = -1;
  for (let i = 1; i < v.length; i++) if (v[i][1] === sem && v[i][2] === pid && v[i][3] === tipe && v[i][7] === "belum" && (tipe !== "pimpinan" || kunciPemberi_(v[i][4]) === kunciPemberi_(pemberi))) r = i + 1;
  const lama = r < 0 ? null : v[r - 1];
  const row = [lama ? lama[0] : Utilities.getUuid(), sem, pid, tipe, pemberi, new Date().toISOString(), String(catatan || "").slice(0, 5000), "belum", "", "", "", lama ? (lama[11] || "") : "", lama ? (lama[12] || "") : ""];
  if (r < 0) sh.appendRow(row); else sh.getRange(r, 1, 1, 13).setValues([row]);
}

/* ---------------- catatan pimpinan per jabatan ---------------- */
/* Setiap pimpinan (Direktur, Wakil Direktur I, Kapus Penjaminan Mutu, Kapus Penelitian dan Pengabdian kepada Masyarakat, Kapusbangdik) memiliki catatannya sendiri per
 * program studi dan semester (sheet "CatatanPimpinan"), sehingga catatan satu pimpinan tidak menimpa catatan pimpinan lain.
 * Catatan lama pada sheet Isian kolom E tetap terbaca dan dipindahkan ke sheet ini saat ada penyimpanan berikutnya. */
function kunciPemberi_(pemberi) {
  const s = String(pemberi || "").trim();
  for (const k in PIMPINAN) if (PIMPINAN[k] === s) return k;
  return s === "Kapusbangdik" ? "kapusbangdik" : s === "Admin" ? "admin" : "lama";
}
function labelPimpinan_(k) { return PIMPINAN[k] || (k === "admin" ? "Admin" : "Pimpinan"); }
function getCatatanPimpinanSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName("CatatanPimpinan");
  if (!sh) sh = ss.insertSheet("CatatanPimpinan");
  if (sh.getLastRow() < 1) { sh.appendRow(["semester", "prodiId", "jabatanKey", "jabatan", "catatan", "waktu"]); sh.setFrozenRows(1); }
  return sh;
}
function nilaiKontrol_() { const sh = SpreadsheetApp.getActive().getSheetByName("KontrolCatatan"); return sh ? sh.getDataRange().getValues() : []; }
/* jabatan pemilik catatan lama (Isian kolom E), dikenali dari log KontrolCatatan */
function kunciLama_(sem, pid, kon) {
  for (let i = 1; i < kon.length; i++) if (kon[i][1] === sem && kon[i][2] === pid && kon[i][3] === "pimpinan") return kunciPemberi_(kon[i][4]);
  return "lama";
}
const iso_ = x => x instanceof Date ? x.toISOString() : String(x || "");
/* { prodiId: [ { jabatanKey, jabatan, catatan, waktu } ] } untuk satu semester */
function catatanPimpinan_(sem, isianValues) {
  const out = {};
  const v = getCatatanPimpinanSheet_().getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (v[i][0] === sem && String(v[i][4] || "").trim())
    (out[v[i][1]] = out[v[i][1]] || []).push({ jabatanKey: String(v[i][2]), jabatan: String(v[i][3] || labelPimpinan_(v[i][2])), catatan: String(v[i][4]), waktu: iso_(v[i][5]) });
  const kon = nilaiKontrol_();
  for (let i = 1; i < isianValues.length; i++) {
    const r = isianValues[i];
    if (r[0] !== sem || !String(r[4] || "").trim()) continue;
    const k = kunciLama_(sem, r[1], kon);
    if (!(out[r[1]] || []).some(e => e.jabatanKey === k)) (out[r[1]] = out[r[1]] || []).push({ jabatanKey: k, jabatan: labelPimpinan_(k), catatan: String(r[4]), waktu: iso_(r[5]) });
  }
  return out;
}
/* tempelkan daftar catatan pimpinan ke rekaman; catatanPimpinan (teks gabungan) dipertahankan untuk laporan */
function tempelCatatanPimpinan_(rec, list) {
  rec.catatanPimpinanList = list || [];
  rec.catatanPimpinan = rec.catatanPimpinanList.map(e => e.jabatan + ": " + e.catatan).join("\n\n");
  return rec;
}

/* ---------------- util ---------------- */
function out_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function isAdmin_(key) { const k = PropertiesService.getScriptProperties().getProperty("ADMIN_KEY"); return !!key && key === k; }
/* Login Ketua Program Studi = NIP Ketua Program Studi yang SEDANG menjabat (sheet Pejabat) + PIN program studi (sheet Akun).
 * Bila pergantian Ketua Program Studi dicatat di menu Pejabat, NIP pejabat lama otomatis tidak berlaku. */
function pinOk_(akun, pin) {
  const rows = SpreadsheetApp.getActive().getSheetByName("Akun").getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) if (rows[i][0] === akun) return String(rows[i][2]).trim() === String(pin || "").trim() && String(rows[i][3]).toUpperCase() !== "FALSE";
  return false;
}
/* PIN standar hanya berlaku untuk login pertama dan mengganti PIN; akses data mensyaratkan PIN pribadi */
function pinPribadi_(pin) { return String(pin || "").trim() !== PIN_STANDAR; }
function aktif_(list) {
  const t = Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd");
  const ok = (list || []).filter(e => (!e.mulai || e.mulai <= t) && (!e.sampai || e.sampai >= t));
  return ok.length ? ok[ok.length - 1] : null;
}
function kaprodiAktif_(prodiId, reg) { return aktif_((reg || readPejabat_()).prodi[prodiId]); }
/* Kenali pemilik NIP: pimpinan, Ketua Jurusan, atau Ketua Program Studi yang sedang menjabat */
function siapa_(nip) {
  const n = String(nip || "").replace(/\s+/g, ""); if (!/^\d{18}$/.test(n)) return null;
  const reg = readPejabat_();
  for (const k in reg.pimpinan) { const a = aktif_(reg.pimpinan[k]); if (a && a.nip === n) return { role: "pimpinan", akun: "pimpinan:" + k, jabatanKey: k, jabatan: PIMPINAN[k] || k, nama: a.nama }; }
  for (const j in reg.jurusan) { const a = aktif_(reg.jurusan[j]); if (a && a.nip === n) return { role: "kajur", akun: "jurusan:" + j, jurusan: j, jabatan: "Ketua Jurusan " + j, nama: a.nama }; }
  for (const id in reg.prodi) { const a = aktif_(reg.prodi[id]); if (a && a.nip === n) return { role: "prodi", akun: id, prodiId: id, jabatan: "Ketua Program Studi", nama: a.nama }; }
  return null;
}
/* Pengguna manajemen (pimpinan/Ketua Jurusan) atau kunci admin darurat */
function manajemen_(q) {
  if (isAdmin_(q.key)) return { role: "admin", jabatanKey: "admin", jabatan: "Admin" };
  const w = siapa_(q.nip);
  return w && w.role !== "prodi" && pinPribadi_(q.pin) && pinOk_(w.akun, q.pin) ? w : null;
}
function checkPin_(prodiId, pin, nip) {
  const a = kaprodiAktif_(prodiId);
  return !!a && a.nip === String(nip || "").replace(/\s+/g, "") && pinPribadi_(pin) && pinOk_(prodiId, pin);
}
/* Ganti PIN satu program studi (mis. saat serah terima jabatan): gantiPinProdi("d3-tlm") */
function gantiPinProdi(prodiId) {
  const sh = SpreadsheetApp.getActive().getSheetByName("Akun"), v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (v[i][0] === prodiId) { const p = randomPin_(); sh.getRange(i + 1, 3).setNumberFormat("@").setValue(p); Logger.log(prodiId + " PIN baru: " + p); return; }
  Logger.log("Akun tidak ditemukan: " + prodiId);
}
function log_(aksi, sem, pid, ket) { SpreadsheetApp.getActive().getSheetByName("Log").appendRow([new Date(), aksi, sem || "", pid || "", ket || ""]); }
function findRow_(sh, sem, pid) {
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) if (v[i][0] === sem && v[i][1] === pid) return i + 1;
  return -1;
}
function readRec_(row) {
  const n = Number(row[6]) || 1; let json = "";
  for (let i = 0; i < n; i++) json += row[7 + i] || "";
  let payload = null; try { payload = JSON.parse(json); } catch (e) {}
  return { status: row[2], updatedAt: row[3] instanceof Date ? row[3].toISOString() : row[3], catatanPimpinan: row[4] || "", payload: payload };
}
function valid_(s) { return /^[a-z0-9-]{3,40}$/.test(String(s || "")); }

/* ---------------- GET ---------------- */
function doGet(e) {
  try {
    const p = e.parameter || {};
    if (p.action === "auth") {
      if (p.key) return isAdmin_(p.key) ? out_({ ok: true, role: "pimpinan" }) : out_({ ok: false, error: "Kunci akses salah" });
      const who = siapa_(p.nip);
      if (!who) {
        /* dosen: NIDN + PIN (PIN awal 123456, atau 1234 untuk dosen lama, wajib diganti) */
        const d = dosen_(p.nip);
        if (!d) return out_({ ok: false, error: /^\d{18}$/.test(idDosen_(p.nip)) ? "NIP tidak terdaftar sebagai pejabat yang sedang menjabat" : "NIDN belum terdaftar sebagai dosen. Hubungi Ketua Program Studi atau Pusbangdik." });
        if (!d.aktif) return out_({ ok: false, error: "Akun dosen tidak aktif" });
        if (d.pin !== String(p.pin || "").trim()) return out_({ ok: false, error: "PIN salah" });
        return out_({ ok: true, role: "dosen", akun: "dosen:" + d.nip, nama: d.nama, homebase: d.homebase, jurusan: jurusanHomebase_(d.homebase), jabatan: "Dosen", wajibGantiPin: pinAwalDosen_(d.pin) });
      }
      return pinOk_(who.akun, p.pin) ? out_(Object.assign({ ok: true, wajibGantiPin: String(p.pin).trim() === PIN_STANDAR }, who)) : out_({ ok: false, error: "PIN salah" });
    }
    if (p.action === "pejabat") {
      /* Direktori pejabat (nama, TMT, SK) dapat dibaca publik agar tampil sebelum login; NIP hanya untuk pengguna yang sudah login */
      const data = readPejabat_(), w = siapa_(p.nip);
      const sah = isAdmin_(p.key) || (!!w && pinPribadi_(p.pin) && pinOk_(w.akun, p.pin));
      if (!sah) ["prodi", "jurusan", "pimpinan"].forEach(t => Object.keys(data[t]).forEach(k => data[t][k].forEach(e => { e.nip = ""; })));
      return out_({ ok: true, data: data, denganNip: sah });
    }
    if (p.action === "kontrolList") {
      const m = manajemen_(p);
      let filterProdi = null;
      if (!m) {
        if (p.prodiId && checkPin_(p.prodiId, p.pin, p.nip)) filterProdi = p.prodiId;
        else return out_({ ok: false, error: "Akses ditolak" });
      }
      const filterJurusan = m && m.role === "kajur" ? m.jurusan : null;
      const sh = getKontrolSheet_();
      const v = sh.getDataRange().getValues();
      const data = [];
      for (let i = 1; i < v.length; i++) {
        if (!v[i][0]) continue;
        if (filterProdi && v[i][2] !== filterProdi) continue;
        if (filterJurusan && jurusanProdi_(v[i][2]) !== filterJurusan) continue;
        data.push({ id: v[i][0], semester: v[i][1], prodiId: v[i][2], tipe: v[i][3], pemberi: v[i][4], tanggal: v[i][5] instanceof Date ? v[i][5].toISOString() : v[i][5], catatan: v[i][6], status: v[i][7], tanggalTindakLanjut: v[i][8] instanceof Date ? v[i][8].toISOString() : v[i][8], bukti: v[i][9], keterangan: v[i][10], tanggapanProdi: v[i][11], tanggalTanggapan: v[i][12] instanceof Date ? v[i][12].toISOString() : v[i][12] });
      }
      return out_({ ok: true, data: data });
    }
    if (p.action === "koreksiList") {
      const m = manajemen_(p);
      if (!m || (m.role !== "admin" && m.jabatanKey !== "kapusbangdik")) return out_({ ok: false, error: "Akses Kapusbangdik diperlukan" });
      const sh = getKoreksiSheet_();
      const v = sh.getDataRange().getValues();
      const data = [];
      for (let i = 1; i < v.length; i++) {
        if (!v[i][0]) continue;
        let payload = null; try { payload = JSON.parse(String(v[i][6] || "{}")); } catch (e) {}
        data.push({ semester: v[i][0], prodiId: v[i][1], diajukanOleh: v[i][2], diajukanAt: v[i][3] instanceof Date ? v[i][3].toISOString() : v[i][3], status: v[i][4], catatanKaprodi: v[i][5], payload: payload, keputusanOleh: v[i][7], keputusanAt: v[i][8] instanceof Date ? v[i][8].toISOString() : v[i][8], catatanKapusbangdik: v[i][9] });
      }
      return out_({ ok: true, data: data });
    }
    if (p.action === "pengumuman") {
      /* Ketua Program Studi: pengumuman berlaku yang ditujukan ke prodinya + status baca.
       * Pimpinan dan Ketua Jurusan: semua pengumuman beserta rekap baca (hanya Kapusbangdik yang dapat mengubah). */
      const baca = daftarBaca_(), semua = bacaPengumuman_();
      if (p.prodiId && checkPin_(p.prodiId, p.pin, p.nip)) {
        const data = semua.filter(x => berlaku_(x) && sasaranProdi_(x, p.prodiId)).map(x => {
          const b = (baca[x.id] || []).find(r => r.prodiId === p.prodiId);
          return { id: x.id, dibuat: x.dibuat, oleh: x.oleh, judul: x.judul, isi: x.isi, berlakuSampai: x.berlakuSampai, dibaca: !!b, dibacaAt: b ? b.waktu : "" };
        });
        return out_({ ok: true, role: "prodi", data: data });
      }
      if (p.mode === "dosen") {
        /* Dosen (NIDN + PIN): pengumuman berlaku yang ditujukan ke semua dosen + status baca */
        const d = dosenAuth_(p.nip, p.pin);
        if (!d) return out_({ ok: false, error: "NIDN/PIN dosen tidak valid" });
        const kunci = KUNCI_BACA_DOSEN + d.nip;
        const data = semua.filter(x => berlaku_(x) && sasaranDosen_(x)).map(x => {
          const b = (baca[x.id] || []).find(r => r.prodiId === kunci);
          return { id: x.id, dibuat: x.dibuat, oleh: x.oleh, judul: x.judul, isi: x.isi, berlakuSampai: x.berlakuSampai, dibaca: !!b, dibacaAt: b ? b.waktu : "" };
        });
        return out_({ ok: true, role: "dosen", data: data });
      }
      const m = manajemen_(p);
      if (!m) return out_({ ok: false, error: "Silakan masuk terlebih dahulu" });
      /* rekap baca dosen: nama dan homebase saja (NIDN tidak dikirim); dihitung terhadap dosen aktif */
      const dosenAktif = semua.some(sasaranDosen_) ? bacaDosen_().filter(d => d.aktif) : [];
      const data = semua.map(x => {
        const semuaBaca = baca[x.id] || [], o = Object.assign({}, x, { berlaku: berlaku_(x), baca: semuaBaca.filter(r => r.prodiId.indexOf(KUNCI_BACA_DOSEN) !== 0) });
        if (sasaranDosen_(x)) {
          const waktu = {}; semuaBaca.forEach(r => { if (r.prodiId.indexOf(KUNCI_BACA_DOSEN) === 0) waktu[r.prodiId.slice(KUNCI_BACA_DOSEN.length)] = r.waktu; });
          o.bacaDosen = { total: dosenAktif.length,
            sudah: dosenAktif.filter(d => waktu[d.nip]).map(d => ({ nama: d.nama, homebase: d.homebase, waktu: waktu[d.nip] })),
            belum: dosenAktif.filter(d => !waktu[d.nip]).map(d => ({ nama: d.nama, homebase: d.homebase })) };
        }
        return o;
      });
      return out_({ ok: true, role: m.role, bolehUbah: m.role === "admin" || m.jabatanKey === "kapusbangdik", data: data });
    }
    const gm = getModul_(p); if (gm) return out_(gm);
    /* Aksi di bawah ini membutuhkan semester. Aksi di luar daftar itu dikenali lebih dulu sebagai aksi tidak
     * dikenal, agar klien versi baru yang memanggil aksi yang belum ada di server (Code.gs belum ditempel ulang
     * dan dibuat Versi baru) tidak menerima pesan menyesatkan "Semester tidak valid". */
    if (["publik", "list", "get"].indexOf(p.action) < 0) return out_({ ok: false, error: "Aksi '" + String(p.action || "") + "' tidak dikenal server. Kode Apps Script kemungkinan masih versi lama: tempel ulang Code.gs lalu buat Versi baru pada deployment yang sama." });
    if (!valid_(p.semester)) return out_({ ok: false, error: "Semester tidak valid" });
    const sh = SpreadsheetApp.getActive().getSheetByName("Isian");
    const v = sh.getDataRange().getValues();
    if (p.action === "publik") {
      /* Semester yang sudah diarsipkan: isian final hasil perbaikan yang telah disetujui dapat dilihat publik, sama seperti arsipnya.
       * Hanya isian (payload) yang dikirim; NIP dihapus, catatan pimpinan dan Ketua Jurusan tidak ikut. Semester berjalan tetap wajib login. */
      const data = {};
      if (SEMESTER_TERKUNCI.indexOf(p.semester) < 0) return out_({ ok: true, data: data });
      for (let i = 1; i < v.length; i++) {
        if (v[i][0] !== p.semester || v[i][2] !== "final") continue;
        const r = readRec_(v[i]); if (!r.payload) continue;
        const pl = JSON.parse(JSON.stringify(r.payload).replace(/\b(19|20)\d{16}\b/g, ""));
        if (pl.identitas) { pl.identitas.nipKaprodi = ""; pl.identitas.nipKajur = ""; }
        data[v[i][1]] = { status: "final", updatedAt: r.updatedAt, payload: pl, sumberPublik: true };
      }
      return out_({ ok: true, data: data });
    }
    if (p.action === "list") {
      const m = manajemen_(p);
      if (!m) return out_({ ok: false, error: "Akses pimpinan diperlukan" });
      const ck = catatanKajur_(p.semester), data = {};
      for (let i = 1; i < v.length; i++) if (v[i][0] === p.semester && (m.role !== "kajur" || jurusanProdi_(v[i][1]) === m.jurusan)) { data[v[i][1]] = Object.assign(readRec_(v[i]), ck[v[i][1]] || {}); }
      /* catatan Ketua Jurusan atas program studi yang isiannya hanya ada di arsip (tanpa baris Isian) */
      Object.keys(ck).forEach(id => { if (!data[id] && (m.role !== "kajur" || jurusanProdi_(id) === m.jurusan)) data[id] = Object.assign({ payload: null }, ck[id]); });
      const cp = catatanPimpinan_(p.semester, v);
      Object.keys(cp).forEach(id => { if (!data[id] && (m.role !== "kajur" || jurusanProdi_(id) === m.jurusan)) data[id] = { payload: null }; });
      Object.keys(data).forEach(id => tempelCatatanPimpinan_(data[id], cp[id]));
      return out_({ ok: true, data: data });
    }
    if (p.action === "get") {
      if (!checkPin_(p.prodiId, p.pin, p.nip)) return out_({ ok: false, error: "NIP/PIN tidak valid atau masa jabatan telah berakhir" });
      const data = {};
      const ck = catatanKajur_(p.semester);
      for (let i = 1; i < v.length; i++) if (v[i][0] === p.semester && v[i][1] === p.prodiId) data[p.prodiId] = Object.assign(readRec_(v[i]), ck[p.prodiId] || {});
      if (!data[p.prodiId] && ck[p.prodiId]) data[p.prodiId] = Object.assign({ payload: null }, ck[p.prodiId]);
      const cp = catatanPimpinan_(p.semester, v);
      if (!data[p.prodiId] && cp[p.prodiId]) data[p.prodiId] = { payload: null };
      if (data[p.prodiId]) tempelCatatanPimpinan_(data[p.prodiId], cp[p.prodiId]);
      return out_({ ok: true, data: data });
    }
    return out_({ ok: false, error: "Aksi tidak dikenal" });
  } catch (err) { return out_({ ok: false, error: String(err) }); }
}

/* ---------------- POST ---------------- */
function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents || "{}");
    if (b.action === "gantiPin") {
      const who = siapa_(b.nip);
      if (!who) {
        const d = dosen_(b.nip);
        if (!d || !d.aktif || d.pin !== String(b.pin || "").trim()) return out_({ ok: false, error: "NIDN/PIN lama tidak valid" });
        const pb = String(b.pinBaru || "").trim();
        if (!/^\d{4,6}$/.test(pb)) return out_({ ok: false, error: "PIN baru harus 4 s.d. 6 digit angka" });
        if (pb === PIN_DOSEN || pb === PIN_STANDAR || /^(\d)\1+$/.test(pb) || "0123456789".indexOf(pb) >= 0 || "9876543210".indexOf(pb) >= 0) return out_({ ok: false, error: "PIN baru terlalu mudah ditebak" });
        lembar_("Dosen", KOLOM_DOSEN).getRange(d.baris, 4).setNumberFormat("@").setValue(pb);
        log_("ganti-pin", "", "dosen", "");
        return out_({ ok: true });
      }
      if (!pinOk_(who.akun, b.pin)) return out_({ ok: false, error: "NIP/PIN lama tidak valid" });
      const baru = String(b.pinBaru || "").trim();
      if (!/^\d{6}$/.test(baru)) return out_({ ok: false, error: "PIN baru harus 6 digit angka" });
      if (baru === PIN_STANDAR || /^(\d)\1{5}$/.test(baru) || "0123456789".indexOf(baru) >= 0 || "9876543210".indexOf(baru) >= 0) return out_({ ok: false, error: "PIN baru terlalu mudah ditebak" });
      const sh = SpreadsheetApp.getActive().getSheetByName("Akun"), v = sh.getDataRange().getValues();
      for (let i = 1; i < v.length; i++) if (v[i][0] === who.akun) sh.getRange(i + 1, 3).setNumberFormat("@").setValue(baru);
      log_("ganti-pin", "", who.akun, "");
      return out_({ ok: true });
    }
    if (b.action === "pejabatSave") {
      const m = manajemen_(b);
      if (!m || (m.role !== "admin" && m.jabatanKey !== "kapusbangdik")) return out_({ ok: false, error: "Pencatatan pejabat hanya oleh Kepala Pusat Pengembangan Pendidikan" });
      /* cegah daftar tanpa NIP (mis. dimuat sebelum login) menimpa NIP yang tersimpan */
      let tanpaNip = 0;
      ["pimpinan", "jurusan", "prodi"].forEach(t => Object.keys((b.data || {})[t] || {}).forEach(k => (b.data[t][k] || []).forEach(e => { if (!/^\d{18}$/.test(String(e.nip || "").replace(/\s+/g, ""))) tanpaNip++; })));
      if (tanpaNip) return out_({ ok: false, error: "Ada " + tanpaNip + " data pejabat tanpa NIP 18 digit. Muat ulang halaman Pejabat setelah login, lalu ulangi." });
      writePejabat_(b.data || {});
      lengkapiAkunPimpinan_();
      log_("pejabat-simpan", "", "", "");
      return out_({ ok: true });
    }
    if (b.action === "kontrolTanggapan") {
      if (!checkPin_(b.prodiId, b.pin, b.nip)) return out_({ ok: false, error: "NIP/PIN tidak valid" });
      if (!b.id) return out_({ ok: false, error: "ID tidak valid" });
      const sh = getKontrolSheet_();
      const v = sh.getDataRange().getValues();
      let r = -1;
      for (let i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id) && v[i][2] === b.prodiId) r = i + 1;
      if (r < 0) return out_({ ok: false, error: "Data tidak ditemukan" });
      sh.getRange(r, 12).setValue(String(b.tanggapan || "").slice(0, 5000));
      sh.getRange(r, 13).setValue(new Date().toISOString());
      log_("kontrol-tanggapan", v[r-1][1], b.prodiId, "");
      return out_({ ok: true });
    }
    if (b.action === "syncKontrol") {
      const m = manajemen_(b);
      if (!m || (m.role !== "admin" && m.jabatanKey !== "kapusbangdik")) return out_({ ok: false, error: "Akses Kapusbangdik diperlukan" });
      const ss = SpreadsheetApp.getActive();
      const isian = ss.getSheetByName("Isian");
      const ck = ss.getSheetByName("CatatanKajur");
      const sh = getKontrolSheet_();
      const existing = sh.getDataRange().getValues();
      function ada(sem, pid, tipe, cat) {
        for (let i = 1; i < existing.length; i++) {
          if (existing[i][1] === sem && existing[i][2] === pid && existing[i][3] === tipe && String(existing[i][6]) === String(cat || "")) return true;
        }
        return false;
      }
      let n = 0;
      if (isian) {
        const v = isian.getDataRange().getValues();
        for (let i = 1; i < v.length; i++) {
          const sem = v[i][0], pid = v[i][1], cat = v[i][4];
          if (sem && pid && cat) {
            if (!ada(sem, pid, "pimpinan", cat)) {
              sh.appendRow([Utilities.getUuid(), sem, pid, "pimpinan", "Pimpinan", v[i][5] || new Date().toISOString(), String(cat).slice(0,5000), "belum", "", "", "", "", ""]);
              n++;
            }
          }
        }
      }
      if (ck) {
        const v = ck.getDataRange().getValues();
        for (let i = 1; i < v.length; i++) {
          const sem = v[i][0], pid = v[i][1], nama = v[i][2], cat = v[i][3], waktu = v[i][4];
          if (sem && pid && cat) {
            if (!ada(sem, pid, "kajur", cat)) {
              sh.appendRow([Utilities.getUuid(), sem, pid, "kajur", nama || "Ketua Jurusan", waktu || new Date().toISOString(), String(cat).slice(0,5000), "belum", "", "", "", "", ""]);
              n++;
            }
          }
        }
      }
      log_("sync-kontrol", "", "", n + " catatan");
      return out_({ ok: true, n: n });
    }
    if (b.action === "kontrolHapus") {
      const m = manajemen_(b);
      if (!m || (m.role !== "admin" && m.jabatanKey !== "kapusbangdik")) return out_({ ok: false, error: "Akses Kapusbangdik diperlukan" });
      const sh = getKontrolSheet_();
      const v = sh.getDataRange().getValues();
      if (b.hapusSemua) {
        if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
        log_("kontrol-hapus-semua", "", "", "");
        return out_({ ok: true });
      }
      let r = -1;
      for (let i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id)) r = i + 1;
      if (r < 0) return out_({ ok: false, error: "Data tidak ditemukan" });
      sh.deleteRow(r);
      log_("kontrol-hapus", v[r-1][1], v[r-1][2], "");
      return out_({ ok: true });
    }
    if (b.action === "pengumumanSimpan") {
      const m = kapusbangdik_(b);
      if (!m) return out_({ ok: false, error: "Akses Kapusbangdik diperlukan" });
      const d = b.data || {}, judul = String(d.judul || "").trim(), isi = String(d.isi || "").trim();
      if (judul.length < 3 || judul.length > 200) return out_({ ok: false, error: "Judul pengumuman 3 s.d. 200 karakter" });
      if (isi.length < 3 || isi.length > 8000) return out_({ ok: false, error: "Isi pengumuman 3 s.d. 8000 karakter" });
      /* d.sasaran: "semua" atau daftar prodiId (Ketua Program Studi; boleh kosong bila d.dosen); d.dosen: true = semua dosen */
      const keDosen = d.dosen === true || d.dosen === "true";
      let sasaran = "semua";
      if (d.sasaran !== "semua") {
        const ids = PRODI.map(x => x[0]), pilih = (Array.isArray(d.sasaran) ? d.sasaran : String(d.sasaran || "").split(",")).map(x => String(x).trim()).filter(x => ids.indexOf(x) >= 0);
        if (!pilih.length && !keDosen) return out_({ ok: false, error: "Pilih minimal satu sasaran pembaca: semua dosen atau Ketua Program Studi" });
        sasaran = pilih.join(",");
      }
      if (keDosen) sasaran = sasaran ? "dosen|" + sasaran : "dosen";
      const sampai = /^\d{4}-\d{2}-\d{2}$/.test(String(d.berlakuSampai || "")) ? String(d.berlakuSampai) : "";
      const sh = getPengumumanSheet_(), now = new Date().toISOString(), lama = d.id ? bacaPengumuman_().find(x => x.id === String(d.id)) : null;
      if (d.id && !lama) return out_({ ok: false, error: "Pengumuman tidak ditemukan" });
      if (lama) {
        sh.getRange(lama.baris, 4, 1, 4).setValues([[judul, isi, sasaran, sampai]]); sh.getRange(lama.baris, 7).setNumberFormat("@").setValue(sampai);
        sh.getRange(lama.baris, 9).setValue(now);
        log_("pengumuman-ubah", "", "", lama.id);
        return out_({ ok: true, id: lama.id });
      }
      const id = "P" + Utilities.formatDate(new Date(), "Asia/Makassar", "yyMMddHHmmss") + Math.floor(Math.random() * 90 + 10);
      sh.appendRow([id, now, m.nama || m.jabatan || "Kapusbangdik", judul, isi, sasaran, sampai, true, ""]);
      sh.getRange(sh.getLastRow(), 7).setNumberFormat("@").setValue(sampai);
      log_("pengumuman-buat", "", "", id);
      return out_({ ok: true, id: id });
    }
    if (b.action === "pengumumanStatus") {
      if (!kapusbangdik_(b)) return out_({ ok: false, error: "Akses Kapusbangdik diperlukan" });
      const x = bacaPengumuman_().find(r => r.id === String(b.id || ""));
      if (!x) return out_({ ok: false, error: "Pengumuman tidak ditemukan" });
      getPengumumanSheet_().getRange(x.baris, 8).setValue(!!b.aktif);
      log_(b.aktif ? "pengumuman-aktif" : "pengumuman-nonaktif", "", "", x.id);
      return out_({ ok: true });
    }
    if (b.action === "pengumumanBaca" && b.mode === "dosen") {
      const dsn = dosenAuth_(b.nip, b.pin);
      if (!dsn) return out_({ ok: false, error: "NIDN/PIN dosen tidak valid" });
      const x = bacaPengumuman_().find(r => r.id === String(b.id || ""));
      if (!x || !berlaku_(x) || !sasaranDosen_(x)) return out_({ ok: false, error: "Pengumuman tidak ditemukan atau sudah tidak berlaku" });
      const kunci = KUNCI_BACA_DOSEN + dsn.nip, sudah = (daftarBaca_()[x.id] || []).find(r => r.prodiId === kunci);
      if (sudah) return out_({ ok: true, waktu: sudah.waktu });
      const now = new Date().toISOString();
      getBacaSheet_().appendRow([x.id, kunci, dsn.nama, now]);
      log_("pengumuman-baca-dosen", "", "", x.id);
      return out_({ ok: true, waktu: now });
    }
    if (b.action === "pengumumanBaca") {
      if (!valid_(b.prodiId) || !checkPin_(b.prodiId, b.pin, b.nip)) return out_({ ok: false, error: "NIP/PIN tidak valid atau masa jabatan telah berakhir" });
      const x = bacaPengumuman_().find(r => r.id === String(b.id || ""));
      if (!x || !berlaku_(x) || !sasaranProdi_(x, b.prodiId)) return out_({ ok: false, error: "Pengumuman tidak ditemukan atau sudah tidak berlaku" });
      const sudah = (daftarBaca_()[x.id] || []).find(r => r.prodiId === b.prodiId);
      if (sudah) return out_({ ok: true, waktu: sudah.waktu });
      const k = kaprodiAktif_(b.prodiId), now = new Date().toISOString();
      getBacaSheet_().appendRow([x.id, b.prodiId, k ? k.nama : "", now]);
      log_("pengumuman-baca", "", b.prodiId, x.id);
      return out_({ ok: true, waktu: now });
    }
    const pm = postModul_(b); if (pm) return out_(pm);
    if (!valid_(b.semester) || !valid_(b.prodiId)) return out_({ ok: false, error: "Parameter tidak valid" });
    const sh = SpreadsheetApp.getActive().getSheetByName("Isian");
    if (b.action === "save") {
      if (!checkPin_(b.prodiId, b.pin, b.nip)) return out_({ ok: false, error: "NIP/PIN tidak valid atau masa jabatan telah berakhir" });
      if (SEMESTER_TERKUNCI.indexOf(b.semester) >= 0) return out_({ ok: false, error: "Semester sudah ditutup; isian tidak dapat diubah" });
      const pr = periodeSemester_(b.semester), hari = Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd");
      if (pr && (hari < pr.mulai || hari > pr.batas)) return out_({ ok: false, error: "Di luar periode pengisian (" + pr.mulai + " s.d. " + pr.batas + "); isian tidak dapat disimpan" });
      if (["draf", "final"].indexOf(b.status) < 0) return out_({ ok: false, error: "Status tidak valid" });
      const json = JSON.stringify(b.payload || {});
      const parts = []; for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
      let r = findRow_(sh, b.semester, b.prodiId);
      if (r > 0 && b.status === "draf" && sh.getRange(r, 3).getValue() === "final") return out_({ ok: false, error: "Isian sudah dikirim final dan tidak dapat diturunkan menjadi draf. Gunakan Kirim ulang versi final untuk memperbarui isian." });
      const now = new Date().toISOString();
      if (r < 0) { sh.appendRow([b.semester, b.prodiId]); r = sh.getLastRow(); }
      const keepCat = sh.getRange(r, 5, 1, 2).getValues()[0];
      const width = Math.max(sh.getLastColumn(), 7 + parts.length);
      if (width > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
      const row = [b.semester, b.prodiId, b.status, now, keepCat[0], keepCat[1], parts.length].concat(parts);
      while (row.length < width) row.push("");
      sh.getRange(r, 1, 1, width).setValues([row]);
      log_("simpan-" + b.status, b.semester, b.prodiId, json.length + " karakter");
      return out_({ ok: true, updatedAt: now });
    }
    if (b.action === "review") {
      const m = manajemen_(b);
      if (!m) return out_({ ok: false, error: "Akses pimpinan diperlukan" });
      if (m.role === "kajur") {
        if (jurusanProdi_(b.prodiId) !== m.jurusan) return out_({ ok: false, error: "Program studi di luar jurusan Anda" });
        const ck = SpreadsheetApp.getActive().getSheetByName("CatatanKajur"), cv = ck.getDataRange().getValues();
        let rr = -1; for (let i = 1; i < cv.length; i++) if (cv[i][0] === b.semester && cv[i][1] === b.prodiId) rr = i + 1;
        const row = [b.semester, b.prodiId, m.jabatan || ("Ketua Jurusan " + m.jurusan), String(b.catatan || "").slice(0, 5000), new Date().toISOString()];
        if (rr < 0) ck.appendRow(row); else ck.getRange(rr, 1, 1, 5).setValues([row]);
        upsertKontrol_(b.semester, b.prodiId, "kajur", m.jabatan, b.catatan);
        log_("catatan-kajur", b.semester, b.prodiId, m.nama);
        return out_({ ok: true });
      }
      const kunci = m.jabatanKey || "admin", label = m.jabatan || labelPimpinan_(kunci);
      const teks = String(b.catatan || "").slice(0, 5000), waktu = new Date().toISOString();
      const cps = getCatatanPimpinanSheet_();
      let cv = cps.getDataRange().getValues();
      const barisCp = k => { for (let i = 1; i < cv.length; i++) if (cv[i][0] === b.semester && cv[i][1] === b.prodiId && cv[i][2] === k) return i + 1; return -1; };
      /* catatan lama (Isian kolom E): pindahkan ke sheet CatatanPimpinan atas nama pemiliknya, lalu kosongkan */
      const r = findRow_(sh, b.semester, b.prodiId);
      if (r > 0) {
        const lama = sh.getRange(r, 5, 1, 2).getValues()[0];
        if (String(lama[0] || "").trim()) {
          const kl = kunciLama_(b.semester, b.prodiId, nilaiKontrol_());
          if (kl !== kunci && barisCp(kl) < 0) { cps.appendRow([b.semester, b.prodiId, kl, labelPimpinan_(kl), String(lama[0]), iso_(lama[1])]); cv = cps.getDataRange().getValues(); }
          sh.getRange(r, 5, 1, 2).setValues([["", ""]]);
        }
      }
      const rc = barisCp(kunci), row = [b.semester, b.prodiId, kunci, label, teks, waktu];
      if (rc < 0) cps.appendRow(row); else cps.getRange(rc, 1, 1, 6).setValues([row]);
      if (teks.trim()) upsertKontrol_(b.semester, b.prodiId, "pimpinan", label, teks);
      log_("catatan-pimpinan", b.semester, b.prodiId, label);
      return out_({ ok: true, jabatanKey: kunci, jabatan: label, waktu: waktu });
    }
    if (b.action === "koreksiAjukan") {
      if (!checkPin_(b.prodiId, b.pin, b.nip)) return out_({ ok: false, error: "NIP/PIN tidak valid atau masa jabatan telah berakhir" });
      if (!valid_(b.semester) || !valid_(b.prodiId)) return out_({ ok: false, error: "Parameter tidak valid" });
      const sh = getKoreksiSheet_();
      const v = sh.getDataRange().getValues();
      let r = -1;
      for (let i = 1; i < v.length; i++) if (v[i][0] === b.semester && v[i][1] === b.prodiId && v[i][4] === "menunggu") r = i + 1;
      const who = siapa_(b.nip);
      const row = [b.semester, b.prodiId, (who ? who.nama : b.nip), new Date().toISOString(), "menunggu", String(b.catatan || "").slice(0, 5000), JSON.stringify(b.payload || {}), "", "", ""];
      if (r < 0) sh.appendRow(row); else sh.getRange(r, 1, 1, 10).setValues([row]);
      log_("koreksi-ajukan", b.semester, b.prodiId, "");
      return out_({ ok: true });
    }
    if (b.action === "kontrolUpdate") {
      const m = manajemen_(b);
      if (!m || (m.role !== "admin" && m.jabatanKey !== "kapusbangdik")) return out_({ ok: false, error: "Akses Kapusbangdik diperlukan" });
      const sh = getKontrolSheet_();
      const v = sh.getDataRange().getValues();
      let r = -1;
      for (let i = 1; i < v.length; i++) if (String(v[i][0]) === String(b.id)) r = i + 1;
      if (r < 0) return out_({ ok: false, error: "Data tidak ditemukan" });
      const status = b.status === "selesai" ? "selesai" : "belum";
      sh.getRange(r, 8).setValue(status);
      sh.getRange(r, 9).setValue(status === "selesai" ? new Date().toISOString() : "");
      sh.getRange(r, 10).setValue(String(b.bukti || "").slice(0, 2000));
      sh.getRange(r, 11).setValue(String(b.keterangan || "").slice(0, 5000));
      log_("kontrol-update", v[r-1][1], v[r-1][2], status);
      return out_({ ok: true });
    }
    if (b.action === "koreksiPutuskan") {
      const m = manajemen_(b);
      if (!m || (m.role !== "admin" && m.jabatanKey !== "kapusbangdik")) return out_({ ok: false, error: "Akses Kapusbangdik diperlukan" });
      if (!valid_(b.semester) || !valid_(b.prodiId)) return out_({ ok: false, error: "Parameter tidak valid" });
      const sh = getKoreksiSheet_();
      const v = sh.getDataRange().getValues();
      let r = -1;
      for (let i = 1; i < v.length; i++) if (v[i][0] === b.semester && v[i][1] === b.prodiId && v[i][4] === "menunggu") r = i + 1;
      if (r < 0) return out_({ ok: false, error: "Usulan tidak ditemukan" });
      const keputusan = b.keputusan === "setuju" ? "disetujui" : "ditolak";
      sh.getRange(r, 5).setValue(keputusan);
      sh.getRange(r, 8).setValue(m.nama);
      sh.getRange(r, 9).setValue(new Date().toISOString());
      sh.getRange(r, 10).setValue(String(b.catatan || "").slice(0, 5000));
      if (keputusan === "disetujui") {
        let payload = null; try { payload = JSON.parse(String(v[r - 1][6] || "{}")); } catch (e) {}
        const isian = SpreadsheetApp.getActive().getSheetByName("Isian");
        const json = JSON.stringify(payload || {});
        const parts = []; for (let i = 0; i < json.length; i += CHUNK) parts.push(json.slice(i, i + CHUNK));
        let rr = findRow_(isian, b.semester, b.prodiId);
        const now = new Date().toISOString();
        if (rr < 0) { isian.appendRow([b.semester, b.prodiId]); rr = isian.getLastRow(); }
        const keepCat = isian.getRange(rr, 5, 1, 2).getValues()[0];
        const width = Math.max(isian.getLastColumn(), 7 + parts.length);
        if (width > isian.getMaxColumns()) isian.insertColumnsAfter(isian.getMaxColumns(), width - isian.getMaxColumns());
        const row = [b.semester, b.prodiId, "final", now, keepCat[0], keepCat[1], parts.length].concat(parts);
        while (row.length < width) row.push("");
        isian.getRange(rr, 1, 1, width).setValues([row]);
        log_("koreksi-disetujui", b.semester, b.prodiId, "");
      } else {
        log_("koreksi-ditolak", b.semester, b.prodiId, "");
      }
      return out_({ ok: true });
    }
    return out_({ ok: false, error: "Aksi tidak dikenal" });
  } catch (err) { return out_({ ok: false, error: String(err) }); }
  finally { lock.releaseLock(); }
}

/* ---------------- pejabat (Ketua Program Studi & Ketua Jurusan) ---------------- */
function readPejabat_() {
  const sh = SpreadsheetApp.getActive().getSheetByName("Pejabat");
  const out = { prodi: {}, jurusan: {}, pimpinan: {} };
  if (!sh) return out;
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    const t = v[i][0] === "jurusan" ? "jurusan" : v[i][0] === "pimpinan" ? "pimpinan" : "prodi", k = String(v[i][1]);
    if (!k) continue;
    const d = x => x instanceof Date ? Utilities.formatDate(x, "Asia/Makassar", "yyyy-MM-dd") : String(x || "");
    (out[t][k] = out[t][k] || []).push({ nama: String(v[i][2]), nip: String(v[i][3]).replace(/\s+/g, ""), mulai: d(v[i][4]), sampai: d(v[i][5]), sk: String(v[i][6] || ""), skUrl: String(v[i][7] || ""), sumber: String(v[i][8] || ""), dicatat: d(v[i][9]) });
  }
  return out;
}
function writePejabat_(data) {
  const sh = SpreadsheetApp.getActive().getSheetByName("Pejabat");
  const rows = [];
  ["pimpinan", "jurusan", "prodi"].forEach(t => Object.keys(data[t] || {}).forEach(k => (data[t][k] || []).forEach(e => rows.push([t, k, e.nama || "", String(e.nip || ""), e.mulai || "", e.sampai || "", e.sk || "", e.skUrl || "", e.sumber || "", e.dicatat || ""]))));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 10).clearContent();
  if (rows.length) { const r = sh.getRange(2, 1, rows.length, 10); r.setNumberFormat("@"); r.setValues(rows); }
}

function catatanKajur_(sem) {
  const sh = SpreadsheetApp.getActive().getSheetByName("CatatanKajur"), out = {};
  if (!sh) return out;
  sh.getDataRange().getValues().slice(1).forEach(r => { if (r[0] === sem) out[r[1]] = { catatanKajur: String(r[3] || ""), catatanKajurOleh: String(r[2] || ""), catatanKajurWaktu: r[4] instanceof Date ? r[4].toISOString() : String(r[4] || "") }; });
  return out;
}
