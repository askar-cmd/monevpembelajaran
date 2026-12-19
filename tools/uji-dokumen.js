#!/usr/bin/env node
/* Uji logika Pedoman dan Formulir di apps-script/Code.gs tanpa server (layanan Google ditiru).
 * Jalankan dari akar repositori: node tools/uji-dokumen.js */
const vm = require("vm"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(process.argv[2] || path.join(__dirname, "../apps-script/Code.gs"), "utf8");

/* lembar tiruan: array baris, baris 1 = judul kolom */
function lembarTiruan() {
  const rows = [];
  return {
    rows,
    getLastRow: () => rows.length,
    appendRow: r => rows.push(r.slice()),
    setFrozenRows() {},
    getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
    getRange: (r, c, nr, nc) => ({
      setValues: v => { for (let i = 0; i < v.length; i++) for (let j = 0; j < v[i].length; j++) rows[r - 1 + i][c - 1 + j] = v[i][j]; },
      setValue: v => { rows[r - 1][c - 1] = v; }, setNumberFormat() { return this; }
    }),
    deleteRow: r => rows.splice(r - 1, 1),
    deleteRows: (r, n) => rows.splice(r - 1, n)
  };
}
const sheets = {}, berkas = {}, sampah = [];
let nomor = 0;
const folder = { createFile: blob => { const id = "F" + (++nomor); berkas[id] = blob; return { getId: () => id }; } };
const ctx = {
  console, Logger: { log() {} }, LockService: {}, ContentService: {},
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) },
  SpreadsheetApp: { getActive: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = lembarTiruan()) }) },
  DriveApp: { getFileById: id => ({ setTrashed: () => sampah.push(id), getBlob: () => ({ getContentType: () => berkas[id].mime, getBytes: () => berkas[id].bytes }) }) },
  Utilities: { formatDate: () => "261220010203", base64Decode: s => Buffer.from(s, "base64"), base64Encode: b => Buffer.from(b).toString("base64"),
    newBlob: (bytes, mime, nama) => ({ bytes, mime, nama }) }
};
vm.createContext(ctx); vm.runInContext(src, ctx);
/* peran tiruan: "kapus" = Kapusbangdik, "wadir" = pimpinan lain, "kaprodi" = Ketua Program Studi d3-tlm, "dosen" = dosen terdaftar */
vm.runInContext(`
  manajemen_ = q => q.nip === "kapus" ? { role: "pimpinan", jabatanKey: "kapusbangdik", jabatan: "Kepala Pusat Pengembangan Pendidikan" }
    : q.nip === "wadir" ? { role: "pimpinan", jabatanKey: "wadir1", jabatan: "Wakil Direktur I" } : null;
  checkPin_ = (pid, pin, nip) => pid === "d3-tlm" && nip === "kaprodi";
  dosenAuth_ = (nip, pin) => nip === "dosen" && pin === "4321" ? { nip: "dosen", nama: "Dosen" } : null;
  folderRps_ = () => ({}); subfolder_ = () => __folder; log_ = () => {};`, Object.assign(ctx, { __folder: folder }));

let gagal = 0; const cek = (ok, m) => { console.log((ok ? "OK   " : "GAGAL") + " " + m); if (!ok) gagal++; };
const KAPUS = { nip: "kapus", pin: "x" }, DOSEN = { nip: "dosen", pin: "4321", mode: "dosen" };
const get = (q, cred) => ctx.getModul_(Object.assign({}, q, cred));
const post = (b, cred) => ctx.postModul_(Object.assign({}, b, cred));
const pdf = { nama: "Pedoman Pendidikan 2026.pdf", mime: "application/pdf", base64: Buffer.from("%PDF-1.4 isi").toString("base64") };

cek(!get({ action: "dokumenList" }, {}).ok, "Tanpa masuk: daftar ditolak");
cek(!get({ action: "dokumenList" }, { nip: "dosen", pin: "salah", mode: "dosen" }).ok, "PIN dosen salah: daftar ditolak");
let r = get({ action: "dokumenList" }, DOSEN);
cek(r.ok && r.data.length === 0 && r.kelola === false, "Dosen: daftar kosong, tidak boleh mengelola");

r = post({ action: "dokumenSimpan", kategori: "Pedoman", judul: "Pedoman Penyelenggaraan Pendidikan", file: pdf }, DOSEN);
cek(!r.ok && /hanya oleh Kapusbangdik/.test(r.error), "Dosen tidak dapat menambah dokumen (ditolak server)");
r = post({ action: "dokumenSimpan", kategori: "Pedoman", judul: "Pedoman Penyelenggaraan Pendidikan", file: pdf }, { nip: "wadir", pin: "x" });
cek(!r.ok, "Pimpinan selain Kapusbangdik tidak dapat menambah dokumen");
r = post({ action: "dokumenSimpan", kategori: "Pedoman", judul: "Pedoman Penyelenggaraan Pendidikan", keterangan: "Edisi 2026", file: pdf }, KAPUS);
cek(r.ok && r.data.adaBerkas && r.data.fileId === undefined && r.data.fileNama === "Pedoman Pendidikan 2026.pdf", "Kapusbangdik menambah pedoman (berkas PDF), fileId tidak dikirim ke klien");
const idPedoman = r.data.id;
r = post({ action: "dokumenSimpan", kategori: "Formulir", judul: "Form RPS", file: { nama: "Form RPS.docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", base64: "UEsDBA==" } }, KAPUS);
cek(r.ok, "Kapusbangdik menambah Form RPS (DOCX)");
const idRps = r.data.id;
r = post({ action: "dokumenSimpan", kategori: "Formulir", judul: "Form Kontrak Kuliah", tautan: "https://drive.google.com/file/d/contoh/view" }, KAPUS);
cek(r.ok && !r.data.adaBerkas && r.data.tautan, "Kapusbangdik menambah Form Kontrak Kuliah berupa tautan");
const idKontrak = r.data.id;
cek(!post({ action: "dokumenSimpan", kategori: "Formulir", judul: "Tanpa berkas" }, KAPUS).ok, "Dokumen tanpa berkas dan tautan ditolak");
cek(!post({ action: "dokumenSimpan", kategori: "Formulir", judul: "Tautan buruk", tautan: "javascript:alert(1)" }, KAPUS).ok, "Tautan bukan https ditolak");
cek(!post({ action: "dokumenSimpan", kategori: "Formulir", judul: "Berkas exe", file: { nama: "a.exe", mime: "application/x-msdownload", base64: "TVo=" } }, KAPUS).ok, "Jenis berkas di luar PDF/Office ditolak");
cek(!post({ action: "dokumenSimpan", kategori: "Rahasia", judul: "Kategori asing", tautan: "https://contoh.id/x" }, KAPUS).ok, "Kategori di luar daftar ditolak");
const besar = Buffer.alloc(10 * 1024 * 1024 + 1).toString("base64");
cek(!post({ action: "dokumenSimpan", kategori: "Pedoman", judul: "Terlalu besar", file: { nama: "b.pdf", mime: "application/pdf", base64: besar } }, KAPUS).ok, "Berkas lebih dari 10 MB ditolak");

r = post({ action: "dokumenSimpan", kategori: "Standar Operasional Prosedur (SOP)", judul: "SOP Penyusunan RPS", tautan: "https://contoh.id/sop" }, KAPUS);
cek(r.ok && r.data.kategori === "Standar Operasional Prosedur (SOP)", "Kapusbangdik menambah SOP");
const idSop = r.data.id;
r = post({ action: "dokumenSimpan", kategori: "SK Direktur", judul: "SK Direktur tentang Kalender Akademik", tautan: "https://contoh.id/sk" }, KAPUS);
cek(r.ok && r.data.kategori === "SK Direktur", "Kapusbangdik menambah SK Direktur");
const idSk = r.data.id;
r = get({ action: "dokumenList" }, DOSEN);
cek(r.ok && r.data.map(x => x.kategori).join("|") === "Pedoman|SK Direktur|Standar Operasional Prosedur (SOP)|Formulir|Formulir", "Urutan kategori: Pedoman, SK Direktur, SOP, Formulir");
cek(r.kategori.join("|") === "Pedoman|SK Direktur|Standar Operasional Prosedur (SOP)|Formulir|Lainnya", "Server mengirim 5 pilihan kategori");
cek(post({ action: "dokumenHapus", id: idSop }, KAPUS).ok && post({ action: "dokumenHapus", id: idSk }, KAPUS).ok, "SOP dan SK uji dihapus kembali");
r = get({ action: "dokumenList" }, DOSEN);
cek(r.ok && r.data.map(x => x.judul).join("|") === "Pedoman Penyelenggaraan Pendidikan|Form RPS|Form Kontrak Kuliah", "Dosen melihat 3 dokumen, urut Pedoman lalu Formulir");
r = get({ action: "dokumenList" }, { nip: "kaprodi", pin: "x", prodiId: "d3-tlm" });
cek(r.ok && r.data.length === 3, "Ketua Program Studi melihat daftar");
r = get({ action: "dokumenBerkas", id: idPedoman }, DOSEN);
cek(r.ok && Buffer.from(r.base64, "base64").toString() === "%PDF-1.4 isi" && r.nama === "Pedoman Pendidikan 2026.pdf", "Dosen mengunduh berkas pedoman, isinya utuh");

r = post({ action: "dokumenGeser", id: idKontrak, arah: "naik" }, KAPUS);
cek(r.ok && get({ action: "dokumenList" }, DOSEN).data.map(x => x.judul).join("|") === "Pedoman Penyelenggaraan Pendidikan|Form Kontrak Kuliah|Form RPS", "Kapusbangdik memindah Form Kontrak Kuliah ke atas Form RPS");
cek(!post({ action: "dokumenGeser", id: idKontrak, arah: "naik" }, DOSEN).ok, "Dosen tidak dapat mengubah urutan");

r = post({ action: "dokumenSimpan", id: idRps, kategori: "Formulir", judul: "Form RPS OBE", aktif: false }, KAPUS);
cek(r.ok && r.data.judul === "Form RPS OBE" && r.data.adaBerkas && r.data.aktif === false, "Ubah judul dan sembunyikan, berkas lama tetap");
cek(get({ action: "dokumenList" }, DOSEN).data.length === 2, "Dokumen tersembunyi tidak tampil bagi dosen");
cek(!get({ action: "dokumenBerkas", id: idRps }, DOSEN).ok, "Dosen tidak dapat mengunduh dokumen tersembunyi");
cek(get({ action: "dokumenList" }, KAPUS).data.length === 3 && get({ action: "dokumenList" }, KAPUS).kelola === true, "Kapusbangdik tetap melihat dokumen tersembunyi");
r = post({ action: "dokumenSimpan", id: idPedoman, kategori: "Pedoman", judul: "Pedoman Penyelenggaraan Pendidikan", file: Object.assign({}, pdf, { base64: Buffer.from("%PDF baru").toString("base64") }) }, KAPUS);
cek(r.ok && sampah.indexOf("F1") >= 0 && Buffer.from(get({ action: "dokumenBerkas", id: idPedoman }, DOSEN).base64, "base64").toString() === "%PDF baru", "Ganti berkas: berkas lama ke Sampah, unduhan memakai berkas baru");

cek(!post({ action: "dokumenHapus", id: idPedoman }, DOSEN).ok, "Dosen tidak dapat menghapus");
r = post({ action: "dokumenHapus", id: idPedoman }, KAPUS);
cek(r.ok && get({ action: "dokumenList" }, KAPUS).data.length === 2 && sampah.indexOf("F3") >= 0, "Kapusbangdik menghapus dokumen; berkasnya ke Sampah");

/* kategori dikelola Kapusbangdik */
const daftarKat = () => get({ action: "dokumenList" }, DOSEN).kategori.join("|");
cek(daftarKat() === "Pedoman|SK Direktur|Standar Operasional Prosedur (SOP)|Formulir|Lainnya", "Kategori awal: Pedoman, SK Direktur, SOP, Formulir, Lainnya");
cek(!post({ action: "kategoriSimpan", nama: "Panduan Akademik" }, DOSEN).ok, "Dosen tidak dapat menambah kategori");
r = post({ action: "kategoriSimpan", nama: "Panduan Akademik" }, KAPUS);
cek(r.ok && daftarKat().endsWith("|Lainnya|Panduan Akademik"), "Kapusbangdik menambah kategori Panduan Akademik");
cek(!post({ action: "kategoriSimpan", nama: "panduan akademik" }, KAPUS).ok, "Nama kategori kembar ditolak");
cek(!post({ action: "kategoriSimpan", nama: "x" }, KAPUS).ok, "Nama kategori terlalu pendek ditolak");
r = post({ action: "dokumenSimpan", kategori: "Panduan Akademik", judul: "Panduan Akademik 2026", tautan: "https://contoh.id/pa" }, KAPUS);
cek(r.ok, "Dokumen dapat disimpan di kategori baru");
const idPa = r.data.id;
r = post({ action: "kategoriGeser", nama: "Panduan Akademik", arah: "naik" }, KAPUS);
cek(r.ok && daftarKat().endsWith("|Panduan Akademik|Lainnya"), "Kategori dapat diurutkan");
r = post({ action: "kategoriSimpan", lama: "Panduan Akademik", nama: "Panduan" }, KAPUS);
cek(r.ok && get({ action: "dokumenList" }, DOSEN).data.find(x => x.id === idPa).kategori === "Panduan", "Ganti nama kategori: dokumennya ikut pindah");
r = post({ action: "kategoriHapus", nama: "Panduan" }, KAPUS);
cek(!r.ok && /masih berisi 1 dokumen/.test(r.error), "Kategori berisi dokumen tidak dapat dihapus");
post({ action: "dokumenSimpan", id: idPa, kategori: "Lainnya", judul: "Panduan Akademik 2026", tautan: "https://contoh.id/pa" }, KAPUS);
r = post({ action: "kategoriHapus", nama: "Panduan" }, KAPUS);
cek(r.ok && daftarKat() === "Pedoman|SK Direktur|Standar Operasional Prosedur (SOP)|Formulir|Lainnya", "Setelah dokumennya dipindah, kategori kosong dapat dihapus");
cek(!post({ action: "dokumenSimpan", kategori: "Panduan", judul: "Kategori terhapus", tautan: "https://contoh.id/x" }, KAPUS).ok, "Kategori yang sudah dihapus tidak dapat dipakai");
process.exit(gagal ? 1 : 0);
