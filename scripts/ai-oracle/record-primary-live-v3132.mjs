/** Record a single synthetic birth against the current reference primary source and native service. */
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import Module from 'node:module';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {createReferenceClient,exactDifferences} from '../audit/lib/reference-client.mjs';

const root=resolve('.');
const referenceRoot=resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const original=resolve(referenceRoot,'astrostudyui/src');
const python=process.env.HOROSA_REFERENCE_PYTHON || 'C:/Users/mi/AppData/Local/HorosaDesktop/embedded-runtime/b06656f03a56e530df3b738d1ddcef7c86c04405/rt/python/python.exe';
const extended=process.argv.includes('--extended');
const output=resolve(`web/tests/fixtures/ai-primary-live-v3132${extended?'-extended':''}-oracle.json.gz`);
const read=path=>readFile(resolve(original,path),'utf8');
const birth={date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39.9',lon:'116.4',hsys:1,zodiacal:0,gender:1};
const frozenNow='2026-11-10T04:00:00.000Z';
const post=async (url,payload)=>{
  const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(180000)});
  if(!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  return response.json();
};
const reference=await createReferenceClient(referenceRoot);
const referenceChart=await reference('/chart',birth);
const nativeChart=await post('http://127.0.0.1:8090/api/v1/pc/operations',{version:1,operation:'astro.chart',params:birth});
if(referenceChart.status!==200 || Number(referenceChart.data?.ResultCode)!==0 || Number(nativeChart.response?.ResultCode)!==0)
  throw Error('Synthetic natal chart failed');
const refNatal=referenceChart.data.Result,localNatal=nativeChart.response.Result;
const imp=(names,file)=>`import ${names} from ${JSON.stringify(resolve(original,file))};`;
const tableSource=await read('components/direction/AstroDirectMain.js');
const tableStart=tableSource.indexOf('const AI_EXPORT_PLANET_INFO ='),tableEnd=tableSource.indexOf('function buildFirdariaSnapshotText',tableStart);
if(tableStart<0 || tableEnd<0) throw Error('Reference table formatter markers changed');
const tableEntry=[
  imp('* as AstroConst','constants/AstroConst'),imp('* as AstroText','constants/AstroText'),
  imp('* as AstroHelper','components/astro/AstroHelper'),imp('{appendPlanetHouseInfoById}','utils/planetHouseInfo'),
  imp('{buildCurrentMomentLines,buildMethodNoteLines}','utils/astroAiSnapshot'),imp('{civilInstantMsOfStr}','utils/dateStrSafe'),
  imp('{getPdMethodLabel,getPdTimeKeyLabel,PD_FRAME_LABELS,PD_FRAMEWORK_LABELS,PD_TYPE_LABELS,normalizePdType,pdTypeBaselineNote,pdStarPointText,pdExtraSettingLines,PD_SIGNIFICATOR_OPTIONS,PD_PROMISSOR_TYPE_OPTIONS,pdExtensionLabels,pdProjectionLabelWithGeometry,pdDisplayMethod,isPdExtensionPromissorId}','utils/primaryDirectionSync'),
  'const safeHelperLines=(fn,...args)=>typeof fn==="function"?fn(...args):[];const readPdSphereStamp=()=>null;',
  tableSource.slice(tableStart,tableEnd),'export {buildPrimaryDirectSnapshotText};',
].join('\n');
const headless=await read('utils/aiAnalysisContext/primaryDirection.js');
const page=await read('components/astro/AstroPrimaryDirectionChart.js');
const chartEntry=[
  imp('DateTime','components/comp/DateTime'),imp('* as AstroConst','constants/AstroConst'),
  imp('{buildStarAndLotPositionLines,buildHouseCuspLines}','utils/astroAiSnapshot'),
  imp('{getPdTimeKeyLabel,DEFAULT_PD_METHOD,DEFAULT_PD_TIME_KEY,DEFAULT_PD_TYPE,DEFAULT_PD_PROJECTION,DEFAULT_PD_FRAME,PD_FRAME_LABELS,pickPdExtraSettings,pdProjectionLabelWithGeometry,PD_EXTRA_SETTING_SPECS,pdExtraSettingValueLabel,pdChartDateRequestParams,pdDisplayMethod}','utils/primaryDirectionSync'),
  "const PD_DISPLAY_ZONE='+00:00';",
  page.slice(page.indexOf('const CORE_PD_SUPPORTED_BASE_IDS ='),page.indexOf('\nfunction ',page.indexOf('const CORE_PD_SUPPORTED_BASE_IDS ='))),
  page.slice(page.indexOf('function buildBirthDateTime('),page.indexOf('function normalizeSignDegree(')),
  page.slice(page.indexOf('export function defaultPdChartDateTime('),page.indexOf('\nclass AstroPrimaryDirectionChart')),
  'const Constants={ServerRoot:""};let result,requestBody;',
  'async function request(_url,opts){requestBody=JSON.parse(opts.body);return {Result:result};}',
  'export function setResult(v){result=v;} export function getRequest(){return requestBody;}',
  'const PD_YEAR_DAYS_SPEC=PD_EXTRA_SETTING_SPECS.find(s=>s.key==="pdYearDays");',
  headless.slice(headless.indexOf('function pdSplitDegreeText(')),
].join('\n');
async function moduleOf(entry,dir,name){
  const bundle=await build({stdin:{contents:entry,resolveDir:dir,loader:'jsx'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',loader:{'.js':'jsx'},alias:{
    'opencc-js/dist/umd/cn2t.js':resolve(root,'web/node_modules/opencc-js/dist/umd/cn2t.js'),
    'opencc-js/dist/umd/t2cn.js':resolve(root,'web/node_modules/opencc-js/dist/umd/t2cn.js'),
  }});
  const mod=new Module(resolve(root,name));mod.filename=resolve(root,name);mod.paths=Module._nodeModulePaths(root);
  mod._compile(bundle.outputFiles[0].text,mod.filename);return mod.exports;
}
const tableBuilder=await moduleOf(tableEntry,original,'__primary_reference_table.cjs');
const chartBuilder=await moduleOf(chartEntry,original,'__primary_reference_chart.cjs');
const production=await moduleOf(`export {computePrimaryDirectMount,computePrimaryDirChartMount} from ${JSON.stringify(resolve(root,'web/src/ai/primaryMountComputation.ts'))};`,root,'__primary_local.cjs');
const originalDate=Date,originalTz=process.env.TZ,fixed=originalDate.parse(frozenNow);
class FrozenDate extends originalDate {constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
globalThis.Date=FrozenDate;process.env.TZ='Asia/Shanghai';
globalThis.localStorage={getItem:()=>null};globalThis.sessionStorage={getItem:()=>null};
const nativeNatal={params:{...birth,lat:39.9,lon:116.4,date:'1990-05-18'},result:localNatal};
const source=(method,params)=>{
  const run=spawnSync(python,[resolve('scripts/ai-oracle/primary-source-reference-v3132.py')],{input:JSON.stringify({method,params}),encoding:'utf8',timeout:180000,maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});
  if(run.error || run.status!==0) throw Error(`Reference ${method}: ${run.error||run.stderr}`);
  return JSON.parse(run.stdout);
};
const standardCases=[
  {id:'table-core',key:'primarydirect',settings:{pdYears:30,pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdtype:0}},
  {id:'table-zodiacal-placidus',key:'primarydirect',settings:{pdYears:30,pdMethod:'placidus',pdProjection:'placidus',pdFrame:'koch',pdTimeKey:'Naibod',pdtype:0,pdDirect:1,pdConverse:1}},
  {id:'table-mundane-placidus',key:'primarydirect',settings:{pdYears:30,pdMethod:'placidus',pdProjection:'placidus',pdFrame:'placidus',pdTimeKey:'Naibod',pdtype:1,pdDirect:1,pdConverse:1}},
  {id:'chart-core-direct',key:'primarydirchart',settings:{datetime:'2026-11-10 12:00:00',pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',direction:'direct'}},
  {id:'chart-placidus-converse',key:'primarydirchart',settings:{datetime:'2026-11-10 12:00:00',pdMethod:'placidus',pdProjection:'placidus',pdFrame:'koch',pdTimeKey:'Naibod',direction:'converse'}},
];
const extendedCases=[
  {id:'table-bounds',key:'primarydirect',settings:{pdYears:30,pdMethod:'placidus',pdProjection:'placidus',pdFrame:'alcabitius',pdFramework:'bounds',pdTimeKey:'Naibod',pdtype:0,pdDirect:1,pdConverse:0,termsVariant:2}},
  {id:'table-release',key:'primarydirect',settings:{pdYears:30,pdMethod:'placidus',pdProjection:'placidus',pdFrame:'alcabitius',pdFramework:'release',pdTimeKey:'Naibod',pdtype:0,pdDirect:1,pdConverse:0}},
  {id:'table-topocentric-mundane',key:'primarydirect',settings:{pdYears:30,pdMethod:'topocentric',pdProjection:'topocentric',pdFrame:'topocentric',pdTimeKey:'Ptolemy',pdtype:1,pdDirect:1,pdConverse:1}},
  {id:'table-user-key',key:'primarydirect',settings:{pdYears:30,pdMethod:'placidus',pdProjection:'placidus',pdFrame:'koch',pdTimeKey:'User',pdTimeKeyCustom:0.9,pdtype:0,pdDirect:1,pdConverse:1}},
  {id:'chart-user-converse',key:'primarydirchart',settings:{datetime:'2026-11-10 12:00:00',pdMethod:'placidus',pdProjection:'placidus',pdFrame:'koch',pdTimeKey:'User',pdTimeKeyCustom:0.9,pdYearDays:1,pdSolarArcRegressive:1,direction:'converse'}},
];
const cases=extended?extendedCases:standardCases;
try{
  for(const item of cases){
    let request,local;
    const invoke=async (_endpoint,payload)=>{
      request=payload;
      const envelope=await post('http://127.0.0.1:8090/api/v1/predict/native',{endpoint:'astro_predictive_native',...payload});
      if(Number(envelope.ResultCode)!==0||!envelope.Result) throw Error(`${item.id}: local native error ${JSON.stringify(envelope)}`);
      local=envelope.Result;return local;
    };
    const localText=item.key==='primarydirect'
      ? await production.computePrimaryDirectMount(nativeNatal,item.settings,{invoke})
      : await production.computePrimaryDirChartMount(nativeNatal,item.settings,{invoke});
    let referenceParams=request.params,expected;
    if(item.key==='primarydirchart'){
      chartBuilder.setResult(null);
      await chartBuilder.buildPrimaryDirChartSnapshotText(refNatal,item.settings);
      referenceParams=chartBuilder.getRequest();
    }
    const ref=source(request.method,referenceParams);
    if(item.key==='primarydirect'){
      const snapshot={...refNatal,params:{...refNatal.params,...request.params},predictives:{...refNatal.predictives,primaryDirection:ref.pd}};
      expected=tableBuilder.buildPrimaryDirectSnapshotText(snapshot).trim();
    }else{
      chartBuilder.setResult(ref);
      expected=(await chartBuilder.buildPrimaryDirChartSnapshotText(refNatal,item.settings)).trim();
    }
    Object.assign(item,{request,referenceParams,reference:ref,local,expected,localText});
    const diff=exactDifferences(ref,local,3);
    console.log(JSON.stringify({id:item.id,referenceRows:ref.pd?.length,localRows:local.pd?.length,diff,textEqual:expected===localText,expectedLength:expected.length,localLength:localText.length}));
  }
}finally{globalThis.Date=originalDate;if(originalTz===undefined)delete process.env.TZ;else process.env.TZ=originalTz;}
const hash=value=>createHash('sha256').update(value).digest('hex');
await writeFile(output,gzipSync(JSON.stringify({source:'Reference workspace PerChart primary calculation, installed reference headless formatters, local astro.chart and 8090 native service',birth,frozenNow,
  formatterHashes:{table:hash(tableSource),chart:hash(headless)},referenceNatal:refNatal,localNatal,cases})),{flag:'wx'});
console.log(`Wrote ${output}`);
