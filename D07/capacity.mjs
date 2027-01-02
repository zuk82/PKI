import {fits} from './core.mjs'
import {DAY} from './baseline.mjs'

const integer=n=>Number.isSafeInteger(n)&&n>=0
const old=[[100000,276],[5000000,5824],[100000,2051],[500000000,766976]]
export function simulationCapacity(plan) {
  return Array.isArray(plan)&&plan.length===7&&Array.from(plan).every(row=>
    row?.guaranteed===true && integer(row.arrivals)&&row.arrivals<=56 &&
    integer(row.tail)&&row.tail<=1 && old.every(([limit,cost],i)=>fits(row.other?.[i],limit,cost)))
}

// 56 arrivals, 16 routine controls and 4 emergency units. Rejections cost
// platform work even when no logical unit or D1 query is authorized.
// Duration in milli-GB-s, storage and ingest in bytes.
// 8 accesses, up to 35 intents including failure handling, four clock
// samples per intent, 44 primary checks and 46 control samples. Allow 26
// more samples for faults. A SELECT costs one read, a timestamp UPDATE
// RETURNING costs another two reads and one write on local DO SQLite.
export const guardianLimit=Object.freeze({reads:768,writes:256})
export function stress(before,after) {
  if(![before,after].every(n=>integer(n)&&n<=100000))return null
  const rpc=76+after, door=rpc+before
  const reads=rpc*guardianLimit.reads, writes=rpc*guardianLimit.writes
  return {door,rpc,worker:Math.max(276,door+rpc),reads,writes,
    duration:rpc*15360,ingest:Math.max(766976,door*8192),
    workerCPU:door*8,objectCPU:rpc*250,d1Read:86400,d1Write:7200,
    combinedRead:86400+reads,combinedWrite:7200+writes,
    journal:8192*(7*rpc+2*(20+after))}
}

function room(row,limit,separate,minimum) {
  if(!row || row.guaranteed!==true || !integer(row.arrivals) || row.arrivals<minimum || row.arrivals>56 ||
     !integer(row.tail) || row.tail>1)return false
  const [worker,d1Read,d1Write,ingest]=Array.isArray(row.other)?row.other:[]
  const {rpc,duration,reads,writes}=row
  return fits(worker,100000,limit.worker) && fits(ingest,500000000,limit.ingest) &&
    fits(rpc,100000,limit.rpc) && fits(duration,13000000,limit.duration) &&
    fits(d1Read,5000000,limit.d1Read) && fits(d1Write,100000,limit.d1Write) &&
    fits(reads,5000000,limit.reads) && fits(writes,100000,limit.writes) &&
    (separate || (fits(d1Read+reads,5000000,limit.combinedRead) &&
                  fits(d1Write+writes,100000,limit.combinedWrite)))
}

// A local feasibility result only. Inputs must be bounded upper estimates
// including v2, other apps, migration, exports and administration above PD8.
export function productionCapacity(plan) {
  const e=plan?.envelope
  if(!e || !integer(plan.first) || !integer(e.until) || e.until<plan.first+8*DAY ||
     !['free','sharedBound','trafficBound','cpuMeasured','emergency','storageBound',
       'weekMeasured','adminIncluded','isolated'].every(k=>e[k]===true) ||
     !Array.isArray(e.admin) || e.admin.length!==2 ||
     (e.separateProven!==undefined && typeof e.separateProven!=='boolean') ||
     e.dedicatedBytes>e.d1Bytes || !integer(plan.first+8*DAY) || !simulationCapacity(plan.capacity))return false
  const cost=stress(e.before,e.after)
  if(!cost || cost.journal>16000000 ||
     ![...e.admin].every(row=>room(row,cost,e.separateProven===true,16+4)) ||
     ![...plan.capacity].every(row=>room(row,cost,e.separateProven===true,28)))return false
  for(const [key,limit,extra] of [
    ['scripts',100,2],['cron',5,1],['classes',100,1],['databases',10,1],
    ['d1Bytes',5000000000,8000000],['objectBytes',5000000000,16000000],
    ['dedicatedBytes',500000000,8000000],['queries',1000,384],
    ['internal',1000,385],['external',50,8]
  ])if(!fits(e[key],limit,extra))return false
  // These fields are reserved limits, not observed average consumption.
  // The current plan commits to the stress allowances and has no smaller
  // per-invocation or storage limiter. Reject an underfunded declaration.
  return e.workerMs===cost.workerCPU/cost.door && e.objectMs===cost.objectCPU/cost.rpc &&
    e.logicalQueries===128 && e.adminQueries===128 && e.bodyBytes===131072 &&
    e.journalBytes===16000000 && cost.journal<=e.journalBytes
}
