import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { compareFinalResponse, comparePcOperationResponse, validateCaseMapping, validateFinalRecording, validatePcReference } from './reference-final.mjs';

const sha256 = data => createHash('sha256').update(data).digest('hex');

export function readFinalRecording({ path, expectedFileSha256, expectedContentSha256 }) {
  if (typeof path !== 'string' || !/\.jsonl(?:\.gz)?$/i.test(path)) throw new Error('参考录制文件必须为 .jsonl 或 .jsonl.gz');
  const raw = readFileSync(path), fileSha256 = sha256(raw);
  if (expectedFileSha256 !== undefined && (!/^[0-9a-f]{64}$/.test(expectedFileSha256) || expectedFileSha256 !== fileSha256)) {
    throw new Error('参考录制文件 hash 不匹配');
  }
  const text = /\.gz$/i.test(path) ? gunzipSync(raw, { maxOutputLength: 256 * 1024 * 1024 }) : raw;
  const contentSha256 = sha256(text);
  if (expectedContentSha256 !== undefined && (!/^[0-9a-f]{64}$/.test(expectedContentSha256) || expectedContentSha256 !== contentSha256)) {
    throw new Error('参考录制内容 hash 不匹配');
  }
  return { text, fileSha256, contentSha256 };
}

const loopbackOrigin = value => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) return null;
    return url;
  } catch { return null; }
};

function requestCandidate(origin, recordedCase, endpoint, timeoutMs, bodyText) {
  return new Promise((resolve, reject) => {
    const target = new URL(endpoint, origin);
    if (target.origin !== origin.origin || endpoint.includes('\\') || target.hash) return reject(new Error('目标路径无效'));
    const body = Buffer.from(bodyText, 'utf8');
    const request = http.request(target, { method: recordedCase.request.method, signal: AbortSignal.timeout(timeoutMs), headers: {
      'content-type': 'application/json; charset=utf-8', 'content-length': String(body.length),
    } }, response => {
      const chunks = []; let length = 0;
      response.on('data', chunk => {
        length += chunk.length;
        if (length > 64 * 1024 * 1024) response.destroy(new Error('候选响应超过大小上限'));
        else chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => {
        try {
          const decodedText = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
          resolve({ httpStatus: response.statusCode, decodedText });
        } catch (error) { reject(error); }
      });
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('候选请求超时')));
    request.on('error', reject);
    request.end(body);
  });
}

export async function runFinalReplay({ text, expectedSha256, candidateOrigin, mappings, mappingBytes = null, expectedMappingSha256 = null,
  selectedCases = null, timeoutMs = 120000, onCandidate = null }) {
  const recording = validateFinalRecording({ text, expectedSha256 });
  const diagnostics = [...recording.issues], cases = [];
  const result = status => ({ status, counts: null, cases, diagnostics, limitations: recording.limitations, recordingSha256: recording.sha256 });
  if (!recording.ok) return result('invalid');
  const origin = loopbackOrigin(candidateOrigin);
  if (!origin || !Array.isArray(mappings) || !Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    diagnostics.push({ code: 'INVALID_REPLAY_CONFIGURATION' }); return result('blocked');
  }
  let mappingSha256 = null, mappingHashVerified = false;
  if (mappingBytes !== null) {
    try {
      const bytes = Buffer.isBuffer(mappingBytes) ? mappingBytes : Buffer.from(mappingBytes);
      mappingSha256 = sha256(bytes);
      mappingHashVerified = /^[0-9a-f]{64}$/.test(expectedMappingSha256 ?? '') && mappingSha256 === expectedMappingSha256 &&
        isDeepStrictEqual(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), mappings);
    } catch { /* Invalid bytes or JSON cannot be a verified mapping. */ }
  }
  if ((expectedMappingSha256 !== null && !mappingHashVerified) ||
      (mappings.some(item => item?.adapter === 'pc-operation-v1') && !mappingHashVerified)) {
    diagnostics.push({ code: 'MAPPING_HASH_OR_CONTENT_MISMATCH' }); return result('invalid');
  }
  let replayCases = recording.cases;
  if (selectedCases !== null) {
    const recordedKeys = new Set(recording.cases.map(item => `${item.suite}\0${item.id}`));
    const selectedKeys = new Set();
    if (!Array.isArray(selectedCases) || !selectedCases.length) {
      diagnostics.push({ code: 'INVALID_CASE_SELECTION' }); return result('invalid');
    }
    for (const item of selectedCases) {
      const key = `${item?.suite}\0${item?.id}`;
      if (typeof item?.suite !== 'string' || typeof item?.id !== 'string' || selectedKeys.has(key) || !recordedKeys.has(key)) {
        diagnostics.push({ code: 'INVALID_CASE_SELECTION', suite: item?.suite, id: item?.id }); return result('invalid');
      }
      selectedKeys.add(key);
    }
    replayCases = recording.cases.filter(item => selectedKeys.has(`${item.suite}\0${item.id}`));
  }
  const byKey = new Map();
  for (const mapping of mappings) {
    const key = `${mapping?.suite}\0${mapping?.id}`;
    if (!mapping?.suite || !mapping?.id || byKey.has(key)) {
      diagnostics.push({ code: 'INVALID_MAPPING', suite: mapping?.suite, id: mapping?.id }); return result('invalid');
    }
    byKey.set(key, mapping);
  }
  let passed = 0, failed = 0, blocked = 0;
  for (const item of replayCases) {
    const mapping = byKey.get(`${item.suite}\0${item.id}`);
    const checked = validateCaseMapping({ recordedCase: item, mapping });
    if (!mapping || !checked.ok || item.request.method !== 'POST') {
      blocked++;
      cases.push({ suite: item.suite, id: item.id, sourceKind: item.sourceKind, status: 'blocked', issues: mapping ? checked.issues : [{ code: 'MAPPING_MISSING' }] });
      continue;
    }
    if (mapping.adapter === 'pc-operation-v1' && !validatePcReference(item).ok) {
      blocked++;
      cases.push({ suite: item.suite, id: item.id, sourceKind: item.sourceKind, status: 'blocked',
        candidateAdapter: mapping.adapter, issues: [{ code: 'PC_REFERENCE_STATUS_NOT_COMPARABLE' }] });
      continue;
    }
    try {
      // Embed the recorded body text without parsing/reserializing it: this
      // preserves all JSON number digits, string contents and nulls on wire.
      const requestBody = mapping.adapter === 'pc-operation-v1'
        ? `{"version":1,"operation":${JSON.stringify(mapping.operation)},"params":${item.request.bodyText}}`
        : item.request.bodyText;
      const candidateRequestSha256 = sha256(Buffer.from(requestBody, 'utf8'));
      const candidate = await requestCandidate(origin, item, mapping.candidateEndpoint, timeoutMs, requestBody);
      const compared = mapping.adapter === 'pc-operation-v1'
        ? comparePcOperationResponse({ reference: item, candidate, mapping }) : compareFinalResponse({ reference: item, candidate });
      const candidateSha256 = sha256(Buffer.from(candidate.decodedText, 'utf8'));
      const artifact = onCandidate ? await onCandidate({ item, candidate, candidateSha256, requestBody, candidateRequestSha256 }) : null;
      cases.push({ suite: item.suite, id: item.id, sourceKind: item.sourceKind, status: compared.ok ? 'passed' : 'failed',
        candidateAdapter: mapping.adapter ?? 'raw-http', candidateRequestSha256,
        referenceStatus: item.httpStatus, candidateStatus: candidate.httpStatus, candidateSha256, artifact, differences: compared.differences });
      if (compared.ok) passed++; else failed++;
    } catch (error) {
      failed++; cases.push({ suite: item.suite, id: item.id, sourceKind: item.sourceKind, status: 'failed', error: error.message });
    }
  }
  const counts = { collected: replayCases.length, passed, failed, skipped: blocked, todo: 0, cancelled: 0 };
  return { status: failed ? 'failed' : blocked ? 'blocked' : passed ? 'passed' : 'invalid', counts, cases, diagnostics,
    limitations: recording.limitations, recordingSha256: recording.sha256, recordedCaseCount: recording.cases.length,
    selection: selectedCases === null ? 'complete-recording' : 'explicit-cases', mappingSha256, mappingHashVerified };
}
