# MUSE D07 · Integritas dan kejujuran laporan

WO-PKI-D07-PROD-FIX-005 · D07-FIX-005-4C91 · Eksekutor atas mandat Owner melalui Dev Lead. [Branch](https://github.com/zuk82/PKI/tree/codex/pki-d07-prod-fix-005) · [Checkpoint](NEXT_ACTION.md) · [Indeks](EVIDENCE_INDEX.tsv) · [PKI-INFRA-001](https://github.com/zuk82/PKI/blob/3d9dc04f311ed2852c5e5f1cc5ab157d81aa8271/AGENTS.md).

**LOCAL_ONLY.** D07 MODE=OFF, aktivasi tambahan D06 BLOCK, C1 NOT_VERIFIED, G1 dan G6 BLOCK. D07 tidak terdaftar untuk CI. CI NOT_EXECUTED, tanpa run/attempt. Tidak ada merge, force push, perubahan acuan, v2, kebijakan, deployment, Cron, akses akun, kredensial, billing, transaksi nyata, layanan berbayar atau adapter tambahan. Penerimaan akhir oleh Dev Lead dan Project Owner.

## Baseline dan RED

Remote codex/pki-d07-prod-fix-004 sesuai [RF7](https://github.com/zuk82/PKI/commit/10c790918bb3cf79d74bbc165950564b51adfb98), induk langsung [RF6](https://github.com/zuk82/PKI/commit/0226d1d35d3f0b7153742ac6bd4714285561f516). Hanya ops berbeda. Tree D07 d3a3d8c78d14856a5db31fb2f9ed20d1ced88d1d dan D07-PROD 8260f2d0d5d6e7575f47f6313797e83e2ed94cb4 identik. Manifest D07 be34900d21b634c75d956697a60ed341f5a8a6cbbc1ebd0cc26e93ec1e4a2f06 (26/26) dan D07-PROD 93a82462b825497af7dc650f9b0f3ec3e209cb8ad9dd828c92a4320adf63b4ad (10/10) sesuai SHA-256 RF7.

Cabang baru dari RF7. Di checkout [FI1](https://github.com/zuk82/PKI/commit/26eb101812228de9fb42ef4419761f78a07234fc), jalankan `node --test D07/integrity.test.mjs`. Kode runtime masih RF6. **8 FAIL, 3 PASS**. Pertama RF-A01 pada amount 2.0000000000000001. Kontrol 2, 2.1 dan jeda pencatatan nol lulus. Berkas tes FI1 identik diuji ulang dengan implementasi FI5, **11/11 PASS**. [Regresi permanen](../D07/integrity.test.mjs) memperluas cakupan.

## Rekonsiliasi enam temuan

| ID | Akar masalah dan reproduksi | Perubahan dan hasil lokal |
|---|---|---|
| RF-A01 P1 | JSON.parse membulatkan pecahan sebelum pemeriksaan. History cacat mendapat MATCH dan 2 poin | [Adaptor](../D07/baseline.mjs) memeriksa token asli setiap angka lewat context.source. Bentuk integer kanonis saja. Uji 63 kombinasi bidang dan literal, string, escape, batas ukuran, SQLite dan D1. Bukti cacat tidak memperoleh poin dan efek tertahan |
| RF-A02 P2 | Model hanya menggeser interval dari POST. Pencatatan +60 menit dengan finalDelay 60 menit membuat H6 MISSED, 6 MATCH | [Kalender](../D07/calendar.mjs) memisahkan recordingLag dari finalDelay. START menolak profil tersebut dan batas tidak diketahui. Profil nol tetap 7 MATCH. Dua profil halaman, ambang 33 menit ±1 ms pada parameter uji. Interval dan margin 120 detik utuh |
| RF-A03 P2 | Infinity melewati perbandingan finalize dan membuat enam MISSED | [Pilot](../D07/pilot.mjs) memvalidasi jam, memakai satu sampel terminal dan memeriksa kontinuitas selama tick. Jam rusak tidak menutup pilot. STOP dan penutupan H8 yang sah tetap berfungsi |
| RF-B01 P1 | Sesudah perubahan waktu atau hilangnya transaksi, laporan lama tetap 2 poin tanpa penjelasan | [Observasi](../D07/pilot.mjs) disimpan terpisah dari transaksi asli. Pertentangan final menahan kredit terkait dan memproyeksikan REVIEW. Riwayat sebagian dan timeout tidak dianggap pembatalan. Saldo turun ke 0 terlihat sebagai perubahan, 2 poin historis tetap terlacak |
| RF-B02 P2 | Pembacaan yang ditolak setelah CUT menyajikan angka 0 | [Laporan](../D07/evidence.mjs) tanpa bukti bernilai null. [Guardian](../D07/guardian.mjs) dan [ledger](../D07/core.mjs) menyediakan historicalReport setelah CUT. Arsip sah 0 atau 14 sesuai bukti. Digest, generasi, revisi, pending dan gap diuji. Tidak ada hak kirim |
| RF-B03 P3 | M11 menjumlahkan 2 poin limited ke points | points sama dengan verifiedPoints. projectedPoints hanya tambahan simulasi M11. Limited REVIEW, tidak dihitung sebagai sukses. CONTRACT memisahkan pengamatan dan kredit |

**Perubahan tes lama.** Semua 324 kasus dipertahankan. Penelusuran pemakai laporan menemukan konsumen D07 pada tes. Di fix.test.mjs pembanding historis DL-05 tetap 0/2 pada batas yang sama melalui projectedPoints, ditambah pemeriksaan nol kredit. Di reaudit.test.mjs dua pembacaan tanpa saksi sah kini mengharapkan null. Fixture Guardian dipakai bersama melalui [guarded-fixture](../D07/guarded-fixture.mjs). Tidak ada perubahan ambang operasi untuk meluluskan tes.

## Audit mandiri

Empat RED tambahan sebelum FI5. Ketika H1 hilang tetapi H2 masih ada, pemeriksaan acuan terakhir mengizinkan POST ketiga. Sekarang ekor lengkap dan final dibandingkan dengan seluruh ID terkait. H1 REVIEW, H2 MATCH dan tidak ada POST ketiga. Tick usang setelah CUT semula memicu gap. Upaya awal masih masuk jalur mutasi gagal. Kini invokasi tanpa klaim berhenti segera ketika cut telah diketahui. Laporan dengan jam sebelum observasi baru tidak dipercaya. Pelampauan recordingLag terlihat sebagai EXCEEDED walaupun transaksi sah. Uji sengaja melanggar asumsi nol dengan jeda aktual 60 menit menghasilkan 6 MATCH dan H6 MISSED seperti risiko semula. Tidak ada penyamaran kegagalan, percepatan atau perpanjangan.

349 tes D07 lulus saat audit, termasuk 25 kasus baru. Sesudah perketatan rentang UTC dan deduplikasi proyeksi, 115 tes terarah lulus. Audit mandiri tidak menggantikan audit independen.

## Reproduksi FI6

Dari akar checkout bersih, Node 24.22.3, Miniflare 5.20261217.1 dan Python 3 dengan dependensi lokal. Semua data sintetis.

```sh
set -e
(cd D07 && sha256sum --strict -c SHA256SUMS)
(cd D07-PROD && sha256sum --strict -c SHA256SUMS.txt)
node --test D07/*.test.mjs
node --test tests/*.test.mjs
(cd D05 && sha256sum --strict -c SHA256SUMS && node verify.mjs)
node D07/measure.mjs
node D07-PROD/offline/repro.mjs
node D07-PROD/offline/calendar.mjs
node D07-PROD/offline/loss.mjs
python3 D07-PROD/offline/budget.py
```

## Matriks, kapasitas dan batas bukti

[Matriks](../D07-PROD/D07-PROD-TEST-MATRIX.md) memuat 25 PASS lokal, 25 PARTIAL, 0 FAIL, V10 NOT_VERIFIED dan O06 NOT_EXECUTED. P06 PARTIAL karena kompresi dan log cloud belum diverifikasi. P12 PASS lokal. O03 dan O05 memerlukan integrasi lanjutan. Kesegaran primer AT_READ tidak membuktikan kondisi penyedia saat ini. Lihat [kontrak](../D07-PROD/D07-PROD-ARCHITECTURE.md) dan [keselamatan](../D07-PROD/D07-PROD-SAFETY.md).

[Anggaran](../D07-PROD/D07-PROD-BUDGET.md) tetap 768 baca dan 256 tulis SQLite Guardian per RPC. Pada 77 RPC tersisa 53.088 tulis gabungan per UTC untuk seluruh beban lain termasuk v2. Tambahan 17 byte pada ledger berpagar normal. Arsip memakai satu baca Guardian dan satu SELECT primer pada jalur sehat. Tanpa bukti kapasitas aktual, CPU, harga, kontrak angka, kelengkapan riwayat, batas pencatatan, finalitas, izin, reset, kontinuitas dan pencabutan akses, jangan mengaktifkan pilot. Target Rp0 tetap, biaya nyata NOT_VERIFIED. Tidak ada pengawasan HP harian.

## FI7 · Verifikasi kandidat remote dan serah terima

[FI6 26579c95fa9b61a023394f4b636f8c722d8afb7b](https://github.com/zuk82/PKI/commit/26579c95fa9b61a023394f4b636f8c722d8afb7b) · tree 9acb1bacf51384324bbcfe75843a3807a0e541b7. Head dari ls-remote dan FETCH_HEAD sama dengan FI6. Checkout detached terpisah. Tree D07 ccd0f5e8021fd205cdbdc5b7cb12ebfb4cbae216 dan D07-PROD 72a347083b8b20e4d35dac8becf5f84af3f39094. Perubahan hanya D07, D07-PROD dan ops sejak RF7. Worker OFF, konfigurasi, skema, D05, D06, tests dan workflow tetap. Manifest lengkap tanpa duplikasi, semua tautan lokal dokumen kandidat terurai.

| Pemeriksaan | Hasil LOCAL_ONLY |
|---|---|
| D07 | 28/28, SHA-256 manifest 7d92aac9d1ebd49cced5bca49d678bb605ec0d2cc0491576a573bd6b144187a0 |
| D07-PROD | 10/10, SHA-256 manifest 817207aecacd56f8b3188cbb06fad26c555a7f5b5c8c640b2bc54c71af563aa1 |
| Kombinasi kalender tambahan | 64 profil CONTRACT, 46 OFF tanpa akses, seluruh 18 READY mencapai 7 POST, 14 poin sintetis dan H8 OFF. Ulangi dengan 1/2 halaman, finalDelay 0/60/299/313 menit, recordingLag 0/15/33/60 menit sekaligus sebagai pergeseran timestamp aktual, galat 0/450 ms. Restart tiap slot, Worker 250.000 ms dan transit 50.000 ms. Halaman pertama kosong bila dua halaman |
| D07 dan baseline | PASS 349/349 dan 140/140, nol gagal, skip, batal dan todo. Seluruh 324 nama tes RF6 masih ada, 25 tambahan |
| D05 | Manifest 17/17, verification 6/6. OFF, Normal, Recovery dan STOP PASS |
| D1 tanpa saksi | Puncak SQL 57/75, total 777/903, body 26.747/32.956 byte |
| D1 berpagar | Puncak SQL 84/110, total 1.344/1.526, body 28.037/34.246 byte |
| DO SQLite | Baca/tulis normal 276/53 dan 360/69. Puncak stres tunggal 510/170 dan 666/222. Pasangan 537/179 dan 693/231. STOP serta ulang 4/1. Arsip setelah restart HISTORICAL 14, 1/0. Kedua catatan meter cocok dengan audit mandiri |
| Kalender, reproduksi dan anggaran | PASS 14 jejak, penolakan H6 pada lag transaksi 60 menit, ambang uji 1.980.000 ms. Hitung ulang 76/77 RPC menyisakan 53.344/53.088 tulis gabungan. Ke-52 ID unik memiliki evaluasi |
| Kehilangan slot | Skrip loss PASS. 1.176 simulasi SQLite, 196 posisi × 3 jeda × 2 profil. Untuk setiap profil 196/189/188 keberhasilan pada 298/299/313 menit. Keterlambatan awal 300.000/300.001 ms memberi 7/6 MATCH dengan finalDelay 300 menit. H8 OFF |

Hasil loss adalah pembanding M11, bukan jaminan universal untuk CONTRACT. Seluruh pengujian akhir selesai tanpa perubahan checkout. FI7 hanya menambahkan bukti dan handoff di ops. Verifikasi SHA FI7 dari [head remote](https://github.com/zuk82/PKI/commits/codex/pki-d07-prod-fix-005) dengan induk langsung FI6.

**READY FOR INDEPENDENT RE-AUDIT** untuk FI6 offline. Auditor dapat membekukan FI6 dan mengulang FI1 RED serta FI6 GREEN pada checkout terpisah. Tidak ada izin aktivasi.
