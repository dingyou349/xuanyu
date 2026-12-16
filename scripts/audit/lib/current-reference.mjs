// Preserve the original call order even when reference recording and local calculation overlap.
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { postJson } from './technique-http.mjs';
import { comparisonPolicySha256, replayTechniqueCases, techniqueCandidateRequest } from '../../reference-test-workflow/adapters/technique-replay.mjs';

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const name = index => 'responses/' + String(index).padStart(5, '0') + '.json.gz';
function requireValue(condition, message) {
  if (!condition) throw Error(message);
}
function pinned(relative, digest) {
  const file = realpathSync(path.resolve(root, relative));
  const rel = path.relative(root, file);
  requireValue(!path.isAbsolute(rel) && !rel.startsWith('..') && !rel.split(path.sep).includes('.data'), 'Invalid seed path');
  const data = readFileSync(file);
  requireValue(sha(data) === digest, 'Changed input ' + relative);
  return JSON.parse(file.endsWith('.gz') ? gunzipSync(data) : data);
}
export function requestOnly(entry, item, lookup, revision) {
  let text = item.requestText;
  if (item.recording) {
    const ref = item.recording;
    const { meta, cases } = lookup(ref);
    const row = cases[ref.index];
    requireValue(meta.referenceRevision === revision && meta.complete === true && meta.faults === 0 &&
      meta.source === entry.referenceKind && row.id === ref.id && row.endpoint === entry.referenceEndpoint &&
      row.requestSha256 === item.formalRequestSha256, 'Request binding changed');
    text = row.requestText;
  }
  requireValue(typeof text === 'string' && sha(text) === (item.formalRequestSha256 ?? item.requestSha256),
    'Missing or corrupt request ' + item.id);
  return techniqueCandidateRequest(entry.candidate, text);
}
export async function capture({ plan, output, coverage, send }) {
  mkdirSync(path.join(output, 'responses'));
  let cached, previous;
  const lookup = ref => {
    const key = JSON.stringify([ref.path, ref.sha256]);
    if (previous !== key) {
      cached = pinned(ref.path, ref.sha256);
      previous = key;
    }
    return cached;
  };
  const log = openSync(path.join(output, 'observations.jsonl'), 'wx');
  let index = 0;
  try {
    for (const entry of coverage.entries) for (const item of entry.cases) {
      const request = requestOnly(entry, item, lookup, plan.seedRevision);
      const start = performance.now();
      const response = await send(request);
      const elapsedMs = Math.round((performance.now() - start) * 100) / 100;
      const data = gzipSync(response.decodedText, { level: 1 });
      requireValue(response.requestSha256 === sha(request.requestText) && response.decodedSha256 === sha(response.decodedText),
        'Request or response bytes changed');
      const row = { index, fullIndex: index, sourceId: entry.sourceId, caseId: item.id,
        endpoint: entry.referenceEndpoint, kind: entry.referenceKind, candidateEndpoint: request.endpoint,
        requestSha256: item.formalRequestSha256 ?? item.requestSha256, candidateRequestSha256: response.requestSha256,
        comparisonSha256: comparisonPolicySha256(item.comparison), httpStatus: response.httpStatus,
        decodedSha256: response.decodedSha256, evidence: name(index), evidenceSha256: sha(data), elapsedMs };
      writeFileSync(path.join(output, row.evidence), data, { flag: 'wx' });
      writeSync(log, JSON.stringify(row) + '\n');
      if (++index % 200 === 0) console.log(index, '/', plan.cases);
    }
    requireValue(index === plan.cases && index > 0, 'Incomplete ordered candidate run');
  } finally { closeSync(log); }
}

export async function replayCaptured({ output, coverage, audited, plan, identity }) {
  const log = readFileSync(path.join(output, 'observations.jsonl'));
  requireValue(sha(log) === identity.observationsSha256, 'Candidate log changed');
  const rows = log.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
  const order = coverage.entries.flatMap(entry => entry.cases.map(item => [entry, item]));
  requireValue(order.length === rows.length && order.length === plan.cases, 'Candidate count changed');
  let index = 0;
  const replay = await replayTechniqueCases({ coverage, audited, readFile: file => readFileSync(path.join(root, file)),
    send: async ({ endpoint, requestText }) => {
      const [entry, item] = order[index], row = rows[index];
      requireValue(row.index === index && row.fullIndex === index && row.sourceId === entry.sourceId &&
        row.caseId === item.id && row.kind === entry.referenceKind && row.endpoint === entry.referenceEndpoint &&
        row.candidateEndpoint === endpoint && row.candidateRequestSha256 === sha(requestText) &&
        row.requestSha256 === item.formalRequestSha256 && row.evidence === name(index) &&
        row.comparisonSha256 === comparisonPolicySha256(item.comparison), 'Candidate order or input differs at ' + index);
      const data = readFileSync(path.join(output, name(index++)));
      const decodedText = gunzipSync(data).toString('utf8');
      requireValue(sha(data) === row.evidenceSha256 && sha(decodedText) === row.decodedSha256, 'Candidate response changed');
      return { httpStatus: row.httpStatus, decodedText };
    }, onCandidate: ({ index }) => rows[index].evidence });
  for (const [i, row] of replay.cases.entries()) row.elapsedMs = rows[i].elapsedMs;
  return replay;
}

async function main() {
  const [action, directory, run, origin] = process.argv.slice(2);
  const folder = realpathSync(directory), output = realpathSync(path.resolve(folder, run));
  requireValue(folder.startsWith(path.join(root, 'target') + path.sep) && path.dirname(output) === folder, 'Invalid evidence folder');
  const bytes = readFileSync(path.join(folder, 'plan.json')), plan = JSON.parse(bytes);
  if (action === 'capture') {
    const coverage = pinned(plan.seedCoverage, plan.seedCoverageSha256);
    return capture({ plan, output, coverage, send: request => postJson({ origin, ...request, timeoutMs: 600000 }) });
  }
  requireValue(action === 'verify', 'Use capture or verify');
  const identity = JSON.parse(readFileSync(path.join(output, 'identity.json')));
  requireValue(identity.complete && identity.planSha256 === sha(bytes) && identity.referenceRevision === plan.referenceRevision,
    'Candidate belongs to a different run');
  const audited = JSON.parse(readFileSync(path.join(output, 'audit.json')));
  const coverage = pinned(path.relative(root, path.join(folder, 'projected/coverage.json')), audited.coverageSha256);
  const result = await replayCaptured({ output, coverage, audited, plan, identity });
  writeFileSync(path.join(output, 'comparison.json'), JSON.stringify(result) + '\n', { flag: 'wx' });
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) await main();
