/* Helper bersama Frontend (/) dan Backend (/backend/): bahasa, tema, API, sesi, dan watermark. */
const App = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s) => document.querySelector(s);
  const SH = { 1: '00:00–09:00', 2: '08:00–17:00', 3: '16:00–01:00' };
  const BACKEND_ROLES = ['tl', 'admin', 'superadmin'];
  const ST_CLS = { menunggu_tl: 'wait', disetujui_tl: 'info', selesai: 'ok', ditolak_tl: 'bad', dikembalikan: 'bad', dibatalkan: 'mut' };

  const DICT = {
    id: {
      app_name: 'Palangka Raya DC',
      login_sub_fe: 'Masuk dengan ID atau Ops ID dan password.',
      login_sub_be: 'Khusus Team Leader, Admin, dan Superadmin.',
      login_id: 'ID atau Ops ID', password: 'Password', login_btn: 'Masuk', logout: 'Keluar',
      tab_work: 'Work Permit', tab_hist: 'Histori', tab_sched: 'Jadwal', tab_tutorial: 'Tutorial',
      tab_queue: 'Antrian', tab_all: 'Semua', tab_recap: 'Rekap', tab_users: 'Pengguna',
      backend: 'Backend', frontend: 'Frontend',
      theme_light: 'Terang', theme_dark: 'Gelap', lang_switch: 'Ganti bahasa',
      type_cuti: 'Cuti', type_sakit: 'Sakit', type_tukar: 'Tukar Tanggal', type_tambah: 'Tambah Hari Kerja', type_izin: 'Izin', btn_wa: 'Teruskan ke WhatsApp',
      hint_cuti: 'Libur pada rentang tanggal', hint_sakit: 'Tidak masuk karena sakit', hint_tukar: 'Tukar tanggal kerja dengan tanggal pengganti', hint_tambah: 'Menambah hari kerja', hint_izin: 'Tidak bisa hadir pada shift tertentu',
      start: 'Mulai', end: 'Sampai', date: 'Tanggal', shift: 'Shift',
      swap_from: 'Tanggal kerja yang ditukar', swap_to: 'Tanggal pengganti', swap_hint: 'Tanggal kerja Anda diganti ke tanggal pengganti.',
      reason_leave: 'Alasan cuti', complaint: 'Keluhan', reason: 'Alasan',
      photo_doctor: 'Foto surat dokter', photo_support: 'Foto pendukung', photo_hint: '(opsional, maks. 3)',
      upload_photo: 'Unggah foto', btn_send: 'Kirim', btn_download: 'Unduh', btn_delete: 'Hapus', btn_upload: 'Unggah',
      view_photos: 'Lihat {n} foto', close_hint: 'Ketuk untuk menutup',
      st_menunggu_tl: 'Menunggu persetujuan TL', st_disetujui_tl: 'Menunggu Validasi Admin', st_selesai: 'Selesai', st_ditolak_tl: 'Ditolak Team Leader', st_dikembalikan: 'Dikembalikan Admin',
      act_approve: 'menyetujui', act_reject: 'menolak', act_check: 'sudah memvalidasi', act_return: 'mengembalikan', act_ajukan: 'mengajukan', act_edit: 'mengubah pengajuan',
      btn_approve: 'Setujui', btn_reject: 'Tolak', btn_check: 'Validasi', btn_return: 'Kembalikan',
      note_optional: 'Catatan (opsional)', note_required: 'Catatan (wajib jika menolak atau mengembalikan)', note_needed: 'Isi catatan dulu',
      empty_hist: 'Belum ada pengajuan. Mulai dari tab Work Permit.',
      empty_queue: 'Tidak ada pengajuan yang perlu tindakan.', empty_all: 'Belum ada pengajuan.', empty_search: 'Tidak ada pengajuan yang cocok.',
      search_ph: 'Cari nama, Ops ID, jenis, status, tanggal (YYYY-MM-DD)…',
      sched_title: 'Judul jadwal', sched_file: 'File (PDF atau foto, maks. 4 MB)', sched_upload: 'Unggah jadwal',
      sched_empty: 'Belum ada jadwal.', uploaded_on: 'Diunggah', sched_ok: 'Jadwal diunggah', sched_deleted: 'Jadwal dihapus', sched_confirm: 'Hapus jadwal ini?',
      err_same_date: 'Tanggal pengganti harus berbeda dari tanggal yang ditukar',
      err_file_big: 'File lebih dari 4 MB', err_no_access: 'Akun ini tidak punya akses ke halaman ini.',
      toast_sent: 'Terkirim', toast_saved: 'Tersimpan', toast_downloaded: 'Berkas diunduh', toast_recap: 'Rekap diunduh',
      no_photo: 'Tidak ada foto', rekap_title: 'Rekap', month: 'Bulan', export_month: 'Ekspor bulan ini', export_all: 'Ekspor semua',
      recap_note: 'Sakit dan Izin dihitung per shift. Cuti dihitung per hari tanpa shift. Pengajuan yang ditolak, dikembalikan, atau dibatalkan tidak dihitung.',
      recap_nodata: 'Tidak ada data pada bulan ini.', recap_none: 'Belum ada', hari_orang: 'hari-orang',
      cuti_per_hari: 'Dihitung per hari, tidak per shift', per_tanggal: 'Per tanggal', date_col: 'Tanggal',
      users_note: 'Akun, password, dan userlevel dikelola di spreadsheet. Ubah di sana, lalu tunggu sekitar satu menit.',
      nonaktif: 'Nonaktif', no_data: 'Belum ada data.', rejected_note: 'Ditolak',
      ops_label: 'Ops', rekan: 'Rekan', uploaded: 'Diunggah', by: 'oleh',
      role_karyawan: 'Karyawan', role_tl: 'Team Leader', role_admin: 'Admin', role_superadmin: 'Superadmin',
      queue_title: 'Antrian persetujuan', all_title: 'Semua pengajuan', new_request: 'Work Permit',
      sched_head: 'Jadwal', sched_hint: 'Jadwal kerja terbaru. Anda bisa mengunduh berkas PDF atau foto untuk dilihat.',
      rel_cuti: 'Cuti', rel_izin: 'Izin',
      st_dibatalkan: 'Dibatalkan', act_cancel: 'membatalkan', btn_cancel: 'Batalkan pengajuan',
      cancel_confirm: 'Batalkan pengajuan ini?', toast_cancelled: 'Pengajuan dibatalkan',
      photo_hint_req: '(wajib, maks. 3)', err_photo_sick: 'Foto surat dokter wajib dilampirkan',
      flt_all_status: 'Semua status', flt_all_type: 'Semua jenis', flt_from: 'Dari tanggal', flt_to: 'Sampai tanggal',
      flt_today: 'Hari ini', flt_week: 'Minggu ini', flt_reset: 'Reset filter', flt_count: '{n} pengajuan',
    },
  };

  const prefs = {
    lang: 'id', // hanya Bahasa Indonesia
    theme: 'light', // aplikasi hanya memakai mode terang
  };
  const t = (k, v = {}) => (DICT[prefs.lang][k] ?? DICT.id[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const applyPrefs = () => { document.documentElement.dataset.theme = prefs.theme; document.documentElement.lang = prefs.lang; };
  applyPrefs();
  const prefsBar = () => '';

  const locale = () => 'id-ID';
  const fd = (d) => new Date(d + 'T00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const shiftTag = (n) => (n ? `<span class="sh sh${n}">Shift ${n}</span>` : '');
  const when = (r) => (r.type === 'tukar' ? `${fd(r.from)} ⇄ ${fd(r.to)}` : r.to !== r.from ? `${fd(r.from)} – ${fd(r.to)}` : fd(r.from));
  const typeName = (k) => t('type_' + k);
  const stLabel = (k) => t('st_' + k);
  const actLabel = (a) => t('act_' + a);
  const roleName = (r) => t('role_' + r);
  // Karyawan: Operator/Reguler sesuai kolom Jenis; kosong berarti tanpa label. Peran lain memakai nama perannya.
  const tagOf = (u) => (!u.role || u.role === 'karyawan' ? (u.kind === 'operator' ? 'Operator' : u.kind === 'reguler' ? 'Reguler' : '') : roleName(u.role));
  // Ops ID di sheet sudah berawalan "Ops"; jangan ditambah dua kali.
  const opsText = (u) => { const o = String(u.ops || u.id || '-').trim(); return /^ops/i.test(o) ? o : 'Ops ' + o; };
  const subOf = (u) => [opsText(u), tagOf(u)].filter(Boolean).join(' · ');

  const S = {
    tok: localStorage.getItem('pk_tok'),
    user: JSON.parse(localStorage.getItem('pk_user') || 'null'),
  };

  function toast(m) {
    const el = $('#toast');
    el.textContent = m;
    el.className = 'show';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (el.className = ''), 2600);
  }

  function saveSession(tok, user) {
    S.tok = tok;
    S.user = user;
    localStorage.setItem('pk_tok', tok);
    localStorage.setItem('pk_user', JSON.stringify(user));
  }

  function logout() {
    localStorage.removeItem('pk_tok');
    localStorage.removeItem('pk_user');
    location.reload();
  }

  async function api(path, body, opts = {}) {
    const r = await fetch('/api/' + path, {
      method: opts.method || (body ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (S.tok || '') },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && S.tok && path !== 'login') {
      logout();
      throw new Error(d.error || 'Sesi berakhir');
    }
    if (!r.ok) throw new Error(d.error || 'Gagal, coba lagi');
    return d;
  }

  /** Mengunduh berkas (jadwal) dengan header login. */
  async function download(id, name) {
    const r = await fetch('/api/jadwal/' + encodeURIComponent(id), { headers: { authorization: 'Bearer ' + S.tok } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Gagal mengunduh');
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = name || 'jadwal';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /** Watermark diagonal berisi Nama & Ops ID. */
  function watermark(u) {
    if (!u) return;
    const dark = prefs.theme === 'dark';
    const txt = `Rahasia · ${u.ops || u.id} · ${u.name}`;
    const fill = dark ? 'rgba(255,255,255,0.24)' : 'rgba(28,26,24,0.22)';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240"><text x="8" y="124" transform="rotate(-24 240 120)" font-family="Arial,sans-serif" font-size="16" font-weight="800" letter-spacing="0.6" fill="${fill}">${esc(txt)}</text></svg>`;
    let el = document.getElementById('wm');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wm';
      document.body.appendChild(el);
    }
    el.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  const svg = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    out: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>'),
  };

  /** Menu pop up kiri (drawer) + header. Dipakai Frontend dan Backend. */
  const openMenu = () => document.body.classList.add('menu-open');
  const closeMenu = () => document.body.classList.remove('menu-open');
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  function shell({ u, items, active, link, badge = 0 }) {
    const nav = items.map((i) => `<button type="button" class="nav-item ${active === i.k ? 'on' : ''}" onclick="App.closeMenu();go('${i.k}')">${esc(i.label)}${i.badge ? `<span class="pill">${i.badge}</span>` : ''}</button>`).join('');
    return `<header class="top">
      <button type="button" class="menu-btn" onclick="App.openMenu()" aria-label="Menu"><span></span><span></span><span></span>${badge ? `<i class="dot">${badge}</i>` : ''}</button>
      <div class="who-top"><b>${esc(u.name)}</b><small>${esc(subOf(u))}</small></div>
      <div class="hbtns">
        <button type="button" class="icon-btn" onclick="App.logout()" aria-label="${t('logout')}" title="${t('logout')}">${ICON.out}</button>
      </div>
    </header>
    <div id="scrim" onclick="App.closeMenu()"></div>
    <aside id="drawer" aria-label="Menu">
      <div class="d-head"><b>${esc(u.name)}</b><small>${esc(subOf(u))}</small></div>
      <nav class="d-nav">${nav}</nav>
      <div class="d-foot">
        ${link ? `<a class="ghost sm" href="${link.href}">${link.label}</a>` : ''}
      </div>
    </aside>`;
  }

  // Tombol mata pada kolom password: tampilkan atau sembunyikan teks password.
  const EYE_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>';
  function togglePw(btn) {
    const input = btn.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Lihat password');
    btn.setAttribute('aria-pressed', String(show));
    btn.innerHTML = show ? EYE_OFF : EYE_ON;
  }

  return {
    openMenu, closeMenu, shell, togglePw,
    S, $, esc, fd, today, shiftTag, when, toast, api, download, saveSession, logout, watermark,
    t, typeName, stLabel, actLabel, roleName, prefsBar, prefs,
    SH, ST_CLS, BACKEND_ROLES, opsText,
  };
})();
