import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,first,slot} from './fixture.mjs'
import {DAY,SLOT,HOUR} from './baseline.mjs'
import {report,importC1,dispute} from './evidence.mjs'
const ready=async()=>{const x=fixture(); await x.start();return x}

test('C1 migration idempotent, fail closed on missing evidence, no legacy reward',async()=>{
  const x=fixture()
  const fact={subject:'sample',authenticated:true,drained:true,off:true,crons:0,
    exclusive:true,final:true,outcome:'MATCH',balance:2,anchor:'legacy',last:first-DAY,digest:'a'}
  for(const [change,result] of [[{final:false},'BLOCK'],[{off:false},'BLOCK'],[{},'IMPORTED'],[{},'SAME'],[{digest:'b'},'CONFLICT']])
    assert.equal(await importC1(x.store,{...fact,...change}),result)
  assert.ok(!await x.start())
  Object.assign(x.plan,{balance:2,last:fact.last,anchor:fact.anchor})
  assert.ok(!await x.start())
  const y=fixture()
  await importC1(y.store,fact)
  Object.assign(y.plan,{balance:2,last:fact.last,anchor:fact.anchor})
  assert.equal(await y.start(),'READY')
  assert.equal(report(await y.read(),first).points,0)
})
test('ambiguous P, authenticated R-only recovery on H2, no new P',async()=>{
  const x=await ready()
  x.hook=(stage,op)=>{if(stage==='RESPONSE'&&op==='checkin')throw Error('timeout')}
  await x.tick(slot)
  await x.tick(first+11*HOUR)
  const old=await x.read()
  assert.equal(old.tasks[0].reserve,6)
  assert.equal(old.pilot,'PAUSED')
  x.restart()
  x.now=first+DAY
  const proof={authenticated:true,run:'demo',subject:'sample',release:'offline',version:8,
    owner:true,review:true,official:true,drained:true,coverage:true,epoch:old.epoch,
    expires:first+2*DAY,wait:0,access:old.open,cleared:old.blocks}
  assert.ok(!await x.engine.resume(proof))
  assert.equal(await x.engine.resume({...proof,noHiddenVeto:true}),true)
  await x.tick(slot+DAY)
  const s=await x.read()
  assert.equal(s.tasks[0].result,'RECOVERED')
  assert.equal(s.daily[first+DAY].g,3)
  assert.equal(s.tasks[0].reserve,0)
  assert.equal(s.pilot,'PAUSED')
  assert.equal(x.count('checkin'),1)
})
test('T7 reporting and non-reusable credit correction',async()=>{
  const x=await ready()
  await x.tick(slot)
  let s=await x.read()
  const a=report(s,x.now)
  assert.equal(a.points,2)
  assert.equal(a.traffic,'NOT_VERIFIED')
  assert.equal(a.pcb09,'NOT_VERIFIED')
  const proof={run:'demo',tx:s.seen[0],authenticated:true,reviewed:true}
  await dispute(x.store,proof)
  await dispute(x.store,proof)
  s=await x.read()
  assert.equal(report(s,x.now).points,0)
  assert.deepEqual(s.seen,[proof.tx])
  assert.equal(s.tasks[0].correction.previous,'MATCH')
})
for(const status of [401,403,302,429,500]){
  test('untrusted response blocks all later IO '+status,async()=>{
    const x=await ready()
    x.reply=()=>({status})
    await x.tick(slot)
    await x.tick(slot+DAY)
    assert.equal(x.calls.length,1)
    assert.ok((await x.read()).blocks.includes('X'))
  })
}
for(const delay of [1550,1551]){
  test('clock margin '+delay,async()=>{
    const x=await ready()
    x.hook=(stage,op)=>{if(stage==='AUTHORIZED'&&op==='identity')x.now+=delay}
    await x.tick(slot)
    assert.equal(x.calls.length,delay===1550?6:0)
  })
}
test('loss of commit confirmation cannot revive c',async()=>{
  const x=await ready()
  const original=x.store.change
  let lost=false
  x.store.change=async fn=>{
    const result=await original(fn)
    const s=await x.read()
    if(!lost&&s.open&&s.access[s.open].state==='EXPOSED'){
      lost=true
      throw Error('lost')
    }
    return result
  }
  await x.tick(slot)
  x.restart()
  await x.tick(slot+SLOT)
  assert.equal(x.calls.length,0)
  assert.ok((await x.read()).blocks.includes('X'))
})
test('STOP outside D1 persists when primary fails and after restart',async()=>{
  const x=await ready()
  const original=x.store.change
  x.store.change=async()=>{throw Error('offline')}
  await assert.rejects(x.engine.stop('demo'))
  x.store.change=original
  x.restart()
  await x.tick(slot)
  assert.equal((await x.read()).pilot,'STOPPED')
  assert.equal(x.calls.length,0)
})
test('six lifetime reads are not refilled across restart',async()=>{
  const x=await ready()
  x.reply=(q,reply)=>q.phase==='R'&&q.op==='history'?reply({rows:[],final:false,more:false}):
    q.phase==='R'&&q.op==='balance'?reply({balance:0}):null
  await x.tick(slot)
  x.restart()
  await x.tick(slot+SLOT)
  await x.tick(slot+DAY)
  const s=await x.read()
  assert.equal(s.tasks[0].result,'REVIEW')
  assert.equal(x.calls.filter(q=>q.phase==='R').length,5)
  assert.equal(x.count('checkin'),1)
})
test('delayed delivery, missing arrivals and clock drift',async()=>{
  const x=await ready()
  await x.tick(slot,300001)
  assert.equal(x.calls.length,0)
  await x.tick(slot+SLOT,300000)
  assert.equal(x.calls.length,6)
  x.health.missing=53
  await x.tick(slot+2*SLOT)
  assert.equal((await x.read()).pilot,'PAUSED')
})
test('retirement survives restore to pre-T3 primary',async()=>{
  const x=await ready()
  const before=await x.read()
  await x.tick(slot)
  assert.ok(await x.engine.retire('demo',{run:'demo',authenticated:true,drained:true,
    archived:true,cut:true,off:true}))
  await x.store.change(s=>{Object.assign(s,before);return true})
  x.health.stopped=false
  x.restart()
  await x.tick(slot+SLOT)
  assert.equal((await x.read()).pilot,'STOPPED')
  assert.equal(x.count('checkin'),1)
})
test('two-page maximum, eight serial operations',async()=>{
  const x=fixture()
  x.plan.pages=2
  await x.start()
  x.reply=(q,reply)=>q.op==='history'?reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
  await x.tick(slot)
  assert.equal(x.calls.length,8)
  assert.equal((await x.read()).tasks[0].result,'MATCH')
})
test('R H1 four G on H2 blocks B requiring nine',async()=>{
  const x=fixture()
  x.plan.pages=2
  x.plan.finalDelay=12*HOUR
  await x.start()
  x.reply=(q,reply)=>q.op==='history'?reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
  await x.tick(slot)
  await x.tick(slot+DAY)
  await x.tick(slot+DAY+SLOT)
  const s=await x.read()
  assert.equal(s.daily[first+DAY].g,4)
  assert.equal(s.tasks[0].result,'MATCH')
  assert.equal(x.count('checkin'),1)
})
test('429 safe delay 15/30 minutes, max two B retries',async()=>{
  const x=await ready()
  x.reply=()=>({status:429,noVeto:true,delay:0})
  for(let j=0;j<10;j++)await x.tick(slot+j*SLOT)
  assert.equal(x.calls.length,3)
  assert.equal((await x.read()).tasks[0].b,3)
})
test('bad proof binding no debit',async()=>{
  const x=await ready()
  x.badProof={subject:'alien'}
  await x.tick(slot)
  assert.equal(x.calls.length,0)
  assert.equal((await x.read()).daily[first].g,0)
})
