// Compare actual native/gateway transports to independent v3.14 Python captures.
// Usage: node scripts/audit/mundane-cycles-v314.mjs <reference-root> [base ...]
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const reference=process.argv[2];if(!reference)throw Error('Pass the v3.14 reference root');
const fixture=JSON.parse(await fs.readFile(path.join(root,'rust/horosa-western/test-data/mundane-cycles-v314.json'),'utf8'));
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
const bases=process.argv.slice(3);if(!bases.length)bases.push('http://127.0.0.1:18091','http://127.0.0.1:18092');
const report={at:new Date().toISOString(),source:fixture.source,referenceSession:fixture.referenceSession,requests:[],invalidRequests:[]};
async function post(base,endpoint,params){
  const response=await fetch(`${base}/api/v1/predict/native`,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({endpoint,method:'mundanecycles',params}),signal:AbortSignal.timeout(60000)});
  return {status:response.status,ok:response.ok,body:await response.json()};
}
for(const base of bases){
  for(const sample of fixture.cases){
    const started=performance.now();
    const {status,ok,body}=await post(base,'astroextra/mundanecycles',sample.params);
    if(!ok||body.ResultCode!==0)throw Error(`${base}/${sample.name}: ${status} ${JSON.stringify(body).slice(0,300)}`);
    compare(body.Result,sample.result,`${base}/${sample.name}`);
    report.requests.push({base,endpoint:'astroextra/mundanecycles',name:sample.name,table:sample.result.table,ms:Math.round(performance.now()-started)});
    if(report.requests.length%24===0)console.log(`Verified ${report.requests.length} complete mundane HTTP payloads`);
  }
  for(const sample of fixture.cases.slice(0,28).filter((_,index)=>index%2===0)){
    const {status,ok,body}=await post(base,'astro_predictive_native',{options:sample.params});
    if(!ok||body.ResultCode!==0)throw Error(`${base}/alias/${sample.name}: ${status}`);
    compare(body.Result,sample.result,`${base}/alias/${sample.name}`);
    report.requests.push({base,endpoint:'astro_predictive_native',name:sample.name,table:sample.result.table});
  }
  for(const endpoint of ['astroextra/mundanecycles','astro_predictive_native']){
    for(const params of [{date:'1582/10/10'},{targetDate:'2000/02/31'},{table:'thousands',startYear:1e308},{date:'2000/01/01',lat:91},
      {table:'turns',targetDate:17},{table:'turns',targetDate:'1000001/01/01'}]){
      const {status,body}=await post(base,endpoint,params);
      if(status!==400||body.ResultCode===0)throw Error(`${base}/${endpoint}: invalid input accepted`);
      report.invalidRequests.push({base,endpoint,status});
    }
  }
}
const output=path.join(root,'target/.v314-ui-preview/mundane-cycles-http-report.json');
await fs.writeFile(output,JSON.stringify(report,null,2));
console.log(JSON.stringify({requests:report.requests.length,invalidRequests:report.invalidRequests.length,report:output}));
