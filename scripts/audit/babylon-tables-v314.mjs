// Check complete native/gateway payloads against independent Python captures.
// Usage: node scripts/audit/babylon-tables-v314.mjs <reference-root> [base ...]
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const reference=process.argv[2];
if(!reference)throw Error('Pass the v3.14 reference root');
const fixture=JSON.parse(await fs.readFile(path.join(root,'rust/horosa-western/test-data/babylon-tables-v314.json'),'utf8'));
for(const [name,hash] of Object.entries(fixture.sourceSha256)){
  const actual=createHash('sha256').update(await fs.readFile(path.join(reference,name))).digest('hex');
  if(actual!==hash)throw Error(`Reference source changed: ${name}`);
}
function compare(actual,expected,label){
  if(typeof expected==='number'){
    if(typeof actual!=='number'||!Number.isFinite(actual)||Math.abs(actual-expected)>=1e-7)
      throw Error(`${label}: ${actual} versus ${expected}`);
    return;
  }
  if(Array.isArray(expected)){
    if(!Array.isArray(actual)||actual.length!==expected.length)throw Error(`${label}: row count`);
    expected.forEach((value,index)=>compare(actual[index],value,`${label}/${index}`));return;
  }
  if(expected&&typeof expected==='object'){
    if(!actual||typeof actual!=='object'||Array.isArray(actual)||Object.keys(actual).length!==Object.keys(expected).length)
      throw Error(`${label}: fields`);
    for(const [key,value] of Object.entries(expected))compare(actual[key],value,`${label}/${key}`);
    return;
  }
  if(actual!==expected)throw Error(`${label}: ${JSON.stringify(actual)} versus ${JSON.stringify(expected)}`);
}
const bases=process.argv.slice(3);
if(!bases.length)bases.push('http://127.0.0.1:18091','http://127.0.0.1:18092');
const report={at:new Date().toISOString(),source:fixture.source,requests:[],invalidRequests:[]};
for(const base of bases){
  for(const sample of fixture.cases){
    for(const endpoint of ['astroextra/babylontables','astro_predictive_native']){
      const started=performance.now();
      const response=await fetch(`${base}/api/v1/predict/native`,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({endpoint,method:'babylontables',params:sample.params}),signal:AbortSignal.timeout(45000),
      });
      const body=await response.json();
      if(!response.ok||body.ResultCode!==0)throw Error(`${base} ${sample.name}: ${response.status} ${JSON.stringify(body).slice(0,300)}`);
      compare(body.Result,sample.result,`${base}/${endpoint}/${sample.name}`);
      report.requests.push({base,endpoint,name:sample.name,ms:Math.round(performance.now()-started)});
      if(report.requests.length%8===0)console.log(`Verified ${report.requests.length} complete Babylon HTTP payloads`);
    }
  }
  for(const endpoint of ['astroextra/babylontables','astro_predictive_native']){
    const response=await fetch(`${base}/api/v1/predict/native`,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({endpoint,method:'babylontables',params:{date:'1582/10/10'}}),signal:AbortSignal.timeout(10000),
    });
    const body=await response.json();
    if(response.status!==400||body.ResultCode===0)throw Error(`${base}/${endpoint}: invalid civil date accepted`);
    report.invalidRequests.push({base,endpoint,status:response.status});
  }
}
const output=path.join(root,'target/.v314-ui-preview/babylon-tables-http-report.json');
await fs.writeFile(output,JSON.stringify(report,null,2));
console.log(JSON.stringify({requests:report.requests.length,invalidRequests:report.invalidRequests.length,report:output}));
