// Capture India chart responses and snapshot text from the running Starque
// reference. All inputs are synthetic; the clock is frozen for Dasha markers.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const indiaPath = path.join(source, 'components/astro/IndiaChart.js');
const sourceText = readFileSync(indiaPath, 'utf8');
const stubbed = new Map([
  ['react', 'export class Component {}'],
  ['./AstroChartMain', 'export default function AstroChartMain() {}'],
  ['./IndiaEastChart', 'export default function IndiaEastChart() {}'],
  ['./IndiaNorthChart', 'export default function IndiaNorthChart() {}'],
  ['./IndiaSouthChart', 'export default function IndiaSouthChart() {}'],
  ['../../utils/request', 'export default function request() {}'],
  ['../comp/DateTime', 'export default {}'],
  ['../../utils/constants', 'export const ServerRoot = ""'],
  ['../../utils/moduleAiSnapshot', 'export function saveModuleAISnapshot() {}'],
  ['../../utils/processCacheRegistry', 'export function registerProcessCache() {}'],
]);
const stubs = { name: 'india-oracle-ui-stubs', setup(builder) {
  builder.onResolve({ filter: /.*/ }, args => {
    if (args.importer === indiaPath && stubbed.has(args.path)) return { path: args.path, namespace: 'india-stub' };
  });
  builder.onLoad({ filter: /.*/, namespace: 'india-stub' }, args => ({ contents: stubbed.get(args.path), loader: 'js' }));
}};
async function bundle(contents, filename, plugins = []) {
  const out = await build({ stdin: { contents, sourcefile: indiaPath, resolveDir: path.dirname(indiaPath), loader: 'jsx' },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent', loader: { '.js': 'jsx' }, plugins,
    alias: { 'opencc-js/dist/umd/cn2t.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/cn2t.js'),
      'opencc-js/dist/umd/t2cn.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/t2cn.js') } });
  const mod = new Module(path.join(root, filename));
  mod.filename = path.join(root, filename); mod.paths = Module._nodeModulePaths(root);
  mod._compile(out.outputFiles[0].text, mod.filename);
  return mod.exports;
}
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const reference = await bundle(`${sourceText}\nexport { buildIndiaSnapshotText as buildIndiaSnapshotTextOracle };`, '__india_reference.cjs', [stubs]);
const { buildAstroSnapshotContent } = await bundle(`export { buildAstroSnapshotContent } from ${JSON.stringify(path.join(source, 'utils/astroAiSnapshot'))};`, '__india_astro_reference.cjs');
const { decryptRSA } = await bundle(`export { decryptRSA } from ${JSON.stringify(path.join(source, 'utils/rsahelper'))};`, '__india_rsa.cjs');
const constants = readFileSync(path.join(source, 'utils/constants.js'), 'utf8');
const setting = name => new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
async function request(params) {
  const body = JSON.stringify(params);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch('http://127.0.0.1:9999/india/chart', { method: 'POST', headers, body, signal: AbortSignal.timeout(120000) });
  const raw = await response.text();
  const data = JSON.parse(response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw);
  if (!response.ok || data.ResultCode !== 0 || !data.Result?.chart?.objects?.length || data.Result.chart.houses?.length !== 12)
    throw Error(`india/chart D${params.chartnum}: incomplete (${response.status}) ${JSON.stringify(data).slice(0, 500)}`);
  return data.Result;
}

const params = { date: '1990/01/01', time: '12:00:00', ad: 1, zone: '+08:00', lat: '39n54', lon: '116e24',
  gpsLat: 0, gpsLon: 0, hsys: 0, indiaHsys: 0, indiaAyanamsa: 'lahiri', ayanamsa: 'lahiri', siderealMode: 'lahiri',
  zodiacal: 1, tradition: 0, predictive: 0, transitDate: '2026/06/15', tajakaYear: 2026 };
const results = {};
for (const chartnum of [1, 9, 7]) {
  results[chartnum] = await request({ ...params, chartnum });
  console.log(`D${chartnum}: received ${JSON.stringify(results[chartnum]).length} characters`);
}
const fields = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, { value }]));
fields.date = { value: { format: fmt => fmt === 'YYYY/MM/DD' ? params.date : params.date.replace(/\//g, '-') } };
fields.time = { value: { format: () => params.time } };
const optionVectors = [
  { id: 'defaults', values: { indiaTransitDate: '2026/06/15', indiaTajakaYear: 2026 } },
  { id: 'all', values: { indiaTransitDate: '2028/05/20', indiaTajakaYear: 2030, indiaDashaSystem: 'chara',
    indiaDashaSeed: 'lagna', indiaSthiraStart: 'lord', indiaDashaYearLength: '360', indiaAnnualChartType: 'tithi',
    indiaDashaVariants: { rasiAntarSplit: 'equal', varnadaPeriodRule: 'equal_nine', bogus: 'x' },
    indiaVarshaLat: '35n00', indiaVarshaLon: '120e00', indiaVargaVariant: { '2': 'parivritti' },
    indiaKarakaScheme: '7', indiaYuddhaCriterion: 'longitude', indiaTripataki: 1,
    indiaPrashnaTime: '2026/02/03 11:22:33', indiaPrashnaNumber: 39, indiaPrashnaMatter: 'marriage',
    indiaPrashnaSchools: ['kp', 'tajika'], indiaPrashnaCuspMode: 'number_driven', indiaPrashnaPrimaryHouse: '7' } },
  { id: 'default-and-empty', values: { indiaTransitDate: '2026/06/15', indiaTajakaYear: 2026, indiaDashaSystem: 'taraDasha',
    indiaDashaSeed: 'moon', indiaSthiraStart: 'lagna', indiaDashaYearLength: 365.25, indiaAnnualChartType: 'varsha',
    indiaDashaVariants: { rasiAntarSplit: 'proportional', bogus: 'x' }, indiaVarshaLat: 0, indiaVarshaLon: '',
    indiaVargaVariant: {}, indiaKarakaScheme: 8, indiaYuddhaCriterion: 'latitude', indiaTripataki: 0,
    indiaPrashnaTime: '', indiaPrashnaNumber: 100 } },
  { id: 'override-precedence', values: { indiaTransitDate: '2026/06/15', indiaTajakaYear: 2026, indiaDashaSystem: 'chara',
    indiaDashaSeed: 'lagna', indiaSthiraStart: 'lord', indiaDashaYearLength: 360, indiaAnnualChartType: 'tithi',
    indiaDashaVariants: { rasiAntarSplit: 'equal' }, indiaVarshaLat: 10, indiaVarshaLon: 20,
    indiaVargaVariant: { '2': 'parivritti' }, indiaKarakaScheme: '7', indiaYuddhaCriterion: 'longitude', indiaTripataki: 1,
    indiaPrashnaTime: '2026/02/03 11:22:33', indiaPrashnaNumber: 39, indiaPrashnaMatter: 'marriage',
    indiaPrashnaSchools: ['kp'], indiaPrashnaCuspMode: 'number_driven', indiaPrashnaPrimaryHouse: 7 },
    overrides: { transitDate: '2029/12/31', tajakaYear: 2029, dashaSystem: 'yogini', dashaSeed: 'moon', sthiraStart: 'lagna',
      dashaYearLength: 365.25, annualChartType: 'varsha', dashaVariants: {}, varshaLat: '', varshaLon: '',
      vargaVariant: '{}', karakaScheme: '8', yuddhaCriterion: 'latitude', tripataki: 0, prashnaTime: '' } },
  { id: 'prashna-bounds', values: { indiaTransitDate: '2026/06/15', indiaTajakaYear: 2026,
    indiaPrashnaTime: '2026/02/03 11:22:33', indiaPrashnaNumber: 250, indiaPrashnaPrimaryHouse: '8' } },
];
for (const vector of optionVectors) {
  const vectorFields = { ...fields, ...Object.fromEntries(Object.entries(vector.values).map(([key, value]) => [key, { value }])) };
  vector.expected = reference.fieldsToParams(vectorFields, vector.overrides || {});
}
const FixedDate = Date;
const fixedNow = FixedDate.parse('2026-06-15T12:00:00+08:00');
globalThis.Date = class extends FixedDate { constructor(...args) { super(...(args.length ? args : [fixedNow])); } static now() { return fixedNow; } };
const main = reference.buildIndiaSnapshotTextOracle(results[1], fields, 1, null);
const mainChara = reference.buildIndiaSnapshotTextOracle(results[1], { ...fields, indiaDashaSystem: { value: 'chara' } }, 1, null);
const mainCharaEqual = reference.buildIndiaSnapshotTextOracle(results[1], {
  ...fields, indiaDashaSystem: { value: 'chara' }, indiaDashaVariants: { value: { rasiAntarSplit: 'equal' } },
}, 1, null);
const briefs = {};
for (const chartnum of [9, 7]) briefs[chartnum] = reference.pickIndiaVargaBriefLines(buildAstroSnapshotContent(results[chartnum], fields) || '', chartnum);
globalThis.Date = FixedDate;
// IndiaChart.ensureSection removes empty body lines before joining them.
const extraBody = ['以下为主盘之外另挂的分盘,只列该分盘的宫头与星曜落宫(大运/瑜伽/相位等仍以主盘段为准)。', '', ...briefs[9], ...briefs[7]]
  .map(line => `${line || ''}`.trimEnd()).filter(line => line.trim());
const extra = ['[附加分盘]', ...extraBody].join('\n');
if (!main.includes('[大运Dasha]') || !extra.includes('── D9 合作 ──') || !mainChara.includes('小运序列')) throw Error('reference snapshot incomplete');
// Briefs need chart, parameters and the separately returned lots. Keep the
// full D1 response for Dasha.
for (const chartnum of [9, 7]) results[chartnum] = { params: results[chartnum].params, chart: results[chartnum].chart, lots: results[chartnum].lots };
writeFileSync(path.join(root, 'web/tests/fixtures/ai-india-mount-v3132-oracle.json'), JSON.stringify({
  source: 'Synthetic /india/chart responses and IndiaChart.js / astroAiSnapshot.js formatter from the running Starque reference',
  formatterSha256: createHash('sha256').update(sourceText).digest('hex'), clock: '2026-06-15T12:00:00+08:00', params, results, optionVectors,
  expected: { main, mainChara, mainCharaEqual, extra },
}, null, 2) + '\n');
console.log(`captured main ${main.length}, Chara ${mainChara.length}, extras ${extra.length} characters`);
