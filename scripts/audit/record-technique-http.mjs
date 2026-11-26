// Capture only reviewed requests to the already-running, read-only reference.
// Runtime/source association is explicitly unverified; no candidate is called.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { compareCandidateIdentity } from '../reference-test-workflow/adapters/identity.mjs';
import { postJson, recordBatch } from './lib/technique-http.mjs';

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const args = process.argv.slice(2);
if (args.length !== 4 || args[0] !== '--plan' || args[2] !== '--output') throw Error('Usage: --plan PLAN.json --output NEW.json.gz');
const planPath = path.resolve(root, args[1]), output = path.resolve(root, args[3]);
const rel = path.relative(root, path.join(realpathSync(path.dirname(output)), path.basename(output)));
if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep)[0] === '.data' || !output.endsWith('.json.gz') || existsSync(output)) throw Error('Output must be a new workspace .json.gz file outside user data');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = name => sha(readFileSync(name));
const planBytes = readFileSync(planPath), plan = JSON.parse(planBytes);
if (plan.version !== 1 || !['java-direct', 'python-direct'].includes(plan.referenceKind) || !Array.isArray(plan.sourcePaths) || !plan.sourcePaths.length) throw Error('Invalid reference plan');
const reference = realpathSync(plan.referenceRoot);
const relativeFile = (base, name) => {
  const target = realpathSync(path.resolve(base, name)), relative = path.relative(base, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw Error('Evidence path escapes its source root');
  return target;
};
const snapshot = async () => {
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
    path.join(root, 'scripts/reference-test-workflow/adapters/candidate-identity.ps1'), '-ProcessId', String(plan.runtimeIdentity.pid), '-Port', String(plan.runtimeIdentity.port)],
  { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  const process = JSON.parse(raw.replace(/^\uFEFF/, ''));
  if (!compareCandidateIdentity({ expected: plan.runtimeIdentity, observed: process, origin: plan.origin }).ok) throw Error('Reference runtime identity changed');
  process.listeners.sort((a, b) => a.address.localeCompare(b.address));
  return { sources: Object.fromEntries(plan.sourcePaths.map(name => [name, hashFile(relativeFile(reference, name))])),
    runtime: { process, artifacts: Object.fromEntries((plan.runtimeArtifacts ?? []).map(name => [name, hashFile(name)])) },
    inputs: { [path.relative(root, planPath).replaceAll('\\', '/')]: hashFile(planPath),
      recorder: hashFile(fileURLToPath(import.meta.url)), transport: hashFile(path.join(root, 'scripts/audit/lib/technique-http.mjs')),
      ...Object.fromEntries(Object.entries(plan.inputHashes ?? {}).map(([name, expected]) => {
        const actual = hashFile(relativeFile(root, name)); if (actual !== expected) throw Error('Reviewed input changed: ' + name);
        return [name, actual];
      })) } };
};
let decode = text => text, protocolHeaders = () => ({});
if (plan.referenceKind === 'java-direct') {
  const ui = path.join(reference, 'astrostudyui/src'), constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
  const setting = name => {
    const value = new RegExp(`export const ${name} = ['"]([^'"]+)`).exec(constants)?.[1];
    if (!value) throw Error('Reference protocol constant missing'); return value;
  };
  const { build } = await import('../../web/node_modules/esbuild/lib/main.js');
  const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`,
    resolveDir: ui, sourcefile: 'technique-http-decoder.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
  const mod = new Module(path.join(root, 'technique-http-decoder.cjs'));
  mod.filename = path.join(root, 'technique-http-decoder.cjs'); mod.paths = Module._nodeModulePaths(root);
  mod._compile(bundle.outputFiles[0].text, mod.filename);
  const base = { ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  const key = setting('SignatureKey');
  protocolHeaders = body => ({ ...base, Token: '', Signature: sha(Buffer.from(key + base.ClientChannel + base.ClientApp + base.ClientVer + body)) });
  decode = (text, headers) => headers.encrypted === '1' ? mod.exports.decryptRSA(text) : text;
}
const startedUtc = new Date().toISOString();
const result = await recordBatch({ cases: plan.cases, snapshot,
  capture: item => postJson({ origin: plan.origin, endpoint: item.endpoint, requestText: item.requestText,
    headers: protocolHeaders(item.requestText), decode }),
  onCase: row => console.log(`${row.id}: HTTP ${row.httpStatus ?? '-'}${row.recordingError ? ' recording-error' : ''}`) });
Object.assign(result.meta, { source: plan.referenceKind, origin: plan.origin, startedUtc, finishedUtc: new Date().toISOString(),
  sourceBuildVerified: false, processArtifactIdentityVerified: false,
  note: 'Actual HTTP bytes and decoded JSON; executable/process and source files independently identified. Loaded source/build/dependency association is unverified.',
  referenceRoot: reference, sourceHashes: result.meta.snapshotBefore.sources, runtimeIdentity: result.meta.snapshotBefore.runtime,
  planSha256: sha(planBytes), recorderSha256: hashFile(fileURLToPath(import.meta.url)), nodeVersion: process.version });
writeFileSync(output, gzipSync(Buffer.from(JSON.stringify(result) + '\n'), { level: 9, mtime: 0 }), { flag: 'wx' });
console.log(`Recorded ${result.meta.caseCount}/${result.meta.planned}, faults=${result.meta.faults}`);
if (!result.meta.complete) process.exitCode = 1;
