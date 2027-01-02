# Verifikasi offline D07 · D07-IMP-7A31

Kandidat 4299ee10218272688133168f961480c97f5ca62a. Node 24.22.3, Miniflare 5.20261217.1. LOCAL_ONLY. CI NOT_EXECUTED. Tidak ada run ID atau attempt GitHub. Indeks mencatat kegagalan pertama serta uji ulang.

| Cakupan | Hasil |
|---|---|
| D05 baseline | Manifest sesuai. verify.mjs lulus termasuk simulasi OFF, normal, pemulihan dan STOP. |
| Regresi test bawaan baseline | 140 lulus. Sumber dan tes tersebut tidak berubah. |
| Simulasi tujuh hari | 196 kesempatan, 35 GET dan 7 POST sintetis. Tujuh MATCH unik, 14 poin fiktif. H8 tanpa perubahan D1 atau panggilan tambahan. |
| D1 Miniflare | Satu pemicu ganda pada H1, 29 kedatangan. Tetap tujuh kredit dan tujuh POST. Worker OFF, HTTP 404 dan nol egress. |
| Verifikasi ulang | 13 isi manifest sesuai dan 49 tes lulus dari checkout remote. |

## Nama tes yang lulus pada checkout kandidat
- OFF cannot be overridden
- parser rejects duplicate keys including escaped aliases, size, depth and schema drift
- shared headroom and generic single claim
- workerd OFF, D1 seven days, racing arrivals and H8
- 196 opportunities, seven unique effects, restart and H8 no database
- concurrent duplicate arrivals
- gate denies insufficient capacity, no authority or unresolved C1
- late supplement skips slot, lost control locks after MATCH
- STOP identity DEBIT
- STOP identity EXPOSED
- STOP identity AUTHORIZED
- STOP identity CONFIRMED
- STOP identity RESPONSE
- D1 v8 cannot override independent v9 identity
- STOP checkin DEBIT
- STOP checkin EXPOSED
- STOP checkin AUTHORIZED
- STOP checkin CONFIRMED
- STOP checkin RESPONSE
- D1 v8 cannot override independent v9 checkin
- timeout retains X/E across UTC through H8
- 5xx safe verification on new slot without POST retry
- no false reward wrong-link
- no false reward delta-only
- no false reward duplicate
- no false reward bad-amount
- no false reward wrong-period
- no false reward wrong-subject
- no award final carries no fabricated transaction
- 55/56/57 including duplicate costs
- C1 migration idempotent, fail closed on missing evidence, no legacy reward
- ambiguous P, authenticated R-only recovery on H2, no new P
- T7 reporting and non-reusable credit correction
- untrusted response blocks all later IO 401
- untrusted response blocks all later IO 403
- untrusted response blocks all later IO 302
- untrusted response blocks all later IO 429
- untrusted response blocks all later IO 500
- clock margin 1550
- clock margin 1551
- loss of commit confirmation cannot revive c
- STOP outside D1 persists when primary fails and after restart
- six lifetime reads are not refilled across restart
- delayed delivery, missing arrivals and clock drift
- retirement survives restore to pre-T3 primary
- two-page maximum, eight serial operations
- R H1 four G on H2 blocks B requiring nine
- 429 safe delay 15/30 minutes, max two B retries
- bad proof binding no debit
