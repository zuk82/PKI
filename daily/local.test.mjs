import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const home=mkdtempSync(tmpdir()+'/pki-run-');
try{
  writeFileSync(home+'/stub.mjs',`
    Date.now=()=>Date.parse("2027-01-01T04:10:00Z");
    let points=0;
    globalThis.fetch=async(url,opt)=>{
      if(opt.method==='POST'){
        if(process.env.NO_POST) process.exit(42);
        points+=2;
        return Response.json({ok:true,data:{credits:2,awarded:true}});
      }
      return Response.json({ok:true,data:{balance:points}});
    };
  `);
  const cli=(cmd,noPost='yes')=>execFileSync(process.execPath,['--import',home+'/stub.mjs','daily/local.mjs',cmd],
    {encoding:'utf8',env:{HOME:home,MODE:'CHECKIN',FIRST_DAY:'2027-01-01',DAILY_KEY:'synthetic',NO_POST:noPost}});
  assert.match(cli('once',''),/matchedPoints: 2/);
  assert.match(cli('once'),/DONE/);
  assert.match(cli('status'),/matchedPoints: 2/);
  cli('stop');
  assert.match(cli('once'),/PAUSED/);
  console.log('PASS local');
}finally{rmSync(home,{recursive:true,force:true});}
