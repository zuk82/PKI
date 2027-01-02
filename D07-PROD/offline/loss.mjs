// Actual SQLite simulation. One independent seven-day run per omitted slot.
import assert from 'node:assert/strict'
import {fixture,slot} from '../../D07/fixture.mjs'
import {DAY,SLOT} from '../../D07/baseline.mjs'
async function pilot(pages, minutes, lost, late=0){
  const x=fixture()
  Object.assign(x.plan,{pages,finalDelay:minutes*60000})
  if(pages===2)x.reply=(q,reply)=>q.op==='history'?
    reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
  assert.equal(await x.start(),'READY')
  for(let i=0;i<196;i++){
    if(i===lost)continue
    x.restart()
    await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT,i===0?late:0)
  }
  const s=await x.read()
  assert.ok(x.count('checkin')<=7)
  assert.equal(await x.tick(x.plan.first+7*DAY),'OFF')
  return s.tasks.filter(t=>t.result==='MATCH').length
}
for(const pages of [1,2]){
  for(const late of [300000,300001]){
    const matches=await pilot(pages,300,-1,late)
    console.log({pages,late,matches})
    assert.equal(matches,late===300000?7:6)
  }
  for(const minutes of [298,299,313]){
    const failed=[]
    for(let i=0;i<196;i++)if(await pilot(pages,minutes,i)!==7)failed.push(i)
    console.log({pages,minutes,pass:196-failed.length,failed})
    assert.deepEqual(failed,minutes===298?[]:[0,29,58,87,116,145,174,...(minutes===313?[195]:[])])
    if(minutes===299)assert.ok(!failed.includes(195))
  }
}
