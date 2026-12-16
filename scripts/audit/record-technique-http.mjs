// Capture only reviewed requests to the already-running, read-only reference.
// Optional evidence verifies packaged Python or Java files; no candidate is called.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync, realpathSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { compareCandidateIdentity } from '../reference-test-workflow/adapters/identity.mjs';
import { materializeReferencePlan, postJson, recordBatch, runtimeArtifactHashes, verifyJavaPackageEvidence, verifyReferenceCaptureMode } from './lib/technique-http.mjs';

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const args = process.argv.slice(2);
const optional = new Map();
for (let offset = 4; offset < args.length; offset += 2) {
  const [key, value] = args.slice(offset, offset + 2);
  if (key !== '--runtime-project' || !value || optional.has(key)) {
    throw Error('Invalid reference evidence option: ' + key);
  }
  optional.set(key, realpathSync(path.resolve(root, value)));
}
if (args.length < 4 || args[0] !== '--plan' || args[2] !== '--output') {
  throw Error('Usage: --plan PLAN.json --output NEW.json.gz [--runtime-project REFERENCE/project]');
}
const pythonProject = optional.get('--runtime-project');
const planPath = path.resolve(root, args[1]), output = path.resolve(root, args[3]);
const rel = path.relative(root, path.join(realpathSync(path.dirname(output)), path.basename(output)));
if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep)[0] === '.data' || !output.endsWith('.json.gz') || existsSync(output)) throw Error('Output must be a new workspace .json.gz file outside user data');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = name => sha(readFileSync(name));
const relativeFile = (base, name) => {
  const target = realpathSync(path.resolve(base, name)), relative = path.relative(base, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw Error('Evidence path escapes its source root');
  return target;
};
const planBytes = readFileSync(planPath);
const plan = materializeReferencePlan(JSON.parse(planBytes), name => {
  const target = relativeFile(root, name);
  if (path.relative(root, target).split(path.sep).includes('.data')) throw Error('Parent plan must be outside user data');
  return readFileSync(target);
});
if (plan.version !== 1 || !['java-direct', 'python-direct'].includes(plan.referenceKind) || !Array.isArray(plan.sourcePaths) || !plan.sourcePaths.length) throw Error('Invalid reference plan');
if (plan.referenceKind === 'java-direct' && !plan.javaRuntime) throw Error('Java recording requires the paired Python runtime binding');
const javaProof = plan.javaRuntime?.packageEvidence;
if (javaProof && (typeof javaProof.path !== 'string' || !/^[a-f0-9]{64}$/.test(javaProof.sha256))) {
  throw Error('Invalid Java package evidence in the recording plan');
}
const inventoryScript = path.join(root, 'scripts/audit/reference-backend-inventory.py');
const checkReference = () => JSON.parse(execFileSync('python', ['-B', inventoryScript,
  '--source-root', plan.referenceRoot, '--check-reference-revision', plan.referenceRevision], { encoding: 'utf8' }));
const reference = checkReference().sourceRoot;
const referenceSourceHashes = () => Object.fromEntries(plan.sourcePaths.map(name => {
  const actual = hashFile(relativeFile(reference, name));
  if (plan.sourceInputHashes && plan.sourceInputHashes[name] !== actual) throw Error('Reference input changed: ' + name);
  return [name, actual];
}));
const identityScript = path.join(root, 'scripts/reference-test-workflow/adapters/candidate-identity.ps1');
const pythonPackageScript = path.join(root, 'scripts/audit/reference-python-package.py');
const pythonBootstrapScript = path.join(root, 'scripts/audit/run-reference-python.py');
const runtimeProcess = (identity, origin, flags = [], exclusiveLoopback = false) => {
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
    identityScript, '-ProcessId', String(identity.pid), '-Port', String(identity.port), ...flags],
  { encoding: 'utf8', windowsHide: true, timeout: 30000 });
  const process = JSON.parse(raw.replace(/^\uFEFF/, ''));
  if (!compareCandidateIdentity({ expected: identity, observed: process, origin }).ok ||
      (exclusiveLoopback && process.listeners.some(item => item.address !== '127.0.0.1' || item.pid !== process.pid))) {
    throw Error('Reference runtime identity or listener changed');
  }
  process.listeners.sort((a, b) => a.address.localeCompare(b.address));
  return process;
};
const auditPythonPackage = python => {
  const executable = realpathSync(path.join(pythonProject, '../rt/python/python.exe'));
  if (path.relative(executable, realpathSync(python.executablePath)) ||
      path.relative(pythonProject, python.referencePythonProject) ||
      python.pythonBootstrapSha256 !== hashFile(pythonBootstrapScript)) {
    throw Error('Reference Python process does not use the selected installation');
  }
  const raw = execFileSync(executable, ['-E', '-s', '-B', '-X', 'utf8', pythonPackageScript,
    '--reference-root', reference, '--revision', plan.referenceRevision, '--runtime-project', pythonProject],
  { encoding: 'utf8', windowsHide: true, timeout: 45000, maxBuffer: 1024 * 1024 });
  const report = JSON.parse(raw);
  if (report.matching !== true || report.revision !== plan.referenceRevision ||
      path.relative(pythonProject, report.project) || report.python.sha256 !== python.sha256) {
    throw Error('Reference Python source correspondence could not be verified');
  }
  return report;
};
const pythonFlags = ['-ReadReferencePythonProfile', ...(pythonProject ? ['-ReferencePythonProject', pythonProject] : [])];
let decoderInputs = [];
const snapshot = async () => {
  const binding = plan.javaRuntime;
  const process = runtimeProcess(plan.runtimeIdentity, plan.origin,
    binding ? ['-ReferenceJavaClasses', binding.classes, '-ReferencePythonOrigin', binding.pythonOrigin]
      : pythonFlags, Boolean(binding) || Boolean(pythonProject));
  const pairedPython = binding ? runtimeProcess(binding.pythonIdentity, binding.pythonOrigin, pythonFlags, true) : null;
  verifyReferenceCaptureMode({ process, pairedPython }, plan.diagnostic);
  const artifacts = runtimeArtifactHashes(plan.runtimeArtifacts ?? [], plan.runtimeArtifactHashes, hashFile);
  let javaPackage;
  if (javaProof) {
    const bytes = readFileSync(relativeFile(root, javaProof.path));
    const libs = path.join(path.dirname(binding.classes), 'lib');
    const classpath = [binding.classes, ...readdirSync(libs).filter(name => name.toLowerCase().endsWith('.jar'))
      .sort().map(name => path.join(libs, name))];
    javaPackage = verifyJavaPackageEvidence({ bytes, proofSha256: javaProof.sha256,
      revision: plan.referenceRevision, classes: binding.classes, artifacts, classpath });
  }
  return { sources: referenceSourceHashes(),
    runtime: { process, ...(pairedPython ? { pairedPython } : {}),
      artifacts, ...(pythonProject && { pythonPackage: auditPythonPackage(pairedPython ?? process) }),
      ...(javaPackage && { javaPackage }) },
    inputs: { [path.relative(root, planPath).replaceAll('\\', '/')]: hashFile(planPath),
      referenceIdentityProbe: hashFile(identityScript), ...Object.fromEntries(decoderInputs.map(file => [file, hashFile(file)])),
      ...(pythonProject && { pythonPackageProbe: hashFile(pythonPackageScript) }),
      recorder: hashFile(fileURLToPath(import.meta.url)), referenceInventoryTool: hashFile(inventoryScript),
      transport: hashFile(path.join(root, 'scripts/audit/lib/technique-http.mjs')),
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
  const require = createRequire(path.join(ui, '../package.json'));
  const esbuild = require.resolve('esbuild');
  const { build } = require(esbuild);
  const sourcefile = 'technique-http-decoder.js';
  const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`,
    resolveDir: ui, sourcefile }, bundle: true, platform: 'node', format: 'cjs',
    write: false, metafile: true, logLevel: 'silent' });
  decoderInputs = [...new Set([esbuild, ...Object.keys(bundle.metafile.inputs)
    .map(file => path.resolve(file)).filter(file => file !== path.join(ui, sourcefile))])].sort();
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
  onCase: row => console.log(`${row.id}: HTTP ${row.httpStatus ?? '-'}${row.recordingError ? ' recording-error' : row.upstreamAssertionError ? ' upstream-assertion-failed' : ''}`) });
Object.assign(result.meta, { source: plan.referenceKind, origin: plan.origin, startedUtc, finishedUtc: new Date().toISOString(),
  ...(plan.diagnostic && { diagnostic: plan.diagnostic }),
  sourceBuildVerified: false, processArtifactIdentityVerified: false,
  note: 'Actual HTTP bytes and decoded JSON. Optional package proofs cover the reviewed Java modules or Python project files. Full build and external dependency provenance is unverified.',
  referenceRoot: reference, referenceRevision: plan.referenceRevision, referenceCheckoutHead: checkReference().checkoutHead,
  sourceHashes: result.meta.snapshotBefore.sources, runtimeIdentity: result.meta.snapshotBefore.runtime,
  ...(plan.suite === 'bazi-solar-offset' && { recordPlanText: planBytes.toString('utf8') }),
  planSha256: sha(planBytes), recorderSha256: hashFile(fileURLToPath(import.meta.url)), nodeVersion: process.version });
writeFileSync(output, gzipSync(Buffer.from(JSON.stringify(result) + '\n'), { level: 9, mtime: 0 }), { flag: 'wx' });
console.log(`Recorded ${result.meta.caseCount}/${result.meta.planned}, faults=${result.meta.faults}, ` +
  `upstream assertions passed=${result.meta.upstreamAssertions.passed}, failed=${result.meta.upstreamAssertions.failed}`);
if (!result.meta.complete || result.meta.upstreamAssertions.failed) process.exitCode = 1;
