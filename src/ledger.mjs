import { assess, validEvent, identifier } from './assessment.mjs';
import { MIN, HOUR, VERSION } from './policy.mjs';
export const q = (db, sql, ...args) => (args.length ? db.prepare(sql).bind(...args) : db.prepare(sql));
export const first = (db, sql, ...args) => q(db, sql, ...args).first();
export const all = async (db, sql, ...args) => (await q(db, sql, ...args).all()).results;
export const control = (db) => first(db, 'SELECT mode,epoch,policy FROM v3_control WHERE singleton=1');
export async function digest(value) {
  const data = new TextEncoder().encode(
    JSON.stringify(value, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
    ),
  );
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
// The inbox holds redacted facts only. The current view follows the newest
// revision; an irreversible hold also invalidates derived check records.
export async function ingest(db, source, e, now, epoch) {
  if (!identifier(source) || !validEvent(e)) return 'INVALID';
  const hash = await digest(e),
    d = assess(e, source, now);
  const keys = [source, e.campaign, e.phase];
  const writes = await db.batch([
    q(
      db,
      `INSERT OR IGNORE INTO r2_inbox
 SELECT ?,?,?,?,?,?,?,?,?,?,? FROM v3_control WHERE epoch=? AND mode='OBSERVE' AND policy=?
 AND NOT EXISTS (SELECT 1 FROM r2_inbox WHERE source=? AND campaign=? AND phase=? AND rev>?)`,
      ...keys,
      e.revision,
      hash,
      e.kind,
      now,
      e.end,
      d.status,
      JSON.stringify(d.reasons),
      JSON.stringify(d.recipe),
      epoch,
      VERSION,
      ...keys,
      e.revision,
    ),
    q(
      db,
      `INSERT OR IGNORE INTO v3_campaigns SELECT ?,?,57073,?,?,NULL,'REVIEW',? FROM r2_inbox
 WHERE source=? AND campaign=? AND phase=? AND rev=? AND digest=? AND ?=57073`,
      keys.join('/'),
      source,
      source + '/' + e.campaign,
      e.phase,
      now,
      ...keys,
      e.revision,
      hash,
      e.chain,
    ),
  ]);
  const head = await first(
    db,
    'SELECT * FROM r2_current WHERE source=? AND campaign=? AND phase=?',
    ...keys,
  );
  if (!head) return 'INACTIVE';
  if (head.frozen) return 'FROZEN';
  if (head.rev > e.revision) return 'OLD';
  if (!writes[0].meta.changes) return 'DUPLICATE';
  return head.expires <= now ? 'EXPIRED' : 'RECORDED';
}
export async function verifyRead(db, source, e, now, epoch) {
  const d = assess(e, source, now);
  const hash = await digest(e);
  const row = await q(
    db,
    `INSERT INTO r2_checks
 SELECT source,campaign,phase,rev,digest,epoch,?,MIN(expires,?),?,? FROM r2_current,v3_control
 WHERE source=? AND campaign=? AND phase=? AND rev=? AND digest=? AND frozen IS NULL
 AND epoch=? AND mode='OBSERVE' AND policy=?
 ON CONFLICT(source,campaign,phase,rev,epoch) DO UPDATE SET
 checked=excluded.checked,expires=excluded.expires,status=excluded.status,reasons=excluded.reasons
 WHERE r2_checks.checked<excluded.checked AND r2_checks.digest=excluded.digest`,
    now,
    now + 15 * MIN,
    d.status,
    JSON.stringify(d.reasons),
    source,
    e.campaign,
    e.phase,
    e.revision,
    hash,
    epoch,
    VERSION,
  ).run();
  return !!row.meta.changes;
}
export function report(db, now) {
  return all(
    db,
    `SELECT i.source,i.campaign,i.phase,i.kind,i.rev,i.seen,coalesce(k.reasons,i.flags) AS flags,
 CASE WHEN i.frozen IS NOT NULL THEN 'FROZEN'
 WHEN i.expires<=? THEN 'EXPIRED' WHEN c.mode='STOP' THEN 'STOP'
 WHEN k.expires>? THEN k.status ELSE 'UNCONFIRMED' END AS status
 FROM r2_current i CROSS JOIN v3_control c LEFT JOIN r2_checks k
 ON k.source=i.source AND k.campaign=i.campaign AND k.phase=i.phase AND k.rev=i.rev
 AND k.digest=i.digest AND k.epoch=c.epoch ORDER BY i.seen DESC LIMIT 30`,
    now,
    now,
  );
}
export async function claim(db, source, now, epoch, lane) {
  const hour = Math.floor(now / HOUR);
  const row = await q(
    db,
    `INSERT OR IGNORE INTO r2_slots(hour,lane,source,epoch,started)
 SELECT ?,?,s.id,c.epoch,? FROM v3_control c,v3_sources s WHERE s.id=? AND s.enabled=1
 AND s.health!='QUARANTINE' AND s.next_due<=? AND c.epoch=? AND c.mode='OBSERVE' AND c.policy=?
 AND NOT EXISTS(SELECT 1 FROM r2_slots WHERE source=s.id AND result='START')
 AND NOT EXISTS(SELECT 1 FROM r2_slots WHERE source=s.id AND started>?)`,
    hour,
    lane,
    now,
    source,
    now,
    epoch,
    VERSION,
    now - 10 * MIN,
  ).run();
  return row.meta.changes > 0;
}
