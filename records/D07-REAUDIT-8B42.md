# D07 · Audit ulang Dev Lead · D07-FIX-8B42

**REVISE terbatas · DL-01 sampai DL-05 CLOSED secara offline · DL-06 OPEN, P1.** Keputusan teknis Dev Lead, 2 Januari 2027, 00.56 UTC. Penerimaan akhir oleh Owner. D07 OFF dan aktivasi tambahan D06 BLOCK.

## Objek dan metode

- [Audit awal](D07-AUD-7A31.md) pada 4299ee10218272688133168f961480c97f5ca62a. Mandat koreksi WO-PKI-D07-FIX-001.
- [M6 RED](https://github.com/zuk82/PKI/commit/55ebe54a1e9c39a6c08f43159459d55254f00a2f) → [M7 GREEN](https://github.com/zuk82/PKI/commit/1dab80b1f8dd842b3e031b99329a41b0edfde2cf) → [M8 kandidat](https://github.com/zuk82/PKI/tree/e625d0edac019645fa522e74a5cd6dffffb765ac/D07) → [M9 bukti](https://github.com/zuk82/PKI/blob/d0886bb3f458a16abb05abcb481ad2de8799ac26/ops/D07-FIX-RESULTS.md).
- M8 dan M9 memiliki tree D07 identik `57a0b5f203dee6196f9106790ac7660d50203901`. Perubahan M9 hanya empat berkas ops. Manifest M8 16/16 valid, SHA-256 manifest `60436c5d8e75d1c5ec1af4fdd44645b0a0d6c7657f40348f9a32e91b38df7656`. Tes fix dan alat ukur sama pada M6 dan M8.
- Pemeriksaan terbuka oleh Dev Lead yang menyusun temuan awal. Snapshot Git terpisah, hanya-baca, Bubblewrap tanpa jaringan keluar, Node 24.22.3, Miniflare 5.20261217.1. LOCAL_ONLY. Actions tidak dijalankan, tanpa run ID atau attempt. Satu putaran independen M8. M7 tidak diuji terpisah. Tidak ada penulisan pada cabang implementasi.

## Hasil yang direproduksi

| Temuan | M6 gagal | M8 lulus | Pembanding independen pada M8 |
|---|---:|---:|---|
| DL-01 | 22 | 42/42 | Kedaluwarsa, akun, run, kapasitas, STOP dan versi yang berubah menghasilkan nol POST |
| DL-02 | 8 | 8/8 | Dengan waktu tunggu 12 jam dan resume setelah gangguan, tidak ada GET verifikasi pada menit ke-15 |
| DL-03 | 10 | 16/16 | Saldo acuan berubah ke 999 atau ID berbeda menahan POST kedua |
| DL-04 | 4 | 12/12 | Finalitas campuran dua arah tetap CHECKING, dua halaman final menghasilkan MATCH |
| DL-05 | 6 | 12/12 | Transaksi tanpa tautan satu detik sebelum kirim menghasilkan REVIEW dan nol poin |
| Total | 50 dari 90 | 90/90 | 17 hasil pembanding sama pada SQLite dan D1 lokal |

M8 lulus 150/150 termasuk 49 tes lama, 90 regresi dan 11 batas. Baseline 140/140 dan D05 17 checksum serta verify lulus. Simulasi terpisah dengan restart mesin setiap slot menghasilkan 196 kesempatan, 35 GET, 7 POST, 7 MATCH dan 14 poin sintetis. H8 tidak menambah panggilan. Finalisasi administratif terpisah.

## DL-06 · P1 · Riwayat tidak berurutan dapat menyembunyikan transaksi baru

[baseline.mjs L51–77](https://github.com/zuk82/PKI/blob/e625d0edac019645fa522e74a5cd6dffffb765ac/D07/baseline.mjs#L51-L77) dan [pilot.mjs L345–370](https://github.com/zuk82/PKI/blob/e625d0edac019645fa522e74a5cd6dffffb765ac/D07/pilot.mjs#L345-L370).

Sesudah MATCH hari pertama, sediakan satu transaksi daily_login hari kedua sebelum pemicu. Saldo akun masih 2 dan baris baru menyatakan saldo 4. Ini sengaja menguji respons yang saling bertentangan. Dengan transaksi baru di depan acuan, sistem menahan POST hari kedua. Pindahkan baris yang sama ke belakang acuan, sistem mengirim POST hari kedua dan mengakui MATCH. Kedua backend memberi hasil identik.

Fungsi delta menganggap daftar sudah berurutan dari terbaru. Fungsi ini memotong daftar di ID acuan tanpa memeriksa waktu baris di belakangnya. Fakta acuan sendiri tetap utuh, sehingga DL-03 tetap ditutup. Risiko P1 berasal dari pengiriman saat ada bukti yang seharusnya menahan tindakan. Ini tidak membuktikan dua POST MUSE pada hari yang sama, insiden nyata, atau perilaku API produksi.

### Reproduksi aman untuk eksekutor

Jalankan dari akar salinan M8 dengan Node 24 dalam lingkungan offline. Untuk D1 lokal gunakan fixture dengan ledger Miniflare baru per variasi seperti D07/fix.test.mjs. Tidak perlu akun atau kunci.

```js
import {fixture,slot} from './D07/fixture.mjs'
import {DAY,SLOT} from './D07/baseline.mjs'
for(const mode of ['normal','earlier','later','control']){
 const x=fixture();await x.start();await x.tick(slot);x.restart()
 const day2=slot+DAY+SLOT
 const row={...x.rows[0],id:'unexpected',link:null,time:day2-1000,period:day2-4*3600000-SLOT,balance_after:4}
 if(mode==='earlier')x.rows.push({...row,time:slot-DAY,period:row.period-2*DAY,balance_after:0})
 if(mode==='later')x.rows.push(row)
 if(mode==='control')x.rows.unshift(row)
 await x.tick(day2)
 const s=await x.read();console.log(mode,x.count('checkin'),s.tasks[1].result,s.pilot,s.balance)
}
```

| Variasi | POST kumulatif H1 + H2 | Hasil H2 |
|---|---:|---|
| normal | 2 | MATCH |
| earlier, baris lebih tua di belakang | 2 | MATCH |
| later, baris lebih baru di belakang | 2 | MATCH, gagal menahan |
| control, baris lebih baru di depan | 1 | UNCHECKED, PAUSED |

**Syarat penutupan** · Periksa urutan waktu semua baris yang diterima sebelum memotong daftar. Periksa juga batas antarhalaman yang dipakai. Jika urutan ambigu pada waktu yang sama, perlukan bukti urutan atau tahan keputusan. Sebelum kirim, riwayat meragukan harus menghasilkan nol POST baru. Sesudah kirim, jangan mengakui kredit atau melepas pengaman saat bukti meragukan. Uji kedua fase dan dua backend. Pertahankan hasil normal serta jangan menambah akses di luar anggaran.

## Reproduksi suite dan batas penerimaan

Gunakan `node --test D07/fix.test.mjs` pada M6, `node --test D07/*.test.mjs` dan `node --test tests/*.test.mjs` pada M8, lalu `node verify.mjs` dari D05. Alat ukur lokal `node D07/measure.mjs` dijalankan pada M6 dan M8.

Hitungan SQL lokal M6 → M8 cocok dengan M9. Satu halaman menghasilkan puncak 51 → 57 dan total 735 → 777. Dua halaman menghasilkan puncak 67 → 75 dan total 847 → 903. Ukuran JSON akhir bertambah 889 byte pada tiap skenario.

Mesin dipanggil melalui Node dengan penyedia dan kontrol sintetis. Worker workerd diuji dalam keadaan OFF. CPU produksi, keadaan C1, biaya Rp0, izin penyedia, kapasitas bersama v2 dan kontrol eksternal nyata masih NOT_VERIFIED. Tidak ada deployment, Cron atau tindakan akun.

**Langkah berikutnya** · Codex 1 dapat memakai kasus DL-06 di atas untuk regresi RED/GREEN setelah mandat Owner. Simpan SHA baru dan checkpoint di branch kerja sesuai PKI-INFRA-001, lalu audit ulang terarah. Jangan mengubah baseline atau mengaktifkan layanan.
