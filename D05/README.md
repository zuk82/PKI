# Baca dahulu · D05

**Status D06 masih BLOCK.** Mulai dari [matriks keputusan](Mandat-D05.md), [kuota](Kuota.md) dan [runbook](Runbook.md). [Contoh OFF](wrangler.off.jsonc) tidak berisi ID nyata, secret, tanggal mulai atau cron. Jangan gunakan konfigurasi bawaan ZIP D04 untuk persiapan cloud. [Selisih aktivasi](activation.proposal.diff) hanya untuk tinjauan. Tidak ada perintah deploy di paket ini.

## Verifikasi lokal

Gunakan direktori terpisah, Node 24, paket lokal Wrangler 4.177.0 dan Miniflare 5.20261217.1 dengan workerd 1.20261217.1. Jalankan dari direktori ini. Jika perlu, siapkan dependensi dari cache lokal dengan `npm install --offline --no-save --no-package-lock --ignore-scripts --no-audit --no-fund wrangler@4.177.0 miniflare@5.20261217.1`. Tidak perlu login, akun atau variabel lingkungan Cloudflare. Jalankan di lingkungan bersih tanpa kredensial.

```bash
sha256sum -c SHA256SUMS
git apply --check activation.proposal.diff
node check-config.cjs
node verify.mjs
```

`check-config.cjs` membaca konfigurasi melalui parser Wrangler dengan koneksi keluar diblokir. `verify.mjs` menjalankan OFF melalui workerd lokal, memeriksa handler 404 lewat dispatch lokal, dan memakai D1 Miniflare persisten terpisah. Panggilan logika simulasi memakai jam virtual dan respons dalam memori. Tidak ada pendaftaran cron, pemasangan secret, pembacaan data produksi, atau penerapan diff. STOP diuji hanya pada basis lokal sementara. Direktori baru dibuat untuk setiap putaran dan riwayatnya tidak dihapus. Bandingkan dengan [log tes](tests.txt) dan [log parser](config-test.txt).

## Reproduksi identitas D04

Jalankan contoh berikut di direktori D05 hasil ekstraksi dengan ZIP D04 dan klon sumber lokal di direktori induk. Sesuaikan dua lokasi bila perlu. Tidak ada fetch, push atau perubahan checkout.

```bash
set -eu
ZIP=../MUSE-D04-Dev-Lead.zip
REPO=../PKI-D04
BASE=01776511c11f2c86a3df03a0058db697fb773c62
echo "31046926edc740f39ca662d851826cdf393639c4c0cb55e8c5df6bcf9d6e6e64  $ZIP" | sha256sum -c -
test "$(git -C "$REPO" rev-parse "$BASE^{commit}")" = "$BASE"
LAB=$(mktemp -d)
unzip -q "$ZIP" -d "$LAB/zip"
(cd "$LAB/zip" && sha256sum -c SHA256SUMS && sha256sum -c daily/SHA256SUMS)
mkdir "$LAB/tree"
git -C "$REPO" archive "$BASE" daily | tar -x -C "$LAB/tree"
(cd "$LAB/tree" && sha256sum -c daily/SHA256SUMS &&
  git apply --check ../zip/MUSE-D04.patch && git apply ../zip/MUSE-D04.patch &&
  diff -r daily ../zip/daily && sha256sum -c daily/SHA256SUMS)
cmp daily/worker.mjs "$LAB/tree/daily/worker.mjs"
cmp daily/schema.sql "$LAB/tree/daily/schema.sql"
```

[Verifikasi D04](verification.txt) dan [daftar sumber publik yang dikunci ke revisi](sources.tsv) disertakan. Hash sumber berlaku atas isi berkas asli di repositori resmi, bukan halaman HTML GitHub. Semua 24 isi berkas telah dicocokkan kembali. [Formulir H1–H8](harian.csv) diisi pada salinan terpisah setelah persetujuan.
