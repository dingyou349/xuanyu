// Offline verification of the signed Java /allowedcharts evidence used by cloud-postgres.
// Usage: node scripts/audit/verify-allowedcharts-captures.mjs [--evidence-dir DIR] [--source-root DIR] [--recapture FILE.json.gz]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { loadAllowedChartsDecoder } from './lib/allowedcharts-decoder.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';

import { compareCandidateIdentity } from '../reference-test-workflow/adapters/identity.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const suites = {
  access: ['v315-allowedcharts-authenticated.reference.json.gz', 'allowedcharts-v315.json', 45],
  search: ['v315-allowedcharts-search-patterns.reference.json', 'allowedcharts-search-v315.json', 12],
};

function byId(rows, key) {
  const result = new Map();
  for (const row of rows) {
    assert.equal(typeof row[key], 'string', 'invalid ' + key);
    assert.ok(row[key] && !result.has(row[key]), 'empty or duplicate ' + key + ': ' + row[key]);
    result.set(row[key], row);
  }
  return result;
}

function checkActors(capture, { accessSeed = capture.seed, recapture = false } = {}) {
  const { roles, login, referenceIdentityBefore: java, referenceIdentityAfter, redisIdentity: redis } = capture;
  assert.deepEqual(Object.keys(roles).sort(), ['A', 'B']);
  assert.deepEqual(Object.keys(login).sort(), ['A', 'B']);
  assert.ok(roles.A && roles.B && roles.A !== roles.B, 'accounts must be independently identified');
  assert.deepEqual(new Set(accessSeed.map(row => row.creator)), new Set(Object.values(roles)), 'seed ownership');
  for (const role of Object.keys(roles)) {
    const { identity, status, resultCode, matchingPrincipal } = login[role];
    if (!recapture || identity !== undefined) assert.equal(identity, roles[role], 'login identity ' + role);
    assert.deepEqual([status, resultCode, matchingPrincipal], [200, 0, true], 'login ' + role);
  }
  assert.deepEqual(java, referenceIdentityAfter, 'reference Java changed during capture');
  assert.match(java.javaLaunchSha256, /^[a-f0-9]{64}$/);
  assert.notEqual(java.pid, redis.pid, 'Java/Redis share a process');
  assert.notEqual(java.port, redis.port, 'Java/Redis share a port');
  for (const id of [java, redis]) {
    const result = compareCandidateIdentity({ expected: id, observed: id, origin: 'http://127.0.0.1:' + id.port });
    assert.ok(result.ok, 'recorded listener identity: ' + result.issues.join(', '));
    assert.ok(id.listeners.every(l => l.pid === id.pid && l.port === id.port && l.address === '127.0.0.1'), 'unexpected listener');
  }
}

function checkWire(row, decode) {
  assert.equal(sha(row.requestText), row.requestSha256, 'original request SHA-256');
  const wire = Buffer.from(row.rawBodyBase64, 'base64');
  assert.equal(wire.toString('base64'), row.rawBodyBase64, 'wire base64');
  assert.equal(sha(wire), row.rawBodySha256, 'wire SHA-256');
  assert.equal(decode(wire.toString('utf8')), row.decodedText, 'original wire decryption');
}

export function verifyRecapture(capture, historical, decode) {
  const { access, search } = historical;
  for (const key of ['referenceRevision', 'classesSha256', 'sourceProofSha256', 'sourceHashes', 'roles']) {
    assert.deepEqual(capture[key], access[key], 'new capture provenance: ' + key);
  }
  assert.deepEqual(capture.seed, [...access.seed, ...search.rows], 'new capture seed');
  checkActors(capture, { accessSeed: access.seed, recapture: true });
  const expected = { access: byId(access.rows, 'id'), search: byId(search.reference, 'id') };
  assert.equal(capture.rows.length, expected.access.size + expected.search.size, 'new capture case count');
  for (const row of capture.rows) {
    const label = row.suite + '/' + row.id;
    const original = Object.hasOwn(expected, row.suite) && expected[row.suite].get(row.id);
    assert.ok(original, 'missing or duplicate historical case: ' + label);
    try {
      assert.deepEqual([row.role, row.endpoint, row.httpStatus, row.encrypted, row.responseHeaders.encrypted],
        [original.role ?? 'anon', '/allowedcharts', original.httpStatus, true, '1'], 'HTTP metadata or identity');
      const requestText = original.requestText ?? JSON.stringify(original.params);
      assert.equal(row.requestText, requestText, 'request bytes');
      assert.equal(row.decodedSha256, original.decodedSha256, 'historical plaintext SHA-256');
      assert.equal(row.decodedText, original.decodedText, 'historical plaintext bytes');
      checkWire(row, decode);
    } catch (error) {
      throw new Error('recapture/' + label + ': ' + error.message, { cause: error });
    }
    expected[row.suite].delete(row.id);
  }
  return { cases: capture.rows.length, wireDecoded: capture.rows.length };
}

export function verifySuite(suite, { capture, fixture, revision, captureDigest, classesDigest, proofDigest, decode }) {
  const access = suite === 'access';
  const size = suites[suite][2];
  assert.equal(fixture.revision, revision, suite + ': fixture revision differs from active release');
  assert.equal(capture.referenceRevision, revision, suite + ': capture revision differs from active release');
  assert.equal(captureDigest, fixture.captureSha256, suite + ': capture file SHA-256');
  assert.equal(capture.sourceProofSha256, proofDigest, suite + ': package proof SHA-256');
  assert.equal(capture.classesSha256, classesDigest, suite + ': Java classes JAR SHA-256');
  assert.deepEqual([fixture.method, fixture.endpoint], ['POST', '/allowedcharts']);
  const source = byId(access ? capture.rows : capture.reference, 'id');
  const queries = byId(fixture.cases, 'id');
  assert.equal(source.size, size, suite + ': unexpected source case count');
  assert.deepEqual(new Set(queries.keys()), new Set(source.keys()), suite + ': incomplete source coverage');
  assert.deepEqual(fixture.seed, access ? capture.seed : capture.rows, suite + ': seed mismatch');
  const seed = byId(fixture.seed, 'cid');
  if (access) checkActors(capture);
  const byRole = { anon: new Map(), A: new Map(), B: new Map() };
  for (const [id, row] of source) {
    const q = queries.get(id);
    try {
      assert.deepEqual([row.httpStatus, row.encrypted], [200, true], 'HTTP capture');
      assert.equal(sha(row.decodedText), row.decodedSha256, 'recorded plaintext SHA-256');
      assert.equal(q.decodedSha256, row.decodedSha256, 'fixture plaintext SHA-256');
      if (access) {
        assert.equal(row.endpoint, fixture.endpoint);
        assert.equal(row.role, q.role);
        assert.ok(Object.hasOwn(byRole, q.role) && id.startsWith(q.role + '/'), 'role differs from case');
        assert.deepEqual(JSON.parse(row.requestText), q.request, 'request');
        byRole[q.role].set(id.slice(q.role.length + 1), q.request);
        checkWire(row, decode);
      } else {
        assert.equal(q.role, 'anon');
        assert.deepEqual(row.params, q.request, 'search input');
      }
      const decoded = JSON.parse(row.decodedText);
      if (!access) assert.deepEqual(row.returned, decoded, 'recorded search response');
      const rows = q.rows.map(cid => {
        assert.ok(seed.has(cid), 'unknown row ' + cid);
        return seed.get(cid);
      });
      const result = q.total === null ? rows : { List: rows, Total: q.total };
      assert.deepEqual(decoded, { ResultCode: 0, Result: result }, 'full response or row order changed');
    } catch (error) {
      throw new Error(suite + '/' + id + ': ' + error.message, { cause: error });
    }
  }
  if (access) {
    assert.equal(byRole.anon.size, 15, 'anonymous case count');
    for (const role of ['A', 'B']) assert.deepEqual(byRole[role], byRole.anon, 'incomplete role matrix: ' + role);
  }
  return { cases: size, wireDecoded: access ? size : 0, decodedOnly: access ? 0 : size };
}

function defaultReference() {
  if (process.env.XUANYU_REFERENCE_ROOT) return process.env.XUANYU_REFERENCE_ROOT;
  const checkout = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows');
  const pointer = readFileSync(path.join(checkout, 'HOROSA_PROJECT_DIR.txt'), 'utf8')
    .split(/\r?\n/).map(line => line.trim()).find(line => line && !line.startsWith('#'));
  assert.ok(pointer, 'missing reference project pointer; pass --source-root');
  return path.resolve(checkout, pointer);
}

async function upstreamDecoder(sourceRoot, hashes) {
  const source = realpathSync(sourceRoot);
  for (const [name, digest] of Object.entries(hashes)) {
    const file = realpathSync(path.resolve(source, name));
    const relative = path.relative(source, file);
    assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative), 'invalid source path');
    // The original evidence hashes the Git blob, independently of Windows checkout line endings.
    assert.equal(sha(readFileSync(file, 'utf8').replace(/\r\n/g, '\n')), digest, 'upstream source changed: ' + name);
  }
  const decoder = 'astrostudyui/src/utils/rsahelper.js';
  assert.ok(Object.hasOwn(hashes, decoder), 'missing upstream decoder provenance');
  return loadAllowedChartsDecoder(source);
}

async function main() {
  const { values } = parseArgs({ options: { 'source-root': { type: 'string' }, 'evidence-dir': { type: 'string' }, recapture: { type: 'string' } } });
  const evidence = values['evidence-dir'] ?? path.join(root, 'target/workspace-test-artifacts/backend-source-cases');
  const revision = json(path.join(root, 'scripts/audit/manifests/backend-active-release.json')).referenceRevision;
  assert.match(revision, /^[0-9a-f]{40}$/, 'active source revision');
  const bytes = readFileSync(path.join(evidence, 'v315-java-provenance.package.json'));
  const proof = JSON.parse(bytes);
  assert.deepEqual([proof.revision, proof.matching, proof.issues], [revision, true, []], 'Java package provenance');
  const classesDigest = proof.jars['horosa-classes.jar'];
  assert.match(classesDigest, /^[0-9a-f]{64}$/);
  const results = {}, historical = {};
  let decode;
  for (const [suite, [recording, fixtureName]] of Object.entries(suites)) {
    const raw = readFileSync(path.join(evidence, recording));
    const capture = JSON.parse(recording.endsWith('.gz') ? gunzipSync(raw) : raw);
    const fixture = json(path.join(root, 'scripts/audit/fixtures', fixtureName));
    assert.equal(sha(raw), fixture.captureSha256, 'original file SHA-256: ' + recording);
    historical[suite] = capture;
    if (suite === 'access') decode = await upstreamDecoder(values['source-root'] ?? defaultReference(), capture.sourceHashes);
    results[suite] = verifySuite(suite, { capture, fixture, revision, captureDigest: sha(raw), classesDigest, proofDigest: sha(bytes), decode });
  }
  if (values.recapture) {
    const current = JSON.parse(gunzipSync(readFileSync(values.recapture)));
    results.recapture = verifyRecapture(current, historical, decode);
  }
  console.log(JSON.stringify({ revision, ...results, historicalSignatureHeaders: 'not recorded', candidateGate: 'cloud-postgres (separate)' }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
