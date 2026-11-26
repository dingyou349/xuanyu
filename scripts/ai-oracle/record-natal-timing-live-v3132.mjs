/** Compare both native services and record actual reference AI builders. */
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
const birth = { date: '1990/05/18', time: '16:30:00', zone: '+08:00', lat: '39.9', lon: '116.4', hsys: 1, zodiacal: 0, gender: 1 };
const cases = [
  { key: 'agepoint', name: 'default', opts: {} },
  { key: 'agepoint', name: 'equal-conjunction', opts: { apMethod: 'equal5', apEvents: 'conj', apYear: 'sidereal', apMaxAge: 120 } },
  { key: 'distributions', name: 'default', opts: {} },
  { key: 'distributions', name: 'moon-exact', opts: { distReleaser: 'Moon', distMethod: 'exact', distYear: 'julian', distYears: 120 } },
];
const ref = await createReferenceClient(refRoot);
const natalResponse = await ref('/chart', birth);
if (natalResponse.status !== 200 || Number(natalResponse.data.ResultCode) !== 0) throw Error('Reference natal failed');
const natal = natalResponse.data.Result;
const localNatalResponse = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: 1, operation: 'astro.chart', params: birth }),
});
if (!localNatalResponse.ok) throw Error('Local natal failed');
const localEnvelope = await localNatalResponse.json();
if (Number(localEnvelope.response?.ResultCode) !== 0) throw Error('Local natal rejected');
const localNatal = localEnvelope.response.Result;

const files = ['components/astro/AstroAgePoint.js', 'components/astro/AstroDistributions.js', 'components/astro/AstroExtraCommon.js',
  'utils/agePointOptions.js', 'utils/distributionsOptions.js', 'utils/astroAiSnapshot.js'];
const [age, dist, common, snapshot] = await Promise.all(files.slice(0, 3).concat(files[5]).map(file => readFile(resolve(src, file), 'utf8')));
function between(value, from, to) {
  const begin = value.indexOf(from), end = value.indexOf(to, begin + from.length);
  if (begin < 0 || end < 0) throw Error(`Reference marker missing: ${from}`);
  return value.slice(begin, end);
}
const entry = [
  "import * as AstroConst from './constants/AstroConst';",
  "import * as AstroText from './constants/AstroText';",
  "import {civilInstantMsOfStr} from './utils/dateStrSafe';",
  "import {parseLocalDateTimeMs} from './utils/dateTimeParse';",
  "import {polarMcOf,POLAR_MC_NOTE} from './utils/wholeSignRulers';",
  "import {normalizeApSettings,apRequestParams,apSettingsLine,apAspectText} from './utils/agePointOptions';",
  "import {normalizeDistSettings,distRequestParams,distSettingsLine,partnerAspectText} from './utils/distributionsOptions';",
  "const request = (...args) => globalThis.__natalTimingRequest(...args);",
  "const Constants = {ServerRoot:''}; const silentTechniquePanelsEnabled=()=>true;",
  between(common, 'export function chartParams(', '\n// 失败泊车').replace("require('../../utils/customCalibreStores')", "require('./utils/customCalibreStores')"),
  'const natalClassicalParams=()=>({});',
  'const unwrapResult=(data)=>data && (data.Result || data.result || data);',
  between(snapshot, 'export function buildPredictiveBirthLines(', '\n// [方法说明]'),
  between(snapshot, 'export const PREDICTIVE_METHOD_NOTES =', '\nexport function buildMethodNoteLines('),
  between(snapshot, 'export function buildMethodNoteLines(', '\n}') + '\n}',
  'const birthHeaderLines=buildPredictiveBirthHeaderLines, currentMomentLines=buildCurrentMomentLines, methodNoteLines=buildMethodNoteLines;',
  between(age, 'function apName(', 'const SETTING_KEYS'),
  between(dist, 'function distName(', 'const SETTING_KEYS'),
].join('\n');
const bundle = await build({ stdin: { contents: entry, resolveDir: src, sourcefile: 'natal-timing-live.js', loader: 'jsx' }, bundle: true,
  format: 'cjs', platform: 'node', loader: { '.js': 'jsx' }, write: false, logLevel: 'silent' });
const mod = new Module(resolve(src, 'natal-timing-live.js'));
mod.filename = resolve(src, 'natal-timing-live.js');
mod.paths = Module._nodeModulePaths(src);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const realDate = Date, oldTz = process.env.TZ, fixed = realDate.parse(frozenNow);
class FrozenDate extends realDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } }
const samples = [], active = { request: null };
globalThis.__natalTimingRequest = async (url, request) => {
  const params = JSON.parse(request.body);
  const result = await ref(url, params);
  if (result.status !== 200 || Number(result.data.ResultCode) !== 0) throw Error(`Reference request failed: ${url}`);
  active.request = { endpoint: url, params, result: result.data.Result };
  return result.data;
};
process.env.TZ = 'Asia/Shanghai'; globalThis.Date = FrozenDate;
try {
  for (const test of cases) {
    active.request = null;
    const text = test.key === 'agepoint' ? await mod.exports.buildAgePointSnapshotText(natal, test.opts)
      : await mod.exports.buildDistributionsSnapshotText(natal, test.opts);
    if (!text || !active.request) throw Error(`Reference builder failed: ${test.key}/${test.name}`);
    samples.push({ ...test, expected: text, ...active.request });
  }
} finally {
  globalThis.Date = realDate; delete globalThis.__natalTimingRequest;
  if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz;
}
const hashes = {};
for (const file of files) hashes[file] = createHash('sha256').update(await readFile(resolve(src, file))).digest('hex');
await writeFile('web/tests/fixtures/ai-natal-timing-live-v3132-oracle.json.gz', gzipSync(JSON.stringify({
  generator: 'scripts/ai-oracle/record-natal-timing-live-v3132.mjs', frozenNow, birth, hashes, natal, localNatal, samples,
})));
console.log(JSON.stringify({ sampleLengths: samples.map(({ key, name, expected }) => ({ key, name, length: expected.length })),
  natalObjects: exactDifferences(natal.chart.objects, localNatal.chart.objects, 3), natalHouses: exactDifferences(natal.chart.houses, localNatal.chart.houses, 3) }));
