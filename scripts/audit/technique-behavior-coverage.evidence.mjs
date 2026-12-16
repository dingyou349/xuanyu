import { createReadStream, readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { gunzipSync, createGunzip } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { compareFinalResponse } from '../reference-test-workflow/adapters/reference-final.mjs';
import { caseRelPath } from '../../acceptance/oracle/tools/lib.mjs';
import { retirementAudit } from '../../acceptance/oracle/tools/source-pack-retirement.mjs';
import { sha256 } from './technique-behavior-coverage.sources.mjs';
import { sourcePackCheckKey } from './lib/technique-source-pack-checks.mjs';

const digest = /^[0-9a-f]{64}$/;
const emptyCounts = () => ({ compared: 0, matched: 0, different: 0, partial: 0, unlinked: 0 });
function canonical(value) {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
function checkedPath(parent, value) {
  if (typeof value !== 'string' || !value) throw Error('Missing evidence filename');
  const file = realpathSync.native(path.resolve(parent, value)), relative = path.relative(realpathSync.native(parent), file);
  if (!relative || relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)) throw Error('Evidence outside its declared directory');
  return file;
}
function checkedBytes(dir, file, hash) {
  if (!digest.test(hash)) throw Error(`Missing SHA-256 for ${file}`);
  const bytes = readFileSync(checkedPath(dir, file));
  if (sha256(bytes) !== hash) throw Error(`SHA-256 differs: ${file}`);
  return bytes;
}
function decoded(file, bytes) {
  return file.endsWith('.gz') ? gunzipSync(bytes) : bytes;
}
function payload(raw, row, names, fileNames, hashes, directory) {
  const name = names.find(key => Object.hasOwn(raw, key)), file = fileNames.map(key => row[key]).find(Boolean);
  const hash = hashes.map(key => row[key]).find(Boolean);
  if (!digest.test(hash)) throw Error(`Missing ${names[0]} SHA-256 for ${row.id ?? row.caseId}`);
  if (name !== undefined) {
    if (sha256(canonical(raw[name])) !== hash) throw Error(`Corrupt inline ${name}: ${row.id ?? row.caseId}`);
    return canonical(raw[name]);
  }
  if (!file) throw Error(`Missing original ${names[0]} bytes for ${row.id ?? row.caseId}`);
  const text = decoded(file, checkedBytes(directory, file, hash)).toString('utf8');
  JSON.parse(text);
  return text;
}

function verifySources(root, identities) {
  const files = Object.entries(identities ?? {});
  if (!files.length) throw Error('No current candidate source identity');
  for (const [name, hash] of files) checkedBytes(root, name, hash);
}

function compareCase(raw, row, directory, exact = false) {
  const id = row.id ?? row.caseId;
  payload(raw, row, ['input', 'request'], ['inputFile', 'requestFile'], ['inputSha256', 'requestSha256'], directory);
  const expected = payload(raw, row, ['expected'], ['referenceFile'], ['expectedSha256', 'referenceSha256'], directory);
  const actual = payload(raw, row, ['actual'], ['candidateFile'], ['actualSha256', 'candidateSha256'], directory);
  const equal = expected === actual || (!exact && compareFinalResponse({ reference: { httpStatus: 200, decodedText: expected },
    candidate: { httpStatus: 200, decodedText: actual } }).differences.length === 0);
  if (!['pass', 'passed', 'verified', 'fail', 'failed'].includes(row.status) ||
      ['pass', 'passed', 'verified'].includes(row.status) !== equal) throw Error(`Comparison and recorded outcome disagree: ${id}`);
  return { id, equal, partial: row.scope !== 'case' && row.scope !== 'behavior', targets: row.behaviorIds ?? [row.behaviorId],
    inputSha256: row.inputSha256 ?? row.requestSha256, referenceSha256: row.expectedSha256 ?? row.referenceSha256,
    candidateSha256: row.actualSha256 ?? row.candidateSha256 };
}

function readHistoricalCases(report, directory, root, source, registered) {
  const plan = registered ?? JSON.parse(execFileSync(process.execPath, ['acceptance/oracle/tools/diff-historical-exceptions.mjs', '--list'],
    { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000 })).cases;
  const expected = new Map(plan.map(item => [item.id, item]));
  if (!Array.isArray(report.cases) || report.cases.length !== expected.size) throw Error('Historical run did not finish its declared case list');
  verifySources(source.checkout, report.reference?.sources);
  if (!report.candidateIdentity?.before || !isDeepStrictEqual(report.candidateIdentity.before, report.candidateIdentity.after)) {
    throw Error('Historical candidate changed during comparison');
  }
  return report.cases.map(row => {
    const entry = expected.get(row.id);
    if (!entry || !expected.delete(row.id) || row.scope !== entry.scope || !isDeepStrictEqual(row.behaviorIds, entry.behaviorIds)) {
      throw Error('Historical registration or comparison scope differs: ' + row.id);
    }
    const compared = compareCase(row, row, directory);
    compared.targets = [...compared.targets, 'case:historical/' + entry.id];
    return compared;
  });
}

export function registerHistoricalCases(obligations, root, source) {
  try {
    const { cases } = JSON.parse(execFileSync(process.execPath, ['acceptance/oracle/tools/diff-historical-exceptions.mjs', '--list'],
      { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000 }));
    const byId = new Set(obligations.map(row => row.id));
    for (const row of cases) {
      const hosts = row.behaviorIds.filter(id => byId.has(id));
      if (!hosts.length) continue;
      obligations.push({ id: 'case:historical/' + row.id, dimension: 'historical-case', caseIds: [row.id], behaviorIds: hosts,
        label: row.id, scope: row.scope, status: source.status === 'current' ? 'missing' : 'blocked' });
    }
    return cases;
  } catch (error) {
    obligations.push({ id: 'catalogue:exception-cases', dimension: 'historical-case', status: 'blocked', reason: error.message });
  }
}

export async function registerHttpBehaviorCases(obligations, source) {
  const producer = await import('../../acceptance/oracle/tools/http-behaviors.mjs');
  const inputs = producer.readCases();
  const registrations = producer.registrations(inputs);
  const cases = registrations.filter(row => row.check === 'case' || row.check === 'gong12-extension');
  for (const [id, group] of Map.groupBy(cases, row => row.behaviorId)) {
    obligations.push({ id, dimension: 'historical-case', caseIds: group.map(row => row.caseId),
      label: id, scope: [...new Set(group.map(row => row.scope))].join(' + '),
      status: source.status === 'current' ? 'missing' : 'blocked' });
  }
  return { producer, inputs, registrations };
}

async function readHttpCases(report, directory, source, index, httpPlan) {
  const { producer, inputs, registrations } = httpPlan;
  const plan = new Map(registrations.map(row => [row.id, row]));
  if (report.collector !== 'http-behaviors' || !report.complete || report.referenceProvenance?.checkout?.referenceRevision !== source.referenceRevision ||
      (index.candidateSha256 && report.candidateSha256 !== index.candidateSha256) || report.cases?.length !== plan.size) throw Error('Incomplete HTTP behavior replay or candidate identity changed');
  const sourceCases = new Map(inputs.map(row => [row.caseId, row]));
  let previousWire, wire;
  const result = [];
  for (const row of report.cases) {
    const registration = plan.get(row.id), original = sourceCases.get(row.caseId);
    if (!registration || !plan.delete(row.id) || !original ||
        !Object.entries(registration).every(([k, value]) => isDeepStrictEqual(row[k], value))) throw Error('HTTP case scope differs: ' + row.id);
    const mapping = producer.requestPlan(original);
    const input = JSON.parse(checkedBytes(directory, row.inputFile, row.inputSha256));
    if (!isDeepStrictEqual(input, { pack: original.pack, historicalCase: row.caseId, kind: mapping.kind,
      referenceEndpoint: mapping.sourceEndpoint, referenceBody: mapping.sourceBody, candidateEndpoint: mapping.actualEndpoint,
      candidateBody: mapping.actualBody })) throw Error('Parameters differ from both registered requests: ' + row.id);
    if (!row.wireFile) continue;
    if (previousWire !== row.wireFile) {
      wire = JSON.parse(decoded(row.wireFile, checkedBytes(directory, row.wireFile, row.wireSha256)));
      previousWire = row.wireFile;
    }
    const expected = checkedBytes(directory, row.referenceFile, row.referenceSha256).toString('utf8');
    const actual = checkedBytes(directory, row.candidateFile, row.candidateSha256).toString('utf8');
    const same = expected === actual || compareFinalResponse({ reference: { httpStatus: 200, decodedText: expected },
      candidate: { httpStatus: 200, decodedText: actual } }).differences.length === 0;
    if (typeof producer.reassessWire !== 'function') throw Error('Historical HTTP wire comparison is unavailable');
    const replay = await producer.reassessWire(mapping, registration, wire, source.path);
    if ((replay.passed !== undefined && replay.passed !== (row.status === 'passed')) ||
        (replay.expected !== undefined && String(producer.canonicalPayload(replay.expected)) !== expected) ||
        (replay.actual !== undefined && String(producer.canonicalPayload(replay.actual)) !== actual)) {
      throw Error('HTTP projections differ from the captured request and response: ' + row.id);
    }
    // A transport rejection can invalidate equal payload projections.
    if (row.status === 'passed' && (!same || row.reason)) throw Error('HTTP outcome differs from complete captured values: ' + row.id);
    result.push({ id: row.id, targets: [row.behaviorId], equal: same && row.status === 'passed', partial: false,
      inputSha256: row.inputSha256, referenceSha256: row.referenceSha256, candidateSha256: row.candidateSha256 });
  }
  return result;
}

async function readCases(report, directory, root, source, sourcePackChecks) {
  if (!Array.isArray(report.packs)) {
    if (!Array.isArray(report.cases)) throw Error('Missing case collection');
    return report.cases.map(row => compareCase(row, row, directory));
  }
  const result = [];
  let verifyRetirement;
  for (const pack of report.packs) {
    if (!Array.isArray(pack.cases)) throw Error('Missing pack cases');
    if (pack.cases.every(row => row.status === 'blocked' || row.status === 'missing')) continue;
    verifySources(source.checkout, pack.sources);
    if (Object.keys(pack.candidateSources ?? {}).length) verifySources(root, pack.candidateSources);
    else checkedBytes(root, report.candidate?.executable, report.candidate?.executableSha256);
    if (!/^horosa-[\w.-]+$/.test(pack.pack)) throw Error('Invalid historical pack name');
    const packDir = checkedPath(root, path.join('acceptance/oracle/packs', pack.pack));
    async function record(row, values) {
      if (row.status === 'blocked' || row.status === 'missing') return;
      const historic = JSON.parse(readFileSync(checkedPath(packDir, caseRelPath(row.behaviorId, row.caseId))));
      if (historic.caseId !== row.caseId || historic.behaviorId !== row.behaviorId || historic.oracleId !== pack.pack ||
          !isDeepStrictEqual(values.input, historic.request?.body)) throw Error(`Input differs from registered case: ${row.caseId}`);
      if (row.status === 'retired') {
        verifyRetirement ??= retirementAudit(source.checkout, report.reference.project, report.reference.revision);
        verifyRetirement(pack, row, values.input);
        return;
      }
      const checked = compareCase(values, row, directory, true);
      const explicit = sourcePackChecks?.get(sourcePackCheckKey(pack.pack, row.behaviorId, row.caseId));
      if (explicit && explicit.scope === row.scope && isDeepStrictEqual(explicit.fields, row.fields)) {
        result.push({ ...checked, targets: [explicit.target], scopedTargets: [explicit.target] });
      } else {
        result.push(checked);
      }
    }
    if (!pack.rawPath) {
      for (const row of pack.cases) await record(row, row);
      continue;
    }
    if (!digest.test(pack.rawSha256)) throw Error('Missing raw source pack SHA-256');
    const rawFile = checkedPath(directory, pack.rawPath);
    const stream = createReadStream(rawFile);
    const compressedHash = createHash('sha256');
    stream.on('data', chunk => compressedHash.update(chunk));
    const lines = createInterface({ input: pack.rawPath.endsWith('.gz') ? stream.pipe(createGunzip()) : stream,
      crlfDelay: Infinity });
    let index = 0;
    for await (const line of lines) {
      const row = pack.cases[index];
      if (!row || row.rawIndex !== index) throw Error('Invalid raw case index');
      index += 1;
      const values = JSON.parse(line);
      if (values.caseId !== row.caseId || values.behaviorId !== row.behaviorId) throw Error('Raw case is bound to another behavior');
      await record(row, values);
    }
    if (index !== pack.cases.length) throw Error('Raw case count differs from the pack');
    if (compressedHash.digest('hex') !== pack.rawSha256) throw Error('Raw source pack SHA-256 differs');
  }
  return result;
}

function sourceMatches(report, source) {
  const revision = report.referenceRevision ?? report.reference?.revision ?? report.reference?.commit;
  const location = report.referenceRoot ?? report.sourceRoot ?? report.reference?.root ?? report.reference?.sourceRoot;
  const accepted = [source.path, source.checkout].filter(Boolean).map(value => path.resolve(value));
  // The shared authority check proved that any difference between HEAD and the
  // active release consists only of documentation; also verify per-pack source bytes.
  const currentHead = report.reference?.version === source.version?.replace(/^v/, '') && revision === source.checkoutHead;
  return source.status === 'current' && typeof location === 'string' &&
    accepted.includes(path.resolve(location)) && (revision === source.referenceRevision || currentHead);
}

function transportTarget(lane, item) {
  return ['transport:' + lane, item.api, item.entry, item.sourceKind].join('/');
}

export async function loadConsumerObligations(obligations, source) {
  try {
    const consumer = await import('./lib/technique-consumer-cases.mjs');
    const workbench = await import('./lib/technique-consumer-workbench.mjs');
    const desktop = await import('../abi/desktop-consumer-cases.mjs');
    for (const kind of desktop.desktopRouteKinds?.() ?? []) {
      const id = 'runtime:' + kind + '/tauri';
      if (!obligations.some(row => row.id === id)) obligations.push({ id, dimension: 'runtime', runtime: 'tauri', kind,
        endpoint: 'desktop workbench operation', status: source.status === 'current' ? 'missing' : 'blocked' });
    }
    const plans = {};
    for (const item of workbench.workbenchCases) {
      obligations.push({ id: item.obligationId, route: item.entry, caseIds: [item.id], dimension: 'workbench-case',
        label: item.scope, status: source.status === 'current' ? 'missing' : 'blocked' });
      for (const target of ['result:' + item.entry, 'setting:fengshui/school/' + item.school]) {
        const row = obligations.find(o => o.id === target);
        if (row) (row.caseIds ??= []).push(item.id);
      }
    }
    for (const lane of ['browser', 'wasm']) {
      const planned = consumer.loadConsumerPlan({ allRecorded: true, lane });
      plans[lane] = planned;
      for (const [id, group] of Map.groupBy(planned.cases, item => transportTarget(lane, item))) {
        const item = group[0];
        // A runtime/semantic endpoint is covered only after all registered inputs on that endpoint.
        obligations.push({ id, dimension: 'consumer-transport', lane, endpoint: item.entry, sourceId: item.sourceId,
          caseIds: group.map(row => row.id), label: item.scope, status: source.status === 'current' ? 'missing' : 'blocked' });
      }
    }
    return { plans, workbench, consumer, desktop };
  } catch (error) {
    obligations.push({ id: 'catalogue:consumer-recordings', dimension: 'consumer-transport', status: 'blocked', reason: error.message });
    return null;
  }
}

async function readConsumerCases({ root, source, report, dir, lane, sequence, offline, consumerPlan, index, exitCode }) {
  if (!consumerPlan || !report.complete || report.lane !== lane || !Array.isArray(report.cases)) throw Error('Incomplete or unavailable consumer run');
  const { workbench, consumer } = consumerPlan;
  const orderedTools = await import('./lib/technique-consumer-sequences.mjs');
  const offlineTools = offline ? await import('./lib/technique-consumer-offline.mjs') : null;
  const planned = sequence ? orderedTools.loadOrderedConsumerPlan({ lane, sequence }) :
    offline ? offlineTools.offlineConsumerPlan(consumerPlan.plans[lane]) : consumerPlan.plans[lane];
  if (sequence !== report.sequence || (sequence && !isDeepStrictEqual(report.sequenceIdentity, planned.sequenceIdentity)))
    throw Error('Consumer execution order differs from the indexed sequence');
  if (offline !== (report.selection === 'offline-worker')) throw Error('Offline execution identity differs');
  const ordered = sequence ? orderedTools.verifyOrderedConsumerSource(sequence, planned.sequenceIdentity) : null;
  const independent = report.orderedCases ? orderedTools.splitIndependentConsumerPlan(planned, lane) : planned;
  if (report.orderedCases && !isDeepStrictEqual(report.orderedCases, independent.orderedCases)) throw Error('Review of state-dependent requests differs');
  const plan = new Map(independent.cases.map(row => [row.id, row]));
  const boards = new Map((lane === 'browser' && !sequence ? workbench.workbenchCases : []).map(row => [row.id, row]));
  const candidate = report.candidate;
  const candidateSha = lane === 'browser' ? index.candidateSha256 : index.wasmSha256;
  if (candidate?.sha256 !== candidateSha) throw Error('Consumer candidate differs from the indexed build');
  if (offline && (report.engine?.offline !== true || report.engine?.wasm?.sha256 !== candidateSha ||
      !report.engine?.product?.startsWith('Chrome/') || !report.engine?.cache?.available ||
      ['core', 'history'].some(group => !(report.engine.cache[group]?.totalFiles > 0) ||
        report.engine.cache[group].cachedFiles !== report.engine.cache[group].totalFiles)))
    throw Error('Actual offline worker did not receive its pinned calculation engine');
  checkedBytes(root, candidate?.path ?? candidate?.executablePath, candidate?.sha256);
  const recordingFiles = new Set(planned.cases.map(row => row.recording.path));
  for (const [file, hash] of Object.entries(report.inputs ?? {})) {
    if (!recordingFiles.has(file)) checkedBytes(path.isAbsolute(file) ? source.checkout : root, file, hash);
  }
  const observedFile = checkedPath(dir, report.observations);
  // Each line is subsequently bound to the captured request/response digests independently.
  const streamHash = createHash('sha256');
  for await (const chunk of createReadStream(observedFile)) streamHash.update(chunk);
  if (streamHash.digest('hex') !== report.observationsSha256) throw Error('Consumer observations changed after collection');
  const rows = new Map(report.cases.map(row => [row.id, row]));
  if (rows.size !== report.cases.length || rows.size !== report.counts?.collected) throw Error('Consumer case set is incomplete');
  const boardOracle = boards.size ? await workbench.referenceWorkbench(source.path) : null;
  let lastFile, shard;
  const result = [];
  const lines = createInterface({ input: createReadStream(observedFile).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) {
    const raw = JSON.parse(line), row = rows.get(raw.id);
    if (!row || !rows.delete(raw.id)) throw Error('Unknown or repeated consumer observation');
    const info = boards.get(raw.id);
    let targets, equal, producedResult;
    if (info && boardOracle) {
      const oracle = boardOracle.get(info);
      if (sha256(raw.requestText) !== row.requestSha256 || !isDeepStrictEqual(oracle.input, JSON.parse(raw.requestText)) ||
          sha256(raw.referenceText) !== row.referenceSha256 || !isDeepStrictEqual(oracle.pan, JSON.parse(raw.referenceText))) throw Error('Workbench reference or input changed');
      if (raw.responseText != null && sha256(raw.responseText) !== row.candidateSha256) throw Error('Workbench response changed');
      equal = raw.responseText != null && isDeepStrictEqual(oracle.pan, JSON.parse(raw.responseText));
      targets = [info.obligationId, 'setting:fengshui/school/' + info.school];
      // An empty initial board verifies the selected setting's empty state. A
      // complete calculated pan is also required before crediting the result.
      producedResult = oracle.pan.available === true;
      targets.push('result:' + info.entry);
    } else {
      const item = plan.get(raw.id);
      if (!item || !consumer.compareConsumerObservation) throw Error('Consumer method has no reviewed replay comparison');
      if (item.recording.path !== lastFile) {
        lastFile = item.recording.path;
        shard = consumer.readReferenceShard(lastFile, item.recording.sha256, source.path);
      }
      const archived = consumer.referenceRow(shard, item);
      const oracle = ordered ? orderedTools.orderedReferenceRow(item, archived, ordered) : archived;
      if (offline && item.id !== planned.cases[result.length]?.id) throw Error('Offline worker calculation order differs');
      if (sequence && (row.sequenceIndex !== result.length || raw.sequenceIndex !== result.length ||
          item.sequenceIndex !== result.length || raw.referenceText !== oracle.decodedText ||
          raw.referenceHttpStatus !== oracle.httpStatus || !isDeepStrictEqual(row.recording, item.recording)))
        throw Error('Consumer original input, response or recorded order differs');
      if (row.sourceId !== item.sourceId || raw.referenceRequestText !== oracle.requestText ||
          row.referenceSha256 !== oracle.decodedSha256 || row.sourceRequestSha256 !== oracle.requestSha256 ||
          (raw.requestText != null && sha256(raw.requestText) !== row.requestSha256) ||
          (raw.responseText != null && sha256(raw.responseText) !== row.candidateSha256)) throw Error('Consumer input/source/result digest differs');
      let differences;
      if (raw.requestText != null && raw.responseText != null) differences = consumer.compareConsumerObservation({ lane: offline ? 'browser' : lane, item, row: oracle,
        observed: { requestText: raw.requestText, httpStatus: raw.httpStatus, decodedText: raw.responseText,
          ...(offline || lane === 'browser' ? { consumer: raw.consumer } : {}) } });
      equal = differences?.length === 0;
      targets = [transportTarget(lane, item)];
    }
    if ((row.status === 'passed') !== equal) throw Error('Consumer status and raw result differ for ' + row.id);
    result.push({ id: row.id, equal, partial: false, targets, producedResult, inputSha256: row.requestSha256,
      referenceSha256: row.referenceSha256, candidateSha256: row.candidateSha256 });
  }
  if (rows.size || (sequence || offline) && result.length !== planned.cases.length) throw Error('Missing raw consumer observations');
  if ((sequence || offline) && (report.status !== 'passed' || exitCode !== 0 || result.some(row => !row.equal))) {
    // Retain the whole sequence as a failed execution. An individually matching
    // suffix must not certify a case when its required preceding order failed.
    for (const row of result) row.partial = true;
  }
  return result;
}

async function readDesktopCases({ root, source, report, consumerPlan, byId }) {
  if (!consumerPlan || report.schema !== 'xuanyu-desktop-webview-ipc-v2' || !report.cleanupConfirmed ||
      !Array.isArray(report.consumerCases) || !Array.isArray(report.archiveCases) || !report.consumerCases.length) throw Error('Desktop IPC identity or complete evidence unavailable');
  checkedBytes(root, report.executable, report.sha256);
  const { desktop } = consumerPlan;
  const plan = await desktop.loadDesktopConsumerPlan(root);
  if (plan.referenceRevision !== source.referenceRevision) throw Error('Desktop calculation release changed');
  desktop.validateDesktopObservations(plan, report.consumerCases, report.archiveCases);
  const completeIds = new Set(report.consumerCases.filter(row => !desktop.isPartialDesktopObservation(row)).map(row => row.id));
  const cases = [...report.consumerCases.map(row => ({ id: row.id, targets: [row.targetId], equal: row.status === 'passed',
    partial: !completeIds.has(row.id),
    inputSha256: row.requestSha256, referenceSha256: row.referenceSha256, candidateSha256: row.replySha256 })),
  ...report.archiveCases.map(row => ({ id: row.id, targets: ['archive:tauri-recalculate'], equal: row.status === 'passed',
    partial: !completeIds.has(row.id.slice('archive/recalculate/'.length)), referenceSha256: row.referenceSha256 }))];
  for (const [id, rows] of Map.groupBy(cases, row => row.targets[0])) {
    const item = byId.get(id);
    if (item) item.caseIds = rows.map(row => row.id);
  }
  return cases;
}

function readSkillCases({ root, source, report, dir, runId, exitCode }) {
  if (report.status !== 'passed' || exitCode !== 0) throw Error('Skill run did not pass');
  verifySources(root, report.candidateSources);
  verifySources(source.path, report.referenceSources);
  const inputs = { checkout: source.checkout, reference: { sourceRoot: source.path,
    referenceRevision: source.referenceRevision, checkoutHead: source.checkoutHead } };
  const result = JSON.parse(execFileSync('python', ['-X', 'utf8', '-B', '-c', [
    'import json,sys',
    'from pathlib import Path',
    'from skill_pilot_cases import inventory',
    'from verify_technique_evidence import skill_result',
    'data=json.load(sys.stdin)',
    'print(json.dumps(skill_result(data["report"],inventory(),data["inputs"],sys.argv[2],Path(sys.argv[1]))))',
  ].join('\n'), dir, runId], { cwd: path.join(root, 'scripts/audit'), input: JSON.stringify({ report, inputs }), windowsHide: true,
    encoding: 'utf8', timeout: 90000, maxBuffer: 1024 * 1024 }));
  if (result.status !== 'passed') throw Error(result.reason || 'Skill captures did not pass');
  return report.techniques.flatMap(group => group.cases.map(row => ({
    id: row.id, inputSha256: row.inputSha256, referenceSha256: row.expectedSha256, candidateSha256: row.actualSha256,
    equal: true, partial: false, targets: ['skill:' + group.id],
  })));
}

export async function applyRunEvidence({ root, source, obligations, evidence, runId, candidateSha256, consumerPlan, historicalPlan, httpPlan, sourcePackChecks }) {
  const index = JSON.parse(readFileSync(evidence, 'utf8'));
  if (index.schemaVersion !== 1 || !runId || index.runId !== runId ||
      index.referenceRevision !== source.referenceRevision || !Array.isArray(index.reports)) throw Error('Invalid run or reference identity in evidence index');
  if (candidateSha256 !== undefined && index.candidateSha256 !== candidateSha256) {
    throw Error('Evidence index candidate SHA-256 differs from the requested candidate');
  }
  const base = path.dirname(path.resolve(evidence));
  const byId = new Map(obligations.map(item => [item.id, item])), matches = new Map();
  const observations = [], collectors = new Set();
  for (const receipt of index.reports) {
    const info = { collector: receipt.collector, path: receipt.path, sha256: receipt.sha256, ...emptyCounts() };
    observations.push(info);
    if (collectors.has(receipt.collector)) throw Error(`Duplicate collector in run: ${receipt.collector}`);
    collectors.add(receipt.collector);
    try {
      const file = checkedPath(base, receipt.path), dir = path.dirname(file);
      const report = JSON.parse(decoded(file, checkedBytes(base, receipt.path, receipt.sha256)));
      if (report.runId !== runId || !sourceMatches(report, source)) throw Error('Report run or active reference differs');
      if (!Number.isInteger(receipt.exitCode)) throw Error('Collector did not exit');
      const consumerSequence = /^(browser|wasm)-sequence:(.+)$/.exec(receipt.collector);
      const offline = receipt.collector === 'wasm-offline-worker';
      if (!consumerSequence && !offline && !['historical', 'source-packs', 'http-behaviors', 'browser', 'wasm', 'skill', 'desktop', 'chart-entries', 'workbench-choices', 'workbench-liuren'].includes(receipt.collector)) {
        info.reportedStatus = report.status ?? null;
        info.reason = 'Collector has its own validation gate. Its reported samples do not certify a catalogue behavior.';
        continue;
      }
      let cases;
      if (receipt.collector === 'chart-entries') {
        const { chartEntryEndpoint, loadChartEntryPlan, validateChartEntryReport } = await import('./lib/technique-chart-entries.mjs');
        const plan = await loadChartEntryPlan(root);
        cases = validateChartEntryReport(plan, report, { exitCode: receipt.exitCode, candidateSha256: index.candidateSha256 });
        for (const kind of plan.registered) {
          const item = byId.get(`runtime:${kind}/service`);
          if (item) {
            item.endpoint = chartEntryEndpoint;
            item.caseIds = cases.filter(row => row.targets.includes(item.id)).map(row => row.id);
          }
        }
        info.missingKinds = report.missingKinds;
      } else if (receipt.collector === 'workbench-choices') {
        const { validateWorkbenchChoiceReport } = await import('./lib/technique-workbench-choices.mjs');
        cases = validateWorkbenchChoiceReport({ root, source, report, directory: dir, runId, exitCode: receipt.exitCode });
      } else if (receipt.collector === 'workbench-liuren') {
        const { validateLiurenWorkbenchReport } = await import('./lib/technique-workbench-liuren.mjs');
        cases = await validateLiurenWorkbenchReport({ root, source, report, directory: dir, runId,
          exitCode: receipt.exitCode, candidateSha256: index.candidateSha256 });
        if (report.archive) {
          info.archive = {
            reopened: report.archive.length,
            refreshedMatches: report.archive.filter(row => row.equal).length,
            initialPublicationDifferences: report.archive.filter(row => row.initialPublicationDifferences.length).map(row => row.id),
          };
        }
      } else if (receipt.collector === 'desktop') {
        cases = await readDesktopCases({ root, source, report, consumerPlan, byId, index });
      } else if (consumerSequence || offline || ['browser', 'wasm'].includes(receipt.collector)) {
        cases = await readConsumerCases({ root, source, report, dir, lane: offline ? 'wasm' : consumerSequence?.[1] ?? receipt.collector,
          sequence: consumerSequence?.[2], offline, consumerPlan, index, exitCode: receipt.exitCode });
      } else if (receipt.collector === 'skill') {
        cases = readSkillCases({ root, source, report, dir, runId, exitCode: receipt.exitCode });
        for (const kind of report.techniques) {
          const item = byId.get('skill:' + kind.id);
          if (item) item.caseIds = cases.filter(row => row.targets.includes(item.id)).map(row => row.id);
        }
      } else {
        if (!Array.isArray(report.packs)) verifySources(root, report.candidateSources ?? report.candidate?.sources);
        if (receipt.collector === 'historical') cases = readHistoricalCases(report, dir, root, source, historicalPlan);
        else if (receipt.collector === 'http-behaviors') cases = await readHttpCases(report, dir, source, index, httpPlan);
        else cases = await readCases(report, dir, root, source, sourcePackChecks);
      }
      const seen = new Set();
      for (const row of cases) {
        if (typeof row.id !== 'string' || !row.id || seen.has(row.id)) throw Error(`Missing or duplicate case: ${row.id}`);
        seen.add(row.id);
      }
      for (const row of cases) {
        info.compared++;
        if (row.equal) info.matched++;
        else info.different++;
        if (row.partial) info.partial++;
        let linked = false;
        for (const id of row.targets) {
          const item = byId.get(id);
          const qualified = row.id.endsWith('/' + id) ? row.id.slice(0, -1 - id.length) : row.id;
          if (!item?.caseIds?.includes(qualified)) continue;
          if (!matches.has(id)) matches.set(id, []);
          const { targets, scopedTargets, ...observation } = row;
          // A complete check of a named projection certifies only the explicitly scoped
          // case. Its partial flag still prevents promotion of the parent HB.
          const coversNamedScope = item.dimension === 'historical-case' || scopedTargets?.includes(id);
          matches.get(id).push({ ...observation, partial: row.partial && !coversNamedScope,
            id: qualified, collector: receipt.collector });
          linked = true;
        }
        if (!linked) info.unlinked++;
      }
    } catch (error) {
      info.reason = error.message;
    }
  }
  for (const [id, rows] of matches) {
    const item = byId.get(id);
    if (item.status === 'blocked') continue;
    item.evidence = rows;
    if (rows.some(row => !row.equal)) item.status = 'failed';
    else if (item.caseIds.length && item.caseIds.every(caseId => rows.some(row => row.id === caseId && !row.partial)) &&
        (item.dimension !== 'result' || rows.some(row => row.producedResult))) item.status = 'verified';
  }
  return observations;
}
