// Usage: node scripts/audit/zhufang-v314.mjs [rust-origin] [gateway-origin]
// All births are synthetic reference fixtures; no user data or live AI calls.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

const root=new URL('../../',import.meta.url);
const reference=process.env.HOROSA_REFERENCE_ROOT||'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const data=JSON.parse(await readFile(new URL('rust/horosa-western/test-data/zhufang-v314.json',root),'utf8'));
for (const [file,hash] of Object.entries(data.sourceSha256)) {
  if(createHash('sha256').update(await readFile(path.join(reference,file))).digest('hex')!==hash) throw Error(`Reference changed: ${file}`);
}
function compare(want,got,pointer='') {
  if(typeof want==='number') {
    if(typeof got!=='number'||Math.abs(want-got)>=1e-7) throw Error(`${pointer}: ${got} != ${want}`);
  } else if(Array.isArray(want)) {
    if(!Array.isArray(got)||want.length!==got.length) throw Error(`${pointer}: row count`);
    want.forEach((row,i)=>compare(row,got[i],`${pointer}/${i}`));
  } else if(want&&typeof want==='object') {
    if(!got||JSON.stringify(Object.keys(want).sort())!==JSON.stringify(Object.keys(got).sort())) throw Error(`${pointer}: fields`);
    for(const [key,value] of Object.entries(want)) compare(value,got[key],`${pointer}/${key}`);
  } else if(want!==got) throw Error(`${pointer}: ${got} != ${want}`);
}
const origins=process.argv.length>2?process.argv.slice(2):['http://127.0.0.1:18091','http://127.0.0.1:18092'];
const rows=[];
for(const origin of origins) {
  for(const [i,item] of data.cases.entries()) {
    const start=performance.now();
    const response=await fetch(`${origin}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({endpoint:'astro_predictive_native',method:'zhufang',params:item.params}),signal:AbortSignal.timeout(30000)});
    const body=await response.json();
    if(!response.ok||body.ResultCode!==0) throw Error(`${item.name}: ${JSON.stringify(body)}`);
    compare(item.result,body.Result,item.name);
    rows.push({origin,name:item.name,status:response.status,milliseconds:Math.round(performance.now()-start),referenceMatched:true});
    if((i+1)%20===0) console.log(`${origin}: ${i+1}/${data.cases.length} full reference payloads matched`);
  }
}
await writeFile(new URL('target/.v314-ui-preview/zhufang-http-report.json',root),JSON.stringify({source:data.source,sourceSha256:data.sourceSha256,rows},null,2)+'\n');
console.log(`All ${rows.length} full payloads matched; five types and seven authorities included.`);
