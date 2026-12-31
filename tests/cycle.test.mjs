import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memory } from './local.mjs';
import { dryCycle, reserve } from '../src/cycle.mjs';
import { setMode } from '../src/gate.mjs';
import { sample, NOW as now } from '../src/fixtures.mjs';
test('Cycle combines A–E, persists proposals once, rejects replay and halts on STOP', async (t) => {
  const db = memory();
  t.after(() => db.close());
  const input = {
    now,
    tick: 1,
    sources: [{ id: 'official', enabled: true, failures: 0, due: now, last: now }],
    history: [],
    fixtures: { official: { signal: 'OK', page: sample() } },
    metrics: { parserErrors: 3 },
  };
  const a = await dryCycle(db, input);
  assert.equal(a.decision.action, 'REPORT');
  assert.equal(a.choice.memory.weight, 0.5);
  assert.equal(a.recovery.state, 'HEALTHY');
  assert.equal(a.proposals.length, 1);
  assert.equal((await dryCycle(db, input)).status, 'DUPLICATE');
  assert.ok(await setMode(db, 'owner', 'STOP', now));
  assert.equal((await dryCycle(db, { ...input, tick: 2, metrics: {} })).status, 'STOP');
  assert.equal(db.prepare('SELECT used FROM v3_budget').first().used, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM v3_proposals').first().n, 1);
});
test('Cycle fails closed when source and input disagree', async (t) => {
  const db = memory();
  t.after(() => db.close());
  const a = await dryCycle(db, {
    now,
    tick: 1,
    sources: [{ id: 'feed', enabled: true, failures: 0, due: now, last: now }],
    history: [],
    fixtures: { feed: { signal: 'OK', page: sample() } },
    metrics: {},
  });
  assert.equal(a.status, 'QUARANTINE');
  assert.equal(a.decision, undefined);
});
test('Atomic budget and stale epoch', async (t) => {
  const db = memory();
  t.after(() => db.close());
  for (const [kind, max] of Object.entries({ read: 48, browser: 6, seconds: 180, model: 20 })) {
    assert.ok(await reserve(db, kind, max, now, 1));
    assert.equal(await reserve(db, kind, 1, now, 1), false);
    assert.equal(await reserve(db, kind, 1, now + 86400000, 0), false);
    assert.ok(await reserve(db, kind, 1, now + 86400000, 1));
  }
});
