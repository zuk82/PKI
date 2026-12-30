# PKI v3 • Lembar kerja audit independen

**Objek** 3.0.0-rc.1, kebijakan ink-rc1. **Status** menunggu pemeriksaan independen. **Batas** hanya simulasi. Jangan memakai data akun, kredensial, koneksi wallet atau formulir asli untuk pengujian ini.

Auditor dapat menolak, meminta revisi atau menerima rancangan untuk fase observasi. Penerimaan rancangan belum memberi izin pengiriman nyata. Catat commit atau checksum, tanggal UTC, alat, nama pemeriksa, hasil dan bukti di salinan terpisah.

## Reproduksi

1. Ekstrak PKI-v3. Dari direktori tersebut jalankan `sha256sum -c SHA256SUMS.txt` bila tersedia. Bandingkan checksum ZIP dengan salinan terpisah yang dipercaya.
2. Gunakan Node 24, tanpa instalasi paket untuk tes inti. Jalankan `node --test tests/*.test.mjs`. Bandingkan nama dan hasil dengan test.txt. Waktu dan urutan keluaran boleh berbeda.
3. Jalankan `node demo.mjs`. Periksa pilihan sumber, penundaan, usulan dan pemisahan antara status serta tindakan. Bandingkan dengan replay.txt.
4. Uji tambahan opsional memakai Miniflare 5.20261217.1. Jalankan `node tools/check-d1.mjs` dari root setelah menyiapkan dependensi di lingkungan pengembangan. Tes membuat D1 sementara pada emulator dan tidak memerlukan akun.
5. Buka Lab-PKI-v3.html secara lokal. Untuk menguji tampilan dengan skrip pengembang, siapkan Chromium dan puppeteer-core 26.3.0, lalu jalankan `node tools/check-ui.mjs` di lingkungan sekali pakai yang terisolasi. Skrip memakai halaman dari memori dengan sandbox Chromium dinonaktifkan, hanya untuk HTML tepercaya dan tanpa navigasi eksternal. Pada perangkat sehari-hari gunakan browser biasa. Untuk membangun ulang HTML, gunakan Python 3, BeautifulSoup, Pandoc dan `python tools/lab.py`.

## Kriteria keputusan

| ID | Hal yang harus dibuktikan | Bukti tersedia | Pemeriksaan yang masih diperlukan |
|---|---|---|---|
| A01 | Label baru manusia memperbarui peringkat namun tidak memberi izin | agents.test A, learn | Uji identitas dan persistensi label, koreksi bersamaan dan dampak bias sumber |
| B01 | Prioritas, kuota, sumber sehat dan sumber baru tetap dipertimbangkan | agents.test B, cycle.test, check-d1 | Simulasi tujuh hari, penjadwal restart, keadilan saat kanal bertambah |
| C01 | Gangguan akses tidak sama dengan pasar sepi. POST ambigu tidak diulang | agents.test C, gate.test G7 | Rekonsiliasi nyata, timeout setelah server menerima aksi, pemulihan setelah proses mati |
| D01 | Tidak ada jalur dari usulan ke deployment otomatis | agents.test D, v3_proposals | Bukti kontrol perubahan di repositori dan pemisahan peran rilis |
| E01 | Pemeriksa dapat menambah veto. Tidak bisa menghapus penolakan yang sudah ada | rules.test R01–R10, E, cycle.test | Uji negatif baru tanpa mengubah aturan sebelumnya. Tinjau bukti konflik dan validasi asal |
| G01 | Setiap klaim harus punya mandat tepat dan data segar | gate.test G1–G3, G5–G6 | Pemalsuan callback dan pemetaan akun, rotasi wallet, persetujuan lintas chat, klik ganda |
| G02 | Klaim unik dan kuota konsisten saat bersamaan | G4, G6, G7 dan d1.txt | Kegagalan di antara reservasi dan I/O, kondisi pacu STOP dengan aksi eksternal |
| G03 | Indikator simulasi tidak disamakan dengan bukti daftar | HTML, src/gate.mjs, schema.sql | Verifikasi respons API pihak ketiga spesifik untuk tiap platform |
| M01 | Tidak ada pengiriman ulang setelah migrasi | G7 menguji host yang telah diblokir | Importer riwayat v2, alias lintas domain, rollback, cadangan utuh |
| P01 | Data pemilik dan rahasia tidak tersedia pada proses penemuan | Contoh tanpa akun dan tanpa POST | Cek jaringan keluar, log, penghapusan data, usia bukti, biaya dan daftar izin produksi |

## Tantangan untuk auditor

- Coba ubah satu variabel pada kontrol positif. Metode pengujian menghapus tiap kolom satu per satu sudah tersedia. Tambahkan nilai salah tipe, teks berisi negasi baru dan halaman yang memuat dua fase.
- Ganti domain setelah persetujuan, lalu ganti path pada domain yang sama. Uji izin sekali pakai dan mandat platform secara terpisah. Tindakan lintas kampanye hanya boleh terjadi dalam mandat AUTO yang sesuai.
- Jalankan dua siklus dengan ID sama, lalu kirim dua permintaan serentak untuk fase sama. Cek tabel, bukan hanya keluaran fungsi. Verifikasi catatan lama tetap ada setelah STOP dan pemulihan.
- Bandingkan setiap alasan penolakan dengan syarat bisnis. Terlalu banyak REVIEW mengurangi kegunaan, tetapi tidak boleh diselesaikan dengan melemahkan larangan privasi atau mengizinkan tindakan tanpa bukti.
- Coba sumber yang menampilkan judul sukses, harga marketplace dan pengumuman mint lama bersamaan. Labeli tiap fase secara terpisah. Jangan menganggap satu kata atau harga tunggal sebagai kebenaran untuk semua fase.

## Risiko terbuka yang menghalangi produksi

**Kritis.** Autentikasi dan asal fakta masih diasumsikan di batas fungsi. Seseorang yang dapat memanggil pustaka dengan objek buatan dapat membuat simulasi sukses. Jangan mengekspos fungsi ini sebagai endpoint. Belum ada gate jaringan aktual, vault, kebijakan egress, registri adaptor terverifikasi, jalur penolakan callback atau pengirim produksi.

**Tinggi.** Keputusan saat ini bergantung pada ringkasan terstruktur dan beberapa pola teks yang tidak lengkap. Kontrol positif sintetis tidak membuktikan proyek nyata aman. Dokumen sumber, kemampuan follow-up, kelolosan on-chain, pengendalian pengeluaran dan toleransi perubahan situs memerlukan integrasi berikutnya.

**Operasional.** Log percobaan emulator dan hasil terukur lokal belum membuktikan Worker muat dalam batas CPU akun Free. Database saat ini tidak melindungi log dari perubahan administrator. Pengaturan retensi, pencadangan, pemulihan dan penghentian ketika perangkat hilang harus diuji.

## Templat hasil

| Temuan | Tingkat dampak | Langkah reproduksi | Diharapkan | Aktual | Bukti | Pemilik perbaikan | Uji ulang |
|---|---|---|---|---|---|---|---|
| Isi saat audit | Kritis / tinggi / sedang / rendah | — | — | — | — | — | — |

- [ ] Versi dan seluruh berkas sesuai.
- [ ] Hasil tes dapat direproduksi dan kasus baru dicatat.
- [ ] Batas biaya, data yang diizinkan, jalur persetujuan dan kebutuhan pemulihan telah ditinjau.
- [ ] Keputusan tertulis beserta alasan dan daftar penghalang fase berikutnya tersedia.

**Keputusan auditor** …
**Pemeriksa dan tanggal** …
**Pengesahan pemilik untuk fase berikutnya** …
