// Only Miniflare loads this in-memory worker. Use real SQLite cursor counters,
// not the number of JS calls or the number of rows returned to the caller.
import {Miniflare,convertV4MiniflareOptions} from 'miniflare'
import {readFileSync,mkdtempDisposableSync} from 'node:fs'
import {guardianLimit} from './capacity.mjs'
import {command} from './guardian.mjs'
import {first,slot,schema} from './fixture.mjs'
import {DAY,SLOT} from './baseline.mjs'
import assert from 'node:assert/strict'

const code=`
import {DurableObject} from 'cloudflare:workers'
import {guardian,journal,witness} from './guardian.mjs'
import {ledger} from './core.mjs'
import {historicalReport} from './evidence.mjs'
import {contractFixture} from './synthetic.mjs'
export class Lab extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    const storage=ctx.storage
    this.j=journal((sql,...args)=>{
      const c=storage.sql.exec(sql,...args)
      const rows=c.toArray()
      this.reads+=c.rowsRead
      this.writes+=c.rowsWritten
      this.queries++
      if(args.length)this.bytes=Math.max(this.bytes,new TextEncoder().encode(args[0]).length)
      return rows
    },()=>storage.sync())
    this.key=crypto.subtle.importKey('raw',new Uint8Array(env.PUBLIC),'Ed25519',false,['verify'])
    this.obs=witness(()=>this.guard,'local')
    this.port=ledger(env.Test,this.obs)
  }
  async run({action,t,pages,packet,parallel=1,advance=false}){
    this.reads=this.writes=this.queries=this.bytes=0
    this.now=t
    this.advance=advance
    this.guard??=guardian(this.j,await this.key,()=>this.advance?++this.now:this.now,this.env.TARGET)
    let status
    if(action==='init'){
      const initial=await this.obs.view({version:0,state:{}})
      this.j.provision({...this.env.TARGET,ledger:initial})
      this.x=contractFixture(this.port,this.guard)
      this.x.plan.pages=pages
      if(pages===2)this.x.reply=(q,reply)=>q.op==='history'?
        reply({rows:q.page===2?this.x.rows:[],more:q.page===1,final:true}):null
      status=await this.x.start()
    }else if(action==='archive'){
      const report=await historicalReport(this.port,t)
      status=report.freshness+' '+report.verifiedPoints
    }else if(packet){
      status=(await this.guard.dispatch(packet)).status
    }else{
      if(!this.x)this.x=contractFixture(this.port,this.guard)
      this.x.restart()
      const out=await Promise.all(Array.from({length:parallel},()=>this.x.tick(t)))
      status=out.join(',')
    }
    return JSON.stringify({status,reads:this.reads,writes:this.writes,queries:this.queries,
      bytes:this.bytes,db:this.ctx.storage.sql.databaseSize,posts:this.x?.count('checkin')})
  }
}
export default {fetch(){return new Response(null,{status:404})}}
`
const source=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const fixture=source('fixture.mjs')
// Omit Node-only local() and schema loader. Always inject the D1 binding.
const synthetic="import {simulator} from './pilot.mjs'\nimport {DAY} from './baseline.mjs'\n"+
  'const first='+first+'\n'+fixture.slice(fixture.indexOf('export function fixture('))
const module=(file,contents=source(file))=>({type:'ESModule',path:'D07/'+file,contents})
export async function sample(pages,full=false){
  using home=mkdtempDisposableSync('./.meter-')
  const keys=await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
  const raw=await crypto.subtle.exportKey('raw',keys.publicKey)
  const target={target:'meter',run:'demo',version:8,epoch:1}
  const options=convertV4MiniflareOptions({
    name:'meter',compatibilityDate:'2026-10-01',d1Databases:['Test'],
    bindings:{PUBLIC:[...new Uint8Array(raw)],TARGET:target},
    durableObjects:{LAB:{className:'Lab',useSQLite:true}},
    modules:[module('meter-worker.mjs',code),module('synthetic.mjs',synthetic),
      ...['pilot','guardian','core','baseline','calendar','capacity','evidence'].map(k=>module(k+'.mjs'))],
    outboundService(){throw Error('offline')}
  })
  options.resourcePersistencePath=home.path
  let mf=new Miniflare(options)
  try{
    const db=await mf.getD1Database('Test')
    await db.prepare(schema).run()
    let ns=await mf.getDurableObjectNamespace('LAB')
    const run=async args=>JSON.parse(await ns.get(ns.idFromName('meter')).run(args))
    const init=await run({action:'init',pages,t:first-1})
    assert.equal(init.status,'READY')
    const normal=await run({t:slot})
    assert.equal(normal.status,'PROCESSED')
    if(!full)return {pages,normal}
    const peak={...normal}, days=[normal.bytes]
    let pair
    for(let i=1;i<196;i++){
      // Inject two simultaneous arrivals on the second day's eligible slot.
      // Their aggregate is reported separately from single RPC samples.
      const current=await run({t:slot+Math.floor(i/28)*DAY+i%28*SLOT,advance:true,parallel:i===29?2:1})
      if(i===29){
        pair=current
        assert.deepEqual(pair.status.split(',').sort(),['IDLE','PROCESSED'])
        continue
      }
      assert.ok(['PROCESSED','IDLE'].includes(current.status),current.status)
      for(const k of ['reads','writes','queries','bytes','db','posts'])peak[k]=Math.max(peak[k],current[k])
      if(i%28===0)days.push(current.bytes)
    }
    assert.equal(peak.posts,7)
    assert.equal(JSON.parse((await db.prepare('SELECT body FROM d07_state').first()).body).balance,14)
    let limit
    for(let n=29;n<=56;n++){
      limit=await run({t:slot+6*DAY+27*SLOT+1000*n,advance:true})
      assert.equal(limit.status,n<56?'IDLE':'LIMIT')
      assert.equal(limit.posts,7)
    }
    let t=first+7*DAY
    const send=async action=>{
      const body=command({...target,action,operation:'halt',message:crypto.randomUUID(),issued:t,expires:t+60000})
      const signature=new Uint8Array(await crypto.subtle.sign('Ed25519',keys.privateKey,new TextEncoder().encode(body)))
      return run({t,packet:{body,signature}})
    }
    for(let i=0;i<16;i++)assert.equal((await send('ROUTINE')).status,'OK')
    const deny=await send('ROUTINE'),stop=await send('STOP')
    assert.equal(deny.status,'DENY')
    assert.equal(stop.status,'CUT_CONFIRMED')
    await mf.dispose()
    mf=new Miniflare(options)
    ns=await mf.getDurableObjectNamespace('LAB')
    t+=90001
    const repeat=await send('STOP')
    assert.equal(repeat.status,'CUT_CONFIRMED')
    const archive=await run({action:'archive',t})
    assert.deepEqual([archive.status,archive.reads,archive.writes],['HISTORICAL 14',1,0])
    for(const result of [peak,limit,deny,stop,repeat,pair,archive]){
      const factor=result===pair?2:1
      assert.ok(result.reads<=factor*guardianLimit.reads && result.writes<=factor*guardianLimit.writes)
    }
    return {pages,normal,peak,days,pair,limit,deny,stop,repeat,archive}
  }finally{await mf.dispose()}
}
