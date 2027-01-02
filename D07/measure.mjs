// Local query counter. No live bindings. Exclude schema, start and measurement reads.
import {sample} from './guardian-meter.mjs'
import assert from 'node:assert/strict'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {DatabaseSync} from 'node:sqlite'
import {journal,guardian,witness} from './guardian.mjs'
import {fixture,contractFixture,slot,schema} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {ledger} from './core.mjs'
const mf=new Miniflare(convertV4MiniflareOptions({
  compatibilityDate:'2026-10-01',d1Databases:['Meter'],
  modules:[{type:'ESModule',path:'D07/worker.mjs',contents:'export default {}'}],
  outboundService(){throw Error('offline')}
}))
try {
  const db=await mf.getD1Database('Meter')
  await db.prepare(schema).run()
  for(const guarded of [false,true])for(const pages of [1,2]){
    await db.prepare('DELETE FROM d07_state').run()
    let count=0
    function wrap(q) {
      return {
        bind:(...args)=>wrap(q.bind(...args)),
        first:()=>{count++;return q.first()},
        run:()=>{count++;return q.run()}
      }
    }
    let guard,observer,journalDB
    if(guarded){
      journalDB=new DatabaseSync(':memory:')
      const j=journal((sql,...args)=>journalDB.prepare(sql).all(...args),async()=>{})
      const binding={target:'offline',run:'demo',version:8,epoch:1}
      observer=witness(()=>guard,'measure')
      j.provision({...binding,ledger:await observer.view({version:0,state:{}})})
      guard=guardian(j,null,()=>slot,binding)
    }
    const store=ledger({withSession:mode=>({prepare:sql=>wrap(db.withSession(mode).prepare(sql))})},observer)
    const x=guarded?contractFixture(store,guard):fixture(store)
    x.plan.pages=pages
    if(pages===2)x.reply=(q,reply)=>q.op==='history'?
      reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
    assert.equal(await x.start(),'READY')
    count=0
    let peak=0
    for(let i=0;i<196;i++){
      const before=count
      x.restart()
      await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)
      peak=Math.max(peak,count-before)
    }
    const total=count
    const s=await x.read()
    assert.equal(s.seen.length,7)
    assert.equal(x.count('checkin'),7)
    const {bytes}=await db.prepare('SELECT length(CAST(body AS BLOB)) AS bytes FROM d07_state').first()
    assert.ok(peak<=128 && bytes<=131072)
    console.log(JSON.stringify({guarded,pages,peak,total,bytes,accesses:x.calls.length}))
    journalDB?.close()
  }
} finally { await mf.dispose() }

for(const pages of [1,2])console.log(JSON.stringify(await sample(pages,true)))
