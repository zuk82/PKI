import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {contractFixture,slot,local} from './fixture.mjs'
import {command,journal,guardian,witness} from './guardian.mjs'

const keys=await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
const target={target:'local',run:'demo',version:8,epoch:1}
export async function setup(make=local){
  const sql=new DatabaseSync(':memory:')
  const j=journal((q,...args)=>sql.prepare(q).all(...args),async()=>{})
  const e={j,now:slot}
  e.obs=witness(()=>e.guard,'gen')
  j.provision({...target,ledger:await e.obs.view({version:0,state:{}})})
  e.restart=()=>{e.guard=guardian(j,keys.publicKey,()=>e.now,target);e.x?.restart()}
  e.restart()
  const control={status:()=>e.guard.status(),interrupt:r=>e.guard.interrupt(r)}
  e.x=contractFixture(make(e.obs),control)
  assert.equal(await e.x.start(),'READY')
  e.send=async(action='ROUTINE')=>{
    const body=command({...target,action,operation:'op',message:crypto.randomUUID(),
      issued:e.now,expires:e.now+60000})
    const signature=new Uint8Array(await crypto.subtle.sign('Ed25519',keys.privateKey,new TextEncoder().encode(body)))
    return e.guard.dispatch({body,signature})
  }
  return e
}
