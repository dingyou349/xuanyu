// Compare complete 3.13 ephemerides at date and range boundaries.
import {mkdir,writeFile} from 'node:fs/promises';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';

const root='C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
const reference=await createReferenceClient(root,'http://127.0.0.1:9999','http://127.0.0.1:8899');
const birth={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0};
const cases=[
  ['leap', {startDate:'2024-02-27',endDate:'2024-03-03',includeTransits:true}],
  ['single-day', {startDate:'2026-05-01',endDate:'2026-05-01',includeTransits:false}],
  ['reversed', {startDate:'2026-05-04',endDate:'2026-05-01',includeTransits:false}],
  ['southern', {date:'2000/02/29',time:'23:45:30',zone:'+10:00',lat:'33s52',lon:'151e12',startDate:'2024-04-01',endDate:'2024-04-12',includeTransits:true}],
  ['daily-limit', {startDate:'2025-01-01',endDate:'2026-01-07',includeTransits:false}],
  ['range-limit', {startDate:'2024-01-01',endDate:'2027-01-05',includeTransits:true}],
];
const report=[];
for(const [name,options] of cases){
  const params={...birth,...options};
  const expected=await reference('/astroextra/ephemeris',params);
  const response=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({endpoint:'astroextra/ephemeris',params}),signal:AbortSignal.timeout(120000),
  });
  const payload=await response.json();
  if(expected.status!==200||response.status!==200||Number(payload.ResultCode)!==0)throw Error(`${name}: HTTP/ResultCode failure`);
  const a=expected.data.Result??expected.data,b=payload.Result;
  const diff=exactDifferences(a,b);
  const entry={name,params,referenceLimits:a.params?.limits,localLimits:b.params?.limits,diff};
  report.push(entry);console.log(JSON.stringify(entry));
}
await mkdir('.artifacts/direction-ephemeris/ranges-v313',{recursive:true});
await writeFile('.artifacts/direction-ephemeris/ranges-v313/report.json',JSON.stringify(report,null,2));
if(report.some(item=>item.diff.count))process.exitCode=1;
