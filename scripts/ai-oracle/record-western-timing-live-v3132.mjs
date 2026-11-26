/** Capture one synthetic natal case and live reference/native western timing results. */
import { createHash } from 'node:crypto';
import Module from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { createReferenceClient, exactDifferences } from '../audit/lib/reference-client.mjs';

const refRoot = resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const src = resolve(refRoot, 'astrostudyui/src');
const frozenNow = '2026-11-10T04:00:00.000Z';
const birth = { date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39n54',lon:'116e24',gpsLat:39.9,gpsLon:116.4,ad:1,hsys:1,zodiacal:0 };
const plainBirth = { date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39.9',lon:'116.4',hsys:1,zodiacal:0,gender:1 };
const opts = { targetDate:'2026-11-10',targetTime:'12:00:00',minorVariant:'synodic',datetime:'2026-11-10 12:00:00',asporb:1,nodeRetrograde:false,arcSource:'Moon' };
const reference = await createReferenceClient(refRoot);
const post = async (url, payload) => {
  const response = await fetch(url, { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(120000) });
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  return response.json();
};
const refChart = await reference('/chart', birth);
const refPlainChart = await reference('/chart', plainBirth);
const localChart = await post('http://127.0.0.1:8090/api/v1/pc/operations', { version:1,operation:'astro.chart',params:birth });
if (refChart.status !== 200 || Number(refChart.data.ResultCode) !== 0 || refPlainChart.status !== 200
  || Number(refPlainChart.data.ResultCode) !== 0 || Number(localChart.response?.ResultCode) !== 0)
  throw Error('Natal chart calculation failed');
const natal = refChart.data.Result, plainNatal = refPlainChart.data.Result, localNatal = localChart.response.Result;

const plugin = { name:'reference-headless', setup(b) {
  b.onResolve({ filter:/(\.less|\.css|\.png|\.svg|\.jpg)$/ }, a => ({ path:a.path,namespace:'stub' }));
  b.onResolve({ filter:/^(\.\.\/\.\.\/utils\/request|\.\.\/request)$/ }, () => ({ path:'request',namespace:'audit' }));
  b.onResolve({ filter:/^\.\/AstroProgChart$/ }, () => ({ path:'labels',namespace:'audit' }));
  b.onResolve({ filter:/\/AstroEgypt$/ }, () => ({ path:'egypt',namespace:'audit' }));
  b.onResolve({ filter:/(?:^|\/)xq-ui$/ }, () => ({ path:'ui',namespace:'audit' }));
  b.onResolve({ filter:/^react\/jsx-runtime$/ }, () => ({ path:'jsx',namespace:'audit' }));
  b.onResolve({ filter:/^react$/ }, () => ({ path:'react',namespace:'audit' }));
  b.onResolve({ filter:/^antd$/ }, () => ({ path:'antd',namespace:'audit' }));
  b.onResolve({ filter:/.*/ }, a => {
    if (a.path.startsWith('.') || a.path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(a.path)) return;
    return { path:a.path,namespace:'stub' };
  });
  b.onLoad({ filter:/.*/,namespace:'stub' }, () => ({ loader:'js',contents:'const stub=new Proxy(function(){},{get:()=>stub,apply:()=>stub,construct:()=>stub});module.exports=new Proxy({__esModule:true,default:stub},{get:(o,k)=>k in o?o[k]:stub});' }));
  b.onLoad({ filter:/.*/,namespace:'audit' }, a => ({ loader:'js',contents:a.path === 'request'
    ? 'export default async (url,opts)=>globalThis.__westernTimingRequest(url,opts);'
    : a.path === 'labels' ? "export const MINOR_VARIANT_LABEL={synodic:'朔望月每年（标准·默认）',sidereal:'恒星月每年',engine:'引擎历史值（≈无推进）'};"
      : a.path === 'egypt' ? "export const buildEgyptSectionLines=()=>{throw Error('Unexpected Egypt section call');}; export default function Egypt(){};"
      : a.path === 'ui' ? "const s=new Proxy(function(){},{get:()=>s,apply:()=>s,construct:()=>s});export const XQSelect=s,XQButton=s,XQIconButton=s,XQToggle=s,XQSwitch=s,useSlidingIndicator=s,SEGMENTED_LEVEL_COMPACT=s,SEGMENTED_COMPACT_PAD_X=s,segmentedWrapLevel=s,SEGMENTED_UNWRAPPED_PAD_X=s,segmentedWrapLevelFor=s,segmentedZoomOf=s,segmentedWrapLevelFromRects=s,segmentedLineCount=s,segmentedOverflows=s,segmentedTrialLevel=s,segmentedLevelClass=s,useSegmentedWrap=s,XQSegmented=s,XQPanel=s,XQCard=s,XQTable=s,XQPagination=s,XQToolbar=s,XQSectionTitle=s,XQCheckItem=s,XQCheckList=s,XQInput=s,XQTextArea=s,XQSearch=s,XQInputNumber=s,pickerInvalid=s,QuickDigitsHost=s,XQDatePicker=s,XQTimePicker=s,XQTabs=s,XQModal=s,XQDrawer=s,SIDE_COLLAPSE_STORE_KEY=s,XQSideSection=s,XQPanelHeader=s;export default s;"
      : a.path === 'antd' ? "const s=new Proxy(function(){},{get:()=>s,apply:()=>s,construct:()=>s});export const Tree=s,Select=s,Button=s,Card=s,DatePicker=s,TimePicker=s,Drawer=s,Input=s,InputNumber=s,Modal=s,Pagination=s,Radio=s,Switch=s,Table=s,Tabs=s,Tooltip=s,message=s,Row=s,Col=s,Form=s,Icon=s,Divider=s,Layout=s,Menu=s,Checkbox=s,Popover=s,Spin=s,Alert=s,Slider=s,Collapse=s,Descriptions=s,Badge=s,Empty=s,Typography=s,Upload=s;export default s;"
      : a.path === 'react' ? "const s=new Proxy(function(){},{get:()=>s,apply:()=>s,construct:()=>s});export class Component{};export const PureComponent=Component,useState=s,useEffect=s,useMemo=s,useRef=s,useCallback=s,createContext=s,forwardRef=s,memo=s,cloneElement=s,isValidElement=s;export default {Component,PureComponent,useState,useEffect,useMemo,useRef,useCallback,createContext,forwardRef,memo,cloneElement,isValidElement};"
      : 'const f=()=>({});export const jsx=f,jsxs=f,Fragment={};' }));
} };
const arcRaw = await readFile(resolve(src,'components/astro/AstroPlanetaryArc.js'),'utf8');
const arcStart = arcRaw.indexOf('export const ARC_SOURCES');
const arcEnd = arcRaw.indexOf('\nclass AstroPlanetaryArc',arcStart);
if (arcStart < 0 || arcEnd < 0) throw Error('Reference planetary arc builder markers missing');
const arcEntry = `import * as AstroConst from './constants/AstroConst';
import * as AstroText from './constants/AstroText';
import {buildStarAndLotPositionLines,buildHouseCuspLines,buildPredictiveBirthLines,buildCurrentMomentLines,buildMethodNoteLines} from './utils/astroAiSnapshot';
import {natalClassicalParams,transitOrbDefault} from './components/astro/AstroExtraCommon';
import DateTime from './components/comp/DateTime';
import request from '../../utils/request';
const Constants={ServerRoot:'',ResultKey:'Result'};
${arcRaw.slice(arcStart,arcEnd)}`;
const entry = `export {buildProgSnapshotText} from './components/astro/astroProgSnapshot';
export {buildPredictivePeriodSnapshot} from './utils/aiAnalysisContext/regenPredictive';
${arcEntry}`;
const bundle = await build({ stdin:{ contents:entry,resolveDir:src,sourcefile:'western-live-audit.js',loader:'jsx' },bundle:true,
  format:'cjs',platform:'node',loader:{'.js':'jsx'},jsx:'automatic',plugins:[plugin],write:false,logLevel:'silent' });
const mod = new Module(resolve(src, 'western-live-audit.js'));
mod.filename = resolve(src, 'western-live-audit.js');
mod.paths = Module._nodeModulePaths(src);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const builders = mod.exports;
const captured = {}, capturedPlain = {};
let active = '', variant = 'dms';
globalThis.__westernTimingRequest = async (url, request) => {
  const params = JSON.parse(request.body);
  const endpoint = url.includes('/astroextra/progressions') ? '/astroextra/progressions'
    : url.includes('/predict/planetaryarc') ? '/predict/planetaryarc' : '/predict/solararc';
  const response = endpoint === '/astroextra/progressions'
    ? { status:200,data:await post('http://127.0.0.1:8899/astroextra/progressions',params) }
    : await reference(endpoint,params);
  if (response.status !== 200) throw Error(`${endpoint}: HTTP ${response.status}`);
  (variant === 'dms' ? captured : capturedPlain)[active] = { params,reference:response.data.Result || response.data };
  return response.data;
};
const realDate = Date, realTz = process.env.TZ, fixed = realDate.parse(frozenNow);
class FrozenDate extends realDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } }
process.env.TZ = 'Asia/Shanghai'; globalThis.Date = FrozenDate;
const expected = {}, expectedPlain = {};
try {
  for (const [name,chart,output,requests] of [['dms',natal,expected,captured],['decimal',plainNatal,expectedPlain,capturedPlain]]) {
    variant = name;
    for (const key of ['prog','vedicprog','solararc','planetaryarc']) {
      active = key;
      output[key] = key === 'prog' || key === 'vedicprog'
        ? await builders.buildProgSnapshotText(chart,opts,key)
        : key === 'solararc' ? await builders.buildPredictivePeriodSnapshot(chart,key,opts)
          : await builders.buildPlanetaryArcSnapshotText(chart,opts);
      if (!output[key] || !requests[key]) throw Error(`Reference builder failed: ${name}/${key}`);
    }
  }
} finally { globalThis.Date = realDate; if (realTz === undefined) delete process.env.TZ; else process.env.TZ = realTz; delete globalThis.__westernTimingRequest; }

const methods = { prog:'progressions',vedicprog:'progressions',solararc:'solar_arc',planetaryarc:'planetary_arc' };
for (const key of Object.keys(methods)) {
  const params = captured[key].params;
  const result = await post('http://127.0.0.1:8090/api/v1/predict/native', { endpoint:'astro_predictive_native',method:methods[key],params });
  if (Number(result.ResultCode) !== 0 || !result.Result) throw Error(`Local calculation failed: ${key}`);
  captured[key].local = result.Result;
  const diff = exactDifferences(captured[key].reference,captured[key].local,5);
  if (diff.count) throw Error(`${key} live result mismatch: ${JSON.stringify(diff)}`);
}
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sources = {};
for (const file of ['components/astro/astroProgSnapshot.js','utils/aiAnalysisContext/regenPredictive.js','utils/predictiveAiSnapshot.js','components/astro/AstroPlanetaryArc.js','utils/astroAiSnapshot.js'])
  sources[file] = sha256(await readFile(resolve(src,file)));
const result = { source:'Reference live /chart, /astroextra/progressions, /predict/solararc and /predict/planetaryarc; local live astro.chart and native endpoints',
  generator:'scripts/ai-oracle/record-western-timing-live-v3132.mjs',frozenNow,birth,plainBirth,opts,sources,natal,plainNatal,localNatal,expected,expectedPlain,captured,capturedPlain };
await writeFile('web/tests/fixtures/ai-western-timing-live-v3132-oracle.json.gz',gzipSync(JSON.stringify(result)));
console.log(JSON.stringify({ cases:Object.keys(expected),expectedLength:Object.fromEntries(Object.entries(expected).map(([key,value])=>[key,value.length])),
  diff:Object.fromEntries(Object.keys(methods).map(key=>[key,exactDifferences(captured[key].reference,captured[key].local,0).count])) }));
