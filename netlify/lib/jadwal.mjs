// Sinkron pengajuan yang sudah Selesai ke sheet Jadwal (Work Permit).
//
// Struktur sheet Jadwal (mengikuti README Work Permit):
//   - Satu tab per bulan bernama "Jadwal <Bulan> <Tahun>", contoh "Jadwal Des 2026".
//   - Baris header memuat "OpsID" di kolom C dan angka tanggal 1..31 di kolom F..AJ.
//   - Satu baris per karyawan. Sel tanggal berisi kode: 1/2/3 = shift, L/HLN = libur,
//     C = cuti, S = sakit, I = izin, R = resign.
//
// Aturan per jenis pengajuan:
//   cuti   : setiap tanggal dalam rentang -> C.
//   sakit  : setiap tanggal -> S, hanya jika sel berisi shift yang sama dengan shift pengajuan.
//   izin   : sama seperti sakit, dengan kode I.
//   tambah : tanggal -> shift pengajuan, hanya jika sel masih libur (L/HLN/kosong).
//   tukar  : tanggal yang ditukar -> L (shift asalnya dicatat),
//            tanggal pengganti -> shift asal, hanya jika tanggal pengganti masih libur.
// Sel yang tidak cocok dilewati dan dicatat sebagai "dilewati" supaya bisa dicek manual.
// Penulisan dilakukan sekali (batch) setelah semua sel dicek. Jika gagal, tidak ada yang ditulis.
import { readRange, batchUpdateValues, listSheetTitles } from './sheets.mjs';
import { dateRange, dateProblem, MONTHS, WORK, OFF, LIHAT_SEMUA } from './aturan.mjs';
import { buildJadwalSvg } from './gambar.mjs';

const LABEL = { cuti: 'Cuti', sakit: 'Sakit', izin: 'Izin', tambah: 'Tambah Hari Kerja', tukar: 'Tukar Tanggal' };
const CODE = { cuti: 'C', sakit: 'S', izin: 'I' };
const DAY_COL_FIRST = 5;  // kolom F (indeks 0)
const DAY_COL_LAST = 35;  // kolom AJ
const READ_COLS = 'AJ';
const READ_ROWS = 400;

// Tidak ada cadangan ke spreadsheet lain: lebih baik gagal jelas daripada menulis ke file yang salah.
const sheetId = () => {
  const id = process.env.JADWAL_SHEET_ID;
  if (!id) throw new Error('JADWAL_SHEET_ID belum diatur di Netlify. Pengajuan belum diselesaikan.');
  return id;
};

const tabName = (ym) => {
  const [y, m] = ym.split('-');
  return `Jadwal ${MONTHS[Number(m) - 1]} ${y}`;
};
const tabFor = (ymd) => tabName(ymd.slice(0, 7));

// Indeks kolom (0-based) -> huruf A1, contoh 0 -> A, 5 -> F, 35 -> AJ.
const colLetter = (i) =>
  (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));


/** Daftar langkah yang harus dilakukan untuk satu pengajuan. */
function planFor(r) {
  const shift = r.shift ? String(r.shift) : '';
  // Tanggal yang dipilih dari kalender disimpan di log pengajuan. Tanpa itu, pakai rentang Mulai-Sampai.
  const sub = [...(r.log || [])].reverse().find((l) => Array.isArray(l.dates));
  const days = sub ? sub.dates : dateRange(r.from, r.to);
  if (r.type === 'cuti') return days.map((date) => ({ date, mode: 'force' }));
  if (r.type === 'sakit' || r.type === 'izin') {
    return days.map((date) => ({ date, mode: 'shift', shift, code: CODE[r.type] }));
  }
  if (r.type === 'tambah') return [{ date: r.from, mode: 'fill', shift }];
  if (r.type === 'tukar') return [{ date: r.from, mode: 'swapOut' }, { date: r.to, mode: 'swapIn' }];
  return [];
}

/** Mencari baris karyawan (kolom C) dan kolom tanggal (header) di satu tab. Mengembalikan -1 bila tidak ada. */
function locate(grid, ops, date) {
  const { rows, head } = grid;
  const day = String(Number(date.slice(8, 10)));
  const j = rows[head].findIndex((h, k) => k >= DAY_COL_FIRST && k <= DAY_COL_LAST && String(h ?? '').trim() === day);
  const want = String(ops ?? '').trim().toUpperCase();
  const i = rows.findIndex((row, k) => k > head && String(row[2] ?? '').trim().toUpperCase() === want);
  return { i, j };
}

/**
 * Menulis pengajuan yang disetujui ke sheet Jadwal.
 * Mengembalikan { applied: [...], skipped: [...], shift } ; shift terisi untuk Tukar Tanggal (dipakai untuk kolom Shift).
 * Melempar error bila tab bulan tidak ada atau format sheet tidak sesuai. Dalam kasus itu tidak ada yang ditulis.
 */
export async function applyToJadwal(r) {
  const id = sheetId();
  const steps = planFor(r);
  const result = { applied: [], skipped: [], shift: null };
  if (!steps.length) return result;

  const grids = {};
  for (const tab of [...new Set(steps.map((s) => tabFor(s.date)))]) {
    let rows;
    try {
      rows = await readRange(id, `'${tab}'!A1:${READ_COLS}${READ_ROWS}`);
    } catch {
      throw new Error(`Tab "${tab}" tidak ditemukan di sheet Jadwal. Pengajuan belum diselesaikan.`);
    }
    const head = rows.findIndex((row) => String(row[2] ?? '').trim().toLowerCase() === 'opsid');
    if (head < 0) throw new Error(`Baris header "OpsID" tidak ditemukan di tab "${tab}"`);
    grids[tab] = { rows, head };
  }

  const updates = [];
  let swapShift = null;

  for (const s of steps) {
    const tab = tabFor(s.date);
    const label = `${LABEL[r.type]} ${s.date}`;
    const skip = (why) => result.skipped.push(`${label}: ${why}`);
    const put = (code) => {
      updates.push({ range: `'${tab}'!${colLetter(loc.j)}${loc.i + 1}`, values: [[code]] });
      result.applied.push(`${label} -> ${code}`);
    };

    const loc = locate(grids[tab], r.ops, s.date);
    if (loc.i < 0) { skip(`OpsID ${r.ops} tidak ditemukan di ${tab}`); continue; }
    if (loc.j < 0) { skip(`kolom tanggal ${s.date.slice(8)} tidak ditemukan di ${tab}`); continue; }

    const row = grids[tab].rows[loc.i];
    const cur = String(row[loc.j] ?? '').trim().toUpperCase();
    if (cur === 'R') { skip('karyawan sudah resign pada tanggal ini'); continue; }

    switch (s.mode) {
      case 'force':
        put('C');
        break;
      case 'shift':
        if (!s.shift) skip('shift pengajuan belum diisi');
        else if (cur !== s.shift) skip(`sel berisi "${cur || 'kosong'}", tidak sama dengan Shift ${s.shift}`);
        else put(s.code);
        break;
      case 'fill':
        if (!s.shift) skip('shift pengajuan belum diisi');
        else if (!OFF.includes(cur)) skip(`sel sudah berisi "${cur}"`);
        else put(s.shift);
        break;
      case 'swapOut':
        if (!WORK.includes(cur)) skip(`tanggal yang ditukar bukan hari kerja (sel "${cur || 'kosong'}")`);
        else { swapShift = cur; put('L'); }
        break;
      case 'swapIn':
        if (!swapShift) skip('shift asal tidak diketahui, tanggal pengganti tidak diubah');
        else if (!OFF.includes(cur)) skip(`tanggal pengganti sudah berisi "${cur}"`);
        else put(swapShift);
        break;
    }
  }

  if (swapShift) result.shift = Number(swapShift);
  if (updates.length) await batchUpdateValues(id, updates);
  return result;
}

/** Daftar bulan (YYYY-MM) yang tab jadwalnya sudah ada di spreadsheet, urut dari yang paling awal. */
export async function listJadwalMonths() {
  const titles = await listSheetTitles(sheetId());
  const out = [];
  for (const t of titles) {
    const m = /^Jadwal (\w{3}) (\d{4})$/.exec(t);
    if (!m) continue;
    const idx = MONTHS.indexOf(m[1]);
    if (idx >= 0) out.push(`${m[2]}-${String(idx + 1).padStart(2, '0')}`);
  }
  return out.sort();
}

/**
 * Kode jadwal satu karyawan untuk satu bulan.
 * tabExists: false jika tab bulan belum dibuat. hasRow: false jika OpsID tidak ada di jadwal.
 * codes: { 'YYYY-MM-DD': '1' | 'L' | ... }
 */
export async function scheduleCodes(ops, ym) {
  const id = sheetId();
  const tab = tabName(ym);
  const titles = await listSheetTitles(id);
  if (!titles.includes(tab)) return { tab, tabExists: false, hasRow: false, codes: {} };

  const rows = await readRange(id, `'${tab}'!A1:${READ_COLS}${READ_ROWS}`);
  const head = rows.findIndex((row) => String(row[2] ?? '').trim().toLowerCase() === 'opsid');
  if (head < 0) throw new Error(`Baris header "OpsID" tidak ditemukan di tab "${tab}"`);
  const want = String(ops ?? '').trim().toUpperCase();
  const i = rows.findIndex((row, k) => k > head && String(row[2] ?? '').trim().toUpperCase() === want);

  const codes = {};
  if (i >= 0) {
    for (let j = DAY_COL_FIRST; j <= DAY_COL_LAST; j++) {
      const day = String(rows[head][j] ?? '').trim();
      if (!/^\d{1,2}$/.test(day)) continue;
      codes[`${ym}-${day.padStart(2, '0')}`] = String(rows[i][j] ?? '').trim().toUpperCase();
    }
  }
  return { tab, tabExists: true, hasRow: i >= 0, codes };
}

/**
 * Memeriksa tanggal pengajuan terhadap sheet Jadwal.
 * Mengembalikan { dates, dropped, tanpaJadwal }. Melempar Error dengan pesan untuk pengguna jika ditolak.
 *  - Sakit dan Izin: tanggal yang tidak cocok dibuang (dropped), sisanya dipakai.
 *  - Cuti, Tambah Hari Kerja, Tukar Tanggal: satu saja tidak cocok, seluruh pengajuan ditolak.
 *  - OpsID tidak ada di jadwal: semua tanggal diterima dan tanpaJadwal = true (dicatat di keterangan).
 */
export async function validateDates({ type, ops, dates, shift, from, to }) {
  if (type === 'tukar') {
    const a = await scheduleCodes(ops, from.slice(0, 7));
    const b = await scheduleCodes(ops, to.slice(0, 7));
    if (!a.tabExists) throw new Error(`Jadwal bulan ${from.slice(0, 7)} belum tersedia`);
    if (!b.tabExists) throw new Error(`Jadwal bulan ${to.slice(0, 7)} belum tersedia`);
    if (!a.hasRow || !b.hasRow) return { dates: [from, to], dropped: [], tanpaJadwal: true };
    const pa = dateProblem('tukar', a.codes[from], null, 'from');
    const pb = dateProblem('tukar', b.codes[to], null, 'to');
    const errs = [pa && `tanggal ditukar ${from}: ${pa}`, pb && `tanggal pengganti ${to}: ${pb}`].filter(Boolean);
    if (errs.length) throw new Error(errs.join('; '));
    return { dates: [from, to], dropped: [], tanpaJadwal: false };
  }

  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const info = {};
  for (const ym of months) {
    info[ym] = await scheduleCodes(ops, ym);
    if (!info[ym].tabExists) throw new Error(`Jadwal bulan ${ym} belum tersedia`);
  }
  if (!months.every((ym) => info[ym].hasRow)) return { dates, dropped: [], tanpaJadwal: true };

  const kept = [], dropped = [], errs = [];
  for (const d of dates) {
    const code = info[d.slice(0, 7)].codes[d];
    const p = code === undefined ? 'tanggal tidak ada di jadwal' : dateProblem(type, code, shift);
    if (!p) kept.push(d);
    else if (type === 'sakit' || type === 'izin') dropped.push(d);
    else errs.push(`${d} (${p})`);
  }
  if (errs.length) throw new Error(`Tanggal tidak bisa dipilih: ${errs.join(', ')}`);
  if (!kept.length) throw new Error(`Tidak ada tanggal yang cocok dengan Shift ${shift}`);
  return { dates: kept, dropped, tanpaJadwal: false };
}

/** Mengubah isi tab bulan menjadi bagian-bagian (departemen) dan baris karyawan. */
function parseTable(rows, ym) {
  const head = rows.findIndex((row) => String(row[2] ?? '').trim().toLowerCase() === 'opsid');
  if (head < 0) throw new Error('Baris header "OpsID" tidak ditemukan');
  const hdr = rows[head];
  const [yr, mo] = ym.split('-').map(Number);
  const days = [];
  for (let j = DAY_COL_FIRST; j <= DAY_COL_LAST; j++) {
    const v = Number(String(hdr[j] ?? '').trim());
    if (Number.isInteger(v) && v >= 1 && v <= 31) {
      const w = new Date(Date.UTC(yr, mo - 1, v)).getUTCDay();
      days.push({ j, d: v, wk: w === 0 || w === 6 });
    }
  }
  // Departemen = nama bagian di kolom A (misalnya "DW REGULER PRIA"). Sub-blok "Tim n" di kolom E
  // digabung ke departemen yang sama dan ditampilkan sebagai keterangan di kolom Role.
  const sections = new Map();
  let dept = null;
  let tim = '';
  for (let k = head + 1; k < rows.length; k++) {
    const row = rows[k] || [];
    const name = String(row[0] ?? '').trim();
    const ops = String(row[2] ?? '').trim();
    if (ops) {
      if (!dept) { dept = 'Lainnya'; sections.set(dept, { title: dept, rows: [] }); }
      const codes = {};
      for (const x of days) codes[x.d] = String(row[x.j] ?? '').trim().toUpperCase();
      const role = [String(row[3] ?? '').trim(), tim].filter(Boolean).join(' · ');
      sections.get(dept).rows.push({ name, ops, role, codes });
    } else if (name && name.toLowerCase() !== 'no name') {
      dept = name;
      tim = String(row[4] ?? '').trim();
      if (!sections.has(dept)) sections.set(dept, { title: dept, rows: [] });
    }
  }
  return {
    ym,
    days: days.map((x) => ({ d: x.d, wk: x.wk })),
    sections: [...sections.values()].filter((s) => s.rows.length),
  };
}

/**
 * Tabel jadwal satu bulan untuk pengguna tertentu.
 * Karyawan hanya menerima bagian (departemen) yang memuat OpsID-nya. TL, Admin, dan Superadmin menerima semua bagian.
 */
export async function jadwalTabel(ym, u) {
  const id = sheetId();
  const tab = tabName(ym);
  const titles = await listSheetTitles(id);
  if (!titles.includes(tab)) throw new Error(`Jadwal ${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)} belum tersedia`);
  const rows = await readRange(id, `'${tab}'!A1:${READ_COLS}${READ_ROWS}`);
  const table = parseTable(rows, ym);
  if (LIHAT_SEMUA.includes(u.role)) return { ...table, note: '' };
  const me = String(u.ops || u.id || '').trim().toUpperCase();
  // Karyawan melihat seluruh departemen tempat OpsID-nya berada, bukan departemen lain.
  const sections = table.sections.filter((s) => s.rows.some((r) => r.ops.toUpperCase() === me));
  return { ...table, sections, note: sections.length ? '' : 'OpsID Anda belum ditemukan di jadwal bulan ini.' };
}

/** Gambar SVG untuk unduhan PNG, berisi bagian yang boleh dilihat pengguna. */
export async function jadwalGambar(ym, u) {
  return buildJadwalSvg(await jadwalTabel(ym, u));
}
