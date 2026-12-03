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
import { readRange, batchUpdateValues } from './sheets.mjs';

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const LABEL = { cuti: 'Cuti', sakit: 'Sakit', izin: 'Izin', tambah: 'Tambah Hari Kerja', tukar: 'Tukar Tanggal' };
const CODE = { cuti: 'C', sakit: 'S', izin: 'I' };
const WORK = ['1', '2', '3'];
const OFF = ['L', 'HLN', ''];
const DAY_COL_FIRST = 5;  // kolom F (indeks 0)
const DAY_COL_LAST = 35;  // kolom AJ
const READ_COLS = 'AJ';
const READ_ROWS = 400;

const sheetId = () => {
  const id = process.env.JADWAL_SHEET_ID || process.env.HISTORY_SHEET_ID;
  if (!id) throw new Error('JADWAL_SHEET_ID belum diatur di Netlify');
  return id;
};

const tabFor = (ymd) => {
  const [y, m] = ymd.split('-');
  return `Jadwal ${BULAN[Number(m) - 1]} ${y}`;
};

// Indeks kolom (0-based) -> huruf A1, contoh 0 -> A, 5 -> F, 35 -> AJ.
const colLetter = (i) =>
  (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));

const dateRange = (from, to) => {
  const out = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};

/** Daftar langkah yang harus dilakukan untuk satu pengajuan. */
function planFor(r) {
  const shift = r.shift ? String(r.shift) : '';
  if (r.type === 'cuti') return dateRange(r.from, r.to).map((date) => ({ date, mode: 'force' }));
  if (r.type === 'sakit' || r.type === 'izin') {
    return dateRange(r.from, r.to).map((date) => ({ date, mode: 'shift', shift, code: CODE[r.type] }));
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
