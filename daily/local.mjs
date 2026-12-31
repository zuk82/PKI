// Node 24+, no packages needed. Public probe never uses a credential.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {report,run,publicProbe} from './worker.mjs';

process.umask(0o077);
const command=process.argv[2] || 'status';
if(command==='probe'){
  console.log(await publicProbe());
  process.exit(0);
}
if(!['status','stop','once','loop'].includes(command)) throw Error('probe | status | stop | once | loop');
const dir=join(homedir(),'.pki-muse-daily');
mkdirSync(dir,{recursive:true});
const local=new DatabaseSync(join(dir,'pilot.sqlite'));
local.exec('PRAGMA busy_timeout=3000;');
local.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
function prepare(q,args=[]){
  const s=local.prepare(q);
  return {
    bind:(...a)=>prepare(q,a),
    execute:()=>s.columns().length?{results:s.all(...args)}:{meta:s.run(...args)},
    first:()=>s.get(...args),
    run:()=>({meta:s.run(...args)}),
    all:()=>({results:s.all(...args)})
  };
}
// Match D1.batch: all statements commit together, including guard release.
const DB={prepare,batch(statements){
  local.exec('BEGIN IMMEDIATE');
  try {
    const results=statements.map(stmt=>stmt.execute());
    local.exec('COMMIT');
    return results;
  } catch(error) {
    local.exec('ROLLBACK');
    throw error;
  }
}};
if(command==='stop'){
  local.exec("INSERT INTO pilot(id,first_day,credential,enabled) VALUES(1,'','',0) ON CONFLICT(id) DO UPDATE SET enabled=0");
}
if(command==='loop'||command==='once'){
  const env={DB,MODE:process.env.MODE==='CHECKIN'?'CHECKIN':'OFF',DAILY_KEY:process.env.DAILY_KEY,FIRST_DAY:process.env.FIRST_DAY};
  do{
    const status=await run(env);
    console.log(new Date(Date.now()).toISOString(),status);
    if(command!=='loop'||['OUTSIDE','OFF','REVIEW','HELD'].includes(status) ||
       prepare('SELECT enabled FROM pilot').first()?.enabled===0) break;
    await sleep(30*60000);
  }while(true);
}
console.log(prepare('SELECT first_day,enabled,resume_ms FROM pilot').first()??'EMPTY',
  prepare('SELECT kind,day,started_ms FROM operation').first()??'IDLE',
  await report(DB,Date.now,process.env.FIRST_DAY));
local.close();
