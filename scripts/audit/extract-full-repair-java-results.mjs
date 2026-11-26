// Extract only independently recorded final Result trees. Never imports the Rust candidate.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '../..');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const sourcePath = 'rust/horosa-contract/test-data/backend-full-repair-java-final.json.gz';
const outputPath = 'rust/horosa-contract/test-data/backend-full-repair-java-results.json.gz';
const compressed = await fs.readFile(path.join(root, sourcePath));
const content = zlib.gunzipSync(compressed);
const source = JSON.parse(content);
assert.equal(source.meta.complete, true);
assert.equal(source.meta.sourceBuildVerified, false);
assert.equal(source.meta.processArtifactIdentityVerified, false);
assert.equal(source.meta.sourceUnchanged, true);
assert.equal(source.meta.runtimeUnchanged, true);
assert.equal(source.meta.inputsUnchanged, true);
assert.equal(source.meta.faults, 0);
assert.equal(source.cases.length, 252);
for (const [file, hash] of Object.entries(source.meta.inputs)) assert.equal(sha(await fs.readFile(path.join(root, file))), hash, file);
const identities = new Set();
const cases = await Promise.all(source.cases.map(async c => {
  const identity = [c.suite, c.kind || '', c.id].join('/');
  assert(!identities.has(identity), identity); identities.add(identity);
  assert.equal(c.httpStatus, 200, identity);
  assert.equal(c.decoded.ResultCode, 0, identity);
  assert.equal(sha(c.requestText), c.requestSha256, identity);
  assert.deepEqual(JSON.parse(c.requestText), c.request, identity);
  assert.equal(sha(Buffer.from(c.rawBodyBase64, 'base64')), c.rawBodySha256, identity);
  assert.equal(sha(c.decodedText), c.decodedSha256, identity);
  assert.deepEqual(JSON.parse(JSON.stringify(JSON.parse(c.decodedText))), c.decoded, identity);
  if (c.fixture && c.suite !== 'directed-wheels') {
    const bytes = await fs.readFile(path.join(root, c.fixture));
    const old = JSON.parse(c.fixture.endsWith('.gz') ? zlib.gunzipSync(bytes) : bytes);
    const original = old.cases.find(o => o.id === c.id);
    assert(original, identity); assert.deepEqual(original.request, c.originalRequest, identity);
    assert.equal(original.status, 200, identity);
  }
  return {suite:c.suite, kind:c.kind || null, id:c.id, fixture:c.fixture || null,
    originalRequest:c.originalRequest, endpoint:c.endpoint, request:c.request,
    decodedSha256:c.decodedSha256, result:c.decoded.Result};
}));
const output = {format:'horosa-current-final-components-v1', capturePath:sourcePath,
  captureCompressedSha256:sha(compressed), captureSha256:sha(content),
  sourceBuildVerified:false, processArtifactIdentityVerified:false,
  manifestSha256:source.meta.manifestSha256, inputs:source.meta.inputs,
  sourceHashes:source.meta.sourceHashes, mapperSources:source.meta.mapperSources,
  runtimeJarCandidates:source.meta.runtimeJarCandidates, caseCount:252, cases};
const result = zlib.gzipSync(JSON.stringify(output), {level:9});
await fs.writeFile(path.join(root, outputPath), result, {flag:'wx'});
console.log(JSON.stringify({cases:cases.length, outputPath, compressedBytes:result.length, sha256:sha(result)}));
