import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const source='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const reference=await createReferenceClient(source,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const births=[{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',ad:1},
 {date:'1582/10/15',time:'00:00:00',zone:'+00:00',lat:'30n00',lon:'120e00',ad:1},
 {date:'-0300/07/05',time:'10:00:00',zone:'+05:45',lat:'30n00',lon:'120e00',ad:-1}];
const rows=[];
for(const [bi,birth] of births.entries()){
 const p={...birth,hsys:1,zodiacal:0};
 const chart=(await reference('/chart',p)).data?.Result;
 const jd=chart?.chart?.date?.jd;
 if(!Number.isFinite(jd))throw Error(`Missing actual natal JD for ${JSON.stringify(p)}`);
 const selected=bi===0?signs:['Aries','Leo','Capricorn'];
 for(const sign of selected){
  const expected=(await reference('/predict/zr',{...p,startSign:sign,stopLevelIdx:3})).data?.Result?.zr;
  if(!Array.isArray(expected))throw Error(`Missing source ZR for ${JSON.stringify(p)} ${sign}`);
  let cursor=jd,elapsed=0,index=signs.indexOf(sign),actual=[];
  while(elapsed<36524.21904){
   const response=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'western/timing/compute',method:'zr-level',params:{method:'zr-level',sign:signs[index],jd:cursor,zone:p.zone,levelIdx:0,stopLevelIdx:3}})});
   const envelope=await response.json(),node=envelope.Result;
   if(!response.ok||envelope.ResultCode!==0||!(node?.days>0))throw Error(`Invalid local ZR ${JSON.stringify(envelope).slice(0,200)}`);
   actual.push(node);elapsed+=node.days;cursor+=node.days;index=(index+1)%12;
  }
  const diff=exactDifferences(expected,actual,20);
  const row={birth,sign,jd,expectedCount:expected.length,actualCount:actual.length,...diff};rows.push(row);
  console.log(JSON.stringify(row));
 }
}
await mkdir('.artifacts/direction-zr-v313',{recursive:true});
await writeFile('.artifacts/direction-zr-v313/backend-audit.json',JSON.stringify(rows,null,2));
if(rows.some(x=>x.count))process.exitCode=1;
