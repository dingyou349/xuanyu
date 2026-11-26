// Capture installed 3.13 rows for the historical release fixture plus
// the three directions exercising a western Topocentric Hyleg.
import {readFile,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const output='rust/horosa-western/test-data/release-topocentric-v313.json';
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
const legacy=JSON.parse(await readFile('rust/horosa-western/test-data/release-options-v312.json','utf8'));
const cases=legacy.filter(c=>c.params.pdProjection==='topocentric').map(c=>({name:c.name,params:c.params}));
const base={date:'1990/03/15',time:'12:30:00',ad:1,zone:'+08:00',lat:'39n54',lon:'116e28',hsys:1,
 zodiacal:1,siderealAyanamsa:'fagan_bradley',pdMethod:'core_alchabitius',pdProjection:'topocentric',
 pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:100,pdDirect:1,pdConverse:1,
 pdaspects:[0,60,90,120,180],pdFramework:'release'};
for(const pdtype of [0,1,4])cases.push({name:`topocentric-${pdtype}`,params:{...base,pdtype}});
for(const c of cases){
 const r=await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c.params),signal:AbortSignal.timeout(120000)});
 const data=await r.json();if(!r.ok||!Array.isArray(data.pd)||!data.pd.length)throw Error(`${c.name}: invalid response`);
 c.rows=data.pd;console.log(c.name,c.rows.length);
}
await writeFile(output,JSON.stringify({source:'installed 3.13 /predict/pd',referenceBuild:build.commit,cases},null,2)+'\n');
