#!/usr/bin/env node
/* Uji menyeluruh Monev RPS dan Monev Kurikulum dengan server tiruan (tidak menyentuh server/data sungguhan).
 * Jalankan dari akar repositori: node tools/uji-rps-kurikulum.js  (membutuhkan Playwright, sama seperti tools/cek.js)
 * Mencakup validasi isian wajib, unggah berkas, rekap dan telaah, pesan saat server mati/belum aktif, dan kontras teks pada 6 tema. */
const { chromium } = require("playwright");
const path = require("path");
const ROOT = process.argv[2] || path.resolve(__dirname, "..");
const URL0 = "file://" + path.join(ROOT, "index.html");
const hasil = []; const catat = (ok, m) => { const s = (ok ? "OK   " : "GAGAL") + " " + m; hasil.push(s); console.log(s); };
const SEM = "ganjil-2026-2027";
const telaah = { template: "sebagian", cek: [1,1,1,1,1,1,1,1,0,1,0,1,1].map(Boolean), skor: 84.6, keputusan: "revisi", catatan: "Lengkapi referensi", oleh: "Kaprodi", jabatan: "Ketua Program Studi", waktu: "2026-11-01T02:00:00Z", versi: 1 };
const RPS = [
  { id: "R1", semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi Fisiologi", sks: "3", semesterMk: "I", nipDosen: "0901", namaDosen: "Dosen A", versi: 1, diunggahAt: "2026-10-01T02:00:00Z", disetorAt: "2026-10-01T02:00:00Z", status: "revisi", cekDosen: [], telaah, catatanPimpinan: [] },
  { id: "R2", semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM102", namaMk: "Patofisiologi", sks: "2", semesterMk: "III", nipDosen: "0901", namaDosen: "Dosen A", versi: 2, diunggahAt: "2026-10-05T02:00:00Z", disetorAt: "2026-09-01T02:00:00Z", status: "diajukan", cekDosen: [true, true], catatanPimpinan: [], telaah: Object.assign({}, telaah, { versi: 1 }), catatanKajur: { catatan: "Tambahkan rubrik praktikum", jabatan: "Ketua Jurusan", waktu: "2026-10-06T02:00:00Z" }, riwayat: [{ aksi: "unggah", versi: 1, oleh: "Dosen A", waktu: "2026-09-01T02:00:00Z" }, { aksi: "perlu revisi", versi: 1, oleh: "Kaprodi", waktu: "2026-09-10T02:00:00Z" }, { aksi: "unggah", versi: 2, oleh: "Dosen A", waktu: "2026-10-05T02:00:00Z" }] },
  { id: "R3", semester: SEM, prodiId: "d3-tlm", kodeMk: "", namaMk: "MK di luar SIAKAD", sks: "2", nipDosen: "0902", namaDosen: "Dosen B", versi: 1, diunggahAt: "2026-10-05T02:00:00Z", disetorAt: "2026-10-05T02:00:00Z", status: "disetujui", terkunci: true, telaah: Object.assign({}, telaah, { keputusan: "disetujui", template: "sesuai", cek: Array(13).fill(true), skor: 100 }), catatanPimpinan: [{ jabatanKey: "direktur", jabatan: "Direktur", catatan: "Baik" }] }
  ,{ id: "R4", semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM104", namaMk: "Kimia Klinik", sks: "2", nipDosen: "0902", namaDosen: "Dosen B", versi: 1, diunggahAt: "2026-10-07T02:00:00Z", disetorAt: "2026-10-07T02:00:00Z", status: "diajukan", terkunci: false, catatanPimpinan: [], milikSendiri: false }
];
const KK = [
  { id: "KK1", jenis: "kontrak", semester: SEM, prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi Fisiologi", sks: "3", nipDosen: "0901", namaDosen: "Dosen A", versi: 1, diunggahAt: "2026-10-02T02:00:00Z", disetorAt: "2026-10-02T02:00:00Z", status: "diajukan", terkunci: false, cekDosen: [], catatanPimpinan: [], riwayat: [{ aksi: "unggah", versi: 1, oleh: "Dosen A", waktu: "2026-10-02T02:00:00Z" }] }
];
const MK = [
  { prodiId: "d3-tlm", kodeMk: "TLM101", namaMk: "Anatomi Fisiologi", sks: "3", semesterMk: "I", namaDosen: "Dosen A", nidn: ["0901"] },
  { prodiId: "d3-tlm", kodeMk: "TLM102", namaMk: "Patofisiologi", sks: "2", semesterMk: "III", namaDosen: "Dosen A", nidn: ["0901"] },
  { prodiId: "d3-tlm", kodeMk: "TLM103", namaMk: "Biologi Sel", sks: "2", semesterMk: "II", namaDosen: "Dosen A", nidn: ["0901"] }
];
const KUR = [
  { id: "K1", prodiId: "d3-tlm", tahunKurikulum: "2022", sksLulus: "110", nomorSk: "HK.01/1/2022", tanggalSk: "2022-06-01", pejabatPenetap: "Direktur", semesterMulai: "Ganjil 2022/2023", workshopMulai: "2022-05-01", workshopSelesai: "2022-05-03", berkas: { sk: { id: "f1" } }, status: "berlaku", diperbarui: "2026-11-01T00:00:00Z", oleh: "Kaprodi", catatan: [], riwayat: [{ aksi: "simpan data", waktu: "2026-11-01T00:00:00Z" }] },
  { id: "K2", prodiId: "s1-tlm", tahunKurikulum: "2025", sksLulus: "150", nomorSk: "HK/2", pejabatPenetap: "Direktur", semesterMulai: "Ganjil 2025/2026", berkas: {}, status: "berlaku", catatan: [], riwayat: [] }
];
const SES = {
  dosen: { role: "dosen", nip: "0901", pin: "9999", nama: "Dosen A", homebase: "d3-tlm", jurusan: "Teknologi Laboratorium Medis" },
  prodi: { role: "prodi", nip: "1980", pin: "9999", nama: "Kaprodi", jabatan: "Ketua Program Studi", prodiId: "d3-tlm" },
  kajur: { role: "kajur", nip: "1981", pin: "9999", nama: "Kajur", jabatan: "Ketua Jurusan", jabatanKey: "kajur", jurusan: "Teknologi Laboratorium Medis" },
  kapus: { role: "pimpinan", nip: "1982", pin: "9999", nama: "Kapus", jabatan: "Kepala Pusat Pengembangan Pendidikan", jabatanKey: "kapusbangdik" }
};
let mode = "normal"; let posts = [];
async function server(route) {
  const req = route.request(), u = new URL(req.url());
  if (mode === "mati") return route.abort();
  if (mode === "html") return route.fulfill({ status: 200, contentType: "text/html", body: "<!DOCTYPE html><html><body>Sorry, unable to open the file at this time.</body></html>" });
  if (req.method() === "POST") { const b = JSON.parse(req.postData()); posts.push(b); return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, n: 1, baru: 1, ubah: 0, tolak: [] }) }); }
  const a = u.searchParams.get("action");
  const lama = mode === "lama" && /^(rps|mk|dosen|kurikulum)/.test(a);
  if (lama) return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: "Aksi '" + a + "' tidak dikenal server. Kode Apps Script kemungkinan masih versi lama." }) });
  if (mode === "lamaDosen" && a === "dosenList") return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: false, error: "Aksi 'dosenList' tidak dikenal server." }) });
  const jenis = u.searchParams.get("jenis") || "rps";
  if (a === "rpsList") return route.fulfill({ contentType: "application/json", body: JSON.stringify(Object.assign({ ok: true, data: mode === "tanpaJenis" || jenis === "rps" ? RPS : KK }, mode === "tanpaJenis" ? {} : { jenis })) });
  const data = { rpsList: RPS, mkList: MK, kurikulumList: KUR, dosenList: [{ nidn: "0901", nama: "Dosen A", homebase: "d3-tlm", aktif: true, pinAwal: true }] }[a];
  return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, data: data || (["publik","list","get"].includes(a) ? {} : []) }) });
}
async function buka(b, ses, hash, tema) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const pg = await ctx.newPage(); const err = [];
  pg.on("pageerror", e => err.push(e.message));
  pg.on("dialog", d => { pg._dialog = d.message(); d.accept(); });
  await ctx.route("https://script.google.com/**", server);
  await pg.addInitScript(([s, t]) => { if (s) sessionStorage.setItem("monev.session", JSON.stringify(s)); if (t) localStorage.setItem("monev.tema", t); }, [ses, tema]);
  await pg.goto(URL0 + hash); await pg.waitForTimeout(900);
  pg._err = err; return pg;
}
const toastTeks = async pg => (await pg.$$eval(".toast, #toast, [class*=toast]", e => e.map(x => x.textContent.trim()).filter(Boolean).join(" | ")).catch(() => ""));
async function tunggu(pg, ms) { await pg.waitForTimeout(ms || 300); }

/* ---- kontras ---- */
const kontrasJs = () => {
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const bgOf = el => { const st = []; for (let e = el; e; e = e.parentElement) { const cs0 = getComputedStyle(e); let c = parse(cs0.backgroundColor); if (cs0.backgroundImage && /rgb/.test(cs0.backgroundImage)) c = parse(cs0.backgroundImage.match(/rgba?\([^)]+\)/)[0]); if (c && c.a > 0) { st.push(c); if (c.a >= 1) break; } } let b = { r: 255, g: 255, b: 255, a: 1 }; for (let i = st.length - 1; i >= 0; i--) b = blend(st[i], b); return b; };
  const out = [];
  document.querySelectorAll("body *").forEach(el => {
    if (!el.offsetParent && getComputedStyle(el).position !== "fixed") return;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!own) return;
    const cs = getComputedStyle(el); if (cs.visibility === "hidden" || +cs.opacity === 0) return;
    let fg = parse(cs.color); const bg = bgOf(el); if (!fg) return; if (fg.a < 1) fg = blend(fg, bg);
    const L1 = lum(fg), L2 = lum(bg), r = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700, besar = size >= 24 || (bold && size >= 18.66);
    if (r < (besar ? 3 : 4.5)) out.push({ teks: [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(" ").slice(0, 40), sel: el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ").join(".") : ""), r: Math.round(r * 100) / 100, fg: cs.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` });
  });
  return out;
};

(async () => {
  const b = await chromium.launch();
  /* ===== 1. DOSEN ===== */
  let pg = await buka(b, SES.dosen, "#/rps");
  let h1 = await pg.$eval("h1", e => e.textContent).catch(() => "");
  catat(h1 === "RPS Saya", "Dosen: judul " + h1);
  catat(await pg.locator("text=Mata kuliah yang belum memiliki RPS (1)").count() === 1, "Dosen: daftar MK belum ber-RPS = 1");
  await pg.click("#rBaru"); await tunggu(pg);
  posts = [];
  await pg.fill("#uNama", "Biologi Sel");
  await pg.click("#uGo"); await tunggu(pg, 500);
  catat(/Pilih berkas RPS/.test(await toastTeks(pg)), "Dosen: unggah tanpa berkas ditolak — " + await toastTeks(pg));
  // berkas .txt
  await pg.setInputFiles("#uFile", { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await pg.click("#uGo"); await tunggu(pg, 500);
  catat(/bukan PDF atau Word/.test(await toastTeks(pg)), "Dosen: berkas .txt ditolak — " + await toastTeks(pg));
  // berkas kosong
  await pg.setInputFiles("#uFile", { name: "kosong.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) });
  await pg.fill("#uNama", "Biologi Sel");
  await pg.click("#uGo"); await tunggu(pg, 500);
  catat(posts.length === 0, "Dosen: berkas PDF 0 byte ditolak (POST terkirim: " + posts.length + ") — " + await toastTeks(pg));
  if (!await pg.$("#uFile")) { await pg.click("#rBaru"); await tunggu(pg); await pg.fill("#uNama", "Biologi Sel"); }
  // docx dengan MIME octet-stream (umum di Windows/peramban tertentu)
  posts = [];
  await pg.setInputFiles("#uFile", { name: "rps.docx", mimeType: "application/octet-stream", buffer: Buffer.from("PK..docx") });
  await pg.click("#uGo"); await tunggu(pg, 700);
  catat(posts.length === 1, "Dosen: DOCX ber-MIME application/octet-stream diterima (POST: " + posts.length + ") — " + await toastTeks(pg));
  // nama MK kosong
  await pg.$$eval(".modal-bg", e => e.forEach(x => x.remove())); await pg.click("#rBaru"); await tunggu(pg); posts = [];
  await pg.setInputFiles("#uFile", { name: "rps.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await pg.fill("#uNama", "ab"); await pg.click("#uGo"); await tunggu(pg, 500);
  catat(posts.length === 0 && /Nama mata kuliah/.test(await toastTeks(pg)), "Dosen: nama MK < 3 huruf ditolak");
  await pg.fill("#uNama", "Biologi Sel"); await pg.click("#uGo"); await tunggu(pg, 700);
  catat(posts.length === 1 && posts[0].file && posts[0].file.mime === "application/pdf" && posts[0].cekDosen.length === 13, "Dosen: unggah PDF valid terkirim lengkap");
  const tim = pg.locator("tr", { hasText: "Kimia Klinik" });
  catat(await tim.locator("text=Tim pengajar").count() === 1 && await tim.locator("[data-hapus]").count() === 0 && await tim.locator("[data-ubah]").count() === 1, "Dosen: RPS tim pengajar tampil (tanpa tombol Hapus, bisa unggah perbaikan)");
  const kc = pg.locator("tr", { hasText: "MK di luar SIAKAD" });
  catat(await kc.locator(".badge", { hasText: "Terkunci" }).count() === 1 && await kc.locator("[data-ubah]").count() === 0 && await kc.locator("[data-hapus]").count() === 0 && await kc.locator("[data-lihat]").count() === 1, "Dosen: RPS terkunci hanya dapat dilihat");
  /* alur perbaikan: masukan Kaprodi (R1 perlu revisi) dan masukan Kajur setelah unggahan terakhir (R2) */
  await pg.$$eval(".modal-bg", e => e.forEach(x => x.remove()));
  catat(await pg.locator("text=RPS yang perlu diperbaiki (2)").count() === 1, "Dosen: 2 RPS perlu diperbaiki (masukan Kaprodi dan Ketua Jurusan) tampil");
  catat(await pg.locator("text=Tambahkan rubrik praktikum").count() >= 1 && await pg.locator("text=Lengkapi referensi").count() >= 1, "Dosen: isi masukan Kaprodi dan Ketua Jurusan terbaca");
  posts = []; await pg.locator('[data-ubah="R1"]').first().click(); await tunggu(pg);
  catat(await pg.locator("h2", { hasText: "Unggah perbaikan RPS" }).count() === 1, "Dosen: formulir Unggah perbaikan terbuka dengan masukan");
  await pg.click("#uGo"); await tunggu(pg, 400);
  catat(posts.length === 0 && /hasil perbaikan/.test(await toastTeks(pg)), "Dosen: perbaikan tanpa berkas baru ditolak");
  await pg.setInputFiles("#uFile", { name: "rps-v2.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 v2") });
  await pg.click("#uGo"); await tunggu(pg, 700);
  catat(posts.length === 1 && posts[0].id === "R1" && posts[0].file, "Dosen: unggah perbaikan R1 terkirim sebagai versi baru");
  await tunggu(pg, 800); await pg.$$eval(".modal-bg", e => e.forEach(x => x.remove()));
  await pg.locator('[data-riwayat="R2"]').click(); await tunggu(pg, 500);
  catat(await pg.locator(".modal td", { hasText: "Dikembalikan untuk revisi" }).count() === 1, "Dosen: riwayat RPS tampil");
  catat(pg._err.length === 0, "Dosen: tanpa galat JS " + pg._err.join("|"));
  await pg.context().close();

  /* ===== 2. KAPRODI ===== */
  pg = await buka(b, SES.prodi, "#/rps");
  catat(await pg.locator("text=di luar daftar SIAKAD").count() >= 1, "Kaprodi: RPS di luar SIAKAD tampil");
  await pg.locator("tr", { hasText: "Kimia Klinik" }).locator("[data-telaah]").click(); await tunggu(pg); posts = [];
  await pg.click("#tRev"); await tunggu(pg, 400);
  catat(posts.length === 0 && /Template RPS OBE/.test(await toastTeks(pg)), "Kaprodi: telaah tanpa penilaian template ditolak");
  await pg.click('#tTpl button[data-v="sebagian"]'); await pg.click("#tRev"); await tunggu(pg, 400);
  catat(posts.length === 0 && /catatan perbaikan/.test(await toastTeks(pg)), "Kaprodi: revisi tanpa catatan ditolak");
  await pg.fill("#tCat", "Perbaiki CPMK"); await pg.click("#tRev"); await tunggu(pg, 600);
  catat(posts.length === 1 && posts[0].keputusan === "revisi" && posts[0].cek.length === 13 && posts[0].prodiId === "d3-tlm", "Kaprodi: revisi terkirim");
  await pg.$$eval(".modal-bg", e => e.forEach(x => x.remove()));
  /* kunci dan buka kunci */
  const kr = pg.locator("tr", { hasText: "MK di luar SIAKAD" }), kt = pg.locator("tr", { hasText: "Kimia Klinik" });
  catat(await kr.locator("button", { hasText: "Ubah keputusan" }).count() === 1 && await kr.locator("[data-kunci]").textContent() === "Buka kunci" && await kt.locator("[data-kunci]").textContent() === "Kunci", "Kaprodi: tombol Ubah keputusan, Buka kunci, dan Kunci tampil sesuai keadaan");
  posts = []; await kr.locator("[data-kunci]").click(); await tunggu(pg, 900);
  catat(posts.length === 1 && posts[0].action === "rpsKunci" && posts[0].id === "R3" && posts[0].kunci === false && posts[0].prodiId === "d3-tlm", "Kaprodi: Buka kunci terkirim — " + pg._dialog);
  posts = []; await kt.locator("[data-kunci]").click(); await tunggu(pg, 900);
  catat(posts.length === 1 && posts[0].id === "R4" && posts[0].kunci === true, "Kaprodi: Kunci terkirim — " + pg._dialog);
  catat(await pg.locator("tr", { hasText: "Patofisiologi" }).locator("[data-kunci]").count() === 0, "Kaprodi: server lama (tanpa data kunci) tidak menampilkan tombol kunci");
  const pertama = await pg.$eval("table tbody tr td b", e => e.textContent);
  catat(["Patofisiologi", "Kimia Klinik"].includes(pertama), "Kaprodi: unggahan perbaikan (menunggu telaah) di urutan teratas — " + pertama);
  catat(await pg.locator("button", { hasText: "Telaah ulang" }).count() === 1, "Kaprodi: tombol Telaah ulang untuk unggahan perbaikan");
  await pg.locator("button", { hasText: "Telaah ulang" }).click(); await tunggu(pg);
  catat(await pg.locator("text=unggahan perbaikan versi 2").count() === 1 && await pg.locator(".modal >> text=Tambahkan rubrik praktikum").count() === 1, "Kaprodi: telaah ulang menampilkan versi dan masukan sebelumnya");
  posts = []; await pg.click('#tTpl button[data-v="sesuai"]'); await pg.click("#tOk"); await tunggu(pg, 600);
  catat(posts.length === 1 && posts[0].keputusan === "disetujui" && posts[0].id === "R2", "Kaprodi: perbaikan divalidasi (Setujui) terkirim");
  await pg.$$eval(".modal-bg", e => e.forEach(x => x.remove()));
  await pg.click('#rTabs button[data-t="1"]'); await tunggu(pg, 700);
  catat(await pg.locator("text=Daftar dosen").count() > 0, "Kaprodi: tab Daftar dosen tampil");
  catat(pg._err.length === 0, "Kaprodi: tanpa galat JS " + pg._err.join("|"));
  await pg.context().close();

  /* ===== 3. KAPUSBANGDIK / KAJUR ===== */
  for (const k of ["kapus", "kajur"]) {
    pg = await buka(b, SES[k], "#/rps");
    catat(await pg.$("#rCh") !== null, k + ": grafik rekap tampil");
    const baris = await pg.$$eval("table tbody tr", t => t.length);
    catat(k === "kajur" ? baris === 2 : baris === 20, `${k}: rekap ${baris} baris program studi`);
    await pg.click('a[data-pr="d3-tlm"]'); await tunggu(pg, 700);
    catat(await pg.locator("text=Biologi Sel").count() === 1, k + ": daftar RPS D3 TLM memuat MK belum diunggah");
    if (k === "kajur") {
      posts = []; await pg.locator("[data-catat]").first().click(); await tunggu(pg);
      await pg.fill("#cIsi", "Sesuaikan CPL dengan kurikulum 2025"); await pg.click("#cGo"); await tunggu(pg, 600);
      catat(posts.length === 1 && posts[0].action === "rpsCatatan" && /CPL/.test(posts[0].catatan), "kajur: masukan untuk dosen terkirim");
    }
    await pg.click('#rTabs button[data-t="2"]'); await tunggu(pg, 700);
    if (k === "kapus") { await pg.click('#rTabs button[data-t="3"]'); await tunggu(pg, 700); catat(await pg.$("#mImp") !== null, "kapus: tab Mata kuliah (SIAKAD)"); }
    catat(pg._err.length === 0, k + ": tanpa galat JS " + pg._err.join("|"));
    await pg.context().close();
  }

  /* ===== 4. KURIKULUM ===== */
  pg = await buka(b, SES.prodi, "#/kurikulum");
  catat(await pg.locator("text=Kurikulum 2022").count() === 1, "Kurikulum Kaprodi: data tampil");
  await pg.click("#kBaru"); await tunggu(pg); posts = [];
  await pg.click("#kGo"); await tunggu(pg, 400);
  catat(posts.length === 0, "Kurikulum: form kosong ditolak — " + await toastTeks(pg));
  await pg.fill("#kTh", "1800"); await pg.fill("#kSks", "500"); await pg.fill("#kSk", "HK.01"); await pg.fill("#kPj", "Direktur"); await pg.fill("#kSm", "Ganjil 2025/2026");
  await pg.click("#kGo"); await tunggu(pg, 400);
  catat(posts.length === 0, "Kurikulum: tahun 1800/sks 500 ditolak — " + await toastTeks(pg));
  if (!await pg.$("#kTh")) { await pg.click("#kBaru"); await tunggu(pg); await pg.fill("#kSk", "HK.01"); await pg.fill("#kPj", "Direktur"); await pg.fill("#kSm", "Ganjil 2025/2026"); }
  posts = []; await pg.fill("#kTh", "2025"); await pg.fill("#kSks", "110"); await pg.fill("#kWm", "2025-05-02");
  await pg.click("#kGo"); await tunggu(pg, 400);
  catat(posts.length === 0, "Kurikulum: workshop hanya tanggal mulai ditolak — " + await toastTeks(pg));
  if (!await pg.$("#kWs")) { await pg.click("#kBaru"); await tunggu(pg); await pg.fill("#kTh", "2025"); await pg.fill("#kSks", "110"); await pg.fill("#kSk", "HK.01"); await pg.fill("#kPj", "Direktur"); await pg.fill("#kSm", "Ganjil 2025/2026"); await pg.fill("#kWm", "2025-05-02"); }
  posts = []; await pg.fill("#kWs", "2025-05-01"); await pg.click("#kGo"); await tunggu(pg, 400);
  catat(posts.length === 0 && /selesai workshop/.test(await toastTeks(pg)), "Kurikulum: selesai < mulai ditolak");
  await pg.fill("#kWs", "2025-05-03");
  await pg.setInputFiles('[data-f="sk"]', { name: "sk.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await pg.click("#kGo"); await tunggu(pg, 400);
  catat(posts.length === 0, "Kurikulum: SK berformat PNG ditolak — " + await toastTeks(pg));
  await pg.setInputFiles('[data-f="sk"]', { name: "sk.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await pg.click("#kGo"); await tunggu(pg, 700);
  catat(posts.length === 1 && posts[0].berkas.sk && posts[0].data.tahunKurikulum === "2025", "Kurikulum: simpan valid terkirim");
  catat(pg._err.length === 0, "Kurikulum Kaprodi: tanpa galat JS " + pg._err.join("|"));
  await pg.context().close();
  pg = await buka(b, SES.kapus, "#/kurikulum");
  catat(await pg.locator("text=Belum mengunggah data kurikulum").count() >= 18, "Kurikulum monitor: >=18 prodi belum mengunggah");
  await pg.click('[data-det="0"]').catch(() => {}); await tunggu(pg);
  const det = await pg.$$eval("[data-det]", x => x.map(e => e.dataset.det)); await pg.click(`[data-det="${det[0]}"]`); await tunggu(pg, 400);
  catat(await pg.$("#rCat") !== null, "Kurikulum monitor: rincian + catatan terbuka");
  catat(pg._err.length === 0, "Kurikulum monitor: tanpa galat JS " + pg._err.join("|"));
  await pg.context().close();

  /* ===== 4b. KONTRAK KULIAH (alur sama dengan RPS) ===== */
  pg = await buka(b, SES.dosen, "#/rps/kontrak");
  h1 = await pg.$eval("h1", e => e.textContent).catch(() => "");
  catat(h1 === "Kontrak Kuliah Saya" && await pg.locator("#rJenis a.on", { hasText: "Kontrak Kuliah" }).count() === 1, "Kontrak: dosen membuka halaman Kontrak Kuliah Saya — " + h1);
  catat(await pg.locator("text=Mata kuliah yang belum memiliki kontrak kuliah (2)").count() === 1, "Kontrak: 2 MK belum ada kontrak kuliahnya (terpisah dari RPS)");
  await pg.click("#rBaru"); await tunggu(pg);
  catat(await pg.$$eval(".modal [data-c]", e => e.length) === 10, "Kontrak: formulir unggah memakai 10 komponen kontrak kuliah");
  posts = []; await pg.fill("#uNama", "Patofisiologi");
  await pg.setInputFiles("#uFile", { name: "kontrak.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await pg.click("#uGo"); await tunggu(pg, 700);
  catat(posts.length === 1 && posts[0].jenis === "kontrak" && posts[0].cekDosen.length === 10, "Kontrak: unggahan terkirim dengan jenis kontrak");
  await pg.context().close();
  pg = await buka(b, SES.prodi, "#/rps/kontrak");
  await pg.locator("[data-telaah]").first().click(); await tunggu(pg);
  catat(await pg.locator(".modal >> text=Keselarasan dengan RPS").count() === 1 && await pg.$$eval(".modal [data-c]", e => e.length) === 10, "Kontrak: telaah Kaprodi memakai keselarasan dengan RPS dan 10 komponen");
  await pg.click("#tX"); posts = []; await pg.locator("[data-kunci]").first().click(); await tunggu(pg, 900);
  catat(posts.length === 1 && posts[0].action === "rpsKunci" && posts[0].jenis === "kontrak" && posts[0].kunci === true, "Kontrak: Kaprodi mengunci kontrak kuliah");
  await pg.locator("[data-telaah]").first().click(); await tunggu(pg);
  posts = []; await pg.click('#tTpl button[data-v="sebagian"]'); await pg.fill("#tCat", "Bobot penilaian belum sama dengan RPS"); await pg.click("#tRev"); await tunggu(pg, 600);
  catat(posts.length === 1 && posts[0].jenis === "kontrak" && posts[0].cek.length === 10 && posts[0].keputusan === "revisi", "Kontrak: Kaprodi mengembalikan kontrak kuliah untuk revisi");
  catat(pg._err.length === 0, "Kontrak: tanpa galat JS " + pg._err.join("|"));
  await pg.context().close();
  mode = "tanpaJenis";
  pg = await buka(b, SES.dosen, "#/rps/kontrak");
  const tk = await pg.$eval("#rBody", e => e.textContent);
  catat(/Kontrak Kuliah belum aktif di server/.test(tk) && !/Anatomi/.test(tk), "Kontrak: server lama (tanpa jenis) tidak menampilkan data RPS sebagai kontrak kuliah");
  await pg.context().close();
  mode = "normal";

  /* ===== 5. SERVER BELUM AKTIF / MATI ===== */
  for (const m of ["mati", "html", "lama"]) {
    mode = m;
    for (const [ses, hash, sel] of [[SES.kapus, "#/rps", "#rBody"], [SES.dosen, "#/rps", "#rBody"], [SES.prodi, "#/kurikulum", "#kBody"]]) {
      pg = await buka(b, ses, hash);
      const t = (await pg.$eval(sel, e => e.textContent.trim())).replace(/\s+/g, " ").slice(0, 160);
      catat(!/Unexpected token|JSON|SyntaxError/.test(t) && t.length > 5, `Server ${m} ${ses.role} ${hash}: "${t}"`);
      await pg.context().close();
    }
  }
  mode = "lamaDosen";
  pg = await buka(b, SES.kapus, "#/rps");
  await pg.click('#rTabs button[data-t="2"]'); await tunggu(pg, 700);
  catat(await pg.$("#rTabs") !== null, "Server tanpa dosenList: tab tetap ada sehingga pengguna bisa kembali — " + (await pg.$eval("#rBody", e => e.textContent.trim().slice(0, 120))));
  await pg.context().close();
  mode = "normal";

  /* ===== 6. KONTRAS per tema ===== */
  const temas = ["light", "biru", "hijau", "ungu", "jingga", "dark"];
  const rekapK = {};
  for (const t of temas) {
    for (const [ses, hash, aksi] of [[SES.kapus, "#/rps", null], [SES.kapus, "#/rps", "tab1"], [SES.prodi, "#/rps", "telaah"], [SES.dosen, "#/rps", "unggah"], [SES.prodi, "#/kurikulum", null], [SES.kapus, "#/kurikulum", null], [SES.dosen, "#/rps/kontrak", null], [SES.kapus, "#/rps/kontrak", null]]) {
      pg = await buka(b, ses, hash, t);
      if (aksi === "tab1") { await pg.click('a[data-pr="d3-tlm"]'); await tunggu(pg, 600); }
      if (aksi === "telaah") { await pg.click('[data-telaah="0"]'); await tunggu(pg); }
      if (aksi === "unggah") { await pg.click("#rBaru"); await tunggu(pg); }
      const r = await pg.evaluate(kontrasJs);
      r.forEach(x => { const key = t + " | " + x.sel + " | " + x.fg + " on " + x.bg; if (!rekapK[key]) rekapK[key] = { ...x, hal: hash + (aksi || "") }; });
      await pg.context().close();
    }
  }
  await b.close();
  const nGagal = hasil.filter(x => x.startsWith("GAGAL")).length, nKontras = Object.keys(rekapK).length;
  console.log(`\nKontras teks di bawah ambang WCAG AA: ${nKontras}`);
  Object.entries(rekapK).forEach(([k, v]) => console.log(`  ${k} | rasio ${v.r} | "${v.teks}" | ${v.hal}`));
  console.log(nGagal || nKontras ? `\nGAGAL: ${nGagal} skenario, ${nKontras} temuan kontras.` : `\nSEMUA ${hasil.length} SKENARIO LOLOS.`);
  process.exit(nGagal || nKontras ? 1 : 0);
})();
