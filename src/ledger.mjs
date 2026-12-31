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
  if (!identifier(source) || !validEvent(e) || !Number.isSafeInteger(now) || now <= 0)
    return 'INVALID';
  const { campaign, phase, revision, kind, end, chain } = e;
  const keys = [source, campaign, phase];
  const d = assess(e, source, now);
  const hash = await digest(e);
  // No JS read/modify/write. Even a revision below the head can veto this phase.
  const writes = await db.batch([
    q(
      db,
      `INSERT OR IGNORE INTO r2_inbox
 SELECT ?,?,?,?,?,?,?,?,?,?,? FROM v3_control WHERE epoch=? AND mode='OBSERVE' AND policy=?
 AND NOT EXISTS (SELECT 1 FROM r2_inbox WHERE source=? AND campaign=? AND phase=? AND rev>=?)`,
      ...keys,
      revision,
      hash,
      kind,
      now,
      end,
      d.status,
      JSON.stringify(d.reasons),
      JSON.stringify(d.recipe),
      epoch,
      VERSION,
      ...keys,
      revision,
    ),
    // The inbox already witnesses ordinary accepted revisions. Keep only
    // vetoes and omitted variants here, including first sightings below head.
    q(
      db,
      `INSERT INTO r3_evidence(source,campaign,phase,rev,digest,kind,blocked,seen)
 SELECT ?,?,?,?,?,?,?,? FROM v3_control WHERE epoch=? AND mode='OBSERVE' AND policy=?
 AND (? OR NOT EXISTS (SELECT 1 FROM r2_inbox
 WHERE source=? AND campaign=? AND phase=? AND rev=? AND digest=?))
 ON CONFLICT(source,campaign,phase,rev,digest) DO NOTHING`,
      ...keys,
      revision,
      hash,
      kind,
      Number(d.status === 'BLOCK'),
      now,
      epoch,
      VERSION,
      Number(kind === 'CANCEL' || kind === 'CLOSED' || d.status === 'BLOCK'),
      ...keys,
      revision,
      hash,
    ),
    q(
      db,
      `INSERT OR IGNORE INTO v3_campaigns SELECT ?,?,57073,?,?,NULL,'REVIEW',? FROM r2_current
 WHERE source=? AND campaign=? AND phase=? AND rev=? AND digest=? AND ?=57073
 AND EXISTS(SELECT 1 FROM v3_control WHERE epoch=? AND mode='OBSERVE' AND policy=?)`,
      keys.join('/'),
      source,
      source + '/' + campaign,
      phase,
      now,
      ...keys,
      revision,
      hash,
      chain,
      epoch,
      VERSION,
    ),
  ]);
  const head = await first(
    db,
    'SELECT * FROM r2_current WHERE source=? AND campaign=? AND phase=?',
    ...keys,
  );
  if (!head) return 'INACTIVE';
  if (head.frozen) return 'FROZEN';
  if (head.rev > revision) return 'OLD';
  if (!writes[0].meta.changes) return 'DUPLICATE';
  return head.expires <= now ? 'EXPIRED' : 'RECORDED';
}
export async function verifyRead(db, source, e, now, epoch) {
  if (!identifier(source) || !validEvent(e) || !Number.isSafeInteger(now) || now <= 0)
    return false;
  const { campaign, phase, revision } = e;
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
    campaign,
    phase,
    revision,
    hash,
    epoch,
    VERSION,
  ).run();
  return !!row.meta.changes;
}
export function report(db, now) {
  return all(
    db,
    `SELECT i.source,i.campaign,i.phase,i.kind,i.rev,i.seen,
 CASE WHEN i.frozen IS NULL THEN coalesce(k.reasons,i.flags)
 ELSE (SELECT json_group_array(reason) FROM (
   SELECT reason FROM r3_reasons r WHERE r.source=i.source AND r.campaign=i.campaign AND r.phase=i.phase
   UNION SELECT i.frozen AS reason ORDER BY reason
 )) END AS flags,
 CASE WHEN i.frozen IS NOT NULL THEN 'FROZEN'
 WHEN i.expires<=? THEN 'EXPIRED' WHEN c.mode='STOP' THEN 'STOP'
 WHEN k.expires>? THEN k.status ELSE 'UNCONFIRMED' END AS status
 FROM r2_current i CROSS JOIN v3_control c LEFT JOIN r2_checks k
 ON k.source=i.source AND k.campaign=i.campaign AND k.phase=i.phase AND k.rev=i.rev
 AND i.frozen IS NULL AND k.digest=i.digest AND k.epoch=c.epoch ORDER BY i.seen DESC LIMIT 30`,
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
