// Record the actual installed Windows derived-chart fields, including key
// presence, for reproducible degree and lunar-mansion comparisons.
import {readFile,writeFile} from 'node:fs/promises';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const source=JSON.parse(await readFile('rust/horosa-western/test-data/direction-derived-aspects-v313.json','utf8'));
const base={date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,harmonic:9};
const extra=[
 {id:'traditional-harmonic',method:'harmonic',request:{...base,tradition:true}},
 {id:'traditional-relocation',method:'relocation',request:{...base,tradition:true,relocLat:'31n14',relocLon:'121e28'}},
];
const keys=['mansion','degreeGender','degreeQuality','specialDegree','monomoiria','ninthPart','darijan'];
const cases=[];
for(const {id,method,request} of [...source.cases,...extra]){
 const response=await fetch(`${api}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
 const result=await response.json();
 if(!response.ok||!Array.isArray(result.chart?.chart?.objects))throw Error(`invalid reference ${id}`);
 const objects=result.chart.chart.objects.map(obj=>Object.fromEntries([['id',obj.id],...keys.filter(key=>Object.hasOwn(obj,key)).map(key=>[key,obj[key]])]));
 cases.push({id,method,request,objects});console.log(id,objects.length);
}
await writeFile('rust/horosa-western/test-data/direction-derived-degrees-v313.json',JSON.stringify({sourceCommit:build.commit,cases},null,2)+'\n');
