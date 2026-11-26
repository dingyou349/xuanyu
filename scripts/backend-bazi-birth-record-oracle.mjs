// Record synthetic requests to the already-running reference Java /bazi/birth.
// Credentials are loaded only into memory from its UI; no secrets enter output.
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
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'bazi-birth-oracle.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'bazi-birth-oracle.cjs'));
mod.filename = path.join(root, 'bazi-birth-oracle.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const base = { date: '1990-05-18', time: '16:30:25', zone: '+08:00', lat: '39n54', lon: '116e24' };
const cases = [];
function add(id, changes = {}, omitted = []) {
  const request = { ...base, ...changes };
  for (const key of omitted) delete request[key];
  cases.push({ id, request });
}
add('defaults');
add('female', { gender: 0 });
add('gender-boolean-false', { gender: false });
add('gender-string-false', { gender: 'false' });
add('gender-boolean-true', { gender: true });
add('direct-clock', { timeAlg: 1 });
add('spring-mao-equivalent-direct', { timeAlg: 2 });
add('mean-solar', { timeAlg: 3 });
add('unknown-time-algorithm-defaults-real-solar', { timeAlg: 9 });
add('invalid-time-algorithm-defaults-real-solar', { timeAlg: 'bad' });
add('longitude-west-negative-zone', { date: '2024-12-31', time: '23:59:59', zone: '-03:30', lat: '47n34', lon: '52w42', gender: 0, timeAlg: 0 });
add('longitude-east-true-solar-cross-day', { date: '2023-03-22', time: '00:10:00', lat: '43n48', lon: '87e36', timeAlg: 0 });
for (const after of [0, 1]) for (const late of [0, 1])
  add(`late-zi-${after}-${late}`, { date: '1988-05-20', time: '23:30:00', lat: '31n12', lon: '121e30', timeAlg: 1, after23NewDay: after, lateZiHourUseNextDay: late });
add('spring-transition-before', { date: '2024-02-04', time: '15:00:00', timeAlg: 1 });
add('spring-transition-after', { date: '2024-02-04', time: '18:00:00', timeAlg: 1 });
add('historical-bce-signed', { date: '-300-07-05', time: '10:00:00', timeAlg: 1, gender: 0 });
add('historical-bce-ad', { date: '300-07-05', time: '10:00:00', ad: -1, timeAlg: 1, gender: 0 });
add('julian-leap-day', { date: '1500-02-29', time: '10:00:00', timeAlg: 1 });
add('gregorian-leap-day', { date: '2000-02-29', time: '00:00:01', timeAlg: 1 });
add('solar-terms-latitude-adjustment', { lat: '50n00', adjustJieqi: 1, timeAlg: 1 });
add('solar-terms-latitude-adjustment-valid', { lat: '36n00', adjustJieqi: 1, timeAlg: 1 });
add('southern-month-standard', { lat: '33s52', lon: '151e12', zone: '+10:00', timeAlg: 1 });
add('southern-month-opposite', { lat: '33s52', lon: '151e12', zone: '+10:00', timeAlg: 1, southMonth: 'chong' });
add('north-month-opposite-ignored', { southMonth: 'chong', timeAlg: 1 });
add('xingming-palace', { minggongMethod: 'xingming', timeAlg: 1 });
add('god-key-year', { godKeyPos: '年', timeAlg: 1 });
add('god-key-day', { godKeyPos: '日', timeAlg: 1 });
add('phase-one', { phaseType: 1, timeAlg: 1 });
add('phase-two', { phaseType: 2, timeAlg: 1 });
add('solar-longitude-option', { byLon: true, timeAlg: 1 });
for (const key of ['date', 'time', 'zone', 'lat', 'lon']) add(`missing-${key}`, {}, [key]);

const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const errors = new Set(['late-zi-1-0', 'solar-terms-latitude-adjustment', ...['date', 'time', 'zone', 'lat', 'lon'].map(key => `missing-${key}`)]);
for (const item of cases) {
  const body = JSON.stringify(item.request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`${endpoint}/bazi/birth`, { method: 'POST', headers, body, signal: AbortSignal.timeout(90000) });
  const raw = await response.text();
  const decoded = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw);
  if (errors.has(item.id)) {
    if (decoded.ResultCode === 0) throw Error(`${item.id}: reference unexpectedly succeeded`);
    item.error = { code: decoded.ResultCode, message: decoded.Result };
  } else {
    if (!response.ok || decoded.ResultCode !== 0 || !decoded.Result?.bazi) throw Error(`${item.id}: reference failed ${response.status} ${JSON.stringify(decoded)}`);
    item.expected = decoded.Result;
  }
}
const sources = [
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/BaZiBirthController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/constants/TimeZiAlg.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/BaZiHelper.java',
];
const sourceHashes = Object.fromEntries(sources.map(file => [file, createHash('sha256').update(readFileSync(path.join(reference, file))).digest('hex')]));
const artifact = process.env.HOROSA_REFERENCE_JAVA_ARTIFACT;
const runtimeArtifact = artifact ? { file: path.basename(artifact), sha256: createHash('sha256').update(readFileSync(artifact)).digest('hex') } : null;
const output = path.join(root, 'rust/astrostudycn/test-data/backend-bazi-birth-original.json.gz');
const json = JSON.stringify({ source: 'Installed Java /bazi/birth, decoded synthetic requests and complete responses', reference: path.basename(reference), runtimeArtifact, sourceHashes, cases }) + '\n';
writeFileSync(output, gzipSync(Buffer.from(json), { level: 9 }));
console.log(`Recorded ${cases.length} Java /bazi/birth cases to ${output}`);
