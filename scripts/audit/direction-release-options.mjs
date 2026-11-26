// Compare the release table to the actual v3.12 Python implementation.
// Save the complete reference metadata for independent Rust regression too.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';

const charts={
 day:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
 night:{date:'1990/01/01',time:'23:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
 sidereal:{date:'1990/03/15',time:'12:30:00',zone:'+08:00',lat:'39n54',lon:'116e28',zodiacal:1,siderealAyanamsa:'fagan_bradley'},
 southern:{date:'2024/04/05',time:'05:06:00',zone:'-08:00',lat:'57s52',lon:'124w46',zodiacal:0},
 waterday:{date:'1990/07/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
 waternight:{date:'1990/07/01',time:'23:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
 leo:{date:'1990/08/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
 gemini:{date:'1990/06/13',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0},
};
const chartName=process.argv[2]||'day';
const group=process.argv[3]||'all';
if(!charts[chartName])throw Error('未知命盘');
const day=Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
const night=Array.from({length:12},()=>[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]]);
const groups={
 projection:['ptolemy','placidus','regiomontanus','campanus','topocentric','placidus_under_pole','zodiacal','ra_direct','in_zodiaco_lon','horosa_legacy'].flatMap(projection=>[0,1].map(pdtype=>[`${projection}-${pdtype}`,{pdProjection:projection,pdtype}])),
 frame:['alcabitius','placidus','regiomontanus','campanus','topocentric','meridian','equal_hour_circle','porphyry','equal','wholesign','morinus','koch'].map(frame=>[frame,{pdFrame:frame}]),
 aspects:[[],[0],[60],[90],[120],[180],[0,90],[60,120],[0,60,90,120,180]].map((pdaspects,i)=>[`aspects-${i}`,{pdaspects}]),
 terms:[['egyptian',{termsVariant:0}],['ptolemy',{termsVariant:1}],['ptolemy-leo',{termsVariant:1,leoBoundFirst:1}],['classical',{termsVariant:2}],['classical-gemini',{termsVariant:2,geminiBoundEmended:1}],['chaldean',{termsVariant:3}],['custom-day',{termsVariant:4,customTermsDay:day}],['custom-day-night',{termsVariant:4,customTermsDay:day,customTermsNight:night}],['invalid-custom',{termsVariant:4,customTermsDay:[]}]],
 dignity:[['dorothean',{triplicity:'Dorothean'}],['ptolemaic',{triplicity:'Ptolemaic'}],['ptolemaic-water',{triplicity:'PtolemaicWaterVariant'}],['invalid-night',{termsVariant:4,customTermsDay:day,customTermsNight:[]}],['invalid-day-valid-night',{termsVariant:4,customTermsDay:[],customTermsNight:night}]],
 amendments:[['leo-default',{termsVariant:1}],['leo-enabled',{termsVariant:1,leoBoundFirst:true}],['leo-string',{termsVariant:1,leoBoundFirst:'true'}],['gemini-default',{termsVariant:2}],['gemini-enabled',{termsVariant:2,geminiBoundEmended:true}],['gemini-string',{termsVariant:2,geminiBoundEmended:'true'}]],
 window:[1,25,100,180,360,800].map(pdYears=>[`years-${pdYears}`,{pdYears}]).concat([['direction-off',{pdDirect:0,pdConverse:0}],['direct-only',{pdDirect:1,pdConverse:0}],['converse-only',{pdDirect:0,pdConverse:1}]]),
};
if(group!=='all'&&!groups[group])throw Error('未知选项组');
const cases=group==='all'?Object.entries(groups).flatMap(([g,items])=>items.map(([name,options])=>[`${g}-${name}`,options])):groups[group];
const out=`.artifacts/direction-sky/release-options/${chartName}-${group}`;
await mkdir(out,{recursive:true});
const reports=[],fixtures=[];let bad=false;
for(const [name,options] of cases){
 const params={...charts[chartName],hsys:1,pdFramework:'release',pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:180,pdtype:0,...options};
 const p=spawnSync('.data/reference-v312/runtime/windows/python/python.exe',['scripts/audit/direction-release-reference.py'],{input:JSON.stringify(params),encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});
 if(p.status!==0)throw Error(name+': '+p.stderr);
 const source=JSON.parse(p.stdout);
 const response=await fetch((process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:8093')+'/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'primary_direction',params})});
 const envelope=await response.json(),actual=envelope.Result?.pd||[];
 const differences=source.rows.map((s,i)=>({source:s,actual:actual[i]})).filter(({source:s,actual:a})=>!a||Math.abs(s[0]-a[0])>1e-7||s.slice(1).some((v,j)=>v!==a[j+1]));
 const diff=Math.abs(source.rows.length-actual.length)+differences.length;
 const report={name,chartName,status:response.status,sourceRows:source.rows.length,nativeRows:actual.length,diff,examples:differences.slice(0,2),error:envelope.error||envelope.message||null};
 console.log(JSON.stringify(report));reports.push(report);fixtures.push({name:`${chartName}-${name}`,params,rows:source.rows,info:source.info});
 await writeFile(`${out}/${name}.json`,JSON.stringify({params,source,actual},null,2));
 if(!response.ok||diff)bad=true;
}
await writeFile(`${out}/report.json`,JSON.stringify(reports,null,2));
await writeFile(`${out}/fixtures.json`,JSON.stringify(fixtures));
if(bad)process.exitCode=1;
