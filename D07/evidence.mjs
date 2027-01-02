// Only sanitized, already authenticated synthetic facts enter this module.
import {DAY,validate,credit} from './baseline.mjs'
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
    task.correction={previous:task.result,reason:'DISPUTED'}
    task.result='REVIEW'
    task.points=0
    s.effect??=task.id
    return fence(s,'DISPUTED')
  })
}

// Recheck the stored transaction against the attempt. A result label alone
// cannot establish a reward, even on a restored historical snapshot.
function supported(s,t,now) {
  const a=s.access[t.post], tx=t.observation
  if(!tx || t.final!==true || !Number.isSafeInteger(now) || s.exclusive!==true ||
    tx.subject!==s.subject || tx.kind!=='daily_login' || tx.amount!==2 ||
    !Number.isSafeInteger(t.observedAt) || t.observedAt>now || t.phase!=='CLOSED' ||
    a?.consumed!==true || a.day!==t.day || a.task!==t.id || a.op!=='checkin' || a.authorized!==t.authorized ||
    (t.award===true && (a.state!=='SEALED' || a.status!==200 || t.attempt!=='ACK')) ||
    (t.result==='RECOVERED' && (t.award!==undefined || t.attempt!=='UNCERTAIN' ||
      !(a.reconciled===true || a.state==='SEALED'))))return false
  const proof={clockError:t.clockError,before:t.before,sent:t.sent,authorized:t.authorized,post:t.post,day:t.day,award:t.award}
  return credit(proof,[tx],t.observed,true,t.observedAt,[])===t.result &&
    proof.attribution===t.attribution && proof.tx===t.tx
}
export function report(s,now,witness={},profile=s?.profile){
  if(!s?.tasks || s.tasks.length!==7)return {status:'NOT_VERIFIED'}
  const results={}, attribution={direct:0,consistent:0,limited:0}
  const used=new Set()
  const legacy=profile==='M11' && s.profile==='M11'
  let points=0,assisted=0,autonomous=0,assistedSuccess=0,projected=0
  const rows=s.tasks.map(t=>{
    let result=t.result
    if(t.phase!=='CLOSED' && !s.owner && now>=s.end)
      result=t.attempt==='NONE'?'MISSED':'REVIEW'
    if(t.assisted)assisted++
    const limited=t.attribution==='limited'
    if(limited){
      result='REVIEW'
      attribution.limited++
      if(legacy && !t.correction && t.observed===t.before+2)projected+=2
    }else if(['MATCH','RECOVERED'].includes(result)){
      if(!t.tx||used.has(t.tx)||!s.seen.includes(t.tx)||t.points!==2||
        !['direct','consistent'].includes(t.attribution) || !supported(s,t,now)) result='NOT_VERIFIED'
      else{
        used.add(t.tx)
        points+=t.points
        attribution[t.attribution]++
        if(t.assisted)assistedSuccess++
        else autonomous++
      }
    }
    results[result]=(results[result]??0)+1
    return {day:t.day,result,assisted:!!t.assisted,
      observedBalance:t.observed??null,observedDelta:t.observed===undefined?null:t.observed-t.before,
      verifiedPoints:['MATCH','RECOVERED'].includes(result)?2:0,
      attribution:limited?'limited':['MATCH','RECOVERED'].includes(result)?t.attribution:'NOT_VERIFIED'}
  })
  const access=Object.values(s.access)
  const posts=access.filter(a=>a.op==='checkin').length
  const blank='NOT_VERIFIED'
  const count=key=>witness.run===s.run && witness.complete===true &&
    Number.isSafeInteger(witness[key])&&witness[key]>=0?witness[key]:blank
  return {pilot:s.pilot,mandate:s.mandate,health:s.health,expired:now>=s.end,
    pendingClosure:now>=s.end&&!['STOPPED','COMPLETED'].includes(s.pilot),
    verifiedByAttribution:{direct:2*attribution.direct,consistent:2*attribution.consistent,limited:0},
    rows,results,attribution,profile:legacy?'M11_PROJECTION':'CONTRACT',
    points:points+projected,verifiedPoints:points,credited:used.size,assisted,assistedSuccess,denominator:7,
    pcb09:witness.run===s.run && witness.assistanceComplete===true?autonomous:blank,
    debit:{post:posts,get:access.length-posts},calls:count('calls'),traffic:count('traffic'),
    receipts:count('receipts'),cpu:blank,cost:blank,withdrawable:blank}
}
