import { reserve } from '../src/cycle.mjs';
// Optional: reads Miniflare from a local installation or the v2 dev workspace.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { grant, setMode, simulate, revoke } from '../src/gate.mjs';
import { sample, NOW as now } from '../src/fixtures.mjs';
const load = createRequire(import.meta.url);
const path = load.resolve('miniflare', { paths: [process.cwd(), process.cwd() + '/../cloud'] });
const { Miniflare, convertV4MiniflareOptions } = load(path);
const mf = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default {fetch(){return new Response(null,{status:404})}}',
    compatibilityDate: '2026-10-01',
    d1Databases: ['DB'],
    outboundService: () => {
      throw Error('external IO not allowed');
    },
  }),
);
try {
  const db = await mf.getD1Database('DB');
  const sql = readFileSync(new URL('../sql/schema.sql', import.meta.url), 'utf8').replace(
    /^--.*$/gm,
    '',
  );
  const statements = sql
    .split(/;\s*(?=CREATE|INSERT OR IGNORE|$)/)
    .map((x) => x.trim())
    .filter(Boolean);
  for (let pass = 0; pass < 2; pass++) await db.batch(statements.map((x) => db.prepare(x)));
  assert.equal(await db.prepare('SELECT mode FROM v3_control').first('mode'), 'OBSERVE');
  await db.prepare("UPDATE v3_control SET owner_ref='owner', wallet_ref='wallet1'").run();
  assert.equal(
    (await Promise.all(Array.from({ length: 7 }, () => reserve(db, 'browser', 1, now, 1)))).filter(
      Boolean,
    ).length,
    6,
  );
  const a = { owner: 'owner', id: 'token1', x: sample(), now };
  assert.ok(await setMode(db, 'owner', 'ASSIST', now));
  assert.ok(await grant(db, a));
  assert.equal(await simulate(db, { ...a, x: sample({ snapshot: 'new' }) }), false);
  assert.equal(
    (await Promise.all(Array.from({ length: 5 }, () => simulate(db, a)))).filter(Boolean).length,
    1,
  );
  assert.equal(
    await db.prepare("SELECT COUNT(*) AS n FROM v3_events WHERE event='SIMULATED'").first('n'),
    1,
  );
  assert.ok(await setMode(db, 'owner', 'AUTO', now));
  const b = { ...a, id: 'token2', x: sample({ campaign: 'other' }) };
  assert.ok(await grant(db, b));
  assert.ok(await revoke(db, 'owner', 'token2', now));
  assert.equal(await simulate(db, b), false);
  assert.ok(await grant(db, { ...b, id: 'token3' }));
  const claims = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      simulate(db, { ...b, id: 'token3', x: sample({ campaign: 'item' + i }) }),
    ),
  );
  assert.equal(claims.filter(Boolean).length, 2);
  assert.ok(await setMode(db, 'owner', 'STOP', now));
  assert.equal(await simulate(db, { ...b, id: 'token3' }), false);
  console.log(
    'D1 emulator PASS | schema x2 | budget 6/7 | stale consent | competing claims 1/5 | revoked | remaining daily quota 2/6 | STOP',
  );
} finally {
  await mf.dispose();
}
