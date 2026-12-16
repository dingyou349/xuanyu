import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { compareFinalResponse } from '../../reference-test-workflow/adapters/reference-final.mjs';
import { loadAllowedChartsDecoder } from './allowedcharts-decoder.mjs';
import { postJson } from './technique-http.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const fullJson = { mode: 'full-json', referencePointer: '', candidatePointer: '', numericPolicy: 'exact',
  excludedPointers: [], arrayOrder: 'preserve' };

export function orderedCases(coverage, selection) {
  if (new Set(coverage.entries.map(entry => entry.sourceId)).size !== coverage.entries.length) {
    throw Error('Duplicate source in release coverage');
  }
  const rows = coverage.entries.flatMap(entry => entry.cases.map(item => ({ sourceId: entry.sourceId,
    caseId: item.id, kind: entry.referenceKind, endpoint: entry.referenceEndpoint, recording: item.recording ?? null,
    ...(!item.recording && { requestText: item.requestText, requestSha256: item.requestSha256 }) })));
  rows.forEach((row, fullIndex) => { row.fullIndex = fullIndex; });
  const byId = new Map(rows.map(row => [JSON.stringify([row.sourceId, row.caseId]), row]));
  if (rows.length !== byId.size) throw Error('Duplicate case in release coverage');
  if (!selection) return rows;
  return selection.map(item => {
    const row = byId.get(JSON.stringify([item.sourceId, item.caseId]));
    if (!row) throw Error('Selected case missing from active coverage: ' + item.caseId);
    return { ...row, selectedRequestSha256: item.requestSha256 };
  });
}

function verifiedRecording(root, revision) {
  let previousPath, previousHash, rows;
  return ({ recording, kind, endpoint, selectedRequestSha256 }) => {
    const relative = path.relative(root, path.resolve(root, recording.path));
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep)[0] === '.data') {
      throw Error('Recording escapes the workspace');
    }
    if (previousPath !== relative || previousHash !== recording.sha256) {
      const raw = readFileSync(path.join(root, relative));
      if (sha(raw) !== recording.sha256) throw Error('Recording digest differs: ' + relative);
      const { meta, cases } = JSON.parse(relative.endsWith('.gz') ? gunzipSync(raw) : raw);
      if (meta.referenceRevision !== revision || meta.source !== kind || meta.complete !== true || meta.faults !== 0) {
        throw Error('Unverified release recording: ' + relative);
      }
      previousPath = relative;
      previousHash = recording.sha256;
      rows = cases;
    }
    const row = rows[recording.index];
    if (row?.id !== recording.id || row.endpoint !== endpoint || sha(row.requestText) !== row.requestSha256 ||
        selectedRequestSha256 !== undefined && row.requestSha256 !== selectedRequestSha256 ||
        sha(row.decodedText) !== row.decodedSha256 || sha(Buffer.from(row.rawBodyBase64, 'base64')) !== row.rawBodySha256) {
      throw Error('Archived request/response bytes differ: ' + recording.id);
    }
    return row;
  };
}

export function resolveCaptureSeed(item, readRecording) {
  if (item.recording) {
    const archived = readRecording(item);
    return { requestText: archived.requestText, requestSha256: archived.requestSha256, archived };
  }
  const { requestText, requestSha256, selectedRequestSha256 } = item;
  if (typeof requestText !== 'string' || sha(requestText) !== requestSha256 ||
      selectedRequestSha256 !== undefined && requestSha256 !== selectedRequestSha256) {
    throw Error('Seed request digest differs: ' + item.caseId);
  }
  JSON.parse(requestText);
  return { requestText, requestSha256, archived: null };
}

export async function sourceTransport(source, pythonPort, javaPort) {
  const decrypt = await loadAllowedChartsDecoder(source);
  const constants = readFileSync(path.join(source, 'astrostudyui/src/utils/constants.js'), 'utf8');
  const setting = name => {
    const value = new RegExp(`export const ${name} = ['"]([^'"]+)`).exec(constants)?.[1];
    if (!value) throw Error('Missing reference UI protocol constant: ' + name);
    return value;
  };
  const base = { ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  const prefix = setting('SignatureKey') + base.ClientChannel + base.ClientApp + base.ClientVer;
  return (kind, endpoint, requestText) => {
    if (!['java-direct', 'python-direct'].includes(kind)) throw Error('Unexpected technique source: ' + kind);
    const java = kind === 'java-direct';
    return postJson({ origin: `http://127.0.0.1:${java ? javaPort : pythonPort}`, endpoint, requestText,
      headers: java ? { ...base, Token: '', Signature: sha(prefix + requestText) } : {},
      decode: (text, headers) => headers.encrypted === '1' ? decrypt(text) : text });
  };
}

export function compareArchive(archived, response) {
  if (archived.httpStatus === response.httpStatus && archived.decodedSha256 === response.decodedSha256) {
    return { ok: true, differences: [] };
  }
  return compareFinalResponse({ reference: archived, candidate: response, comparison: fullJson });
}

async function capture(options) {
  const { root, source, revision, seedRevision = revision, retainAll = false, coveragePath, coverageSha256,
    selection, focus, output, javaPort, pythonPort } = options;
  const bytes = readFileSync(coveragePath);
  if (sha(bytes) !== coverageSha256) throw Error('Reviewed release coverage digest changed');
  const cases = orderedCases(JSON.parse(bytes), selection);
  const focusIds = new Set(focus.map(row => JSON.stringify([row.sourceId, row.caseId])));
  const readRecording = verifiedRecording(root, seedRevision);
  const send = await sourceTransport(source, pythonPort, javaPort);
  const log = openSync(path.join(output, 'observations.jsonl'), 'wx');
  const rawDir = path.join(output, 'responses');
  mkdirSync(rawDir);
  try {
    let changed = 0;
    for (const [index, item] of cases.entries()) {
      const { sourceId, caseId, fullIndex, kind, endpoint, recording } = item;
      const { requestText, requestSha256, archived } = resolveCaptureSeed(item, readRecording);
      const startedUtc = new Date().toISOString();
      const response = await send(kind, endpoint, requestText);
      const finishedUtc = new Date().toISOString();
      if (response.requestSha256 !== requestSha256) throw Error('Sent request digest differs');
      JSON.parse(response.decodedText);
      const archiveComparison = archived ? compareArchive(archived, response) : { ok: true, differences: [] };
      const row = { index, fullIndex, sourceId, caseId, kind, endpoint, recording, startedUtc, finishedUtc,
        requestSha256: response.requestSha256, archivedStatus: archived?.httpStatus ?? null, archivedDecodedSha256: archived?.decodedSha256 ?? null,
        httpStatus: response.httpStatus, encrypted: response.encrypted, responseHeaders: response.responseHeaders,
        rawBodySha256: response.rawBodySha256, decodedSha256: response.decodedSha256, archiveComparison, evidence: null };
      if (!archiveComparison.ok) changed++;
      if (retainAll || selection || !archiveComparison.ok || focusIds.has(JSON.stringify([sourceId, caseId]))) {
        row.evidence = `responses/${String(index).padStart(5, '0')}.json.gz`;
        const evidence = gzipSync(JSON.stringify({ sourceId, caseId, index, fullIndex, kind, endpoint, startedUtc, finishedUtc, ...response }), { level: 2 });
        row.evidenceSha256 = sha(evidence);
        writeFileSync(path.join(output, row.evidence), evidence, { flag: 'wx' });
      }
      writeSync(log, JSON.stringify(row) + '\n');
      if (index === 0 || (index + 1) % 200 === 0 || index + 1 === cases.length) {
        console.log(`${options.sequence} ${index + 1}/${cases.length}, ${changed} changed from archived full JSON`);
      }
    }
  } finally { closeSync(log); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await capture(JSON.parse(readFileSync(process.argv[2])));
}
