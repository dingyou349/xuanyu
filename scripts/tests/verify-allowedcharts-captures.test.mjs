import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { verifyRecapture, verifySuite } from '../audit/verify-allowedcharts-captures.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');

// Build independent raw envelopes from the public, synthetic fixture rows. The CLI
// separately exercises the real upstream decoder against the original wire bytes.
function example(suite) {
  const isAccess = suite === 'access';
  const name = isAccess ? 'allowedcharts-v315' : 'allowedcharts-search-v315';
  const fixture = JSON.parse(readFileSync(new URL('../audit/fixtures/' + name + '.json', import.meta.url)));
  const rowsById = new Map(fixture.seed.map(row => [row.cid, row]));
  const reference = fixture.cases.map(row => {
    const rows = row.rows.map(id => rowsById.get(id));
    const returned = { ResultCode: 0, Result: row.total === null ? rows : { List: rows, Total: row.total } };
    const decodedText = JSON.stringify(returned);
    row.decodedSha256 = sha(decodedText);
    const common = { id: row.id, httpStatus: 200, encrypted: true, decodedText, decodedSha256: row.decodedSha256 };
    if (!isAccess) return { ...common, params: row.request, returned };
    const wire = 'test:' + decodedText;
    const requestText = JSON.stringify(row.request);
    return { ...common, role: row.role, requestText, requestSha256: sha(requestText), endpoint: '/allowedcharts',
      rawBodyBase64: Buffer.from(wire).toString('base64'), rawBodySha256: sha(wire) };
  });
  const id = (pid, port) => ({ pid, port, startTicks: '12345', sha256: sha(String(pid)), executablePath: 'C:\\fixture\\process.exe',
    listeners: [{ address: '127.0.0.1', pid, port }] });
  const roles = { A: 'qa_allowed_owner_a', B: 'qa_allowed_owner_b' };
  const controller = { ...id(11, 5001), javaLaunchSha256: sha('launch') };
  const capture = { referenceRevision: fixture.revision, sourceProofSha256: sha('proof'), classesSha256: sha('jar') };
  if (isAccess) Object.assign(capture, { seed: structuredClone(fixture.seed), rows: reference, roles,
    login: Object.fromEntries(Object.entries(roles).map(([key, identity]) => [key, { identity, status: 200, resultCode: 0, matchingPrincipal: true }])),
    referenceIdentityBefore: controller, referenceIdentityAfter: structuredClone(controller), redisIdentity: id(12, 5002) });
  else Object.assign(capture, { reference, rows: structuredClone(fixture.seed) });
  return { fixture, capture, revision: fixture.revision, captureDigest: fixture.captureSha256,
    proofDigest: sha('proof'), classesDigest: sha('jar'), decode: wire => wire.slice(5) };
}

test('accounts for both source suites, distinguishing wire bytes from decoded-only evidence', () => {
  assert.equal(verifySuite('access', example('access')).wireDecoded, 45);
  assert.equal(verifySuite('search', example('search')).decodedOnly, 12);
});

test('rejects a missing, duplicate or unrepresented source case', () => {
  for (const change of [s => s.capture.reference.pop(), s => s.fixture.cases.pop(),
    s => s.capture.reference[0].id = s.capture.reference[1].id, s => s.fixture.cases[0].id = 'unrecorded']) {
    const data = example('search'); change(data);
    assert.throws(() => verifySuite('search', data));
  }
});

test('rejects incorrect version, package provenance, account binding and listener identity', () => {
  for (const change of [s => s.revision = 'different', s => s.captureDigest = sha('different'),
    s => s.classesDigest = sha('different'), s => s.proofDigest = sha('different'),
    s => s.capture.login.B.identity = s.capture.roles.A, s => s.capture.referenceIdentityAfter.pid++,
    s => s.capture.redisIdentity.listeners[0].address = '0.0.0.0', s => s.capture.rows[0].role = 'B']) {
    const data = example('access'); change(data);
    assert.throws(() => verifySuite('access', data));
  }
});

test('rejects altered signed request input, wire bytes, decrypted bytes or fixture digest', () => {
  for (const change of [s => s.capture.rows[0].requestText += ' ', s => s.capture.rows[0].rawBodyBase64 += '!',
    s => s.decode = () => '{}', s => s.capture.rows[0].decodedText += ' ',
    s => s.fixture.cases[0].request.unrecorded = true, s => s.fixture.cases[0].decodedSha256 = sha('different')]) {
    const data = example('access'); change(data);
    assert.throws(() => verifySuite('access', data));
  }
});

test('compares the complete response shape, row order, seed, and decoded search snapshot', () => {
  for (const change of [s => s.capture.reference[0].returned.Result[0].extra = 'new field',
    s => s.fixture.cases[0].rows = [], s => s.fixture.cases[0].total = 1,
    s => s.fixture.seed[0].isPub = true, s => s.fixture.cases[0].role = 'A',
    s => s.capture.reference[0].params = { name: 'changed' }]) {
    const data = example('search'); change(data);
    assert.throws(() => verifySuite('search', data));
  }
});

test('validates all fresh wire bytes including previously decoded-only search and rejects substitutions', () => {
  const access = example('access'), search = example('search');
  const historical = { access: access.capture, search: search.capture };
  const recapture = structuredClone(access.capture);
  recapture.seed.push(...search.capture.rows);
  recapture.rows.forEach(row => { row.suite = 'access'; row.responseHeaders = { encrypted: '1' }; });
  for (const row of search.capture.reference) {
    const wire = 'test:' + row.decodedText;
    const requestText = JSON.stringify(row.params);
    recapture.rows.push({ ...row, role: 'anon', suite: 'search', endpoint: '/allowedcharts', requestText,
      requestSha256: sha(requestText), responseHeaders: { encrypted: '1' },
      rawBodyBase64: Buffer.from(wire).toString('base64'), rawBodySha256: sha(wire) });
  }
  for (const actor of Object.values(recapture.login)) delete actor.identity;
  assert.equal(verifyRecapture(recapture, historical, access.decode).wireDecoded, 57);
  for (const change of [s => s.rows.pop(), s => s.rows.at(-1).rawBodySha256 = sha('different'),
    s => s.rows.at(-1).decodedText += ' ', s => s.rows.at(-1).suite = 'unknown',
    s => s.rows[0].responseHeaders.encrypted = '0', s => s.login.B.matchingPrincipal = false]) {
    const altered = structuredClone(recapture); change(altered);
    assert.throws(() => verifyRecapture(altered, historical, access.decode));
  }
});
