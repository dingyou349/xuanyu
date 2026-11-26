// Capture reference /chart data and run the installed SuZhan snapshot formatter.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

process.on('uncaughtException', error => { console.error(error.message); process.exit(1); });
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const original = file => readFileSync(path.join(source, file), 'utf8');
const main = original('components/suzhan/SuZhanMain.js');
const helper = original('components/astro/AstroHelper.js');
const constants = original('utils/constants.js');
const getConst = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference request setting ${name}`);
  return value;
};
const entry = [
  `import * as AstroConst from ${JSON.stringify(path.join(source, 'constants/AstroConst'))};`,
  `import * as AstroText from ${JSON.stringify(path.join(source, 'constants/AstroText'))};`,
  `import * as SZConst from ${JSON.stringify(path.join(source, 'components/suzhan/SZConst'))};`,
  `import * as Su28Helper from ${JSON.stringify(path.join(source, 'components/su28/Su28Helper'))};`,
  `import { SU28_MODE_LABEL } from ${JSON.stringify(path.join(source, 'components/guolao/guolaoData'))};`,
  helper.slice(helper.indexOf('export function signDegMin'), helper.indexOf('// 星体 / 星座 id')),
  helper.slice(helper.indexOf('const SIMPLE_TOKEN_MAP')),
  'const msg = astroMsgPlainText;',
  main.slice(main.indexOf('function chartTypeName'), main.indexOf('// [MU parity]')),
].join('\n');

async function bundle(contents, sourcefile) {
  const result = await build({ stdin: { contents, resolveDir: source, sourcefile, loader: 'js' },
    bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const filename = path.join(root, sourcefile + '.cjs');
  const module = new Module(filename);
  module.filename = filename;
  module.paths = Module._nodeModulePaths(root);
  module._compile(result.outputFiles[0].text, filename);
  return module.exports;
}
const { buildSuzhanSnapshotText } = await bundle(entry, 'suzhan-reference.js');
const { decryptRSA } = await bundle(`export { decryptRSA } from ${JSON.stringify(path.join(source, 'utils/rsahelper'))};`, 'suzhan-rsa.js');
const cases = [
  { id: 'default', birth: { date: '1990-03-15', time: '10:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', gender: 'male' }, options: {} },
  // Zone meridian and longitude differ by 45°: true solar time falls in a different two-hour branch.
  { id: 'true-solar-branch', birth: { date: '1990-03-15', time: '11:30:00', zone: '+08:00', lat: '30n00', lon: '75e00', gender: 'male' }, options: {} },
  { id: 'bazi-night', birth: { date: '1988-05-20', time: '23:30:00', zone: '+08:00', lat: '31n12', lon: '121e30', gender: 'female' }, options: { after23NewDay: 0, lateZiHourUseNextDay: 0 } },
  // /chart accepts independent day/hour switches; /bazi/direct rejects this combination.
  { id: 'split-late-zi', birth: { date: '1988-05-20', time: '23:30:00', zone: '+08:00', lat: '31n12', lon: '121e30', gender: 'female' }, options: { after23NewDay: 1, lateZiHourUseNextDay: 0 }, fallbackError: 'timegan.error' },
  { id: 'asc-western', birth: { date: '2023-03-25', time: '23:50:00', zone: '-05:00', lat: '40n42', lon: '74w00', gender: 'male' }, options: { hsys: 3, szchart: 0, szshape: 0, houseStartMode: 1, doubingSu28: 1 } },
  { id: 'sidereal-zheng', birth: { date: '2000-01-01', time: '12:34:56', zone: '+08:00', lat: '26n04', lon: '119e19', gender: 'female' }, options: { szchart: 4, doubingSu28: 4, siderealAyanamsa: 'lahiri' } },
];

for (const item of cases) {
  const options = { szchart: 1, szshape: 1, doubingSu28: 0, houseStartMode: 0, hsys: 1, zodiacal: 0, ...item.options };
  const input = { date: item.birth.date.replace(/-/g, '/'), time: item.birth.time, zone: item.birth.zone,
    lat: item.birth.lat, lon: item.birth.lon, hsys: options.hsys, zodiacal: options.zodiacal,
    doubingSu28: options.doubingSu28, ...(options.siderealAyanamsa ? { siderealAyanamsa: options.siderealAyanamsa } : {}),
    ...(options.after23NewDay === undefined ? {} : { after23NewDay: options.after23NewDay }),
    ...(options.lateZiHourUseNextDay === undefined ? {} : { lateZiHourUseNextDay: options.lateZiHourUseNextDay }) };
  const body = JSON.stringify(input);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: getConst('ClientChannel'), ClientApp: getConst('ClientApp'), ClientVer: getConst('ClientVer') };
  headers.Signature = createHash('sha256').update(getConst('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch('http://127.0.0.1:9999/chart', { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const content = response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw;
  const result = JSON.parse(content);
  if (!response.ok || result.ResultCode !== 0 || !result.Result?.chart?.nongli?.bazi?.time?.branch?.cell) throw Error(`${item.id}: reference /chart unavailable`);
  const chart = result.Result.chart;
  const referenceChart = { houses: chart.houses, objects: chart.objects, fixedStarSu28: chart.fixedStarSu28,
    nongli: { bazi: { time: chart.nongli.bazi.time } } };
  const field = value => ({ value });
  const fields = { date: field({ format: () => item.birth.date }), time: field({ format: () => item.birth.time }),
    zone: field(item.birth.zone), lat: field(item.birth.lat), lon: field(item.birth.lon),
    szchart: field(options.szchart), szshape: field(options.szshape), doubingSu28: field(options.doubingSu28), houseStartMode: field(options.houseStartMode) };
  item.input = input;
  item.chart = referenceChart;
  item.params = result.Result.params;
  item.expected = buildSuzhanSnapshotText({ chart: referenceChart }, fields, null);
}
const sha = text => createHash('sha256').update(text).digest('hex');
writeFileSync(path.join(root, 'web/tests/fixtures/ai-suzhan-mount-v313-oracle.json'), JSON.stringify({
  source: 'Starque reference /chart and SuZhanMain.buildSuzhanSnapshotText',
  sources: { suzhanMain: sha(main), astroHelper: sha(helper) }, cases,
}, null, 2) + '\n');
console.log(`Captured ${cases.length} reference SuZhan snapshots`);
