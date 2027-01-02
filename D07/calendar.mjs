// Model murni dalam ms relatif terhadap H1 00.00 UTC. Tanpa transport.
// Profil dasar sintetis. Semua argumen waktu adalah batas atas kecuali interval minimum.
const minute=60000, day=1440*minute, step=15*minute, cycle=120000
export function check({pages:p, delay, last=-day, wait=0, interval=1445*minute,
                recordingLag=0, lag=0, transit=0, error=0, lost=[], daily=12, total=84, posts=1,
                startOK=true, c1=true, utc=true, final=true, immediate=true}) {
  const trace=[]
  const block=(h,why)=>({result:'BLOCK',h,why,trace})
  if(![1,2].includes(p)||![delay,recordingLag,wait,interval,lag,transit,error,daily,total,posts].every(
      x=>Number.isSafeInteger(x)&&x>=0&&x<=100*day)||!Number.isSafeInteger(last)||
      last>=0||recordingLag>delay||![startOK,c1,utc,final].every(x=>x===true)||
      !Array.isArray(lost)||!Array.from(lost).every(i=>Number.isInteger(i)&&i>=0&&i<196)) return block(0,'INPUT')
  const gap=Math.max(interval,1445*minute)
  if(error>450||lag+transit>300000) return block(1,'CLOCK')
  const bound=lag+transit+error+cycle, end=6*day+645*minute
  let r=null, used=0
  for(let h=1;h<=7;h++) {
    const base=(h-1)*day
    let g=0, sent=false, why='NO_SLOT'
    for(let i=0;i<28;i++){
      const s=base+240*minute+i*step
      if(lost.includes((h-1)*28+i)||s<wait)continue
      if(r){
        if(s<r.ready)continue
        if(g+6>Math.min(12,daily)||used+p+2>Math.min(84,total))return block(r.h,'R_GET')
        g+=p+2; used+=p+2
        trace[r.h-1].verify=s; r=null
        continue
      }
      if(sent||i>=24)continue
      if(s<last+gap){why='INTERVAL';continue}
      if(posts<1)return block(h,'POST')
      if(g+p+8>Math.min(daily,12)||used+p+8>Math.min(total,84))
        return block(h,'B_GET')
      // Eligibility follows the later transaction timestamp. Finality
      // and recording are both offsets from POST, never additive.
      const post=s+bound
      last=post+recordingLag
      if(post+delay>end)return block(h,'H7_LIMIT')
      sent=true
      g+=p+2;used+=p+2
      trace.push({h,slot:s,verify:null,ready:post+delay})
      if(delay===0&&immediate){
        g+=p+1;used+=p+1;trace[h-1].verify=s
      }else r={h,ready:post+delay}
    }
    if(!sent)return block(h,why)
  }
  if(r)return block(r.h,'NO_R')
  return {result:'PASS',trace,used}
}
// Admission is stricter than the best observed trace. Always allow for a
// separate R with a fresh identity and a provider final on the first sweep.
export function admission(plan,state={}) {
  const c=plan.calendar
  if(!c || c.finalFirst!==true || c.burst!==true || c.bounded!==true ||
    ![c.recordingLag,c.worker,c.transit,c.error,c.interval,c.wait,state.last??0,state.wait??0].every(
      n=>Number.isSafeInteger(n)&&n>=0) || typeof c.oneLoss!=='boolean' ||
    c.interval<1445*minute || !Number.isSafeInteger(c.until) ||
    c.until<plan.first+7*day)return {result:'BLOCK',why:'INPUT'}
  const args={recordingLag:c.recordingLag,pages:plan.pages,delay:plan.finalDelay,interval:c.interval,
    last:Math.max(plan.last,state.last??0)-plan.first,
    wait:Math.max(0,Math.max(c.wait,state.wait??0)-plan.first),immediate:false,
    c1:plan.c1Final,utc:plan.resetUTC}
  const ideal=check(args)
  if(ideal.result!=='PASS')return ideal
  const bounded={...args,lag:c.worker,transit:c.transit,error:c.error}
  const normal=check(bounded)
  if(normal.result!=='PASS')return normal
  if(c.oneLoss)for(let i=0;i<196;i++){
    const result=check({...bounded,lost:[i]})
    if(result.result!=='PASS')return {...result,lost:i}
  }
  return normal
}
