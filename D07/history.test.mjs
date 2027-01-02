import test, {after} from 'node:test'
import assert from 'node:assert/strict'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {fixture,first,slot,schema} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {ledger} from './core.mjs'
import {importC1} from './evidence.mjs'

let mf
after(async()=>{await mf?.dispose()})
async function fresh(backend) {
  if(backend==='SQLite') return fixture()
  mf??=new Miniflare(convertV4MiniflareOptions({
    compatibilityDate:'2026-10-01',d1Databases:['History'],
    modules:[{type:'ESModule',path:'D07/worker.mjs',contents:'export default {}'}],
    outboundService(){throw Error('offline')}
  }))
  const db=await mf.getD1Database('History')
  await db.prepare(schema).run()
  await db.prepare('DELETE FROM d07_state').run()
  return fixture(ledger(db))
}

const day2=slot+DAY+SLOT
for(const backend of ['SQLite','D1'])for(const phase of ['B','R']){
  for(const mode of ['normal','earlier','later','control','shuffled','tie','duplicate','changed',
    'split-normal','split-inverted','split-tie','split-duplicate','split-tail']){
    test(`DL-06 ${backend} ${phase} ${mode}`,async()=>{
      const x=await fresh(backend)
      const split=mode.startsWith('split-')
      if(split)x.plan.pages=2
      assert.equal(await x.start(),'READY')
      await x.tick(slot)
      const a=x.rows[0]
      assert.equal((await x.read()).tasks[0].result,'MATCH')
      x.restart()
      const later={...a,id:'unexpected',link:null,time:day2-1000,period:first+DAY,balance_after:4}
      const earlier={...later,time:slot-DAY,period:first-DAY,balance_after:0}
      x.reply=(q,reply)=>{
        if(q.op!=='history'||q.phase!==phase)return
        const prefix=phase==='R'?[x.rows[0]]:[]
        const normal=[...prefix,a]
        const pages={
          normal:[normal],earlier:[[...normal,earlier]],later:[[...normal,later]],
          control:[[...prefix,later,a]],
          shuffled:[[...normal,{...earlier,id:'old',time:earlier.time-1},earlier]],
          tie:[[...normal,{...a,id:'tied'}]],
          duplicate:[[...normal,{...earlier,id:a.id}]],
          changed:[[...prefix,{...a,balance_after:999}]],
          'split-normal':[prefix,[a]],
          'split-inverted':[[...prefix,earlier],[a]],
          'split-tie':[[...prefix,{...a,id:'tied'}],[a]],
          'split-duplicate':[[...prefix,later],[{...later,time:later.time-1},a]],
          'split-tail':[prefix,[a,later]]
        }[mode]
        return reply({rows:pages[q.page-1],more:q.page<pages.length,final:true})
      }
      await x.tick(day2)
      const s=await x.read()
      const ok=['normal','earlier','split-normal'].includes(mode)
      assert.equal(x.count('checkin'),ok||phase==='R'?2:1)
      assert.equal(s.balance,ok?4:2)
      assert.equal(s.seen.length,ok?2:1)
      assert.ok(x.calls.length<=14+(split?1:0))
      if(ok)return assert.equal(s.tasks[1].result,'MATCH')
      assert.equal(s.pilot,'PAUSED')
      assert.deepEqual(s.anchorFact,a)
      assert.equal(s.tasks[1].tx,undefined)
      if(phase==='R')assert.ok(s.effect)
      if(mode!=='control')assert.equal(x.count('balance'),phase==='B'?2:3)
      x.restart()
      await x.tick(day2+SLOT)
      assert.equal(x.count('checkin'),phase==='R'?2:1)
      if(phase==='R')assert.ok((await x.read()).effect)
    })
  }
}

for(const backend of ['SQLite','D1'])test('DL-06 '+backend+' ambiguous C1 cannot pin',async()=>{
  const x=await fresh(backend)
  const fact={subject:'sample',authenticated:true,drained:true,off:true,crons:0,exclusive:true,
    final:true,outcome:'MATCH',balance:2,anchor:'legacy',last:first-2*DAY,digest:'stable'}
  assert.equal(await importC1(x.store,fact),'IMPORTED')
  Object.assign(x.plan,{balance:2,last:fact.last,anchor:fact.anchor})
  x.balance=2
  const a={subject:'sample',kind:'daily_login',period:fact.last,time:fact.last,id:'legacy',
    amount:2,balance_after:2,link:null}
  x.rows=[a,{...a,id:'tied'}]
  assert.equal(await x.start(),'READY')
  await x.tick(slot)
  const s=await x.read()
  assert.ok(!s.anchorFact)
  assert.equal(x.count('checkin'),0)
  assert.equal(s.pilot,'PAUSED')
})
