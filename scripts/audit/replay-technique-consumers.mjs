import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream, createWriteStream, existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { createGzip, gzipSync } from 'node:zlib';
import { loadWasmCore } from '../../web/src/platform/wasmCore.ts';
import { loadEphemerisFiles, loadExtendedEphemeris } from '../abi/ephemeris-files.mjs';
import { compareFinalResponse } from '../reference-test-workflow/adapters/reference-final.mjs';
import { compareConsumerObservation, expectedConsumerRequest, loadConsumerPlan, readReferenceShard,
  referenceRevision, referenceRow, root, sha, sourceRoot } from './lib/technique-consumer-cases.mjs';
import { localOrigin, openConsumerBrowser, verifyBrowserCandidate } from './lib/technique-consumer-browser.mjs';
import { loadOrderedConsumerPlan, orderedReferenceRow, splitIndependentConsumerPlan, verifyOrderedConsumerSource } from './lib/technique-consumer-sequences.mjs';
import { loadBuiltWorkbench, openWorkbench, referenceWorkbench, workbenchCases } from './lib/technique-consumer-workbench.mjs';
import { offlineConsumerPlan, openOfflineWorker } from './lib/technique-consumer-offline.mjs';
import { consumerReplayPrefix, consumerSourceProjection, openPairedConsumerSource } from './lib/technique-consumer-paired.mjs';

const { values } = parseArgs({ options: { lane: { type: 'string' }, list: { type: 'boolean' },
  'all-recorded': { type: 'boolean' }, output: { type: 'string' }, 'run-id': { type: 'string' },
  sequence: { type: 'string' }, 'built-workbench': { type: 'boolean' }, 'independent-scenarios': { type: 'boolean' },
  'offline-worker': { type: 'boolean' }, 'paired-source': { type: 'string' }, 'paired-source-projection': { type: 'boolean' },
  'paired-scenarios': { type: 'boolean' },
  'through-case': { type: 'string' }, 'preview-port': { type: 'string' },
  'reference-revision': { type: 'string' }, 'java-proof': { type: 'string' },
  'paired-report-sha256': { type: 'string', multiple: true },
  'candidate-identity': { type: 'string' }, 'candidate-origin': { type: 'string' }, 'browser-origin': { type: 'string' } } });
const lane = values.lane;
if (!['browser', 'wasm'].includes(lane)) throw Error('Select --lane browser or --lane wasm');
if (values['built-workbench'] && lane !== 'browser') throw Error('Use --built-workbench with the browser lane only');
const sequence = values.sequence;
const offline = values['offline-worker'];
const paired = values['paired-source'];
const pairedScenarios = values['paired-scenarios'];
const projection = values['paired-source-projection'];
const through = values['through-case'];
const previewPort = values['preview-port'];
const targetRevision = values['reference-revision'];
const javaProofPath = values['java-proof'];
const reportPins = values['paired-report-sha256'];
if ([targetRevision, javaProofPath, reportPins].some(value => value !== undefined) &&
    (paired === undefined || targetRevision === referenceRevision || !/^[0-9a-f]{40}$/.test(targetRevision ?? '') ||
      !javaProofPath || reportPins?.length !== 2 || reportPins.some(pin => !/^[0-9a-f]{64}$/.test(pin)))) {
  throw Error('Pending paired replay requires an exact new --reference-revision, --java-proof, and two --paired-report-sha256 values in repetition order');
}
if (projection && (paired !== undefined || offline || sequence !== undefined || values['built-workbench'] ||
    values['independent-scenarios'] || values.output !== undefined || values.list)) {
  throw Error('The original source projection uses the complete bridge request order');
}
if (pairedScenarios && (values['all-recorded'] || (paired === undefined && !projection))) {
  throw Error('Use --paired-scenarios with --paired-source or --paired-source-projection');
}
if (paired !== undefined && (!paired || (!values['all-recorded'] && !pairedScenarios) || values['independent-scenarios'] ||
    sequence !== undefined || offline || values['built-workbench'])) {
  throw Error('Select --all-recorded or --paired-scenarios for the paired bridge replay in a fresh process');
}
if (through !== undefined && (paired === undefined || !through)) throw Error('Use --through-case with --paired-source');
if (previewPort !== undefined && (lane !== 'browser' || values['browser-origin'] ||
    !/^\d{1,5}$/.test(previewPort) || Number(previewPort) < 1 || Number(previewPort) > 65535)) {
  throw Error('Choose a valid --preview-port for a managed browser preview');
}
if (offline && (lane !== 'wasm' || sequence !== undefined || values['all-recorded'] || values['independent-scenarios'])) {
  throw Error('Use the offline worker as an independent WASM selection');
}
if (sequence !== undefined && (values['built-workbench'] || values['all-recorded'] || values['independent-scenarios'])) {
  throw Error('Use --sequence alone and start a fresh candidate for each group');
}
let plan = sequence === undefined ? loadConsumerPlan({ lane, allRecorded: !pairedScenarios && (projection || values['all-recorded']),
  recordedSeed: Boolean(targetRevision || projection) })
  : loadOrderedConsumerPlan({ lane, sequence });
if (values['independent-scenarios']) plan = splitIndependentConsumerPlan(plan, lane);
if (offline) plan = offlineConsumerPlan(plan);
const prefix = through === undefined ? null : consumerReplayPrefix(plan.cases, through);
const replayCases = prefix?.cases ?? plan.cases;
const includeWorkbench = lane === 'browser' && sequence === undefined && paired === undefined;
const describe = ({ id, obligationId, entry, scope, sourceId, scenarios, sourceKind, referenceEndpoint, endpoint, recording, sequenceIndex, sequenceRow }) =>
  ({ id, obligationId, entry, scope, sourceId, scenarios, sourceKind, referenceEndpoint, endpoint, recording,
    ...(sequenceIndex !== undefined ? { sequenceIndex, sourceRequestSha256: sequenceRow.requestSha256 } : {}) });
const listed = [...(includeWorkbench ? workbenchCases : []), ...replayCases].map(describe);
const selection = prefix ? 'paired-source-prefix' : pairedScenarios ? 'paired-source-scenarios' :
  paired !== undefined ? 'paired-source-order' : offline ? 'offline-worker' :
  sequence !== undefined ? 'source-sequence' : values['all-recorded'] ? 'all-recorded' : 'per-source-scenario';
const meta = { schemaVersion: 1, lane, sourceRoot, referenceRevision: targetRevision ?? referenceRevision, selection,
  ...(targetRevision ? { seedReferenceRevision: referenceRevision, referenceMode: 'paired-pending-release' } : {}),
  ...(pairedScenarios ? { pairedScope: 'per-source-scenario' } : {}),
  ...(prefix ? { orderedPrefix: { caseId: through, count: prefix.cases.length, total: prefix.total } } : {}),
  ...(sequence !== undefined ? { sequence, sequenceIdentity: plan.sequenceIdentity } : {}),
  ...(plan.orderedCases ? { orderedCases: plan.orderedCases } : {}),
  ...(includeWorkbench ? { workbenchSource: values['built-workbench'] ? 'web/dist' : 'vite' } : {}),
  expectedCaseSetSha256: sha(JSON.stringify(listed.map(item => item.id).sort())), routes: plan.routes };

async function openWasm() {
  const wasmPath = path.join(root, 'target/wasm32-unknown-unknown/abi/xuanyu_core_abi.wasm'), bytes = readFileSync(wasmPath);
  const candidate = { path: realpathSync(wasmPath), sha256: sha(bytes) };
  const ephemeris = loadEphemerisFiles({ repoRoot: root, env: {} });
  const historical = loadExtendedEphemeris({ repoRoot: root, env: {} });
  const historicalData = new Map(historical.files.map(file => [file.name, historical.bytes.subarray(file.offset, file.offset + file.size)]));
  const core = await loadWasmCore({ wasmUrl: 'local.wasm', wasmBytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    loadEphemeris: name => historicalData.get(name) });
  for (const file of ephemeris.files) core.addEphemeris(file.name, file.bytes);
  return { candidate, engine: { abiVersion: core.abiVersion, ephemeris: Object.fromEntries(ephemeris.files.map(f => [f.name, f.sha256])),
    historicalEphemerisSha256: sha(historical.bytes) }, async close() {
    if (sha(readFileSync(wasmPath)) !== candidate.sha256) throw Error('WASM binary changed during replay');
  }, async request(item, input, row) {
    // Preserve the original calendar day for any source default derived from the host clock.
    const observedAt = Date.parse(row.responseHeaders?.date);
    if (!Number.isFinite(observedAt)) throw Error('Reference response clock missing');
    core.setNow(new Date(observedAt).toISOString());
    const requestText = expectedConsumerRequest('wasm', item, input);
    const reply = core.request('{"path":' + JSON.stringify(item.endpoint) + ',"body":' + requestText + '}');
    if (!/^\d{3}\n/.test(reply)) throw Error('Invalid browser ABI status');
    return { requestText, httpStatus: Number(reply.slice(0, 3)), decodedText: reply.slice(4) };
  } };
}

async function openBrowser() {
  const origin = localOrigin(values['candidate-origin']);
  const verify = () => verifyBrowserCandidate(values['candidate-identity'], origin);
  const candidate = verify();
  if ((sequence !== undefined || paired !== undefined) &&
      Date.now() - Number((BigInt(candidate.startTicks) - 621355968000000000n) / 10000n) > 120000) {
    throw Error('Start a fresh isolated loopback candidate for the ordered replay');
  }
  const session = await openConsumerBrowser(origin, values['browser-origin'], previewPort);
  const { product } = await session.browser.send('Browser.getVersion');
  return { ...session, candidate, engine: { origin, browserOrigin: session.origin, product }, async close() {
    try { if (!isDeepStrictEqual(verify(), candidate)) throw Error('Candidate identity changed'); }
    finally { await session.close(); }
  } };
}

function verifyCheckout(sourceProject) {
  const script = "import importlib,json,sys;from pathlib import Path;sys.path.insert(0,'scripts/audit');m=importlib.import_module('reference-backend-inventory');print(json.dumps(m.check_reference_revision(Path(sys.argv[1]),sys.argv[2])))";
  return JSON.parse(execFileSync('python', ['-B', '-X', 'utf8', '-c', script, sourceProject, meta.referenceRevision], { cwd: root, encoding: 'utf8', timeout: 90000 }));
}

function verifyTargetJavaProof(file, revision) {
  const proofPath = realpathSync(path.resolve(file));
  const target = realpathSync(path.join(root, 'target'));
  if (!proofPath.startsWith(target + path.sep)) throw Error('Java package proof must be in target');
  const script = [
    'import importlib,json,sys',
    'from pathlib import Path',
    "sys.path.insert(0,'scripts/audit')",
    "m=importlib.import_module('reference-java-package')",
    'file=Path(sys.argv[1])',
    'raw=file.read_bytes()',
    'proof=json.loads(raw)',
    "if proof.get('schemaVersion') != 1 or proof.get('revision') != sys.argv[2] or proof.get('matching') is not True or proof.get('issues') != []: raise ValueError('Java proof does not verify the target release')",
    "boot=Path(proof['bootInf']).resolve(strict=True)",
    'jars=m.classpath_hashes(boot)',
    "if jars != proof['jars']: raise ValueError('Java classpath differs from the target proof')",
    'from hashlib import sha256',
    "print(json.dumps(dict(boot=str(boot), digest=sha256(raw).hexdigest(), classesSha256=jars['horosa-classes.jar'])))",
  ].join('\n');
  const proof = JSON.parse(execFileSync('python', ['-B', '-X', 'utf8', '-c', script, proofPath, revision],
    { cwd: root, encoding: 'utf8', timeout: 90000 }));
  return { ...proof, path: proofPath };
}

async function run() {
  if (!values.output || !/\.json(?:\.gz)?$/.test(values.output)) throw Error('Supply --output NEW.json or NEW.json.gz');
  const output = path.resolve(values.output), observations = output.replace(/\.json(?:\.gz)?$/, '.observations.jsonl.gz');
  if (existsSync(output) || existsSync(observations)) throw Error('Output and observation files must be new');
  const report = { ...meta, runId: values['run-id'] || randomUUID(), startedAt: new Date().toISOString(), status: 'invalid', complete: false,
    counts: { collected: listed.length, passed: 0, failed: 0, skipped: 0 }, inputs: plan.inputs, observations, cases: [] };
  const project = JSON.parse(readFileSync(path.join(root, 'docs/verification/reference-backend-inventory.json'))).sourceRoot;
  const immutable = ['scripts/audit/replay-technique-consumers.mjs', 'scripts/audit/lib/technique-consumer-cases.mjs',
    'scripts/abi/web-technique-endpoints.mjs', 'scripts/reference-test-workflow/adapters/reference-final.mjs', 'web/src/platform/tauriBridge.ts',
    ...(sequence !== undefined || plan.orderedCases ? ['scripts/audit/lib/technique-consumer-sequences.mjs', 'scripts/audit/replay-technique-sequences.py'] : []),
    ...(paired !== undefined ? ['scripts/audit/lib/technique-consumer-paired.mjs', 'scripts/audit/lib/allowedcharts-decoder.mjs'] : []),
    ...(offline ? ['scripts/audit/lib/browser-session.mjs', 'scripts/audit/lib/technique-consumer-browser.mjs', 'scripts/audit/lib/technique-consumer-offline.mjs',
      'scripts/audit/lib/technique-consumer-json.mjs',
      'web/scripts/browser-calculation.mjs', 'web/src/platform/browserCalculation.ts', 'web/src/platform/browserCalculation.worker.ts',
      'web/src/platform/browserCalculationAssets.ts', 'web/src/platform/browserCalculationCache.ts', 'web/src/platform/browserCalculationDownloads.ts',
      'web/src/platform/apiTransport.ts', 'web/src/platform/wasmCore.ts'] :
      lane === 'browser' ? ['scripts/audit/lib/browser-session.mjs', 'scripts/audit/lib/technique-consumer-browser.mjs', 'scripts/audit/lib/technique-consumer-workbench.mjs',
      'scripts/audit/lib/technique-consumer-json.mjs',
      'web/src/platform/apiTransport.ts', 'web/src/platform/fengshui/LiqiWorkspace.jsx', 'web/src/platform/fengshui/liqiWorkspaceState.js',
      'web/src/renderers/FengshuiEngineWorkspacePanel.tsx'] : ['web/src/platform/wasmCore.ts', 'scripts/abi/ephemeris-files.mjs'])];
  const snapshot = () => Object.fromEntries(immutable.map(file => [file, sha(readFileSync(path.join(root, file)))]));
  const before = snapshot();
  Object.assign(report.inputs, before);
  let session, zipped, writing, workbenchBuild, pairedSource;
  try {
    report.referenceCheckout = verifyCheckout(project);
    session = offline ? await openOfflineWorker(plan, project) : lane === 'wasm' ? await openWasm() : await openBrowser();
    const javaProof = targetRevision ? verifyTargetJavaProof(javaProofPath, targetRevision) : undefined;
    if (paired !== undefined) {
      pairedSource = await openPairedConsumerSource(paired, plan, lane, report.referenceCheckout, { reportPins, javaProof });
      report.pairedSource = pairedSource.identity;
      Object.assign(report.inputs, pairedSource.inputHashes);
    }
    if (javaProof) report.inputs[javaProof.path] = javaProof.digest;
    const ordered = sequence === undefined ? null : verifyOrderedConsumerSource(sequence, plan.sequenceIdentity);
    report.candidate = session.candidate;
    report.engine = session.engine;
    zipped = createGzip({ level: 1 });
    writing = pipeline(zipped, createWriteStream(observations, { flags: 'wx' }));
    if (includeWorkbench) {
      const oracle = await referenceWorkbench(project);
      Object.assign(report.inputs, oracle.inputs);
      if (values['built-workbench']) workbenchBuild = await loadBuiltWorkbench(session.browser, session.origin);
      let request, launchError;
      try { request = await openWorkbench(session.browser, session.origin); }
      catch (error) { launchError = error; }
      for (const item of workbenchCases) {
        const { input, pan } = oracle.get(item), requestText = JSON.stringify(input), expected = JSON.stringify(pan);
        let actual = null, differences;
        try {
          if (launchError) throw launchError;
          actual = await request(item);
          differences = compareFinalResponse({ reference: { httpStatus: 200, decodedText: expected }, candidate: { httpStatus: 200, decodedText: actual } }).differences;
        } catch (error) { differences = [{ path: '/$execution', reason: error.message }]; }
        const status = differences.length ? 'failed' : 'passed';
        const evidence = { id: item.id, requestText, referenceText: expected, responseText: actual, differences };
        if (!zipped.write(JSON.stringify(evidence) + '\n')) await once(zipped, 'drain');
        report.cases.push({ ...describe(item), status, requestSha256: sha(requestText), referenceSha256: sha(expected), candidateSha256: actual === null ? null : sha(actual),
          differences: differences.slice(0, 4), differenceCount: differences.length });
        report.counts[status]++;
      }
      if (workbenchBuild) {
        const build = workbenchBuild;
        workbenchBuild = undefined;
        await build.close();
        Object.assign(report.inputs, build.inputs);
      }
      // Unmount the workbench before observing the independent bridge requests.
      await session.browser.navigate(session.origin + '/api/v1/version', 'document.body');
      for (const [file, digest] of Object.entries(oracle.inputs)) if (sha(readFileSync(file)) !== digest) throw Error('Reference module changed during replay: ' + file);
    }
    const groups = ordered || offline ? replayCases.map(item => [item.recording.path, [item]])
      : Map.groupBy(replayCases, item => item.recording.path);
    let previousFile, shard;
    for (const [file, items] of groups) {
      if (file !== previousFile) {
        previousFile = file;
        shard = readReferenceShard(file, report.inputs[file], project);
      }
      for (const item of items) {
        const archived = referenceRow(shard, item);
        const row = pairedSource ? pairedSource.reference(item, archived) :
          ordered ? orderedReferenceRow(item, archived, ordered) : archived;
        let observed, differences, interruption;
        try {
          observed = await session.request(item, row.requestText, row);
          differences = compareConsumerObservation({ lane: offline ? 'browser' : lane, item, row, observed });
          if (row.sourceDifferences?.length) {
            differences = row.sourceDifferences.map(item => ({ ...item, path: '/$paired-source' + item.path })).concat(differences);
          }
        }
        catch (error) { interruption = error; differences = [{ path: '/$execution', reason: error.message }]; }
        const status = differences.length ? 'failed' : 'passed';
        const evidence = { id: item.id, source: item.recording, referenceRequestText: row.requestText, endpoint: item.endpoint,
          ...(ordered ? { sequenceIndex: item.sequenceIndex, referenceText: row.decodedText, referenceHttpStatus: row.httpStatus } : {}),
          ...(pairedSource ? { archiveDecodedSha256: row.archiveDecodedSha256, pairedDecodedSha256: row.pairedDecodedSha256,
            archiveEquivalentWitnesses: row.archiveEquivalentWitnesses,
            referenceText: row.decodedText, referenceHttpStatus: row.httpStatus } : {}),
          requestText: observed?.requestText ?? null, httpStatus: observed?.httpStatus ?? null, responseText: observed?.decodedText ?? null,
          ...(observed?.consumer ? { consumer: observed.consumer } : {}), differences };
        if (!zipped.write(JSON.stringify(evidence) + '\n')) await once(zipped, 'drain');
        report.cases.push({ ...describe(item), status, sourceRequestSha256: row.requestSha256, referenceSha256: row.decodedSha256,
          requestSha256: observed ? sha(observed.requestText) : null, candidateSha256: observed ? sha(observed.decodedText) : null,
          httpStatus: observed?.httpStatus ?? null, differences: differences.slice(0, 4), differenceCount: differences.length });
        report.counts[status]++;
        if ((ordered || pairedSource) && interruption) throw Error('Ordered replay interrupted at ' + item.id, { cause: interruption });
      }
      console.error('[' + lane + '] ' + report.cases.length + '/' + listed.length + ', failed ' + report.counts.failed);
    }
    if (!isDeepStrictEqual(before, snapshot())) throw Error('Consumer implementation changed during replay');
    pairedSource?.close();
    if (javaProof && (!isDeepStrictEqual(javaProof, verifyTargetJavaProof(javaProof.path, targetRevision)) ||
        !isDeepStrictEqual(report.referenceCheckout, verifyCheckout(project)))) throw Error('Pending reference identity changed during replay');
    const finished = report.cases.length === report.counts.collected;
    report.complete = !prefix && !pairedScenarios && finished;
    report.status = !finished ? 'invalid' : report.counts.failed ? 'failed' : 'passed';
  } catch (error) { report.error = error.stack ?? String(error); }
  finally {
    try {
      zipped?.end(); await writing;
      if (writing) {
        const hash = createHash('sha256');
        for await (const bytes of createReadStream(observations)) hash.update(bytes);
        report.observationsSha256 = hash.digest('hex');
      }
    } catch (error) { report.status = 'invalid'; report.complete = false; report.error = (report.error ?? '') + '\n' + error.message; }
    try { await workbenchBuild?.close(); }
    catch (error) { report.status = 'invalid'; report.complete = false; report.error = (report.error ?? '') + '\n' + error.message; }
    try { await session?.close(); }
    catch (error) { report.status = 'invalid'; report.complete = false; report.error = (report.error ?? '') + '\n' + error.message; }
  }
  report.finishedAt = new Date().toISOString();
  const json = JSON.stringify(report) + '\n';
  writeFileSync(output, output.endsWith('.gz') ? gzipSync(json) : json, { flag: 'wx' });
  console.log(JSON.stringify({ lane, output, status: report.status, counts: report.counts, error: report.error }));
  if (report.status !== 'passed') process.exitCode = 1;
}

if (projection) console.log(JSON.stringify(consumerSourceProjection(plan, lane)));
else if (values.list) console.log(JSON.stringify({ ...meta, cases: listed }));
else await run();
