// Record a finite set of observations from the already-running reference Java
// HTTP service. This is not the old Spring PC BFF, and source identity alone
// does not prove which binary the process loaded. No credentials are written.
// See .scratch/backend-technique-completion/reference-final-recorder-handoff.md.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, fsyncSync, openSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync } from 'node:zlib';

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const reference = realpathSync(path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const testData = realpathSync(path.join(root, 'rust/horosa-contract/test-data'));
const artifactDir = realpathSync('C:/Users/mi/AppData/Local/HorosaDesktop/embedded-runtime/89b68dde9e3daaf4a90e12d1de049a94311cf225/rt/bundle/astrostudyboot-exploded/BOOT-INF/lib');
const java = 'http://127.0.0.1:9999';
const expectedHead = '1f86099610876ae7a4ba6d8c36840a483d57c916';
const expectedJar = 'bd9ae8650543a2d683e0e9f0af9922d41b7612688d74c71f9b76211c9573e6d8';
const expectedInputs = {
  'rust/server-rs/tests/endpoints/pc-operations.json.gz': '2bc380ef3334eebc32db9a3f0cd2b7f25f5a1090c376e79699164253ecfde110',
  '.scratch/backend-technique-completion/contract-base-source-full.json.gz': '9b297d5d98235423bb1fec30307856c8ae42c2bdcf7cda58153b12c7b9489e6a',
  'rust/server-rs/tests/goldens/astrology.json.gz': '2250cff96fa79b0af1d8ffa9e98c44462a7244b23fdbbe265c4e0b16375a0faa',
  '.scratch/backend-technique-completion/jdn-reference-final-call-plan.md': '1ff1f93bbafa4f853b2ba2b321d26d3e3a322a4390225e9ac38c49045dab139b',
};
const historicalExpectedInputs = {
  'rust/astrostudycn/test-data/release-v312-bce-astrology.json': '402a46a3ec60acf5bdda5c21a5b502e879f7d7b49e86a28c326ddfe6f964a1bd',
  'rust/horosa-contract/test-data/release-v312-historical-shared.json': '52b8d2cb5fa3a3b0605470b40868a8a130e7bb6fd0eaa3ef5cc1236a6c99549e',
  'rust/horosa-contract/test-data/release-historical-astrology-current-source.json.gz': '5a51c8b970dee968fccca99850c9ca6dbfa5ce0eb8e0793a8e7ea760dccc9864',
};
const pcIds = [
  'actual-factory-default/egypt-calendar/absent',
  'actual-factory-default/analysis-lab/False',
  'actual-factory-default/analysis-lab/True',
  'actual-factory-nondefault-custom-signed/egypt-calendar/absent',
  'actual-factory-nondefault-custom-signed/analysis-lab/False',
  'actual-factory-nondefault-custom-signed/analysis-lab/True',
  'actual-factory-all-39-backend-registry-choices/egypt-calendar/absent',
  'actual-factory-all-39-backend-registry-choices/analysis-lab/False',
  'actual-factory-all-39-backend-registry-choices/analysis-lab/True',
];
const astrologyIds = ['b01-h8', 'b01-sid', 'b08-h2-sid'];
const sourceFiles = [
  'astrostudyui/src/utils/constants.js',
  'astrostudyui/src/utils/rsahelper.js',
  'astrostudyui/src/utils/perfFlags.js',
  'astrostudyui/src/services/astro.js',
  'astrostudyui/src/models/astro.js',
  'astrostudyui/src/utils/aiAnalysisContext/techniqueContext.js',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/JdnController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/JdnHelper.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/DateTimeUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/utility/ConvertUtility.java',
  'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
  'astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/PdWire.java',
  'astrostudysrv/basecomm/src/main/java/spacex/basecomm/constants/RuntimeWire.java',
  'astropy/websrv/webjdn.py',
  'astropy/websrv/webastroextrasrv.py',
  'astropy/websrv/webchartsrv.py',
];
const jars = ['astrostudy-1.0.0.jar', 'astrostudycn-1.0.0.jar', 'basecomm-1.1.1.jar', 'boundless-1.2.1.2.jar'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fileHash = file => hash(readFileSync(file));
const input = {};

function requireThat(condition, reason) {
  if (!condition) throw Error(reason);
}
function within(base, target) {
  const relative = path.relative(base, target);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}
function git(...args) {
  return execFileSync('git', ['-C', reference, ...args], { encoding: 'utf8', windowsHide: true }).trimEnd();
}
function takeSnapshot() {
  const head = git('rev-parse', 'HEAD');
  requireThat(head === expectedHead, 'Reference HEAD changed; re-review before recording');
  const sourceHashes = Object.fromEntries(sourceFiles.map(file => [file, fileHash(path.join(reference, file))]));
  const artifactHashes = Object.fromEntries(jars.map(file => [file, fileHash(path.join(artifactDir, file))]));
  requireThat(artifactHashes['astrostudy-1.0.0.jar'] === expectedJar, 'Candidate astrostudy JAR hash changed');
  const workspaceEvidenceFiles = [...Object.keys(activeExpectedInputs), 'backend/src/main/java/com/horosa/mobile/ModuleArguments.java', 'pc-contract/operations.v1.json', 'scripts/audit/record-reference-final-backend.mjs'];
  const workspaceEvidenceHashes = Object.fromEntries(workspaceEvidenceFiles.map(file => [file, fileHash(path.join(root, file))]));
  for (const [file, expected] of Object.entries(activeExpectedInputs)) requireThat(workspaceEvidenceHashes[file] === expected, `Input changed during recording: ${file}`);
  return { head, trackedChangesUnderReference: git('status', '--porcelain', '--untracked-files=no', '--', '.'), sourceHashes, artifactHashes, workspaceEvidenceHashes };
}
function readInputs() {
  for (const [file, expected] of Object.entries(activeExpectedInputs)) {
    const bytes = readFileSync(path.join(root, file));
    requireThat(hash(bytes) === expected, `Input hash changed: ${file}`);
    input[file] = file.endsWith('.gz') ? JSON.parse(gunzipSync(bytes).toString('utf8')) : file.endsWith('.json') ? JSON.parse(bytes.toString('utf8')) : null;
  }
}
function one(cases, id, predicate = () => true) {
  const selected = cases.filter(item => item.id === id && predicate(item));
  requireThat(selected.length === 1, `Expected exactly one case ${id}; found ${selected.length}`);
  return selected[0];
}
function direction(value, lat) {
  requireThat(typeof value === 'number' && Number.isFinite(value), 'Expected finite old coordinate');
  const minutes = Math.floor(Math.abs(value) * 60 + 0.5);
  return `${Math.floor(minutes / 60)}${lat ? (value < 0 ? 's' : 'n') : (value < 0 ? 'w' : 'e')}${String(minutes % 60).padStart(2, '0')}`;
}
function reconstructedAstrology(oldRequest) {
  requireThat(oldRequest.kind === 'astrology' && oldRequest.params && typeof oldRequest.params === 'object', 'Unexpected old astrology input');
  const p = oldRequest.params;
  requireThat(typeof p.date === 'string' && typeof p.time === 'string' && typeof p.zone === 'string', 'Unexpected old date/time/zone');
  requireThat(p.gender === 'male' || p.gender === 'female', 'Unexpected old gender');
  requireThat(!p.options || Object.keys(p.options).length === 0, 'Unexpected old astrology options');
  return { date: p.date, time: p.time, zone: p.zone, lat: direction(p.latitude, true), lon: direction(p.longitude, false),
    gender: p.gender === 'male', hsys: p.hsys ?? 0, zodiacal: p.zodiacal ?? 0, ad: 1 };
}
function request(suite, id, endpoint, body, original = null) {
  return { suite, id, original, request: { method: 'POST', endpoint, body, bodyText: JSON.stringify(body) } };
}
function historicalAstrologyPlan() {
  const bceName = 'rust/astrostudycn/test-data/release-v312-bce-astrology.json';
  const sharedName = 'rust/horosa-contract/test-data/release-v312-historical-shared.json';
  const sourceName = 'rust/horosa-contract/test-data/release-historical-astrology-current-source.json.gz';
  const bce = input[bceName], shared = input[sharedName], source = input[sourceName];
  const originalCommit = 'e31e684315804409818fcc9a89f7e7d714b03b19';
  requireThat(bce.sourceRelease === 'v3.12.0' && shared.sourceRelease === 'v3.12.0' && bce.sourceCommit === originalCommit && shared.sourceCommit === originalCommit, 'Unexpected historical fixture source identity');
  requireThat(bce.cases.length === 12 && shared.cases.length === 14 && source.cases.length === 14, 'Unexpected historical fixture counts');
  requireThat(source.referenceHead === expectedHead && path.resolve(source.referenceRoot).toLowerCase() === reference.toLowerCase(), 'Unexpected historical source recording identity');
  requireThat(source.oldFixtureHashes[bceName] === historicalExpectedInputs[bceName] && source.oldFixtureHashes[sharedName] === historicalExpectedInputs[sharedName], 'Historical source fixture hashes differ');
  requireThat(typeof bce.cacheRevision === 'string' && bce.cacheRevision.length > 0, 'Original BCE cache revision missing');
  const sharedAstrology = shared.cases.map((item, fixtureIndex) => ({ item, fixtureIndex })).filter(({ item }) => item.request?.kind === 'astrology');
  requireThat(sharedAstrology.length === 2, 'Unexpected historical shared astrology case count');
  const direct = bce.cases.map((prior, fixtureIndex) => {
    const current = one(source.cases, prior.id, item => item.fixture === bceName);
    requireThat(typeof prior.id === 'string' && prior.params && typeof prior.params === 'object' && !Object.hasOwn(prior.params, '_su28Rev'), 'Unexpected historical BCE input: ' + prior.id);
    requireThat(current.fixtureIndex === fixtureIndex && current.ok === true && current.cacheRevisionCaptured === true, 'Unexpected historical BCE identity: ' + prior.id);
    requireThat(isDeepStrictEqual(current.originalParams, prior.params), 'Historical BCE original params differ: ' + prior.id);
    // The original generator appended this exact saved revision. Do not invent
    // a fresh cache-buster or project the body through a Python mapper.
    const body = { ...prior.params, _su28Rev: bce.cacheRevision };
    requireThat(isDeepStrictEqual(current.recordedJavaInput, body), 'Historical BCE Java input differs: ' + prior.id);
    return request('historical-astrology-old-input-to-java', prior.id, '/chart', body,
      { fixture: bceName, fixtureIndex, originalParams: prior.params, cacheRevisionCaptured: true, originalCacheRevision: bce.cacheRevision });
  });
  const derived = sharedAstrology.map(({ item: prior, fixtureIndex }) => {
    const current = one(source.cases, prior.id, item => item.fixture === sharedName);
    requireThat(typeof prior.id === 'string' && prior.endpoint === '/chart' && prior.sourceRequest && typeof prior.sourceRequest === 'object' && !Object.hasOwn(prior.sourceRequest, '_su28Rev'), 'Unexpected historical shared input: ' + prior.id);
    requireThat(current.fixtureIndex === fixtureIndex && current.ok === true && current.cacheRevisionCaptured === false, 'Unexpected historical shared identity: ' + prior.id);
    requireThat(isDeepStrictEqual(current.originalBffRequest, prior.request) && isDeepStrictEqual(current.recordedJavaInput, prior.sourceRequest), 'Historical shared Java input differs: ' + prior.id);
    // The shared generator's transient cache revision was not saved. Sending
    // the saved sourceRequest is observable, but cannot reproduce those bytes.
    return request('historical-astrology-old-input-to-java', prior.id, '/chart', prior.sourceRequest,
      { fixture: sharedName, fixtureIndex, originalBffRequest: prior.request, savedSourceRequest: prior.sourceRequest, cacheRevisionCaptured: false,
        originalCacheRevisionUnavailable: true });
  });
  const cases = [...direct, ...derived];
  requireThat(new Set(cases.map(item => item.id)).size === 14, 'Duplicate historical astrology identity');
  return cases;
}
function plan(suite) {
  if (suite === 'historical-astrology-all') return historicalAstrologyPlan();
  const jdn = [
    request('jdn', 'D1', '/jdn/date', { jdn: 2451545, zone: '+00:00' }),
    request('jdn', 'D2', '/jdn/date', { jdn: '2451545', zone: '+00:00' }),
    request('jdn', 'D3', '/jdn/date', { JDN: 2451545, ZONE: '+00:00' }),
    request('jdn', 'D4', '/jdn/date', { JDN: '2451545', ZONE: '+00:00' }),
    request('jdn', 'D5', '/jdn/date', { jdn: '2299160', zone: '+00:00' }),
    request('jdn', 'D6', '/jdn/date?JDN=2451545&ZONE=%2B00%3A00', {}),
    request('jdn', 'N1', '/jdn/num', { date: '2000-01-01', time: '12:00:00', zone: '+00:00' }),
    request('jdn', 'N2', '/jdn/num', { date: '2000-01-01', zone: '+00:00' }),
    request('jdn', 'N3', '/jdn/num', { date: '2000-01-01 12:00:00', time: '06:00:00', zone: '+00:00' }),
    request('jdn', 'N4', '/jdn/num', { date: '2000/01/01', time: '12:00:00', zone: '+00:00' }),
    request('jdn', 'N5', '/jdn/num', { date: '2000-01-01', time: '12:00:00', zone: '8' }),
    request('jdn', 'N6', '/jdn/num', { date: '2000-01-01', time: '12:00:00', zone: '+08:00:30' }),
    request('jdn', 'N7', '/jdn/num', { date: '-12998-12-29', time: '18:49:00', zone: '+08:00' }),
  ];
  const pcFixture = input['rust/server-rs/tests/endpoints/pc-operations.json.gz'];
  const pcCases = pcFixture.cases.filter(item => item.request?.body?.operation === 'astro.analysis');
  requireThat(pcCases.length === pcIds.length, 'Unexpected number of old PC analysis cases');
  const pc = pcIds.map(id => {
    const old = one(pcCases, id);
    requireThat(old.status === 200 && old.request.method === 'POST' && old.request.path === '/api/v1/pc/operations' && old.request.body.version === 1 && old.request.body.params && typeof old.request.body.params === 'object', `Unexpected old PC identity: ${id}`);
    return request('pc-analysis-original-params-to-java', id, '/astroextra/analysis', old.request.body.params, old.request);
  });
  const source = input['.scratch/backend-technique-completion/contract-base-source-full.json.gz'];
  const old = input['rust/server-rs/tests/goldens/astrology.json.gz'];
  requireThat(source.cases.length === 270 && source.git.head === expectedHead && path.resolve(source.referenceRoot).toLowerCase() === reference.toLowerCase(), 'Unexpected source-full identity');
  requireThat(source.oldFixtureHashes['rust/server-rs/tests/goldens/astrology.json.gz'] === expectedInputs['rust/server-rs/tests/goldens/astrology.json.gz'], 'Source-full old astrology hash differs');
  requireThat(source.bffMapperSha256 === fileHash(path.join(root, 'backend/src/main/java/com/horosa/mobile/ModuleArguments.java')), 'BFF mapper changed since source-full recording');
  requireThat(old.kind === 'astrology' && old.cases.length === 25, 'Unexpected old astrology fixture');
  const selectedAstrologyIds = suite === 'astrology-all' ? old.cases.map(item => item.id) : astrologyIds;
  if (suite === 'astrology-all') {
    const sourceAstrology = source.cases.filter(item => item.group === 'astrology');
    requireThat(new Set(selectedAstrologyIds).size === 25 && sourceAstrology.length === 25 && new Set(sourceAstrology.map(item => item.id)).size === 25, 'Unexpected complete astrology case identities');
  }
  const astrology = selectedAstrologyIds.map(id => {
    const prior = one(old.cases, id);
    const current = one(source.cases, id, item => item.group === 'astrology');
    requireThat(prior.status === 200 && current.ok === true && current.clockOverride === null, `Unexpected astrology identity: ${id}`);
    requireThat(isDeepStrictEqual(prior.request, current.oldRequest), `Old astrology request differs: ${id}`);
    requireThat(isDeepStrictEqual(reconstructedAstrology(prior.request), current.javaRequestReconstructed), `Reconstructed Java request differs: ${id}`);
    return request('astrology-old-input-to-java', id, '/chart', current.javaRequestReconstructed, prior.request);
  });
  return suite === 'astrology-all' ? astrology : [...jdn, ...pc, ...astrology];
}
function allowedOutput(candidate) {
  requireThat(candidate.endsWith('.jsonl'), 'Output must end in .jsonl');
  const absolute = path.resolve(candidate);
  requireThat(within(testData, absolute) && absolute !== testData, 'Output must be a new file in rust/horosa-contract/test-data');
  const actualParent = realpathSync(path.dirname(absolute));
  requireThat(within(root, testData) && within(testData, actualParent) && !within(path.join(root, '.data'), actualParent), 'Output parent resolves outside permitted test-data');
  return path.join(actualParent, path.basename(absolute));
}

const argv = process.argv.slice(2);
const usage = 'Usage: node scripts/audit/record-reference-final-backend.mjs [--suite astrology-all|historical-astrology-all] (--manifest | --output rust/horosa-contract/test-data/NEW.jsonl)';
let suite = 'mixed', suiteSpecified = false, manifestOnly = false, outputArgument = null;
for (let index = 0; index < argv.length; index++) {
  const flag = argv[index];
  if (flag === '--manifest' && !manifestOnly) manifestOnly = true;
  else if (flag === '--suite' && !suiteSpecified && argv[index + 1] && !argv[index + 1].startsWith('--')) {
    suite = argv[++index];
    suiteSpecified = true;
  } else if (flag === '--output' && outputArgument === null && argv[index + 1] && !argv[index + 1].startsWith('--')) {
    outputArgument = argv[++index];
  } else throw Error(usage);
}
requireThat((suite === 'mixed' || suite === 'astrology-all' || suite === 'historical-astrology-all') && (manifestOnly !== (outputArgument !== null)), usage);
const activeExpectedInputs = suite === 'historical-astrology-all' ? { ...expectedInputs, ...historicalExpectedInputs } : expectedInputs;
readInputs();
const cases = plan(suite);
requireThat(cases.length === (suite === 'historical-astrology-all' ? 14 : 25), 'Unexpected plan size');
const before = takeSnapshot();
const manifest = {
  event: 'manifest', format: 'horosa-reference-final-jsonl-v1', createdUtc: new Date().toISOString(), complete: false,
  scope: suite === 'historical-astrology-all' ? 'Actual Java /chart final responses for 12 saved BCE inputs including the original saved cache revision, and two saved historical shared sourceRequest inputs without their unsaved historical cache revision. Python is not directly called.' : 'Actual Java HTTP final responses. Reference UI services/astro.js consumes /chart. PC analysis uses old PC operation params as direct Java input; the PC operation wrapper is a separate result. Python is not directly called.',
  endpointBase: java, referenceRoot: reference, sourceBuildVerified: false, processArtifactIdentityVerified: false,
  runtimeCandidateDirectory: artifactDir, referenceSnapshotBefore: before, inputHashes: activeExpectedInputs,
  bffMapperSha256: fileHash(path.join(root, 'backend/src/main/java/com/horosa/mobile/ModuleArguments.java')),
  recorderSha256: fileHash(fileURLToPath(import.meta.url)), nodeVersion: process.version,
  planned: suite === 'historical-astrology-all' ? { total: 14, jdn: 0, pcAnalysis: 0, astrology: 14, historicalBce: 12, historicalSharedAstrology: 2 } : suite === 'astrology-all' ? { total: 25, jdn: 0, pcAnalysis: 0, astrology: 25 } : { total: 25, jdn: 13, pcAnalysis: 9, astrology: 3 }, cases,
};
if (manifestOnly) {
  process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
  process.exit(0);
}

const output = allowedOutput(outputArgument);
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = ['\"]([^'\"]+)`).exec(constants)?.[1];
  requireThat(Boolean(value), `Missing reference protocol constant ${name}`);
  return value;
};
const signatureKey = setting('SignatureKey');
const baseHeaders = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
// Reuse the reference UI decryptor through an in-memory esbuild bundle, as in
// backend-modern-relative-java-record-oracle.mjs. Nothing is written to disk.
const { build } = await import(pathToFileURL(path.join(root, 'web/node_modules/esbuild/lib/main.js')).href);
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'reference-final-recorder.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const module = new Module(path.join(root, 'reference-final-recorder.cjs'));
module.filename = path.join(root, 'reference-final-recorder.cjs');
module.paths = Module._nodeModulePaths(root);
module._compile(bundle.outputFiles[0].text, module.filename);
requireThat(typeof module.exports.decryptRSA === 'function', 'Reference UI decryptRSA is unavailable');
requireThat(isDeepStrictEqual(takeSnapshot(), before), 'Reference sources or artifacts changed while preparing recorder');

// A JSONL stream allows a pre-request checkpoint and retains all completed
// observations if the process is interrupted. A missing completion event or
// incomplete trailing JSON line must be treated as incomplete, never success.
const fd = openSync(output, 'wx', 0o600);
const emit = event => { writeFileSync(fd, `${JSON.stringify(event)}\n`); fsyncSync(fd); };
let started = 0, responded = 0, decoded = 0, errors = 0;
try {
  emit(manifest);
  for (const item of cases) {
    const { bodyText, endpoint } = item.request;
    const signature = createHash('sha256').update(signatureKey + baseHeaders.ClientChannel + baseHeaders.ClientApp + baseHeaders.ClientVer + bodyText).digest('hex');
    const secrets = [signatureKey, signature].filter(Boolean);
    emit({ event: 'request-start', suite: item.suite, id: item.id, utc: new Date().toISOString(), request: item.request });
    started++;
    let response, raw;
    try {
      response = await fetch(java + endpoint, { method: 'POST', headers: { ...baseHeaders, Signature: signature }, body: bodyText, redirect: 'manual', signal: AbortSignal.timeout(120000) });
      raw = Buffer.from(await response.arrayBuffer());
    } catch (error) {
      errors++;
      // Never serialize exception messages, request headers or arbitrary causes.
      const code = typeof error?.cause?.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(error.cause.code) ? error.cause.code : null;
      emit({ event: 'request-error', suite: item.suite, id: item.id, utc: new Date().toISOString(), stage: 'fetch-or-read', httpStatus: response?.status ?? null, errorType: String(error?.name || 'Error'), code });
      break;
    }
    const encrypted = response.headers.get('Encrypted');
    const omittedResponseHeaderNames = [];
    const responseHeaders = [];
    const privateHeader = /^(?:set-cookie|cookie|authorization|proxy-authorization|signature|token|x-auth-token)$/i;
    for (const [name, value] of response.headers) {
      if (privateHeader.test(name)) omittedResponseHeaderNames.push(name);
      else responseHeaders.push([name, value]);
    }
    const containsSecret = value => typeof value === 'string' && secrets.some(secret => value.includes(secret));
    if (secrets.some(secret => raw.includes(Buffer.from(secret))) || containsSecret(response.statusText) || responseHeaders.some(([, value]) => containsSecret(value))) {
      errors++;
      emit({ event: 'request-error', suite: item.suite, id: item.id, utc: new Date().toISOString(), httpStatus: response.status, stage: 'sensitive-response-blocked', errorType: 'SensitiveResponseBlocked' });
      break;
    }
    // fetch exposes the body after any HTTP content decoding and folds headers.
    // Checkpoint the raw bytes before attempting decryption or JSON parsing.
    emit({ event: 'response', suite: item.suite, id: item.id, utc: new Date().toISOString(), httpStatus: response.status,
      statusText: response.statusText, responseHeaders, omittedResponseHeaderNames,
      rawBodyBase64: raw.toString('base64'), rawBodySha256: hash(raw),
      bodyByteSemantics: 'Fetch-delivered body after HTTP content decoding' });
    responded++;
    let rawText, decodedText, decodedJson, decodeError = null;
    try {
      rawText = new TextDecoder('utf-8', { fatal: true }).decode(raw);
      if (encrypted === '1') decodedText = module.exports.decryptRSA(rawText);
      else if (encrypted === null || encrypted === '0') decodedText = rawText;
      else throw Error('Unsupported encrypted response mode');
      decodedJson = JSON.parse(decodedText);
    } catch (error) {
      decodeError = { stage: decodedText === undefined ? 'decrypt-or-utf8' : 'json-parse', errorType: String(error?.name || 'Error') };
    }
    if (containsSecret(decodedText)) {
      errors++;
      emit({ event: 'request-error', suite: item.suite, id: item.id, utc: new Date().toISOString(), stage: 'sensitive-response-blocked', errorType: 'SensitiveResponseBlocked' });
      break;
    }
    // decodedText is the authoritative envelope, including numeric spellings
    // and object member order; decodedJson is provided only for convenience.
    emit({ event: 'decoded', suite: item.suite, id: item.id, utc: new Date().toISOString(),
      decodedText: decodedText ?? null, decodedJson: decodedJson ?? null, decodeError });
    if (decodeError) errors++;
    else decoded++;
    console.log(`${item.suite}/${item.id}: HTTP ${response.status}, ${decodeError ? 'decode error' : 'decoded'}`);
  }
  let after = null, snapshotError = null;
  try { after = takeSnapshot(); } catch (error) { snapshotError = String(error?.name || 'Error'); }
  const unchanged = after !== null && isDeepStrictEqual(before, after);
  const complete = started === cases.length && responded === cases.length && decoded === cases.length && errors === 0 && unchanged;
  emit({ event: 'completion', utc: new Date().toISOString(), planned: cases.length, started, responded, decoded, errors, complete,
    referenceSnapshotAfter: after, referenceSnapshotUnchanged: unchanged, snapshotError });
  if (!complete) process.exitCode = 1;
} finally {
  closeSync(fd);
}
