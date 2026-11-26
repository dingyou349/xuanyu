/** Capture reference midpoint calculations and full text for one synthetic birth. */
import {createHash} from 'node:crypto';
import Module from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createReferenceClient,exactDifferences} from '../audit/lib/reference-client.mjs';

const root=resolve('.');
const output='web/tests/fixtures/ai-germany-live-v3132-oracle.json.gz';
const sourceDescription='Reference workspace Germany formatter with existing reference /chart and /germany/midpoint services; local astro.chart and astro.germany';
const refresh=process.argv.includes('--refresh-owned');
if(refresh){
  const existing=JSON.parse(gunzipSync(await readFile(output)).toString('utf8'));
  if(existing.source!==sourceDescription || existing.birth?.date!=='1990-05-18' ||
    JSON.stringify(existing.cases?.map(row=>row.id))!==JSON.stringify(['default','right-ascension','declination','cosmobiology']))
    throw Error('Refusing to replace an unrelated Germany fixture');
}
const referenceRoot=resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const original=resolve(referenceRoot,'astrostudyui/src');
const reference=await createReferenceClient(referenceRoot);
const main=await readFile(resolve(original,'components/germany/AstroMidpoint.js'),'utf8');
const imp=(names,file)=>`import ${names} from ${JSON.stringify(resolve(original,file))};`;
const entry=[
  imp('* as AstroConst','constants/AstroConst'),imp('{signDegMin,astroMsgText as msg}','components/astro/AstroHelper'),
  imp('{buildAstroSnapshotContent}','utils/astroAiSnapshot'),imp('{getStoredUranianDisplay,dialBaseDegText,dialBaseLabel}','components/germany/UranianDialStyle'),
  imp('{personalSetForSchool,SCHOOL_OPTIONS,germanyMidpointRequestParams,schoolToBackendParams}','components/germany/UranianSchools'),
  imp('{medicalMeaning,factorLabel}','data/uranianMeanings'),imp('{tnpReferenceList,TNP_CALIBRE_NOTE,TNP_GROUP_LABEL}','data/uranianTnpReference'),
  imp('{planetaryPictures,midpointList,spiegelContacts,solarArcDirections,compositeChart,SA_RATE,planetHouse,rectificationHits}','utils/uranianDial'),
  imp('{solveFormula,formulaHitText}','utils/uranianFormula'),imp('{momentOfCivilDateTimeStr}','utils/civilMoment'),
  `import moment from ${JSON.stringify(resolve(original,'../node_modules/moment'))};`,
  main.slice(main.indexOf('const SA_KEY_LABEL'),main.indexOf('\n',main.indexOf('const SA_KEY_LABEL'))),
  main.slice(main.indexOf('const SNAP_URANIAN'),main.indexOf('\n',main.indexOf('const SNAP_URANIAN'))),
  main.slice(main.indexOf('function round3'),main.indexOf('// PERF-R8 P2')),
  main.slice(main.indexOf('export function buildDeclinationSection'),main.indexOf('// 供 AI 分析无头复算')),
  main.slice(main.indexOf('const HF_FRAMES'),main.indexOf('class AstroMidpoint')),
  'export {getStoredUranianDisplay};',
].join('\n');
async function bundle(contents,dir,name){
  const result=await build({stdin:{contents,resolveDir:dir,loader:'jsx'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',loader:{'.js':'jsx'},alias:{
    'opencc-js/dist/umd/cn2t.js':resolve(root,'web/node_modules/opencc-js/dist/umd/cn2t.js'),
    'opencc-js/dist/umd/t2cn.js':resolve(root,'web/node_modules/opencc-js/dist/umd/t2cn.js'),
  }});
  const mod=new Module(resolve(root,name));mod.filename=resolve(root,name);mod.paths=Module._nodeModulePaths(root);
  mod._compile(result.outputFiles[0].text,mod.filename);return mod.exports;
}
globalThis.localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
const ref=await bundle(entry,original,'__germany_reference.cjs');
const local=await bundle(`export {computeGermanyMount} from ${JSON.stringify(resolve(root,'web/src/ai/germanyMountComputation.ts'))};`,root,'__germany_local.cjs');
const birth={date:'1990-05-18',time:'16:30:00',zone:'+08:00',lat:39.9,lon:116.4,gender:1,hsys:1,zodiacal:0};
const cases=[
  {id:'default',settings:{}},
  {id:'right-ascension',settings:{mpCoord:'ra',strictFactors:true}},
  {id:'declination',settings:{mpCoord:'decl',showHouseFrames:false}},
  {id:'cosmobiology',settings:{school:'cosmo',orb:1.5,orbPersonal:5,showHouseFrames:false,showDeclination:false}},
];
for(const item of cases){
  const requests=[];
  const calculate=async(payload)=>{
    const operation=payload.fullGermany?'astro.germany':'astro.chart';
    const response=await fetch('http://127.0.0.1:8090/api/v1/pc/operations',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({version:1,operation,params:payload.params}),signal:AbortSignal.timeout(120000)});
    const data=await response.json();
    if(!response.ok||Number(data.response?.ResultCode)!==0||!data.response.Result)throw Error(`${item.id}: local ${operation} failed`);
    // Snapshot formatter mutates chart and midpoint objects with display names;
    // capture their actual service response before passing them to it.
    requests.push({operation,params:payload.params,result:structuredClone(data.response.Result)});
    return {kind:payload.kind,params:payload.params,result:data.response.Result};
  };
  const src={params:birth,settings:{germany:item.settings}};
  const text=await local.computeGermanyMount(src,birth,{calculate});
  const natal=requests.find(row=>row.operation==='astro.chart');
  const midpoint=requests.find(row=>row.operation==='astro.germany');
  if(!natal||!midpoint)throw Error(`${item.id}: missing local requests`);
  const referenceNatal=await reference('/chart',{...natal.params,cid:null});
  const referenceMidpoint=await reference('/germany/midpoint',midpoint.params);
  if(referenceNatal.status!==200||Number(referenceNatal.data?.ResultCode)!==0||referenceMidpoint.status!==200||Number(referenceMidpoint.data?.ResultCode)!==0)
    throw Error(`${item.id}: reference request failed`);
  const chart=referenceNatal.data.Result,mp=referenceMidpoint.data.Result;
  const fields=Object.fromEntries(Object.entries(natal.params).map(([key,value])=>[key,{value}]));
  fields.date={value:{format:fmt=>fmt==='YYYY/MM/DD'?natal.params.date:natal.params.date.replaceAll('/','-')}};
  fields.time={value:{format:()=>natal.params.time}};
  const display={...ref.getStoredUranianDisplay(),...item.settings};
  const expected=String(ref.buildGermanySnapshotText(natal.params,structuredClone(chart),structuredClone(mp),fields,null,display)).trim();
  const chartDiff=exactDifferences(chart,natal.result,3),midpointDiff=exactDifferences(mp,midpoint.result,3);
  Object.assign(item,{expected,localText:text,referenceChart:chart,referenceMidpoint:mp,requests});
  console.log(JSON.stringify({id:item.id,textEqual:text===expected,expectedLength:expected.length,localLength:text.length,chartDiff,midpointDiff}));
}
await writeFile(output,gzipSync(JSON.stringify({birth,cases,source:sourceDescription,
  formatterSha256:createHash('sha256').update(main).digest('hex')})),{flag:refresh?'w':'wx'});
