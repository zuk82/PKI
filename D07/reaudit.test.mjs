import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {execFileSync} from 'node:child_process'
import {contractFixture,first,slot,local} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {command,journal,guardian,witness} from './guardian.mjs'
import {stress} from './capacity.mjs'
import {sample} from './guardian-meter.mjs'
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

for(const page of [1,2])for(const mode of ['direct','consistent','recovered','limited']){
  test('RA01 RA05 page '+page+' of two '+mode,async()=>{
    for(const offset of [0,1]){
      const x=contractFixture()
      x.plan.pages=2
      const recover=['limited','recovered'].includes(mode)
      x.reply=(q,reply)=>{
        if(q.op!=='history')return
        const rows=q.phase==='R'&&q.page===page?[{...x.rows[0],time:x.now+offset}]:[]
        return reply({rows,more:q.page===1,final:true})
      }
      x.hook=(stage,op)=>{
        if(stage!=='RESPONSE')return
        if(op==='checkin'){
          if(['consistent','limited'].includes(mode))x.rows[0].link=null
          if(recover)throw Error('lost ACK')
        }
        if(x.calls.at(-1).phase==='R' && (op==='balance'||op==='history'))x.now+=7
      }
      await x.start()
      await x.tick(slot)
      if(recover){
        const s=await x.read()
        x.restart()
        assert.ok(await x.engine.resume({authenticated:true,run:s.run,subject:s.subject,
          release:s.release,version:s.version,owner:true,review:true,official:true,
          drained:true,coverage:true,epoch:s.epoch,expires:s.end,wait:0,
          access:s.open,cleared:s.blocks,noHiddenVeto:true}))
        await x.tick(slot+SLOT)
      }
      const s=await x.read(), t=s.tasks[0], ok=!offset && mode!=='limited'
      assert.equal(t.result,ok?(recover?'RECOVERED':'MATCH'):'REVIEW')
      assert.equal(report(s,x.now).verifiedPoints,ok?2:0)
      assert.equal(!!s.effect,!ok)
      assert.equal(x.count('checkin'),1)
      if(ok)assert.equal(t.observedAt,s.access[t.history[page-1]].at)
    }
  })
}
test('RA02 business observation survives restart, STOP available after clock correction',async()=>{
  const e=await setup()
  e.now+=10
  assert.ok(e.guard.status().continuous)
  e.restart()
  e.now--
  assert.equal(e.guard.status().continuous,false)
  e.restart()
  e.now+=DAY
  assert.equal(e.guard.status().continuous,false)
  assert.equal((await e.send('STOP')).status,'CUT_CONFIRMED')
  e.restart()
  assert.equal(e.guard.status().stopped,true)
})
test('RA02 rollback on final handoff or read outage and restart',async()=>{
  for(const fault of ['clock','read']){
    const e=await setup()
    const original=e.j.read
    e.x.hook=(stage,op)=>{
      if(stage!=='CONFIRMED'||op!=='checkin')return
      if(fault==='clock')e.now--
      else e.j.read=()=>{throw Error('read')}
    }
    await e.x.tick(slot)
    e.j.read=original
    e.restart()
    e.now+=DAY
    assert.equal(e.guard.status().continuous,false)
    assert.equal(e.x.count('checkin'),0)
  }
})
test('RA04 VOID only before exposure and with no veto, H7 to H8',async()=>{
  for(const fault of ['EXPOSED','STOP','H7','reserve','two']){
    const x=contractFixture()
    if(fault==='two')x.plan.pages=2
    await x.start()
    const day=fault==='H7'?6*DAY:0
    x.hook=async(stage,op)=>{
      if(!x.count('checkin')||op!=='history'||stage!==(fault==='EXPOSED'?'EXPOSED':'DEBIT'))return
      x.now+=80001
      if(fault==='STOP')await x.engine.stop(x.plan.run)
      if(fault==='reserve')await x.store.change(s=>{s.tasks[0].reserve=2;return true})
    }
    await x.tick(slot+day)
    x.hook=null
    x.restart()
    if(fault==='H7'){
      assert.equal(await x.tick(first+7*DAY),'OFF')
      await x.engine.finalize()
    }else await x.tick(slot+SLOT)
    const s=await x.read()
    assert.equal(report(s,x.now).verifiedPoints,fault==='two'?2:0)
    if(fault==='EXPOSED')assert.ok(s.blocks.includes('X'))
    assert.equal(x.count('checkin'),1)
    assert.equal(!!s.effect,fault!=='two')
  }
})
test('RA05 primary read requires witness, integrity and independent freshness',async()=>{
  const e=await setup()
  await e.x.tick(slot)
  const good=await e.x.read()
  assert.equal(report(good,slot).freshness,'NOT_VERIFIED')
  const result=await currentReport(e.x.store,slot)
  assert.equal(result.verifiedPoints,2)
  assert.equal(result.freshness,'AT_READ')
  assert.deepEqual(result.stamp,e.j.read().ledger)
  const x=contractFixture()
  await x.start()
  await x.tick(slot)
  assert.equal((await currentReport(x.store,slot)).verifiedPoints,null)
  const wrong=e.j.read()
  wrong.ledger.digest='0'.repeat(64)
  e.j.write(wrong)
  assert.equal((await currentReport(e.x.store,slot)).verifiedPoints,null)
  assert.equal(e.j.read().gap,'LEDGER')
})

test('RA06 SQLite simultaneous arrivals with journal 55/56/57 and restart',async()=>{
  for(const n of [55,56,57]){
    const e=await setup()
    await Promise.all(Array.from({length:n},()=>e.x.tick(slot)))
    e.restart()
    assert.equal((await e.x.read()).daily[first].n,n)
    assert.equal(e.x.count('checkin'),+(n===55))
    assert.equal(e.j.read().gap,null)
  }
})
test('RA06 STOP bypasses outstanding permit sync and the queued contender',async()=>{
  const e=await setup()
  let start, release
  const intent=new Promise(resolve=>{start=resolve})
  const normal=e.j.sync
  e.j.sync=()=>new Promise(resolve=>{e.j.sync=normal;release=resolve;start()})
  const work=Promise.all([e.x.tick(slot),e.x.tick(slot)])
  await intent
  assert.ok(e.j.read().pending)
  assert.equal((await e.send('STOP')).status,'CUT_CONFIRMED')
  release()
  await work
  e.restart()
  await e.x.tick(slot+SLOT)
  assert.equal(e.x.calls.length,0)
  assert.equal(e.guard.status().stopped,true)
})
test('RA06 Miniflare D1 separate ledger handles share one guardian',async()=>{
  const {Miniflare,convertV4MiniflareOptions}=await import('miniflare')
  const {ledger}=await import('./core.mjs')
  const {schema}=await import('./fixture.mjs')
  const mf=new Miniflare(convertV4MiniflareOptions({
    compatibilityDate:'2026-10-01',d1Databases:['Test'],
    modules:[{type:'ESModule',path:'D07/worker.mjs',contents:'export default {}'}],
    outboundService(){throw Error('offline')}
  }))
  try{
    const db=await mf.getD1Database('Test')
    await db.prepare(schema).run()
    const e=await setup(obs=>ledger(db,obs))
    const other=contractFixture(ledger(db,witness(()=>e.guard,'gen')),e.guard)
    const out=await Promise.all([e.x.tick(slot),other.tick(slot)])
    assert.deepEqual(out.sort(),['IDLE','PROCESSED'])
    assert.equal(e.x.count('checkin')+other.count('checkin'),1)
    e.restart()
    const s=await e.x.read()
    assert.equal(s.daily[first].n,2)
    assert.equal(e.j.read().gap,null)
    assert.equal((await currentReport(e.x.store,slot)).verifiedPoints,2)
  }finally{await mf.dispose()}
})
test('RA07 reject missing reserves and shared headroom below one unit',async()=>{
  for(const [key,value] of Object.entries({workerMs:7,objectMs:249,adminQueries:127,
    logicalQueries:127,journalBytes:15999999,bodyBytes:131071,dedicatedBytes:1,
    before:-1,after:0.25,separateProven:'true'})){
    const x=contractFixture()
    x.plan.envelope[key]=value
    assert.equal(await x.start(),'OFF',key)
  }
  for(const admin of [false,true]){
    const x=contractFixture()
    const rows=admin?x.plan.envelope.admin:x.plan.capacity
    rows.at(-1).arrivals=admin?19:27
    assert.equal(await x.start(),'OFF')
    rows.at(-1).arrivals++
    assert.equal(await x.start(),'READY')
  }
})

test('audit RA05 reject conflicting totals, keys, chronology and active effect',async()=>{
  const x=contractFixture()
  await x.start()
  await x.tick(slot)
  const good=await x.read()
  for(const change of [
    s=>s.balance++,s=>s.anchor=null,s=>s.anchorFact.time++,s=>s.last--,
    s=>s.effect=s.tasks[0].id,s=>s.open=s.tasks[0].post,
    s=>s.used.push('day:'+first),s=>s.daily[first].g--,
    s=>s.access[s.tasks[0].post].seq++,s=>s.seq--,
    s=>s.access[s.tasks[0].history[0]].at--,
    s=>s.access[s.tasks[0].balanceKey]=null,
    s=>s.access[s.tasks[0].beforeKey].nonce=s.access[s.tasks[0].post].nonce,
    s=>s.access[s.tasks[0].history[0]].day--,
    s=>s.access[s.tasks[0].post].epoch=s.epoch+1,
    s=>s.tasks[0].reserve=1,
    s=>Object.values(s.access).find(a=>a.op==='identity').status=401,
    s=>Object.values(s.access).find(a=>a.op==='history'&&a.phase==='B').final=false,
    s=>s.access[s.tasks[0].history[0]].owner='stale'
  ]){
    const s=structuredClone(good)
    change(s)
    assert.equal(report(s,x.now).verifiedPoints,0,String(change))
  }
  assert.equal(report(good,x.now).verifiedPoints,2)
})
test('audit RA02 failed read and latch, storage recovers before restart',async()=>{
  const e=await setup()
  const {read,latch}=e.j
  e.j.read=e.j.latch=()=>{throw Error('io')}
  assert.equal(e.guard.status().continuous,false)
  Object.assign(e.j,{read,latch})
  assert.equal(e.guard.status().continuous,false)
  e.restart()
  assert.equal(e.guard.status().continuous,false)
  assert.equal((await e.send('STOP')).status,'CUT_CONFIRMED')
  await e.x.tick(slot)
  assert.equal(e.x.calls.length,0)
})
test('audit RA06 restart while a guarded admission is pending',async()=>{
  const e=await setup()
  let start,release
  const intent=new Promise(resolve=>{start=resolve})
  const normal=e.j.sync
  e.j.sync=()=>new Promise(resolve=>{e.j.sync=normal;release=resolve;start()})
  const work=e.x.tick(slot)
  await intent
  assert.ok(e.j.read().pending)
  e.restart()
  release()
  await work
  e.restart()
  assert.equal(e.guard.status().continuous,false)
  await e.x.tick(slot+SLOT)
  assert.equal(e.x.calls.length,0)
  assert.equal((await e.send('STOP')).status,'CUT_CONFIRMED')
})

test('audit RA04 RA05 deferred R spends VOID, restarts and proves a single reward',async()=>{
  const e=await setup()
  e.x.hook=(stage,op)=>{
    if(stage==='DEBIT'&&op==='history'&&e.x.count('checkin'))e.x.now+=80001
  }
  assert.equal(await e.x.tick(slot),'DEFERRED')
  const pending=await currentReport(e.x.store,e.x.now)
  assert.equal(pending.verifiedPoints,0)
  assert.equal(pending.debit.get,4)
  e.restart()
  e.x.hook=null
  e.now=slot+SLOT
  assert.equal(await e.x.tick(e.now),'PROCESSED')
  const result=await currentReport(e.x.store,e.now)
  assert.equal(result.verifiedPoints,2)
  assert.deepEqual(result.debit,{get:7,post:1})
  assert.equal(e.x.count('checkin'),1)
  assert.equal((await e.send('STOP')).status,'CUT_CONFIRMED')
  e.restart()
  assert.equal((await currentReport(e.x.store,e.now)).freshness,'NOT_VERIFIED')
  await e.x.tick(slot+DAY)
  assert.equal(e.x.count('checkin'),1)
})
