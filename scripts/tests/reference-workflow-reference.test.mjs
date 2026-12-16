import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const stamp = '2026-11-17T00:00:00.000Z';
const jsonl = (events) => events.map((event) => JSON.stringify(event)).join('\n') + '\n';

// Synthetic tool fixtures only. These events are not reference-product evidence.
function recording({ status = 200, decodedText = '{"Result":{"rows":[{"id":"a"},{"id":"b"}]}}' } = {}) {
  const raw = Buffer.from('synthetic fetch bytes');
  const request = { method: 'POST', endpoint: '/jdn/date', body: { jdn: 2451545 }, bodyText: '{"jdn":2451545}' };
  const snap = { head: 'a'.repeat(40), trackedChangesUnderReference: [], sourceHashes: {}, artifactHashes: {}, workspaceEvidenceHashes: {} };
  return [
    { event: 'manifest', format: 'horosa-reference-final-jsonl-v1', createdUtc: stamp, complete: false,
      sourceBuildVerified: false, processArtifactIdentityVerified: false, endpointBase: 'http://127.0.0.1:9999',
      referenceSnapshotBefore: snap, inputHashes: {}, recorderSha256: 'a'.repeat(64),
      planned: { total: 1, jdn: 1, pcAnalysis: 0, astrology: 0 },
      cases: [{ suite: 'jdn', id: 'D1', original: null, request }] },
    { event: 'request-start', suite: 'jdn', id: 'D1', utc: stamp, request },
    { event: 'response', suite: 'jdn', id: 'D1', utc: stamp, httpStatus: status, statusText: 'fixture',
      responseHeaders: [], omittedResponseHeaderNames: [], rawBodyBase64: raw.toString('base64'), rawBodySha256: hash(raw),
      bodyByteSemantics: 'Fetch-delivered body after HTTP content decoding' },
    { event: 'decoded', suite: 'jdn', id: 'D1', utc: stamp, decodedText, decodedJson: JSON.parse(decodedText), decodeError: null },
    { event: 'completion', utc: stamp, planned: 1, started: 1, responded: 1, decoded: 1, errors: 0, complete: true,
      referenceSnapshotAfter: snap, referenceSnapshotUnchanged: true, snapshotError: null },
  ];
}

test('accepts a complete recording while preserving source and process association limitations', async () => {
  const { validateFinalRecording } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const text = jsonl(recording());
  const result = validateFinalRecording({ text, expectedSha256: hash(text) });
  assert.equal(result.ok, true);
  assert.equal(result.cases.length, 1);
  assert.equal(result.cases[0].httpStatus, 200);
  assert.equal(result.cases[0].decodedText, recording()[3].decodedText);
  assert.ok(result.limitations.includes('sourceBuildVerified=false'));
  assert.ok(result.limitations.includes('processArtifactIdentityVerified=false'));
  assert.equal(result.cases[0].status, 'recorded');
});

test('rejects missing or truncated completion, duplicate identities and raw-body tampering', async () => {
  const { validateFinalRecording } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const events = recording();
  const missingCompletion = jsonl(events.slice(0, -1));
  const truncatedCompletion = jsonl(events.slice(0, -1)) + '{"event":"completion"';
  const repeatedStart = jsonl([events[0], events[1], events[1], ...events.slice(2)]);
  const mismatchedIdentity = jsonl(events.map((event, i) => i === 2 ? { ...event, id: 'another' } : event));
  const badBody = jsonl(events.map((event, i) => i === 2 ? { ...event, rawBodyBase64: Buffer.from('tampered').toString('base64') } : event));
  const wrongFileHash = jsonl(events);
  for (const input of [
    { text: missingCompletion }, { text: truncatedCompletion }, { text: repeatedStart },
    { text: mismatchedIdentity }, { text: badBody }, { text: wrongFileHash, expectedSha256: '0'.repeat(64) },
  ]) {
    const result = validateFinalRecording(input);
    assert.equal(result.ok, false);
    assert.ok(result.issues.length > 0);
  }
});

test('records an HTTP error as an observation rather than inventing a passed comparison', async () => {
  const { validateFinalRecording } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const result = validateFinalRecording({ text: jsonl(recording({ status: 500 })) });
  assert.equal(result.ok, true);
  assert.equal(result.cases[0].httpStatus, 500);
  assert.equal(result.cases[0].status, 'recorded');
  assert.equal(result.cases[0].passed, undefined);
});

test('recording plan group counts must agree with each observed case while allowing subset plans', async () => {
  const { validateFinalRecording } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const events = recording();
  assert.equal(validateFinalRecording({ text: jsonl(events) }).ok, true);
  events[0].planned = { total: 1, jdn: 0, pcAnalysis: 1, astrology: 0 };
  const invalid = validateFinalRecording({ text: jsonl(events) });
  assert.equal(invalid.ok, false);
});

test('historical astrology recordings preserve Java provenance and validate BCE/shared subtotals', async () => {
  const { validateFinalRecording, validateCaseMapping } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const events = recording();
  for (const event of events.slice(1, 4)) event.suite = 'historical-astrology-old-input-to-java';
  events[0].cases[0].suite = 'historical-astrology-old-input-to-java';
  events[0].cases[0].original = { fixture: 'rust/astrostudycn/test-data/release-v312-bce-astrology.json', cacheRevisionCaptured: true };
  events[0].planned = { total: 1, jdn: 0, pcAnalysis: 0, astrology: 1, historicalBce: 1, historicalSharedAstrology: 0 };
  const valid = validateFinalRecording({ text: jsonl(events) });
  assert.equal(valid.ok, true, JSON.stringify(valid.issues));
  assert.equal(validateCaseMapping({ recordedCase: valid.cases[0], mapping: { sourceKind: 'java-direct', method: 'POST',
    endpoint: '/jdn/date', candidateEndpoint: '/api/v1/jdn/date' } }).ok, true);
  events[0].planned.historicalBce = 0;
  events[0].planned.historicalSharedAstrology = 1;
  assert.equal(validateFinalRecording({ text: jsonl(events) }).ok, false);
});

test('direct Java observations cannot be mapped to a PC BFF response', async () => {
  const { validateCaseMapping } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const result = validateCaseMapping({
    recordedCase: { suite: 'pc-analysis-original-params-to-java', sourceKind: 'java-direct', request: { method: 'POST', endpoint: '/astroextra/analysis' } },
    mapping: { sourceKind: 'pc-bff', method: 'POST', endpoint: '/api/v1/pc/operations', candidateEndpoint: '/api/v1/pc/operations' },
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.length > 0);
});

test('compares status, missing and null, and array order with an actionable difference path', async () => {
  const { compareFinalResponse } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const reference = { httpStatus: 200, decodedText: '{"Result":{"rows":[{"id":"a"},{"id":"b"}],"present":null}}' };
  const same = compareFinalResponse({ reference, candidate: {
    httpStatus: 200, decodedText: '{"Result":{"present":null,"rows":[{"id":"a"},{"id":"b"}]}}',
  } });
  assert.equal(same.ok, true);

  for (const [candidate, path] of [
    [{ httpStatus: 503, decodedText: reference.decodedText }, '/$status'],
    [{ httpStatus: 200, decodedText: '{"Result":{"rows":[{"id":"b"},{"id":"a"}],"present":null}}' }, '/Result/rows/0/id'],
    [{ httpStatus: 200, decodedText: '{"Result":{"rows":[{"id":"a"},{"id":"b"}]}}' }, '/Result/present'],
  ]) {
    const result = compareFinalResponse({ reference, candidate });
    assert.equal(result.ok, false);
    assert.ok(result.differences.some((item) => item.path === path), JSON.stringify(result));
  }
});

test('does not collapse distinct JSON numbers outside JavaScript safe integer precision', async () => {
  const { compareFinalResponse, validateFinalRecording } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const decodedText = '{"n":9007199254740993}';
  const recorded = validateFinalRecording({ text: jsonl(recording({ decodedText })) });
  assert.equal(recorded.ok, true);
  assert.equal(recorded.cases[0].decodedText, decodedText);
  const result = compareFinalResponse({ reference: { httpStatus: 200, decodedText },
    candidate: { httpStatus: 200, decodedText: '{"n":9007199254740992}' } });
  assert.equal(result.ok, false);
  assert.ok(result.differences.some((item) => item.path === '/n'));
});

test('replays the recorded request over real loopback HTTP and compares the complete response', async (t) => {
  const { runFinalReplay } = await import('../reference-test-workflow/adapters/reference-replay.mjs');
  let seen = null;
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    seen = { method: request.method, url: request.url, body: Buffer.concat(chunks).toString('utf8') };
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end('{"Result":{"rows":[{"id":"a"},{"id":"b"}]}}');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const result = await runFinalReplay({ text: jsonl(recording()), candidateOrigin: origin, mappings: [
    { suite: 'jdn', id: 'D1', sourceKind: 'java-direct', method: 'POST', endpoint: '/jdn/date', candidateEndpoint: '/api/v1/jdn/date' },
  ] });
  assert.equal(result.status, 'passed', JSON.stringify(result));
  assert.deepEqual(result.counts, { collected: 1, passed: 1, failed: 0, skipped: 0, todo: 0, cancelled: 0 });
  assert.deepEqual(seen, { method: 'POST', url: '/api/v1/jdn/date', body: '{"jdn":2451545}' });
  assert.ok(result.limitations.includes('sourceBuildVerified=false'));
});

test('explicit case selection replays only recorded cases and reports its exact scope', async (t) => {
  const { runFinalReplay } = await import('../reference-test-workflow/adapters/reference-replay.mjs');
  const events = recording();
  const second = events.slice(1, 4).map(event => ({ ...event, id: 'D2' }));
  events[0].cases.push({ ...events[0].cases[0], id: 'D2' });
  events[0].planned = { total: 2, jdn: 2, pcAnalysis: 0, astrology: 0 };
  events[4] = { ...events[4], planned: 2, started: 2, responded: 2, decoded: 2 };
  const text = jsonl([...events.slice(0, 4), ...second, events[4]]);
  let requests = 0;
  const server = createServer((_request, response) => { requests++; response.end(events[3].decodedText); });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const args = { text, candidateOrigin: `http://127.0.0.1:${server.address().port}`,
    mappings: [{ suite: 'jdn', id: 'D1', sourceKind: 'java-direct', method: 'POST',
      endpoint: '/jdn/date', candidateEndpoint: '/api/v1/jdn/date' }] };
  const selected = await runFinalReplay({ ...args, selectedCases: [{ suite: 'jdn', id: 'D1' }] });
  assert.equal(selected.status, 'passed', JSON.stringify(selected));
  assert.equal(selected.counts.collected, 1);
  assert.deepEqual(selected.cases.map(item => [item.suite, item.id, item.sourceKind]), [['jdn', 'D1', 'java-direct']]);
  assert.equal(requests, 1);
  for (const selection of [[{ suite: 'jdn', id: 'unknown' }], [{ suite: 'jdn', id: 'D1' }, { suite: 'jdn', id: 'D1' }], []]) {
    assert.notEqual((await runFinalReplay({ ...args, selectedCases: selection })).status, 'passed');
  }
  assert.equal(requests, 1);
});

test('typed PC operations preserve original JSON bytes and compare both envelope and full Java response', async (t) => {
  const { runFinalReplay } = await import('../reference-test-workflow/adapters/reference-replay.mjs');
  const params = '{"n":9007199254740993,"s":"001","nullValue":null,"values":[1,"1",false]}';
  const recordedResponse = '{"ResultCode":0,"Result":{"n":9007199254740993,"rows":["a","b"],"empty":null}}';
  let mode = 'ok', seen = [], requests = 0;
  const server = createServer(async (request, response) => {
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString('utf8'); seen.push(body); requests++;
    const operation = body.includes('"operation":"astro.chart"') ? 'astro.chart' : 'astro.analysis';
    const echoed = mode === 'input' ? params.replace('9007199254740993', '9007199254740992') : params;
    const inner = mode === 'response' ? recordedResponse.replace('["a","b"]', '["b","a"]') : recordedResponse;
    const timestamp = mode === 'timestamp' ? 'invalid' : '2026-11-17T00:00:00.000Z';
    const version = mode === 'version' ? '2' : '1';
    const core = mode === 'core' ? 'other' : 'xuanyu-rust-pc-0.3';
    const extra = mode === 'extra' ? ',"extra":true' : '';
    response.writeHead(mode === 'status' ? 503 : 200, { 'content-type': 'application/json' });
    response.end(`{"version":${version},"operation":"${operation}","input":${echoed},"response":${inner},` +
      `"coreVersion":"${core}","receivedAt":"${timestamp}"${extra}}`);
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const candidateOrigin = `http://127.0.0.1:${server.address().port}`;
  function prepare(suite, endpoint, operation) {
    const events = recording({ decodedText: recordedResponse });
    const request = { method: 'POST', endpoint, body: JSON.parse(params), bodyText: params };
    events[0].cases[0] = { suite, id: 'D1', original: null, request };
    events[0].planned = { total: 1, jdn: 0, pcAnalysis: operation === 'astro.analysis' ? 1 : 0,
      astrology: operation === 'astro.chart' ? 1 : 0 };
    events[1] = { ...events[1], suite, request };
    events[2] = { ...events[2], suite }; events[3] = { ...events[3], suite };
    const mappings = [{ suite, id: 'D1', sourceKind: 'java-direct', method: 'POST', endpoint,
      candidateEndpoint: '/api/v1/pc/operations', adapter: 'pc-operation-v1', operation, coreVersion: 'xuanyu-rust-pc-0.3' }];
    const mappingBytes = Buffer.from(JSON.stringify(mappings));
    return { text: jsonl(events), candidateOrigin, mappings, mappingBytes, expectedMappingSha256: hash(mappingBytes) };
  }
  const chart = prepare('astrology-old-input-to-java', '/chart', 'astro.chart');
  const analysis = prepare('pc-analysis-original-params-to-java', '/astroextra/analysis', 'astro.analysis');
  for (const [args, operation] of [[chart, 'astro.chart'], [analysis, 'astro.analysis']]) {
    const result = await runFinalReplay(args);
    assert.equal(result.status, 'passed', JSON.stringify(result));
    assert.deepEqual(result.counts, { collected: 1, passed: 1, failed: 0, skipped: 0, todo: 0, cancelled: 0 });
    assert.equal(result.cases[0].sourceKind, 'java-direct');
    assert.equal(result.cases[0].candidateAdapter, 'pc-operation-v1');
    const expectedBody = `{"version":1,"operation":"${operation}","params":${params}}`;
    assert.equal(seen.at(-1), expectedBody);
    assert.equal(result.cases[0].candidateRequestSha256, hash(expectedBody));
  }
  for (const [variant, path] of [['status', '/$status'], ['input', '/input/n'], ['response', '/response/Result/rows/0'],
    ['version', '/version'], ['core', '/coreVersion'], ['timestamp', '/receivedAt'], ['extra', '/extra']]) {
    mode = variant;
    const result = await runFinalReplay(chart);
    assert.equal(result.status, 'failed', `${variant}: ${JSON.stringify(result)}`);
    assert.ok(result.cases[0].differences.some(diff => diff.path === path), `${variant}: ${JSON.stringify(result)}`);
  }
  mode = 'ok';
  const baseline = requests;
  const badMapping = [{ ...chart.mappings[0], operation: 'astro.analysis' }], badBytes = Buffer.from(JSON.stringify(badMapping));
  assert.notEqual((await runFinalReplay({ ...chart, mappings: badMapping, mappingBytes: badBytes,
    expectedMappingSha256: hash(badBytes) })).status, 'passed');
  assert.notEqual((await runFinalReplay({ ...chart, expectedMappingSha256: '0'.repeat(64) })).status, 'passed');
  assert.notEqual((await runFinalReplay({ ...chart, mappingBytes: Buffer.from('[]') })).status, 'passed');
  const failedEvents = jsonl(chart.text.trimEnd().split('\n').map(line => JSON.parse(line))
    .map(event => event.event === 'response' ? { ...event, httpStatus: 500 } : event));
  assert.notEqual((await runFinalReplay({ ...chart, text: failedEvents })).status, 'passed');
  assert.equal(requests, baseline, 'unreviewed mappings or an incompatible reference must not be sent');
});

test('a separately captured PC BFF case retains its source identity', async () => {
  const { validateFinalRecording, validateCaseMapping } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const events = recording();
  events[0].referenceKind = 'pc-bff';
  events[0].planned = { total: 1, jdn: 0, pcAnalysis: 1, astrology: 0 };
  events[0].cases[0].suite = 'pc-analysis-bff';
  for (const event of events.slice(1, 4)) event.suite = 'pc-analysis-bff';
  const result = validateFinalRecording({ text: jsonl(events) });
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  assert.equal(result.cases[0].sourceKind, 'pc-bff');
  assert.equal(validateCaseMapping({ recordedCase: result.cases[0], mapping: { sourceKind: 'pc-bff', method: 'POST',
    endpoint: '/jdn/date', candidateEndpoint: '/api/v1/pc/operations' } }).ok, true);
  delete events[0].referenceKind;
  assert.equal(validateFinalRecording({ text: jsonl(events) }).ok, false);
});

test('unmapped or incomplete final recordings never trigger a candidate request', async (t) => {
  const { runFinalReplay } = await import('../reference-test-workflow/adapters/reference-replay.mjs');
  let requests = 0;
  const server = createServer((_request, response) => { requests++; response.end('{}'); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const mapping = [{ suite: 'jdn', id: 'D1', sourceKind: 'pc-bff', method: 'POST', endpoint: '/jdn/date', candidateEndpoint: '/api/v1/jdn/date' }];
  const unmapped = await runFinalReplay({ text: jsonl(recording()), candidateOrigin: origin, mappings: mapping });
  assert.notEqual(unmapped.status, 'passed');
  const incomplete = await runFinalReplay({ text: jsonl(recording().slice(0, -1)), candidateOrigin: origin, mappings: [] });
  assert.notEqual(incomplete.status, 'passed');
  assert.equal(requests, 0);
});

test('loads plain and gzip recordings with independent container and decoded content hashes', async (t) => {
  const { readFinalRecording } = await import('../reference-test-workflow/adapters/reference-replay.mjs');
  const directory = mkdtempSync(join(tmpdir(), 'xuanyu-reference-gzip-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const bytes = Buffer.from(jsonl(recording({ decodedText: '{"n":9007199254740993}' })));
  const compressed = gzipSync(bytes);
  const plain = join(directory, 'record.jsonl'), gzip = join(directory, 'record.jsonl.gz');
  writeFileSync(plain, bytes); writeFileSync(gzip, compressed);
  for (const [path, raw] of [[plain, bytes], [gzip, compressed]]) {
    const result = readFinalRecording({ path, expectedFileSha256: hash(raw), expectedContentSha256: hash(bytes) });
    assert.equal(result.fileSha256, hash(raw));
    assert.equal(result.contentSha256, hash(bytes));
    assert.deepEqual(result.text, bytes);
  }
  assert.throws(() => readFinalRecording({ path: gzip, expectedFileSha256: '0'.repeat(64) }), /hash/i);
  assert.throws(() => readFinalRecording({ path: gzip, expectedContentSha256: '0'.repeat(64) }), /hash/i);
});

test('the checked-in JDN mapping covers each recorded Java request and no PC-shaped input', async () => {
  const { validateFinalRecording, validateCaseMapping } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const bytes = readFileSync('rust/xuanyu-contract/test-data/reference-final-jdn-pc-analysis-astrology.jsonl');
  const recorded = validateFinalRecording({ text: bytes, expectedSha256: '2c4beb72aaf8eefe87434f1ca1b66164aa0855a56e76ea3081e3f8fd04661701' });
  assert.equal(recorded.ok, true, JSON.stringify(recorded.issues));
  const mappings = JSON.parse(readFileSync('scripts/reference-test-workflow/mappings/jdn-java.json', 'utf8'));
  const jdn = recorded.cases.filter(item => item.suite === 'jdn');
  assert.equal(jdn.length, 13);
  assert.equal(mappings.length, jdn.length);
  assert.equal(new Set(mappings.map(item => item.id)).size, jdn.length);
  for (const item of jdn) {
    const mapping = mappings.find(row => row.id === item.id && row.suite === item.suite);
    assert.ok(validateCaseMapping({ recordedCase: item, mapping }).ok, item.id);
    assert.equal(mapping.candidateEndpoint, `/api/v1${item.request.endpoint}`);
  }
  assert.ok(mappings.every(item => item.suite === 'jdn'));
});
