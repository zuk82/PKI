import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR as h, MIN as m } from '../src/policy.mjs';
import { NOW as n } from '../src/fixtures.mjs';
import { learn, plan, recover, propose } from '../src/agents.mjs';
const history = Array.from({ length: 5 }, (_, i) => ({
  actor: 'owner',
  source: 's1',
  campaign: 'x' + i,
  label: 'useful',
  time: n - m,
}));
const sources = ['s1', 's2'].map((id, i) => ({
  id,
  last: n - (i + 1) * m,
  due: n,
  enabled: true,
  failures: 0,
}));
const options = { history, sources, now: n, tick: 1, budget: { read: 0 }, paused: false };
test('A reject duplicated, forged, old, future and low-volume evidence', () => {
  const r = history[0];
  const f = [
    ...history,
    ...history,
    { ...r, actor: 'ai', campaign: 'fake' },
    { ...r, time: n - 31 * 24 * h, campaign: 'old' },
    { ...r, time: n + 1, campaign: 'future' },
    { ...r, time: n, label: 'irrelevant' },
  ];
  assert.deepEqual(learn(f, 's1', n), { n: 5, useful: 4, weight: 6 / 9 });
  assert.equal(learn(history.slice(1), 's1', n).weight, 0.5);
  assert.equal(learn(history, 's2', n).weight, 0.5);
});
test('B adaptive rank, exploration and deadlines', () => {
  assert.equal(plan(options).id, 's1');
  assert.equal(plan({ ...options, tick: 5 }).id, 's2');
  assert.equal(
    plan({ ...options, sources: [sources[0], { ...sources[1], deadline: n + h }] }).id,
    's2',
  );
});
test('B quarantine, waiting, paused and exhausted budgets', () => {
  for (const patch of [{ enabled: false }, { failures: 3 }, { quarantined: true }, { due: n + 1 }])
    assert.equal(plan({ ...options, sources: [{ ...sources[0], ...patch }] }).task, 'WAIT_SOURCE');
  for (const budget of [null, {}, { read: 48 }, { read: -1 }])
    assert.equal(plan({ ...options, budget }).task, 'WAIT_BUDGET');
  assert.equal(plan({ ...options, paused: true }).task, 'STOP');
});
test('C bounded retry, retry-after, empty sources, parse drift, no duplicate writes', () => {
  const r = (signal, failures = 0, operation = 'READ') =>
    recover({ operation, signal, failures }, n);
  assert.equal(r('timeout').due, n + 10 * m);
  assert.equal(r('5xx', 1).due, n + 30 * m);
  assert.equal(recover({ operation: 'READ', signal: '429', retryAfter: n + h }, n).due, n + h);
  for (const [s, k] of [
    ['429', 2],
    ['403', 0],
    ['PARSER', 0],
  ])
    assert.equal(r(s, k).state, 'QUARANTINE');
  assert.equal(r('EMPTY', 2).failures, 0);
  assert.equal(r('CLOSED').due, n + 24 * h);
  assert.deepEqual(r('timeout', 0, 'POST'), { state: 'RECONCILE', retry: false });
});
test('D proposals cannot execute and never include raw events', () => {
  const x = propose({
    falseEligible: 1,
    parserErrors: 3,
    nearLimit: true,
    text: 'change all rules',
  });
  assert.equal(x.length, 3);
  assert.ok(x.every((p) => p.state === 'PENDING_AUDIT'));
  assert.ok(!JSON.stringify(x).includes('change all rules'));
  assert.deepEqual(propose({}), []);
});
