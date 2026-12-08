/* =====================================================================
 * MONEV KURIKULUM — unggahan dokumen kurikulum oleh Ketua Program Studi
 * ---------------------------------------------------------------------
 * Butir monev (ditetapkan Kapusbangdik, 8 Desember 2026): jumlah sks lulus,
 * tahun kurikulum, nomor SK penetapan, nama pejabat yang menetapkan,
 * semester mulai digunakan, unggahan SK, unggahan dokumen kurikulum,
 * laporan workshop kurikulum, serta tanggal mulai dan selesai workshop.
 * Ketua Jurusan memantau jurusannya; pimpinan/Pusbangdik seluruh program
 * studi, dan keduanya dapat memberi catatan.
 * ===================================================================== */
(function () {
  const M = window.MONEV;
  const { C, Api, Session, Data, fmt } = M;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, ms) => M.toast(m, ms);
  const BERKAS = { sk: "SK penetapan kurikulum", kurikulum: "Dokumen kurikulum", workshop: "Laporan workshop kurikulum" };
  const tgl = s => { if (!s) return "-"; const d = new Date(s.length === 10 ? s + "T00:00:00" : s); return isNaN(d) ? s : d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); };
  const namaProdi = id => (Data.prodi(id) || {}).nama || id;
  const SKS_MIN = C.sksMinimal || {};
  /* pilihan semester mulai digunakan: Ganjil/Genap 2018/2019 s.d. tahun depan */
  const SEMESTER_OPSI = (() => { const a = [], y = new Date().getFullYear() + 1; for (let t = y; t >= 2018; t--) a.push(`Genap ${t}/${t + 1}`, `Ganjil ${t}/${t + 1}`); return a; })();
  const durasi = x => { if (!x.workshopMulai || !x.workshopSelesai) return null; return Math.round((new Date(x.workshopSelesai) - new Date(x.workshopMulai)) / 864e5) + 1; };
  const nBerkas = x => Object.keys(BERKAS).filter(k => x.berkas && x.berkas[k] && x.berkas[k].id).length;
  /* kelengkapan 10 butir monev */
  const kelengkapan = x => { const c = [x.sksLulus, x.tahunKurikulum, x.nomorSk, x.pejabatPenetap, x.semesterMulai, x.workshopMulai, x.workshopSelesai].filter(Boolean).length + nBerkas(x); return Math.round(c / 10 * 100); };
  const st = { tab: 0 };

  async function muat() {
    const ses = Session.get(), q = Object.assign({ action: "kurikulumList" }, Api.auth(ses));
    if (ses.role === "prodi") q.prodiId = ses.prodiId;
    return (await Api.get(q)).data || [];
  }
  function modal(html, lebar) {
    const bg = document.createElement("div"); bg.className = "modal-bg";
    bg.innerHTML = `<div class="modal" role="dialog" style="max-width:${lebar || 760}px;max-height:calc(100vh - 32px);overflow:auto">${html}</div>`;
    document.body.appendChild(bg); return bg;
  }
  const buka = (x, j) => M.Berkas.buka({ action: "kurikulumBerkas", id: x.id, jenis: j });
  const berkasHtml = x => Object.keys(BERKAS).map(j => x.berkas && x.berkas[j] ? `<button class="btn sm ghost" data-bk="${esc(x.id)}|${j}">${esc(BERKAS[j])}</button>` : `<span class="badge b-mute">${esc(BERKAS[j])} belum ada</span>`).join(" ");
  const catatanHtml = x => (x.catatan || []).map(c => `<div class="flag"><span class="dot abu"></span><span><b>${esc(c.jabatan)}</b> (${esc(tgl(c.waktu))}): ${esc(c.catatan)}</span></div>`).join("");
  const sksBadge = (x, p) => { const min = SKS_MIN[p.jenjang], v = +x.sksLulus; return min && v < min ? `<span class="badge b-bad" title="Di bawah acuan ${min} sks (perlu verifikasi)">${esc(x.sksLulus)} sks</span>` : `${esc(x.sksLulus)} sks`; };
  function bindBerkas(el, list) { el.querySelectorAll("[data-bk]").forEach(b => b.onclick = () => { const [id, j] = b.dataset.bk.split("|"); buka(list.find(x => x.id === id), j); }); }

  async function view() {
    const main = $("#main"), ses = Session.get();
    main.innerHTML = `<div class="pagehead"><div><h1>Monitoring dan Evaluasi Kurikulum</h1><p>Dokumen kurikulum program studi: data penetapan, SK, dokumen kurikulum, dan laporan workshop kurikulum.</p></div></div><div id="kBody"><div class="card">Memuat…</div></div>`;
    const body = $("#kBody");
    if (!Api.enabled()) { body.innerHTML = `<div class="card empty">Monev Kurikulum memerlukan server. Aplikasi sedang berjalan dalam mode lokal.</div>`; return; }
    if (!ses || ses.role === "dosen") { body.innerHTML = `<div class="card empty">Silakan <a href="#" id="kMasuk">masuk</a> sebagai Ketua Program Studi, Ketua Jurusan, atau pimpinan.</div>`; $("#kMasuk").onclick = e => { e.preventDefault(); M.loginModal(null, view); }; return; }
    let list;
    try { list = await muat(); }
    catch (e) { body.innerHTML = `<div class="card empty">${/tidak dikenal server|^Aksi tidak dikenal|Semester tidak valid/i.test(e.message) ? "<b>Fitur Monev Kurikulum belum aktif di server.</b><br>Tempel ulang <code>apps-script/Code.gs</code>, jalankan <code>izinkanDrive</code>, lalu buat Versi baru pada deployment yang sama." : "<b>Gagal memuat data.</b><br>" + esc(e.message)}</div>`; return; }
    if (ses.role === "prodi") return viewProdi(body, list);
    return viewMonitor(body, list);
  }

  /* ---------------- Ketua Program Studi ---------------- */
  function viewProdi(body, list) {
    const ses = Session.get(), p = Data.prodi(ses.prodiId);
    list.sort((a, b) => b.tahunKurikulum.localeCompare(a.tahunKurikulum));
    body.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div><h3 style="margin:0">${esc(p.nama)}</h3><p class="hint" style="margin:4px 0 0">Unggah data dan dokumen kurikulum. Kurikulum baru tidak menghapus kurikulum lama; tandai yang sedang berlaku.</p></div><button class="btn" id="kBaru">+ Kurikulum</button></div></div>
      ${list.length ? list.map(x => `<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Kurikulum ${esc(x.tahunKurikulum)}</h3>
          <span>${x.status === "berlaku" ? '<span class="badge b-ok">Berlaku</span>' : '<span class="badge b-mute">Tidak berlaku</span>'} <span class="badge ${kelengkapan(x) === 100 ? "b-ok" : "b-warn"}">Kelengkapan ${kelengkapan(x)}%</span></span></div>
        ${tabelData(x, p)}<p style="margin:10px 0 6px">${berkasHtml(x)}</p>${catatanHtml(x)}
        <div class="row" style="justify-content:flex-end"><button class="btn sm" data-ubah="${esc(x.id)}">Ubah / unggah berkas</button></div></div>`).join("") : `<div class="card empty">Belum ada data kurikulum.</div>`}`;
    $("#kBaru").onclick = () => formulir(null, list);
    body.querySelectorAll("[data-ubah]").forEach(b => b.onclick = () => formulir(list.find(x => x.id === b.dataset.ubah), list));
    bindBerkas(body, list);
  }
  const tabelData = (x, p) => `<div class="tbl-wrap"><table><tbody>
    <tr><th style="width:38%">Tahun kurikulum</th><td>${esc(x.tahunKurikulum)}</td></tr>
    <tr><th>Jumlah sks lulus</th><td>${sksBadge(x, p)}${SKS_MIN[p.jenjang] ? ` <small class="muted">(acuan minimal ${p.jenjang}: ${SKS_MIN[p.jenjang]} sks)</small>` : ""}</td></tr>
    <tr><th>Nomor SK penetapan</th><td>${esc(x.nomorSk)}${x.tanggalSk ? ` <small class="muted">tanggal ${esc(tgl(x.tanggalSk))}</small>` : ""}</td></tr>
    <tr><th>Pejabat yang menetapkan</th><td>${esc(x.pejabatPenetap)}</td></tr>
    <tr><th>Semester mulai digunakan</th><td>${esc(x.semesterMulai)}</td></tr>
    <tr><th>Pelaksanaan workshop kurikulum</th><td>${x.workshopMulai ? esc(tgl(x.workshopMulai)) + " s.d. " + esc(tgl(x.workshopSelesai)) + (durasi(x) ? ` <small class="muted">(${durasi(x)} hari)</small>` : "") : '<span class="muted">Belum diisi</span>'}</td></tr>
    <tr><th>Diperbarui</th><td>${esc(tgl(x.diperbarui))}${x.oleh ? " oleh " + esc(x.oleh) : ""}</td></tr></tbody></table></div>`;

  function formulir(x, list) {
    const ses = Session.get(), d = x || {};
    const bg = modal(`<h2>${x ? "Ubah data kurikulum " + esc(x.tahunKurikulum) : "Tambah kurikulum"}</h2>
      <div class="fgrid">
        <label class="field"><span>Tahun kurikulum</span><input id="kTh" inputmode="numeric" maxlength="4" placeholder="mis. 2025" value="${esc(d.tahunKurikulum || "")}"></label>
        <label class="field"><span>Jumlah sks lulus</span><input id="kSks" type="number" min="1" max="300" value="${esc(d.sksLulus || "")}"></label>
        <label class="field"><span>Nomor SK penetapan kurikulum</span><input id="kSk" maxlength="200" value="${esc(d.nomorSk || "")}"></label>
        <label class="field"><span>Tanggal SK (opsional)</span><input id="kTgSk" type="date" value="${esc(d.tanggalSk || "")}"></label>
        <label class="field"><span>Nama pejabat yang menetapkan kurikulum</span><input id="kPj" maxlength="200" placeholder="Nama lengkap dengan gelar dan jabatan" value="${esc(d.pejabatPenetap || "")}"></label>
        <label class="field"><span>Semester mulai digunakan</span><input id="kSm" list="kSmList" maxlength="60" placeholder="mis. Ganjil 2025/2026" value="${esc(d.semesterMulai || "")}"><datalist id="kSmList">${SEMESTER_OPSI.map(o => `<option value="${o}">`).join("")}</datalist></label>
        <label class="field"><span>Workshop kurikulum — tanggal mulai</span><input id="kWm" type="date" value="${esc(d.workshopMulai || "")}"></label>
        <label class="field"><span>Workshop kurikulum — tanggal selesai</span><input id="kWs" type="date" value="${esc(d.workshopSelesai || "")}"></label>
      </div>
      <h3 style="margin-top:14px">Unggah berkas <small class="muted">(PDF disarankan; maks. 8 MB per berkas)</small></h3>
      ${Object.keys(BERKAS).map(j => `<label class="field" style="margin-top:6px"><span>${esc(BERKAS[j])}${d.berkas && d.berkas[j] ? ' — <span class="badge b-ok">sudah ada</span> (pilih berkas baru untuk mengganti)' : ""}</span><input type="file" data-f="${j}" accept=".pdf,.docx,.doc,application/pdf"></label>`).join("")}
      <label style="display:flex;gap:8px;margin-top:10px;font-weight:400"><input type="checkbox" id="kBerlaku" style="width:auto" ${!x || x.status === "berlaku" ? "checked" : ""}> Tetapkan sebagai kurikulum yang sedang berlaku (kurikulum lain ditandai tidak berlaku)</label>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn ghost" id="kX">Batal</button><button class="btn" id="kGo">Simpan</button></div>`);
    $("#kX", bg).onclick = () => bg.remove();
    const salahIsi = (sel, m) => { const el = $(sel, bg); if (el) { el.setAttribute("aria-invalid", "true"); el.focus(); el.addEventListener("input", () => el.removeAttribute("aria-invalid"), { once: true }); el.addEventListener("change", () => el.removeAttribute("aria-invalid"), { once: true }); } toast(m, 5000); };
    $("#kGo", bg).onclick = async () => {
      const go = $("#kGo", bg);
      if (go.disabled) return;
      const data = { id: x ? x.id : "", tahunKurikulum: $("#kTh", bg).value.trim(), sksLulus: $("#kSks", bg).value, nomorSk: $("#kSk", bg).value.trim(), tanggalSk: $("#kTgSk", bg).value,
        pejabatPenetap: $("#kPj", bg).value.trim(), semesterMulai: $("#kSm", bg).value.trim(), workshopMulai: $("#kWm", bg).value, workshopSelesai: $("#kWs", bg).value, berlaku: $("#kBerlaku", bg).checked };
      const thMaks = new Date().getFullYear() + 1, sks = +data.sksLulus;
      if (!/^\d{4}$/.test(data.tahunKurikulum) || +data.tahunKurikulum < 1990 || +data.tahunKurikulum > thMaks) return salahIsi("#kTh", `Tahun kurikulum harus 4 digit antara 1990 dan ${thMaks}.`);
      if (!data.sksLulus) return salahIsi("#kSks", "Jumlah sks lulus wajib diisi.");
      if (!(Number.isInteger(sks) && sks > 0 && sks <= 300)) return salahIsi("#kSks", "Jumlah sks lulus harus bilangan bulat 1 sampai 300.");
      if (data.nomorSk.length < 3) return salahIsi("#kSk", "Nomor SK penetapan kurikulum wajib diisi.");
      if (data.pejabatPenetap.length < 3) return salahIsi("#kPj", "Nama pejabat yang menetapkan kurikulum wajib diisi.");
      if (!data.semesterMulai) return salahIsi("#kSm", "Semester mulai digunakan wajib diisi.");
      if (!!data.workshopMulai !== !!data.workshopSelesai) return salahIsi(data.workshopMulai ? "#kWs" : "#kWm", "Isi tanggal mulai dan tanggal selesai workshop kurikulum, atau kosongkan keduanya.");
      if (data.workshopMulai && data.workshopSelesai < data.workshopMulai) return salahIsi("#kWs", "Tanggal selesai workshop tidak boleh sebelum tanggal mulai.");
      go.disabled = true;
      try {
        const berkas = {};
        for (const j of Object.keys(BERKAS)) {
          try { const f = await M.Berkas.baca($(`[data-f="${j}"]`, bg).files[0]); if (f) berkas[j] = f; }
          catch (e) { throw new Error(BERKAS[j] + ": " + e.message); }
        }
        go.textContent = Object.keys(berkas).length ? "Mengunggah…" : "Menyimpan…";
        await Api.post(Object.assign({ action: "kurikulumSimpan", prodiId: ses.prodiId, data, berkas }, Api.auth(ses)));
        bg.remove(); toast("Data kurikulum tersimpan."); view();
      } catch (e) { go.disabled = false; go.textContent = "Coba lagi"; toast(e.message, 6000); }
    };
  }

  /* ---------------- Ketua Jurusan / pimpinan ---------------- */
  function viewMonitor(body, list) {
    const ses = Session.get(), jur = ses.role === "kajur" ? ses.jurusan : "";
    const prodi = C.prodi.filter(p => !jur || p.jurusan === jur);
    const rows = prodi.map(p => { const k = list.filter(x => x.prodiId === p.id); return { p, x: k.find(x => x.status === "berlaku") || k.sort((a, b) => b.tahunKurikulum.localeCompare(a.tahunKurikulum))[0] || null, n: k.length }; });
    const ada = rows.filter(r => r.x), thn = new Date().getFullYear();
    const umur = ada.map(r => thn - +r.x.tahunKurikulum).filter(v => !isNaN(v));
    body.innerHTML = `<div class="kpis">
        <div class="kpi ${ada.length === rows.length ? "good" : "warn"}"><div class="lbl">Program studi mengunggah</div><div class="val">${ada.length}/${rows.length}</div><div class="sub">memiliki data kurikulum</div></div>
        <div class="kpi"><div class="lbl">Dokumen lengkap</div><div class="val">${ada.filter(r => nBerkas(r.x) === 3).length}</div><div class="sub">SK, kurikulum, dan laporan workshop</div></div>
        <div class="kpi"><div class="lbl">Workshop tercatat</div><div class="val">${ada.filter(r => r.x.workshopMulai).length}</div><div class="sub">tanggal pelaksanaan diisi</div></div>
        <div class="kpi"><div class="lbl">Rata-rata usia kurikulum</div><div class="val">${umur.length ? fmt(umur.reduce((a, b) => a + b, 0) / umur.length, 1) : "–"}</div><div class="sub">tahun sejak tahun kurikulum</div></div>
        <div class="kpi"><div class="lbl">Kelengkapan rata-rata</div><div class="val">${ada.length ? fmt(ada.reduce((s, r) => s + kelengkapan(r.x), 0) / ada.length, 0) + "%" : "–"}</div><div class="sub">10 butir monev</div></div></div>
      <div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">Rekap kurikulum yang berlaku${jur ? " — Jurusan " + esc(jur) : ""}</h3><button class="btn ghost" id="kXlsx">Unduh rekap (XLSX)</button></div>
        <div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>Program studi</th><th>Tahun</th><th class="num">sks lulus</th><th>Nomor SK / pejabat penetap</th><th>Mulai digunakan</th><th>Workshop</th><th>Berkas</th><th class="num">Kelengkapan</th><th class="no-print"></th></tr></thead><tbody>
        ${rows.map((r, i) => r.x ? `<tr><td>${esc(r.p.nama)}${r.n > 1 ? `<br><small class="muted">${r.n} kurikulum tercatat</small>` : ""}</td><td>${esc(r.x.tahunKurikulum)}</td><td class="num">${sksBadge(r.x, r.p)}</td>
            <td>${esc(r.x.nomorSk)}<br><small class="muted">${esc(r.x.pejabatPenetap)}</small></td><td>${esc(r.x.semesterMulai)}</td>
            <td>${r.x.workshopMulai ? esc(tgl(r.x.workshopMulai)) + " s.d. " + esc(tgl(r.x.workshopSelesai)) : '<span class="badge b-warn">Belum diisi</span>'}</td>
            <td>${nBerkas(r.x)}/3</td><td class="num"><span class="badge ${kelengkapan(r.x) === 100 ? "b-ok" : kelengkapan(r.x) >= 70 ? "b-warn" : "b-bad"}">${kelengkapan(r.x)}%</span></td><td class="no-print"><button class="btn sm" data-det="${i}">Rincian</button></td></tr>`
          : `<tr><td>${esc(r.p.nama)}</td><td colspan="7"><span class="badge b-bad">Belum mengunggah data kurikulum</span></td><td></td></tr>`).join("")}
        </tbody></table></div><p class="hint">Acuan sks minimal per jenjang (D-III ${SKS_MIN["D-III"] || "–"}, Sarjana Terapan ${SKS_MIN["Sarjana Terapan"] || "–"}, Profesi ${SKS_MIN.Profesi || "–"}) dipakai sebagai penanda saja dan wajib diverifikasi terhadap Permendikbudristek No. 53 Tahun 2023.</p></div>`;
    body.querySelectorAll("[data-det]").forEach(b => b.onclick = () => rincian(rows[+b.dataset.det], list));
    $("#kXlsx").onclick = () => {
      const h = [["Program studi", "Jurusan", "Jenjang", "Tahun kurikulum", "Status", "Jumlah sks lulus", "Nomor SK penetapan", "Tanggal SK", "Pejabat yang menetapkan", "Semester mulai digunakan", "Workshop mulai", "Workshop selesai", "SK diunggah", "Dokumen kurikulum diunggah", "Laporan workshop diunggah", "Kelengkapan (%)", "Catatan"]];
      list.filter(x => prodi.some(p => p.id === x.prodiId)).forEach(x => { const p = Data.prodi(x.prodiId); h.push([p.nama, p.jurusan, p.jenjang, x.tahunKurikulum, x.status, +x.sksLulus, x.nomorSk, x.tanggalSk, x.pejabatPenetap, x.semesterMulai, x.workshopMulai, x.workshopSelesai].concat(Object.keys(BERKAS).map(j => x.berkas && x.berkas[j] ? "Ya" : "Tidak")).concat([kelengkapan(x), (x.catatan || []).map(c => c.jabatan + ": " + c.catatan).join(" | ")])); });
      M.toXlsx([{ name: "Kurikulum", rows: h }]).then(b => M.download("MonevKurikulum_" + M.today() + ".xlsx", b));
    };
  }
  function rincian(r, list) {
    const ses = Session.get(), x = r.x, lama = ((x.catatan || []).find(c => c.jabatanKey === (ses.jabatanKey || "")) || {}).catatan || "";
    const bg = modal(`<h2>${esc(r.p.nama)} — Kurikulum ${esc(x.tahunKurikulum)}</h2>${tabelData(x, r.p)}<p style="margin:10px 0">${berkasHtml(x)}</p>
      ${catatanHtml(x)}
      <label class="field" style="margin-top:8px"><span>Catatan ${esc(ses.jabatan || "")} (kosongkan untuk menghapus)</span><textarea id="rCat" rows="3">${esc(lama)}</textarea></label>
      <details style="margin-top:8px"><summary>Riwayat</summary><ul class="clean">${(x.riwayat || []).slice().reverse().map(h => `<li>${esc(tgl(h.waktu))} — ${esc(h.aksi)}${h.oleh ? " (" + esc(h.oleh) + ")" : ""}</li>`).join("")}</ul></details>
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn ghost" id="rX">Tutup</button><button class="btn" id="rGo">Simpan catatan</button></div>`);
    bindBerkas(bg, list);
    $("#rX", bg).onclick = () => bg.remove();
    $("#rGo", bg).onclick = async () => { try { await Api.post(Object.assign({ action: "kurikulumCatatan", id: x.id, catatan: $("#rCat", bg).value }, Api.auth(ses))); bg.remove(); toast("Catatan tersimpan."); view(); } catch (e) { toast(e.message, 5000); } };
  }

  window.MONEV_KURIKULUM = { view };
})();
