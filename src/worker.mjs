// Observation only. No gate, simulator, wallet, model, browser or registration import.
import { catalog, limited, sync, tick } from './observer.mjs';
import { q, first, all, ingest, control, report } from './ledger.mjs';
import { identifier, exact, validEvent } from './assessment.mjs';
import { MIN, VERSION } from './policy.mjs';
const utf = new TextEncoder();
const reply = (status, data) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
async function authenticate(req, path, body, env, now) {
  const owner = path === '/control',
    key = owner ? env.OWNER_SECRET : env.PARTNER_SECRET;
  const at = req.headers.get('x-time'),
    nonce = req.headers.get('x-nonce'),
    sig = req.headers.get('x-signature');
  if (
    typeof key !== 'string' ||
    key.length < 32 ||
    env.OWNER_SECRET === env.PARTNER_SECRET ||
    !/^\d{13}$/.test(at) ||
    Math.abs(Number(at) - now) > 2 * MIN ||
    !/^[a-f0-9]{32}$/.test(nonce) ||
    !/^[a-f0-9]{64}$/.test(sig)
  )
    return false;
  const secret = await crypto.subtle.importKey(
    'raw',
    utf.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const ok = await crypto.subtle.verify(
    'HMAC',
    secret,
    Uint8Array.from(sig.match(/../g), (x) => parseInt(x, 16)),
    utf.encode([path, at, nonce, body].join('\n')),
  );
  if (!ok) return false;
  return (
    (
      await q(
        env.DB,
        'INSERT OR IGNORE INTO r2_nonce SELECT ?,?,? WHERE (SELECT count(*) FROM r2_nonce WHERE role=? AND at>?)<?',
        owner ? 'owner' : 'partner',
        nonce,
        now,
        owner ? 'owner' : 'partner',
        now - MIN,
        owner ? 60 : 12,
      ).run()
    ).meta.changes === 1
  );
}
async function command(env, data, now) {
  const db = env.DB,
    ctl = await control(db);
  if (ctl.policy !== VERSION) return reply(409, 'NEW_DB_REQUIRED');
  if (data?.action === 'status') {
    return reply(200, {
      ...ctl,
      send: false,
      events: await report(db, now),
      sources: await all(db, 'SELECT id,health,next_due,fail_streak FROM v3_sources LIMIT 10'),
      leads: await all(db, 'SELECT * FROM r2_leads ORDER BY observed DESC LIMIT 20'),
      slots: await all(db, 'SELECT * FROM r2_slots ORDER BY started DESC LIMIT 8'),
      budget: await all(
        db,
        'SELECT kind,used FROM v3_budget WHERE day_utc=?',
        Math.floor(now / 86400000),
      ),
    });
  }
  if (!Number.isSafeInteger(data?.epoch) || data.epoch !== ctl.epoch) return reply(409, 'EPOCH');
  if (['OBSERVE', 'STOP'].includes(data.action)) {
    const changed = await q(
      db,
      'UPDATE v3_control SET mode=?,epoch=epoch+1 WHERE epoch=? AND singleton=1',
      data.action,
      ctl.epoch,
    ).run();
    return reply(changed.meta.changes ? 200 : 409, await control(db));
  }
  if (data.action === 'freeze' && identifier(data.campaign) && identifier(data.phase)) {
    const r = await q(
      db,
      `INSERT OR IGNORE INTO r2_hold SELECT source,campaign,phase,'OWNER',?
    FROM r2_current, v3_control WHERE source='partner' AND campaign=? AND phase=? AND epoch=?`,
      now,
      data.campaign,
      data.phase,
      ctl.epoch,
    ).run();
    return reply(r.meta.changes ? 200 : 409, 'FREEZE');
  }
  if (
    data.action === 'feedback' &&
    identifier(data.campaign) &&
    identifier(data.phase) &&
    ['useful', 'irrelevant'].includes(data.label)
  ) {
    const ref = ['partner', data.campaign, data.phase].join('/');
    const r = await q(
      db,
      `INSERT INTO v3_feedback SELECT ?,id,'partner','owner',?,? FROM v3_campaigns
    WHERE id=? AND EXISTS(SELECT 1 FROM v3_control WHERE mode='OBSERVE' AND epoch=?)
    ON CONFLICT(id) DO UPDATE SET label=excluded.label,observed=excluded.observed`,
      ref,
      data.label,
      now,
      ref,
      ctl.epoch,
    ).run();
    return reply(r.meta.changes ? 200 : 409, 'FEEDBACK');
  }
  return reply(400, 'INVALID');
}
export async function handle(req, env, ctx, now = Date.now()) {
  const { pathname: path, search } = new URL(req.url);
  if (req.method !== 'POST' || search || !['/control', '/signal'].includes(path))
    return reply(404, 'NOT_FOUND');
  let raw;
  try {
    raw = await limited(req.body, 16384);
  } catch {
    return reply(400, 'BODY');
  }
  if (!(await authenticate(req, path, raw, env, now))) return reply(401, 'DENIED');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return reply(400, 'JSON');
  }
  if (path === '/control') return command(env, data, now);
  const registry = catalog(env),
    ctl = await control(env.DB);
  if (!registry.has('partner') || ctl.mode !== 'OBSERVE' || ctl.policy !== VERSION)
    return reply(403, 'DISABLED');
  if (!exact(data, ['event']) || !validEvent(data.event)) return reply(400, 'SCHEMA');
  await sync(env.DB, registry);
  const result = await ingest(env.DB, 'partner', data.event, now, ctl.epoch);
  if (result === 'RECORDED' && ['OPEN', 'UPDATE'].includes(data.event.kind))
    ctx.waitUntil(tick(env, now, fetch, true));
  return reply(202, result);
}
export default {
  async fetch(req, env, ctx) {
    try {
      return await handle(req, env, ctx);
    } catch {
      return reply(503, 'UNAVAILABLE');
    }
  },
  async scheduled(_event, env) {
    await tick(env, Date.now());
  },
};
