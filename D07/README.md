# D07 · Kandidat audit offline

WO-PKI-D07-IMPLEMENTATION-001 · D07-IMP-7A31 · PKI-INFRA-001

**MODE=OFF.** D06 BLOCK. Satu Worker statis menolak HTTP dan tidak memiliki jalur eksekusi aktif. Konfigurasi tidak memuat jadwal, rute, basis produksi atau rahasia. Mesin D07 dapat dijalankan secara terpisah dengan sumber fakta dan transport sintetis. Tidak ada pemanggilan Digital Baseline. Jangan menggunakan kandidat ini untuk operasi nyata.

## Reproduksi

Dari akar checkout terisolasi, gunakan Node 24 dan Miniflare 5.20261217.1 sebagaimana versi di package.json. Dependensi harus sudah tersedia lokal. Tidak memerlukan akun atau token.

```sh
node --test D07/*.test.mjs
node --test tests/*.test.mjs
(cd D05 && sha256sum --check --strict SHA256SUMS && node verify.mjs)
```

Tes kontrak, pilot dan pemulihan dapat dijalankan tanpa Miniflare dengan memilih tiga berkas tes itu secara eksplisit. SQLite bawaan Node masih eksperimental. Tes emulator menjalankan Worker OFF di workerd, lalu menguji mesin dari Node pada binding D1 Miniflare lokal. Semua waktu simulasi UTC. Percobaan akses keluar dari emulator menyebabkan kegagalan.

## Peta audit R4

| Fokus | Lokasi dan cara menelaah |
|---|---|
| K01–K11 dan I1–I5 | core.mjs memegang versi, klaim, pagar dan pemeriksaan bukti. pilot.mjs mengikatnya ke kalender, fase dan batas D07. baseline.mjs hanya menerima fakta profil. evidence.mjs menurunkan laporan. |
| T0–T2 | Periksa start, capacity dan tick. Satu rencana tujuh baris, biaya stres termasuk hulu, gerbang sebelum D1, pencatatan sebelum kompetisi, R lebih dahulu, lalu B. Waktu dalam ms, tanggal berupa tengah malam UTC. |
| T3–T5 | access menyimpan debit, kunci efek dan reservasi sebelum c. l memakai tantangan baru. f memeriksa ulang pemilik dan menandai konsumsi. Tidak ada pemanggilan dari hasil yang dibaca ulang. Respons tanpa bukti aman mempertahankan penghalang. |
| T6–T9 | sweep dan settle membedakan ACK, verifikasi, hasil negatif, hilangnya tugas dan ketidakpastian. Kuota harian diindeks tanggal aktual. Sisa reservasi pilot tinggal pada tugas asal. |
| T10–T12 | hold, stop, resume, retire dan finalize. STOP memakai kontrol luar terlebih dahulu. Finalisasi administratif dipanggil terpisah dari pemicu H8. Pemulihan yang tidak terbukti tetap mengunci. |
| U01–U32 | contracts.test.mjs memeriksa batas dasar. pilot.test.mjs menguji jadwal, konkurensi, pencabutan dan integritas kredit. recovery.test.mjs menguji migrasi, koreksi, pemulihan serta tenggat. emulator.test.mjs membandingkan jejak D1 terhadap hasil yang diharapkan. Tidak ada penetapan nilai audit U atau PCB operasional. |

## Batas bukti dan pilihan implementasi

- Satu baris JSON berversi di tabel khusus D07 memungkinkan perubahan atomik dengan perbandingan versi. Hanya konflik dengan nol perubahan yang dicoba kembali. Pendaftaran kedatangan memakai mutasi SQL tunggal. Biaya serialisasi, ukuran, CPU maksimum dan biaya baris produksi belum terukur. Proyeksi R4 tidak boleh dipakai sebagai meter kandidat.
- fixture.mjs adalah sumber kepercayaan sintetis. Flag, jam dan bukti ternormalisasi dalam simulasi menguji keputusan. Tidak ada verifikasi kriptografis penerbit nyata, pemutus infrastruktur, HTTP produksi, pembuktian jam Worker atau arsip luar yang tahan kehilangan mesin. Pengendali tiruan hidup selama skenario, termasuk ketika objek mesin dibuat ulang. Restore tak sah tanpa sinyal independen tidak bisa dideteksi dari D1 saja.
- Kontrak simulasi memakai operasi simbolis, periode UTC, dua poin, histori terbaru dahulu, waktu tunggu terverifikasi dalam ms dan keputusan finalitas eksplisit. Kontrak, reset, identitas dan hasil C1 nyata belum terverifikasi. Snapshot C1 sintetis tidak membaca atau memodifikasi tabel lama.
- Pilihan konservatif mempertahankan E sesudah VOID P, menahan pemilik yatim sampai ada rekonsiliasi, dan tidak membuka run baru dari STOP atau restore. Penghapusan veto manual, pemindahan akun dan operasi rekonsiliasi eksternal tidak disediakan. Tidak ada fallback ke D05.
- report menghasilkan proyeksi tersanitasi dari ledger. Atribusi, bantuan dan penghitungan metode bergantung pada bukti masing-masing. Metrik produksi, seluruh panel PCB operasional, tagihan, nilai tarik dan klaim Rp0 tetap belum terverifikasi. dispute hanya membatalkan pengakuan, tanpa memberikan hak pengiriman baru.
- Tidak ada perubahan workflow, registry, v2, deployment, Cron atau merge. Untuk pembalikan gunakan commit pembalik pada branch kerja setelah peninjauan. Pertahankan riwayat dan bukti kegagalan.
