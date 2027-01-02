# DL-06 · WO-PKI-D07-FIX-002 · D07-FIX-6C21

PKI-INFRA-001 pada 3d9dc04f311ed2852c5e5f1cc5ab157d81aa8271. LOCAL_ONLY. CI NOT_EXECUTED, tanpa run ID atau attempt. Registry tidak memuat D07 dan main tidak menyediakan workflow terkait. Node 24.22.3, Miniflare 5.20261217.1. Semua respons dan kontrol sintetis. MODE=OFF, D06 BLOCK.

## Jejak

- [Audit Dev Lead](https://github.com/zuk82/PKI/blob/703d51f4a39fbc54c0c80628b34112bcf50cc0ee/records/D07-REAUDIT-8B42.md). HEAD awal d0886bb3f458a16abb05abcb481ad2de8799ac26 dengan D07 identik M8 e625d0edac019645fa522e74a5cd6dffffb765ac.
- [M10 RED](https://github.com/zuk82/PKI/commit/5586d3d552dfe19366ac5f889536b5121d940e2a). Jalankan node --test D07/history.test.mjs. Hasil awal dikumpulkan dalam dua batch tanpa perubahan implementasi. Matriks 52 kasus memberi 28 lulus dan 24 gagal. Dua tes C1 tambahan gagal. Pertama gagal SQLite B later dengan 2 POST kumulatif H1 dan H2 saat seharusnya 1.
- [M11 GREEN](https://github.com/zuk82/PKI/commit/4276455fed2cd7559d8530887a1f27b4ae8255de). Tes M10 dan 150 tes lama tetap utuh. SHA tiap push diperiksa melalui ls-remote.

## Bukti perilaku

| Kasus SQLite dan Miniflare/D1 | RED lulus / total | GREEN lulus / total |
|---|---:|---:|
| normal, lebih tua, kontrol lebih baru di depan, dua halaman normal, ID ganda satu dan dua halaman, acuan berubah | 28/28 | 28/28 |
| lebih baru di belakang, acak, waktu sama, ekor halaman kedua salah | 0/16 | 16/16 |
| batas halaman terbalik atau seri | 0/8 | 8/8 |
| C1 minimal dan waktu seri | 0/2 | 2/2 |

Sebelumnya delta memotong daftar di ID acuan tanpa memeriksa kronologi. Pada fase R kasus later saldo tercatat naik dari 2 ke 4. Pada batas halaman yang salah sistem lama bisa membaca saldo meski bukti sudah cacat. Kini validasi menolak ID ganda dan waktu yang tidak turun ketat sebelum pemotongan. Penggabungan di callback memakai halaman sebelumnya yang tetap selama percobaan ulang CAS. Riwayat ambigu juga tidak bisa mengikat fakta awal C1. Kegagalan validasi mempertahankan X untuk rekonsiliasi sehingga pemulihan perlu bukti akses. Fase B tidak menambah POST. Fase R mempertahankan efek tertunda, saldo, acuan dan daftar kredit. Restart tidak mengulang POST.

## Audit mandiri

Periksa ulang dari akar checkout dengan dependensi lokal sesuai D07/README.md.

```sh
(cd D07 && sha256sum -c --strict SHA256SUMS)
node --test D07/*.test.mjs
node --test tests/*.test.mjs
(cd D05 && sha256sum -c --strict SHA256SUMS && node verify.mjs)
node D07/measure.mjs
```

Pemeriksaan terpisah berikut menerima 5 urutan valid dan menolak 115 urutan salah. Tidak termasuk hitungan suite.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import {delta} from './D07/baseline.mjs'
function* perm(xs){
  if(!xs.length)yield []
  for(const x of xs)for(const tail of perm(xs.filter(y=>x!==y)))yield [x,...tail]
}
let pass=0,rejected=0
for(const ts of perm([4,3,2,1]))for(const id of [null,1,2,3,4]){
  const rows=ts.map(time=>({time,id:String(time)}))
  const anchor=id===null?null:String(id)
  const read=()=>delta(rows,anchor,false,rows.find(r=>r.id===anchor))
  if(ts.join('')==='4321'){
    assert.deepEqual(read(),rows.filter(r=>r.time>id))
    pass++
  }else{assert.throws(read,/invalid evidence/);rejected++}
}
console.log({pass,rejected})
JS
```

## Hasil M11 dan checkout bersih

Sebelum push dan sesudah fetch SHA M11 ke worktree terpisah, masing-masing 204/204 D07 dan 140/140 baseline lulus tanpa dilewati. D05 Normal, Recovery dan STOP lulus. Manifest checkout bersih cocok 17/17 D07 dan 17/17 D05. Status Git bersih sebelum dan sesudah tes. Simulasi 196 slot dengan restart memberi 7 MATCH, 14 poin sintetis, 35 GET dan 7 POST pada satu halaman. H8 OFF. Uji D1 mencakup kedatangan bersamaan, versi tetap pada H8 dan nol akses keluar Worker.

| Halaman | Akses sintetis | SQL puncak per slot | SQL total | JSON akhir dalam byte |
|---|---:|---:|---:|---:|
| 1 | 42 | 57 | 777 | 18696 |
| 2 | 56 | 75 | 903 | 23316 |

Kedua pengukuran sama dengan M8. Penghitung lokal mengecualikan skema, inisialisasi dan pembacaan pengukuran. Pemeriksaan tambahan memakai memori sementara untuk paling banyak 40 baris per gabungan. Tidak ada halaman tambahan, perubahan skema atau layanan baru. Hanya halaman yang diterima dapat diuji. Data yang dihilangkan penyedia, konsistensi snapshot nyata, CPU produksi, kapasitas bersama dan biaya produksi Rp0 tetap NOT_VERIFIED. Waktu seri yang sah pun akan ditahan tanpa bukti urutan.
