import http from 'node:http';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export async function postJson({ origin, endpoint, requestText, headers = {}, decode = text => text, timeoutMs = 120000 }) {
  const base = new URL(origin);
  if (base.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(base.hostname) || !base.port ||
      base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw Error('Expected loopback HTTP origin with a port');
  if (typeof endpoint !== 'string' || !/^\/[A-Za-z0-9_/-]*$/.test(endpoint) || endpoint.startsWith('//') || endpoint.includes('/../')) throw Error('Invalid endpoint');
  if (typeof requestText !== 'string') throw Error('JSON request bytes missing');
  JSON.parse(requestText);
  const body = Buffer.from(requestText, 'utf8');
  const response = await new Promise((resolve, reject) => {
    const req = http.request(new URL(endpoint, base), { method: 'POST', signal: AbortSignal.timeout(timeoutMs),
      headers: { ...headers, 'content-type': 'application/json; charset=utf-8', 'content-length': String(body.length) } }, res => {
      const chunks = []; let length = 0;
      res.on('data', chunk => {
        length += chunk.length;
        if (length > 64 * 1024 * 1024) res.destroy(Error('Response exceeds 64 MiB'));
        else chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, raw: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end(body);
  });
  const wireText = new TextDecoder('utf-8', { fatal: true }).decode(response.raw);
  const decodedText = await decode(wireText, response.headers);
  if (typeof decodedText !== 'string') throw Error('Decoded response text missing');
  return { requestText, requestSha256: sha(body), httpStatus: response.status,
    responseHeaders: Object.fromEntries(['content-type', 'encrypted', 'date'].filter(key => response.headers[key] !== undefined).map(key => [key, response.headers[key]])),
    encrypted: response.headers.encrypted === '1', rawBodyBase64: response.raw.toString('base64'),
    rawBodySha256: sha(response.raw), decodedText, decodedSha256: sha(Buffer.from(decodedText)) };
}

export async function recordBatch({ cases, capture, snapshot, onCase = () => {} }) {
  if (!Array.isArray(cases) || !cases.length || new Set(cases.map(item => item.id)).size !== cases.length) throw Error('Nonempty unique recording plan required');
  const before = await snapshot(), observations = [];
  let faults = 0;
  for (const item of cases) {
    let row = { ...item };
    try {
      row = { ...row, ...await capture(item) };
      if (!Number.isSafeInteger(row.httpStatus) || row.httpStatus < 100 || row.httpStatus > 599) throw Error('HTTP status missing');
      JSON.parse(row.decodedText);
    } catch (error) { row.recordingError = error.message; faults++; }
    observations.push(row); onCase(row);
  }
  let after = null, snapshotError = null;
  try { after = await snapshot(); } catch (error) { snapshotError = error.message; faults++; }
  const sourceUnchanged = after !== null && isDeepStrictEqual(before.sources, after.sources);
  const runtimeUnchanged = after !== null && isDeepStrictEqual(before.runtime, after.runtime);
  const inputsUnchanged = after !== null && isDeepStrictEqual(before.inputs, after.inputs);
  if (!sourceUnchanged || !runtimeUnchanged || !inputsUnchanged) faults++;
  return { meta: { complete: faults === 0 && observations.length === cases.length, faults,
    planned: cases.length, caseCount: observations.length, sourceUnchanged, runtimeUnchanged, inputsUnchanged,
    snapshotBefore: before, snapshotAfter: after, snapshotError }, cases: observations };
}
