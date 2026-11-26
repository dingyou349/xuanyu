// Replay installed-3.13 oracle requests through the production native RPC route.
import {readFile} from 'node:fs/promises';
const api=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:28765';
const fixture=JSON.parse(await readFile('rust/horosa-western/test-data/pd-poles-v313-oracle.json','utf8'));
let count=0;
for(const c of fixture.cases){
 const response=await fetch(`${api}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'pd_poles',params:c.params}),signal:AbortSignal.timeout(120000)});
 const body=await response.json();
 if(!response.ok||body.ResultCode!==0)throw Error(`${c.name}: ${JSON.stringify(body)}`);
 const got=body.Result,want=c.result;
 if(got.projection!==want.projection)throw Error(`${c.name}: projection ${got.projection} != ${want.projection}`);
 const gotKeys=Object.keys(got.poles).sort(),wantKeys=Object.keys(want.poles).sort();
 if(JSON.stringify(gotKeys)!==JSON.stringify(wantKeys))throw Error(`${c.name}: point roster differs`);
 for(const key of wantKeys)if(got.poles[key]!==want.poles[key])throw Error(`${c.name}: ${key} ${got.poles[key]} != ${want.poles[key]}`);
 count++;
}
console.log(`Matched ${count} installed-3.13 cases through /api/v1/predict/native`);
