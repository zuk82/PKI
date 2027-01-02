import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {readFileSync} from 'node:fs'
import {fixture,schema,first,slot} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {ledger} from './core.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'

test('workerd OFF, D1 seven days, racing arrivals and H8',async()=>{
  const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
  const config=JSON.parse(read('wrangler.off.jsonc'))
  assert.deepEqual(config.vars,{MODE:'OFF'})
  assert.deepEqual(config.triggers.crons,[])
  assert.deepEqual(config.routes,[])
  assert.equal(config.workers_dev||config.preview_urls,false)
  let outbound=0
  const mf=new Miniflare(convertV4MiniflareOptions({
    compatibilityDate:config.compatibility_date,bindings:config.vars,d1Databases:['Test'],
    modules:[{type:'ESModule',path:'D07/worker.mjs',contents:read(config.main)}],
    outboundService(){outbound++;throw Error('denied')}
  }))
  try {
    const worker=await mf.getWorker()
    await worker.scheduled()
    assert.equal((await worker.fetch('https://offline.test/')).status,404)
    const db=await mf.getD1Database('Test')
    await db.prepare(schema).run()
    const store=ledger(db)
    const x=fixture(store)
    assert.equal(await x.start(),'READY')
    await Promise.all([x.tick(slot),x.tick(slot)])
    for(let i=1;i<196;i++){
      x.restart()
      await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)
    }
    const before=await store.read()
    assert.equal(before.state.daily[first].n,29)
    assert.equal(before.state.balance,14)
    assert.equal(before.state.seen.length,7)
    assert.equal(x.calls.length,42)
    assert.equal(x.count('checkin'),7)
    assert.equal(await x.tick(first+7*DAY),'OFF')
    assert.equal((await store.read()).version,before.version)
    assert.equal(outbound,0)
  }finally{await mf.dispose()}
})
