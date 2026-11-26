// Compare every offered sidereal ayanamsa, plus request-level custom epochs, against 3.13.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';

const source='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const native=process.env.HOROSA_NATIVE||'http://127.0.0.1:18751';
const out=process.env.HOROSA_SIDEREAL_AYANAMSA_OUT||'.artifacts/direction-sidereal-v313/ayanamsa';
const build=await(await fetch(`${refWeb}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
const reference=await createReferenceClient(source,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const options=await readFile('web/src/renderers/astroSettings/astroOriginalSettingsOptions.ts','utf8');
const block=options.match(/ASTRO_SIDEREAL_AYANAMSA_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const/)?.[1];
if(!block)throw Error('Ayanamsa option list not found');
const keys=[...block.matchAll(/'([^']+)'/g)].map(m=>m[1]);
if(keys.length!==47||new Set(keys).size!==47)throw Error(`Unexpected option count: ${keys.length}`);
const cases=[...keys.map(siderealAyanamsa=>({siderealAyanamsa})),
 {siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:23.85},
 {siderealAyanamsa:'user',userAyanT0:2433282.5,userAyanDeg:22.5}];
const base={date:'1990/05/18',time:'10:00:00',zone:'+08:00',lat:'30n15',lon:'120e10',
 hsys:1,zodiacal:1,targetDate:'2026-10-31',targetTime:'12:00:00',minorVariant:'synodic',orb:1.5};
const report=[],failures=[];await mkdir(out,{recursive:true});
try{
 for(const choice of cases){
  const params={...base,...choice};
  try{
   const [expected,response]=await Promise.all([
    reference('/astroextra/progressions',params),
    fetch(`${native}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({endpoint:'astro_predictive_native',method:'progressions',params}),signal:AbortSignal.timeout(120000)}),
   ]);
   const actual=await response.json();
   if(expected.status!==200||response.status!==200||Number(actual.ResultCode)!==0)
    throw Error(`reference HTTP ${expected.status}, local HTTP ${response.status}, ResultCode ${actual.ResultCode}`);
   const a=expected.data.Result??expected.data,b=actual.Result;
   if(!a?.methods?.length||!b?.methods?.length)throw Error('Missing progression methods');
   const diff=exactDifferences(a,b),item={choice,diff,ayanamsa:a.siderealAyanamsa,offset:a.ayanamsaValue};
   report.push(item);if(diff.count)failures.push(item);
   console.log(JSON.stringify({choice,diff:diff.count,maximumNumericDelta:diff.maximumNumericDelta}));
  }catch(error){failures.push({choice,error:String(error)});console.log(JSON.stringify({choice,error:String(error)}));}
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));}
if(failures.length)process.exitCode=1;
