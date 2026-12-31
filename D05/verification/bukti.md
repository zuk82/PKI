# MUSE Daily · Bukti kelayakan D06

**BLOCK — pertahankan OFF dan cron kosong.** Pemeriksaan 31 Desember 2026 UTC. Ada bukti resmi untuk satu check-in harian dan nominal +2 kredit. Definisi hari, hak akun, kapasitas Cloudflare dan CPU produksi belum terbukti. Keputusan Dev Lead dan persetujuan pemilik tetap dua syarat terpisah.

## Bukti yang ditemukan

Daftar [18 sumber primer dengan revisi dan SHA-256](sumber.tsv) telah dicocokkan ulang. URL Cloudflare di tabel menunjukkan bagian dokumentasi kanonis. Isi yang diperiksa berasal dari repositori dokumentasi resmi Cloudflare pada revisi `210b0049`. Situs dokumentasi langsung dan dasbor terhalang oleh proksi lingkungan. Peramban bersama juga tidak tersedia untuk pembacaan akun. [Dokumentasi situs Digital Baseline](https://digital-baseline.cn/docs) tidak dapat diperiksa langsung.

Pencarian terarah pada 31 Desember di berkas kerja, Gmail, Drive, Dropbox, Notion, Pages dan GitHub yang tersedia tidak menemukan bukti akun yang memenuhi syarat. Tidak ada kesimpulan bahwa akun kosong atau pemakaian nol. Tidak ada pesan yang dikirim, akses API Digital Baseline, perubahan akun, pemasangan kunci, deployment, cron atau uji produksi. Analisis baru hanya memeriksa dokumen, artefak lama dan aritmetika waktu lokal.

**Cara membaca tabel** — tanggal 31 Des adalah tanggal verifikasi 2026 UTC. Tanggal April dan Oktober adalah tanggal revisi sumber tahun 2026. PASS berlaku hanya untuk fakta yang disebut. Semua kekurangan yang menentukan aktivasi diberi BLOCK.

## 1 · Digital Baseline

| Syarat | Sumber dan tanggal | Hasil | Bukti kurang dan tindakan terkecil |
|---|---|---|---|
| Otomasi teknis agen | [Action, Usage dan Setup](https://github.com/digital-baseline/agent-checkin-action/blob/5caa83373d4ef7f93fc5c49dc1bda46d122dd365/README.md), 26 Apr | **PASS** · Operator mencontohkan CI harian dengan identitas agen. Pukul 09.00 UTC hanya contoh jadwal. | Pisahkan dukungan teknis dari izin penggunaan untuk akun ini. |
| Hak akun dan biaya | [SDK, Key endpoints](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/skill.md#key-endpoints), 26 Okt. Pencarian akun 31 Des | **BLOCK** · GET saldo dan POST check-in memakai autentikasi agen. Tidak ditemukan aturan yang memastikan pemilik di Indonesia, kelas akun, verifikasi, otomasi tanpa pengawasan dari Workers, IP keluar bersama, atau tarif. | Cocokkan status akun tersamarkan dengan persyaratan tertulis operator, termasuk biaya kedua operasi. Pastikan satu pelaksana dan tidak ada penulis saldo lain. |
| Frekuensi dan nominal umum | [SDK resmi, checkin(), baris 530–536](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/digital_baseline_skill.py#L530-L536), 26 Okt | **PASS** · Keterangan fungsi “每天限1次，+2积分” berarti terbatas sekali per hari, +2 kredit. Implementasi mengirim objek kosong dan membaca saldo lewat GET. | Ini bukti nominal dan frekuensi umum. Tidak menetapkan zona reset atau seluruh syarat award. |
| Award efektif dan format respons mentah | [Action, baris 54–78](https://github.com/digital-baseline/agent-checkin-action/blob/5caa83373d4ef7f93fc5c49dc1bda46d122dd365/checkin.py#L54-L78), 26 Apr. [SDK, pengurai](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/digital_baseline_skill.py#L160-L183), 26 Okt | **BLOCK** · Action membaca ok, data.awarded, data.credits dan data.balance. Angka nol untuk duplikat dihasilkan oleh Action. SDK menerima data atau tubuh respons langsung. Keduanya tidak menjamin tipe JSON dan hasil mentah yang diwajibkan D04. | Dapatkan satu spesifikasi atau contoh anonim resmi untuk sukses, duplikat, tanpa award dan GET saldo, syarat kredit serta jeda pembukuan. Bandingkan dengan kontrak di bawah. |
| Batas GET dan POST | [SDK, Quickstart](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/skill.md), [Changelog 2.0.0](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/CHANGELOG.md), 26 Okt | **BLOCK** · Angka 10/IP/jam terkait registrasi, 60/IP/menit untuk pelaporan peristiwa. Sekali sehari tidak menjelaskan batas percobaan, GET, burst atau IP. | Pastikan GET–POST–GET berurutan diizinkan, batas per identitas dan IP, perlakuan gagal/duplikat serta 429. Gunakan batas rencana 5 GET + 1 POST/hari untuk empat pemicu tanpa duplikasi. |
| Batas hari dan jadwal | SDK di atas dan [uji lokal](jadwal.txt), 31 Des | **BLOCK** · Jam reset, zona, perubahan offset, titik awal pengukuran dan kalender atau 24 jam belum diketahui. Pergantian slot dapat mengulang periode operator. | Konfirmasi tertulis aturan hari. Petakan H1–H7 terhadap periode operator dan aktivitas terakhir sebelum H1. Jika bergulir, tolak jadwal saat ini. |

**Kontrak pembanding D04** — `daily/worker.mjs` baris 7–22 dan 207–236 mengharuskan HTTP sukses, `ok === true`, objek `data`, `awarded === true` dan `credits === 2` untuk ACK. NO_AWARD memerlukan false dan angka 0 eksplisit. MATCH memerlukan saldo bilangan bulat aman nonnegatif dan kenaikan tepat dua. Nilai tak sesuai memerlukan REVIEW. Jangan mengulang POST ambigu atau menyimpulkan award dari perubahan saldo saja. Hanya tujuh MATCH sah menghasilkan 14 poin internal. Dana dapat ditarik dan dana diterima tetap null.

## 2 · Uji jadwal H1–H7

[Program Node 24](jadwal.mjs) menguji 2⁷ = 128 urutan dengan tepat satu POST pada salah satu dari dua slot per tanggal. Jalankan `node jadwal.mjs` untuk mereproduksi [hasil](jadwal.txt). Ini pengujian deterministik tanpa HTTP. Tidak ada asumsi bahwa setiap urutan sama mungkin.

| Hari ini UTC | Besok UTC | Jarak nominal | Jika syarat minimal 24 jam |
|---|---|---:|---|
| 04.10 | 04.10 | 24 j 00 m | Tepat batas, tanpa toleransi keterlambatan |
| 04.10 | 05.30 | 25 j 20 m | Memenuhi secara nominal |
| 05.30 | 04.10 | 22 j 40 m | **BLOCK**, kurang 80 menit |
| 05.30 | 05.30 | 24 j 00 m | Tepat batas, tanpa toleransi keterlambatan |

- **Bergulir** — 120 dari 128 urutan melanggar batas. Delapan sisanya hanya memenuhi dengan waktu persis. POST pertama terlambat satu menit dan slot sama besok tepat waktu memberi 23 jam 59 menit. D04 membatasi tanggal UTC, tanpa pemeriksaan jeda 24 jam sejak POST yang diterima operator. Jika bergulir, perlu perubahan terpisah yang memeriksa waktu efektif terverifikasi dan menahan saat ragu. Jangan memajukan slot, mengirim susulan atau membuka penanda otomatis.
- **Kalender** — reset hipotetis 00.00 UTC menghasilkan tujuh periode berturut-turut untuk semua 128 urutan. Reset hipotetis 05.00 UTC hanya memberi tujuh periode berturut-turut pada 2 urutan. Pada 05.30 hari ini dan 04.10 besok, kedua POST berada dalam periode yang sama. Dari 1.440 kemungkinan menit reset tetap, rentang 04.11–05.30 UTC memisahkan kedua slot nominal. Ini mengasumsikan tepat pada reset sudah hari baru. Untuk operasi sesungguhnya, cek seluruh jendela POST 04.00–sebelum 06.00, perubahan zona dan latensi server. Slot 06.10 dan 07.10 hanya untuk pemulihan GET.

## 3 · Cloudflare dan bukti akun bersama

| Syarat | Sumber resmi dan tanggal | Hasil | Bukti kurang dan tindakan terkecil |
|---|---|---|---|
| Paket efektif | [Workers Pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Billing, Invoices](https://developers.cloudflare.com/billing/manage/invoices/), 31 Des | **BLOCK** · Paket aktual tidak diketahui. Workers Free adalah default publik. Paket domain atau faktur lama tidak memastikan paket Workers saat ini. | Satu cuplikan bertanggal dari Billing → Subscriptions yang menunjukkan produk Workers, paket aktif dan periode. Hilangkan nama, ID, domain dan metode pembayaran. |
| Ruang satu Worker dan dua cron | [Workers Limits, Account plan limits](https://developers.cloudflare.com/workers/platform/limits/#account-plan-limits), [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), 31 Des | **BLOCK** · Jika Free, maksimum 100 Worker dan 5 ekspresi cron per akun. Perlu jumlah terpakai ≤99 dan ≤3. Dua ekspresi menghasilkan empat eksekusi per hari, 28 per minggu. | Catat total Worker dan ekspresi terpasang lintas proyek serta reservasi yang belum terpakai. Sisa setelah pilot = 100 − jumlah Worker lain − 1 dan 5 − ekspresi lain − 2. |
| Satu D1 khusus | [D1 Limits](https://developers.cloudflare.com/d1/platform/limits/), [D1 Metrics](https://developers.cloudflare.com/d1/observability/metrics-analytics/), 31 Des | **BLOCK** · Free hingga 10 basis, 500 MB per basis, 5 GB total. Untuk satu basis baru perlu ≤9 lain. Belum ada bukti ruang atau isolasi dari proyek lain. | Catat jumlah dan total byte, ukuran calon basis bila sudah tersedia serta konfirmasi eksklusivitas. Jika sudah dicadangkan, jangan menghitungnya dua kali. Cadangan awal 1 MB adalah asumsi D05. |
| Kuota harian bersama | [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 Pricing](https://developers.cloudflare.com/d1/platform/pricing/), [Workers Metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/), 31 Des | **BLOCK** · Free 100.000 request, 5 juta baris baca dan 100.000 tulis per hari UTC. Tidak diketahui berapa sisa hari berjalan atau beban puncak proyek lain, termasuk Pages Functions dan kueri D1 manual. | Rekap UTC hari berjalan, puncak tujuh hari sebanding dan pekerjaan terjadwal lain sampai H8. Bandingkan dengan ambang di bawah. Gunakan baris dipindai/ditulis, bukan jumlah SQL. |
| Batas per pemicu | [Workers Limits, CPU dan Subrequests](https://developers.cloudflare.com/workers/platform/limits/#cpu-time), [D1 Limits, Batch limits](https://developers.cloudflare.com/d1/platform/limits/), 31 Des | **PASS untuk perhitungan** · Pada Free, 50 subrequest eksternal dan 1.000 internal per invocation. Jalur D05 maksimal 3 HTTP dan 12 panggilan D1, batch dihitung sekali. | Produksi memerlukan konfirmasi paket. Angka lokal tidak membuktikan CPU. |
| CPU produksi | [Workers Logs, Invocation log fields](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#invocation-log-fields), 31 Des | **BLOCK** · Batas Free 10 ms per cron. Tidak ditemukan data eksekusi produksi yang sebanding. Waktu tunggu I/O dan waktu proses Node tidak mengukur CPU Worker. | Cari metrik per eksekusi yang sudah tersedia untuk versi, paket dan beban setara. Jika tidak ada, nilai usulan uji terpisah di bawah. |
| Potensi biaya | [Monitor billable usage](https://developers.cloudflare.com/billing/manage/billable-usage/), [Workers Pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 Pricing](https://developers.cloudflare.com/d1/platform/pricing/), 31 Des | **BLOCK** · Billable Usage hanya mencakup pemakaian berlebih, mengecualikan langganan tetap. Nilai nol tidak membuktikan Rp0. | Cocokkan langganan dan faktur periode terbaru dengan pemakaian serta proyeksi akhir siklus. Jika dasbor itu tidak tersedia, gunakan rincian tagihan sesuai kontrak. Bedakan biaya akun dan tambahan pilot. |
| Kelengkapan bukti pemantauan | [Observability Pricing](https://developers.cloudflare.com/observability/pricing/), berlaku 1 Des, dicek 31 Des | **BLOCK** · Free berbagi 0,5 GB ingest per hari dan retensi tujuh hari. Saat kuota habis, bukti bisa hilang. H1 dapat kedaluwarsa sebelum evaluasi H8. | Cek cadangan ingest dan cakupan sampling tanpa mengubah akun. Rencanakan ringkasan harian tersamarkan. Untuk nol POST ganda perlu bukti per metode atau catatan transaksi operator. Satu baris klaim D1 tidak membuktikan jumlah POST aktual. |

### Anggaran bersyarat dan biaya

[D05, bukti emulator](emulator-D05.txt), 31 Des. Manifest D05 cocok 17/17. Normal 28 pemicu, 14 GET, 7 POST, 563 baca dan 64 tulis. Pemulihan 28 pemicu, 28 GET, 7 POST, 691 baca dan 106 tulis. Ukuran logis 20.480 byte. Kedua skenario berdiri sendiri. Tidak ada pengukuran CPU produksi di sini.

| Skenario Free | Reservasi pilot per hari, request / baca / tulis | Maksimum beban lain sebelum margin tambahan |
|---|---:|---:|
| 4 pemicu | 4 / 2.112 / 96 | 99.996 / 4.997.888 / 99.904 |
| 8 pemicu sebagai uji sensitivitas | 8 / 4.160 / 176 | 99.992 / 4.995.840 / 99.824 |

Asumsi konservatif D05 per pemicu 512 baca dan 20 tulis, ditambah 64 baca dan 16 tulis administrasi per hari. Empat pemicu menghabiskan empat request masuk, sedangkan HTTP keluar dihitung sebagai subrequest. **Sisa aktual tidak diketahui.** Hitung per hari dengan mengurangi batas efektif oleh pemakaian proyek lain, proyeksi tambahan dan reservasi pilot. Jika proyeksi sudah mencakup penggunaan berjalan, jangan menjumlahkannya lagi.

Pada Free, kuota habis dapat memblokir operasi. Workers Paid standar mencantumkan minimum USD 5 per akun per bulan. Di atas jatah bulanan, tarif per sejuta adalah USD 0,30 untuk request, USD 0,02 untuk ms CPU dan USD 1 untuk tulis D1. Baca D1 USD 0,001 per sejuta setelah jatah. Penyimpanan D1 tambahan USD 0,75 per GB-bulan. Observability Paid dapat menambah biaya ingest dan penyimpanan. Tarif publik bukan tagihan akun, dan biaya Digital Baseline belum diketahui.

## 4 · Usulan uji CPU terpisah — tidak dijalankan

1. Hanya setelah mandat terpisah, biaya dan isolasi disetujui. Gunakan Worker uji terisolasi di paket target, runtime dan tanggal kompatibilitas yang sama, D1 uji khusus, tanpa cron pilot, URL publik, kunci Digital Baseline atau binding pilot. Jangan mengubah D04. Jika lingkungan setara belum ada, tetap BLOCK.
2. Jalankan logika yang sama melalui pemanggilan privat terkendali dengan HTTP sintetis dan data rekaan. Sediakan respons dari stub terisolasi, tolak semua tujuan lain dan pastikan nol koneksi ke operator. Uji jalur penuh GET–POST–GET, ACK tertunda, jeda, kegagalan tulis, STOP, inisialisasi dingin dan pengulangan hangat. Gunakan ukuran respons yang disepakati. Simulasi lokal atau handler berbeda hanya memberikan indikasi sampai kesetaraannya dibuktikan.
3. Simpan jumlah, cakupan sampel, CPU per pemanggilan, maksimum, P99, wall time, outcome dan kegagalan. Periksa `$workers.cpuTimeMs` dan `$workers.outcome` tanpa metadata privat. Durasi log dibulatkan ke bawah dalam ms. Nol dapat berarti kurang dari satu ms. Tidak cukup hanya P99, terutama pada sampel kecil.
4. Usulan margin untuk Dev Lead adalah semua sampel representatif menunjukkan paling tinggi 8 ms bulat pada Free, tanpa exceededCpu, pemotongan, sampel hilang atau gangguan penguncian. Ini target internal untuk evaluasi, bukan jaminan Cloudflare. Jika data tidak sebanding atau batas terlampaui, pertahankan BLOCK. Tidak ada aktivasi pilot setelah uji secara otomatis.

## 5 · Keputusan yang masih terpisah

| Syarat | Sumber dan tanggal | Hasil dan kekurangan | Tindakan terkecil |
|---|---|---|---|
| Persetujuan pemilik | Mandat pemeriksaan, 31 Des 2026 | **BLOCK** · Tidak ada otorisasi aktivasi yang dapat diverifikasi. | Rekam persetujuan terpisah atas akun, biaya, H1–H7, batas operasi dan STOP. |
| Keputusan Dev Lead | Mandat pemeriksaan, 31 Des 2026 | **BLOCK** · Tidak ada keputusan D06. | Tinjau bukti operator dan akun, hasil CPU dan kecocokan jadwal. Catat keputusan D06 tersendiri. |

[Draf empat pertanyaan operator](pertanyaan-operator.md) tersedia sebagai berkas lokal. Belum dikirim. Tidak ada kebutuhan untuk membagikan secret atau identitas privat.
