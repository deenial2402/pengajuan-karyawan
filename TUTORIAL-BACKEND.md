# Panduan Backend

Panduan ini untuk Team Leader, Admin, dan Superadmin. Akun karyawan biasa tidak memiliki menu ini. Akun karyawan yang masuk di halaman ini akan langsung diarahkan ke form pengajuan.

---

## 1. Masuk

1. Buka alamat backend.
2. Isi ID Login dan password, lalu tekan **Masuk**.
3. Gunakan tombol mata di kolom password untuk melihat password yang diketik.

---

## 2. Antrian Team Leader

Tab **Antrian** menampilkan pengajuan yang menunggu tindakan Anda.

1. Buka pengajuan.
2. Periksa jenis, tanggal, shift, alasan, dan foto.
3. Pilih tindakan:
   - **Setujui**: pengajuan diteruskan ke Admin. Statusnya menjadi *Menunggu Admin*.
   - **Tolak**: pengajuan ditolak. Isi catatan alasan penolakan.

Pengajuan yang sudah disetujui TL tidak bisa diubah lagi oleh karyawan.

---

## 3. Antrian Admin

Pengajuan yang sudah disetujui TL muncul di Antrian Admin.

1. Buka pengajuan.
2. Pilih tindakan:
   - **Validasi**: pengajuan selesai. Sel jadwal pada tanggal yang diajukan langsung terisi otomatis.
   - **Kembalikan**: pengajuan dikembalikan ke karyawan. Isi catatan yang menjelaskan apa yang perlu diperbaiki.

### Yang terjadi di sheet jadwal saat Validasi

| Jenis | Isi sel |
|---|---|
| Cuti | `C` pada setiap tanggal yang dipilih |
| Sakit | `S` pada tanggal yang sesuai shift |
| Izin | `I` pada tanggal yang sesuai shift |
| Tambah Hari Kerja | Nomor shift pada tanggal libur |
| Tukar Tanggal | `L` pada tanggal kerja, nomor shift asal pada tanggal pengganti |

Jika ada tanggal yang tidak cocok dengan jadwal saat Validasi, sel tersebut tidak diubah. Alasannya tercatat di riwayat pengajuan, sehingga bisa diperiksa dan diisi manual.

**Catatan:** Pengajuan yang baru disetujui TL belum mengubah jadwal. Jadwal berubah saat Admin menekan **Validasi**.

---

## 4. Semua pengajuan

Tab **Semua** menampilkan seluruh pengajuan.

- Gunakan kolom pencarian untuk mencari nama atau Ops ID.
- Gunakan filter status, jenis, dan tanggal untuk mempersempit daftar.

---

## 5. Rekap

Tab **Rekap** menampilkan ringkasan Cuti, Sakit, dan Izin per karyawan untuk bulan yang dipilih.

---

## 6. Jadwal

Tab **Jadwal** menampilkan jadwal aktif semua departemen.

1. Pilih bulan. Bulan berjalan dipilih otomatis.
2. Nama dan Role tetap terlihat saat tabel digeser.
3. Tekan **Unduh gambar (PNG)** untuk menyimpan jadwal.

Jika jadwal di spreadsheet diubah, muat ulang halaman untuk melihat perubahannya.

---

## 7. Pengguna

Tab **Pengguna** menampilkan daftar akun. Data akun diubah langsung di spreadsheet Users, bukan dari halaman ini.

---

## 8. Profil dan password

1. Buka menu **Profil**.
2. Isi password lama, lalu password baru dua kali.
3. Tekan **Simpan password**.

Password baru 6 sampai 20 huruf atau angka, tanpa spasi. Password hanya bisa diganti 1 kali dalam seminggu.

---

## 9. Pertanyaan umum

**Pengajuan tidak muncul di Antrian.**
Pastikan status pengajuan sesuai tahap Anda. TL hanya melihat pengajuan yang menunggu TL. Admin hanya melihat pengajuan yang sudah disetujui TL.

**Validasi gagal dan muncul pesan jadwal.**
Pesan akan menyebut bulan atau tanggal yang bermasalah. Pastikan tab bulan jadwal sudah dibuat dan Ops ID karyawan tercantum di tab tersebut.

**Halaman terlihat lama.**
Muat ulang halaman. Di komputer, tekan Ctrl dan F5 bersamaan.
