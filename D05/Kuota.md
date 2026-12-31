# Kapasitas Cloudflare Free · D05

**BLOCK untuk kapasitas aktual dan biaya.** Pemeriksaan dokumentasi publik 31 Desember 2026 UTC. Belum ada akses dashboard, rincian paket, tagihan, pembatasan akun atau bukti sisa kuota. Semua angka Free berlaku jika akun memang Free. Tidak ada pembuktian Rp0.

## Batas publik dan alokasi pilot

| Sumber daya | Batas Free | Kebutuhan terencana |
|---|---:|---|
| Workers | 100 per akun | Satu Worker baru, maksimal 99 lain sebelum penambahan. |
| Cron Triggers | 5 per akun | Dua ekspresi memakai 40% kapasitas. Maksimal tiga ekspresi lain pada akun. OFF D05 memakai nol. |
| Request Worker | 100.000 per hari, reset 00.00 UTC | 4 per hari atau 0,004%, 28 selama H1–H7. Sisakan paling sedikit empat per hari, lebih untuk duplikasi. |
| CPU | **10 ms per pemicu** | 40 ms/hari dan 280 ms/7 hari hanya jumlah batas empat dan 28 eksekusi. Tidak dapat dipindahkan antar pemicu. |
| Waktu berjalan cron | 15 menit per eksekusi | Tiga timeout HTTP masing-masing 8 detik memberi anggaran tunggu HTTP hingga 24 detik bila dijumlahkan, di luar D1. CPU, waktu tunggu, dan durasi total berbeda. |
| Subrequest eksternal | 50 per pemanggilan | Maksimal tiga per pemicu, 6% batas, tanpa mengikuti redirect. |
| Layanan internal dan D1 | 1.000 per pemanggilan | Puncak 12 panggilan D1 atau 1,2%. Satu batch dihitung satu panggilan. Bahkan penjumlahan konservatif 12 + 3 hanya 15. |
| D1 baca | 5.000.000 baris/hari | Cadangan perencanaan 2.112/hari, sekitar 0,0423%. |
| D1 tulis | 100.000 baris/hari | Cadangan perencanaan 96/hari, 0,096%. |
| D1 jumlah dan ukuran | 10 basis per akun, 500 MB per basis, 5 GB agregat | Satu basis khusus, maksimal sembilan basis lain. Sisakan setidaknya 1 MB untuk pilot sebagai asumsi awal, lalu periksa ukuran aktual termasuk indeks. |

Dua ekspresi `10 4,6,7 * * *` dan `30 5 * * *` menghasilkan empat eksekusi sehari. Jika lupa menghapusnya, hitung 120 per 30 hari atau 124 per 31 hari, sekalipun MODE sudah OFF. Subrequest dari Worker tidak menambah hitungan request masuk. Pembacaan D1 lewat dashboard atau CLI tetap mengonsumsi kuota baris. Batas harian D1 Free direset 00.00 UTC. Saat habis, kueri dapat gagal dan operasi dapat tertahan.

## Pengukuran lokal

[Hasil asli](tests.txt) dari dua minggu sintetis independen dengan 28 pemicu per skenario, tanpa memasang cron. Setiap jalur mencatat tujuh MATCH, tujuh POST, 14 poin internal dan nol permintaan H8. Dalam skenario pemulihan tiap hari, GET awal gagal 503 setelah 1 ms, GET setelah POST di slot kedua juga gagal, 06.10 masih PAUSED dan 07.10 memulihkan ACK. Tidak ada pengulangan POST.

| Periode | GET / POST | Panggilan D1 / SQL | Baris baca / tulis |
|---|---:|---:|---:|
| Normal H1–H7 | 14 / 7 | 168 / 203 | 563 / 64 |
| Pemulihan H1–H7 | 28 / 7 | 189 / 238 | 691 / 106 |
| Puncak harian normal | 2 / 1 | 24 / 29 | 101 / 10 |
| Puncak harian pemulihan | 4 / 1 | 27 / 34 | 122 / 16 |
| Puncak per pemicu di kedua skenario | 2 / 1 | 12 / 17 | 65 / 10 |
| Skema baru, sekali | 0 / 0 | 1 / 3 | 3 / 7 |
| Tujuh pemeriksaan akhir hari | 0 / 0 | 7 / 21 | 42 / 0 |

Puncak adalah maksimum per kolom. Penghitung menjumlahkan metadata D1 atas pernyataan, termasuk dalam batch. Dengan skema dan tujuh pembacaan, normal menjadi **608 baca / 71 tulis**, pemulihan **736 baca / 113 tulis**. Keduanya belum mencakup STOP dan inspeksi tambahan H8. Ukuran logis `size_after` adalah 20.480 byte setelah skema dan pada akhir H7 di kedua simulasi. Cadangan 1 MB sekitar 49 kali ukuran emulator, bukan jaminan fisik. Waktu proses Node dan latensi emulator tidak mengukur CPU tertagih Workers.

## Estimasi terburuk bersyarat

Asumsi satu penulis, satu D1 khusus, empat pemicu tepat per tanggal, tidak ada request publik, data paling banyak tujuh tanggal dan tanpa perubahan kode.

- Setiap pemicu bisa melakukan satu GET, ditambah paling banyak satu GET tambahan untuk satu POST sah per tanggal. Batas longgar adalah 5 GET + 1 POST per hari, 35 GET + 7 POST selama tujuh hari. Per pemicu paling banyak GET–POST–GET. Jeda dapat mengurangi jumlah ini. Tanpa batas duplikasi pemicu tidak ada batas total yang dapat dijamin.
- Mengalokasikan jalur terpanjang 12 panggilan dan 17 pernyataan pada **setiap** pemicu memberi 48/68 per hari dan 336/476 selama tujuh hari, sebelum aktivitas operator. Operasi batch tetap menyumbang baris aktual termasuk indeks.
- Untuk anggaran konservatif, diasumsikan 512 baris baca dan 20 tulis per pemicu, dibanding puncak lokal 65/10. Tambahkan 64 baca dan 16 tulis per hari untuk skema, pemantauan, STOP dan pemeriksaan. Maka empat pemicu membutuhkan 2.112/96 per hari. Total H0–H8 termasuk sembilan hari cadangan administrasi adalah 14.912/704. Ini asumsi perencanaan, bukan batas keras mesin D1. Untuk delapan pemicu per hari akibat duplikasi, cadangkan 4.160/176 dan delapan request per hari. Hitung ulang bila volume berubah.
- CPU produksi **BELUM DIUJI**. Ukuran respons nyata dan biaya parsing belum diketahui. Satu eksekusi >10 ms berisiko berhenti di tengah operasi walau rerata rendah. Pemeriksaan kapasitas memerlukan bukti beban sebanding dan hasil per eksekusi atau pengujian terpisah yang diizinkan. Jangan memperlakukan batas durasi 15 menit sebagai batas CPU.

## Bukti akun untuk Dev Lead

Minta catatan tersanitasi bertanggal dari pemilik. Jangan mencantumkan ID akun, kunci, token atau header. Nilai kosong bermakna belum diketahui.

1. Verifikasi paket Workers Free, status billing, produk tambahan, kuota khusus, sisa Workers dan dua slot cron. Periksa semua Worker, lingkungan lain dan pekerjaan terjadwal. Tidak ada peningkatan paket otomatis yang disetujui.
2. Kumpulkan puncak harian beberapa hari sebanding, penggunaan UTC berjalan serta proyeksi pekerjaan lain sampai H8. Pada skenario empat pemicu, batas aritmetis beban lain adalah 99.996 request, 4.997.888 baris baca dan 99.904 tulis per hari. Sisakan margin untuk lonjakan dan uji sensitivitas delapan pemicu. Angka ini bukan penggunaan akun yang teramati.
3. Periksa jumlah basis, penyimpanan agregat termasuk indeks, ukuran D1 khusus, serta metrik CPU per pemicu, P99 dan kejadian Exceeded CPU / Resources. P99 saja tidak menjamin semua eksekusi aman. Jika tidak dapat ditunjukkan, pertahankan BLOCK. Periksa tarif operator Digital Baseline terpisah.

## Sumber primer

Bagian berikut ditinjau dari [snapshot resmi dan hash](sources.tsv) pada 31 Desember 2026. URL dokumentasi kanonis disertakan untuk pemeriksaan ulang.

- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) — Account plan limits, CPU time, Duration, Daily requests, Subrequests. [Pricing](https://developers.cloudflare.com/workers/platform/pricing/) — Workers, catatan 1 dan Example 3 untuk cron.
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) — tabel Free dan Batch limits. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) — Billing metrics, Definitions dan FAQ. [Tabel harga pada revisi yang diperiksa](https://github.com/cloudflare/cloudflare-docs/blob/210b0049bf37704aa47e8f3b156f1bc121e2e11c/src/content/partials/workers/d1-pricing.mdx).
- [Workers metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/) — CPU time, Invocations dan Errors by outcome. [D1 metrics](https://developers.cloudflare.com/d1/observability/metrics-analytics/) — Row counts dan View metrics in the dashboard.
