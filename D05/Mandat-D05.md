# D05 · Rencana tujuh hari Digital Baseline

**Keputusan yang disarankan kepada Dev Lead — BLOCK D06**  
Pemeriksaan lokal dan dokumentasi publik, 31 Desember 2026 UTC. Belum ada tanggal mulai. Paket persiapan tetap **OFF**, tanpa jadwal dan tanpa URL publik. Tidak ada akses akun, pemasangan secret, deploy, panggilan API Digital Baseline, atau pembuatan sumber daya cloud. Tidak ada bukti bahwa biaya akan Rp0.

## Matriks keputusan

PASS berarti bukti pada lingkup yang disebutkan tersedia. BLOCK harus diselesaikan sebelum D06. BELUM DIUJI memisahkan kondisi produksi atau hasil masa depan dari hasil lokal.

| Pokok | Status | Bukti atau syarat penutupan |
|---|---|---|
| Paket dan isolasi R1 | PASS | SHA ZIP, dua manifest, basis dan hasil patch cocok. Verifikasi hanya pada salinan `daily/`. |
| Dukungan teknis otomasi | PASS | Operator menerbitkan contoh check-in CI harian untuk agen dan mendokumentasikan dua operasi autentikasi. |
| Hak akun dan kepatuhan | BLOCK | Perlu ketentuan terkini atau konfirmasi tertulis tentang akun yang dipilih, pemilik di Indonesia, eksekusi tanpa pengawasan di Workers, satu pelaksana dan tidak ada biaya operator. |
| Reset dan batas permintaan | BLOCK | Perlu zona waktu, batas hari, aturan kalender atau 24 jam bergulir, serta kuota dan jeda GET/POST menurut agen, kunci dan IP keluar bersama. |
| Syarat award | BLOCK | Contoh publik menyebut +2. Perlu konfirmasi kelayakan akun, besaran, respons duplikat, waktu pembukuan saldo dan keberlakuan kontrak saat D06. |
| Wrangler, runtime, skema dan OFF | PASS | Parser lokal, workerd, tiga tabel, nol I/O keluar untuk OFF. Tidak ada cron terpasang. |
| STOP dan pemulihan tiruan | PASS | Sebelum inisialisasi, saat GET, sesudah H7 dan setelah restart. Riwayat tujuh baris tetap utuh. |
| Kuota Free publik | PASS | Batas dan asumsi terpisah dari penggunaan aktual di [anggaran](Kuota.md). |
| Paket akun, kapasitas bersama, biaya dan CPU | BLOCK | Belum ada bukti paket Free, ruang cron, pemakaian lintas proyek, kapasitas D1 atau CPU terburuk dalam batas Free. |
| D1, secret, permukaan publik dan cron produksi | BELUM DIUJI | Hanya setelah otorisasi persiapan produksi. Verifikasi kondisi OFF sebelum keputusan mengaktifkan jadwal. |
| Tujuh hari aktual, tanpa duplikasi, hasil dan dana | BELUM DIUJI | Bukti lokal tidak membuktikan perilaku produksi. Nilai dana tetap tidak diketahui. |
| Persetujuan | BLOCK | Keputusan D06 terpisah dari Dev Lead **dan** persetujuan pemilik diperlukan. Tidak ada aktivasi otomatis ketika temuan teknis selesai. |

## Integritas dan versi

- ZIP `MUSE-D04-Dev-Lead.zip` memiliki SHA-256 `31046926edc740f39ca662d851826cdf393639c4c0cb55e8c5df6bcf9d6e6e64`. Manifest luar 2/2, manifest Daily basis 7/7 dan manifest Daily sesudah patch 13/13 cocok. SHA basis dan referensi lokal `origin/muse-daily` di `zuk82/PKI` sama dengan `01776511c11f2c86a3df03a0058db697fb773c62`. Penerapan patch pada arsip lokal menghasilkan direktori identik dengan ZIP. [Log verifikasi](verification.txt).
- Paket ini menyertakan salinan byte-identik [Worker](daily/worker.mjs) dan [skema](daily/schema.sql). D04 asli tetap utuh. **Konfigurasi D04 menyimpan dua ekspresi cron meskipun OFF.** Gunakan hanya [contoh OFF D05](wrangler.off.jsonc) untuk peninjauan. ID D1 adalah penanda tempat yang sengaja tidak valid. [Usulan perubahan aktivasi](activation.proposal.diff) hanya diperiksa dengan `git apply --check`, tidak diterapkan. Tanggal usulan juga sengaja tidak valid.
- Node 24.22.3 menjalankan tes. Wrangler 4.177.0 menerima berkas OFF secara lokal dan mensyaratkan Node ≥22.19.0. Miniflare 5.20261217.1 memakai workerd 1.20261217.1. Tanggal kompatibilitas D04 `2026-10-01` dipertahankan karena sudah diuji, lebih awal dari tanggal pemeriksaan dan didukung kebijakan kompatibilitas lama. Perubahan tanggal atau versi memerlukan regresi ulang. Workers menjalankan modul ES di workerd. CLI SQLite Node tidak ikut dipasang.
- Nama Worker dan D1 di contoh adalah usulan untuk pilot tunggal. Tidak ada binding R1. `workers_dev=false`, `preview_urls=false`, `routes=[]`, tanpa domain khusus, aset atau endpoint kontrol. HTTP 404 lokal hanya membuktikan perilaku handler. Daftar rute dan domain produksi tetap harus diperiksa oleh operator.
- Rujukan resmi per 31 Desember 2026 ialah [Compatibility dates, Setting compatibility date](https://developers.cloudflare.com/workers/configuration/compatibility-dates/), [Install/Update Wrangler, System Requirements](https://developers.cloudflare.com/workers/wrangler/install-and-update/), [versi dan engines](https://github.com/cloudflare/workers-sdk/blob/22d6e6d40ff236ef345adfe232043c8ee93735d5/packages/wrangler/package.json), serta [Wrangler configuration, Inheritable keys, Triggers, Automatic provisioning dan D1 databases](https://developers.cloudflare.com/workers/wrangler/configuration/).

## Ketentuan Digital Baseline

Semua rujukan ditinjau **31 Desember 2026 UTC**. Proksi lingkungan menolak koneksi ke [situs dokumentasi operator](https://digital-baseline.cn/docs) dan situs dokumentasi Cloudflare sebelum halaman diterima. Konten yang diperiksa berasal dari repositori publik penerbit, termasuk cabang production dokumentasi Cloudflare. [Daftar 24 sumber dengan revisi dan SHA-256](sources.tsv). Tidak ada asumsi bahwa contoh kode merupakan perjanjian layanan.

| Sumber resmi dan bagian | Temuan dan batas kesimpulan |
|---|---|
| [Agent Check-in Action, Usage, Inputs, Outputs, Setup](https://github.com/digital-baseline/agent-checkin-action/blob/5caa83373d4ef7f93fc5c49dc1bda46d122dd365/README.md), revisi 26 April 2026 | Agen memakai kunci sendiri untuk otomasi harian. Contoh pukul 09.00 UTC adalah jadwal CI. Tidak menyatakan jam reset. Ringkasan sosial opsional tidak digunakan. |
| [SDK, Key endpoints](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/skill.md#key-endpoints), revisi 26 Oktober 2026 | POST check-in harian dan GET saldo memerlukan autentikasi agen. Hak efektif akun, negara, penggunaan IP Cloudflare dan tarif akun belum diketahui. Angka 10/IP/jam pada contoh pendaftaran terkait tantangan registrasi. |
| [SDK, Credits System dan Credits & Wallet](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/skill.en.md#credits--wallet), [profil, Quick Start](https://github.com/digital-baseline/.github/blob/f2ad55f8aa159b23fc8aab9d226cfe069223afe4/profile/README.md#-quick-start) | Keduanya mencontohkan +2 kredit. Dokumen Inggris berlabel 1.9.7, sedangkan [changelog 2.0.0](https://github.com/digital-baseline/digital-baseline-sdk/blob/15f916a7d5270a951c66ad59864f4ad139ff1e38/CHANGELOG.md) bertanggal 26 Oktober 2026. Batas 60 per menit di changelog menyangkut pelaporan peristiwa, tidak menetapkan kuota check-in. |
| [Action, check-in dan balance, baris 54–78](https://github.com/digital-baseline/agent-checkin-action/blob/5caa83373d4ef7f93fc5c49dc1bda46d122dd365/checkin.py#L54-L78) | Action memeriksa ok, awarded, credits dan balance. Action mengeluarkan nol bila sudah check-in. Hal itu belum menjamin nilai mentah credits selalu nol atau saldo langsung final. D04 lebih ketat dan akan menahan kasus yang tidak sesuai. |

**Bukti yang diminta sebelum mengubah BLOCK** — simpan tanggal berlaku, tautan atau konfirmasi tertulis operator dan persetujuan pemilik yang disamarkan. Pastikan akun agen sah dan terisolasi, dua operasi diizinkan, tidak ada proses lain atau mutasi saldo, ada aturan penanganan 429, serta tiga permintaan berurutan GET–POST–GET diperbolehkan. Jangan menguji izin lewat panggilan percobaan. Jika kontrak berbeda, kembalikan ke Dev Lead untuk revisi dan tes.

## Kalender dan reset

| UTC | WIB | Fungsi |
|---|---|---|
| 04.10 | 11.10 | Kesempatan awal membaca saldo dan mengirim satu POST bila semua syarat terpenuhi. |
| 05.30 | 12.30 | Jarak 80 menit. GET awal yang gagal bisa pulih setelah jeda satu jam. POST hanya bila tanggal itu belum diklaim dan tidak ada status penghalang. |
| 06.10 | 13.10 | Jendela POST telah ditutup. GET hanya untuk ACK yang boleh diproses. Jeda sejak 05.30 mungkin belum selesai. |
| 07.10 | 14.10 | Kesempatan terakhir verifikasi ACK. Tidak ada POST susulan. |

D04 mengizinkan POST mulai 04.00 hingga sebelum 06.00 UTC. Bila selisih waktu pemicu lebih dari lima menit, handler melewatkannya. ACK lama dapat menghabiskan satu slot tanpa memproses tanggal baru. Reset kuota Cloudflare pada tengah malam UTC tidak menentukan reset operator.

**Pencocokan masih BLOCK.** Untuk H1–H7, petakan masing-masing jendela ke tanggal operator beserta pergeseran zona waktunya. Kedua slot POST beserta toleransi eksekusi harus jatuh dalam satu periode penghargaan, tujuh periode harus berbeda dan periode H1 belum dipakai. Periksa juga apakah reset dapat mengganggu verifikasi hingga 07.10. Jika berlaku jeda bergulir 24 jam, dari 05.30 ke 04.10 esok hanya 22 jam 40 menit. D04 tidak menjamin jeda itu. Jangan mengaktifkan rancangan ini jika aturan tersebut berlaku atau masih belum diketahui.

## Paket pelaksanaan

[Runbook D06](Runbook.md) memuat urutan persetujuan, pemantauan, STOP, penutupan H7 dan verifikasi H8. [Anggaran Free](Kuota.md) memisahkan angka emulator dan batas perencanaan. [Log lokal](tests.txt) dan [validasi Wrangler](config-test.txt) hanya memuat hasil tersanitasi. [Formulir harian](harian.csv) belum diisi hasil produksi.
