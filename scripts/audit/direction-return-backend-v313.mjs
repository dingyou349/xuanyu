// Compare fresh return charts on both backends using equivalent requests.
// The fixed profile and return settings are taken from the 3.12 UI audit;
// unlike that audit, this script does not require its ignored output files.
import {mkdir,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';

const source=process.env.HOROSA_REFERENCE_SOURCE||'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const ref=await createReferenceClient(source,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const version=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
const referenceBase={date:'1990-01-01',time:'12:00:00',ad:1,zone:'+08:00',lon:'120e00',lat:'30n00',hsys:1,tradition:false,zodiacal:'Tropical',siderealAyanamsa:'',datetime:'2026-01-01 12:00',dirLat:'30n00',dirLon:'120e00',dirZone:'+08:00',gpsLat:30,gpsLon:120,tmType:'y',nodeRetrograde:false,asporb:1};
const localBase={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30',lon:'120',gender:'male',hsys:1,zodiacal:0,siderealAyanamsa:'lahiri',targetDate:'2026/01/01',targetTime:'12:00:00',asporb:1,returnZone:'+08:00'};
const cases=[
 ...['precise','hellenistic'].flatMap(variant=>['ecliptic','withLatitude'].map(latitude=>({name:`solar-${variant}-${latitude}`,kind:'solar',variant,latitude}))),
 {name:'lunar-default',kind:'lunar'},
 {name:'lunar-location-zone',kind:'lunar',dirLat:'33s52',dirLon:'151e12',dirZone:'+10:00'},
 {name:'lunar-orb-house',kind:'lunar',asporb:3,hsys:0},
 {name:'lunar-sidereal',kind:'lunar',zodiacal:'Sidereal',siderealAyanamsa:'lahiri'},
];
const rows=[];
for(const test of cases){
 const params={...referenceBase},local={...localBase,returnType:test.kind};
 if(test.kind==='solar'){
  local.solarReturnVariant=test.variant;local.returnLatitudeMode=test.latitude;
  if(test.variant!=='precise')params.solarReturnVariant=test.variant;
  if(test.latitude!=='ecliptic')params.returnLatitudeMode=test.latitude;
 }
 for(const key of ['dirLat','dirLon','dirZone','asporb','hsys','zodiacal','siderealAyanamsa']){
  if(test[key]===undefined)continue;
  params[key]=test[key];
  const localKey={dirLat:'returnLat',dirLon:'returnLon',dirZone:'returnZone'}[key]||key;
  local[localKey]=key==='zodiacal'?(test[key]==='Sidereal'?1:0):test[key];
 }
 const refResponse=await ref(`/predict/${test.kind}return`,params);
 const response=await fetch(`${process.env.HOROSA_RETURN_API||'http://127.0.0.1:18748'}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'solar_lunar_return',params:local})});
 const actual=await response.json(),left=refResponse.data.Result??refResponse.data,right=actual.Result??actual;
 // Equivalent zodiac values use distinct wire representations in the UIs.
 for(const result of [left,right])for(const chart of [result,result?.secLuneReturn]){
  if(chart?.dirParams?.zodiacal===0)chart.dirParams.zodiacal='Tropical';
  if(chart?.dirParams?.zodiacal===1)chart.dirParams.zodiacal='Sidereal';
 }
 const diff=exactDifferences(left,right,20);
 const examples=diff.examples.map(x=>({path:x.path,expected:typeof x.expected==='object'?'[object]':x.expected,actual:typeof x.actual==='object'?'[object]':x.actual}));
 const row={variant:test.name,status:response.status,referenceStatus:refResponse.status,referenceCode:refResponse.data.ResultCode,localCode:actual.ResultCode,revision:[left?.dirChart?.params?.pdSyncRev,right?.dirChart?.params?.pdSyncRev],...diff,examples};
 rows.push(row);console.log(JSON.stringify(row));
}
await mkdir('.artifacts/direction-return-v313',{recursive:true});
await writeFile('.artifacts/direction-return-v313/backend.json',JSON.stringify(rows,null,2));
if(rows.some(r=>r.status!==200||r.referenceStatus!==200||r.referenceCode!==0||r.localCode!==0||r.count))process.exitCode=1;
