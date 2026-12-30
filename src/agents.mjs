import { MIN, HOUR, limits } from './policy.mjs';

// A: only adjudicated, distinct campaigns from an authenticated internal log.
// Delivery rate, token prices and LLM votes never become training labels.
export function learn(history, source, now) {
  const seen = new Set();
  let useful = 0;
  for (const r of [...history].sort((a, b) => b.time - a.time)) {
    if (
      r.source !== source ||
      r.actor !== 'owner' ||
      !r.campaign ||
      !['useful', 'irrelevant'].includes(r.label) ||
      !Number.isSafeInteger(r.time) ||
      r.time > now ||
      now - r.time > 30 * 24 * HOUR ||
      seen.has(r.campaign)
    )
      continue;
    seen.add(r.campaign);
    if (r.label === 'useful') useful++;
  }
  const n = seen.size;
  return { n, useful, weight: n < 5 ? 0.5 : (useful + 2) / (n + 4) };
}
// B: one unit of work per tick. A separate atomic reservation is required
// before doing IO. Pure planning never consumes real quota.
export function plan({ sources, history, now, tick, budget, paused }) {
  if (paused !== false) return { task: 'STOP' };
  if (
    !Number.isSafeInteger(now) ||
    !Number.isSafeInteger(tick) ||
    tick < 0 ||
    !Number.isInteger(budget?.read) ||
    budget.read < 0 ||
    budget.read >= limits.read
  )
    return { task: 'WAIT_BUDGET' };
  const pool = sources
    .filter(
      (s) =>
        s.enabled === true &&
        s.due <= now &&
        s.last <= now &&
        !s.quarantined &&
        s.failures < 3 &&
        Number.isInteger(s.failures) &&
        s.failures >= 0,
    )
    .map((s) => {
      const memory = learn(history, s.id, now);
      const age = Math.min(1, (now - s.last) / (6 * HOUR));
      const urgent = s.deadline > now && s.deadline - now <= 2 * HOUR ? 1 : 0;
      return {
        id: s.id,
        last: s.last,
        memory,
        score: 0.45 * age + 0.35 * memory.weight + 0.2 * urgent,
      };
    });
  if (!pool.length) return { task: 'WAIT_SOURCE' };
  const explore = tick % 5 === 0;
  pool.sort(
    (a, b) =>
      (explore ? a.last - b.last : b.score - a.score) ||
      a.last - b.last ||
      a.id.localeCompare(b.id),
  );
  return { task: 'READ', strategy: explore ? 'explore' : 'rank', ...pool[0] };
}
// C: absence of leads is not an error. No blind retries on external actions.
export function recover({ operation, signal, failures = 0, retryAfter = 0 }, now) {
  if (operation !== 'READ') return { state: 'RECONCILE', retry: false };
  if (signal === 'OK' || signal === 'EMPTY')
    return { state: 'HEALTHY', failures: 0, due: now + 30 * MIN };
  if (signal === 'CLOSED') return { state: 'COOLDOWN', failures: 0, due: now + 24 * HOUR };
  if (
    !['429', '5xx', 'timeout'].includes(signal) ||
    !Number.isInteger(failures) ||
    failures < 0 ||
    failures >= 2 ||
    !Number.isSafeInteger(retryAfter) ||
    retryAfter < 0
  )
    return { state: 'QUARANTINE', retry: false, alert: true };
  return {
    state: 'DELAY',
    failures: failures + 1,
    retry: true,
    due: Math.max(now + [10, 30][failures] * MIN, retryAfter),
  };
}
// D: proposal only. Output contains enumerated changes; no untrusted code.
export function propose(metrics) {
  const out = [];
  const add = (area, action, test) => out.push({ area, action, test, state: 'PENDING_AUDIT' });
  if (metrics.falseEligible > 0) add('policy', 'disable_dispatch_and_review', 'regression');
  if (metrics.parserErrors >= 3) add('adapter', 'review_schema', 'fixture_replay');
  if (metrics.nearLimit) add('budget', 'reduce_render_frequency', 'load_test');
  return out;
}
