import test, {after} from 'node:test'
import assert from 'node:assert/strict'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {fixture,first,slot,schema} from './fixture.mjs'
import {DAY,HOUR,SLOT} from './baseline.mjs'
import {ledger} from './core.mjs'
import {importC1,report} from './evidence.mjs'

let mf
after(async()=>{await mf?.dispose()})
async function fresh(backend) {
  if(backend==='SQLite') return fixture()
  mf??=new Miniflare(convertV4MiniflareOptions({
    compatibilityDate:'2026-10-01',d1Databases:['Fix'],
    modules:[{type:'ESModule',path:'D07/worker.mjs',contents:'export default {}'}],
    outboundService(){throw Error('offline')}
  }))
  const db=await mf.getD1Database('Fix')
  await db.prepare(schema).run()
  await db.prepare('DELETE FROM d07_state').run()
  return fixture(ledger(db))
}
async function begin(x) {
  assert.equal(await x.start(),'READY')
}
async function resume(x) {
  x.restart()
  const s=await x.read()
  return x.engine.resume({authenticated:true,run:s.run,subject:s.subject,release:s.release,
    version:s.version,owner:true,review:true,official:true,drained:true,coverage:true,
    epoch:s.epoch,expires:s.end,wait:0,access:s.open,cleared:s.blocks,noHiddenVeto:true})
}
async function interrupted(x,delay=0,lag=0) {
  x.plan.finalDelay=delay
  await begin(x)
  x.hook=(stage,op)=>{
    if(op!=='checkin') return
    if(stage==='CONFIRMED')x.now+=lag
    if(stage==='RESPONSE')throw Error('interrupted before seal')
  }
  await x.tick(slot)
  assert.equal(x.count('checkin'),1)
  assert.equal((await x.read()).pilot,'PAUSED')
}
function pages(x,phase,flags) {
  x.plan.pages=2
  x.reply=(q,reply)=>{
    if(q.op==='history' && q.phase===phase)
      return reply({rows:q.page===1?x.rows:[],more:q.page===1,final:flags[q.page-1]})
  }
}

for(const backend of ['SQLite','D1']){
  const scenario=(name,fn)=>test(name+' '+backend,async()=>fn(await fresh(backend)))
  for(const op of ['identity','checkin']){
    for(const [field,value] of Object.entries({expires:slot,subject:'other',run:'other',
      release:'other',missing:55,version:9,capacity:false,continuous:false,stopped:true,safeClock:false})){
      scenario('DL-01 '+op+' '+field,async x=>{
        await begin(x)
        x.hook=(stage,method)=>{
          if(stage==='CONFIRMED'&&op===method)x.health[field]=value
        }
        await x.tick(slot)
        assert.equal(x.count(op),0)
        const s=await x.read()
        assert.equal(Object.values(s.access).at(-1).state,'EXPOSED')
        assert.equal(s.daily[first][op==='identity'?'g':'p'],1)
        assert.ok(s.blocks.includes('X'))
      })
    }
  }
  scenario('DL-01 new arrivals at consumed boundary',async x=>{
    await begin(x)
    x.hook=async(stage,op)=>{
      if(stage==='CONFIRMED'&&op==='checkin')await x.store.change(s=>{
        s.daily[first].n=56
        return true
      })
    }
    await x.tick(slot)
    assert.equal(x.count('checkin'),0)
  })
  scenario('DL-02 failed response persistence cannot shorten 12 hours',async x=>{
    await interrupted(x,12*HOUR)
    assert.ok(await resume(x))
    await x.tick(slot+SLOT)
    assert.equal(x.calls.length,4)
    await x.tick(slot+DAY)
    assert.equal((await x.read()).tasks[0].result,'RECOVERED')
    assert.equal(x.count('checkin'),1)
  })
  for(const bad of [undefined,'bad',0]){
    scenario('DL-02 corrupt ready '+bad,async x=>{
      await interrupted(x,12*HOUR)
      await x.store.change(s=>{s.tasks[0].ready=bad;return true})
      await resume(x)
      await x.tick(slot+DAY)
      assert.equal(x.calls.length,4)
    })
  }
  for(const [key,value] of Object.entries({balance_after:999,time:slot+1,period:first-DAY,
    link:null,amount:4,id:'not_anchor'})){
    scenario('DL-03 changed '+key,async x=>{
      await begin(x)
      await x.tick(slot)
      assert.equal((await x.read()).tasks[0].result,'MATCH')
      x.restart()
      x.rows[0][key]=value
      await x.tick(slot+DAY+SLOT)
      assert.equal(x.count('checkin'),1)
      assert.equal((await x.read()).pilot,'PAUSED')
    })
  }
  for(const balance of [2,999]){
    scenario('DL-03 C1 balance '+balance,async x=>{
      const fact={subject:'sample',authenticated:true,drained:true,off:true,crons:0,exclusive:true,
        final:true,outcome:'MATCH',balance:2,anchor:'legacy',last:first-2*DAY,digest:'stable'}
      assert.equal(await importC1(x.store,fact),'IMPORTED')
      Object.assign(x.plan,{balance:2,last:fact.last,anchor:fact.anchor})
      x.balance=2
      x.rows=[{subject:'sample',kind:'daily_login',period:fact.last,time:fact.last,id:'legacy',
        amount:2,balance_after:balance,link:null}]
      await begin(x)
      x.restart()
      await x.tick(slot)
      assert.equal(x.count('checkin'),balance===2?1:0)
    })
  }
  for(const phase of ['B','R'])for(const flags of [[false,true],[true,false],[true,true]]){
    scenario('DL-04 '+phase+' '+flags,async x=>{
      pages(x,phase,flags)
      await begin(x)
      await x.tick(slot)
      const s=await x.read()
      const final=flags.every(Boolean)
      assert.equal(report(s,x.now).points,final?2:0)
      if(phase==='B')assert.equal(x.count('checkin'),+final)
      if(phase==='R'&&!final)assert.ok(s.effect)
    })
  }
  for(const offset of [-1,0,500,999,1000,1001]){
    scenario('DL-05 unlinked tx ms from debit '+offset,async x=>{
      await interrupted(x,0,1000)
      Object.assign(x.rows[0],{time:slot+offset,link:null})
      assert.ok(await resume(x))
      await x.tick(slot+SLOT)
      const s=await x.read()
      const r=report(s,x.now)
      assert.equal(r.projectedPoints,offset<1000?0:2)
      assert.equal(r.points,0)
      assert.equal(r.verifiedPoints,0)
      assert.equal(x.count('checkin'),1)
      assert.ok(s.effect)
    })
  }
}
