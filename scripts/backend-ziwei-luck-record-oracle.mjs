// Record decoded responses from the running reference Java /ziwei/luck API.
// Inputs are synthetic and requests are read-only; no source or user data is changed.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = process.env.HOROSA_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ui = path.join(reference, 'astrostudyui/src');
const read = p => readFileSync(path.join(reference, p));
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference request setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};\nexport { SiHuaTables } from ${JSON.stringify(path.join(ui, 'constants/ZWConst'))};`, resolveDir: ui, sourcefile: 'ziwei-luck-oracle.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'ziwei-luck-oracle.cjs'));
mod.filename = path.join(root, 'ziwei-luck-oracle.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const base = { date: '1990-05-18', time: '10:00:00', zone: '+08:00', lat: '31n12', lon: '121e30', gender: 1, ad: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 };
const cases = [];
function add(id, changes = {}) { cases.push({ id, request: { ...base, ...changes } }); }
add('all-layers', { target: { daxianIndex: 4, year: 2026, lunarMonth: 8, gregDate: '2026-11-16 15:18:00', hourBranch: '申', xiaoxianAge: 37 } });
add('missing-target');
add('empty-target', { target: {} });
add('invalid-and-dependent-targets', { target: { daxianIndex: 12, year: 0, lunarMonth: 3, hourBranch: '子', xiaoxianAge: 0 } });
add('invalid-month', { target: { year: 2026, lunarMonth: 13, gregDate: '2026-11-16', hourBranch: 'invalid' } });
add('date-only-noon', { target: { gregDate: '2023-03-22', hourBranch: '子' } });
add('leap-month', { target: { gregDate: '2023-04-08 10:00:00', hourBranch: '巳' } });
add('solar-day-cross', { timeAlg: 0, lon: '87e36', lat: '43n48', target: { gregDate: '2023-03-22 00:10:00', hourBranch: '子' } });
add('direct-day-cross', { timeAlg: 1, lon: '87e36', lat: '43n48', target: { gregDate: '2023-03-22 00:10:00', hourBranch: '子' } });
for (let after = 0; after <= 1; after++) for (let late = 0; late <= 1; late++) {
  add(`late-zi-${after}-${late}`, { after23NewDay: after, lateZiHourUseNextDay: late, target: { gregDate: '2026-11-16 23:30:00', hourBranch: '子' } });
  add(`zi-at-noon-${after}-${late}`, { after23NewDay: after, lateZiHourUseNextDay: late, target: { gregDate: '2026-11-16 12:30:00', hourBranch: '子' } });
}
for (let offset = 0; offset < 12; offset++) {
  add(`cycle-${offset}`, { gender: offset % 2, target: { daxianIndex: offset, year: 2024 + offset, lunarMonth: offset + 1, xiaoxianAge: offset + 1 } });
}
add('negative-year', { target: { year: -44, lunarMonth: 12, xiaoxianAge: 100 } });
add('large-age', { gender: 0, target: { xiaoxianAge: 121 } });
add('custom-sihua', { sihua: { ...mod.exports.SiHuaTables.beipai, 丙: ['紫微', '武曲', '天府', '天同'] }, target: { year: 2026, lunarMonth: 5 } });
add('birth-direct-cross-day', { date: '2023-03-22', time: '00:10:00', lon: '87e36', lat: '43n48', timeAlg: 1, target: { year: 2026, xiaoxianAge: 9 } });
add('birth-solar-cross-day', { date: '2023-03-22', time: '00:10:00', lon: '87e36', lat: '43n48', timeAlg: 0, target: { year: 2026, xiaoxianAge: 9 } });
for (let n = 0; n < 10; n++) {
  add(`birth-stem-${n}`, { date: `${1984 + n}-08-15`, time: `${String((n * 2 + 1) % 24).padStart(2, '0')}:30:00`, gender: n % 2, target: { daxianIndex: n, year: 2026, lunarMonth: n + 1, xiaoxianAge: n + 15 } });
}
add('string-target-indices', { target: { daxianIndex: '3', year: '2026', lunarMonth: '8', xiaoxianAge: '37' } });
add('historical-target', { target: { gregDate: '1500-02-29 10:00:00', hourBranch: '巳' } });
add('other-zone', { zone: '-03:30', lat: '47n34', lon: '52w42', timeAlg: 0, target: { gregDate: '2025-01-29 02:00:00', hourBranch: '丑', year: 2025, lunarMonth: 1 } });

if (process.env.HOROSA_ZIWEI_LUCK_CASESET === 'gender') {
  cases.length = 0;
  const genders = [false, true, 0, 1, 'N', 'NO', '否', '关', 'OFF', 'INACTIVE', 'DISABLE', '0.0', 'Y', 'YES', '是', '开', 'ON', 'ACTIVE', 'ENABLE', '1.0', 'female', 'f', 'male', 'm', '', ' false ', 'unknown', null];
  genders.forEach((gender, index) => add(`gender-${index}`, { gender, target: { daxianIndex: 4, year: 2026, lunarMonth: 8, xiaoxianAge: 37 } }));
}
const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
for (const item of cases) {
  const body = JSON.stringify(item.request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`${endpoint}/ziwei/luck`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const decoded = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw);
  if (!response.ok || decoded.ResultCode !== 0 || !decoded.Result?.layers) throw Error(`${item.id}: reference unavailable: ${response.status} ${JSON.stringify(decoded)}`);
  item.expected = decoded.Result;
}
const files = ['astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ZiWeiController.java', 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/ZiWeiLuck.java', 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/ZiWeiChart.java', 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/ZiWeiHelper.java', ...['ziweisihua.json', 'ziweiyeargan.json', 'ziweiyearzi.json', 'ziweiliuchangqu.json', 'ziweixiaoxian.json'].map(f => `astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/${f}`), 'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/BaZiHelper.java', 'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java', 'astrostudyui/src/constants/ZWConst.js'];
files.push('astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java');
const sourceHashes = Object.fromEntries(files.map(file => [file, createHash('sha256').update(read(file)).digest('hex')]));
const artifact = process.env.HOROSA_REFERENCE_JAVA_ARTIFACT;
const runtimeArtifact = artifact ? { file: path.basename(artifact), sha256: createHash('sha256').update(readFileSync(artifact)).digest('hex') } : null;
const output = path.resolve(root, process.env.HOROSA_ZIWEI_LUCK_OUTPUT || 'rust/astrostudycn/test-data/backend-ziwei-luck-original.json');
mkdirSync(path.dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify({ source: 'Running installed reference Java /ziwei/luck; synthetic requests; decoded Result', runtimeArtifact, sourceHashes, cases }, null, 2) + '\n', { flag: 'wx' });
console.log(`Recorded ${cases.length} Java /ziwei/luck responses: ${output}`);
