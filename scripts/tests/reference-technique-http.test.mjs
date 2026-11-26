import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { postJson, recordBatch } from '../audit/lib/technique-http.mjs';
import { compareFinalResponse } from '../reference-test-workflow/adapters/reference-final.mjs';
import { replayTechniqueCases } from '../reference-test-workflow/adapters/technique-replay.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
async function server(t, handler) {
  const app = http.createServer(handler);
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => app.close(resolve)));
  return `http://127.0.0.1:${app.address().port}`;
}

test('HTTP capture retains exact request bytes, failure status and decoded response', async t => {
  const input = '{ "n":9007199254740993,"label":"冬至" }';
  const output = '{"error":"invalid", "n":9007199254740993}';
  let received;
  const origin = await server(t, async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    received = Buffer.concat(chunks).toString('utf8');
    res.writeHead(422, { 'content-type': 'application/json' }); res.end(output);
  });
  const row = await postJson({ origin, endpoint: '/sample', requestText: input });
  assert.equal(received, input);
  assert.equal(row.httpStatus, 422);
  assert.equal(row.requestSha256, sha(input));
  assert.equal(row.decodedText, output);
  assert.equal(row.decodedSha256, sha(output));
  assert.equal(Buffer.from(row.rawBodyBase64, 'base64').toString(), output);
  assert.equal(row.rawBodySha256, sha(output));
});

test('raw encrypted bytes remain distinct from decoded JSON and redirects are not followed', async t => {
  let escaped = false;
  const origin = await server(t, (req, res) => {
    if (req.url === '/target') escaped = true;
    res.writeHead(302, { encrypted: '1', location: '/target' }); res.end('wire-data');
  });
  const row = await postJson({ origin, endpoint: '/source', requestText: '{}',
    decode: (text, headers) => headers.encrypted === '1' && text === 'wire-data' ? '{"ok":true}' : text });
  assert.equal(row.httpStatus, 302);
  assert.equal(escaped, false);
  assert.equal(row.rawBodySha256, sha('wire-data'));
  assert.equal(row.decodedText, '{"ok":true}');
});

test('capture refuses non-loopback origins and endpoint escapes before sending', async () => {
  for (const [origin, endpoint] of [['https://example.com', '/test'], ['http://127.0.0.1:80', '//example.com'],
    ['http://127.0.0.1:80', '/test?x=1'], ['http://127.0.0.1:80', '/a/../test']]) {
    await assert.rejects(postJson({ origin, endpoint, requestText: '{}' }), /loopback|endpoint/);
  }
});

test('recording does not mark non-JSON observations, interrupted calls or changed snapshots complete', async () => {
  const cases = [{ id: 'one', endpoint: '/test', requestText: '{}' }];
  const valid = { httpStatus: 200, decodedText: '{"value":1}' };
  const stable = { sources: { a: 'hash' }, runtime: { pid: 3 }, inputs: { b: 'hash' } };
  const ok = await recordBatch({ cases, capture: async () => valid, snapshot: async () => stable });
  assert.equal(ok.meta.complete, true);
  const broken = await recordBatch({ cases, capture: async () => ({ ...valid, decodedText: '<html>bad</html>' }), snapshot: async () => stable });
  assert.equal(broken.meta.complete, false);
  assert.equal(broken.meta.faults, 1);
  let snapshots = 0;
  const changed = await recordBatch({ cases, capture: async () => valid,
    snapshot: async () => ({ ...stable, inputs: { b: String(snapshots++) } }) });
  assert.equal(changed.meta.complete, false);
  assert.equal(changed.meta.inputsUnchanged, false);
  const failed = await recordBatch({ cases, capture: async () => { throw Error('connection lost'); }, snapshot: async () => stable });
  assert.equal(failed.meta.complete, false);
  assert.match(failed.cases[0].recordingError, /connection lost/);
});

test('full subtree comparison preserves numeric tokens, order and missing fields', () => {
  const comparison = { referencePointer: '', candidatePointer: '/Result', excludedPointers: [] };
  const reference = { httpStatus: 200, decodedText: '{"n":9007199254740993,"list":[1,2]}' };
  const response = body => ({ httpStatus: 200, decodedText: body });
  assert.equal(compareFinalResponse({ reference, candidate: response('{"Result":{"n":9007199254740993,"list":[1,2]}}'), comparison }).ok, true);
  for (const body of ['{"Result":{"n":9007199254740992,"list":[1,2]}}',
    '{"Result":{"n":9007199254740993,"list":[2,1]}}', '{"Result":{"n":9007199254740993}}']) {
    assert.equal(compareFinalResponse({ reference, candidate: response(body), comparison }).ok, false);
  }
});

test('India rectification duration is validated before its measured value is omitted', () => {
  const reference = { httpStatus: 200, decodedText: '{"available":true,"elapsedMs":5.4,"samples":[{"score":1}]}' };
  const response = value => ({ httpStatus: 200, decodedText: '{"Result":'+value+'}' });
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    candidatePointer: '/Result', excludedPointers: [],
    measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/elapsedMs' } };
  assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":0.2,"samples":[{"score":1}]}'), comparison }).ok, true);
  assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":0.2,"samples":[{"score":1}]}'),
    comparison: { ...comparison, measurement: undefined } }).ok, false);
  for (const value of ['null', '"5.4"', '-0.1', '1e400']) {
    assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":'+value+',"samples":[{"score":1}]}'), comparison }).ok, false);
  }
  for (const value of ['{"available":true,"samples":[{"score":1}]}',
    '{"available":true,"elapsedMs":0.2,"samples":[{"score":1.0000000000000001}]}',
    '{"available":true,"elapsedMs":0.2,"samples":[]}']) {
    assert.equal(compareFinalResponse({ reference, candidate: response(value), comparison }).ok, false);
  }
  assert.equal(compareFinalResponse({ reference: { ...reference, decodedText: '{"elapsedMs":null}' },
    candidate: response('{"elapsedMs":0.2}'), comparison }).ok, false);
  assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":5.4,"samples":[{"score":1}]}'),
    comparison: { ...comparison, measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/samples' } } }).ok, false);
  const javaReference = { httpStatus: 200, decodedText: '{"ResultCode":0,"Result":{"elapsedMs":5.4,"available":true}}' };
  assert.equal(compareFinalResponse({ reference: javaReference,
    candidate: { httpStatus: 200, decodedText: '{"ResultCode":0,"Result":{"elapsedMs":0,"available":true}}' },
    comparison: { ...comparison, candidatePointer: '', measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/Result/elapsedMs' } } }).ok, true);
});

test('technique replay sends the recorded request and binds both responses to the audited case', async t => {
  let received;
  const origin = await server(t, async (req, res) => {
    let text = ''; for await (const chunk of req) text += chunk;
    received = text;
    res.end('{"ResultCode":0,"Result":{"n":9007199254740993}}');
  });
  const requestText = '{"n":9007199254740993}', decodedText = '{"n":9007199254740993}';
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '', candidatePointer: '/Result', excludedPointers: [] };
  const row = { id: 'recorded', endpoint: '/sample', requestText, requestSha256: sha(requestText), decodedText, decodedSha256: sha(decodedText), httpStatus: 200 };
  const bytes = Buffer.from(JSON.stringify({ cases: [row] }));
  const coverage = { entries: [{ sourceId: 'source', candidate: { adapter: 'native-endpoint', endpoint: 'sample' },
    cases: [{ id: 'case', comparison, recording: { path: 'source.json', sha256: sha(bytes), index: 0, id: 'recorded' } }] }] };
  const expected = { sourceId: 'source', id: 'case', requestSha256: sha(requestText), referenceSha256: sha(decodedText),
    comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) };
  const audited = { ok: true, issues: [], expectedCases: [expected] };
  const result = await replayTechniqueCases({ origin, coverage, audited, readFile: () => bytes });
  assert.equal(received, '{"endpoint":"sample","params":'+requestText+'}');
  assert.equal(result.cases[0].status, 'passed');
  assert.ok(Number.isFinite(result.cases[0].elapsedMs) && result.cases[0].elapsedMs >= 0);
  assert.equal(result.cases[0].requestSha256, sha(requestText));
  assert.equal(result.cases[0].referenceSha256, sha(decodedText));
  assert.equal(result.counts.passed, 1);
  let sent = false;
  const rejected = await replayTechniqueCases({ origin, coverage, audited, readFile: () => Buffer.from('{}'),
    send: async () => { sent = true; } });
  assert.equal(rejected.status, 'invalid');
  assert.equal(sent, false);
});

test('replay binds the complete nested duration policy before sending', async () => {
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    candidatePointer: '/Result', excludedPointers: [],
    measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/elapsedMs' } };
  const row = { id: 'scan', endpoint: '/india/rectify', requestText: '{}',
    decodedText: '{"available":true,"elapsedMs":1}', httpStatus: 200 };
  const bytes = Buffer.from(JSON.stringify({ cases: [row] }));
  const coverage = { entries: [{ sourceId: 'IndiaAstroSrv.rectify',
    candidate: { adapter: 'native-endpoint', endpoint: 'reference/python/india/rectify' },
    cases: [{ id: 'scan', comparison, recording: { path: 'source.json', sha256: sha(bytes), index: 0, id: 'scan' } }] }] };
  const expected = { sourceId: 'IndiaAstroSrv.rectify', id: 'scan', requestSha256: sha(row.requestText),
    referenceSha256: sha(row.decodedText), comparisonSha256: sha(JSON.stringify({
      candidatePointer: '/Result', excludedPointers: [],
      measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/elapsedMs' },
      mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    })) };
  let sent = 0;
  const send = async () => { sent++; return { httpStatus: 200, decodedText: '{"Result":{"available":true,"elapsedMs":2}}' }; };
  const args = { origin: 'http://127.0.0.1:8090', coverage,
    audited: { issues: [], expectedCases: [expected] }, readFile: () => bytes, send };
  assert.equal((await replayTechniqueCases(args)).status, 'passed');
  assert.equal(sent, 1);
  comparison.measurement.pointer = '/samples';
  assert.equal((await replayTechniqueCases(args)).status, 'invalid');
  assert.equal(sent, 1);
});
