// Local D05 verification. Run from this directory with Node 24 and Miniflare.
// No runtime secrets, remote bindings, real outbound transport or cron registration.
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {run,report} from './daily/worker.mjs';
const file=name=>readFileSync(name,'utf8');
const cfg=JSON.parse(file('wrangler.off.jsonc'));
assert.equal(process.versions.node.split('.')[0],'24');
assert.deepEqual(cfg.vars,{MODE:'OFF',FIRST_DAY:''});
assert.deepEqual(cfg.triggers,{crons:[]});
assert.equal(cfg.main,'./daily/worker.mjs');
assert.equal(cfg.compatibility_date,'2026-10-01');
assert.equal(cfg.workers_dev,false);
assert.equal(cfg.preview_urls,false);
assert.deepEqual(cfg.routes,[]);
assert(!cfg.route && !cfg.env && !cfg.assets);
assert.equal(cfg.d1_databases.length,1);
assert.equal(cfg.d1_databases[0].binding,'DB');
const root=mkdtempSync(join(tmpdir(),'d05-local-'));
const start=Date.parse('2027-01-01'), day=86400000, slots=[250,330,370,430];
let mf,outbound=0;
const sql=(db,name)=>file(name).split(';').filter(q=>q.trim()).map(q=>db.prepare(q));
const readout=async db=>db.batch(sql(db,'monitor.sql'));
const stop=async db=>db.batch(sql(db,'STOP.sql'));
const names=['DB','Normal','Recovery','Pre','During'];
const boot=async()=>{
  await mf?.dispose();
  mf=new Miniflare(convertV4MiniflareOptions({
    compatibilityDate:cfg.compatibility_date,bindings:cfg.vars,d1Databases:names,resourcePersistencePath:root,
    modules:[{type:'ESModule',path:'daily/worker.mjs',contents:'Date.now=()=>'+(start+250*60000)+';\n'+file(cfg.main)}],
    outboundService(){outbound++;throw Error('denied')}
  }));
};
let ms=start;
const clock=()=>ms;
const empty=()=>({calls:0,sql:0,read:0,written:0});
function add(m,results){
  m.calls++;m.sql+=results.length;
  for(const {meta} of results){
    m.read+=meta.rows_read;m.written+=meta.rows_written;
  }
}
const fields=Object.keys(empty());
function merge(target,current,fn=(a,b)=>a+b){
  for(const k of fields)target[k]=fn(target[k],current[k]);
}
function measure(db,stats){
  const all=async stmt=>{const r=await stmt.all();add(stats,[r]);return r};
  function wrap(stmt){return {stmt,bind:(...a)=>wrap(stmt.bind(...a)),run:()=>all(stmt),
    first:async()=>(await all(stmt)).results[0]??null,all:()=>all(stmt)}}
  return {prepare:q=>wrap(db.prepare(q)),batch:async list=>{
    const results=await db.batch(list.map(x=>x.stmt));add(stats,results);return results;
  }};
}
// In-memory fixture value, never bound to the Worker or a secret store.
const simulate=(DB,fake)=>run({DB,MODE:'CHECKIN',FIRST_DAY:'2027-01-01',DAILY_KEY:'synthetic'},clock,fake);
const ok=data=>Response.json({ok:true,data});
const fail=()=>{ms++;return new Response(null,{status:503})};
async function week(name){
  const db=await mf.getD1Database(name);
  let points=10,gets=0,posts=0,size=0;
  const total=empty(),peak=empty(),maxDay=empty(),views=empty();
  for(let i=0;i<7;i++){
    const one=empty(),sequence=[];
    let today=0;
    for(const slot of slots){
      ms=start+day*i+slot*60000;
      const stats=empty();
      sequence.push(await simulate(measure(db,stats),async(_,opt)=>{
        if(opt.method==='POST'){
          today++;posts++;points+=2;
          return ok({awarded:true,credits:2});
        }
        gets++;
        if(name==='Recovery' && (slot===250 || (slot===330 && today)))return fail();
        return ok({balance:points});
      }));
      merge(peak,stats,Math.max);merge(one,stats);
    }
    assert.equal(today,1);
    assert.deepEqual(sequence,name==='Normal'?['MATCH','DONE','DONE','DONE']:['DEFERRED','DEFERRED','PAUSED','MATCH']);
    merge(maxDay,one,Math.max);merge(total,one);
    const view=await readout(db);
    add(views,view);size=view.at(-1).meta.size_after;
    assert.equal(view[1].results.length,0);
    assert.equal(view[2].results.length,i+1);
    assert.equal(view[2].results.at(-1).state,'MATCH');
  }
  ms=start+7*day;
  const stats=empty();
  let calls=0;
  assert.equal(await simulate(measure(db,stats),()=>{calls++;throw Error()}),'OUTSIDE');
  assert.equal(calls,0);assert.deepEqual(stats,empty());
  const r=await report(db,clock);
  assert.equal(r.matchedPoints,14);assert.equal(r.withdrawable,null);assert.equal(r.received,null);
  console.log('PASS',name,JSON.stringify({events:28,gets,posts,total,peak,maxDay,views,size,H8:'OUTSIDE',matchedPoints:r.matchedPoints,withdrawable:null,received:null}));
}
try{
  await boot();
  const worker=await mf.getWorker();
  const ev=await worker.scheduled({scheduledTime:new Date(start+250*60000)});
  assert.equal(ev.outcome,'ok');
  assert.equal((await mf.dispatchFetch('https://local.invalid/')).status,404);
  let touched=0;
  const trap=()=>{touched++;throw Error('forbidden')};
  for(let i=0;i<7;i++)for(const slot of slots){
    ms=start+i*day+slot*60000;
    assert.equal(await run({...cfg.vars,DB:{prepare:trap}},clock,trap),'OFF');
  }
  assert.equal(touched+outbound,0);
  console.log('PASS OFF 28 calls HTTP=0 D1=0 + workerd local scheduled OFF, inbound 404, outbound=0');
  for(const name of names){
    const db=await mf.getD1Database(name);
    const init=await db.batch(sql(db,'daily/schema.sql'));
    if(name==='DB'){
      const ddl=empty();add(ddl,init);
      console.log('DDL',JSON.stringify(ddl),'bytes',init.at(-1).meta.size_after);
    }
  }
  await week('Normal');await week('Recovery');
  const pre=await mf.getD1Database('Pre'),during=await mf.getD1Database('During');
  await stop(pre);ms=start+slots[0]*60000;
  const methods=[];
  assert.equal(await simulate(during,async(_,opt)=>{
    methods.push(opt.method);await stop(during);return ok({balance:10});
  }),'HELD');
  assert.deepEqual(methods,['GET']);
  const normal=await mf.getD1Database('Normal');
  const history=(await readout(normal))[2].results;
  await stop(normal);
  await boot();ms+=day;
  for(const name of ['Normal','Pre','During']){
    const db=await mf.getD1Database(name);
    const view=await readout(db);
    assert.equal(view[0].results[0].enabled,0);
    if(name==='Normal')assert.deepEqual(view[2].results,history);
    if(name==='During')assert.equal(view[1].results[0].kind,'PRIOR');
    assert.deepEqual(await Promise.all([simulate(db,trap),simulate(db,trap)]),['PAUSED','PAUSED']);
  }
  assert.equal(touched+outbound,0);
  console.log('PASS STOP before init / during GET / after H7, restart + parallel PAUSED, no new HTTP, 7 rows unchanged, PRIOR retained');
}finally{await mf?.dispose()}
