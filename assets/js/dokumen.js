/* =====================================================================
 * PEDOMAN DAN FORMULIR: dokumen acuan dari Pusbangdik untuk diunduh
 * ---------------------------------------------------------------------
 * - Semua pengguna yang sudah masuk (dosen, Ketua Program Studi, Ketua
 *   Jurusan, pimpinan) melihat daftar dokumen per kategori (Pedoman, SK
 *   Direktur, SOP, Formulir, Lainnya) dan mengunduhnya.
 * - Kapusbangdik menambah dokumen (unggah berkas PDF/Word/Excel/PowerPoint
 *   maks. 10 MB, atau tautan https), mengubah, menyembunyikan, mengurutkan,
 *   dan menghapusnya. Hak ini diperiksa di server (Code.gs: postDokumen_).
 * Berkas disimpan di Google Drive akun pemilik skrip, subfolder
 * "Pedoman dan Formulir" pada folder "Monev Pembelajaran — Berkas RPS".
 * ===================================================================== */
(function () {
  const M = window.MONEV;
  const { Api, Session } = M;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => M.toast(m, ms);
  const tgl = s => { if (!s) return "-"; const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); };
  const ukuran = n => !n ? "" : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
  const KATEGORI = ["Pedoman", "SK Direktur", "Standar Operasional Prosedur (SOP)", "Formulir", "Lainnya"];
  const MAKS = 10 * 1024 * 1024;
  const MIME = {
    pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  };
  const ACCEPT = Object.keys(MIME).map(e => "." + e).join(",");
  const ekst = nama => ((/\.([a-z0-9]+)$/i.exec(nama || "") || [])[1] || "").toLowerCase();
  const tautanSah = s => /^https:\/\/[^\s"'<>]{4,1500}$/i.test(String(s || "").trim());
  const st = { cari: "", kelola: false, kategori: KATEGORI, list: [] };

  /* ---------- data ---------- */
  const kred = () => { const ses = Session.get(), q = Api.auth(ses); if (ses.role === "prodi") q.prodiId = ses.prodiId; if (ses.role === "dosen") q.mode = "dosen"; return q; };
  async function muat() {
    const j = await Api.get(Object.assign({ action: "dokumenList" }, kred()));
    st.kelola = !!j.kelola; st.kategori = j.kategori && j.kategori.length ? j.kategori : KATEGORI; st.list = j.data || [];
  }
  function bacaBerkas(file) {
    return new Promise((ok, gagal) => {
      if (!file) return ok(null);
      /* MIME dari peramban kadang kosong untuk berkas Office, jadi jenis ditentukan dari ekstensi */
      const mime = MIME[ekst(file.name)];
      if (!mime) return gagal(new Error(`Berkas "${file.name}" bukan PDF, Word, Excel, atau PowerPoint.`));
      if (!file.size) return gagal(new Error(`Berkas "${file.name}" kosong (0 byte).`));
      if (file.size > MAKS) return gagal(new Error(`Berkas "${file.name}" berukuran ${ukuran(file.size)}, melebihi batas 10 MB.`));
      const r = new FileReader();
      r.onload = () => ok({ nama: file.name, mime, base64: String(r.result).split(",")[1] });
      r.onerror = () => gagal(new Error("Berkas tidak dapat dibaca."));
      r.readAsDataURL(file);
    });
  }
  function modal(html) {
    const bg = document.createElement("div"); bg.className = "modal-bg";
    bg.innerHTML = `<div class="modal" role="dialog" style="max-width:640px;max-height:calc(100vh - 32px);overflow:auto">${html}</div>`;
    document.body.appendChild(bg); return bg;
  }

  /* ---------- tampilan ---------- */
  async function view() {
    const main = $("#main"), ses = Session.get();
    main.innerHTML = `<div class="pagehead"><div><h1>Pedoman dan Formulir</h1><p>Dokumen acuan pembelajaran dari Pusat Pengembangan Pendidikan untuk diunduh dosen dan pengelola program studi.</p></div><div class="row no-print" id="dHead"></div></div><div id="dBody"><div class="card">Memuat…</div></div>`;
    const body = $("#dBody");
    if (!Api.enabled()) { body.innerHTML = `<div class="card empty">Pedoman dan Formulir memerlukan server. Aplikasi sedang berjalan dalam mode lokal.</div>`; return; }
    if (!ses) { body.innerHTML = `<div class="card empty">Silakan <a href="#" id="dMasuk">masuk</a> dengan NIP (pejabat) atau NIDN (dosen) untuk melihat dan mengunduh pedoman dan formulir.</div>`; $("#dMasuk").onclick = e => { e.preventDefault(); M.loginModal(null, view); }; return; }
    try { await muat(); }
    catch (e) { body.innerHTML = `<div class="card empty">${/tidak dikenal server/i.test(e.message) ? "<b>Fitur Pedoman dan Formulir belum aktif di server.</b><br>Server perlu diperbarui dengan <code>apps-script/Code.gs</code> terbaru (Versi baru pada deployment yang sama)." : "<b>Gagal memuat dokumen.</b><br>" + esc(e.message)}</div>`; return; }
    if (st.kelola) {
      $("#dHead").innerHTML = `<button class="btn ghost" id="dKategori">Kelola kategori</button><button class="btn" id="dTambah">Tambah dokumen</button>`;
      $("#dTambah").onclick = () => formDokumen(null); $("#dKategori").onclick = () => kelolaKategori();
    }
    gambar();
  }

  function gambar() {
    const body = $("#dBody"), q = st.cari.trim().toLowerCase();
    const cocok = x => !q || (x.judul + " " + x.keterangan + " " + (x.fileNama || "")).toLowerCase().indexOf(q) >= 0;
    if (!st.list.length) {
      body.innerHTML = `<div class="card empty">Belum ada pedoman atau formulir.${st.kelola ? "<br>Tekan <b>Tambah dokumen</b> untuk mengunggah dokumen pertama." : " Dokumen akan tampil di sini setelah ditambahkan oleh Pusbangdik."}</div>`;
      return;
    }
    const kat = st.kategori.concat(st.list.map(x => x.kategori).filter(k => st.kategori.indexOf(k) < 0));
    const blok = kat.filter((k, i) => kat.indexOf(k) === i).map(k => {
      const semua = st.list.filter(x => x.kategori === k), rr = semua.filter(cocok);
      if (!rr.length) return "";
      return `<div class="card"><h3>${esc(k)} <span class="badge b-mute">${rr.length}</span></h3>
        <div class="tbl-wrap"><table><thead><tr><th class="num" style="width:44px">No.</th><th>Dokumen</th><th>Berkas</th><th>Diperbarui</th><th class="no-print" style="width:1%"></th></tr></thead><tbody>
        ${rr.map((x, i) => baris(x, i, semua)).join("")}
        </tbody></table></div></div>`;
    }).join("");
    body.innerHTML = `<div class="filters no-print"><label>Cari dokumen<input id="dCari" type="search" placeholder="Ketik judul atau kata kunci" value="${esc(st.cari)}"></label></div>
      ${blok || `<div class="card empty">Tidak ada dokumen yang cocok dengan "${esc(st.cari)}".</div>`}
      ${st.kelola ? `<p class="hint">Dokumen yang disembunyikan hanya terlihat oleh Kapusbangdik. Berkas tersimpan di Google Drive server, subfolder <b>Pedoman dan Formulir</b> pada folder <b>Monev Pembelajaran — Berkas RPS</b>.</p>` : ""}`;
    const c = $("#dCari"); c.oninput = () => { st.cari = c.value; const pos = c.selectionStart; gambar(); const n = $("#dCari"); n.focus(); n.setSelectionRange(pos, pos); };
    body.querySelectorAll("[data-unduh]").forEach(b => b.onclick = () => M.Berkas.buka({ action: "dokumenBerkas", id: b.dataset.unduh }));
    body.querySelectorAll("[data-tautan]").forEach(b => b.onclick = () => { const x = st.list.find(d => d.id === b.dataset.tautan); if (x && tautanSah(x.tautan)) window.open(x.tautan, "_blank", "noopener"); });
    if (!st.kelola) return;
    body.querySelectorAll("[data-ubah]").forEach(b => b.onclick = () => formDokumen(st.list.find(d => d.id === b.dataset.ubah)));
    body.querySelectorAll("[data-hapus]").forEach(b => b.onclick = () => hapus(st.list.find(d => d.id === b.dataset.hapus)));
    body.querySelectorAll("[data-geser]").forEach(b => b.onclick = () => geser(b.dataset.geser.split("|")[0], b.dataset.geser.split("|")[1]));
  }

  function baris(x, i, satuKategori) {
    const e = ekst(x.fileNama).toUpperCase(), pos = satuKategori.indexOf(x);
    const berkas = x.adaBerkas ? `<span class="badge b-kmk">${esc(e || "Berkas")}</span> <span class="muted">${esc(ukuran(x.ukuran))}</span>` : x.tautan ? `<span class="badge b-kmk">Tautan</span>` : `<span class="badge b-mute">Belum ada berkas</span>`;
    const aksi = [];
    if (x.adaBerkas) aksi.push(`<button class="btn sm" data-unduh="${esc(x.id)}">Unduh</button>`);
    if (x.tautan) aksi.push(`<button class="btn sm ${x.adaBerkas ? "ghost" : ""}" data-tautan="${esc(x.id)}">Buka tautan</button>`);
    if (st.kelola) {
      aksi.push(`<button class="btn sm ghost" data-geser="${esc(x.id)}|naik" title="Pindah ke atas" aria-label="Pindah ke atas" ${pos <= 0 ? "disabled" : ""}>▲</button>`,
        `<button class="btn sm ghost" data-geser="${esc(x.id)}|turun" title="Pindah ke bawah" aria-label="Pindah ke bawah" ${pos >= satuKategori.length - 1 ? "disabled" : ""}>▼</button>`,
        `<button class="btn sm ghost" data-ubah="${esc(x.id)}">Ubah</button>`, `<button class="btn sm danger" data-hapus="${esc(x.id)}">Hapus</button>`);
    }
    return `<tr><td class="num">${i + 1}</td>
      <td><b>${esc(x.judul)}</b>${x.aktif ? "" : ` <span class="badge b-warn">Disembunyikan</span>`}${x.keterangan ? `<div class="muted" style="margin-top:2px">${esc(x.keterangan)}</div>` : ""}</td>
      <td class="nowrap">${berkas}</td><td class="nowrap">${esc(tgl(x.diubah || x.diunggah))}</td>
      <td class="no-print"><div class="row" style="gap:6px;flex-wrap:nowrap">${aksi.join("")}</div></td></tr>`;
  }

  /* ---------- Kapusbangdik: tambah/ubah ---------- */
  function formDokumen(x) {
    const baru = !x; x = x || { kategori: "Pedoman", judul: "", keterangan: "", tautan: "", aktif: true, adaBerkas: false };
    const bg = modal(`<h2>${baru ? "Tambah dokumen" : "Ubah dokumen"}</h2>
      <label class="field"><span>Kategori</span><select id="fKat">${st.kategori.map(k => `<option ${k === x.kategori ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></label>
      <label class="field" style="margin-top:8px"><span>Judul dokumen</span><input id="fJudul" maxlength="200" value="${esc(x.judul)}" placeholder="Contoh: Pedoman Penyelenggaraan Pendidikan 2026"></label>
      <label class="field" style="margin-top:8px"><span>Keterangan singkat (opsional)</span><textarea id="fKet" rows="2" maxlength="500" placeholder="Contoh: Wajib dipakai mulai semester Ganjil 2026/2027">${esc(x.keterangan)}</textarea></label>
      <label class="field" style="margin-top:8px"><span>${x.adaBerkas ? "Ganti berkas (opsional); berkas sekarang: " + esc(x.fileNama) : "Berkas"} (PDF, Word, Excel, atau PowerPoint, maks. 10 MB)</span><input type="file" id="fBerkas" accept="${ACCEPT}"></label>
      <label class="field" style="margin-top:8px"><span>Tautan (opsional, diawali https://)</span><input id="fTautan" maxlength="1500" value="${esc(x.tautan)}" placeholder="Bila dokumen ada di Google Drive atau situs lain"></label>
      <p class="hint">Isi salah satu: unggah berkas, atau tempel tautan. Bila memakai tautan Google Drive, pastikan aksesnya "Siapa saja yang memiliki link" agar dosen dapat membukanya.</p>
      ${x.adaBerkas ? `<label class="row" style="gap:8px;margin-top:6px"><input type="checkbox" id="fLepas"> <span>Hapus berkas yang tersimpan dan pakai tautan saja</span></label>` : ""}
      <label class="row" style="gap:8px;margin-top:6px"><input type="checkbox" id="fAktif" ${x.aktif ? "checked" : ""}> <span>Tampilkan untuk dosen dan pengelola program studi</span></label>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" id="fBatal">Batal</button><button class="btn" id="fSimpan">Simpan</button></div>`);
    $("#fBatal", bg).onclick = () => bg.remove();
    $("#fSimpan", bg).onclick = async () => {
      const judul = $("#fJudul", bg).value.trim(), tautan = $("#fTautan", bg).value.trim(), input = $("#fBerkas", bg).files[0];
      const lepas = !!($("#fLepas", bg) && $("#fLepas", bg).checked);
      if (judul.length < 3) return toast("Judul dokumen wajib diisi.");
      if (tautan && !tautanSah(tautan)) return toast("Tautan harus diawali https://");
      if (!input && !tautan && (!x.adaBerkas || lepas)) return toast("Pilih berkas untuk diunggah, atau isi tautan dokumen.");
      const tombol = $("#fSimpan", bg); tombol.disabled = true; tombol.textContent = input ? "Mengunggah…" : "Menyimpan…";
      try {
        const file = await bacaBerkas(input);
        await Api.post(Object.assign({ action: "dokumenSimpan", id: baru ? "" : x.id, kategori: $("#fKat", bg).value, judul, keterangan: $("#fKet", bg).value.trim(), tautan, file, hapusBerkas: lepas && !input, aktif: $("#fAktif", bg).checked }, Api.auth(Session.get())));
        bg.remove(); toast(baru ? "Dokumen ditambahkan." : "Dokumen diperbarui."); await muat(); gambar();
      } catch (e) { toast("Gagal menyimpan: " + e.message, 5000); tombol.disabled = false; tombol.textContent = "Simpan"; }
    };
  }
  async function hapus(x) {
    if (!x || !confirm(`Hapus dokumen "${x.judul}"?\n\nDokumen hilang dari daftar dan berkasnya dipindah ke Sampah Google Drive server.`)) return;
    try { await Api.post(Object.assign({ action: "dokumenHapus", id: x.id }, Api.auth(Session.get()))); toast("Dokumen dihapus."); await muat(); gambar(); }
    catch (e) { toast("Gagal menghapus: " + e.message, 5000); }
  }
  async function geser(id, arah) {
    try { await Api.post(Object.assign({ action: "dokumenGeser", id, arah }, Api.auth(Session.get()))); await muat(); gambar(); }
    catch (e) { toast("Gagal mengubah urutan: " + e.message, 5000); }
  }

  /* ---------- Kapusbangdik: kelola kategori ---------- */
  function kelolaKategori() {
    const bg = modal(`<h2>Kelola kategori</h2><p class="muted">Urutan kategori di sini menjadi urutan tampilan bagi semua pengguna. Kategori yang masih berisi dokumen tidak dapat dihapus; pindahkan dulu dokumennya lewat tombol Ubah.</p>
      <div id="kList"></div>
      <div class="row" style="gap:8px;margin-top:12px;align-items:flex-end"><label class="field" style="flex:1"><span>Kategori baru</span><input id="kBaru" maxlength="60" placeholder="Contoh: Panduan Akademik"></label><button class="btn" id="kTambah">Tambah</button></div>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" id="kTutup">Selesai</button></div>`);
    let ubah = false;
    const kirim = async (body, pesan) => {
      try { const j = await Api.post(Object.assign(body, Api.auth(Session.get()))); st.kategori = j.kategori || st.kategori; ubah = true; if (pesan) toast(pesan); isi(); return true; }
      catch (e) { toast(e.message, 6000); return false; }
    };
    const isi = () => {
      const jml = k => st.list.filter(x => x.kategori === k).length;
      $("#kList", bg).innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Kategori</th><th class="num">Dokumen</th><th style="width:1%"></th></tr></thead><tbody>
        ${st.kategori.map((k, i) => `<tr><td><b>${esc(k)}</b></td><td class="num">${jml(k)}</td><td><div class="row" style="gap:6px;flex-wrap:nowrap">
          <button class="btn sm ghost" data-kg="${i}|naik" title="Pindah ke atas" aria-label="Pindah ke atas" ${i === 0 ? "disabled" : ""}>▲</button>
          <button class="btn sm ghost" data-kg="${i}|turun" title="Pindah ke bawah" aria-label="Pindah ke bawah" ${i === st.kategori.length - 1 ? "disabled" : ""}>▼</button>
          <button class="btn sm ghost" data-kr="${i}">Ganti nama</button>
          <button class="btn sm danger" data-kh="${i}" ${jml(k) ? `disabled title="Masih berisi dokumen"` : ""}>Hapus</button></div></td></tr>`).join("")}
        </tbody></table></div>`;
      bg.querySelectorAll("[data-kg]").forEach(b => b.onclick = () => { const [i, arah] = b.dataset.kg.split("|"); kirim({ action: "kategoriGeser", nama: st.kategori[+i], arah }); });
      bg.querySelectorAll("[data-kr]").forEach(b => b.onclick = () => {
        const lama = st.kategori[+b.dataset.kr], nama = prompt(`Nama baru untuk kategori "${lama}":`, lama);
        if (nama && nama.trim() && nama.trim() !== lama) kirim({ action: "kategoriSimpan", lama, nama: nama.trim() }, "Nama kategori diganti.");
      });
      bg.querySelectorAll("[data-kh]").forEach(b => b.onclick = () => { const k = st.kategori[+b.dataset.kh]; if (confirm(`Hapus kategori "${k}"?`)) kirim({ action: "kategoriHapus", nama: k }, "Kategori dihapus."); });
    };
    isi();
    $("#kTambah", bg).onclick = async () => {
      const nama = $("#kBaru", bg).value.trim();
      if (nama.length < 2) return toast("Isi nama kategori baru.");
      if (await kirim({ action: "kategoriSimpan", nama }, "Kategori ditambahkan.")) $("#kBaru", bg).value = "";
    };
    $("#kBaru", bg).addEventListener("keydown", e => { if (e.key === "Enter") $("#kTambah", bg).click(); });
    $("#kTutup", bg).onclick = async () => { bg.remove(); if (ubah) { await muat(); gambar(); } };
  }

  window.MONEV_DOKUMEN = { view };
})();
