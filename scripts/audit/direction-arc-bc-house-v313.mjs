import {readFile,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
const root='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const reference=await createReferenceClient(root,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const cases=JSON.parse(await readFile('.artifacts/direction-solararc-v313/bc-inputs.json','utf8'));
const report=[];
for(const c of cases){for(const source of ['Moon','Mercury','Mars']){
 const a=await reference('/predict/planetaryarc',{...c.referenceParams,arcSource:source});
 const resp=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'planetary_arc',params:{...c.localParams,arcSource:source}})});
 const b=await resp.json(),diff=exactDifferences(a.data.Result??a.data,b.Result??b);
 const result={label:c.label,source,referenceStatus:a.status,localStatus:resp.status,resultCode:b.ResultCode,...diff};report.push(result);console.log(JSON.stringify(result));
 if(a.status!==200||resp.status!==200||Number(b.ResultCode)!==0||diff.count)process.exitCode=1;
}}


await writeFile('.artifacts/direction-solararc-v313/planetary-house-comparison.json',JSON.stringify(report,null,2));
