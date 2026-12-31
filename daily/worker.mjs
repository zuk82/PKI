// One dedicated D1 and one credential per pilot. No inbound control surface.
const base = 'https://digital-baseline.cn/api/v1/credits/';
const DAY = 86400000;
const valid = x => Number.isSafeInteger(x) && x >= 0;
const iso = ms => new Date(ms).toISOString().slice(0,10);

async function read(path, key, transport) {
  const post = path === 'checkin';
  const response = await transport(base + path, {
    method: post ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000),
    headers: key ? {Authorization:'Bearer '+key, 'Content-Type':'application/json'} : {},
    body: post ? '{}' : undefined
  });
  if (!response.ok) {
    const e = new Error('http');
    e.status = response.status;
    e.retry = response.headers.get('Retry-After');
    throw e;
  }
  const payload = await response.json();
  if (payload.ok !== true) throw new Error('unexpected response');
  return payload.data;
}

export async function publicProbe(transport = fetch) {
  const data = await read('leaderboard', null, transport);
  if (!Array.isArray(data) || !data.length || !data.every(x => valid(x.balance)))
    throw new Error('unexpected leaderboard');
  return {mode:'PUBLIC', entries:data.length, at:new Date().toISOString(), income:null};
}

export async function report(db) {
  const {results} = await db.prepare('SELECT day,state,prior,award,latest FROM daily ORDER BY day').all();
  return {days:results, matchedPoints:results.reduce((n,x)=>n+(x.state==='MATCH'?x.award:0),0),
    withdrawable:null, received:null};
}

async function fingerprint(key) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}

export async function run(env, clock=Date.now, transport=fetch) {
  if (env.MODE==='PUBLIC') return publicProbe(transport);
  const {DB:db, DAILY_KEY:key, FIRST_DAY:first} = env;
  if (env.MODE!=='CHECKIN' || !key || !/^\d{4}-\d\d-\d\d$/.test(first)) return 'OFF';
  const start = Date.parse(first);
  if (!Number.isFinite(start) || iso(start)!==first) return 'OFF';
  const now=clock(), day=iso(now);
  if (now<start || now>=start+7*DAY) return 'OUTSIDE';
  const sql=(s,...args)=>db.prepare(s).bind(...args);
  const hash=await fingerprint(key);
  await sql('INSERT OR IGNORE INTO pilot(id,first_day,credential) VALUES(1,?,?)',first,hash).run();
  async function allowed() {
    const p=await db.prepare('SELECT * FROM pilot WHERE id=1').first();
    return p?.enabled===1 && p.credential===hash && p.first_day===first &&
      p.resume_ms<=clock() && iso(clock())===day;
  }
  if (!await allowed()) return 'PAUSED';
  const balance=async()=>{
    const b=(await read('me',key,transport))?.balance;
    if (!valid(b)) throw new Error('balance');
    return b;
  };
  try {
    let row=await db.prepare("SELECT * FROM daily WHERE state IN ('PENDING','ACK','REVIEW') ORDER BY day LIMIT 1").first();
    if (row?.state==='REVIEW') return 'REVIEW';
    if (row?.state==='PENDING') {
      // Never infer check-in from unrelated changes in account balance.
      if (clock()-row.claimed_ms<60000) return 'BUSY';
      const current=await balance();
      await sql("UPDATE daily SET state='REVIEW',latest=? WHERE day=? AND state='PENDING'",current,row.day).run();
      return 'REVIEW';
    }
    if (!row) {
      if (await sql('SELECT day FROM daily WHERE day=?',day).first()) return 'DONE';
      const inWindow=()=>clock()%DAY>=4*3600000 && clock()%DAY<6*3600000 && iso(clock())===day;
      if (!inWindow()) return 'WAIT';
      const prior=await balance();
      const claim=await sql(`INSERT OR IGNORE INTO daily(day,state,prior,claimed_ms)
        SELECT ?,'PENDING',?,? WHERE NOT EXISTS
        (SELECT 1 FROM daily WHERE state IN ('PENDING','ACK','REVIEW'))`,day,prior,clock()).run();
      if (claim.meta.changes!==1) return 'BUSY';
      if (!await allowed() || !inWindow()) return 'HELD';
      const data=await read('checkin',key,transport);
      const state=data?.awarded===true && data.credits===2 ? 'ACK' :
        data?.awarded===false && data.credits===0 ? 'NO_AWARD' : 'REVIEW';
      const saved=await sql("UPDATE daily SET state=?,award=? WHERE day=? AND state='PENDING'",
        state, state==='ACK'?2:state==='NO_AWARD'?0:null, day).run();
      if (!saved.meta.changes || state!=='ACK') return state==='NO_AWARD'?'NO_AWARD':'REVIEW';
      row={day,prior,award:2};
    }
    if (!await allowed()) return 'PAUSED';
    const current=await balance();
    const state=current-row.prior===row.award?'MATCH':'REVIEW';
    await sql("UPDATE daily SET latest=?,state=? WHERE day=? AND state='ACK'",current,state,row.day).run();
    return state;
  } catch(e) {
    const t=clock(), retry=e.retry?.trim();
    let until=t+3600000;
    if (retry) {
      const date=/^\d+$/.test(retry)?t+Number(retry)*1000:Date.parse(retry);
      until=Number.isSafeInteger(date) && date>t?Math.max(until,date):Number.MAX_SAFE_INTEGER;
    }
    if ([401,403].includes(e.status)) until=Number.MAX_SAFE_INTEGER;
    await sql('UPDATE pilot SET resume_ms=max(resume_ms,?) WHERE id=1',until).run();
    return 'DEFERRED';
  }
}

export default {
  async scheduled(event,env) {
    if (Math.abs(Date.now()-event.scheduledTime)>300000) return;
    console.log(JSON.stringify({daily:await run(env)}));
  },
  fetch(){return new Response(null,{status:404});}
};
