// One dedicated D1 and one credential per pilot. No inbound control surface.
const base = 'https://digital-baseline.cn/api/v1/credits/';
const HOUR = 3_600_000, DAY = 24*HOUR, HOLD = Number.MAX_SAFE_INTEGER;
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

export async function publicProbe(transport = fetch, clock = Date.now) {
  const data = await read('leaderboard', null, transport);
  if (!Array.isArray(data) || !data.length || !data.every(x => valid(x.balance)))
    throw new Error('unexpected leaderboard');
  return {mode:'PUBLIC', entries:data.length, at:new Date(clock()).toISOString(), income:null};
}

function startOf(first) {
  if(typeof first!=='string' || !/^\d{4}-\d\d-\d\d$/.test(first)) return NaN;
  const ms=Date.parse(first);
  return Number.isFinite(ms) && iso(ms)===first ? ms : NaN;
}
const consistent = row => row.award===2 && valid(row.prior) && valid(row.latest)
  && row.latest-row.prior===2;

export async function report(db, clock=Date.now, firstDay) {
  const pilot=await db.prepare('SELECT first_day FROM pilot WHERE id=1').first();
  const start=startOf(pilot?.first_day??firstDay);
  const today=iso(clock());
  const days=[];
  let matchedPoints=0;
  if(Number.isFinite(start)){
    const {results}=await db.prepare('SELECT day,state,prior,award,latest FROM daily').all();
    const actual=new Map(results.map(row=>[row.day,row]));
    for(let i=0;i<7;i++){
      const day=iso(start+i*DAY);
      const state=day<today?'NO_RECORD':day===today?'TODAY':'FUTURE';
      const row=actual.get(day)??{day,state,prior:null,award:null,latest:null};
      const countedPoints=day<=today && row.state==='MATCH' && consistent(row)?2:0;
      days.push({...row,countedPoints});
      matchedPoints+=countedPoints;
    }
  }
  return {days,matchedPoints,withdrawable:null,received:null};
}

async function fingerprint(key) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}

// Accept the three HTTP-date forms. Round-trip the fields to reject invalid
// dates (Date.parse normalizes e.g. 31 February) and arbitrary numeric syntax.
function httpDate(value,now) {
  const old=/^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (\d\d)-(\w{3})-(\d\d) (\d\d:\d\d:\d\d) GMT$/.exec(value);
  if(old){
    const [,weekday,day,month,yy,time]=old;
    const limit=new Date(now).getUTCFullYear()+50;
    const year=limit-((limit-Number(yy))%100);
    value=`${weekday.slice(0,3)}, ${day} ${month} ${year} ${time} GMT`;
  }
  const short=/^(\w{3}) (\w{3}) ( [1-9]|[12]\d|3[01]) (\d\d:\d\d:\d\d) (\d{4})$/.exec(value);
  if(short){
    const [,weekday,month,day,time,year]=short;
    value=`${weekday}, ${day.replace(' ','0')} ${month} ${year} ${time} GMT`;
  }
  const ms=Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toUTCString()===value?ms:NaN;
}

function resumeAt(error, now) {
  if(error.status===401 || error.status===403) return HOLD;
  const floor=now+HOUR;
  if(error.retry==null) return floor;
  const value=error.retry.trim();
  const until=/^\d+$/.test(value)?now+Number(value)*1000:httpDate(value,now);
  return Number.isSafeInteger(until)?Math.max(floor,until):HOLD;
}

const changed=result=>result?.meta?.changes===1;
const owned='EXISTS (SELECT 1 FROM operation WHERE id=1 AND owner=? AND kind=? AND day=?)';
const enabled='enabled=1 AND credential=? AND first_day=? AND resume_ms<=?';
const unresolved="state IN ('PENDING','ACK','REVIEW')";

export async function run(env, clock=Date.now, transport=fetch) {
  if(env.MODE==='PUBLIC') return publicProbe(transport,clock);
  const {DB:db, DAILY_KEY:key, FIRST_DAY:first}=env;
  const start=startOf(first);
  if(env.MODE!=='CHECKIN' || typeof key!=='string' || !key || key!==key.trim() ||
     !Number.isFinite(start)) return 'OFF';
  const now=clock(), day=iso(now);
  if(now<start || now>=start+7*DAY) return 'OUTSIDE';
  const hash=await fingerprint(key);
  const owner=crypto.randomUUID();
  const sql=(s,...args)=>args.length?db.prepare(s).bind(...args):db.prepare(s);
  const inWindow=t=>iso(t)===day && t%DAY>=4*HOUR && t%DAY<6*HOUR;

  // The singleton serializes all authenticated reads and writes, including across dates.
  // Recheck the state that led us here inside the same INSERT, fencing stale triggers.
  async function acquire(kind,target) {
    const ready=kind==='ACK'
      ? `EXISTS (SELECT 1 FROM daily WHERE day=? AND state='ACK')
         AND NOT EXISTS (SELECT 1 FROM daily WHERE state IN ('REVIEW','PENDING'))`
      : `NOT EXISTS (SELECT 1 FROM daily WHERE day=? OR ${unresolved})`;
    const t=clock();
    return changed(await sql(`INSERT OR IGNORE INTO operation(id,owner,kind,day,started_ms)
      SELECT 1,?,?,?,? FROM pilot WHERE id=1 AND ${enabled} AND ${ready}`,
      owner,kind,target,t,hash,first,t,target).run());
  }

  // Verify the committed owner and STOP again immediately before every request.
  async function request(kind,target) {
    const permit=await sql(`SELECT 1 FROM pilot WHERE id=1 AND ${enabled} AND ${owned}`,
      hash,first,clock(),owner,kind,target).first();
    const t=clock();
    if(!permit || iso(t)!==day || (kind!=='ACK' && !inWindow(t))) return {stop:'HELD'};
    try {
      const data=await read(kind==='POST'?'checkin':'me',key,transport);
      if(kind!=='POST' && !valid(data?.balance)) throw Error('balance');
      return {data};
    } catch(error) {
      // Only HTTP/response errors enter this path. Never replace a failed DB write
      // with a shorter delay. POST ambiguity is terminal until human review.
      const until=resumeAt(error,clock());
      const token=[owner,kind,target];
      const statements=[sql(`UPDATE pilot SET resume_ms=max(resume_ms,?) WHERE id=1 AND ${owned}`,
        until,...token)];
      if(kind==='POST') statements.push(sql(`UPDATE daily SET state='REVIEW'
        WHERE day=? AND state='PENDING' AND ${owned}`,target,...token));
      const safe=kind==='POST'?"AND EXISTS (SELECT 1 FROM daily WHERE day=operation.day AND state='REVIEW')":'';
      statements.push(sql(`DELETE FROM operation WHERE owner=? AND kind=? AND day=?
        AND EXISTS (SELECT 1 FROM pilot WHERE id=1 AND resume_ms>=?) ${safe}`,...token,until));
      const committed=await db.batch(statements);
      return {stop:committed.every(changed)?'DEFERRED':'HELD'};
    }
  }

  // Update and release in one transaction. A stale owner cannot write or clear
  // another request. A zero-change write never authorizes a success decision.
  async function finish(kind,target,write,safe,...args) {
    const [saved,released,rows]=await db.batch([
      write,
      sql(`DELETE FROM operation WHERE owner=? AND kind=? AND day=?
        AND EXISTS (SELECT 1 FROM daily WHERE day=operation.day AND (${safe}))`,
        owner,kind,target,...args),
      sql('SELECT state,prior,award,latest FROM daily WHERE day=?',target)
    ]);
    const stored=rows.results[0];
    if(!changed(released)) return null;
    if(!changed(saved)) return stored?.state==='REVIEW'?stored:null;
    return stored;
  }

  try {
    await sql('INSERT OR IGNORE INTO pilot(id,first_day,credential) VALUES(1,?,?)',first,hash).run();
    const pilot=await sql(`SELECT (SELECT kind FROM operation WHERE id=1) AS active
      FROM pilot WHERE id=1 AND ${enabled}`,hash,first,clock()).first();
    if(!pilot || iso(clock())!==day) return 'PAUSED';
    if(pilot.active) return 'HELD';
    let row=await sql(`SELECT * FROM daily WHERE ${unresolved}
      ORDER BY CASE state WHEN 'REVIEW' THEN 0 WHEN 'PENDING' THEN 1 ELSE 2 END,day LIMIT 1`).first();
    if(row?.state==='REVIEW') return 'REVIEW';
    if(row?.state==='PENDING'){
      // Legacy or interrupted claim. A balance change cannot prove a POST succeeded.
      const saved=await sql(`UPDATE daily SET state='REVIEW' WHERE day=? AND state='PENDING'
        AND NOT EXISTS (SELECT 1 FROM operation)`,row.day).run();
      return changed(saved)?'REVIEW':'HELD';
    }
    if(!row){
      if(await sql('SELECT day FROM daily WHERE day=?',day).first()) return 'DONE';
      if(!inWindow(clock())) return 'WAIT';
      if(!await acquire('PRIOR',day)) return 'BUSY';
      const before=await request('PRIOR',day);
      if(before.stop) return before.stop;
      const prior=before.data.balance;
      const claimed=clock();
      if(!inWindow(claimed)) return 'HELD';
      // Keep ownership continuously from the prior balance through the POST.
      const [claim,armed]=await db.batch([
        sql(`INSERT OR IGNORE INTO daily(day,state,prior,claimed_ms)
          SELECT ?,'PENDING',?,? WHERE ${owned}
          AND EXISTS (SELECT 1 FROM pilot WHERE id=1 AND ${enabled})
          AND NOT EXISTS (SELECT 1 FROM daily WHERE ${unresolved})`,
          day,prior,claimed,owner,'PRIOR',day,hash,first,claimed),
        sql(`UPDATE operation SET kind='POST',started_ms=?
          WHERE owner=? AND kind='PRIOR' AND day=?
          AND EXISTS (SELECT 1 FROM daily WHERE day=? AND state='PENDING' AND prior=? AND claimed_ms=?)`,
          claimed,owner,day,day,prior,claimed)
      ]);
      if(!changed(claim) || !changed(armed)) return 'HELD';
      const post=await request('POST',day);
      if(post.stop) return post.stop;
      const data=post.data;
      const state=data?.awarded===true && data.credits===2?'ACK':
        data?.awarded===false && data.credits===0?'NO_AWARD':'REVIEW';
      const award=state==='ACK'?2:state==='NO_AWARD'?0:null;
      const saved=await finish('POST',day,
        sql(`UPDATE daily SET state=?,award=? WHERE day=? AND state='PENDING' AND ${owned}`,
          state,award,day,owner,'POST',day),
        'state=? AND award IS ? AND prior=?',state,award,prior);
      if(saved?.state!==state || saved.award!==award || saved.prior!==prior) return 'HELD';
      if(state!=='ACK') return state;
      row={day,prior,award};
    }

    if(!await acquire('ACK',row.day)) return 'BUSY';
    const after=await request('ACK',row.day);
    if(after.stop) return after.stop;
    const latest=after.data.balance;
    const match=consistent({...row,latest});
    // Even if a second observation is already stored, disagreement only moves
    // towards REVIEW. Never overwrite a veto or return a speculative MATCH.
    const result=await finish('ACK',row.day,
      sql(`UPDATE daily SET latest=?,state=CASE
        WHEN ?=1 AND prior=? AND award=2 AND (latest IS NULL OR latest=?) THEN 'MATCH'
        ELSE 'REVIEW' END
        WHERE day=? AND state IN ('ACK','MATCH') AND ${owned}`,
        latest,match?1:0,row.prior,latest,row.day,owner,'ACK',row.day),
      "state='REVIEW' OR (state='MATCH' AND prior=? AND award=2 AND latest=?)",row.prior,latest);
    if(result?.state==='REVIEW') return 'REVIEW';
    return result?.state==='MATCH' && consistent(result) && result.latest===latest && match
      ?'MATCH':'HELD';
  } catch {
    // Includes unknown commit outcomes. Never unlock or send from this path.
    return 'HELD';
  }
}

export default {
  async scheduled(event,env) {
    if (Math.abs(Date.now()-event.scheduledTime)>300000) return;
    console.log(JSON.stringify({daily:await run(env)}));
  },
  fetch(){return new Response(null,{status:404});}
};
