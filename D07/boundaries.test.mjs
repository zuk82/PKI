import test from 'node:test'
import assert from 'node:assert/strict'
import {first,slot,contractFixture} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {report} from './evidence.mjs'

async function delayed(pages,offset=1,store){
  const x=contractFixture(store)
  x.plan.pages=pages
  x.reply=(q,reply)=>q.op==='history'?reply({
    rows:q.page===pages?x.rows:[],more:q.page<pages,final:true}):null
  x.hook=(step,op)=>{
    if(step==='RESPONSE' && op==='checkin')x.now+=90000-(pages+1)*10000+offset
  }
  assert.equal(await x.start(),'READY')
  return x
}
for(const pages of [1,2]){
  for(const offset of [-1,0,1])test('FIX-03 identity coverage '+pages+' pages offset '+offset,async()=>{
    const x=await delayed(pages,offset)
    const initial=await x.tick(slot)
    assert.equal(initial,offset>0?'DEFERRED':'PROCESSED')
    if(offset>0){
      assert.ok((await x.read()).effect)
      assert.equal(x.calls.filter(q=>q.phase==='R').length,0)
      x.restart()
      await x.tick(slot+SLOT)
    }
    assert.equal(x.count('identity'),offset>0?2:1)
    assert.equal((await x.read()).tasks[0].result,'MATCH')
    assert.equal(x.count('checkin'),1)
  })
  test('FIX-03 GET faults, quota, carry across UTC '+pages,async()=>{
    for(const fault of ['429','403','daily','total','reserve']){
      const x=await delayed(pages)
      await x.tick(slot)
      const prev=x.reply
      if(fault==='429'||fault==='403')
        x.reply=(q,reply)=>q.op==='identity'?{status:+fault,noVeto:true,delay:0}:prev(q,reply)
      else await x.store.change(s=>{
        if(fault==='daily')s.daily[first].g=12
        if(fault==='reserve')s.tasks[0].reserve=pages+1
        if(fault==='total')s.tasks[0].g=84
        return true
      })
      x.restart()
      await x.tick(slot+SLOT)
      assert.ok((await x.read()).effect)
      x.reply=prev
      x.restart()
      await x.tick(slot+DAY)
      const s=await x.read()
      const allowed=fault==='daily'||fault==='429'
      assert.equal(s.tasks[0].result==='MATCH',allowed,fault)
      assert.equal(s.daily[first+DAY].g,allowed?pages+2:0)
      assert.equal(x.count('checkin'),1)
      if(!allowed)assert.ok(s.effect)
    }
  })
  test('FIX-03 H7 last possible R then H8 no admission '+pages,async()=>{
    for(const miss of [true,false]){
      const x=await delayed(pages)
      await x.tick(slot+6*DAY+23*SLOT)
      x.restart()
      if(!miss)await x.tick(slot+6*DAY+27*SLOT)
      const n=x.calls.length, version=(await x.store.read()).version
      assert.equal(await x.tick(first+7*DAY),'OFF')
      assert.equal((await x.store.read()).version,version)
      await x.engine.finalize()
      const s=await x.read()
      assert.equal(s.tasks[6].result,miss?'REVIEW':'MATCH')
      assert.equal(Boolean(s.effect),miss)
      assert.equal(x.calls.length,n)
      assert.equal(x.count('checkin'),1)
    }
  })
  for(const delay of [0,1]){
    test('A02 A03 full contract, restart every slot '+pages+' delay '+delay,async()=>{
      const x=contractFixture()
      Object.assign(x.plan,{pages,finalDelay:delay})
      if(pages===2)x.reply=(q,reply)=>q.op==='history'?
        reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
      assert.equal(await x.start(),'READY')
      for(let i=0;i<196;i++){
        x.restart()
        await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)
      }
      const s=await x.read()
      const r=report(s,x.now,{run:'demo',assistanceComplete:true})
      assert.deepEqual([r.verifiedPoints,r.assistedSuccess,r.pcb09,r.denominator],[14,0,7,7])
      assert.equal(x.count('checkin'),7)
      assert.equal(x.calls.length,7*(pages*2+4+delay))
      assert.equal(await x.tick(first+7*DAY),'OFF')
    })
  }
}
for(const mode of ['direct','consistent','recovered','limited']){
  test('FIX-07 P13 '+mode,async()=>{
    const x=contractFixture()
    const linked=['direct','recovered'].includes(mode)
    const lost=['limited','recovered'].includes(mode)
    x.hook=(stage,op)=>{
      if(stage==='RESPONSE'&&op==='checkin'){
        if(!linked)x.rows[0].link=null
        if(lost)throw Error('lost ACK')
      }
    }
    await x.start()
    await x.tick(slot)
    if(lost){
      const s=await x.read()
      x.restart()
      await x.engine.resume({authenticated:true,run:s.run,subject:s.subject,release:s.release,
        version:s.version,owner:true,review:true,official:true,drained:true,coverage:true,
        epoch:s.epoch,expires:s.end,wait:0,access:s.open,cleared:s.blocks,noHiddenVeto:true})
      await x.tick(slot+SLOT)
    }
    const s=await x.read(), r=report(s,x.now,{run:'demo',assistanceComplete:true})
    assert.equal(r.profile,'CONTRACT')
    assert.equal(r.rows[0].observedBalance,2)
    assert.equal(r.rows[0].observedDelta,2)
    assert.equal(r.rows[0].attribution,linked?'direct':mode)
    assert.equal(r.rows[0].result,lost?linked?'RECOVERED':'REVIEW':'MATCH')
    assert.equal(r.verifiedPoints,mode==='limited'?0:2)
    assert.equal(r.pcb09,lost?0:1)
    assert.equal(r.assistedSuccess,mode==='recovered'?1:0)
    assert.equal(x.count('checkin'),1)
    if(mode==='limited'){
      assert.ok(s.effect)
      assert.equal(report(s,x.now,{},'M11').points,0)
    }else{
      s.tasks[1]={...s.tasks[0]}
      assert.ok(report(s,x.now).verifiedPoints<=2)
      delete s.tasks[1].observation
      delete s.tasks[0].observation
      assert.equal(report(s,x.now).verifiedPoints,0)
    }
  })
}

test('FIX-03 Miniflare D1 two pages and 67 seconds across restart',async()=>{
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
    const x=await delayed(2,0,ledger(db))
    x.hook=stage=>{x.now+=stage==='DEBIT'?6900:stage==='RESPONSE'?6500:0}
    assert.equal(await x.tick(slot),'DEFERRED')
    x.restart()
    assert.equal(await x.tick(slot+SLOT),'PROCESSED')
    assert.equal(x.count('checkin'),1)
    assert.equal((await x.read()).tasks[0].result,'MATCH')
  }finally{await mf.dispose()}
})

test('audit identity coverage lost between R pages, no partial credit or second POST',async()=>{
  const x=await delayed(2,0)
  const old=x.hook
  x.hook=(step,op)=>{
    old(step,op)
    if(step==='RESPONSE'&&op==='history'&&x.count('checkin')===1)x.now+=10001
  }
  assert.equal(await x.tick(slot),'DEFERRED')
  assert.equal((await x.read()).tasks[0].reserve,5)
  x.restart()
  await x.tick(slot+SLOT)
  assert.equal(x.count('checkin'),1)
  assert.equal(report(await x.read(),x.now).verifiedPoints,2)
})

test('audit missing final evidence cannot count a previously labeled transaction',async()=>{
  const x=contractFixture()
  await x.start()
  await x.tick(slot)
  const s=await x.read()
  delete s.tasks[0].observation.time
  assert.equal(report(s,x.now).verifiedPoints,0)
})

test('audit Worker queue transit and guardian arrival share one lag cap',async()=>{
  for(const offset of [-1,0,1]){
    const x=contractFixture()
    await x.start()
    assert.equal(await x.tick(slot,250000,50000+offset),offset>0?'IDLE':'PROCESSED')
    assert.equal(x.count('checkin'),offset>0?0:1)
  }
})

test('audit identity expires during local seal only, no authority for immediate R',async()=>{
  const x=await delayed(1,20001)
  assert.equal(await x.tick(slot),'DEFERRED')
  assert.equal(x.count('history'),1)
  x.restart()
  assert.equal(await x.tick(slot+SLOT),'PROCESSED')
  assert.equal(x.count('identity'),2)
  assert.equal(x.count('checkin'),1)
})

test('audit time uncertainty cannot credit ambiguous consistent transaction',async()=>{
  const x=contractFixture()
  x.plan.calendar.error=1
  await x.start()
  assert.equal(await x.tick(slot),'DEFERRED')
  x.rows[0].link=null
  await x.tick(slot+SLOT)
  const s=await x.read()
  assert.ok(s.effect)
  assert.equal(report(s,x.now).verifiedPoints,0)
})

test('A04 A05 early, malformed, missing H3/H7, no catch-up',async()=>{
  const x=contractFixture()
  await x.start()
  assert.equal(await x.tick(slot,-1),'IDLE')
  assert.equal(await x.tick(slot+1),'IDLE')
  assert.equal(await x.tick(slot,DAY),'IDLE')
  for(const d of [1,3,4,5])await x.tick(slot+d*DAY+(d+1)*SLOT)
  assert.equal(await x.tick(first+7*DAY),'OFF')
  await x.engine.finalize()
  const s=await x.read()
  assert.deepEqual(s.tasks.map(t=>t.result),['MISSED','MATCH','MISSED','MATCH','MATCH','MATCH','MISSED'])
  assert.equal(x.count('checkin'),4)
})
test('A06 55/56/57 concurrent arrivals with and without missing',async()=>{
  for(const n of [55,56,57])for(const missing of [0,1]){
    const x=contractFixture()
    await x.start()
    x.health.missing=missing
    await Promise.all(Array.from({length:n},()=>x.tick(slot)))
    const s=await x.read()
    assert.equal(s.daily[first].n,n)
    assert.equal(x.count('checkin'),+(n+missing<56))
    if(n+missing>=56)assert.ok(s.blocks.includes('LIMIT'))
  }
})
test('A07 last+86700000 and both keys',async()=>{
  for(const offset of [-1,0,1]){
    const x=contractFixture()
    x.plan.last=slot-86700000+offset
    await x.start()
    await x.tick(slot)
    assert.equal(x.count('checkin'),+(offset<=0))
  }
  for(const key of ['day:','period:']){
    const x=contractFixture()
    await x.start()
    await x.store.change(s=>{s.used.push(key+first);return true})
    await x.tick(slot)
    assert.equal(x.count('checkin'),0)
  }
})
test('P02 401/403 terminal for every operation',async()=>{
  for(const status of [401,403])for(const method of ['balance','history','identity','checkin']){
    const x=contractFixture()
    x.reply=q=>q.op===method?{status}:null
    await x.start()
    await x.tick(slot)
    const length=x.calls.length
    x.restart()
    await x.tick(slot+DAY)
    assert.equal(x.calls.length,length)
    assert.equal(x.count(method),1)
    assert.equal(report(await x.read(),x.now).verifiedPoints,0)
  }
})
