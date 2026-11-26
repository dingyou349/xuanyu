import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as runtime from '../audit/lib/ai-mount-reference-runtime.mjs';

test('keeps the existing v3.14 archive paths and gives v3.15 a separate checkpoint', () => {
  const { mountedCaptureFiles } = runtime;
  assert.equal(typeof mountedCaptureFiles, 'function');
  assert.deepEqual(mountedCaptureFiles('v3.14.0'), { bodies: 'bodies.json.gz', http: 'http.json.gz' });
  assert.deepEqual(mountedCaptureFiles('v3.15.0'), { bodies: 'bodies-v315.json.gz', http: 'http-v315.json.gz' });
  assert.deepEqual(mountedCaptureFiles('v3.15.0', 'checkpoint'), {
    bodies: 'bodies-v315.partial.json.gz', http: 'http-v315.partial.json.gz',
  });
  assert.deepEqual(mountedCaptureFiles('v3.15.0', 'boundaries'), {
    bodies: 'bodies-v315-boundaries.json.gz', http: 'http-v315-boundaries.json.gz',
  });
  assert.throws(() => mountedCaptureFiles('v3.16.0'), /Unsupported reference mount version/);
});

test('propagates the pinned local backend clock only for the v3.15 runtime', () => {
  const { referenceBackendClockHeaders } = runtime;
  assert.equal(typeof referenceBackendClockHeaders, 'function');
  const now = '2026-11-15T00:00:10Z';
  assert.deepEqual(referenceBackendClockHeaders('v3.14.0', now, 480), {});
  assert.deepEqual(referenceBackendClockHeaders('v3.15.0', now, 480), {
    'X-Horosa-Now': '1794700810000', 'X-Horosa-Now-Offset': '480',
  });
});

test('checks exposed bodies and decoded HTTP responses before labelling a complete capture', () => {
  const { validateMountCapture } = runtime;
  assert.equal(typeof validateMountCapture, 'function');
  const text = '{"ResultCode":0,"Result":{"value":1}}';
  const body = { scope: 'chart', key: 'bazi', status: 'ready', content: '四柱命盘' };
  const response = { server: 'java', endpoint: '/bazi', status: 200, responseSha256: 'verified',
    responseBodyBase64: Buffer.from(text).toString('base64'), decodedText: text };
  assert.doesNotThrow(() => validateMountCapture([body], [], [{ scope: 'chart', key: 'bazi', trace: [response] }]));
  assert.throws(() => validateMountCapture([{ ...body, status: 'incomplete' }], [], []), /chart\/bazi/);
  for (const invalid of [{ ...response, status: 500 }, { ...response, decodedText: '{"ResultCode":1,"Result":null}' }]) {
    assert.throws(() => validateMountCapture([body], [], [{ scope: 'chart', key: 'bazi', trace: [invalid] }]),
      /chart\/bazi java \/bazi/);
  }
});
