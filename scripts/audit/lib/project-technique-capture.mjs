import { createInterface } from 'node:readline';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { compareSourcePair } from '../compare-technique-source-order.mjs';
import { loadAllowedChartsDecoder } from './allowedcharts-decoder.mjs';
import { validateUpstreamCase } from './technique-http.mjs';

let decrypt;

// The Python projection streams only comparisons that need the existing JS policy.
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  try {
    const { left, right, policy, route, upstreamCase, endpoint, encryptedEvidence } = JSON.parse(line);
    for (const path of encryptedEvidence) {
      decrypt ??= await loadAllowedChartsDecoder(process.argv[2]);
      const { rawBodyBase64, decodedText } = JSON.parse(gunzipSync(readFileSync(path)));
      if (decrypt(Buffer.from(rawBodyBase64, 'base64').toString('utf8')) !== decodedText) {
        throw Error('Captured encrypted response does not decode to its retained JSON');
      }
    }
    if (upstreamCase !== undefined) {
      for (const response of [left, right]) validateUpstreamCase({ upstreamCase, endpoint }, response);
    }
    const result = left === undefined ? { strict: { ok: true, differences: [] }, release: { ok: true, differences: [] } }
      : compareSourcePair(left, right, policy, route);
    const summarize = ({ ok, differences }) => ({ ok, differenceCount: differences.length,
      differences: differences.slice(0, 12) });
    console.log(JSON.stringify({ strict: summarize(result.strict), release: summarize(result.release) }));
  } catch (error) {
    console.log(JSON.stringify({ error: String(error) }));
  }
}
