import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {simulator} from './pilot.mjs'
import {ledger} from './core.mjs'
import {DAY,HOUR} from './baseline.mjs'

export const schema=readFileSync(new URL('schema.sql',import.meta.url),'utf8')
export const first=Date.UTC(2030,0,1)
export const slot=first+4*HOUR
export function local(observer) {
  const db=new DatabaseSync(':memory:')
  db.exec(schema)
  return ledger({withSession:()=>({prepare(sql){
    const q=db.prepare(sql)
    return {first:()=>q.get(),bind:(...args)=>({first:()=>q.get(...args),run:()=>({success:true,meta:q.run(...args)})})}
  }})},observer)
}
export function fixture(store=local(),guard){
  const plan={mode:'SYNTHETIC',profile:'M11',run:'demo',subject:'sample',release:'offline',version:8,
    first,pages:1,anchor:null,balance:0,finalDelay:0,last:0,approved:true,c1Final:true,
    oldOff:true,exclusive:true,terms:true,resetUTC:true,archives:true,independentCut:true,
    noReplay:true,free:true,cpuBound:true,identity:true,coverage:true,
    capacity:Array.from({length:7},()=>({other:[79000,3900000,75000,390000000],arrivals:28,tail:1,guaranteed:true}))}
  const health={run:plan.run,subject:plan.subject,release:plan.release,version:8,
    stopped:false,live:true,continuous:true,capacity:true,safeClock:true,missing:0,expires:first+8*DAY}
  const x={plan,health,store,now:first-1000,calls:[],rows:[],balance:0,events:[]}
  const retired=new Set()
  const status=()=>{
    if(!guard)return health
    const view=guard.status()
    return {...health,stopped:health.stopped||view.stopped,continuous:health.continuous&&view.continuous}
  }
  const control={status,retired:run=>retired.has(run),
    retire(run){retired.add(run);return true},cut(run){
    if(run===health.run && !health.stopped) {guard?.interrupt('CONTROL');health.stopped=true;x.events.push(['cut',x.now])}
  },authorize(req){
    x.events.push([req.stage,req.key,x.now])
    return {...req,authenticated:true,complete:health.continuous,allowed:health.live&&!health.stopped,
      version:health.version,measured:x.now,expires:x.now+20000,...x.badProof}
  }}
  function respond(q){
    x.calls.push(q)
    const data={version:1,subject:plan.subject}
    const reply=body=>({status:200,body:JSON.stringify({...data,...body})})
    const override=x.reply?.(q,reply)
    if(override)return override
    if(q.op==='identity')return reply({bound:true})
    if(q.op==='balance')return reply({balance:x.balance})
    if(q.op==='history')return reply({rows:x.rows,more:false,final:true})
    x.balance+=2
    x.rows.unshift({id:'tx'+x.rows.length,subject:plan.subject,period:q.day,time:x.now,
      amount:2,kind:'daily_login',balance_after:x.balance,link:q.key})
    return reply({ok:true,awarded:true,credits:2})
  }
  x.restart=()=>{x.engine=simulator(store,control,()=>x.now,respond,(...args)=>x.hook?.(...args))}
  x.restart()
  x.start=()=>x.engine.start(plan)
  x.tick=(t,delay=0,transit=0)=>{x.now=t+delay+transit;return x.engine.tick(plan,t,t+delay)}
  x.read=async()=>(await store.read()).state
  x.count=op=>x.calls.filter(q=>q.op===op).length
  return x
}

// Synthetic bounds for the offline CONTRACT profile. No operational evidence.
export function contractFixture(store,guardian) {
  const x=fixture(store,guardian)
  const row=()=>({guaranteed:true,arrivals:56,tail:1,other:[79000,3800000,50000,390000000],
    rpc:100,duration:1000,reads:100,writes:100})
  Object.assign(x.plan,{profile:'CONTRACT',capacity:Array.from({length:7},row),
    calendar:{recordingLag:0,worker:250000,transit:50000,error:0,interval:86700000,wait:0,oneLoss:false,
      bounded:true,finalFirst:true,burst:true,until:first+7*DAY},
    envelope:{free:true,sharedBound:true,trafficBound:true,cpuMeasured:true,emergency:true,
      storageBound:true,weekMeasured:true,adminIncluded:true,isolated:true,
      before:1,after:1,until:first+8*DAY,admin:[row(),row()],
      scripts:78,cron:3,classes:79,databases:7,d1Bytes:0,objectBytes:0,dedicatedBytes:0,
      queries:0,internal:0,external:0,workerMs:8,objectMs:250,bodyBytes:131072,
      journalBytes:16000000,logicalQueries:128,adminQueries:128}})
  return x
}
