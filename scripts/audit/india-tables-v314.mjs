// Full-payload transport verification against independently captured Python.
// Usage: node scripts/audit/india-tables-v314.mjs <reference-root> [base ...]
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const ref=process.argv[2];if(!ref)throw Error('Pass the v3.14 reference root');
const fixture=JSON.parse(await fs.readFile(path.join(root,'rust/horosa-india/test-data/india-tables-v314.json'),'utf8'));
for(const [name,hash] of Object.entries(fixture.sourceSha256)){
  const actual=createHash('sha256').update(await fs.readFile(path.join(ref,name))).digest('hex');
  if(actual!==hash)throw Error(`Reference source changed: ${name}`);
}
function compare(a,b,p,tolerance=1e-6){
  if(typeof a==='number'&&typeof b==='number'){
    if(!Number.isFinite(a)||Math.abs(a-b)>tolerance)throw Error(`${p}: ${a} != ${b}`);return;
  }
  if(Array.isArray(b)){
    if(!Array.isArray(a)||a.length!==b.length)throw Error(`${p}: array length`);
    b.forEach((v,i)=>compare(a[i],v,`${p}[${i}]`,tolerance));return;
  }
  if(b&&typeof b==='object'){
    if(!a||typeof a!=='object'||Object.keys(a).length!==Object.keys(b).length)throw Error(`${p}: object keys`);
    for(const [key,value] of Object.entries(b))compare(a[key],value,`${p}.${key}`,tolerance);return;
  }
  if(a!==b)throw Error(`${p}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
}
const bases=process.argv.slice(3);if(!bases.length)bases.push('http://127.0.0.1:18091','http://127.0.0.1:18092');
const report={at:new Date().toISOString(),source:fixture.source,requests:[]};
for(const base of bases){
  for(const sample of fixture.cases){
    const started=performance.now();
    const res=await fetch(`${base}/api/v1/predict/native`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:'india/chart',params:sample.params}),signal:AbortSignal.timeout(30000)});
    const body=await res.json();
    if(!res.ok||body.ResultCode!==0)throw Error(`${base} ${sample.name}: ${res.status} ${JSON.stringify(body).slice(0,300)}`);
    compare(body.Result.jyotish.extraTables,sample.extra,`${base}/${sample.name}/extra`);
    compare(body.Result.jyotish.yogaTable,sample.yoga,`${base}/${sample.name}/yoga`,0);
    report.requests.push({base,endpoint:'india/chart',name:sample.name,ms:Math.round(performance.now()-started),verified:['extraTables','yogaTable']});
    if(report.requests.length%12===0)console.log(`Verified ${report.requests.length} complete HTTP requests`);
  }
  for(const sample of fixture.transits){
    const started=performance.now();
    const res=await fetch(`${base}/api/v1/predict/native`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:'astroextra/transitevents',params:sample.params}),signal:AbortSignal.timeout(30000)});
    const body=await res.json();
    if(!res.ok||body.ResultCode!==0)throw Error(`${base} ${sample.name}: ${res.status} ${JSON.stringify(body).slice(0,300)}`);
    compare(body.Result,sample.result,`${base}/${sample.name}/transits`,1e-7);
    report.requests.push({base,endpoint:'astroextra/transitevents',name:sample.name,ms:Math.round(performance.now()-started),verified:['full result']});
    if(report.requests.length%12===0)console.log(`Verified ${report.requests.length} complete HTTP requests`);
  }
}
const output=path.join(root,'target/.v314-ui-preview/india-tables-http-report.json');
await fs.writeFile(output,JSON.stringify(report,null,2));
console.log(JSON.stringify({requests:report.requests.length,report:output}));
