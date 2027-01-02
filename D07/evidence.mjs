// Only sanitized, already authenticated synthetic facts enter this module.
import {DAY,validate,credit,anchorMatches} from './baseline.mjs'
import {fence} from './core.mjs'

export async function importC1(store,fact) {
  if(fact?.authenticated!==true || fact.drained!==true || fact.off!==true ||
    fact.crons!==0 || fact.exclusive!==true || fact.final!==true ||
    !['MATCH','NOT_SENT','REJECTED'].includes(fact.outcome) ||
    !Number.isSafeInteger(fact.last)||fact.last<0||
    !Number.isSafeInteger(fact.balance)||fact.balance<0 ||
    ![fact.subject,fact.digest].every(v=>typeof v==='string'&&/^[a-z0-9_-]{1,64}$/.test(v))||
    !(fact.anchor===null || typeof fact.anchor==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(fact.anchor))||
    (fact.outcome==='MATCH'&&!fact.anchor)) return 'BLOCK'
  const {subject,digest,last,balance,anchor,outcome}=fact
  const legacy={subject,digest,last,balance,anchor,outcome}
  if(fact.anchorFact!==undefined) {
    try {
      const [row]=validate('history',JSON.stringify({subject,version:1,more:false,final:true,
        rows:[fact.anchorFact]}),subject).rows
      if(row.id!==anchor||row.balance_after!==balance||row.time>last||
        row.period!==Math.floor(row.time/DAY)*DAY||
        (outcome==='MATCH' && row.period!==Math.floor(last/DAY)*DAY))return 'BLOCK'
      legacy.anchorFact=Object.fromEntries(Object.keys(row).sort().map(k=>[k,row[k]]))
    } catch {return 'BLOCK'}
  }
  return store.change(s=>{
    if(s.run)return 'BLOCK'
    if(s.legacy){
      if(JSON.stringify(s.legacy)===JSON.stringify(legacy))return 'SAME'
      s.conflict=true
      return 'CONFLICT'
    }
    s.legacy=legacy
    s.seen=anchor?[anchor]:[]
    const day=Math.floor(last/DAY)*DAY
    s.used=['day:'+day,'period:'+day]
    return 'IMPORTED'
  })
}

// Corrections invalidate credit without freeing the transaction for reuse.
export function dispute(store,proof){
  return store.change(s=>{
    if(proof?.authenticated!==true || proof.reviewed!==true || proof.run!==s.run || !s.run)return
    const task=s.tasks.find(t=>t.tx && t.tx===proof.tx)
    if(!task||task.correction)return
    task.correction={previous:task.result,previousPoints:task.points,reason:'DISPUTED'}
    task.result='REVIEW'
    task.points=0
    s.effect??=task.id
    return fence(s,'DISPUTED')
  })
}

const time=n=>Number.isSafeInteger(n)&&n>=0
function ordered(...times){
  return times.every((n,i)=>time(n)&&(!i||times[i-1]<=n))
}
function receipt(a,t,op,phase,now){
  return a?.task===t.id && a.op===op && a.phase===phase && a.consumed===true &&
    a.state==='SEALED' && time(a.seq) && a.seq>0 && time(a.epoch) && !!a.nonce && !!a.owner &&
    ordered(a.day,a.debitAt,a.exposed,a.authorized,a.sent,a.at,now) &&
    a.sent-a.exposed<=1550 && a.at-a.sent<=8000 && a.at<a.day+DAY
}

// Check the aggregate independently of each transaction. seq starts again
// with each run, while used and seen also retain earlier, retired periods.
function consistent(s,access){
  if(!['M11','CONTRACT'].includes(s.profile) || ![1,2].includes(s.pages) ||
     !time(s.epoch) || !time(s.last) || s.seq!==access.length ||
     new Set(s.used).size!==s.used.length || new Set(s.seen).size!==s.seen.length)return false
  const seq=new Set(), nonces=new Set()
  for(const a of access){
    if(!a || !time(a.seq) || !a.seq || a.seq>s.seq || seq.has(a.seq) ||
       !time(a.epoch) || a.epoch>s.epoch || !time(a.day) || a.day%DAY ||
       a.day<s.first || a.day>=s.end || !s.tasks.some(t=>t.id===a.task) ||
       !['identity','history','balance','checkin'].includes(a.op))return false
    seq.add(a.seq)
    if(a.consumed){
      if(!a.nonce||nonces.has(a.nonce))return false
      nonces.add(a.nonce)
    }
  }
  let last
  for(const t of s.tasks){
    const day=access.filter(a=>a.day===t.day)
    if(day.length && (s.daily?.[t.day]?.g!==day.filter(a=>a.op!=='checkin').length ||
       s.daily[t.day].p!==day.filter(a=>a.op==='checkin').length))return false
    if(t.g!==access.filter(a=>a.task===t.id&&a.op!=='checkin').length)return false
    if(!t.tx)continue
    if(!t.observation || (last && last.observed!==t.before))return false
    last=t
  }
  return !last || (s.anchor===last.tx && s.seen.at(-1)===last.tx &&
    s.balance===last.observed && !!s.anchorFact && anchorMatches(last.observation,s.anchorFact))
}

// An R sweep may reuse B's identity only within the same invocation.
// Recheck the bound subject's successful identity and the B prefix, even
// for direct callers that do not have a trusted primary witness.
function identityCovers(s,t,balance,now){
  const rows=Object.values(s.access).filter(a=>a.owner===balance.owner).sort((a,b)=>a.seq-b.seq)
  const id=rows[0], phase=balance.phase
  const reused=phase==='R' && balance.owner===s.access[t.post].owner
  if(!receipt(id,t,'identity',reused?'B':phase,now) || id.status!==200 ||
     id.epoch!==balance.epoch || id.day!==balance.day || id.at>balance.debitAt ||
     balance.at+t.clockError>id.debitAt+90000)return false
  if(phase==='R'){
    const first=s.access[t.history[0]]
    return reused ? first.seq===s.access[t.post].seq+1 :
      id.seq===first.seq-1 && id.at<=first.debitAt && id.debitAt>=t.ready
  }
  const post=s.access[t.post]
  if((post.at??post.sent??post.authorized)+t.clockError>id.debitAt+90000)return false
  const pages=rows.slice(1,rows.indexOf(balance))
  if(pages.length<1 || pages.length>s.pages || id.seq+pages.length+1!==balance.seq)return false
  let prior=id.at
  for(const [i,page] of pages.entries()){
    if(!receipt(page,t,'history','B',now) || page.status!==200 || page.final!==true ||
       page.day!==id.day || page.epoch!==id.epoch || page.debitAt<prior ||
       page.page!==i+1 || (i+1<pages.length && page.more!==true))return false
    prior=page.at
  }
  return prior<=balance.debitAt
}

// Validate the sequence behind a positive projection. The page with the
// candidate row is not necessarily the page that completed the history.
function supported(s,t,now,index) {
  const a=s.access[t.post], tx=t.observation, before=s.access[t.beforeKey], after=s.access[t.balanceKey]
  if(!tx || !a || t.reserve!==0 || s.effect===t.id || s.open===t.post ||
     s.last<tx.time+t.clockError || !time(s.finalDelay) ||
     t.ready<a.exposed+(s.finalDelay?10000+s.finalDelay:0)+t.clockError ||
     t.final!==true || t.phase!=='CLOSED' || t.correction || s.exclusive!==true ||
     !time(s.first) || s.first%DAY || s.end!==s.first+7*DAY ||
     t.day!==s.first+index*DAY || t.id!==s.run+'_'+index || t.day!==a?.day ||
     t.clockError!==(s.profile==='CONTRACT'?s.calendar?.error:0) ||
     !s.used?.includes('day:'+t.day) || !s.used.includes('period:'+t.day) ||
     s.daily?.[t.day]?.p!==1 || s.seen.filter(id=>id===t.tx).length!==1 ||
     s.tasks.filter(v=>v.tx===t.tx).length!==1 ||
     Object.values(s.access).filter(v=>v?.op==='checkin'&&v.day===t.day).length!==1 ||
     tx.subject!==s.subject || tx.kind!=='daily_login' || tx.amount!==2 ||
     a.op!=='checkin' || a.phase!=='B' || a.task!==t.id || a.consumed!==true || !a.nonce ||
     a.debitAt!==t.debitAt || a.authorized!==t.authorized || a.sent!==t.sent ||
     a.notBefore!==t.ready || a.delay!==s.finalDelay || !time(t.ready) ||
     !ordered(t.day,t.debitAt,a.exposed,t.authorized,t.sent??t.authorized,now) ||
     !receipt(before,t,'balance','B',now) || before.status!==200 || before.value!==t.before ||
     before.day!==a.day ||
     before.owner!==a.owner || before.epoch!==a.epoch || before.seq+1!==a.seq || before.at>t.debitAt ||
     !receipt(after,t,'balance','R',now) || after.status!==200 || after.value!==t.observed ||
     !Array.isArray(t.history) || !t.history.length || t.history.length>s.pages)return false
  if(a.state==='SEALED'){
    if(!receipt(a,t,'checkin','B',now))return false
    if(t.result==='MATCH'){
      if(t.award!==true || t.attempt!=='ACK' || a.status!==200)return false
    }else if(a.status!==429 && !(a.status>=500 && a.status<600))return false
  }else if(t.result!=='RECOVERED' || a.state!=='EXPOSED' || a.reconciled!==true ||
           a.at!==undefined || a.status!==undefined || !t.assisted)return false
  if(t.result==='RECOVERED' && (t.award!==undefined || t.attempt!=='UNCERTAIN' ||
     t.attribution!=='direct'))return false
  let source, prior=a.at??a.sent??a.authorized
  for(const [i,k] of t.history.entries()){
    const page=s.access[k]
    if(!receipt(page,t,'history','R',now) || page.status!==200 || page.final!==true ||
       page.owner!==after.owner || page.epoch!==after.epoch || page.day!==after.day ||
       page.seq!==after.seq-t.history.length+i || page.seq<=a.seq || page.page!==i+1 ||
       page.debitAt<prior || page.debitAt<t.ready || (i+1<t.history.length && page.more!==true))return false
    if(page.head!==null)source??=page
    prior=page.at
  }
  if(!identityCovers(s,t,before,now) || !identityCovers(s,t,after,now) ||
     !source?.head || source.at!==t.observedAt || !anchorMatches(tx,source.head) ||
     after.day<t.day || after.debitAt<prior || after.at>=s.end)return false
  const proof={clockError:t.clockError,before:t.before,sent:t.sent,authorized:t.authorized,post:t.post,day:t.day,award:t.award}
  return credit(proof,[tx],t.observed,true,source.at,[])===t.result &&
    proof.attribution===t.attribution && proof.tx===t.tx
}
const unavailable=()=>({status:'NOT_VERIFIED',freshness:'NOT_VERIFIED',providerFreshness:'NOT_VERIFIED',
  points:null,verifiedPoints:null,projectedPoints:null,lastBalance:null})
export function report(s,now,witness={},profile=s?.profile,archive=false){
  if(!time(now)||now>8640000000000000||!Array.isArray(s?.tasks)||s.tasks.length!==7||Array.from(s.tasks).some(t=>!t)||
    !s.access||!Array.isArray(s.used)||!Array.isArray(s.seen))
    return unavailable()
  const access=Object.values(s.access)
  const intact=consistent(s,access) && !access.some(a=>a?.at>now)
  const observations=access.filter(a=>a?.state==='SEALED'&&a.status===200).sort((a,b)=>a.seq-b.seq)
  const balance=observations.findLast(a=>a.op==='balance')
  const history=observations.findLast(a=>a.op==='history')
  const checks=new Map()
  for(const a of observations)for(const f of a.findings??[]){
    const review={reason:f.reason,tx:f.tx,at:a.at,seq:a.seq}
    if(f.reason==='BALANCE_CHANGE')Object.assign(review,{expected:f.expected,observed:a.value})
    checks.set(f.tx,review)
  }
  const results={}, attribution={direct:0,consistent:0,limited:0}
  const used=new Set()
  const legacy=profile==='M11' && s.profile==='M11'
  let points=0,assisted=0,autonomous=0,assistedSuccess=0,projected=0
  const rows=s.tasks.map((t,index)=>{
    let result=t.result
    const recheck=checks.get(t.tx)??null
    if(!archive && t.phase!=='CLOSED' && !s.owner && now>=s.end)
      result=t.attempt==='NONE'?'MISSED':'REVIEW'
    if(t.assisted)assisted++
    const limited=t.attribution==='limited'
    if(limited){
      result='REVIEW'
      attribution.limited++
      if(legacy && intact && !t.correction && t.final && t.observed===t.before+2 &&
         t.observation?.id && !s.seen.includes(t.observation.id) &&
         s.tasks.filter(v=>v.observation?.id===t.observation.id).length===1)projected+=2
    }else if(['MATCH','RECOVERED'].includes(result)){
      if(!intact||!t.tx||used.has(t.tx)||!s.seen.includes(t.tx)||t.points!==2||
        !['direct','consistent'].includes(t.attribution) || !supported(s,t,now,index)) result='NOT_VERIFIED'
      else if(['CHANGED','MISSING_FINAL'].includes(recheck?.reason))result='REVIEW'
      else{
        used.add(t.tx)
        points+=t.points
        attribution[t.attribution]++
        if(t.assisted)assistedSuccess++
        else autonomous++
      }
    }
    results[result]=(results[result]??0)+1
    return {day:t.day,result,assisted:!!t.assisted,tx:t.tx??null,
      historicalResult:t.correction?.previous??t.result,recordedPoints:t.correction?.previousPoints??t.points??null,
      correction:t.correction??null,recheck,observedAt:t.observedAt??null,
      balanceAt:s.access[t.balanceKey]?.at??null,
      recordingExceeded:t.recordingExceeded===true,
      observedBalance:t.observed??null,observedDelta:t.observed===undefined?null:t.observed-t.before,
      verifiedPoints:['MATCH','RECOVERED'].includes(result)?2:0,
      attribution:limited?'limited':['MATCH','RECOVERED'].includes(result)?t.attribution:'NOT_VERIFIED'}
  })
  const posts=access.filter(a=>a?.op==='checkin').length
  const blank='NOT_VERIFIED'
  const count=key=>witness.run===s.run && witness.complete===true &&
    Number.isSafeInteger(witness[key])&&witness[key]>=0?witness[key]:blank
  return {...(!intact?{status:'NOT_VERIFIED'}:{}),source:'LOCAL_PROJECTION',freshness:'NOT_VERIFIED',pilot:s.pilot,mandate:s.mandate,health:s.health,expired:now>=s.end,
    pendingClosure:now>=s.end&&!['STOPPED','COMPLETED'].includes(s.pilot),
    verifiedByAttribution:{direct:2*attribution.direct,consistent:2*attribution.consistent,limited:0},
    rows,results,attribution,profile:legacy?'M11_PROJECTION':'CONTRACT',
    calendarEvidence:s.tasks.some(t=>t.recordingExceeded===true)?'EXCEEDED':'NOT_VERIFIED',
    lastBalance:balance?{value:balance.value,at:balance.at}:null,
    lastHistoryAt:history?.at??null,providerFreshness:'NOT_VERIFIED',
    points,projectedPoints:legacy?projected:null,verifiedPoints:points,credited:used.size,assisted,assistedSuccess,denominator:7,
    pcb09:witness.run===s.run && witness.assistanceComplete===true?autonomous:blank,
    debit:{post:posts,get:access.length-posts},calls:count('calls'),traffic:count('traffic'),
    receipts:count('receipts'),cpu:blank,cost:blank,withdrawable:blank}
}

// The host supplies the pinned ledger, never a caller-provided snapshot.
// Freshness covers this primary read and journal check only.
async function readReport(store,now,witness,archive){
  try{
    return await store.verifiedRead((state,stamp,cutAt)=>{
      if(state.profile!=='CONTRACT'||!time(now)||!stamp ||
         (archive && (!time(cutAt)||cutAt>now)))return unavailable()
      const result=report(state,archive?cutAt:now,witness,'CONTRACT',archive)
      if(result.status==='NOT_VERIFIED'||result.results.NOT_VERIFIED)return unavailable()
      if(archive)return {...result,stamp,cutAt,source:'CUT_ARCHIVE',freshness:'HISTORICAL',
        pilotAtCut:result.pilot,pilot:'STOPPED',mandate:'REVOKED',stopped:true}
      return {...result,stamp,source:'GUARDED_PRIMARY',freshness:'AT_READ'}
    },archive)
  }catch{return unavailable()}
}
export const currentReport=(store,now,witness={})=>readReport(store,now,witness,false)
export const historicalReport=(store,now,witness={})=>readReport(store,now,witness,true)
