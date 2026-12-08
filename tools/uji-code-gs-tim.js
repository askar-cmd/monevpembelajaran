#!/usr/bin/env node
/* Uji logika tim pengajar RPS di apps-script/Code.gs tanpa server (layanan Google ditiru).
 * Jalankan dari akar repositori: node tools/uji-code-gs-tim.js */
// Uji logika tim pengajar di Code.gs (layanan Google ditiru)
const vm = require("vm"), fs = require("fs");
const src = fs.readFileSync(process.argv[2] || require("path").join(__dirname, "../apps-script/Code.gs"), "utf8");
const ctx = { console, Logger: { log() {} }, PropertiesService: {}, SpreadsheetApp: {}, DriveApp: {}, LockService: {}, ContentService: {}, Utilities: { formatDate: () => "260101000000", base64Decode: s => Buffer.from(s, "base64"), newBlob: () => ({}) } };
vm.createContext(ctx); vm.runInContext(src, ctx);
const SEM = "ganjil-2026-2027";
const RPS = [{ id: "R1", semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi", nipDosen: "0000000001", namaDosen: "Koordinator", versi: 1, riwayat: [], catatanPimpinan: [], fileId: "f1", status: "revisi" }];
const MK = [{ semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi", nidn: ["0000000001", "0000000002"] }];
const DOSEN = { "0000000001": { nip: "0000000001", nama: "Koordinator" }, "0000000002": { nip: "0000000002", nama: "Anggota Tim" }, "0000000003": { nip: "0000000003", nama: "Dosen Lain" } };
let tulis = null;
vm.runInContext(`bacaRps_ = j => JSON.parse(JSON.stringify(j === "kontrak" ? __KK : __RPS)); bacaMk_ = () => __MK; dosenAuth_ = (n) => __D[n] || null; checkPin_ = () => false; manajemen_ = () => null;
  tulisRps_ = x => { __T(x); }; log_ = () => {}; folderRps_ = () => ({}); subfolder_ = () => ({ createFile: () => ({ getId: () => "fBaru" }) });`, Object.assign(ctx, { __KK: [{ id: "KK1", jenis: "kontrak", semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi", nipDosen: "0000000001", namaDosen: "Koordinator", versi: 1, riwayat: [], catatanPimpinan: [], fileId: "f2", status: "diajukan" }], __RPS: RPS, __MK: MK, __D: DOSEN, __T: x => { tulis = x; } }));
let gagal = 0; const cek = (ok, m) => { console.log((ok ? "OK   " : "GAGAL") + " " + m); if (!ok) gagal++; };
const list = n => ctx.getModul_({ action: "rpsList", mode: "dosen", nip: n, pin: "x", semester: SEM });
cek(list("0000000001").data.length === 1 && list("0000000001").data[0].milikSendiri === true, "Koordinator melihat RPS miliknya");
cek(list("0000000002").data.length === 1 && list("0000000002").data[0].milikSendiri === false, "Anggota tim melihat RPS tim (bukan miliknya)");
cek(list("0000000003").data.length === 0, "Dosen di luar tim tidak melihat RPS tersebut");
cek(ctx.bolehLihatRps_({ nip: "0000000002", pin: "x" }, RPS[0]) === true, "Anggota tim boleh membuka berkas");
cek(ctx.bolehLihatRps_({ nip: "0000000003", pin: "x" }, RPS[0]) === false, "Dosen lain tidak boleh membuka berkas");
const unggah = (n, extra) => ctx.postModul_(Object.assign({ action: "rpsUnggah", nip: n, pin: "x", semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi" }, extra));
let r = unggah("0000000002", { id: "R1", file: { mime: "application/pdf", base64: Buffer.from("%PDF").toString("base64") } });
cek(r.ok && tulis.versi === 2 && tulis.status === "diajukan" && tulis.namaDosen === "Koordinator" && tulis.nipDosen === "0000000001" && tulis.riwayat.slice(-1)[0].oleh === "Anggota Tim", "Anggota tim mengunggah perbaikan: versi 2, diajukan, pemilik tetap, riwayat mencatat pengunggah");
r = unggah("0000000003", { id: "R1", file: { mime: "application/pdf", base64: "JVBERg==" } });
cek(!r.ok && /bukan anggota tim/.test(r.error), "Dosen di luar tim ditolak memperbarui: " + r.error);
r = unggah("0000000002", { file: { mime: "application/pdf", base64: "JVBERg==" } });
cek(!r.ok && /sudah tampil di halaman Anda/.test(r.error), "Anggota tim tidak perlu mengunggah RPS yang sama: " + r.error);
r = ctx.postModul_({ action: "rpsHapus", nip: "0000000002", pin: "x", id: "R1" });
cek(!r.ok, "Anggota tim tidak dapat menghapus RPS milik koordinator");
/* Kontrak kuliah: sheet terpisah, 10 komponen, tim pengajar berlaku sama */
const lk = ctx.getModul_({ action: "rpsList", mode: "dosen", nip: "0000000002", pin: "x", semester: SEM, jenis: "kontrak" });
cek(lk.jenis === "kontrak" && lk.data.length === 1 && lk.data[0].id === "KK1", "Kontrak: anggota tim melihat kontrak kuliah tim dari sheet terpisah");
cek(list("0000000002").jenis === "rps" && list("0000000002").data[0].id === "R1", "Tanpa parameter jenis tetap RPS (kompatibel dengan aplikasi lama)");
vm.runInContext("isAdmin_ = () => true; kaprodiAktif_ = () => null;", ctx);
r = ctx.postModul_({ action: "rpsTelaah", jenis: "kontrak", key: "x", id: "KK1", prodiId: "d3-tlm", template: "sesuai", keputusan: "disetujui", catatan: "", cek: Array(10).fill(true) });
cek(r.ok && tulis.jenis === "kontrak" && tulis.telaah.cek.length === 10 && tulis.telaah.skor === 100, "Kontrak: telaah 10 komponen diterima dan ditulis ke kontrak kuliah");
r = ctx.postModul_({ action: "rpsTelaah", jenis: "kontrak", key: "x", id: "KK1", prodiId: "d3-tlm", template: "sesuai", keputusan: "disetujui", cek: Array(9).fill(true) });
cek(!r.ok, "Kontrak: telaah dengan komponen kurang ditolak");
r = ctx.postModul_({ action: "rpsTelaah", key: "x", id: "R1", prodiId: "d3-tlm", template: "sesuai", keputusan: "disetujui", cek: Array(10).fill(true) });
cek(!r.ok, "RPS tetap mewajibkan 13 komponen");
process.exit(gagal ? 1 : 0);
