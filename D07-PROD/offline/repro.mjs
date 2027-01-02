import {fixture,slot} from '../../D07/fixture.mjs'
import {DAY,SLOT} from '../../D07/baseline.mjs'
for(const pages of [1,2])for(const minutes of [0,300,313,314,315,360,720]){
 const x=fixture()
 x.plan.finalDelay=minutes*60000
 x.plan.pages=pages
 if(pages===2)x.reply=(q,reply)=>q.op==='history'?reply({rows:q.page===2?x.rows:[],more:q.page===1,final:true}):null
 await x.start()
 for(let i=0;i<196;i++){x.restart();await x.tick(slot+Math.floor(i/28)*DAY+i%28*SLOT)}
 const s=await x.read()
 console.log(pages,minutes,x.count('checkin'),s.tasks.filter(t=>t.result==='MATCH').length,x.calls.length-x.count('checkin'),s.tasks.map(t=>t.result[0]).join(''))
}
