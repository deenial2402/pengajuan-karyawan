// Mengubah isi sheet Jadwal menjadi gambar SVG yang rapi. Gambar ini ditampilkan di aplikasi
// dan bisa disimpan sebagai PNG dari browser. Warna dibuat terang dan kontras agar mudah dibaca.
const CODE_STYLE = {
  '1': ['#DCEBFF', '#1B3F8A'],
  '2': ['#D8F3E7', '#0F6B4B'],
  '3': ['#EDE3FA', '#5A2D94'],
  L: ['#EEEBE7', '#4A433E'],
  HLN: ['#EEEBE7', '#4A433E'],
  C: ['#FDE0D6', '#8A2410'],
  S: ['#FBD5D9', '#7A0A1E'],
  I: ['#FFF0BF', '#5A3F00'],
  A: ['#F5B7C0', '#6E0014'],
  'A+': ['#F5B7C0', '#6E0014'],
  R: ['#3A3431', '#FFFFFF'],
};
const LEGEND = [
  ['1', 'Shift 1'], ['2', 'Shift 2'], ['3', 'Shift 3'], ['L', 'Libur'], ['HLN', 'Libur nasional'],
  ['C', 'Cuti'], ['S', 'Sakit'], ['I', 'Izin'], ['A', 'Alpa'], ['A+', 'Alpa+'], ['R', 'Resign'],
];
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const NAME_W = 250, ROLE_W = 170, DAY_W = 34, ROW_H = 26, PAD = 12, HEAD_Y = 84;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** rows: isi sheet (array of array). ym: 'YYYY-MM'. Mengembalikan string SVG. */
export function buildJadwalSvg(rows, { ym }) {
  const head = rows.findIndex((row) => String(row[2] ?? '').trim().toLowerCase() === 'opsid');
  if (head < 0) throw new Error('Baris header "OpsID" tidak ditemukan');
  const hdr = rows[head];
  const [yr, mo] = ym.split('-').map(Number);

  // Kolom tanggal: F (indeks 5) sampai AJ (indeks 35) yang header-nya angka 1..31.
  const days = [];
  for (let j = 5; j <= 35; j++) {
    const v = Number(String(hdr[j] ?? '').trim());
    if (Number.isInteger(v) && v >= 1 && v <= 31) days.push({ j, d: v });
  }
  const isWeekend = (d) => { const w = new Date(Date.UTC(yr, mo - 1, d)).getUTCDay(); return w === 0 || w === 6; };

  // Baris: karyawan (ada OpsID) dan judul bagian (ada nama, tanpa OpsID). Baris ringkasan dibuang.
  const items = [];
  for (let k = head + 1; k < rows.length; k++) {
    const row = rows[k] || [];
    const name = String(row[0] ?? '').trim();
    const ops = String(row[2] ?? '').trim();
    if (ops) items.push({ kind: 'emp', name, role: String(row[3] ?? '').trim(), row });
    else if (name && name.toLowerCase() !== 'no name') items.push({ kind: 'sec', name });
  }

  const xDay = PAD + NAME_W + ROLE_W;
  const legendW = PAD + LEGEND.length * 110;
  const width = Math.max(xDay + days.length * DAY_W + PAD, legendW);
  const bodyTop = HEAD_Y + 34;
  const height = bodyTop + items.length * ROW_H + 30;
  const monthName = `${BULAN_PANJANG[mo - 1]} ${yr}`;

  const out = [];
  out.push(`<rect width="${width}" height="${height}" fill="#FFFFFF"/>`);
  out.push(`<text x="${PAD}" y="28" font-size="18" font-weight="700" fill="#1C1A18">Jadwal Shifting Palangka Raya DC — ${esc(monthName)}</text>`);
  // Legenda
  LEGEND.forEach(([code, label], i) => {
    const x = PAD + i * 110;
    const st = CODE_STYLE[code];
    out.push(`<rect x="${x}" y="42" width="22" height="18" rx="4" fill="${st[0]}" stroke="#E8E1DA"/>`);
    out.push(`<text x="${x + 11}" y="55" text-anchor="middle" font-size="11" font-weight="700" fill="${st[1]}">${esc(code)}</text>`);
    out.push(`<text x="${x + 28}" y="55" font-size="12" fill="#1C1A18">${esc(label)}</text>`);
  });
  // Header kolom
  out.push(`<rect x="0" y="${HEAD_Y}" width="${width}" height="34" fill="#2B2622"/>`);
  out.push(`<text x="${PAD}" y="${HEAD_Y + 22}" font-size="12" font-weight="700" fill="#FFFFFF">Nama</text>`);
  out.push(`<text x="${PAD + NAME_W}" y="${HEAD_Y + 22}" font-size="12" font-weight="700" fill="#FFFFFF">Role</text>`);
  for (const { d, j } of days) {
    const x = xDay + days.findIndex((z) => z.j === j) * DAY_W;
    out.push(`<rect x="${x}" y="${HEAD_Y}" width="${DAY_W}" height="34" fill="${isWeekend(d) ? '#C93A1A' : '#2B2622'}"/>`);
    out.push(`<text x="${x + DAY_W / 2}" y="${HEAD_Y + 22}" text-anchor="middle" font-size="12" font-weight="700" fill="#FFFFFF">${d}</text>`);
  }

  // Isi
  let y = bodyTop;
  let zebra = 0;
  for (const it of items) {
    if (it.kind === 'sec') {
      out.push(`<rect x="0" y="${y}" width="${width}" height="${ROW_H}" fill="#FBEDE8"/>`);
      out.push(`<text x="${PAD}" y="${y + 17}" font-size="12" font-weight="700" fill="#8A2410">${esc(it.name)}</text>`);
      zebra = 0;
    } else {
      const bg = zebra % 2 ? '#FBF9F7' : '#FFFFFF';
      zebra++;
      out.push(`<rect x="0" y="${y}" width="${width}" height="${ROW_H}" fill="${bg}"/>`);
      out.push(`<text x="${PAD}" y="${y + 17}" font-size="12" fill="#1C1A18">${esc(clip(it.name, 34))}</text>`);
      out.push(`<text x="${PAD + NAME_W}" y="${y + 17}" font-size="11" fill="#4A433E">${esc(clip(it.role, 26))}</text>`);
      days.forEach(({ d, j }, i) => {
        const x = xDay + i * DAY_W;
        const code = String(it.row[j] ?? '').trim().toUpperCase();
        const st = CODE_STYLE[code];
        const fill = st ? st[0] : isWeekend(d) ? '#F7EFEA' : bg;
        out.push(`<rect x="${x}" y="${y}" width="${DAY_W}" height="${ROW_H}" fill="${fill}" stroke="#E8E1DA" stroke-width="0.5"/>`);
        if (code) out.push(`<text x="${x + DAY_W / 2}" y="${y + 17}" text-anchor="middle" font-size="12" font-weight="700" fill="${st ? st[1] : '#1C1A18'}">${esc(code)}</text>`);
      });
    }
    y += ROW_H;
  }
  out.push(`<text x="${PAD}" y="${height - 10}" font-size="10" fill="#6F6862">Sumber: sheet Jadwal (${esc(ym)}). Gambar dibuat otomatis dari spreadsheet.</text>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial, Helvetica, sans-serif">${out.join('')}</svg>`;
}
