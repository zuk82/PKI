# Format checkpoint berikutnya

Buat satu entri per penyerahan, pengujian atau keputusan. Jika sesi terputus, gunakan status PARTIAL dan sebutkan langkah terakhir yang terbukti. Dev Lead dapat mencatat hasil auditor baca-saja dengan atribusi yang jelas. Auditor tidak perlu mengubah snapshot.

| Kolom | Isi |
|---|---|
| ID dan waktu UTC | Paket, peran, urutan dan waktu pencatatan |
| Objek | SHA commit dasar, SHA kandidat, Git tree dan tautan permanen |
| Peran | Eksekutor, auditor beserta nomor, atau Dev Lead. Sebutkan siapa yang mencatat |
| Mandat | Batas berkas, kemampuan yang diuji, ID temuan dan kriteria lulus |
| Bukti | Alat, perintah, hasil sebelum dan sesudah, hash artefak, pengujian yang belum dilakukan |
| Keputusan | PARTIAL, READY FOR AUDIT, REVISE, ACCEPTED atau UNVERIFIED beserta alasan |
| Serah terima | Hambatan, hal yang belum selesai, pemeriksa berikutnya dan langkah pertama yang dapat diulang |

Gunakan commit baru untuk setiap tambahan yang diizinkan. Pertahankan catatan lama dan rujuk ID sebelumnya saat mengoreksi. Perbarui ringkasan about.md saat keputusan berubah. Cabang kandidat menyimpan kode yang diuji. Publikasikan hanya ringkasan yang aman di checkpoint. Jangan sertakan kredensial, data pemilik, isi sensitif formulir, log pribadi atau kunci. Sebelum mengakhiri sesi, cocokkan isi GitHub dengan SHA yang dilaporkan. Jika belum diterbitkan, tulis status lokal secara eksplisit.
