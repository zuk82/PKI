import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {run,report} from './worker.mjs';

const dir=mkdtempSync(tmpdir()+'/daily-');
let mf,env,ms,points=0,posts=0,reads=0,fault='';
const start=Date.parse('2027-01-01T04:10:00Z');
async function boot(){
  mf=new Miniflare(convertV4MiniflareOptions({
    modules:[{type:'ESModule',path:'daily/worker.mjs',
      contents:'Date.now=()=>'+start+';\n'+readFileSync('daily/worker.mjs','utf8')}],
    compatibilityDate:'2026-10-01',d1Databases:['DB'],resourcePersistencePath:dir,
    bindings:{MODE:'PUBLIC'},
    outboundService(req){
      assert.equal(req.url,'https://digital-baseline.cn/api/v1/credits/leaderboard');
      assert.equal(req.method,'GET');
      assert(!req.headers.has('Authorization'));
      reads++;
      return Response.json({ok:true,data:[{balance:1}]});
    }
  }));
  env={DB:await mf.getD1Database('DB'),MODE:'CHECKIN',FIRST_DAY:'2027-01-01',DAILY_KEY:'fixture'};
  for(const statement of readFileSync('daily/schema.sql','utf8').split(';'))
    if(statement.trim()) await env.DB.prepare(statement).run();
}
async function fake(url,opts){
  assert.equal(opts.redirect,'manual');
  if(opts.method==='POST'){
    assert.equal(url,'https://digital-baseline.cn/api/v1/credits/checkin');
    posts++;
    if(fault==='empty')return Response.json({ok:true,data:{awarded:false,credits:0}});
    points+=2;
    if(fault==='lost')throw Error('timeout');
    if(fault==='drift')points++;
    return Response.json({ok:true,data:{awarded:true,credits:2}});
  }
  if(fault==='limit')return new Response(null,{status:429,headers:{'Retry-After':'5400'}});
  if(fault==='after' && posts)throw Error('timeout');
  return Response.json({ok:true,data:{balance:points}});
}
const tick=()=>run(env,()=>ms,fake);
async function reset(mode){
  await env.DB.batch(['DELETE FROM daily','DELETE FROM pilot'].map(q=>env.DB.prepare(q)));
  fault=mode;posts=points=0;ms=start;
}
try{
  await boot();
  assert.equal((await mf.dispatchFetch('https://example.org')).status,404);
  assert.equal((await (await mf.getWorker()).scheduled({scheduledTime:new Date(start)})).outcome,'ok');
  assert.equal(reads,1);
  assert.equal(await run({}),'OFF');
  for(let i=0;i<7;i++){
    ms=start+i*86400000;
    if(i===2){await mf.dispose();await boot();}
    await Promise.all([tick(),tick(),tick()]);
    assert.equal(posts,i+1);
    assert.equal(await tick(),'DONE');
  }
  const ledger=await report(env.DB,()=>ms);
  assert.equal(ledger.matchedPoints,14);
  assert.equal(ledger.received,null);
  console.log('SYNTHETIC',posts,ledger.matchedPoints);
  ms+=86400000;assert.equal(await tick(),'OUTSIDE');
  await reset('lost');assert.equal(await tick(),'DEFERRED');
  ms+=3600000;assert.equal(await tick(),'REVIEW');
  ms+=86400000;assert.equal(await tick(),'REVIEW');assert.equal(posts,1);
  assert.equal((await report(env.DB,()=>ms)).matchedPoints,0);
  await reset('after');assert.equal(await tick(),'DEFERRED');
  fault='';ms+=3600000;assert.equal(await tick(),'MATCH');assert.equal(posts,1);
  await reset('drift');assert.equal(await tick(),'REVIEW');
  await reset('empty');assert.equal(await tick(),'NO_AWARD');
  await reset('limit');assert.equal(await tick(),'DEFERRED');
  fault='';ms+=3600000;assert.equal(await tick(),'PAUSED');assert.equal(posts,0);
  ms+=86400000;env.DAILY_KEY='different';assert.equal(await tick(),'PAUSED');
  env.DAILY_KEY='fixture';await env.DB.prepare('UPDATE pilot SET enabled=0').run();
  assert.equal(await tick(),'PAUSED');
  console.log('PASS daily');
}finally{await mf?.dispose();rmSync(dir,{recursive:true,force:true});}
