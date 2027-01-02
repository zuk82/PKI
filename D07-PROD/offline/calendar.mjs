// Model murni dalam ms relatif terhadap H1 00.00 UTC. Tanpa transport.
// Profil dasar sintetis. Semua argumen waktu adalah batas atas kecuali interval minimum.
import assert from 'node:assert/strict'
const minute=60000, day=1440*minute, step=15*minute, cycle=120000
function check({pages:p, delay, last=-day, wait=0, interval=1445*minute,
                lag=0, error=0, lost=[], daily=12, total=84, posts=1,
                startOK=true, c1=true, utc=true, final=true, immediate=true}) {
  const trace=[]
  const block=(h,why)=>({result:'BLOCK',h,why,trace})
  if(![1,2].includes(p)||![delay,wait,interval,lag,error,daily,total,posts].every(
      x=>Number.isSafeInteger(x)&&x>=0&&x<=100*day)||!Number.isSafeInteger(last)||
      last>=0||!startOK||!c1||!utc||!final) return block(0,'INPUT')
  const gap=Math.max(interval,1445*minute)
  if(error>450||lag>300000) return block(1,'CLOCK')
  const bound=lag+error+cycle, end=6*day+645*minute
  let r=null, used=0
  for(let h=1;h<=7;h++) {
    const base=(h-1)*day
    let g=0, sent=false, why='NO_SLOT'
    for(let i=0;i<28;i++){
      const s=base+240*minute+i*step
      if(lost.includes((h-1)*28+i)||s<wait)continue
      if(r){
        if(s<r.ready)continue
        if(g+p+2>daily||used+p+2>total)return block(r.h,'R_GET')
        g+=p+2; used+=p+2
        trace[r.h-1].verify=s; r=null
        continue
      }
      if(sent||i>=24)continue
      if(s<last+gap){why='INTERVAL';continue}
      if(posts<1)return block(h,'POST')
      if(g+p+8>Math.min(daily,12)||used+p+8>Math.min(total,84))
        return block(h,'B_GET')
      last=s+bound
      if(last+delay>end)return block(h,'H7_LIMIT')
      sent=true
      g+=p+2;used+=p+2
      trace.push({h,slot:s,verify:null})
      if(delay===0&&immediate){
        g+=p+1;used+=p+1;trace[h-1].verify=s
      }else r={h,ready:last+delay}
    }
    if(!sent)return block(h,why)
  }
  if(r)return block(r.h,'NO_R')
  return {result:'PASS',trace,used}
}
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
