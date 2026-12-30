import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIN, HOUR } from '../src/policy.mjs';
import { sample, NOW as now } from '../src/fixtures.mjs';
import { memory } from './local.mjs';
import { grant, revoke, simulate, setMode } from '../src/gate.mjs';
const owner = 'owner';
const args = { owner, id: 'p1', x: sample(), now };
async function setup(t, mode = 'ASSIST') {
  const db = memory();
  t.after(() => db.close());
  assert.ok(await setMode(db, owner, mode, now));
  assert.ok(await grant(db, args));
  return db;
}
test('G1 default, spoofing and no grants from a model', async (t) => {
  const db = memory();
  t.after(() => db.close());
  assert.equal(await grant(db, args), false);
  assert.equal(await setMode(db, 'other', 'AUTO', now), false);
  assert.ok(await setMode(db, owner, 'ASSIST', now));
  assert.equal(await grant(db, { ...args, owner: 'ai' }), false);
  assert.equal(await grant(db, { ...args, x: sample({ risk: 'high' }) }), false);
  assert.equal(await simulate(db, args), false);
});
test('G2 consent binds endpoint, phase, text, window, snapshot, wallet and policy', async (t) => {
  const db = await setup(t);
  for (const patch of [
    { url: 'https://portal.example/other' },
    { snapshot: 'rev2' },
    { end: now + 2 * HOUR },
    { text: 'Revised claim' },
    { campaign: 'other' },
    { phase: 'wl2' },
    { endpoint: 'https://portal.example/changed' },
  ])
    assert.equal(await simulate(db, { ...args, x: sample(patch) }), false);
  await db.prepare("UPDATE v3_control SET wallet_ref='different'").run();
  assert.equal(await simulate(db, args), false);
  await db.prepare("UPDATE v3_control SET wallet_ref='wallet1',policy='changed'").run();
  assert.equal(await simulate(db, args), false);
});
test('G3 stale evidence and expired approval', async (t) => {
  const db = await setup(t);
  assert.equal(await simulate(db, { ...args, now: now + 2 * MIN }), false);
  assert.equal(
    await simulate(db, { ...args, x: sample({ checked: now + 15 * MIN }), now: now + 15 * MIN }),
    false,
  );
});
test('G4 concurrent simulation and replay get only one claim', async (t) => {
  const db = await setup(t);
  assert.equal(
    (await Promise.all([simulate(db, args), simulate(db, args)])).filter(Boolean).length,
    1,
  );
  assert.equal(await simulate(db, args), false);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM v3_events WHERE event='SIMULATED'").first().n,
    1,
  );
});
test('G5 revoke and stop invalidate pending approval after resume', async (t) => {
  const db = await setup(t);
  assert.equal(await revoke(db, 'stranger', args.id, now), false);
  assert.ok(await revoke(db, owner, args.id, now));
  assert.equal(await simulate(db, args), false);
  const a = { ...args, id: 'p2' };
  assert.ok(await grant(db, a));
  assert.ok(await setMode(db, owner, 'STOP', now));
  assert.equal(await simulate(db, a), false);
  assert.ok(await setMode(db, owner, 'ASSIST', now));
  assert.equal(await simulate(db, a), false);
});
test('G6 auto is platform scoped with independent hard cap, UTC reset and TTL', async (t) => {
  const db = await setup(t, 'AUTO');
  for (const patch of [
    { permitsBots: false },
    { platform: 'other' },
    { form: 'more' },
    { reviewSignal: 'unknown' },
    { url: 'https://other.example/', endpoint: 'https://other.example/apply' },
  ])
    assert.equal(await simulate(db, { ...args, x: sample(patch) }), false);
  for (let i = 0; i < 4; i++)
    assert.equal(await simulate(db, { ...args, x: sample({ campaign: 'item' + i }) }), i < 3);
  for (const h of [9, 24]) {
    const time = now + h * HOUR;
    assert.equal(
      await simulate(db, {
        ...args,
        now: time,
        x: sample({ campaign: 'day' + h, checked: time, end: time + HOUR }),
      }),
      h === 9,
    );
  }
});
test('G7 manual uncertainty and legacy holds survive other approvals', async (t) => {
  const db = await setup(t, 'AUTO');
  await db.prepare("INSERT INTO v3_legacy_hold VALUES('portal.example','unknown')").run();
  assert.equal(await simulate(db, args), false);
  await db.prepare('DELETE FROM v3_legacy_hold').run();
  assert.ok(await simulate(db, args));
  await db.prepare("UPDATE v3_simulations SET outcome='UNCERTAIN'").run();
  const again = { ...args, id: 'p2' };
  assert.ok(await grant(db, again));
  assert.equal(await simulate(db, again), false);
});
