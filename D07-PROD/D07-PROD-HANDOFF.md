# D07 · Serah terima untuk auditor dan eksekutor

**D07-FIX-005-4C91.** Bagian FIX-005 dan [laporan](../ops/D07-PROD-FIX-005.md) memuat kontrak yang berlaku. Bagian PD8, FIX-003 dan FIX-004 adalah riwayat. MODE=OFF, D06 dan G1/G6 BLOCK, C1 NOT_VERIFIED.

WO-PKI-D07-PROD-DESIGN-002 · D07-PROD-REV-2B73 · 2 Januari 2027 UTC

**Hanya rancangan.** D07 MODE=OFF. D06 BLOCK untuk aktivasi tambahan. C1 dan runtime NOT_VERIFIED. Jangan memakai dokumen ini sebagai persetujuan tindakan akun. Tujuan berikutnya adalah audit desain independen.

## Urutan dan dependensi

| Gerbang | Penanggung jawab yang diusulkan | Keluaran wajib dan kondisi berhenti |
|---|---|---|
| G0 · desain | Auditor baru, Dev Lead, Owner | Bekukan SHA paket dan kriteria, periksa [gap](D07-PROD-GAP.md), desain, angka dan batas jaminan. Putuskan penerimaan kandidat offline M11 secara terpisah. Tanpa mandat lanjutan, berhenti di dokumen. |
| G1 · kelayakan | Owner dan Dev Lead | Verifikasi status D06 dan C1 secara baca-saja dengan wewenang tersendiri. Dapatkan bukti P1–P8 [adaptor](D07-PROD-ARCHITECTURE.md), termasuk identitas, finalitas, hak, tarif dan pencabutan. Uji hitungan kapasitas dengan data akun tersanitasi. Bila profil tak mungkin dibuktikan, hentikan jalur produksi. |
| G2 · implementasi terisolasi | Eksekutor setelah WO baru | Worktree baru dari SHA implementasi yang disepakati, pertahankan semua tes M11. Bekukan fixture kontrak anonim, buat uji negatif dahulu, pisahkan port I/O dan meter, lalu penjaga, D1 dan adaptor. OFF tetap statis. Tidak memakai kredensial nyata. |
| G3 · integrasi sintetis | Eksekutor dan auditor terpisah | Latih dua Worker dan objek, migrasi, kegagalan, aplikasi kendali Termux dan rollback terhadap sink tertutup. Ulang [matriks L/I](D07-PROD-TEST-MATRIX.md). Audit rilis, jalur jaringan, dependensi, redaksi dan kelangsungan bukti. |
| G4 · persiapan terkunci | Operator setelah mandat cloud terpisah | Periksa akun Free dan v2. Uji beban dengan data sintetis pada runtime yang diizinkan, pastikan pagu [biaya](D07-PROD-BUDGET.md), aturan retry, jam, STOP dan kanal alternatif. Tidak ada akses penyedia atau jadwal aktif dari persiapan pasif. |
| G5 · peralihan | Owner dan operator dengan izin spesifik | Selesaikan prosedur D06 di bawah, pastikan eksklusif, arsip, impor dan bukti baca berizin. Tinjau kembali seluruh konfigurasi setelah binding secret. Kesiapan tidak boleh otomatis mengaktifkan. |
| G6 · keputusan pilot | Dev Lead dan Owner | Rekomendasi teknis pada SHA final dan persetujuan Owner terpisah atas akun, tindakan, rilis, first/end, anggaran, risiko dan STOP. Wajib lulus gerbang kalender dan cadangan STOP sebelum pemasangan dan ulangi pada START dengan input yang sama serta bukti segar. Jika disetujui kelak, siapkan satu Cron saat masih terkunci, verifikasi ekspresi/propagasi dan rencana, kemudian mandat satu kali sebelum first. Bila terlambat, batal dan bersihkan. |
| G7 · tutup | Owner dan auditor | Rekonsiliasi H1–H7, berakhir otomatis, verifikasi H8, bersihkan, pensiunkan run, arsip dan periksa biaya akhir. Tidak ada perpanjangan otomatis. |

G1 dapat menemukan hal yang hanya bisa diuji di G4/G5. Daftarkan ketergantungan itu dengan pemilik, sumber dan tanggal berlaku. Pekerjaan sintetis yang diotorisasi dapat dilakukan dengan fixture berlabel. Jangan mengganti bukti wajib dengan hasil fixture.

## Peralihan eksklusif D06 → D07

### 1. Bedakan catatan dan keadaan nyata

[Rekonsiliasi Dev Lead](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/records/D06.md) mencatat H0 manual, instalasi C1 dengan MODE=CHECKIN dan jadwal 3 Januari 2027 pukul 04.10 UTC. Pemeriksaan awal C2 memberi REVIEW sebelum jadwal. C3 tersimpan saja. Tidak ada bukti kini bahwa C1 berjalan, jadwal dibersihkan atau Worker OFF.

Kelak, hanya oleh Owner berwenang setelah memeriksa asal dan sifat baca-saja skrip lama, rujukan historis ialah `python -I ~/muse-c1.py STATUS` dan sejak 3 Januari 2027 pukul 04.20 UTC `python -I ~/muse-c2.py`. Jam tersebut hanya awal pemeriksaan. Tidak ada perintah ini yang dijalankan pada tahap desain. Jangan mengulang pemasangan, registrasi, diagnostik aktif atau POST. Bila file atau perilakunya tidak dapat divalidasi, gunakan bukti baca-saja resmi yang setara.

Catat secara privat waktu UTC pengambilan, cakupan dan asal. Inventaris seluruh rilis, route, trigger, pemilik, pekerjaan in-flight dan penulis lain. Ambil hanya proyeksi aman pilot.enabled, resume_ms, first_day, status daily, prior, award, latest, claimed_ms serta jenis dan waktu operation jika skema aktual cocok. Jangan membaca credential atau token pemilik. Cocokkan ke metode aktual, transaksi, saldo dan indikator kesalahan. Skema [D05](../D05/daily/schema.sql) tidak menjamin skema D06 terpasang.

### 2. Putuskan hasil C1 dan keadaan infrastruktur secara terpisah

| Keadaan | Bukti dan keputusan |
|---|---|
| C1 berhasil | ACK, jejak metode, subjek, transaksi final daily_login tunggal sesuai periode, saldo dan waktu cocok. Simpan MATCH, saldo pasca-C1, anchorFact lengkap dan waktu terakhir. Tidak menambah poin pilot baru. |
| Terbukti tidak pernah terkirim | Wajib cakupan lengkap tanpa paparan atau kirim serta bukti penyedia yang konsisten, tanpa penulis terlambat. NOT_SENT mempertahankan acuan H0 atau acuan final terakhir, interval, veto dan tanggal terpakai konservatif. D1 kosong saja tidak cukup. |
| Ditolak definitif | REJECTED hanya dengan respons final resmi tanpa efek, tanpa transaksi tertunda dan saldo cocok. Pertahankan waktu upaya, larangan, reset dan acuan sebelumnya. Penolakan otorisasi masih memblokir sampai hak disahkan kembali. |
| Respons ambigu, PENDING, ACK saja, timeout atau konflik | REVIEW. Bekukan bukti, pertahankan X/E ekuivalen, tanpa impor pembuka atau POST ulang. Rekonsiliasi melalui sumber resmi yang diizinkan. Jika tidak final, tetap BLOCK. |
| Penyedia sukses, catatan lokal gagal | Jangan memperbaiki tabel lama secara spekulatif. Arsipkan inkonsistensi. Hanya bila jejak metode dan bukti transaksi langsung, eksklusif dan final memulihkan seluruh fakta, penelaah dapat menetapkan MATCH dengan provenance pemulihan. Jika tidak, REVIEW. |
| Cron D06 masih aktif | Blokir walau mode tampak OFF. Dalam mandat peralihan kelak, hentikan izin lama, bersihkan seluruh ekspresi, verifikasi sesudah propagasi dan periksa eksekusi tertunda. |
| Worker D06 masih MODE=CHECKIN | Blokir walau Cron kosong. Verifikasi interlock nonaktif, semua versi OFF, tanpa rute atau penulis alternatif dan tanpa akses runtime lama. |
| Tidak dapat diverifikasi | Tidak ada persetujuan implisit. Bekukan D07, jangan menyimpulkan hasil atau memindahkan akun. |

### 3. Alih kendali dua tahap

- **Lepaskan D06** hanya atas mandat. Pastikan target khusus MUSE. Hentikan izin lama dengan prosedur yang tervalidasi untuk versi terpasang, pastikan OFF, kosongkan Cron secara eksplisit, hilangkan akses lama, verifikasi seluruh versi dan drain. Tunggu propagasi hingga 15 menit lalu periksa ulang. Waktu tunggu sendiri tidak membuktikan drain. Segarkan histori, saldo, status operasi dan bukti metode setelah pemutusan. Larang check-in manual, Action lain dan perubahan saldo selama transisi dan pilot.
- **Ikat D07** setelah batas serah terima terdokumentasi. Gunakan akun yang sama. Gunakan kembali pengalaman D06, kanal Owner yang lolos audit, identitas, saldo, acuan dan kredensial bila aman. Hindari pemakaian Worker, D1 dan Cron lama. Skema dan modus berbeda, daur ulang dapat mengaktifkan penulis lama atau menghapus jejak. Jika kuota basis baru tidak cukup, jangan menimpa sumber. Tunda.
- Susun paket privat terversi dengan digest, reviewer, waktu dan masa berlaku, bukti off, crons=0, drained, exclusive, final, outcome, alias subjek, saldo, anchor, delapan bidang anchorFact, riwayat yang diperlukan, seluruh ID/periode terpakai, upaya terakhir, wait, batas koreksi dan identitas versi. Tanda tangan memvalidasi asal. Bukti isi harus cocok dengan sumber yang diperiksa.
- Impor ke ledger baru ketika OFF, sebelum start. `importC1` M11 menyimpan subset. Lengkapi melalui lapisan migrasi tervalidasi untuk union ID, hari, periode, larangan, jejak dan maksimum interval sebelum aktivasi. Jangan menurunkan last agar lolos pemeriksaan. Jika batas konservatif melintasi periode MATCH sehingga tidak dapat direpresentasikan, simpan waktu transaksi yang terbukti dan batas tunggu terpisah melalui perubahan kontrak yang diaudit atau BLOCK. Hindari impor minimal bila bukti lengkap disyaratkan.
- Coba ulang impor identik harus SAME. Perbedaan isi atau digest menimbulkan CONFLICT. Verifikasi baca balik primer dan jurnal. Tanggal pertama sesudah putus harus memenuhi seluruh batas termasuk H0, C1, upaya gagal, reset dan 24 jam 5 menit. Bila belum aman pilih first mendatang sebelum menandatangani. Jangan geser run yang telah ditetapkan.

## Kontrak Termux untuk Galaxy S9

**Nama perintah di bawah adalah spesifikasi antarmuka mendatang.** Tidak ada installer atau CLI aktif. Untuk rotasi, konfirmasi persyaratan tanda tangan DID lewat kanal resmi Owner. Jangan memasukkan material penandatanganan DID ke runtime atau memanggil rotate-key pada pilot. Rancang satu klien Python ringan dengan dependensi verifikasi yang dipatok, tanpa Node, build lokal, daemon, jaringan harian atau penyimpanan shared Android. Profil privat mengunci tujuan, alias dan versi rilis. Tampilan satu layar, waktu UTC, ringkasan tanpa data akun, ekspor privat opsional. Perintah tidak menerima kredensial sebagai argumen. Hindari clipboard untuk material sensitif dan tracing shell.

| Perintah usulan yang kelak dapat disalin | Kontrak dan langkah Owner |
|---|---|
| `muse status` | Tampilkan run tersamarkan, rilis, waktu pengamatan, MODE, hak efektif, H ke-, end, STOP, X/E, tugas terakhir dan status Cron beserta sumbernya. Bedakan data lama dan live. Jangan menghubungi Digital Baseline. |
| `muse ready` | Baca bukti C1, eksklusivitas, P1–P8, anggaran, pemutus, kalender, arsip dan hash. Tampilkan hasil ideal, profil toleransi, hari pertama gagal, penyebab, sisa slot dan empat unit darurat. Daftar setiap BLOCK/NOT_VERIFIED dan kedaluwarsa. Tidak menulis izin. |
| `muse activate` | Hanya setelah G6. Tampilkan ulang versi, rentang, biaya dan digest rencana. Owner harus mengetik konfirmasi spesifik dan menandatangani tantangan baru. Baca ulang mandat. Jika ACK hilang gunakan status, jangan mengulang aktivasi otomatis. |
| `muse rewards` | Tujuh baris, asal bukti, atribusi, observasi, poin, bantuan, koreksi dan denominator. Dari ledger dan jurnal, tanpa GET provider. |
| `muse usage` | Minta proyeksi meter lokal dan ringkasan resmi berizin baca bila ada. Tampilkan interval, sisa 80%, v2, CPU maksimum, cakupan, stok bukti dan tagihan tertunda. Bila sumber tidak ada hasil NOT_VERIFIED. |
| `muse stop` | Prioritas satu perintah. Tanpa pemeriksaan kesiapan, konfirmasi kedua atau dependensi D1. Tampilkan REQUESTED lalu resi CUT_CONFIRMED, urutan dan in-flight. Jika tak pasti ulangi STOP sekali dengan ID sama, cek status darurat, lalu baca ulang jurnal melalui pemulihan. Bila masih UNKNOWN gunakan pemutusan alternatif tanpa menunggu reset. |
| `muse recover` | Diagnosis baca-saja, tampilkan konflik dan bukti yang diperlukan. Tidak menghapus lease, melakukan restore atau mengirim. |
| `muse resume-review` | Hanya setelah izin baru untuk PAUSED, tinjau bukti dan tantangan terikat epoch. X perlu rekonsiliasi, E membatasi ke R. STOP terminal. Tandai bantuan. |
| `muse cron-status` | Pemeriksaan baca-saja target dan seluruh ekspresi melalui kanal admin terpisah. Tidak mempercayai berkas lokal sebagai keadaan runtime. |
| `muse cron-clear` | Setelah mandat penutupan, periksa target dan keadaan cut/offline. Tampilkan daftar sebelumnya. Terapkan daftar kosong hanya pada pintu MUSE, periksa kembali setelah propagasi. Tanpa hak sempit, gunakan pengelola resmi Owner terpisah dan impor bukti. |
| `muse close` | Setelah end atau STOP sah, periksa drain, OFF, jadwal kosong, akses dicabut, arsip dan perbedaan H7/H8. Finalisasi administratif eksplisit dan pensiunkan run. Jika bukti kurang kembalikan PENDING_CLOSURE tanpa akses provider. |

Kontrak keluaran mencantumkan status, alasan, waktu sumber, umur data, aksi aman berikut dan ID resi nonrahasia. Kode keluar usulan 0 untuk hasil terkonfirmasi sesuai operasi, 2 untuk ditolak, 3 untuk belum terbukti, 4 untuk komunikasi gagal. Pisahkan kontrol Owner dari akses administratif Cloudflare dan pemulihan penyedia. Bila Android hilang, gunakan kanal pemulihan resmi terpisah yang sudah dilatih, cabut otoritas perangkat dan jangan aktifkan ulang dari cadangan lama.

## Rollback dan penutupan

- **Sebelum aktif**. Buang pengikatan calon melalui perubahan terotorisasi, pertahankan snapshot dan jejak gagal. Perubahan dokumen dibalik melalui commit baru pada branch kerja. Jangan mengubah acuan beku.
- **Sesudah kemungkinan pengiriman**. Ikuti [STOP](D07-PROD-SAFETY.md), pastikan pemutus dan drain, karantina efek tak pasti, pertahankan seluruh bukti. Rollback hanya ke rilis OFF tanpa kemampuan kirim. Tidak membuka D06/D05 sebagai fallback, tidak memulihkan izin dari versi lama dan tidak membatalkan transaksi lewat POST lain.
- **H7/H8**. Sesudah jendela terakhir ambil ringkasan semampunya. Kedaluwarsa tidak bergantung pada HP. Pastikan OFF, akses penyedia tidak dipakai lagi dan binding dicabut, periksa Cron kosong. Bandingkan setelah 11.00 UTC H8 serta setelah keterlambatan metrik yang berlaku. Pisahkan perubahan administratif dari scheduled. Bila Cron masih ada, catat insiden dan biaya hingga bersih. Jangan memakai GET penyedia pascapilot untuk menambal bukti.
- **Paket penutupan**. Arsip privat dua salinan, manifest, hasil per tanggal, versi, penggunaan aktual, anomali, veto, bantuan, pemutusan dan tagihan. Publikasikan hanya ringkasan aman bila diizinkan. Jika catatan provider terlambat, minta keputusan rekonsiliasi baca-saja terpisah. Jangan memperpanjang pilot.

## Keputusan yang masih diperlukan

1. Owner menilai M11 offline dan hasil audit desain. Putuskan apakah independensi terhadap D1 dengan risiko akun bersama dapat diterima. Bila dibutuhkan pemutus di luar Cloudflare atau pencabutan kunci otomatis sisi penyedia, minta bukti fasilitas tersebut dahulu.
2. Putuskan standar pengakuan untuk atribusi consistent dan direct. Jangan menurunkan gerbang keselamatan. Pastikan penyedia mengizinkan penggunaan akun yang sama dan skema pemulihan kredensial.
3. Beri mandat terpisah untuk implementasi, pemeriksaan operasional, peralihan D06 dan persiapan cloud sesuai tahap. Pilih akun Free dengan kapasitas yang dibuktikan, masa simpan dan jalur darurat. Tidak ada belanja tersirat.
4. Hanya setelah semua gerbang terbukti, putuskan apakah pilot dijalankan, tanggal UTC, rilis, kuota dan pihak yang berhak menghentikan. Ketiadaan keputusan mempertahankan OFF.

## Verifikasi paket desain

Pada checkout bersih SHA kandidat yang tercantum di [ops/NEXT_ACTION](../ops/NEXT_ACTION.md) pada checkpoint akhir, jalankan hanya pemeriksaan dokumen berikut.

```sh
cd D07-PROD
sha256sum --check --strict SHA256SUMS.txt
```

Harus tepat sembilan entri lulus, enam Markdown dan tiga skrip offline. Jalankan juga prosedur audit di [matriks](D07-PROD-TEST-MATRIX.md). Manifest tidak mencakup dirinya sendiri dan ops. Bandingkan tree D07-PROD kandidat dengan checkpoint akhir. Selisih setelah kandidat hanya catatan ops. Untuk PKI-INFRA-001, catat SHA pemeriksaan, hasil, batas bukti, kegagalan pertama dan langkah lanjut. Tanpa dispatch Actions, run ID dan attempt tetap kosong atau tanda hubung.

## D07-PROD-FIX-3A92 · Tindakan selanjutnya

Mulai dari [NEXT_ACTION](../ops/NEXT_ACTION.md), [hasil](../ops/D07-PROD-FIX-003.md) dan [matriks](D07-PROD-TEST-MATRIX.md). Bekukan SHA dan bandingkan tujuh tes sumber M11 sebelum mengulang. Audit ulang FIX-01–07 dan temuan audit mandiri. Periksa khusus kegagalan persisten saat cut, jeda antarhalaman, ketidakpastian waktu, selisih 189 dan 188, penolakan di dua lapisan serta pemisahan laporan M11. Belum ada persetujuan G1/G6, deployment, aktivasi atau penggantian jalur operasi. Dev Lead dan Owner menentukan penerimaan dan mandat terpisah berikutnya.

## FIX-004 · Audit ulang

Baca [laporan RF](../ops/D07-PROD-FIX-004.md), [indeks](../ops/EVIDENCE_INDEX.tsv) dan [checkpoint](../ops/NEXT_ACTION.md). Bandingkan RED RF1 dengan RF6 dari checkout terpisah. Verifikasi manifest, reproduksi S13, P10 dan P13, dua pemanggil dengan satu Guardian, restart di tengah sync dan meter SQLite dengan jam maju. Uji pula keterlambatan penyimpanan setelah penerimaan halaman, pemulihan VOID tanpa refund dan laporan tanpa saksi. Catat setiap selisih pertama. Hasil OFF lokal tidak mengizinkan aktivasi atau merge. Keputusan akhir ada pada Dev Lead dan Owner.

## FIX-005 · Pemeriksaan independen berikutnya

Bekukan kandidat FI6 dan gunakan [laporan](../ops/D07-PROD-FIX-005.md). Ulangi RED di FI1, GREEN dan meter pada FI6 dari checkout terpisah. Prioritaskan P06, P12, waktu H6–H8, koreksi lintas hari, ketidaklengkapan histori, perbedaan saldo, arsip pasca-CUT dan proyeksi M11. Jangan memakai hasil emulator sebagai izin produksi.
