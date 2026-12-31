import { control, q, first, all, claim, ingest, verifyRead } from './ledger.mjs';
import { validEvent, identifier } from './assessment.mjs';
import { MIN, HOUR, VERSION } from './policy.mjs';
import { learn, recover, propose } from './agents.mjs';

// Only operator configuration can add a read endpoint. Input URLs are never followed.
export function catalog(env) {
  const out = new Map();
  if (env.INK_DROPS === 'enabled') {
    for (const type of ['upcoming', 'featured'])
      out.set(type, {
        kind: 'drops',
        url: 'https://api.opensea.io/api/v2/drops?type=' + type + '&chains=ink&limit=10',
      });
  }
  if (env.PARTNER_FEED) {
    const u = new URL(env.PARTNER_FEED);
    if (
      !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,24}\/[a-zA-Z0-9_./-]*$/.test(env.PARTNER_FEED) ||
      u.href !== env.PARTNER_FEED
    )
      throw Error('Invalid pinned feed');
    out.set('partner', { kind: 'partner', url: u.href });
  }
  return out;
}
export async function sync(db, registry) {
  if (registry.size)
    await db.batch(
      [...registry].map(([id, r]) =>
        q(
          db,
          'INSERT OR IGNORE INTO v3_sources(id,kind,root_id,enabled,next_due) VALUES(?,?,?,1,0)',
          id,
          r.kind,
          id,
        ),
      ),
    );
}
// A body size check after json() is too late on a small Worker.
export async function limited(body, limit) {
  if (!body) throw Error('empty');
  const reader = body.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '',
    size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw Error('too large');
    }
    text += decoder.decode(value, { stream: true });
  }
}
export function retryTime(header, now) {
  if (header === null) return 0;
  const t = /^\d+$/.test(header) ? now + 1000 * Number(header) : Date.parse(header);
  return Number.isSafeInteger(t) && t >= 0 ? t : -1;
}
async function readFeed(cfg, env, now, transport) {
  const headers = { accept: 'application/json' };
  if (cfg.kind === 'drops' && env.OPENSEA_KEY) headers['x-api-key'] = env.OPENSEA_KEY;
  let res;
  try {
    res = await transport(cfg.url, {
      method: 'GET',
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return { signal: 'timeout' };
  }
  if (!res.ok)
    return {
      signal: res.status >= 500 ? '5xx' : String(res.status),
      retryAfter: retryTime(res.headers.get('retry-after'), now),
    };
  try {
    const data = JSON.parse(await limited(res.body, 65536));
    if (cfg.kind === 'drops') {
      if (!Array.isArray(data.drops) || data.drops.length > 10) throw Error();
      const leads = data.drops.filter(
        (d) =>
          d?.chain === 'ink' &&
          identifier(d.collection_slug) &&
          !/unx|undernet[ _-]?exiles/i.test(d.collection_slug + ' ' + d.collection_name),
      );
      return { signal: leads.length ? 'OK' : 'EMPTY', leads };
    }
    if (!Array.isArray(data.events) || data.events.length > 5 || !data.events.every(validEvent))
      throw Error();
    return { signal: data.events.length ? 'OK' : 'EMPTY', events: data.events };
  } catch {
    return { signal: 'PARSER' };
  }
}
export function choose(sources, history, now, lane) {
  const ranked = sources.map((s) => ({ ...s, weight: learn(history, s.id, now).weight }));
  const due = (s) => (lane === 'flex' && s.deadline > now ? s.deadline : Infinity);
  return ranked.sort(
    (a, b) =>
      due(a) - due(b) ||
      (lane === 'flex' ? b.weight - a.weight : 0) ||
      (a.last_seen ?? 0) - (b.last_seen ?? 0) ||
      a.id.localeCompare(b.id),
  )[0];
}
export async function tick(env, now, transport = fetch, rush = false) {
  const db = env.DB,
    ctl = await control(db);
  if (ctl.mode !== 'OBSERVE' || ctl.policy !== VERSION || env.READ_BUDGET !== '48') return 'PAUSED';
  const registry = catalog(env);
  if (!registry.size) return 'NO_SOURCE';
  await sync(db, registry);
  // An abandoned read is charged, never replayed in the same slot.
  await db.batch([
    q(db, "UPDATE r2_slots SET result='INTERRUPTED' WHERE result='START' AND started<?", now - 20 * MIN),
    q(db, 'DELETE FROM r2_nonce WHERE at<?', now - 10 * MIN),
  ]);
  const minute = Math.floor(now / MIN) % 60;
  const lane = rush || minute >= 30 ? 'flex' : 'base';
  if (await first(db, 'SELECT 1 FROM r2_slots WHERE hour=? AND lane=?', Math.floor(now / HOUR), lane))
    return 'SPENT';
  const pool = (
    await all(
      db,
      `SELECT s.*, (SELECT MIN(i.expires) FROM r2_current i
 WHERE i.source=s.id AND i.frozen IS NULL AND i.expires>? AND i.kind IN ('OPEN','UPDATE')
 AND NOT EXISTS (SELECT 1 FROM r2_checks k WHERE k.source=i.source AND k.campaign=i.campaign
 AND k.phase=i.phase AND k.rev=i.rev AND k.epoch=? AND k.expires>?)) deadline
 FROM v3_sources s WHERE s.enabled=1 AND s.health!='QUARANTINE' AND s.next_due<=?
 AND s.kind IN ('drops','partner') ORDER BY next_due LIMIT 8`,
      now,
      ctl.epoch,
      now,
      now,
    )
  ).filter((s) => registry.has(s.id) && (!rush || s.deadline));
  if (!pool.length) return 'WAIT';
  const history = await all(
    db,
    `SELECT f.source,f.campaign,f.actor,f.label,f.observed AS time FROM v3_feedback f WHERE NOT EXISTS (SELECT 1 FROM r2_hold h WHERE h.source=f.source AND h.source||'/'||h.campaign||'/'||h.phase=f.campaign) ORDER BY f.observed DESC LIMIT 40`,
  );
  const picked = choose(pool, history, now, lane),
    id = picked.id;
  if (!(await claim(db, id, now, ctl.epoch, lane))) return 'DENIED';
  const current = await control(db);
  if (current.mode !== 'OBSERVE' || current.epoch !== ctl.epoch) return 'STALE';
  const response = await readFeed(registry.get(id), env, now, transport);
  const end = await control(db);
  if (end.mode !== 'OBSERVE' || end.epoch !== ctl.epoch) return 'STALE';
  for (const event of response.events ?? []) {
    await ingest(db, id, event, now, ctl.epoch);
    await verifyRead(db, id, event, now, ctl.epoch);
  }
  const state = recover(
    {
      operation: 'READ',
      signal: response.signal,
      failures: picked.fail_streak,
      retryAfter: response.retryAfter,
    },
    now,
  );
  const ops = (response.leads ?? []).map((d) =>
    q(
      db,
      `INSERT INTO r2_leads
 SELECT ?,?,?,'LEAD_ONLY' FROM v3_control WHERE epoch=? AND mode='OBSERVE'
 ON CONFLICT(source,slug) DO UPDATE SET observed=excluded.observed`,
      id,
      d.collection_slug,
      now,
      ctl.epoch,
    ),
  );
  ops.push(
    q(
      db,
      `UPDATE v3_sources SET health=?,fail_streak=?,last_seen=?,next_due=?,enabled=?
 WHERE id=? AND EXISTS(SELECT 1 FROM v3_control WHERE mode='OBSERVE' AND epoch=?)`,
      state.state,
      state.failures ?? 3,
      now,
      state.due ?? now,
      state.alert ? 0 : 1,
      id,
      ctl.epoch,
    ),
    q(
      db,
      'UPDATE r2_slots SET result=? WHERE hour=? AND lane=?',
      response.signal,
      Math.floor(now / HOUR),
      lane,
    ),
  );
  const errors =
    response.signal === 'PARSER'
      ? await first(
          db,
          "SELECT count(*) n FROM r2_slots WHERE result='PARSER' AND started>=?",
          now - 24 * HOUR,
        )
      : null;
  const metrics = {
    parserErrors: errors ? errors.n + 1 : 0,
    nearLimit:
      minute >= 50 &&
      (
        await first(
          db,
          "SELECT used FROM v3_budget WHERE day_utc=? AND kind='read'",
          Math.floor(now / (24 * HOUR)),
        )
      )?.used >= 44,
  };
  for (const p of propose(metrics))
    ops.push(
      q(
        db,
        'INSERT OR IGNORE INTO v3_proposals VALUES(?,?,?,?,?,?)',
        id + '-' + now + '-' + p.area,
        p.area,
        p.action,
        p.state,
        p.test,
        now,
      ),
    );
  await db.batch(ops);
  return state.state;
}
