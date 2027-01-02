// One atomic versioned aggregate in the dedicated database. Mutators are
// synchronous and pure with respect to external effects. Never retry a write
// whose acknowledgement was lost.
export function ledger(db,observer) {
  const primary = () => db.withSession('first-primary')
  async function primaryRow() {
    try{
      const row=await primary().prepare('SELECT revision,body FROM d07_state WHERE singleton=1').first()
      if(!row)return {version:0,state:{}}
      const state=JSON.parse(row.body)
      // The singleton writer emits canonical JSON. Do not hash a rounded
      // or duplicate-key reconstruction of a different primary body.
      if(JSON.stringify(state)!==row.body)throw Error('noncanonical ledger')
      return {version:row.revision,state}
    }catch(error){
      observer?.fault()
      throw error
    }
  }
  async function read(){
    const row=await primaryRow()
    if(observer && !await observer.check(row))throw Error('ledger mismatch')
    return row
  }
  async function begin(row){
    if(!await observer.begin(row))throw Error('no intent')
  }
  async function confirm(version,body){
    const row=await primaryRow()
    if(row.version!==version+1 || (body && JSON.stringify(row.state)!==body) ||
       !await observer.confirm(row))throw Error('uncertain commit')
  }
  const port={
    read,
    async verifiedRead(project,archive=false){
      if(!observer)throw Error('no journal')
      return observer.verified(await primaryRow(),project,archive)
    },
    async admit(day,release){
      // A new arrival must not race a chain of owner CAS writes for its number.
      const path='$.daily.'+JSON.stringify(String(day))
      const prior=observer?await read():null
      if(observer)await begin(prior)
      const result=await primary().prepare(`
        UPDATE d07_state SET revision=revision+1,
          body=json_set(json_insert(body,?,json('{"g":0,"p":0,"slots":[]}')),
                        ?,coalesce(json_extract(body,?),0)+1)
        WHERE singleton=1 AND json_extract(body,'$.run')=?
          AND json_extract(body,'$.first')=? AND json_extract(body,'$.release')=?
          ${observer?'AND revision=?':''}
        RETURNING json_extract(body,?) AS n
      `).bind(path, path+'.n',path+'.n',
               release.run,release.first,release.release,...(observer?[prior.version]:[]),path+'.n').first()
      if(observer){
        // The admit SQL is a mutation too. Never pin an arbitrary readback
        // merely because its revision advanced by one.
        const expected=prior.state.daily[day]??={g:0,p:0,slots:[]}
        expected.n=(expected.n??0)+1
        if(result?.n!==expected.n)throw Error('uncertain arrival')
        await confirm(prior.version,JSON.stringify(prior.state))
      }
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
        if (new TextEncoder().encode(body).length>(state.profile==='CONTRACT'?131072:1500000)) throw Error('storage')
        if(observer)await begin({version,state:JSON.parse(before)})
        const statement=version===0 ?
          primary().prepare('INSERT OR IGNORE INTO d07_state VALUES(1,1,?)').bind(body) :
          primary().prepare('UPDATE d07_state SET revision=revision+1,body=? WHERE singleton=1 AND revision=?').bind(body,version)
        const ack=await statement.run()
        if (ack.success!==true || ![0,1].includes(ack.meta.changes)) throw Error('unknown commit')
        if (ack.meta.changes===1) {
          if(observer)await confirm(version,body)
          return result
        }
        if(observer)throw Error('unexplained conflict')
      }
      throw Error('contention')
    }
  }
  // Serialize only an individual primary operation and its witness lifecycle.
  // The transport and control dispatch never acquire this queue.
  if(!observer)return port
  return Object.fromEntries(Object.entries(port).map(([name,fn])=>
    [name,(...args)=>observer.serial(()=>fn(...args))]))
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
