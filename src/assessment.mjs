// A1 is separate from the matched-contract RC1 gate. Even the positive outcome
// is simulation-only. Trusted bindings come from the caller, never from text.
import { MIN, readText } from './policy.mjs';
import { propose } from './forms.mjs';
export const identifier = (s) => typeof s === 'string' && /^[a-z0-9][a-z0-9_-]{0,62}$/.test(s);
export const exact = (x, keys) =>
  x &&
  typeof x === 'object' &&
  !Array.isArray(x) &&
  Object.keys(x).length === keys.length &&
  keys.every((k) => Object.hasOwn(x, k));
const fields = [
  'campaign',
  'phase',
  'revision',
  'kind',
  'chain',
  'start',
  'end',
  'text',
  'contract',
  'fees',
  'tasks',
  'form',
];
const states = ['TEASER', 'SCHEDULED', 'OPEN', 'UPDATE', 'CLOSED', 'CANCEL', 'SNAPSHOT', 'MINT'];
export function validEvent(e) {
  return Boolean(
    exact(e, fields) &&
      identifier(e.campaign) &&
      identifier(e.phase) &&
      Number.isSafeInteger(e.revision) &&
      e.revision > 0 &&
      states.includes(e.kind) &&
      Number.isSafeInteger(e.chain) &&
      Number.isSafeInteger(e.start) &&
      Number.isSafeInteger(e.end) &&
      e.start > 0 &&
      e.start < e.end &&
      e.end < 8640000000000000 &&
      typeof e.text === 'string' &&
      e.text.length <= 3000 &&
      ['unpublished', 'unknown', 'matched', 'mismatch'].includes(e.contract) &&
      Array.isArray(e.fees) &&
      e.fees.length === 3 &&
      e.fees.every((v) => v === null || (typeof v === 'string' && /^\d{1,78}$/.test(v))) &&
      ['none', 'social', 'unknown', 'asset'].includes(e.tasks) &&
      (e.form === null ||
        (exact(e.form, ['name', 'label', 'button', 'link']) &&
          Object.values(e.form).every((v) => typeof v === 'string' && v.length <= 96) &&
          ['for', 'wrap'].includes(e.form.link))),
  );
}
export function permission(rules, scope, now) {
  if (!scope || !Number.isSafeInteger(now)) return 'UNKNOWN';
  const checks = ['platform', 'publisher'].map((role) => rules?.[role]);
  const applies = (r) =>
    r &&
    r.scope === scope &&
    r.operation === 'participant.form' &&
    Number.isSafeInteger(r.start) &&
    r.start <= now &&
    Number.isSafeInteger(r.end) &&
    now < r.end;
  if (checks.some((r) => applies(r) && r.effect === 'DENY')) return 'FORBIDDEN';
  return checks.every((r) => applies(r) && r.effect === 'ALLOW') ? 'ALLOWED' : 'UNKNOWN';
}
export function assess(e, source, now, proof = {}) {
  if (!validEvent(e) || !identifier(source) || !Number.isSafeInteger(now) || now <= 0)
    return { status: 'BLOCK', reasons: ['SCHEMA'], recipe: null };
  const scope = [source, e.campaign, e.phase, e.revision].join('/');
  const auth = permission(proof.rules, scope, now);
  const recipe = e.form ? propose(e.form) : { state: 'HOLD' };
  const flags = readText(e.text);
  const reasons = flags.map((x) => x[1]);
  const stop = (cond, reason) => {
    if (cond) reasons.push(reason);
  };
  stop(auth !== 'ALLOWED', auth);
  stop(e.chain !== 57073, 'NETWORK');
  stop(/unx|undernet[-_]?exiles/i.test(e.campaign + ' ' + e.phase), 'UNX');
  stop(e.contract !== 'unpublished', 'CONTRACT');
  stop(!['OPEN', 'UPDATE'].includes(e.kind) || e.start > now || e.end <= now + MIN, 'WINDOW');
  stop(
    e.fees.some((x) => x !== '0'),
    'FEES',
  );
  stop(e.tasks !== 'none', 'TASKS');
  stop(recipe.state !== 'CANDIDATE', 'FORM');
  // The observer never injects proof. Only the independent test harness may
  // supply facts for this exact source, phase, revision and body.
  stop(
    proof.scope !== scope ||
      proof.body !== JSON.stringify(e) ||
      !Number.isSafeInteger(proof.checked) ||
      proof.checked > now ||
      now - proof.checked >= 15 * MIN ||
      [
        'independentOrigin',
        'approvedRecipient',
        'privateAddressOnly',
        'statusLookup',
        'precontract',
        'noAssets',
        'freePhase',
        'adapterReviewed',
      ].some((k) => proof[k] !== true),
    'UNVERIFIED',
  );
  let status = 'REVIEW';
  if (
    auth === 'FORBIDDEN' ||
    flags.some((x) => x[0] === 'BLOCK') ||
    recipe.state === 'QUARANTINE' ||
    e.contract === 'mismatch'
  )
    status = 'BLOCK';
  else if (['CANCEL', 'CLOSED'].includes(e.kind) || e.end <= now || flags.some((x) => x[0] === 'CLOSED'))
    status = 'CLOSED';
  else if (
    reasons.includes('UNX') ||
    e.chain !== 57073 ||
    e.fees.some((v) => v !== null && v !== '0') ||
    flags.some((x) => x[0] === 'SKIP')
  )
    status = 'SKIP';
  else if (!reasons.length) status = 'READY_OFFLINE';
  return {
    scope,
    status,
    reasons: [...new Set(reasons)],
    recipe: recipe.recipe ?? null,
    lane:
      status === 'READY_OFFLINE'
        ? 'A1'
        : status === 'REVIEW' && e.tasks === 'social'
          ? 'B_PENDING'
          : 'C',
  };
}
