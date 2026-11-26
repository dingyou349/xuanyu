/** Record the reference's prenatal builder and live natal/event/derived charts. */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { createReferenceClient } from '../audit/lib/reference-client.mjs';

const refRoot = resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const src = resolve(refRoot, 'astrostudyui/src');
const reference = await createReferenceClient(refRoot);
const prenatal = await readFile(resolve(src, 'components/astro/AstroPrenatalSyzygy.js'), 'utf8');
const common = await readFile(resolve(src, 'components/astro/AstroExtraCommon.js'), 'utf8');
const shared = await readFile(resolve(src, 'utils/astroAiSnapshot.js'), 'utf8');
const between = (text, start, end) => {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw Error(`Reference source markers missing: ${start}`);
  return text.slice(a, b);
};
const entry = [
  "import * as AstroConst from './constants/AstroConst';",
  "import * as AstroText from './constants/AstroText';",
  "import { parseLocalDateTimeMs } from './utils/dateTimeParse';",
  "import { polarMcOf, POLAR_MC_NOTE } from './utils/wholeSignRulers';",
  "import { classicalBackendOverridesFromPlain } from './utils/classicalChartGlobals';",
  "import { toSlashDate } from './utils/dateStrSafe';",
  between(shared, 'export function buildPredictiveBirthLines(', '\n// [方法说明]'),
  between(shared, 'export const PREDICTIVE_METHOD_NOTES =', '\nexport function buildMethodNoteLines('),
  between(shared, 'export function buildMethodNoteLines(', '\n}') + '\n}',
  'const astroAiSnapshot = {buildPredictiveBirthHeaderLines,buildCurrentMomentLines,buildMethodNoteLines};',
  between(common, 'export function unwrapResult(', '\n// 字形'),
  between(common, 'export function signName(', '\n// 本命参数古典段'),
  between(common, 'export function natalClassicalParams(', '\n// 失败泊车')
    .replaceAll("../../utils/customCalibreStores", "./utils/customCalibreStores"),
  "const Constants = {ServerRoot:''};",
  'const request = (url,opts) => globalThis.__prenatalRequest(url,opts);',
  'const fetchChart = params => globalThis.__prenatalChart(params);',
  between(prenatal, 'const SYZYGY_TYPE_CN =', '\nclass AstroPrenatalSyzygy'),
].join('\n');
const bundle = await build({ stdin:{contents:entry,resolveDir:src,sourcefile:'prenatal-live-audit.mjs'},
  bundle:true,format:'esm',platform:'node',write:false,logLevel:'silent' });
const { buildPrenatalSyzygySnapshotText } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);

const frozenNow = '2026-11-10T04:00:00.000Z';
const specs = [
  {name:'beijing',latitude:39.9,longitude:116.4},
  {name:'fractional-coordinates',latitude:26.0764,longitude:119.3152},
];
const captured = [];
for (const spec of specs) {
  const birth = {date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:String(spec.latitude),lon:String(spec.longitude),hsys:1,zodiacal:0,gender:1};
  const source = {id:`prenatal-${spec.name}`,kind:'astrology',params:{date:'1990-05-18',time:'16:30:00',zone:'+08:00',
    latitude:spec.latitude,longitude:spec.longitude,gender:'male',hsys:1,zodiacal:0}};
  const natalResponse = await reference('/chart', birth);
  if (natalResponse.status !== 200 || Number(natalResponse.data.ResultCode) !== 0) throw Error(`Reference natal failed: ${spec.name}`);
  const natal = natalResponse.data.Result;
  let event, derived;
  globalThis.__prenatalRequest = async (_url, options) => {
    const params = JSON.parse(options.body);
    const response = await reference('/astroextra/prenatal_syzygy', params, true);
    if (response.status !== 200 || !response.data) throw Error('Reference prenatal event failed');
    event = {params, response:response.data.Result || response.data};
    return response.data;
  };
  globalThis.__prenatalChart = async params => {
    const response = await reference('/chart', params);
    if (response.status !== 200 || Number(response.data.ResultCode) !== 0) throw Error('Reference prenatal chart failed');
    derived = {params, response:response.data.Result};
    return response.data;
  };
  const realDate = globalThis.Date, oldTz = process.env.TZ, fixed = realDate.parse(frozenNow);
  process.env.TZ = 'Asia/Shanghai';
  globalThis.Date = class extends realDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } };
  let expected;
  try { expected = await buildPrenatalSyzygySnapshotText(natal); }
  finally { globalThis.Date = realDate; if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz;
    delete globalThis.__prenatalRequest; delete globalThis.__prenatalChart; }
  if (!event || !derived || !expected || expected.includes('产前朔望盘暂缺')) throw Error(`Reference builder incomplete: ${spec.name}`);
  captured.push({name:spec.name,source,birth,natal,event,derived,expected});
}
const hash = x => createHash('sha256').update(x).digest('hex');
const fixture = {generator:'scripts/ai-oracle/record-prenatal-live-v3132.mjs',frozenNow,
  sources:{prenatal:hash(prenatal),common:hash(common),shared:hash(shared)},cases:captured};
await writeFile('web/tests/fixtures/ai-prenatal-live-v3132-oracle.json.gz', gzipSync(JSON.stringify(fixture)));
console.log(JSON.stringify(captured.map(({name,event,derived,expected}) => ({name,event:event.response.datetime,
  derivedCoordinates:[derived.params.lat,derived.params.lon],expectedLength:expected.length}))));
