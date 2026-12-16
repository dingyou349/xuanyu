import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { loadConsumerPlan, referenceRevision, root, sha } from './technique-consumer-cases.mjs';

const statefulConsumerIds = new Set([
  'pc/astro.chart/chart/original/historical-astrology-old-input-to-java/actual-factory-nondefault-custom-signed',
  'rpc/astroextra/java/babylontables/babylontables/nondefault',
]);

// These two source responses vary with the same released Python worker's
// prior requests. They remain required in the two separately pinned orders.
export function splitIndependentConsumerPlan(plan, lane) {
  const release = JSON.parse(readFileSync(path.join(root, 'scripts/audit/manifests/backend-active-release.json'), 'utf8'));
  const ordered = Object.keys(release.techniqueSequences.groups)
    .flatMap(sequence => loadOrderedConsumerPlan({ lane, sequence }).cases);
  const dependent = plan.cases.filter(item => statefulConsumerIds.has(item.id));
  if (dependent.length !== statefulConsumerIds.size || dependent.some(item => !ordered.some(row =>
      row.id === item.id && row.sourceId === item.sourceId && row.recording.id === item.recording.id &&
      row.recording.sha256 === item.recording.sha256 && row.recording.index === item.recording.index))) {
    throw Error('The independent consumer plan is missing a pinned stateful request');
  }
  return { ...plan, cases: plan.cases.filter(item => !statefulConsumerIds.has(item.id)),
    orderedCases: dependent.map(({ id, sourceId, recording }) => ({ id, sourceId, recording })) };
}

export function loadOrderedConsumerPlan({ lane, sequence }) {
  const releaseFile = 'scripts/audit/manifests/backend-active-release.json';
  const release = JSON.parse(readFileSync(path.join(root, releaseFile), 'utf8'));
  const fixture = release.techniqueSequences;
  const identity = fixture.groups[sequence];
  if (!identity) throw Error('No registered technique sequence ' + sequence);
  const bytes = readFileSync(path.join(root, fixture.path));
  if (sha(bytes) !== fixture.sha256) throw Error('Ordered fixture digest changed');
  const source = JSON.parse(gunzipSync(bytes));
  const rows = source.sequences[sequence];
  if (source.referenceRevision !== referenceRevision || rows?.length !== identity.cases) {
    throw Error('Ordered fixture reference or case count differs');
  }
  const all = loadConsumerPlan({ lane, allRecorded: true });
  const inputs = Object.fromEntries(Object.entries(all.inputs).filter(([file]) =>
    file === releaseFile || file.endsWith('.json') || file.endsWith('.ts')));
  inputs[fixture.path] = fixture.sha256;
  const cases = rows.map((row, index) => {
    const choices = all.cases.filter(item => item.sourceId === row.sourceId && item.id.endsWith('/' + row.caseId));
    const chart = choices.find(item => item.api === 'pc' && item.entry === 'astro.chart');
    const rpc = choices.find(item => item.api === 'rpc' && item.entry === row.route);
    const item = chart ?? rpc;
    if (!item) throw Error('No supported consumer method for ordered row ' + row.caseId);
    inputs[item.recording.path] = item.recording.sha256;
    return { ...item, sequenceIndex: index, sequenceRow: row };
  });
  return { sequence, cases, inputs, routes: [...new Set(cases.map(item => item.entry))].sort(), sequenceIdentity: identity };
}

// Reuse the original recorder's receipt, package, process, response bytes, and
// upstream decoder checks. Independent source repeats must agree in this order.
export function verifyOrderedConsumerSource(sequence, identity) {
  const script = [
    'import importlib,json,sys',
    "sys.path.insert(0,'scripts/audit')",
    "m=importlib.import_module('replay-technique-sequences')",
    'release=json.loads(m.active.RELEASE.read_bytes())',
    'name=sys.argv[1]',
    'groups=m.load_groups(release)',
    'proof=m.check_sources(release,{name:groups[name]})[name]',
    "directory=m.server.OUTPUT_ROOT/'technique-source-order'/name/'1'",
    "observations=[json.loads(line) for line in (directory/'observations.jsonl').read_bytes().splitlines()]",
    "print(json.dumps({'proof':proof,'observations':observations}))",
  ].join('\n');
  const { proof, observations } = JSON.parse(execFileSync('python', ['-B', '-X', 'utf8', '-c', script, sequence],
    { cwd: root, encoding: 'utf8', timeout: 150000, windowsHide: true }));
  if (JSON.stringify(proof) !== JSON.stringify(identity.sourceReportSha256) || observations.length !== identity.cases) {
    throw Error('Ordered source proof changed');
  }
  return observations;
}

export function orderedReferenceRow(item, archived, observations) {
  const { sequenceIndex: index, sequenceRow: row } = item;
  const observed = observations[index];
  if (row.requestText !== archived.requestText || row.requestSha256 !== archived.requestSha256 ||
      row.httpStatus !== archived.httpStatus || sha(row.decodedText) !== row.decodedSha256 ||
      observed.index !== index || observed.sourceId !== row.sourceId || observed.caseId !== row.caseId ||
      observed.requestSha256 !== row.requestSha256 || observed.httpStatus !== row.httpStatus) {
    throw Error('Ordered source response or original input changed for ' + item.id);
  }
  return { ...archived, ...row, responseHeaders: observed.responseHeaders };
}
