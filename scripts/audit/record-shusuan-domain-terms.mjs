// Record current reference terminology only. Numeric expectations remain in the original goldens.
// This recorder reads the reference service and frozen prior golden inputs; it never calls the native product.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import path from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex');
const referenceBase=process.env.SHUSUAN_REFERENCE_BASE||'http://127.0.0.1:8899';
const referenceRoot=process.env.SHUSUAN_REFERENCE_ROOT||'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const output={generatedAt:new Date().toISOString(),referenceBase,scope:'Only independently verified 干 to 乾 corrections; original numeric and all other expectations retained.',sources:{},cases:[]};
const raw=[];
function qianOnly(before,after){return typeof after==='string'&&before.length===after.length&&Array.from({length:before.length},(_,i)=>i).every(i=>before[i]===after[i]||(before[i]==='干'&&after[i]==='乾'));}
function comparableSnapshot(before,after){
 const source=after.replace(/UTC([+-])0?(\d{1,2}):00/g,'UTC$1$2').split('\n');let n=0;
 const aligned=before.split('\n').map(line=>/^日界口径：/.test(line)?line:source[n++]);
 if(n!==source.length||aligned.some(line=>line===undefined))throw new Error('Reference snapshot structure changed beyond the documented day-boundary explanation');
 return aligned.join('\n');
}
function walk(before,after,pointer='',out=[]){
 if(typeof before==='string'){
  if(pointer==='/snapshot'&&typeof after==='string')after=comparableSnapshot(before,after);
  if(before!==after&&qianOnly(before,after))out.push({path:'/result'+pointer,before,after});
  return out;
 }
 if(Array.isArray(before)){for(let i=0;i<before.length;i++)walk(before[i],after?.[i],pointer+'/'+i,out);}
 else if(before&&typeof before==='object')for(const[k,v]of Object.entries(before))walk(v,after?.[k],pointer+'/'+k.replaceAll('~','~0').replaceAll('/','~1'),out);
 return out;
}
for(const kind of ['shaozi','tieban','beiji','xianqin']){
 const file='rust/server-rs/tests/goldens/'+kind+'.json.gz',bytes=await readFile(file),gold=JSON.parse(gunzipSync(bytes));
 const source='astropy/websrv/web'+kind+'srv.py';
 output.sources[source]=sha(await readFile(path.join(referenceRoot,source)));
 output.sources[file]=sha(bytes);
 for(const item of gold.cases){
  if(item.status!==200)continue;
  const p=item.request.params,[year,month,day]=p.date.split('-').map(Number),[hour,minute,second]=p.time.split(':').map(Number);
  const boundary=item.response.result.dayBoundary||{};
  const payload={...p,...p.options,lat:p.latitude,lon:p.longitude,year,month,day,hour,minute,second,gender:p.options?.[kind+'Sex']==='female'?0:1,pos:'',
   after23NewDay:boundary.after23NewDay??1,lateZiHourUseNextDay:boundary.lateZiHourUseNextDay??1};
  const response=await fetch(referenceBase+'/'+kind+'/pan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(60000)});
  const body=await response.text(),ref=JSON.parse(body);
  if(!response.ok||ref.ResultCode!==0)throw new Error(kind+'/'+item.id+' reference failed');
  const overlays=walk(item.response.result,ref.Result);
  raw.push({kind,id:item.id,request:payload,status:response.status,body:ref});
  output.cases.push({kind,id:item.id,request:item.request,responseSha256:sha(body),overlays});
 }
 console.log(kind+': '+output.cases.filter(x=>x.kind===kind).length+' reference inputs recorded');
}

const mountFile='web/tests/fixtures/ai-shaozi-tieban-mount-v313-oracle.json',mountBytes=await readFile(mountFile),mount=JSON.parse(mountBytes);
output.sources[mountFile]=sha(mountBytes);
output.aiMountCases=[];
for(const[index,item]of mount.cases.entries()){
 const p=item.params,[year,month,day]=p.date.split('-').map(Number),[hour,minute,second]=p.time.split(':').map(Number);
 const payload={...p,...item.options,lat:p.latitude,lon:p.longitude,year,month,day,hour,minute,second,gender:p.gender==='female'?0:1,pos:''};
 const response=await fetch(referenceBase+'/'+item.kind+'/pan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(60000)});
 const body=await response.text(),ref=JSON.parse(body);
 if(!response.ok||ref.ResultCode!==0)throw new Error('AI '+index+' reference failed');
 const overlays=walk({...item.pan,snapshot:item.snapshot},ref.Result);
 raw.push({scope:'ai-mount',index,kind:item.kind,request:payload,status:response.status,body:ref});
 output.aiMountCases.push({index,kind:item.kind,params:item.params,options:item.options,responseSha256:sha(body),overlays});
}
console.log('AI mount: '+output.aiMountCases.length+' reference inputs recorded');

await mkdir('.artifacts/shusuan-parity-repair',{recursive:true});
await writeFile('.artifacts/shusuan-parity-repair/domain-reference-responses.json',JSON.stringify(raw,null,2)+'\n');
await writeFile('rust/horosa-contract/test-data/shusuan-domain-term-overlays.json',JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({cases:output.cases.length,correctedStrings:output.cases.reduce((n,c)=>n+c.overlays.length,0)}));
