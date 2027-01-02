import test from 'node:test'
import assert from 'node:assert/strict'
import {contractFixture,fixture,slot,first} from './fixture.mjs'
import {check,admission} from './calendar.mjs'
import {productionCapacity,stress} from './capacity.mjs'
import {DAY,SLOT} from './baseline.mjs'

test('FIX-05 legacy profile is explicit, missing capacity blocks contract',async()=>{
  const x=fixture()
  assert.equal(productionCapacity(x.plan),false)
  delete x.plan.profile
  assert.equal(await x.start(),'OFF')
  const y=contractFixture()
  assert.ok(productionCapacity(y.plan))
  for(const k of Object.keys(y.plan.envelope)){
    const copy=structuredClone(y.plan)
    delete copy.envelope[k]
    assert.equal(productionCapacity(copy),false,k)
  }
  for(const k of Object.keys(y.plan.capacity[0])){
    const copy=structuredClone(y.plan)
    delete copy.capacity[6][k]
    assert.equal(productionCapacity(copy),false,k)
  }
  for(const [key,n] of Object.entries({scripts:79,classes:80,cron:4,databases:8,queries:417,
    internal:416,external:33,d1Bytes:3992000001,objectBytes:3984000001,workerMs:9,
    objectMs:251,adminQueries:129,logicalQueries:129,bodyBytes:131073,journalBytes:16000001})){
    assert.equal(productionCapacity({...y.plan,envelope:{...y.plan.envelope,[key]:n}}),false,key)
  }
  y.plan.envelope.admin[1].reads=4000000
  assert.equal(await y.start(),'OFF')
})
test('FIX-05 separate vs combined write limits, seven days + H0 and H8',async()=>{
  for(const [separateProven,max] of [[true,72800],[false,80000-7200-77*256-100]]){
    for(const n of [max,max+1,75000]){
      const x=contractFixture()
      x.plan.envelope.separateProven=separateProven
      x.plan.capacity[6].other[2]=n
      assert.equal(await x.start(),n===max?'READY':'OFF')
    }
  }
})
test('FIX-06 one rejection on either side of RPC, totals and reserve',()=>{
  const base=stress(0,0),door=stress(1,0),post=stress(0,1)
  assert.equal(base.rpc,76)
  assert.equal(door.door,77)
  assert.equal(door.rpc,76)
  assert.deepEqual([post.rpc,post.reads,post.writes,post.duration,post.workerCPU,post.objectCPU],
    [77,59136,19712,1182720,616,19250])
  assert.equal(post.combinedWrite,26912)
  assert.equal(post.combinedRead,145536)
  assert.equal(post.ingest,766976)
  assert.equal(stress(25,0).ingest,101*8192)
  assert.equal(stress(0,63).worker,278)
  for(const [k,n] of Object.entries({rpc:79923,duration:10400000-post.duration,
      writes:80000-post.writes,reads:4000000-post.reads})){
    const {plan}=contractFixture()
    plan.envelope.separateProven=true
    plan.capacity[1][k]=n
    assert.ok(productionCapacity(plan))
    plan.capacity[1][k]++
    assert.ok(!productionCapacity(plan))
  }
})
for(const pages of [1,2]){
  test('FIX-04 loss envelope and final slot '+pages,()=>{
    for(const minutes of [298,299,313]){
      const out=Array.from({length:196},(_,i)=>check({pages,delay:minutes*60000,lost:[i]}))
      assert.equal(out.filter(o=>o.result==='PASS').length,minutes===298?196:188)
      if(minutes===299)assert.equal(out[195].why,'NO_R')
    }
  })
  test('FIX-04 gate uses guard arrival, UTC, prior ledger and interval '+pages,async()=>{
    for(const [minutes,worker,transit,error,oneLoss,pass] of [
      [300,299999,1,450,false,true],[300,300000,1,0,false,false],
      [313,0,0,0,false,true],[313,0,1,0,false,false],[314,0,0,0,false,false],
      [298,0,0,0,true,true],[298,0,0,1,true,false],[299,0,0,0,true,false]]){
      const x=contractFixture()
      Object.assign(x.plan,{pages,finalDelay:minutes*60000})
      Object.assign(x.plan.calendar,{worker,transit,error,oneLoss})
      assert.equal(await x.start(),pass?'READY':'OFF')
      if(!pass)assert.equal(await x.tick(slot),'HELD')
      assert.equal(x.calls.length,0)
    }
    const y=contractFixture()
    y.plan.finalDelay=300*60000
    assert.equal(admission(y.plan,{wait:slot+SLOT}).result,'BLOCK')
    assert.equal(admission(y.plan,{last:slot-DAY}).result,'BLOCK')
    y.plan.calendar.interval=1460*60000
    assert.equal(await y.start(),'OFF')
    const z=contractFixture()
    z.plan.calendar.interval=1460*60000
    assert.equal(await z.start(),'READY')
    await z.tick(slot)
    assert.equal(await z.tick(slot+DAY+SLOT),'IDLE')
    await z.tick(slot+DAY+2*SLOT)
    assert.equal(z.count('checkin'),2)
    assert.equal(await z.tick(first+7*DAY),'OFF')
  })
}
