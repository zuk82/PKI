// Closed synthetic contracts. No URL, binding, credentials or IO in this module.
export const DAY=86400000, SLOT=900000, HOUR=3600000
export const operations=Object.freeze(['identity','history','balance','checkin'])
const requireFact=ok=>{if(!ok) throw Error('invalid evidence')}
const integer=n=>Number.isSafeInteger(n)&&n>=0
const id=x=>typeof x==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(x)
export function parse(raw) {
  requireFact(typeof raw==='string' && new TextEncoder().encode(raw).length<=65536)
  // Inspect original object keys before JSON.parse can overwrite duplicates.
  const stack=[]
  for(const [token] of raw.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}\[\]]/g)) {
    if(token==='{' || token==='[') stack.push(new Set())
    else if(token==='}' || token===']') stack.pop()
    else if(token.endsWith(':')) {
      const key=JSON.parse(token.slice(0,-1))
      requireFact(!stack.at(-1).has(key))
      stack.at(-1).add(key)
    }
    requireFact(stack.length<=8)
  }
  // All provider numbers have one wire form. Inspect the original primitive,
  // never infer precision from the rounded Number. Older runtimes fail closed.
  return JSON.parse(raw,(_,value,context)=>{
    if(typeof value==='number')
      requireFact(integer(value) && context?.source===String(value))
    return value
  })
}
function fields(value,keys) {
  requireFact(value && Object.keys(value).sort().join(' ')===keys.split(' ').sort().join(' '))
}
export function validate(op,raw,subject) {
  const v=parse(raw)
  requireFact(v.subject===subject && v.version===1)
  const keys='subject version '
  if(op==='identity') {
    fields(v,keys+'bound')
    requireFact(v.bound===true)
  } else if(op==='balance') {
    fields(v,keys+'balance')
    requireFact(integer(v.balance))
  } else if(op==='checkin') {
    fields(v,keys+'ok awarded credits')
    requireFact(v.ok===true && ((v.awarded===true && v.credits===2)||(v.awarded===false && v.credits===0)))
  } else {
    fields(v,keys+'rows more final')
    requireFact(op==='history' && Array.isArray(v.rows) && v.rows.length<=20 &&
      typeof v.more==='boolean' && typeof v.final==='boolean')
    for(const r of v.rows) {
      fields(r,'id subject period kind amount balance_after time link')
      requireFact(id(r.id) && r.subject===subject && r.kind==='daily_login' && integer(r.time) &&
        integer(r.period) && r.amount===2 && integer(r.balance_after) && (r.link===null || id(r.link)))
    }
  }
  return v
}
// Newest first. A complete tail or a known anchor is mandatory.
const transactionFields=['id','subject','period','kind','amount','balance_after','time','link']
export function anchorMatches(row,prior) {
  return transactionFields.every(k=>row[k]===prior[k])
}

// A minimal C1 import has no exact transaction timestamp or link. Check
// all available facts, then pin the first complete observation in the ledger.
export function verifyAnchor(row,s) {
  if(row.subject!==s.subject || row.balance_after!==s.balance || row.id!==s.anchor ||
    row.period!==Math.floor(row.time/DAY)*DAY) return false
  if(s.anchorFact) return anchorMatches(row,s.anchorFact)
  const c=s.legacy
  return c?.anchor===row.id && c.balance===row.balance_after && row.time<=c.last &&
    (c.outcome!=='MATCH'||row.period===Math.floor(c.last/DAY)*DAY)
}
export function delta(rows,anchor,more,prior) {
  // Validate the entire received prefix, including the tail behind the anchor.
  // No trusted tie-breaker exists. Never sort away a provider contradiction.
  const ids=new Set()
  let previous=Infinity
  for(const row of rows) {
    requireFact(integer(row.time) && row.time<previous && !ids.has(row.id))
    previous=row.time
    ids.add(row.id)
  }
  const index=rows.findIndex(r=>r.id===anchor)
  if(index>=0) {
    requireFact(prior && anchorMatches(rows[index],prior))
    return rows.slice(0,index)
  }
  if(more) return null
  requireFact(anchor===null)
  return rows
}
export function credit(task,rows,balance,final,receivedAt,seen) {
  if(!rows.length && balance===task.before) {
    if(!final) return 'WAIT'
    return task.award===false?'NO_AWARD':'REVIEW'
  }
  const [tx]=rows
  // The offline clock and provider use the same integer millisecond axis.
  // Without recorded handoff, only a matching direct link can bridge the gap.
  const earliest=integer(task.sent)?task.sent:task.authorized
  if(rows.length!==1 || !integer(task.clockError) || !integer(earliest) || !integer(receivedAt) ||
    !id(tx.id) || !integer(tx.time) || !integer(task.before) || !integer(balance) ||
    !integer(task.day) || !id(task.post) || !integer(task.authorized) ||
    earliest<task.authorized || !integer(tx.period) || tx.amount!==2 ||
    (!integer(task.sent) && tx.link!==task.post) || seen.includes(tx.id) || tx.period!==task.day ||
    tx.time<earliest || tx.time>receivedAt ||
    (tx.link===null && (tx.time<earliest+task.clockError || tx.time+task.clockError>receivedAt)) || tx.time>=task.day+DAY ||
    task.award===false || balance!==task.before+2 || tx.balance_after!==balance ||
    (tx.link!==null && tx.link!==task.post)) return 'REVIEW'
  if(!final) return 'WAIT'
  task.attribution=tx.link?'direct':task.award===true?'consistent':'limited'
  task.observation={...tx}
  task.final=final
  task.observedAt=receivedAt
  if(task.attribution==='limited')return 'REVIEW'
  task.tx=tx.id
  task.points=tx.amount
  return task.award?'MATCH':'RECOVERED'
}
