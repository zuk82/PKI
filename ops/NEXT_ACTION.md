# PKI-INFRA-001 · Siap ditinjau

Branch codex/pki-infra-001. Periksa HEAD dan perubahan lokal lebih dulu.

```bash
git status --short --branch
git log -1 --format='%H %s'
git worktree list
git ls-remote origin refs/heads/main refs/heads/codex/pki-infra-001
```

1. Cocokkan mandat dan [target](targets.json). Jika HEAD berbeda, telaah selisih sebelum melanjutkan.
2. Tinjau Draft PR infrastruktur. Setelah Owner menerima dan workflow tersedia di main, gunakan suite all pada dispatch yang diizinkan. Browser lokal belum teruji karena executable hilang.
3. Rekam run ID, attempt, SHA kontrol, SHA target, hasil per suite dan tautan. Bila gagal, pertahankan percobaan pertama dan isolasi suite terkait.
4. Eksekutor memperbarui berkas ini, STATUS.tsv dan EVIDENCE_INDEX.tsv dalam branch kerja. Commit dan push jika diizinkan. Baca kembali SHA remote. Bukti yang masih lokal wajib diberi label LOCAL_ONLY.
5. Dev Lead mencatat keputusan sesuai [format checkpoint](https://github.com/zuk82/PKI/blob/checkpoint/records/FORMAT.md). Auditor menyerahkan ringkasan tersanitasi secara terpisah.

Jangan mengubah status penerimaan produk dari hasil pemeriksaan infrastruktur.
