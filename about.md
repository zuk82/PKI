# PKI v3 · Titik lanjut RC3

**R1 dibekukan untuk audit. Keputusan sementara Dev Lead adalah REVISE.** R1.1 masih usulan. R2 belum dimulai. Pengiriman dan aktivasi sumber nyata tetap ditunda.

## Mulai di sini

1. Baca [arah dan urutan RC3](blueprint.md) serta [rekap tujuh lingkup audit RC2](records/RC2.md).
2. Baca [bukti R1 dan keputusan yang tertunda](records/R1.md). Cocokkan SHA sebelum menguji. Gunakan sumber dari commit kandidat. Cabang checkpoint memiliki dokumen tambahan dan mengganti about.md untuk navigasi.
3. Tugas berikutnya adalah menutup penilaian A1 dan A5 atas R1. Untuk menjaga independensi, berikan kepada pemeriksa baru hanya snapshot, mandat bersih dan kriteria penerimaan sebelum mereka membaca hasil pemeriksa lain.
4. Dev Lead menilai bukti dan menetapkan lingkup revisi. Simpan keputusan berikutnya dengan [format serah terima](records/FORMAT.md). Catatan ini tidak memberi izin mengubah layanan, merilis atau mengirim formulir.

| Acuan | Tujuan |
|---|---|
| [main · RC1](https://github.com/zuk82/PKI/blob/d732f17ebbd8c3c39b07a54bb70550c1d507a247/about.md) | Rancangan awal dan simulasi |
| [rc2 · RC2](https://github.com/zuk82/PKI/blob/34629157eea31a596abac5f26ef500144c4af687/about.md) | Spesifikasi modul dan pembanding |
| [rc3-r1 · kandidat](https://github.com/zuk82/PKI/tree/f9b503db6e3ca88701330578bacb16f6873e11d6) | Snapshot eksekutor yang diaudit |
| [checkpoint · riwayat](https://github.com/zuk82/PKI/commits/checkpoint/) | Catatan lintas sesi dan keputusan |

Kode dan log bawaan yang diwarisi cabang ini mengikuti kandidat. Log RC2 bukan bukti pengujian R1. Jangan menggabungkan cabang dokumentasi ini ke cabang rilis.

## Eksperimen otonomi terpisah

**[D06 · Rekonsiliasi status](records/D06.md) · PARTIAL.** Owner melaporkan C1 terjadwal dengan MODE=CHECKIN. Reward otomatis belum terverifikasi. D06 BLOCK untuk aktivasi tambahan. Periksa status sebelum tindakan dan jangan mengulang instalasi.

[Implementasi D01](records/D01.md) → [Audit D02](records/D02.md) → [Rekonsiliasi D03](records/D03.md) → [Perbaikan D04](records/D04.md) → [Kesiapan dan hambatan D05](records/D05.md).

[Kode dan bukti pada muse-daily](https://github.com/zuk82/PKI/tree/f9391b31015182febc43cc9a1be33537fa4014c9). D05 diterima lokal. OFF dan Cron kosong menggambarkan paket persiapan. Keputusan R1 tetap.

## Roadmap setelah evaluasi D07

[SQ-01 · Social Quest Adapter](records/SQ-01.md) · Arah disetujui Owner. MUSE direncanakan memakai kembali izin akun yang sah untuk tugas sosial NFT Ink dan testnet. Implementasi dan aktivasi masih ditunda. [Keputusan awal](https://github.com/zuk82/PKI/commit/4bd6691541a597decb7d394aa62e0eaba074e4a2).

## D07 · Riwayat keputusan setelah M9 (digantikan M12)

[Audit awal 7A31](records/D07-AUD-7A31.md) → [Audit ulang 8B42 dan kasus uji DL-06](records/D07-REAUDIT-8B42.md) · [Bukti tetap](https://github.com/zuk82/PKI/blob/cfd47baa1eb93a11a633290f3648d6b573487002/records/D07-REAUDIT-8B42.md).

**REVISE terbatas.** DL-01 sampai DL-05 ditutup untuk simulasi offline. DL-06 masih terbuka karena urutan riwayat yang salah dapat meloloskan check-in. Langkah berikutnya adalah regresi dan perbaikan DL-06 pada cabang implementasi setelah mandat Owner. D07 OFF, aktivasi tambahan D06 BLOCK.


## D07 · Keputusan terkini setelah M12

[Audit ulang 6C21](records/D07-REAUDIT-6C21.md) · [Bukti tetap](https://github.com/zuk82/PKI/blob/e2185ed0213d8686a1a50c1b7b26b1009700c08e/records/D07-REAUDIT-6C21.md). **DL-01 hingga DL-06 selesai dalam simulasi offline.** Dev Lead menerima perbaikan teknis M11. Menunggu keputusan Owner atas kandidat offline. Sebelum pilot, periksa status C1 dan Cron D06 secara baca-saja serta syarat operasional lain. D07 tetap OFF dan aktivasi tambahan D06 BLOCK.

## D07 · Integrasi produksi setelah PD5

[Audit desain Dev Lead 9A41](records/D07-PROD-REVIEW-9A41.md) · [Bukti tetap](https://github.com/zuk82/PKI/blob/e2ddde3b7814eb82f4351e4a9d8a848ba1b91928/records/D07-PROD-REVIEW-9A41.md). **REVISE terbatas.** Pertahankan topologi dan penerimaan teknis M11 offline. Sebelum pilot, buktikan kelayakan kalender 7/7, tetapkan cadangan STOP dan lengkapi bukti penyedia. Berikutnya revisi dokumen dan audit independen G0. C1 belum terverifikasi. D07 OFF dan aktivasi tambahan D06 BLOCK.
