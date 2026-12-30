// Library for offline tests. It can only reserve a simulation, never send data.
// 'owner' is an already authenticated test identity, not an authentication method.
import { route, VERSION, MIN, HOUR, limits } from './policy.mjs';
const day = 24 * HOUR;
const key = (s) => typeof s === 'string' && /^[a-z0-9_-]{1,64}$/.test(s);
async function scope(x, c, mode) {
  const proof = JSON.stringify([
    x.campaign,
    x.phase,
    x.url,
    x.snapshot,
    x.text,
    x.start,
    x.end,
    x.source,
  ]);
  const bytes = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(proof)),
  );
  const revision = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const common = [
    VERSION,
    c.wallet_ref,
    x.platform,
    new URL(x.url).origin,
    x.chain,
    x.endpoint,
    'POST',
    x.form,
    'public-address-only',
  ];
  // ASSIST also pins campaign, phase, page and immutable evidence revision.
  return JSON.stringify(mode === 'AUTO' ? common : [...common, revision]);
}
const control = (db) => db.prepare('SELECT * FROM v3_control WHERE singleton=1').first();
const ok = (c, owner) =>
  c?.policy === VERSION && key(owner) && owner === c.owner_ref && key(c.wallet_ref);
export async function setMode(db, owner, mode, now) {
  if (!key(owner) || !['OBSERVE', 'ASSIST', 'AUTO', 'STOP'].includes(mode)) return false;
  const results = await db.batch([
    db
      .prepare('UPDATE v3_control SET mode=?,epoch=epoch+1 WHERE singleton=1 AND owner_ref=?')
      .bind(mode, owner),
    db
      .prepare(
        'INSERT INTO v3_events SELECT NULL,?,owner_ref,?,owner_ref,epoch FROM v3_control WHERE owner_ref=?',
      )
      .bind(now, mode, owner),
  ]);
  return results[0].meta.changes > 0;
}
export async function grant(db, { owner, id, x, now }) {
  const c = await control(db);
  if (
    !key(id) ||
    !ok(c, owner) ||
    !['ASSIST', 'AUTO'].includes(c.mode) ||
    route(x, now, c.mode).status !== 'ELIGIBLE'
  )
    return false;
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO v3_permits
    SELECT ?,owner_ref,mode,epoch,?,?,?,NULL FROM v3_control
    WHERE singleton=1 AND epoch=? AND mode=? AND policy=? AND wallet_ref=? AND owner_ref=?`,
    )
    .bind(
      id,
      await scope(x, c, c.mode),
      now,
      now + (c.mode === 'AUTO' ? day : 15 * MIN),
      c.epoch,
      c.mode,
      VERSION,
      c.wallet_ref,
      owner,
    )
    .run();
  return result.meta.changes > 0;
}
export async function revoke(db, owner, id, now) {
  if (!key(owner) || !key(id)) return false;
  return (
    (
      await db
        .prepare(
          `UPDATE v3_permits SET revoked=? WHERE id=? AND owner=? AND revoked IS NULL
    AND owner=(SELECT owner_ref FROM v3_control WHERE singleton=1)`,
        )
        .bind(now, id, owner)
        .run()
    ).meta.changes > 0
  );
}
export async function simulate(db, { id, x, now }) {
  const c = await control(db);
  if (
    !key(id) ||
    !ok(c, c?.owner_ref) ||
    !['ASSIST', 'AUTO'].includes(c.mode) ||
    route(x, now, c.mode).status !== 'ELIGIBLE' ||
    now - x.checked > MIN
  )
    return false;
  const start = now - (now % day);
  const host = new URL(x.url).hostname.replace(/^www\./, '');
  // One database statement for revocation, daily ceiling, stale control and uniqueness.
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO v3_simulations
    (wallet_ref,campaign,phase,permit,epoch,stamp,mode,fingerprint)
    SELECT c.wallet_ref,?,?,p.id,c.epoch,?,c.mode,?
    FROM v3_control c JOIN v3_permits p ON p.owner=c.owner_ref AND p.epoch=c.epoch AND p.mode=c.mode
    WHERE c.singleton=1 AND c.policy=? AND c.wallet_ref=? AND c.epoch=? AND c.mode=?
    AND p.id=? AND p.revoked IS NULL AND p.issued<=? AND p.expires>? AND p.scope=?
    AND NOT EXISTS(SELECT 1 FROM v3_legacy_hold WHERE hostname=?)
    AND (SELECT count(*) FROM v3_simulations WHERE stamp>=? AND stamp<?)<?`,
    )
    .bind(
      x.campaign,
      x.phase,
      now,
      x.snapshot,
      VERSION,
      c.wallet_ref,
      c.epoch,
      c.mode,
      id,
      now,
      now,
      await scope(x, c, c.mode),
      host,
      start,
      start + day,
      limits.attempts,
    )
    .run();
  return r.meta.changes > 0;
}
