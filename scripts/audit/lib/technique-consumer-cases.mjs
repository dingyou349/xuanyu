import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { compareDiceSourceResponse, compareFinalResponse, comparePcOperationResponse } from '../../reference-test-workflow/adapters/reference-final.mjs';
import { webTechniqueEndpoints } from '../../abi/web-technique-endpoints.mjs';

export const root = fileURLToPath(new URL('../../../', import.meta.url));
export const sourceRoot = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows');
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const releasePath = 'scripts/audit/manifests/backend-active-release.json';
const release = JSON.parse(readFileSync(path.join(root, releasePath)));
export const referenceRevision = release.referenceRevision;
const bridgePath = 'web/src/platform/tauriBridge.ts';

// These serve reference material and condition catalogues rather than a chart result.
const catalogueOnly = new Set(['/wangji/xinyi', '/wangji/classic', '/common/pithy', '/common/naying',
  '/cetian/texts', '/geomancy/catalog', '/ziwei/rules', '/common/gong12gods', '/gua/desc', '/gua/meiyi']);

function pcCases(entry) {
  if (entry.referenceEndpoint === '/jdn/num' && entry.referenceKind === 'python-direct') {
    return entry.cases.filter(item => item.id.endsWith('/default')).map(item => ['calendar.jdn-num', item]);
  }
  if (entry.referenceKind !== 'java-direct') return [];
  const selectors = {
    '/chart': ['astro.chart', id => id.includes('historical-astrology-old-input-to-java/actual-')],
    '/astroextra/analysis': ['astro.analysis', id => id.includes('/endpoint-pc-operations/')],
    '/modern/relative': ['astro.relative', id => /\/fixture-(?:composite|synastry)$/.test(id)],
    '/germany/midpoint': ['astro.germany', id => /\/(?:default|fixture-baseline|fixture-davison)$/.test(id)],
    '/jdn/date': ['calendar.jdn-date', id => id.endsWith('/default')],
  };
  const match = selectors[entry.referenceEndpoint];
  return match ? entry.cases.filter(item => match[1](item.id)).map(item => [match[0], item]) : [];
}

export function loadConsumerPlan({ allRecorded = false, lane = 'browser', recordedSeed = false } = {}) {
  const pin = release.techniqueReplay.effectiveInputSha256.coverage;
  const coverage = 'target/workspace-test-artifacts/backend-source-cases/active-inputs/coverage-' + pin + '.json';
  if (!existsSync(path.join(root, coverage))) {
    execFileSync('python', ['-B', '-X', 'utf8', 'scripts/audit/replay-active-techniques.py', '--prepare-only',
      ...(recordedSeed ? ['--recorded-reference'] : [])], { cwd: root, timeout: 120000 });
  }
  const coverageBytes = readFileSync(path.join(root, coverage));
  if (sha(coverageBytes) !== pin) throw Error('The composed active source coverage digest differs');
  const bridgeBytes = readFileSync(path.join(root, bridgePath));
  const publicRoutes = webTechniqueEndpoints(bridgeBytes.toString('utf8'));
  const cases = [], inputs = { [releasePath]: sha(readFileSync(path.join(root, releasePath))),
    [coverage]: pin, [bridgePath]: sha(bridgeBytes) };
  const routes = new Set();
  const add = (entry, method, item, api) => {
    const endpoint = api === 'direct' ? '/api/v1/' + method : api === 'pc' ? '/api/v1/pc/operations' : '/api/v1/predict/native';
    const id = `${api}/${method}/${item.id}`;
    cases.push({ id, obligationId: `case:transport/${id}`, entry: method, api, endpoint,
      sourceId: entry.sourceId, sourceKind: entry.referenceKind, referenceEndpoint: entry.referenceEndpoint,
      scope: api === 'pc' ? 'complete PC operation envelope and source calculation' : 'complete calculation response via the Web ' + api + ' entry',
      scenarios: item.scenarios, comparison: item.comparison, recording: item.recording });
    if (inputs[item.recording.path] && inputs[item.recording.path] !== item.recording.sha256) throw Error('Conflicting recording digest');
    inputs[item.recording.path] = item.recording.sha256;
  };
  for (const entry of JSON.parse(coverageBytes).entries) {
    const direct = lane === 'wasm' && entry.candidate.endpoint === 'reference/java/calc/calculate';
    if (entry.candidate.adapter !== 'native-endpoint' || (!direct && !publicRoutes.has(entry.candidate.endpoint)) ||
        catalogueOnly.has(entry.referenceEndpoint) || entry.referenceEndpoint.endsWith('/conditiontypes')) continue;
    routes.add(entry.candidate.endpoint);
    const seen = new Set();
    for (const item of entry.cases) {
      // Each source designates the relevant distinctions (default, nondefault, boundary and invalid).
      if (allRecorded || item.scenarios.some(type => !seen.has(type))) add(entry, entry.candidate.endpoint, item, direct ? 'direct' : 'rpc');
      for (const type of item.scenarios) seen.add(type);
    }
    for (const [operation, item] of pcCases(entry)) add(entry, operation, item, 'pc');
  }
  if (!cases.length || new Set(cases.map(item => item.id)).size !== cases.length) throw Error('Missing or duplicate consumer cases');
  return { cases, inputs, routes: [...routes].sort() };
}

export function readReferenceShard(file, expectedSha, sourceProject) {
  const bytes = readFileSync(path.join(root, file));
  if (sha(bytes) !== expectedSha) throw Error('Reference recording changed: ' + file);
  const { meta, cases } = JSON.parse(gunzipSync(bytes));
  if (meta.referenceRevision !== referenceRevision || path.relative(sourceProject, meta.referenceRoot) ||
      meta.complete !== true || !Array.isArray(cases) || !cases.length) throw Error('Reference identity or recording incomplete: ' + file);
  return { cases, kind: meta.source };
}

export function referenceRow(shard, item) {
  const row = shard.cases[item.recording.index];
  if (!row || shard.kind !== item.sourceKind || row.id !== item.recording.id || row.endpoint !== item.referenceEndpoint ||
      sha(row.requestText) !== row.requestSha256 || sha(row.decodedText) !== row.decodedSha256 ||
      sha(Buffer.from(row.rawBodyBase64, 'base64')) !== row.rawBodySha256) throw Error('Source case or original bytes changed: ' + item.id);
  return row;
}

export function expectedConsumerRequest(lane, item, input) {
  if (item.api === 'direct') return input;
  if (item.api === 'pc') return '{"version":1,"operation":' + JSON.stringify(item.entry) + ',"params":' + input + '}';
  const method = lane === 'browser' ? JSON.parse(input)?.method : null;
  return '{"endpoint":' + JSON.stringify(item.entry) + (typeof method === 'string' ? ',"method":' + JSON.stringify(method) : '') + ',"params":' + input + '}';
}

function isEquivalentBrowserNumber(difference) {
  if (difference.reason !== 'number differs') return false;
  const expected = Number(difference.expected), actual = Number(difference.actual);
  // JSON.parse exposes binary64 and JSON.stringify can choose a different decimal spelling.
  // Keep unsafe integer and underflow differences visible for the consumer as well as on the wire.
  return Number.isFinite(expected) && expected !== 0 && expected === actual &&
    (!Number.isInteger(expected) || Number.isSafeInteger(expected));
}

export function compareConsumerObservation({ lane, item, row, observed }) {
  const { sourceSets, ...comparison } = item.comparison;
  const source = { ...row, request: { bodyText: row.requestText } };
  // The PC inverse-JDN operation consumes the source Python numeric result inside a PC envelope.
  if (item.api === 'pc' && item.entry === 'calendar.jdn-num' && item.sourceKind === 'python-direct') {
    source.decodedText = '{"ResultCode":0,"Result":' + row.decodedText + '}';
  }
  const args = { reference: source, candidate: observed, comparison };
  const checked = item.api === 'pc' ? comparePcOperationResponse({ ...args, mapping: { operation: item.entry, coreVersion: 'xuanyu-rust-pc-0.3' } })
    : sourceSets === 'predict-dice-v1' ? compareDiceSourceResponse({ ...args, endpoint: item.entry }) : compareFinalResponse(args);
  const exact = (left, right, prefix) => {
    const differences = compareFinalResponse({ reference: { httpStatus: 200, decodedText: left }, candidate: { httpStatus: 200, decodedText: right } }).differences;
    return differences.map(d => ({ ...d, path: prefix + d.path }));
  };
  const differences = checked.differences.concat(exact(expectedConsumerRequest(lane, item, row.requestText), observed.requestText, '/$request'));
  if (lane === 'browser') {
    if (observed.httpStatus >= 200 && observed.httpStatus < 300) {
      differences.push(...exact(observed.decodedText, observed.consumer?.value, '/$consumer').filter(d => !isEquivalentBrowserNumber(d)));
    } else if (!observed.consumer?.error) differences.push({ path: '/$consumer', reason: 'Web consumer accepted a failed HTTP response' });
  }
  return differences;
}
