import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {lab,first,DAY,HOUR,START,balance,failure} from './fixture.mjs';

const store=lab(9), cases=store.fixtures;
before(store.boot);
after(store.close);
const kinds=['PRIOR','POST','ACK'];
const guard=h=>h.row('SELECT kind,day,started_ms FROM operation');
const saved=h=>h.row('SELECT state,prior,award,latest FROM daily ORDER BY day LIMIT 1');
const pilot=h=>h.row('SELECT enabled,resume_ms FROM pilot');
const methods=h=>h.http.map(x=>x.method);
const pause=q=>/^UPDATE pilot SET resume_ms/i.test(q);
const marker=kind=>(q,args)=>kind==='POST'
  ? /^UPDATE operation SET kind='POST'/i.test(q)
  : /^INSERT OR IGNORE INTO operation/i.test(q) && args.includes(kind);
const saveAck=(q,args)=>/^UPDATE daily SET state=\?,award=/i.test(q) && args.includes('ACK');
const saveBalance=q=>/^UPDATE daily SET latest=/i.test(q);
const together=h=>Promise.all([h.tick(),h.tick(),h.tick()]);

// Each cell has a different persistent D1. Restart the entire emulator between
// the injected write and the next set of competing invocations.
for(const phase of ['ok','before','rollback','after']){
  test('P1.2 401/403/429 x PRIOR/POST/ACK, pause '+phase,async()=>{
    const matrix=cases.map((h,i)=>({h,kind:kinds[i%3],status:[401,403,429][Math.floor(i/3)]}));
    const durable=phase==='ok' || phase==='after';
    for(const {h,kind,status} of matrix){
      await h.reset();
      if(phase!=='ok') h.inject(pause,phase);
      const seen=[];
      let overlap;
      const result=await h.tick(async method=>{
        const active=await guard(h);
        seen.push(active?.kind);
        if(active?.kind!==kind) return h.normal(method);
        overlap=await together(h);
        return failure(status,'86400');
      });
      assert.equal(result,phase==='ok'?'DEFERRED':'HELD');
      assert.equal(h.hits,phase==='ok'?0:1);
      assert.equal(h.rolledBack,phase==='rollback');
      assert.deepEqual(seen,kinds.slice(0,kinds.indexOf(kind)+1));
      assert.deepEqual(methods(h),['GET','POST','GET'].slice(0,seen.length));
      assert.deepEqual(overlap,['HELD','HELD','HELD']);
    }
    await store.boot();
    for(const {h,kind,status} of matrix){
      const before=methods(h);
      const resume=status===429?first+DAY:Number.MAX_SAFE_INTEGER;
      assert.equal((await pilot(h)).resume_ms,durable?resume:0);
      assert.equal((await guard(h))?.kind,durable?undefined:kind);
      for(const offset of [80*60000,DAY-1]){
        h.ms=first+offset;
        assert.deepEqual(await together(h),Array(3).fill(durable?'PAUSED':'HELD'));
      }
      assert.deepEqual(methods(h),before);
      if(!durable || status!==429){
        h.ms=first+6*DAY;
        assert.deepEqual(await together(h),Array(3).fill(durable?'PAUSED':'HELD'));
        assert.deepEqual(methods(h),before);
      } else {
        h.ms=resume;
        assert.equal(await h.tick(),kind==='POST'?'REVIEW':'MATCH');
        const extra=kind==='PRIOR'?['GET','POST','GET']:kind==='ACK'?['GET']:[];
        assert.deepEqual(methods(h),[...before,...extra]);
      }
    }
    console.log('EVIDENCE BLOCK',phase,'cells=9 newGET=0 newPOST=0 during ban');
  });
}

test('P1.2 marker write failure or lost receipt never sends the guarded HTTP request',async()=>{
  const matrix=cases.map((h,i)=>({h,kind:kinds[i%3],phase:['before','after','zero'][Math.floor(i/3)]}));
  for(const {h,kind,phase} of matrix){
    await h.reset();
    h.inject(marker(kind),phase);
    assert.match(await h.tick(),/^(HELD|BUSY)$/);
    assert.equal(h.hits,1);
    assert.deepEqual(methods(h),['GET','POST'].slice(0,kinds.indexOf(kind)));
  }
  await store.boot();
  for(const {h,kind,phase} of matrix){
    const before=methods(h);
    h.ms+=2*DAY;
    if(phase==='before' && kind!=='POST'){
      // No marker committed and no corresponding HTTP was sent. A known ACK
      // can only resume by GET. A missing PRIOR has no claim to replay.
      assert.equal(await guard(h),null);
      assert.equal(await h.tick(),'MATCH');
      assert.deepEqual(methods(h).slice(before.length),kind==='ACK'?['GET']:['GET','POST','GET']);
    } else {
      assert.equal((await guard(h)).kind,phase==='before'?'PRIOR':kind);
      assert.deepEqual(await together(h),['HELD','HELD','HELD']);
      assert.deepEqual(methods(h),before);
    }
  }
});

test('ACK save and balance save, pre-commit, rollback, lost receipt and zero meta.changes',async()=>{
  const matrix=cases.slice(0,8).map((h,i)=>({h,ack:i%2===0,
    phase:['before','rollback','after','zero'][Math.floor(i/2)]}));
  for(const {h,ack,phase} of matrix){
    await h.reset();
    h.inject(ack?saveAck:saveBalance,phase);
    assert.equal(await h.tick(),'HELD');
    assert.equal(h.hits,1);
    assert.equal(h.rolledBack,phase==='rollback');
    assert.deepEqual(methods(h),ack?['GET','POST']:['GET','POST','GET']);
  }
  await store.boot();
  for(const {h,ack,phase} of matrix){
    const before=methods(h);
    if(phase==='before' || phase==='rollback'){
      assert.equal((await guard(h)).kind,ack?'POST':'ACK');
      assert.equal((await saved(h)).state,ack?'PENDING':'ACK');
      h.ms+=6*DAY;
      assert.deepEqual(await together(h),['HELD','HELD','HELD']);
      assert.deepEqual(methods(h),before);
      assert.equal((await h.report()).matchedPoints,0);
    }else{
      assert.equal(await guard(h),null);
      assert.equal((await saved(h)).state,ack?'ACK':'MATCH');
      assert.equal(await h.tick(),ack?'MATCH':'DONE');
      assert.deepEqual(methods(h),['GET','POST','GET']);
      assert.equal((await h.report()).matchedPoints,2);
    }
  }
});

test('P1.1 pre-existing competing observation 12→13, 13→12, 12→12, 13→13',async()=>{
  const matrix=cases.slice(0,4).map((h,i)=>({h,a:[12,13,12,13][i],b:[13,12,12,13][i]}));
  for(const {h,a,b} of matrix){
    await h.reset();
    // Simulate an already committed observation (e.g. a legacy writer).
    // Only this test writes around the owner lock.
    let changes;
    const result=await h.tick(async method=>{
      if(h.points!==12) return h.normal(method);
      const committed=await h.raw.prepare("UPDATE daily SET state=?,latest=? WHERE state='ACK'")
        .bind(a===12?'MATCH':'REVIEW',a).run();
      changes=committed.meta.changes;
      return balance(b);
    });
    assert.equal(changes,1);
    assert.equal(result,a===12&&b===12?'MATCH':'REVIEW');
  }
  await store.boot();
  for(const {h,a,b} of matrix){
    const match=a===12 && b===12;
    assert.equal((await saved(h)).state,match?'MATCH':'REVIEW');
    const report=await h.report();
    assert.equal(report.matchedPoints,match?2:0);
    assert.equal(report.days[0].countedPoints,report.matchedPoints);
    assert.equal(await guard(h),null);
    const n=h.http.length;
    if(!match){
      h.ms+=DAY;
      assert.deepEqual(await together(h),['REVIEW','REVIEW','REVIEW']);
      assert.equal(h.http.length,n);
    }
    console.log('EVIDENCE ACK',a,b,(await saved(h)).state,'points='+(match?2:0),'newPOST=0');
  }
});

test('a stale trigger cannot acquire after another trigger saves a pause or resolves ACK',async()=>{
  for(const [i,kind] of ['PRIOR','ACK'].entries()){
    const h=cases[i];
    await h.reset();
    if(kind==='ACK'){
      assert.equal(await h.tick(m=>h.points===12?failure(503):h.normal(m)),'DEFERRED');
      h.ms+=80*60000;
    }
    const n=h.http.length;
    let winner;
    h.inject(marker(kind),async()=>{
      winner=await h.tick(()=>kind==='PRIOR'?failure(401):balance(13));
    });
    assert.equal(await h.tick(),'BUSY');
    assert.equal(winner,kind==='PRIOR'?'DEFERRED':'REVIEW');
    assert.deepEqual(methods(h).slice(n),['GET']);
    assert.equal(await guard(h),null);
    assert.equal((await h.report()).matchedPoints,0);
  }
});

test('Retry-After HTTP-date, invalid and out-of-range inputs',async()=>{
  const [h]=cases;
  for(const value of ['Sunday, 06-Nov-94 08:49:37 GMT','Sun Nov  6 08:49:37 1994']){
    await h.reset();
    assert.equal(await h.tick(()=>failure(429,value)),'DEFERRED');
    assert.equal((await pilot(h)).resume_ms,first+HOUR);
  }
  for(const value of ['', '-1','1.5','1e5','Tue, 31 Feb 2026 00:00:00 GMT','9'.repeat(400)]){
    await h.reset();
    assert.equal(await h.tick(()=>failure(503,value)),'DEFERRED');
    assert.equal((await pilot(h)).resume_ms,Number.MAX_SAFE_INTEGER);
    h.ms+=DAY;
    assert.equal(await h.tick(),'PAUSED');
    assert.deepEqual(methods(h),['GET']);
  }
});

test('lost POST, lost GET after ACK, duplicate triggers, STOP during I/O, stale owner',async()=>{
  const [lost,read,dupes,stop,stale,off]=cases;
  for(const h of [lost,read,dupes,stop,stale,off]) await h.reset();
  assert.equal(await lost.tick(method=>{
    const res=lost.normal(method);
    if(method==='POST') throw Error('response lost');
    return res;
  }),'DEFERRED');
  assert.equal(await read.tick(method=>read.points===12?failure(503):read.normal(method)),'DEFERRED');
  await Promise.all(Array.from({length:12},()=>dupes.tick()));
  assert.deepEqual(methods(dupes),['GET','POST','GET']);
  assert.equal((await saved(dupes)).state,'MATCH');
  assert.equal(await stop.tick(async()=>{
    await stop.raw.prepare('UPDATE pilot SET enabled=0').run();
    return balance(10);
  }),'HELD');
  assert.equal(await stale.tick(async method=>{
    if(stale.points!==12) return stale.normal(method);
    await stale.raw.prepare("UPDATE operation SET owner='new-owner'").run();
    return balance(12);
  }),'HELD');
  assert.equal(await off.tick(off.normal,{MODE:'OFF'}),'OFF');
  assert.equal(await pilot(off),null);
  await off.raw.prepare("INSERT INTO pilot(id,first_day,credential,enabled) VALUES(1,'','',0)").run();
  await store.boot();
  for(const h of [lost,read,dupes,stop,stale,off]) h.ms+=80*60000;
  assert.equal(await lost.tick(),'REVIEW');
  lost.ms+=DAY;
  await together(lost);
  assert.deepEqual(methods(lost),['GET','POST']);
  assert.equal((await lost.report()).matchedPoints,0);
  assert.equal((await saved(read)).state,'ACK');
  assert.equal(await read.tick(),'MATCH');
  assert.deepEqual(methods(read),['GET','POST','GET','GET']);
  assert.equal(await dupes.tick(),'DONE');
  assert.equal(await stop.tick(),'PAUSED');
  assert.deepEqual(methods(stop),['GET']);
  assert.equal(await stale.tick(),'HELD');
  assert.equal((await guard(stale)).kind,'ACK');
  assert.equal((await saved(stale)).state,'ACK');
  assert.deepEqual(methods(stale),['GET','POST','GET']);
  assert.equal(await off.tick(),'PAUSED');
  assert.deepEqual(methods(off),[]);
});

test('UTC boundaries, skipped dates, report at start and end, legacy claim',async()=>{
  const [h,late,legacy]=cases;
  for(const f of [h,late,legacy])await f.reset();
  h.ms=START-1;
  assert.equal(await h.tick(),'OUTSIDE');
  h.ms=START+4*HOUR-1;
  assert.equal(await h.tick(),'WAIT');
  assert.deepEqual((await h.report()).days.map(x=>x.state),['TODAY',...Array(6).fill('FUTURE')]);
  h.ms++;
  assert.equal(await h.tick(),'MATCH');
  h.ms=START+2*DAY+6*HOUR;
  assert.equal(await h.tick(),'WAIT');
  h.ms=START+3*DAY+6*HOUR-1;
  assert.equal(await h.tick(),'MATCH');
  h.ms=START+7*DAY;
  assert.equal(await h.tick(),'OUTSIDE');
  const r=await h.report();
  assert.deepEqual(r.days.map(x=>x.state),['MATCH','NO_RECORD','NO_RECORD','MATCH',...Array(3).fill('NO_RECORD')]);
  assert.equal(r.matchedPoints,4);
  assert.deepEqual(h.http.filter(x=>x.method==='POST').map(x=>x.day),['2027-01-01','2027-01-04']);
  late.ms=START+6*HOUR-1;
  assert.equal(await late.tick(()=>{late.ms++;return balance(10)}),'HELD');
  assert.deepEqual(methods(late),['GET']);
  await legacy.raw.prepare("INSERT INTO daily VALUES('2027-01-01','PENDING',10,NULL,NULL,?)").bind(first).run();
  assert.equal(await legacy.tick(),'REVIEW');
  assert.deepEqual(methods(legacy),[]);
  assert.equal((await saved(legacy)).prior,10);
});
