// Compare every reference field, including root results, with the native
// endpoint. Native-only metadata is allowed and does not hide source fields.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18798';
const out=process.env.HOROSA_DERIVED_OUT||'.data/derived-full-response-v313';
const build=await(await fetch(`${refWeb}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const fixture=JSON.parse(await readFile('rust/horosa-western/test-data/direction-derived-params-v313.json','utf8'));
async function post(url,body){
 const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 const data=await response.json();if(!response.ok)throw Error(`${url}: HTTP ${response.status}`);return data;
}
function compare(source,actual,path,differences){
 if(differences.length>=3000)return;
 if(typeof source==='number'&&typeof actual==='number'){
  if(!Number.isFinite(source)||!Number.isFinite(actual)||Math.abs(source-actual)>0.0003)differences.push([path,source,actual]);return;
 }
 if(Array.isArray(source)&&Array.isArray(actual)){
  if(source.length!==actual.length)differences.push([`${path}.length`,source.length,actual.length]);
  for(let i=0;i<Math.min(source.length,actual.length);i++)compare(source[i],actual[i],`${path}[${i}]`,differences);return;
 }
 if(source&&actual&&typeof source==='object'&&typeof actual==='object'&&!Array.isArray(source)&&!Array.isArray(actual)){
  for(const [key,value] of Object.entries(source)){
   if(!(key in actual))differences.push([`${path}.${key}`,'present','missing']);
   else compare(value,actual[key],`${path}.${key}`,differences);
  }return;
 }
 if(JSON.stringify(source)!==JSON.stringify(actual))differences.push([path,source,actual]);
}
const report={sourceCommit:build.commit,tolerance:0.0003,cases:[],failures:[]};
await mkdir(out,{recursive:true});
try{
 for(const c of fixture.cases){
  const source=await post(`${ref}/astroextra/${c.method}`,c.request);
  const envelope=await post(`${native}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:c.method,params:c.request});
  if(!envelope.Result)throw Error(`${c.id}: native result absent`);
  const differences=[];compare(source,envelope.Result,'result',differences);
  report.cases.push({id:c.id,differences:differences.length,samples:differences.slice(0,8)});
  if(differences.length)report.failures.push(c.id);
 }
}catch(error){report.failures.push(String(error));}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({cases:report.cases.length,failures:report.failures}));
if(report.failures.length)process.exitCode=1;
