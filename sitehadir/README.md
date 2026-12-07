# SiteHadir — Absensi Karyawan Outsourcing

Aplikasi web sederhana untuk tugas praktik IT Support & Web Developer MagangHub Batch 3B. SiteHadir mencatat kehadiran karyawan fiktif berdasarkan site penempatan.

## Tampilan

![Screenshot seluruh halaman SiteHadir](public/sitehadir-full.png)

Demo: [SiteHadir di Vercel](https://sitehadir-ai.vercel.app/)

## Fitur

- 6 karyawan fiktif pada 2 site (Site A dan Site B), masing-masing memiliki ID unik dan nama lengkap.
- Pemilihan karyawan, absen masuk dan pulang; timestamp dari server, bukan input pengguna.
- Validasi pada backend: satu kali masuk dan satu kali pulang per karyawan per tanggal WIB; pulang harus didahului masuk.
- Riwayat nama, ID, site, tanggal, jam masuk dan jam pulang, serta filter tanggal dan site.
- Ringkasan kehadiran hari ini dan antarmuka responsif.
- Penyimpanan SQLite persisten; data tidak hilang ketika server direstart.

## Teknologi

| Komponen | Teknologi |
|---|---|
| Frontend | HTML5, CSS3, JavaScript vanilla |
| Backend | Node.js 24+, HTTP API native |
| Database | SQLite (modul bawaan `node:sqlite`) |
| Pengujian | Node.js test runner dan script smoke test Playwright (opsional) |

Tidak memerlukan database eksternal, API key, akun berbayar, atau dependensi npm.

## Cara menjalankan

1. Instal Node.js versi 24 atau lebih baru: https://nodejs.org/
2. Ekstrak ZIP atau clone repository, kemudian masuk ke folder `sitehadir`.
3. Jalankan:

```bash
npm start
```

4. Buka http://localhost:3000 pada browser.

Database `data/attendance.sqlite` dibuat otomatis pada startup pertama; enam karyawan di-seed otomatis. Tidak perlu migration manual atau npm install. Server default hanya mendengarkan di loopback lokal.

### Deploy ke Vercel

Jalankan `npx vercel --prod` dari folder `sitehadir`. Versi Vercel ini memakai SQLite di direktori sementara function; catatan dapat hilang saat instance dihentikan dan tidak dibagikan antar-instance. Gunakan hanya sebagai demo dengan data fiktif, bukan untuk absensi yang perlu disimpan permanen.

Variabel opsional: `PORT` (default 3000), `HOST` (default 127.0.0.1), `DB_PATH` (lokasi database). Jika mengubah host menjadi 0.0.0.0, batasi koneksi pada jaringan pengujian yang dipercaya. Jangan gunakan data nyata.

## Cara menggunakan

1. Pilih karyawan dari daftar.
2. Klik **Absen masuk**. Nama, site dan waktu dicatat oleh server.
3. Setelah masuk, klik **Absen pulang**. Tombol yang tidak sesuai status dinonaktifkan.
4. Lihat riwayat. Pilih tanggal dan/atau site, lalu klik **Terapkan filter**. Klik **Semua tanggal** untuk menghapus filter.
5. Muat ulang browser untuk memeriksa bahwa data tetap tersimpan.

## Model data

- `employees`: id (primary key), name, site.
- `attendance`: employee_id (foreign key), day, site, check_in, check_out (nullable). Primary key gabungan employee_id + day mencegah duplikasi. Site disimpan di catatan sebagai snapshot penempatan.
- Timestamp disimpan dalam ISO 8601 (UTC) dan ditampilkan dalam WIB (Asia/Jakarta). Penentuan tanggal kehadiran dilakukan server berdasarkan WIB.
- Absen pulang dilakukan melalui UPDATE bersyarat; database juga memastikan check_out tidak lebih awal dari check_in.

## API

| Method | Endpoint | Kegunaan |
|---|---|---|
| GET | /api/employees | Daftar karyawan dan status hari ini |
| GET | /api/attendance?date=YYYY-MM-DD&site=Site%20A | Riwayat, filter opsional |
| POST | /api/attendance | Mencatat absensi |

Contoh request JSON: `{"employee_id":"OS-001","action":"in"}`. Gunakan `out` untuk pulang. HTTP 409 menandakan konflik aturan absensi; 400 input tidak valid; 404 ID tidak ditemukan.

Validasi frontend hanya untuk pengalaman pengguna. Backend tetap memeriksa semua aksi, menggunakan prepared statement, batas ukuran body, dan pembatasan request lintas situs.

## Pengujian

```bash
npm test
```

Enam test mencakup data awal, masuk/pulang, duplikat, larangan pulang sebelum masuk, pergantian hari WIB, filter, input invalid, request paralel, dan persistensi database.

Script browser opsional (memerlukan Python, Playwright, dan Chromium):
```bash
pip install playwright
python -m playwright install chromium
python test/browser_check.py
```
Script menjalankan alur absensi, filter, reload dan pemeriksaan ukuran mobile dengan database sementara; screenshot disimpan di docs/.

## Struktur proyek

```text
sitehadir/
├── src/
│   └── server.mjs          # HTTP API, SQLite, validasi
├── vercel.json             # Header keamanan untuk deployment
├── .vercelignore           # Mengecualikan database lokal dari deployment
├── package.json            # Perintah start dan test
├── public/
│   ├── index.html          # Layout antarmuka
│   ├── style.css           # Responsive CSS
│   └── app.js              # Interaksi frontend dan API
├── test/
│   ├── attendance.test.mjs # Automated API tests
│   └── browser_check.py    # Browser smoke test opsional
└── README.md
```

## Batasan

Ini merupakan prototipe untuk penilaian dengan data fiktif, bukan aplikasi payroll/HR production: belum ada login, otorisasi, verifikasi identitas, audit log, atau manajemen shift. Pemilihan karyawan dilakukan dari daftar sesuai ketentuan tugas; pengguna dapat memilih identitas mana pun. Shift lintas tengah malam tidak didukung karena absensi dibatasi per hari WIB. Untuk production, diperlukan autentikasi individual, RBAC, HTTPS, backup, serta kebijakan privasi perusahaan.

## Referensi dan transparansi

- Dokumentasi resmi Node.js HTTP: https://nodejs.org/api/http.html
- Dokumentasi resmi Node.js SQLite: https://nodejs.org/api/sqlite.html
- ChatGPT untuk membantu penyusunan prompt.
- Visual Studio Code sebagai IDE pengembangan.
- GitHub Copilot dengan model GPT-6 Luna sebagai model AI Coding Agent untuk membantu implementasi, debugging, dan pengujian aplikasi.
