import assert from 'node:assert/strict'
import {check} from '../../D07/calendar.mjs'
const minute=60000,day=1440*minute
for(const pages of [1,2]){
  for(const minutes of [0,300,313,314,315,360,720]){
    const a={pages,delay:minutes*minute}
    const b=check(a)
    assert.equal(b.result,minutes<=313?'PASS':'BLOCK')
    if(minutes>313)assert.equal(b.h,pages===2&&minutes===720?2:pages===2&&minutes===360?5:7)
    else{
      assert.equal(b.trace.length,7)
      assert.equal(b.trace[6].slot,6*day+330*minute)
      assert.equal(b.used,7*(2*pages+(minutes?4:3)))
    }
    console.log(pages,minutes,b.result,b.h??'-',b.why??'-')
  }
  const test=(changes,want)=>{const b=check({pages,delay:300*minute,...changes})
    assert.equal(b.why??b.result,want,JSON.stringify(changes))}
  for(const bad of [{startOK:false},{c1:false},{utc:false},{final:false},{last:0},{delay:NaN}])
    test(bad,'INPUT')
  test({lag:300000,error:450},'PASS')
  test({lag:300001},'CLOCK')
  test({error:451},'CLOCK')
  test({delay:313*minute,error:1},'H7_LIMIT')
  test({delay:313*minute,lag:1},'H7_LIMIT')
  test({lost:[0]},'H7_LIMIT')
  test({lost:[195],delay:313*minute},'NO_R')
  test({last:-day+240*minute},'H7_LIMIT')
  test({wait:255*minute,delay:298*minute},'PASS')
  test({wait:255*minute,delay:298*minute+1},'H7_LIMIT')
  test({daily:pages+7},'B_GET')
  test({daily:pages+8},'PASS')
  test({total:6*(2*pages+4)+pages+7},'B_GET')
  test({posts:0},'POST')
  test({interval:1460*minute},pages===2?'B_GET':'H7_LIMIT')
  test({delay:0,immediate:false},'PASS')
}
const cross=check({pages:1,delay:720*minute})
assert.equal(cross.trace[0].verify,day+240*minute)
assert.equal(check({pages:2,delay:720*minute}).why,'B_GET')
console.log('calendar checks OK')

// FIX-005. Posting and finality are offsets from the same POST.
// For this profile the 45-minute daily shift is sustainable. The
// following grid step (60 minutes) misses the H7 posting cutoff.
for(const pages of [1,2]){
  const profile={pages,delay:60*minute,lag:250000,transit:50000,immediate:false}
  const boundary=33*minute
  for(const offset of [-1,0,1]){
    const result=check({...profile,recordingLag:boundary+offset})
    assert.equal(result.result,offset>0?'BLOCK':'PASS')
    if(offset>0)assert.equal(result.h,7)
    else assert.equal(result.trace[6].slot,6*day+510*minute)
  }
  const late=check({...profile,recordingLag:60*minute})
  assert.equal(late.h,6)
  assert.equal(check({...profile,recordingLag:60*minute+1}).why,'INPUT')
  console.log('RF-A02',pages,'threshold ms',boundary,'late blocked H'+late.h)
}
