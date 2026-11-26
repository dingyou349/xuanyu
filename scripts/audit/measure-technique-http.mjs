import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { postJson } from './lib/technique-http.mjs';
import { compareFinalResponse } from '../reference-test-workflow/adapters/reference-final.mjs';

// A targeted diagnostic uses the same captures and comparison policy as the
// full reference gate. Its results cover only the explicitly selected cases.
const { values } = parseArgs({ options: {
  origin: { type: 'string' },
  endpoint: { type: 'string', multiple: true },
  case: { type: 'string', multiple: true, default: [] },
  samples: { type: 'string', default: '1' },
} });
const origin = new URL(values.origin ?? 'about:blank');
if (origin.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(origin.hostname) ||
    !origin.port || origin.href !== `${origin.origin}/` || !values.endpoint?.length) {
  throw Error('Use --origin http://127.0.0.1:PORT --endpoint /REFERENCE_ENDPOINT against an isolated candidate');
}
const samples = Number(values.samples);
if (!Number.isInteger(samples) || samples < 1 || samples > 20) throw Error('--samples must be from 1 to 20');

const root = fileURLToPath(new URL('../../', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const coverageBytes = readFileSync(path.join(root, 'docs/verification/reference-technique-coverage.json'));
const coverage = JSON.parse(coverageBytes);
const entries = coverage.entries.filter(entry => values.endpoint.includes(entry.referenceEndpoint));
const selections = entries.flatMap(entry => entry.cases
  .filter(item => !values.case.length || values.case.includes(item.id))
  .map(item => ({ entry, item })));
if (values.endpoint.some(endpoint => !selections.some(({ entry }) => entry.referenceEndpoint === endpoint)) ||
    values.case.some(id => !selections.some(({ item }) => item.id === id))) {
  throw Error('At least one requested endpoint or case is absent from the coverage manifest selection');
}

const fixtureDirectory = realpathSync(path.join(root, 'rust/horosa-contract/test-data'));
let lastFixturePath, lastFixture;
function referenceCapture(entry, item) {
  const fixturePath = realpathSync(path.resolve(root, item.recording.path));
  const relative = path.relative(fixtureDirectory, fixturePath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw Error('Reference capture escapes its fixture directory');
  if (lastFixturePath !== fixturePath) {
    const bytes = readFileSync(fixturePath);
    lastFixture = { digest: sha(bytes), cases: JSON.parse(fixturePath.endsWith('.gz') ? gunzipSync(bytes) : bytes).cases };
    lastFixturePath = fixturePath;
  }
  const reference = lastFixture.cases[item.recording.index];
  if (lastFixture.digest !== item.recording.sha256 || reference?.id !== item.recording.id ||
      reference.endpoint !== entry.referenceEndpoint || sha(reference.requestText) !== reference.requestSha256 ||
      sha(reference.decodedText) !== reference.decodedSha256) {
    throw Error(`Capture identity mismatch for ${item.id}`);
  }
  return reference;
}

const versionResponse = await fetch(new URL('/api/v1/version', origin), { signal: AbortSignal.timeout(5000) });
if (!versionResponse.ok) throw Error(`Candidate version returned HTTP ${versionResponse.status}`);
const backendVersion = await versionResponse.json();
if (backendVersion.coreVersion !== 'rust-engine') throw Error('Expected native Rust calculation service');
const cases = [];
for (const { entry, item } of selections) {
  const reference = referenceCapture(entry, item);
  let endpoint, requestText;
  if (entry.candidate.adapter === 'native-endpoint') {
    endpoint = '/api/v1/predict/native';
    requestText = '{"endpoint":' + JSON.stringify(entry.candidate.endpoint) + ',"params":' + reference.requestText + '}';
  } else if (entry.candidate.adapter === 'direct-http') {
    endpoint = entry.candidate.endpoint;
    requestText = reference.requestText;
  } else {
    throw Error(`Unsupported candidate adapter ${entry.candidate.adapter}`);
  }
  const observations = [];
  for (let sample = 1; sample <= samples; sample++) {
    const start = performance.now();
    try {
      const candidate = await postJson({ origin: origin.origin, endpoint, requestText, timeoutMs: 30000 });
      const elapsedMs = Math.round((performance.now() - start) * 100) / 100;
      const comparison = compareFinalResponse({ reference, candidate, comparison: item.comparison });
      observations.push({ sample, elapsedMs, status: candidate.httpStatus, ok: comparison.ok,
        responseSha256: candidate.decodedSha256,
        differences: comparison.differences.map(({ path, reason }) => ({ path, reason })) });
    } catch (error) {
      observations.push({ sample, elapsedMs: null, status: null, ok: false, error: error.message });
    }
  }
  const ordered = observations.filter(item => item.ok).map(item => item.elapsedMs).sort((a, b) => a - b);
  const middle = (ordered.length - 1) / 2;
  const medianMs = ordered.length ? (ordered[Math.floor(middle)] + ordered[Math.ceil(middle)]) / 2 : null;
  cases.push({ sourceId: entry.sourceId, endpoint: entry.referenceEndpoint, id: item.id,
    capturedStatus: reference.httpStatus, requestSha256: reference.requestSha256,
    referenceResponseSha256: reference.decodedSha256, medianMs, observations });
}
const passed = cases.filter(item => item.observations.every(observation => observation.ok)).length;
console.log(JSON.stringify({ version: 1, scope: 'selected-http-cases', backendVersion,
  coverageSha256: sha(coverageBytes), passed, failed: cases.length - passed, samples, cases }, null, 2));
if (passed !== cases.length) process.exitCode = 1;
