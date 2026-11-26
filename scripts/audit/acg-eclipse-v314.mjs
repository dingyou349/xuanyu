// Verify both real native and browser-gateway transports against Python captures.
// Usage: node scripts/audit/acg-eclipse-v314.mjs <reference-root> [base ...]
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
if(!process.argv[2])throw Error('Pass the reference root');
const data=JSON.parse(await fs.readFile(path.join(root,'rust/horosa-western/test-data/acg-eclipse-v314.json'),'utf8'));
for(const [name,expected] of Object.entries(data.meta.files)){
  const actual=createHash('sha256').update(await fs.readFile(path.join(process.argv[2],name))).digest('hex');
  if(actual!==expected)throw Error(`Reference changed: ${name}`);
}
function compare(a,e,label){
  if(typeof e==='number'){
    if(typeof a!=='number'||!Number.isFinite(a)||Math.abs(a-e)>=2e-7)throw Error(`${label}: ${a} versus ${e}`);
  }else if(Array.isArray(e)){
    if(!Array.isArray(a)||a.length!==e.length)throw Error(`${label}: row count`);
    e.forEach((v,i)=>compare(a[i],v,`${label}/${i}`));
  }else if(e&&typeof e==='object'){
    if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==Object.keys(e).length)throw Error(`${label}: fields`);
    for(const [k,v] of Object.entries(e))compare(a[k],v,`${label}/${k}`);
  }else if(a!==e)throw Error(`${label}: ${a} versus ${e}`);
}
const bases=process.argv.slice(3);if(!bases.length)bases.push('http://127.0.0.1:18091','http://127.0.0.1:18092');
const report={at:new Date().toISOString(),source:data.meta,requests:[]};
for(const base of bases)for(const c of data.cases){
  const started=performance.now();
  const response=await fetch(`${base}/api/v1/predict/native`,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({endpoint:'/location/acg',params:c.params}),signal:AbortSignal.timeout(60000)});
  const body=await response.json();
  if(!response.ok||body.ResultCode!==0)throw Error(`${base}/${c.name}: ${response.status} ${JSON.stringify(body).slice(0,150)}`);
  compare(body.Result?.eclipse,c.expected,`${base}/${c.name}`);
  report.requests.push({base,name:c.name,status:response.status,ms:Math.round(performance.now()-started)});
  console.log(`${report.requests.length}: ${base} ${c.name} matched`);
}
const output=path.join(root,'target/.v314-ui-preview/acg-eclipse-http-report.json');
await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({requests:report.requests.length,report:output}));
