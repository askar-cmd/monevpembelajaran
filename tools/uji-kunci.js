#!/usr/bin/env node
/* Uji kunci/buka kunci RPS dan Kontrak Kuliah di apps-script/Code.gs dengan layanan Google tiruan.
 * Jalankan dari akar repositori: node tools/uji-kunci.js */
const fs = require("fs"), vm = require("vm");
const src = fs.readFileSync(process.argv[2] || require("path").join(__dirname, "../apps-script/Code.gs"), "utf8");
// ---- mock Sheets ----
class Range { constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr: nr || 1, nc: nc || 1 }); }
  setNumberFormat() { return this; } setValue(v) { this.sh.set(this.r, this.c, v); return this; }
  setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => this.sh.set(this.r + i, this.c + j, v))); return this; }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(this.sh.get(this.r + i, this.c + j)); o.push(row); } return o; }
  clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh.set(this.r + i, this.c + j, ""); } }
class Sheet { constructor(n) { this.n = n; this.d = []; }
  get(r, c) { return (this.d[r - 1] || [])[c - 1] ?? ""; } set(r, c, v) { while (this.d.length < r) this.d.push([]); this.d[r - 1][c - 1] = v; }
  getLastRow() { return this.d.length; } getLastColumn() { return Math.max(0, ...this.d.map(r => r.length)); }
  appendRow(r) { this.d.push(r.slice()); } setFrozenRows() {} autoResizeColumns() {} clear() { this.d = []; }
  deleteRow(r) { this.d.splice(r - 1, 1); } deleteColumn() {}
  getRange(a, b, c, d) { if (typeof a === "string") return new Range(this, 1, 1, 1, 1); return new Range(this, a, b, c, d); }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); } }
const sheets = {};
const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)) };
const files = {}; let fid = 0;
const folder = (n) => ({ getName: () => n, getUrl: () => "u", getId: () => n, getFoldersByName: m => ({ hasNext: () => false }), createFolder: m => folder(n + "/" + m),
  createFile: blob => { const id = "F" + (++fid); files[id] = blob; return { getId: () => id }; } });
const props = {};
const ctx = {
  SpreadsheetApp: { getActive: () => ss },
  DriveApp: { createFolder: folder, getFolderById: id => folder(id), getFileById: id => ({ getBlob: () => ({ getContentType: () => files[id].mime, getBytes: () => files[id].bytes }) }) },
  Utilities: { getUuid: () => "abcd-1234-efgh-5678-ijkl", base64Decode: s => Buffer.from(s, "base64"), base64Encode: b => Buffer.from(b).toString("base64"),
    newBlob: (bytes, mime, nama) => ({ bytes, mime, nama }), formatDate: (d, tz, f) => { const x = new Date(d.getTime() + 8 * 3600e3).toISOString(); return f === "yyyy-MM-dd" ? x.slice(0, 10) : x.replace(/\D/g, "").slice(2, 14); } },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => props[k] = v }) },
  ContentService: { createTextOutput: t => ({ t, setMimeType() { return JSON.parse(t); } }), MimeType: { JSON: 1 } },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Logger: { log: m => console.log("   [log]", m) }, console
};
vm.createContext(ctx); vm.runInContext(src, ctx);
const G = p => ctx.doGet({ parameter: p }), P = b => ctx.doPost({ postData: { contents: JSON.stringify(b) } });
let gagal = 0; const cek = (n, ok, info) => { console.log((ok ? "✔ " : "✘ ") + n + (ok ? "" : "  → " + JSON.stringify(info).slice(0, 300))); if (!ok) gagal++; };

ctx.setup(); ctx.izinkanDrive();
const NIP_K = "198001012005011001", NIP_J = "197501012000031002", NIP_P = "198002282007011006";
sheets.Pejabat.appendRow(["prodi", "d3-tlm", "Kaprodi Uji", NIP_K, "2020-01-01", "", "", "", "", ""]);
sheets.Pejabat.appendRow(["jurusan", "Teknologi Laboratorium Medis", "Kajur Uji", NIP_J, "2020-01-01", "", "", "", "", ""]);
sheets.Pejabat.d.find(r => r[1] === "kapusbangdik")[3] = NIP_P;
const setPin = (akun, pin) => sheets.Akun.d.find(r => r[0] === akun)[2] = pin;
setPin("d3-tlm", "246810"); setPin("jurusan:Teknologi Laboratorium Medis", "135790"); setPin("pimpinan:kapusbangdik", "112358");
const K = { nip: NIP_K, pin: "246810", prodiId: "d3-tlm" }, J = { nip: NIP_J, pin: "135790" }, A = { nip: NIP_P, pin: "112358" };

const SEM = "ganjil-2026-2027", D1 = { nip: "0912345678", pin: "5821" }, D2 = { nip: "0912345679", pin: "5822" };
sheets.Dosen.appendRow([D1.nip, "Dosen Uji", "d3-tlm", D1.pin, true, "", ""]);
sheets.Dosen.appendRow([D2.nip, "Kaprodi Uji, S.Si., M.Kes", "d3-tlm", D2.pin, true, "", ""]);
const PDF = { nama: "a.pdf", mime: "application/pdf", base64: Buffer.from("%PDF").toString("base64") };
let r;
for (const [jenis, sheet, n] of [["rps", "RPS", 13], ["kontrak", "KontrakKuliah", 10]]) {
  const unggah = (d, x) => P(Object.assign({ action: "rpsUnggah", jenis, semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi", file: PDF }, x, d));
  const telaah = (q, id, keputusan) => P(Object.assign({ action: "rpsTelaah", jenis, id, prodiId: "d3-tlm", template: "sesuai", keputusan, catatan: "Berkas salah kirim", cek: Array(n).fill(true) }, q));
  const kunci = (q, id, k) => P(Object.assign({ action: "rpsKunci", jenis, id, prodiId: "d3-tlm", kunci: k }, q));
  const lihat = id => G(Object.assign({ action: "rpsList", mode: "dosen", jenis, semester: SEM }, D1)).data.find(x => x.id === id);
  const c = (m, ok, i) => cek(jenis + ": " + m, ok, i);
  /* sheet lama: belum ada kolom "kunci" */
  sheets[sheet].d = [sheets[sheet].d[0].slice(0, 22)];

  r = unggah(D1); const id = r.data && r.data.id; c("unggah baru, tidak terkunci", r.ok && lihat(id).terkunci === false, r);
  c("judul kolom kunci dilengkapi pada sheet lama", sheets[sheet].d[0][22] === "kunci", sheets[sheet].d[0]);
  r = unggah(D1, { id }); c("sebelum dikunci dosen dapat memperbarui", r.ok && r.data.versi === 2, r);
  r = telaah(K, id, "disetujui"); c("persetujuan otomatis mengunci", r.ok && lihat(id).terkunci === true, r);
  r = unggah(D1, { id }); c("dosen ditolak mengunggah versi baru", !r.ok && /sudah dikunci oleh Ketua Program Studi/.test(r.error), r);
  r = unggah(D1, { id, file: null, sks: "9" }); c("dosen ditolak mengubah data", !r.ok && lihat(id).sks !== "9", r);
  r = P(Object.assign({ action: "rpsHapus", jenis, id }, D1)); c("dosen ditolak menghapus", !r.ok && !!lihat(id), r);
  r = kunci(D1, id, false); c("dosen tidak dapat membuka kunci", !r.ok, r);
  r = kunci(J, id, false); c("Kajur tidak memegang kunci dokumen dosen biasa", !r.ok, r);
  r = kunci({ nip: NIP_K, pin: "000000" }, id, false); c("PIN Kaprodi salah ditolak", !r.ok && lihat(id).terkunci, r);
  r = P(Object.assign({ action: "rpsCatatan", jenis, id, catatan: "Tambahkan rubrik" }, J)); c("masukan Kajur diterima dan dokumen tetap terkunci", r.ok && lihat(id).terkunci && !unggah(D1, { id }).ok, r);
  r = kunci(K, id, true); c("mengunci dokumen yang sudah terkunci ditolak", !r.ok, r);
  r = kunci(K, id, false); c("Kaprodi membuka kunci; status tetap disetujui", r.ok && lihat(id).terkunci === false && lihat(id).status === "disetujui", r);
  c("riwayat mencatat pembukaan kunci", lihat(id).riwayat.slice(-1)[0].aksi === "kunci dibuka" && lihat(id).riwayat.slice(-1)[0].oleh === "Kaprodi Uji", lihat(id).riwayat);
  r = kunci(K, id, true); c("Kaprodi mengunci kembali", r.ok && !unggah(D1, { id }).ok, r);
  r = kunci(K, id, false); r = unggah(D1, { id }); c("setelah kunci dibuka dosen mengunggah; kembali menunggu telaah", r.ok && r.data.status === "diajukan" && lihat(id).terkunci === false, r);
  r = kunci(K, id, true); c("dokumen yang menunggu telaah dapat dikunci", r.ok && !unggah(D1, { id }).ok, r);
  r = telaah(K, id, "disetujui"); r = telaah(K, id, "revisi"); c("mengubah keputusan menjadi Perlu revisi membuka kunci", r.ok && lihat(id).terkunci === false, r);
  r = kunci(K, id, true); c("dokumen Perlu revisi tidak dapat dikunci", !r.ok, r);
  r = unggah(D1, { id }); c("dosen mengunggah perbaikan", r.ok && r.data.status === "diajukan", r);

  /* dokumen yang disetujui sebelum fitur kunci ada: kolom kunci kosong */
  const b = sheets[sheet].d.find(x => x[0] === id); b[15] = "disetujui"; b[22] = "";
  c("dokumen lama yang sudah disetujui dianggap terkunci", lihat(id).terkunci === true && !unggah(D1, { id }).ok);
  r = kunci(K, id, false); c("dokumen lama dapat dibuka kuncinya", r.ok && unggah(D1, { id }).ok, r);

  /* diampu Ketua Program Studi: kunci dipegang Ketua Jurusan */
  const id2 = unggah(D2, { kodeMk: "TLM102", namaMk: "Patofisiologi" }).data.id;
  r = telaah(J, id2, "disetujui"); c("Kajur menyetujui dokumen Kaprodi", r.ok, r);
  r = kunci(K, id2, false); c("Kaprodi tidak dapat membuka kunci dokumennya sendiri", !r.ok && /Ketua Jurusan/.test(r.error), r);
  r = kunci(J, id2, false); c("Kajur membuka kunci dokumen Kaprodi", r.ok && r.data.kunci.jabatan.indexOf("Ketua Jurusan") === 0, r);
}
console.log(gagal ? `\nGAGAL: ${gagal}` : "\nSEMUA LOLOS");
process.exit(gagal ? 1 : 0);
