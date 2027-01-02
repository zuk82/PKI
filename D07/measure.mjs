// Local query counter. No live bindings. Exclude schema, start and measurement reads.
import assert from 'node:assert/strict'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {fixture,slot,schema} from './fixture.mjs'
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
  for(const pages of [1,2]){
    await db.prepare('DELETE FROM d07_state').run()
    let count=0
    function wrap(q) {
      return {
        bind:(...args)=>wrap(q.bind(...args)),
        first:()=>{count++;return q.first()},
        run:()=>{count++;return q.run()}
      }
    }
    const store=ledger({withSession:mode=>({prepare:sql=>wrap(db.withSession(mode).prepare(sql))})})
    const x=fixture(store)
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
    console.log(JSON.stringify({pages,peak,total,bytes,accesses:x.calls.length}))
  }
} finally { await mf.dispose() }
