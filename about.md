# PKI v3 RC2 · Kandidat audit

Ink Mainnet 57073 · satu profil simulasi · kebijakan ink-rc2 · pengiriman nyata mati

## 01 · Batas rilis

RC2 menambahkan Worker observasi, penyimpanan revisi, kontrol pemilik dan simulator prakontrak. Cabang ini disiapkan untuk audit independen atas baseline d732f17. Worker hanya menerima OBSERVE dan STOP. Tidak ada operasi mint, registrasi, koneksi wallet, tindakan sosial, atau akses otomatis ke akun pribadi. Modul N ditunda. ASSIST dan AUTO dari RC1 tetap simulasi lokal untuk kontrak yang sesuai.

## 02 · Jalankan lokal

Gunakan Node 24. Jalankan `npm test` dan `npm run demo` tanpa dependensi eksternal. Buka Lab-PKI-v3.html untuk contoh kontrak dan prakontrak yang terpisah. Jalur uji tambahan memerlukan Miniflare, puppeteer-core dan Chromium. Ikuti audit/AUDIT.md untuk reproduksi dan batas pengujian. Seluruh data contoh fiktif. Jangan gunakan data pribadi.

## 03 · Siklus A–E

Riwayat berlabel pemilik memengaruhi peringkat sumber setelah cukup kampanye unik. Slot reguler memilih sumber terlama, slot fleksibel memilih tenggat terdekat lalu bobot. Penundaan mempertimbangkan Retry-After. Kegagalan berulang dan perubahan format dapat mengarantina sumber. Usulan perubahan disimpan untuk audit tanpa mengubah perilaku sendiri. Pemeriksa kontrak terdiri dari tiga fungsi deterministik untuk bukti, kelayakan dan risiko. Tidak ada pelatihan atau panggilan LLM.

## 04 · F dan G

Katalog sumber dibatasi konfigurasi operator. OpenSea mengambil halaman pertama upcoming dan featured, maksimal sepuluh per kategori, khusus Ink. Hanya slug kandidat disimpan. Tidak ada penelusuran URL turunan. Katalog mitra dapat memasok banyak kampanye melalui satu endpoint terpasang. Petunjuk tetap membutuhkan pemeriksaan asal, fase dan biaya. Bukti dari penerbit saja tidak menjamin proyek aman. Klasifikasi teks merupakan veto tambahan. Halaman bebas multibahasa dan verifikasi kontrak RPC belum didukung. Untuk setiap fase kirimkan teks fase itu saja. Kampanye dan fase menggunakan ID kanonik stabil.

## 05 · A1 dan H

Jalur prakontrak memerlukan kontrak yang dinyatakan belum terbit, fase masih aktif, biaya nol, tanpa tugas, tanpa UNX, serta bukti independen yang terkait dengan isi dan revisi. RPC gagal tidak berarti prakontrak. Izin memerlukan dua otoritas untuk operasi formulir agen peserta. Larangan aktif memblokir tindakan. Bukti yang tidak lengkap menahan keputusan. Worker tidak pernah memasok bukti positif independen. READY_OFFLINE hanya dapat dicapai oleh percobaan lokal. Simulasi H mencatat satu upaya per 24 jam berjalan dan tidak mengulang hasil tak pasti. Penerimaan tidak menjamin alokasi.

## 06 · I dan J

I membandingkan kebijakan untuk fase dan operasi yang sama. J mengenali empat kombinasi dua nama kolom dan dua susunan label. Pembungkus serta urutan tertentu boleh berubah dalam pengujian terisolasi. Struktur baru masuk tinjauan. J1 mengenali pola, J2 membuat variasi dalam keluarga yang ditinjau dan J3 hanya mengajukan kandidat. Uji DOM dilakukan dengan contoh lokal. Worker menerima deskripsi terbatas dan tidak membuka formulir. Belum ada peramban produksi, pembuatan kode, unggahan atau promosi adaptor otomatis.

## 07 · K1–K6

Masukan dibatasi ukuran dan skema. Tidak ada konteks model atau akses alat dari teks. Jalur kontrol memakai kunci berbeda dari mitra dan nonce sekali pakai. D1 menyimpan digest, status, alasan dan pola terbatas tanpa halaman mentah. Hanya revisi terkini dan bukti yang belum kedaluwarsa dapat muncul sebagai terkonfirmasi. Konflik, pembatalan, veto keras atau pembekuan pemilik menahan kampanye itu. STOP menaikkan epoch. Pemeriksaan ulang tidak dapat menarik kembali permintaan yang terlanjur berjalan. Tabel berbagi satu D1 sehingga isolasi terhadap administrator database yang berbahaya belum terbukti.

## 08 · L1–L6

Sasaran maksimum dua bacaan keluar per jam UTC, satu reguler dan satu fleksibel. Pengumuman mendesak dapat memajukan slot fleksibel. Tidak ada pinjaman lintas jam. Pencatatan slot dan debit memakai satu transaksi database. Setelah gangguan, slot lama ditandai terputus dan tetap dihitung. Batas internal 48 tidak menjamin cakupan setiap sumber. Tidak ada browser atau AI cloud. Pengukuran CPU, saldo Cloudflare bersama v2 dan biaya aktual belum tersedia. Operator harus mempertahankan pembacaan nonaktif sampai anggaran diverifikasi. Profil 144 belum diaktifkan.

## 09 · M1–M6

Menerima sinyal dari satu mitra terkonfigurasi. Worker memeriksa autentikasi dan versi, menyimpan rekaman, lalu mencoba membaca feed terpasang untuk pembandingan. Jika pemrosesan latar gagal, jadwal berikutnya tetap dapat membaca feed. Pemrosesan bukan antrean dengan jaminan waktu. Tidak ada WebSub, Gateway Discord, feed X, Telegram, Queues atau pemasangan bot otomatis dalam rilis ini. Kemampuan memperoleh sinyal prakontrak nyata bergantung pada penerbit yang memberi akses.

## 10 · Pengoperasian terisolasi

Contoh konfigurasi tidak memiliki jadwal, domain publik, ID database asli atau kunci. Gunakan database baru dan terapkan sql/schema.sql. Jangan menjadikannya migrasi data v2 atau RC1. Status awal OBSERVE tanpa sumber aktif. Worker mengembalikan laporan hanya kepada pemilik terautentikasi. Protokol uji dan klien Python dicantumkan di audit/AUDIT.md. Tidak ada kebutuhan menyimpan kredensial dalam repo atau percakapan.

## 11 · Putusan sebelum audit

Sasaran audit adalah konsistensi bukti, batas kepercayaan, ketahanan terhadap revisi, pembagian waktu dan ketepatan simulasi. Belum ada persetujuan produksi. Wajib uji akses sumber, validasi independen, perubahan izin, latensi, konservasi kuota, cadangan database dan kontrol pengeluaran sebelum pilot. Tinjau risiko manual pada setiap sumber. Free mint masih dapat membutuhkan gas saat mint kelak.
