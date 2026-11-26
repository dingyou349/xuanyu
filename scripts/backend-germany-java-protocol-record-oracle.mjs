// Record signed synthetic requests to an already-running reference Java
// Germany controller. The response is decoded, never used as production data.
// Java runtime/source build identity is not assumed.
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
const output = path.join(root, 'rust/horosa-contract/test-data/backend-germany-java-protocol-candidate.json.gz');
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'germany-protocol-rsa.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'germany-protocol-rsa.cjs'));
mod.filename = path.join(root, 'germany-protocol-rsa.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const sha = value => createHash('sha256').update(value).digest('hex');
// Preserve a Double literal even if JS would serialize it as an integer.
const double = literal => ({ $number: literal });
const serialize = value => {
  const body = JSON.stringify(value).replace(/\{"\$number":"(-?(?:0|[1-9][0-9]*)\.[0-9]+)"\}/g, '$1');
  if (body.includes('"$number"')) throw Error('Invalid raw number sentinel');
  JSON.parse(body);
  return body;
};
const base = { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24', hsys: 1, frames: false, declination: false };
const historic = { ...base, date: '0500/01/01' };
const specifications = [
  ['baseline', base],
  ['nested-zodiac', { ...base, options: { zodiacal: 1, siderealAyanamsa: 'lahiri' } }],
  ['top-sidereal', { ...base, zodiacal: 1, siderealAyanamsa: 'lahiri' }],
  ['zodiac-decimal-text', { ...base, zodiacal: '1.0', siderealAyanamsa: 'lahiri' }],
  ['zodiac-double', { ...base, zodiacal: double('1.0'), siderealAyanamsa: 'lahiri' }],
  ['strict-false-text', { ...base, strictFactors: 'false' }],
  ['historic-ad-integer', { ...historic, ad: 0 }],
  ['historic-ad-false', { ...historic, ad: false }],
  ['historic-ad-double', { ...historic, ad: double('0.0') }],
];
const cases = [];
for (const [id, request] of specifications) {
  const requestJson = serialize(request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = sha(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + requestJson);
  const response = await fetch(`${java}/germany/midpoint`, { method: 'POST', headers, body: requestJson, signal: AbortSignal.timeout(120000) });
  const wire = await response.text();
  const result = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(wire) : wire);
  if (!response.ok || result.ResultCode !== 0 || !result.Result || result.Result.err || !Array.isArray(result.Result.midpoints))
    throw Error(`${id}: Java source failed HTTP ${response.status}: ${JSON.stringify(result).slice(0, 400)}`);
  cases.push({ id, requestJson, expected: result.Result });
  console.log(`${id}: HTTP ${response.status}, ${result.Result.midpoints.length} midpoint rows`);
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
const json = JSON.stringify({ source: 'Running Java GermanyTechController, complete decoded results', reference: path.basename(reference), sourceHashes, runtimeArtifact, sourceBuildVerified: false, cases }) + '\n';
writeFileSync(output, gzipSync(Buffer.from(json), { level: 9 }), { flag: 'wx' });
console.log(`Recorded ${cases.length} Java Germany cases to ${output}`);
