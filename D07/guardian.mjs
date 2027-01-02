// Offline control protocol. No listener, D1 binding, secret or provider access.
// The host pins the verification key and the target when the journal is provisioned.
const number=n=>Number.isSafeInteger(n)&&n>=0
const id=s=>typeof s==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s)
const actions=Object.freeze({STOP:2,STATUS:1,RECOVER:1,ROUTINE:16})
const encode=s=>new TextEncoder().encode(s)
const domain='D07-OFFLINE-1'
const unknown=()=>({status:'UNKNOWN'})
export function command({target,run,action,operation,message,version,epoch,issued,expires}){
  return JSON.stringify([domain,target,run,action,operation,message,version,epoch,issued,expires])
}
async function authenticate(packet,key){
  if(!packet || Object.keys(packet).sort().join()!=='body,signature' ||
     typeof packet.body!=='string' || packet.body.length>4000 ||
     !(packet.signature instanceof Uint8Array) || packet.signature.length!==64)return
  const bytes=encode(packet.body)
  if(bytes.length+64>4096)return
  const [tag,target,run,action,operation,message,version,epoch,issued,expires]=JSON.parse(packet.body)
  const p={target,run,action,operation,message,version,epoch,issued,expires}
  if(tag!==domain || ![target,run,action,operation,message].every(id) ||
     operation===message || !Object.hasOwn(actions,action) ||
     ![version,epoch,issued,expires].every(number) || issued>=expires ||
     expires-issued>60000 || command(p)!==packet.body)return
  if(await crypto.subtle.verify('Ed25519',key,packet.signature,bytes))return p
}
export function journal(sql,sync) {
  // sql returns an array of rows on both workerd and Node SQLite.
  return {
    provision({target,run,version,epoch,ledger}){
      if(!id(target)||!id(run)||!number(version)||!number(epoch)||!stamp(ledger))throw Error('invalid binding')
      sql('CREATE TABLE control (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)')
      sql('INSERT INTO control VALUES (1,?)',JSON.stringify({target,run,version,epoch,ledger,
        cut:null,gap:null,pending:false,day:-1,used:{},messages:[],time:0}))
    },
    read(){
      const body=sql('SELECT body FROM control WHERE id=1')[0].body
      const s=JSON.parse(body)
      if(JSON.stringify(s)!==body)throw Error('noncanonical journal')
      if(!stamp(s.ledger)||!id(s.run)||!id(s.target)||!number(s.version)||!number(s.epoch)||
        !number(s.time)||!Number.isInteger(s.day)||!Array.isArray(s.messages)||
        !s.messages.every(id)||new Set(s.messages).size!==s.messages.length||
        !s.used||Array.isArray(s.used)||typeof s.used!=='object'||
        !Object.entries(s.used).every(([k,v])=>Object.hasOwn(actions,k)&&number(v)&&v<=actions[k])||
        typeof s.pending!=='boolean' || !(s.gap===null||id(s.gap)) ||
        !(s.cut===null||(id(s.cut?.operation)&&s.cut.target===s.target&&s.cut.run===s.run&&
          s.cut.epoch===s.epoch&&s.cut.version===s.version&&number(s.cut.at)&&s.cut.at<=s.time)))throw Error('incomplete journal')
      return s
    },
    // An unreadable snapshot may still accept an atomic, one-way veto.
    // Never reconstruct or overwrite the rest of the journal from memory.
    latch(reason){
      const result=sql(`UPDATE control SET body=json_set(body,'$.gap',
        coalesce(json_extract(body,'$.gap'),?)) WHERE id=1 RETURNING id`,reason)
      if(result.length!==1)throw Error('no journal')
    },
    write(s){
      if(sql('UPDATE control SET body=? WHERE id=1 RETURNING id',JSON.stringify(s)).length!==1)
        throw Error('no journal')
    },
    sync
  }
}
const stamp=s=>id(s?.generation)&&number(s.revision)&&typeof s.digest==='string'&&/^[a-f0-9]{64}$/.test(s.digest)
const same=(a,b)=>stamp(b)&&a.generation===b.generation&&a.revision===b.revision&&a.digest===b.digest

export function guardian(db,key,clock,binding){
  let blocked=false, unsaved=null
  function snapshot(){
    const s=db.read()
    if(s.target!==binding.target||s.run!==binding.run)throw Error('journal target')
    return s
  }
  function read(){
    const s=snapshot()
    // A failed latch is only volatile. Reassert it on the first usable
    // snapshot, before either the business or control path may continue.
    if(unsaved){
      if(!s.gap){
        s.gap=unsaved
        db.write(s)
      }
      unsaved=null
    }
    return s
  }
  // A detectable break is sticky. Reconciliation/retirement is out of band.
  function interrupt(reason){
    blocked=true
    unsaved??=reason
    try{
      if(db.latch)db.latch(unsaved)
      else {
        const s=snapshot()
        s.gap??=unsaved
        db.write(s)
      }
      unsaved=null
    }catch{/* no durable claim when storage is unavailable */}
    return false
  }
  // Persist each new high-water mark, merging it into an imminent write
  // when possible. Never use this clock to extend the lifetime of a message.
  function timed(merge=false){
    const s=read(), now=clock()
    if(!number(now)||now<s.time){
      interrupt('CLOCK')
      throw Error('clock rollback')
    }
    if(now>s.time){
      s.time=now
      if(!merge)db.write(s)
    }
    return s
  }
  function status(){
    try{
      const s=timed()
      return {stopped:!!s.cut,continuous:!s.cut&&!blocked&&!s.gap&&!s.pending}
    }catch{
      interrupt('STORAGE')
      return {stopped:false,continuous:false}
    }
  }
  async function dispatch(packet){
    let p
    try{p=await authenticate(packet,key)}catch{}
    if(!p)return {status:'DENY'}
    try{
      // No await between the fresh journal/clock check and the SQLite mutation.
      const s=read(), now=clock()
      if(!number(now)||now<s.time){interrupt('CLOCK');return unknown()}
      if(p.target!==s.target || p.run!==s.run || p.issued>now+5000 || p.expires<=now ||
        s.messages.includes(p.message) || p.version>s.version || p.epoch>s.epoch)
        return {status:'DENY'}
      const ordinary=p.action==='ROUTINE'
      if(ordinary && (s.cut || blocked || s.gap || s.pending ||
         p.version!==s.version || p.epoch!==s.epoch))return {status:'DENY'}
      if(s.cut && p.operation!==s.cut.operation)return {status:'DENY'}
      const day=Math.floor(now/86400000)
      if(day!==s.day){s.day=day;s.used={}}
      const n=s.used[p.action]??0
      if(n>=actions[p.action])return {status:'DENY'}
      s.used[p.action]=n+1
      s.time=now
      s.messages.push(p.message)
      if(p.action==='STOP'&&!s.cut){
        blocked=true
        s.cut={run:s.run,target:s.target,operation:p.operation,at:now,
          version:++s.version,epoch:++s.epoch}
      }
      db.write(s)
      await db.sync()
      const saved=timed()
      if(!saved.messages.includes(p.message))throw Error('missing write')
      if(ordinary)return {status:'OK'}
      if(!s.cut || JSON.stringify(saved.cut)!==JSON.stringify(s.cut))return unknown()
      return {status:'CUT_CONFIRMED',receipt:saved.cut}
    }catch{
      interrupt('STORAGE')
      return unknown()
    }
  }
  let tail=Promise.resolve()
  return {dispatch,status,interrupt,
    serial(fn){
      const result=tail.then(fn)
      tail=result.then(()=>{},()=>{})
      return result
    },
    // Read-only after cut. Never produces a business permit or changes time.
    matchesRun:run=>run===binding.run,
    archive(view){
      const s=snapshot()
      if(!s.cut || s.pending || s.gap || unsaved || !same(s.ledger,view))throw Error('archive unavailable')
      return s.cut.at
    },
    reconcile(view){
      try{
        const s=timed()
        if(s.pending || !same(s.ledger,view))return interrupt('LEDGER')
        return !s.cut && !blocked && !s.gap
      }catch{return interrupt('STORAGE')}
    },
    // Single writer offline bridge. STOP never awaits this writer.
    async begin(view){
      try{
        const s=timed(true)
        if(s.pending || !same(s.ledger,view))return interrupt('LEDGER')
        if(blocked || s.gap || s.cut)return false
        s.pending=true
        db.write(s)
        await db.sync()
        const saved=timed()
        if(!saved.pending || !same(saved.ledger,view))return interrupt('INTENT')
        return !blocked && !saved.cut && !saved.gap
      }catch{return interrupt('STORAGE')}
    },
    async confirm(view){
      try{
        const s=timed(true)
        if(!s.pending || !stamp(view) || view.generation!==s.ledger.generation ||
          view.revision!==s.ledger.revision+1)return interrupt('COMMIT')
        s.pending=false
        s.ledger=view
        db.write(s)
        await db.sync()
        return this.reconcile(view)
      }catch{return interrupt('STORAGE')}
    }
  }
}

// Counters model consumption, separate from the accepted-unit journal.
// A rejected or failed request cannot refund ingress or a dispatched RPC.
export function door(key,dispatch){
  const meter={worker:0,rpc:0,before:0,after:0,uncertain:0}
  return {meter,async send(packet){
    meter.worker++
    let valid
    try{valid=await authenticate(packet,key)}catch{}
    if(!valid){meter.before++;return {status:'DENY'}}
    meter.rpc++
    try{
      const reply=await dispatch(packet)
      if(reply.status==='DENY')meter.after++
      return reply
    }catch{meter.uncertain++;return unknown()}
  }}
}

// Host-side witness for the optional guarded ledger in the offline harness.
export function witness(getGuard,generation){
  const view=async row=>{
    const bytes=await crypto.subtle.digest('SHA-256',encode(JSON.stringify(row.state)))
    const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
    return {generation,revision:row.version,digest}
  }
  function pinned(owner){
    if(getGuard()!==owner){
      getGuard().interrupt('RESTART')
      throw Error('retired guardian')
    }
  }
  async function apply(method,row){
    const owner=getGuard(), stamp=await view(row)
    pinned(owner)
    const result=await owner[method](stamp)
    pinned(owner)
    return result
  }
  return {view,
    serial(fn){
      const owner=getGuard()
      return owner.serial(async()=>{
        pinned(owner)
        try{return await fn()}finally{pinned(owner)}
      })
    },
    fault:()=>getGuard().interrupt('PRIMARY'),
    async verified(row,project,archive){
      const stamp=await view(row)
      if(!getGuard().matchesRun(row.state.run))throw Error('wrong run')
      if(archive===true)return project(row.state,stamp,getGuard().archive(stamp))
      if(!getGuard().reconcile(stamp))throw Error('unverified ledger')
      return project(row.state,stamp)
    },
    check:row=>apply('reconcile',row),
    begin:row=>apply('begin',row),
    confirm:row=>apply('confirm',row)}
}

// Owner-side projection from authenticated, normalized evidence only.
// Receipt delivery, drain and provider revocation are independent facts.
export function shutdown(binding,operation,facts={}){
  const match=f=>f?.authenticated===true && f.run===binding.run &&
    f.target===binding.target && f.operation===operation
  const cut=match(facts.receipt) && number(facts.receipt.at) &&
    number(facts.receipt.epoch) && number(facts.receipt.version)
  const flight=match(facts.activity)&&number(facts.activity.inFlight)&&facts.activity.inFlight>0
  const drained=cut && !flight && match(facts.drain) && facts.drain.epoch===facts.receipt.epoch &&
    facts.drain.complete===true && facts.drain.inFlight===0 && facts.drain.continuations===0
  return {request:'REQUESTED',guard:cut?'CUT_CONFIRMED':'UNKNOWN',
    activity:drained?'DRAINED':flight?'IN_FLIGHT':'UNKNOWN',
    provider:match(facts.provider)&&facts.provider.revoked===true?'REVOKED_PROVIDER':'UNKNOWN'}
}
