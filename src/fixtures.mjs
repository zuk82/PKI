import { HOUR } from './policy.mjs';
export const NOW = Date.UTC(2026, 11, 30, 16, 7);
export const intro = 'NFT on Ink. Whitelist open. Free mint. Automated submissions allowed. ';
// Only a local fixture factory. Never merge default positive facts into a real lead.
export function sample(change = {}) {
  return {
    campaign: 'karang',
    phase: 'wl1',
    platform: 'portal',
    snapshot: 'rev1',
    source: 'official',
    adapterApproved: true,
    schemaValid: true,
    canonicalMatch: true,
    url: 'https://portal.example/karang',
    endpoint: 'https://portal.example/apply',
    text: intro,
    checked: NOW,
    conflict: false,
    complete: true,
    kind: 'NFT',
    chain: 57073,
    networkConflict: false,
    contractState: 'matched',
    state: 'open',
    start: NOW - HOUR,
    end: NOW + HOUR,
    mintWei: '0',
    entryWei: '0',
    platformWei: '0',
    unconditional: true,
    tasks: 'none',
    permitsBots: true,
    form: 'wallet-only-v1',
    reviewSignal: 'clear',
    risk: 'low',
    ...change,
  };
}
export const cases = [
  ['Kontrol positif', '', 'ELIGIBLE'],
  ['Pasokan habis', 'No new NFTs will ever be minted.', 'CLOSED'],
  ['Otomatisasi dilarang', 'Do not submit automated entries.', 'BLOCK'],
  ['Khusus pemilik pass', 'Free mint limited to holders of our pass.', 'REVIEW'],
  ['Konflik jaringan', 'Network: Linea.', 'REVIEW'],
  ['Belum buka', 'Registration is not currently open.', 'REVIEW'],
  ['Harga bukan nol', 'WL mint 0.002 ETH.', 'SKIP'],
  ['Pendaftaran tutup', 'Registration closed.', 'CLOSED'],
  ['Tugas sosial', 'Follow on X.', 'REVIEW'],
  ['Proyek dikecualikan', 'UNX.', 'SKIP'],
];
export function scenario(i, patch = {}) {
  return sample({ text: intro + cases[i][1], ...patch });
}
