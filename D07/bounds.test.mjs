import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,first,slot} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {importC1,report} from './evidence.mjs'

async function recovery(x,wait=0){
  x.restart()
  const s=await x.read()
  return x.engine.resume({authenticated:true,subject:s.subject,release:s.release,version:s.version,
    owner:true,review:true,run:s.run,epoch:s.epoch,official:true,drained:true,coverage:true,
    expires:s.end,wait,cleared:s.blocks,access:s.open,noHiddenVeto:true})
}
function loss(x) {
  x.hook=(stage,method)=>{
    if(stage==='RESPONSE'&&method==='checkin')throw Error('lost before seal')
  }
}

// Keep nominal slot fixed, vary the deadline by 1 ms on either side.
for(const diff of [-1,0,1])test('DL-02 slot minus bound in ms '+diff,async()=>{
  const x=fixture()
  x.plan.finalDelay=SLOT-10000-diff
  loss(x)
  await x.start()
  await x.tick(slot)
  const old=await x.read()
  assert.equal(old.tasks[0].ready,slot+SLOT-diff)
  assert.ok(await recovery(x))
  await x.tick(slot+SLOT)
  assert.equal(x.calls.length,diff<0?4:7)
  if(diff<0)await x.tick(slot+2*SLOT)
  assert.equal(x.count('checkin'),1)
  assert.equal((await x.read()).tasks[0].result,'RECOVERED')
})

for(const stage of ['EXPOSED','CONSUMED','SEALED'])test('DL-02 lost POST commit confirmation '+stage,async()=>{
  const x=fixture()
  x.plan.finalDelay=2*SLOT
  await x.start()
  const change=x.store.change
  let lost=false
  x.store.change=async fn=>{
    const result=await change(fn)
    const s=await x.read(),a=s.access[s.tasks[0].post]
    const point=a?.state==='EXPOSED' && a.consumed?'CONSUMED':a?.state
    if(!lost && point===stage){
      lost=true
      throw Error('lost acknowledgement')
    }
    return result
  }
  await x.tick(slot)
  assert.ok(lost)
  assert.ok((await x.read()).tasks[0].ready>=slot+2*SLOT)
  if(stage==='SEALED'){
    x.restart()
    const s=await x.read()
    assert.equal(s.pilot,'ACTIVE')
    assert.equal(s.tasks[0].attempt,'ACK')
    assert.equal(s.access[s.tasks[0].post].state,'SEALED')
  } else assert.ok(await recovery(x))
  const n=x.calls.length
  await x.tick(slot+SLOT)
  assert.equal(x.calls.length,n)
  await x.tick(slot+3*SLOT)
  assert.equal(x.count('checkin'),stage==='SEALED'?1:0)
})
test('DL-02 loss after resume still fails closed',async()=>{
  const x=fixture()
  x.plan.finalDelay=SLOT
  await x.start()
  loss(x)
  await x.tick(slot)
  assert.ok(await recovery(x))
  await x.store.change(s=>{delete s.tasks[0].ready;return true})
  await x.tick(slot+3*SLOT)
  assert.equal(x.calls.length,4)
  assert.equal((await x.read()).pilot,'PAUSED')
})
test('DL-02 delay survives a corrupt debit record by holding before dispatch',async()=>{
  const x=fixture()
  x.plan.finalDelay=SLOT
  await x.start()
  x.hook=async(stage,op)=>{
    if(stage==='DEBIT'&&op==='checkin')
      await x.store.change(s=>{delete s.tasks[0].ready;return true})
  }
  await x.tick(slot)
  assert.equal(x.count('checkin'),0)
})
test('DL-03 imported full C1 link cannot drift',async()=>{
  const x=fixture(), last=first-2*DAY
  const anchorFact={subject:'sample',id:'legacy',kind:'daily_login',period:last,
    amount:2,balance_after:2,time:last,link:'verified'}
  const fact={authenticated:true,drained:true,off:true,crons:0,exclusive:true,final:true,
    subject:'sample',balance:2,anchor:'legacy',last,anchorFact,digest:'ok',outcome:'MATCH'}
  assert.equal(await importC1(x.store,fact),'IMPORTED')
  Object.assign(x.plan,{balance:2,anchor:'legacy',last})
  x.balance=2
  x.rows=[{...anchorFact,link:'different'}]
  assert.equal(await x.start(),'READY')
  x.restart()
  await x.tick(slot)
  assert.ok((await x.read()).blocks.includes('ANCHOR'))
  assert.equal(x.count('checkin'),0)
})
test('DL-05 after crash no handoff or link gives observed delta only',async()=>{
  const x=fixture()
  await x.start()
  loss(x)
  await x.tick(slot)
  x.rows[0].link=null
  await x.store.change(s=>{delete s.tasks[0].sent;return true})
  assert.ok(await recovery(x))
  await x.tick(slot+SLOT)
  const s=await x.read(),r=report(s,x.now)
  assert.equal(r.points,0)
  assert.equal(r.credited,0)
  assert.equal(r.rows[0].observedDelta,2)
  assert.equal(r.rows[0].attribution,'NOT_VERIFIED')
  assert.ok(s.effect)
})
test('DL-01 changed control expiry must cover response timeout',async()=>{
  const x=fixture()
  await x.start()
  x.hook=(stage,op)=>{
    if(stage==='CONFIRMED' && op==='balance')x.health.expires=x.now+8000
  }
  await x.tick(slot)
  assert.equal(x.count('balance'),0)
  assert.equal(x.count('checkin'),0)
})
