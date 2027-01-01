# Verifikasi PKI

Utamakan GitHub Actions untuk tes ringan dan lengkap. Gunakan ulang hasil jika SHA kontrol, sumber, dependensi dan cakupannya cocok. Setelah workflow tersedia di main, pilih PKI offline verification, branch main, suite dan SHA R1 dari targets.json. SHA lain ditolak. Perubahan target memerlukan PR yang meninjau ulang manifest, jumlah tes dan input workflow.

| Suite | Cakupan setelah pemeriksaan integritas |
|---|---|
| integrity | SHA-256 RC2, R1 dan D05, serta pemeriksaan patch tanpa menerapkan |
| core | Node 24, 88 tes RC2 dan 140 R1, nama beserta frekuensi, tanpa skip |
| worker | Miniflare, Worker dan D1 sintetis |
| browser | Formulir dan UI lokal di Chrome dengan sandbox |
| daily | Parser OFF dan simulasi workerd di D05 |
| all | Seluruh pemeriksaan berurutan, berhenti pada kegagalan pertama |

## Diagnosis lokal

Gunakan clone lengkap dengan seluruh objek target, Linux, Bash, Git, tar, sha256sum, Python 3.10+, Node 24 dan npm. Periksa SHA terhadap mandat sebelum menjalankan sumber. Paket uji dipasang di ops saja.

```bash
bash ops/verify.sh core
# Untuk worker, daily, browser atau all
npm ci --prefix ops --ignore-scripts --no-fund --no-audit
bash ops/verify.sh worker
bash ops/verify.sh daily
# Jika tersedia, tentukan CHROMIUM ke executable Chrome lokal
bash ops/verify.sh browser
```

Arsip sementara dibersihkan setelah tes. Dependensi npm memerlukan registry atau cache lengkap. Tes menggunakan data sintetis tanpa akun. Berkas laporan JSON hanya dibuat dari daftar nilai terpilih pada run sukses. Retensi tiga hari. Salin ringkasan serta checksum ke indeks sebelum artefak kedaluwarsa. Jangan unggah bukti privat.

## Bukti awal dan batasnya

Node 24.24.0, npm 11.21.3. Berkas GitHub disusun ulang secara lokal berdasarkan SHA. Tree R1 cocok dengan 70852427b74dcbffb99d6154e6113da8bec58aa3. Manifest bawaan R1 masih identik dengan RC2. r1.sha256 mencatat ulang sql/schema.sql, src/ledger.mjs serta tests/r1.test.mjs yang sebelumnya belum tercantum. Riwayat audit lama tetap utuh.

Pemeriksaan lokal menjalankan check.py pada isi sumber, serta uji bungkus verify.sh core dengan commit lokal sementara. Instalasi npm ci offline lulus. Pemeriksaan negatif menolak SHA salah dan baris manifest rusak. Chromium lokal gagal mulai, exit 127. Belum ada bukti dari runner.

## PCB · indikator awal

Nomor 01–10 di check.py menghitung tes sintetis terkait urutan prioritas waktu, klasifikasi positif, kedaluwarsa, konflik, pemulihan, batas proposal pembelajaran, anggaran, pencabutan, siklus mandiri dan integritas pembatalan. Enam urutan CANCEL OPEN harus ditemukan. Jumlah tes hanya mengukur cakupan. Latensi deteksi riil, akurasi, peningkatan belajar dan biaya operasional masih NOT_VERIFIED.
