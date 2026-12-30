# PKI v3 • Framework agen whitelist NFT Ink

**Versi 3.0.0-rc.1 · Draf untuk audit · Kebijakan ink-rc1 · Simulasi lokal**

PKI mencari kesempatan whitelist NFT Ink untuk satu alamat EVM, memeriksa apakah pendaftarannya masih terbuka dan mint gratis, lalu menjelaskan tindakan yang bisa diambil pemilik. MUSE adalah nama kerja agen internal PKI. Seluruh desain dapat ditelaah tanpa akun Meta.

**Keputusan dev lead.** Pertahankan Cloudflare dan kontrol Android. Uji kelima kemampuan A–E dalam satu alur ringan. Pertahankan pendaftaran nyata dalam keadaan mati sampai mekanisme pembuktian, otorisasi dan pemulihan lulus audit. Persetujuan A–E mencakup desain fitur. Izin mengirim data ke proyek diberikan terpisah.

## 01 · Ruang lingkup dan status

| Pertanyaan | Keputusan RC1 |
|---|---|
| Apa yang dicari? | Ink Mainnet 57073. NFT dengan biaya daftar, biaya platform wajib dan harga mint nol dalam fase yang benar. Kecualikan UNX dan Undernet eXiles. Gas saat mint manual bisa tetap ada. |
| Siapa yang dilayani? | Satu pemilik, satu profil wallet. Pemantauan dapat dijalankan tanpa wallet. Belum ada multi-wallet, akun bersama atau jaringan kedua yang aktif. |
| Apa yang sudah dapat dijalankan? | Aturan keputusan dengan data contoh, perencana dan umpan balik, pemulihan, usulan perbaikan, evaluasi tiga peran, simulasi persetujuan dan reservasi kuota di SQLite serta uji skema di emulator D1. |
| Apa yang belum tersambung? | Pembacaan sumber live v3, autentikasi Telegram, Workers AI, RPC, Browser Run, penjadwalan cloud, pengiriman formulir dan pemantauan kelolosan. Semua merupakan kontrak desain. |
| Bagaimana dengan v2? | Tetap terpisah. Bukti terakhir dari HP memperlihatkan konfigurasi Worker dan Cron terpasang dalam simulasi. Tidak ada hasil eksekusi cloud terbaru yang diperiksa pada pekerjaan ini. |
| Apa target biaya? | Rp0 selama kuota gratis cukup. Ketika batas tidak diketahui atau habis, pekerjaan terkait ditunda. RC1 tidak membeli VPS, mengubah paket, atau membutuhkan API berbayar. |

### Ukuran keberhasilan

Pemilik dapat menelusuri asal temuan, alasan keputusan, data yang akan dibagikan, izin yang dipakai dan hasilnya. Tidak ada target minimal jumlah pendaftaran. Sebuah minggu tanpa kandidat tetap berguna bila seluruh sumber sehat dan alasan penolakannya dapat dibuktikan.

### Batas kepercayaan

Situs, pesan, metadata token, keluaran model dan isian kolom tersembunyi merupakan data yang belum dipercaya. Hanya adaptor yang ditinjau boleh membentuk fakta terstruktur. Hanya kontrol pemilik yang terautentikasi boleh mengubah izin. Kode kebijakan tidak mengeksekusi perintah dari hasil pencarian. Bila bukti tidak cukup, laporkan kekurangannya.

## 02 · Arsitektur dan alur kerja

Gunakan satu Worker terjadwal dengan modul spesialis yang terpisah secara logis. Modul dipanggil sesuai kebutuhan. Tidak ada keharusan menjalankan lima model atau lima server. Penjadwalan dan aktivasi berada di cloud sehingga HP dapat dimatikan setelah pemasangan produksi. Bila ada tindakan manual, pekerjaan menunggu pemilik.

| Tahap | Komponen dan keluaran | Hak yang diperlukan |
|---|---|---|
| 1. Atur | Pemilik melalui Termux atau Telegram memilih mode, sumber dan batas | Kanal terautentikasi, tanpa private key |
| 2. Rencanakan | Planner memilih paling banyak satu pekerjaan berat per pemicu | Baca keadaan, reservasi kuota di D1 |
| 3. Temukan | Adaptor sumber menyimpan sinyal, waktu dan asal | Baca sumber yang diizinkan |
| 4. Buktikan | Adaptor situs dan chain mengikat proyek, kontrak, fase dan formulir ke snapshot | Baca HTTPS atau RPC yang disetujui, tanpa identitas wallet pengguna |
| 5. Nilai | Tiga pemeriksa independen secara fungsi memberi alasan. Aturan tetap menggabungkannya | Data terstruktur, tanpa hak mengirim |
| 6. Putuskan | Kontrol kebijakan membedakan pelaporan, tinjauan, persetujuan dan mandat terbatas | Baca aturan, izin dan pembatasan |
| 7. Catat | Reservasi atomik menentukan apakah tindakan simulasi boleh dicatat | Satu klaim unik. Pengirim eksternal tidak tersedia pada RC1 |
| 8. Evaluasi | Catat hasil, notifikasi, label pemilik dan usulan perbaikan | Tidak dapat mengubah aturan, anggaran atau mode |

**Batas proses produksi.** Pisahkan klien baca dari layanan pengiriman sebelum menyediakan akses tulis eksternal. Worker pengumpul tidak boleh memiliki kredensial pengguna atau akses ke operasi pengiriman. Gunakan perantara dengan kapabilitas terbatas dan kebijakan egress. Pemisahan modul saat ini tidak memberikan isolasi keamanan setara proses terpisah.

### Aliran data dan kontrol

```text
Pemilik → Termux atau Telegram → kontrol, izin, STOP
                                     ↓
Cron → perencana ← riwayat A ← label pemilik
           ↓
     adaptor baca → bukti → tiga pemeriksa E
           ↓                       ↓
     pemulihan C          aturan veto dan mode
                                   ↓
                     ringkasan atau usulan aksi
                                   ↓
                         reservasi simulasi
                                   ↓
                  laporan, evaluasi, usulan D
```

Kontrol STOP berlaku lintas tahap. Tidak ada panah balik dari usulan D menuju kode yang berjalan. Dalam RC1, input yang berasal dari layanan luar digantikan oleh data uji.

### Contoh siklus

Pengumuman publik merujuk ke dua proyek. Simpan satu sinyal dengan dua referensi dan jangan menebak pilihan. Bila URL resmi ditemukan, buat satu kandidat per kampanye. Situs menyatakan “free mint” tetapi salah satu fase khusus pemegang NFT. Pemeriksa kelayakan menandai syarat kepemilikan. Pemeriksa risiko tidak dapat membatalkannya. Pemilik mendapat alasan REVIEW dan bukti yang masih dibutuhkan, tanpa data wallet masuk ke situs.

## 03 · Lima kemampuan A sampai E

### A · Belajar dari evaluasi pemilik

Fungsi learn memakai penilaian useful atau irrelevant dari pemilik terautentikasi selama 30 hari terakhir. Satu kampanye menyumbang maksimal satu label terbaru per sumber. Sampel di bawah lima kampanye diberi bobot netral 0,5. Setelah itu bobot = (jumlah berguna + 2) / (jumlah label + 4). Enam label berguna dari enam kampanye menghasilkan 0,8. Simpan jejak koreksi label. Pemilik dapat menghapus umpan balik dan membangun ulang bobot.

Bobot hanya memengaruhi urutan penelusuran. Sumber yang sering benar tetap harus melewati semua pemeriksaan. Salinan pengumuman, jumlah follower, aktivitas bot dan keputusan model tidak menjadi label pemilik. RC1 menghitung ulang bobot dari riwayat masukan. Impor label Telegram ke D1 dan penghapusan dari antarmuka masih perlu diimplementasikan.

### B · Merencanakan pencarian

Fungsi plan mengabaikan sumber yang tidak aktif, belum waktunya dibaca, dikarantina atau telah gagal tiga kali. Nilai prioritas = 45% usia sejak dibaca (maksimum enam jam) + 35% bobot A + 20% urgensi bila tenggat terkonfirmasi dalam dua jam. Tiap giliran kelima memilih sumber layak yang paling lama tidak diperiksa. Urutan seri ditentukan berdasarkan waktu terakhir, lalu ID. Sumber baru mulai dengan bobot netral.

Tenggat dari pesan yang belum diperiksa tidak boleh menaikkan prioritas. Perencana hanya memberi usulan. Sebelum pekerjaan benar-benar dijalankan, periksa mode dan kuota secara atomik. Jika tidak ada pekerjaan, catat WAIT_SOURCE atau WAIT_BUDGET.

### C · Pulih dari gangguan

| Peristiwa | Tindakan yang dirancang |
|---|---|
| Sumber sehat tanpa peluang | Catat EMPTY dan nolkan hitungan gagal. Periksa kembali setelah 30 menit sesuai jadwal. |
| Timeout, 429 atau 5xx pada pembacaan | Tunda 10 menit, lalu 30 menit. Hormati Retry-After bila lebih lama. Pada kegagalan ketiga, karantina dan laporkan. |
| 403, data tak dikenali, struktur halaman berubah | Karantina adaptor terkait. Simpan contoh tersensor untuk pengujian. Jangan mengakali pembatasan. |
| Fase ditutup | Tunda kunjungan ulang 24 jam. Pembukaan fase baru memerlukan identitas dan bukti baru. |
| Pengiriman putus atau hasil meragukan | RECONCILE. Jangan ulangi POST. Periksa tanda terima lebih dahulu, termasuk sesudah restart. |

Fungsi recover mengeluarkan rekomendasi. Penjadwal produksi harus menyimpan waktu berikutnya, jumlah kegagalan dan status karantina. Membuka karantina memerlukan tinjauan atau uji pemulihan baca yang diizinkan. Tidak ada pemulihan otomatis izin kirim.

### D · Mengusulkan perbaikan

Satu temuan keliru yang lolos memicu usulan untuk menonaktifkan pengiriman dan menguji ulang kebijakan. Tiga kesalahan pembacaan memicu usulan perbaikan adaptor. Kuota hampir habis memicu usulan pengurangan render. Fungsi propose hanya mengeluarkan kode tindakan yang sudah ditentukan. RC1 menyimpan usulan berstatus PENDING_AUDIT. Pada produksi, satu insiden salah kirim harus langsung membekukan pengiriman lewat kontrol terpisah.

Usulan produksi menyertakan bukti, versi, dampak, contoh reproduksi, perubahan yang diusulkan dan cara membatalkan perubahan. Alur tinjauan adalah PENDING_AUDIT → REVIEWED → TESTED → APPROVED atau REJECTED. Hanya proses rilis oleh manusia dapat menerapkan perubahan. Agen tidak boleh menulis kebijakan, memperluas izin, memasang paket atau menaikkan kuota sendiri.

### E · Kerja sama pemeriksa spesialis

| Peran aktual dalam kode | Bukti yang dinilai | Wewenang |
|---|---|---|
| evidenceAgent | Kesesuaian asal, versi data, identitas kampanye, jaringan dan kecocokan kontrak | Menahan atau memblokir identitas yang tidak terbukti |
| eligibilityAgent | Fase, waktu, biaya, tugas, izin otomatisasi dan skema formulir | Menutup, melewati, menahan atau melarang aksi |
| riskAgent | Penipuan, konflik teks, larangan bot, tugas sosial dan hasil pemeriksaan kedua | Menambahkan penolakan dan alasan |
| decide dan route | Gabungan semua alasan dan mode pemilik | Menentukan status dan langkah berikutnya secara deterministik |

Semua pemeriksa menerima snapshot yang sama. Mereka bisa sama-sama salah bila sumber atau adaptor salah. Tiga pemeriksa tidak dihitung sebagai tiga sumber informasi. Dalam RC1, peran ini berupa fungsi lokal. Agen berbasis LLM yang terpisah belum dijalankan.

## 04 · Penemuan dan pembuktian

| Kanal | Cara memperoleh sinyal | Kapan ditahan |
|---|---|---|
| Telegram publik dan RSS/Atom | Mulai dari tiga kanal v2 dan feed resmi yang masuk daftar izin. Simpan ID posting, tautan, waktu dan asal penulis | Kiriman lebih dari 14 hari, tautan ambigu, sumber rusak atau di luar izin |
| X | API resmi bila tersedia, sesuai izin dan biaya. Jika tidak, pemilik dapat mengirim tautan untuk tinjauan | Tidak ada token atau paket yang sesuai, akun tertutup, syarat interaksi sosial |
| Discord | Bot resmi yang diundang dan diberi akses hanya ke kanal pengumuman terkait | Tidak ada persetujuan pengelola atau izin membaca. Jangan memakai token pengguna |
| Website dan launchpad | Baca halaman publik atau API yang diizinkan. Mulai dari adaptor satu platform yang sempit. Browser Run hanya saat JavaScript diperlukan | Tujuan berubah, CAPTCHA, login, izin tidak jelas, halaman terpotong atau skema berubah |
| Ink RPC dan Blockscout | Verifikasi chain ID, alamat kontrak, kode, implementasi proxy, blok dan waktu pengamatan jika tersedia | Data kedaluwarsa, kontrak belum dirilis atau ada konflik. Jangan menganggap kegagalan API sebagai penipuan |

Satu sumber cukup untuk mulai menyelidiki. Untuk mempertimbangkan aksi, butuhkan tiga jenis bukti yang relevan. Pertama, identitas penerbit dan endpoint dikonfirmasi melalui jalur tepercaya yang terpisah dari posting. Kedua, persyaratan fase ditemukan di halaman resmi dan konsisten dengan aturan platform. Ketiga, bukti chain sesuai dengan proyek serta fase bila dapat diperiksa. Simpan root_id untuk menyatukan repost. Jangan memberi bobot independen kepada tiga kanal yang mengutip satu pesan.

**Kontrak belum diterbitkan.** Tetap tampilkan kesempatan pramint sebagai REVIEW dengan alasan CHAIN_UNKNOWN. RC1 sengaja menahan pengiriman otomatis dalam situasi ini. Kontrak yang terverifikasi juga tidak menjamin situs aman. totalSupply sama dengan maxSupply hanya menutup fase bila batas terbukti tetap dan keduanya merujuk koleksi serta fase yang sama. Perhitungkan mekanisme burn, cadangan tim, upgrade, dan perbedaan ERC-721 dengan ERC-1155.

**Asal dan jaringan.** Jadikan izin adaptor berbasis asal HTTPS dan jalur aksi, bukan seluruh domain hosting bersama. Tolak redirect tanpa verifikasi baru, URL dengan kredensial atau parameter rahasia, alamat privat, loopback, metadata infrastruktur, dan tujuan yang tidak diizinkan. Validasi juga setiap subpermintaan browser. Jika kontrol jaringan tidak bisa ditegakkan, jangan jalankan render terhadap domain asing. Validator URL RC1 hanya membandingkan bentuk dan asal, tanpa resolusi DNS.

## 05 · Kontrak fakta dan aturan keputusan

Pembaca harus bisa mereproduksi keputusan dengan snapshot, waktu evaluasi, kebijakan dan daftar alasan yang sama. Semua fakta positif di contoh dibuat khusus untuk pengujian. Adaptor produksi dilarang mengisi kolom hilang dengan nilai contoh.

| Data | Aturan normalisasi dan bukti |
|---|---|
| campaign, phase, platform, source, snapshot | ID internal stabil dari registri tepercaya. Perubahan halaman atau syarat menghasilkan revisi baru. Kontrak yang sama dapat melayani beberapa fase. |
| url, endpoint, canonicalMatch, adapterApproved, schemaValid | URL publik dan endpoint pengiriman yang cocok dengan adaptor yang disetujui, tanpa kredensial. Validasi harus berasal dari kode internal. |
| checked, start, end | Bilangan bulat milidetik UTC. Tidak menerima jam lokal tanpa zona. Usia bukti maksimal 15 menit saat menilai, maksimal 60 detik untuk klaim simulasi, dengan sisa waktu lebih dari 60 detik. |
| kind, chain, networkConflict, contractState | NFT, 57073, tidak ada konflik, dan matched untuk lolos. Mismatch memblokir. Belum terbit, timeout dan status tidak jelas masuk tinjauan. |
| mintWei, entryWei, platformWei | Tiga string desimal kanonik dalam wei, semuanya harus tepat "0". Nilai hilang, harga non-ETH atau biaya bersyarat tidak boleh dikonversi menjadi gratis. |
| state, tasks, unconditional, permitsBots, form | Harus open, none, tanpa syarat, otomatisasi diizinkan serta skema wallet-only-v1. Klaim dari teks halaman saja tidak cukup sebagai izin. |
| complete, conflict, reviewSignal, risk, text | Data lengkap, tanpa konflik, pemeriksaan kedua clear, risiko low dan teks yang dapat dibaca. Keluaran model dapat menambah keraguan. Model tidak mengisi izin, harga, keaslian atau tingkat risiko sendirian. |

Setiap nilai memerlukan referensi bukti, waktu, bagian teks tersensor atau blok, dan ID adaptor. Dilarang mengirim data profil ke model. Bila model dipakai untuk memeriksa halaman dan hasilnya gagal, kembalikan SECOND_CHECK, tetap izinkan pemantauan. Keluaran clear dalam contoh adalah simulasi pemeriksaan kedua. RC1 belum membangun bukti nyata dari halaman.

### Urutan keputusan

| Status | Makna | Tindakan |
|---|---|---|
| BLOCK | Bahaya, asal salah, permintaan rahasia atau otomatisasi dilarang | Tolak pengiriman. Larangan bot tidak otomatis berarti penipuan. |
| CLOSED | Fase tutup, habis atau kedaluwarsa | Arsipkan fase. Jangan mengirim. |
| SKIP | Berbayar atau termasuk pengecualian seperti UNX | Simpan alasan. Tidak memberi izin. |
| REVIEW | Ada syarat manual, bukti kurang atau konflik | Beri tahu pemilik. Minta bukti baru. |
| ELIGIBLE | Semua aturan pada snapshot lolos | Periksa mode dan izin terpisah. |

Prioritas mengikuti urutan tabel. Simpan semua alasan meski ada keputusan yang lebih kuat. Tidak ada ambang “85% aman” tanpa kalibrasi. Kesimpulan harus menjawab tiga pertanyaan terpisah mengenai identitas, kelayakan dan risiko tindakan. Jika ada satu penolakan, suara mayoritas atau persetujuan pengguna tidak menghapusnya.

### Contoh historis untuk pengujian penerimaan

| Kasus dari riset sebelumnya | Hasil yang diharapkan dan alasannya |
|---|---|
| [Inkubit](https://inkubit.xyz/) | REVIEW. Ada tugas X dan harga mint belum terbukti. Tulisan sukses di HTML awal bukan tanda terima. |
| [InkShades](https://www.inkshades.xyz/apply) | SKIP. Harga 0,00013 ETH pada halaman lama sudah cukup untuk menolak. |
| [Stowaways](https://stowaways.ink/mint) | CLOSED. Saat diperiksa sebelumnya, seluruh 5.000 unit sudah dicetak. |
| [PinkSoINK](https://pinkonink.xyz/whitelist) | Fase gratis CLOSED untuk peserta baru meskipun masih ada formulir. |
| UNX | SKIP, meskipun ada tautan pengecekan kelayakan. |

Contoh historis tersebut belum diuji melalui adaptor produksi v3 dan tidak menyatakan status terkini. Riset terdahulu memeriksa 47 postingan, 11 berusia maksimal 14 hari, lima sinyal dan tiga tujuan unik. Tidak ada tujuan yang memenuhi syarat dalam sampel itu. Gunakan sebagai pembanding mutu sumber, tanpa menggeneralisasi seluruh ekosistem.

## 06 · Persetujuan dan batas otonomi

Mode awal OBSERVE. Pemilik dapat memilih mode lain setelah kontrolnya terpasang dan diaudit. Mode AUTO pada prototipe hanya menguji mandat lokal.

| Mode | Perilaku saat ELIGIBLE | Pembatas |
|---|---|---|
| OBSERVE | REPORT | Tidak menyiapkan data pribadi dan tidak membuat izin. |
| ASSIST | ASK_OWNER | Izin sekali pakai untuk satu kampanye, satu fase dan revisi yang sama. Masa berlaku maksimal 15 menit. |
| AUTO | CHECK_MANDATE | Mandat maksimal 24 jam untuk platform tepercaya yang disetujui pemilik. Berlaku lintas kampanye pada endpoint dan skema yang sama. Maksimal tiga klaim per hari UTC lintas mode. |
| STOP | STOPPED | Batalkan izin lama dengan menaikkan epoch. Tunda seluruh aktivitas keluar kecuali kontrol minimum untuk membaca perintah pemilik bila diizinkan. |

**Batas yang tidak dapat dilampaui.** Pengiriman hanya boleh berisi alamat publik EVM khusus yang dimiliki pengguna. Tidak ada transfer, approve aset, mint, koneksi wallet, tanda tangan, private key, seed phrase, sesi login, penyelesaian CAPTCHA atau penyamaran aktivitas. Tugas follow, like, repost, komentar dan bergabung komunitas hanya masuk daftar pekerjaan pemilik dengan tautan yang sudah diperiksa. Kebijakan X melarang like otomatis dan otomasi non-API. Kolom kontak v2 tidak diwarisi secara otomatis.

### Persetujuan yang dapat diperiksa

1. Bentuk pratinjau secara lokal. Jangan memasukkan wallet ke halaman pihak ketiga sebelum izin, karena JavaScript halaman dapat membacanya meski tombol belum ditekan.
2. Tampilkan identitas proyek, fase, tujuan asli, isi yang akan dibagikan dalam bentuk tersamar, waktu kedaluwarsa, alasan, dan konsekuensi. Tampilkan “Izinkan sekali”, “Tolak”, dan “Pantau”. Mandat lintas proyek harus memakai menu pengaturan terpisah.
3. Untuk produksi, batasi pembuatan mandat AUTO dan perubahan identitas pada kanal administratif Termux. Telegram hanya untuk ringkasan, izin ASSIST satu kali, penolakan dan penghentian. Periksa identitas pengirim dan chat privat, umur callback, ID acak sekali pakai dan kecocokan revisi dari server. Abaikan pesan terusan, input situs dan keputusan model. Tombol tolak harus menghabiskan permintaan yang sama.
4. ASSIST mengikat kebijakan, wallet_ref, platform, asal, chain ID, endpoint, metode, skema, kampanye, fase, halaman, revisi, teks, waktu buka/tutup dan sumber. SHA-256 di contoh mendeteksi perubahan materi pada izin tersebut. Otorisasi sesungguhnya memerlukan autentikasi, bukan hanya fingerprint.
5. AUTO memiliki cakupan lebih luas yang disengaja. Ikat versi kebijakan dan adaptor, platform, asal, endpoint spesifik, metode, skema, wallet dan chain. Hanya platform yang dikurasi boleh masuk. Untuk setiap kampanye baru tetap lakukan seluruh verifikasi. Perubahan versi adaptor, formulir, wallet atau tujuan membatalkan mandat. RC1 merepresentasikan skema melalui wallet-only-v1 dan versi kebijakan. Registri versi adaptor nyata masih menjadi syarat rilis.
6. Tepat sebelum klaim, baca ulang bukti dan cek status, waktu, kuota, izin, catatan v2 serta epoch. Satu pernyataan SQL menghasilkan paling banyak satu klaim untuk kombinasi wallet, kampanye dan fase. Pemakaian izin sekali terikat indeks unik. Kegagalan cek menghasilkan HOLD. Jangan mengirim jika database tidak tersedia.

### Pelacakan setelah pendaftaran

Pisahkan status peluang, tindakan pendaftaran dan hasil alokasi. Status peluang dapat berubah. Riwayat percobaan tidak boleh hilang saat halaman diperbarui.

- **Tindakan** — DRAFT → AWAITING_OWNER atau MANDATE_CHECK → RESERVED → DISPATCHING → ACKNOWLEDGED, REJECTED atau UNCERTAIN. Hanya SIMULATED tersedia pada prototipe. RESERVED dan DISPATCHING adalah rancangan berikutnya.
- **Hasil proyek** — PENDING_CHECK → GTD, FCFS, NOT_SELECTED atau UNKNOWN → REMINDER → ARCHIVED. GTD hanya menunjukkan jaminan dalam syarat fase. FCFS tetap bergantung waktu dan kuota. Pengingat mint tidak mengeksekusi mint.
- **Tanda terima** — cocokkan ID permintaan, kampanye dan wallet menurut kontrak API terdokumentasi. HTTP 200, tombol yang hilang atau teks “success” tidak cukup. Pengiriman atau tanda terima yang meragukan masuk UNCERTAIN. Gagal setelah reservasi juga memerlukan rekonsiliasi, tanpa percobaan ulang otomatis.

**Batas penghentian.** STOP efektif setelah dicatat dan harus diperiksa sebelum I/O. Pesan Telegram yang belum diproses tidak langsung menghentikan layanan. Aksi yang terlanjur diterima pihak luar tidak bisa ditarik. Database dan server pihak ketiga tidak memiliki transaksi bersama. Targetnya paling banyak satu percobaan lokal dengan rekonsiliasi eksplisit.

## 07 · Penyimpanan dan jejak audit

Skema referensi di sql/schema.sql memakai 13 tabel berawalan v3_ dalam database terpisah. Waktu memakai milidetik UTC. Skema diuji dengan SQLite lokal dan emulator D1. Sebagian tabel menjadi kontrak penyimpanan untuk integrasi selanjutnya.

| Kelompok | Isi dan relasi |
|---|---|
| v3_control | Satu baris mode, epoch, versi aturan dan referensi pemilik serta wallet. Mulai kosong, hanya OBSERVE. Semua perubahan yang membatalkan izin harus menaikkan epoch. |
| v3_sources | ID sumber, akar informasi, status kesehatan, jadwal dan hitungan gagal. Kontrol administratif mengaktifkan adaptor. |
| v3_campaigns | ID kampanye per jaringan, rujukan kanonik dan fase. Hubungkan beberapa fase melalui project_ref. Kontrak boleh belum tersedia saat penemuan. |
| v3_evidence dan v3_decisions | Banyak bukti dan keputusan per fase. Simpan nilai tersensor, waktu, alasan dan jejak peran. Produksi harus memvalidasi semua referensi JSON dan melarang perubahan riwayat melalui akun layanan. |
| v3_feedback dan v3_proposals | Riwayat label pemilik dan rekomendasi yang menunggu audit. Koreksi dilakukan melalui entri baru. |
| v3_cycles dan v3_budget | Satu ID per giliran serta penghitung kuota UTC. Penjadwal produksi harus menggunakan ID deterministik lintas restart. |
| v3_permits dan v3_simulations | Cakupan izin serta klaim simulasi. Tidak ada tabel pengirim produksi. |
| v3_events dan v3_legacy_hold | Perubahan kontrol, izin, klaim simulasi, hasil siklus dan daftar host lama yang tidak boleh dicoba ulang. |

**Deduplikasi.** Pada tahap penemuan gunakan asal, ID kampanye penerbit dan fase. Tautan alias atau kontrak yang sama adalah sinyal penggabungan, bukan kunci tunggal. Bila identitas belum dapat dipastikan, tahan tindakan. Hanya registri tepercaya boleh membuat ID kanonik. Satu situs dapat memuat banyak proyek. Satu koleksi dapat memiliki beberapa kontrak. Dalam RC1, ID kampanye berasal dari data simulasi tepercaya.

**Privasi.** Usulan masa simpan adalah 7 hari untuk potongan bukti tersensor sementara, 30 hari untuk riwayat pembacaan dan label aktif, serta 90 hari untuk keputusan dan peristiwa operasional. Simpan penanda deduplikasi minimal selama profil aktif atau sampai penghapusan yang disadari pemilik. Hapus token, parameter URL rahasia, cookie, pesan mentah dan alamat wallet lengkap dari log. Simpan pemetaan wallet terpisah dari data analitik. Penghapusan dan pemulihan harus ikut mengatur cadangan. RC1 belum menjalankan pekerjaan retensi.

**Integritas.** Trigger mencatat pemberian, pencabutan dan penggunaan izin simulasi pada database yang sama. Tabel ini tidak kebal terhadap administrator database. Sebelum rilis, sediakan audit terpisah dengan akses terbatas, ekspor periodik dan pemeriksaan celah urutan. Jangan mengklaim log tahan manipulasi hanya karena menggunakan hash.

### Contoh laporan operator

```text
PKI • SIMULASI • Ink 57073 • satu profil
Sumber berhasil 2/3   Gagal 1   Sinyal unik 4
Tutup 1   Berbayar 1   Tinjau 2   Layak 0
Kirim 0   Hasil tidak pasti 0
Contoh #17 • REVIEW • CHAIN_UNKNOWN
Harga mint 0 ETH • Kontrak belum dapat diperiksa
Langkah berikutnya • Pantau pengumuman resmi
```

Contoh di atas sepenuhnya fiktif. Laporan produksi harus selalu menyebut waktu UTC, ID siklus, versi kebijakan, bukti dan umur data. Bedakan nol hasil, nol eksekusi, pekerjaan tertunda dan sumber gagal. Alarm prioritas tinggi untuk percobaan tanpa izin, salah kirim, anggaran bocor atau izin lama yang dipakai kembali. Tiga hasil EMPTY dengan sumber sehat cukup menjadi informasi. Tiga kegagalan akses beruntun memerlukan alert terpisah.

## 08 · Kuota dan pilihan infrastruktur

| Sumber daya | Anggaran usulan RC1 per hari UTC | Saat mendekati batas |
|---|---:|---|
| Pemicu Cron 10 menit | 144 slot normal | Periksa kontrol dan kesehatan dahulu. Satu tugas berat maksimal per slot. |
| Baca sumber atau situs | 48 pekerjaan | Satu counter gabungan. Alokasi awal 24 penemuan dan 24 verifikasi sebagai pedoman, tanpa jaminan throughput. |
| Panggilan model | 20 | Tunda panggilan. Bila pemeriksaan kedua belum lengkap, hasil tetap REVIEW. |
| Browser | 6 sesi dan 360 detik | Cadangkan maksimal 60 detik per sesi sebelum mulai. Jangan render bila salah satu batas gagal. |
| Klaim simulasi | 3 lintas seluruh mode | Unik per wallet, kampanye dan fase. Batas tidak bertambah saat izin diperbarui. |

Angka ini adalah batas internal usulan. Biaya aktual dipengaruhi CPU, durasi browser, panggilan jaringan, operasi D1, ukuran input dan keluaran model serta penggunaan akun lainnya. Rujukan [Workers](https://developers.cloudflare.com/workers/platform/limits/), [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/), [Browser Run](https://developers.cloudflare.com/browser-run/pricing/) dan [D1](https://developers.cloudflare.com/d1/platform/pricing/) harus diperiksa ulang saat pengujian cloud. Berdasarkan riset awal, CPU Workers Free untuk Cron 10 ms dan Browser Run gratis 10 menit per hari adalah risiko utama. Durasi menunggu jaringan berbeda dari CPU. Pengujian lokal tidak menjamin kelulusan batas ini.

Reservasi kuota dalam kode berlaku per jenis operasi. Reservasikan jumlah sesi dan detik sebelum membuka browser, tahan bila salah satunya gagal dan terima kemungkinan kuota terbuang secara konservatif. Model perlu pemeriksaan unit aktual, browser perlu pengukur waktu dan penghentian sesi. Jangan menaikkan tarif layanan secara otomatis. Pembacaan ringan tetap dapat dilanjutkan selama anggarannya tersisa.

**Pilihan yang ditunda.** Hermes memerlukan gateway aktif untuk penjadwalan menurut [dokumentasinya](https://hermesagent.com/docs/user-guide/features/cron). VPS, Playwright selalu aktif, fine-tuning dan paket MCP berkemampuan transaksi menambah biaya atau hak akses. Pertimbangkan kembali hanya setelah profil beban nyata menunjukkan kendala dan pemilik menyetujui perubahan anggaran. Referensi teknis lain mencakup [Ink](https://docs.inkonchain.com/general/network-information), [explorer Ink](https://docs.inkonchain.com/tools/block-explorers), [aturan X](https://help.x.com/en/rules-and-policies/x-automation) dan [Discord](https://docs.discord.com/developers/docs/intro).

## 09 · Peta ancaman dan bukti untuk auditor

| Risiko | Bukti saat ini | Syarat tambahan sebelum rilis |
|---|---|---|
| Halaman berbahaya mengubah instruksi atau meminta rahasia | Pengujian SECRET dan INJECTION, aturan deterministik | Uji teks tersamar, URL berantai, manipulasi nama, data hilang, input multilingual dan penolakan aksi LLM |
| Izin lama dipakai pada form baru | G2, G3, G5 dan emulator D1 | Pengikat snapshot dari sumber nyata, uji perubahan sesudah persetujuan, pemalsuan callback, penolakan dan kedaluwarsa |
| Pengiriman ganda atau penghentian terlambat | G4, G6, G7, kunci unik dan epoch | Uji restart, perbedaan waktu, dua perangkat, STOP bersamaan dengan jaringan, bukti pihak ketiga dan rekonsiliasi |
| Klaim keliru saat kontrak belum ada atau berbeda fase | E CHAIN_UNKNOWN, E CHAIN_MISMATCH, pemeriksaan biaya | Uji pada kontrak contoh, fase khusus dan data RPC yang bertentangan. Catat nomor blok serta batas usia tiap bukti. |
| Belajar dari label palsu atau mengubah kode sendiri | A hanya menerima label owner, D menghasilkan usulan | Autentikasi pemilik, riwayat koreksi dan persetujuan rilis di luar agen |
| Biaya dan kebocoran data | Tes reservasi UTC dan tidak ada akses jaringan eksternal dalam inti | Uji beban pada akun Free, pembatas egress, redaksi log, retensi, pemulihan cadangan dan isolasi komponen |
| Gagal diam-diam | Tes EMPTY, QUARANTINE dan duplikasi siklus | Pemantau terpisah mendeteksi dua interval tanpa heartbeat, uji notifikasi tertunda dan siklus START yang tidak selesai |

### Hasil yang dapat direproduksi

RC1 menyertakan 53 uji lokal. R01–R10 mempertahankan sepuluh kalimat acuan terdahulu dengan fakta sintetis lain yang sengaja dibuat positif. Lima kalimat yang dulu menghasilkan ready kini menunjukkan CLOSED, BLOCK, REVIEW, REVIEW dan REVIEW. Pengujian ini mengukur keputusan fungsi pada contoh terkontrol. Tidak ada angka akurasi dunia nyata, prediksi keuntungan atau jaminan bebas scam.

Uji Miniflare terpisah memakai emulator D1 lokal. Skema dijalankan dua kali. Dari tujuh permintaan reservasi sesi, enam diterima. Dari lima permintaan identik serentak, satu memperoleh klaim. Setelah itu, dua dari enam permintaan kampanye berbeda mendapat sisa kuota harian. Jalur persetujuan usang, pencabutan dan STOP juga diperiksa. Uji awal menemukan bahwa pemeriksaan persis satu perubahan baris bisa salah saat trigger menambah pencatatan. Implementasi kini memeriksa adanya perubahan dengan klaim unik dan menguji jumlah event secara terpisah.

**Pembatasan pengujian.** Urutan tes STOP tidak membuktikan penghentian permintaan jaringan yang sudah berjalan. Simulator mempercayai identitas pemilik dan fakta yang diberikan oleh pemanggil internal. Tidak ada autentikasi nyata atau bukti situs aktual di dalamnya. Tes yang lulus tidak menggantikan audit adaptor, izin dan infrastruktur.

## 10 · Tahapan rilis dan pemulihan

| Fase | Hasil yang diperlukan | Batas kelulusan |
|---|---|---|
| 0 · Framework | Prototipe lokal, uji kebijakan, skema, simulasi D1 dan laporan | Sepuluh regresi sesuai, tes izin dan kuota lulus. Auditor dapat menjalankan ulang dan menjelaskan alasan. RC1 tersedia untuk telaah. |
| 1 · Observasi | Adaptor terbatas, log, pengukuran biaya dan verifikasi sumber | Sedikitnya tujuh hari observasi, setiap slot terhitung atau dijelaskan, nol pengiriman, tidak ada pelanggaran kuota. Verifikasi manual semua kasus layak dan sampel penolakan. |
| 2 · Asisten | Telegram terautentikasi, pratinjau, penolakan, pembekuan dan rekonsiliasi | Uji pada formulir milik tim dengan data tiruan. Nol izin lintas kampanye, replay atau POST ganda. Uji pemulihan cadangan dan STOP. |
| 3 · Pilot terbatas | Adaptor satu platform resmi dengan izin eksplisit. ASSIST terlebih dahulu. | Audit independen lulus dan pemilik mengaktifkan secara sadar. Mode AUTO tetap mati sampai hasil evaluasi nyata memadai. |
| 4 · Mandat terbatas | AUTO untuk platform yang lolos pilot | Usulan minimal 14 hari observasi dan 30 keputusan layak yang diperiksa manusia lintas setidaknya tiga kampanye, nol salah-lolos kritis. Jika volume kurang, tetap ASSIST. Tinjau ulang saat terjadi perubahan platform. |

Angka kelulusan fase 1–4 merupakan usulan konservatif untuk dibahas auditor. Sampel kecil yang sempurna tidak membuktikan risiko nol. Laporkan pecahan mentah, ukuran sampel, keputusan yang belum dilabeli, kesalahan lolos dan peluang valid yang terlewat. Jangan menyebut akurasi bila penyebutnya nol. Satu salah kirim atau penggunaan izin tidak sah harus menghentikan pengiriman dan memulai investigasi.

### Migrasi v2 tanpa kehilangan riwayat

1. Sebelum pilot, pemilik memeriksa status v2 dan menonaktifkan pengiriman melalui pki safe. Skema dan CLI v3 bukan pengganti langsung v2. Jangan menghapus folder, Cron atau D1 lama selama tahap audit.
2. Ekspor cadangan privat dan inventaris tabel. Cadangan pki backup tidak mencakup seluruh database. Buat cadangan D1 lengkap secara terpisah dan uji pemulihan di lingkungan terisolasi.
3. Gunakan database v3 baru. Impor host dari receipts dan attempts v2 sebagai v3_legacy_hold, termasuk percobaan dengan hasil tidak pasti. Normalisasi www, periksa alias dan rekonsiliasi manual. Jangan mewarisi mode live, izin host, token atau kredensial.
4. Jalankan v3 dalam observasi. Bandingkan jumlah host lama tanpa kehilangan catatan, penyebab perbedaan keputusan, kuota gabungan dan kesehatan sumber. Jangan biarkan v2 dan v3 mengirim secara bersamaan.
5. Bila gagal, aktifkan STOP di v3, cabut mandat, putus jalur pengirim dan salin riwayat percobaan baru ke daftar tahan bersama. Pulihkan v2 hanya dalam simulasi. Rekonsiliasi hasil tidak pasti sebelum mempertimbangkan pengiriman lagi.

### Keputusan yang masih perlu pengesahan

- Apakah batas mandat AUTO 24 jam dan maksimal tiga percobaan per hari sudah sesuai untuk pilot? Keduanya dapat diperketat.
- Apakah proyek prakontrak tetap hanya dipantau? Dev Lead merekomendasikan REVIEW sampai ada kebijakan khusus yang diaudit.
- Platform mana yang mengizinkan integrasi dan bisa menyediakan lingkungan uji? Belum ada platform yang disetujui untuk pengiriman nyata.
- Bagaimana pemilik memulihkan akses ketika Telegram atau HP hilang? Usulan awal menggunakan akses administratif Cloudflare terpisah dan prosedur pembekuan yang diuji.

## 11 · Menjalankan dan mengaudit paket

Ekstrak ZIP, lalu masuk ke folder PKI-v3. Gunakan Node.js 24. Perintah berikut tidak membutuhkan token, akun, koneksi Cloudflare atau wallet. SQLite di Node 24 bisa menampilkan peringatan fitur eksperimental.

```sh
node --test tests/*.test.mjs
node demo.mjs
```

Untuk uji D1 opsional, gunakan lingkungan pengembangan terpisah yang memiliki Miniflare 5.20261217.1 seperti saat pengujian. Jalankan **node tools/check-d1.mjs** dari root paket. Dependensi emulator tidak disertakan. Di Android, cara termudah membaca dan mencoba keputusan adalah membuka Lab-PKI-v3.html di browser tanpa memasang program.

| Lokasi dalam ZIP | Bahan telaah |
|---|---|
| about.md dan Lab-PKI-v3.html | Spesifikasi dan laboratorium interaktif dengan kebijakan JS yang sama |
| src/policy.mjs dan src/fixtures.mjs | Aturan, kontrak fakta dan data fiktif yang dipakai pengujian |
| src/agents.mjs dan src/cycle.mjs | A sampai D dan integrasinya dengan pemeriksa E dalam siklus kering |
| src/gate.mjs dan sql/schema.sql | Otorisasi simulasi, epoch, batas harian dan penyimpanan |
| tests dan tools/check-d1.mjs | Uji regresi, SQLite, alur, dan emulator D1 |
| audit | Hasil pengujian, contoh jejak keputusan serta daftar periksa auditor |
| SHA256SUMS.txt | Pemeriksaan integritas file paket. Simpan salinan pembanding dari sumber tepercaya. |

**Posisi rilis** — RC1 siap masuk review teknis. Keputusan go-live masih ditahan. Tidak ada perintah dalam paket yang mengunggah Worker atau mengirim alamat wallet.
