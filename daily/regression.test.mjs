// This suite and fixture.mjs also run unchanged against the pinned baseline.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {lab,DAY,HOUR,START,first,balance,failure} from './fixture.mjs';

const store=lab(),[h]=store.fixtures;
before(store.boot);
after(store.close);
const config=JSON.parse(readFileSync('daily/wrangler.jsonc'));
const slots=config.triggers.crons.flatMap(expr=>{
  const [m,hs,...calendar]=expr.split(' ');
  assert.equal(calendar.join(' '),'* * *');
  return hs.split(',').map(hour=>Number(hour)*HOUR+Number(m)*60000);
}).sort((a,b)=>a-b);
const detail=(id,value)=>console.log('EVIDENCE',id,JSON.stringify(value));
const methods=()=>h.http.map(x=>x.method);
const state=()=>h.row('SELECT state FROM daily ORDER BY day LIMIT 1');

test('P1.1 ACK competing balances and identical results',async()=>{
  const cases=[];
  for(const [owner,other] of [[12,13],[13,12],[12,12],[13,13]]){
    await h.reset();
    assert.equal(await h.tick(method=>h.points===12?failure(503):h.normal(method)),'DEFERRED');
    assert.equal((await state()).state,'ACK');
    h.ms+=80*60000;
    const entered=Promise.withResolvers(),resume=Promise.withResolvers();
    const reads=h.http.length;
    h.writes=[];
    const task=h.tick(async()=>{entered.resolve();await resume.promise;return balance(owner)});
    await entered.promise;
    let follower;
    try{follower=await h.tick(()=>balance(other))}finally{resume.resolve()}
    const decision=await task;
    const gets=h.http.length-reads;
    const writes=h.writes.filter(q=>/^UPDATE daily /i.test(q)).length;
    await store.boot();
    const saved=(await state()).state;
    const points=(await h.report()).matchedPoints;
    const posts=methods().filter(x=>x==='POST').length;
    h.ms+=DAY;
    const next=await h.tick();
    const newPosts=methods().filter(x=>x==='POST').length-posts;
    cases.push({owner,other,gets,writes,decision,follower,saved,points,next,newPosts});
  }
  detail('P1.1',cases);
  for(const c of cases){
    assert.equal(c.gets,1);
    assert.equal(c.writes,1);
    assert.match(c.follower,/^(BUSY|HELD)$/);
    assert.equal(c.decision,c.owner===12?'MATCH':'REVIEW');
    assert.equal(c.saved,c.decision);
    assert.equal(c.points,c.owner===12?2:0);
    if(c.owner===13){assert.equal(c.next,'REVIEW');assert.equal(c.newPosts,0)}
  }
});

test('P1.2 pause write lost before commit, restart and parallel triggers',async()=>{
  const cases=[];
  for(const status of [401,403,429]){
    await h.reset();
    h.inject(q=>/^UPDATE pilot SET resume_ms/i.test(q),'before');
    const result=await h.tick(()=>failure(status,'86400')).catch(()=>'ERROR');
    assert.equal(h.hits,1);
    await store.boot();
    h.ms+=80*60000;
    const n=h.http.length;
    const again=await Promise.all([h.tick(),h.tick()]);
    cases.push({status,result,again,newIO:methods().slice(n)});
  }
  detail('P1.2',cases);
  for(const c of cases) assert.deepEqual(c.newIO,[]);
});

test('P2.1 invalid key cannot bind identity or send',async()=>{
  const cases=[];
  for(const key of ['','   ',' synthetic','synthetic ']){
    await h.reset();
    const result=await h.tick(h.normal,{DAILY_KEY:key});
    const bound=!!await h.row('SELECT id FROM pilot');
    const io=h.http.length;
    const valid=await h.tick();
    cases.push({result,bound,io,valid});
  }
  detail('P2.1',cases);
  for(const c of cases) assert.deepEqual(c,{result:'OFF',bound:false,io:0,valid:'MATCH'});
});

test('P2.2 CLI defaults offline, explicit public probe, OFF',async()=>{
  const home=mkdtempSync(tmpdir()+'/d04-cli-');
  try{
    writeFileSync(home+'/stub.mjs',`
      Date.now=()=>Date.parse('2027-01-01T04:10Z');
      globalThis.fetch=async(url,opt)=>{
        console.log('MOCK_'+opt.method);
        if(opt.headers.Authorization||!url.endsWith('/leaderboard')) process.exit(42);
        return Response.json({ok:true,data:[{balance:0}]});
      };`);
    function cli(args,MODE='OFF'){
      const r=spawnSync(process.execPath,['--import',home+'/stub.mjs','daily/local.mjs',...args],
        {encoding:'utf8',env:{HOME:home,MODE,DAILY_KEY:'synthetic',FIRST_DAY:'2027-01-01'}});
      assert.equal(r.status,0);
      assert.doesNotMatch(r.stdout,/synthetic/);
      return (r.stdout.match(/MOCK_/g)||[]).length;
    }
    const io=[cli([]),cli([],'CHECKIN'),cli(['once']),cli(['loop']),cli(['probe'],'PUBLIC')];
    detail('P2.2',{io});
    assert.deepEqual(io,[0,0,0,0,1]);
  }finally{rmSync(home,{recursive:true,force:true})}
});

test('P2.3 valid Retry-After floor and longer delays, malformed values, auth',async()=>{
  const cases=[];
  for(const [status,header,expected] of [
    [429,'0',HOUR],[503,new Date(first-DAY).toUTCString(),HOUR],
    [503,new Date(first+2*HOUR).toUTCString(),2*HOUR],[429,'86400',DAY],
    [503,'broken',null],[429,'9007199254740992000',null],[401,'0',null],[403,'0',null]
  ]){
    await h.reset();
    assert.equal(await h.tick(()=>failure(status,header)),'DEFERRED');
    const {resume_ms}=await h.row('SELECT resume_ms FROM pilot');
    const pause=resume_ms===Number.MAX_SAFE_INTEGER?null:resume_ms-first;
    cases.push({status,pause,expected});
  }
  detail('P2.3',cases);
  for(const c of cases) assert.equal(c.pause,c.expected);
});

test('P2.4 second cron recovers slow 503 and simulated 8s timeout',async()=>{
  const cases=[];
  for(const latency of [1,8000]){
    await h.reset();
    h.ms=START+slots[0];
    const timeout=AbortSignal.timeout;
    let deadline;
    try{
      AbortSignal.timeout=ms=>{deadline=ms;return new AbortController().signal};
      assert.equal(await h.tick(()=>{
        h.ms+=latency;
        if(latency===8000) throw new DOMException('simulated','TimeoutError');
        return failure(503);
      }),'DEFERRED');
    }finally{AbortSignal.timeout=timeout}
    assert.equal(deadline,8000);
    h.ms=START+slots[1];
    const result=await h.tick();
    cases.push({latency,result,io:methods()});
  }
  detail('P2.4',{utcMinutes:slots.map(x=>x/60000),cases});
  assert.deepEqual(slots.map(x=>x/60000),[250,330,370,430]);
  for(const c of cases){
    assert.equal(c.result,'MATCH');
    assert.deepEqual(c.io,['GET','GET','POST','GET']);
  }
});

test('P2.5 seven UTC dates, actual rows, missed and future days, consistent MATCH only',async()=>{
  await h.reset();
  assert.equal(await h.tick(),'MATCH');
  h.ms+=3*DAY;
  await h.raw.batch([
    "INSERT INTO daily VALUES('2027-01-02','MATCH',10,2,13,0)",
    "INSERT INTO daily VALUES('2027-01-05','MATCH',10,3,13,0)",
    "INSERT INTO daily VALUES('2027-01-08','MATCH',10,2,12,0)"
  ].map(q=>h.raw.prepare(q)));
  const r=await h.report();
  detail('P2.5',{states:r.days.map(x=>x.state),points:r.matchedPoints});
  assert.equal(r.days.length,7);
  assert.deepEqual(r.days.map(x=>x.day),Array.from({length:7},(_,i)=>'2027-01-0'+(i+1)));
  assert.deepEqual(r.days.map(x=>x.state),['MATCH','MATCH','NO_RECORD','TODAY','MATCH','FUTURE','FUTURE']);
  for(const i of [2,3,5,6]){
    const {prior,award,latest}=r.days[i];
    assert.deepEqual([prior,award,latest],[null,null,null]);
  }
  assert.equal(r.matchedPoints,2);
  assert.equal(r.received,null);
  assert.equal(r.withdrawable,null);
});

test('normal cron budget over seven days, restart, OFF, day 8',async()=>{
  await h.reset();
  assert.equal(config.vars.MODE,'OFF');
  for(let d=0;d<7;d++){
    if(d===3) await store.boot();
    for(const [i,slot] of slots.entries()){
      h.ms=START+d*DAY+slot;
      assert.equal(await h.tick(),i?'DONE':'MATCH');
    }
  }
  const load=h.load;
  h.load={calls:0,statements:0,rows_read:0,rows_written:0};
  const r=await h.report();
  const posts=h.http.filter(x=>x.method==='POST');
  const stats={triggers:slots.length*7,gets:h.http.length-posts.length,posts:posts.length,
    dates:new Set(posts.map(x=>x.day)).size,matches:r.days.filter(x=>x.state==='MATCH').length,
    points:r.matchedPoints};
  detail('NORMAL',{stats,load,report:h.load});
  assert.deepEqual(stats,{triggers:28,gets:14,posts:7,dates:7,matches:7,points:14});
  assert.equal(r.received,null);assert.equal(r.withdrawable,null);
  h.ms=START+7*DAY;
  assert.equal(await h.tick(),'OUTSIDE');
  assert.equal(await h.tick(h.normal,{MODE:'OFF'}),'OFF');
  assert.equal(h.http.length,21);
});
