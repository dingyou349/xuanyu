// Record synthetic requests against the already-running reference Java
// ModernChartController and its real Python backend. Signatures and response
// decryption use the reference UI's protocol; no credentials are written.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from '../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = path.resolve(process.env.HOROSA_REFERENCE_ROOT || path.join(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const ui = path.join(reference, 'astrostudyui/src');
const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const artifact = process.env.HOROSA_REFERENCE_JAVA_ARTIFACT;
if (!artifact) throw Error('Set HOROSA_REFERENCE_JAVA_ARTIFACT to the running astrostudy JAR');
const outputOption = process.argv.indexOf('--output');
if (process.argv.length > (outputOption < 0 ? 2 : 4) || (outputOption >= 0 && (outputOption !== 2 || !process.argv[3]))) {
  throw Error('Usage: node scripts/backend-modern-relative-java-record-oracle.mjs [--output path]');
}
const output = path.resolve(outputOption >= 0 ? process.argv[3] : path.join(root, 'rust/horosa-contract/test-data/backend-modern-relative-java-original.json.gz'));
const relativeOutput = path.relative(root, output);
if (!relativeOutput || relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) throw Error('Output must be inside this workspace');
if (existsSync(output)) throw Error(`Output already exists; choose a new output: ${output}`);

const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'modern-relative-java-oracle.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'modern-relative-java-oracle.cjs'));
mod.filename = path.join(root, 'modern-relative-java-oracle.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const a = { date: '1990/01/01', time: '12:15:31', zone: '+08:00', lat: '39n54', lon: '116e24', name: 'Person A' };
const b = { date: '2000/08/12', time: '06:30:47', zone: '-05:30', lat: '40n42', lon: '74w00', name: 'Person B' };
const pair = { inner: a, outer: b };
const requests = [
  ['comparison-default', pair],
  ['composite', { ...pair, relative: 1 }],
  ['synastry', { ...pair, relative: 2 }],
  ['time-space-string-mode', { ...pair, relative: '3' }],
  ['marks', { ...pair, relative: 4 }],
  ['fractional-string-mode', { ...pair, relative: '3.9' }],
  ['boolean-mode', { ...pair, relative: true }],
  ['invalid-string-mode', { ...pair, relative: 'invalid' }],
  ['inner-era-flag', { ...pair, inner: { ...a, date: '0044/03/15', ad: 0 }, relative: 0 }],
  ['outer-era-flag', { ...pair, outer: { ...b, date: '0044/03/15', ad: '0' }, relative: 2 }],
  ['signed-era-not-doubled', { ...pair, inner: { ...a, date: '-0044/03/15', ad: false }, relative: 3 }],
  ['numeric-string-chart-settings', { ...pair, relative: 4, hsys: '9.9', zodiacal: '1', siderealAyanamsa: 'lahiri' }],
  ['gps-single-chart', { ...pair, relative: 3, gpsLat: 35.25, gpsLon: -120.75 }],
  ['gps-does-not-create-comparison-params', { ...pair, relative: 0, gpsLat: 35.25, gpsLon: -120.75 }],
  ['null-ayanamsa-is-absent', { ...pair, relative: 3, siderealAyanamsa: null }],
  ['classical-scope-and-filter', { ...pair, relative: 3, termsVariant: 1, triplicity: 'Ptolemaic',
      dignityDebilities: 0, lotsDocReverse: 1, nodeExaltation: 1, orbSystem: 'wholeSign',
      luminaryOrbBonus: 20, southchart: true, unexpected: 'ignored' }],
  ['missing-inner', { outer: b }],
  ['missing-outer', { inner: a }],
  ['null-inner', { inner: null, outer: b }],
  ['array-inner', { inner: [], outer: b }],
  ['null-inner-time', { ...pair, inner: { ...a, time: null } }],
];
for (const side of ['inner', 'outer']) for (const field of ['date', 'time', 'zone', 'lat', 'lon']) {
  const person = { ...(side === 'inner' ? a : b) };
  delete person[field];
  requests.push([`missing-${side}-${field}`, { ...pair, [side]: person }]);
}

const results = [];
for (const [id, request] of requests) {
  const body = JSON.stringify(request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`${endpoint}/modern/relative`, { method: 'POST', headers, body, signal: AbortSignal.timeout(120000) });
  const raw = await response.text();
  const decoded = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw);
  if (response.ok && typeof decoded.ResultCode !== 'number') throw Error(`${id}: response is not a Java ResultCode envelope`);
  const ok = response.ok && decoded.ResultCode === 0;
  if (ok && (!decoded.Result || typeof decoded.Result !== 'object')) throw Error(`${id}: missing chart result`);
  results.push({ id, request, httpStatus: response.status, ok, ...(ok ? { expected: decoded.Result } : { error: { code: decoded.ResultCode ?? null, message: decoded.Result ?? null } }) });
  console.log(`${id}: ${ok ? 'source-success' : 'source-error'} (${response.status})`);
}

const sources = [
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/ModernChartController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
  'astropy/websrv/webmodernsrv.py',
];
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const sourceHashes = Object.fromEntries(sources.map(file => [file, hash(path.join(reference, file))]));
const json = JSON.stringify({ source: 'Installed Java /modern/relative and its configured Python backend; synthetic inputs, complete decoded Result', reference: path.basename(reference), sourceBuildVerified: false, runtimeArtifact: { file: path.basename(artifact), sha256: hash(artifact) }, sourceHashes, recorderSha256: hash(fileURLToPath(import.meta.url)), cases: results }) + '\n';
writeFileSync(output, gzipSync(Buffer.from(json), { level: 9 }), { flag: 'wx' });
console.log(`Recorded ${results.length} Java /modern/relative cases to ${output}`);
