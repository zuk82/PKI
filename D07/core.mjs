// One atomic versioned aggregate in the dedicated database. Mutators are
// synchronous and pure with respect to external effects. Never retry a write
// whose acknowledgement was lost.
export function ledger(db) {
  const primary = () => db.withSession('first-primary')
  async function read() {
    const row = await primary().prepare('SELECT revision,body FROM d07_state WHERE singleton=1').first()
    return row ? {version:row.revision, state:JSON.parse(row.body)} : {version:0,state:{}}
  }
  return {
    read,
    async admit(day,release){
      // A new arrival must not race a chain of owner CAS writes for its number.
      const path='$.daily.'+JSON.stringify(String(day))
      const result=await primary().prepare(`
        UPDATE d07_state SET revision=revision+1,
          body=json_set(json_insert(body,?,json('{"g":0,"p":0,"slots":[]}')),
                        ?,coalesce(json_extract(body,?),0)+1)
        WHERE singleton=1 AND json_extract(body,'$.run')=?
          AND json_extract(body,'$.first')=? AND json_extract(body,'$.release')=?
        RETURNING json_extract(body,?) AS n
      `).bind(path, path+'.n',path+'.n',
               release.run,release.first,release.release,path+'.n').first()
      return result?.n
    },
    async change(fn) {
      for (let i=0;i<16;i++) {
        const {version,state}=await read()
        const before=JSON.stringify(state)
        const result=fn(state)
        if (result===undefined) return
        const body=JSON.stringify(state)
        // An idle participant has no write to race with the active owner.
        if(body===before && result?.exit==='IDLE')return result
        if (new TextEncoder().encode(body).length>1500000) throw Error('storage')
        const statement=version===0 ?
          primary().prepare('INSERT OR IGNORE INTO d07_state VALUES(1,1,?)').bind(body) :
          primary().prepare('UPDATE d07_state SET revision=revision+1,body=? WHERE singleton=1 AND revision=?').bind(body,version)
        const ack=await statement.run()
        if (ack.success!==true || ![0,1].includes(ack.meta.changes)) throw Error('unknown commit')
        if (ack.meta.changes===1) return result
      }
      throw Error('contention')
    }
  }
}

export function fits(load,limit,cost) {
  return [load,limit,cost].every(n=>Number.isSafeInteger(n)&&n>=0) &&
    limit>0 && load+cost<=Math.floor(limit*0.8)
}
export function validProof(p,challenge,now,until) {
  return p?.authenticated===true && p.complete===true && p.allowed===true &&
    Object.entries(challenge).every(([key,value])=>p[key]===value) &&
    Number.isSafeInteger(p.measured) && p.measured>=challenge.start && p.measured<=now &&
    Number.isSafeInteger(p.expires) && p.expires>until
}
export function fence(s,reason,terminal=false) {
  if (!s.blocks.includes(reason)) s.blocks.push(reason)
  if (s.pilot!=='STOPPED' && s.pilot!=='COMPLETED') {
    s.pilot=terminal?'STOPPED':'PAUSED'
    s.mandate='REVOKED'
    s.health='QUARANTINED'
  }
  s.epoch++
  s.owner=null
  for(const task of s.tasks) {
    if(task.phase==='ELIGIBLE') task.phase='WAITING'
    if(task.attempt==='PENDING') task.attempt='UNCERTAIN'
  }
  return true
}
export function close(task,outcome) {
  task.phase='CLOSED'
  task.result=outcome
  task.reserve=0
}
export function claim(s,task,keys) {
  if(keys.some(key=>s.used.includes(key)) || s.effect || task.attempt!=='NONE') return false
  s.used.push(...keys)
  s.effect=task.id
  task.phase='IN_PROGRESS'
  task.attempt='PENDING'
  return true
}
