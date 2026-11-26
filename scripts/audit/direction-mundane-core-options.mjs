// Original v3.12 in-mundo core versus the native 3D endpoint.
// The source script executes PerChart/PerPredict; it is not a mock.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:8093';
const chartName=process.argv[2]||'hangzhou-day';
const method=process.argv[3]||'core_alchabitius';
const suite=process.argv[4]||'options';
const projections={core_alchabitius:['ptolemy','alcabitius'],placidus:['placidus','placidus'],
 topocentric:['topocentric','topocentric'],regiomontanus:['regiomontanus','regiomontanus'],
 campanus:['campanus','campanus'],
 dispatch_zodiacal:['zodiacal','alcabitius','core_alchabitius'],
 dispatch_ra_direct:['ra_direct','alcabitius','core_alchabitius'],
 dispatch_under_pole:['placidus_under_pole','alcabitius','core_alchabitius'],
 dispatch_along:['in_zodiaco_lon','alcabitius','core_alchabitius'],
 dispatch_jones:['in_zodiaco_abs','alcabitius','core_alchabitius'],
 dispatch_legacy:['horosa_legacy','alcabitius','core_alchabitius'],
 method_along:['in_zodiaco_lon','alcabitius','in_zodiaco_lon'],
 method_jones:['in_zodiaco_abs','alcabitius','in_zodiaco_abs'],
 method_legacy:['horosa_legacy','alcabitius','horosa_legacy']};
if(!projections[method])throw Error('未知方法 '+method);
const [projection,frame,pdMethod=method]=projections[method];
const charts={
 'hangzhou-day':{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 'hangzhou-night':{date:'1990/01/01',time:'23:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 'southern-2024':{date:'2024/04/05',time:'05:06:00',zone:'-08:00',lat:'57s52',lon:'124w46'},
 'beijing-sidereal':{date:'1990/03/15',time:'12:30:00',zone:'+08:00',lat:'39n54',lon:'116e28',zodiacal:1,siderealAyanamsa:'fagan_bradley'},
};
if(!charts[chartName])throw Error('未知命盘 '+chartName);
const optionCases=[
 ['base',{}],['antiscia',{pdAntiscia:1}],['terms',{pdTerms:1}],
 ['parallel',{pdParallel:1}],['rapt',{pdRaptParallel:1}],
 ['significators',{pdSignificators:['Desc','IC']}],
 ['promissors',{pdPromissorTypes:['cusps']}],
 ['all-significators',{pdSignificators:['Desc','IC','Spirit','Syzygy','Cusps','Stars','Lots']}],
 ['all-promissors',{pdPromissorTypes:['cusps','stars','lots']}],
 ['combined',{pdAntiscia:1,pdTerms:1,pdParallel:1,pdRaptParallel:1,
  pdSignificators:['Desc','IC'],pdPromissorTypes:['cusps']}],
];
const windowCases=[
 ['direct-only',{pdDirect:1,pdConverse:0}],['converse-only',{pdDirect:0,pdConverse:1}],
 ['neither',{pdDirect:0,pdConverse:0}],
 ['neither-combined',{pdDirect:0,pdConverse:0,pdAntiscia:1,pdTerms:1,pdParallel:1,pdRaptParallel:1}],
 ['years-181',{pdYears:181}],['years-360',{pdYears:360}],['years-400',{pdYears:400}],
 ['years-800',{pdYears:800}],
 ['years-400-combined',{pdYears:400,pdAntiscia:1,pdTerms:1,pdParallel:1,pdRaptParallel:1}],
];
const wideCases=optionCases.filter(([name])=>['base','all-significators','all-promissors','combined'].includes(name));
const dayTerms=Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
const nightTerms=Array.from({length:12},()=>[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]]);
const termCases=[
 ['egyptian',{termsVariant:0}],['ptolemy',{termsVariant:1}],['ptolemy-leo',{termsVariant:1,leoBoundFirst:1}],
 ['classical',{termsVariant:2}],['classical-gemini',{termsVariant:2,geminiBoundEmended:1}],
 ['chaldean',{termsVariant:3}],['custom-day-only',{termsVariant:4,customTermsDay:dayTerms}],
 ['custom-day-night',{termsVariant:4,customTermsDay:dayTerms,customTermsNight:nightTerms}],
 ['invalid-custom',{termsVariant:4,customTermsDay:[]}],
 ['invalid-night',{termsVariant:4,customTermsDay:dayTerms,customTermsNight:[]}],
 ['invalid-day-valid-night',{termsVariant:4,customTermsDay:[],customTermsNight:nightTerms}],
].map(([name,options])=>[name,{...options,pdTerms:1}]);
const timeKeys=['Ptolemy','Naibod','TrueSolarArc','SymbolicSolarArc','Cardano','Umar','Wollner',
 'Plantiko','Simmonite','SynodicYear','Kepler','Brahe','Kundig','SymbolicDegree','SymbolicYear',
 'SymbolicMoon','SymbolicMonth','Quarterly','Quinary','Duodenary','Novenary','SelfMeasure',
 'NaibodRA','AscendantArc','VanDam','User'];
const keyCases=timeKeys.map(key=>[key,{pdTimeKey:key,...(key==='User'?{pdTimeKeyCustom:2.5}:{}),
 pdAntiscia:1,pdTerms:1,pdParallel:1,pdRaptParallel:1,pdSignificators:['Desc','IC']}]);
const aspectCases=[[],[0],[60],[90],[120],[180],[60,90,120,180],[0,90,180]]
 .map(aspects=>[aspects.length?aspects.join('-'):'empty',{
  pdaspects:aspects,pdAntiscia:1,pdTerms:1,pdParallel:1,pdRaptParallel:1,
  pdSignificators:['Desc','IC'],pdPromissorTypes:['cusps'],
 }]);
const aspectMode=type=>aspectCases.map(([name,variant])=>[name,{...variant,pdtype:type}]);
const cases={options:optionCases,window:windowCases,wide:wideCases,keys:keyCases,terms:termCases,
 aspects:aspectCases,aspectsZ:aspectMode(0),aspectsTermCW:aspectMode(2),aspectsTermCCW:aspectMode(3)}[suite];
if(!cases)throw Error('未知测试组 '+suite);
const reports=[];let failed=false;
const out='.artifacts/direction-sky/mundane-core-options/'+method+'/'+chartName+'/'+suite;await mkdir(out,{recursive:true});
for(const [name,variant] of cases){
 const params={zodiacal:0,...charts[chartName],hsys:1,
  pdMethod,pdProjection:projection,pdFrame:frame,pdFramework:'aspect',pdTimeKey:'Ptolemy',
  pdYears:50,pdtype:1,pdDirect:1,pdConverse:1,...variant};
 const run=spawnSync('.data/reference-v312/runtime/windows/python/python.exe',['scripts/audit/direction-pd3d-reference.py'],{
  input:JSON.stringify(params),encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});
 if(run.status!==0)throw Error(name+': '+run.stderr);
 const source=JSON.parse(run.stdout);
 const response=await fetch(origin+'/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'pd_sky_geometry',params})});
 const envelope=await response.json(),native=envelope.Result;
 const key=r=>`${r.prom}|${r.sig}|${r.cat}|${r.date}`;
 const sort=(a,b)=>key(a).localeCompare(key(b))||a.arc-b.arc;
 const a=[...source.rows].sort(sort),b=[...(native?.rows||[])].sort(sort);
 const setErrors=[];
 for(let i=0;i<Math.max(a.length,b.length);i++)if(!a[i]||!b[i]||key(a[i])!==key(b[i])||Math.abs(a[i].arc-b[i].arc)>1e-7)setErrors.push({reference:a[i],local:b[i]});
 const orderDiff=source.rows.reduce((n,a,i)=>{const b=native?.rows?.[i];return n+(!b||key(a)!==key(b)||Math.abs(a.arc-b.arc)>1e-7?1:0)},Math.max(0,(native?.rows?.length||0)-source.rows.length));
 const pointKeys=new Set([...Object.keys(source.points),...Object.keys(native?.points||{})]);
 const pointErrors=[...pointKeys].filter(k=>{const a=source.points[k],b=native?.points?.[k];return !a||!b||['lon','lat','ra','decl','raZ','declZ'].some(f=>!Number.isFinite(b[f])||Math.abs(a[f]-b[f])>1e-7)||a.kind!==b.kind});
 const circleKeys=new Set([...Object.keys(source.circles),...Object.keys(native?.circles||{})]);
 const circleErrors=[...circleKeys].filter(k=>{const a=source.circles[k],b=native?.circles?.[k];if(!a||!b||a.type!==b.type)return true;if(a.type!=='sampled')return false;const x=a.points.flat(),y=b.points.flat();return x.length!==y.length||x.some((p,i)=>['ra','decl','lon','lat'].some(f=>!Number.isFinite(y[i]?.[f])||Math.abs(p[f]-y[i][f])>1e-5))});
 const summary={name,params,status:response.status,error:envelope.error||envelope.message||null,sourceRows:a.length,nativeRows:b.length,setDiff:setErrors.length,orderDiff,pointDiff:pointErrors.length,circleDiff:circleErrors.length,examples:setErrors.slice(0,3),pointExamples:pointErrors.slice(0,6),circleExamples:circleErrors.slice(0,6)};
 reports.push(summary);console.log(JSON.stringify(summary));
 await writeFile(`${out}/${name}.json`,JSON.stringify({params,source,native},null,2));
 if(!response.ok||setErrors.length||orderDiff||pointErrors.length||circleErrors.length)failed=true;
}
await writeFile(`${out}/report.json`,JSON.stringify(reports,null,2));
if(failed)process.exitCode=1;
