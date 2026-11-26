// Compare zodiac name and numeric forms through the native timed adapters.
import {mkdir,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';

const nativeApi=process.env.HOROSA_TIMED_ZODIAC_API||'http://127.0.0.1:18799';
const output=process.env.HOROSA_TIMED_ZODIAC_OUT||'.data/timed-zodiac-v313';
const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const variants=[
 {name:'tropical',code:0,zodiac:'Tropical',ayan:'lahiri'},
 {name:'lahiri',code:1,zodiac:'Sidereal',ayan:'lahiri'},
 {name:'raman',code:1,zodiac:'Sidereal',ayan:'raman'},
 {name:'custom',code:1,zodiac:'Sidereal',ayan:'user',userAyanT0:2451545,userAyanDeg:24.5},
];
const techniques=[
 {key:'profection',method:'profection',endpoint:'profection'},
 {key:'solararc',method:'solar_arc',endpoint:'solararc'},
 {key:'planetaryarc',method:'planetary_arc',endpoint:'planetaryarc'},
];
const report={referenceBuild:build.commit,cases:[],failures:[]};
await mkdir(output,{recursive:true});
try{
 for(const technique of techniques)for(const variant of variants){
  const common={date:'1990-05-18',time:'10:00:00',ad:1,zone:'+08:00',lon:'120e10',lat:'30n15',hsys:1,
   siderealAyanamsa:variant.ayan,datetime:'2026-10-31 08:00',dirZone:'+08:00',nodeRetrograde:true,asporb:1,arcSource:'Moon',
   ...(variant.userAyanT0===undefined?{}:{userAyanT0:variant.userAyanT0,userAyanDeg:variant.userAyanDeg})};
  const refParams={...common,zodiacal:variant.zodiac,gpsLat:30.25,gpsLon:120.16666666666667,tradition:false,tmType:'y'};
  const expected=await reference(`/predict/${technique.endpoint}`,refParams);
  const results=[];
  for(const zodiacal of [variant.code,variant.zodiac]){
   const params={...common,date:'1990/05/18',gender:'male',zodiacal};
   const response=await fetch(`${nativeApi}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({endpoint:'astro_predictive_native',method:technique.method,params}),signal:AbortSignal.timeout(120000)});
   const body=await response.json();
   if(response.status!==200||Number(body.ResultCode)!==0||!body.Result)throw Error(`${technique.key}/${variant.name}: bad native response`);
   results.push(body.Result);
  }
  if(expected.status!==200||!expected.data?.Result)throw Error(`${technique.key}/${variant.name}: bad reference response`);
  const numeric=exactDifferences(expected.data.Result,results[0],5);
  const named=exactDifferences(expected.data.Result,results[1],5);
  const forms=exactDifferences(results[0],results[1],5);
  const row={technique:technique.key,variant:variant.name,numeric,named,forms};
  report.cases.push(row);
  if(numeric.count||named.count||forms.count)report.failures.push(`${technique.key}/${variant.name}`);
  console.log(JSON.stringify({technique:technique.key,variant:variant.name,numeric:numeric.count,named:named.count,forms:forms.count}));
 }
}catch(error){report.failures.push(String(error));}
await writeFile(`${output}/report.json`,JSON.stringify(report,null,2)+'\n');
if(report.failures.length)process.exitCode=1;
