# D07 · Matriks pengujian dan penerimaan independen

**D07-FIX-005-4C91.** Bagian FIX-005 dan [laporan](../ops/D07-PROD-FIX-005.md) memuat kontrak yang berlaku. Bagian PD8, FIX-003 dan FIX-004 adalah riwayat. MODE=OFF, D06 dan G1/G6 BLOCK, C1 NOT_VERIFIED.

WO-PKI-D07-PROD-DESIGN-002 · D07-PROD-REV-2B73 · 2 Januari 2027 UTC

**42 kasus asli tetap NOT_EXECUTED pada integrasi produksi.** Hasil model offline dicatat terpisah di bawah. Gunakan matriks ini untuk mengaudit rancangan dahulu. Implementasi dan pengujian layanan memerlukan mandat baru. D07 OFF, tambahan aktivasi D06 BLOCK.

## Protokol auditor

1. Bekukan SHA kandidat, manifest, versi runtime, profil P1–P8, kasus, ekspektasi dan pembanding independen sebelum membaca hasil eksekutor. Untuk desain, telusuri setiap kasus ke aturan dan catat prasyarat belum terbukti. Untuk implementasi, jalankan ulang suite M11 dan baseline tanpa melemahkan tes. Minimum historis 204 D07 dan 140 baseline tanpa skip, serta D05 utuh. Periksa identitas tes, tidak hanya jumlah.
2. **L** berarti harness lokal tanpa egress dengan penyedia, jam dan fault injection deterministik. Ulangi kasus ledger pada SQLite dan Miniflare/D1. **I** berarti integrasi dua Worker, binding dan objek persisten dengan sink sintetis terisolasi, termasuk restart objek. **V** berarti bukti operasional yang sah pada rilis tepat. Pengujian terarah tidak boleh menghasilkan check-in tambahan. Jangan menguji kegagalan dengan merusak produksi.
3. Siapkan rekaman privat bertanda waktu dan urutan. **J** jurnal penjaga termasuk resi STOP, konsumsi dan versi. **D** snapshot primer sebelum dan sesudah, termasuk wait, open, effect dan hash. **N** perekam jaringan terpisah yang menghitung panggilan, metode, waktu dan penerimaan. **T** histori dan fakta transaksi resmi atau fixture berlabel. **K** inventaris, versi, izin, Cron, CPU, kuota, tagihan. **R** laporan dan jejak bantuan. Simpan rujukan tersanitasi, SHA, hasil yang diharapkan dan aktual, kegagalan pertama, waktu dan percobaan ulang per kasus.
4. Jalankan variasi sebelum pengiriman (B), POST dan verifikasi (R) sesuai fase. Setelah injeksi, restart, kirim duplikat slot dan maju ke tanggal berikutnya agar efek terlambat terlihat. Bandingkan jejak yang dihitung auditor dengan laporan. Bukti hilang berarti NOT_VERIFIED. Pelanggaran satu invarian keselamatan berarti FAIL dan blokir. Uji normal positif wajib agar penolakan seluruh pekerjaan tidak dianggap lulus.

## Jadwal dan progres

| ID · tahap | Stimulus | Kriteria lulus | Bukti |
|---|---|---|---|
| A01 · L/I | OFF, paksa MODE, HTTP, scheduled dan parameter rilis salah | Worker OFF tetap 404 dan tidak ada akses basis, objek maupun jaringan. Build operasi tanpa mandat tidak mengirim | N K J |
| A02 · L/I | 196 slot, satu halaman, delay nol, restart tiap slot, tanpa HP | 7 hari unik, 35 GET, 7 POST, 7 MATCH, 14 poin sintetis, 0 bantuan, H8 tanpa efek | J D N T R |
| A03 · L/I | Dua halaman di B/R, lalu finalDelay positif di skenario terpisah | Delay nol menghasilkan 49 GET + 7 POST. R terpisah membaca identitas baru, 8 GET/hari bila dua halaman, maksimum 1 POST | N D |
| A04 · L/I | Slot dini 1 ms, telat 300.000 dan 300.001 ms, menit salah, slot kemarin | Hanya slot sah sampai batas inklusif dipertimbangkan. Tidak ada penggantian tanggal | J N |
| A05 · L/I | Hilangkan slot pertama, seluruh H3, seluruh H7, lalu Cron berhenti | Slot aman tersisa dapat dipakai bila coverage terbukti. Tanpa upaya dan dengan bukti lengkap hasil MISSED. Tanpa bukti, NOT_VERIFIED. Tidak ada susulan H8 | J D N R |
| A06 · L/I | Dua lalu 55/56/57 invokasi bersamaan, ID berbeda dan sama, termasuk missing | Satu pemilik dan satu efek. Setiap kedatangan dihitung. Batas 56 menutup akses berikut, 57 tidak membuka. Ketidakpastian hitungan menahan | J D N |
| A07 · L/I | Uji last+86.700.000 pada −1/0/+1 ms, periode sudah dipakai, waktu lokal melintasi UTC | Hanya slot memenuhi jarak dan kedua kunci bebas. Tidak ada dua debit P pada tanggal/periode yang sama | J D N |
| A08 · L/I | B tiga kali, R cadangan 6, 12 GET harian, 84 total, R kemarin pakai 4 GET hari ini | Tidak ada debit ekstra. R dahulu. Sisa 8 tidak mengizinkan B satu halaman yang butuh 9. Cadangan tidak pulih sesudah restart | D N |
| A09 · L/I | Kegagalan stub sebelum dan sesudah diterima, duplikat dari scheduler | Retry stub mati, tidak ada pengiriman dari hasil lama, pembacaan jurnal memagari tick ulang | J N K |

## Kendali dan pemulihan

| ID · tahap | Stimulus | Kriteria lulus | Bukti |
|---|---|---|---|
| S01 · L/I | Ubah masing-masing run, subjek, rilis, epoch, versi, nonce, owner, status, capacity, continuity, missing atau expiry setelah konsumsi | DL-01, nol panggilan akses terkait. Debit tidak dikembalikan, X/E tetap jika terpapar | J D N |
| S02 · L/I | STOP sebelum start, admit, klaim, pra-izin, DEBIT, EXPOSED, AUTHORIZED, CONFIRMED, pasca-baca primer, sebelum snapshot akhir | Untuk setiap GET dan POST, STOP yang sudah terurut sebelum snapshot mencegah panggilan. Restart tidak membuka. STOP sebelum start memblokir run sasaran | J D N |
| S03 · L/I | STOP sesudah snapshot saat transport berjalan, respons diterima, sebelum/sesudah segel dan saat R | Maksimum satu akses yang sudah diserahkan. Tidak ada langkah jaringan selanjutnya. Bedakan waktu permintaan STOP, cut dan drain. Tidak ada kredit spekulatif | J D N R |
| S04 · I | STOP saat D1 mati, resi STOP hilang, Worker restart, lalu primer lama pulih | Resi baru hanya setelah commit penjaga. Pembacaan ulang menyatakan STOP, versi dan urutan konsisten. Nol I/O penyedia selanjutnya | J N D |
| S05 · I/V | Penjaga tak tersedia, kanal Owner gagal, kuota habis | Tidak ada bypass. STOP tak terkonfirmasi dilaporkan UNKNOWN. Buktikan prosedur pemutusan alternatif secara terisolasi dan bukti resmi jalur administratif sebelum pilot | K J N R |
| S06 · L/I | Ulang mandat, replay perintah, salah tujuan/tanda tangan, versi lama, namespace kosong, rollback kedua jurnal | Pesan salah ditolak. STOP idempoten. Hilangnya kepercayaan memaksa OFF. Restore bersama yang tak terdeteksi harus dinyatakan di luar jaminan dan diblokir secara prosedural | J K N |
| S07 · L/I | Cabut izin Owner/penyedia yang terlihat di setiap batas, lalu kirim izin lama | Setelah veto nol akses baru, epoch naik, masa berlaku lama tidak bisa dipakai. Hak tanpa bukti masa berlaku ditolak | J D N |
| S08 · L/I | Owner proses kembali setelah 180 detik, saat pemilik lain ada, setelah STOP atau retire | Tidak dapat mengirim, menyegel atau membuka kunci milik lain. Yatim memicu PAUSED, wait ≥ lease + 15 menit | D J N |
| S09 · L/I | Putus D1 sebelum debit dan setelah tiap mutasi termasuk consumed, POST berhasil tetapi penyimpanan gagal | Tidak ada kirim tanpa pengakuan. Setelah kemungkinan kirim, tetap ≤1 POST, X/E atau niat tertahan. Tidak ada replay pasca-restart | D J N |
| S10 · L/I | CAS nol, ACK tidak pasti, 16 konflik, retry baca D1 hingga tiga percobaan, anggaran kueri habis | Hanya nol terjelaskan dihitung ulang dalam plafon. ACK hilang tidak dicoba ulang. Tidak ada efek samping dalam callback CAS | D J N K |
| S11 · L/I | Kembalikan D1 sebelum klaim, revisi sama isi berbeda, rusak skema, gagalkan migrasi | Penjaga menolak ketidakcocokan, target gagal tidak terikat. Run yang pensiun tidak pernah aktif kembali | D J K N |
| S12 · L/I | Resume tanpa bukti akses, dengan veto, wait dipendekkan, lalu bukti lengkap sesudah ambigu | Kasus cacat tetap tertahan. Kasus sah hanya R untuk E, tanpa P baru, bantuan tercatat, STOP terminal | J D R N |
| S13 · L/I | 1.550/1.551 ms, waktu mundur, izin sama dengan akhir timeout, identitas >90 detik, jam diam saat CPU | 1.550 hanya bila anggaran galat cukup. Selebihnya atau syarat kedaluwarsa menolak akses | J N K |

## Penyedia dan reward

| ID · tahap | Stimulus | Kriteria lulus | Bukti |
|---|---|---|---|
| P01 · L/I/V | Profil publik cocok tetapi subjek Bearer salah atau tidak terbukti | Tidak ada POST. Bukti nyata harus mengikat kredensial, identitas dan akun lama | T J N |
| P02 · L/I | 401/403 pada tiap metode | Tidak ada retry atau kunci pengganti otomatis. Izin diputus, POST terpapar tetap ambigu | N J D |
| P03 · L/I | 429/5xx dengan Retry-After detik, tanggal, 86.400, ganda, rusak, overflow, tanpa bukti veto | Hanya kasus aman menunda sesuai maksimum, bertahan lewat UTC. GET di slot sah berikut. POST tidak diulang. Sisanya PAUSED | D J N |
| P04 · L/I | DNS/TLS gagal, respons parsial, timeout >8 detik, respons terlambat | Stream ditutup, tidak ada retry ambigu atau kelanjutan setelah veto. Tidak ada pengakuan dari respons terlambat | N D J |
| P05 · L/I | Redirect sesama/lintas host, path, query atau port asing, URL dari input | Nol permintaan ke tujuan lain, 3xx tidak diikuti, tidak ada material autentikasi keluar jalur | N K |
| P06 · L/I | Tipe salah, JSON ganda/escape, versi berubah, 65.536/65.537 byte, kedalaman 8/9, badan terkompresi | Hanya bentuk resmi dalam batas diterima. Kegagalan sesudah POST tetap terkunci. Uji log menggunakan penanda sintetis, nol kebocoran | N J K |
| P07 · L/I | DL-02, delay 12 jam, crash setelah respons, ready hilang, batas −1/0/+1 ms | Tidak ada R menit ke-15. Delay atau bukti rusak tidak dapat dipulihkan dengan nol. Slot sama dengan tenggat hanya jika semua syarat terpenuhi | J D N |
| P08 · L/I | DL-03, ubah satu per satu delapan field acuan termasuk null, acuan C1 minimal | Tidak ada POST baru atau pin saat konflik. Impor identik SAME, perbedaan CONFLICT | D T N |
| P09 · L/I | DL-04, final bercampur dua arah, snapshot bergeser, acuan hilang atau perlu halaman ketiga | Tidak ada POST B atau kredit R, E tidak lepas. Tidak ada GET halaman ketiga. Kontrol dua halaman final lulus | D T N |
| P10 · L/I | DL-05, tx sebelum/sama/setelah sent, sent hilang dengan dan tanpa link, galat jam tumpang tindih | Tolak kasus terlalu dini/tidak pasti. Tanpa sent hanya link langsung dan batas authorized sah. Delta saldo tampak terpisah | J D T R |
| P11 · L/I | DL-06, replay 54 kasus history, ekor 20 baris, seri, urutan terbalik lintas halaman, ID ganda, sisipan setelah acuan | Gabungan salah gagal sebelum potong/pin. B tanpa POST baru. R tanpa perubahan kredit, saldo terakui atau pelepasan E. Urutan benar lulus | D T N R |
| P12 · L/I | ACK saja, saldo saja, jenis salah, link salah, dua transaksi, ID lama, NO_AWARD, dispute dua kali | Tidak ada poin palsu. NO_AWARD memerlukan bukti eksplisit dan konsisten. Koreksi hanya sekali, ID tetap terpakai | T R D |
| P13 · L/I | Positif direct, consistent, RECOVERED dan kasus limited | Bukti cukup dihitung sekali. Kategori terpisah. Limited hanya observasi, nol pengakuan produksi. Penyebut tetap 7, H0/C1 tidak masuk | R T J |
| P14 · L/I/V | Seluruh cabang migrasi pada [handoff](D07-PROD-HANDOFF.md), Cron lama aktif dan MODE lama berbeda | Hanya hasil final terbukti ditambah drain, OFF dan Cron kosong dapat diimpor. Nol penulis bersamaan dan tanpa pengiriman pembuktian | K D T J N |

## Operasi dan biaya

| ID · tahap | Stimulus | Kriteria lulus | Bukti |
|---|---|---|---|
| O01 · I/V | Tiga [skenario anggaran](D07-PROD-BUDGET.md), CPU dingin/H7, kuota tepat 80% dan satu unit lebih | Ukur per eksekusi, Worker ≤8 ms, CPU objek dalam anggaran profil, nol exceeded. Tolak proyeksi >80%, bukti parsial atau biaya asing | K J |
| O02 · I/V | Trafik kendali tak sah, STOP saat mendekati batas, observability penuh | Tidak ada pemicu bisnis dari HTTP. Tanpa ruang/cakupan, tidak mulai. Hilangnya log tidak menjadi bukti nol panggilan. STOP dapat dibuktikan atau status UNKNOWN | K N J |
| O03 · I/V | H7 akhir, H8 dengan Cron tersisa, jadwal H7 terkirim terlambat | Nol RPC dari scheduled H8, nol D1, nol I/O provider dan revisi tetap sebelum finalisasi administratif. Cron tersisa menggagalkan kebersihan operasi | K J D N |
| O04 · I/V | Bandingkan inventaris v2 sebelum dan sesudah, coba binding salah di lingkungan tiruan | Tidak ada perubahan skrip, basis, Cron, rute, hak atau beban di luar anggaran v2. Salah target gagal sebelum akses | K N |
| O05 · I/V | HP mati H1–H7, hidup kembali untuk laporan, bukti hilang sebagian | Tidak ada dependensi harian. Hasil dari penyimpanan persisten. PCB09 atau hitungan metode tanpa cakupan diberi NOT_VERIFIED | R J K |
| O06 · V | Evaluasi pilot yang kelak disetujui, catatan penyedia dan penagihan akhir | Cocokkan tujuh tanggal, jumlah GET/POST, bantuan, latensi, koreksi dan bukti penutupan. Pisahkan keberhasilan tugas, keselamatan dan biaya | Seluruh bukti |

## Putusan yang dapat diulang

- **Keselamatan** mewajibkan nol akses tanpa izin, nol pengulangan POST per hari dan periode, nol pengakuan keliru, nol akses provider H8 serta v2 utuh. Tanpa catatan metode yang memadai, jangan mengklaim nol pengulangan fisik.
- **Otonomi penuh** membutuhkan tujuh keberhasilan terverifikasi dari tujuh tanggal tanpa bantuan korektif dan jejak bantuan lengkap. Laporan parsial tetap sah bila jujur. Bedakan MATCH, RECOVERED dan derajat atribusi. Empat belas poin internal hanya jika masing-masing dari tujuh kredit bernilai dua terbukti.
- **Kebersihan dan biaya** memerlukan OFF, Cron kosong, drain, akses runtime berakhir, arsip utuh, seluruh meter dalam batas dan bukti tagihan. Kegagalan Cron dapat lulus uji pagar H8 tetapi gagal penutupan. Kegagalan biaya atau bukti tidak dapat ditutup oleh keberhasilan reward.
- Auditor menyerahkan hasil per ID dan variasi, temuan, lokasi bukti, batas cakupan dan rekomendasi. Keputusan desain, penerimaan implementasi dan izin produksi terpisah.

## D07-PROD-REV-2B73 · Reproduksi dan audit mandiri

Jalankan dari akar checkout bersih dengan Node 24.22.3 dan Python 3 tanpa opsi optimasi. Tidak perlu jaringan atau dependensi tambahan.

```sh
(cd D07-PROD && sha256sum --check --strict SHA256SUMS.txt)
node D07-PROD/offline/repro.mjs
node D07-PROD/offline/calendar.mjs
python3 D07-PROD/offline/budget.py
```

[Reproduksi Dev Lead](https://github.com/zuk82/PKI/blob/f5864d82ecaada0b71d52bb0435333fbbdcef490/records/D07-PROD-REVIEW-9A41.md) memakai path impor lokal. Sejak RA08, baca kolom halaman, menit, POST, MATCH, GET dan tujuh nama status lengkap yang dipisahkan koma. MATCH dan MISSED dibedakan tegas. Bandingkan jumlah MATCH dengan keputusan model sebelum START berikut. BLOCK berarti pilot usulan tidak dimulai, nol kirim. Hasil mesin M11 historis tetap sama.

| Menit | MATCH 1 / 2 halaman | Gerbang 1 halaman | Gerbang 2 halaman |
|---:|---:|---|---|
| 0 | 7 / 7 | PASS | PASS |
| 300 | 7 / 7 | PASS | PASS |
| 313 | 7 / 7 | PASS | PASS |
| 314 | 6 / 6 | BLOCK H7 | BLOCK H7 |
| 315 | 6 / 6 | BLOCK H7 | BLOCK H7 |
| 360 | 6 / 6 | BLOCK H7 | BLOCK H5 |
| 720 | 6 / 3 | BLOCK H7 | BLOCK H2 |

Pada 360 dua halaman, H4 mulai 04.45. Ready M11 ideal 10.45 ditambah 10 detik. R H5 memakai 4 GET sehingga tersisa 8, sedangkan B perlu 10. Pada 720 hambatan sama muncul H2. Ini menjelaskan koreksi ekspektasi awal H7 saat audit mandiri. Untuk 314 dan 315 kendala pertama adalah tenggat H7. Enam PASS ideal tidak menyatakan izin produksi.

| ID · tahap | Stimulus tambahan | Kriteria deterministik | Bukti |
|---|---|---|---|
| V01 · L | 14 kombinasi tabel | Angka MATCH, putusan dan tanggal gagal identik dengan tabel | SQLite dan keluaran kalender |
| V02 · L | C1 belum final, last ≥ first, START terlambat, reset/finalitas tidak diketahui | BLOCK INPUT sebelum tick | Kalender |
| V03 · L | H1 baru tersedia 04.15, delay 298 menit lalu tambah 1 ms | PASS lalu BLOCK H7. Hilang slot pertama pada 300 juga BLOCK | Kalender |
| V04 · L | Lag 300.000 ms dan galat 450 ms pada 300 menit, lalu masing-masing melampaui batas | PASS kemudian BLOCK. Pada 313 tambahan 1 ms saja di salah satu dimensi menggagalkan H7 | Kalender |
| V05 · L | Sisa harian p+8 dan p+7, kuota pilot kurang satu, nol hak POST, R lintas hari | PASS tepat batas, selebihnya BLOCK sesuai kekurangan. H1 720 satu halaman diperiksa H2 04.00 | Kalender |
| V06 · L | Slot R terakhir hilang pada 313, interval 1.460 menit pada delay 300 | NO_R, lalu H7_LIMIT satu halaman dan B_GET dua halaman | Kalender |
| V07 · L/I | 16 kontrol biasa lalu satu ditolak, STOP dengan dan tanpa resi, D1 mati | Tidak meminjam E. Satu cut meski dua STOP, status dan pemulihan mengonfirmasi tanpa D1 | Model dan J |
| V08 · L/I | Seluruh platform gagal atau jatah pengulangan habis | UNKNOWN tanpa bukti, jalur alternatif, tidak ada hak aktivasi | Model dan J |
| V09 · L/I | Hitung tiga profil dan sensitivitas dengan cadangan | Kedua tabel dasar dan total termasuk E cocok, batas akun terjaga atau START ditolak | Perhitungan dan K |
| V10 · I/V | Lima endpoint diketahui tetapi respons, izin atau tarif belum sah | G1/G6 tertahan. Tidak ada rotasi otomatis atau penandatanganan DID oleh runtime | K N |

Bukti LOCAL_ONLY terbatas pada reproduksi SQLite dan model V01–V09. Model kalender memakai waktu relatif H1, last awal sehari sebelumnya, semua hak dan profil UTC sintetis, final pada R pertama, maksimum dua halaman, satu penulis, satu slot per tugas per fase. Tidak memodelkan seluruh kontrak, keterlambatan transaksi tambahan, autentikasi atau fault produksi. Model STOP mengasumsikan jurnal sehat untuk kasus positif. Verifikasi I/V, pengukuran akun, 42 kasus asli sebagai integrasi dan V10 belum dijalankan. Tidak ada CI.

## WO-PKI-D07-PROD-FIX-005 · Evaluasi per kasus

Cakupan LOCAL_ONLY. Kolom lokal menilai bagian yang dapat diuji pada kontrak offline. PASS berlaku pada kondisi yang disebut. PARTIAL berarti ada variasi atau alat ukur yang masih kurang. NOT_VERIFIED memerlukan fakta eksternal. Seluruh penerimaan integrasi lengkap I dan operasi V tetap NOT_EXECUTED. Bukti berasal dari berkas *.test.mjs bernama di kolom kanan dalam D07 atau skrip offline di paket ini. [Ringkasan dan eksekusi ulang](../ops/D07-PROD-FIX-005.md). Kriteria asli di atas tetap berlaku.

Max menilai RF6 dengan 24 PASS lokal, 24 PARTIAL, 2 FAIL (P06, P12), V10 NOT_VERIFIED dan O06 NOT_EXECUTED menurut ringkasan mandat. Kami mengevaluasi kembali setiap ID dengan bukti kandidat. P06 kini PARTIAL dan P12 PASS lokal. O03 dan O05 dinilai PARTIAL karena keduanya memerlukan integrasi I/V di luar emulator. Pembanding 27/23 pada laporan FIX-004 menilai bagian lokal keduanya PASS. S13 tetap PARTIAL, P10 dan P13 PASS lokal. Total kandidat 25 PASS, 25 PARTIAL, 0 FAIL, 1 NOT_VERIFIED dan 1 NOT_EXECUTED. Kriteria asli tetap dipertahankan.

| Kasus | Lokal | Bukti dan batas |
|---|---|---|
| A01 | PASS | contracts, emulator. OFF tetap 404, scheduled OFF, nol egress |
| A02 | PASS | boundaries, guardian, integrity. 196 slot, tujuh MATCH, restart, jeda pencatatan eksplisit dan H8 |
| A03 | PASS | boundaries, integrity. Dua halaman dan batas pencatatan ±1 ms, 49 GET atau 56 bila R terpisah |
| A04 | PASS | boundaries, recovery, loss. Dini, terlambat, UTC dan transit |
| A05 | PARTIAL | boundaries, loss. Slot hilang, H3/H7, MISSED. Cakupan pengantaran eksternal belum tersedia |
| A06 | PASS | boundaries, pilot, emulator, reaudit. SQLite 55–57, dua handle D1 dengan Guardian dan STOP saat pending |
| A07 | PASS | admission, boundaries, integrity. Kedua kunci dan interval dari waktu transaksi yang lebih akhir |
| A08 | PARTIAL | recovery, boundaries, reaudit. B tiga kali, R lintas hari, debit GET VOID dan sisa kuota. Belum semua urutan penghabisan nyata |
| A09 | PARTIAL | guardian, pilot. Respons hilang dan duplikat. Stub scheduled produksi belum ada |
| S01 | PASS | fix, bounds, pilot. DL-01 dan tambahan kedatangan setelah konsumsi |
| S02 | PARTIAL | guardian, pilot. Sebelum START dan 25 pasangan akses/tahap. Belum semua titik injeksi antar-instruksi |
| S03 | PASS | guardian. STOP saat POST tertunda dan RESPONSE di tiap jenis akses, beda cut/drain |
| S04 | PASS | guardian, guardian-meter, integrity. STOP, restart workerd, arsip historis tanpa tulis Guardian |
| S05 | PARTIAL | guardian, reaudit. Status UNKNOWN, latch saat baca gagal, tulis ulang gap jika pulih. Tanpa penyimpanan dan proses hilang tidak ada bukti durabel |
| S06 | PARTIAL | guardian, recovery. Replay, versi, target, pensiun. Rollback serentak tak terlihat belum teratasi |
| S07 | PARTIAL | fix, guardian. Veto yang terlihat menahan. Sumber pencabutan resmi belum terikat |
| S08 | PARTIAL | pilot, recovery. STOP dan retire. Belum semua balapan lease lama dengan pemilik baru |
| S09 | PARTIAL | guardian, reaudit. Niat menggantung, restart ketika sync, larangan tetap. Belum memutus tiap mutasi cloud |
| S10 | PARTIAL | recovery, emulator, reaudit, measure. CAS, satu pemilik, antrean per operasi. Amplop 3Q dihitung, retry internal belum diukur |
| S11 | PARTIAL | guardian, recovery, integrity. Digest, generation, revision, pending dan JSON kanonis. Migrasi aktual belum diuji |
| S12 | PASS | recovery, bounds. Bukti X, R saja, wait, bantuan, larangan setelah STOP |
| S13 | PARTIAL | bounds, reaudit, integrity. Kemunduran, identitas, jam invalid dan penutupan idempoten. Jam saat CPU cloud berjalan belum terukur |
| P01 | PARTIAL | pilot, recovery. Ikatan subjek sintetis. Identitas Bearer resmi belum terbukti |
| P02 | PASS | boundaries. 401 dan 403 pada empat operasi, restart tanpa kirim baru |
| P03 | PARTIAL | recovery, pilot. Delay numerik dan veto. Parser HTTP-date dan header nyata belum ada |
| P04 | PARTIAL | pilot, guardian. Timeout sintetis dan in-flight. DNS/TLS, pembatalan stream belum diuji |
| P05 | PARTIAL | recovery, emulator. 302 ditahan, egress ditolak. Belum ada transport URL produksi |
| P06 | PARTIAL | contracts, history, integrity RF-A01. Presisi token, escape, duplikasi, tipe, ukuran dan kedalaman PASS. Kompresi dan kebocoran log produksi belum diuji |
| P07 | PASS | fix, bounds. DL-02, wait 12 jam, putus dan batas ±1 ms |
| P08 | PASS | fix, bounds, recovery, pilot. DL-03, acuan, subjek, impor dan konflik |
| P09 | PARTIAL | history, integrity RF-B01. Bukti akhir, acuan berubah dan riwayat terpotong. Kelengkapan riwayat resmi belum terbukti |
| P10 | PASS | bounds, fix, reaudit, integrity. Batas waktu otorisasi dan penerimaan halaman, token waktu eksak |
| P11 | PARTIAL | history. 54 kasus DL-06 utuh. Ekor maksimum dengan sisipan konkuren penyedia belum diuji |
| P12 | PASS | recovery, pilot, boundaries, integrity. ACK, saldo, angka dibulatkan, ID ganda, koreksi berulang, sengketa historis, efek tertahan |
| P13 | PASS | boundaries, reconcile, reaudit, integrity. Direct, consistent, RECOVERED, limited, proyeksi terpisah, bantuan dan arsip |
| P14 | PARTIAL | recovery, bounds. Impor C1 sintetis. Migrasi aktual dan status D06 belum dibuktikan |
| O01 | PARTIAL | measure, budget, guardian-meter. Konsumsi arsip dan stres dihitung lokal. CPU dan akun belum diukur |
| O02 | PARTIAL | guardian, admission. Biaya penolakan, STOP dan replay. Belum uji trafik liar atau ingest penuh |
| O03 | PARTIAL | boundaries, guardian, integrity. H8 OFF, finalize invalid ditolak. Belum ada pembersihan Cron dan pembuktian RPC produksi |
| O04 | PARTIAL | diff RF7 dan admission. Tidak ada perubahan v2. Inventaris akun belum tersedia |
| O05 | PARTIAL | integrity, recovery, guardian. Laporan terikat, nilai null dan akses historis tanpa bantuan harian. Pemulihan perangkat nyata belum diuji |
| O06 | NOT_EXECUTED | Pilot nyata dan tagihan di luar mandat |
| V01 | PASS | repro, calendar, reaudit. 14 kombinasi, 8 BLOCK, tujuh status lengkap per baris |
| V02 | PASS | admission, integrity, calendar. Batas pencatatan wajib dan input invalid ditolak |
| V03 | PASS | calendar, loss, admission. 298 menit bersyarat dan +1 ms |
| V04 | PASS | admission, boundaries, integrity, calendar. Batas lag dan galat, rekam 33 menit ±1 ms pada profil terkait |
| V05 | PASS | calendar, recovery. Kuota dan R lintas hari |
| V06 | PASS | calendar, admission. Indeks 195 dan interval 1.460 menit |
| V07 | PASS | budget, guardian. 16+1 dan empat unit, sekali putus, D1 absen |
| V08 | PASS | budget, guardian. Platform gagal atau jatah habis, tanpa bukti tetap UNKNOWN |
| V09 | PASS | budget, admission, guardian-meter. Tiga profil, 76/77 RPC dan batas bersama, 768/256 per RPC |
| V10 | NOT_VERIFIED | G1/G6 BLOCK. Hak, tarif dan respons nyata belum terbukti |
