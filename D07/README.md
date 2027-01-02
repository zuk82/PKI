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

## D07-FIX-8B42 · Kontrak perbaikan

- **DL-01.** Setelah izin dikonsumsi, satu pembacaan primer tambahan per akses memeriksa pemilik, epoch, identitas akses, nonce, batas kedatangan dan mandat. Satu snapshot kontrol terakhir memeriksa ikatan subjek, run, rilis, versi, kontinuitas, STOP, waktu dan kapasitas sampai akhir timeout. Pemeriksaan dan pemanggilan berada pada langkah sinkron yang sama. Perubahan setelah pembacaan primer atau setelah snapshot luar belum tentu terlihat. Tidak ada transaksi atomik dengan transport. DEBIT tetap terpakai dan EXPOSED tak pasti tetap terkunci.
- **DL-02.** Untuk finalDelay positif, tanggal siap paling awal dihitung pada debit lalu diperketat pada EXPOSED. Cadangkan 2.000 ms izin dan 8.000 ms transport sebelum menambahkan finalDelay. Gunakan maksimum dengan waktu segel ditambah finalDelay dan batas lain. Nilai nol eksplisit membolehkan verifikasi langsung setelah respons sah. Waktu target, batas pada akses dan durasi profil harus konsisten. Slot nominal sama dengan batas boleh dipertimbangkan. Resume tidak dapat memperpendeknya. Ledger lama yang kehilangan bukti wajib ditahan.
- **DL-03.** Simpan fakta transaksi terakhir yang diterima. Periksa ID, subjek, periode, jenis, jumlah, saldo, waktu dan link termasuk null saat ID muncul lagi. Untuk C1, anchorFact opsional menerima baris transaksi lengkap yang sudah disahkan. Impor minimal mempertahankan ID dan saldo, memeriksa batas waktu last serta periode UTC untuk MATCH, lalu mengikat isi lengkap pada pengamatan pertama. Perubahan sebelum pengamatan itu pada fakta yang tidak pernah diarsipkan tidak dapat dibuktikan. Kontradiksi harus ditelaah tanpa POST baru.
- **DL-04.** Baik persiapan maupun verifikasi mensyaratkan semua halaman yang dipakai final. Flag akhir tidak bisa membatalkan flag nonfinal sebelumnya. Konsistensi snapshot global penyedia nyata belum dibuktikan.
- **DL-05.** debitAt mencatat debit, authorized menandai batas bawah otorisasi, sent diambil tepat saat memanggil transport. Waktu sent disimpan saat segel atau dalam penahanan bila pemilik yang sama masih dapat menulis. Jam sintetis bersama berketelitian 1 ms. Waktu transaksi yang sama dengan sent memenuhi syarat waktu saja. Bila sent hilang, wajib ada tautan langsung ke POST dan waktu paling awal authorized. Saldo teramati tetap dilaporkan terpisah. Bukti waktu yang tidak memadai tidak memberi poin. Tidak ada asumsi sinkronisasi jam produksi.

Jalankan node D07/measure.mjs untuk mengulang pengukuran D1 lokal. Perbandingan memakai skenario dan alat ukur identik. Lihat bukti FIX di ops pada checkpoint akhir. Perubahan semantik DL-05 untuk proyeksi M11 dijelaskan pada FIX-005. Tes bounds.test.mjs memeriksa batas tambahan pada SQLite.

## D07-FIX-6C21 · Urutan riwayat

Pada fase B dan R, periksa semua baris halaman yang diterima bersama halaman sebelumnya sebelum memotong di acuan atau menyimpan fakta C1. ID harus unik dan waktu transaksi harus turun ketat. Tanpa bukti pemecah seri, dua transaksi dengan waktu sama menahan keputusan. Batas ini berlaku antartransaksi saja. Aturan waktu sent DL-05 tetap berlaku. Jangan mengurutkan ulang respons atau mengambil halaman tambahan setelah acuan ditemukan. Pada pelanggaran urutan, tahan akses X untuk rekonsiliasi. Setelah POST pertahankan efek tertunda tanpa mengakui poin. Ulangi dengan node --test D07/history.test.mjs.

## D07-PROD-FIX-3A92 · Profil uji

- fixture memakai M11 untuk mereproduksi kalender dan proyeksi points historis. contractFixture memakai CONTRACT dengan batas kapasitas sembilan tanggal dan profil kalender eksplisit. Keduanya SYNTHETIC. Worker dan konfigurasi OFF tetap sama. Panggilan simulator.stop lama hanya alat injeksi kendali tepercaya.
- guardian.mjs memeriksa pesan Ed25519 tanpa D1. guardian.test.mjs menguji door, jurnal, STOP, gangguan dan restart workerd DO SQLite. Parameter observer pada ledger mengaktifkan pengikatan niat dan digest dalam skenario khusus. Tidak ada jalur HTTP ke model. Kontrak beroperasi dengan satu penulis. Konflik tak terjelaskan menutup akses.
- Gunakan verifiedPoints untuk kredit. Sejak FIX-005 M11_PROJECTION memisahkan projectedPoints untuk limited. CONTRACT melaporkan REVIEW, E tetap, nol kredit. Lihat [aturan](../D07-PROD/D07-PROD-ARCHITECTURE.md).
- Ulangi [prosedur verifikasi](../ops/D07-PROD-FIX-003.md) di checkout bersih. Pemetaan uji per kasus ada di [matriks](../D07-PROD/D07-PROD-TEST-MATRIX.md). Semua hasil LOCAL_ONLY dan biaya nyata NOT_VERIFIED.

## D07-FIX-004-8E42 · Kandidat koreksi

Jalankan `node --test D07/reaudit.test.mjs` dan `node D07/measure.mjs` dari akar repositori. Alat kedua juga menjalankan Guardian DO SQLite di workerd dengan D1 lokal. [Prosedur lengkap](../ops/D07-PROD-FIX-004.md) mencakup ulang RED, kehilangan slot, anggaran dan batas bukti. Gunakan currentReport dengan port primer dan saksi untuk CONTRACT. report hanya memproyeksikan snapshot, dengan freshness NOT_VERIFIED. Lihat [kontrak](../D07-PROD/D07-PROD-ARCHITECTURE.md) dan [keselamatan](../D07-PROD/D07-PROD-SAFETY.md).

## FIX-005 · Bukti dan laporan

Jalankan `node --test D07/integrity.test.mjs` dan [rangkaian lengkap](../ops/D07-PROD-FIX-005.md). Runtime perlu mendukung context.source pada reviver JSON.parse. Semua angka penyedia harus berbentuk integer nonnegatif kanonis. CONTRACT memerlukan calendar.recordingLag eksplisit, dalam ms. Nilai 0 pada fixture adalah asumsi sintetis.

Gunakan verifiedPoints untuk kredit yang masih didukung. points merupakan alias. projectedPoints hanya memuat tambahan simulasi M11 limited dan tidak boleh dijumlahkan ke kredit. currentReport tanpa bukti tepercaya mengembalikan null untuk poin. Setelah CUT, historicalReport dapat membaca bukti historis melalui primer terikat tanpa membuka hak bisnis. [Semantik dan batas](../D07-PROD/D07-PROD-ARCHITECTURE.md).
