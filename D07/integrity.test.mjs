import assert from 'node:assert/strict'
import test from 'node:test'
import {contractFixture,first,slot,fixture,schema} from './fixture.mjs'
import {DAY,SLOT,parse,validate} from './baseline.mjs'
import {report,currentReport,historicalReport,dispute} from './evidence.mjs'

import {ledger} from './core.mjs'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {setup} from './guarded-fixture.mjs'
const hour=3600000
async function week(x,lag=0){
  x.hook=(stage,op)=>{
    if(stage==='RESPONSE'&&op==='checkin')x.rows[0].time+=lag
  }
  for(let i=0;i<196;i++)await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)
  const s=await x.read()
  assert.equal(await x.tick(first+7*DAY),'OFF')
  return s.tasks.map(t=>t.result)
}
for(const literal of ['2','2.0000000000000001','2.1']){
  test('RF-A01 raw amount '+literal,async()=>{
    const {x}=await setup()
    x.reply=(q,reply)=>{
      if(q.phase!=='R'||q.op!=='history')return
      const r=reply({rows:x.rows,more:false,final:true})
      r.body=r.body.replace('"amount":2','"amount":'+literal)
      return r
    }
    await x.tick(slot)
    const s=await x.read(),ok=literal==='2'
    assert.equal(report(s,slot).verifiedPoints,ok?2:0)
    assert.equal(!!s.effect,!ok)
    assert.equal(x.count('checkin'),1)
  })
}
for(const lag of [0,hour])test('RF-A02 admission accounts for posting lag '+lag,async()=>{
  const x=contractFixture()
  x.plan.finalDelay=hour
  x.plan.calendar.recordingLag=lag
  const start=await x.start()
  if(start==='READY')assert.deepEqual(await week(x,lag),Array(7).fill('MATCH'))
  assert.equal(start,lag?'OFF':'READY')
})
test('RF-A03 Infinity cannot close remaining days',async()=>{
  const x=contractFixture()
  await x.start()
  await x.tick(slot)
  const old=await x.read()
  x.now=Infinity
  await x.engine.finalize()
  assert.deepEqual(await x.read(),old)
})
for(const [fault,reason] of [['absent','MISSING_FINAL'],['time','CHANGED'],['spent','BALANCE_CHANGE']]){
  test('RF-B01 recheck '+fault,async()=>{
    const e=await setup(),x=e.x
    await x.tick(slot)
    if(fault==='absent')x.rows=[]
    if(fault==='time')x.rows[0].time++
    if(fault==='spent')x.balance=0
    e.now=slot+DAY+SLOT
    await x.tick(e.now)
    e.restart()
    const r=await currentReport(x.store,e.now)
    assert.equal(r.health,'QUARANTINED')
    assert.equal(r.verifiedPoints,fault==='spent'?2:0)
    assert.equal(r.rows[0].recheck?.reason,reason)
    assert.equal(r.rows[0].historicalResult,'MATCH')
    assert.equal(x.count('checkin'),1)
  })
}
test('RF-B02 STOP does not imply zero',async()=>{
  const e=await setup()
  assert.deepEqual(await week(e.x),Array(7).fill('MATCH'))
  e.now=e.x.now
  assert.equal((await currentReport(e.x.store,e.now)).verifiedPoints,14)
  assert.equal((await e.send('STOP')).status,'CUT_CONFIRMED')
  e.restart()
  const r=await currentReport(e.x.store,e.now)
  assert.deepEqual([r.status,r.points,r.verifiedPoints],['NOT_VERIFIED',null,null])
  assert.equal(e.x.balance,14)
})
test('RF-B03 limited projection never enters points',async()=>{
  const x=fixture()
  await x.start()
  x.hook=(stage,op)=>{if(stage==='RESPONSE'&&op==='checkin')throw Error('lost')}
  await x.tick(slot)
  x.rows[0].link=null
  const s=await x.read()
  x.restart()
  assert.ok(await x.engine.resume({authenticated:true,run:s.run,subject:s.subject,release:s.release,
    version:s.version,owner:true,review:true,official:true,drained:true,coverage:true,
    epoch:s.epoch,expires:s.end,wait:0,access:s.open,cleared:s.blocks,noHiddenVeto:true}))
  await x.tick(slot+SLOT)
  const snapshot=await x.read(),r=report(snapshot,x.now)
  snapshot.tasks[1]=structuredClone(snapshot.tasks[0])
  assert.equal(report(snapshot,x.now).projectedPoints,0)
  assert.deepEqual([r.points,r.verifiedPoints,r.projectedPoints,r.rows[0].result],[0,0,2,'REVIEW'])
})


test('RF-A01 canonical integers across provider schemas and escaped strings',()=>{
  const row={id:'tx',subject:'s',period:first,kind:'daily_login',amount:2,balance_after:2,time:slot,link:null}
  for(const [op,data,fields] of [
    ['history',{rows:[row],more:false,final:true},['version','time','period','amount','balance_after']],
    ['balance',{balance:2},['balance']],['checkin',{ok:true,awarded:true,credits:2},['credits']]
  ]){
    const raw=JSON.stringify({subject:'s',version:1,...data})
    validate(op,raw,'s')
    for(const k of fields){
      const n=k==='version'?1:row[k]??2
      for(const lit of [n+'.0000000000000001',n+'.0',n+'e0',n+'0e-1','1e-999','-0','-1','9007199254740993','1e999']){
        const changed=raw.replace('"'+k+'":'+n,'"'+k+'":'+lit)
        assert.notEqual(changed,raw)
        assert.throws(()=>validate(op,changed,'s'),k+' '+lit)
      }
    }
  }
  const strings=['2.0000000000000001','"amount":2e-100','-0','\\','2e20']
  assert.deepEqual(parse(JSON.stringify(strings)),strings)
  assert.equal(parse('9007199254740991'),Number.MAX_SAFE_INTEGER)
  assert.throws(()=>parse('{"n":1,"\\u006e":2}'))
  assert.equal(parse(' '.repeat(65535)+'0'),0)
  assert.throws(()=>parse(' '.repeat(65536)+'0'))
})
test('RF-A01 Miniflare D1 with Guardian retains effect on rounded row',async()=>{
  const mf=new Miniflare(convertV4MiniflareOptions({
    compatibilityDate:'2026-10-01',d1Databases:['Test'],
    modules:[{type:'ESModule',path:'D07/worker.mjs',contents:'export default {}'}],
    outboundService(){throw Error('offline')}
  }))
  try{
    const db=await mf.getD1Database('Test')
    await db.prepare(schema).run()
    for(const ok of [true,false]){
      await db.prepare('DELETE FROM d07_state').run()
      const e=await setup(obs=>ledger(db,obs)),x=e.x
      x.reply=(q,reply)=>{
        if(q.phase!=='R'||q.op!=='history')return
        const r=reply({rows:x.rows,more:false,final:true})
        if(!ok)r.body=r.body.replace('"amount":2','"amount":2.0000000000000001')
        return r
      }
      await x.tick(slot)
      e.restart()
      const s=await x.read()
      assert.equal(!!s.effect,!ok)
      assert.equal((await currentReport(x.store,slot)).verifiedPoints,ok?2:0)
      await x.tick(slot+SLOT)
      assert.equal(x.count('checkin'),1)
    }
  }finally{await mf.dispose()}
})
for(const pages of [1,2])test('RF-A02 H6/H7 recording bound and H8 '+pages,async()=>{
  for(const ms of [undefined,-1,NaN,0.1,Infinity,33*60000-1,33*60000,33*60000+1,hour]){
    const x=contractFixture()
    Object.assign(x.plan,{pages,finalDelay:hour})
    if(pages===2)x.reply=(q,reply)=>q.op==='history'?
      reply({rows:q.page===1?[]:x.rows,more:q.page===1,final:true}):null
    x.plan.calendar.recordingLag=ms
    const ok=[1979999,1980000].includes(ms)
    assert.equal(await x.start(),ok?'READY':'OFF')
    if(ok)assert.deepEqual(await week(x,ms),Array(7).fill('MATCH'))
    assert.equal(x.count('checkin'),ok?7:0)
  }
})
test('RF-A03 invalid clocks and veto do not settle, H8 closes once',async()=>{
  const x=contractFixture()
  await x.start()
  await x.tick(slot)
  const old=await x.store.read()
  for(const bad of [Infinity,-Infinity,NaN,undefined,-1,first+7*DAY+0.5,2**53,Number.MAX_SAFE_INTEGER,slot-1]){
    x.now=bad
    await x.engine.finalize()
    assert.deepEqual(await x.store.read(),old)
  }
  x.now=first+7*DAY
  x.health.safeClock=false
  await x.engine.finalize()
  assert.deepEqual(await x.store.read(),old)
  x.health.safeClock=true
  await x.engine.finalize()
  const closed=await x.store.read()
  assert.equal(closed.state.pilot,'COMPLETED')
  assert.equal(closed.state.tasks.filter(t=>t.result==='MISSED').length,6)
  await x.engine.finalize()
  assert.deepEqual(await x.store.read(),closed)
})
test('RF-A03 invalid clock before transport and terminal STOP',async()=>{
  const x=contractFixture()
  await x.start()
  x.hook=(phase,op)=>{if(phase==='CONFIRMED'&&op==='checkin')x.now=Infinity}
  await x.tick(slot)
  await x.engine.stop(x.plan.run)
  const s=await x.read()
  assert.equal(s.pilot,'STOPPED')
  assert.equal(s.tasks.some(t=>t.result==='MISSED'),false)
  assert.equal(x.count('checkin'),0)
  assert.ok(s.effect)
})

test('RF-B01 incomplete history, outage and balance changes are distinct',async()=>{
  for(const mode of ['more','nonfinal','timeout','balance']){
    const e=await setup(),x=e.x
    await x.tick(slot)
    const original=(await x.read()).tasks[0]
    if(mode==='balance')x.balance=0
    else x.reply=(q,reply)=>{
      if(q.op!=='history')return
      if(mode==='timeout')throw Error('timeout')
      return reply({rows:[],more:mode==='more',final:mode!=='nonfinal'})
    }
    e.now=slot+DAY+SLOT
    await x.tick(e.now)
    e.restart()
    const r=await currentReport(x.store,e.now)
    assert.deepEqual((await x.read()).tasks[0],original)
    assert.equal(r.verifiedPoints,2)
    assert.equal(r.providerFreshness,'NOT_VERIFIED')
    assert.equal(r.rows[0].observedAt,slot)
    assert.deepEqual(r.lastBalance,mode==='balance'?{value:0,at:e.now}:{value:2,at:slot})
    assert.equal(r.lastHistoryAt,mode==='timeout'?slot:e.now)
    assert.equal(r.rows[0].recheck?.reason,mode==='balance'?'BALANCE_CHANGE':mode==='timeout'?undefined:'INCOMPLETE')
    assert.equal(x.count('checkin'),1)
  }
})
test('RF-B01 targeted contradiction and repeated formal correction survive restart',async()=>{
  const e=await setup(),x=e.x
  await x.tick(slot)
  await x.tick(e.now=slot+DAY+SLOT)
  const original=await x.read()
  x.rows[1].time++
  await x.tick(e.now=slot+2*DAY+2*SLOT)
  e.restart()
  let r=await currentReport(x.store,e.now)
  assert.equal(r.verifiedPoints,2)
  assert.deepEqual(r.rows.slice(0,2).map(t=>t.result),['REVIEW','MATCH'])
  assert.equal(r.rows[0].recheck.at,e.now)
  assert.equal(r.rows[0].recordedPoints,2)
  assert.deepEqual((await x.read()).tasks[0],original.tasks[0])
  const proof={authenticated:true,reviewed:true,tx:original.tasks[0].tx,run:'demo'}
  await dispute(x.store,proof)
  const stamp=e.j.read().ledger
  await dispute(x.store,proof)
  e.restart()
  r=await currentReport(x.store,e.now)
  assert.deepEqual(r.stamp,stamp)
  assert.equal(r.rows[0].correction.reason,'DISPUTED')
  assert.equal(r.verifiedPoints,2)
  assert.equal(x.count('checkin'),2)
})
test('RF-B02 archive is read-only and pinned across STOP and restart',async()=>{
  for(const days of [0,7]){
    const e=await setup(),x=e.x
    if(days)await week(x)
    e.now=days?x.now:slot
    assert.equal((await historicalReport(x.store,e.now)).verifiedPoints,null)
    assert.equal((await currentReport(x.store,e.now)).verifiedPoints,days*2)
    assert.equal((await e.send('STOP')).status,'CUT_CONFIRMED')
    const calls=x.calls.length,prior=e.j.read()
    e.restart()
    const r=await historicalReport(x.store,e.now+DAY)
    assert.equal(r.freshness,'HISTORICAL')
    assert.equal(r.verifiedPoints,days*2)
    assert.deepEqual(r.stamp,prior.ledger)
    assert.deepEqual(e.j.read(),prior)
    await x.tick(slot)
    assert.equal(x.calls.length,calls)
    assert.ok(e.guard.status().stopped)
  }
})
test('RF-B02 archive rejects tampered witness, incomplete intent or gap',async()=>{
  for(const change of [j=>j.ledger.digest='0'.repeat(64),j=>j.ledger.revision++,
    j=>j.ledger.generation='other',j=>j.pending=true,j=>j.gap='READ']){
    const e=await setup()
    await e.x.tick(slot)
    await e.send('STOP')
    const j=e.j.read()
    change(j)
    e.j.write(j)
    e.restart()
    assert.equal((await historicalReport(e.x.store,slot)).verifiedPoints,null)
    assert.equal(e.guard.status().stopped,true)
  }
})

test('audit RF-B01 missing earlier receipt in complete history only affects its own day',async()=>{
  const e=await setup(),x=e.x
  await x.tick(slot)
  await x.tick(e.now=slot+DAY+SLOT)
  x.rows.pop()
  await x.tick(e.now=slot+2*DAY+2*SLOT)
  e.restart()
  const r=await currentReport(x.store,e.now)
  assert.equal(x.count('checkin'),2)
  assert.deepEqual(r.rows.slice(0,2).map(t=>t.result),['REVIEW','MATCH'])
  assert.equal(r.verifiedPoints,2)
  assert.equal(r.rows[0].recheck.reason,'MISSING_FINAL')
  assert.equal(r.rows[1].recheck,null)
  assert.equal((await currentReport(x.store,slot+DAY+SLOT)).verifiedPoints,null)
})
test('audit RF-B02 stale scheduled attempt cannot invalidate good archive',async()=>{
  const e=await setup()
  await e.x.tick(slot)
  await e.send('STOP')
  e.restart()
  await e.x.tick(slot+SLOT)
  const r=await historicalReport(e.x.store,slot+SLOT)
  assert.equal(r.verifiedPoints,2)
  assert.equal(r.stopped,true)
  assert.equal(e.x.calls.length,6)
})
test('audit RF-B01 do not project contradictory observations into the past',async()=>{
  const e=await setup()
  await e.x.tick(slot)
  e.x.balance=0
  await e.x.tick(e.now=slot+DAY+SLOT)
  const s=await e.x.read()
  assert.equal((await currentReport(e.x.store,slot)).verifiedPoints,null)
  const r=report(s,e.now)
  assert.equal(r.verifiedPoints,2)
  assert.equal(r.lastBalance.value,0)
  assert.equal(r.rows[0].recheck.reason,'BALANCE_CHANGE')
})
test('audit RF-A02 late provider evidence remains factual without claiming schedule coverage',async()=>{
  const x=contractFixture()
  x.plan.finalDelay=hour
  assert.equal(await x.start(),'READY')
  const results=await week(x,hour)
  assert.equal(results[5],'MISSED')
  assert.equal(x.count('checkin'),6)
  const r=report(await x.read(),x.now)
  assert.equal(r.verifiedPoints,12)
  assert.equal(r.calendarEvidence,'EXCEEDED')
})
