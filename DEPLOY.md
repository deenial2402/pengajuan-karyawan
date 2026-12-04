# Panduan Pemasangan (untuk pengelola sistem)

Dokumen ini hanya untuk orang yang memasang dan mengatur sistem. Karyawan dan atasan tidak perlu membacanya.

---

## 1. Akses Google Sheets

1. Buat project di Google Cloud Console, lalu aktifkan **Google Sheets API**.
2. Buat **Service Account** dan unduh kunci dalam format JSON.
3. Salin alamat email service account tersebut.
4. Buka setiap spreadsheet di bawah ini, lalu bagikan dengan email tadi sebagai **Editor**:
   - Spreadsheet Users
   - Spreadsheet Work Permit (riwayat dan jadwal)

---

## 2. Struktur spreadsheet

### Tab Users (spreadsheet Users)

Nama tab harus persis `Users`. Baris pertama adalah judul kolom, data mulai baris kedua.

| Kolom | Isi |
|---|---|
| A | ID Login (sama dengan Ops ID) |
| B | Ops ID |
| C | Nama |
| D | Userlevel: `karyawan`, `tl`, `admin`, atau `superadmin` |
| E | Password |
| F | Aktif: `Ya` atau `Tidak` |
| G | Jenis: `reguler`, `operator`, atau kosong |
| H | Terakhir ganti password (diisi otomatis oleh aplikasi) |

Aturan yang berlaku:

- Userlevel kosong atau tidak dikenal membuat akun tidak bisa masuk.
- Jenis `reguler` (DW Reguler) bisa mengajukan semua jenis. Jenis `operator` atau kosong hanya Cuti dan Sakit.
- Kolom H kosong berarti password belum pernah diganti lewat aplikasi.
- Perubahan Userlevel, Jenis, atau Aktif berlaku saat akun masuk ulang.

### Tab riwayat (spreadsheet Work Permit)

Buat tab berikut dengan judul kolom di baris pertama: **Cuti**, **Sakit**, **Tukar Tanggal**, **Tambah Hari Kerja**, dan **Izin**. Aplikasi menambahkan data di bawahnya. Kolom Shift di Tukar Tanggal dan Tambah Hari Kerja wajib ada.

### Tab jadwal (spreadsheet Work Permit)

- Satu tab per bulan, dengan nama `Jadwal <Bulan 3 huruf> <Tahun>`. Contoh: `Jadwal Des 2026`, `Jadwal Jan 2027`.
- Judul **OpsID** di kolom C baris judul. Tanggal 1 sampai 31 di kolom F sampai AJ.
- Setiap bagian (departemen) ditulis sebagai baris judul di kolom A. Nama bagian ini yang dipakai untuk membatasi jadwal yang dilihat karyawan. Tim bisa ditulis di kolom E.
- Kode sel: `1`, `2`, `3` shift; `L` atau `HLN` libur; `C` cuti; `S` sakit; `I` izin; `A` atau `A+` alpa; `R` resign.

---

## 3. Environment variable di Netlify

Buka **Site configuration → Environment variables**.

| Nama | Isi |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Seluruh isi file JSON service account, dalam satu baris |
| `SHEET_ID` | ID spreadsheet Users |
| `HISTORY_SHEET_ID` | ID spreadsheet Work Permit (riwayat) |
| `JADWAL_SHEET_ID` | ID spreadsheet yang berisi tab jadwal |
| `SESSION_SECRET` | Teks acak panjang (misalnya dari `openssl rand -hex 32`) |

**Jangan mengisi `SHEET_TAB`.** Nilai `Users` pada variabel ini memicu secrets scan Netlify dan membuat build gagal. Aplikasi sudah memakai `Users` sebagai nama tab bawaan.

ID spreadsheet ada di alamat setelah `/d/` dan sebelum `/edit`.

---

## 4. Memasang dan memperbarui

1. Unggah isi folder proyek ke repository GitHub (tanpa folder `node_modules`).
2. Di Netlify, hubungkan repository tersebut.
3. Isi environment variable di atas.
4. Tekan **Deploy site**.

Setelah mengubah kode atau variabel, pilih **Deploys → Trigger deploy → Clear cache and deploy site**.

Setiap kali kode diperbarui, naikkan nomor versi di `sw.js` (misalnya `pengajuan-v24` menjadi `pengajuan-v25`). Dengan begitu browser pengguna memuat versi terbaru.

---

## 5. Pemeriksaan setelah pemasangan

- [ ] Masuk dengan akun karyawan dari form, lalu lihat menu Jadwal dan Profil.
- [ ] Masuk dengan akun karyawan di `/backend/`. Akun harus langsung diarahkan ke form.
- [ ] Masuk dengan akun TL, Admin, dan Superadmin di `/backend/`.
- [ ] Buat satu pengajuan Cuti. Setujui sebagai TL, lalu Validasi sebagai Admin. Sel tanggal di sheet jadwal harus berubah menjadi `C`.
- [ ] Ubah password satu akun uji, lalu coba mengubahnya lagi. Pesan batas seminggu harus muncul.
- [ ] Gunakan Lupa password atau ID dengan akun uji yang sudah dan belum pernah ganti password.
- [ ] Gambar dan tabel jadwal hanya menampilkan departemen yang sesuai untuk akun karyawan.

---

## 6. Masalah yang sering muncul

| Gejala | Penyebab | Solusi |
|---|---|---|
| Build gagal dengan pesan secrets scanning | `SHEET_TAB` masih diisi | Hapus variabel `SHEET_TAB`, lalu deploy dengan Clear cache |
| *SHEET_ID belum diatur di Netlify* | Variabel belum diisi | Isi `SHEET_ID` dengan ID spreadsheet Users |
| *JADWAL_SHEET_ID belum diatur di Netlify* | Variabel belum diisi | Isi `JADWAL_SHEET_ID`, lalu deploy ulang |
| *Tab "Jadwal X" tidak ditemukan* | Nama tab salah atau belum dibuat | Buat tab dengan format `Jadwal <Bulan> <Tahun>` |
| Akun sudah diubah tetapi tetap tidak bisa masuk | Yang diubah tab lain, atau `SHEET_ID` menunjuk ke file lain | Pastikan perubahan dilakukan di tab `Users` pada file dengan ID yang sama dengan `SHEET_ID` |
| Hak akses belum berubah | Data sementara tersimpan sebentar | Keluar dan masuk ulang |
| Halaman lama masih tampil setelah pembaruan | Browser atau service worker menyimpan versi lama | Naikkan versi di `sw.js`, lalu muat ulang dengan Ctrl dan F5 |
| Password tidak bisa diubah dan muncul pesan batas seminggu | Password sudah diganti kurang dari 7 hari lalu | Tunggu sampai tanggal yang disebut pada pesan. Kosongkan kolom H jika perlu reset manual |
