// Compare the actual v3.12 bounds table with the local native endpoint.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const chartName=process.argv[2]||'day';
const charts={
 day:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
 night:{date:'1990/01/01',time:'23:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
 sidereal:{date:'1990/03/15',time:'12:30:00',zone:'+08:00',lat:'39n54',lon:'116e28',zodiacal:1,siderealAyanamsa:'fagan_bradley'},
};
if(!charts[chartName])throw Error('未知命盘');
const day=Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
const night=Array.from({length:12},()=>[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]]);
const opts=[['egyptian',{termsVariant:0}],['ptolemy',{termsVariant:1}],['ptolemy-leo',{termsVariant:1,leoBoundFirst:1}],['classical',{termsVariant:2}],['classical-gemini',{termsVariant:2,geminiBoundEmended:1}],['chaldean',{termsVariant:3}],['custom-day-only',{termsVariant:4,customTermsDay:day}],['custom-day-night',{termsVariant:4,customTermsDay:day,customTermsNight:night}],['invalid-custom',{termsVariant:4,customTermsDay:[]}],['invalid-night',{termsVariant:4,customTermsDay:day,customTermsNight:[]}],['invalid-day-valid-night',{termsVariant:4,customTermsDay:[],customTermsNight:night}]];
const reports=[];let bad=false;const out=`.artifacts/direction-sky/bounds-options/${chartName}`;await mkdir(out,{recursive:true});
for(const [name,options] of opts){
 const params={...charts[chartName],hsys:1,pdFramework:'bounds',pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:180,pdtype:0,...options};
 const p=spawnSync('.data/reference-v312/runtime/windows/python/python.exe',['scripts/audit/direction-pd-reference.py'],{input:JSON.stringify(params),encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});if(p.status!==0)throw Error(name+': '+p.stderr);const source=JSON.parse(p.stdout);
 const response=await fetch((process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:8093')+'/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'primary_direction',params})});const envelope=await response.json(),actual=envelope.Result?.pd||[];
 const differences=source.map((s,i)=>({source:s,actual:actual[i]})).filter(({source:s,actual:a})=>!a||Math.abs(s[0]-a[0])>1e-7||s.slice(1).some((v,j)=>v!==a[j+1]));const diff=Math.abs(source.length-actual.length)+differences.length;
 const report={name,chartName,status:response.status,sourceRows:source.length,nativeRows:actual.length,diff,examples:differences.slice(0,3),error:envelope.error||envelope.message||null};reports.push(report);console.log(JSON.stringify(report));await writeFile(`${out}/${name}.json`,JSON.stringify({params,source,actual},null,2));if(!response.ok||diff)bad=true;
}
await writeFile(`${out}/report.json`,JSON.stringify(reports,null,2));if(bad)process.exitCode=1;
