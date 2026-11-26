import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const digest = value => createHash('sha256').update(value).digest('hex');
const pointer = (path, key) => `${path}/${String(key).replaceAll('~', '~0').replaceAll('/', '~1')}`;

// JSON.parse converts numbers to binary64. Retain their exact decimal value
// through comparison so adjacent large integers cannot collapse into one value.
class NumberToken {
  constructor(raw) {
    const match = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
    if (!match) throw new Error('JSON number invalid');
    let digits = (match[2] + (match[3] ?? '')).replace(/^0+/, '');
    if (!digits) { this.value = '0'; return; }
    let exponent = BigInt(match[4] ?? '0') - BigInt((match[3] ?? '').length);
    const trailing = /0+$/.exec(digits)?.[0].length ?? 0;
    if (trailing) { digits = digits.slice(0, -trailing); exponent += BigInt(trailing); }
    this.value = `${match[1]}${digits}e${exponent}`;
  }
}

function parseExactJson(text) {
  if (typeof text !== 'string') throw new Error('JSON text missing');
  let at = 0;
  const whitespace = () => { while (/[\t\n\r ]/.test(text[at] ?? '') && at < text.length) at++; };
  const string = () => {
    const start = at++;
    let escaped = false;
    while (at < text.length) {
      const char = text[at++];
      if (!escaped && char === '"') return JSON.parse(text.slice(start, at));
      if (!escaped && char === '\\') escaped = true;
      else escaped = false;
    }
    throw new Error('unterminated JSON string');
  };
  const value = () => {
    whitespace();
    if (text[at] === '"') return string();
    if (text[at] === '[') {
      at++; whitespace();
      const out = [];
      if (text[at] === ']') { at++; return out; }
      for (;;) {
        out.push(value()); whitespace();
        if (text[at] === ']') { at++; return out; }
        if (text[at++] !== ',') throw new Error('invalid JSON array');
      }
    }
    if (text[at] === '{') {
      at++; whitespace();
      const out = Object.create(null);
      if (text[at] === '}') { at++; return out; }
      for (;;) {
        whitespace();
        if (text[at] !== '"') throw new Error('invalid JSON object key');
        const key = string(); whitespace();
        if (Object.hasOwn(out, key)) throw new Error('duplicate JSON object key');
        if (text[at++] !== ':') throw new Error('invalid JSON object');
        out[key] = value(); whitespace();
        if (text[at] === '}') { at++; return out; }
        if (text[at++] !== ',') throw new Error('invalid JSON object');
      }
    }
    for (const [token, result] of [['true', true], ['false', false], ['null', null]]) {
      if (text.startsWith(token, at)) { at += token.length; return result; }
    }
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(at));
    if (!match) throw new Error('invalid JSON value');
    at += match[0].length;
    return new NumberToken(match[0]);
  };
  const parsed = value(); whitespace();
  if (at !== text.length) throw new Error('trailing JSON text');
  return parsed;
}

export function validateFinalRecording({ text, expectedSha256 }) {
  const issues = [], cases = [], limitations = [];
  const fail = (code, extra = {}) => issues.push({ code, ...extra });
  const bytes = Buffer.isBuffer(text) ? text : typeof text === 'string' ? Buffer.from(text, 'utf8') : null;
  const sha256 = bytes ? digest(bytes) : null;
  if (!bytes) return { ok: false, issues: [{ code: 'RECORDING_MISSING' }], cases, limitations, sha256 };
  if (expectedSha256 !== undefined && (!/^[0-9a-f]{64}$/.test(expectedSha256) || expectedSha256 !== sha256)) fail('RECORDING_HASH_MISMATCH');
  let events;
  try {
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!decoded.endsWith('\n')) throw new Error('missing final newline');
    const lines = decoded.slice(0, -1).split('\n');
    if (lines.some(line => !line.trim())) throw new Error('blank JSONL line');
    events = lines.map(line => JSON.parse(line));
  } catch (error) {
    fail('INVALID_JSONL', { message: error.message });
    return { ok: false, issues, cases, limitations, sha256 };
  }
  const manifest = events[0], completion = events.at(-1);
  if (manifest?.event !== 'manifest' || manifest.format !== 'horosa-reference-final-jsonl-v1' ||
      !Array.isArray(manifest.cases) || !Number.isSafeInteger(manifest.planned?.total) ||
      manifest.planned.total !== manifest.cases.length || manifest.planned.total === 0) fail('INVALID_MANIFEST');
  if (completion?.event !== 'completion' || completion.complete !== true || completion.snapshotError !== null ||
      completion.referenceSnapshotUnchanged !== true) fail('INCOMPLETE_RECORDING');
  if (manifest?.sourceBuildVerified !== true) limitations.push('sourceBuildVerified=false');
  if (manifest?.processArtifactIdentityVerified !== true) limitations.push('processArtifactIdentityVerified=false');
  if (manifest?.referenceSnapshotBefore && completion?.referenceSnapshotAfter &&
      !isDeepStrictEqual(manifest.referenceSnapshotBefore, completion.referenceSnapshotAfter)) fail('REFERENCE_SNAPSHOT_CHANGED');
  if (!manifest?.referenceSnapshotBefore || !completion?.referenceSnapshotAfter) fail('REFERENCE_SNAPSHOT_MISSING');
  const groups = { jdn: 0, pcAnalysis: 0, astrology: 0, historicalBce: 0, historicalSharedAstrology: 0 };
  const groupFor = {
    jdn: 'jdn',
    'pc-analysis-original-params-to-java': 'pcAnalysis',
    'pc-analysis-bff': 'pcAnalysis',
    'astrology-old-input-to-java': 'astrology',
    'historical-astrology-old-input-to-java': 'astrology',
  };
  for (const item of Array.isArray(manifest?.cases) ? manifest.cases : []) {
    const group = groupFor[item?.suite];
    if (!group) { fail('UNKNOWN_CASE_GROUP', { suite: item?.suite }); continue; }
    groups[group]++;
    if (item.suite === 'pc-analysis-bff' && manifest.referenceKind !== 'pc-bff') {
      fail('INVALID_BFF_REFERENCE_KIND', { id: item.id });
    }
    if (item.suite === 'historical-astrology-old-input-to-java') {
      const fixture = item.original?.fixture;
      if (fixture === 'rust/astrostudycn/test-data/release-v312-bce-astrology.json') groups.historicalBce++;
      else if (fixture === 'rust/horosa-contract/test-data/release-v312-historical-shared.json') groups.historicalSharedAstrology++;
      else fail('UNKNOWN_HISTORICAL_FIXTURE', { id: item.id, fixture: fixture ?? null });
    }
  }
  // The three original groups are always part of the recorder schema. The
  // historical subtotals were added later and are required only when the
  // historical suite is present; this keeps old, valid recordings readable.
  const requiredGroupKeys = ['jdn', 'pcAnalysis', 'astrology'];
  if (manifest?.cases?.some(item => item?.suite === 'historical-astrology-old-input-to-java')) {
    requiredGroupKeys.push('historicalBce', 'historicalSharedAstrology');
  }
  if (requiredGroupKeys.some(key => !Number.isSafeInteger(manifest?.planned?.[key]) || manifest.planned[key] !== groups[key])) {
    fail('PLANNED_GROUP_COUNT_MISMATCH');
  }
  if (issues.length) return { ok: false, issues, cases, limitations, sha256 };
  const seen = new Set();
  let index = 1, started = 0, responded = 0, decoded = 0;
  for (const planned of manifest.cases) {
    const key = `${planned?.suite}\0${planned?.id}`;
    if (typeof planned?.suite !== 'string' || typeof planned?.id !== 'string' || seen.has(key) ||
        typeof planned?.request?.method !== 'string' || typeof planned?.request?.endpoint !== 'string' ||
        typeof planned?.request?.bodyText !== 'string') { fail('INVALID_CASE_IDENTITY'); break; }
    seen.add(key);
    const start = events[index++], response = events[index++], decodedEvent = events[index++];
    if (start?.event !== 'request-start' || start.suite !== planned.suite || start.id !== planned.id ||
        !isDeepStrictEqual(start.request, planned.request)) { fail('REQUEST_MISMATCH', { suite: planned.suite, id: planned.id }); break; }
    started++;
    if (response?.event !== 'response' || response.suite !== planned.suite || response.id !== planned.id ||
        !Number.isSafeInteger(response.httpStatus) || response.httpStatus < 100 || response.httpStatus > 599 ||
        typeof response.rawBodyBase64 !== 'string' || !/^[0-9a-f]{64}$/.test(response.rawBodySha256 ?? '')) {
      fail('RESPONSE_MISMATCH', { suite: planned.suite, id: planned.id }); break;
    }
    const body = Buffer.from(response.rawBodyBase64, 'base64');
    if (body.toString('base64') !== response.rawBodyBase64 || digest(body) !== response.rawBodySha256) {
      fail('RESPONSE_HASH_MISMATCH', { suite: planned.suite, id: planned.id }); break;
    }
    responded++;
    if (decodedEvent?.event !== 'decoded' || decodedEvent.suite !== planned.suite || decodedEvent.id !== planned.id ||
        decodedEvent.decodeError !== null || typeof decodedEvent.decodedText !== 'string') {
      fail('DECODE_MISMATCH', { suite: planned.suite, id: planned.id }); break;
    }
    try { parseExactJson(decodedEvent.decodedText); }
    catch (error) { fail('INVALID_DECODED_JSON', { suite: planned.suite, id: planned.id, message: error.message }); break; }
    decoded++;
    const sourceKind = planned.suite === 'pc-analysis-bff' ? 'pc-bff' : 'java-direct';
    cases.push({ suite: planned.suite, id: planned.id, sourceKind, request: planned.request, original: planned.original,
      httpStatus: response.httpStatus, rawBodySha256: response.rawBodySha256, decodedText: decodedEvent.decodedText, status: 'recorded' });
  }
  if (index !== events.length - 1 || completion.planned !== manifest.cases.length || completion.started !== started ||
      completion.responded !== responded || completion.decoded !== decoded || completion.errors !== 0 || decoded !== manifest.cases.length) {
    fail('COUNT_OR_SEQUENCE_MISMATCH');
  }
  return { ok: issues.length === 0, issues, cases, limitations, sha256 };
}

export function validateCaseMapping({ recordedCase, mapping }) {
  const issues = [];
  // The known recorder always calls Java directly, including its PC-shaped inputs.
  const sourceKind = ['jdn', 'pc-analysis-original-params-to-java', 'astrology-old-input-to-java',
    'historical-astrology-old-input-to-java'].includes(recordedCase?.suite)
    ? 'java-direct' : recordedCase?.sourceKind;
  if (!sourceKind || sourceKind !== mapping?.sourceKind) issues.push({ code: 'REFERENCE_KIND_MISMATCH' });
  if (recordedCase?.request?.method !== mapping?.method || recordedCase?.request?.endpoint !== mapping?.endpoint) issues.push({ code: 'REFERENCE_ENDPOINT_MISMATCH' });
  if (typeof mapping?.candidateEndpoint !== 'string' || !mapping.candidateEndpoint.startsWith('/') || mapping.candidateEndpoint.startsWith('//')) issues.push({ code: 'CANDIDATE_ENDPOINT_INVALID' });
  if (mapping?.adapter !== undefined) {
    const allowed = mapping.adapter === 'pc-operation-v1' && sourceKind === 'java-direct' && mapping.method === 'POST' &&
      mapping.candidateEndpoint === '/api/v1/pc/operations' && mapping.coreVersion === 'horosa-rust-pc-0.3' &&
      ((mapping.endpoint === '/chart' && mapping.operation === 'astro.chart' &&
        ['astrology-old-input-to-java', 'historical-astrology-old-input-to-java'].includes(recordedCase?.suite)) ||
       (mapping.endpoint === '/astroextra/analysis' && mapping.operation === 'astro.analysis' &&
        recordedCase?.suite === 'pc-analysis-original-params-to-java'));
    if (!allowed) issues.push({ code: 'MAPPING_ADAPTER_INVALID' });
  }
  return { ok: issues.length === 0, issues };
}

const exactKind = item => item instanceof NumberToken ? 'number' : item === null ? 'null' : Array.isArray(item) ? 'array' : typeof item;
function compareExact(left, right, path, differences) {
  const a = exactKind(left), b = exactKind(right);
  if (a !== b) { differences.push({ path, reason: 'type differs', expected: a, actual: b }); return; }
  if (a === 'number') { if (left.value !== right.value) differences.push({ path, reason: 'number differs', expected: left.value, actual: right.value }); return; }
  if (a === 'array') {
    if (left.length !== right.length) differences.push({ path, reason: 'array length differs', expected: left.length, actual: right.length });
    for (let i = 0; i < Math.min(left.length, right.length); i++) compareExact(left[i], right[i], pointer(path, i), differences);
    return;
  }
  if (a === 'object') {
    for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
      if (!Object.hasOwn(left, key)) differences.push({ path: pointer(path, key), reason: 'unexpected field' });
      else if (!Object.hasOwn(right, key)) differences.push({ path: pointer(path, key), reason: 'missing field' });
      else compareExact(left[key], right[key], pointer(path, key), differences);
    }
    return;
  }
  if (left !== right) differences.push({ path, reason: 'value differs', expected: left, actual: right });
}

// PC's failure envelope is not the reference Java error protocol. Only success
// observations can be compared through this wrapper without inventing errors.
export function validatePcReference(recordedCase) {
  try {
    const body = parseExactJson(recordedCase?.request?.bodyText), response = parseExactJson(recordedCase?.decodedText);
    return { ok: recordedCase?.httpStatus === 200 && exactKind(body) === 'object' && exactKind(response) === 'object' &&
      response.ResultCode instanceof NumberToken && response.ResultCode.value === '0' && Object.hasOwn(response, 'Result') };
  } catch { return { ok: false }; }
}

export function comparePcOperationResponse({ reference, candidate, mapping }) {
  const differences = [];
  if (reference?.httpStatus !== candidate?.httpStatus) {
    differences.push({ path: '/$status', reason: 'status differs', expected: reference?.httpStatus ?? null, actual: candidate?.httpStatus ?? null });
  }
  let expectedInput, expectedResponse, actual;
  try { expectedInput = parseExactJson(reference.request.bodyText); expectedResponse = parseExactJson(reference.decodedText); }
  catch (error) { differences.push({ path: '', reason: `invalid reference JSON: ${error.message}` }); }
  try { actual = parseExactJson(candidate?.decodedText); }
  catch (error) { differences.push({ path: '', reason: `invalid candidate JSON: ${error.message}` }); }
  if (exactKind(actual) !== 'object') {
    if (actual !== undefined) differences.push({ path: '', reason: 'PC envelope must be an object' });
    return { ok: false, differences };
  }
  const fields = ['version', 'operation', 'input', 'response', 'coreVersion', 'receivedAt'];
  for (const key of fields) if (!Object.hasOwn(actual, key)) differences.push({ path: pointer('', key), reason: 'missing field' });
  for (const key of Object.keys(actual)) if (!fields.includes(key)) differences.push({ path: pointer('', key), reason: 'unexpected field' });
  if (Object.hasOwn(actual, 'version')) compareExact(new NumberToken('1'), actual.version, '/version', differences);
  if (Object.hasOwn(actual, 'operation')) compareExact(mapping.operation, actual.operation, '/operation', differences);
  if (Object.hasOwn(actual, 'coreVersion')) compareExact(mapping.coreVersion, actual.coreVersion, '/coreVersion', differences);
  if (Object.hasOwn(actual, 'input') && expectedInput !== undefined) compareExact(expectedInput, actual.input, '/input', differences);
  if (Object.hasOwn(actual, 'response') && expectedResponse !== undefined) compareExact(expectedResponse, actual.response, '/response', differences);
  const timestamp = actual.receivedAt;
  const time = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
  if (Object.hasOwn(actual, 'receivedAt') && (typeof timestamp !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/.test(timestamp) ||
      !Number.isFinite(time) || new Date(time).toISOString().slice(0, 19) !== timestamp.slice(0, 19))) {
    differences.push({ path: '/receivedAt', reason: 'invalid UTC timestamp' });
  }
  return { ok: differences.length === 0, differences };
}

export function compareFinalResponse({ reference, candidate, comparison = null }) {
  const differences = [];
  if (!Number.isSafeInteger(reference?.httpStatus) || !Number.isSafeInteger(candidate?.httpStatus) || reference.httpStatus !== candidate.httpStatus) {
    differences.push({ path: '/$status', reason: 'status differs', expected: reference?.httpStatus ?? null, actual: candidate?.httpStatus ?? null });
  }
  let expected, actual;
  try { expected = parseExactJson(reference?.decodedText); }
  catch (error) { differences.push({ path: '', reason: `invalid reference JSON: ${error.message}` }); }
  try { actual = parseExactJson(candidate?.decodedText); }
  catch (error) { differences.push({ path: '', reason: `invalid candidate JSON: ${error.message}` }); }
  if (comparison !== null && expected !== undefined && actual !== undefined) {
    const dynamic = new Set(['/meta/timingMs/total', '/Result/meta/timingMs/total', '/calculatedAt', '/coreVersion']);
    // Rectification reports wall-clock duration. This named policy validates
    // both observations before omitting only that measured value; source scope
    // is independently enforced by the technique coverage audit.
    const measurement = comparison.measurement;
    const validMeasurement = measurement === undefined || (measurement !== null &&
      measurement.kind === 'india-rectify-elapsed-ms' &&
      ['/elapsedMs', '/Result/elapsedMs'].includes(measurement.pointer) &&
      Object.keys(measurement).length === 2);
    const allowed = comparison.mode === undefined || comparison.mode === 'full-json';
    if (!allowed || !validMeasurement || (comparison.numericPolicy !== undefined && comparison.numericPolicy !== 'exact') ||
        !['', '/Result'].includes(comparison.referencePointer) || !['', '/Result', '/result', '/response'].includes(comparison.candidatePointer) ||
        !Array.isArray(comparison.excludedPointers) || comparison.excludedPointers.some(value => !dynamic.has(value)) ||
        (comparison.arrayOrder !== undefined && comparison.arrayOrder !== 'preserve')) {
      differences.push({ path: '', reason: 'invalid full comparison policy' });
    } else {
      const select = (value, path) => {
        if (path === '') return value;
        const key = path.slice(1);
        if (exactKind(value) !== 'object' || !Object.hasOwn(value, key)) throw Error(`missing comparison subtree ${path}`);
        return value[key];
      };
      const exclude = (value, path) => {
        const parts = path.slice(1).split('/');
        for (const key of parts.slice(0, -1)) {
          if (exactKind(value) !== 'object' || !Object.hasOwn(value, key)) return;
          value = value[key];
        }
        if (exactKind(value) === 'object') delete value[parts.at(-1)];
      };
      try {
        expected = select(expected, comparison.referencePointer);
        actual = select(actual, comparison.candidatePointer);
        if (measurement !== undefined) {
          for (const [label, tree] of [['reference', expected], ['candidate', actual]]) {
            let duration = tree;
            for (const key of measurement.pointer.slice(1).split('/')) duration = duration?.[key];
            const number = duration instanceof NumberToken ? Number(duration.value) : NaN;
            if (!Number.isFinite(number) || number < 0) {
              differences.push({ path: measurement.pointer, reason: `${label} duration must be a finite nonnegative JSON number` });
            }
          }
          exclude(expected, measurement.pointer); exclude(actual, measurement.pointer);
        }
        for (const path of comparison.excludedPointers) { exclude(expected, path); exclude(actual, path); }
      } catch (error) { differences.push({ path: '', reason: error.message }); }
    }
  }
  if (expected !== undefined && actual !== undefined) compareExact(expected, actual, '', differences);
  return { ok: differences.length === 0, differences };
}
