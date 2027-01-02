# MUSE D07 · Hasil koreksi RA01–RA08

WO-PKI-D07-PROD-FIX-004 · D07-FIX-004-8E42 · Rekonsiliasi REVISE D07-REAUDIT-5C83. [Branch GitHub](https://github.com/zuk82/PKI/tree/codex/pki-d07-prod-fix-004) · [Checkpoint](NEXT_ACTION.md) · [Indeks bukti](EVIDENCE_INDEX.tsv).

**Ruang lingkup LOCAL_ONLY.** Seluruh delapan temuan dikonfirmasi dan diperbaiki pada kontrak offline. Keputusan penerimaan milik Dev Lead dan Project Owner. Kontrol [PKI-INFRA-001](https://github.com/zuk82/PKI/blob/3d9dc04f311ed2852c5e5f1cc5ab157d81aa8271/AGENTS.md) tidak berubah. D07 tidak terdaftar untuk CI, sehingga CI NOT_EXECUTED tanpa run/attempt. Worker MODE=OFF, aktivasi tambahan D06 BLOCK, C1 NOT_VERIFIED, G1 dan G6 BLOCK. Tidak ada merge, force push, perubahan acuan, v2, infrastruktur, deployment, Cron, akses akun, kredensial produksi, billing, layanan berbayar, transaksi nyata atau adapter baru.

## Baseline dan pemeriksaan RED

[PF6](https://github.com/zuk82/PKI/commit/11dc71613b04291526e5e0fbf91f328843f136b8) adalah induk langsung [PF7](https://github.com/zuk82/PKI/commit/28e883cbc1fc062e113732bf078eb7d4d2cbcbbd). Head remote codex/pki-d07-prod-fix-003 cocok dengan PF7, perbedaan hanya ops. Kedua tree D07 identik 8f81236a22b71173099ba3f60ad383ce9eb45feb, kedua tree D07-PROD identik 324585f2530906cf8a8e1655996a99dc0328ad29. SHA-256 manifest D07 435e6a409f7034437634701bdcd324eb3a870c5e78e85e2f2d52b1bbffc7dce7 dan D07-PROD 914a5b5d9225c789995b329b5c6dc329596a9ce19f184015c1715935e067b8b6 sesuai PF7. Pemeriksaan 24/24 dan 10/10 PASS. Regresi awal PF6 287/287 PASS.

Cabang baru dibuat dari PF7. Pada [RF1](https://github.com/zuk82/PKI/commit/0ed2998b97da2493ba5c00bc1175e4f80912df28), hanya alat ukur, tes, manifest dan ops yang ditambahkan atau diperbarui. Kode yang diuji masih PF6. Dari checkout RF1 jalankan `node --test D07/reaudit.test.mjs`. RED 15 FAIL, 2 PASS. Kegagalan pertama RA01 pada 1 ms. Kontrol positif 0 ms dan 80.000 ms lulus. Berkas tes RF1 yang sama diulang terhadap kode RF5, 17/17 PASS. Semua kasus tersebut dipertahankan dalam [regresi permanen](../D07/reaudit.test.mjs).

## Hasil per temuan

| Kasus | Bukti RED pada PF6 | Perubahan dan GREEN lokal |
|---|---|---|
| RA01 P0 | Transaksi slot +1 ms saat diterima pada slot. Tanpa jeda REVIEW, dengan jeda penyimpanan 1 ms MATCH dan 2 poin | [Pilot](../D07/pilot.mjs) mengikat penerimaan per halaman sebelum hook RESPONSE. [Adaptor](../D07/baseline.mjs) memakai waktu halaman sumber. Kedua jeda REVIEW, 0 poin, efek tertahan. Bukti sah tetap lulus pada satu dan dua halaman, direct, consistent dan pemulihan |
| RA02 P1 | ROUTINE +1 ms lalu jam mundur masih mengizinkan enam akses termasuk POST. Gangguan baca dapat hilang saat restart | [Guardian](../D07/guardian.mjs) memeriksa batas waktu persisten pada jalur bisnis termasuk setelah sync. Gap satu arah tetap tertahan setelah restart, nol akses dan STOP sah tersedia sesudah jam pulih |
| RA03 P1 | Cursor DO SQLite workerd mencatat 300/392 baca dan 52/68 tulis. Asumsi 256 baca terlampaui | Satu SELECT berulang dihilangkan per niat. Normal 276/360 baca, 53/69 tulis. Jam maju 510/666 dan 170/222. [Anggaran](../D07-PROD/D07-PROD-BUDGET.md) menggunakan jumlah mutasi, sampel jam dan biaya UPDATE RETURNING untuk menetapkan cadangan 768 baca, 256 tulis |
| RA04 P1 | Jeda sesudah debit GET history 80.000 ms MATCH, 80.001 ms HELD lalu IDLE | Hanya GET R tanpa paparan sesudah ACK sah menjadi VOID. Kasus kedua DEFERRED lalu MATCH setelah restart, satu POST dan 7 GET didebit termasuk VOID. Reserve tersisa 5 saat ditunda. EXPOSED, veto, kuota, H7 dan H8 tetap dijaga |
| RA05 P1 | Respons POST bertanggal sebelum otorisasi masih bernilai 2 | [Laporan](../D07/evidence.mjs) memeriksa rantai akses dan saldo. Konflik menghasilkan 0. report memproyeksikan snapshot dengan freshness NOT_VERIFIED. currentReport meminta primer terikat, generation, revision dan digest cocok. Saat sah hasil AT_READ, bila gagal NOT_VERIFIED |
| RA06 P2 | Dua admit dengan pengikat aktif menghasilkan HELD dan HELD | [Ledger](../D07/core.mjs) mengantre satu operasi dari primer sampai confirm pada Guardian bersama. SQLite dan dua handle D1 menghasilkan PROCESSED dan IDLE, satu POST. STOP tidak menunggu antrean. Pending tak pasti tetap menahan |
| RA07 P2 | Enam deklarasi bernilai 1 lolos sendiri-sendiri, meliputi SQL, body, admin, dua CPU dan arrivals | [START](../D07/capacity.mjs) menolak semua. Minimum 28 slot bisnis dan 20 kontrol H0/H8. Periksa agregat penyimpanan, jurnal, meter gabungan dan komitmen profil. CPU 8/250 ms, 128 SQL, 128 KiB body serta 16 MB jurnal adalah cadangan desain, bukan hasil ukur minimum produksi |
| RA08 P3 | Inisial M menyamarkan dua hasil | [Jejak](../D07-PROD/offline/repro.mjs) menyajikan tujuh nama lengkap. Jumlah MATCH dan MISSED diperiksa pada 14 baris |

### Audit mandiri RF5

Uji tambahan RF4 memperlihatkan tiga kegagalan. Perubahan saldo agregat lolos walau bukti tugas berbeda. Gangguan baca dan tulis bersamaan dapat hilang jika penyimpanan pulih sebelum restart. Penggantian Guardian saat sync admit dapat melanjutkan pekerjaan lama. Pemeriksaan lanjutan juga mendapati respons identitas 401 lolos proyeksi. RF5 memeriksa ulang identitas dan awalan B, saldo dan anchor, keunikan nomor urut dan nonce, debit, efek dan batas waktu. Larangan di memori diupayakan tersimpan kembali saat jurnal pulih. Pemilik operasi diperiksa di sekitar penantian asinkron. Pengujian gabungan VOID, restart, ledger terbaru, STOP dan restart kedua lulus. Pemeriksaan mandiri tidak menggantikan audit independen.

### Regresi dan sumber daya

- RF5 lulus 324/324 D07 tanpa skip, termasuk 287 dari PF6 dan 37 tambahan. DL-01–06 dan FIX-01–07 tetap diuji. Perubahan empat baris ekspektasi lama di [admission.test.mjs](../D07/admission.test.mjs) hanya mengikuti biaya meter baru. Batas max, max+1, 75.000 dan ukuran lain dipertahankan. Fixture CONTRACT mengurangi beban lain sintetis 60.000 ke 50.000 untuk memenuhi batas gabungan. Profil M11 historis tetap terpisah.
- SQLite, Miniflare/D1, DO SQLite lokal, restart per slot, respons hilang, STOP di tengah akses, konkurensi 55/56/57 dan H8 diuji. Tujuh hari sehat menghasilkan 7 POST, 7 MATCH, 14 poin sintetis dan 35/49 GET. Dua halaman dengan R terpisah memakai 56 GET. Limited tetap REVIEW, nol poin dan efek tertahan.
- [Pengukuran](../D07/measure.mjs) memakai [harness DO](../D07/guardian-meter.mjs) dengan kunci sementara, 196 slot, pasangan serentak, LIMIT, 16+1 kontrol, STOP, restart workerd dan pengulangan setelah 90.001 ms. Pasangan dua halaman 693 baca dan 231 tulis gabungan. Penolakan kontrol 1/0, STOP dan retry masing-masing 4/1. D1 berpagar berpuncak 84/110 SQL logis, tersisa minimal 18 dari 128 pada profil tersebut.
- Stres 77 RPC memakai cadangan 59.136 baca dan 19.712 tulis DO. Dengan 86.400 dan 7.200 D1, sisa gabungan harian untuk v2 dan beban lain 3.854.464 baca, 53.088 tulis. Hanya bila meter terpisah terbukti, batas D1 lain 72.800. Cadangan internal tidak menjamin kapasitas fisik. Pemeriksa Python memisahkan tabel historis dari tabel aktif setelah ditemukan pencocokan tabel 76 yang keliru.
- [Matriks 52 kasus](../D07-PROD/D07-PROD-TEST-MATRIX.md) memuat 27 PASS, 23 PARTIAL, V10 NOT_VERIFIED, O06 NOT_EXECUTED. Setelah FAIL auditor, P10 dan P13 PASS lokal, S13 PARTIAL karena jam saat CPU cloud belum diukur. Integrasi dan pilot produksi NOT_EXECUTED.

## Reproduksi kandidat

Dari akar checkout bersih dengan Node 24.22.3, Miniflare 5.20261217.1 dan Python 3 tersedia lokal. Tidak memerlukan akses penyedia. Pemeriksaan RED hanya di checkout RF1.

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

## Batas dan pemulihan

Gunakan [kontrak bukti](../D07-PROD/D07-PROD-ARCHITECTURE.md), [aturan STOP](../D07-PROD/D07-PROD-SAFETY.md) dan [kesenjangan](../D07-PROD/D07-PROD-GAP.md). Tanpa tulis berhasil sebelum proses hilang, rollback serentak kedua basis atau pesan STOP yang tidak pernah mencapai penjaga, kontinuitas tidak dapat dibuktikan. UNKNOWN tetap berlaku, gunakan kendali administratif dan pencabutan penyedia. Jangan menganggap pelepasan Cron sebagai bukti drain. Tidak ada kebutuhan HP harian. Izin otomasi, identitas, reset, finalitas, kapasitas dan CPU akun bersama, durasi, harga dan pencabutan akses memerlukan verifikasi terpisah. Target Rp0 dipertahankan, biaya aktual NOT_VERIFIED.

## RF7 · Pemeriksaan checkout kandidat dari GitHub

[RF6 0226d1d35d3f0b7153742ac6bd4714285561f516](https://github.com/zuk82/PKI/commit/0226d1d35d3f0b7153742ac6bd4714285561f516) · tree b59570953688400363c2afd5a66174480fa306b2. Verifikasi ls-remote dan fetch ke FETCH_HEAD, checkout detached terpisah dan bersih sebelum serta sesudah pengujian. Tree D07 d3a3d8c78d14856a5db31fb2f9ed20d1ced88d1d dan D07-PROD 8260f2d0d5d6e7575f47f6313797e83e2ed94cb4. Tidak ada selisih terhadap PF7 di luar D07, D07-PROD dan ops. Worker, konfigurasi OFF dan skema tidak berubah. RF7 hanya memperbarui ops.

| Pemeriksaan | Bukti LOCAL_ONLY |
|---|---|
| D07 | 26/26 berkas, SHA-256 manifest be34900d21b634c75d956697a60ed341f5a8a6cbbc1ebd0cc26e93ec1e4a2f06 |
| D07-PROD | 10/10 berkas, SHA-256 manifest 93a82462b825497af7dc650f9b0f3ec3e209cb8ad9dd828c92a4320adf63b4ad |
| D05 | 17/17 dan 6/6 pada verification. PASS OFF, Normal, Recovery, STOP |
| D07 dan baseline | 324/324 dan 140/140 PASS, nol gagal, skip, batal dan todo |
| Tambahan lintas profil | 18/18 PASS. Ulangi contractFixture dengan 1/2 halaman, finalDelay 0/1/60.000 ms, calendar.error 0/1/450 ms, restart setiap slot, halaman pertama kosong bila dua halaman. Semua 7 POST, 14 poin sintetis, H8 OFF |
| Miniflare D1 | Tanpa saksi puncak 57/75 SQL, total 777/903, body 26.747/32.956 byte. Dengan saksi puncak 84/110 SQL, total 1.344/1.526, body 28.020/34.229 byte |
| DO SQLite | Normal 276/53 dan 360/69, stres 510/170 dan 666/222, pasangan 537/179 dan 693/231, LIMIT 39/13, kontrol ke-17 1/0, STOP dan ulang masing-masing 4/1 |
| Reproduksi, kalender dan anggaran | 14 jejak dengan nama status utuh, 8 BLOCK model. Tabel historis dan FIX-004 diperiksa terpisah. Seluruh 52 ID unik terpetakan. Profil 76/77 RPC menyisakan 53.344/53.088 tulis gabungan |
| Kehilangan satu slot | 1.176 simulasi SQLite. Pada masing-masing profil, 298/299/313 menit memberi 196/189/188 keberhasilan dari 196. Keterlambatan awal 300.000/300.001 ms memberi 7/6 MATCH dengan finalDelay 300 menit. H8 OFF |

Model START memberi 196/188/188 pada kondisi pembanding. Saat 299 menit dan indeks 195 hilang, mesin waktu ideal dapat menyelesaikan R lebih awal. Model tetap BLOCK karena margin siklus 120 detik. Angka 298 bukan batas universal. Semua enam catatan pengukuran D1 dan DO pada RF6 identik dengan RF4. Periksa SHA RF7 melalui head remote dan induknya RF6 pada [riwayat branch](https://github.com/zuk82/PKI/commits/codex/pki-d07-prod-fix-004).

**READY FOR INDEPENDENT RE-AUDIT** untuk kandidat offline RF6. Auditor dapat membekukan SHA RF6 dan mengulang RED serta GREEN secara terpisah. Status ini tidak membuka gerbang produksi.
