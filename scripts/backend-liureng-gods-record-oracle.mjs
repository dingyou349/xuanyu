// Capture read-only synthetic requests to the installed Java /liureng/gods.
// Endpoint errors and full raw decoded responses are retained as source data;
// the production implementation never reads the recorded responses.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = process.env.HOROSA_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'liureng-gods-oracle.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'liureng-gods-oracle.cjs'));
mod.filename = path.join(root, 'liureng-gods-oracle.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const base = { date: '1990-05-18', time: '12:30:00', zone: '+08:00', lat: '30n00', lon: '120e00', timeAlg: 1 };
const cases = [];
function add(id, changes = {}, omitted = []) {
  const request = { ...base, ...changes };
  for (const key of omitted) delete request[key];
  cases.push({ id, request });
}
add('defaults');
add('only-yue', { yue: '子' });
add('only-diurnal', { isDiurnal: false });
add('null-yue', { yue: null, isDiurnal: true });
add('empty-yue', { yue: '', isDiurnal: true });
add('bad-yue-without-diurnal', { yue: 'invalid' });
for (const yue of Array.from('子丑寅卯辰巳午未申酉戌亥'))
  for (const isDiurnal of [false, true]) add(`yue-${yue}-${isDiurnal}`, { yue, isDiurnal });
for (let hour = 0; hour < 24; hour += 2)
  add(`hour-${hour}`, { time: `${String(hour).padStart(2, '0')}:30:00`, yue: '午', isDiurnal: true });
for (let day = 11; day <= 20; day++) for (const isDiurnal of [false, true])
  add(`day-${day}-${isDiurnal}`, { date: `1990-05-${day}`, yue: '午', isDiurnal });
for (const after23NewDay of [0, 1]) for (const lateZiHourUseNextDay of [0, 1])
  add(`late-zi-${after23NewDay}-${lateZiHourUseNextDay}`, { time: '23:30:00', yue: '卯', isDiurnal: true, after23NewDay, lateZiHourUseNextDay });
for (const gender of [0, 1]) add(`gender-${gender}`, { yue: '卯', isDiurnal: true, gender });
for (const [label, value] of [['null', null], ['zero', 0], ['string-false', 'false'], ['string-zero', '0'], ['unknown', 'unknown']])
  add(`diurnal-${label}`, { yue: '卯', isDiurnal: value });
for (const [label, value] of [['invalid', 'invalid'], ['spaces', ' 子'], ['number', 1]])
  add(`bad-yue-${label}`, { yue: value, isDiurnal: true });
for (const key of ['date', 'time', 'zone', 'lat', 'lon']) add(`missing-${key}`, { yue: '卯', isDiurnal: true }, [key]);

// Keep a separate recording for time-algorithm and date-boundary cases.  It
// must not replace the original 81-response capture used by the existing test.
if (process.env.HOROSA_LIURENG_ALGORITHMS === '1') {
  cases.length = 0;
  for (const timeAlg of [0, 1, 2, 3]) {
    add(`early-cross-day-${timeAlg}`, { date: '1990-05-18', time: '00:20:00', lon: '90e00', timeAlg, yue: '午', isDiurnal: false });
    add(`late-cross-day-${timeAlg}`, { date: '1990-05-18', time: '23:40:00', lon: '150e00', timeAlg, yue: '午', isDiurnal: true });
    add(`julian-leap-${timeAlg}`, { date: '1500-02-29', time: '12:30:00', zone: '+08:00', lon: '120e00', timeAlg, yue: '子', isDiurnal: true });
  }
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
for (const item of cases) {
  const body = JSON.stringify(item.request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = sha(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body);
  const response = await fetch(`${endpoint}/liureng/gods`, { method: 'POST', headers, body, signal: AbortSignal.timeout(90000) });
  const raw = await response.text();
  const responseJson = response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw;
  const decoded = JSON.parse(responseJson);
  if (typeof decoded.ResultCode !== 'number' || !Object.hasOwn(decoded, 'Result')) throw Error(`${item.id}: invalid response ${response.status}`);
  Object.assign(item, { http: response.status, code: decoded.ResultCode, responseJson });
  console.log(`${item.id}: HTTP ${response.status}, code ${decoded.ResultCode}`);
}
const sources = [
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/LiuRengController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/LiuReng.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/LiuRengHelper.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/liureng.json',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/constants/StemBranch.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
];
const sourceHashes = Object.fromEntries(sources.map(file => [file, sha(readFileSync(path.join(reference, file)))]));
const artifact = process.env.HOROSA_REFERENCE_JAVA_CN_ARTIFACT;
const runtimeArtifact = artifact ? { file: path.basename(artifact), sha256: sha(readFileSync(artifact)) } : null;
const output = process.env.HOROSA_LIURENG_OUTPUT
  ? path.resolve(root, process.env.HOROSA_LIURENG_OUTPUT)
  : path.join(root, 'rust/horosa-contract/test-data/backend-liureng-gods-original.json.gz');
writeFileSync(output, gzipSync(Buffer.from(JSON.stringify({ source: 'Running reference Java /liureng/gods, decoded synthetic requests and full raw responses', reference: path.basename(reference), runtimeArtifact, sourceHashes, cases }) + '\n'), { level: 9 }), { flag: 'wx' });
console.log(`Recorded ${cases.length} cases to ${output}`);
