/** Same synthetic natal chart, reference builders and both live services. */
import { createHash } from 'node:crypto';
import Module from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { createReferenceClient, exactDifferences } from '../audit/lib/reference-client.mjs';

const refRoot = resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const src = resolve(refRoot,'astrostudyui/src');
const frozenNow = '2026-11-10T04:00:00.000Z';
const birth = { date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39n54',lon:'116e24',gpsLat:39.9,gpsLon:116.4,ad:1,hsys:1,zodiacal:0 };
// The mobile profile path supplies decimal coordinates to the natal service.
// Capture that representation separately; both describe the same location.
const plainBirth = { date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39.9',lon:'116.4',hsys:1,zodiacal:0,gender:1 };
const reference = await createReferenceClient(refRoot);
const post = async (url, payload) => {
  const response = await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(120000)});
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  return response.json();
};
const refChart = await reference('/chart',birth);
const refPlainChart = await reference('/chart',plainBirth);
const localChart = await post('http://127.0.0.1:8090/api/v1/pc/operations',{version:1,operation:'astro.chart',params:birth});
if (refChart.status !== 200 || Number(refChart.data.ResultCode) !== 0 || refPlainChart.status !== 200
  || Number(refPlainChart.data.ResultCode) !== 0 || Number(localChart.response?.ResultCode) !== 0) throw Error('Natal calculation failed');
const natal = refChart.data.Result, plainNatal = refPlainChart.data.Result, localNatal = localChart.response.Result;

const plugin = {name:'reference-headless',setup(b) {
  b.onResolve({filter:/(\.less|\.css|\.png|\.svg|\.jpg)$/},a=>({path:a.path,namespace:'stub'}));
  b.onResolve({filter:/^(\.\.\/\.\.\/utils\/request|\.\.\/request)$/},()=>({path:'request',namespace:'audit'}));
  b.onResolve({filter:/^\.\/AstroProgChart$/},()=>({path:'labels',namespace:'audit'}));
  b.onResolve({filter:/\/AstroEgypt$/},()=>({path:'egypt',namespace:'audit'}));
  b.onResolve({filter:/(?:^|\/)xq-ui$/},()=>({path:'ui',namespace:'audit'}));
  b.onResolve({filter:/^react\/jsx-runtime$/},()=>({path:'jsx',namespace:'audit'}));
  b.onResolve({filter:/^react$/},()=>({path:'react',namespace:'audit'}));
  b.onResolve({filter:/^antd$/},()=>({path:'antd',namespace:'audit'}));
  b.onResolve({filter:/^moment$/},()=>({path:'moment',external:true}));
  b.onResolve({filter:/.*/},a=>{
    if (a.path.startsWith('.') || a.path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(a.path)) return;
    return {path:a.path,namespace:'stub'};
  });
  b.onLoad({filter:/.*/,namespace:'stub'},()=>({loader:'js',contents:'const s=new Proxy(function(){},{get:()=>s,apply:()=>s,construct:()=>s});module.exports=new Proxy({__esModule:true,default:s},{get:(o,k)=>k in o?o[k]:s});'}));
  b.onLoad({filter:/.*/,namespace:'audit'},a=>({loader:'js',contents:a.path === 'request'
    ? 'export default async (url,opts)=>globalThis.__natalTimeLordRequest(url,opts);'
    : a.path === 'labels' ? "export const MINOR_VARIANT_LABEL={synodic:'朔望月每年（标准·默认）',sidereal:'恒星月每年',engine:'引擎历史值（≈无推进）'};"
      : a.path === 'egypt' ? "export const buildEgyptSectionLines=()=>{throw Error('Unexpected Egypt call');}; export default function Egypt(){};"
      : a.path === 'ui' ? "const s=new Proxy(function(){},{get:()=>s,apply:()=>s,construct:()=>s});export const XQSelect=s,XQButton=s,XQIconButton=s,XQToggle=s,XQSwitch=s,useSlidingIndicator=s,SEGMENTED_LEVEL_COMPACT=s,SEGMENTED_COMPACT_PAD_X=s,segmentedWrapLevel=s,SEGMENTED_UNWRAPPED_PAD_X=s,segmentedWrapLevelFor=s,segmentedZoomOf=s,segmentedWrapLevelFromRects=s,segmentedLineCount=s,segmentedOverflows=s,segmentedTrialLevel=s,segmentedLevelClass=s,useSegmentedWrap=s,XQSegmented=s,XQPanel=s,XQCard=s,XQTable=s,XQPagination=s,XQToolbar=s,XQSectionTitle=s,XQCheckItem=s,XQCheckList=s,XQInput=s,XQTextArea=s,XQSearch=s,XQInputNumber=s,pickerInvalid=s,QuickDigitsHost=s,XQDatePicker=s,XQTimePicker=s,XQTabs=s,XQModal=s,XQDrawer=s,SIDE_COLLAPSE_STORE_KEY=s,XQSideSection=s,XQPanelHeader=s;export default s;"
      : a.path === 'antd' ? "const s=new Proxy(function(){},{get:()=>s,apply:()=>s,construct:()=>s});export const Tree=s,Select=s,Button=s,Card=s,DatePicker=s,TimePicker=s,Drawer=s,Input=s,InputNumber=s,Modal=s,Pagination=s,Radio=s,Switch=s,Table=s,Tabs=s,Tooltip=s,message=s,Row=s,Col=s,Form=s,Icon=s,Divider=s,Layout=s,Menu=s,Checkbox=s,Popover=s,Spin=s,Alert=s,Slider=s,Collapse=s,Descriptions=s,Badge=s,Empty=s,Typography=s,Upload=s;export default s;"
      : a.path === 'react' ? "const s=new Proxy(function(){},{get:()=>s,apply:()=>s,construct:()=>s});export class Component{};export const PureComponent=Component,useState=s,useEffect=s,useMemo=s,useRef=s,useCallback=s,createContext=s,forwardRef=s,memo=s,cloneElement=s,isValidElement=s;export default {Component,PureComponent,useState,useEffect,useMemo,useRef,useCallback,createContext,forwardRef,memo,cloneElement,isValidElement};"
      : 'const f=()=>({});export const jsx=f,jsxs=f,Fragment={};'}));
}};
const direct = await readFile(resolve(src,'components/direction/AstroDirectMain.js'),'utf8');
const astro = await readFile(resolve(src,'utils/astroAiSnapshot.js'),'utf8');
function between(value,from,to) {
  const a=value.indexOf(from),b=value.indexOf(to,a+from.length);
  if (a<0 || b<0) throw Error(`Reference markers missing: ${from}`);
  return value.slice(a,b);
}
const entry = [
  "import * as AstroConst from './constants/AstroConst';",
  "import * as AstroText from './constants/AstroText';",
  "import {appendPlanetHouseInfoById} from './utils/planetHouseInfo';",
  "import {getFirdariaInterp} from './utils/firdariaInterp';",
  "import {parseLocalDateTimeMs} from './utils/dateTimeParse';",
  between(direct,'const safeHelperLines =','\n'),
  between(direct,'const AI_EXPORT_PLANET_INFO =','\nconst CORE_PD_SUPPORTED_BASE_IDS'),
  between(direct,'function msg(id){','\nfunction degreeText('),
  between(direct,'function appendBirthAndChartInfo(','\nfunction buildPrimaryDirectSnapshotText('),
  between(direct,'function buildFirdariaSnapshotText(','\nfunction normalizePdYears('),
  between(astro,'function birthInstantMsInZone(','\n// [方法说明]'),
  between(astro,'export const PREDICTIVE_METHOD_NOTES =','\nexport function buildMethodNoteLines('),
  between(astro,'export function buildMethodNoteLines(','\n}')+'\n}',
  'export {buildFirdariaSnapshotText};',
  "export {buildPlanetaryAgesSnapshotText} from './utils/planetaryAges';",
  "export {buildEphemerisSnapshotText} from './components/astro/AstroEphemeris';",
  "export {buildReturnTimelineSnapshotText} from './components/astro/AstroReturnTimeline';",
].join('\n');
const bundle=await build({stdin:{contents:entry,resolveDir:src,sourcefile:'natal-timelords-audit.js',loader:'jsx'},bundle:true,
  format:'cjs',platform:'node',loader:{'.js':'jsx'},jsx:'automatic',plugins:[plugin],write:false,logLevel:'silent'});
const mod=new Module(resolve(src,'natal-timelords-audit.js'));
mod.filename=resolve(src,'natal-timelords-audit.js');
mod.paths=Module._nodeModulePaths(src);
mod._compile(bundle.outputFiles[0].text,mod.filename);

const captured={},expected={},capturedPlain={},expectedPlain={},errors={};
let active='',variant='dms';
globalThis.__natalTimeLordRequest=async(url,request)=>{
  try {
    const endpoint=active === 'ephemeris' ? '/astroextra/ephemeris' : '/astroextra/returns';
    if (!url.endsWith(endpoint)) throw Error(`Unexpected endpoint for ${active}`);
    const params=JSON.parse(request.body);
    const result=await post('http://127.0.0.1:8899'+endpoint,params);
    (variant==='dms'?captured:capturedPlain)[active]={params,reference:result.Result || result};
    return result;
  } catch (error) { errors[active]=String(error); throw error; }
};
const realDate=Date,realTz=process.env.TZ,fixed=realDate.parse(frozenNow);
class FrozenDate extends realDate {constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
process.env.TZ='Asia/Shanghai';globalThis.Date=FrozenDate;
try {
  for (const [name,chart,output,requests] of [['dms',natal,expected,captured],['decimal',plainNatal,expectedPlain,capturedPlain]]) {
    variant=name;
    output.firdaria=mod.exports.buildFirdariaSnapshotText(chart);
    output.planetaryages=mod.exports.buildPlanetaryAgesSnapshotText(chart);
    for (const key of ['ephemeris','returntimeline']) {
      active=key;
      output[key]=key==='ephemeris' ? await mod.exports.buildEphemerisSnapshotText(chart) : await mod.exports.buildReturnTimelineSnapshotText(chart);
      if (!output[key] || !requests[key]) throw Error(`Reference builder failed: ${name}/${key}; ${errors[key] || 'empty formatter result'}`);
    }
  }
} finally {globalThis.Date=realDate;if(realTz===undefined)delete process.env.TZ;else process.env.TZ=realTz;delete globalThis.__natalTimeLordRequest;}
for (const key of ['ephemeris','returntimeline']) {
  const endpoint=key==='ephemeris'?'astroextra/ephemeris':'astro_predictive_native';
  const payload={endpoint,params:captured[key].params,...(key==='returntimeline'?{method:'returns'}:{})};
  const data=await post('http://127.0.0.1:8090/api/v1/predict/native',payload);
  if (Number(data.ResultCode)!==0 || !data.Result) throw Error(`Local calculation failed: ${key}`);
  captured[key].local=data.Result;
}
const files=['components/direction/AstroDirectMain.js','utils/planetaryAges.js','components/astro/AstroEphemeris.js',
  'components/astro/AstroReturnTimeline.js','components/astro/AstroExtraCommon.js','utils/astroAiSnapshot.js'];
const sources={};
for(const file of files)sources[file]=createHash('sha256').update(await readFile(resolve(src,file))).digest('hex');
await writeFile('web/tests/fixtures/ai-natal-timelords-live-v3132-oracle.json.gz',gzipSync(JSON.stringify({
  generator:'scripts/ai-oracle/record-natal-timelords-live-v3132.mjs',source:'Reference live /chart, /astroextra/ephemeris and /astroextra/returns; local live natal and native endpoints',
  frozenNow,birth,plainBirth,sources,natal,plainNatal,localNatal,expected,expectedPlain,captured,capturedPlain,
})));
console.log(JSON.stringify({lengths:Object.fromEntries(Object.entries(expected).map(([key,text])=>[key,text.length])),
  firdariaDiff:exactDifferences(natal.predictives?.firdaria,localNatal.predictives?.firdaria,3),
  endpointDiff:Object.fromEntries(['ephemeris','returntimeline'].map(key=>[key,exactDifferences(captured[key].reference,captured[key].local,3)]))}));
