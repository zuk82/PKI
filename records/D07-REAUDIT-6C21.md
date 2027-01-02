# D07 · Rekonsiliasi Dev Lead setelah M12

**DL-06 CLOSED untuk simulasi offline.** DL-01 sampai DL-05 tetap ditutup pada lingkup yang sama. Dev Lead menerima perbaikan teknis WO-PKI-D07-FIX-002, D07-FIX-6C21. Penerimaan Owner dan izin pilot nyata terpisah. D07 tetap OFF. Aktivasi tambahan D06 tetap BLOCK.

Catatan Dev Lead · 2 Januari 2027, 02.08 UTC · PKI-INFRA-001 · LOCAL_ONLY. Audit ulang terbuka oleh penemu DL-06. Penilaian berfokus pada koreksi urutan riwayat dan regresi yang terlihat. Kode kandidat tidak diubah.

## Objek dan integritas

- [Temuan awal pada M8](D07-REAUDIT-8B42.md) · [M10 dengan tes baru pada mesin lama](https://github.com/zuk82/PKI/commit/5586d3d552dfe19366ac5f889536b5121d940e2a).
- [M11 kandidat](https://github.com/zuk82/PKI/tree/4276455fed2cd7559d8530887a1f27b4ae8255de/D07) · [M12 bukti eksekutor](https://github.com/zuk82/PKI/blob/40cd28d5daeff8e03a72b51f41d99841757f4d5b/ops/D07-DL06-RESULTS.md).
- Tree D07 M11 dan M12 identik `7c1dc0156e3f426b2e76a774506bcb6866820911`. M12 hanya mengubah empat berkas ops. SHA-256 manifest D07 M11 `dedabf33b35d21196b01089b8d3455748f149adf44e1744b26de5b6ef4bf021c`.
- SHA-256 history.test.mjs sama pada M10 dan M11 `7d2298e93694a681adcb5e8f570d62c0310cfafa55a13c6c25a409e85809f51c`. Tes lama dan kode D05 tidak berubah dari M8.

## Reproduksi

Snapshot Git hanya-baca, Bubblewrap tanpa jaringan keluar, Node 24.22.3 dan Miniflare 5.20261217.1. Tidak ada dispatch Actions, run atau attempt. Transport sintetis. Mesin dipanggil dari Node dengan SQLite dan binding D1 lokal. Worker workerd tetap OFF.

| Pemeriksaan independen | Hasil |
|---|---|
| M10 · node --test D07/history.test.mjs | 28 lulus, 26 gagal sesuai RED |
| M11 · node --test D07/*.test.mjs | 204 lulus termasuk 54 kasus DL-06 |
| M11 · node --test tests/*.test.mjs | 140 lulus |
| D05 · node verify.mjs dari direktori D05 | OFF, normal, pemulihan dan STOP lulus |
| sha256sum -c SHA256SUMS dari masing-masing direktori | D05 dan D07 masing-masing 17/17 |
| Simulasi terpisah dengan restart mesin tiap slot | 196 slot, 35 GET, 7 POST, 7 MATCH, 14 poin sintetis. H8 OFF tanpa akses tambahan atau perubahan ledger |
| node D07/measure.mjs satu halaman | 42 akses, puncak 57 SQL, total 777, JSON 18.696 byte |
| Dua halaman | 56 akses, puncak 75 SQL, total 903, JSON 23.316 byte |

Angka SQL dan JSON cocok dengan pengukuran M8 pada audit sebelumnya. Ukuran JSON tidak mengukur penyimpanan tertagih atau CPU.

## Dasar penutupan

Ulangi contoh empat variasi di [laporan awal](D07-REAUDIT-8B42.md) pada M10 dan M11. Untuk baris baru yang disisipkan sesudah acuan, sistem lama mengirim POST kedua dan menghasilkan MATCH. M11 mempertahankan satu POST kumulatif, berhenti di PAUSED dan saldo tetap 2. Riwayat normal tetap menghasilkan dua MATCH.

[delta](https://github.com/zuk82/PKI/blob/4276455fed2cd7559d8530887a1f27b4ae8255de/D07/baseline.mjs#L67-L85) memeriksa ID unik dan waktu turun ketat sebelum mengambil bagian riwayat di depan acuan. [sweep](https://github.com/zuk82/PKI/blob/4276455fed2cd7559d8530887a1f27b4ae8255de/D07/pilot.mjs#L345-L363) memeriksa gabungan halaman yang sudah diterima sebelum mengikat fakta C1. Pengujian mencakup kondisi sebelum dan sesudah POST, restart dan penahanan pengakuan reward saat bukti ambigu.

### Uji tambahan Dev Lead

Jalankan potongan ini sebagai modul Node di akar salinan M11 offline. Enam transaksi berbeda memberikan 720 permutasi. Setiap permutasi diuji terhadap enam pilihan acuan. Enam kasus urut diterima dengan hasil pemotongan yang tepat dan 4.314 kasus salah ditolak. Enam uji SQLite tambahan memasukkan masalah di ujung halaman berisi 20 baris, sebelum dan sesudah POST. Semua memenuhi ekspektasi.

```js
import assert from 'node:assert/strict'
import {delta,DAY,SLOT} from './D07/baseline.mjs'
import {fixture,slot} from './D07/fixture.mjs'
function* perm(a){
 if(!a.length) yield []
 for(const n of a)for(const rest of perm(a.filter(x=>x!==n)))yield [n,...rest]
}
const ref=[6,5,4,3,2,1].map(time=>({time,id:'t'+time}))
let accepted=0,rejected=0
for(const rows of perm(ref))for(let i=0;i<6;i++){
 const a=ref[i], call=()=>delta(rows,a.id,false,a)
 if(rows.every((v,k)=>v===ref[k])){
   assert.deepEqual(call(),ref.slice(0,i))
   accepted++
 }else{assert.throws(call);rejected++}
}
console.log({accepted,rejected})
for(const phase of ['B','R'])for(const skew of [-1,0,1]){
 const x=fixture()
 x.plan.pages=2
 await x.start()
 await x.tick(slot)
 const anchor=x.rows[0]
 const next=slot+DAY+SLOT
 x.restart()
 x.reply=(q,reply)=>{
  if(q.op!=='history'||q.phase!==phase)return
  const prefix=phase==='R'?[x.rows[0]]:[]
  const tail=Array.from({length:20},(_,i)=>({...anchor,id:'old'+i,time:anchor.time-20+i*-1,link:null}))
  tail[19].time=tail[18].time+skew
  return reply({rows:q.page===1?[...prefix,anchor,...tail.slice(0,17-prefix.length),...tail.slice(18)]:[],more:false,final:true})
 }
 await x.tick(next)
 const s=await x.read()
 assert.equal(x.count('checkin'),skew<0||phase==='R'?2:1)
 assert.equal(s.balance,skew<0?4:2)
 if(skew>=0 && phase==='R')assert.ok(s.effect)
}
console.log('tails OK')
```

## Batas dan langkah berikutnya

Hanya riwayat yang benar-benar diterima yang dapat diperiksa. Waktu identik ditahan karena aturan urutan tambahan belum tersedia. Kelengkapan respons penyedia, status aktual C1, izin otomatisasi, kendali independen, CPU, biaya dan kapasitas bersama v2 belum terbukti. Tidak ada akses akun atau aktivasi.

Langkah berikutnya bagi Owner adalah menilai penerimaan kandidat offline. Sebelum meminta izin pilot, rekonsiliasi C1 dan status Worker serta Cron D06 secara baca-saja, lalu periksa prasyarat operasional yang tersisa. Jangan mengulang check-in untuk mengisi bukti yang hilang.
