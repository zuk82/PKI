// Execute the actual Worker entry point with an event-driven clock in workerd.
// CHECKIN and the synthetic identity exist only inside the emulator.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {report} from './worker.mjs';

const config=JSON.parse(readFileSync('daily/wrangler.jsonc'));
const start=Date.parse('2027-01-01');
const schedule=config.triggers.crons.flatMap(cron=>{
  const [minute,hours]=cron.split(' ');
  return hours.split(',').map(hour=>({cron,offset:(Number(hour)*60+Number(minute))*60000}));
}).sort((a,b)=>a.offset-b.offset);
const modules=[
  {type:'ESModule',path:'daily/clock.mjs',contents:`
    import worker from './worker.mjs';
    export default {scheduled(event,env,ctx){
      Date.now=()=>Number(event.scheduledTime);
      return worker.scheduled(event,env,ctx);
    }};
  `},
  {type:'ESModule',path:'daily/worker.mjs'}
];

test('workerd scheduled: OFF, 28 triggers, no duplicate UTC POST, day 8',async()=>{
  const dir=mkdtempSync(tmpdir()+'/scheduled-d04-');
  const posts=[],io=[];
  let mf,day,points=10;
  async function setup(bindings){
    await mf?.dispose();
    mf=new Miniflare(convertV4MiniflareOptions({
      modules,compatibilityDate:config.compatibility_date,d1Databases:['DB'],resourcePersistencePath:dir,
      bindings,
      outboundService(req){
        io.push(req.method);
        assert.equal(req.headers.get('Authorization'),'Bearer synthetic');
        if(req.method==='POST'){
          posts.push(day);
          points+=2;
          return Response.json({ok:true,data:{awarded:true,credits:2}});
        }
        return Response.json({ok:true,data:{balance:points}});
      }
    }));
    return mf.getWorker();
  }
  try{
    let worker=await setup(config.vars);
    const fire=async({cron,offset})=>{
      const scheduledTime=new Date(start+day*86400000+offset);
      assert.equal((await worker.scheduled({scheduledTime,cron})).outcome,'ok');
    };
    day=0;
    await fire(schedule[0]);
    assert.deepEqual(io,[]);
    worker=await setup({MODE:'CHECKIN',DAILY_KEY:'synthetic',FIRST_DAY:'2027-01-01'});
    const db=await mf.getD1Database('DB');
    const schema=readFileSync('daily/schema.sql','utf8');
    await db.batch(schema.split(';').filter(q=>q.trim()).map(q=>db.prepare(q)));
    for(day=0;day<7;day++) for(const slot of schedule) await fire(slot);
    const r=await report(db,()=>start+7*86400000);
    assert.equal(r.matchedPoints,14);
    assert.deepEqual(r.days.map(x=>x.state),Array(7).fill('MATCH'));
    assert.equal(schedule.length*7,28);
    assert.deepEqual(posts,[0,1,2,3,4,5,6]);
    assert.equal(io.length,21);
    await fire(schedule[0]);
    assert.equal(io.length,21);
    console.log('EVIDENCE WORKER OFF=0 triggers=28 GET=14 POST=7 MATCH=7 points=14 day8=0');
  }finally{await mf?.dispose();rmSync(dir,{recursive:true,force:true})}
});
