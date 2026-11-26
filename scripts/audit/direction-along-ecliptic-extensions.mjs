// Compare Along Ecliptic's advanced options with the actual v3.12 3D source.
// Requires the local Vite proxy :5198 and the pinned reference Python runtime.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const python='.data/reference-v312/runtime/windows/python/python.exe';
const source='.data/backend-parity-audit/pd3d-source-stdin.py';
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5198';
const charts=[
 {date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 {date:'2024/04/05',time:'05:06:00',zone:'-08:00',lat:'57s52',lon:'124w46'},
];
const variants=[{}, {pdAntiscia:1},{pdTerms:1},{pdParallel:1},{pdRaptParallel:1},
 {pdSignificators:['Desc','IC','Spirit','Syzygy','Cusps','Stars','Lots']},
 {pdPromissorTypes:['cusps','stars','lots']},
 {pdAntiscia:1,pdTerms:1,pdParallel:1,pdRaptParallel:1,
  pdSignificators:['Desc','IC','Spirit','Syzygy','Cusps','Stars','Lots'],pdPromissorTypes:['cusps','stars','lots']}];
const reports=[],baselines=[];let failed=false;
for(const chart of charts){
 let originalBaseline;
 for(const variant of variants){
  const params={...chart,hsys:1,zodiacal:0,pdMethod:'in_zodiaco_lon',pdProjection:'in_zodiaco_lon',
   pdFrame:'alcabitius',pdFramework:'aspect',pdTimeKey:'Ptolemy',pdYears:100,pdtype:0,
   pdDirect:1,pdConverse:1,...variant};
  const run=spawnSync(python,[source],{input:JSON.stringify(params),encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});
  if(run.status!==0)throw Error(run.stderr);
  const original=JSON.parse(run.stdout);
  if(!originalBaseline)originalBaseline=original.rows;
  const originalSame=JSON.stringify(original.rows)===JSON.stringify(originalBaseline);
  const response=await fetch(origin+'/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'pd_sky_geometry',params})});
  const envelope=await response.json();const native=envelope.Result;
  if(!Object.keys(variant).length)baselines.push({params,source:original.rows,native:native?.rows});
  const rowKey=r=>`${r.prom}|${r.sig}|${r.cat}|${r.date}`;
  const sort=(a,b)=>rowKey(a).localeCompare(rowKey(b))||a.arc-b.arc;
  const a=[...original.rows].sort(sort),b=[...(native?.rows||[])].sort(sort);
  const setDiff=Math.max(a.length,b.length)?Array.from({length:Math.max(a.length,b.length)},(_,i)=>!a[i]||!b[i]||rowKey(a[i])!==rowKey(b[i])||Math.abs(a[i].arc-b[i].arc)>1e-7).filter(Boolean).length:0;
  const orderDiff=original.rows.reduce((n,a,i)=>{const b=native?.rows?.[i];return n+(!b||rowKey(a)!==rowKey(b)||Math.abs(a.arc-b.arc)>1e-7?1:0)},Math.max(0,(native?.rows?.length||0)-original.rows.length));
  const pointKeys=new Set([...Object.keys(original.points),...Object.keys(native?.points||{})]);
  const pointDiff=[...pointKeys].filter(k=>{const a=original.points[k],b=native?.points?.[k];return !a||!b||['lon','lat','ra','decl','raZ','declZ'].some(f=>!Number.isFinite(b[f])||Math.abs(a[f]-b[f])>1e-7)||a.kind!==b.kind}).length;
  const circleKeys=new Set([...Object.keys(original.circles),...Object.keys(native?.circles||{})]);
  const circleDiff=[...circleKeys].filter(k=>{const a=original.circles[k],b=native?.circles?.[k];if(!a||!b||a.type!==b.type)return true;if(a.type!=='sampled')return false;const x=a.points.flat(),y=b.points.flat();return x.length!==y.length||x.some((p,i)=>['ra','decl','lon','lat'].some(f=>!Number.isFinite(y[i]?.[f])||Math.abs(p[f]-y[i][f])>1e-5))}).length;
  const item={chart:chart.date,variant,originalSame,sourceRows:original.rows.length,nativeRows:native?.rows?.length??null,status:response.status,error:envelope.error||envelope.message||null,setDiff,orderDiff,pointDiff,circleDiff};
  reports.push(item);console.log(JSON.stringify(item));
  if(!originalSame||!response.ok||setDiff||orderDiff||pointDiff||circleDiff)failed=true;
 }
}
await mkdir('.artifacts/direction-sky/along-ecliptic-extensions',{recursive:true});
await writeFile('.artifacts/direction-sky/along-ecliptic-extensions/report.json',JSON.stringify(reports,null,2));
await writeFile('.artifacts/direction-sky/along-ecliptic-extensions/baselines.json',JSON.stringify(baselines,null,2));
if(failed)process.exitCode=1;
