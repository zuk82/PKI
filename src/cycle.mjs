// A single synthetic read, no network. The production adapter must supply
// trusted config, a stripped page and a unique tick. Counts are UTC.
import { limits, route, VERSION } from './policy.mjs';
import { plan, recover, propose } from './agents.mjs';
export async function reserve(db, kind, n, now, epoch) {
  if (
    !['read', 'model', 'browser', 'seconds'].includes(kind) ||
    !Number.isInteger(n) ||
    n <= 0 ||
    n > limits[kind] ||
    !Number.isSafeInteger(now) ||
    now <= 0
  )
    return false;
  const result = await db
    .prepare(
      `INSERT INTO v3_budget
    SELECT ?,?,? FROM v3_control WHERE singleton=1 AND mode!='STOP' AND epoch=? AND policy=?
    ON CONFLICT(day_utc,kind) DO UPDATE SET used=used+excluded.used WHERE used+excluded.used<=?`,
    )
    .bind(Math.floor(now / 86400000), kind, n, epoch, VERSION, limits[kind])
    .run();
  return result.meta.changes > 0;
}
export async function dryCycle(db, { now, tick, sources, history, fixtures, metrics }) {
  const ref = 'tick_' + tick;
  const c = await db.prepare('SELECT * FROM v3_control WHERE singleton=1').first();
  const used = await db
    .prepare("SELECT used FROM v3_budget WHERE kind='read' AND day_utc=?")
    .bind(Math.floor(now / 86400000))
    .first();
  const choice = plan({
    sources,
    history,
    now,
    tick,
    budget: { read: used?.used ?? 0 },
    paused: c.mode === 'STOP',
  });
  const log = { tick, choice, policy: VERSION, proposals: propose(metrics), status: choice.task };
  const claim = await db
    .prepare("INSERT OR IGNORE INTO v3_cycles VALUES(?,?,NULL,'START','{}','[]',?)")
    .bind(ref, now, VERSION)
    .run();
  if (!claim.meta.changes) return { tick, status: 'DUPLICATE' };
  if (choice.task === 'READ') {
    if (!(await reserve(db, 'read', 1, now, c.epoch))) log.status = 'DENIED';
    else {
      const f = fixtures[choice.id];
      const valid = f?.signal === 'OK' && f.page?.source === choice.id;
      const signal = valid ? 'OK' : !f || f.signal === 'OK' ? 'PARSER' : f.signal;
      log.recovery = recover(
        {
          operation: 'READ',
          signal,
          retryAfter: f?.retryAfter ?? 0,
          failures: sources.find((x) => x.id === choice.id).failures,
        },
        now,
      );
      if (valid) log.decision = route(f.page, now, c.mode);
      log.status = log.decision?.status ?? log.recovery.state;
    }
  }
  const summary = {
    reads: log.recovery ? 1 : 0,
    classified: log.decision ? 1 : 0,
    proposals: log.proposals.length,
    posts: 0,
  };
  const writes = [
    db
      .prepare('UPDATE v3_cycles SET finished=?,status=?,counts_json=?,errors_json=? WHERE id=?')
      .bind(
        now,
        log.status,
        JSON.stringify(summary),
        JSON.stringify(log.recovery?.alert ? ['SOURCE'] : []),
        ref,
      ),
  ];
  if (log.recovery) {
    const r = log.recovery;
    writes.push(
      db
        .prepare(
          `INSERT INTO v3_sources(id,kind,root_id,health,fail_streak,enabled,last_seen,next_due)
      VALUES(?, 'fixture',?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      health=excluded.health,fail_streak=excluded.fail_streak,last_seen=excluded.last_seen,
      next_due=excluded.next_due,enabled=excluded.enabled WHERE kind='fixture'`,
        )
        .bind(choice.id, choice.id, r.state, r.failures ?? 3, r.alert ? 0 : 1, now, r.due ?? now),
    );
  }
  for (const [i, p] of log.proposals.entries())
    writes.push(
      db
        .prepare('INSERT INTO v3_proposals VALUES(?,?,?,?,?,?)')
        .bind(ref + '_' + i, p.area, p.action, p.state, p.test, now),
    );
  writes.push(
    db
      .prepare('INSERT INTO v3_events VALUES(NULL,?,?,?,?,?)')
      .bind(now, 'cycle', log.status, ref, c.epoch),
  );
  await db.batch(writes);
  return log;
}
