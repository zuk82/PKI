import {fits,validProof,claim,close,fence} from './core.mjs'
import {DAY,HOUR,SLOT,validate,delta,credit} from './baseline.mjs'

const dayOf=t=>Math.floor(t/DAY)*DAY
const safe=n=>Number.isSafeInteger(n)&&n>=0
const check=(ok,msg='UNSAFE')=>{ if(!ok) throw Error(msg) }
const quotas=[[100000,276],[5000000,5824],[100000,2051],[500000000,766976]]
export function capacity(plan) {
  return Array.isArray(plan)&&plan.length===7&&Array.from(plan).every(row=>
    row?.guaranteed===true && safe(row.arrivals)&&row.arrivals<=56 &&
    safe(row.tail)&&row.tail<=1 && quotas.every(([limit,cost],i)=>fits(row.other?.[i],limit,cost)))
}
function counters(s,d) {
  return s.daily[d]??={g:0,p:0,n:0,slots:[]}
}
const totals=s=>s.tasks.reduce((x,t)=>x+t.g,0)
function pending(s) {
  return s.tasks.find(t=>t.id===s.effect && t.phase!=='CLOSED')
}
function review(s,t) {
  close(t,'REVIEW')
  return fence(s,'REVIEW')
}
function settle(s,now) {
  if(s.owner) return
  for(const t of s.tasks) {
    if(t.phase==='CLOSED') continue
    if(t.attempt==='NONE') {
      if(now>=t.day+10*HOUR) close(t,'MISSED')
    } else if(s.pilot==='STOPPED'||now>=s.end-DAY+11*HOUR ||
      t.round>=3||t.reserve<3||Math.max(s.wait,t.ready??0)>s.end-DAY+10*HOUR+3*SLOT) review(s,t)
  }
  if(now>=s.end && s.pilot!=='STOPPED') {
    s.pilot='COMPLETED'
    if(s.mandate==='VALID') s.mandate='EXPIRED'
  }
}
function hold(s,why,terminal=false) {
  if(s.open) {
    const access=s.access[s.open]
    if(access.state==='DEBIT') {
      access.state='VOID'
      if(access.op==='checkin') review(s,pending(s))
      s.open=null
    } else if(!s.blocks.includes('X')) s.blocks.push('X')
  }
  return fence(s,why,terminal)
}
function healthy(s,control,now) {
  const h=control.status()
  return control.retired(s.run)===false && h.live===true && h.continuous===true && h.capacity===true &&
    h.run===s.run && h.release===s.release && h.subject===s.subject &&
    h.version===s.version && !h.stopped && safe(now) && now<s.end &&
    h.stopped===false && h.safeClock===true && safe(h.expires) && h.expires>now && safe(h.missing)
}

// The harness supplies a private synthetic control journal, clock and simulated
// responder. Neither the module nor the Worker has a network transport.
export function simulator(store,control,clock,respond,hook=()=>{}) {
  async function start(plan) {
    if(plan?.mode!=='SYNTHETIC' || !safe(plan.first) || plan.first%DAY ||
      plan.first<=clock() || !safe(plan.first+7*DAY) || !safe(clock()) || !capacity(plan.capacity) ||
      !['approved','c1Final','oldOff','exclusive','terms','resetUTC','archives','independentCut','noReplay','free','cpuBound','identity','coverage'].every(k=>plan[k]===true) ||
      ![plan.run,plan.subject,plan.release].every(x=>typeof x==='string'&&/^[a-z0-9_-]{1,32}$/.test(x)) ||
      (plan.anchor!==null && !/^[a-zA-Z0-9_-]{1,64}$/.test(plan.anchor??'')) || !safe(plan.version)|| ![1,2].includes(plan.pages) || !safe(plan.balance) ||
      !safe(plan.last)|| plan.last>=plan.first || !safe(plan.finalDelay)) return 'OFF'
    return store.change(s=>{
      if(s.conflict)return
      if(s.legacy && (s.legacy.subject!==plan.subject||s.legacy.last!==plan.last||s.legacy.balance!==plan.balance||s.legacy.anchor!==plan.anchor))return
      if(s.run && (s.subject!==plan.subject || s.end>plan.first || s.pilot!=='COMPLETED' ||
          s.blocks.length || s.effect || s.open || s.retired.includes(plan.run))) return
      const end=plan.first+7*DAY
      const candidate={...plan,end}
      if(control.retired(plan.run)!==false || !healthy(candidate,control,clock()) || control.status().expires<end) return
      if(s.run && (plan.archiveConfirmed!==true||s.anchor!==plan.anchor || s.balance!==plan.balance)) return
      Object.assign(s,{...candidate,epoch:(s.epoch??0)+1,pilot:'READY',health:'OK',mandate:'VALID',
        tasks:Array.from({length:7},(_,i)=>({id:plan.run+'_'+i,day:plan.first+i*DAY,
          phase:'WAITING',attempt:'NONE',result:'UNCHECKED',g:0,b:0,round:0,reserve:0})),
        last:Math.max(s.last??0,plan.last),wait:s.wait??0,owner:null,effect:null,open:null,
        access:{},blocks:[],daily:s.daily??{},used:s.used??[],seen:s.seen??[],
        retired:[...(s.retired??[]),plan.run],onlyR:false,seq:0})
      return 'READY'
    })
  }

  async function stop(run) {
    control.cut(run)
    return store.change(s=>{
      if(!s.run||s.run!==run||s.pilot==='STOPPED') return
      hold(s,'STOP',true)
      settle(s,clock())
      return true
    })
  }

  async function resume(proof) {
    return store.change(s=>{
      const now=clock(), t=pending(s)
      if(s.pilot!=='PAUSED'||s.blocks.includes('STOP')||s.effect&&!t ||
        proof?.authenticated!==true||proof.subject!==s.subject||proof.release!==s.release||proof.version!==s.version||proof.owner!==true||proof.review!==true||proof.run!==s.run||proof.epoch!==s.epoch||
        proof.official!==true||proof.drained!==true||proof.coverage!==true||
        proof.expires<=now||!safe(proof.expires)||!safe(proof.wait)||
        !Array.isArray(proof.cleared)||!s.blocks.every(x=>proof.cleared.includes(x)) ||
        (s.blocks.includes('LIMIT')&&dayOf(now)<=s.blockDay) ||
        !healthy(s,control,now)) return
      if(s.open) {
        if(proof.access!==s.open || proof.noHiddenVeto!==true) return
        s.access[s.open].reconciled=true
        s.open=null
      }
      if(t && t.reserve<s.pages+2) {review(s,t);return false}
      s.wait=Math.max(s.wait,proof.wait)
      s.epoch++
      s.until=proof.expires
      s.blocks=[]
      s.pilot='READY'
      s.onlyR=!!s.effect
      for(const task of s.tasks)if(task.phase!=='CLOSED')task.assisted=true
      s.health='OK'
      s.mandate='VALID'
      return true
    })
  }

  async function tick(release,slot) {
    const began=clock(),day=dayOf(began)
    if(release?.mode!=='SYNTHETIC'||!safe(began)||!safe(release.first)||
       day<release.first||day>=release.first+7*DAY) return 'OFF'
    const owner=crypto.randomUUID()
    let job
    try {
      const ordinal=await store.admit(day,release)
      if(!safe(ordinal)||!ordinal){control.cut(release.run);return 'HELD'}
      job=await store.change(s=>{
        if(!s.run || s.run!==release.run || s.first!==release.first || s.release!==release.release) return
        const n=counters(s,day)
        check(n.n>=ordinal)
        const deny=reason=>{hold(s,reason);return {exit:reason}}
        if(control.status().stopped || control.retired(s.run)) {
          hold(s,'STOP',true)
          settle(s,began)
          return {exit:'STOPPED'}
        }
        if(!healthy(s,control,began)||began>=(s.until??s.end)) return deny('CONTROL')
        if(n.n+control.status().missing>=56){
          s.blockDay=day
          return deny('LIMIT')
        }
        if(s.owner && began>=s.lease) {
          s.wait=Math.max(s.wait,s.lease+SLOT)
          return deny('ORPHAN')
        }
        settle(s,began)
        const idle={exit:'IDLE'}
        if(s.owner||!['READY','ACTIVE'].includes(s.pilot)||s.mandate!=='VALID'||
          !safe(slot)||slot%SLOT||slot<day+4*HOUR||slot>=day+11*HOUR||
          began<slot||began-slot>300000||n.slots.includes(slot)||slot<s.wait) return idle
        const r=pending(s),t=r??s.tasks.find(x=>x.day===day)
        if(!t||t.phase==='CLOSED') return idle
        if(r) {
          if(r.reserve<s.pages+2){review(s,r);return idle}
          if(slot<r.ready || n.g+r.reserve>12) return idle
        } else {
          if(s.effect||s.onlyR||slot>=day+10*HOUR||slot<s.last+86700000||n.p||
            t.b>=3||n.g+s.pages+8>12||totals(s)+s.pages+8>84||
            began+120000+s.finalDelay>s.end-DAY+10*HOUR+3*SLOT) return idle
        }
        n.slots.push(slot)
        if(control.status().supplementLate) return {exit:'SKIP'}
        s.owner=owner
        s.lease=began+180000
        s.pilot='ACTIVE'
        if(!r)t.phase='WAITING'
        return {id:t.id,r:!!r,finalDelay:s.finalDelay,epoch:s.epoch,version:s.version,pages:s.pages,
          anchor:s.anchor,balance:s.balance,subject:s.subject}
      })
      if(!job||job.exit) return job?.exit??'OFF'
      const get=s=>s.tasks.find(t=>t.id===job.id)
      let identity=null,phase=job.r?'R':'B',first=true
      const end=()=>Math.min(began+120000,slot+SLOT,day+(phase==='R'?11:10)*HOUR)
      function guard(s,remaining=10000) {
        const now=clock()
        check(s.run===release.run && s.mandate==='VALID' && s.owner===owner && s.epoch===job.epoch && s.pilot==='ACTIVE' &&
          healthy(s,control,now) && s.daily[day].n+control.status().missing<56 &&
          now>=began && now+remaining<Math.min(end(),s.until??s.end,control.status().expires) &&
          (identity===null || now+remaining<=identity+90000))
      }
      async function access(op,page=0,finish=()=>{}) {
        const post=op==='checkin'
        const key=crypto.randomUUID()
        const challenge={key,op,page,owner,run:release.run,release:release.release,
          subject:job.subject,epoch:job.epoch,version:job.version,start:clock()}
        const pre=control.authorize({...challenge,stage:'pre'})
        check(validProof(pre,{...challenge,stage:'pre'},clock(),clock()+10000))
        await store.change(s=>{
          const minimum=op==='identity'?job.pages+2:op==='history'?job.pages-page+2:1
          guard(s,minimum*10000)
          const t=get(s),n=s.daily[day]
          check(!s.open && (op==='identity'||identity!==null))
          if(post) {
            check(t.phase==='ELIGIBLE'&&s.health==='OK'&&!n.p&&n.g+6<=12&&
              totals(s)+6<=84&&clock()>=s.last+86700000&&
              claim(s,t,['day:'+day,'period:'+day]))
            n.p++
            t.post=key
            t.reserve=6
            t.sent=clock()
            s.last=t.sent+10000
          } else {
            check(n.g<12&&totals(s)<84)
            if(phase==='R'){
              check(t.id===s.effect&&t.reserve>0)
              if(first){check(++t.round<=3);t.result='CHECKING'}
              t.reserve--
            } else if(first) check(++t.b<=3)
            t.g++
            n.g++
          }
          s.open=key
          s.access[key]={op,page,task:t.id,day,owner,epoch:s.epoch,seq:++s.seq,state:'DEBIT'}
          return true
        })
        first=false
        await hook('DEBIT',op,key)
        const start=clock()
        const transition=(from,next)=>store.change(s=>{
          guard(s)
          const a=s.access[key]
          check(s.open===key&&a.state===from&&!a.consumed)
          if(post)check(s.effect===job.id && get(s).post===key)
          if(op==='checkin' && next==='EXPOSED') s.last=clock()+10000
          if(next==='EXPOSED') {a.state=next;a.exposed=clock()}
          else {a.consumed=true;a.authorized=clock();a.nonce=request.nonce}
          return true
        })
        await transition('DEBIT','EXPOSED')
        await hook('EXPOSED',op,key)
        const request={...challenge,start,nonce:crypto.randomUUID(),stage:'final'}
        const proof=control.authorize({...request})
        check(validProof(proof,request,clock(),clock()+10000))
        await hook('AUTHORIZED',op,key)
        await transition('EXPOSED','CONSUMED')
        await hook('CONFIRMED',op,key)
        const at=clock()
        check(at>=start && at-start+450<=2000 && proof.expires>at+8000 &&
          control.status().live===true && control.status().stopped===false && control.status().safeClock===true &&
          control.status().continuous===true && control.status().capacity===true &&
          control.status().version===job.version)
        let timer
        const timeout=new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('TIMEOUT')),8000)
        })
        let response
        try {
          response=await Promise.race([respond(Object.freeze({op,page,key,day,task:job.id,phase})),timeout])
        } finally { clearTimeout(timer) }
        const received=clock()
        check(received>=at && received-at<=8000)
        await hook('RESPONSE',op,key)
        check(Number.isInteger(response.status))
        const retry=response.status===429 || (response.status>=500&&response.status<600)
        if(retry)check(response.noVeto===true && safe(response.delay) && response.delay<=Number.MAX_SAFE_INTEGER-clock())
        else check(response.status===200)
        const data=retry?null:validate(op,response.body,job.subject)
        await store.change(s=>{
          guard(s,0)
          const t=get(s),a=s.access[key]
          check(s.open===key&&a.consumed)
          a.state='SEALED'
          a.status=response.status
          a.at=received
          if(post){t.sent=at;s.last=at}
          s.open=null
          if(retry){
            const delay=(phase==='R'?t.round:t.b)>1&&!post?2*SLOT:SLOT
            s.wait=Math.max(s.wait,clock()+Math.max(delay,response.delay))
            if(post){t.attempt='UNCERTAIN';t.ready=Math.max(s.wait,clock()+s.finalDelay)}
            else if(phase==='B')t.phase='DEFERRED'
            s.health='DEGRADED'
            s.owner=null
            settle(s,clock())
          } else finish(s,t,data)
          return true
        })
        if(retry) return null
        return data
      }
      async function sweep() {
        if(identity===null) {
          const sampled=clock()
          if(!await access('identity'))return false
          identity=sampled
        }
        let rows=[],changes,final
        for(let i=1;i<=job.pages;i++){
          const page=await access('history',i)
          if(!page)return false
          rows.push(...page.rows)
          final=page.final
          changes=delta(rows,job.anchor,page.more)
          if(changes!==null)break
        }
        check(changes!==null)
        return !!await access('balance',0,(s,t,v)=>{
          if(phase==='B'){
            check(final && !changes.length && v.balance===job.balance)
            t.before=v.balance
            t.phase='ELIGIBLE'
            s.health='OK'
          } else {
            const outcome=credit(t,changes,v.balance,final,clock(),s.seen)
            s.owner=null
            if(outcome==='WAIT'){
              s.wait=clock()+(t.round===1?SLOT:2*SLOT)
              s.health='DEGRADED'
              settle(s,clock())
              return
            }
            close(t,outcome)
            if(t.tx){
              s.seen.push(t.tx)
              s.anchor=t.tx
              s.balance=v.balance
              s.last=Math.max(s.last,changes[0].time)
              if(t.attribution!=='limited')s.effect=null
            }
            if(s.effect||s.onlyR)fence(s,outcome)
            s.health=outcome==='REVIEW'?'QUARANTINED':s.effect?'DEGRADED':'OK'
          }
        })
      }
      if(!job.r){
        if(!await sweep())return 'DEFERRED'
        if(!await access('checkin',0,(s,t,data)=>{
          t.attempt='ACK'
          t.award=data.awarded
          t.ready=clock()+s.finalDelay
          if(s.finalDelay)s.owner=null
        }))return 'DEFERRED'
        if(job.finalDelay)return 'DEFERRED'
        phase='R'
        first=true
      }
      await sweep()
      return 'PROCESSED'
    } catch {
      if(!job)control.cut(release.run)
      try {
        await store.change(s=>{
          if(s.run!==release.run||s.owner!==owner)return
          if(control.status().stopped)return hold(s,'STOP',true)
          const t=s.tasks.find(t=>t.id===job.id)
          if(t && t.attempt==='NONE' && t.b) s.wait=Math.max(s.wait,clock()+(t.b===1?SLOT:2*SLOT))
          if(t && t.round) s.wait=Math.max(s.wait,clock()+(t.round===1?SLOT:2*SLOT))
          return hold(s,'UNCERTAIN')
        })
      } catch { control.cut(release.run) }
      return 'HELD'
    }
  }
  // Retire externally before any synthetic restore. A stale primary cannot
  // erase this decision. No restore/deploy operation exists in this candidate.
  async function retire(run,proof) {
    await stop(run)
    if(proof?.run!==run || !['authenticated','off','cut','drained','archived']
        .every(k=>proof[k]===true))return false
    return control.retire(run)===true
  }
  return {start,tick,stop,resume,retire,async finalize(){
    return store.change(s=>{
      if(!s.run||clock()<s.end)return
      if(s.owner)hold(s,'ORPHAN')
      settle(s,clock())
      return true
    })
  }}
}
