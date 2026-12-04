import { getStore } from '@netlify/blobs';
import ExcelJS from 'exceljs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { batchUpdateValues, getUsers } from '../lib/sheets.mjs';
import { sign, verify } from '../lib/session.mjs';
import { readAll, appendOne, updateOne, LABEL, ConflictError } from '../lib/history.mjs';
import { applyToJadwal, listJadwalMonths, scheduleCodes, validateDates, jadwalGambar, jadwalTabel } from '../lib/jadwal.mjs';

const BACKEND_ROLES = ['tl', 'admin', 'superadmin'];
const TYPES = ['cuti', 'sakit', 'tukar', 'tambah', 'izin'];
const RANGE_TYPES = ['cuti', 'sakit']; // hanya ini yang boleh rentang tanggal
const SHIFT_TYPES = ['sakit', 'izin', 'tambah']; // jenis yang memilih shift (shift Tukar Tanggal diambil dari jadwal)
const OPERATOR_TYPES = ['cuti', 'sakit']; // Jenis operator dan Jenis kosong: hanya Cuti dan Sakit
const T = { cuti: 'Cuti', sakit: 'Sakit', tukar: 'Tukar Tanggal', tambah: 'Tambah Hari Kerja', izin: 'Izin' };
const ACT = { ajukan: 'mengajukan', approve: 'menyetujui', reject: 'menolak', check: 'sudah memeriksa', return: 'mengembalikan', cancel: 'membatalkan' };
const TZ = 'Asia/Jakarta'; // WIB (GMT+7)
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Aturan perpindahan status. Sama dengan validasi di Apps Script.
const RULES = {
  approve: { from: 'menunggu_tl', to: 'disetujui_tl', roles: ['tl', 'superadmin'] },
  reject: { from: 'menunggu_tl', to: 'ditolak_tl', roles: ['tl', 'superadmin'], note: true },
  check: { from: 'disetujui_tl', to: 'selesai', roles: ['admin', 'superadmin'] },
  return: { from: 'disetujui_tl', to: 'dikembalikan', roles: ['admin', 'superadmin'], note: true },
};

const photoStore = () => getStore('pengajuan-foto');
const jadwalStore = () => getStore('jadwal');
const JADWAL_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const JADWAL_MAX = 4 * 1024 * 1024;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });
const fail = (m, s = 400) => json({ error: m }, s);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const fmtTime = (iso) => new Intl.DateTimeFormat('id-ID', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const pub = (u) => ({ id: u.id, ops: u.ops, name: u.name, role: u.role, kind: u.kind, active: u.active });
const safeEq = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

async function auth(req) {
  const id = verify((req.headers.get('authorization') || '').replace(/^Bearer /, ''));
  if (!id) return null;
  // Data pengguna selalu diambil ulang dari spreadsheet, jadi perubahan level/aktif langsung berlaku.
  const u = (await getUsers()).find((x) => x.id.toLowerCase() === id.toLowerCase());
  return u && u.active ? u : null;
}

// Pemilik selalu boleh melihat pengajuannya. scope "team" menambah akses sesuai userlevel.
function canSee(u, r, scope) {
  if (r.uid === u.id) return true;
  if (scope === 'mine') return false;
  return BACKEND_ROLES.includes(u.role);
}

async function visible(u, scope) {
  return (await readAll())
    .filter((r) => canSee(u, r, scope))
    .sort((a, b) => b.created.localeCompare(a.created));
}

// Petunjuk lupa password atau ID. Tidak pernah mengembalikan password.
async function hintRoute(req) {
  const b = await req.json().catch(() => null);
  const key = String(b?.login || '').trim().toLowerCase();
  if (!key) return fail('Isi ID Login');
  const u = (await getUsers({ fresh: true })).find((x) => x.id.toLowerCase() === key || (x.ops && x.ops.toLowerCase() === key));
  if (!u || !u.active) return json({ status: 'hubungi' });
  return json({ status: u.changed ? 'sudah_diubah' : 'belum_diubah', id: u.id });
}

const fmtTanggal = (ms) => new Date(ms).toLocaleDateString('id-ID', { timeZone: 'Asia/Makassar', day: 'numeric', month: 'long', year: 'numeric' });

// Ubah password oleh pemilik akun. Ditulis langsung ke sheet Users (kolom E) dan waktunya ke kolom H.
async function changePassword(u, req) {
  const b = await req.json().catch(() => null);
  if (!b) return fail('Data tidak valid');
  const row = (await getUsers({ fresh: true })).find((x) => x.id === u.id);
  if (!row) return fail('Akun tidak ditemukan', 404);
  const oldP = String(b.old || '');
  const newP = String(b.new || '');
  const conf = String(b.confirm || '');
  if (oldP !== row.pin) return fail('Password lama tidak sesuai', 403);
  if (!/^[A-Za-z0-9]{6,20}$/.test(newP)) return fail('Password baru harus 6 sampai 20 huruf atau angka, tanpa spasi');
  if (newP !== conf) return fail('Konfirmasi password tidak sama');
  if (newP === oldP) return fail('Password baru harus berbeda dari password lama');
  const last = row.lastChange ? Date.parse(row.lastChange) : 0;
  const next = last + 7 * 864e5;
  if (last && Date.now() < next) {
    return fail(`Password hanya bisa diubah 1 kali dalam seminggu. Coba lagi mulai ${fmtTanggal(next)}.`, 429);
  }
  const tab = process.env.SHEET_TAB || 'Users';
  await batchUpdateValues(process.env.SHEET_ID, [
    { range: `${tab}!E${row.row}`, values: [[newP]] },
    { range: `${tab}!H${row.row}`, values: [[new Date().toISOString()]] },
  ]);
  await getUsers({ fresh: true });
  return json({ ok: true });
}

async function login(req) {
  const { id = '', pin = '' } = await req.json().catch(() => ({}));
  const key = String(id).trim().toLowerCase();
  if (!key) return fail('ID wajib diisi', 400);
  // Saat masuk, selalu baca sheet Users langsung agar perubahan Userlevel, Jenis, dan PIN langsung berlaku.
  const u = (await getUsers({ fresh: true })).find(
    (x) => x.id.toLowerCase() === key || (x.ops && x.ops.toLowerCase() === key)
  );
  if (!u || !u.active || !u.pin || !safeEq(u.pin, String(pin))) return fail('ID atau password salah', 401);
  return json({ token: sign(u.id), user: pub(u) });
}

async function listRequests(u, url) {
  const scope = url.searchParams.get('scope') === 'team' ? 'team' : 'mine';
  if (scope === 'team' && !BACKEND_ROLES.includes(u.role)) return fail('Akses ditolak', 403);
  return json({ requests: await visible(u, scope) });
}

// Validasi isi pengajuan. Dipakai saat mengirim dan saat mengubah. Mengembalikan { err, code } atau { v }.
async function checkInput(u, b) {
  if (!b || !TYPES.includes(b.type)) return { err: 'Jenis pengajuan tidak valid' };
  // Tukar Tanggal, Tambah Hari Kerja, dan Izin hanya untuk DW Reguler.
  const allowedTypes = u.kind === 'reguler' ? TYPES : OPERATOR_TYPES;
  if (!allowedTypes.includes(b.type)) return { err: 'Jenis pengajuan ini hanya tersedia untuk DW Reguler', code: 403 };

  let from = String(b.from || '');
  if (!DATE.test(from)) return { err: 'Tanggal tidak valid' };
  // Tanggal dari kalender. Cuti dan Sakit boleh banyak tanggal, jenis lain tepat satu.
  let dates = Array.isArray(b.dates) ? [...new Set(b.dates.map(String))].sort() : [from];
  if (!dates.length || !dates.every((d) => DATE.test(d))) return { err: 'Pilih tanggal dari kalender' };
  if (!RANGE_TYPES.includes(b.type) && dates.length > 1) return { err: 'Pilih satu tanggal' };

  let to = from;
  if (RANGE_TYPES.includes(b.type)) to = String(b.to || from);
  if (b.type === 'tukar') {
    // Tukar tanggal: tanggal kerja yang ditukar (from) dan tanggal pengganti (to). Tidak memakai shift.
    to = String(b.to || '');
    if (!DATE.test(to)) return { err: 'Isi tanggal pengganti' };
    if (to === from) return { err: 'Tanggal pengganti harus berbeda dari tanggal yang ditukar' };
  }
  if (!DATE.test(to)) return { err: 'Tanggal tidak valid' };
  if (from < today() || to < today()) return { err: 'Tanggal tidak boleh sebelum hari ini' };
  if (b.type !== 'tukar' && to < from) return { err: 'Tanggal selesai harus sama atau setelah tanggal mulai' };
  if (b.type !== 'tukar' && dates.some((d) => d < today())) return { err: 'Tanggal tidak boleh sebelum hari ini' };

  const note = String(b.note || '').trim();
  if (!note) return { err: 'Alasan wajib diisi' };

  // Periksa tanggal terhadap sheet Jadwal. Sakit dan Izin membuang tanggal yang tidak cocok.
  if (b.type === 'tukar') dates = [from, to];
  let check;
  try {
    check = await validateDates({ type: b.type, ops: u.ops || u.id, dates, shift: Number(b.shift) || null, from, to });
  } catch (e) {
    return { err: e.message };
  }
  dates = check.dates;
  if (b.type !== 'tukar') { from = dates[0]; to = dates[dates.length - 1]; }

  // Shift untuk Sakit, Izin, dan Tambah Hari Kerja.
  const shift = SHIFT_TYPES.includes(b.type) ? Number(b.shift) : null;
  if (SHIFT_TYPES.includes(b.type) && ![1, 2, 3].includes(shift)) return { err: 'Pilih shift' };

  return { v: { type: b.type, from, to, dates, shift, note, check } };
}

function checkPhotos(list) {
  for (const p of list) {
    if (typeof p !== 'string' || !p.startsWith('data:image/jpeg;base64,') || p.length > 1_500_000) {
      return 'Foto tidak valid atau terlalu besar';
    }
  }
  return null;
}

function noteText(v) {
  return (v.note + (v.check.tanpaJadwal ? ' [Tanpa jadwal: OpsID tidak ditemukan di sheet Jadwal]' : '')).slice(0, 1000);
}

async function createRequest(u, req) {
  const b = await req.json().catch(() => null);
  const r0 = await checkInput(u, b);
  if (r0.err) return fail(r0.err, r0.code || 400);
  const photos = Array.isArray(b.photos) ? b.photos.slice(0, 3) : [];
  const bad = checkPhotos(photos);
  if (bad) return fail(bad);
  if (b.type === 'sakit' && photos.length < 1) return fail('Foto surat dokter wajib dilampirkan untuk Sakit');

  const v = r0.v;
  const at = new Date().toISOString();
  // Nama dan Ops ID diambil dari spreadsheet Users, bukan dari browser.
  const rec = {
    id: randomUUID(),
    created: at,
    uid: u.id,
    name: u.name,
    ops: u.ops,
    type: v.type,
    from: v.from,
    to: v.to,
    shift: v.shift,
    shift2: null,
    note: noteText(v),
    photos: photos.length,
    status: 'menunggu_tl',
    log: [{ by: u.name, role: u.role, action: 'ajukan', note: '', at, via: 'frontend', dates: v.dates, ...(v.check.dropped.length ? { dropped: v.check.dropped } : {}) }],
  };

  await appendOne(rec);
  if (photos.length) await photoStore().setJSON(`foto:${rec.id}`, photos);
  return json({ request: rec }, 201);
}

// Ubah pengajuan oleh pemiliknya. Hanya boleh selama status masih "menunggu TL" dan jenisnya tidak berubah.
async function editRequest(u, req) {
  const b = await req.json().catch(() => null);
  if (!b) return fail('Data tidak valid');
  const r = (await readAll({ fresh: true })).find((x) => x.id === b.id);
  if (!r) return fail('Pengajuan tidak ditemukan', 404);
  if (r.uid !== u.id) return fail('Hanya pemilik pengajuan yang bisa mengubah', 403);
  if (r.status !== 'menunggu_tl') return fail('Pengajuan sudah disetujui TL atau diproses, tidak bisa diubah', 409);
  if (b.type !== r.type) return fail('Jenis pengajuan tidak bisa diubah. Batalkan lalu ajukan ulang.');

  const r0 = await checkInput(u, b);
  if (r0.err) return fail(r0.err, r0.code || 400);

  // Foto: jika dikirim foto baru, foto lama diganti. Jika tidak, foto lama tetap dipakai.
  const newPhotos = Array.isArray(b.photos) && b.photos.length ? b.photos.slice(0, 3) : null;
  if (newPhotos) {
    const bad = checkPhotos(newPhotos);
    if (bad) return fail(bad);
  }
  const finalCount = newPhotos ? newPhotos.length : Number(r.photos || 0);
  if (r.type === 'sakit' && finalCount < 1) return fail('Foto surat dokter wajib dilampirkan untuk Sakit');

  const v = r0.v;
  const at = new Date().toISOString();
  r.log = r.log || [];
  Object.assign(r, { from: v.from, to: v.to, shift: v.shift, note: noteText(v), photos: finalCount });
  r.log.push({ by: u.name, role: u.role, action: 'edit', note: '', at, via: 'frontend', dates: v.dates, ...(v.check.dropped.length ? { dropped: v.check.dropped } : {}) });
  try {
    await updateOne(r, 'menunggu_tl');
  } catch (e) {
    if (e instanceof ConflictError) return fail('Pengajuan baru saja diproses. Muat ulang halaman.', 409);
    throw e;
  }
  if (newPhotos) await photoStore().setJSON(`foto:${r.id}`, newPhotos);
  return json({ request: r });
}

async function act(u, req) {
  const { id, action, note = '' } = await req.json().catch(() => ({}));
  const rule = RULES[action];
  if (!rule) return fail('Aksi tidak valid');

  const r = (await readAll({ fresh: true })).find((x) => x.id === id);
  if (!r) return fail('Pengajuan tidak ditemukan', 404);

  if (!rule.roles.includes(u.role) || r.status !== rule.from) {
    return fail('Pengajuan ini bukan untuk Anda, atau statusnya sudah berubah', 403);
  }
  const catatan = String(note).trim();
  if (rule.note && !catatan) return fail('Isi catatan untuk menolak atau mengembalikan');

  // Saat Admin menyelesaikan pengajuan, tulis ke sheet Jadwal. Jika gagal, status tidak berubah.
  let jadwal = null;
  if (action === 'check') {
    jadwal = await applyToJadwal(r);
    if (r.type === 'tukar' && jadwal.shift) r.shift = jadwal.shift;
  }

  const at = new Date().toISOString();
  r.status = rule.to;
  r.by = u.name;
  r.at = at;
  r.noteProc = catatan.slice(0, 500);
  r.log.push({ by: u.name, role: u.role, action, note: r.noteProc, at, via: 'backend', ...(jadwal ? { jadwal } : {}) });
  try {
    await updateOne(r, rule.from);
  } catch (e) {
    if (e instanceof ConflictError) return fail('Pengajuan ini baru saja diproses orang lain. Muat ulang halaman.', 409);
    throw e;
  }
  return json({ request: r, jadwal });
}

// Karyawan membatalkan pengajuannya sendiri selama masih menunggu Team Leader.
async function cancel(u, req) {
  const { id } = await req.json().catch(() => ({}));
  const r = (await readAll({ fresh: true })).find((x) => x.id === id);
  if (!r) return fail('Pengajuan tidak ditemukan', 404);
  if (r.uid !== u.id) return fail('Hanya pemilik pengajuan yang bisa membatalkan', 403);
  if (r.status !== 'menunggu_tl') return fail('Pengajuan sudah diproses, tidak bisa dibatalkan', 409);

  const at = new Date().toISOString();
  r.status = 'dibatalkan';
  r.by = u.name;
  r.at = at;
  r.noteProc = 'Dibatalkan oleh karyawan';
  r.log.push({ by: u.name, role: u.role, action: 'cancel', note: '', at, via: 'frontend' });
  try {
    await updateOne(r, 'menunggu_tl');
  } catch (e) {
    if (e instanceof ConflictError) return fail('Pengajuan ini baru saja diproses Team Leader, tidak bisa dibatalkan.', 409);
    throw e;
  }
  return json({ request: r });
}

async function photos(u, id) {
  const r = (await readAll()).find((x) => x.id === id);
  if (!r || !canSee(u, r, 'team')) return fail('Tidak ditemukan', 404);
  return json((await photoStore().get(`foto:${id}`, { type: 'json' })) || []);
}

async function users(u) {
  if (!BACKEND_ROLES.includes(u.role)) return fail('Akses ditolak', 403);
  return json({ users: (await getUsers()).map(pub) });
}

// ---------- Jadwal: file PDF/foto dari Backend, bisa diunduh Frontend ----------
async function jadwalList() {
  const st = jadwalStore();
  const { blobs } = await st.list({ prefix: 'm:' });
  const items = (await Promise.all(blobs.map((b) => st.get(b.key, { type: 'json' }))))
    .filter(Boolean)
    .sort((a, b) => b.created.localeCompare(a.created));
  return json({ items });
}

async function jadwalCreate(u, req) {
  if (!BACKEND_ROLES.includes(u.role)) return fail('Akses ditolak', 403);
  const b = await req.json().catch(() => null);
  if (!b) return fail('Data tidak valid');
  const title = String(b.title || '').trim().slice(0, 120);
  if (!title) return fail('Isi judul jadwal');
  const mime = String(b.mime || '');
  if (!JADWAL_MIME.includes(mime)) return fail('Format harus PDF atau foto');
  const prefix = `data:${mime};base64,`;
  const data = String(b.data || '');
  if (!data.startsWith(prefix)) return fail('File tidak valid');
  const base64 = data.slice(prefix.length);
  const size = Math.floor((base64.length * 3) / 4);
  if (size > JADWAL_MAX) return fail('Ukuran file maksimal 4 MB');

  const id = randomUUID();
  const meta = {
    id, title, mime, size,
    name: String(b.name || 'jadwal').slice(0, 160),
    created: new Date().toISOString(),
    by: u.name,
  };
  const st = jadwalStore();
  await st.setJSON(`m:${id}`, meta);
  await st.set(`d:${id}`, base64);
  return json({ item: meta }, 201);
}

async function jadwalFile(id) {
  const st = jadwalStore();
  const meta = await st.get(`m:${id}`, { type: 'json' });
  if (!meta) return fail('Tidak ditemukan', 404);
  const base64 = await st.get(`d:${id}`, { type: 'text' });
  if (!base64) return fail('Berkas tidak ditemukan', 404);
  const safe = meta.name.replace(/[^\w.\- ]/g, '_');
  return new Response(Buffer.from(base64, 'base64'), {
    headers: { 'content-type': meta.mime, 'content-disposition': `attachment; filename="${safe}"` },
  });
}

async function jadwalDelete(u, id) {
  if (!BACKEND_ROLES.includes(u.role)) return fail('Akses ditolak', 403);
  const st = jadwalStore();
  await st.delete(`m:${id}`);
  await st.delete(`d:${id}`);
  return json({ ok: true });
}

async function exportXlsx(u, url) {
  if (!BACKEND_ROLES.includes(u.role)) return fail('Akses ditolak', 403);
  const month = url.searchParams.get('month') || 'all';
  const rows = (await visible(u, 'team')).filter((r) => month === 'all' || r.from.startsWith(month));

  const opsTxt = /^ops/i.test(String(u.ops || u.id)) ? String(u.ops || u.id) : `Ops ${u.ops || u.id}`;
  const who = `${u.name} · ${opsTxt}`;
  const cols = [
    { h: 'No', w: 6, v: (r, i) => i + 1 },
    { h: 'Dibuat', w: 18, v: (r) => fmtTime(r.created) },
    { h: 'Jenis', w: 18, v: (r) => T[r.type] },
    { h: 'Nama', w: 24, v: (r) => r.name },
    { h: 'Ops ID', w: 12, v: (r) => r.ops },
    { h: 'Tanggal / ditukar', w: 14, v: (r) => r.from },
    { h: 'Sampai / pengganti', w: 16, v: (r) => r.to },
    { h: 'Shift', w: 14, v: (r) => (r.shift ? `Shift ${r.shift}` : '-') },
    { h: 'Alasan', w: 40, v: (r) => r.note },
    { h: 'Status', w: 26, v: (r) => LABEL[r.status] || r.status },
    { h: 'Riwayat persetujuan', w: 50, v: (r) => r.log.map((l) => `${l.by} ${ACT[l.action] || l.action}${l.note ? ' (' + l.note + ')' : ''}`).join(' | ') },
  ];

  const wb = new ExcelJS.Workbook();
  wb.creator = u.name;
  wb.created = new Date();
  const ws = wb.addWorksheet('Rekap Pengajuan', {
    views: [{ state: 'frozen', ySplit: 3 }],
    pageSetup: { orientation: 'landscape', fitToWidth: 1, fitToHeight: 0 },
  });
  cols.forEach((c, i) => (ws.getColumn(i + 1).width = c.w));

  // Watermark: judul, baris nama & Ops ID, dan footer di setiap halaman cetak.
  ws.headerFooter = { oddFooter: `&L&8${who.replace(/&/g, '&&')}&R&8Halaman &P / &N` };
  ws.mergeCells(1, 1, 1, cols.length);
  const title = ws.getCell('A1');
  title.value = `Rekap Pengajuan Karyawan — ${month === 'all' ? 'Semua periode' : month}`;
  title.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFEE4D2D' } };

  ws.mergeCells(2, 1, 2, cols.length);
  const wm = ws.getCell('A2');
  wm.value = `Diunduh oleh ${who} · ${fmtTime(new Date().toISOString())} WIB`;
  wm.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF5D6B6C' } };

  const hr = ws.addRow(cols.map((c) => c.h));
  hr.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } };
  hr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEE4D2D' } };

  rows.forEach((r, i) => {
    const row = ws.addRow(cols.map((c) => c.v(r, i)));
    row.font = { name: 'Arial', size: 10 };
    row.alignment = { vertical: 'top', wrapText: true };
  });

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="rekap-pengajuan-${month}.xlsx"`,
    },
  });
}

export default async (req) => {
  const url = new URL(req.url);
  const p = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const m = req.method;
  try {
    if (p === 'login' && m === 'POST') return await login(req);
    if (p === 'hint' && m === 'POST') return await hintRoute(req);

    const u = await auth(req);
    if (!u) return fail('Sesi berakhir, silakan masuk lagi', 401);

    if (p === 'me' && m === 'GET') return json({ user: pub(u) });
    if (p === 'requests' && m === 'GET') return await listRequests(u, url);
    if (p === 'requests' && m === 'POST') return await createRequest(u, req);
    if (p === 'requests-edit' && m === 'POST') return await editRequest(u, req);
    if (p === 'password' && m === 'POST') return await changePassword(u, req);
    if (p === 'act' && m === 'POST') return await act(u, req);
    if (p === 'cancel' && m === 'POST') return await cancel(u, req);
    if (p.startsWith('photos/') && m === 'GET') return await photos(u, decodeURIComponent(p.slice(7)));
    if (p === 'users' && m === 'GET') return await users(u);
    if (p === 'export' && m === 'GET') return await exportXlsx(u, url);
    if (p === 'jadwal-bulan' && m === 'GET') return json({ bulan: await listJadwalMonths() });
    if (p === 'jadwal-hari' && m === 'GET') {
      const ym = url.searchParams.get('bulan') || '';
      if (!/^\d{4}-\d{2}$/.test(ym)) return fail('Bulan tidak valid');
      return json(await scheduleCodes(u.ops || u.id, ym));
    }
    if (p === 'jadwal-tabel' && m === 'GET') {
      const ym = url.searchParams.get('bulan') || '';
      if (!/^\d{4}-\d{2}$/.test(ym)) return fail('Bulan tidak valid');
      try {
        return json(await jadwalTabel(ym, u));
      } catch (e) {
        return fail(e.message, 404);
      }
    }
    if (p === 'jadwal-gambar' && m === 'GET') {
      const ym = url.searchParams.get('bulan') || '';
      if (!/^\d{4}-\d{2}$/.test(ym)) return fail('Bulan tidak valid');
      try {
        return new Response(await jadwalGambar(ym, u), { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store' } });
      } catch (e) {
        return fail(e.message, 404);
      }
    }
    if (p === 'jadwal' && m === 'GET') return await jadwalList();
    if (p === 'jadwal' && m === 'POST') return await jadwalCreate(u, req);
    if (p.startsWith('jadwal/') && m === 'GET') return await jadwalFile(decodeURIComponent(p.slice(7)));
    if (p.startsWith('jadwal/') && m === 'DELETE') return await jadwalDelete(u, decodeURIComponent(p.slice(7)));

    return fail('Tidak ditemukan', 404);
  } catch (e) {
    console.error(e);
    return fail(e.message || 'Terjadi kesalahan di server', 500);
  }
};

export const config = { path: '/api/*' };
