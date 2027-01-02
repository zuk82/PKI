# D07 production · Telaah Dev Lead PD4

**REVISE terbatas untuk target tujuh hari.** Pertahankan topologi. Belum ada izin implementasi produksi atau aktivasi. D07 OFF, aktivasi tambahan D06 BLOCK. Penerimaan M11 offline tetap berlaku pada lingkup teknisnya.

WO-PKI-D07-PROD-DESIGN-001 · D07-PROD-DESIGN-9A41 · Dev Lead · 2 Januari 2027 02.55 UTC. Telaah terbuka dengan pengetahuan audit M11. Ini masukan G0 untuk Owner dan auditor independen berikutnya. Tidak menggantikan auditor baru dalam [handoff G0–G7](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-HANDOFF.md#L11-L20).

## Bukti dan objek

- [PD4](https://github.com/zuk82/PKI/tree/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD) dan [PD5](https://github.com/zuk82/PKI/commit/1889f609279488640b7cdf17c56a6533856092de) memiliki tree D07-PROD `e7e1dc2eeb8ecc6693bf24d2cc5f30c37d3136ce` yang sama. PD5 hanya mengubah tiga catatan ops. Lima commit sejak M12. Manifest 6/6 dengan sha256sum -c SHA256SUMS.txt. SHA-256 manifest `6204a45a211cf56247574f44c7705636f4815d759e29cf200d6e65165c75ffbd`.
- D07 identik dengan [M11](https://github.com/zuk82/PKI/tree/4276455fed2cd7559d8530887a1f27b4ae8255de/D07), tree `7c1dc0156e3f426b2e76a774506bcb6866820911`. Salinan Git terpisah, telaah enam dokumen, hitung ulang dan simulasi lokal M11. LOCAL_ONLY. 42 kasus rancangan baru belum dijalankan. CI tidak dijalankan. Tanpa akun, rahasia, deploy, Cron atau check-in nyata.
- [Peta kesenjangan](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-GAP.md) memisahkan kode yang dapat dipakai ulang dari kendali sintetis. [Protokol pengiriman](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-SAFETY.md#L39-L49) menempatkan izin dan transport di penjaga yang sama. Jika D1 hilang setelah POST, efek terbuka dan jurnal eksternal terhadap D1 menahan pengiriman ulang. Pemulihan run lama dilarang. STOP yang telah tercatat di penjaga dapat memblokir kirim baru walau D1 mati. Permintaan yang sudah keluar tidak bisa ditarik. Kendali masih bergantung pada akun dan platform Cloudflare. Skenario ini dinilai dari dokumen, belum dibuktikan pada runtime.

## PD-DL-01 · P1 untuk target 7/7 · Uji kelayakan waktu sebelum mulai

[Acuan kalender](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-ARCHITECTURE.md#L25-L31) · [A03 dan A08](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-TEST-MATRIX.md#L18-L26) · [M11 L178–186](https://github.com/zuk82/PKI/blob/4276455fed2cd7559d8530887a1f27b4ae8255de/D07/pilot.mjs#L178-L186).

Desain mengharuskan verifikasi H7 muat sebelum penutupan, tetapi belum mewajibkan pembuktian tujuh hasil bisa dicapai sebelum G6. Mengetahui finalDelay saja tidak cukup. Interval 24 jam 5 menit dengan slot 15 menit menggeser keberangkatan ideal 04.00 UTC pada H1 menjadi 05.30 pada H7. Dari 05.30 hingga 10.45 tersisa 315 menit. Setelah cadangan siklus 120 detik, batas ideal pada M11 menjadi 313 menit. Ini batas simulasi untuk kondisi berikut, bukan ketentuan penyedia.

| finalDelay sintetis (menit) | MATCH satu halaman | MATCH dua halaman |
|---:|---:|---:|
| 0 | 7 | 7 |
| 300 | 7 | 7 |
| 313 | 7 | 7 |
| 314 | 6 | 6 |
| 315 | 6 | 6 |
| 360 | 6 | 6 |
| 720 | 6 | 3 |

Tanpa gangguan, 314 menit cukup untuk membuat H7 kehilangan kesempatan. Pada 720 menit dengan dua halaman, verifikasi hari sebelumnya memakai 4 GET, menyisakan 8 dari 12. Persiapan baru perlu ruang 10 GET sehingga satu hari terlewat. Sistem tetap aman. Belum diketahui profil mana yang berlaku nyata.

**Syarat penutupan** · Wajibkan simulasi sebelum START dengan last C1 nyata, periode, masa tunggu, margin jam, keterlambatan, jumlah halaman, jatah dan batas tiap fase. Jika jalur ideal pun tidak mencapai tujuh hasil, tahan target 7/7 dan laporkan hari pertama yang gagal. Uji 313/314 menit, awal tertunda, 12 jam lintas hari dan profil yang diizinkan. Jangan mengurangi jeda, menambah POST atau memperpanjang pilot. Ubah sasaran hanya dengan persetujuan Owner.

### Reproduksi

Jalankan sebagai modul Node dari akar salinan M11 dengan fixture SQLite sintetis. Mesin dibuat ulang setiap slot. Tidak ada Digital Baseline atau Worker aktif.

```js
import {fixture,slot} from './D07/fixture.mjs'
import {DAY,SLOT} from './D07/baseline.mjs'
for(const pages of [1,2])for(const minutes of [0,300,313,314,315,360,720]){
 const x=fixture()
 x.plan.finalDelay=minutes*60000
 x.plan.pages=pages
 if(pages===2)x.reply=(q,reply)=>q.op==='history'?reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
 await x.start()
 for(let i=0;i<196;i++){x.restart();await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)}
 const s=await x.read()
 console.log(pages,minutes,x.count('checkin'),s.tasks.filter(t=>t.result==='MATCH').length,x.calls.length-x.count('checkin'),s.tasks.map(t=>t.result[0]).join(''))
}
```

## PD-DL-02 · P2 · Cadangan STOP perlu angka dan urutan prioritas

[Anggaran](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-BUDGET.md#L34-L44) menyediakan 16 permintaan kendali per hari stres dan meminta ruang darurat. [S04, S05](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-TEST-MATRIX.md#L35-L36) dan [O02](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-TEST-MATRIX.md#L70) belum membedakan habisnya jatah kendali biasa dari kegagalan platform. Contoh batas adalah 16 operasi biasa, kemudian STOP, resi hilang, pengulangan STOP dan pembacaan status saat D1 mati.

Tentukan jatah minimum untuk rangkaian darurat itu di dalam anggaran atau hitung ulang total. Tolak kontrol biasa sebelum menyentuh cadangan. Uji bahwa penjaga tetap dapat mengonfirmasi pemutusan bila platform sehat, tanpa D1. Ketika layanan tidak terjangkau, pertahankan UNKNOWN dan jalur alternatif. Ini kekurangan spesifikasi uji, bukan bukti STOP ditembus.

## Temuan sumber baru untuk G1

[Dokumentasi publik Digital Baseline](https://digital-baseline.cn/docs) dapat dibaca pada pemeriksaan ini. GET /api/v1/agents/me menggunakan API key untuk informasi agen saat ini. GET /credits/me dan GET /credits/transactions memakai basis /api/v1. POST /credits/checkin menyebut +2 poin sekali per hari. Rotasi kunci /agents/me/rotate-key memerlukan tanda tangan DID. Bedakan rotasi dari penonaktifan akun. Tidak ada permintaan ke endpoint akun.

Perbarui [register P1–P8](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-ARCHITECTURE.md#L35-L49) untuk memasukkan sumber tersebut. Identitas bidang respons, periode reset UTC, finalitas, hak akun, biaya, latensi pencabutan dan bukti pengiriman tetap perlu verifikasi. Jangan menafsirkan sekali sehari sebagai reset tengah malam UTC.

## Anggaran dan penyerahan

Hitung ulang tiga profil dengan N,C,J,A masing-masing (28,0,1,6), (32,4,3,9), (56,16,56,13). Hasil harian dan mingguan sesuai [tabel PD4](https://github.com/zuk82/PKI/blob/1766e5e7814d89c694d7f75084d615bb500a3068/D07-PROD/D07-PROD-BUDGET.md#L46-L71) untuk SQL, proyeksi baris, durasi dan ingest. Total SQL H1–H7 adalah 1.484, 1.918 dan 50.400. Angka normal 35 GET dan 7 POST mensyaratkan satu halaman dan verifikasi segera. Tambahkan administrasi H0/H8 terpisah. Lihat [Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/limits/), [harga objek](https://developers.cloudflare.com/durable-objects/platform/pricing/) dan [kontrol retry](https://developers.cloudflare.com/durable-objects/best-practices/automatic-retries/). Aritmetika cocok. CPU aktual, kapasitas bersama, batas trafik dan biaya Rp0 tetap NOT_VERIFIED.

Berikutnya usulkan revisi dokumentasi terbatas pada branch desain, manifest baru dan telaah independen satu tahap. Pertahankan keputusan Owner terpisah untuk batas independensi STOP dan atribusi reward. C1 dan status Worker serta Cron D06 belum diverifikasi. Jangan mengulang C1, mengubah v2 atau mengaktifkan D07.
