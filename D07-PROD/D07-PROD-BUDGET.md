# D07 · Kapasitas dan kelayakan Rp0

**D07-FIX-005-4C91.** Bagian FIX-005 dan [laporan](../ops/D07-PROD-FIX-005.md) memuat kontrak yang berlaku. Bagian PD8, FIX-003 dan FIX-004 adalah riwayat. MODE=OFF, D06 dan G1/G6 BLOCK, C1 NOT_VERIFIED.

WO-PKI-D07-PROD-DESIGN-002 · D07-PROD-REV-2B73 · 2 Januari 2027 UTC

**Layak untuk diuji pada Free, Rp0 produksi NOT_VERIFIED.** Kuota nominal cukup untuk model di bawah. Risiko penentu adalah CPU per pemicu, ketidakpastian pengantaran dan beban akun bersama, kelangsungan STOP, serta hak dan biaya Digital Baseline. Keputusan sekarang OFF. Tidak ada akses billing atau telemetri akun.

## Batas publik yang diperiksa

HEAD [cloudflare-docs · production](https://github.com/cloudflare/cloudflare-docs/tree/210b0049bf37704aa47e8f3b156f1bc121e2e11c/src/content/docs) pada 2 Januari 2027 UTC. Situs langsung ditolak proksi. Tautan kanonis di tabel menunjuk bagian terkait di repositori resmi tersebut. Verifikasi ulang harga, paket dan tanggal kompatibilitas menjelang keputusan.

| Meter | Batas Free | Perlakuan |
|---|---|---|
| [Workers](https://developers.cloudflare.com/workers/platform/limits/) dan [harga](https://developers.cloudflare.com/workers/platform/pricing/) | 100 skrip, 5 Cron per akun, 100.000 request/hari, CPU HTTP dan Cron masing-masing 10 ms, wall Cron 15 menit, memori 128 MB | Tambah dua skrip, satu Cron. Sisa deployment lama dan lingkungan lain ikut dihitung. |
| Subrequest | 50 eksternal, 1.000 internal per invokasi | Pintu satu RPC. Di objek maksimum 8 eksternal serial dan pagari D1 128 SQL per tick. Cek hitungan aktual per konteks termasuk internal. |
| [D1](https://developers.cloudflare.com/d1/platform/limits/) dan [harga](https://developers.cloudflare.com/d1/platform/pricing/) | 10 basis, 500 MB per basis, 5 GB agregat, 1.000 kueri per invokasi, 5 juta baris baca dan 100.000 tulis per hari | Satu basis, tanpa scan histori tak terbatas. Hitung indeks dan aktivitas admin. Time Travel 7 hari. |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/limits/) dan [harga](https://developers.cloudflare.com/durable-objects/platform/pricing/) | Free hanya backend SQLite, 100 kelas, 100.000 request/hari, 13.000 GB-s/hari, 5 juta baca dan 100.000 tulis/hari, 5 GB total, CPU default 30 detik per request objek | Satu kelas dan satu objek. Satu metode RPC satu sesi tertagih. Gunakan 128 MB per objek aktif. Verifikasi limit efektif RPC di rilis. |
| [Observability](https://developers.cloudflare.com/observability/pricing/) dan [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) | Ingest bersama 0,5 GB per hari, retensi tujuh hari, kebijakan berlaku 1 Desember 2026 | Tidak perlu layanan log tambahan. Saat penuh, bukti baru bisa hilang. H1 dapat hilang saat H8. |

Tabel sumber [D1](https://github.com/cloudflare/cloudflare-docs/blob/210b0049bf37704aa47e8f3b156f1bc121e2e11c/src/content/partials/workers/d1-pricing.mdx) dan [Durable Objects](https://github.com/cloudflare/cloudflare-docs/blob/210b0049bf37704aa47e8f3b156f1bc121e2e11c/src/content/partials/durable-objects/durable-objects-pricing.mdx). Pantau masing-masing meter. Uji juga penjumlahan konservatif kedua layanan untuk baris sampai pemisahan kuota aktual akun dipastikan. Batas harian dihitung per UTC, tidak dirata-ratakan tujuh hari.

## Hasil lokal terdahulu

[M11 dan alat ukur](../D07/measure.mjs) pada [checkpoint M12](../ops/D07-DL06-RESULTS.md), dikonfirmasi [Dev Lead](https://github.com/zuk82/PKI/blob/095c29491b4f178cf553c7ccd42b097ce966b6b4/records/D07-REAUDIT-6C21.md). LOCAL_ONLY, Miniflare/D1 dengan restart per slot. Tidak diukur ulang untuk desain.

| Halaman | Slot | GET + POST | Puncak SQL/slot | SQL H1–H7 | JSON akhir |
|---|---:|---:|---:|---:|---:|
| 1 | 196 | 35 + 7 | 57 | 777 | 18.696 byte |
| 2 | 196 | 49 + 7 | 75 | 903 | 23.316 byte |

Selisih 14 akses menambah 126 SQL, yaitu 9 per akses pada skenario ini. 777 = 196 × 2 + 42 × 9 + 7. Pembacaan alat, skema dan start dikecualikan. SQL logis berbeda dari rows_read, rows_written, byte fisik dan CPU. [D05](../D05/Kuota.md) mengukur program dan skema berbeda. Angka D05 tidak dipakai sebagai meter D07.

## Cara menghitung estimasi

N = pemicu masuk termasuk duplikat, C = request kendali termasuk tantangan, M = N+C sebelum cadangan darurat. Angka tabel dasar dan H0/H8 berikut belum termasuk empat unit tambahan wajib di bagian PD-DL-02. Alokasikan satu invokasi pintu dan satu RPC objek per M untuk berjaga-jaga. A = GET+POST, J = slot berat. Tidak ada pengiriman bukti eksternal rutin. Semua koefisien berikut adalah **asumsi perencanaan**, diuji ulang pada profil yang dibekukan.

- Normal harian N=28, C=0, J=1. Satu halaman, B tiga GET, POST sekali, R langsung dua GET dengan identitas masih sah. Memerlukan finalDelay nol yang terbukti.
- Gangguan N=32 termasuk empat duplikat, C=4, J=3. Satu GET B ditunda, B berikutnya lengkap, satu POST, GET pertama R gagal aman, lalu R tiga GET. Total 8 GET + 1 POST. Hanya bila jeda dan bukti tanpa veto cukup. Alternatif dua halaman dan R terpisah juga memerlukan 8 GET + 1 POST.
- Stres N=56, C=16, J=56 sebagai amplop biaya. 12 GET dan 1 POST dapat habis sebelum LIMIT. Pada kedatangan ke-56 hentikan akses, jangan terus memproses 56 tugas. Tujuh kali puncak adalah cadangan matematis, bukan rencana resume harian. Invokasi liar lebih dari ini masih dapat membebani akun.
- SQL D1 harian Q = 4N + 10A + 8J + 32. Per kedatangan termasuk admit, pembacaan balik, pemilihan dan cadangan. Per akses empat pasang baca/tulis dan pemeriksaan akhir ditambah ruang satu kueri. Delapan ekstra per slot berat untuk klaim, akhir atau konflik. 32 untuk administrasi dan kendali (maksimum dua per C). Mutasi W = 2N + 4A + 2J + 16. Untuk stres ganti dengan 128N+32 SQL dan 64N+16 mutasi. Pasang penghitung sebelum operasi, sisakan ruang pencatatan kegagalan, tahan lewat penjaga jika habis. Jangan menambah pagu dengan retry CAS.
- Anggarkan 4Q baris baca, 2W tulis untuk singleton dan overhead. Objek SQLite memakai pencarian kunci terbatas, cadangkan 256 baris baca dan 128 tulis per RPC termasuk niat dan konfirmasi CAS, izin, STOP dan audit. Batasi mutasi bila sisa jurnal tidak cukup, sisihkan kuota kontrol darurat. Ini bukan batas penagihan terukur. Pantau metadata riil termasuk indeks dan pengulangan internal.
- Durasi objek = 0,128 × (120J + 2(M−J)) GB-s. Asumsi slot berat sampai 120 detik, lainnya dua detik, tidak ada pekerjaan tertinggal. Uji juga 120 detik semua RPC stres = 1.105,92 GB-s/hari. Satu objek terus aktif 24 jam = 11.059,2 GB-s, melampaui kebijakan 80% (10.400). Hindari timer tertinggal dan batalkan I/O. Durasi aktif mencakup waktu tunggu saat objek tak bisa hibernasi.
- Observability maksimum rencana 8 KiB per pasangan pintu/objek termasuk metadata, tanpa payload aplikasi, trace atau log tak tersaring. Uji ukuran aktual. Arsip berkelanjutan memakai ringkasan di jurnal. Ingest opsional yang dimatikan tidak membuktikan ketiadaan panggilan.

**Sensitivitas terhadap pengulangan D1.** [D1 dapat mengulang kueri baca dua kali lagi](https://developers.cloudflare.com/d1/best-practices/retry-queries/). Q adalah jumlah logis. Untuk uji batas sebelum ada meter, besarkan semua kueri hingga 3Q sebagai amplop konservatif, walau mutasi tidak diulang oleh desain. Puncak per tick 384 percobaan. Harian normal/gangguan/stres hingga 636/822/21.600 percobaan dan 2.544/3.288/86.400 baris baca pada koefisien yang sama. Jangan menambah izin tulis. Gunakan amplop ini pada gerbang beban bersama, termasuk faktor tiga untuk pembacaan admin H0/H8. Rekam [total_attempts dan metadata baris](https://developers.cloudflare.com/d1/worker-api/return-object/) melalui API yang mengembalikan metadata dan cocokkan ke metrik akun. Jangan menghitung ulang metadata yang sudah agregat. Write timeout masih dapat diikuti commit. Dilarang mengulang admit atau debit secara buta.

### Anggaran per hari UTC

| Meter | Normal | Gangguan | Stres |
|---|---:|---:|---:|
| Cron / kendali | 28 / 0 | 32 / 4 | 56 / 16 |
| Invokasi pintu / RPC penjaga | 28 / 28 | 36 / 36 | 72 / 72 |
| GET / POST | 5 / 1 | 8 / 1 | 12 / 1 |
| SQL D1 | 212 | 274 | 7.200 |
| Baris D1 baca / tulis | 848 / 196 | 1.096 / 244 | 28.800 / 7.200 |
| SQLite penjaga baca / tulis | 7.168 / 3.584 | 9.216 / 4.608 | 18.432 / 9.216 |
| GB-s penjaga | 22,272 | 54,528 | 864,256 |
| Ingest byte | 229.376 | 294.912 | 589.824 |

### Jumlah H1–H7 jika profil diulang

| Meter | Normal | Gangguan | Stres |
|---|---:|---:|---:|
| Invokasi pintu / RPC | 196 / 196 | 252 / 252 | 504 / 504 |
| GET / POST | 35 / 7 | 56 / 7 | 84 / 7 |
| SQL D1 | 1.484 | 1.918 | 50.400 |
| Baris D1 baca / tulis | 5.936 / 1.372 | 7.672 / 1.708 | 201.600 / 50.400 |
| SQLite penjaga baca / tulis | 50.176 / 25.088 | 64.512 / 32.256 | 129.024 / 64.512 |
| GB-s penjaga | 155,904 | 381,696 | 6.049,792 |
| Ingest byte | 1.605.632 | 2.064.384 | 4.128.768 |

Tambahkan H0 dan H8 masing-masing hingga 16 permintaan admin, 16 RPC, 32 SQL (128/32 baris D1), 4.096/2.048 baris objek, 4,096 GB-s dan 131.072 byte. Tambahkan migrasi, ekspor dan pemeriksaan di luar proyeksi sesuai hasil latihan. Anggaran awal per hari administrasi tambahan 128 SQL, 1.024 baca dan 512 tulis D1, 1.024 baca dan 512 tulis objek. Hitung ulang jika ekspor butuh pemindaian lebih besar. Cron tersisa menambah 28 invokasi pintu per hari bahkan saat H8, 840 dalam 30 hari tanpa duplikat. Gerbang kedaluwarsa harus memberi nol RPC dan nol akses D1 dari Cron. Insiden tersebut tidak pernah dianggap sukses penutupan.

## CPU, ruang dan bukti

| Komponen | Normal / gangguan / stres per invokasi | Keputusan pengukuran |
|---|---|---|
| Pintu Cron atau HTTP | Anggaran desain 2 / 5 / 8 ms | Batas internal 8 ms untuk setiap lintasan, termasuk verifikasi pesan. Setara alokasi harian 56 / 180 / 576 ms, tidak dapat dipindahkan antar invokasi. |
| Objek penjaga | Target uji 50 / 100 / 250 ms CPU, terpisah dari waktu tunggu | Ukur terpisah parsing maksimum, penandatanganan bukti bila ada, digest, JSON, SQL dan konflik. Verifikasi konteks batas objek dan bahwa biaya CPU tidak dilimpahkan ke pintu. |

Angka CPU adalah plafon rekayasa, tidak ada kalibrasi produksi. Catat CPU per eksekusi, puncak, P99, wall, pembatalan dan exceededCpu untuk rilis persis. Uji dingin, kondisi H7, 40 baris, 65.536 byte, konkurensi dan STOP saat kuota rendah. Tanpa bukti puncak memadai, tahan. Jangan membagi durasi Node dengan jumlah slot.

D1 cadangan 8 MB untuk singleton ≤128 KiB, metadata, indeks dan pertumbuhan. Jurnal ≤16 ringkasan gabungan × 512 byte × 532 RPC = 4.358.144 byte sebelum indeks. Sisihkan 16 MB untuk SQLite termasuk catatan admin, veto, jejak awal dan akhir. Batasi ukuran, jangan menghapus bukti untuk membuka izin. Arsip pribadi dua salinan masing-masing hingga 8 MB (total 16 MB) di penyimpanan yang sudah ada dan terpisah, tanpa unggahan GitHub. Pertahankan sampai audit dan sengketa selesai sesuai kebijakan Owner. Bila penyimpanan independen wajib tersedia terus meski akun hilang, solusi ini belum membuktikannya. Verifikasi ukuran fisik dan cakupan cadangan sebelum start.

## Kapasitas bersama PKI v2 dan keputusan biaya

Pertahankan `fits` M11 untuk setiap tanggal, tujuh baris rencana, tail ≤1 dan bukti guaranteed. Gunakan maksimum antara cadangan lama (276 request, 5.824 baca, 2.051 tulis, 766.976 byte) dan perhitungan baru per dimensi yang sejenis. Tambahkan meter baru. Jangan menganggap angka lama sebagai tagihan. Untuk kehati-hatian, bahkan 76 pintu + 76 RPC <276.

| Batas kerja 80% | Cadangan D07 saat stres | Maksimum pekerjaan lain termasuk v2 |
|---|---:|---:|
| 80.000 request Worker | 276 | 79.724 |
| 4.000.000 baca D1 | 86.400 | 3.913.600 |
| 80.000 tulis D1 | 7.200 | 72.800 |
| 4.000.000 baca bila digabung objek | 105.856 | 3.894.144 |
| 80.000 tulis bila digabung objek | 16.928 | 63.072 |
| 80.000 RPC objek | 76 | 79.924 |
| 10.400 GB-s | 1.167,36 | 9.232,64 |
| 400 MB ingest | 766.976 byte | 399.233.024 byte |

Batasi pemakaian hingga 80 skrip, 4 Cron, 8 D1 dan 80 kelas **termasuk** D07. Sebelum penambahan maksimal 78 skrip, 3 Cron, 7 D1 dan 79 kelas lain. Storage agregat kerja 4 GB per layanan, ruang lain masing-masing 3.992 MB dan 3.984 MB. D1 khusus di bawah 400 MB. Bila ada resource uji tambahan, masukkan dahulu. Jangan mengubah v2 untuk mendapat ruang.

Prasyarat H0 berupa bukti tersanitasi plan Free, pemakaian berjalan, puncak per UTC setidaknya satu pekan sebanding, proyeksi maksimum pekerjaan lain hingga H8 dan batas yang benar-benar ditegakkan. Histori rendah saja tidak menjamin ruang. Periksa [metrik Worker](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/), [D1](https://developers.cloudflare.com/d1/observability/metrics-analytics/), metrik objek, pemakaian tertagih dan tarif penyedia. Anggaran tetap dapat diperiksa otomatis dari penghitung lokal hanya jika kapasitas lain terikat sepanjang pilot. Tanpa batas terpercaya untuk v2, trafik publik atau duplikasi, perlu isolasi Free yang sah atau tetap BLOCK. Jangan mengaktifkan add-on atau upgrade.

Pada H8 cocokkan penggunaan aktual, kehilangan observasi, tagihan dan periode penagihan setelah final. Laporkan biaya inkremental layanan dalam rupiah hanya bila seluruh sumber membuktikannya. Jangan memakai nilai reward sebagai pengurang biaya.

## PD-DL-02 · Anggaran total dengan cadangan terpisah

Tambahkan E=4 per tanggal ke M, bukan ke C dalam rumus D1. Jalur darurat hanya memakai penjaga. Kenaikan harian maksimum rencana adalah 4 request Worker, 4 RPC, 1.024 baris baca dan 512 tulis objek, 32.768 byte ingest, 32 ms CPU pintu (4 × 8), 1.000 ms CPU objek (4 × 250) serta 1,024 GB-s (4 × 2 × 0,128). Tidak ada SQL D1 tambahan. Ini alokasi, bukan konsumsi jika STOP tidak digunakan. Dua detik per RPC perlu dibuktikan, bukan SLA.

| Profil termasuk E | Pintu dan RPC masing-masing | Baca / tulis objek | GB-s | Byte ingest | CPU pintu / objek ms |
|---|---:|---:|---:|---:|---:|
| Normal hari | 32 | 8.192 / 4.096 | 23,296 | 262.144 | 88 / 2.400 |
| Gangguan hari | 40 | 10.240 / 5.120 | 55,552 | 327.680 | 212 / 4.600 |
| Stres hari | 76 | 19.456 / 9.728 | 865,280 | 622.592 | 608 / 19.000 |
| Normal pekan | 224 | 57.344 / 28.672 | 163,072 | 1.835.008 | 616 / 16.800 |
| Gangguan pekan | 280 | 71.680 / 35.840 | 388,864 | 2.293.760 | 1.484 / 32.200 |
| Stres pekan | 532 | 136.192 / 68.096 | 6.056,960 | 4.358.144 | 4.256 / 133.000 |

Gunakan target CPU profil dasar untuk M dan batas stres untuk E. Untuk G6 gunakan plafon stres bagi seluruh panggilan. Dalam sensitivitas 120 detik semua RPC, 76 × 120 × 0,128 = 1.167,36 GB-s. Tabel kapasitas bersama di atas sudah memasukkan E. Cadangan Worker dan ingest lama tetap lebih besar. Batas gabungan baca memakai 86.400 + 19.456, tulis 7.200 + 9.728. Sisihkan tambahan yang sama pada masing-masing H0 dan H8 sehingga 20 permintaan admin termasuk darurat, 20 RPC, 5,120 GB-s dan 163.840 byte, di luar migrasi atau Cron tertinggal. Jika v2 atau trafik tak terduga dapat memakan ruang ini, cadangan aplikasi tidak menjamin layanan. Rp0 tetap NOT_VERIFIED.

## FIX-05 dan FIX-06 · Biaya yang mencapai platform

WO-PKI-D07-PROD-FIX-003. Tabel PD8 di atas tetap menjadi pembanding dengan **nol penolakan tambahan**. Untuk keputusan baru gunakan [capacity.mjs](../D07/capacity.mjs). Satu kontrol biasa ke-17 yang ditolak setelah RPC termasuk beban tambahan. Tanpa batas penolakan yang bisa dibuktikan, G6 BLOCK.

A adalah jumlah tambahan yang ditolak pintu sebelum RPC. B adalah jumlah tambahan yang mencapai objek dan ditolak sebelum D1. Pintu menerima 76+A+B, objek 76+B. Angka 76 mencakup 56 kedatangan, 16 kendali biasa serta 4 darurat. Satu respons hilang setelah konsumsi tetap membebani platform. Catat percobaan RPC tanpa hasil sebagai tidak pasti, anggarkan sebagai terjadi. Jika penolakan menyentuh D1 atau transport, asumsi batal dan perlu hitung ulang sebelum START. Penolakan aplikasi tidak mengembalikan meter platform. D1 boleh tidak tersedia saat STOP.

| A | B | Pintu | RPC | Baca objek | Tulis objek | CPU pintu ms | CPU objek ms | Ingest byte | Durasi seluruh RPC 120 s dalam mili-GB-s |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 0 | 76 | 76 | 19456 | 9728 | 608 | 19000 | 622592 | 1167360 |
| 1 | 0 | 77 | 76 | 19456 | 9728 | 616 | 19000 | 630784 | 1167360 |
| 0 | 1 | 77 | 77 | 19712 | 9856 | 616 | 19250 | 630784 | 1182720 |
| 1 | 1 | 78 | 77 | 19712 | 9856 | 624 | 19250 | 638976 | 1182720 |

Jalur 77 RPC pada asumsi dua detik untuk penolakan menjadi 865,536 GB-s. Untuk gerbang gunakan skenario semua RPC 120 detik sebesar 1.182,72 GB-s. Beban lain maksimum 9.217,28 GB-s dan 79.923 RPC. Batas D1 tetap 86.400 baca dan 7.200 tulis. Bila pemisahan meter terbukti, pekerjaan lain maksimal 72.800 tulis D1. Tanpa bukti pemisahan gunakan juga 106.112 baca dan 17.056 tulis gabungan sehingga tersisa 3.893.888 baca dan 62.944 tulis untuk **seluruh** pekerjaan lain kedua layanan. Bukti tidak lengkap tetap BLOCK. Ringkasan ini mencakup A=1 dan B=1. Ganti angka menurut batas trafik yang dibuktikan.

Gunakan nilai lebih besar antara 276 dan pintu+RPC untuk Worker, serta antara 766.976 dan 8.192 per pintu untuk byte ingest. Tambahkan overhead nyata yang lebih tinggi atau blokir. Pengali B berlaku juga pada ruang jurnal selama sembilan tanggal. Sisihkan sedikitnya 16 MB termasuk indeks untuk objek dan 8 MB untuk D1. Asumsi 8 KiB ringkasan per RPC harus dibuktikan. Pemeriksaan CPU per eksekusi, kueri, subrequest, basis khusus, kelas, skrip dan Cron tidak bisa diganti dengan total harian. Ukuran, query dan CPU lain yang bersaing dalam satu invokasi memakai satuan per invokasi. Batas 128 SQL logis tetap berlaku pada tick termasuk konflik dan kegagalan. Tanpa pengaman meter runtime, batas belum terbukti.

Sembilan baris memakai plafon stres yang sama secara konservatif, termasuk H0/H8. Masukkan puncak v2, aplikasi lain, administrasi di luar amplop, pengulangan, migrasi, ekspor, sisa Cron dan deployment lama. Pengujian lokal memakai nilai sintetis. Pertahankan blokir jika beban baru muncul, jika pemutusan belum tuntas setelah H8 tanpa pembaruan bukti kapasitas, atau jika salah satu batas tidak dapat dipertahankan. Tidak ada reservasi fisik Cloudflare.

### Pengukuran ulang lokal

Jalankan node D07/measure.mjs. SQLite penjaga di Node dan D1 Miniflare pada pengukuran berpagar. Puncak SQL satu dan dua halaman masing-masing 84 dan 110. Total 1.344 dan 1.526. Tanpa pengikat jurnal 57 dan 75, total 777 dan 903. Satu baca sebelum dan sesudah admit serta baca balik tiap CAS menambah kueri. Profil berpagar dua halaman menyisakan 18 SQL logis sebelum batas. Biaya start, skema, pembacaan alat dan retry internal tidak tercakup. Jangan gunakan rumus normal PD8 sebagai pagu untuk implementasi baru. G6 memakai amplop stres terlepas dari rata-rata.

## FIX-004 · RA03 dan RA07 · Anggaran yang berlaku

Bagian ini mengganti angka biaya Guardian pada tabel historis PD8 dan PF6 di atas. Sumber eksekusi [capacity.mjs](../D07/capacity.mjs). Ulangi [alat ukur](../D07/measure.mjs) dan [pemeriksa tabel](offline/budget.py). LOCAL_ONLY, tanpa bukti tarif atau CPU cloud.

### Pengukuran SQLite per invokasi lokal

[Harness](../D07/guardian-meter.mjs) menjalankan kode jurnal dan mesin sesungguhnya pada DO SQLite workerd dengan D1 Miniflare terpisah. Alat menjumlahkan rowsRead dan rowsWritten setelah setiap kursor dihabiskan. Database diinisialisasi sebelum pengukuran slot. Satu SELECT singleton memakan satu baca. UPDATE RETURNING memakan dua baca dan satu tulis. Tagihan tidak bisa dihitung hanya dari jumlah hasil atau jumlah kueri. Respons penyedia, waktu, kunci dan kontrol sintetis. Tabel berisi baca / tulis Guardian.

| Jalur | 1 halaman | 2 halaman |
|---|---:|---:|
| PF6, satu tick normal | 300 / 52 | 392 / 68 |
| FIX-004, satu tick normal | 276 / 53 | 360 / 69 |
| Puncak tick tunggal saat jam maju di setiap sampel | 510 / 170 | 666 / 222 |
| Dua tick bersamaan, jumlah pasangan | 537 / 179 | 693 / 231 |
| Kedatangan 56, LIMIT | 39 / 13 | 39 / 13 |
| Kontrol biasa ke-17 ditolak objek | 1 / 0 | 1 / 0 |
| STOP | 4 / 1 | 4 / 1 |
| STOP baru setelah restart dan 90.001 ms | 4 / 1 | 4 / 1 |

Pengurangan berasal dari penggunaan hasil baca pemeriksaan yang sama untuk menyimpan niat, tanpa pengulangan SELECT. Acuan jam yang maju justru menambah penulisan. Uji stres menggerakkan jam Guardian 1 ms per pengamatan. Jam pilot uji tetap deterministik. Dua tick pada H2 diukur bersama dalam satu pemanggilan alat, bukan klaim biaya per RPC. Setelah 196 slot, 7 POST dan saldo sintetis 14, tambah duplikat H7 sampai LIMIT. Pada masing-masing profil, puncak ukuran body kontrol per awal hari H1–H7 adalah 267, 267, 268, 268, 268, 268, 268 byte. Setelah 16 kontrol, STOP dan pengulangan mencapai 1.041 dan 1.080 byte. Database lokal 8.192 byte. Pertumbuhan arsip lengkap, overhead fisik dan indeks produksi belum terukur.

### Batas analitis per RPC

- Maksimum delapan akses serial. Satu admit, satu pemilihan, empat mutasi per akses dan satu jalur penahanan menghasilkan paling banyak 35 mutasi dengan observer. Konflik tak terjelaskan ditahan tanpa retry pada jalur ini.
- Empat sampel Guardian per mutasi mencakup begin dan confirm beserta baca balik. Paling banyak 44 pemeriksaan primer mencakup 35 pembacaan awal, delapan final dan satu tambahan. Cadangan 46 pembacaan status mencakup empat saat pemilihan, lima per akses dan dua saat kegagalan.
- Total 4 × 35 + 44 + 46 = 230. Sediakan 26 unit tambahan untuk jalur gagal dan penguncian. Setiap unit dapat memerlukan satu SELECT dan satu UPDATE RETURNING. Amplop 256 unit berarti **768 baca dan 256 tulis**, mencakup 666/222 terukur. Penghitungan mengasumsikan singleton tanpa indeks tambahan atau pemindaian dan satu pemilik per giliran. Jika koefisien atau alur berubah, ukur dan hitung ulang sebelum START. Ini cadangan rekayasa, bukan jaminan platform.
- A tetap penolakan pintu saja. B tetap penolakan setelah mencapai objek. Cadangkan juga empat unit darurat. Hitung setiap RPC sebagai puncak meskipun penolakan terukur lebih ringan. Tiga profil pertama memasukkan E dan tidak memasukkan penolakan tambahan.

| RPC | Baca DO | Tulis DO | Baca gabungan 3Q | Tulis gabungan |
|---|---|---|---|---|
| 32 | 24576 | 8192 | 27120 | 8388 |
| 40 | 30720 | 10240 | 34008 | 10484 |
| 76 | 58368 | 19456 | 144768 | 26656 |
| 77 | 59136 | 19712 | 145536 | 26912 |

Stres B=1 menyisakan **3.854.464 baca dan 53.088 tulis gabungan** per UTC untuk semua beban lain termasuk PKI v2. Dengan pemisahan meter yang terbukti tetap periksa batas masing-masing, termasuk 72.800 tulis D1 lain. Batas RPC, durasi, CPU, ingest, Worker serta storage tetap mengikuti perhitungan FIX-06 di atas. Tidak ada perubahan sumber daya akun.

### Deklarasi START

Angka arrivals mewakili kapasitas kedatangan terikat. H1–H7 harus dapat menampung paling sedikit 28 slot, H0/H8 sedikitnya 16 kontrol + 4 darurat. Plafon 56, tail maksimum satu. Cadangan biaya tetap memakai stres penuh pada sembilan tanggal. Ukuran basis khusus yang sedang dipakai tidak bisa melampaui agregat D1. Semua batas lainnya tetap berlaku, termasuk proyeksi admin, ingress, durasi dalam mili-GB-s, kueri dan subrequest, logging, skrip, Cron, jumlah basis dan kelas. Keutuhan dan umur bukti tetap wajib.

Batas minimum matematis berbeda dari komitmen profil. Operasi berpagar normal membutuhkan 84 atau 110 SQL D1 dalam satu tick lokal. Amplop tunggal CONTRACT mengalokasikan 128 SQL logis per tick, 128 untuk tambahan admin dan 128 KiB untuk body, sesuai batas mesin. Cadangan SQLite 16 MB mencakup pertumbuhan dan indeks, serta harus menampung 8.192 × (7 × RPC + 2 × (20+B)) byte. Worker 8 ms dan objek 250 ms adalah alokasi stres per invokasi, bukan waktu CPU minimum yang diklaim terukur. Deklarasi di bawah komitmen itu tidak membiayai profil ini. Profil alternatif perlu batas eksekusi dan bukti terpisah. Fixture memakai 50.000 tulisan D1 lain untuk menyisakan ruang pada meter gabungan. Beban riil akun, durasi terburuk, pembatalan, pembatasan kueri runtime, taraf CPU dan Rp0 tetap NOT_VERIFIED.

## FIX-005 · Pengukuran perubahan bukti

Ulangi [measure](../D07/measure.mjs) dan [pemeriksaan](offline/budget.py). Normal 196 slot, satu dan dua halaman, D1 berpagar 84/110 SQL puncak, total 1.344/1.526. JSON 28.037/34.246 byte, masing-masing naik 17 byte dari RF6 karena batas pencatatan eksplisit. Tanpa saksi M11 57/75 SQL puncak, 777/903 total dan 26.747/32.956 byte. Temuan sengketa memakai segel yang sama. Ukuran tambahan tergantung isi bukti, batas 128 KiB tetap diperiksa saat mutasi.

DO SQLite tetap 276/53 dan 360/69 baca/tulis normal, 510/170 dan 666/222 pada stres. Arsip pasca-restart memakai satu SELECT primer D1 dan satu baca SQLite tanpa tulis pada jalur sehat. Ini operasi admin opsional yang harus masuk amplop kontrol dan kueri admin. Tidak ada RPC terjadwal baru. Biaya tambahan parsing, perbandingan teks kanonis dan validasi riwayat pada CPU produksi belum diukur. Cadangan FIX-004 768/256 per RPC tetap berlaku. G6 BLOCK, Rp0 NOT_VERIFIED.
