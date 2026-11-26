// Observe one existing synthetic fixture input through the already-running
// reference Java service. Authentication material stays in memory.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const reference = process.argv[2];
const artifact = process.argv[3];
const full = process.argv[4] === '--all';
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({
  stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`,
    resolveDir: ui, sourcefile: 'native-base-java-probe.js' },
  bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent'
});
const mod = new Module(path.join(root, 'native-base-java-probe.cjs'));
mod.filename = path.join(root, 'native-base-java-probe.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const fixture = JSON.parse(readFileSync(path.join(root, 'web/src-tauri/test-data/bazi-calendar-oracle.json'), 'utf8'));
const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const rows = full ? fixture.cases : fixture.cases.filter(item => item.id === 'julian-before-lichun');
if (!rows.length) throw Error('Missing historical input');
const route = full ? '/bazi/direct' : '/bazi/birth';
const observed = [];
for (const [index, caseData] of rows.entries()) {
  console.error(`Java ${route}: ${index + 1}/${rows.length} ${caseData.id}`);
  const request = caseData.params;
  const body = JSON.stringify(request);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '',
    ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  try {
    const response = await fetch(`${endpoint}${route}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(90000) });
    const raw = await response.text();
    const decoded = JSON.parse(response.headers.get('Encrypted') === '1' ? mod.exports.decryptRSA(raw) : raw);
    observed.push({ id: caseData.id, request, httpStatus: response.status,
      resultCode: decoded.ResultCode, result: decoded.Result });
  } catch (error) {
    observed.push({ id: caseData.id, request, transportError: String(error) });
  }
}
const sources = [
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZiDirect.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/PaiBaZiController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/model/RealSunTimeOffset.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/JdnHelper.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/DateTimeUtility.java'
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const meta = { route,
  runtimeArtifact: { file: artifact, sha256: sha256(readFileSync(artifact)), sourceBuildVerified: false },
  sourceHashes: Object.fromEntries(sources.map(file => [file, sha256(readFileSync(path.join(reference, file)))])) };
if (!full) {
  const caseData = observed[0];
  if (caseData.transportError || caseData.httpStatus !== 200 || caseData.resultCode !== 0 || !caseData.result?.bazi)
    throw Error(`Reference ${route} failed: ${JSON.stringify(caseData)}`);
  console.log(JSON.stringify({ ...meta, id: caseData.id, request: caseData.request, expected: caseData.result }));
} else {
  console.log(JSON.stringify({ ...meta, cases: observed }));
}
