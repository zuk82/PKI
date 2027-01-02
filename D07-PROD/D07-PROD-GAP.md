# D07 · Kesiapan dari simulasi ke operasi

**D07-FIX-005-4C91.** Bagian FIX-005 dan [laporan](../ops/D07-PROD-FIX-005.md) memuat kontrak yang berlaku. Bagian PD8, FIX-003 dan FIX-004 adalah riwayat. MODE=OFF, D06 dan G1/G6 BLOCK, C1 NOT_VERIFIED.

WO-PKI-D07-PROD-DESIGN-002 · D07-PROD-REV-2B73 · 2 Januari 2027 UTC

**Keputusan teknis sementara — pertahankan mesin M11.** Implementasi aktif belum ada. Menyalakan variabel lingkungan tidak mengubah Worker ini menjadi pelaksana. D07 MODE=OFF, D06 BLOCK untuk aktivasi tambahan. Kondisi layanan, C1 dan biaya aktual NOT_VERIFIED.

## Objek yang ditinjau

| Acuan GitHub terverifikasi | Peran dan batas |
|---|---|
| [PKI-INFRA-001](https://github.com/zuk82/PKI/tree/3d9dc04f311ed2852c5e5f1cc5ab157d81aa8271) | AGENTS, README, ops/NEXT_ACTION, ACTIVE_WO, ENVIRONMENT dan targets. Registry tidak mencakup D07. |
| [D05](https://github.com/zuk82/PKI/tree/f9391b31015182febc43cc9a1be33537fa4014c9/D05) | Subtree identik di M12. Paket OFF, skema, Worker, simulasi, runbook, STOP, monitor, kuota dan verifikasi. Bukan inventaris runtime D06. |
| [M11](https://github.com/zuk82/PKI/tree/4276455fed2cd7559d8530887a1f27b4ae8255de/D07) → [M12](https://github.com/zuk82/PKI/blob/40cd28d5daeff8e03a72b51f41d99841757f4d5b/ops/D07-DL06-RESULTS.md) | Induk langsung M12 ialah M11. Empat perbedaan ops, tree D07 sama `7c1dc0156e3f426b2e76a774506bcb6866820911`. Branch desain berinduk M12 agar tidak mengganti manifest akar maupun D07. |
| [about](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/about.md) · [blueprint](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/blueprint.md) · [D06](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/records/D06.md) | Keputusan terbaru setelah M12 menggantikan REVISE D07 sebelumnya. R1 dan arah RC3 terpisah. H0 manual dilaporkan, C1 dijadwalkan 3 Januari 2027 04.10 UTC. Instalasi, diagnostik dan C2 sebelum jadwal tidak menetapkan hasil. |
| [7A31](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/records/D07-AUD-7A31.md) → [8B42](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/records/D07-REAUDIT-8B42.md) → [6C21](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/records/D07-REAUDIT-6C21.md) | Dev Lead menutup DL-01–06 **offline**. Hasil terdokumentasi LOCAL_ONLY 204 D07, 140 baseline, D05, SQLite dan Miniflare. Mesin dijalankan dari Node, workerd diuji OFF. Tidak menjalankan ulang suite dalam mandat desain. |

## Inventaris keputusan per komponen

Lokasi relatif [D07](../D07/README.md) kecuali disebutkan lain. Setiap baris menunjukkan batas yang harus dipertahankan eksekutor.

| Kelas | Bagian | Pekerjaan atau bukti penerimaan |
|---|---|---|
| Pakai ulang | core.mjs · claim, fence, close, fits | Tetap satu efek, kunci hari dan periode, kenaikan epoch, veto lengket dan ambang 80%. Tambah dimensi biaya secara eksplisit. |
| Pakai ulang | core.mjs · ledger dan schema.sql | Singleton, primer, revisi CAS, admit atomik dan pengakuan tepat satu perubahan. Larang inisialisasi kosong oleh tick. |
| Pakai ulang | baseline.mjs · parse, delta, verifyAnchor, anchorMatches | Pertahankan validasi sebelum potong, pin dan kredit. Tambah validasi byte asli sebelum normalisasi. |
| Pakai ulang | pilot.mjs · settle, hold, guard, claim, sweep | Pertahankan pemilihan R dahulu, debit sebelum paparan, cadangan, batas waktu, penguncian pada ketidakpastian. Pisahkan adaptor I/O dari aturan keputusan. |
| Pakai ulang | evidence.mjs · importC1, dispute, report | Idempotensi, konflik, koreksi tanpa melepas ID, denominator tujuh dan bantuan. Kuatkan asal bukti dan ambang pengakuan. |
| Sesuaikan | start, tick, stop, resume, retire, finalize | Pertahankan mode SYNTHETIC untuk tes. Buat jalur terpisah untuk mandat nyata. Ganti semua boolean rencana, health, proof, cleared, noHiddenVeto dan witness dengan pemeriksaan bukti bernomor, asal dan waktu. Finalisasi administratif terpisah. |
| Sesuaikan | ledger.change dan capacity | 16 putaran konflik per mutasi bukan batas per invokasi. Tambah penghitung global, pemeriksaan skema, batas ukuran, penjaga rollback dan meter. Konstanta biaya lama tidak meliputi kendali baru. |
| Sesuaikan | baseline.validate dan credit | Kontrak subject/version/bound/period/link/more/final, +2 dan jam milidetik adalah sintetis. Jangan mengisi nilai dari rencana ketika sumber tidak membuktikannya. Pisahkan atribusi terbatas dari poin terverifikasi. |
| Sesuaikan | [D05 Worker](../D05/daily/worker.mjs) dan [runbook](../D05/Runbook.md) | Ambil gagasan timeout, redirect manual, parser tanggal HTTP, penanda tertahan, prosedur arsip. Jangan salin PUBLIC, fallback respons, model MATCH hanya dari saldo, jadwal D05, fingerprint ke laporan atau perintah aktivasi lama. |
| Belum tersedia | worker.mjs, wrangler.off.jsonc | Saat ini 404 dan scheduled OFF. Perlu pintu Cron, kanal kendali terautentikasi, pengikatan objek keselamatan, D1 khusus, pemisahan build dan verifikasi rilis. |
| Belum tersedia | fixture.mjs · control, health, retired, events, clock, respond, hook | Objek memori bertahan karena fixture, tidak menjamin kelangsungan runtime. Ganti dengan jurnal terpisah dari D1, gerbang pengirim, waktu berpagar dan transport terbatas. Hook hanya untuk injeksi uji. |
| Belum tersedia | pengawasan, penyimpanan dan pemulihan | Bukti konsumsi izin, penerimaan STOP, jejak bantuan, integritas revisi, arsip privat, perbandingan meter, pemutus operator dan proses pensiun permanen. |
| Perlu bukti | D06 dan akun | Identitas yang mengikat kunci, eksklusivitas, kejadian terakhir, saldo, transaksi lengkap, veto, versi, OFF, Cron kosong, penulis selesai. |
| Perlu bukti | Digital Baseline | Hak akun dan otomasi, tarif, batas, reset, format, urutan lintas halaman, finalitas, waktu, korelasi, pencabutan. Lihat register P pada arsitektur. |
| Perlu bukti | Workers, D1, kendali | Runtime sebenarnya, perilaku kirim ulang infrastruktur, CPU terburuk, jam, kapasitas bersama v2, independensi penghentian dan bukti setelah restore. measure.mjs hanya menghitung SQL logis serta ukuran akhir. |

## Invarian penerimaan ulang

| Temuan | Kegagalan yang harus tetap mustahil pada bukti yang sudah terlihat | Regresi M11 |
|---|---|---|
| DL-01 | Transport setelah kontrol berubah, kedaluwarsa, kedatangan mencapai batas, atau pemilik gugur. Baca primer sesudah konsumsi, satu snapshot akhir, langsung panggil. | fix, bounds, pilot |
| DL-02 | Verifikasi terlalu dini setelah respons atau ACK penyimpanan hilang. Tenggat persisten sejak debit dan paparan, maksimum saat segel dan resume. | fix, bounds |
| DL-03 | Acuan berubah tetapi ID sama. Bandingkan delapan fakta termasuk link null. C1 minimal tidak boleh membuat fakta yang tidak diketahui. | fix, bounds |
| DL-04 | Halaman akhir menutupi halaman nonfinal. Semua halaman yang dipakai harus final. | fix |
| DL-05 | Debit dianggap waktu kirim. Tanpa sent wajib tautan langsung dengan batas bawah authorized. Pisahkan observasi dari atribusi. | fix, bounds |
| DL-06 | Urutan salah di ekor atau lintas halaman lolos. Cek seluruh gabungan, waktu turun ketat, ID unik sebelum potong atau pin. | history, 54 kasus |

Tambahkan contracts, emulator dan recovery untuk keluaran OFF, kontrol negatif, kegagalan tulis, konkurensi dan H8. Lulus simulasi lama wajib dipertahankan. Uji produksi memerlukan pembanding independen pada batas jaringan dan penyimpanan.

## Revisi setelah PD5

| Temuan | Revisi dan bukti | Belum tersedia |
|---|---|---|
| PD-DL-01 | [Gerbang G6](D07-PROD-ARCHITECTURE.md) dan [reproduksi](offline/repro.mjs) membedakan 7/7 dari sekadar mulai aman. [Model](offline/calendar.mjs) menolak profil gagal. | Implementasi penjaga, data C1, jeda resmi, batas jam dan profil aktual |
| PD-DL-02 | [Empat unit darurat terpisah](D07-PROD-SAFETY.md) dan [hitung ulang](offline/budget.py) setelah 16 kontrol biasa | Pengukuran biaya, prioritas aktual dan ketahanan kanal saat kuota bersama menipis |
| P1–P8 | Register arsitektur memasukkan lima endpoint dari laporan Dev Lead, bukti sekunder karena CONNECT 403 | Kontrak respons, ikatan identitas, reset, finalitas, laju, biaya, izin dan pencabutan efektif tetap NOT_VERIFIED |

Perubahan terbatas pada desain dan simulasi. Tidak mengubah Core M11, DL-01–06 atau status penerimaan. Lihat [bukti dan batas simulasi](D07-PROD-TEST-MATRIX.md).

## D07-PROD-FIX-3A92 · Batas integrasi setelah koreksi

[Kontrak offline](../D07/README.md) mencakup gerbang kalender, kapasitas, STOP Ed25519, pengikat jurnal dan logika reward. Uji kelas DO SQLite di workerd memakai kunci sintetis, waktu uji, restart runtime dan penyimpanan lokal. Uji lain memakai SQLite Node sebagai penjaga dan binding D1 Miniflare sebagai ledger. Komposisi ini belum membuktikan rilis dua Worker, urutan antar-RPC saat cold start, anggaran CPU atau keutuhan di cloud.

Belum ada kontrol Termux, verifikasi resi dari kanal nyata, pemantauan gap platform, penegakan batas trafik dan kueri setiap invokasi di cloud, kepastian kuota, penyegelan arsip independen, pengukuran jam, pengendalian timeout stream, bukti migrasi atau bukti P1–P8 yang memadai. Sumber input kapasitas dan izin di fixture bersifat sintetis. Benarkan pemetaan bukti sebelum memakai hasil gerbang. Jalur pemulihan sengaja tidak membuka kembali gap jurnal. Lihat [matriks](D07-PROD-TEST-MATRIX.md) untuk variasi yang tersisa.

## FIX-004 · Hasil rekonsiliasi

RA01–08 memiliki reproduksi dan koreksi lokal. [Matriks](D07-PROD-TEST-MATRIX.md) memisahkan hasil tiap kasus dari kebutuhan integrasi. Model jam sintetis belum membuktikan batas waktu CPU, latensi penerimaan stream atau kesegaran jam penyedia. Pengikatan digest mengasumsikan host tepercaya, penulis tunggal dan penyimpanan yang tidak mundur bersama. G1 dan G6 tetap BLOCK. Sebelum keputusan operasional perlu bukti izin, identitas, periode, finalitas, pencabutan, kontinuitas, kapasitas akun termasuk v2, kuota dan biaya riil. Worker tetap OFF. Tidak ada layanan atau pengawasan harian baru.

## FIX-005 · Bukti yang masih dibutuhkan

Format numerik dan batas pencatatan transaksi adalah syarat profil sintetis. Validasi kesesuaian wire format asli, dukungan runtime, waktu penyedia, finalitas dan semantik ekor lengkap sebelum G1. Jika riwayat dapat dipangkas tanpa penanda, ketiadaan baris tidak membuktikan pembatalan. Penjelasan perubahan saldo, izin pembacaan arsip dan asal bukti C1 memerlukan sumber resmi. CPU, penyimpanan terburuk dengan sengketa dan beban akun bersama tetap memerlukan pembuktian G6. Tidak ada migrasi otomatis snapshot lama atau aktivasi.
