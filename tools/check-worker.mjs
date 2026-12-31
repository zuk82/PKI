import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { randomBytes, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { event } from '../tests/rc2-data.mjs';
import { claim } from '../src/ledger.mjs';
const owner = randomBytes(32).toString('hex'),
  partner = randomBytes(32).toString('hex');
const feed = 'https://catalog.example/events';
const now = Date.now(),
  e = event({ start: now - 60000, end: now + 3600000 });
let reads = 0;
const mf = new Miniflare(
  convertV4MiniflareOptions({
    modules: ['worker', 'observer', 'agents', 'policy', 'ledger', 'assessment', 'forms'].map((n) => ({
      type: 'ESModule',
      path: 'src/' + n + '.mjs',
    })),
    compatibilityDate: '2026-10-01',
    bindings: { OWNER_SECRET: owner, PARTNER_SECRET: partner, READ_BUDGET: '48', PARTNER_FEED: feed },
    d1Databases: ['DB'],
    outboundService(req) {
      assert.equal(req.method, 'GET');
      assert.equal(req.url, feed);
      reads++;
      return Response.json({ events: [e] });
    },
  }),
);
async function post(path, data, secret) {
  const at = String(Date.now()),
    nonce = randomBytes(16).toString('hex'),
    body = JSON.stringify(data);
  const sig = createHmac('sha256', secret).update([path, at, nonce, body].join('\n')).digest('hex');
  const res = await mf.dispatchFetch('https://worker.example' + path, {
    method: 'POST',
    body,
    headers: { 'x-time': at, 'x-nonce': nonce, 'x-signature': sig },
  });
  return [res.status, await res.json()];
}
try {
  const db = await mf.getD1Database('DB');
  const schema = readFileSync('sql/schema.sql', 'utf8')
    .replace(/^--.*$/gm, '')
    .split(/;\s*(?=CREATE|INSERT OR IGNORE|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
  await db.batch(schema.map((s) => db.prepare(s)));
  const status = async () => (await post('/control', { action: 'status' }, owner))[1];
  assert.equal((await post('/control', { action: 'STOP', epoch: 1 }, partner))[0], 401);
  assert.deepEqual(await post('/signal', { event: e }, partner), [202, 'RECORDED']);
  for (let n = 0; n < 100 && !(await db.prepare('SELECT 1 FROM r2_checks').first()); n++)
    await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(reads, 1);
  assert.equal((await status()).events[0].status, 'REVIEW');
  assert.deepEqual(await post('/signal', { event: e }, partner), [202, 'DUPLICATE']);
  assert.deepEqual(await post('/signal', { event: { ...e, text: 'conflict' } }, partner), [
    202,
    'FROZEN',
  ]);
  assert.equal((await status()).events[0].status, 'FROZEN');
  const claims = await Promise.all(
    Array.from({ length: 6 }, () => claim(db, 'partner', now + 3600000, 1, 'base')),
  );
  assert.equal(claims.filter(Boolean).length, 1);
  assert.equal((await post('/control', { action: 'STOP', epoch: 1 }, owner))[0], 200);
  assert.equal((await post('/signal', { event: e }, partner))[0], 403);
  assert.equal(reads, 1);
  console.log(
    'Worker + D1 PASS | signed push | one mocked GET | owner isolation | duplicate | conflict | 1/6 slot | STOP',
  );
} finally {
  await mf.dispose();
}
