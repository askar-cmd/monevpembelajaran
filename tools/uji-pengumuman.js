#!/usr/bin/env node
/* Uji logika Pengumuman (sasaran Ketua Program Studi dan semua dosen) di apps-script/Code.gs tanpa server
 * (layanan Google ditiru). Jalankan dari akar repositori: node tools/uji-pengumuman.js */
const vm = require("vm"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "../apps-script/Code.gs"), "utf8");

function lembarTiruan() {
  const rows = [];
  return {
    rows,
    getLastRow: () => rows.length,
    appendRow: r => rows.push(r.slice()),
    setFrozenRows() {},
    getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
    getRange: (r, c, nr, nc) => ({
      setValues(v) { for (let i = 0; i < v.length; i++) for (let j = 0; j < v[i].length; j++) rows[r - 1 + i][c - 1 + j] = v[i][j]; return this; },
      setValue(v) { rows[r - 1][c - 1] = v; return this; }, setNumberFormat() { return this; }
    })
  };
}
const sheets = {};
const ctx = {
  console, Logger: { log() {} },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: "json" }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
  SpreadsheetApp: { getActive: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = lembarTiruan()) }) },
  Utilities: { formatDate: (d, tz, f) => f === "yyyy-MM-dd" ? "2026-12-23" : "261223100000" }
};
vm.createContext(ctx); vm.runInContext(src, ctx);
/* peran tiruan: "kapus" = Kapusbangdik, "wadir" = pimpinan lain, "kaprodi" = Ketua Program Studi d3-tlm,
 * dosen 0011223344 (aktif), 0099887766 (aktif), 0055555555 (nonaktif) */
vm.runInContext(`
  manajemen_ = q => q.nip === "kapus" ? { role: "pimpinan", jabatanKey: "kapusbangdik", jabatan: "Kepala Pusat Pengembangan Pendidikan", nama: "Kapus" }
    : q.nip === "wadir" ? { role: "pimpinan", jabatanKey: "wadir1", jabatan: "Wakil Direktur I" } : null;
  checkPin_ = (pid, pin, nip) => pid === "d3-tlm" && nip === "kaprodi";
  kaprodiAktif_ = pid => ({ nama: "Kaprodi TLM", nip: "kaprodi" });
  bacaDosen_ = () => [{ nip: "0011223344", nama: "Dosen Satu", homebase: "d3-tlm", pin: "4321", aktif: true },
    { nip: "0099887766", nama: "Dosen Dua", homebase: "Keperawatan", pin: "8765", aktif: true },
    { nip: "0055555555", nama: "Dosen Nonaktif", homebase: "Gizi", pin: "1111", aktif: false }];
  log_ = () => {};`, ctx);

let gagal = 0; const cek = (ok, m) => { console.log((ok ? "OK   " : "GAGAL") + " " + m); if (!ok) gagal++; };
const KAPUS = { nip: "kapus", pin: "x" }, KAPRODI = { nip: "kaprodi", pin: "x", prodiId: "d3-tlm" };
const D1 = { nip: "0011223344", pin: "4321", mode: "dosen" }, D2 = { nip: "0099887766", pin: "8765", mode: "dosen" };
const get = (q, c) => ctx.doGet({ parameter: Object.assign({ action: "pengumuman" }, q, c) });
const post = (b, c) => ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({}, b, c)) } });
const simpan = (data, c) => post({ action: "pengumumanSimpan", data }, c || KAPUS);

/* pengumuman lama (format sebelum ada pilihan dosen) tetap terbaca */
let r = simpan({ judul: "Lama semua prodi", isi: "Isi lama", sasaran: "semua" });
cek(r.ok, "Pengumuman format lama (tanpa pilihan dosen) tetap tersimpan");
const idLama = r.id;
cek(sheets.Pengumuman.rows[1][5] === "semua", "Sasaran format lama tetap 'semua'");

r = simpan({ judul: "Untuk semua dosen", isi: "Isi dosen", sasaran: [], dosen: true });
cek(r.ok && sheets.Pengumuman.rows[2][5] === "dosen", "Sasaran hanya semua dosen tersimpan sebagai 'dosen'");
const idDosen = r.id;
r = simpan({ judul: "Dosen dan Kaprodi TLM", isi: "Isi gabungan", sasaran: ["d3-tlm"], dosen: true });
cek(r.ok && sheets.Pengumuman.rows[3][5] === "dosen|d3-tlm", "Sasaran dosen + Ketua Program Studi tertentu tersimpan");
const idGab = r.id;
cek(!simpan({ judul: "Tanpa sasaran", isi: "Isi", sasaran: [], dosen: false }).ok, "Tanpa sasaran pembaca ditolak");
cek(!simpan({ judul: "Oleh dosen", isi: "Isi", sasaran: "semua", dosen: true }, D1).ok, "Dosen tidak dapat membuat pengumuman");

/* Ketua Program Studi */
r = get({}, KAPRODI);
let ids = r.data.map(x => x.id);
cek(r.ok && r.role === "prodi" && ids.indexOf(idLama) >= 0 && ids.indexOf(idGab) >= 0 && ids.indexOf(idDosen) < 0,
  "Ketua Program Studi melihat pengumuman prodi dan gabungan, tidak melihat yang khusus dosen");

/* dosen */
cek(!get({}, { nip: "0011223344", pin: "salah", mode: "dosen" }).ok, "PIN dosen salah ditolak");
cek(!get({}, { nip: "0055555555", pin: "1111", mode: "dosen" }).ok, "Dosen nonaktif ditolak");
r = get({}, D1); ids = r.data.map(x => x.id);
cek(r.ok && r.role === "dosen" && ids.length === 2 && ids.indexOf(idDosen) >= 0 && ids.indexOf(idGab) >= 0 && ids.indexOf(idLama) < 0,
  "Dosen melihat pengumuman untuk dosen saja (2), tidak melihat yang khusus Ketua Program Studi");
cek(r.data.every(x => !x.dibaca), "Awalnya semua belum dibaca");
cek(!post({ action: "pengumumanBaca", id: idLama }, D1).ok, "Dosen tidak dapat mengonfirmasi pengumuman khusus Ketua Program Studi");
r = post({ action: "pengumumanBaca", id: idDosen }, D1);
cek(r.ok && r.waktu, "Dosen mengonfirmasi baca");
const baris = sheets.PengumumanBaca.rows.length;
cek(post({ action: "pengumumanBaca", id: idDosen }, D1).ok && sheets.PengumumanBaca.rows.length === baris, "Konfirmasi ganda tidak menambah baris");
r = get({}, D1);
cek(r.data.find(x => x.id === idDosen).dibaca && !r.data.find(x => x.id === idGab).dibaca, "Status baca dosen tercatat per pengumuman");
cek(!get({}, D2).data.find(x => x.id === idDosen).dibaca, "Status baca dosen lain tidak terpengaruh");
cek(post({ action: "pengumumanBaca", id: idGab }, KAPRODI).ok, "Ketua Program Studi mengonfirmasi pengumuman gabungan");

/* rekap untuk pimpinan */
r = get({}, { nip: "wadir", pin: "x" });
const rd = r.data.find(x => x.id === idDosen), rg = r.data.find(x => x.id === idGab), rl = r.data.find(x => x.id === idLama);
cek(r.ok && !r.bolehUbah, "Pimpinan lain melihat rekap tanpa hak ubah");
cek(rd.bacaDosen && rd.bacaDosen.total === 2 && rd.bacaDosen.sudah.length === 1 && rd.bacaDosen.sudah[0].nama === "Dosen Satu" && rd.bacaDosen.belum.length === 1,
  "Rekap dosen: 1 dari 2 dosen aktif (dosen nonaktif tidak dihitung)");
cek(rg.bacaDosen.sudah.length === 0 && rg.baca.length === 1 && rg.baca[0].prodiId === "d3-tlm", "Rekap gabungan: baca Kaprodi terpisah dari baca dosen");
cek(!rl.bacaDosen, "Pengumuman lama tanpa rekap dosen");
cek(rd.baca.length === 0, "Konfirmasi dosen tidak bercampur dengan rekap program studi");
cek(JSON.stringify(r).indexOf("0011223344") < 0 && JSON.stringify(r).indexOf("0099887766") < 0, "NIDN tidak pernah dikirim ke klien");

/* ubah pengumuman: dosen dimatikan */
r = simpan({ id: idGab, judul: "Dosen dan Kaprodi TLM", isi: "Isi gabungan", sasaran: ["d3-tlm"], dosen: false });
cek(r.ok && sheets.Pengumuman.rows[3][5] === "d3-tlm", "Mengubah sasaran: dosen dimatikan");
cek(!get({}, D1).data.some(x => x.id === idGab), "Setelah diubah, dosen tidak lagi melihat pengumuman itu");

console.log(gagal ? `\n${gagal} uji GAGAL` : "\nSemua uji lolos");
process.exit(gagal ? 1 : 0);
