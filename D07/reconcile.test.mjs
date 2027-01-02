import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,first,slot} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {report} from './evidence.mjs'

for(const finalDelay of [0,1])test('FIX-03 two pages after 67 seconds, delay '+finalDelay,async()=>{
  const x=fixture()
  Object.assign(x.plan,{pages:2,finalDelay})
  x.reply=(q,reply)=>q.op==='history'?
    reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
  x.hook=stage=>{x.now+=stage==='DEBIT'?6900:stage==='RESPONSE'?6500:0}
  assert.equal(await x.start(),'READY')
  const result=await x.tick(slot)
  const after=await x.read()
  assert.equal(x.now-slot,67000)
  assert.equal(x.count('checkin'),1)
  x.restart()
  const next=await x.tick(slot+SLOT)
  const s=await x.read()
  assert.deepEqual([result,after.health,next,s.tasks[0].result],['DEFERRED','OK','PROCESSED','MATCH'])
  assert.ok(after.effect)
  assert.equal(after.tasks[0].reserve,6)
  assert.equal(x.count('identity'),2)
  assert.equal(x.count('checkin'),1)
  assert.equal(report(s,x.now).points,2)
})

test('FIX-04 contract cannot start seven days at 314 minutes',async()=>{
  const x=fixture()
  Object.assign(x.plan,{profile:'CONTRACT',finalDelay:314*60000})
  assert.equal(await x.start(),'OFF')
})
test('FIX-05 old synthetic load with 75000 writes is insufficient for contract',async()=>{
  const x=fixture()
  x.plan.profile='CONTRACT'
  assert.equal(x.plan.capacity[0].other[2],75000)
  assert.equal(await x.start(),'OFF')
})
test('FIX-07 lost ACK without link, observed balance is not verified credit',async()=>{
  const x=fixture()
  await x.start()
  x.hook=(stage,op)=>{if(stage==='RESPONSE'&&op==='checkin')throw Error('lost')}
  await x.tick(slot)
  x.rows[0].link=null
  const old=await x.read()
  x.restart()
  assert.ok(await x.engine.resume({authenticated:true,run:'demo',subject:'sample',
    release:'offline',version:8,owner:true,review:true,official:true,drained:true,
    coverage:true,epoch:old.epoch,expires:first+DAY,wait:0,access:old.open,
    cleared:old.blocks,noHiddenVeto:true}))
  await x.tick(slot+SLOT)
  const s=await x.read(), r=report(s,x.now,{run:'demo',assistanceComplete:true},'CONTRACT')
  assert.equal(r.rows[0].observedDelta,2)
  assert.ok(s.effect)
  assert.equal(x.count('checkin'),1)
  assert.deepEqual([r.points,r.credited,r.pcb09,r.rows[0].result,r.rows[0].attribution],
    [0,0,0,'REVIEW','limited'])
  assert.equal(s.balance,0)
  assert.deepEqual(s.seen,[])
})
