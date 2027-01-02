import test from 'node:test'
import assert from 'node:assert/strict'
import {first,fixture,slot} from './fixture.mjs'
import {DAY,SLOT,HOUR} from './baseline.mjs'
const ready=async()=>{const x=fixture();assert.equal(await x.start(),'READY');return x}

test('196 opportunities, seven unique effects, restart and H8 no database',async()=>{
  const x=await ready()
  for(let i=0;i<196;i++){
    x.restart()
    await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)
  }
  const s=await x.read()
  assert.deepEqual(s.tasks.map(t=>t.result),Array(7).fill('MATCH'))
  assert.equal(s.seen.length,7)
  assert.equal(s.balance,14)
  assert.equal(x.calls.length,42)
  assert.equal(x.count('checkin'),7)
  for(const n of Object.values(s.daily)) assert.deepEqual([n.g,n.p,n.n],[5,1,28])
  const change=x.store.change
  x.store.change=()=>assert.fail('H8 D1')
  assert.equal(await x.tick(first+7*DAY),'OFF')
  x.store.change=change
  await x.engine.finalize()
  assert.equal((await x.read()).pilot,'COMPLETED')
})
test('concurrent duplicate arrivals',async()=>{
  const x=await ready()
  await Promise.all([x.tick(slot),x.tick(slot)])
  assert.equal((await x.read()).daily[first].n,2)
  assert.equal(x.count('checkin'),1)
})
test('gate denies insufficient capacity, no authority or unresolved C1',async()=>{
  for(const field of ['approved','oldOff','c1Final','cpuBound','independentCut','terms']){
    const x=fixture()
    x.plan[field]=false
    assert.equal(await x.start(),'OFF')
  }
  const x=fixture()
  x.plan.capacity[6].other[0]=79725
  assert.equal(await x.start(),'OFF')
})
test('late supplement skips slot, lost control locks after MATCH',async()=>{
  const x=await ready()
  x.health.supplementLate=true
  assert.equal(await x.tick(slot),'SKIP')
  x.health.supplementLate=false
  await x.tick(slot)
  assert.equal(x.calls.length,0)
  await x.tick(slot+SLOT)
  x.health.supplementLate=true
  assert.equal(await x.tick(slot+27*SLOT),'IDLE')
  x.health.live=false
  await x.tick(slot+27*SLOT)
  assert.equal((await x.read()).pilot,'PAUSED')
})
for(const method of ['identity','checkin']){
  for(const boundary of ['DEBIT','EXPOSED','AUTHORIZED','CONFIRMED','RESPONSE']){
    test('STOP '+method+' '+boundary,async()=>{
      const x=await ready()
      x.hook=async(stage,op)=>{if(stage===boundary&&op===method)await x.engine.stop('demo')}
      await x.tick(slot)
      x.restart()
      await x.tick(slot+DAY)
      const state=await x.read()
      assert.equal(state.pilot,'STOPPED')
      assert.equal(x.count(method),boundary==='RESPONSE'?1:0)
      assert.equal(Object.values(state.access).at(-1).state,boundary==='DEBIT'?'VOID':'EXPOSED')
      assert.ok(!await x.engine.resume({owner:true}))
    })
  }
  test('D1 v8 cannot override independent v9 '+method,async()=>{
    const x=await ready()
    x.hook=(stage,op)=>{if(stage==='EXPOSED'&&op===method)x.health.version=9}
    await x.tick(slot)
    assert.equal(x.count(method),0)
    assert.ok((await x.read()).blocks.includes('X'))
  })
}
test('timeout retains X/E across UTC through H8',async()=>{
  const x=await ready()
  x.reply=q=>{if(q.op==='checkin')throw Error('lost')}
  await x.tick(slot)
  x.restart()
  for(let i=1;i<7;i++) await x.tick(slot+DAY*i)
  let state=await x.read()
  assert.equal(state.tasks[0].reserve,6)
  assert.ok(state.effect && state.blocks.includes('X'))
  x.now=first+7*DAY
  await x.engine.finalize()
  state=await x.read()
  assert.deepEqual(state.tasks.map(t=>t.result),['REVIEW',...Array(6).fill('MISSED')])
  assert.equal(x.calls.length,4)
})
test('5xx safe verification on new slot without POST retry',async()=>{
  const x=await ready()
  x.reply=q=>{if(q.op==='checkin')return {status:503,noVeto:true,delay:900001}}
  await x.tick(slot)
  const key=x.calls.at(-1).key
  x.rows=[{subject:'sample',kind:'daily_login',period:first,time:slot,id:'t',balance_after:2,amount:2,link:key}]
  x.balance=2
  x.restart()
  await x.tick(slot+SLOT)
  assert.equal(x.calls.length,4)
  await x.tick(slot+2*SLOT)
  assert.equal(x.count('checkin'),1)
  assert.equal((await x.read()).tasks[0].result,'RECOVERED')
})
for(const fault of ['wrong-link','delta-only','duplicate','bad-amount','wrong-period','wrong-subject']){
  test('no false reward '+fault,async()=>{
    const x=await ready()
    x.hook=(stage,op)=>{
      if(stage!=='RESPONSE'||op!=='checkin')return
      const t=x.rows[0]
      if(fault==='wrong-link')t.link='other'
      if(fault==='delta-only')x.rows=[]
      if(fault==='duplicate')x.rows.push(t)
      if(fault==='bad-amount')t.amount=3
      if(fault==='wrong-period')t.period+=DAY
      if(fault==='wrong-subject')t.subject='alien'
    }
    await x.tick(slot)
    const s=await x.read()
    assert.ok(s.effect)
    assert.equal(s.seen.length,0)
  })
}
test('no award final carries no fabricated transaction',async()=>{
  const x=await ready()
  x.reply=(q,reply)=>q.op==='checkin'?reply({ok:true,awarded:false,credits:0}):null
  await x.tick(slot)
  const s=await x.read()
  assert.equal(s.tasks[0].result,'NO_AWARD')
  assert.equal(s.seen.length,0)
})
test('55/56/57 including duplicate costs',async()=>{
  const x=await ready()
  for(let i=1;i<=57;i++){
    await x.tick(slot)
    if(i>=55)assert.equal((await x.read()).pilot,i===55?'ACTIVE':'PAUSED')
  }
  assert.equal((await x.read()).daily[first].n,57)
})
