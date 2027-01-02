import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,mkdtempDisposableSync} from 'node:fs'
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {command,journal,guardian,door,witness,shutdown} from './guardian.mjs'
import {slot,first,contractFixture,local,schema} from './fixture.mjs'
import {ledger} from './core.mjs'
import {DAY,SLOT} from './baseline.mjs'
import {report} from './evidence.mjs'

const keys=await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
const binding={target:'sandbox',run:'demo',version:8,epoch:5}
async function packet(now,changes={}){
  const body=command({...binding,action:'STOP',operation:'halt',message:crypto.randomUUID(),
    issued:now,expires:now+60000,...changes})
  const signature=new Uint8Array(await crypto.subtle.sign('Ed25519',keys.privateKey,new TextEncoder().encode(body)))
  return {body,signature}
}
async function setup(){
  const db=new DatabaseSync(':memory:')
  const store=journal((sql,...args)=>db.prepare(sql).all(...args),async()=>{})
  const env={now:slot,store}
  env.observer=witness(()=>env.guard,'gen1')
  store.provision({...binding,ledger:await env.observer.view({version:0,state:{}})})
  env.restart=()=>{env.guard=guardian(store,keys.publicKey,()=>env.now,binding)}
  env.restart()
  env.route=door(keys.publicKey,p=>env.guard.dispatch(p))
  env.send=async changes=>env.route.send(await packet(env.now,changes))
  env.control={status:()=>env.guard.status(),interrupt:r=>env.guard.interrupt(r)}
  return env
}

test('FIX-01 stale signed STOP, device offset, target, expiry and replay',async()=>{
  const e=await setup()
  for(const changes of [{run:'other'},{target:'other'},{issued:slot+5001},{expires:slot},
    {issued:slot-90000,expires:slot-30000},{expires:slot+60001},{action:'START'},
    {action:'ROUTINE',epoch:2},{action:'ROUTINE',version:7},{message:'halt'}])
    assert.equal((await e.send(changes)).status,'DENY')
  const forged=await packet(slot)
  forged.signature[0]^=1
  assert.equal((await e.guard.dispatch(forged)).status,'DENY')
  assert.equal((await e.route.send(forged)).status,'DENY')
  assert.equal(e.route.meter.before,5)
  assert.equal(e.store.read().cut,null)
  const p=await packet(slot,{issued:slot+5000,version:1,epoch:0})
  const r=await e.route.send(p)
  assert.equal(r.status,'CUT_CONFIRMED')
  e.restart()
  assert.equal((await e.route.send(p)).status,'DENY')
  e.now+=90001
  assert.equal((await e.route.send(p)).status,'DENY')
  assert.deepEqual(await e.send({version:1,epoch:1}),r)
  assert.equal(e.store.read().epoch,6)
  assert.equal((await e.send({action:'STATUS',operation:'wrong'})).status,'DENY')
})
test('FIX-01/06 16+1, no D1, lost receipt, replay and four reserved units',async()=>{
  const e=await setup()
  for(let i=0;i<16;i++)assert.equal((await e.send({action:'ROUTINE'})).status,'OK')
  assert.equal((await e.send({action:'ROUTINE'})).status,'DENY')
  assert.deepEqual(e.store.read().used,{ROUTINE:16})
  assert.equal((await e.route.send({})).status,'DENY')
  const lost=door(keys.publicKey,async p=>{await e.guard.dispatch(p);throw Error('return path')})
  assert.equal((await lost.send(await packet(slot))).status,'UNKNOWN')
  const cut=e.store.read().cut
  e.restart()
  e.now+=90001
  for(const action of ['STOP','STATUS','RECOVER']){
    const reply=await e.send({action})
    assert.deepEqual(reply,{status:'CUT_CONFIRMED',receipt:cut})
  }
  assert.deepEqual(e.store.read().used,{ROUTINE:16,STOP:2,STATUS:1,RECOVER:1})
  assert.deepEqual(e.route.meter,{worker:21,rpc:20,before:1,after:1,uncertain:0})
  assert.equal(56+e.route.meter.rpc+lost.meter.rpc,77)
  assert.equal((await e.send()).status,'DENY')
  e.now+=DAY
  e.restart()
  assert.deepEqual((await e.send()).receipt,cut)
  assert.equal(e.guard.status().stopped,true)
})
test('FIX-02 unreachable guard knows nothing, a fresh delivery cuts once',async()=>{
  const e=await setup()
  const offline=door(keys.publicKey,()=>{throw Error('platform')})
  assert.equal((await offline.send(await packet(slot))).status,'UNKNOWN')
  assert.equal(e.store.read().cut,null)
  assert.equal(e.guard.status().continuous,true)
  e.now+=90001
  const [a,b]=await Promise.all([e.send(),e.send()])
  assert.equal(a.status,'CUT_CONFIRMED')
  assert.deepEqual(a,b)
  assert.equal(e.store.read().version,9)
})
for(const method of ['write','sync']){
  test('FIX-02 storage failure '+method+' is UNKNOWN until durable proof',async()=>{
    const e=await setup(), original=e.store[method]
    let once=true
    e.store[method]=(...args)=>{
      if(once){once=false;throw Error('disk')}
      return original(...args)
    }
    assert.equal((await e.send()).status,'UNKNOWN')
    assert.equal(e.guard.status().continuous,false)
    e.restart()
    assert.equal(e.guard.status().continuous,false)
    assert.equal(!!e.store.read().cut,method==='sync')
    e.now+=90001
    assert.equal((await e.send()).status,'CUT_CONFIRMED')
    assert.equal(e.store.read().epoch,6)
  })
}
test('FIX-02 before start and before persistence ACK',async()=>{
  const e=await setup(), x=contractFixture(local(),e.control)
  let release,started
  const writing=new Promise(resolve=>{started=resolve})
  e.store.sync=()=>new Promise(resolve=>{release=resolve;started()})
  const result=e.send()
  await writing
  assert.equal(e.guard.status().stopped,true)
  assert.ok(!await x.start())
  release()
  assert.equal((await result).status,'CUT_CONFIRMED')
  assert.equal(x.calls.length,0)
})
for(const reason of ['QUOTA','PLATFORM','CHANNEL','D1','LEDGER','CLOCK']){
  test('FIX-02 sticky observed gap '+reason+' crosses UTC + restart',async()=>{
    const e=await setup(), x=contractFixture(local(),e.control)
    assert.equal(await x.start(),'READY')
    if(reason==='CLOCK'){
      await e.send({action:'ROUTINE'})
      e.now--
      assert.equal((await e.send()).status,'UNKNOWN')
    }else if(reason==='LEDGER'){
      const prior=e.store.read().ledger
      assert.equal(e.guard.reconcile({...prior,digest:'f'.repeat(64)}),false)
      assert.equal(e.guard.reconcile(prior),false)
    }else e.guard.interrupt(reason)
    e.restart()
    x.restart()
    await x.tick(slot+DAY)
    assert.equal(x.calls.length,0)
    assert.equal((await x.read()).pilot,'PAUSED')
    assert.equal(e.store.read().cut,null)
  })
}
for(const op of ['identity','history','balance','checkin','R']){
  for(const stage of ['DEBIT','EXPOSED','AUTHORIZED','CONFIRMED','RESPONSE']){
    test('FIX-02 signed STOP '+op+' '+stage,async()=>{
      const e=await setup(),x=contractFixture(local(),e.control)
      await x.start()
      let atCut
      x.hook=async(s,o)=>{
        if(s!==stage || (op==='R'?o!=='history'||!x.count('checkin'):o!==op))return
        atCut=x.calls.length
        assert.equal((await e.send()).status,'CUT_CONFIRMED')
      }
      await x.tick(slot)
      e.restart()
      x.restart()
      await x.tick(slot+SLOT)
      await x.tick(slot+DAY)
      assert.equal(x.calls.length,atCut)
      assert.equal(x.count('checkin'),+(op==='R'||op==='checkin'&&stage==='RESPONSE'))
      assert.equal(report(await x.read(),x.now).verifiedPoints,0)
      assert.equal(e.store.read().epoch,6)
    })
  }
}
test('FIX-02 cut during transport, D1 unavailable then restored to pre-POST',async()=>{
  const e=await setup(),x=contractFixture(local(),e.control)
  await x.start()
  const before=await x.read()
  let started,finish
  const flight=new Promise(resolve=>{started=resolve})
  x.reply=(q,reply)=>q.op==='checkin'?new Promise(resolve=>{
    finish=()=>resolve(reply({ok:true,awarded:true,credits:2}))
    started()
  }):null
  const tick=x.tick(slot)
  await flight
  const write=x.store.change
  x.store.change=()=>{throw Error('D1')}
  const cut=await e.send()
  assert.equal(cut.status,'CUT_CONFIRMED')
  assert.equal(x.calls.length,4)
  finish()
  await tick
  x.store.change=write
  await write(s=>{Object.assign(s,before);return true})
  e.restart()
  x.health.stopped=false
  x.restart()
  await x.tick(slot+DAY)
  assert.equal(x.calls.length,4)
  assert.equal((await x.read()).pilot,'STOPPED')
  assert.equal(e.store.read().epoch,6)
})
test('FIX-02 pending intent survives restart, old ACK cannot undo STOP',async()=>{
  const e=await setup()
  const base=e.store.read().ledger
  assert.ok(await e.guard.begin(base))
  e.restart()
  assert.equal(e.guard.status().continuous,false)
  const cut=await e.send()
  assert.equal(await e.guard.confirm({...base,revision:1}),false)
  assert.deepEqual(e.store.read().cut,cut.receipt)
  assert.equal(e.guard.reconcile(base),false)
})

test('FIX-01/02 real local workerd DO SQLite restart and D1 digest divergence',async()=>{
  const source=readFileSync(new URL('guardian.mjs',import.meta.url),'utf8')
  // Test-only RPC surface. Key, clock and inputs are synthetic. No D1 binding
  // is consulted by these methods. The static OFF worker remains untouched.
  const harness=`
    import {DurableObject} from 'cloudflare:workers'
    import {journal,guardian} from './guardian.mjs'
    export class Guard extends DurableObject {
      constructor(ctx,env){
        super(ctx,env)
        const storage=ctx.storage
        this.db=journal((sql,...args)=>storage.sql.exec(sql,...args).toArray(),()=>storage.sync())
        this.ready=crypto.subtle.importKey('raw',new Uint8Array(env.PUBLIC),'Ed25519',false,['verify'])
          .then(key=>guardian(this.db,key,()=>this.now,env.TARGET))
      }
      install(config){this.db.provision(config)}
      async receive(packet,now){this.now=now;return JSON.stringify(await (await this.ready).dispatch(packet))}
      async inspect(){return JSON.stringify({state:(await this.ready).status(),journal:this.db.read()})}
    }
    export default {fetch(){return new Response(null,{status:404})}}
  `
  const raw=await crypto.subtle.exportKey('raw',keys.publicKey)
  using home=mkdtempDisposableSync('./.test-do-')
  const options=convertV4MiniflareOptions({
    name:'offline',compatibilityDate:'2026-10-01',d1Databases:['Test'],
    bindings:{PUBLIC:[...new Uint8Array(raw)],TARGET:binding},
    durableObjects:{GUARD:{className:'Guard',useSQLite:true}},
    modules:[{type:'ESModule',path:'D07/guard-test.mjs',contents:harness},
      {type:'ESModule',path:'D07/guardian.mjs',contents:source}],
    outboundService(){throw Error('offline')}
  })
  options.resourcePersistencePath=home.path
  let mf=new Miniflare(options)
  try{
    let ns=await mf.getDurableObjectNamespace('GUARD')
    const get=()=>ns.get(ns.idFromName('only'))
    const send=async(p,now)=>JSON.parse(await get().receive(p,now))
    const e=await setup()
    await get().install({...binding,ledger:e.store.read().ledger})
    for(let i=0;i<17;i++){
      const r=await send(await packet(slot,{action:'ROUTINE'}),slot)
      assert.equal(r.status,i===16?'DENY':'OK')
    }
    const sent=await packet(slot)
    const original=await send(sent,slot)
    assert.equal(original.status,'CUT_CONFIRMED')
    await mf.dispose()
    mf=new Miniflare(options)
    ns=await mf.getDurableObjectNamespace('GUARD')
    assert.equal((await send(sent,slot)).status,'DENY')
    const later=await packet(slot+90001,{version:1,epoch:1})
    assert.deepEqual(await send(later,slot+90001),original)
    const {state,journal}=JSON.parse(await get().inspect())
    assert.ok(state.stopped)
    assert.equal(journal.epoch,6)
    assert.equal(journal.used.STOP,2)

    const db=await mf.getD1Database('Test')
    await db.prepare(schema).run()
    const x=contractFixture(ledger(db,e.observer),e.control)
    assert.equal(await x.start(),'READY')
    assert.equal(await x.tick(slot),'PROCESSED')
    assert.equal((await x.read()).balance,2)
    e.restart()
    x.restart()
    await db.prepare("UPDATE d07_state SET body=json_set(body,'$.balance',0)").run()
    await x.tick(slot+DAY)
    assert.equal(x.calls.length,6)
    assert.equal(e.store.read().gap,'LEDGER')
  }finally{await mf.dispose()}
})

test('FIX-02 guarded SQLite seven days, durable restart per tick and H8',async()=>{
  const e=await setup(), x=contractFixture(local(e.observer),e.control)
  assert.equal(await x.start(),'READY')
  for(let i=0;i<196;i++){
    e.restart()
    x.restart()
    await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)
  }
  const s=await x.read()
  assert.equal(report(s,x.now).verifiedPoints,14)
  assert.equal(x.count('checkin'),7)
  const prior=e.store.read()
  assert.equal(await x.tick(first+7*DAY),'OFF')
  assert.deepEqual(e.store.read(),prior)
})

test('FIX-02 owner distinguishes unknown, cut, flight, drain and revocation',async()=>{
  const e=await setup()
  const common={...binding,authenticated:true,operation:'halt'}
  const facts={cronRemoved:true,activity:{...common,inFlight:1}}
  const state=()=>shutdown(binding,'halt',facts)
  assert.deepEqual(state(),{request:'REQUESTED',guard:'UNKNOWN',activity:'IN_FLIGHT',provider:'UNKNOWN'})
  const {receipt}=await e.send()
  facts.receipt=receipt
  assert.equal(state().guard,'UNKNOWN')
  facts.receipt={...receipt,authenticated:true}
  assert.equal(state().guard,'CUT_CONFIRMED')
  assert.equal(state().activity,'IN_FLIGHT')
  facts.drain={...common,complete:true,inFlight:0,continuations:0}
  assert.equal(state().activity,'IN_FLIGHT')
  facts.activity.inFlight=0
  facts.drain.epoch=receipt.epoch
  assert.equal(state().activity,'DRAINED')
  assert.equal(state().provider,'UNKNOWN')
  facts.provider={...common,revoked:true}
  assert.equal(state().provider,'REVOKED_PROVIDER')
})

test('audit wrong body on admit readback cannot become the next journal digest',async()=>{
  const e=await setup(), db=new DatabaseSync(':memory:')
  db.exec(schema)
  const port=ledger({withSession:()=>({prepare(sql){
    const q=db.prepare(sql)
    return {first:()=>q.get(),bind:(...args)=>({run:()=>({success:true,meta:q.run(...args)}),
      first:()=>{
        const result=q.get(...args)
        db.exec("UPDATE d07_state SET body=json_set(body,'$.balance',42)")
        return result
      }})}
  }})},e.observer)
  const x=contractFixture(port,e.control)
  assert.equal(await x.start(),'READY')
  assert.equal(await x.tick(slot),'HELD')
  assert.equal(x.calls.length,0)
  assert.ok(e.store.read().pending)
  e.restart()
  assert.equal(e.guard.status().continuous,false)
})
