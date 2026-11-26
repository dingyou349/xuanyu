import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
const root='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const ref=await createReferenceClient(root,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const base={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',latitude:30,longitude:120,datetime:'2026-10-29 12:34:56',dirZone:'+08:00',dirLat:30,dirLon:120,hsys:1,zodiacal:0,asporb:1};
const variants=[...[-1,0.5,1,1.5,2,2.5,3,4,5].map(asporb=>({asporb})),{dirLat:35,dirLon:139},{dirLat:'35n00',dirLon:'139e00'},{dirZone:'-05:00'},{datetime:'2024-02-29 23:59:59'},{hsys:0},{zodiacal:1,siderealAyanamsa:'lahiri'},
 {zodiacal:1,siderealAyanamsa:'raman'},
 {zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:24.5},
 {zodiacal:0,siderealAyanamsa:'lahiri',userAyanT0:2451545,userAyanDeg:24.5},
 {zodiacal:1,siderealAyanamsa:'raman',userAyanT0:2451545,userAyanDeg:24.5},
 {termsVariant:1,triplicity:'Ptolemy',lotReversal:0},
 {date:'2000/02/29',time:'06:34:56',zone:'-05:00',lat:'40n43',lon:'74w00',latitude:40+43/60,longitude:-74,datetime:'2030-02-28 14:42:00',dirZone:'+10:00',dirLat:'33s52',dirLon:'151e12'}];
await mkdir('.artifacts/direction-givenyear-v313',{recursive:true});const report=[];const fixtures=[];
for(const variant of variants){
 const params={...base,...variant};
 try{
  const a=(await ref('/predict/givenyear',params)).data;
  const response=await fetch(`${process.env.HOROSA_GIVENYEAR_API||'http://127.0.0.1:18748'}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'transits',params})});
  const b=await response.json(),left=a.Result??a,right=b.Result??b,diff=exactDifferences(left,right);
  fixtures.push({params,expected:left});
  report.push({variant,status:response.status,count:diff.count,referencePosition:left?.pos,localPosition:right?.pos,examples:diff.examples.slice(0,6).map(x=>({path:x.path,expected:typeof x.expected==='object'?'[object]':x.expected,actual:typeof x.actual==='object'?'[object]':x.actual}))});
 }catch(e){report.push({variant,error:String(e)});}
 console.log(JSON.stringify(report.at(-1)));
}
await writeFile('.artifacts/direction-givenyear-v313/backend-matrix.json',JSON.stringify(report,null,2));
await writeFile('.artifacts/direction-givenyear-v313/reference-fixtures.json',JSON.stringify(fixtures));
if(report.some(x=>x.error||x.count||x.status!==200))process.exitCode=1;
