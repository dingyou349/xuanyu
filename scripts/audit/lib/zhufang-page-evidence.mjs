import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { sha256 } from '../technique-behavior-coverage.sources.mjs';

const referenceFiles = [
  'astrostudyui/src/components/zhufang/ZhufangMain.js',
  'astrostudyui/src/components/zhufang/ZhufangBoard.js',
  'astrostudyui/src/utils/zhufangRemote.js',
  'astrostudyui/src/utils/zhufangArts.js',
  'astrostudyui/src/utils/moduleAiSnapshot.js',
  'astrostudyui/src/utils/pageSettingsStore.js',
  'astrostudyui/src/utils/request.js',
  'astrostudyui/headless/build.js',
];
const candidateFiles = [
  'scripts/audit/lib/ai-mount-reference-runtime.mjs',
  'scripts/audit/lib/zhufang-page-evidence.mjs',
  'scripts/audit/lib/zhufang-page-reference.mjs',
  'scripts/audit/record-zhufang-page-models.mjs',
  'scripts/audit/technique-behavior-coverage.models.mjs',
  'scripts/audit/verify-zhufang-page-models.py',
  'web/tests/arts-page-live.integration.test.tsx',
  'web/tests/helpers/select.ts',
  'web/src/renderers/zhufang/ZhufangPanel.tsx',
  'web/src/renderers/zhufang/ZhufangTables.tsx',
  'web/src/renderers/arts/ArtsControls.tsx',
  'web/src/renderers/arts/artsCalculation.ts',
  'web/src/renderers/arts/artsSnapshot.ts',
  'web/src/renderers/arts/useArtsRemote.ts',
  'web/src/platform/eastasia/input.ts',
  'web/src/platform/eastasia/settings.ts',
  'web/src/platform/zhufang/model.ts',
  'web/src/platform/zhufang/zhufangArts.js',
  'web/src/direction/astroPredictiveNativeRpc.ts',
  'web/src/platform/tauriBridge.ts',
  'web/src/platform/apiTransport.ts',
  'shared/techniques/pilot.v1.json',
];

function check(condition, message) {
  if (!condition) throw Error(message);
}

export function zhufangPageSourceIdentities(root, project) {
  function files(base, entries) {
    return Object.fromEntries(entries.map(file => [file, sha256(readFileSync(path.join(base, file)))]));
  }
  return { referenceFiles: files(project, referenceFiles), candidateFiles: files(root, candidateFiles) };
}

function localPort(value) {
  check(/^http:\/\/127\.0\.0\.1:\d+$/.test(value), 'Zhufang page must use an owned loopback service');
  return Number(new URL(value).port);
}

function wireBytes(base64, hash) {
  const bytes = Buffer.from(base64, 'base64');
  check(bytes.length && bytes.toString('base64') === base64 && sha256(bytes) === hash, 'Zhufang raw wire bytes or digest differ');
  return bytes.toString('utf8');
}

function position(value) {
  if (typeof value === 'number') return value;
  const parts = /^(\d+)([nsew])(\d+(?:\.\d+)?)$/i.exec(value);
  return parts ? (Number(parts[1]) + Number(parts[3]) / 60) * (/[sw]/i.test(parts[2]) ? -1 : 1) : Number(value);
}

export function readZhufangPageWire(wire, side, origins, birth, settings) {
  check(wire?.status === 200 && wire.method === 'POST', 'Zhufang normal page has no successful POST');
  let clearRequest, clearReply;
  if (side === 'reference') {
    check(wire.server === 'java' && wire.endpoint === '/astroextra/zhufang', 'Zhufang source is not the normal Java page route');
    const rawRequest = wireBytes(wire.wireRequestBase64, wire.wireRequestSha256);
    const rawReply = wireBytes(wire.responseBodyBase64, wire.responseSha256);
    clearRequest = JSON.parse(wire.requestText ?? rawRequest);
    clearReply = wire.decodedText;
    check(typeof clearReply === 'string' && (wire.encryption !== '0' || rawReply === clearReply), 'Original Zhufang response disagrees with its wire body');
  } else {
    check(wire.url === origins.candidateOrigin + '/api/v1/predict/native', 'Zhufang candidate did not use its normal Web endpoint');
    const request = JSON.parse(wireBytes(wire.requestBase64, wire.requestSha256));
    check(request.endpoint === 'astro_predictive_native' && request.method === 'zhufang', 'Zhufang candidate native operation differs');
    clearRequest = request.params;
    clearReply = wireBytes(wire.responseBase64, wire.responseSha256);
  }
  check(clearRequest && String(clearRequest.date).replaceAll('/', '-') === birth.date && clearRequest.time === birth.time &&
    clearRequest.zone === birth.zone && Number(clearRequest.ad) === birth.ad && Number(clearRequest.gender) === birth.gender &&
    position(clearRequest.lat) === position(birth.lat) && position(clearRequest.lon) === position(birth.lon) &&
    Number(clearRequest.hsys) === birth.hsys && clearRequest.hdTrueNode === Number(settings.hdTrueNode) &&
    clearRequest.spiritQuadrant === settings.spiritQuadrant, 'Zhufang normal request changed the birth fields or selected settings');
  const envelope = JSON.parse(clearReply);
  const remote = envelope.Result;
  check(envelope.ResultCode === 0 && remote?.humanDesign?.trueNode === settings.hdTrueNode &&
    remote.humanDesign.personality?.length === 13 && remote.humanDesign.design?.length === 13 &&
    remote.spiritNames?.quadrant === settings.spiritQuadrant && remote.spiritNames.ibnEzra?.length === 5 &&
    remote.spiritNames.quadrantRows?.length === 4, 'Zhufang wire did not contain the two complete native results');
  return { request: clearRequest, remote };
}

export function loadZhufangPageEvidence({ root, source, evidence, runId, candidateSha256, plan }) {
  const file = realpathSync(evidence);
  const under = path.relative(path.join(root, 'target'), file);
  check(runId && candidateSha256 && !under.startsWith('..') && !path.isAbsolute(under), 'Zhufang evidence is not bound to this run and build');
  const receipt = JSON.parse(readFileSync(file, 'utf8'));
  const { proof, original, candidate, sources } = receipt;
  check(receipt.schemaVersion === 1 && receipt.status === 'passed' && receipt.runId === runId && original?.runId === runId && candidate?.runId === runId,
    'Zhufang evidence is from a different run');
  check(proof?.revision === source.referenceRevision && path.resolve(proof.project) === path.resolve(source.path) &&
    isDeepStrictEqual(proof.referenceProof.checkout, {
      sourceRoot: source.path, referenceRevision: source.referenceRevision, checkoutHead: source.checkoutHead,
    }), 'Zhufang reference release or project identity differs');
  check(isDeepStrictEqual(sources, zhufangPageSourceIdentities(root, source.path)), 'Zhufang normal page source changed since the capture');
  const ref = proof.referenceIdentityBefore, core = proof.candidateIdentityBefore;
  const ports = [localPort(proof.candidateOrigin), localPort(proof.referenceJavaOrigin), localPort(proof.referencePythonOrigin)];
  const processes = [core, ref?.java, ref?.python];
  check(isDeepStrictEqual(ref, proof.referenceIdentityAfter) && isDeepStrictEqual(core, proof.candidateIdentityAfter) &&
    processes.every((value, i) => value?.listeners?.length === 1 && value.listeners[0].address === '127.0.0.1' &&
      value.listeners[0].pid === value.pid && value.listeners[0].port === ports[i]) &&
    new Set(processes.map(value => value.pid)).size === 3 && Array.isArray(proof.releasedPorts) &&
    proof.releasedPorts.length === 4 && new Set(proof.releasedPorts).size === 4 && ports.every(port => proof.releasedPorts.includes(port)),
    'Zhufang live process identities or port release evidence is incomplete');
  const binary = realpathSync(core.executablePath);
  const relativeBinary = path.relative(path.join(root, 'target'), binary);
  check(!relativeBinary.startsWith('..') && !path.isAbsolute(relativeBinary) && core.sha256 === candidateSha256 &&
    sha256(readFileSync(binary)) === candidateSha256, 'Zhufang candidate binary differs from the checked build');
  check(/^[a-f0-9]{64}$/.test(original.bundleSha256) && original.steps.length === plan.steps.length &&
    candidate.steps.length === plan.steps.length, 'Zhufang observations do not cover the normal settings plan');
  let referenceWire, candidateWire;
  const previousSourceRequests = new Map();
  return plan.steps.map((step, index) => {
    const reference = original.steps[index], actual = candidate.steps[index];
    check([reference, actual].every(row => row.id === step.id && isDeepStrictEqual(row.settings, step.settings) &&
      typeof row.snapshot === 'string') && actual.requests.length === Number(step.request) &&
      (reference.requests.length === Number(step.request) || step.referenceReuse && reference.requests.length === 0) &&
      actual.tableRows.humanDesign === 14 && actual.tableRows.spiritNames === 6, 'Zhufang normal page option, result table or snapshot is missing');
    if (step.request) {
      referenceWire = reference.requests[0] ?? previousSourceRequests.get(step.referenceReuse);
      previousSourceRequests.set(step.id, referenceWire);
      candidateWire = actual.requests[0];
    }
    const expected = readZhufangPageWire(referenceWire, 'reference', proof, plan.birth, step.settings);
    const observed = readZhufangPageWire(candidateWire, 'candidate', proof, plan.birth, step.settings);
    check(isDeepStrictEqual(expected.remote, reference.model.remote), 'Zhufang reference page result differs from the Java server result');
    return { step, reference, actual, expected, observed };
  });
}
