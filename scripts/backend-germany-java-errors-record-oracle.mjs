// Record complete decoded error wires from the running reference controller.
// The source-build identity of the running jar is intentionally not assumed.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = process.env.HOROSA_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const java = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const output = path.join(root, 'rust/horosa-contract/test-data/backend-germany-java-errors-candidate.json.gz');
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'germany-errors-rsa.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'germany-errors-rsa.cjs'));
mod.filename = path.join(root, 'germany-errors-rsa.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const sha = value => createHash('sha256').update(value).digest('hex');
const base = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24', hsys: 1, frames: false, declination: false };
const without = (...keys) => Object.fromEntries(Object.entries(base).filter(([key]) => !keys.includes(key)));
const specifications = [
  ['baseline-health', base, true],
  ['missing-all', {}, false],
  ...['date', 'time', 'zone', 'lat', 'lon'].map(key => [`missing-${key}`, without(key), false]),
  ['null-date', { ...base, date: null }, false],
  ['blank-date', { ...base, date: '' }, false],
  ['blank-lat', { ...base, lat: '  ' }, false],
  ['invalid-date-format', { ...base, date: '1990/01' }, false],
  // ConvertUtility's integer default is a meaningful difference from Python's
  // int('bad') error; include a successful control, without inferring it.
  ['invalid-ad-fallback', { ...base, ad: 'bad' }, true],
];
const cases = [];
for (const [id, request, expectSuccess] of specifications) {
  const requestJson = JSON.stringify(request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = sha(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + requestJson);
  const response = await fetch(`${java}/germany/midpoint`, { method: 'POST', headers, body: requestJson, signal: AbortSignal.timeout(120000) });
  const wire = await response.text();
  const result = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(wire) : wire);
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw Error(`${id}: no decoded response object`);
  const success = response.ok && result.ResultCode === 0 && Array.isArray(result.Result?.midpoints);
  if (success !== expectSuccess) throw Error(`${id}: expected ${expectSuccess ? 'success' : 'error'}, HTTP ${response.status}, ${JSON.stringify(result).slice(0, 500)}`);
  cases.push({ id, requestJson, httpStatus: response.status, expected: result });
  console.log(`${id}: HTTP ${response.status}, ${success ? 'success' : JSON.stringify(result).slice(0, 500)}`);
}
const sources = [
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/GermanyTechController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
  'astropy/websrv/webgermanysrv.py', 'astropy/astrostudy/perchart.py',
];
const sourceHashes = Object.fromEntries(sources.map(file => [file, sha(readFileSync(path.join(reference, file)))]));
const artifact = process.env.HOROSA_REFERENCE_JAVA_ARTIFACT;
const runtimeArtifact = artifact ? { file: path.basename(artifact), sha256: sha(readFileSync(artifact)) } : null;
const previous = path.join(root, 'rust/horosa-contract/test-data/backend-germany-java-protocol-candidate.json.gz');
const json = JSON.stringify({ source: 'Running Java GermanyTechController, complete decoded wires', reference: path.basename(reference), sourceHashes, previousFixtureSha256: sha(readFileSync(previous)), runtimeArtifact, sourceBuildVerified: false, cases }) + '\n';
writeFileSync(output, gzipSync(Buffer.from(json), { level: 9 }), { flag: 'wx' });
console.log(`Recorded ${cases.length} Java wire cases to ${output}`);
