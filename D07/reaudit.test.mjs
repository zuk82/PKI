import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {execFileSync} from 'node:child_process'
import {contractFixture,first,slot,local} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {command,journal,guardian,witness} from './guardian.mjs'
import {stress} from './capacity.mjs'
import {sample} from './guardian-meter.mjs'
import {report} from './evidence.mjs'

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

for(const delay of [0,1])test('RA01 processing delay '+delay+' cannot validate future tx',async()=>{
  const x=contractFixture()
  await x.start()
  x.hook=(stage,op)=>{
    if(stage!=='RESPONSE'||!x.count('checkin'))return
    if(op==='checkin')x.rows[0].time=slot+1
    if(op==='balance')x.now+=delay
  }
  await x.tick(slot)
  const s=await x.read()
  assert.deepEqual([s.tasks[0].result,report(s,x.now).verifiedPoints,!!s.effect],['REVIEW',0,true])
})
test('RA02 durable control time ahead of business clock',async()=>{
  const e=await setup()
  e.now++
  assert.equal((await e.send()).status,'OK')
  e.now--
  await e.x.tick(slot)
  e.restart()
  e.now+=DAY
  await e.x.tick(slot+DAY)
  assert.equal(e.x.calls.length,0)
  assert.equal(e.guard.status().continuous,false)
})
test('RA02 transient journal read cannot clear lock on restart',async()=>{
  const e=await setup()
  const old=e.j.read
  e.j.read=()=>{e.j.read=old;throw Error('io')}
  assert.equal(e.guard.status().continuous,false)
  e.restart()
  assert.equal(e.guard.status().continuous,false)
})
for(const p of [1,2])test('RA03 workerd SQL rows within envelope '+p,async()=>{
  const {normal}=await sample(p)
  const cost=stress(0,0)
  assert.ok(normal.reads<=cost.reads/cost.rpc,JSON.stringify(normal))
  assert.ok(normal.writes<=cost.writes/cost.rpc)
})
for(const ms of [80000,80001])test('RA04 history DEBIT '+ms,async()=>{
  const x=contractFixture()
  await x.start()
  x.hook=(stage,op)=>{if(stage==='DEBIT'&&op==='history'&&x.count('checkin'))x.now+=ms}
  const before=await x.tick(slot)
  const pending=await x.read()
  x.hook=null
  x.restart()
  const later=await x.tick(slot+SLOT)
  const s=await x.read()
  assert.equal(x.count('checkin'),1)
  assert.equal(s.tasks[0].result,'MATCH')
  assert.equal(report(s,x.now).verifiedPoints,2)
  if(ms===80001){
    assert.deepEqual([before,later,pending.tasks[0].reserve,pending.daily[first].g,s.daily[first].g],
      ['DEFERRED','PROCESSED',5,4,7])
    assert.equal(Object.values(pending.access).at(-1).state,'VOID')
  }else assert.equal(before,'PROCESSED')
})
test('RA05 POST receipt before authorization rejects snapshot',async()=>{
  const x=contractFixture()
  await x.start()
  await x.tick(slot)
  const s=await x.read()
  assert.equal(report(s,x.now).verifiedPoints,2)
  s.access[s.tasks[0].post].at=slot-1
  assert.equal(report(s,x.now).verifiedPoints,0)
})
test('RA06 guarded concurrent arrivals',async()=>{
  const e=await setup()
  const result=await Promise.all([e.x.tick(slot),e.x.tick(slot)])
  assert.deepEqual(result.sort(),['IDLE','PROCESSED'])
  assert.equal(e.x.count('checkin'),1)
  assert.equal((await e.x.read()).daily[first].n,2)
  assert.equal(e.j.read().gap,null)
})
for(const field of ['logicalQueries','bodyBytes','adminQueries','objectMs','workerMs','arrivals']){
  test('RA07 impossible capacity '+field,async()=>{
    const x=contractFixture()
    if(field==='arrivals')x.plan.capacity[0].arrivals=1
    else x.plan.envelope[field]=1
    assert.equal(await x.start(),'OFF')
  })
}
test('RA08 trace distinguishes MATCH and MISSED',()=>{
  const raw=execFileSync(process.execPath,['D07-PROD/offline/repro.mjs'],{encoding:'utf8'})
  const lines=raw.trim().split('\n')
  assert.equal(lines.length,14)
  for(const line of lines){
    const [pages,minutes,posts,count,gets,trace]=line.split(' ')
    const statuses=trace.split(',')
    assert.equal(statuses.length,7)
    assert.equal(statuses.filter(r=>r==='MATCH').length,+count)
    assert.equal(statuses.filter(r=>r==='MISSED').length,7-Number(count))
  }
})
