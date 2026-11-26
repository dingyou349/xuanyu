// Compare real reference builders with the browser's actual automatic mount.
// Both sides use the same synthetic natal details and a frozen clock; no AI is called.
// This uses the current reference source and its 9999/8899 services, not the older 8004 bundle.
// Run a separate local Vite on :5199 with vite.samechart-audit.config.ts and
// HOROSA_API_TARGET pointing to an isolated Rust service before invoking this script.
import { createHash } from 'node:crypto';
import Module, { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { dirname, resolve } from 'node:path';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { createReferenceClient } from './lib/reference-client.mjs';
import { BrowserSession } from './lib/browser-session.mjs';

const refRoot = resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ui = resolve(refRoot, 'astrostudyui/src');
const paths = {
  helper: resolve(ui, 'utils/astroAiSnapshot.js'), extra: resolve(ui, 'components/astro/AstroExtraReturns.js'),
  jaynes: resolve(ui, 'components/astro/AstroJaynesProgressions.js'), common: resolve(ui, 'components/astro/AstroExtraCommon.js'),
  prog: resolve(ui, 'components/astro/astroProgSnapshot.js'), options: resolve(ui, 'components/astro/AstroProgChart.js'),
  year: resolve(ui, 'utils/yearSystem129.js'),
};
const raw = Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([key, file]) => [key, await readFile(file, 'utf8')])));
function part(text, start, end) {
  const i = text.indexOf(start), j = text.indexOf(end, i);
  if (i < 0 || j < 0) throw Error(`Reference marker missing: ${start} / ${end}`);
  return text.slice(i, j);
}
const helperCode = `
import * as AstroConst from '../constants/AstroConst';
import * as AstroText from '../constants/AstroText';
import {appendPlanetHouseInfoById} from './planetHouseInfo';
import {getObjectsMapPure as getObjectsMap} from './fortuneChartPrimitives';
import {parseLocalDateTimeMs} from './dateTimeParse';
import {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';
${part(raw.helper, 'const DEFAULT_PLANET_INFO_EXPORT', 'const PLANET_HOUSE_INFO_NOTE')}
${part(raw.helper, 'function isEncodedToken', 'function normalizeAiExportText')}
${part(raw.helper, 'function msgWithHouse', 'function fieldValue')}
${part(raw.helper, "const EMPTY_CELL =", 'export function buildInfoSection')}
${raw.helper.slice(raw.helper.indexOf('export function buildPredictiveBirthLines('))}
`;
const plugin = { name: 'reference-helpers', setup(b) {
  b.onResolve({filter:/astroAiSnapshot$/}, () => ({path:'helper',namespace:'reference-helper'}));
  b.onLoad({filter:/.*/,namespace:'reference-helper'}, () => ({contents:helperCode,resolveDir:dirname(paths.helper),loader:'js'}));
} };
async function moduleOf(file, contents) {
  const result = await build({stdin:{contents,resolveDir:dirname(file),sourcefile:file,loader:'jsx'},bundle:true,
    platform:'node',format:'cjs',loader:{'.js':'jsx'},plugins:[plugin],write:false,logLevel:'silent'});
  const mod = new Module(file, moduleOf); mod.filename = file; mod.paths = Module._nodeModulePaths(dirname(file));
  mod.require = createRequire(file); mod._compile(result.outputFiles[0].text, file); return mod.exports;
}
const common = `
import {classicalBackendOverridesFromPlain} from '../../utils/classicalChartGlobals';
${part(raw.common, 'export function unwrapResult(', '// 字形')}
${part(raw.common, 'export function fmtNum(', 'export function fmtDegree(')}
${part(raw.common, 'export function natalClassicalParams(', '// 失败泊车')}
const Constants={ServerRoot:''}; const request=(url,opts)=>globalThis.__threeReferenceRequest(url,opts);
`;
const extra = await moduleOf(paths.extra, `import * as AstroConst from '../../constants/AstroConst';
import * as astroAiSnapshot from '../../utils/astroAiSnapshot';
${common}
${part(raw.extra, 'const birthHeaderLines', "import * as AstroConst")}
${part(raw.extra, 'const BODIES =', 'class AstroExtraReturns')}`);
const jaynes = await moduleOf(paths.jaynes, `import * as AstroText from '../../constants/AstroText';
import {buildStarAndLotPositionLines,buildHouseCuspLines,buildPredictiveBirthLines,buildCurrentMomentLines,buildMethodNoteLines} from '../../utils/astroAiSnapshot';
${common}
${part(raw.options, 'export const MINOR_VARIANT_OPTIONS', 'export const MINOR_VARIANT_LABEL')}
${part(raw.prog, 'export function chartZone(', '// zodiacal:')}
const today=()=>{throw Error('This audit requires an explicit target date')};
${part(raw.jaynes, 'function typeLabel(', '// 赤纬推运（Declination）：二次')}`);
const year = await moduleOf(paths.year, raw.year);
const reference = await createReferenceClient(refRoot);
const requests = [];
globalThis.__threeReferenceRequest = async (endpoint, args) => {
  const body = JSON.parse(args.body);
  const response = await fetch('http://127.0.0.1:8899' + endpoint, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
  if (!response.ok) throw Error(`reference ${endpoint} HTTP ${response.status}`);
  const data = await response.json(); requests.push({endpoint,body}); return data;
};
const frozenNow='2026-11-10T04:00:00.000Z', RealDate=Date, fixed=RealDate.parse(frozenNow);
class FrozenDate extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } }
process.env.TZ='Asia/Shanghai'; globalThis.Date=FrozenDate;
// Match the decimal coordinate strings actually sent by defaultCalculate.
const base = {date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39.9',lon:'116.4',ad:1,hsys:1,zodiacal:0};
const profiles = [
  {id:'tropical',birth:base,params:{date:'1990-05-18',time:base.time,zone:base.zone,latitude:39.9,longitude:116.4,hsys:1,zodiacal:0}},
  {id:'sidereal-true-node',birth:{...base,hsys:0,zodiacal:1,siderealAyanamsa:'lahiri',westNodeType:'true'},
    params:{date:'1990-05-18',time:base.time,zone:base.zone,latitude:39.9,longitude:116.4,hsys:0,zodiacal:1,siderealAyanamsa:'lahiri',westNodeType:'true'}},
];
const cases = [];
for (const profile of profiles) {
  const natalResponse=await reference('/chart',profile.birth);
  if(natalResponse.status!==200 || natalResponse.data?.ResultCode!==0 || !natalResponse.data?.Result?.chart) throw Error(`reference natal failed: ${profile.id}`);
  const natal=natalResponse.data.Result;
  for (const opts of [{},{startPlanet:'sect',order:'chaldean',yearType:'hellenistic',subRule:'proportional'},
    {startPlanet:'Jupiter',order:'zodiacal',yearType:'solar',subRule:'equal'}]) {
    const settings=Object.fromEntries(Object.entries(opts).map(([key,value])=>[`ys129${key[0].toUpperCase()}${key.slice(1)}`,value]));
    cases.push({profile:profile.id,key:'yearsystem129',params:profile.params,settings,opts,expected:year.buildYearSystem129SnapshotText(natal,opts)});
  }
  cases.push({profile:profile.id,key:'extrareturns',params:profile.params,settings:{},expected:await extra.buildExtraReturnsSnapshotText(natal)});
  for (const opts of [{targetDate:'2026-11-10',targetTime:'12:00:00',minorVariant:'synodic'},
    {targetDate:'2041-07-22',targetTime:'06:30:00',minorVariant:'sidereal'},
    {targetDate:'2000-02-29',targetTime:'12:00:00',minorVariant:'engine'}])
    cases.push({profile:profile.id,key:'jaynesprog',params:profile.params,settings:opts,opts,expected:await jaynes.buildJaynesProgSnapshotText(natal,opts)});
}
if(cases.some(c=>!c.expected)) throw Error('A reference snapshot was empty');
globalThis.Date=RealDate; delete globalThis.__threeReferenceRequest;
const browser=await new BrowserSession().open();
const browserPid=browser.process.pid;
const browserDebugPort=Number((await readFile(resolve(browser.profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
const browserExited=new Promise(resolve=>browser.process.once('exit',(code,signal)=>resolve({code,signal})));
let browserCleanup;
const report=[];
try {
  await browser.send('Emulation.setTimezoneOverride',{timezoneId:'Asia/Shanghai'});
  await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const D=Date,t=D.parse(${JSON.stringify(frozenNow)}); window.Date=class extends D{constructor(...a){super(...(a.length?a:[t]))} static now(){return t}}})()`});
  await browser.navigate('http://127.0.0.1:5199/', 'document.body');
  for(const item of cases) {
    const firstEvent=browser.events.length;
    const input={id:`audit-${item.profile}-${item.key}`,kind:'astrology',params:item.params,settings:{[item.key]:item.settings},result:{}};
    const expression=`(async()=>{const {prepareSingleTechniqueResults}=await import('/src/ai/pairComputation.ts');return await prepareSingleTechniqueResults(${JSON.stringify(input)},[${JSON.stringify(item.key)}])})()`;
    const evaluation=await browser.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},180000);
    if(evaluation.exceptionDetails)throw Error(evaluation.exceptionDetails.exception?.description||evaluation.exceptionDetails.text);
    const events=browser.events.slice(firstEvent);
    const calls=events.filter(e=>e.method==='Network.requestWillBeSent' && e.params.request.method==='POST'
      && /\/api\/v1\/(?:pc\/operations|predict\/native)$/.test(e.params.request.url)).map(e=>{
        const response=events.find(r=>r.method==='Network.responseReceived' && r.params.requestId===e.params.requestId);
        return {url:new URL(e.params.request.url).pathname,body:JSON.parse(e.params.request.postData||'{}'),status:response?.params.response.status};
      });
    const natalCalls=calls.filter(c=>c.url.endsWith('/pc/operations') && c.body.operation==='astro.chart');
    const predictCalls=calls.filter(c=>c.url.endsWith('/predict/native'));
    const expectedMethods=item.key==='extrareturns'?['planetreturn','planetreturn','planetreturn']:item.key==='jaynesprog'?['jaynesprog']:[];
    if(natalCalls.length!==1 || natalCalls[0].status!==200 || predictCalls.some(c=>c.status!==200)
      || JSON.stringify(predictCalls.map(c=>c.body.method))!==JSON.stringify(expectedMethods)
      || (item.key==='extrareturns' && JSON.stringify(predictCalls.map(c=>c.body.params.body))!==JSON.stringify(['Saturn','Jupiter','Node'])))
      throw Error(`Unexpected local requests: ${item.profile} ${item.key} ${JSON.stringify(calls)}`);
    const mounted=evaluation.result.value?.self?.[item.key];
    const actual=mounted?.content||'';
    const e=item.expected.split('\n'),a=actual.split('\n'),differences=[];
    for(let i=0;i<Math.max(e.length,a.length);i++)if(e[i]!==a[i])differences.push({line:i+1,reference:e[i]??null,local:a[i]??null});
    const sha=s=>createHash('sha256').update(s).digest('hex');
    report.push({profile:item.profile,key:item.key,settings:item.settings,status:mounted?.status,referenceChars:item.expected.length,localChars:actual.length,
      referenceSha256:sha(item.expected),localSha256:sha(actual),differentLines:differences.length,examples:differences.slice(0,12),localCalls:calls});
    console.log(`${item.profile} ${item.key} ${JSON.stringify(item.settings)} ${mounted?.status} ${differences.length===0?'MATCH':`${differences.length} DIFFERENCES`}`);
  }
} finally {
  await browser.close();
  let timer;
  const exit=await Promise.race([browserExited,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Owned browser did not exit')),10000)})]);
  clearTimeout(timer);
  const listening=await new Promise(resolve=>{
    const socket=connect(browserDebugPort,'127.0.0.1');
    socket.once('connect',()=>{socket.destroy();resolve(true)});
    socket.once('error',()=>resolve(false));
    socket.setTimeout(2000,()=>{socket.destroy();resolve(false)});
  });
  if(listening)throw Error(`Owned browser debug port still listening: ${browserDebugPort}`);
  browserCleanup={pid:browserPid,debugPort:browserDebugPort,exit,portListening:listening};
}
const output='.artifacts/ai-period-three-samechart-v3132'; await mkdir(output,{recursive:true});
await writeFile(`${output}/report.json`,JSON.stringify({frozenNow,browserCleanup,sourceHashes:Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,createHash('sha256').update(v).digest('hex')])),requests,report},null,2));
await writeFile(`${output}/reference.json`,JSON.stringify({frozenNow,cases},null,2));
if(report.some(r=>r.status!=='ready'||r.differentLines))process.exitCode=1;
