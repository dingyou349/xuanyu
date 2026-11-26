import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient } from './lib/reference-client.mjs';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root);
const base = {date:'2026/11/03',time:'21:23:45',zone:'+08:00',lat:'26n04',lon:'119e19',ad:1,hsys:0,tradition:1,predictive:0,pdaspects:[0,60,90,120,180]};
const cases = [
  {id:'tropical', params:{...base,zodiacal:0}},
  {id:'custom-zero', params:{...base,zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:0}},
  {id:'custom-23.5', params:{...base,zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:23.5}},
  {id:'custom-other-epoch', params:{...base,date:'1987/03/15',time:'12:00:00',hsys:1,zodiacal:1,siderealAyanamsa:'user',userAyanT0:2433282.5,userAyanDeg:24.3}},
  {id:'lahiri-after-custom', params:{...base,zodiacal:1,siderealAyanamsa:'lahiri'}},
];
const rows = [];
for (const {id, params} of cases) {
  const original = await reference('/chart', params);
  const response = await fetch(`${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090'}/api/v1/pc/operations`, {
    method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({version:1,operation:'astro.chart',params}), signal:AbortSignal.timeout(120000),
  });
  const local = await response.json();
  const expected = original.data?.Result, actual = local.response?.Result;
  if (!response.ok || !expected?.chart?.objects || !actual?.chart?.objects) throw Error(`${id}: missing chart`);
  const differences = [];
  for (const collection of ['objects','houses']) {
    const other = new Map(actual.chart[collection].map(item => [item.id,item]));
    for (const item of expected.chart[collection]) {
      if (collection === 'objects' && !['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Asc','MC'].includes(item.id)) continue;
      const got = other.get(item.id);
      if (!got || !Number.isFinite(item.lon) || !Number.isFinite(got.lon) || Math.abs(item.lon - got.lon) > 1e-8)
        differences.push({collection,id:item.id,expected:item.lon,actual:got?.lon});
    }
  }
  if (params.siderealAyanamsa === 'user') {
    for (const key of ['userAyanT0','userAyanDeg']) {
      if (actual.params?.[key] !== params[key]) differences.push({field:key,expected:params[key],actual:actual.params?.[key]});
    }
  }
  const row = {id, status:response.status, differences};
  rows.push(row); console.log(JSON.stringify(row));
}
await mkdir('.artifacts/aux-divination-custom-ayanamsa-v313',{recursive:true});
await writeFile('.artifacts/aux-divination-custom-ayanamsa-v313/report.json',JSON.stringify(rows,null,2));
if (rows.some(row => row.differences.length)) process.exitCode = 1;
