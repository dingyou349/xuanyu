// Audit only: compare synthetic numerology requests with the running reference and native services.
// Uses no accounts, archives, AI providers or databases. A mismatch returns exit code 1.
// Includes deliberately tested reference-supported fields that the native contract may reject.
import { mkdir, writeFile } from 'node:fs/promises';
const out=process.env.SHUSUAN_AUDIT_OUTPUT||'.artifacts/shusuan-parity-audit';
const referenceBase=process.env.SHUSUAN_REFERENCE_BASE||'http://127.0.0.1:8899';
const nativeBase=process.env.SHUSUAN_NATIVE_BASE||'http://127.0.0.1:8090';
const births=[{date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,gender:'male'}, {date:'1988-05-20',time:'23:30:00',zone:'+08:00',latitude:31.2,longitude:121.5,gender:'female'}];
const cases=[];
for(const kind of ['shaozi','tieban','fendjing','beiji','nanji','chunzi'])for(const [i,p] of births.entries())cases.push({id:kind+'-birth-'+i,kind,params:p,options:{}});
const add=(id,kind,options,birth=0)=>cases.push({id,kind,params:births[birth],options});
add('shaozi-ke-key','shaozi',{ke:'三刻',useKey:false},1);
add('shaozi-four-pillars','shaozi',{yearGz:'甲子',monthGz:'丙寅',dayGz:'甲子',hourGz:'甲子'});
add('tieban-suanpan','tieban',{method:'suanpan',startAge:9,dayunSteps:3},1);
add('fendjing-manual','fendjing',{stemOverride:true,yearStem:'甲',hourStem:'乙'},1);
add('beiji-query-manual','beiji',{beijiKeMode:'manual',beijiKe:1,beijiLookupCode:'1111',beijiKeyword:'姻緣'},1);
add('nanji-selection','nanji',{nanjiSection:'午部',nanjiJianchu:'執',nanjiXiu:'井',nanjiPasswordCode:'跳重',nanjiChart:6,nanjiPalace:'亥',nanjiDegree:0});
add('nanji-manual','nanji',{nanjiMode:'manual',nanjiLunarYear:2000,nanjiSolarMonth:4,nanjiHourZhi:'卯',nanjiAfterLichun:false,nanjiDayGan:'甲',nanjiDayZhi:'子'},1);
add('chunzi-lookup-tags','chunzi',{chunziKeMode:'manual',chunziKe:8,chunziLunarMode:'manual',chunziLunarMonth:5,chunziLunarDay:12,chunziResultLimit:10,chunziMansion:'虛',chunziHourBranch:'卯',chunziLookupCode:'毕龙6巳、室巨9未',chunziKeyword:'妻宫',chunziTags:'先去父,石皮'},1);
add('chunzi-off','chunzi',{chunziKeMode:'none',chunziLunarMode:'none'});
add('shaozi-partial-blank','shaozi',{yearGz:'甲子',monthGz:'',dayGz:'',hourGz:''});
for(const method of ['kunji','suanpan'])add('tieban-complete-'+method,'tieban',{method,startAge:0,dayunSteps:12,yearGz:'甲子',monthGz:'丙寅',dayGz:'甲子',hourGz:'甲子',fatherBirthYear:1960,fatherDeathYear:2040,motherBirthYear:1962,motherDeathYear:2050,siblingsInfo:'合成三兄弟',maritalStatus:'合成已婚',childrenInfo:'合成一子'});

function referencePresentation(result,kind,options){
 const text=result?.snapshot;
 if(kind!=='tieban'||options.method!=='suanpan'||typeof text!=='string')return {text,correction:null};
 const rows=result.sections?.find(s=>s.title==='大运')?.rows,dayun=result.tieban?.dayun;
 if(!Array.isArray(rows)||!Array.isArray(dayun)||rows.length!==dayun.length)throw new Error('Reference suanpan dayun shape changed');
 const before=rows.map(row=>row.label+'：'+row.value).join('\n');
 const after=dayun.map((row,i)=>{
  if(rows[i].label!=='岁'||!String(rows[i].value).startsWith('｜')||!Number.isInteger(row.dayun_number)||!Number.isInteger(row.total_number))throw new Error('Reference presentation bug changed; review required');
  return row.dayun_number+'岁：'+row.total_number+rows[i].value;
 }).join('\n');
 if(!text.includes('[大运]\n'+before))throw new Error('Reference suanpan snapshot layout changed');
 return {text:text.replace('[大运]\n'+before,'[大运]\n'+after),correction:{
  reason:'Reference sections read kunji age/tiaowen_number; suanpan raw results supply dayun_number/total_number. Preserve raw reference and compare the corrected presentation against those independent values.',
  before,after}};
}

const boundary={after23NewDay:1,lateZiHourUseNextDay:1};
const normalize=s=>s.replace(/^日界口径：.*\n/gm,'').replace(/UTC([+-])0?(\d{1,2}):00/g,'UTC$1$2').trim();
const report={generatedAt:new Date().toISOString(),head:process.env.SHUSUAN_AUDIT_HEAD||'working-tree',normalization:['remove extra dayBoundary explanatory line','normalize whole-hour timezone labels UTC+08:00 to UTC+8'],cases:[]};
for(const item of cases){
 const p=item.params,[year,month,day]=p.date.split('-').map(Number),[hour,minute,second]=p.time.split(':').map(Number);
 const options={...(item.kind==='beiji'?{}:{after23NewDay:true,lateZiHourUseNextDay:true}),...item.options,[item.kind+'Sex']:p.gender};
 const payload={...p,...boundary,...item.options,...(Object.hasOwn(item.options,'nanjiAfterLichun')?{nanjiAfterLichun:item.options.nanjiAfterLichun?'1':'0'}:{}),year,month,day,hour,minute,second,lat:p.latitude,lon:p.longitude,gender:p.gender==='female'?'0':'1',pos:''};
 const nativePayload={kind:item.kind,name:'数算审计合成样本',params:{...p,options}};
 const rr=await fetch(referenceBase+'/'+item.kind+'/pan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(60000)});
 const ref=await rr.json();
 const nr=await fetch(nativeBase+'/api/v1/charts/calculate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(nativePayload),signal:AbortSignal.timeout(60000)});
 const nat=await nr.json();
 const presentation=referencePresentation(ref.Result,item.kind,item.options);
 const a=typeof presentation.text==='string'?normalize(presentation.text):null,b=typeof nat.result?.snapshot==='string'?normalize(nat.result.snapshot):null;
 const expected=a?.split('\n')||[],actual=b?.split('\n')||[];
 const differences=[];for(let i=0;i<Math.max(expected.length,actual.length);i++)if(expected[i]!==actual[i])differences.push({line:i+1,reference:expected[i]??null,local:actual[i]??null});
 const ok=rr.ok&&nr.ok&&a!==null&&b!==null&&differences.length===0;
 report.cases.push({...item,referencePayload:payload,nativePayload,referenceStatus:rr.status,nativeStatus:nr.status,referenceGender:ref.Result?.gender,nativeGender:nat.result?.gender,ok,differences,referenceSnapshot:ref.Result?.snapshot,comparisonReferenceSnapshot:presentation.text,referencePresentationCorrection:presentation.correction,nativeSnapshot:nat.result?.snapshot,error:ref.Message||nat.message||nat.error});
 console.log(item.id+': '+(ok?'PASS':('DIFF '+differences.length+' lines HTTP '+rr.status+'/'+nr.status)));}

report.nativeChecks=[];
for(const kind of ['shaozi','tieban'])for(const field of ['yearGz','monthGz','dayGz','hourGz']){
 const nr=await fetch(nativeBase+'/api/v1/charts/calculate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind,name:'数算非法组合回归',params:{...births[0],options:{[field]:'甲丑'}}}),signal:AbortSignal.timeout(60000)});
 report.nativeChecks.push({id:kind+'-reject-'+field,status:nr.status,ok:nr.status===400});
}
const aliasResponse=await fetch(nativeBase+'/api/v1/charts/calculate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'shusuan',name:'主邵子别名回归',params:births[0]}),signal:AbortSignal.timeout(60000)});
const aliasBody=await aliasResponse.json();
report.nativeChecks.push({id:'raw-ui-alias-rejected-by-canonical-contract',status:aliasResponse.status,ok:aliasResponse.status===400,reason:'The browser sanitizes shusuan to shaozi before transport; the strict raw contract accepts canonical kinds only.'});
report.nativeChecksPassed=report.nativeChecks.filter(c=>c.ok).length;

 report.total=report.cases.length;report.passed=report.cases.filter(c=>c.ok).length;report.failed=report.total-report.passed;
 await mkdir(out,{recursive:true});await writeFile(out+'/live-service-parity.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({total:report.total,passed:report.passed,failed:report.failed,nativeChecks:report.nativeChecks.length,nativeChecksPassed:report.nativeChecksPassed}));process.exitCode=report.failed||report.nativeChecksPassed!==report.nativeChecks.length?1:0;
