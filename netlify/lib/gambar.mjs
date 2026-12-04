// Mengubah data jadwal (hasil parseTable di jadwal.mjs) menjadi gambar SVG.
// Dipakai untuk unduh PNG. Tampilan layar memakai tabel HTML agar header bisa tetap terlihat.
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
const NAME_W = 230, ROLE_W = 150, DAY_W = 34, ROW_H = 26, PAD = 12, HEAD_Y = 84;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** table: { ym, days: [{ d, wk }], sections: [{ title, rows: [{ name, role, codes: { [d]: kode } }] }] } */
export function buildJadwalSvg(table) {
  const { ym, days, sections } = table;
  const [yr, mo] = ym.split('-').map(Number);
  const xDay = PAD + NAME_W + ROLE_W;

  const items = [];
  for (const s of sections) {
    items.push({ kind: 'sec', name: s.title });
    for (const r of s.rows) items.push({ kind: 'emp', ...r });
  }
  if (!items.length) items.push({ kind: 'sec', name: 'Tidak ada jadwal untuk akun ini' });

  const legendW = PAD + LEGEND.length * 110;
  const width = Math.max(xDay + days.length * DAY_W + PAD, legendW);
  const bodyTop = HEAD_Y + 34;
  const height = bodyTop + items.length * ROW_H + 30;
  const monthName = `${BULAN_PANJANG[mo - 1]} ${yr}`;

  const out = [];
  out.push(`<rect width="${width}" height="${height}" fill="#FFFFFF"/>`);
  out.push(`<text x="${PAD}" y="28" font-size="18" font-weight="700" fill="#1C1A18">Jadwal Shifting Palangka Raya DC — ${esc(monthName)}</text>`);
  LEGEND.forEach(([code, label], i) => {
    const x = PAD + i * 110;
    const st = CODE_STYLE[code];
    out.push(`<rect x="${x}" y="42" width="22" height="18" rx="4" fill="${st[0]}" stroke="#E8E1DA"/>`);
    out.push(`<text x="${x + 11}" y="55" text-anchor="middle" font-size="11" font-weight="700" fill="${st[1]}">${esc(code)}</text>`);
    out.push(`<text x="${x + 28}" y="55" font-size="12" fill="#1C1A18">${esc(label)}</text>`);
  });
  out.push(`<rect x="0" y="${HEAD_Y}" width="${width}" height="34" fill="#2B2622"/>`);
  out.push(`<text x="${PAD}" y="${HEAD_Y + 22}" font-size="12" font-weight="700" fill="#FFFFFF">Nama</text>`);
  out.push(`<text x="${PAD + NAME_W}" y="${HEAD_Y + 22}" font-size="12" font-weight="700" fill="#FFFFFF">Role</text>`);
  days.forEach((x, i) => {
    const px = xDay + i * DAY_W;
    out.push(`<rect x="${px}" y="${HEAD_Y}" width="${DAY_W}" height="34" fill="${x.wk ? '#C93A1A' : '#2B2622'}"/>`);
    out.push(`<text x="${px + DAY_W / 2}" y="${HEAD_Y + 22}" text-anchor="middle" font-size="12" font-weight="700" fill="#FFFFFF">${x.d}</text>`);
  });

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
      out.push(`<text x="${PAD + NAME_W}" y="${y + 17}" font-size="11" fill="#4A433E">${esc(clip(it.role, 22))}</text>`);
      days.forEach((x, i) => {
        const px = xDay + i * DAY_W;
        const code = String(it.codes[x.d] ?? '').trim().toUpperCase();
        const st = CODE_STYLE[code];
        const fill = st ? st[0] : x.wk ? '#F7EFEA' : bg;
        out.push(`<rect x="${px}" y="${y}" width="${DAY_W}" height="${ROW_H}" fill="${fill}" stroke="#E8E1DA" stroke-width="0.5"/>`);
        if (code) out.push(`<text x="${px + DAY_W / 2}" y="${y + 17}" text-anchor="middle" font-size="12" font-weight="700" fill="${st ? st[1] : '#1C1A18'}">${esc(code)}</text>`);
      });
    }
    y += ROW_H;
  }
  out.push(`<text x="${PAD}" y="${height - 10}" font-size="10" fill="#6F6862">Sumber: sheet Jadwal (${esc(ym)}). Gambar dibuat otomatis dari spreadsheet.</text>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial, Helvetica, sans-serif">${out.join('')}</svg>`;
}
