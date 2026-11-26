// Compare the installed reference and native service without normalizing
// numeric/name zodiac encodings or ignoring the second lunar return.
import {mkdir,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';

const source=process.env.HOROSA_REFERENCE_SOURCE||'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const api=process.env.HOROSA_PREDICTIVE_API||'http://127.0.0.1:18799';
const out=process.env.HOROSA_PREDICTIVE_OUT||'.data/predictive-zodiac-v313-api';
const ref=await createReferenceClient(source,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const referenceBase={date:'1990-01-01',time:'12:00:00',ad:1,zone:'+08:00',lon:'120e00',lat:'30n00',hsys:1,tradition:false,
 zodiacal:'Tropical',siderealAyanamsa:'lahiri',datetime:'2026-07-01 12:00',dirLat:'30n00',dirLon:'120e00',dirZone:'+08:00',gpsLat:30,gpsLon:120,tmType:'y',nodeRetrograde:false,asporb:1};
const localBase={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30',lon:'120',gender:'male',hsys:1,
 zodiacal:0,siderealAyanamsa:'lahiri',targetDate:'2026/07/01',targetTime:'12:00:00',datetime:'2026-07-01 12:00',
 dirLat:'30n00',dirLon:'120e00',dirZone:'+08:00',asporb:1,returnZone:'+08:00'};
const variants=[
 ...[0,1,'Tropical','Sidereal'].map(zodiacal=>({name:`zodiac-${zodiacal}`,zodiacal})),
 {name:'sidereal-raman',zodiacal:'Sidereal',siderealAyanamsa:'raman'},
 {name:'sidereal-user',zodiacal:'Sidereal',siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:24.5},
 {name:'tropical-location',zodiacal:'Tropical',dirLat:'33s52',dirLon:'151e12',dirZone:'+10:00'},
 {name:'sidereal-location',zodiacal:'Sidereal',dirLat:'33s52',dirLon:'151e12',dirZone:'+10:00'},
];
const kinds=[{key:'given',path:'givenyear',method:'transits'},{key:'solar',path:'solarreturn',method:'solar_lunar_return'},{key:'lunar',path:'lunarreturn',method:'solar_lunar_return'}];
const report={sourceCommit:build.commit,cases:[],failures:[]};await mkdir(out,{recursive:true});
try{
 for(const kind of kinds)for(const variant of variants){
  const reference={...referenceBase},local={...localBase,returnType:kind.key};
  for(const key of ['zodiacal','siderealAyanamsa','userAyanT0','userAyanDeg','dirLat','dirLon','dirZone']){
   if(variant[key]===undefined)continue;reference[key]=variant[key];
   local[kind.key==='given'?key:({dirLat:'returnLat',dirLon:'returnLon',dirZone:'returnZone'}[key]||key)]=variant[key];
  }
  const expected=await ref(`/predict/${kind.path}`,reference);
  const response=await fetch(`${api}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({endpoint:'astro_predictive_native',method:kind.method,params:local}),signal:AbortSignal.timeout(120000)});
  const actual=await response.json(),left=expected.data?.Result,right=actual.Result;
  if(expected.status!==200||expected.data?.ResultCode!==0||response.status!==200||actual.ResultCode!==0||!left||!right)
   throw Error(`${kind.key}/${variant.name}: bad response`);
  const diff=exactDifferences(left,right,10);
  const row={kind:kind.key,variant:variant.name,expectedEcho:left.dirParams?.zodiacal,actualEcho:right.dirParams?.zodiacal,
   secondReturn:!!left.secLuneReturn,secondEcho:left.secLuneReturn?.dirParams?.zodiacal,count:diff.count,
   examples:diff.examples.map(x=>({path:x.path,expected:typeof x.expected==='object'?'[object]':x.expected,actual:typeof x.actual==='object'?'[object]':x.actual}))};
  report.cases.push(row);if(diff.count)report.failures.push(`${kind.key}/${variant.name}`);
  console.log(JSON.stringify(row));
 }
}catch(error){report.failures.push(String(error));}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2)+'\n');
if(report.failures.length)process.exitCode=1;
