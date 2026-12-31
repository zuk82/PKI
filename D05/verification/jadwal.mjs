// Exhaustive arithmetic only. No network, runtime configuration or real account.
import assert from 'node:assert/strict';
const day=1440, slots=[250,330], paths=[];
for(let mask=0;mask<128;mask++){
  const times=Array.from({length:7},(_,i)=>i*day+slots[mask>>i&1]);
  paths.push(times);
}
const gaps=t=>t.slice(1).map((v,i)=>v-t[i]);
const ok=t=>gaps(t).every(g=>g>=day);
const period=(t,reset)=>Math.floor((t-reset)/day);
const distinct=(t,r)=>new Set(t.map(s=>period(s,r))).size===7;
const consecutive=(t,r)=>gaps(t.map(s=>period(s,r))).every(g=>g===1);
const rolling=paths.filter(ok).length;
const offsets=slots.flatMap(a=>slots.map(b=>day+b-a));
assert.deepEqual(offsets,[1440,1520,1360,1440]);
assert.equal(rolling,8);
const byReset=Array.from({length:day},(_,r)=>paths.filter(t=>consecutive(t,r)).length);
assert.deepEqual(byReset.map((v,i)=>v<128?i:null).filter(i=>i!==null),Array.from({length:80},(_,i)=>251+i));
assert.equal(paths.filter(t=>distinct(t,300)).length,8);
assert.equal(byReset[300],2);
console.log('UTC nominal. Exactly one successful POST per day, 7 days, no prior cooldown. A=04:10 B=05:30.');
console.log('Minutes AA AB BA BB:',offsets.join(' '));
console.log('Rolling >=1440 min: pass',rolling,'fail',128-rolling);
console.log('Calendar midnight UTC: consecutive 7/7 periods for',byReset[0],'/128 paths.');
console.log('Calendar 05:00 UTC (counterexample): 7 distinct periods for 8/128 paths, consecutive for',byReset[300],'/128.');
console.log('Fixed midnight-equivalent daily reset minute preventing universal fit: 04:11 through 05:30 UTC inclusive (80 of 1440).');
console.log('Same slot, 1 min later on first day: gap',day-1,'min, below 24 h.');
console.log('Conditional model only. No inferred operator reset, DST, actual dispatch delay or account eligibility.');
