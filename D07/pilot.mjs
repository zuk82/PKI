import {admission} from './calendar.mjs'
import {productionCapacity,simulationCapacity} from './capacity.mjs'
import {validProof,claim,close,fence} from './core.mjs'
import {DAY,HOUR,SLOT,validate,delta,credit,verifyAnchor,anchorMatches} from './baseline.mjs'

const dayOf=t=>Math.floor(t/DAY)*DAY
const safe=n=>Number.isSafeInteger(n)&&n>=0
const check=(ok,msg='UNSAFE')=>{ if(!ok) throw Error(msg) }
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
  if(!safe(now)||!safe(s.end)||s.owner)return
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
// Seal a conservative upper bound before exposure. Even if the response
// vanishes, the full authorization + transport window is covered.
function extendReady(t,a,bound) {
  check(safe(bound))
  t.ready=Math.max(t.ready??0,bound)
  a.notBefore=t.ready
}
function intactDeadline(s,t,a) {
  return a?.op==='checkin' && a.task===t.id && safe(t.debitAt) &&
    safe(s.finalDelay) && safe(t.clockError) && a.delay===s.finalDelay && safe(t.ready) &&
    t.ready===a.notBefore && t.ready>=t.debitAt+(a.delay?10000+a.delay:0)+t.clockError
}
function validReady(s,t) {
  const a=s.access[t.post]
  return intactDeadline(s,t,a) &&
    ['EXPOSED','SEALED'].includes(a.state) && safe(a.exposed) &&
    a.exposed>=t.debitAt && t.ready>=a.exposed+(a.delay?10000+a.delay:0)+t.clockError
}
function healthy(s,control,now,h=control.status()) {
  return control.retired(s.run)===false && h.live===true && h.continuous===true && h.capacity===true &&
    h.run===s.run && h.release===s.release && h.subject===s.subject &&
    h.version===s.version && safe(now) && now<s.end &&
    h.stopped===false && h.safeClock===true && safe(h.expires) && h.expires>now && safe(h.missing)
}

// The harness supplies a private synthetic control journal, clock and simulated
// responder. Neither the module nor the Worker has a network transport.
export function simulator(store,control,readClock,respond,hook=()=>{}) {
  function sample(){
    try{
      const value=readClock()
      // UTC dates must also be representable on the ECMAScript time axis.
      return safe(value)&&value<=8640000000000000 ? value : undefined
    }catch{return undefined}
  }
  async function start(plan) {
    const now=sample()
    if(plan?.mode!=='SYNTHETIC' || !safe(plan.first) || plan.first%DAY ||
      plan.first<=now || !safe(plan.first+7*DAY) || !safe(now) || !(plan.profile==='M11'?simulationCapacity(plan.capacity):
        plan.profile==='CONTRACT' && productionCapacity(plan)) ||
      !['approved','c1Final','oldOff','exclusive','terms','resetUTC','archives','independentCut','noReplay','free','cpuBound','identity','coverage'].every(k=>plan[k]===true) ||
      ![plan.run,plan.subject,plan.release].every(x=>typeof x==='string'&&/^[a-z0-9_-]{1,32}$/.test(x)) ||
      (plan.anchor!==null && !/^[a-zA-Z0-9_-]{1,64}$/.test(plan.anchor??'')) || !safe(plan.version)|| ![1,2].includes(plan.pages) || !safe(plan.balance) ||
      !safe(plan.last)|| plan.last>=plan.first || !safe(plan.finalDelay)) return 'OFF'
    return store.change(s=>{
      if(s.conflict)return
      if(!s.run && s.legacy && (s.legacy.subject!==plan.subject||s.legacy.last!==plan.last||s.legacy.balance!==plan.balance||s.legacy.anchor!==plan.anchor))return
      if(s.run && (s.subject!==plan.subject || s.end>plan.first || s.pilot!=='COMPLETED' ||
          s.blocks.length || s.effect || s.open || s.retired.includes(plan.run))) return
      const end=plan.first+7*DAY
      const strict=plan.profile==='CONTRACT'
      if(strict && admission(plan,s).result!=='PASS')return 'OFF'
      const candidate={...plan,end,interval:strict?plan.calendar.interval:86700000,anchorFact:s.anchorFact??s.legacy?.anchorFact??null}
      const observed=sample()
      if(observed<now || observed>=plan.first || control.retired(plan.run)!==false || !healthy(candidate,control,observed) || control.status().expires<end) return
      if(s.run && (plan.archiveConfirmed!==true||s.anchor!==plan.anchor || s.balance!==plan.balance)) return
      Object.assign(s,{...candidate,epoch:(s.epoch??0)+1,pilot:'READY',health:'OK',mandate:'VALID',
        tasks:Array.from({length:7},(_,i)=>({id:plan.run+'_'+i,day:plan.first+i*DAY,
          phase:'WAITING',attempt:'NONE',result:'UNCHECKED',g:0,b:0,round:0,reserve:0})),
        last:Math.max(s.last??0,plan.last),wait:Math.max(s.wait??0,strict?plan.calendar.wait:0),owner:null,effect:null,open:null,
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
      if(control.status().safeClock===true)settle(s,sample())
      return true
    })
  }

  async function resume(proof) {
    return store.change(s=>{
      const now=sample(), t=pending(s)
      if(!safe(now)||s.blocks.includes('CONTRADICTION')||(t&&!validReady(s,t)) || !safe(s.wait) || s.pilot!=='PAUSED'||s.blocks.includes('STOP')||s.effect&&!t ||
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

  async function tick(release,slot,workerAt=slot) {
    const began=sample()
    if(!safe(began))return 'OFF'
    const day=dayOf(began)
    if(release?.mode!=='SYNTHETIC'||!safe(began)||!safe(release.first)||
       day<release.first||day>=release.first+7*DAY) return 'OFF'
    let observed=began
    function clock(){
      const now=sample()
      check(safe(now)&&now>=observed,'CLOCK')
      observed=now
      return now
    }
    const owner=crypto.randomUUID()
    let job,handoff
    try {
      const ordinal=await store.admit(day,release)
      if(!safe(ordinal)||!ordinal){control.cut(release.run);return 'HELD'}
      job=await store.change(s=>{
        if(!s.run || s.run!==release.run || s.first!==release.first || s.release!==release.release) return
        const n=counters(s,day)
        check(n.n>=ordinal)
        const deny=reason=>{hold(s,reason);return {exit:reason}}
        if(s.pilot==='STOPPED')return {exit:'STOPPED'}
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
        const outstanding=pending(s)
        if(!safe(s.interval)||s.interval<86700000 ||
           (s.profile==='CONTRACT' && s.interval!==s.calendar?.interval))return deny('INTERVAL')
        if(!safe(s.wait)||!safe(s.finalDelay)||(!s.owner&&outstanding&&!validReady(s,outstanding)))
          return deny('INVALID_WAIT')
        settle(s,began)
        const idle={exit:'IDLE'}
        if(s.owner||!['READY','ACTIVE'].includes(s.pilot)||s.mandate!=='VALID'||
          !safe(slot)||slot%SLOT||slot<day+4*HOUR||slot>=day+11*HOUR||
          !safe(workerAt)||workerAt<slot||workerAt>began||began-slot>300000||n.slots.includes(slot)||slot<s.wait) return idle
        if(s.profile==='CONTRACT' && (workerAt-slot>s.calendar.worker ||
          began-workerAt>s.calendar.transit))return idle
        const r=pending(s),t=r??s.tasks.find(x=>x.day===day)
        if(!t||t.phase==='CLOSED') return idle
        if(r) {
          if(r.reserve<s.pages+2 || totals(s)+s.pages+2>84 ||
            (day===s.end-DAY && n.g+r.reserve>12)){review(s,r);return idle}
          if(slot<r.ready || n.g+r.reserve>12) return idle
        } else {
          if(s.effect||s.onlyR||slot>=day+10*HOUR||slot<s.last+s.interval||n.p||
            t.b>=3||n.g+s.pages+8>12||totals(s)+s.pages+8>84||
            began+120000+(s.profile==='CONTRACT'?s.calendar.error:0)+s.finalDelay>s.end-DAY+10*HOUR+3*SLOT) return idle
        }
        n.slots.push(slot)
        if(control.status().supplementLate) return {exit:'SKIP'}
        s.owner=owner
        s.lease=began+180000
        s.pilot='ACTIVE'
        if(!r)t.phase='WAITING'
        return {id:t.id,run:s.run,release:s.release,r:!!r,finalDelay:s.finalDelay,epoch:s.epoch,version:s.version,pages:s.pages,interval:s.interval,
          error:s.profile==='CONTRACT'?s.calendar.error:0,
          anchor:s.anchor,balance:s.balance,subject:s.subject}
      })
      if(!job||job.exit) return job?.exit??'OFF'
      const get=s=>s.tasks.find(t=>t.id===job.id)
      let identity=null,phase=job.r?'R':'B',first=true
      const end=()=>Math.min(began+120000,slot+SLOT,day+(phase==='R'?11:10)*HOUR)
      function guard(s,remaining=10000,now=clock(),h={...control.status()},identityThrough=now+remaining) {
        check(s.run===job.run && s.subject===job.subject && s.release===job.release &&
          s.release===release.release && s.version===job.version && now<s.lease &&
          s.interval===job.interval && s.finalDelay===job.finalDelay && safe(s.wait) && now>=s.wait &&
          safe(s.daily[day].n) && s.daily[day].n>=ordinal)
        if(phase==='R')check(validReady(s,get(s)) && now>=get(s).ready && s.effect===job.id)
        check(s.run===release.run && s.mandate==='VALID' && s.owner===owner && s.epoch===job.epoch && s.pilot==='ACTIVE' &&
          healthy(s,control,now,h) && s.daily[day].n+h.missing<56 &&
          now>=began && now+remaining+job.error<Math.min(end(),s.until??s.end,h.expires,s.lease,s.end) &&
          (identity===null || identityThrough+job.error<=identity+90000))
      }
      // Only a sealed POST with an intact effect can yield to a fresh R.
      function defer(s,t,now) {
        check(!s.open && !s.blocks.length && s.effect===t.id && validReady(s,t) &&
          s.access[t.post].state==='SEALED' && t.attempt==='ACK')
        s.owner=null
        const lastSlot=s.end-DAY+10*HOUR+3*SLOT
        if(slot>=lastSlot || now>=lastSlot+300000 || t.reserve<s.pages+2 ||
          totals(s)+s.pages+2>84 || (day===s.end-DAY && s.daily[day].g+t.reserve>12))
          review(s,t)
        settle(s,now)
      }
      const fitsIdentity=(now,count=job.pages+1)=>now+count*10000+job.error<=identity+90000
      async function access(op,page=0,finish=()=>{}) {
        const post=op==='checkin'
        const key=crypto.randomUUID()
        const challenge={key,op,page,owner,run:release.run,release:release.release,
          subject:job.subject,epoch:job.epoch,version:job.version,start:clock()}
        const pre=control.authorize({...challenge,stage:'pre'})
        check(validProof(pre,{...challenge,stage:'pre'},clock(),clock()+10000))
        const debited=await store.change(s=>{
          const now=clock()
          const minimum=op==='identity'?job.pages+2:op==='history'?job.pages-page+2:1
          // A slow seal or page may consume the original margin. A partial
          // read spends its debit but never substitutes for a complete sweep.
          if(phase==='R' && !job.r && !fitsIdentity(now,minimum)){
            // This path only releases the owner. It grants no I/O.
            guard(s,0,now,{...control.status()},identity)
            defer(s,get(s),now)
            return false
          }
          guard(s,minimum*10000,now)
          const t=get(s),n=s.daily[day]
          check(!s.open && (op==='identity'||identity!==null))
          if(post) {
            check(t.phase==='ELIGIBLE'&&s.health==='OK'&&!n.p&&n.g+6<=12&&
              totals(s)+6<=84&&now>=s.last+s.interval&&
              claim(s,t,['day:'+day,'period:'+day]))
            n.p++
            t.post=key
            t.clockError=job.error
            t.reserve=6
            t.debitAt=now
            s.last=t.debitAt+10000+job.error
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
          s.access[key]={op,page,task:t.id,day,owner,phase,epoch:s.epoch,seq:++s.seq,state:'DEBIT',
            debitAt:now}
          if(post) {
            const a=s.access[key]
            a.delay=s.finalDelay
            extendReady(t,a,t.debitAt+(a.delay?10000+a.delay:0)+t.clockError)
          }
          return true
        })
        if(!debited)return null
        first=false
        await hook('DEBIT',op,key)
        const start=clock()
        const transition=(from,next)=>store.change(s=>{
          const a=s.access[key], now=clock()
          check(s.open===key && a.state===from && !a.consumed && a.op===op &&
            a.task===job.id && a.owner===owner && a.epoch===job.epoch && now>=a.debitAt)
          // Only a never-exposed R GET after an acknowledged POST is voidable.
          // All vetoes except identity lifetime still apply. No refund or retry here.
          if(from==='DEBIT' && phase==='R' && !post && identity!==null &&
             !fitsIdentity(now,1) && get(s).attempt==='ACK'){
            guard(s,0,now,{...control.status()},identity)
            check(['exposed','authorized','nonce','sent','at','status'].every(field=>a[field]===undefined))
            a.state='VOID'
            s.open=null
            defer(s,get(s),now)
            return false
          }
          guard(s,10000,now)
          if(post)check(s.effect===job.id && get(s).post===key &&
            (from==='DEBIT'?intactDeadline(s,get(s),a):validReady(s,get(s))))
          if(next==='EXPOSED') {
            a.state=next
            a.exposed=now
            if(post){
              s.last=a.exposed+10000+job.error
              extendReady(get(s),a,a.exposed+(a.delay?10000+a.delay:0)+job.error)
            }
          } else {
            a.consumed=true
            a.authorized=now
            a.nonce=request.nonce
            if(post)get(s).authorized=a.authorized
          }
          return true
        })
        if(!await transition('DEBIT','EXPOSED'))return null
        await hook('EXPOSED',op,key)
        const request={...challenge,start,nonce:crypto.randomUUID(),stage:'final'}
        const proof=control.authorize({...request})
        check(validProof(proof,request,clock(),clock()+10000))
        await hook('AUTHORIZED',op,key)
        await transition('EXPOSED','CONSUMED')
        await hook('CONFIRMED',op,key)
        // Read the latest primary after consumption, including concurrent
        // arrivals. From the last control snapshot to respond there is no await.
        const {state:current}=await store.read()
        const a=current.access[key]
        check(current.open===key && a.state==='EXPOSED' && a.consumed===true &&
          a.owner===owner && a.task===job.id && a.op===op && a.page===page &&
          a.epoch===job.epoch && a.nonce===request.nonce && !current.blocks.length)
        if(post)check(current.effect===job.id && get(current).post===key &&
          validReady(current,get(current)) && current.health==='OK')
        const message=Object.freeze({op,page,key,day,task:job.id,phase})
        let timer
        const timeout=new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('TIMEOUT')),8000)
        })
        let response,at
        try {
          const snapshot={...control.status()}
          at=clock()
          guard(current,8000,at,snapshot)
          check(safe(start) && at>=a.authorized && a.authorized>=a.exposed && a.exposed>=start &&
            at-start+450<=2000 && validProof(proof,request,at,at+8000))
          if(post)handoff={key,at}
          response=await Promise.race([respond(message),timeout])
        } finally { clearTimeout(timer) }
        const received=clock()
        check(received>=at && received-at<=8000)
        await hook('RESPONSE',op,key)
        check(Number.isInteger(response.status))
        const retry=response.status===429 || (response.status>=500&&response.status<600)
        if(retry)check(response.noVeto===true && safe(response.delay) && response.delay<=Number.MAX_SAFE_INTEGER-clock())
        else check(response.status===200)
        const data=retry?null:validate(op,response.body,job.subject)
        const sealed=await store.change(s=>{
          // A verified response may wait for a local write past identity
          // expiry. Require coverage through receipt and all other live vetoes.
          const now=clock()
          check(now>=received)
          guard(s,0,now,{...control.status()},received)
          const t=get(s),a=s.access[key]
          check(s.open===key&&a.consumed&&(!post||validReady(s,t)))
          a.state='SEALED'
          a.status=response.status
          a.sent=at
          a.at=received
          if(post){t.sent=at;s.last=at+job.error;extendReady(t,a,now+job.error+s.finalDelay)}
          s.open=null
          if(retry){
            const delay=(phase==='R'?t.round:t.b)>1&&!post?2*SLOT:SLOT
            s.wait=Math.max(s.wait,now+job.error+Math.max(delay,response.delay))
            if(post){t.attempt='UNCERTAIN';extendReady(t,a,s.wait)}
            else if(phase==='B')t.phase='DEFERRED'
            s.health='DEGRADED'
            s.owner=null
            settle(s,now)
          } else {
            finish(s,t,data,key,now)
            // Preserve the receipt and the reason for the veto in one CAS.
            // Do not replace the original credit or silently clear X.
            if(a.findings?.length){
              s.open=key
              const conflict=a.findings.some(f=>['CHANGED','MISSING_FINAL'].includes(f.reason))
              hold(s,conflict?'CONTRADICTION':'RECHECK')
              return 'HELD'
            }
            if(post && s.owner===null)return 'YIELD'
          }
          return true
        })
        if(sealed==='HELD')throw Error('evidence recheck')
        if(retry || sealed==='YIELD') return null
        return data
      }
      async function sweep() {
        if(identity===null) {
          const sampled=clock()
          if(!await access('identity'))return false
          identity=sampled
        }
        let rows=[],changes,final=true
        const history=[]
        for(let i=1;i<=job.pages;i++){
          const page=await access('history',i,(s,t,data,key)=>{
            // Bind each page to its own receipt. Repeated CAS callbacks replace
            // the same entry; later pages never move the first row's deadline.
            history[i-1]=key
            const a=s.access[key]
            a.final=data.final
            a.more=data.more
            a.head=data.rows[0]??null
            const row=data.rows.find(r=>r.id===job.anchor)
            // Validate the ordered prefix independently before using absence
            // as evidence. Never infer removal from a timeout or partial tail.
            const prefix=rows.concat(data.rows)
            const prior=s.tasks.filter(v=>v.tx)
            if(prior.length){
              delta(prefix,null,data.more,null)
              const complete=final && data.final
              const findings=[]
              for(const previous of prior){
                const seen=data.rows.find(r=>r.id===previous.tx)
                if(seen && !anchorMatches(seen,previous.observation))
                  findings.push({tx:previous.tx,reason:complete?'CHANGED':'INCOMPLETE',row:seen})
              }
              if(complete && !data.more){
                // Only a final, complete tail supports negative evidence.
                for(const previous of prior)
                  if(!prefix.some(r=>r.id===previous.tx))
                    findings.push({tx:previous.tx,reason:'MISSING_FINAL'})
              }else if(!row && job.anchor && (!data.more||i===job.pages)){
                findings.push({tx:job.anchor,reason:'INCOMPLETE'})
              }
              if(findings.length){
                a.findings=findings
                return
              }
            }
            if(row)check(verifyAnchor(row,s),'ANCHOR')
            // Include page boundaries. Keep rows stable across CAS retries and
            // pin a minimal C1 anchor only after the whole prefix passes.
            changes=delta(rows.concat(data.rows),job.anchor,data.more,s.anchorFact??row)
            if(row)s.anchorFact??=row
          })
          if(!page)return false
          final=final && page.final
          if(changes!==null)break
          rows.push(...page.rows)
        }
        check(changes!==null)
        return !!await access('balance',0,(s,t,v,key,now)=>{
          const balance=s.access[key]
          balance.value=v.balance
          if(phase==='B'){
            if(v.balance!==job.balance && job.anchor){
              balance.findings=[{tx:job.anchor,reason:'BALANCE_CHANGE',expected:job.balance}]
              return
            }
            check(final && !changes.length && v.balance===job.balance)
            t.before=v.balance
            t.beforeKey=key
            t.phase='ELIGIBLE'
            s.health='OK'
          } else {
            t.observed=v.balance
            t.history=history
            t.balanceKey=key
            const source=history.find(k=>s.access[k].head!==null)
            const receipt=source?s.access[source].at:balance.at
            check(receipt<=balance.at)
            const outcome=credit(t,changes,v.balance,final,receipt,s.seen)
            s.owner=null
            if(outcome==='WAIT'){
              s.wait=Math.max(s.wait,now+job.error+(t.round===1?SLOT:2*SLOT))
              s.health='DEGRADED'
              settle(s,now)
              return
            }
            close(t,outcome)
            if(t.tx){
              s.seen.push(t.tx)
              s.anchor=t.tx
              s.anchorFact=changes[0]
              s.balance=v.balance
              s.last=Math.max(s.last,changes[0].time+job.error)
              if(s.profile==='CONTRACT' && safe(t.sent) && changes[0].time>t.sent+s.calendar.recordingLag)
                t.recordingExceeded=true
              if(t.attribution!=='limited')s.effect=null
            }
            if(s.effect||s.onlyR)fence(s,outcome)
            s.health=outcome==='REVIEW'?'QUARANTINED':s.effect?'DEGRADED':'OK'
          }
        })
      }
      if(!job.r){
        if(!await sweep())return 'DEFERRED'
        if(!await access('checkin',0,(s,t,data,key,now)=>{
          t.attempt='ACK'
          t.award=data.awarded
          if(s.finalDelay || job.error || !fitsIdentity(now))defer(s,t,now)
        }))return 'DEFERRED'
        phase='R'
        first=true
      }
      return await sweep()?'PROCESSED':'DEFERRED'
    } catch (error) {
      // A known cut already vetoes this stale tick. Do not turn it into
      // a new storage gap and thereby invalidate a verified archive.
      if(!job){
        if(!control.status().stopped)control.cut(release.run)
        return 'HELD'
      }
      try {
        await store.change(s=>{
          if(s.run!==release.run||s.owner!==owner)return
          if(control.status().stopped)return hold(s,'STOP',true)
          if(s.daily[day].n+control.status().missing>=56) {
            s.blockDay=day
            return hold(s,'LIMIT')
          }
          const t=s.tasks.find(t=>t.id===job.id)
          // Preserve actual call time if this owner survives a response
          // fault. A true crash may leave only the authorization lower bound.
          if(handoff && t?.post===handoff.key && s.open===handoff.key){
            t.sent=handoff.at
            s.access[t.post].sent=handoff.at
          }
          const latest=sample()
          if(safe(latest)&&latest>observed)observed=latest
          if(t && t.attempt==='NONE' && t.b) s.wait=Math.max(s.wait,observed+(t.b===1?SLOT:2*SLOT))
          if(t && t.round) s.wait=Math.max(s.wait,observed+(t.round===1?SLOT:2*SLOT))
          return hold(s,error?.message==='ANCHOR'?'ANCHOR':'UNCERTAIN')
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
      const now=sample()
      if(!s.run||!safe(now)||!safe(s.end)||now<s.end||now<s.last||
         control.status().safeClock!==true||s.pilot==='COMPLETED')return
      if(s.owner)hold(s,'ORPHAN')
      settle(s,now)
      return true
    })
  }}
}
