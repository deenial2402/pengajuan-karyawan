// Aturan pemilihan tanggal per jenis pengajuan. Dipakai server untuk validasi.
// Kalender di browser (index.html, fungsi dayOk) harus mengikuti aturan yang sama.
export const WORK = ['1', '2', '3'];
export const OFF = ['L', 'HLN', ''];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function dateRange(from, to) {
  const out = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/**
 * null jika tanggal boleh dipilih, atau alasan singkat jika tidak.
 * code : isi sel jadwal (sudah di-trim, huruf besar)
 * role : 'from' atau 'to', hanya untuk Tukar Tanggal
 */
export function dateProblem(type, code, shift, role) {
  const c = String(code ?? '').trim().toUpperCase();
  if (c === 'R') return 'karyawan sudah resign';
  if (type === 'cuti') return WORK.includes(c) ? null : 'bukan hari kerja';
  if (type === 'sakit' || type === 'izin') return String(shift) === c ? null : `tidak ada Shift ${shift}`;
  if (type === 'tambah') return OFF.includes(c) ? null : 'sudah ada jadwal kerja';
  if (type === 'tukar') {
    if (role === 'from') return WORK.includes(c) ? null : 'bukan hari kerja';
    return OFF.includes(c) ? null : 'bukan hari libur';
  }
  return 'jenis pengajuan tidak dikenal';
}

// Peran yang boleh melihat seluruh bagian jadwal. Karyawan hanya melihat bagiannya sendiri.
export const LIHAT_SEMUA = ['tl', 'admin', 'superadmin'];
