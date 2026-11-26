// Compare installed 3.13 and native primary-direction framework rows.
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

const reference=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18752';
const web=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_FRAMEWORK_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-framework-v313';
await mkdir(out,{recursive:true});
const build=await(await fetch(`${web}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
const base={date:'1990/01/01',time:'12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,zodiacal:0,
 pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:100,
 pdDirect:1,pdConverse:1,pdaspects:[0,60,90,120,180]};
const charts={day:{},night:{time:'23:00:00'},sidereal:{date:'1990/03/15',time:'12:30:00',lat:'39n54',lon:'116e28',zodiacal:1,siderealAyanamsa:'fagan_bradley'},
 south:{date:'1984/06/21',time:'23:19:00',zone:'-03:00',lat:'33s52',lon:'70w40'}};
const projections=['ptolemy','placidus','regiomontanus','campanus','topocentric','morinus','zodiacal','ra_direct','in_zodiaco_lon','in_zodiaco_abs','horizontal','koch'];
const cases=[];
for(const [chart,values] of Object.entries(charts))for(const pdtype of [0,1,4])for(const pdProjection of projections)
 cases.push({name:`release-${chart}-${pdtype}-${pdProjection}`,params:{...base,...values,pdFramework:'release',pdtype,pdProjection}});
for(const [chart,values] of Object.entries(charts))for(const pdtype of [2,3])for(const termsVariant of [0,1,2,3])
 cases.push({name:`term-${chart}-${pdtype}-${termsVariant}`,params:{...base,...values,pdFramework:'aspect',pdtype,termsVariant}});
for(const [chart,values] of Object.entries(charts))for(const termsVariant of [0,1,2,3])
 cases.push({name:`bounds-${chart}-${termsVariant}`,params:{...base,...values,pdFramework:'bounds',pdtype:0,termsVariant}});
const match=process.env.HOROSA_FRAMEWORK_MATCH;
const selected=match?cases.filter(c=>c.name.includes(match)):cases;
if(!selected.length)throw Error('No matching cases');
const report={referenceBuild:build.commit,cases:[],failures:[]};
for(const c of selected){
 const [rr,nr]=await Promise.all([
  fetch(`${reference}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c.params),signal:AbortSignal.timeout(120000)}),
  fetch(`${native}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'primary_direction',params:c.params}),signal:AbortSignal.timeout(120000)})]);
 const [ref,actual]=await Promise.all([rr.json(),nr.json()]);
 const a=ref?.pd,b=actual?.Result?.pd||actual?.Result?.pdlist;
 const differences=[];
 if(!rr.ok||!nr.ok||!Array.isArray(a)||!Array.isArray(b))differences.push({kind:'response',reference:ref,native:actual});
 else {
  if(a.length!==b.length)differences.push({kind:'length',reference:a.length,native:b.length});
  for(let i=0;i<Math.min(a.length,b.length);i++){
   if(!Array.isArray(a[i])||!Array.isArray(b[i])||a[i].length!==b[i].length||Math.abs(Number(a[i][0])-Number(b[i][0]))>1e-7||a[i].slice(1).some((v,j)=>v!==b[i][j+1]))
    differences.push({kind:'row',index:i,reference:a[i],native:b[i]});
  }
 }
 const record={name:c.name,params:c.params,referenceCount:a?.length??null,nativeCount:b?.length??null,differenceCount:differences.length,differences:differences.slice(0,6)};
 report.cases.push(record);if(differences.length)report.failures.push(c.name);
 console.log(JSON.stringify({name:c.name,referenceCount:record.referenceCount,nativeCount:record.nativeCount,differenceCount:record.differenceCount}));
 if(differences.length)await writeFile(path.join(out,c.name+'.json'),JSON.stringify({params:c.params,reference:ref,native:actual,differences},null,2));
}
await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
if(report.failures.length)process.exitCode=1;
