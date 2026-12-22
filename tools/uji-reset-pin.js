#!/usr/bin/env node
/* Uji reset PIN (Akun dan PIN) di apps-script/Code.gs dengan layanan Google tiruan.
 * Jalankan dari akar repositori: node tools/uji-reset-pin.js */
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
const pinAkun = a => String(sheets.Akun.d.find(r => r[0] === a)[2]), pinDosen = n => String(sheets.Dosen.d.find(r => String(r[0]) === n)[3]);

let r = P(Object.assign({ action: "dosenSimpan", data: [{ nidn: "0912345678", nama: "Dosen Uji", homebase: "d3-tlm" }] }, K));
cek("dosen baru didaftarkan dengan PIN awal 123456", r.ok && pinDosen("0912345678") === "123456", r);
r = G({ action: "auth", nip: "0912345678", pin: "123456" }); cek("login dosen dengan 123456 → wajib ganti PIN", r.ok && r.wajibGantiPin, r);
r = G({ action: "rpsList", semester: "ganjil-2026-2027", mode: "dosen", nip: "0912345678", pin: "123456" }); cek("PIN awal 123456 tidak dapat dipakai mengakses data", !r.ok, r);
r = P({ action: "gantiPin", nip: "0912345678", pin: "123456", pinBaru: "5821" }); cek("dosen mengganti PIN", r.ok && pinDosen("0912345678") === "5821", r);
sheets.Dosen.appendRow(["0912000111", "Dosen Lama", "Teknologi Laboratorium Medis", "1234", true, "", ""]);
r = G({ action: "auth", nip: "0912000111", pin: "1234" }); cek("dosen lama dengan PIN 1234 tetap wajib ganti PIN", r.ok && r.wajibGantiPin, r);

r = G(Object.assign({ action: "akunPinList" }, K)); cek("akunPinList ditolak untuk Kaprodi", !r.ok, r);
r = G(Object.assign({ action: "akunPinList" }, J)); cek("akunPinList ditolak untuk Kajur", !r.ok, r);
r = G(Object.assign({ action: "akunPinList" }, A));
const jenis = r.data ? [...new Set(r.data.map(x => x.jenis))].sort().join(",") : "";
cek("akunPinList Kapusbangdik: semua jenis akun, tanpa PIN", r.ok && jenis === "dosen,jurusan,pimpinan,prodi" && !JSON.stringify(r.data).includes("246810") && !JSON.stringify(r.data).includes("5821"), r);
const kp = r.data && r.data.find(x => x.akun === "d3-tlm"), ds = r.data && r.data.find(x => x.akun === "dosen:0912345678"), dl = r.data && r.data.find(x => x.akun === "dosen:0912000111");
cek("status PIN dan nama pejabat aktif terbaca", kp && kp.nama === "Kaprodi Uji" && !kp.pinAwal && ds && !ds.pinAwal && dl && dl.pinAwal, [kp, ds, dl]);

r = P(Object.assign({ action: "resetPinAkun", akun: "dosen:0912345678" }, J)); cek("resetPinAkun oleh Kajur ditolak", !r.ok && pinDosen("0912345678") === "5821", r);
r = P(Object.assign({ action: "resetPinAkun", akun: "d3-tlm" }, K)); cek("resetPinAkun oleh Kaprodi ditolak", !r.ok && pinAkun("d3-tlm") === "246810", r);
r = P(Object.assign({ action: "dosenResetPin", nidn: "0912345678", prodiId: "d3-tlm" }, K)); cek("dosenResetPin oleh Kaprodi kini ditolak", !r.ok && pinDosen("0912345678") === "5821", r);
r = P(Object.assign({ action: "resetPinAkun", akun: "dosen:0912345678" }, A)); cek("Kapusbangdik reset PIN dosen → 123456", r.ok && pinDosen("0912345678") === "123456", r);
r = G({ action: "auth", nip: "0912345678", pin: "123456" }); cek("dosen login lagi dengan 123456 dan wajib ganti", r.ok && r.wajibGantiPin, r);
r = P(Object.assign({ action: "resetPinAkun", akun: "d3-tlm" }, A)); cek("Kapusbangdik reset PIN Kaprodi → 123456", r.ok && pinAkun("d3-tlm") === "123456", r);
r = G({ action: "auth", nip: NIP_K, pin: "123456" }); cek("Kaprodi login dengan 123456 dan wajib ganti", r.ok && r.wajibGantiPin, r);
r = G(Object.assign({ action: "kurikulumList" }, K)); cek("PIN pribadi lama Kaprodi tidak berlaku lagi", !r.ok, r);
r = P(Object.assign({ action: "resetPinAkun", akun: "jurusan:Teknologi Laboratorium Medis" }, A)); cek("Kapusbangdik reset PIN Kajur", r.ok && pinAkun("jurusan:Teknologi Laboratorium Medis") === "123456", r);
r = P(Object.assign({ action: "resetPinAkun", akun: "pimpinan:direktur" }, A)); cek("Kapusbangdik reset PIN pimpinan", r.ok && pinAkun("pimpinan:direktur") === "123456", r);
r = P(Object.assign({ action: "resetPinAkun", akun: "tidak-ada" }, A)); cek("akun tak dikenal ditolak", !r.ok, r);
r = P(Object.assign({ action: "dosenResetPin", nidn: "0912000111" }, A)); cek("dosenResetPin oleh Kapusbangdik → 123456", r.ok && pinDosen("0912000111") === "123456", r);
cek("reset tercatat di Log", sheets.Log.d.filter(x => x[1] === "reset-pin").length === 4);

/* jabatan pimpinan yang ditambahkan sesudah setup(): akun dibuat saat pejabat disimpan, hak sama dengan Kapus Penjaminan Mutu */
const NIP_R = "197001012000012001";
sheets.Akun.d = sheets.Akun.d.filter(x => x[0] !== "pimpinan:kapusppm");
const data = G(Object.assign({ action: "pejabat" }, A)).data;
["pimpinan", "jurusan", "prodi"].forEach(t => Object.keys(data[t]).forEach(k => data[t][k].forEach((e, i) => { if (!e.nip) e.nip = "1970010120000120" + (10 + Object.keys(data[t]).indexOf(k)); })));
data.pimpinan.kapusppm[0].nip = NIP_R;
r = P(Object.assign({ action: "pejabatSave", data }, A)); cek("simpan pejabat membuat akun Kapus Penelitian dan Pengabmas", r.ok && pinAkun("pimpinan:kapusppm") === "123456", r);
r = P(Object.assign({ action: "pejabatSave", data }, A)); cek("simpan ulang tidak menggandakan akun", r.ok && sheets.Akun.d.filter(x => x[0] === "pimpinan:kapusppm").length === 1, r);
r = G({ action: "auth", nip: NIP_R, pin: "123456" }); cek("login pertama Kapus Penelitian dan Pengabmas wajib ganti PIN", r.ok && r.role === "pimpinan" && r.jabatanKey === "kapusppm" && r.wajibGantiPin, r);
r = P({ action: "gantiPin", nip: NIP_R, pin: "123456", pinBaru: "314159" }); cek("ganti PIN berhasil", r.ok, r);
r = G({ action: "kurikulumList", nip: NIP_R, pin: "314159" }); cek("dapat membaca seluruh data sebagai pimpinan", r.ok && r.peran === "pimpinan", r);
r = G({ action: "akunPinList", nip: NIP_R, pin: "314159" }); cek("tidak dapat membuka Akun dan PIN", !r.ok, r);
console.log(gagal ? "\n" + gagal + " UJI GAGAL" : "\nSEMUA UJI LOLOS"); process.exit(gagal ? 1 : 0);
