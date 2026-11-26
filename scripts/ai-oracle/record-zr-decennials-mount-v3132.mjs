/** Live v3.13.2 natal chart, reference builders, reference ZR trees and local matching calculations. */
import { createHash } from 'node:crypto';
import Module, { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { createReferenceClient } from '../audit/lib/reference-client.mjs';

const repo = resolve('.');
const root = resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ui = resolve(root, 'astrostudyui/src');
const zrFile = resolve(ui, 'components/astro/AstroZR.js');
const decFile = resolve(ui, 'components/astro/AstroDecennials.js');
const helperFile = resolve(ui, 'utils/astroAiSnapshot.js');
const objectFile = resolve(ui, 'components/astro/AstroHelper.js');
const classicalFile = resolve(ui, 'components/astro/AstroExtraCommon.js');
const [zrRaw, decRaw, helperRaw, objectRaw, classicalRaw] = await Promise.all([zrFile, decFile, helperFile, objectFile, classicalFile].map(file => readFile(file, 'utf8')));
const body = (raw, start, end) => {
  const i = raw.indexOf(start), j = raw.indexOf(end, i);
  if (i < 0 || j < 0) throw Error(`Missing source markers ${start} / ${end}`);
  return raw.slice(i, j);
};
const plugin = { name: 'reference-snapshot-tail', setup(b) {
  b.onResolve({ filter: /astroAiSnapshot$/ }, () => ({ path: 'tail', namespace: 'snapshot-tail' }));
  b.onLoad({ filter: /.*/, namespace: 'snapshot-tail' }, () => ({ resolveDir: dirname(helperFile), loader: 'js',
    contents: `import * as AstroConst from '../constants/AstroConst';\nimport {parseLocalDateTimeMs} from './dateTimeParse';\nimport {polarMcOf,POLAR_MC_NOTE} from './wholeSignRulers';\n${helperRaw.slice(helperRaw.indexOf('export function buildPredictiveBirthLines('))}` }));
} };
async function moduleOf(file, contents) {
  const result = await build({ stdin: { contents, resolveDir: dirname(file), sourcefile: file, loader: 'jsx' }, bundle: true,
    platform: 'node', format: 'cjs', loader: { '.js': 'jsx' }, plugins: [plugin], write: false, logLevel: 'silent' });
  const mod = new Module(file, moduleOf); mod.filename = file; mod.paths = Module._nodeModulePaths(dirname(file));
  mod.require = createRequire(file); mod._compile(result.outputFiles[0].text, file);
  return mod.exports;
}
const shared = `import * as AstroConst from '../../constants/AstroConst';\nimport * as AstroText from '../../constants/AstroText';\nimport {buildCurrentMomentLines,buildMethodNoteLines} from '../../utils/astroAiSnapshot';\n`;
const decImports = `import {DECENNIAL_START_MODE_SECT_LIGHT,DECENNIAL_ORDER_ZODIACAL,DECENNIAL_ORDER_CHALDEAN,DECENNIAL_DAY_METHOD_VALENS,DECENNIAL_DAY_METHOD_HEPHAISTIO,DECENNIAL_CALENDAR_TRADITIONAL,DECENNIAL_CALENDAR_ACTUAL,DECENNIAL_TRADITIONAL_PLANETS,buildDecennialTimeline,getDecennialCalendarLabel,getDecennialDisplayText,getDecennialNominalHint,getDecennialDayMethodLabel,getDecennialOrderLabel,getDecennialPlanetLongName,getDecennialPlanetShortName,getDecennialStartLabel} from '../../utils/decennials';\n`;
const dec = await moduleOf(decFile, shared + decImports + body(decRaw, 'const AI_MODE_L1_ALL', 'class AstroDecennials'));
const getObject = body(objectRaw, 'export function getObject(', '// 座内度分').replace('export function ', 'function ');
const natalClassicalParams = body(classicalRaw, 'export function natalClassicalParams(', 'export function chartParams(').replace('export function ', 'function ');
const zrImports = `import {civilWallMsOfStr,civilDateStrOfMs} from '../../utils/dateStrSafe';\nimport {classicalBackendOverridesFromPlain} from '../../utils/classicalChartGlobals';\n${getObject}\n${natalClassicalParams}\nconst AstroHelper={getObject};\nconst Constants={ServerRoot:'',ResultKey:'Result'};\nconst silentTechniquePanelsEnabled=()=>false;\nconst request=(url,opts)=>globalThis.__zrReferenceRequest(url,opts);\n`;
const zr = await moduleOf(zrFile, shared + zrImports + body(zrRaw, 'const AI_MODE_L1_ALL', 'class AstroZR'));
const reference = await createReferenceClient(root);
const birth = { date: '1990/04/12', time: '08:30:00', zone: '+08:00', lat: '39n54', lon: '116e24', ad: 1, hsys: 1, zodiacal: 0 };
const natalResponse = await reference('/chart', birth);
if (natalResponse.status !== 200 || natalResponse.data?.ResultCode !== 0) throw Error('reference natal failed');
const natal = natalResponse.data.Result;
const localResponse = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', { method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ version: 1, operation: 'astro.chart', params: birth }) });
const localData = await localResponse.json();
if (!localResponse.ok || localData.response?.ResultCode !== 0) throw Error('local natal failed');
const localNatal = localData.response.Result;
const frozenNow = '2026-11-10T04:30:00.000Z';
const RealDate = Date, fixed = RealDate.parse(frozenNow);
class FrozenDate extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } }
process.env.TZ = 'Asia/Shanghai'; globalThis.Date = FrozenDate;
const zrCases = [
  { id: 'default', opts: {} },
  { id: 'spirit_l4', opts: { basePoint: 'Pars Spirit', aiMode: 'l4_in_l3', aiL1Idx: 1, aiL2Idx: 2, aiL3Idx: 3 } },
  { id: 'aries_l3', opts: { basePoint: 'Aries', aiMode: 'l3_in_l2', aiL1Idx: 2, aiL2Idx: 1 } },
  { id: 'fortune_l2', opts: { basePoint: 'Pars Fortuna', aiMode: 'l2_in_l1', aiL1Idx: 2 } },
];
const decCases = [
  { id: 'default', opts: {} },
  { id: 'jupiter_l2', opts: { startMode: 'Jupiter', orderType: 'chaldean', dayMethod: 'hephaistio', calendarType: 'calendar_365_25', aiMode: 'l2_in_l1', aiL1Idx: 2 } },
  { id: 'saturn_l3', opts: { startMode: 'Saturn', orderType: 'zodiacal', dayMethod: 'valens', calendarType: 'calendar_360', aiMode: 'l3_in_l2', aiL1Idx: 1, aiL2Idx: 3 } },
  { id: 'mars_l4', opts: { startMode: 'Mars', orderType: 'chaldean', dayMethod: 'valens', calendarType: 'calendar_365_25', aiMode: 'l4_in_l3', aiL1Idx: 1, aiL2Idx: 2, aiL3Idx: 3 } },
];
const trees = {};
let currentKey, activeVariant = '';
globalThis.__zrReferenceRequest = async (_url, args) => {
  const params = JSON.parse(args.body), key = `${activeVariant}${params.startSign || 'default'}`;
  currentKey = key;
  if (!trees[key]) {
    const response = await reference('/predict/zr', params);
    if (response.status !== 200 || response.data?.ResultCode !== 0 || !response.data?.Result?.zr?.length) throw Error(`reference ZR failed: ${key}`);
    trees[key] = response.data.Result.zr;
  }
  return { Result: { zr: trees[key] } };
};
for (const item of zrCases) {
  item.expected = await zr.buildZodialReleaseSnapshotText(structuredClone(natal), item.opts);
  item.tree = currentKey;
  if (!item.expected) throw Error(`reference ZR snapshot empty: ${item.id}`);
}
for (const item of decCases) {
  item.expected = dec.buildDecennialsSnapshotText(structuredClone(natal), item.opts);
  if (!item.expected) throw Error(`reference decennials snapshot empty: ${item.id}`);
}
const variantBirth = { ...birth, hsys:0, zodiacal:1, siderealAyanamsa:'lahiri', lotReversal:0 };
const variantResponse = await reference('/chart', variantBirth);
if (variantResponse.status !== 200 || variantResponse.data?.ResultCode !== 0) throw Error('reference sidereal natal failed');
const variantNatal = variantResponse.data.Result;
const localVariantResponse = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', { method:'POST', headers:{'content-type':'application/json'},
  body:JSON.stringify({version:1,operation:'astro.chart',params:variantBirth}) });
const localVariant = await localVariantResponse.json();
if (!localVariantResponse.ok || localVariant.response?.ResultCode !== 0) throw Error('local sidereal natal failed');
activeVariant = 'sidereal:';
const variant = { birth:variantBirth, natal:variantNatal, localNatal:localVariant.response.Result,
  zr:{ opts:{ aiMode:'l2_in_l1', aiL1Idx:1 } },
  dec:{ opts:{ startMode:'Moon',orderType:'chaldean',dayMethod:'hephaistio',calendarType:'calendar_365_25',aiMode:'l3_in_l2',aiL1Idx:2,aiL2Idx:1 } } };
variant.zr.expected = await zr.buildZodialReleaseSnapshotText(structuredClone(variantNatal), variant.zr.opts);
variant.zr.tree = currentKey;
variant.dec.expected = dec.buildDecennialsSnapshotText(structuredClone(variantNatal), variant.dec.opts);
if (!variant.zr.expected || !variant.dec.expected) throw Error('reference sidereal snapshot empty');
const signs = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const localTrees = {};
for (const [key, expected] of Object.entries(trees)) {
  let jd = natal.chart.date.jd, days = 0, index = signs.indexOf(expected[0].sign);
  const local = [];
  while (days < 36524.21904) {
    const params = { method:'zr-level', sign:signs[index], jd, zone:birth.zone, levelIdx:0, stopLevelIdx:3 };
    const response = await fetch('http://127.0.0.1:8090/api/v1/predict/native', { method:'POST', headers:{'content-type':'application/json'},
      body:JSON.stringify({ endpoint:'western/timing/compute', method:'zr-level', params }) });
    const data = await response.json();
    if (!response.ok || data.ResultCode !== 0 || !(data.Result?.days > 0)) throw Error(`local ZR failed: ${key}`);
    local.push(data.Result); days += data.Result.days; jd += data.Result.days; index = (index + 1) % 12;
  }
  localTrees[key] = local;
}
globalThis.Date = RealDate; delete globalThis.__zrReferenceRequest;
const sha256 = text => createHash('sha256').update(text).digest('hex');
const compactNatal = chart => ({ params: chart.params, chart: chart.chart, lots: chart.lots });
const treeHashes = Object.fromEntries(Object.entries(trees).map(([key, value]) => {
  const reference = sha256(JSON.stringify(value)), local = sha256(JSON.stringify(localTrees[key]));
  if (reference !== local) throw Error(`reference/local tree mismatch: ${key}`);
  return [key, { reference, local }];
}));
await writeFile('web/tests/fixtures/ai-zr-decennials-real-v3132-oracle.json.gz', gzipSync(JSON.stringify({
  source: 'Live v3.13.2 /chart and /predict/zr plus original AstroZR/AstroDecennials snapshot builders; local 8090 astro.chart and zr-level',
  generator: 'scripts/ai-oracle/record-zr-decennials-mount-v3132.mjs', frozenNow, birth,
  sourceHashes: { zr:sha256(zrRaw), decennials:sha256(decRaw), shared:sha256(helperRaw), object:sha256(objectRaw), classical:sha256(classicalRaw) },
  natal:compactNatal(natal), localNatal:compactNatal(localNatal), zrCases, decCases, treeHashes, localTrees,
  variant:{ ...variant, natal:compactNatal(variant.natal), localNatal:compactNatal(variant.localNatal) },
})));
console.log(JSON.stringify({ zrCases:zrCases.map(x=>x.id), decCases:decCases.map(x=>x.id), trees:Object.keys(trees),
  bytes:Object.fromEntries(Object.entries(trees).map(([key,value])=>[key,JSON.stringify(value).length])) }));
