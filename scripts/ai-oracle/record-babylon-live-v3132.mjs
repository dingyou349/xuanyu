/** Capture the installed reference Babylon builder and live local RPCs for one synthetic birth. */
import {createHash} from 'node:crypto';
import Module from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createReferenceClient,exactDifferences} from '../audit/lib/reference-client.mjs';

const root=resolve('.');
const referenceRoot=resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const original=resolve(referenceRoot,'astrostudyui/src');
const reference=await createReferenceClient(referenceRoot);
const fieldsContract=JSON.parse(await readFile('pc-contract/operations.v1.json','utf8')).operations['astro.chart'].fields;
const birth={date:'1990-05-18',time:'16:30:00',zone:'+08:00',lat:39.9,lon:116.4,hsys:1,zodiacal:0,gender:1};
let referenceRequests=[],localRequests=[];
globalThis.localStorage={getItem:()=>null};
globalThis.__babylonOracleRequest=async(url,options)=>{
  const input=JSON.parse(options.body),response=await reference(url,input);
  if(response.status!==200||Number(response.data.ResultCode)!==0||!response.data.Result)throw Error(`${url}: reference failed`);
  const result=response.data.Result;
  referenceRequests.push({endpoint:url,input,result});
  return {Result:result};
};
globalThis.__babylonLiveRpc=async(endpoint,params)=>{
  const response=await fetch('http://127.0.0.1:8090/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint,params}),signal:AbortSignal.timeout(120000)});
  const data=await response.json();
  if(!response.ok||Number(data.ResultCode)!==0||!data.Result)throw Error(`${endpoint}: local failed`);
  localRequests.push({endpoint:`/${endpoint}`,input:params,result:data.Result});
  return data;
};
const refPlugins={name:'babylon-reference-request',setup(b){
  b.onResolve({filter:/(?:^|\/)request$/},a=>({path:a.path,namespace:'oracle-request'}));
  b.onLoad({filter:/.*/,namespace:'oracle-request'},()=>({contents:'export default (...args)=>globalThis.__babylonOracleRequest(...args);',loader:'js'}));
  b.onResolve({filter:/(?:^|\/)constants$/},a=>({path:a.path,namespace:'oracle-constants'}));
  b.onLoad({filter:/.*/,namespace:'oracle-constants'},()=>({contents:"export const ServerRoot='';export const ResultKey='Result';",loader:'js'}));
}};
const localPlugins={name:'babylon-local-request',setup(b){
  b.onResolve({filter:/(?:^|\/)tauriBridge$/},a=>({path:a.path,namespace:'local-request'}));
  b.onLoad({filter:/.*/,namespace:'local-request'},()=>({contents:'export const invokeUniversalBackendRpc=(...args)=>globalThis.__babylonLiveRpc(...args);',loader:'js'}));
}};
async function bundle(entry,dir,name,plugin){
  const result=await build({stdin:{contents:entry,resolveDir:dir,loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',plugins:[plugin]});
  const mod=new Module(resolve(root,name));mod.filename=resolve(root,name);mod.paths=Module._nodeModulePaths(root);
  mod._compile(result.outputFiles[0].text,mod.filename);return mod.exports;
}
const ref=await bundle("import DateTime from './components/comp/DateTime';import * as snapshot from './utils/babylonAiSnapshot';import * as schools from './divination/babylon/babylonSchools';export {DateTime,snapshot,schools};",original,'__babylon_reference.cjs',refPlugins);
const local=await bundle("export * from './platform/babylon/mountSnapshot';",resolve(root,'web/src'),'__babylon_local.cjs',localPlugins);
const post=async(url,payload)=>{
  const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw Error(`${url}: HTTP ${response.status}`);
  return response.json();
};
const cases=[{id:'default',settings:{}},{id:'system-b-arsacid',settings:{babylonScheme:'systemB',babylonEra:'arsacid'}}];
for(const item of cases){
  referenceRequests=[];localRequests=[];
  const dt=new ref.DateTime({ad:1,year:1990,month:5,date:18,hour:16,minute:30,second:0,zone:birth.zone});
  const fields=Object.fromEntries(Object.entries({...birth,lat:'39n54',lon:'116e24',ad:1,gpsLat:0,gpsLon:0}).map(([key,value])=>[key,{value}]));
  fields.date={value:dt};fields.time={value:dt};
  let opts;
  if(item.settings.babylonScheme||item.settings.babylonEra){
    const id=item.settings.babylonScheme||'swissA10',scheme=ref.schools.schemeOf(id);
    opts={...ref.schools.judgeOpts(id,item.settings.babylonEra?{era:item.settings.babylonEra}:{}),ephemerisSource:scheme.backend.ephemerisSource,solstice:scheme.backend.solstice,schemeCn:scheme.cn};
  }
  const expected=await ref.snapshot.buildBabylonSnapshotForFields(fields,opts);
  if(referenceRequests.length!==4||!expected)throw Error(`${item.id}: incomplete reference`);
  const params=local.babylonMountParams({...birth,...item.settings});
  const input=Object.fromEntries(Object.entries(params).filter(([key])=>Object.hasOwn(fieldsContract,key)));
  input.lat=String(input.lat);input.lon=String(input.lon);
  const envelope=await post('http://127.0.0.1:8090/api/v1/pc/operations',{version:1,operation:'astro.chart',params:input});
  if(Number(envelope.response?.ResultCode)!==0||!envelope.response.Result)throw Error(`${item.id}: local chart failed`);
  const localNatal=envelope.response.Result;
  const text=await local.buildBabylonMountSnapshot(localNatal,{...birth,...item.settings});
  const referenceNatal=referenceRequests[0].result;
  const planetData=chart=>Object.fromEntries(chart.chart.objects.filter(row=>['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'].includes(row.id)).map(row=>[row.id,{lon:row.lon,lat:row.lat}]));
  const natalDiff=exactDifferences(planetData(referenceNatal),planetData(localNatal),3);
  const ephemerisDiffs=referenceRequests.slice(1).map((row,index)=>exactDifferences(row.result,localRequests[index]?.result,3));
  Object.assign(item,{expected,localText:text,referenceRequests:structuredClone(referenceRequests),localRequests:structuredClone(localRequests),localNatal});
  console.log(JSON.stringify({id:item.id,textEqual:expected===text,expectedLength:expected.length,localLength:text.length,natalDiff,ephemerisDiffs}));
}
const hash=async path=>createHash('sha256').update(await readFile(resolve(original,path))).digest('hex');
await writeFile('web/tests/fixtures/ai-babylon-live-v3132-oracle.json.gz',gzipSync(JSON.stringify({birth,cases,source:'Reference workspace Babylon formatter and existing reference services; local real astro.chart and ephemeris',
  formatterHashes:{snapshot:await hash('utils/babylonAiSnapshot.js'),schools:await hash('divination/babylon/babylonSchools.js')}})),{flag:'wx'});
