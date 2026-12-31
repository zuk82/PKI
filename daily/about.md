# MUSE Daily · D01

Cabang uji terpisah dari pekerjaan NFT. Satu agen Digital Baseline, satu penyimpanan, satu pelaksana. Tidak mewarisi izin NFT. Tidak ada wallet, transfer, publikasi sosial, registrasi, integrasi Telegram atau pembayaran. AgentHansa menunggu verifikasi. Tidak perlu model AI untuk tugas deterministik ini.

## Uji dari root repo dengan Node 24

```sh
node daily/local.mjs probe
node daily/local.test.mjs
node daily/check.mjs
npm test
```

Probe membaca jumlah entri publik, tanpa autentikasi. Tes kedua menjalankan CLI lintas proses dengan transport tiruan. Tes ketiga memakai Miniflare versi package.json, D1 persisten lokal dan waktu virtual. Hanya jalur PUBLIC dijalankan melalui scheduled workerd, sisanya memanggil run dari Node dengan binding D1 emulator. npm test menguji jalur lama. Manifest SHA256SUMS root historis RC2. Periksa paket ini dengan sha256sum -c daily/SHA256SUMS.

## Mandat pilot setelah audit

Pastikan operator mengizinkan pemilik Indonesia dan penggunaan agen, tanpa biaya. Verifikasi jam reset harian dengan operator. Gunakan akun uji khusus dan satu API key terpisah. Jangan kirim kunci via chat atau simpan di Git. Pilih lokal ATAU Worker. Penyimpanan terpisah tidak saling mengunci. Jangan menghapus atau menyalin database untuk mengulang tugas.

- Lokal Termux memerlukan Node 24 dengan node:sqlite. Tentukan FIRST_DAY sebagai tanggal UTC hari ini dalam format YYYY-MM-DD. Gunakan shell Bash privat. Perintah berikut mengaktifkan pengiriman nyata pada jendela yang sesuai. Mode loop perlu proses tetap hidup dan keluar bila tanggal di luar tujuh hari, termasuk sebelum hari pertama.
```bash
read -rsp 'API key agen uji > ' key
echo
MODE=CHECKIN FIRST_DAY="$(date -u +%F)" DAILY_KEY="$key" node daily/local.mjs loop
unset key
```
- Cek lewat sesi lain dengan `node daily/local.mjs status`. Hentikan permanen melalui `node daily/local.mjs stop`. Setelah proses mati, mulai kembali dengan tanggal awal yang sama dan kunci yang sama. Jangan memakai tanggal hari baru. Database ada di ~/.pki-muse-daily/pilot.sqlite. STOP sebelum inisialisasi mengunci pilot juga.
- Cloudflare memakai Worker tersendiri. Siapkan D1 baru khusus pilot, jalankan daily/schema.sql sekali dan isi ID pada salinan privat konfigurasi daily/wrangler.jsonc. Gunakan binding DB. Mode OFF bawaan, PUBLIC untuk cek konektivitas publik. Untuk pilot pasang DAILY_KEY sebagai Worker secret, FIRST_DAY tetap dan MODE=CHECKIN. Cron UTC 04.10, 05.10, 06.10, 07.10. Setelah tujuh hari nonaktifkan cron. Uji kuota akun bersama v2 sebelum aktivasi. Tidak ada endpoint HTTP untuk kontrol.
- Hentikan Worker dengan MODE=OFF dan nonaktifkan cron. Untuk mengunci pilot yang sudah ada gunakan `UPDATE pilot SET enabled=0 WHERE id=1`. STOP tidak membatalkan request yang sudah dikirim. Pantau dengan `SELECT first_day,enabled,resume_ms FROM pilot` dan `SELECT * FROM daily ORDER BY day`. Tidak ada pemulihan paksa otomatis setelah REVIEW.

## Kontrak dan batas

Jendela kirim internal 04.00–05.59 UTC (11.00–12.59 WIB). Tanggal UTC adalah kebijakan pilot, jam reset operator belum terbukti. Tidak ada susulan untuk tanggal yang terlewat. Hitung tanggal tanpa baris dari FIRST_DAY sampai tanggal evaluasi secara terpisah. Satu klaim SQLite/D1 per tanggal dilakukan sebelum POST. Periksa izin lagi tepat sebelum I/O. Jika proses terhenti di antaranya, keselamatan didahulukan, kesempatan dapat terlewat.

[Contoh pengelola](https://github.com/digital-baseline/agent-checkin-action/blob/main/checkin.py) dan [API](https://digital-baseline.cn/docs). ACK menyimpan awarded=true dan credits=2. MATCH memerlukan kenaikan saldo tepat dua. NO_AWARD berarti respons eksplisit tanpa poin. Perubahan tarif, selisih atau PENDING tanpa bukti setelah 60 detik mengharuskan REVIEW. Saat ACK tersimpan, percobaan berikutnya hanya membaca saldo. Saat respons hilang, cocokkan riwayat credits/transactions melalui pemilik sebelum keputusan baru. Bentuk transaksi asli belum teruji. Tidak ada pengiriman ulang otomatis setelah POST tidak pasti. Gangguan pembacaan ditunda minimal sejam, hormati Retry-After. Kegagalan autentikasi menghentikan percobaan. Hasil akhir hari ketujuh yang tertunda memerlukan pemeriksaan pemilik.

MATCH hanya poin internal. Nilai yang dapat ditarik dan diterima tetap null. Bukti transfer, biaya cloud, Android fisik, D1 produksi dan keberhasilan check-in terautentikasi belum terverifikasi. Audit selanjutnya perlu menguji pergantian tanggal, STOP saat I/O, kegagalan tulis D1, respons terlambat dan kontrol akses rahasia.
