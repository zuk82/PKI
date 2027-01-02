# Arah RC3

MUSE ditujukan untuk menemukan peluang whitelist sebelum dan sesudah kontrak terbit. Prioritas awal satu alamat EVM publik, Ink Mainnet 57073, free mint, tanpa UNX. Perluasan jaringan menunggu validasi Ink. Target biaya Rp0 masih perlu pengukuran gabungan dengan v2.

**Sasaran RC3 adalah pembuktian kelayakan pilot observasi baca-saja.** Ukur peluang yang ditemukan tepat waktu, terlewat, keliru ditolak dan keliru diloloskan. Catat sumber, periode, alasan dan pembanding. Uji sintetis belum menunjukkan banyaknya peluang nyata yang memenuhi syarat.

## Alur keputusan

Sinyal berizin → identitas sumber dan proyek → kampanye dan fase → revisi serta bukti negatif → validasi waktu, harga dan syarat → izin metode → laporan pemilik. Bukti yang belum cukup menahan keputusan. Kegagalan RPC tidak membuktikan kontrak belum terbit. Pembatalan atau konflik harus bertahan meskipun urutan kedatangan berubah.

- **Mode A** menargetkan pendaftaran otonom dengan alamat publik. Perlu izin eksplisit proyek dan platform untuk metode yang sama, mandat pemilik dan bukti hasil. UNKNOWN ditahan, FORBIDDEN diblokir. Biaya pendaftaran, platform dan mint harus nol tanpa deposit. Gas mint mendatang dilaporkan terpisah.
- **Mode B** menandai tugas sosial sebagai B_PENDING. Setelah evaluasi pilot D07, [Social Quest Adapter](records/SQ-01.md) direncanakan untuk NFT Ink dan testnet. MUSE dapat memakai kembali izin resmi yang masih berlaku agar pemilik tidak perlu login untuk setiap tugas. Otomatisasi memerlukan izin platform, proyek dan pemilik. Status OFF. Modul N ditunda.
- **Mode C** menyajikan informasi dan alasan penahanan. Pemberitahuan eksternal belum diaktifkan.

ASSIST dan AUTO adalah tingkat izin tindakan. Tidak ada kewenangan transaksi, penyimpanan rahasia wallet atau penandatanganan. STOP dan perubahan epoch tetap mengikat.

## Urutan dan syarat selesai

| Paket | Hasil yang harus diuji | Pemeriksa |
|---|---|---|
| R1 · K01 | Revisi tertinggi, veto terlambat, konflik, duplikat dan restart konsisten | A1, A5 |
| R2 · K02–03 | Setelah R1 diterima, rekonsiliasi sumber, pemulihan karantina dan laporan lengkap | A1, A5, A7 |
| R3 · K05–07 | Setelah kontrak data stabil, hitung GET pada waktu kirim, patuhi Retry-After dan ukur biaya DB | A6, A5 |
| R4 · K04, K08 | Setelah R2–R3, ukur tenggat luput, pemerataan dan bobot per kampanye | A6, A1, A7 |
| R5 · K09 | Bekukan korpus dahulu. Integrasikan setelah R2. Pisahkan identitas, fase, biaya dan izin | A2, A5 |
| R6 · K10–11 | Setelah R5, uji satu otoritas dan kesesuaian formulir secara terisolasi | A3, A4 |
| R7 · K12 | Uji ulang build, kontrol Android, penghentian, biaya dan pemulihan | A7, Dev Lead |

Sebelum memutuskan pilot observasi, tuntaskan R1–R5 dan R7, audit integrasi pada SHA terkunci, buktikan izin sumber serta batas biaya, lalu minta keputusan pilot terpisah. R6 tetap simulasi terisolasi. Aktivasi pendaftaran perlu audit tindakan tersendiri.
