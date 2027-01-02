import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {contractFixture,first,slot,local,fixture} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {command,journal,guardian,witness} from './guardian.mjs'
import {report,currentReport} from './evidence.mjs'

const keys=await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
const target={target:'local',run:'demo',version:8,epoch:1}
async function setup(make=local){
  const sql=new DatabaseSync(':memory:')
  const j=journal((q,...args)=>sql.prepare(q).all(...args),async()=>{})
  const e={j,now:slot}
  e.obs=witness(()=>e.guard,'gen')
  j.provision({...target,ledger:await e.obs.view({version:0,state:{}})})
  e.restart=()=>{e.guard=guardian(j,keys.publicKey,()=>e.now,target);e.x?.restart()}
  e.restart()
  const control={status:()=>e.guard.status(),interrupt:r=>e.guard.interrupt(r)}
  e.x=contractFixture(make(e.obs),control)
  assert.equal(await e.x.start(),'READY')
  e.send=async(action='ROUTINE')=>{
    const body=command({...target,action,operation:'op',message:crypto.randomUUID(),
      issued:e.now,expires:e.now+60000})
    const signature=new Uint8Array(await crypto.subtle.sign('Ed25519',keys.privateKey,new TextEncoder().encode(body)))
    return e.guard.dispatch({body,signature})
  }
  return e
}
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
  const r=report(await x.read(),x.now)
  assert.deepEqual([r.points,r.verifiedPoints,r.projectedPoints,r.rows[0].result],[0,0,2,'REVIEW'])
})
