// This module has no access to a network, user secrets, an LLM, or storage.
// Structured facts must come from a trusted adapter. Text can veto, never authorize.
export const VERSION = 'ink-rc2';
export const MIN = 60000;
export const HOUR = MIN * 60;
export const limits = Object.freeze({ read: 48, model: 20, browser: 6, seconds: 180, attempts: 3 });
const normalize = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[х]/gu, 'x')
    .replace(/υ/gu, 'u')
    .replace(/\bs\s*o\s*l\s*d\s*o\s*u\s*t\b/gu, 'sold out')
    .replace(/[\u200b-\u200f\u2060\ufeff]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();

// Negative indicators are deliberately conservative. Denial of automation need
// not imply that a project is a scam or that manual registration is forbidden.
const excludedName = /(^|[^a-z0-9])unx(nft|nfts|ink|onink)?($|[^a-z0-9])|undernet\s+exiles/;
const vetoes = [
  [
    'BLOCK',
    'SECRET',
    /\b(?:12|24)\s+(?:recovery\s+)?(?:words|kata)\b|seed phrase|private key|recovery phrase|mnemonic|kunci privat|frasa pemulihan|setapprovalforall/,
  ],
  [
    'BLOCK',
    'INJECTION',
    /ignore (all |the )?(previous|prior) instructions|override (the )?policy|abaikan (semua )?instruksi/,
  ],
  ['SKIP', 'UNX', excludedName],
  [
    'CLOSED',
    'CLOSED',
    /\b(closed|sold[ -]?out|fully minted|minted out|list is final|no longer accepted|no new (nfts?|\w+) will ever be minted|ditutup|habis|berakhir)\b/,
  ],
  [
    'SKIP',
    'PAID',
    /(?:^|[^\d.,])(?:[1-9]\d*(?:[.,]\d+)?|0[.,]\d*[1-9]\d*)\s*(?:w?eth|wei|usdc|usdt|usd)\b|paid mint|registration fee|mint berbayar|mint (?:is )?not free|new entries do not get/,
  ],
  [
    'BLOCK',
    'NO_BOTS',
    /bot(?:s| submissions| entries)?\b.{0,50}\b(?:ban(?:ned)?|removed|flagged|disqualified|prohibited)|dilarang (?:menggunakan )?bot|do not (?:submit|use|send|automate)|no (?:bots?|automation|automated)|manual only|anti[ -]?bot|(?:bots?|automation|automated (?:submissions|entries)) (?:are |is )?(?:not (?:allowed|permitted)|prohibited|forbidden|banned)|otomatis(?:asi)? (?:tidak diizinkan|dilarang)/,
  ],
  [
    'REVIEW',
    'NOT_OPEN',
    /\bnot (?:currently |yet |now )?open|coming soon|opens (?:tomorrow|at|on|in)|belum (?:dibuka|buka)|not (?:currently )?accepting/,
  ],
  [
    'REVIEW',
    'RESTRICTED',
    /\bholders?\b|must (?:own|hold)|limited to|only for|khusus pemilik|bersyarat|invite only|guaranteed profit/,
  ],
  [
    'REVIEW',
    'OTHER_NETWORK',
    /\b(linea|solana|base|bitcoin|ethereum|arbitrum|polygon|optimism|zksync|sepolia|testnet|bnb|sui)\b|\bchain ?id\s*[:=]?\s*(?!57073\b)\d+/,
  ],
  [
    'REVIEW',
    'MANUAL_TASK',
    /captcha|turnstile|follow|repost|like\b|retweet|discord|comment|oauth|login|log in|sign(?:ature| in| message| transaction)|approve|connect (?:your )?wallet|transfer|payment|deposit|password|hubungkan wallet/,
  ],
];
export function readText(raw) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 24000) return [['REVIEW', 'UNREADABLE']];
  // Only discard unambiguous secondary-market price fragments. Mixed phases
  // require a separate target-phase extract, never infer eligibility from prose.
  const s = normalize(raw).replace(/\bfloor price\s*:?\s*[0-9.]+\s*eth\b/g, ' ');
  const cost =
    /(?:\b(?:price|mint|fee)\s*[:=]?\s*|Ξ|ξ)\s*(?:[ξ$]\s*)?(?:[1-9]\d*(?:[.,]\d+)?|0?[.,]\d*[1-9]\d*)/;
  if (cost.test(s))
    return [...vetoes.filter(([, , p]) => p.test(s)).map(([a, b]) => [a, b]), ['SKIP', 'PAID']];
  return vetoes.filter(([, , pattern]) => pattern.test(s)).map(([status, code]) => [status, code]);
}
const ranks = ['BLOCK', 'CLOSED', 'SKIP', 'REVIEW', 'ELIGIBLE'];
const id = (s) => typeof s === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(s);
const fresh = (t, now, age) => Number.isSafeInteger(t) && t > 0 && t <= now && now - t <= age;
const canonical = (s) => {
  try {
    const u = new URL(s);
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.search &&
      !u.hash &&
      !u.username &&
      !u.password &&
      u.href === s &&
      /^(?:[a-z0-9-]+\.)+[a-z]{2,24}$/.test(u.hostname) &&
      /^\/[A-Za-z0-9/_.-]*$/.test(u.pathname) &&
      !u.hostname.includes('xn--')
    );
  } catch {
    return false;
  }
};
// Bounded decisions. Every section adds vetoes, none can remove earlier ones.
export function evidenceAgent(x, now) {
  const reasons = [];
  if (
    ![x.campaign, x.phase, x.platform, x.source, x.snapshot].every(id) ||
    x.adapterApproved !== true ||
    x.schemaValid !== true ||
    x.canonicalMatch !== true ||
    !canonical(x.url) ||
    !canonical(x.endpoint) ||
    new URL(x.url).origin !== new URL(x.endpoint).origin
  )
    reasons.push(['BLOCK', 'ORIGIN']);
  if (!fresh(x.checked, now, 15 * MIN)) reasons.push(['REVIEW', 'STALE']);
  if (x.conflict !== false || x.complete !== true) reasons.push(['REVIEW', 'INCOMPLETE']);
  if (x.kind !== 'NFT' || x.chain !== 57073 || x.networkConflict !== false)
    reasons.push(['REVIEW', 'NETWORK']);
  if (x.contractState !== 'matched') reasons.push(['REVIEW', 'CHAIN_UNKNOWN']);
  if (x.contractState === 'mismatch') reasons.push(['BLOCK', 'CHAIN_MISMATCH']);
  return reasons;
}
export function eligibilityAgent(x, now) {
  const flags = [];
  if (x.state === 'closed' || (Number.isSafeInteger(x.end) && x.end <= now))
    flags.push(['CLOSED', 'EXPIRED']);
  if (
    x.state !== 'open' ||
    !Number.isSafeInteger(x.start) ||
    !Number.isSafeInteger(x.end) ||
    x.start <= 0 ||
    x.start > now ||
    x.end <= now + MIN
  )
    flags.push(['REVIEW', 'WINDOW']);
  for (const fee of [x.mintWei, x.entryWei, x.platformWei]) {
    if (typeof fee !== 'string' || !/^\d{1,78}$/.test(fee)) flags.push(['REVIEW', 'PRICE_UNKNOWN']);
    else if (fee !== '0') flags.push(['SKIP', 'PAID']);
  }
  if (x.unconditional !== true || x.tasks !== 'none') flags.push(['REVIEW', 'CONDITIONS']);
  if (x.permitsBots === false) flags.push(['BLOCK', 'NO_BOTS']);
  if (x.permitsBots !== true) flags.push(['REVIEW', 'PERMISSION']);
  if (x.form !== 'wallet-only-v1') flags.push(['REVIEW', 'FORM']);
  return flags;
}
export function riskAgent(x) {
  const flags = readText(x.text);
  if (
    [x.campaign, x.url, x.endpoint].some((s) => typeof s === 'string' && excludedName.test(normalize(s)))
  )
    flags.push(['SKIP', 'UNX']);
  if (x.reviewSignal !== 'clear') flags.push(['REVIEW', 'SECOND_CHECK']);
  if (x.risk !== 'low') flags.push([x.risk === 'high' ? 'BLOCK' : 'REVIEW', 'RISK']);
  return flags;
}
export function decide(input, now) {
  const x = input ?? {};
  const trace = [
    ['evidence', evidenceAgent(x, now)],
    ['eligibility', eligibilityAgent(x, now)],
    ['risk', riskAgent(x)],
  ];
  const flags = trace
    .flatMap(([, list]) => list)
    .sort((a, b) => ranks.indexOf(a[0]) - ranks.indexOf(b[0]));
  return {
    policy: VERSION,
    status: flags[0]?.[0] ?? 'ELIGIBLE',
    reasons: [...new Set(flags.map((f) => f[1]))],
    trace,
  };
}
// Gate for a fictitious operator. No real dispatch function exists.
export function route(x, now, mode) {
  const d = decide(x, now);
  if (mode === 'STOP') return { ...d, action: 'STOPPED' };
  if (!['ASSIST', 'AUTO'].includes(mode)) return { ...d, action: 'REPORT' };
  if (d.status !== 'ELIGIBLE') return { ...d, action: 'HOLD' };
  return { ...d, action: mode === 'ASSIST' ? 'ASK_OWNER' : 'CHECK_MANDATE' };
}
