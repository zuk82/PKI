// Node 24. All HTTP is synthetic. Only the disposable Miniflare databases are reset.
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {run,report} from './worker.mjs';

export const DAY=86_400_000, HOUR=3_600_000, START=Date.parse('2027-01-01');
export const first=START+4*HOUR+600_000;
export const response=data=>Response.json({ok:true,data});
export const balance=value=>response({balance:value});
export const failure=(status,retry)=>new Response(null,{status,
  headers:retry==null?{}:{'Retry-After':retry}});
const schema=readFileSync('daily/schema.sql','utf8');
const fresh=()=>({calls:0,statements:0,rows_read:0,rows_written:0});

// Intercept the SQL text and bindings, including statements inside D1.batch.
// A lost receipt throws only AFTER the real persistent transaction completed.
function instrument(db,h) {
  async function execute(items,batch=false) {
    const fault=h.fault;
    const hit=fault && items.some(({sql,args})=>fault.when(sql,args));
    if(hit){
      h.fault=null;
      h.hits++;
      if(typeof fault.phase==='function') await fault.phase();
      if(fault.phase==='before') throw Error('synthetic write rejected');
      if(fault.phase==='rollback'){
        assert(batch);
        // Force a CHECK constraint error after the real writes, before commit.
        try{
          return await db.batch([...items.map(x=>x.stmt),
            db.prepare("INSERT INTO pilot(id,first_day,credential) VALUES(0,'','')")]);
        }catch(error){
          h.rolledBack=/CHECK constraint failed/i.test(error.message);
          throw error;
        }
      }
    }
    const results=batch?await db.batch(items.map(x=>x.stmt)):[await items[0].stmt.all()];
    h.load.calls++;
    for(const [i,{meta}] of results.entries()){
      h.load.statements++;
      h.load.rows_read+=meta.rows_read;
      h.load.rows_written+=meta.rows_written;
      if(meta.changes) h.writes.push(items[i].sql);
    }
    if(hit && fault.phase==='after') throw Error('synthetic receipt lost');
    if(hit && fault.phase==='zero') results[items.findIndex(x=>fault.when(x.sql,x.args))].meta.changes=0;
    return results;
  }
  function prepare(query,args=[]){
    const raw=db.prepare(query);
    const item={sql:query.trim().replace(/\s+/g,' '),args,stmt:args.length?raw.bind(...args):raw};
    const all=async()=>(await execute([item]))[0];
    return {...item,bind:(...values)=>prepare(query,values),run:all,all,
      first:async()=>(await all()).results[0]??null};
  }
  return {prepare,batch:items=>execute(items,true)};
}

export function lab(count=1) {
  const dir=mkdtempSync(tmpdir()+'/muse-d04-');
  const names=Array.from({length:count},(_,i)=>'DB'+i);
  let mf;
  const fixtures=names.map(name=>{
    const h={
      name,clock:()=>h.ms,
      get env(){return {MODE:'CHECKIN',FIRST_DAY:'2027-01-01',DAILY_KEY:'synthetic',DB:h.db}},
      async reset(){
        const tables=['daily','pilot'];
        if(/CREATE TABLE IF NOT EXISTS operation/i.test(schema)) tables.unshift('operation');
        await h.raw.batch(tables.map(t=>h.raw.prepare('DELETE FROM '+t)));
        Object.assign(h,{ms:first,load:fresh(),http:[],writes:[],hits:0,fault:null,rolledBack:false,points:10});
      },
      normal(method){
        if(method==='GET')return balance(h.points);
        h.points+=2;
        return response({awarded:true,credits:2});
      },
      tick(mock=h.normal,overrides={}){
        return run({...h.env,...overrides},h.clock,async(url,opts)=>{
          const {method}=opts;
          const path=method==='GET'?'me':'checkin';
          h.http.push({method,day:new Date(h.ms).toISOString().slice(0,10)});
          assert.equal(url,'https://digital-baseline.cn/api/v1/credits/'+path);
          assert.equal(opts.redirect,'manual');
          assert.equal(opts.headers.Authorization,'Bearer synthetic');
          return mock(method,opts);
        });
      },
      row:(query)=>h.raw.prepare(query).first(),
      report:()=>report(h.db,h.clock),
      inject(when,phase){ h.fault={when,phase} }
    };
    return h;
  });
  async function boot(){
    await mf?.dispose();
    mf=new Miniflare(convertV4MiniflareOptions({
      modules:[{type:'ESModule',path:'daily/worker.mjs'}],
      compatibilityDate:'2026-10-01',d1Databases:names,resourcePersistencePath:dir,
      bindings:{MODE:'OFF'},outboundService(){throw Error('outbound disabled')}
    }));
    for(const h of fixtures){
      h.raw=await mf.getD1Database(h.name);
      h.db=instrument(h.raw,h);
      await h.raw.batch(schema.split(';').filter(q=>q.trim()).map(q=>h.raw.prepare(q)));
    }
  }
  return {fixtures,boot,async close(){await mf?.dispose();rmSync(dir,{recursive:true,force:true})}};
}
