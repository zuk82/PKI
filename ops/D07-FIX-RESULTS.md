# WO-PKI-D07-FIX-001 · D07-FIX-8B42

**LOCAL_ONLY · simulasi offline**. Audit Dev Lead atas [4299ee1](https://github.com/zuk82/PKI/commit/4299ee10218272688133168f961480c97f5ca62a). M5 [2e6fbfa](https://github.com/zuk82/PKI/commit/2e6fbfa71d27cd6f290a4c12468f0ae80e137a66) memiliki tree D07 identik. Kontrol PKI-INFRA-001 3d9dc04f311ed2852c5e5f1cc5ab157d81aa8271. Main d732f17 tidak memuat workflow. D07 tidak tercantum pada registry kontrol. Actions NOT_EXECUTED, tanpa run atau attempt. Node 24.22.3 dan Miniflare 5.20261217.1.

## RED dan GREEN

Untuk mereproduksi, gunakan checkout terpisah [M6](https://github.com/zuk82/PKI/commit/55ebe54a1e9c39a6c08f43159459d55254f00a2f) dan kandidat M8. Jalankan `node --test D07/fix.test.mjs` pada masing-masing dengan dependensi lokal. M6 membawa berkas tes yang sama seperti yang dijalankan langsung pada checkout SHA audit. Mesinnya identik dengan versi yang diaudit. [M7](https://github.com/zuk82/PKI/commit/1dab80b1f8dd842b3e031b99329a41b0edfde2cf) adalah GREEN pertama. Kolom berikut menjumlahkan dua backend, masing-masing memberikan hasil yang sama.

| ID | RED gagal / kasus | GREEN lulus / kasus | Perbaikan dan kontrol |
|---|---:|---:|---|
| DL-01 | 22/42 | 42/42 | Pemeriksaan parsial setelah konsumsi izin diganti cek primer terbaru dan satu snapshot kontrol. Tanpa jeda asinkron ke pemanggilan. GET dan POST diblokir saat identitas, rilis, waktu atau kapasitas tidak sah. |
| DL-02 | 8/8 | 8/8 | ready semula bergantung pada respons. Ikat batas atas sebelum transport, pertahankan saat kehilangan hasil dan tolak data tunggu yang rusak. |
| DL-03 | 10/16 | 16/16 | ID saja tidak mendeteksi perubahan fakta. Bandingkan transaksi lengkap termasuk link. Cocokkan fakta C1 yang tersedia sebelum menerima acuan. |
| DL-04 | 4/12 | 12/12 | Akumulasi finalitas seluruh halaman persiapan dan verifikasi mengganti penimpaan oleh halaman terakhir. |
| DL-05 | 6/12 | 12/12 | Waktu debit bukan bukti pemanggilan. Pisahkan waktu debit, otorisasi dan panggilan. Uji jarak −1, 0, 500, 999, 1.000 dan 1.001 ms dari debit untuk panggilan pada +1.000 ms. |
| Total | 50/90 | 90/90 | Empat puluh kontrol yang sudah lulus tetap lulus. |

## Pemeriksaan tambahan

Uji batas pertama pada M7 menghasilkan 9 lulus dan 2 gagal. Kode dapat membentuk ulang ready yang hilang antara debit dan EXPOSED. M8 menolak inkonsistensi sejak debit hingga penyegelan. Kasus kedua memakai asumsi tes yang salah. Setelah ACK tersimpan dan pemilik sudah dilepas, hilangnya konfirmasi tulis tidak membuat pilot PAUSED. Tes tambahan tersebut kini memeriksa ACTIVE, ACK dan SEALED, lalu restart, waktu tunggu dan tidak adanya POST ulang. Tidak mengubah 49 tes lama maupun 90 kasus M6.

Sebelas kasus batas mencakup satu ms sebelum, tepat saat dan satu ms sesudah batas, kehilangan konfirmasi EXPOSED, CONSUMED dan SEALED, kerusakan sesudah resume, isi C1 lengkap, kontrol yang tidak mencakup timeout dan ketiadaan bukti waktu maupun link. Bila batas kedatangan tercapai di pemeriksaan terakhir, catat LIMIT dan tanggal blokir agar resume hari yang sama tidak meloloskan pekerjaan.

## Operasi D1 lokal

Jalankan `node D07/measure.mjs` pada M6 dan M8. Alat ukur menghitung first dan run pada binding D1 lokal untuk 196 slot, restart mesin setiap slot tanpa pesaing. Abaikan inisialisasi, T0, kueri pengukur dan laporan. Ukuran ialah panjang byte JSON baris state setelah H7, bukan halaman fisik database.

| Halaman per sapuan | Akses sintetis | Puncak SQL per tick lama → baru | SQL 7 hari lama → baru | Byte akhir lama → baru |
|---|---:|---:|---:|---:|
| 1 | 42 | 51 → 57 | 735 → 777 | 17.807 → 18.696 |
| 2 | 56 | 67 → 75 | 847 → 903 | 22.427 → 23.316 |

Tambahan satu baca primer per akses dan 889 byte state akhir pada kedua skenario. Batas aplikasi tetap 12 GET dan satu POST per tanggal, 84 GET dan tujuh POST per pilot. Puncak dua halaman 75 dari acuan historis 1.000 kueri D1 per invokasi. Ini melampaui proyeksi aplikasi 42 di desain R4. Jangan mengandalkan proyeksi lama untuk persetujuan kuota. Persaingan, retry baca, penulisan ulang JSON, indeks dan beban akun bersama dapat menaikkan biaya. Belum ada pengukuran CPU produksi, baris tertagih, keamanan v2 saat beban puncak atau jaminan Rp0.

Kendali, layanan, jam dan izin adalah fakta sintetis. Perubahan setelah pembacaan primer atau snapshot terakhir tetap dapat melintas. Untuk C1 minimal, link historis yang belum diarsipkan tidak dapat dibuktikan mundur. Finalitas global, izin akun, trafik fisik dan status C1 aktual belum terverifikasi. Lihat [kontrak kandidat](../D07/README.md). OFF tetap berlaku. D06 BLOCK untuk aktivasi tambahan.

## Verifikasi M8 dari remote

[Kandidat e625d0edac019645fa522e74a5cd6dffffb765ac](https://github.com/zuk82/PKI/tree/e625d0edac019645fa522e74a5cd6dffffb765ac/D07) memiliki tree D07 `57a0b5f203dee6196f9106790ac7660d50203901`. SHA-256 manifest `60436c5d8e75d1c5ec1af4fdd44645b0a0d6c7657f40348f9a32e91b38df7656`. Manifest 16/16 cocok. SHA-256 tes RED/GREEN `45bc164a9940f89bd47c86e36c90f095ac1ef96f734da70b03653abe171a89b5`. Git diff terhadap M6 kosong untuk tes RED/GREEN dan alat ukur. Empat berkas tes awal, D05 serta tests/ identik dengan 4299ee1.

| Putaran lokal | D07 lulus/gagal | Baseline lulus/gagal | D05 |
|---|---|---|---|
| 1 | 150/0 | 140/0 | 17/17, verify lulus |
| 2 | 150/0 | 140/0 | 17/17, verify lulus |
| 3 | 150/0 | 140/0 | 17/17, verify lulus |
| Fetch SHA M8 dan worktree baru, bersih sebelum dan sesudah | 150/0 | 140/0 | 17/17, verify lulus |

Tidak ada tes dilewati atau dibatalkan. Jalankan perintah [reproduksi](../D07/README.md) dari akar checkout dengan Node 24 dan Miniflare 5.20261217.1. D07 mencakup 49 tes lama, 90 regresi identik dan 11 batas. Simulasi dengan restart setiap slot mencatat 196 kesempatan, 35 GET, 7 POST, 7 MATCH unik dan 14 poin sintetis. Jalur konkurensi emulator memiliki 29 kedatangan H1 termasuk duplikat. H8 tanpa akses baru. STOP, pemulihan, kehilangan balasan, penghalang pengulangan dan koreksi kredit diuji lokal. Tidak ada penilaian penerimaan oleh eksekutor.
