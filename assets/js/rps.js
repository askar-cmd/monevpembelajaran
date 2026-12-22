/* =====================================================================
 * MONEV RPS — unggahan RPS oleh dosen, telaah Ketua Program Studi,
 * pemantauan Ketua Jurusan dan Pusbangdik/pimpinan
 * ---------------------------------------------------------------------
 * - Dosen masuk dengan NIDN + PIN (PIN awal 123456 wajib diganti), lalu
 *   mengunggah RPS (PDF/DOCX, maks. 8 MB) per mata kuliah per program studi.
 * - Ketua Program Studi menelaah 13 komponen RPS, lalu memutuskan
 *   "Disetujui" atau "Perlu revisi" (dengan catatan untuk dosen).
 *   Bila pengampu atau pengembangnya Ketua Program Studi sendiri, penelaahnya Ketua Jurusan
 *   (server menandai dokumen itu dengan penelaahKajur).
 * - Dokumen yang disetujui otomatis terkunci: dosen tidak dapat mengubahnya sampai penelaah membuka kunci
 *   atau mengubah keputusan menjadi "Perlu revisi". Penegakannya di server (Code.gs: terkunci_).
 * - Ketua Jurusan dan pimpinan memantau rekap dan memberi catatan.
 * - Kapusbangdik mengimpor daftar mata kuliah berjalan (dari SIAKAD) dan
 *   mengelola daftar dosen; Ketua Jurusan/Ketua Program Studi untuk jurusannya.
 * Berkas disimpan di Google Drive akun server dan hanya dapat dibuka melalui
 * aplikasi oleh pihak yang berhak. Data dosen TIDAK disimpan di repositori.
 * ===================================================================== */
(function () {
  const M = window.MONEV;
  const { C, Api, Session, Data, fmt } = M;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => M.toast(m, ms);

  /* Komponen telaah RPS. Butir 1–9: komponen minimal RPS menurut SN Dikti (Permendikbud No. 3 Tahun 2020 Pasal 12
   * ayat (3), yang dicabut oleh Permendikbudristek No. 53 Tahun 2023; rumusan ini masih dipakai sebagai acuan format RPS
   * dan perlu dicocokkan dengan Panduan Penyusunan Kurikulum Pendidikan Tinggi Edisi V Tahun 2024).
   * Butir 10–13: mutu RPS berbasis luaran (OBE) dan tata kelola dokumen. JANGAN mengubah urutan setelah ada telaah. */
  const KOMPONEN = [
    { k: "Identitas", l: "Identitas: nama program studi, nama dan kode mata kuliah, semester, sks, dan nama dosen pengampu" },
    { k: "CPL", l: "Capaian pembelajaran lulusan (CPL) yang dibebankan pada mata kuliah" },
    { k: "CPMK", l: "Kemampuan akhir yang direncanakan pada tiap tahap pembelajaran (CPMK/Sub-CPMK)" },
    { k: "Bahan kajian", l: "Bahan kajian/materi yang terkait dengan kemampuan yang akan dicapai" },
    { k: "Metode", l: "Bentuk dan metode pembelajaran (berpusat pada mahasiswa)" },
    { k: "Waktu", l: "Waktu yang disediakan untuk mencapai kemampuan pada tiap tahap pembelajaran" },
    { k: "Tugas", l: "Pengalaman belajar mahasiswa dalam deskripsi tugas selama satu semester" },
    { k: "Penilaian", l: "Kriteria, indikator, dan bobot penilaian" },
    { k: "Referensi", l: "Daftar referensi yang digunakan" },
    { k: "Selaras", l: "Keselarasan CPMK, metode pembelajaran, dan asesmen (constructive alignment)" },
    { k: "Rubrik", l: "Rubrik/instrumen penilaian tersedia atau dilampirkan" },
    { k: "Mutakhir", l: "Referensi mutakhir dan relevan dengan perkembangan ilmu dan teknologi" },
    { k: "Pengesahan", l: "RPS disahkan dan mencantumkan tanggal penyusunan/peninjauan terakhir" }
  ];
  const WAJIB = 9; // butir 1–9 = komponen minimal
  /* Komponen telaah kontrak kuliah. Tidak ada satu regulasi nasional yang merinci isi kontrak kuliah; butir ini disusun
   * dari prinsip penilaian yang transparan dan akuntabel serta pembelajaran berpusat pada mahasiswa (SN Dikti,
   * Permendikbudristek No. 53 Tahun 2023) dan praktik umum kontrak perkuliahan di perguruan tinggi. Wajib diselaraskan
   * dengan templat kontrak kuliah institusi bila sudah ditetapkan. JANGAN mengubah urutan setelah ada telaah;
   * jumlah butir harus sama dengan JENIS_DOK.kontrak.komponen di Code.gs. */
  const KOMPONEN_KONTRAK = [
    { k: "Identitas", l: "Identitas mata kuliah (nama, kode, sks, semester) dan dosen pengampu beserta kontaknya" },
    { k: "Deskripsi", l: "Deskripsi singkat dan manfaat mata kuliah" },
    { k: "Capaian", l: "CPL yang dibebankan dan CPMK, selaras dengan RPS" },
    { k: "Jadwal", l: "Materi dan jadwal tiap pertemuan, termasuk ujian tengah dan akhir semester" },
    { k: "Metode", l: "Bentuk dan metode pembelajaran serta tugas mahasiswa" },
    { k: "Penilaian", l: "Komponen, kriteria, dan bobot penilaian yang transparan" },
    { k: "Tata tertib", l: "Ketentuan kehadiran, tata tertib, dan etika perkuliahan (termasuk integritas akademik)" },
    { k: "Hak dan kewajiban", l: "Hak dan kewajiban dosen dan mahasiswa serta konsekuensi pelanggaran" },
    { k: "Referensi", l: "Referensi dan sumber belajar" },
    { k: "Kesepakatan", l: "Kesepakatan ditandatangani dosen dan perwakilan mahasiswa, dengan tanggal penyepakatan" }
  ];
  /* Dokumen yang ditangani modul ini; alur sama, istilah dan komponen telaah berbeda */
  const DOK = {
    rps: { id: "rps", nama: "RPS", Nama: "RPS", Judul: "RPS", panjang: "Rencana Pembelajaran Semester", komponen: KOMPONEN, wajib: WAJIB,
      tplKolom: "Template OBE", tplKpi: "Sesuai Template OBE", tplNama: "Template RPS OBE",
      tplLabel: "<b>Kesesuaian dengan Template RPS OBE</b> institusi (format, urutan bagian, dan isian wajib templat)",
      hintKomponen: "Butir 1–9: komponen minimal RPS; butir 10–13: mutu RPS berbasis luaran (OBE).", berkasXlsx: "MonevRPS" },
    kontrak: { id: "kontrak", nama: "kontrak kuliah", Nama: "Kontrak kuliah", Judul: "Kontrak Kuliah", panjang: "Kontrak Kuliah", komponen: KOMPONEN_KONTRAK, wajib: KOMPONEN_KONTRAK.length,
      tplKolom: "Sesuai RPS", tplKpi: "Selaras dengan RPS", tplNama: "RPS mata kuliahnya",
      tplLabel: "<b>Keselarasan dengan RPS</b> mata kuliah yang sama (CPMK, materi, metode, dan bobot penilaian)",
      hintKomponen: "Seluruh butir adalah komponen minimal kontrak kuliah.", berkasXlsx: "MonevKontrakKuliah" }
  };
  const D = () => DOK[st.jenis] || DOK.rps;
  /* Penilaian kesesuaian RPS dengan Template RPS OBE institusi (tautan templat dan batas penyetoran: config.js → rps) */
  const TPL = { sesuai: ["Sesuai", "b-ok"], sebagian: ["Sebagian sesuai", "b-warn"], tidak: ["Tidak sesuai", "b-bad"] };
  const tplBadge = x => x && x.telaah && TPL[x.telaah.template] ? `<span class="badge ${TPL[x.telaah.template][1]}">${TPL[x.telaah.template][0]}</span>` : '<span class="muted">–</span>';
  const KR = C.rps || {};
  const batasSetor = () => (KR.batasPenyetoran || {})[st.sem] || "";
  const tglLokal = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const terlambat = x => !!(x && x.disetorAt && batasSetor() && tglLokal(x.disetorAt) > batasSetor());
  const setorHtml = x => !x ? "-" : (x.disetorAt ? esc(tgl(x.disetorAt)) + (batasSetor() ? (terlambat(x) ? ' <span class="badge b-bad">terlambat</span>' : ' <span class="badge b-ok">tepat waktu</span>') : "") : '<span class="muted">–</span>') + (x.versi > 1 ? `<br><small class="muted">revisi v${x.versi}: ${esc(tgl(x.diunggahAt))}</small>` : "");
  const ST = { diajukan: ["Menunggu telaah", "b-warn"], revisi: ["Perlu revisi", "b-bad"], disetujui: ["Disetujui", "b-ok"] };
  const badge = s => { const x = ST[s] || ["Belum diunggah", "b-mute"]; return `<span class="badge ${x[1]}">${x[0]}</span>`; };
  const namaProdi = id => (Data.prodi(id) || {}).nama || id;
  const kodeProdi = id => (Data.prodi(id) || {}).kode || id;
  const kunciMk = (kode, nama) => (String(kode || "").trim() || String(nama || "").trim()).toLowerCase().replace(/\s+/g, " ");
  const tgl = s => { if (!s) return "-"; const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }); };
  const isKapusbangdik = ses => !!ses && (ses.jabatanKey === "kapusbangdik" || ses.jabatanKey === "admin");
  const skor = x => x.telaah ? x.telaah.skor : null;

  /* ---------- berkas: pilih (ke base64) dan buka (unduh dari server) ---------- */
  const MIME_OK = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"];
  function bacaBerkas(file) {
    return new Promise((ok, gagal) => {
      if (!file) return ok(null);
      /* Sebagian peramban/sistem operasi memberi MIME kosong atau "application/octet-stream" untuk DOCX/DOC,
       * sehingga jenis berkas ditentukan dari ekstensi bila MIME bawaan tidak dikenali. */
      const mimeEkst = /\.docx$/i.test(file.name) ? MIME_OK[1] : /\.doc$/i.test(file.name) ? MIME_OK[2] : /\.pdf$/i.test(file.name) ? MIME_OK[0] : "";
      const mime = MIME_OK.indexOf(file.type) >= 0 ? file.type : mimeEkst;
      if (MIME_OK.indexOf(mime) < 0) return gagal(new Error(`Berkas "${file.name}" bukan PDF atau Word.`));
      if (!file.size) return gagal(new Error(`Berkas "${file.name}" kosong (0 byte). Pilih berkas yang benar.`));
      if (file.size > 8 * 1024 * 1024) return gagal(new Error(`Berkas "${file.name}" berukuran ${(file.size / 1048576).toFixed(1).replace(".", ",")} MB, melebihi batas 8 MB. Kompres PDF terlebih dahulu.`));
      const r = new FileReader();
      r.onload = () => ok({ nama: file.name, mime, base64: String(r.result).split(",")[1] });
      r.onerror = () => gagal(new Error("Berkas tidak dapat dibaca."));
      r.readAsDataURL(file);
    });
  }
  async function bukaBerkas(params) {
    const ses = Session.get();
    toast("Menyiapkan berkas…", 2000);
    try {
      const q = Object.assign({ jenis: st.jenis }, params, Api.auth(ses));
      if (ses.role === "prodi") q.prodiId = ses.prodiId;
      if (ses.role === "dosen") q.mode = "dosen";
      const j = await Api.get(q);
      const bin = atob(j.base64), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const blob = new Blob([u8], { type: j.mime || "application/octet-stream" });
      if (/pdf/.test(j.mime)) { const w = window.open(URL.createObjectURL(blob), "_blank"); if (!w) M.download(j.nama, blob); }
      else M.download(j.nama, blob);
    } catch (e) { toast("Gagal membuka berkas: " + e.message, 5000); }
  }
  M.Berkas = { baca: bacaBerkas, buka: bukaBerkas };

  /* ---------- data ---------- */
  const st = { sem: C.semesterAktif, tab: 0, prodi: "", jenis: "rps" };
  async function ambil(action, extra) {
    const ses = Session.get(), q = Object.assign({ action, semester: st.sem, jenis: st.jenis }, extra || {}, Api.auth(ses));
    if (ses.role === "prodi") q.prodiId = ses.prodiId;
    if (ses.role === "dosen") q.mode = "dosen";
    const j = await Api.get(q);
    /* server versi lama mengabaikan parameter jenis dan mengirim data RPS: jangan tampilkan sebagai kontrak kuliah */
    if (action === "rpsList" && st.jenis !== "rps" && j.jenis !== st.jenis) throw new Error("Aksi 'rpsList' jenis " + st.jenis + " tidak dikenal server.");
    return j.data || [];
  }
  const kirim = body => Api.post(Object.assign(body, { jenis: st.jenis }, Api.auth()));
  function modal(html, lebar) {
    const bg = document.createElement("div"); bg.className = "modal-bg";
    bg.innerHTML = `<div class="modal" role="dialog" style="max-width:${lebar || 760}px;max-height:calc(100vh - 32px);overflow:auto">${html}</div>`;
    document.body.appendChild(bg); return bg;
  }
  const semPilih = () => `<label>Semester<select id="rSem">${C.semester.map(s => `<option value="${s.id}" ${s.id === st.sem ? "selected" : ""}>${esc(s.label)}${s.id === C.semesterAktif ? " (berjalan)" : ""}</option>`).join("")}</select></label>`;
  const catatanBlok = x => {
    const a = [];
    if (x.telaah && x.telaah.catatan) a.push(`<div class="flag"><span class="dot ${x.telaah.keputusan === "disetujui" ? "hijau" : "merah"}"></span><span><b>${esc(x.telaah.jabatan && x.telaah.jabatan !== "Admin" ? x.telaah.jabatan : "Ketua Program Studi")}</b> (${esc(tgl(x.telaah.waktu))}, versi ${x.telaah.versi}): ${esc(x.telaah.catatan)}</span></div>`);
    if (x.catatanKajur) a.push(`<div class="flag"><span class="dot kuning"></span><span><b>${esc(x.catatanKajur.jabatan)}</b> (${esc(tgl(x.catatanKajur.waktu))}): ${esc(x.catatanKajur.catatan)}</span></div>`);
    (x.catatanPimpinan || []).forEach(c => a.push(`<div class="flag"><span class="dot abu"></span><span><b>${esc(c.jabatan)}</b> (${esc(tgl(c.waktu))}): ${esc(c.catatan)}</span></div>`));
    return a.join("");
  };

  /* Masukan yang belum ditindaklanjuti dosen: keputusan "Perlu revisi" dari Ketua Program Studi, atau catatan
   * Ketua Jurusan/pimpinan yang ditulis setelah unggahan terakhir. Dosen menindaklanjuti dengan mengunggah versi baru. */
  const setelahUnggah = (c, x) => !!(c && c.catatan && (!x.diunggahAt || String(c.waktu || "") > String(x.diunggahAt)));
  const masukanBaru = x => !!x && !terkunci(x) && adaMasukan(x);
  /* Kunci: server mengirim terkunci (true/false); server versi lama tidak mengirimnya, sehingga tombol kunci tidak tampil */
  const terkunci = x => !!x && x.terkunci === true;
  const kunciBadge = x => terkunci(x) ? ' <span class="badge b-mute" title="Dosen tidak dapat mengubah dokumen ini">Terkunci</span>' : x && x.terkunci === false && x.status === "disetujui" ? ' <span class="badge b-warn" title="Dosen dapat mengunggah versi baru">Kunci dibuka</span>' : "";
  const adaMasukan = x => (x.status === "revisi" || setelahUnggah(x.catatanKajur, x) || (x.catatanPimpinan || []).some(c => setelahUnggah(c, x)));
  const LABEL_RIWAYAT = { unggah: "Diunggah", "ubah data": "Data diubah", disetujui: "Disetujui penelaah", "perlu revisi": "Dikembalikan untuk revisi", dikunci: "Dikunci", "kunci dibuka": "Kunci dibuka" };
  function lihatRiwayat(x) {
    const r = (x.riwayat || []).slice().reverse();
    const bg = modal(`<h2>Riwayat ${D().nama}</h2><p class="muted"><b>${esc(x.namaMk)}</b> · ${esc(namaProdi(x.prodiId))} · ${esc(x.namaDosen)}</p>
      ${r.length ? `<div class="tbl-wrap"><table><thead><tr><th>Waktu</th><th>Kegiatan</th><th class="num">Versi</th><th>Oleh</th></tr></thead><tbody>${r.map(h => `<tr><td>${esc(tgl(h.waktu))}</td><td>${esc(LABEL_RIWAYAT[h.aksi] || h.aksi)}</td><td class="num">${esc(h.versi || "")}</td><td>${esc(h.oleh || "")}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">Belum ada riwayat.</p>'}
      ${catatanBlok(x) ? `<h3 style="margin-top:12px">Masukan terakhir</h3>${catatanBlok(x)}` : ""}
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn ghost" id="hX">Tutup</button></div>`, 640);
    $("#hX", bg).onclick = () => bg.remove();
  }

  /* ================================================================ */
  async function view(jenis) {
    if (DOK[jenis]) st.jenis = jenis; else if (jenis !== undefined) st.jenis = "rps";
    const main = $("#main"), ses = Session.get();
    const judul = ses && ses.role === "dosen" ? `${D().Judul} Saya` : `Monitoring dan Evaluasi ${D().Judul}`;
    const pilihJenis = `<div class="seg no-print" id="rJenis" role="tablist" aria-label="Jenis dokumen" style="margin-top:8px">${Object.values(DOK).map(d => `<a role="tab" href="#/rps${d.id === "rps" ? "" : "/" + d.id}" class="${d.id === st.jenis ? "on" : ""}" aria-selected="${d.id === st.jenis}">${d.Judul}</a>`).join("")}</div>`;
    main.innerHTML = `<div class="pagehead"><div><h1>${judul}</h1><p>${D().panjang} diunggah dosen, ditelaah Ketua Program Studi (atau Ketua Jurusan bila pengampunya Ketua Program Studi), dan dipantau Ketua Jurusan serta Pusat Pengembangan Pendidikan.</p>${pilihJenis}</div></div><div id="rBody"><div class="card">Memuat…</div></div>`;
    const body = $("#rBody");
    if (!Api.enabled()) { body.innerHTML = `<div class="card empty">Monev ${D().nama} memerlukan server. Aplikasi sedang berjalan dalam mode lokal.</div>`; return; }
    if (!ses) { body.innerHTML = `<div class="card empty">Silakan <a href="#" id="rMasuk">masuk</a>. Dosen masuk dengan <b>NIDN</b> dan PIN (PIN awal 123456); pejabat dengan NIP dan PIN.</div>`; $("#rMasuk").onclick = e => { e.preventDefault(); M.loginModal(null, view); }; return; }
    try {
      if (ses.role === "dosen") return await viewDosen(body);
      if (ses.role === "prodi") return await viewKaprodi(body);
      return await viewMonitor(body);
    } catch (e) {
      /* tab tetap ditampilkan agar pengguna dapat berpindah ke tab lain walaupun satu tab gagal dimuat */
      const tabs = $("#rTabs", body);
      body.innerHTML = (tabs ? tabs.outerHTML : "") + gagalHtml(e);
      if (tabs) bindTabs(view);
    }
  }
  /* "Aksi ... tidak dikenal server" (Code.gs versi lama) atau "Semester tidak valid" (server sebelum perbaikan pesan) */
  const serverLama = e => /tidak dikenal server|^Aksi tidak dikenal|Semester tidak valid/i.test(e.message);
  const gagalHtml = e => `<div class="card empty">${serverLama(e) ? `<b>Fitur Monev ${D().Judul} belum aktif di server.</b><br>Tempel ulang <code>apps-script/Code.gs</code> ke Apps Script, jalankan <code>izinkanDrive</code> sekali, lalu Terapkan → Kelola deployment → Versi baru.` : "<b>Gagal memuat data.</b><br>" + esc(e.message)}</div>`;
  const isiTab = (el, fn) => fn(el).catch(e => { el.innerHTML = gagalHtml(e); });
  function bindSem(rerender) { const s = $("#rSem"); if (s) s.onchange = () => { st.sem = s.value; rerender(); }; }
  const tabsHtml = (labels) => `<div class="tabs no-print" id="rTabs">${labels.map((t, i) => `<button data-t="${i}" class="${i === st.tab ? "on" : ""}">${t}</button>`).join("")}</div>`;
  function bindTabs(rerender) { document.querySelectorAll("#rTabs button").forEach(b => b.onclick = () => { st.tab = +b.dataset.t; rerender(); }); }

  /* ---------------- DOSEN ---------------- */
  async function viewDosen(body) {
    const ses = Session.get();
    const [rps, mk] = await Promise.all([ambil("rpsList"), ambil("mkList").catch(() => [])]);
    const terunggah = k => rps.find(x => x.prodiId === k.prodiId && kunciMk(x.kodeMk, x.namaMk) === kunciMk(k.kodeMk, k.namaMk));
    const belum = mk.filter(k => !terunggah(k)), perbaiki = rps.filter(masukanBaru);
    const sem = Data.semester(st.sem) || {};
    body.innerHTML = `<div class="filters">${semPilih()}<div class="row" style="align-self:end"><button class="btn" id="rBaru">+ Unggah ${D().nama}</button></div></div>
      <div class="kpis">
        <div class="kpi"><div class="lbl">Mata kuliah Anda (SIAKAD)</div><div class="val">${mk.length}</div><div class="sub">${mk.length ? "sebagai pengampu" : "daftar belum diimpor Pusbangdik"}</div></div>
        <div class="kpi"><div class="lbl">${D().Nama} diunggah</div><div class="val">${rps.length}</div><div class="sub">${esc(sem.label || st.sem)}</div></div>
        <div class="kpi ${rps.filter(x => x.status === "disetujui").length === rps.length && rps.length ? "good" : ""}"><div class="lbl">Disetujui</div><div class="val">${rps.filter(x => x.status === "disetujui").length}</div><div class="sub">oleh penelaah</div></div>
        <div class="kpi ${rps.some(x => x.status === "revisi") ? "bad" : ""}"><div class="lbl">Perlu revisi</div><div class="val">${rps.filter(x => x.status === "revisi").length}</div><div class="sub">lihat catatan penelaah</div></div>
      </div>
      ${perbaiki.length ? `<div class="card" style="border-left:4px solid var(--red)"><h3>${D().Nama} yang perlu diperbaiki (${perbaiki.length})</h3><p class="hint">Ada masukan dari penelaah, Ketua Jurusan, atau pimpinan setelah unggahan terakhir Anda. Perbaiki ${D().nama} sesuai masukan, lalu klik <b>Unggah perbaikan</b>. Perbaikan menjadi versi baru dan otomatis diajukan kembali untuk ditelaah.</p>
        ${perbaiki.map(x => `<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><span><b>${esc(x.namaMk)}</b> <small class="muted">${esc(kodeProdi(x.prodiId))} · versi ${esc(x.versi)}</small> ${badge(x.status)}</span><button class="btn sm" data-ubah="${x.id}">Unggah perbaikan</button></div>${catatanBlok(x)}</div>`).join("")}</div>` : ""}
      ${belum.length ? `<div class="card"><h3>Mata kuliah yang belum memiliki ${D().nama} (${belum.length})</h3><p class="hint">Dari jadwal SIAKAD. Satu mata kuliah cukup satu ${D().nama} untuk setiap program studi. Bila diajar tim, cukup satu anggota tim (sebaiknya koordinator) yang mengunggah; ${D().nama} itu otomatis tampil bagi seluruh anggota tim, yang semuanya dapat melihat masukan penelaah dan mengunggah perbaikan.</p>
        <div class="tbl-wrap"><table><thead><tr><th>Program studi</th><th>Kode</th><th>Mata kuliah</th><th>sks</th><th>Dosen pengampu</th><th></th></tr></thead><tbody>
        ${belum.map((k, i) => `<tr><td>${esc(kodeProdi(k.prodiId))}</td><td>${esc(k.kodeMk)}</td><td>${esc(k.namaMk)}</td><td>${esc(k.sks)}</td><td>${esc(k.namaDosen)}</td><td><button class="btn sm" data-mk="${i}">Unggah ${D().nama}</button></td></tr>`).join("")}</tbody></table></div></div>` : ""}
      <div class="card"><h3>${D().Nama} yang telah diunggah</h3>${rps.length ? `<div class="tbl-wrap"><table><thead><tr><th>Mata kuliah</th><th>Program studi</th><th>Tanggal penyetoran</th><th>Status</th><th>${D().tplKolom}</th><th class="num">Skor telaah</th><th>Catatan</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${rps.map(x => `<tr><td><b>${esc(x.namaMk)}</b><br><small class="muted">${esc(x.kodeMk)} · ${esc(x.sks)} sks · semester ${esc(x.semesterMk || "-")}</small>${x.milikSendiri === false ? `<br><span class="badge b-kmk">Tim pengajar</span> <small class="muted">diunggah oleh ${esc(x.namaDosen)}</small>` : ""}</td><td>${esc(namaProdi(x.prodiId))}</td><td>${setorHtml(x)}</td><td>${badge(x.status)}${kunciBadge(x)}</td><td>${tplBadge(x)}</td><td class="num">${skor(x) === null ? "–" : fmt(skor(x), 1) + "%"}</td><td>${catatanBlok(x) || '<span class="muted">–</span>'}</td>
          <td class="no-print"><div class="row nowrap"><button class="btn sm ghost" data-lihat="${x.id}">Lihat</button>${terkunci(x) ? "" : `<button class="btn sm" data-ubah="${x.id}">${masukanBaru(x) ? "Unggah perbaikan" : "Perbarui"}</button>`}<button class="btn sm ghost" data-riwayat="${x.id}">Riwayat</button>${x.status !== "disetujui" && !terkunci(x) && x.milikSendiri !== false ? `<button class="btn sm danger" data-hapus="${x.id}">Hapus</button>` : ""}</div></td></tr>`).join("")}
        </tbody></table></div>${rps.some(terkunci) ? `<p class="hint">${D().Nama} berlabel <b>Terkunci</b> tidak dapat diubah. Bila berkasnya salah atau perlu diperbaiki, hubungi Ketua Program Studi (atau Ketua Jurusan bila pengampunya Ketua Program Studi) untuk membuka kunci.</p>` : ""}` : `<p class="muted">Belum ada ${D().nama} yang diunggah untuk semester ini.</p>`}</div>`;
    bindSem(view);
    const ulang = () => view();
    $("#rBaru").onclick = () => formUnggah(null, null, ulang);
    body.querySelectorAll("[data-mk]").forEach(b => b.onclick = () => formUnggah(null, belum[+b.dataset.mk], ulang));
    body.querySelectorAll("[data-ubah]").forEach(b => b.onclick = () => formUnggah(rps.find(x => x.id === b.dataset.ubah), null, ulang));
    body.querySelectorAll("[data-lihat]").forEach(b => b.onclick = () => bukaBerkas({ action: "rpsBerkas", id: b.dataset.lihat }));
    body.querySelectorAll("[data-riwayat]").forEach(b => b.onclick = () => lihatRiwayat(rps.find(x => x.id === b.dataset.riwayat)));
    body.querySelectorAll("[data-hapus]").forEach(b => b.onclick = async () => {
      if (!confirm(`Hapus data ${D().nama} ini? Berkas lama tetap tersimpan sebagai arsip di server.`)) return;
      try { await kirim({ action: "rpsHapus", id: b.dataset.hapus }); toast(`Data ${D().nama} dihapus.`); ulang(); } catch (e) { toast(e.message, 5000); }
    });
  }

  function formUnggah(x, mk, selesai) {
    const ses = Session.get(), awal = x || mk || {};
    const homeProdi = C.prodi.find(p => p.id === ses.homebase) ? ses.homebase : ((C.prodi.find(p => p.jurusan === ses.jurusan) || {}).id || "");
    const prodiSel = awal.prodiId || homeProdi;
    const cek = x ? (x.cekDosen || []) : [];
    const perbaikan = masukanBaru(x);
    const bg = modal(`<h2>${perbaikan ? `Unggah perbaikan ${D().nama}` : x ? `Perbarui ${D().nama}` : `Unggah ${D().nama}`}</h2>
      ${x && catatanBlok(x) ? `<div class="notice warn"><b>Masukan untuk ${D().nama} ini</b>${catatanBlok(x)}</div>` : ""}
      ${x ? `<p class="hint">Versi saat ini: v${esc(x.versi)}. Berkas baru disimpan sebagai v${(+x.versi || 0) + 1}; versi lama tetap diarsipkan. Setelah disimpan, ${D().nama} kembali berstatus <b>Menunggu telaah</b>.</p>` : ""}
      <div class="fgrid">
        <label class="field"><span>Program studi</span><select id="uProdi" ${x ? "disabled" : ""}>${C.jurusan.map(j => `<optgroup label="Jurusan ${esc(j)}">${C.prodi.filter(p => p.jurusan === j).map(p => `<option value="${p.id}" ${p.id === prodiSel ? "selected" : ""}>${esc(p.nama)}</option>`).join("")}</optgroup>`).join("")}</select></label>
        <label class="field"><span>Kode mata kuliah</span><input id="uKode" value="${esc(awal.kodeMk || "")}" maxlength="30"></label>
        <label class="field" style="grid-column:1/-1"><span>Nama mata kuliah</span><input id="uNama" value="${esc(awal.namaMk || "")}" maxlength="200"></label>
        <label class="field"><span>sks</span><input id="uSks" value="${esc(awal.sks || "")}" maxlength="10" placeholder="mis. 3 (2T+1P)"></label>
        <label class="field"><span>Semester mata kuliah</span><input id="uSmt" value="${esc(awal.semesterMk || "")}" maxlength="10" placeholder="mis. III"></label>
        <label class="field" style="grid-column:1/-1"><span>Tim dosen pengampu (opsional)</span><input id="uTim" value="${esc((x && x.dosenTim) || (mk && mk.namaDosen) || "")}" maxlength="500" placeholder="Pisahkan dengan ;"></label>
        <label class="field" style="grid-column:1/-1"><span>${perbaikan ? `Berkas ${D().nama} hasil perbaikan` : `Berkas ${D().nama}`} (PDF disarankan; Word; maks. 8 MB)${x && x.status !== "revisi" ? " — kosongkan bila hanya mengubah data" : ""}</span><input type="file" id="uFile" accept=".pdf,.docx,.doc,application/pdf"></label>
      </div>
      <details style="margin-top:10px" ${x ? "" : "open"}><summary><b>Periksa mandiri komponen ${D().nama}</b> <span class="hint">(opsional, membantu sebelum ditelaah)</span></summary>
        <div style="display:grid;gap:4px;margin-top:8px">${D().komponen.map((k, i) => `<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400"><input type="checkbox" data-c="${i}" style="width:auto;margin-top:3px" ${cek[i] ? "checked" : ""}><span>${i + 1}. ${esc(k.l)}${i < D().wajib ? "" : ' <span class="badge b-kmk">mutu</span>'}</span></label>`).join("")}</div></details>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn ghost" id="uX">Batal</button><button class="btn" id="uGo">${perbaikan ? "Unggah perbaikan dan ajukan telaah ulang" : x ? "Simpan dan ajukan telaah" : "Unggah dan ajukan telaah"}</button></div>`);
    $("#uX", bg).onclick = () => bg.remove();
    const salahIsi = (sel, m) => { const el = $(sel, bg); if (el) { el.setAttribute("aria-invalid", "true"); el.focus(); el.addEventListener("input", () => el.removeAttribute("aria-invalid"), { once: true }); el.addEventListener("change", () => el.removeAttribute("aria-invalid"), { once: true }); } toast(m, 5000); };
    $("#uGo", bg).onclick = async () => {
      const go = $("#uGo", bg);
      if (go.disabled) return;
      if ($("#uNama", bg).value.trim().length < 3) return salahIsi("#uNama", "Nama mata kuliah wajib diisi (minimal 3 huruf).");
      if (!x && !$("#uFile", bg).files[0]) return salahIsi("#uFile", `Pilih berkas ${D().nama} terlebih dahulu.`);
      if (x && x.status === "revisi" && !$("#uFile", bg).files[0]) return salahIsi("#uFile", `Pilih berkas ${D().nama} hasil perbaikan. ${D().Nama} yang dikembalikan untuk revisi harus diunggah ulang.`);
      go.disabled = true;
      try {
        const file = await bacaBerkas($("#uFile", bg).files[0]);
        const data = { action: "rpsUnggah", semester: st.sem, id: x ? x.id : "", prodiId: x ? x.prodiId : $("#uProdi", bg).value, kodeMk: $("#uKode", bg).value.trim(), namaMk: $("#uNama", bg).value.trim(),
          sks: $("#uSks", bg).value.trim(), semesterMk: $("#uSmt", bg).value.trim(), dosenTim: $("#uTim", bg).value.trim(), cekDosen: D().komponen.map((k, i) => $(`[data-c="${i}"]`, bg).checked), file };
        go.textContent = file ? "Mengunggah…" : "Menyimpan…";
        await kirim(data); bg.remove(); toast(`${D().Nama} tersimpan dan diajukan untuk ditelaah.`, 4500); selesai();
      } catch (e) { go.disabled = false; go.textContent = "Coba lagi"; toast(e.message, 6000); }
    };
  }

  /* ---------------- KETUA PROGRAM STUDI ---------------- */
  function cakupan(mk, rps) {
    /* gabungkan daftar mata kuliah SIAKAD dengan RPS yang diunggah (RPS tanpa padanan tetap ditampilkan) */
    const rows = mk.map(k => ({ mk: k, rps: rps.find(x => x.prodiId === k.prodiId && kunciMk(x.kodeMk, x.namaMk) === kunciMk(k.kodeMk, k.namaMk)) || null }));
    rps.forEach(x => { if (!rows.some(r => r.rps === x)) rows.push({ mk: null, rps: x }); });
    return rows;
  }
  function ringkas(rows) {
    const r = rows.map(x => x.rps).filter(Boolean), sk = r.map(skor).filter(v => v !== null);
    return { mk: rows.filter(x => x.mk).length, unggah: r.length, setuju: r.filter(x => x.status === "disetujui").length, revisi: r.filter(x => x.status === "revisi").length,
      tunggu: r.filter(x => x.status === "diajukan").length, tpl: r.filter(x => x.telaah && x.telaah.template === "sesuai").length, tplNilai: r.filter(x => x.telaah && TPL[x.telaah.template]).length,
      telat: r.filter(terlambat).length, belum: rows.filter(x => x.mk && !x.rps).length, skor: sk.length ? sk.reduce((a, b) => a + b, 0) / sk.length : null };
  }
  async function viewKaprodi(body) {
    const ses = Session.get();
    const tabs = [`Telaah ${D().nama}`, "Daftar dosen"];
    if (st.tab >= tabs.length) st.tab = 0;
    if (st.tab === 1) { body.innerHTML = tabsHtml(tabs) + `<div id="rIsi"></div>`; bindTabs(view); return isiTab($("#rIsi"), viewDosenList); }
    const [rps, mk] = await Promise.all([ambil("rpsList"), ambil("mkList").catch(() => [])]);
    /* urutan kerja: menunggu telaah (termasuk unggahan perbaikan) lebih dulu, lalu perlu revisi, belum diunggah, disetujui */
    const urut = { diajukan: 0, revisi: 1, "": 2, disetujui: 3 };
    const rows = cakupan(mk, rps).sort((a, b) => urut[(a.rps && a.rps.status) || ""] - urut[(b.rps && b.rps.status) || ""]), s = ringkas(rows);
    body.innerHTML = tabsHtml(tabs) + `<div class="filters">${semPilih()}</div>
      ${kpiRingkas(s)}
      <div class="card"><h3>${D().Nama} ${esc(namaProdi(ses.prodiId))}</h3><p class="hint">Verifikasi setiap ${D().nama} terhadap ${D().komponen.length} komponen dan ${D().tplNama}, lalu validasi dengan <b>Setujui</b> atau <b>Perlu revisi</b>. "Perlu revisi" mengembalikan ${D().nama} kepada dosen beserta catatan Anda; perbaikan dosen masuk kembali sebagai versi baru berstatus Menunggu telaah. ${D().Nama} yang Anda ampu atau kembangkan sendiri ditelaah Ketua Jurusan.</p>
        ${tabelRps(rows, x => !x.penelaahKajur)}</div>`;
    bindTabs(view); bindSem(view); bindAksi(body, rows, view);
  }
  const kpiRingkas = s => `<div class="kpis">
      <div class="kpi"><div class="lbl">Mata kuliah berjalan</div><div class="val">${s.mk || "–"}</div><div class="sub">${s.mk ? "dari jadwal SIAKAD" : "daftar belum diimpor"}</div></div>
      <div class="kpi"><div class="lbl">${D().Nama} diunggah</div><div class="val">${s.unggah}</div><div class="sub">${s.mk ? fmt(s.unggah / s.mk * 100, 1) + "% dari mata kuliah" : ""}</div></div>
      <div class="kpi ${s.mk && s.setuju >= s.mk ? "good" : ""}"><div class="lbl">Disetujui</div><div class="val">${s.setuju}</div><div class="sub">${s.mk ? fmt(s.setuju / s.mk * 100, 1) + "% dari mata kuliah" : ""}</div></div>
      <div class="kpi ${s.tunggu ? "warn" : ""}"><div class="lbl">Menunggu telaah</div><div class="val">${s.tunggu}</div><div class="sub">perlu ditelaah</div></div>
      <div class="kpi ${s.revisi ? "bad" : ""}"><div class="lbl">Perlu revisi</div><div class="val">${s.revisi}</div><div class="sub">menunggu perbaikan dosen</div></div>
      <div class="kpi ${s.belum ? "bad" : ""}"><div class="lbl">Belum diunggah</div><div class="val">${s.mk ? s.belum : "–"}</div><div class="sub">mata kuliah tanpa ${D().nama}</div></div>
      <div class="kpi ${s.tplNilai && s.tpl < s.tplNilai ? "warn" : s.tplNilai ? "good" : ""}"><div class="lbl">${D().tplKpi}</div><div class="val">${s.tplNilai ? fmt(s.tpl / s.tplNilai * 100, 1) + "%" : "–"}</div><div class="sub">${s.tpl} dari ${s.tplNilai} ${D().nama} yang dinilai</div></div>
      ${batasSetor() ? `<div class="kpi ${s.telat ? "bad" : "good"}"><div class="lbl">Disetor terlambat</div><div class="val">${s.telat}</div><div class="sub">batas ${esc(tgl(batasSetor()))}</div></div>` : ""}
      <div class="kpi"><div class="lbl">Rata-rata skor telaah</div><div class="val">${s.skor === null ? "–" : fmt(s.skor, 1) + "%"}</div><div class="sub">${D().komponen.length} komponen</div></div></div>`;
  /* telaah: fungsi (x => boleh menelaah x) atau false; dokumen yang diampu Ketua Program Studi ditelaah Ketua Jurusan */
  function tabelRps(rows, telaah, catat) {
    if (!rows.length) return `<p class="muted">Belum ada mata kuliah maupun ${D().nama} untuk semester ini.</p>`;
    return `<div class="tbl-wrap"><table><thead><tr><th>Mata kuliah</th><th>Dosen</th><th>Tanggal penyetoran</th><th>Status</th><th>${D().tplKolom}</th><th class="num">Skor</th><th>Catatan</th><th class="no-print">Aksi</th></tr></thead><tbody>
      ${rows.map((r, i) => { const x = r.rps, k = r.mk || x; return `<tr><td><b>${esc(k.namaMk)}</b><br><small class="muted">${esc(kodeProdi(k.prodiId))} · ${esc(k.kodeMk)} · ${esc(k.sks)} sks${k.semesterMk ? " · smt " + esc(k.semesterMk) : ""}${r.mk ? "" : " · di luar daftar SIAKAD"}</small></td>
        <td>${esc(x ? x.namaDosen : (r.mk.namaDosen || "-"))}${x && x.dosenTim ? `<br><small class="muted">${esc(x.dosenTim)}</small>` : ""}</td><td>${setorHtml(x)}</td><td>${badge(x && x.status)}${kunciBadge(x)}${x && x.status === "diajukan" && x.telaah ? `<br><small class="muted">perbaikan v${esc(x.versi)}</small>` : ""}${terkunci(x) && adaMasukan(x) ? '<br><small class="muted">ada masukan baru; buka kunci bila perlu diperbaiki</small>' : ""}</td><td>${tplBadge(x)}</td>
        <td class="num">${x && skor(x) !== null ? fmt(skor(x), 1) + "%" : "–"}</td><td>${x ? catatanBlok(x) || '<span class="muted">–</span>' : ""}</td>
        <td class="no-print">${x ? `<div class="row nowrap"><button class="btn sm ghost" data-lihat="${x.id}">Lihat</button>${telaah && telaah(x) ? `<button class="btn sm" data-telaah="${i}">${x.status === "diajukan" && x.telaah ? "Telaah ulang" : x.status === "disetujui" ? "Ubah keputusan" : "Telaah"}</button>${terkunci(x) ? `<button class="btn sm ghost" data-kunci="${i}">Buka kunci</button>` : x.terkunci === false && x.status !== "revisi" ? `<button class="btn sm ghost" data-kunci="${i}">Kunci</button>` : ""}` : x.penelaahKajur ? '<span class="badge b-kmk">Ditelaah Ketua Jurusan</span>' : ""}${catat ? `<button class="btn sm ghost" data-catat="${i}">Masukan</button>` : ""}<button class="btn sm ghost" data-riwayat="${i}">Riwayat</button></div>` : ""}</td></tr>`; }).join("")}
      </tbody></table></div>`;
  }
  function bindAksi(body, rows, ulang) {
    body.querySelectorAll("[data-lihat]").forEach(b => b.onclick = () => bukaBerkas({ action: "rpsBerkas", id: b.dataset.lihat }));
    body.querySelectorAll("[data-telaah]").forEach(b => b.onclick = () => formTelaah(rows[+b.dataset.telaah].rps, ulang));
    body.querySelectorAll("[data-kunci]").forEach(b => b.onclick = () => ubahKunci(rows[+b.dataset.kunci].rps, ulang));
    body.querySelectorAll("[data-catat]").forEach(b => b.onclick = () => formCatatan(rows[+b.dataset.catat].rps, ulang));
    body.querySelectorAll("[data-riwayat]").forEach(b => b.onclick = () => lihatRiwayat(rows[+b.dataset.riwayat].rps));
  }
  async function ubahKunci(x, selesai) {
    const kunci = !terkunci(x);
    if (!confirm(kunci ? `Kunci ${D().nama} ${x.namaMk}? Dosen tidak dapat mengubah atau menghapusnya sampai kunci dibuka.`
      : `Buka kunci ${D().nama} ${x.namaMk}? Dosen dapat mengunggah versi baru, dan setelah itu ${D().nama} perlu ditelaah lagi.`)) return;
    try { await kirim({ action: "rpsKunci", id: x.id, prodiId: x.prodiId, kunci }); toast(kunci ? `${D().Nama} dikunci.` : `Kunci dibuka. Sampaikan kepada dosen agar mengunggah berkas yang benar.`, 4500); selesai(); }
    catch (e) { toast(e.message, 5000); }
  }
  function formTelaah(x, selesai) {
    const awal = x.telaah && x.telaah.cek && x.telaah.cek.length ? x.telaah.cek : (x.cekDosen || []);
    const bg = modal(`<h2>Telaah ${D().nama}</h2><p class="muted"><b>${esc(x.namaMk)}</b> · ${esc(x.namaDosen)} · versi ${x.versi} (${esc(tgl(x.diunggahAt))})</p>
      ${x.telaah && x.telaah.versi !== x.versi ? `<div class="notice info">Ini <b>unggahan perbaikan versi ${esc(x.versi)}</b>. Telaah sebelumnya pada versi ${esc(x.telaah.versi)} (${esc(x.telaah.keputusan === "disetujui" ? "disetujui" : "perlu revisi")}). Periksa apakah masukan berikut sudah ditindaklanjuti.</div>` : ""}
      ${catatanBlok(x) ? `<div style="margin:6px 0">${catatanBlok(x)}</div>` : ""}
      <p class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm ghost" id="tLihat">Buka berkas ${D().nama}</button>${KR.templateObeUrl && st.jenis === "rps" ? `<a class="btn sm ghost" href="${esc(KR.templateObeUrl)}" target="_blank" rel="noopener">Buka Template RPS OBE</a>` : ""}<span class="hint">Tanggal penyetoran: ${setorHtml(x)}</span></p>
      <div class="field"><span>${D().tplLabel}</span>
        <div class="seg" id="tTpl" style="margin-top:4px">${Object.keys(TPL).map(k => `<button type="button" data-v="${k}" class="${x.telaah && x.telaah.template === k ? "on" : ""}">${TPL[k][0]}</button>`).join("")}</div></div>
      <p class="hint">Centang komponen yang <b>terpenuhi</b>. ${D().hintKomponen} Centang awal berasal dari ${x.telaah ? "telaah sebelumnya" : "periksa mandiri dosen"}.</p>
      <div style="display:grid;gap:4px">${D().komponen.map((k, i) => `<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400"><input type="checkbox" data-c="${i}" style="width:auto;margin-top:3px" ${awal[i] ? "checked" : ""}><span>${i + 1}. ${esc(k.l)}${i < D().wajib ? "" : ' <span class="badge b-kmk">mutu</span>'}</span></label>`).join("")}</div>
      <p id="tSkor" class="hint"></p>
      <label class="field"><span>Catatan untuk dosen (wajib bila perlu revisi)</span><textarea id="tCat" rows="4">${esc(x.telaah ? x.telaah.catatan : "")}</textarea></label>
      <p class="hint"><b>Setujui</b> sekaligus mengunci ${D().nama} sehingga dosen tidak dapat mengubahnya. <b>Perlu revisi</b> membuka kunci dan mengembalikannya kepada dosen.</p>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn ghost" id="tX">Batal</button><button class="btn danger" id="tRev">Perlu revisi</button><button class="btn" id="tOk">Setujui</button></div>`);
    let tpl = x.telaah ? x.telaah.template || "" : "";
    bg.querySelectorAll("#tTpl button").forEach(b => b.onclick = () => { tpl = b.dataset.v; bg.querySelectorAll("#tTpl button").forEach(c => c.classList.toggle("on", c === b)); });
    const boxes = [...bg.querySelectorAll("[data-c]")];
    const hitung = () => { const n = boxes.filter(b => b.checked).length, w = boxes.slice(0, D().wajib).filter(b => b.checked).length; $("#tSkor", bg).innerHTML = `Skor: <b>${fmt(n / boxes.length * 100, 1)}%</b> (${n}/${boxes.length}); komponen minimal terpenuhi ${w}/${D().wajib}.`; };
    boxes.forEach(b => b.onchange = hitung); hitung();
    $("#tLihat", bg).onclick = () => bukaBerkas({ action: "rpsBerkas", id: x.id });
    $("#tX", bg).onclick = () => bg.remove();
    const simpan = async keputusan => {
      const cek = boxes.map(b => b.checked), catatan = $("#tCat", bg).value.trim();
      if (!tpl) return toast(`Pilih penilaian kesesuaian dengan ${D().tplNama}.`);
      if (keputusan === "revisi" && catatan.length < 5) return toast("Tuliskan catatan perbaikan untuk dosen.");
      if (keputusan === "disetujui" && tpl === "tidak" && !confirm(`${D().Nama} dinilai tidak sesuai ${D().tplNama}. Tetap setujui?`)) return;
      if (keputusan === "disetujui" && cek.slice(0, D().wajib).some(v => !v) && !confirm(`Ada komponen minimal ${D().nama} yang belum terpenuhi. Tetap setujui?`)) return;
      try { await kirim({ action: "rpsTelaah", id: x.id, prodiId: x.prodiId, template: tpl, cek, keputusan, catatan }); bg.remove(); toast(keputusan === "disetujui" ? `${D().Nama} disetujui dan dikunci.` : `${D().Nama} dikembalikan kepada dosen untuk direvisi.`); selesai(); }
      catch (e) { toast(e.message, 5000); }
    };
    $("#tOk", bg).onclick = () => simpan("disetujui"); $("#tRev", bg).onclick = () => simpan("revisi");
  }
  function formCatatan(x, selesai) {
    const ses = Session.get();
    const lama = ses.role === "kajur" ? (x.catatanKajur || {}).catatan : ((x.catatanPimpinan || []).find(c => c.jabatanKey === ses.jabatanKey) || {}).catatan;
    const bg = modal(`<h2>Masukan ${esc(ses.jabatan || "")}</h2><p class="muted"><b>${esc(x.namaMk)}</b> · ${esc(namaProdi(x.prodiId))} · ${esc(x.namaDosen)}</p>${catatanBlok(x)}
      <p class="hint" style="margin-top:8px">Masukan Anda tampil pada halaman "${D().Judul} Saya" dosen pengampu sebagai ${D().nama} yang perlu diperbaiki, sehingga dosen dapat mengunggah perbaikan. ${terkunci(x) ? `<b>${D().Nama} ini terkunci</b>: masukan Anda tetap terbaca, tetapi dosen baru dapat mengunggah perbaikan setelah penelaah membuka kunci. ` : ""}Keputusan Disetujui/Perlu revisi ditetapkan Ketua Program Studi, atau Ketua Jurusan bila pengampunya Ketua Program Studi.</p>
      <label class="field" style="margin-top:8px"><span>Masukan Anda untuk dosen dan Ketua Program Studi (kosongkan untuk menghapus)</span><textarea id="cIsi" rows="4">${esc(lama || "")}</textarea></label>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn ghost" id="cX">Batal</button><button class="btn" id="cGo">Simpan catatan</button></div>`, 640);
    $("#cX", bg).onclick = () => bg.remove();
    $("#cGo", bg).onclick = async () => { try { await kirim({ action: "rpsCatatan", id: x.id, catatan: $("#cIsi", bg).value }); bg.remove(); toast("Masukan tersimpan dan tampil pada halaman dosen."); selesai(); } catch (e) { toast(e.message, 5000); } };
  }

  /* ---------------- KETUA JURUSAN / PIMPINAN ---------------- */
  async function viewMonitor(body) {
    const ses = Session.get(), kb = isKapusbangdik(ses);
    const tabs = ["Rekap program studi", `Daftar ${D().nama}`, "Daftar dosen"].concat(kb ? ["Mata kuliah (SIAKAD)"] : []);
    if (st.tab >= tabs.length) st.tab = 0;
    if (st.tab === 2) { body.innerHTML = tabsHtml(tabs) + `<div id="rIsi"></div>`; bindTabs(view); return isiTab($("#rIsi"), viewDosenList); }
    if (st.tab === 3) { body.innerHTML = tabsHtml(tabs) + `<div class="filters">${semPilih()}</div><div id="rIsi"></div>`; bindTabs(view); bindSem(view); return isiTab($("#rIsi"), viewMk); }
    const [rps, mk] = await Promise.all([ambil("rpsList"), ambil("mkList").catch(() => [])]);
    const jurKunci = ses.role === "kajur" ? ses.jurusan : "";
    const prodi = C.prodi.filter(p => !jurKunci || p.jurusan === jurKunci);
    const per = prodi.map(p => { const rows = cakupan(mk.filter(k => k.prodiId === p.id), rps.filter(x => x.prodiId === p.id)); return { p, rows, s: ringkas(rows) }; });
    const semua = cakupan(mk.filter(k => prodi.some(p => p.id === k.prodiId)), rps), s = ringkas(semua);
    if (st.tab === 1) {
      const pilih = per.find(x => x.p.id === st.prodi) || per[0];
      body.innerHTML = tabsHtml(tabs) + `<div class="filters">${semPilih()}<label>Program studi<select id="rProdi">${per.map(x => `<option value="${x.p.id}" ${x === pilih ? "selected" : ""}>${esc(x.p.nama)} (${x.s.unggah})</option>`).join("")}</select></label></div>
        ${kpiRingkas(pilih.s)}<div class="card"><h3>${esc(pilih.p.nama)}</h3>${tabelRps(pilih.rows, ses.role === "kajur" ? (x => x.penelaahKajur) : false, true)}</div>`;
      bindTabs(view); bindSem(view); $("#rProdi").onchange = e => { st.prodi = e.target.value; view(); }; bindAksi(body, pilih.rows, view); return;
    }
    /* kepatuhan per komponen dari RPS yang sudah ditelaah */
    const ditelaah = semua.map(r => r.rps).filter(x => x && x.telaah && x.telaah.cek);
    const komp = D().komponen.map((k, i) => ({ k, pct: ditelaah.length ? ditelaah.filter(x => x.telaah.cek[i]).length / ditelaah.length * 100 : null }));
    const tugasKajur = ses.role === "kajur" ? semua.map(r => r.rps).filter(x => x && x.penelaahKajur && x.status === "diajukan") : [];
    body.innerHTML = tabsHtml(tabs) + `<div class="filters">${semPilih()}<div class="row" style="align-self:end"><button class="btn ghost" id="rXlsx">Unduh rekap (XLSX)</button></div></div>
      ${tugasKajur.length ? `<div class="notice warn"><b>${tugasKajur.length} ${D().nama} menunggu telaah Anda.</b> ${D().Nama} yang diampu Ketua Program Studi ditelaah Ketua Jurusan: ${tugasKajur.map(x => esc(x.namaMk) + " (" + esc(kodeProdi(x.prodiId)) + ")").join(", ")}. Buka tab <b>Daftar ${D().nama}</b>, pilih program studinya, lalu tekan <b>Telaah</b>.</div>` : ""}
      ${kpiRingkas(s)}
      <div class="grid g2"><div class="card"><h3>Status ${D().nama} per program studi</h3><div class="chart tall"><canvas id="rCh"></canvas></div></div>
        <div class="card"><h3>Pemenuhan komponen ${D().nama}</h3><p class="hint">Persentase ${D().nama} yang memenuhi tiap komponen, dari ${ditelaah.length} ${D().nama} yang telah ditelaah.</p>
        ${komp.map((x, i) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span>${i + 1}. ${esc(x.k.k)}${i < D().wajib ? "" : " (mutu)"}</span><b>${x.pct === null ? "–" : fmt(x.pct, 1) + "%"}</b></div>
          <div style="height:7px;background:var(--line);border-radius:5px;overflow:hidden"><div style="height:100%;width:${x.pct || 0}%;background:${x.pct >= 90 ? "var(--green)" : x.pct >= 70 ? "var(--amber)" : "var(--red)"}"></div></div></div>`).join("")}</div></div>
      <div class="card"><h3>Rekap per program studi</h3><div class="tbl-wrap"><table><thead><tr><th>Program studi</th><th class="num">Mata kuliah</th><th class="num">Diunggah</th><th class="num">Disetujui</th><th class="num">Menunggu</th><th class="num">Revisi</th><th class="num">Belum</th><th class="num">${D().tplKpi}</th>${batasSetor() ? '<th class="num">Terlambat</th>' : ""}<th class="num">Cakupan disetujui</th><th class="num">Skor rata-rata</th></tr></thead><tbody>
        ${per.map(x => `<tr><td><a href="#" data-pr="${x.p.id}">${esc(x.p.nama)}</a></td><td class="num">${x.s.mk || "–"}</td><td class="num">${x.s.unggah}</td><td class="num">${x.s.setuju}</td><td class="num">${x.s.tunggu}</td><td class="num">${x.s.revisi}</td><td class="num">${x.s.mk ? x.s.belum : "–"}</td><td class="num">${x.s.tplNilai ? x.s.tpl + "/" + x.s.tplNilai : "–"}</td>${batasSetor() ? `<td class="num">${x.s.telat}</td>` : ""}
          <td class="num">${x.s.mk ? `<span class="badge ${x.s.setuju / x.s.mk >= 1 ? "b-ok" : x.s.setuju / x.s.mk >= 0.7 ? "b-warn" : "b-bad"}">${fmt(x.s.setuju / x.s.mk * 100, 1)}%</span>` : "–"}</td><td class="num">${x.s.skor === null ? "–" : fmt(x.s.skor, 1) + "%"}</td></tr>`).join("")}
      </tbody></table></div><p class="hint">Cakupan = ${D().nama} disetujui ÷ mata kuliah berjalan menurut SIAKAD. Klik nama program studi untuk melihat daftar ${D().nama} program studi tersebut.</p></div>`;
    bindTabs(view); bindSem(view);
    body.querySelectorAll("[data-pr]").forEach(a => a.onclick = e => { e.preventDefault(); st.prodi = a.dataset.pr; st.tab = 1; view(); });
    $("#rXlsx").onclick = () => unduhRekap(per);
    gambar(per);
  }
  let chart = null;
  function gambar(per) {
    if (chart) { chart.destroy(); chart = null; }
    const el = $("#rCh"); if (!el || !window.Chart) return;
    const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    chart = new Chart(el, { type: "bar", data: { labels: per.map(x => x.p.kode), datasets: [
      { label: "Disetujui", data: per.map(x => x.s.setuju), backgroundColor: css("--green"), stack: "a" },
      { label: "Menunggu telaah", data: per.map(x => x.s.tunggu), backgroundColor: css("--amber"), stack: "a" },
      { label: "Perlu revisi", data: per.map(x => x.s.revisi), backgroundColor: css("--red"), stack: "a" },
      { label: "Belum diunggah", data: per.map(x => x.s.mk ? x.s.belum : 0), backgroundColor: css("--ink-3"), stack: "a" }] },
      options: { indexAxis: "y", maintainAspectRatio: false, scales: { x: { stacked: true, beginAtZero: true }, y: { stacked: true, ticks: { font: { weight: 600 } } } },
        plugins: { legend: { position: "bottom" }, tooltip: { callbacks: { title: it => { const p = per[it[0].dataIndex].p; return p.kode + " — " + p.nama; } } } } } });
  }
  function unduhRekap(per) {
    const sem = (Data.semester(st.sem) || {}).label || st.sem;
    const rekap = [["Program studi", "Kode", "Jurusan", "Jenjang", "Mata kuliah berjalan", `${D().Nama} diunggah`, "Disetujui", "Menunggu telaah", "Perlu revisi", "Belum diunggah", D().tplKpi, `${D().Nama} dinilai (${D().tplKolom})`, "Disetor terlambat", "Cakupan disetujui (%)", "Skor telaah rata-rata (%)"]]
      .concat(per.map(x => [x.p.nama, x.p.kode, x.p.jurusan, x.p.jenjang, x.s.mk, x.s.unggah, x.s.setuju, x.s.tunggu, x.s.revisi, x.s.mk ? x.s.belum : "", x.s.tpl, x.s.tplNilai, batasSetor() ? x.s.telat : "", x.s.mk ? Math.round(x.s.setuju / x.s.mk * 1000) / 10 : "", x.s.skor === null ? "" : Math.round(x.s.skor * 10) / 10]));
    const rinci = [["Program studi", "Kode MK", "Mata kuliah", "sks", "Semester MK", "Dosen", "Status", "Tanggal penyetoran", "Versi", "Unggahan terakhir", `Kesesuaian (${D().tplKolom})`, "Skor telaah (%)"].concat(D().komponen.map((k, i) => "K" + (i + 1) + " " + k.k)).concat(["Penelaah", "Catatan penelaah"])];
    per.forEach(x => x.rows.forEach(r => { const y = r.rps, k = r.mk || y;
      rinci.push([x.p.nama, k.kodeMk, k.namaMk, k.sks, k.semesterMk, y ? y.namaDosen : (r.mk.namaDosen || ""), y ? (ST[y.status] || [""])[0] : "Belum diunggah", y && y.disetorAt ? tgl(y.disetorAt) + (terlambat(y) ? " (terlambat)" : "") : "", y ? y.versi : "", y ? tgl(y.diunggahAt) : "", y && y.telaah && TPL[y.telaah.template] ? TPL[y.telaah.template][0] : "", y && skor(y) !== null ? skor(y) : ""]
        .concat(D().komponen.map((c, i) => y && y.telaah ? (y.telaah.cek[i] ? "Ya" : "Tidak") : "")).concat([y && y.telaah ? y.telaah.jabatan || "" : y && y.penelaahKajur ? "Ketua Jurusan" : "", y && y.telaah ? y.telaah.catatan : ""])); }));
    M.toXlsx([{ name: "Rekap", rows: rekap }, { name: `Rincian ${D().nama}`, rows: rinci }]).then(b => M.download(`${D().berkasXlsx}_${st.sem}.xlsx`, b));
    toast("Rekap " + sem + " sedang disusun…");
  }

  /* ---------------- DAFTAR DOSEN ---------------- */
  async function viewDosenList(el) {
    const ses = Session.get();
    el.innerHTML = `<div class="card">Memuat…</div>`;
    const q = Object.assign({ action: "dosenList" }, Api.auth(ses)); if (ses.role === "prodi") q.prodiId = ses.prodiId;
    const j = await Api.get(q), list = (j.data || []).sort((a, b) => a.nama.localeCompare(b.nama));
    const jur = j.jurusan || "";
    const hbLabel = h => C.jurusan.indexOf(h) >= 0 ? "Jurusan " + h : namaProdi(h);
    const opsiHb = C.jurusan.filter(x => !jur || x === jur).map(x => `<option value="${esc(x)}">Jurusan ${esc(x)}</option>` + C.prodi.filter(p => p.jurusan === x).map(p => `<option value="${p.id}">— ${esc(p.nama)}</option>`).join("")).join("");
    el.innerHTML = `<div class="card"><h3>Daftar dosen${jur ? " Jurusan " + esc(jur) : ""} (${list.length})</h3>
      <p class="hint">Dosen masuk dengan <b>NIDN</b> (atau NUPTK/NIDK bila belum memiliki NIDN) dan PIN awal <b>123456</b>, yang wajib diganti pada login pertama karena NIDN bersifat publik. Dosen yang lupa PIN menghubungi Pusbangdik (reset PIN hanya oleh Kapusbangdik). Data dosen hanya tersimpan di server, tidak di repositori aplikasi.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:10px"><button class="btn" id="dTambah">+ Tambah dosen</button><button class="btn ghost" id="dTempel">Tempel daftar dari Excel</button></div>
      ${list.length ? `<div class="tbl-wrap"><table><thead><tr><th>NIDN</th><th>Nama</th><th>Homebase</th><th>PIN</th><th>Status</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${list.map((d, i) => `<tr><td>${esc(d.nidn)}</td><td>${esc(d.nama)}</td><td>${esc(hbLabel(d.homebase))}</td><td>${d.pinAwal ? '<span class="badge b-warn">PIN awal</span>' : '<span class="badge b-ok">Sudah diganti</span>'}</td><td>${d.aktif ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-mute">Nonaktif</span>'}</td>
          <td class="no-print"><div class="row nowrap"><button class="btn sm ghost" data-ed="${i}">Ubah</button>${isKapusbangdik(ses) ? `<button class="btn sm ghost" data-rp="${i}">Reset PIN</button>` : ""}</div></td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">Belum ada dosen terdaftar.</p>`}</div>`;
    const simpan = async data => { const b = Object.assign({ action: "dosenSimpan", data }, ses.role === "prodi" ? { prodiId: ses.prodiId } : {}); const r = await kirim(b); toast(`${r.baru} dosen baru, ${r.ubah} diperbarui${r.tolak.length ? ", " + r.tolak.length + " ditolak" : ""}.`, 5000); if (r.tolak.length) alert("Baris yang ditolak:\n" + r.tolak.join("\n")); viewDosenList(el); };
    const form = d => {
      const bg = modal(`<h2>${d ? "Ubah data dosen" : "Tambah dosen"}</h2>
        <label class="field"><span>NIDN</span><input id="fN" inputmode="numeric" value="${esc(d ? d.nidn : "")}" ${d ? "disabled" : ""}></label>
        <label class="field" style="margin-top:8px"><span>Nama lengkap dengan gelar</span><input id="fNm" value="${esc(d ? d.nama : "")}"></label>
        <label class="field" style="margin-top:8px"><span>Homebase</span><select id="fH">${opsiHb}</select></label>
        <label style="display:flex;gap:8px;margin-top:10px;font-weight:400"><input type="checkbox" id="fA" style="width:auto" ${!d || d.aktif ? "checked" : ""}> Aktif (dapat login)</label>
        <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn ghost" id="fX">Batal</button><button class="btn" id="fGo">Simpan</button></div>`, 520);
      if (d) $("#fH", bg).value = d.homebase;
      $("#fX", bg).onclick = () => bg.remove();
      $("#fGo", bg).onclick = async () => { try { await simpan([{ nidn: d ? d.nidn : $("#fN", bg).value, nama: $("#fNm", bg).value, homebase: $("#fH", bg).value, aktif: $("#fA", bg).checked }]); bg.remove(); } catch (e) { toast(e.message, 5000); } };
    };
    $("#dTambah").onclick = () => form(null);
    el.querySelectorAll("[data-ed]").forEach(b => b.onclick = () => form(list[+b.dataset.ed]));
    el.querySelectorAll("[data-rp]").forEach(b => b.onclick = async () => {
      const d = list[+b.dataset.rp]; if (!confirm(`Kembalikan PIN ${d.nama} ke PIN awal 123456?`)) return;
      try { await kirim(Object.assign({ action: "dosenResetPin", nidn: d.nidn }, ses.role === "prodi" ? { prodiId: ses.prodiId } : {})); toast("PIN dikembalikan ke 123456; dosen wajib menggantinya saat login."); viewDosenList(el); } catch (e) { toast(e.message, 5000); }
    });
    $("#dTempel").onclick = () => {
      const bg = modal(`<h2>Tempel daftar dosen</h2><p class="hint">Salin dari Excel tiga kolom: <b>NIDN</b> · <b>Nama</b> · <b>Homebase</b> (nama jurusan, mis. "Gizi", atau kode/ID program studi, mis. "DGZ"). Baris judul dan baris tanpa NIDN diabaikan.${jur ? " Homebase harus di Jurusan " + esc(jur) + "." : ""}</p>
        <textarea id="pT" rows="12" style="width:100%" placeholder="0901018001&#9;Nama Dosen, S.Gz., M.Gizi&#9;Gizi"></textarea><p class="hint" id="pInfo"></p>
        <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost" id="pX">Batal</button><button class="btn" id="pGo">Simpan</button></div>`, 720);
      const parse = () => $("#pT", bg).value.split(/\r?\n/).map(l => l.split("\t").map(s => s.trim())).filter(c => /^\d{10,18}$/.test((c[0] || "").replace(/\s+/g, "")))
        .map(c => { const h = c[2] || jur, p = C.prodi.find(x => x.kode === h.toUpperCase() || x.id === h || x.nama.toLowerCase() === h.toLowerCase()); return { nidn: c[0].replace(/\s+/g, ""), nama: c[1] || "", homebase: p ? p.id : (C.jurusan.find(x => x.toLowerCase() === h.toLowerCase()) || h) }; });
      $("#pT", bg).oninput = () => { $("#pInfo", bg).textContent = parse().length + " baris dosen terbaca."; };
      $("#pX", bg).onclick = () => bg.remove();
      $("#pGo", bg).onclick = async () => { const d = parse(); if (!d.length) return toast("Tidak ada baris dengan NIDN."); try { await simpan(d); bg.remove(); } catch (e) { toast(e.message, 5000); } };
    };
  }

  /* ---------------- MATA KULIAH BERJALAN (Kapusbangdik) ---------------- */
  async function viewMk(el) {
    const mk = await ambil("mkList");
    const per = C.prodi.map(p => ({ p, n: mk.filter(k => k.prodiId === p.id).length }));
    el.innerHTML = `<div class="card"><h3>Mata kuliah berjalan ${esc((Data.semester(st.sem) || {}).label || "")} (${mk.length})</h3>
      <p class="hint">Daftar ini menjadi acuan RPS yang wajib diunggah dan muncul pada halaman "RPS Saya" setiap dosen pengampu (dicocokkan dengan NIDN). Impor menggantikan daftar program studi yang ada pada data tempelan.</p>
      <div class="row" style="gap:8px;margin-bottom:10px"><button class="btn" id="mImp">Impor dari SIAKAD/Excel</button></div>
      <div class="kode-grid">${per.map(x => `<div class="kode-item"><b>${esc(x.p.kode)}</b><span>${x.n} mata kuliah</span></div>`).join("")}</div></div>`;
    $("#mImp").onclick = () => {
      const bg = modal(`<h2>Impor mata kuliah berjalan</h2><p class="hint">Tempel dari Excel dengan kolom berurutan: <b>Program studi</b> (kode 3 huruf, mis. DTL) · <b>Kode MK</b> · <b>Nama MK</b> · <b>sks</b> · <b>Semester MK</b> · <b>Kelas</b> · <b>NIDN dosen</b> (pisahkan dengan koma bila tim) · <b>Nama dosen</b>.</p>
        <textarea id="iT" rows="12" style="width:100%"></textarea><p class="hint" id="iInfo"></p>
        <label style="display:flex;gap:8px;font-weight:400"><input type="checkbox" id="iAll" style="width:auto"> Ganti seluruh daftar semester ini (termasuk program studi yang tidak ada pada tempelan)</label>
        <div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn ghost" id="iX">Batal</button><button class="btn" id="iGo">Impor</button></div>`, 820);
      const parse = () => $("#iT", bg).value.split(/\r?\n/).map(l => l.split("\t").map(s => s.trim())).map(c => { const p = C.prodi.find(x => x.kode === (c[0] || "").toUpperCase() || x.id === c[0]); return p && c[2] ? { prodiId: p.id, kodeMk: c[1] || "", namaMk: c[2], sks: c[3] || "", semesterMk: c[4] || "", kelas: c[5] || "", nidn: (c[6] || "").split(/[,;\s]+/).filter(Boolean), namaDosen: c[7] || "" } : null; }).filter(Boolean);
      $("#iT", bg).oninput = () => { const d = parse(); $("#iInfo", bg).textContent = `${d.length} mata kuliah terbaca dari ${new Set(d.map(x => x.prodiId)).size} program studi.`; };
      $("#iX", bg).onclick = () => bg.remove();
      $("#iGo", bg).onclick = async () => { const d = parse(); if (!d.length) return toast("Tidak ada baris yang terbaca."); try { const r = await kirim({ action: "mkImpor", semester: st.sem, data: d, semuaProdi: $("#iAll", bg).checked }); bg.remove(); toast(r.n + " mata kuliah diimpor."); view(); } catch (e) { toast(e.message, 5000); } };
    };
  }

  window.MONEV_RPS = { view, KOMPONEN, KOMPONEN_KONTRAK };
})();
