# MUSE Daily · D04

**Paket untuk uji ulang Dev Lead. Pilot tetap OFF.** Lihat [hasil sebelum dan sesudah, biaya dan reproduksi](D04.md) serta [log tersanitasi](evidence.txt). Satu identitas sintetis, satu pelaksana, satu basis data khusus. Tidak ada izin untuk menjalankan pilot, memakai kunci nyata, mengaktifkan layanan, atau mengubah R1. Tidak ada wallet, transfer, pembayaran atau akses kontrol HTTP.

## Cara kerja

CLI Node 24 tanpa argumen menampilkan status lokal. Perintah `status` dan `stop` juga offline. `stop` menyetel `enabled=0` secara persisten, termasuk sebelum identitas terikat. Lokasi SQLite milik CLI adalah `~/.pki-muse-daily/pilot.sqlite`. Hanya subperintah eksplisit `probe` yang memilih probe publik pada CLI. Uji probe di paket ini selalu memakai HTTP tiruan. Jangan jalankan probe langsung dalam audit. Worker hanya memeriksa jaringan publik bila mode PUBLIC dipilih secara eksplisit. MODE=OFF tidak melakukan I/O ke layanan atau D1 saat dipicu.

Rentang pilot adalah tujuh tanggal UTC dari FIRST_DAY. Sebelum hari pertama dan mulai pukul 00.00 hari kedelapan, hasilnya OUTSIDE. Empat slot UTC adalah 04.10, 05.30, 06.10 dan 07.10. Hanya pukul 04.00 hingga sebelum 06.00 yang mengizinkan POST. Tidak ada susulan untuk hari tanpa baris. Jam reset operator belum diverifikasi.

- Kunci harus berupa string tidak kosong tanpa spasi tepi. Sidik jari dan tanggal pertama mengikat identitas. Kunci salah, STOP dan larangan aktif tidak mengizinkan permintaan terautentikasi.
- Setiap I/O terautentikasi mensyaratkan penanda tunggal di `operation`. PRIOR menjaga GET awal. Transaksi yang sama menyimpan PENDING dan mengganti PRIOR menjadi POST. ACK pada penanda menjaga GET verifikasi. Semua tahap memeriksa kepemilikan, izin, dan tanggal sesaat sebelum I/O. Waktu `started_ms` hanya untuk audit.
- Hanya respons eksplisit dengan `awarded=true` dan `credits=2` menghasilkan ACK. NO_AWARD memerlukan `false` dan `0`. Respons POST yang hilang atau tidak dikenali memerlukan REVIEW. Tidak ada pengulangan POST. Bila ACK sudah tersimpan tanpa penanda aktif, hanya GET saldo yang boleh memulihkan tanggal itu.
- Perubahan saldo selain dua atau hasil sah yang bertentangan menghasilkan REVIEW. Penanda dilepas dalam satu transaksi bersama hasil aman atau jeda tersimpan. Hanya pemilik yang dapat melepasnya. Hasil disimpulkan dari perubahan SQL dan baris tersimpan. REVIEW menghalangi permintaan selanjutnya.
- DEFERRED berarti jeda telah disimpan. Minimum satu jam dihitung sejak respons gagal atau timeout. Retry-After yang lebih panjang dihormati. Nilai rusak, meluap, 401 atau 403 menetapkan `resume_ms=9007199254740991` dan memerlukan intervensi manusia. PAUSED juga bisa berarti STOP atau identitas berbeda.
- BUSY atau HELD tidak memberi keputusan saldo. Bila penanda tetap ada setelah proses selesai atau terputus, seluruh I/O terautentikasi tertahan tanpa batas waktu. Ini juga berlaku jika jendela berakhir di antara GET awal dan klaim POST. Kegagalan sesudah commit dapat memberi HELD walaupun hasil atau jeda sudah tersimpan. Periksa data persisten.

## Membaca laporan

Tanggal pertama yang terikat di `pilot` diutamakan. CLI yang belum terikat dapat menampilkan kalender dari FIRST_DAY tanpa mengikat identitas. Tanpa tanggal acuan yang valid, `days` kosong. Jika ada acuan, selalu ada tujuh tanggal berurutan. Status aktual dipertahankan. Baris kosong ditandai NO_RECORD untuk tanggal selesai, TODAY untuk tanggal berjalan dan FUTURE untuk tanggal mendatang. Saldo dan award yang tidak diketahui tetap `null`. Tidak ada diagnosis untuk tanggal kosong.

`award` menyimpan bukti respons. `countedPoints` hanya dua untuk MATCH dalam rentang, sudah mencapai tanggalnya, dengan saldo awal dan akhir berupa bilangan bulat aman nonnegatif, award dua dan selisih tepat dua. Baris lain menyumbang nol ke `matchedPoints`. `withdrawable` dan `received` tetap `null`. Poin sintetis tidak membuktikan pendapatan.

## Skema dan penghentian

`schema.sql` bersifat aditif dan dapat dijalankan ulang. Tabel `pilot` dan `daily` lama tetap utuh. Satu tabel baru `operation` memakai kunci primer tetap 1, token pemilik, tahap, tanggal sasaran dan waktu mulai. Tidak ada kedaluwarsa, penghapusan riwayat, atau reset identitas. D1 memakai `batch` atomik. Adapter CLI memakai transaksi SQLite `BEGIN IMMEDIATE` dengan rollback.

Untuk penghentian operasional, pertahankan MODE=OFF, matikan loop lokal dan kosongkan `triggers.crons` menjadi `[]` pada konfigurasi yang dikelola operator. Untuk Worker yang sudah ada, hapus semua Cron Triggers di pengaturan Worker dan periksa kembali daftar pemicu setelah perubahan berlaku. Mengedit berkas lokal atau mengganti MODE saja tidak menghapus jadwal terpasang. STOP tidak membatalkan permintaan yang terlanjur dikirim. Tidak ada perubahan jarak jauh dalam D04.

## Pemulihan manual tanpa menghapus riwayat

1. Hentikan seluruh pemicu dan penulis termasuk versi lama. Tunggu sampai tidak ada I/O berjalan. Kunci pilot yang sudah ada dengan `UPDATE pilot SET enabled=0 WHERE id=1`. Untuk CLI gunakan `stop`. Jangan membuka kembali STOP dari prosedur ini.
2. Simpan salinan bukti baca-saja dengan akses terbatas. Cocokkan identitas dan waktu UTC secara privat. Jangan menyalin nilai credential, token pemilik atau header ke tiket atau log. Pada basis lama, periksa kejadian yang belum terselesaikan sebelum migrasi. Dengan semua penulis berhenti, terapkan `daily/schema.sql` pada penyimpanan yang sama. Jangan menggunakan salinan bukti sebagai pelaksana lain.

```sql
SELECT first_day,enabled,resume_ms FROM pilot WHERE id=1;
SELECT kind,day,started_ms FROM operation WHERE id=1;
SELECT day,state,prior,award,latest,claimed_ms FROM daily ORDER BY day;
```

3. Minta pemilik memeriksa bukti otorisasi, batas waktu, dan riwayat transaksi dari sumber yang berwenang. Jangan menguji dengan permintaan baru. Bila hasil, identitas atau durasi larangan masih meragukan, pertahankan STOP dan penanda. Untuk 401/403, koreksi dan persetujuan manusia wajib. Jangan mengurangi jeda 429 walaupun proses sudah dimulai ulang. Waktu berlalu saja tidak menyelesaikan penanda tertinggal.
4. Jika POST mungkin sudah dikirim dan hanya ada PENDING, catat sebagai REVIEW dengan pembaruan bersyarat pada tanggal dan status lama. Pertahankan bukti prior, award, latest dan claimed_ms. Jangan mengulang POST, menyimpulkan penghargaan dari saldo saja atau mengubah REVIEW menjadi MATCH. Jika ACK sudah tersimpan, pertahankan ACK untuk verifikasi GET saja setelah ada otorisasi terpisah. Jika hasil berbeda, pertahankan REVIEW dan nol poin. Untuk PRIOR tanpa klaim, pastikan tidak ada POST dan cek status larangan secara independen.
5. Hanya setelah rekonsiliasi terdokumentasi, operator yang berwenang boleh menutup penanda. Dalam **satu transaksi** periksa `enabled=0`, identitas dan kecocokan persis `owner,kind,day,started_ms`. Simpan keputusan aman atau batas jeda yang terverifikasi dan tutup hanya penanda yang cocok dengan kondisi hasil tersebut. Periksa jumlah perubahan dan baca ulang. Jika syarat tidak cocok, batalkan dan tetap berhenti. Bila konfirmasi commit hilang, baca ulang sebelum mengambil tindakan. Jangan mengosongkan `pilot` atau `daily`, mengganti FIRST_DAY, mengganti database atau mereset jeda secara massal.
6. Serahkan bukti dan status akhir kepada Dev Lead. Biarkan MODE=OFF, STOP dan cron nonaktif selama peninjauan. Aktivasi apa pun memerlukan keputusan terpisah.
