# Tutorial Pengajuan Karyawan — Palangka Raya DC

_Versi terbaru: login membaca data Users terbaru, tombol lihat password, akun karyawan langsung diarahkan ke form dari Backend, jadwal per departemen dengan header tetap terlihat, ubah pengajuan sebelum disetujui TL._

Panduan ini berisi tiga bagian: cara deploy, cara mengisi spreadsheet, dan cara memakai aplikasi untuk Karyawan, Team Leader (TL), Admin, dan Superadmin.

---

## 1. Gambaran umum

| Bagian | Alamat | Dipakai oleh |
|---|---|---|
| Form pengajuan | `/` | Karyawan (dan level lain yang punya akun) |
| Backend | `/backend/` | TL, Admin, Superadmin |

Aplikasi hanya tersedia dalam **Bahasa Indonesia** dan **mode terang**. Tidak ada pilihan bahasa lain atau mode gelap.

Data disimpan di tiga tempat:

- **Spreadsheet Users (env `SHEET_ID`)**: akun login dan hak akses. Tab `Users`.
- **Spreadsheet Work Permit (env `HISTORY_SHEET_ID` dan `JADWAL_SHEET_ID`)**: riwayat pengajuan (tab `Cuti`, `Sakit`, `Tukar Tanggal`, `Tambah Hari Kerja`, `Izin`) dan jadwal bulanan (tab `Jadwal <Bulan> <Tahun>`).
- **Netlify Blobs**: foto pendukung dan file jadwal yang diunggah dari Backend.

---

## 2. Persiapan Google (sekali saja)

1. Buka **Google Cloud Console**, buat project baru, lalu aktifkan **Google Sheets API**.
2. Buat **Service Account** (IAM & Admin → Service Accounts). Buat kunci JSON dan unduh filenya.
3. Salin alamat email service account (berbentuk `nama@project.iam.gserviceaccount.com`).
4. Buka setiap spreadsheet di bawah ini, klik **Share**, lalu tambahkan email tadi sebagai **Editor**:
   - Spreadsheet Users
   - Spreadsheet Work Permit

---

## 3. Isi spreadsheet

### 3.1 Spreadsheet Users (`SHEET_ID`)

**Penting:** login hanya membaca tab `Users` di spreadsheet yang ID-nya diisi di `SHEET_ID`. Tab `Database` di spreadsheet Work Permit **tidak dipakai** untuk login. Mengubah data di tab Database tidak mengubah akses masuk.

Tab bernama `Users` (bisa diubah lewat env `SHEET_TAB`, tetapi **jangan** mengisi `SHEET_TAB` di Netlify, lihat bagian Troubleshooting). Baris pertama adalah header, data mulai baris 2.

| Kolom | Isi | Contoh |
|---|---|---|
| A | ID Login (sama dengan Ops ID) | `Ops2220354` |
| B | Ops ID | `Ops2220354` |
| C | Nama lengkap | `SLAMET PRASETIO` |
| D | Userlevel: `karyawan`, `tl`, `admin`, atau `superadmin` | `karyawan` |
| E | PIN / password | angka dari Ops ID |
| F | Aktif: `Ya` atau `Tidak` | `Ya` |
| G | Jenis: `operator`, `reguler`, atau kosong | `reguler` |

Catatan:

- Setiap kali masuk, aplikasi membaca tab Users langsung. Perubahan Userlevel, Jenis, PIN, atau Aktif berlaku pada saat akun masuk ulang.
- Kolom D (Userlevel) wajib diisi dengan salah satu dari: `karyawan`, `tl`, `admin`, `superadmin`. Jika kosong atau tidak dikenal, akun **tidak bisa masuk**.
- Jenis `reguler` (DW Reguler) bisa mengajukan semua jenis.
- Jenis `operator` atau kosong hanya bisa mengajukan **Cuti** dan **Sakit**.
- Ubah kolom F menjadi `Tidak` untuk menonaktifkan akun. Perubahan langsung berlaku.

### 3.2 Spreadsheet Work Permit (`HISTORY_SHEET_ID`)

Tab riwayat harus ada dengan header di baris 1. Aplikasi menambahkan baris di bawahnya.

- **Cuti**: `Dibuat (WIB), Ops ID, Nama, Tanggal Mulai, Tanggal Selesai, Jumlah Hari, Alasan, Jumlah Foto, Status, Diproses oleh, Waktu Proses (WIB), Catatan Proses, ID Login, ID Pengajuan, Riwayat (JSON, UTC)`
- **Sakit**: sama dengan Cuti, ditambah kolom `Shift (1/2/3)` setelah `Jumlah Hari`.
- **Tukar Tanggal**: `Dibuat (WIB), Ops ID, Nama, Tanggal Kerja Ditukar, Tanggal Pengganti, Shift, Alasan, …` (sama seperti kolom lain sesudahnya).
- **Tambah Hari Kerja**: `Dibuat (WIB), Ops ID, Nama, Tanggal Tambahan, Shift, Alasan, …`
- **Izin**: `Dibuat (WIB), Ops ID, Nama, Tanggal, Shift (1/2/3), Alasan, …`

Jangan mengubah urutan kolom. Kolom Shift di Tukar Tanggal dan Tambah Hari Kerja wajib ada karena kode menulis ke sana.

### 3.3 Jadwal bulanan (`JADWAL_SHEET_ID`)

Jadwal ada di spreadsheet yang ID-nya diisi di `JADWAL_SHEET_ID` (bisa sama dengan Work Permit).

- Satu **tab per bulan** dengan nama persis: `Jadwal <Bulan 3 huruf> <Tahun>`.
  Contoh: `Jadwal Des 2026`, `Jadwal Jan 2027`. Bulan yang dipakai: Jan, Feb, Mar, Apr, Mei, Jun, Jul, Agu, Sep, Okt, Nov, Des.
- Baris header memuat **OpsID** di kolom C dan tanggal **1–31** di kolom F sampai AJ.
- Satu baris per karyawan. Isi sel tanggal dengan kode:

| Kode | Arti |
|---|---|
| `1`, `2`, `3` | Shift kerja |
| `L` atau `HLN` | Libur |
| `C` | Cuti |
| `S` | Sakit |
| `I` | Izin |
| `R` | Resign (sel setelahnya tidak dipakai) |

**Membuat bulan baru:** duplikat tab bulan sebelumnya, ganti namanya ke format di atas, lalu isi kode per karyawan. Website langsung menampilkan bulan itu di pilihan bulan. Tidak perlu deploy ulang.

Setiap kali pengajuan disetujui sampai selesai, sel yang bersangkutan diisi otomatis (lihat bagian 5.4).

---

## 4. Deploy ke Netlify

### 4.1 Upload ke GitHub

1. Buat repository baru di GitHub (misalnya `pengajuan-karyawan`).
2. Upload seluruh isi folder proyek **tanpa** folder `node_modules`.

### 4.2 Hubungkan ke Netlify

1. Di Netlify, pilih **Add new site → Import an existing project**, lalu pilih repository tadi.
2. Biarkan build command dan publish directory kosong. Konfigurasi sudah ada di `netlify.toml`.
3. Jangan deploy dulu. Isi environment variable di langkah 4.3.

### 4.3 Environment variable

Buka **Site configuration → Environment variables** dan isi:

| Nama | Isi | Wajib |
|---|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Seluruh isi file JSON service account (satu baris) | Ya |
| `SHEET_ID` | ID spreadsheet Users | Ya |
| `HISTORY_SHEET_ID` | ID spreadsheet Work Permit (riwayat) | Ya |
| `JADWAL_SHEET_ID` | ID spreadsheet yang berisi tab `Jadwal <Bulan> <Tahun>` | Ya |
| `SESSION_SECRET` | Teks acak panjang, misalnya 32 karakter acak | Ya |
| `SHEET_TAB` | **Jangan diisi.** Default `Users` sudah benar | Tidak |

Cara mengisi `SESSION_SECRET`: buka terminal lalu jalankan `openssl rand -hex 32`, atau gunakan generator password apa pun.

ID spreadsheet adalah bagian dari URL setelah `/d/` dan sebelum `/edit`.

### 4.4 Deploy

1. Klik **Deploy site**.
2. Jika build gagal dengan pesan secrets scanning, lihat bagian Troubleshooting.
3. Setelah sukses, buka alamat situs. Halaman login muncul.

Untuk deploy ulang setelah mengubah kode atau env: **Deploys → Trigger deploy → Clear cache and deploy site**.

---

## 5. Cara memakai

### 5.1 Karyawan (form `/`)

1. Masuk dengan **ID Login** (Ops ID) dan **PIN**. Tekan ikon **mata** di kolom password untuk melihat atau menyembunyikan penulisan password.
2. Pilih jenis pengajuan. Jenis yang tersedia mengikuti Jenis akun: DW Reguler melihat semua jenis, Operator dan Jenis kosong hanya Cuti dan Sakit.
3. Pilih **bulan** dari daftar. Hanya bulan yang tab jadwalnya sudah ada yang muncul.
4. Pilih tanggal dari **kalender**. Tanggal yang tidak bisa dipilih berwarna abu-abu.
5. Untuk Sakit, Izin, dan Tambah Hari Kerja, pilih **Shift** dulu. Tanggal yang muncul hanya yang sesuai shift tersebut.
6. Isi **alasan**. Untuk Sakit, **foto surat dokter wajib** dilampirkan (maksimal 3 foto).
7. Tekan **Kirim**. Status awal: *Menunggu TL*.

Pengajuan yang masih *Menunggu TL* bisa dibatalkan oleh karyawan, atau **diubah**.

**Mengubah pengajuan:** di daftar Histori, tekan **Ubah** pada pengajuan yang statusnya masih *Menunggu TL*. Form akan terbuka berisi data lama. Anda bisa mengganti tanggal, shift, alasan, dan foto (foto baru menggantikan foto lama; kosongkan jika tetap memakai foto lama). Jenis pengajuan tidak bisa diubah; jika salah jenis, batalkan lalu ajukan ulang. Setelah TL menyetujui, pengajuan tidak bisa diubah lagi.

**Tukar Tanggal:** pilih dulu tanggal kerja yang ditukar (hanya hari kerja yang aktif), lalu tanggal pengganti (hanya hari libur yang aktif). Shift diambil otomatis dari tanggal kerja.

**Jika OpsID tidak ada di jadwal bulan itu:** pengajuan tetap bisa dikirim dengan semua tanggal. Keterangan otomatis diberi tanda `[Tanpa jadwal: …]` agar Admin memeriksanya.

### 5.2 Aturan tanggal per jenis

| Jenis | Tanggal yang boleh dipilih | Jika ada tanggal yang tidak cocok |
|---|---|---|
| Cuti | Hari kerja (1, 2, atau 3) | Seluruh pengajuan ditolak, tanggal yang bermasalah disebut |
| Sakit | Tanggal dengan sel berisi shift yang dipilih | Tanggal yang tidak cocok dibuang, sisanya dipakai |
| Izin | Tanggal dengan sel berisi shift yang dipilih | Tanggal yang tidak cocok dibuang, sisanya dipakai |
| Tambah Hari Kerja | Hari libur (`L`, `HLN`, atau kosong) | Seluruh pengajuan ditolak |
| Tukar Tanggal | Tanggal kerja yang ditukar: hari kerja. Pengganti: hari libur | Seluruh pengajuan ditolak |

**Tukar Tanggal, Tambah Hari Kerja, dan Izin hanya untuk DW Reguler.**

Tanggal hari ini dan tanggal yang sudah lewat tidak bisa dipilih. Resign (`R`) tidak bisa diajukan.

**Akun karyawan membuka Backend:** akun dengan Userlevel `karyawan` yang masuk lewat `/backend/` langsung dialihkan ke form pengajuan di `/`. Tidak perlu masuk dua kali.

### 5.3 Team Leader (Backend `/backend/`)

1. Masuk dengan akun TL. Akun TL melihat antrean pengajuan tim.
2. Buka pengajuan, lalu pilih:
   - **Setujui**: status menjadi *Menunggu Admin*.
   - **Tolak**: wajib mengisi catatan. Pengajuan selesai dengan status *Ditolak TL*.
3. Pengajuan yang sudah disetujui TL belum mengubah jadwal.
4. TL tidak bisa mengubah isi pengajuan. Jika ada yang perlu diperbaiki, TL menolak dengan catatan agar karyawan mengajukan ulang.

### 5.4 Admin (Backend)

1. Buka pengajuan berstatus *Menunggu Admin*.
2. Pilih:
   - **Selesai**: pengajuan selesai dan **sel jadwal langsung diperbarui** (lihat tabel di bawah).
   - **Kembalikan**: wajib mengisi catatan. Pengajuan dikembalikan ke karyawan.

Yang ditulis ke sheet Jadwal saat **Selesai**:

| Jenis | Yang ditulis |
|---|---|
| Cuti | `C` pada setiap tanggal yang dipilih |
| Sakit | `S` pada tanggal yang cocok shift-nya |
| Izin | `I` pada tanggal yang cocok shift-nya |
| Tambah Hari Kerja | Nomor shift pada tanggal libur tersebut |
| Tukar Tanggal | `L` pada tanggal kerja, nomor shift asal pada tanggal pengganti |

Sel yang tidak cocok tidak diubah dan dicatat dalam **Riwayat persetujuan** (JSON di kolom Riwayat) dengan alasannya, sehingga bisa diperiksa manual.

**Penting:** pengajuan yang baru disetujui TL belum mengubah jadwal. Jadwal berubah saat Admin menekan **Selesai**.

### 5.5 Superadmin

Superadmin dapat melakukan semua aksi TL dan Admin. Rekap dan ekspor Excel tersedia di Backend.

### 5.6 Menu Jadwal (Backend)

Menu **Jadwal** menampilkan **jadwal aktif** dalam bentuk tabel, langsung dari sheet jadwal bulan yang dipilih. Backend menampilkan **semua bagian** (departemen).

- Pilih bulan dari daftar. Bulan berjalan dipilih otomatis.
- Baris judul di kiri atas tabel (Nama) dan header tanggal tetap terlihat saat tabel digulir.
- Tekan **Unduh gambar (PNG)** untuk menyimpan jadwal sebagai gambar.
- Jika jadwal di spreadsheet diubah, muat ulang halaman untuk melihat perubahannya.
- **Arsip unggahan (PDF atau foto)** di bagian bawah untuk berkas lama. Berkas di arsip tidak mengubah jadwal aktif.

### 5.7 Menu Jadwal (karyawan)

Menu **Jadwal** menampilkan jadwal kerja bulanan dalam bentuk tabel.

1. Pilih bulan dari daftar. Bulan berjalan dipilih otomatis.
2. Anda hanya melihat **departemen tempat Anda bertugas**. Departemen lain tidak ditampilkan sama sekali.
3. Baris judul departemen (misalnya *DW REGULER PRIA*) memisahkan kelompok. Kolom Role menampilkan jabatan dan tim.
4. Kolom Nama dan Role tetap terlihat saat digeser ke kanan, dan baris tanggal tetap terlihat saat digulir ke bawah.
5. Warna kotak mengikuti legenda di atas tabel. Abu-abu muda atau kolom merah tua menandai hari Sabtu dan Minggu.
6. Tekan **Unduh gambar (PNG)** untuk menyimpan jadwal Anda ke perangkat.

Departemen ditentukan dari nama bagian di kolom A spreadsheet. Jika nama bagian di spreadsheet berubah, pastikan tetap sama dengan yang dimaksud.

## 6. Troubleshooting

| Pesan atau gejala | Penyebab | Solusi |
|---|---|---|
| Build gagal: *Secrets scanning found secrets* | Environment variable `SHEET_TAB` bernilai `Users`, dan kata itu muncul di kode | Hapus `SHEET_TAB` di Netlify, lalu deploy ulang dengan **Clear cache** |
| *SHEET_ID belum diatur di Netlify* | Env `SHEET_ID` belum diisi | Isi dengan ID spreadsheet Users |
| *HISTORY_SHEET_ID belum diatur di Netlify* | Env belum diisi | Isi dengan ID spreadsheet Work Permit |
| *JADWAL_SHEET_ID belum diatur di Netlify. Pengajuan belum diselesaikan.* | Env belum diisi | Isi dengan ID spreadsheet jadwal, lalu deploy ulang |
| *Tab "Jadwal X" tidak ditemukan* | Tab bulan belum dibuat atau namanya salah | Buat tab dengan format `Jadwal <Bulan 3 huruf> <Tahun>` |
| *Baris header "OpsID" tidak ditemukan* | Header di tab jadwal tidak berada di kolom C | Pastikan tulisan `OpsID` ada di kolom C baris header |
| *Jadwal bulan YYYY-MM belum tersedia* | Tab bulan itu tidak ada | Buat tab bulan tersebut |
| *Tanggal tidak bisa dipilih: …* | Tanggal tidak sesuai aturan jenis | Pilih tanggal lain yang berwarna aktif |
| *Sesi berakhir, silakan masuk lagi* | Sesi login habis | Masuk ulang |
| Halaman lama masih tampil setelah deploy | Service worker menyimpan versi lama | Tutup tab, buka lagi. Jika belum berubah, lakukan hard refresh (Ctrl+F5) |
| Pengajuan selesai tetapi jadwal tidak berubah | Tab bulan atau OpsID tidak cocok, atau `JADWAL_SHEET_ID` menunjuk ke file yang salah | Buka riwayat pengajuan, lihat `jadwal` di Riwayat (JSON) untuk melihat alasan sel dilewati |
| Akun tidak bisa masuk | Akun nonaktif (kolom F `Tidak`), PIN salah, atau Userlevel (kolom D) kosong atau tidak dikenal | Cek kolom D, E, dan F di sheet Users |
| Sudah mengubah Userlevel atau Jenis tetapi tetap tidak bisa masuk | Yang diubah adalah tab lain (misalnya Database di Work Permit), atau `SHEET_ID` menunjuk ke spreadsheet yang tidak punya tab Users tersebut | Pastikan tab `Users` yang diubah ada di spreadsheet dengan ID yang sama dengan `SHEET_ID` di Netlify. Ingat, Jenis hanya mengatur jenis pengajuan, tidak memengaruhi bisa atau tidaknya masuk |
| Hak akses belum berubah setelah Userlevel diubah | Data Users di server disimpan sementara selama 60 detik | Tunggu satu menit, lalu keluar dan masuk ulang |
| Akun karyawan terus diminta masuk di Backend | Akun memang bukan TL, Admin, atau Superadmin | Masuk lewat `/` (form pengajuan) |
| Jenis Tukar Tanggal, Tambah Hari Kerja, atau Izin tidak muncul | Akun bukan DW Reguler | Isi kolom G dengan `reguler` jika memang DW Reguler |
| Tombol **Ubah** tidak muncul | Pengajuan sudah disetujui TL atau bukan milik Anda | Ubah hanya tersedia selama status *Menunggu TL* |
| *Pengajuan sudah disetujui TL atau diproses, tidak bisa diubah* | Pengajuan sudah diproses TL | Ajukan ulang jika perlu |
| *Jenis pengajuan tidak bisa diubah* | Jenis di form berbeda dengan pengajuan asli | Batalkan lalu ajukan ulang dengan jenis yang benar |
| Jadwal tidak muncul, muncul pesan *Jadwal … belum tersedia* | Tab bulan belum dibuat di spreadsheet jadwal | Buat tab `Jadwal <Bulan> <Tahun>` sesuai format |
| Jadwal menampilkan *Tidak ada data* atau *OpsID Anda belum ditemukan* | OpsID tidak ada di jadwal bulan itu | Pastikan OpsID Anda ada di kolom C tab bulan tersebut |
| Karyawan melihat departemen yang salah | Nama bagian di kolom A spreadsheet tidak sesuai | Perbaiki nama bagian di spreadsheet |
| Header tabel tidak menempel saat digulir | Browser memakai versi lama | Muat ulang (Ctrl+F5) |
| Jadwal tidak berubah setelah spreadsheet diubah | Browser menampilkan data lama | Muat ulang halaman (Ctrl+F5) |
| Unduh gambar (PNG) tidak aktif | Jadwal belum selesai dimuat | Tunggu tabel tampil, lalu tekan tombol lagi |

---

## 7. Checklist sebelum go-live

- [ ] Service account sudah dibagikan sebagai Editor ke kedua spreadsheet.
- [ ] Kelima env wajib sudah diisi, `SHEET_TAB` tidak diisi.
- [ ] Tab riwayat (Cuti, Sakit, Tukar Tanggal, Tambah Hari Kerja, Izin) punya header yang benar.
- [ ] Tab bulan jadwal berformat `Jadwal <Bulan> <Tahun>` dan header OpsID ada di kolom C.
- [ ] Satu pengajuan uji Cuti sudah dibuat, disetujui TL, lalu diselesaikan Admin. Sel tanggalnya berubah menjadi `C`.
- [ ] Satu pengajuan uji Sakit dengan foto sudah dicoba.
- [ ] Login memakai tombol mata untuk melihat password.
- [ ] Akun karyawan yang masuk lewat `/backend/` langsung berada di form pengajuan.
- [ ] Ubah Userlevel satu akun uji ke `tl` di sheet Users, lalu masuk ulang. Akun itu bisa masuk Backend.
- [ ] Menu Jadwal karyawan hanya menampilkan departemen tempat akun itu bertugas.
- [ ] Menu Jadwal Backend menampilkan semua bagian, dan header tanggal tetap terlihat saat digulir.
- [ ] Unduh PNG berhasil di Backend dan karyawan.
- [ ] Tidak ada tulisan bahasa Inggris atau tombol bahasa di halaman mana pun.
- [ ] Uji ubah: buat pengajuan Cuti, tekan **Ubah**, ganti tanggal, simpan. Riwayat menampilkan catatan *edit*.
- [ ] Setelah TL menyetujui, tombol **Ubah** sudah tidak tampil.
- [ ] Akun uji dinonaktifkan atau dihapus setelah pengujian.
