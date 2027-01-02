# MUSE D07 · Rekonsiliasi dan audit mandiri

WO-PKI-D07-PROD-FIX-003 · D07-PROD-FIX-3A92 · Eksekutor korektif, 2 Januari 2027 UTC. Hasil kandidat lokal untuk pemeriksaan independen. Lihat [handoff](NEXT_ACTION.md) dan [indeks](EVIDENCE_INDEX.tsv) untuk SHA dan konfirmasi remote. LOCAL_ONLY. CI NOT_EXECUTED, tanpa run/attempt. Kontrol PKI-INFRA-001 3d9dc04f311ed2852c5e5f1cc5ab157d81aa8271. Registry tidak memuat D07. Tidak mengubah kebijakan maupun workflow.

## Baseline dan reproduksi

M11 4276455fed2cd7559d8530887a1f27b4ae8255de → M12 40cd28d5daeff8e03a72b51f41d99841757f4d5b → PD8 9c0207d8245920cf1b4c3affe315b5830f014106 → PD9 35b769458b3fc3188829335e1d93872cde45d9f9. M12 dan PD9 checkpoint langsung, M12 leluhur PD8. Remote acuan implementasi dan rancangan sesuai. Tree D07 M11 dan PD9 identik 7c1dc0156e3f426b2e76a774506bcb6866820911. SHA-256 manifest PD8 sesuai 2c1191e6f5917fa7f392ef8a4bf4ae9e2986652e284f5468e84b2556656f7641. Manifest 9/9 dan D07 17/17. D05 17/17. Regresi awal 204+140 PASS.

[PF1 RED](https://github.com/zuk82/PKI/commit/42d2da8488bd50d8396bd157cdd6bd3c7eec7007). Di checkout PF1 jalankan node --test D07/reconcile.test.mjs. 4 FAIL dan satu kontrol PASS. Pertama gagal setelah 67.000 ms. Pada PF2 uji limited menentukan proyeksi CONTRACT secara eksplisit untuk menjaga perbandingan historis DL-05. Kriteria 0 poin dan REVIEW tetap. Tes pembuka FIX-04/05 awal hanya menunjukkan M11 mengabaikan profil baru. Uji admission memisahkan tiap dimensi dengan kontrol positif lengkap. FIX-01/02/06 semula hanya rancangan dan model konseptual. Tidak diklaim sebagai RED runtime.

## Hasil korektif

| ID | Akar masalah dan perubahan | Bukti LOCAL_ONLY |
|---|---|---|
| FIX-01 | ID pesan berumur pendek tidak bisa menjadi kunci idempotensi STOP. Pisahkan operation dan message, validasi dua lapis, waktu server, run, versi dan epoch | [guardian](../D07/guardian.mjs) dan [uji](../D07/guardian.test.mjs). PASS setelah 90.001 ms, replay ditolak, sekali cut |
| FIX-02 | Flag D1 tidak membuktikan cut atau drain. Niat dan digest SQLite, gap persisten, verifikasi resi, penghentian sebelum transport, tanpa reset UTC | PASS lokal termasuk restart workerd, D1 hilang, 25 kombinasi tahap, satu POST sedang berjalan. Batas di [safety](../D07-PROD/D07-PROD-SAFETY.md) |
| FIX-03 | ACK delay nol langsung masuk R tanpa cukup sisa 90 detik. [Pilot](../D07/pilot.mjs) memeriksa seluruh sisa R dan menyerahkan pekerjaan ke slot baru tanpa mengisi ulang reserve | HELD, QUARANTINED, IDLE menjadi DEFERRED, OK, PROCESSED/MATCH. Satu POST, dua identitas. Delay 1 ms tetap lulus. [Batas](../D07/boundaries.test.mjs) |
| FIX-04 | Simulasi aktual dan batas atas memberi hasil berbeda. [Kalender](../D07/calendar.mjs) dipakai juga pada START CONTRACT. Gabungkan lag dan transit, pertahankan siklus 120 detik dan interval minimum | PASS 14 kombinasi, 8 BLOCK sesuai ekspektasi. Kasus kehilangan slot di bawah |
| FIX-05 | Cadangan lama 2.051 tulis D1 tidak cukup. [Kapasitas](../D07/capacity.mjs) memakai 7.200 pada stres serta meter lain dan agregat | PASS batas 72.800/72.801 bila terpisah terbukti. 75.000 + 7.200 = 82.200 ditolak. Tanpa bukti G6 BLOCK |
| FIX-06 | 16 hak kontrol berbeda dari meter platform. Penolakan sebelum RPC memakai pintu, sesudah RPC memakai keduanya | PASS 56 + 16 + 1 + 4 = 77 RPC. [Hitungan](../D07-PROD/D07-PROD-BUDGET.md) dan [uji](../D07/admission.test.mjs) |
| FIX-07 | Limited semula RECOVERED, 2 poin meski sebab tak pasti. [Adaptor](../D07/baseline.mjs) dan [laporan](../D07/evidence.mjs) memisahkan observasi, bukti final, bantuan dan atribusi | PASS P13. CONTRACT REVIEW, nol poin, E bertahan. Agregasi cek ulang bukti serta ID. Dua tes simulasi historis tetap utuh |

Pada tiap profil halaman, hilangkan satu slot secara bergiliran dari 196 slot. Pertama asumsi 188 pada 299 menit gagal pada simulasi satu halaman. Ulang langsung terhadap PD9 dan pisahkan dua pembanding. Pada 298/299/313 menit simulasi menghasilkan **196/189/188**. Model PD8 menghasilkan **196/188/188**. Tujuh indeks awal B yang kritis adalah 0, 29, 58, 87, 116, 145 dan 174. Selisih pada 299 ada di indeks 195 karena proyeksi H7 10.31 melebihi 10.30. Tidak menurunkan margin. Keterlambatan H1 300.000/300.001 ms dan delay 300 menit menghasilkan 7/6 MATCH. Ambang 298 bukan batas umum.

## Audit mandiri dan pengujian

- [PF3](https://github.com/zuk82/PKI/commit/d098879c6298e5c03b55b1e3f2d917203578c2cc) merekam kegagalan pertama uji penolakan serta restart. Uji terakhir mematikan runtime sepenuhnya, memakai penyimpanan v5 yang sama dan resi JSON independen. Setelah restart pesan lama tetap ditolak.
- [PF4](https://github.com/zuk82/PKI/commit/f403e2085ebbcc8afc52f2aee663e859d396d37a) 276 PASS. Tiga tes audit baru mula-mula FAIL pada PF4. Penundaan antarhalaman memberi HELD, cap waktu hilang masih memberi 2 poin, transit terpisah tak dihitung. [PF5](https://github.com/zuk82/PKI/commit/36d791b3081e0565549107dca10fa81c72a9ca8f) 286 PASS setelah perbaikan. Kasus tambahan setelah PF5 menolak isi admit yang berubah walau revisi tepat. Niat tetap mengunci.
- Kandidat 287/287 D07 termasuk 204 asli tanpa perubahan dan 83 tambahan, 140/140 baseline, tanpa skip. D05 OFF, Normal, Recovery dan STOP PASS. DL-01–06 termasuk 54 history PASS. SQLite, Miniflare/D1, DO SQLite lokal, kehilangan respons, 55–57 kedatangan bersamaan, H8 tanpa perubahan ledger. Tujuh hari normal 7 MATCH, 14 poin sintetis, 7 POST, 35/49 GET. R terpisah dua halaman 56 GET. Pengukuran berpagar 84/110 SQL puncak dan 21.695/26.315 byte JSON akhir. Angka belum mencakup CPU cloud.
- [52 kasus](../D07-PROD/D07-PROD-TEST-MATRIX.md) ditelaah per ID. 27 PASS lokal, 23 PARTIAL, V10 NOT_VERIFIED dan O06 NOT_EXECUTED. Angka kasus berbeda dari jumlah tes otomatis. Tidak ada klaim lulus integrasi penuh. Audit mandiri tidak menggantikan audit independen.

## Ulangi dari akar checkout bersih

Node 24.22.3, Miniflare 5.20261217.1 tersedia lokal, Python 3 tanpa optimasi. Fixture sintetis, tanpa akun. Perintah terakhir mengulang 1.176 pilot dengan kehilangan slot serta empat pilot lag.

```sh
git status --short
git diff --exit-code 4276455fed2cd7559d8530887a1f27b4ae8255de HEAD -- D07/bounds.test.mjs D07/contracts.test.mjs D07/emulator.test.mjs D07/fix.test.mjs D07/history.test.mjs D07/pilot.test.mjs D07/recovery.test.mjs
(cd D07 && sha256sum --strict -c SHA256SUMS)
(cd D07-PROD && sha256sum --strict -c SHA256SUMS.txt)
(cd D05 && sha256sum --strict -c SHA256SUMS && node verify.mjs)
node --test D07/*.test.mjs
node --test tests/*.test.mjs
node D07/measure.mjs
node D07-PROD/offline/repro.mjs
node D07-PROD/offline/calendar.mjs
python3 D07-PROD/offline/budget.py
node D07-PROD/offline/loss.mjs
git status --short
```

## Risiko dan penyerahan

D07 MODE=OFF. D06 BLOCK. C1 NOT_VERIFIED. Tanpa merge, force push, perubahan v2 atau infrastruktur, akses akun atau kredensial produksi, aktivasi, Cron, deploy, billing, layanan baru maupun adapter lain. Rp0 tetap target, biaya aktual NOT_VERIFIED. Jangan membuka G1/G6 sebelum [kesenjangan](../D07-PROD/D07-PROD-GAP.md) selesai. Khususnya bukti hak, reset, finalitas, jam, CPU, kapasitas bersama, kanal alternatif dan pencabutan penyedia belum tersedia. Keputusan akhir pada Dev Lead dan Project Owner.

## PF7 · Bukti checkout PF6 dari GitHub

Kandidat [11dc71613b04291526e5e0fbf91f328843f136b8](https://github.com/zuk82/PKI/tree/11dc71613b04291526e5e0fbf91f328843f136b8) diperiksa setelah push, ls-remote dan fetch. Worktree detached terpisah. Tree Git af787cddb54d58ebb1b93a7a60cefc6d6fbfa302. Tree D07 8f81236a22b71173099ba3f60ad383ce9eb45feb dan D07-PROD 324585f2530906cf8a8e1655996a99dc0328ad29. Checkpoint PF7 hanya menyimpan bukti dan estafet di ops. Waktu UTC serta identitas checkpoint tersedia melalui git show pada commit pertama yang mencatat PF7 di NEXT_ACTION.

| Pemeriksaan kandidat | Hasil LOCAL_ONLY |
|---|---|
| Manifest D07 | PASS 24/24, SHA-256 435e6a409f7034437634701bdcd324eb3a870c5e78e85e2f2d52b1bbffc7dce7 |
| Manifest D07-PROD | PASS 10/10, SHA-256 914a5b5d9225c789995b329b5c6dc329596a9ce19f184015c1715935e067b8b6 |
| D05 | PASS 17/17, OFF dan 404, Normal, Recovery dan STOP |
| D07 dan baseline | PASS 287/287 dan 140/140. Nol fail, skip, cancel dan todo |
| Regresi acuan | Tujuh berkas uji, konfigurasi OFF dan Worker identik dengan M11. Diff acuan PD9 hanya D07, D07-PROD dan ops |
| D1 tanpa pengikat | 57 dan 75 SQL puncak, 777 dan 903 total, 20.422 dan 25.042 byte |
| D1 dengan pengikat | 84 dan 110 SQL puncak, 1.344 dan 1.526 total, 21.695 dan 26.315 byte |
| Reproduksi PD8 | 14 profil sesuai, 8 BLOCK kalender, 3 profil biaya dan cadangan, skenario STOP, tabel penolakan dan pemetaan 52 ID sesuai |
| Kehilangan slot | PASS seluruh pemeriksaan pembanding, 196/189/188 per profil halaman. Kegagalan 7/7 pada profil tertentu tetap ada sesuai model |
| Kebersihan | Status bersih sebelum dan sesudah. Diff check lulus, tautan berkas lokal cocok, pemeriksaan pola perubahan tanpa indikasi kunci privat atau token |

Pemeriksaan tambahan di luar jumlah tes otomatis, memakai Node pada PF6. Untuk delta buat 40 baris dengan ID tx0 sampai tx39 dan waktu 1000 turun hingga 961. Pakai masing-masing baris sebagai anchor dan fakta sebelumnya. Semua 40 panjang prefix sesuai indeks. Dengan anchor tx0, samakan waktu indeks 1 sampai 39 dengan pendahulunya secara bergantian atau samakan ID pertama dengan terakhir. Seluruh 40 kontradiksi ditolak.

Pada contractFixture, kombinasikan 1 dan 2 halaman dengan finalDelay 0, 290, 298, 300, 310 dan 313 menit. Terapkan lag per slot sebesar minimum 300.000 ms dan (313 dikurangi menit) × 60.000 ms. Tetapkan seperempat sebagai transit dan sisanya pada Worker, sesuai input kalender. Restart pada setiap slot, halaman pertama kosong untuk profil dua halaman. Seluruh 12 skenario menghasilkan tujuh POST pada tanggal unik, 14 poin sintetis dan H8 OFF.
