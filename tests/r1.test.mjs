import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { event, source } from './rc2-data.mjs';
import { memory } from './local.mjs';
import { NOW as now } from '../src/fixtures.mjs';
import { MIN } from '../src/policy.mjs';
import { assess } from '../src/assessment.mjs';
import { ingest, verifyRead, first, report } from '../src/ledger.mjs';
import { handle } from '../src/worker.mjs';
import { tick } from '../src/observer.mjs';

const a = event(), b = event({ text: 'another version' }), head = event({ revision: 3 });
const cancel = event({ revision: 2, kind: 'CANCEL' });
const closed = event({ revision: 2, kind: 'CLOSED' });
const block = event({ revision: 2, text: 'Need 12 words' });
const reverse = (x) => Object.fromEntries(Object.entries(x).reverse());
const shuffled = { ...reverse(a), form: reverse(a.form) };
const push = (db, e, time = now, epoch = 1) => ingest(db, source, e, time, epoch);
const verify = (db, e = head, time = now) => verifyRead(db, source, e, time, 1);
const current = (db) => first(db, 'SELECT * FROM r2_current');
const changes = async (db) => (await first(db, 'SELECT total_changes() AS n')).n;
function setup(t) {
  const db = memory();
  t.after(() => db.close());
  return db;
}

for (const [reason, negative] of [['CANCEL', cancel], ['CLOSED', closed], ['BLOCK', block]])
  for (const kind of ['OPEN', 'UPDATE'])
    for (const order of ['123', '132', '213', '231', '312', '321'])
      test(`R1 ${reason} ${kind} ${order}`, async (t) => {
        const db = setup(t), top = { ...head, kind };
        if (reason === 'BLOCK') assert.equal(assess(negative, source, now).status, 'BLOCK');
        for (const i of order) await push(db, [null, a, negative, top][i]);
        const active = await verify(db, top);
        const row = (await report(db, now))[0];
        const actual = [row.rev, row.kind, row.status, (await current(db)).frozen, active];
        t.diagnostic(JSON.stringify({ reason, kind, order, actual }));
        assert.deepEqual(actual, [3, kind, 'FROZEN', reason, false]);
        const before = await changes(db);
        for (const e of [negative, top, shuffled]) await push(db, e, now + MIN);
        assert.equal(await changes(db), before);
      });

for (const [order, events] of Object.entries({
  '1a 3 1b': [a, head, b], '3 1a 1b': [head, a, b], '3 1b 1a': [head, b, a],
  '1b 1a 3': [b, a, head],
})) test('R1 conflict ' + order, async (t) => {
  const db = setup(t);
  for (const e of events) await push(db, e);
  assert.equal(await verify(db), false);
  assert.equal((await current(db)).rev, 3);
  assert.equal((await current(db)).frozen, 'CONFLICT');
  const before = await changes(db);
  for (let i = 0; i < 20; i++) await push(db, i % 2 ? shuffled : b, now + i);
  assert.equal(await changes(db), before);
});

test('R1 3 1a 1a and 1 3 2 preserve freshness', async (t) => {
  for (const firstEvent of [head, a]) {
    const db = setup(t);
    await push(db, firstEvent);
    await push(db, head);
    await verify(db);
    const saved = await current(db);
    for (const old of [a, shuffled, event({ revision: 2 }), event({ revision: 2 })]) {
      assert.equal(await push(db, old, now + MIN), 'OLD');
      assert.equal(await verify(db, old, now + MIN), false);
    }
    assert.deepEqual(await current(db), saved);
    assert.equal((await report(db, now + 15 * MIN))[0].status, 'UNCONFIRMED');
    assert.equal((await report(db, now))[0].status, 'REVIEW');
  }
});

test('R1 expiry and text CLOSED are not explicit cancellations', async (t) => {
  const db = setup(t);
  for (const e of [head, event({ end: now - MIN }), event({ revision: 2, text: 'sold out' })])
    await push(db, e);
  assert.equal(await verify(db), true);
  assert.equal((await current(db)).frozen, null);
});

test('R1 merged reasons include simultaneous kind, veto and conflict', async (t) => {
  for (const events of [[head, cancel, closed, block], [block, head, closed, cancel],
    [closed, cancel, head, block]]) {
    const db = setup(t);
    for (const e of events) await push(db, e);
    const row = (await report(db, now))[0];
    assert.deepEqual([row.status, (await current(db)).frozen], ['FROZEN', 'CONFLICT']);
    assert.deepEqual(JSON.parse(row.flags), ['BLOCK', 'CANCEL', 'CLOSED', 'CONFLICT']);
  }
  const db = setup(t);
  await push(db, { ...cancel, text: block.text });
  assert.deepEqual(JSON.parse((await report(db, now))[0].flags), ['BLOCK', 'CANCEL']);
});

test('R1 owner survives and historical checks are inactive', async (t) => {
  const db = setup(t);
  await push(db, head);
  await verify(db);
  db.prepare("INSERT INTO r2_hold VALUES('partner','coral','early','OWNER',123)").run();
  for (const e of [a, b, cancel, block, event({ revision: 4 })]) await push(db, e);
  const h = await first(db, 'SELECT * FROM r2_hold');
  assert.deepEqual([h.reason, h.at], ['OWNER', 123]);
  assert.equal(await verify(db, event({ revision: 4 })), false);
  assert.deepEqual(JSON.parse((await report(db, now))[0].flags), ['BLOCK','CANCEL','CONFLICT','OWNER']);
});

test('R1 late negative hides active verification, independent keys stay live', async (t) => {
  const db = setup(t);
  for (const [id, e] of [[source, head], ['other', head], [source, { ...head, phase: 'later' }],
    [source, { ...head, campaign: 'other' }]]) {
    await ingest(db, id, e, now, 1);
    assert.equal(await verifyRead(db, id, e, now, 1), true);
  }
  await push(db, cancel);
  assert.equal(await verify(db, head, now + MIN), false);
  const rows = await report(db, now + MIN);
  assert.equal(rows.length, 4);
  for (const r of rows)
    assert.equal(r.status, r.source === source && r.phase === 'early' && r.campaign === 'coral'
      ? 'FROZEN' : 'REVIEW');
});

test('R1 invalid data, stale policy, STOP and epoch cannot write', async (t) => {
  const db = setup(t);
  await push(db, head);
  for (const e of [{ ...cancel, status: 'BLOCK' }, { ...cancel, revision: 0 }, { ...block, fees: [] }])
    assert.equal(await push(db, e), 'INVALID');
  assert.equal(await ingest(db, 'bad/key', cancel, now, 1), 'INVALID');
  assert.equal(await push(db, cancel, -1), 'INVALID');
  for (const change of ["mode='STOP'", "mode='OBSERVE',policy='other'", "policy='ink-rc2',epoch=2"]) {
    db.prepare('UPDATE v3_control SET ' + change).run();
    const before = await changes(db);
    for (const e of [cancel, block, a, b, head]) await push(db, e);
    assert.equal(await verify(db), false);
    assert.equal(await changes(db), before);
  }
  assert.equal((await current(db)).frozen, null);
});

test('R1 authorization changes immediately before batch and before GET completion', async (t) => {
  const db = setup(t);
  await push(db, head);
  const batch = db.batch;
  db.batch = (xs) => {
    db.prepare('UPDATE v3_control SET epoch=2').run();
    return batch(xs);
  };
  await push(db, cancel);
  db.batch = batch;
  const env = environment(db);
  assert.equal(await tick(env, now, async () => {
    db.prepare("UPDATE v3_control SET mode='STOP',epoch=3").run();
    return Response.json({ events: [cancel, head] });
  }), 'STALE');
  assert.equal((await current(db)).frozen, null);
  assert.equal((await first(db, 'SELECT count(*) n FROM r2_checks')).n, 0);
});

test('R1 failed hold rolls back evidence, retry still detects conflict', async (t) => {
  const db = setup(t);
  await push(db, head);
  await push(db, a);
  db.prepare("CREATE TRIGGER fault BEFORE INSERT ON r2_hold BEGIN SELECT RAISE(ABORT,'fault'); END").run();
  await assert.rejects(push(db, b), /fault/);
  assert.equal((await current(db)).frozen, null);
  db.prepare('DROP TRIGGER fault').run();
  assert.equal(await push(db, b), 'FROZEN');
});

test('R1 last statement failure rolls back inbox and hold', async (t) => {
  const db = setup(t);
  db.prepare("CREATE TRIGGER fault BEFORE INSERT ON v3_campaigns BEGIN SELECT RAISE(ABORT,'fault'); END").run();
  await assert.rejects(push(db, cancel), /fault/);
  for (const table of ['r2_inbox', 'r2_hold', 'v3_campaigns'])
    assert.equal((await first(db, 'SELECT count(*) n FROM ' + table)).n, 0);
  db.prepare('DROP TRIGGER fault').run();
  assert.equal(await push(db, cancel), 'FROZEN');
});

test('R1 concurrent late inputs and repeated batch', async (t) => {
  const db = setup(t);
  await push(db, head);
  const run = () => Promise.all([a, b, shuffled, head].map((e) => push(db, e)));
  await run();
  const before = await changes(db);
  await run();
  assert.equal(await changes(db), before);
  assert.equal((await current(db)).frozen, 'CONFLICT');
});

function environment(DB) {
  return { DB, READ_BUDGET: '48', PARTNER_FEED: 'https://feed.example/ink',
    PARTNER_SECRET: randomBytes(32).toString('hex'), OWNER_SECRET: randomBytes(32).toString('hex') };
}
async function post(env, path, data, key = env.PARTNER_SECRET) {
  const body = JSON.stringify(data), nonce = randomBytes(16).toString('hex');
  const sig = createHmac('sha256', key).update([path, now, nonce, body].join('\n')).digest('hex');
  const req = new Request('https://test.example' + path, { method: 'POST', body,
    headers: { 'x-time': String(now), 'x-nonce': nonce, 'x-signature': sig } });
  return handle(req, env, { waitUntil() { assert.fail('unexpected rush'); } }, now);
}
test('R1 signed push during pinned pull prevents late GET revival', async (t) => {
  const db = setup(t), env = environment(db);
  await push(db, head);
  const data = { event: cancel };
  assert.equal((await post({ ...env, PARTNER_FEED: undefined }, '/signal', data)).status, 403);
  assert.equal((await post(env, '/signal', data, env.OWNER_SECRET)).status, 401);
  assert.equal((await post(env, '/control', { action: 'status' })).status, 401);
  assert.equal((await post(env, '/signal', { event: { ...cancel, status: 'BLOCK' } })).status, 400);
  assert.equal((await current(db)).frozen, null);
  let result;
  const state = await tick(env, now, async (url, options) => {
    if (url === env.PARTNER_FEED && options.method === 'GET' && options.redirect === 'manual') {
      const res = await post(env, '/signal', data);
      result = [res.status, await res.json()];
    }
    return Response.json({ events: [head] });
  });
  assert.equal(state, 'HEALTHY');
  const status = await (await post(env, '/control', { action: 'status' }, env.OWNER_SECRET)).json();
  assert.deepEqual([result, status.send, status.events[0].status], [[202, 'FROZEN'], false, 'FROZEN']);
  assert.equal((await first(db, 'SELECT count(*) n FROM r2_checks')).n, 0);
});
test('R1 pinned pull receives old veto after a successful match', async (t) => {
  const db = setup(t), env = environment(db);
  assert.equal(await tick(env, now, async () => Response.json({ events: [head, block, head] })), 'HEALTHY');
  assert.equal((await report(db, now))[0].status, 'FROZEN');
  assert.equal(await verify(db, head, now + MIN), false);
});
