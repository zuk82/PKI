# PKI v3 RC2 · Paket pemeriksaan independen

Baseline RC1 `d732f17ebbd8c3c39b07a54bb70550c1d507a247`. Catat SHA cabang rc2 sebelum memulai. Tujuh bidang berikut adalah pembagian yang disarankan, belum ada putusan auditor. Audit pada salinan terisolasi, data sintetis dan jaringan tiruan. Jangan membuat deployment, memasang webhook sungguhan atau menyambungkan wallet untuk reproduksi.

## Tujuh bidang pemeriksaan

| Auditor | Kode dan fokus | Uji yang perlu ditambahkan secara independen |
|---|---|---|
| 1 · Integrasi dan sumber F/M | observer, worker, ledger | Perubahan urutan kiriman, dua penerbit dengan nama sama, skema feed rusak, hilangnya revisi, hak baca, peralihan origin |
| 2 · Klasifikasi E/G | policy, assessment | Korpus multibahasa terpisah, biaya tanpa unit, waktu UTC, konflik harga dan hak fase, klaim prakontrak palsu, alias UNX |
| 3 · Otoritas H | gate, trials, worker, control.py | Pemisahan owner dan partner, epoch, replay, batas mandat, STOP di tengah operasi, hasil tidak pasti dan pergantian akun |
| 4 · Formulir I/J | forms, check-forms, assessment | Pengujian buta pada struktur baru, perubahan tujuan tombol, persetujuan tersembunyi, kolom tambahan, pemisahan label dan otorisasi |
| 5 · Memori K | schema, ledger, assessment | Silsilah data, manipulasi cache, pembatalan setelah pemeriksaan, pengaruh umpan balik yang dicabut, isolasi hak akses dan privasi log |
| 6 · Keandalan A–D/L | agents, cycle, observer, schema | Race, hilang cron, transisi hari UTC, retry, pemulihan START, konsumsi CPU, penyimpanan, kelaparan sumber dan jumlah peluang luput |
| 7 · Reproduksi dan produk | seluruh pohon, UI, kontrol Android | Bandingkan SHA, uji tanpa koneksi, aksesibilitas layar kecil, biaya gabungan v2, kelayakan sumber dan ketepatan klaim |

Minta tiap pemeriksa mencatat versi lingkungan, langkah reproduksi, ekspektasi, hasil, bukti, keparahan, cakupan yang tidak diuji dan rekomendasi untuk simulasi serta observasi secara terpisah. Uji keberhasilan yang sama tidak menggantikan pengujian negatif.

## Reproduksi

1. Gunakan salinan bersih. Jalankan `sha256sum -c SHA256SUMS.txt` dari root. Manifest tidak mencakup dirinya sendiri. Gunakan Git untuk mendeteksi file tambahan. Bandingkan dokumentasi lama melalui `git show d732f17:about.md`.
2. Dengan Node 24 jalankan `npm test` dan `npm run demo`. Tes inti tidak memerlukan paket npm tambahan. test.txt berisi hasil reporter spec tanpa waktu. Bandingkan perilaku, bukan urutan eksekusi.
3. Untuk pengujian opsional, sediakan versi devDependencies di package.json di salinan uji, misalnya lewat `npm install --ignore-scripts --no-package-lock`. Instalasi awal mengambil dependensi dari registry. Versi transitif belum dikunci. Lingkungan rujukan menggunakan Linux, Node 24.22.3, Chromium 156 dan Python 3.
4. Jalankan `npm run emulator`. check-d1 menguji skema dua kali dan gerbang simulasi. check-worker menjalankan modul Worker di workerd dengan binding D1 emulator, kunci sementara dan satu GET ke jawaban tiruan. Tidak ada akses akun Cloudflare.
5. Dengan Chromium lokal jalankan `CHROMIUM=/usr/bin/chromium npm run browser`. check-forms menguji template sintetis tanpa navigasi dan membandingkan FormData. Ringkasan JSON keluar di stderr dan tabel TSV di stdout. check-ui menguji HTML offline. Untuk membangun ulang HTML, sediakan pandoc serta BeautifulSoup untuk Python dan jalankan `python3 tools/lab.py`.
6. Periksa CLI dengan `python3 tools/control.py --help`. CLI ini terpisah dari perintah pki v2. Belum ada pengujian terhadap perangkat Android nyata. Penggunaan perintah dengan host mengirim permintaan dan tidak diperlukan untuk audit offline.

## Kontrak observasi untuk uji terisolasi

- Contoh wrangler.example.jsonc tidak aktif. Gunakan binding DB terpisah, skema baru, dua secret acak berbeda OWNER_SECRET dan PARTNER_SECRET masing-masing minimal 32 karakter, tidak ada API Token administrasi di runtime. Jangan berbagi kunci. Akses eksternal memerlukan tinjauan terpisah. Jangan mengganti mitra atau kunci tanpa mempertimbangkan versi, cakupan, dan pemisahan data. Satu identitas mitra per DB.
- Hanya POST /control dan POST /signal. Tanda tangan HMAC SHA-256 dalam hex kecil melalui X-Signature atas byte UTF-8 dari empat bagian berurutan yang dipisah LF tunggal tanpa LF tambahan, yaitu path, X-Time (13 angka milidetik UTC), X-Nonce (32 digit hex kecil), dan badan JSON persis. Jendela dua menit di kedua arah. Nonce sekali pakai per peran. Batas autentikasi aplikasi per menit 60 pemilik dan 12 mitra. Ini tidak menghalangi konsumsi request pada tepi jaringan.
- Perintah pemilik menggunakan action berupa status, STOP, OBSERVE, feedback atau freeze. Selain status, kirim epoch saat ini. Feedback dan pembekuan memerlukan campaign serta phase. Label feedback hanya useful atau irrelevant. Pembekuan bersifat menetap di database ini. STOP membatalkan rencana baru dan menaikkan epoch. STOP tidak dapat membatalkan GET yang telah berjalan.
- Badan signal memuat satu properti event. Bentuk objek di tests/rc2-data.mjs dengan waktu UTC ms, chain numerik, angka biaya wei sebagai tiga string untuk mint, pendaftaran, platform atau null untuk ketidakpastian. Teks pendek hanya untuk fase bersangkutan. Jangan menyertakan data pribadi. Versi positif meningkat per kampanye dan fase. Untuk pembatalan kirim ulang rekaman lengkap dengan revisi lebih tinggi dan kind CANCEL. Status 202 hanya mengakui pemrosesan pesan.
- PARTNER_FEED berupa URL HTTPS tetap yang telah ditinjau operator. GET menghasilkan objek events berisi maksimal lima event, maksimal 64 KiB. Aplikasi tidak mengikuti redirect. Teks dan ID dari masukan tidak pernah menjadi URL fetch. Kunci partner hanya mengautentikasi push. Hasil pull melalui HTTPS mengonfirmasi kesamaan revisi, belum merupakan bukti independen proyek. Izin akses, origin dan pemilikan domain harus diperiksa operator.
- INK_DROPS bernilai enabled mengizinkan dua sumber OpenSea tetap. OPENSEA_KEY opsional khusus tujuan tersebut. READ_BUDGET berupa string 48 diperlukan untuk mengaktifkan GET. Jika anggaran tidak aktif, push yang dikonfigurasi masih dapat tersimpan. Panggilan scheduled dirancang untuk menit 0, 10, 20, 30, 40 dan 50 UTC per jam. Cron tidak dikonfigurasi oleh paket ini.

## Batas dan risiko tersisa

- Cakupan F dan M terbatas pada satu feed mitra dan dua kueri OpenSea. Tidak ada pemindaian akun sosial, validasi pelanggan WebSub, penelusuran situs bebas, pagination, deduplikasi lintas banyak penerbit, orkestrasi LLM atau pemberian kepercayaan mandiri. Identitas kanonik dan urutan versi bergantung pada protokol penerbit. Belum ada mitra riil terverifikasi.
- Hanya metadata terpilih disimpan. Digest dan pemicu SQL membantu konsistensi, tidak menjamin integritas terhadap pemilik DB. Isolasi kebijakan K lintas layanan, deteksi bahasa alami menyeluruh, penghapusan versi sesuai retensi dan pemulihan cadangan perlu diuji. Database tumbuh seiring jumlah revisi. Jangan menyimpan konten rahasia.
- J hanya menyusun pemetaan terbatas dan menahan bentuk baru untuk tinjauan. J3 tidak menjalankan adaptor baru. Status READY_OFFLINE dan permit dalam trials adalah kondisi sintetis dari harness. Tidak ada koneksi antara endpoint publik dan gerbang simulasi, juga tidak ada konfirmasi pendaftaran nyata.
- L membatasi bacaan lokal, bukan biaya seluruh akun. Status tidak membaca meter Cloudflare. Nilai 180 detik adalah plafon simulasi. Belum ada AI atau Browser Run cloud. Satu invokasi dapat memerlukan beberapa kueri D1. Periksa CPU, jumlah subrequest, latensi dan anggaran semua layanan pada pilot terotorisasi. Worker bisa kehilangan pemrosesan latar saat putus. Jadwal tidak menjamin semua tenggat.
- Uji atas data dunia nyata, pilot dan produksi belum diizinkan. Modul N di luar perubahan ini. Tidak ada tindakan sosial otomatis.
