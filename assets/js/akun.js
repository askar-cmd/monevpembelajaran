/* =====================================================================
 * AKUN DAN PIN — hanya Kepala Pusat Pengembangan Pendidikan (Kapusbangdik)
 * ---------------------------------------------------------------------
 * Menampilkan semua akun yang dapat login (Ketua Program Studi, Ketua
 * Jurusan, pimpinan, dan dosen) beserta status PIN-nya, lalu
 * mengembalikan PIN akun yang lupa ke PIN standar 123456. Pengguna wajib
 * mengganti PIN itu pada login berikutnya. PIN tidak pernah ditampilkan.
 * ===================================================================== */
(function () {
  const M = window.MONEV;
  const { C, Api, Session, Data } = M;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => M.toast(m, ms);
  const isKapus = ses => !!ses && (ses.jabatanKey === "kapusbangdik" || ses.jabatanKey === "admin");
  const JENIS = { prodi: "Ketua Program Studi", jurusan: "Ketua Jurusan", pimpinan: "Pimpinan", dosen: "Dosen" };
  const homebase = h => !h ? "" : C.jurusan.indexOf(h) >= 0 ? "Jurusan " + h : ((Data.prodi(h) || {}).nama || h);
  const st = { cari: "", jenis: "" };

  async function view() {
    const main = $("#main"), ses = Session.get();
    main.innerHTML = `<div class="pagehead"><div><h1>Akun dan PIN</h1><p>Kembalikan PIN pengguna yang lupa ke PIN standar <b>123456</b>. Pengguna wajib mengganti PIN itu saat login berikutnya.</p></div></div><div id="aBody"><div class="card">Memuat…</div></div>`;
    const body = $("#aBody");
    if (!Api.enabled()) { body.innerHTML = `<div class="card empty">Fitur ini memerlukan server.</div>`; return; }
    if (!isKapus(ses)) { body.innerHTML = `<div class="card empty">Halaman ini hanya untuk Kepala Pusat Pengembangan Pendidikan.</div>`; return; }
    let list;
    try { list = (await Api.get(Object.assign({ action: "akunPinList" }, Api.auth(ses)))).data || []; }
    catch (e) {
      body.innerHTML = `<div class="card empty">${/tidak dikenal/i.test(e.message) ? "<b>Fitur Akun dan PIN belum aktif di server.</b> Server diperbarui otomatis beberapa menit setelah perubahan digabung ke GitHub." : "Gagal memuat: " + esc(e.message)}</div>`;
      return;
    }
    const urut = { pimpinan: 0, jurusan: 1, prodi: 2, dosen: 3 };
    list.sort((a, b) => (urut[a.jenis] - urut[b.jenis]) || a.jabatan.localeCompare(b.jabatan) || a.nama.localeCompare(b.nama));
    const n = j => list.filter(x => x.jenis === j).length;
    body.innerHTML = `<div class="card">
      <div class="filters" style="margin-bottom:10px"><label>Cari nama, NIP, atau NIDN<input id="aCari" value="${esc(st.cari)}" placeholder="mis. Askar atau 0912…"></label>
        <label>Jenis akun<select id="aJenis"><option value="">Semua (${list.length})</option>${Object.keys(JENIS).map(k => `<option value="${k}" ${st.jenis === k ? "selected" : ""}>${JENIS[k]} (${n(k)})</option>`).join("")}</select></label></div>
      <div class="notice warn" style="margin-bottom:10px">Setelah PIN direset, siapa pun yang mengetahui NIP/NIDN pengguna dapat masuk dengan PIN 123456 sampai PIN itu diganti. Mintalah pengguna segera login dan mengganti PIN-nya.</div>
      <div class="tbl-wrap"><table><thead><tr><th>Jenis</th><th>Jabatan / homebase</th><th>Nama</th><th>NIP / NIDN</th><th>Status PIN</th><th class="no-print">Aksi</th></tr></thead><tbody id="aRows"></tbody></table></div></div>`;
    const isi = () => {
      const q = st.cari.toLowerCase().trim();
      const rows = list.filter(x => (!st.jenis || x.jenis === st.jenis) && (!q || [x.nama, x.nip, x.jabatan, homebase(x.homebase)].join(" ").toLowerCase().indexOf(q) >= 0));
      $("#aRows").innerHTML = rows.length ? rows.map(x => `<tr><td>${esc(JENIS[x.jenis])}</td><td>${esc(x.jenis === "dosen" ? homebase(x.homebase) : x.jabatan)}</td>
        <td>${x.nama ? esc(x.nama) : '<span class="muted">Belum ada pejabat aktif</span>'}${x.aktif ? "" : ' <span class="badge b-mute">nonaktif</span>'}</td><td>${esc(x.nip || "-")}</td>
        <td>${x.pinAwal ? '<span class="badge b-warn">PIN awal (belum diganti)</span>' : '<span class="badge b-ok">PIN pribadi</span>'}</td>
        <td class="no-print"><button class="btn sm" data-akun="${esc(x.akun)}">Reset PIN</button></td></tr>`).join("") : `<tr><td colspan="6" class="muted">Tidak ada akun yang cocok.</td></tr>`;
      $("#aRows").querySelectorAll("[data-akun]").forEach(b => b.onclick = () => reset(list.find(x => x.akun === b.dataset.akun), b));
    };
    $("#aCari").oninput = e => { st.cari = e.target.value; isi(); };
    $("#aJenis").onchange = e => { st.jenis = e.target.value; isi(); };
    isi();
  }

  async function reset(x, btn) {
    const siapa = (x.nama || x.jabatan) + (x.jenis === "dosen" ? " (dosen, NIDN " + x.nip + ")" : " (" + x.jabatan + ")");
    if (!confirm("Kembalikan PIN " + siapa + " ke 123456?\n\nPengguna wajib mengganti PIN ini saat login berikutnya.")) return;
    btn.disabled = true; btn.textContent = "Memproses…";
    try {
      await Api.post(Object.assign({ action: "resetPinAkun", akun: x.akun }, Api.auth()));
      toast("PIN " + (x.nama || x.jabatan) + " dikembalikan ke 123456. Minta pengguna login dengan " + (x.jenis === "dosen" ? "NIDN" : "NIP") + " dan PIN 123456, lalu mengganti PIN.", 7000);
      x.pinAwal = true; view();
    } catch (e) { btn.disabled = false; btn.textContent = "Reset PIN"; toast(e.message, 6000); }
  }

  window.MONEV_AKUN = { view };
})();
