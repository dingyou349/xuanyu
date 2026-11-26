import { readFile, mkdir, writeFile } from 'node:fs/promises';
const cases=JSON.parse(await readFile('rust/horosa-western/test-data/relative-compare-options-v313.json','utf8')).results;
const aspectCases=JSON.parse(await readFile('rust/horosa-western/test-data/relative-compare-natal-aspects-v313.json','utf8')).cases;
cases.push(...aspectCases.filter(c=>['aspect_orbs','whole_sign'].includes(c.name)));
const root='.artifacts/relative-compare-options-v313'; await mkdir(root,{recursive:true});
const localBase=process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090';
async function post(url,body){const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});const data=await r.json();if(!r.ok||data.err||Number(data.ResultCode||0)!==0)throw new Error(`${url} ${r.status} ${JSON.stringify(data).slice(0,300)}`);return data.Result??data;}
function compare(reference,actual){
 const errors=[];const fail=(where,a,b)=>errors.push({where,reference:a,actual:b});
 const number=(where,a,b)=>{if(typeof a!=='number'||typeof b!=='number'||Math.abs(a-b)>0.00015)fail(where,a,b)};
 // Compare every subject, movement bucket, row and orb used by the wheel.
 const values=(where,a,b)=>{
  if(typeof a==='number'){number(where,a,b);return}
  if(Array.isArray(a)){if(!Array.isArray(b)){fail(where,'array',typeof b);return}if(a.length!==b.length)fail(`${where}.length`,a.length,b.length);for(let i=0;i<Math.min(a.length,b.length);i++)values(`${where}[${i}]`,a[i],b[i]);return}
  if(a&&typeof a==='object'){if(!b||typeof b!=='object'||Array.isArray(b)){fail(where,'object',typeof b);return}const left=Object.keys(a).sort(),right=Object.keys(b).sort();if(JSON.stringify(left)!==JSON.stringify(right))fail(`${where}.keys`,left,right);for(const key of left)if(key in b)values(`${where}.${key}`,a[key],b[key]);return}
  if(a!==b)fail(where,a,b);
 };
 for(const side of ['inner','outer']){
  values(`${side}.aspects`,reference[side].aspects,actual[side].aspects);
  const ref=reference[side].chart.objects;const got=actual[side].chart.objects;
  for(const o of ref){const p=got.find(x=>x.id===o.id);if(!p){fail(`${side}.${o.id}`,'exists','missing');continue}number(`${side}.${o.id}.lon`,o.lon,p.lon);if(o.house!==p.house)fail(`${side}.${o.id}.house`,o.house,p.house);}
 }
 for(const key of ['inToOutAsp','outToInAsp']){
  for(const row of reference[key]){const got=actual[key].find(x=>x.id===row.id);if(!got){fail(`${key}.${row.id}`,'exists','missing');continue}
   const id=o=>`${o.id}|${o.aspect}`;const m=new Map(got.objects.map(o=>[id(o),o]));if(row.objects.length!==got.objects.length)fail(`${key}.${row.id}.count`,row.objects.length,got.objects.length);
   for(const o of row.objects){const v=m.get(id(o));if(!v){fail(`${key}.${row.id}.${id(o)}`,'exists','missing');continue}number(`${key}.${row.id}.${id(o)}.delta`,o.delta,v.delta)}
  }
 }
 for(const key of ['inToOutAnti','outToInAnti','inToOutCAnti','outToInCAnti']){
  const id=o=>`${o.idA}|${o.idB}`;const m=new Map(actual[key].map(o=>[id(o),o]));if(reference[key].length!==actual[key].length)fail(`${key}.count`,reference[key].length,actual[key].length);
  for(const o of reference[key]){const v=m.get(id(o));if(!v){fail(`${key}.${id(o)}`,'exists','missing');continue}number(`${key}.${id(o)}.delta`,o.delta,v.delta)}
 }
 for(const key of ['inToOutMidpoint','outToInMidpoint']){
  const id=o=>`${o.midpoint.idA}|${o.midpoint.idB}|${o.aspect}`;
  for(const [subject,rows] of Object.entries(reference[key])){const got=actual[key][subject];if(!got){fail(`${key}.${subject}`,'exists','missing');continue}const m=new Map(got.map(o=>[id(o),o]));if(rows.length!==got.length)fail(`${key}.${subject}.count`,rows.length,got.length);
   for(const o of rows){const v=m.get(id(o));if(!v){fail(`${key}.${subject}.${id(o)}`,'exists','missing');continue}number(`${key}.${subject}.${id(o)}.lon`,o.midpoint.lon,v.midpoint.lon);number(`${key}.${subject}.${id(o)}.delta`,o.delta,v.delta)}
  }
 }
 return errors;
}
const report=[];
for(const c of cases){const [ref,local,refScore,localScore]=await Promise.all([
 post('http://127.0.0.1:8899/modern/relative',c.params),
 post(`${localBase}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'relative_compare',params:c.params}),
 post('http://127.0.0.1:8899/astroextra/relative',c.params),
 post(`${localBase}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method:'relative_score_auto',params:c.params}),
]);const errors=compare(ref,local);if(refScore.score!==localScore.score)errors.push({where:'score',reference:refScore.score,actual:localScore.score});report.push({name:c.name,differenceCount:errors.length,examples:errors.slice(0,20)});}
await writeFile(`${root}/report.json`,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));if(report.some(x=>x.differenceCount))process.exitCode=1;
