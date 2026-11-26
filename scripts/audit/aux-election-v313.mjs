import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';
import { loadElectionAuditLogic } from './lib/election-logic-loader.mjs';
const { runElection } = await loadElectionAuditLogic();
import { mkdir, writeFile } from 'node:fs/promises';
const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root);
const base = {date:'2026/11/03',time:'21:23:45',zone:'+08:00',lat:'26n04',lon:'119e19',ad:1,hsys:0,zodiacal:0,tradition:1,predictive:0,pdaspects:[0,60,90,120,180]};
const cases = [
 {id:'default',params:base},
 {id:'alcabitius',params:{...base,hsys:1,time:'09:00:00'}},
 {id:'sidereal',params:{...base,zodiacal:1,siderealAyanamsa:'lahiri'}},
];
const rows=[];
for (const {id,params} of cases) {
 const expectedResponse=await reference('/chart',params);
 const localResponse=await fetch(`${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8095'}/api/v1/pc/operations`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,operation:'astro.chart',params}),signal:AbortSignal.timeout(120000)});
 const body=await localResponse.json();
 const a=expectedResponse.data?.Result,b=body?.response?.Result;
 if(!a?.chart?.objects||!b?.chart?.objects)throw Error(`${id}: ${expectedResponse.status} ${localResponse.status}: ${JSON.stringify(body).slice(0,500)}`);
 const ja=runElection(a,'marriage',null,null,{westSchool:'modern_main'}),jb=runElection(b,'marriage',null,null,{westSchool:'modern_main'});
 const sel = x => ({overall:x.overall,sections:x.sections,hard_flags:x.hard_flags,lots:x.lots,considerations:x.considerations,timing:x.timing,recommendations:x.recommendations});
 const compare = exactDifferences(sel(ja),sel(jb),20);
 const row={id,expectedStatus:expectedResponse.status,actualStatus:localResponse.status,scoreExpected:ja.overall.score,scoreActual:jb.overall.score,...compare};rows.push(row);console.log(JSON.stringify(row));
}
const output = new URL('../../.artifacts/aux-election-v313/', import.meta.url);
await mkdir(output,{recursive:true});
await writeFile(new URL('report.json',output),JSON.stringify(rows,null,2));
if(rows.some(row=>row.count))process.exitCode=1;
