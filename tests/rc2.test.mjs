import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { NOW as now, sample } from '../src/fixtures.mjs';
import { MIN, HOUR, decide } from '../src/policy.mjs';
import { memory } from './local.mjs';
import { source, event, snapshot } from './rc2-data.mjs';
import { assess } from '../src/assessment.mjs';
import { reconcileTrial, trial } from '../src/trials.mjs';
import { setMode } from '../src/gate.mjs';
import { ingest, report, verifyRead, claim, first } from '../src/ledger.mjs';
import { handle } from '../src/worker.mjs';
import { tick, choose, retryTime } from '../src/observer.mjs';
import { dryCycle } from '../src/cycle.mjs';

function setup(t) {
  const DB = memory();
  t.after(() => DB.close());
  return {
    DB,
    OWNER_SECRET: randomBytes(32).toString('hex'),
    PARTNER_SECRET: randomBytes(32).toString('hex'),
    PARTNER_FEED: 'https://feed.example/ink',
    READ_BUDGET: '48',
  };
}
export function sign(key, path, data, at = now) {
  const body = JSON.stringify(data),
    nonce = randomBytes(16).toString('hex');
  const sig = createHmac('sha256', key).update([path, at, nonce, body].join('\n')).digest('hex');
  return new Request('https://test.example' + path, {
    method: 'POST',
    body,
    headers: { 'x-time': String(at), 'x-nonce': nonce, 'x-signature': sig },
  });
}
const fetchEvent =
  (e = event()) =>
  async () =>
    Response.json({ events: [e] });
for (const [text, reason] of [
  ['Bot submissions will be flagged and banned', 'NO_BOTS'],
  ['Duplicate & bot entries get removed', 'NO_BOTS'],
  ['Dilarang menggunakan bot', 'NO_BOTS'],
  ['12 words', 'SECRET'],
  ['24 kata', 'SECRET'],
  ['Mint price: 0.01', 'PAID'],
  ['Price: Ξ0.05', 'PAID'],
  ['S O L D O U T', 'CLOSED'],
  ['unх', 'UNX'],
])
  test('audit ' + text, () => assert.ok(decide(sample({ text }), now).reasons.includes(reason)));
test('target WL closed even when public open; secondary floor alone does not set mint price', () => {
  assert.equal(decide(sample({ text: 'Public mint open. Allowlist closed.' }), now).status, 'CLOSED');
  assert.equal(decide(sample({ text: 'Free mint. Floor price 0.05 ETH' }), now).status, 'ELIGIBLE');
});
test('A1 proof for this exact body, no positive defaults', () => {
  const { event: e, proof } = snapshot();
  assert.equal(assess(e, source, now, proof).status, 'READY_OFFLINE');
  for (const k in proof) {
    const changed = { ...proof };
    delete changed[k];
    assert.notEqual(assess(e, source, now, changed).status, 'READY_OFFLINE', k);
  }
  assert.equal(assess({ ...e, revision: 2 }, source, now, proof).status, 'REVIEW');
  assert.equal(assess(e, source, now + 15 * MIN, proof).status, 'REVIEW');
  assert.equal(assess(event({ tasks: 'social' }), source, now).lane, 'B_PENDING');
  assert.equal(assess(event({ permission: true }), source, now).status, 'BLOCK');
  proof.rules.platform.operation = 'api';
  assert.ok(assess(e, source, now, proof).reasons.includes('UNKNOWN'));
  proof.rules.publisher.effect = 'DENY';
  assert.equal(assess(e, source, now, proof).status, 'BLOCK');
});
for (const [k, v] of Object.entries({
  contract: 'unknown',
  phase: 'unx',
  tasks: 'social',
  fees: ['0', null, '0'],
  chain: 1,
  kind: 'TEASER',
  form: null,
  text: 'Need 12 words',
})) {
  test('A1 denies ' + k, () => {
    const { event: e, proof } = snapshot(event({ [k]: v }));
    assert.notEqual(assess(e, source, now, proof).status, 'READY_OFFLINE');
  });
}
test('H atomic simulation, rolling cap and uncertain reconciliation', async (t) => {
  const { DB } = setup(t),
    s = snapshot();
  assert.equal(await trial(DB, s), false);
  await setMode(DB, 'owner', 'AUTO', now);
  assert.equal(
    (await Promise.all(Array.from({ length: 5 }, () => trial(DB, s)))).filter(Boolean).length,
    1,
  );
  const other = snapshot(event({ campaign: 'other' }));
  other.permit.id = 'sim2';
  assert.equal(await trial(DB, other), false);
  const r = { permit: 'sim1', phase: 'early', campaign: 'coral', outcome: 'RECEIVED_SIM' };
  assert.equal(await reconcileTrial(DB, { ...r, phase: 'other' }), false);
  assert.equal(await reconcileTrial(DB, r), true);
  assert.equal(await reconcileTrial(DB, r), false);
});
test('F/M latest event wins, checks do not survive revision, cancellation sticky', async (t) => {
  const { DB } = setup(t),
    e = event(),
    push = (patch) => ingest(DB, source, { ...e, ...patch }, now, 1);
  assert.equal(await push({}), 'RECORDED');
  assert.equal(await push({}), 'DUPLICATE');
  assert.equal(await verifyRead(DB, source, e, now, 1), true);
  const status = async () => (await report(DB, now))[0].status;
  assert.equal(await status(), 'REVIEW');
  assert.equal(await push({ revision: 2 }), 'RECORDED');
  assert.equal(await status(), 'UNCONFIRMED');
  assert.equal(await push({}), 'OLD');
  assert.equal(await push({ kind: 'CANCEL', revision: 3 }), 'FROZEN');
  assert.equal(await push({ revision: 4 }), 'FROZEN');
  assert.equal(await status(), 'FROZEN');
});
test('K equivocation freezes only affected campaign; no raw text', async (t) => {
  const { DB } = setup(t);
  for (const e of [event(), event({ text: 'different' }), event({ campaign: 'else' })])
    await ingest(DB, source, e, now, 1);
  const rows = await report(DB, now);
  assert.equal(rows.find((x) => x.campaign === 'coral').status, 'FROZEN');
  assert.equal(rows.find((x) => x.campaign === 'else').status, 'UNCONFIRMED');
  assert.ok(!JSON.stringify(await first(DB, 'SELECT * FROM r2_inbox')).includes('Free mint'));
});
test('owner and partner keys are distinct, replay and stale requests fail, STOP blocks reads', async (t) => {
  const env = setup(t),
    post = (path, data, key = env.OWNER_SECRET, at = now) =>
      handle(sign(key, path, data, at), env, {}, now);
  const cmd = { action: 'STOP', epoch: 1 };
  assert.equal((await post('/control', cmd, env.PARTNER_SECRET)).status, 401);
  assert.equal((await post('/control', cmd, env.OWNER_SECRET, now - 3 * MIN)).status, 401);
  const msg = sign(env.PARTNER_SECRET, '/signal', { event: event({ kind: 'TEASER' }) });
  assert.equal((await handle(msg.clone(), env, {}, now)).status, 202);
  assert.equal((await handle(msg, env, {}, now)).status, 401);
  assert.equal(
    (
      await post('/control', {
        action: 'feedback',
        campaign: 'coral',
        phase: 'early',
        label: 'useful',
        epoch: 1,
      })
    ).status,
    200,
  );
  assert.equal((await post('/control', cmd)).status, 200);
  assert.equal((await post('/control', { action: 'OBSERVE', epoch: 1 })).status, 409);
  assert.equal(await tick(env, now, fetchEvent()), 'PAUSED');
  assert.equal((await post('/signal', { event: event() }, env.PARTNER_SECRET)).status, 403);
});
test('M verification via fixed transport only, expires at TTL', async (t) => {
  const env = setup(t);
  await ingest(env.DB, source, event(), now, 1);
  let calls = 0;
  const mock = async (url, opt) => {
    calls++;
    assert.equal(url, env.PARTNER_FEED);
    assert.equal(opt.redirect, 'manual');
    return fetchEvent()();
  };
  assert.equal(await tick(env, now, mock, true), 'HEALTHY');
  assert.equal(await tick(env, now, mock, true), 'SPENT');
  assert.equal(calls, 1);
  assert.equal((await report(env.DB, now))[0].status, 'REVIEW');
  assert.equal((await report(env.DB, now + 15 * MIN))[0].status, 'UNCONFIRMED');
});
test('F filtered Ink leads never become approved', async (t) => {
  const env = setup(t);
  delete env.PARTNER_FEED;
  env.INK_DROPS = 'enabled';
  await tick(env, now, async () =>
    Response.json({
      drops: ['unx', 'sea'].map((collection_slug) => ({ collection_slug, chain: 'ink' })),
    }),
  );
  const r = await first(env.DB, 'SELECT COUNT(*) n,slug,status FROM r2_leads');
  assert.deepEqual([r.n, r.slug, r.status], [1, 'sea', 'LEAD_ONLY']);
});
test('L 7 days, 144 ticks/day, 2 reads per hour on healthy fixtures', async (t) => {
  const env = setup(t),
    start = now - (now % 86400000);
  delete env.PARTNER_FEED;
  env.INK_DROPS = 'enabled';
  for (let i = 0; i < 144 * 7; i++)
    await tick(env, start + i * 10 * MIN, async () => Response.json({ drops: [] }));
  const db = env.DB;
  assert.equal((await first(db, 'SELECT count(distinct hour) n FROM r2_slots')).n, 168);
  assert.equal((await first(db, 'SELECT count(*) n FROM v3_budget WHERE used=48')).n, 7);
});
test('C Retry-After (seconds and date), quarantine and recovery of orphan slot', async (t) => {
  const env = setup(t),
    db = env.DB;
  assert.equal(retryTime(new Date(now + HOUR).toUTCString(), now), now + HOUR);
  const fail = async () => new Response(null, { status: 429, headers: { 'Retry-After': '3600' } });
  assert.equal(await tick(env, now, fail), 'DELAY');
  assert.equal((await first(db, 'SELECT next_due FROM v3_sources')).next_due, now + HOUR);
  assert.equal(await tick(env, now + HOUR, fail), 'DELAY');
  assert.equal(await tick(env, now + 2 * HOUR, fail), 'QUARANTINE');
  assert.equal(await tick(env, now + 3 * HOUR, fail), 'WAIT');
  await db.prepare("UPDATE r2_slots SET result='START'").run();
  await tick(env, now + 4 * HOUR, fail);
  assert.equal((await first(db, "SELECT count(*) n FROM r2_slots WHERE result='INTERRUPTED'")).n, 3);
});
test('cycle forwards retry timestamp', async (t) => {
  const { DB } = setup(t);
  const log = await dryCycle(DB, {
    now,
    tick: 3,
    sources: [{ id: 'a', enabled: true, last: now, due: now, failures: 0 }],
    history: [],
    metrics: {},
    fixtures: { a: { signal: '429', retryAfter: now + HOUR } },
  });
  assert.equal(log.recovery.due, now + HOUR);
});
test('flex prioritizes deadline, base protects age', () => {
  const old = { id: 'a', last_seen: 0 },
    urgent = { id: 'b', last_seen: now, deadline: now + MIN };
  assert.equal(choose([old, urgent], [], now, 'flex').id, 'b');
  assert.equal(choose([old, urgent], [], now, 'base').id, 'a');
});
test('K owner freezes a reviewed signal; database rejects mutation', async (t) => {
  const env = setup(t),
    db = env.DB;
  await tick(env, now, fetchEvent());
  const cmd = { action: 'freeze', campaign: 'coral', phase: 'early', epoch: 1 };
  const res = await handle(sign(env.OWNER_SECRET, '/control', cmd), env, {}, now);
  assert.equal(res.status, 200);
  assert.equal((await report(db, now))[0].status, 'FROZEN');
  assert.throws(() => db.prepare("UPDATE r2_inbox SET flags='[]'").run());
  assert.throws(() => db.prepare('DELETE FROM r2_inbox').run());
});
test('STOP while waiting discards the read result', async (t) => {
  const env = setup(t);
  assert.equal(
    await tick(env, now, async () => {
      await setMode(env.DB, 'owner', 'STOP', now);
      return fetchEvent()();
    }),
    'STALE',
  );
  assert.equal((await report(env.DB, now)).length, 0);
});
test('observer ignores redirected sources and never follows a lead', async (t) => {
  const env = setup(t);
  let calls = 0;
  assert.equal(
    await tick(env, now, async (_, options) => {
      calls++;
      assert.equal(options.redirect, 'manual');
      return Response.redirect('https://other.example/');
    }),
    'QUARANTINE',
  );
  assert.equal(calls, 1);
});
test('disabled by default', async (t) => {
  const { DB } = setup(t);
  assert.equal(
    await tick({ DB }, now, () => {
      throw Error();
    }),
    'PAUSED',
  );
});
test('M reordered keys do not freeze a campaign. TTL renews on a fresh pinned read only', async (t) => {
  const env = setup(t),
    db = env.DB,
    e = event();
  await tick(env, now, fetchEvent(e));
  const shuffled = Object.fromEntries(Object.entries(e).reverse());
  assert.equal(await ingest(db, source, shuffled, now, 1), 'DUPLICATE');
  assert.equal((await report(db, now + 16 * MIN))[0].status, 'UNCONFIRMED');
  assert.equal(await tick(env, now + 30 * MIN, fetchEvent(shuffled)), 'HEALTHY');
  assert.equal((await report(db, now + 30 * MIN))[0].status, 'REVIEW');
  assert.equal(await verifyRead(db, source, e, now, 1), false);
});
test('L daily cap aborts slot, no external read', async (t) => {
  const env = setup(t);
  let calls = 0;
  env.DB.prepare("INSERT INTO v3_budget VALUES(?,'read',48)")
    .bind(Math.floor(now / (24 * HOUR)))
    .run();
  await assert.rejects(
    tick(env, now, async () => {
      calls++;
      return fetchEvent()();
    }),
    /read cap/,
  );
  assert.equal(calls, 0);
  assert.equal((await first(env.DB, 'SELECT COUNT(*) n FROM r2_slots')).n, 0);
});
