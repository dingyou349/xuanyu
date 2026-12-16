import http from 'node:http';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function runtimeArtifactHashes(paths, expected, hashFile) {
  if (expected !== undefined && (!expected || typeof expected !== 'object' || Array.isArray(expected) ||
      Object.keys(expected).length !== paths.length || new Set(paths).size !== paths.length ||
      paths.some(name => !Object.hasOwn(expected, name) || !/^[a-f0-9]{64}$/.test(expected[name])))) {
    throw Error('Invalid reference runtime artifact manifest');
  }
  return Object.fromEntries(paths.map(name => {
    const actual = hashFile(name);
    if (expected !== undefined && expected[name] !== actual) throw Error('Reference runtime artifact changed: ' + name);
    return [name, actual];
  }));
}

const javaModules = ['boundless', 'basecomm', 'image', 'astrostudy', 'astrostudycn', 'astrostudyboot'];
const sha256Text = /^[a-f0-9]{64}$/;

export function verifyJavaPackageEvidence({ bytes, proofSha256, revision, classes, artifacts, classpath }) {
  const fail = () => { throw Error('Java package evidence does not match the recording plan and runtime JARs'); };
  if (!sha256Text.test(proofSha256) || sha(bytes) !== proofSha256) fail();
  const report = JSON.parse(bytes);
  const boot = path.dirname(classes);
  const reportModules = report?.modules;
  if (report?.schemaVersion !== 1 || report.matching !== true || report.revision !== revision ||
      typeof report.bootInf !== 'string' || path.relative(boot, report.bootInf) ||
      !Array.isArray(report.issues) || report.issues.length ||
      !report.compiler?.version || !report.compiler.path || !sha256Text.test(report.compiler.sha256) ||
      !report.jars || Object.keys(report.jars).length !== classpath.length ||
      !reportModules || Object.keys(reportModules).length !== javaModules.length ||
      classpath.some(file => {
        const relative = path.relative(boot, file).replaceAll('\\', '/');
        return !/^(?:horosa-classes\.jar|lib\/[^/]+\.jar)$/i.test(relative) ||
          !sha256Text.test(report.jars[relative]) || report.jars[relative] !== artifacts[file];
      })) {
    fail();
  }
  const moduleJars = new Set();
  for (const name of javaModules) {
    const module = reportModules[name];
    if (!module || !Object.hasOwn(report.jars, module.jar) || moduleJars.has(module.jar) ||
        (name === 'astrostudyboot') !== (module.jar === 'horosa-classes.jar') ||
        !Number.isSafeInteger(module.sources) || module.sources < 1 ||
        !Number.isSafeInteger(module.classes?.exact) || module.classes.exact < 0 ||
        !Array.isArray(module.classes.reviewedDifferences) ||
        module.classes.exact + module.classes.reviewedDifferences.length < 1 ||
        !Number.isSafeInteger(module.resources?.exact) || module.resources.exact < 0 ||
        !Array.isArray(module.resources.lineEndings)) fail();
    moduleJars.add(module.jar);
  }
  return { proofSha256, compiler: report.compiler, modules: reportModules };
}

export function materializeReferencePlan(plan, readParent) {
  if (!Object.hasOwn(plan, 'diagnostic')) return plan;
  const { diagnostic, recordPlan, recordPlanSha256, caseIds } = plan;
  if (plan.version !== 1 || diagnostic !== 'repeated-reference-requests' ||
      Object.keys(plan).length !== 5 || typeof recordPlan !== 'string' || !recordPlan ||
      typeof recordPlanSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(recordPlanSha256) ||
      !Array.isArray(caseIds) || !caseIds.length || caseIds.length > 64) throw Error('Invalid diagnostic selection');
  const bytes = readParent(recordPlan);
  if (sha(bytes) !== recordPlanSha256) throw Error('Reviewed parent plan changed');
  const parent = JSON.parse(bytes);
  if (parent.version !== 1 || Object.hasOwn(parent, 'diagnostic') ||
      !parent.refresh || !Array.isArray(parent.cases)) throw Error('Invalid reviewed parent plan');
  const { refresh: _refresh, cases: reviewed, ...base } = parent;
  const cases = caseIds.map((id, index) => {
    const matches = typeof id === 'string' ? reviewed.filter(row => row.id === id) : [];
    if (matches.length !== 1) throw Error('Reference case is unknown or ambiguous: ' + String(id));
    return { ...matches[0], id: String(index + 1).padStart(2, '0') + '/' + matches[0].caseId };
  });
  return { ...base, diagnostic, cases, inputHashes: { ...base.inputHashes, [recordPlan]: recordPlanSha256 } };
}

export function verifyReferenceCaptureMode({ process, pairedPython }, diagnostic) {
  const python = pairedPython ?? process;
  if (!Object.hasOwn(python, 'referencePythonProfile')) return;
  const profile = python.referencePythonProfile;
  const match = typeof profile === 'string' &&
    /^(?:Fast|Fresh):(Off|Observe|ClearPhasis|TraceWorkers):(KeepSwiss|ResetSwiss)$/.exec(profile);
  if (!match || (['Off', 'TraceWorkers'].includes(match[1]) && match[2] === 'ResetSwiss')) {
    throw Error('Invalid Python launch profile');
  }
  if (match[1] !== 'Off' && diagnostic !== 'repeated-reference-requests') {
    throw Error('An instrumented reference Python process requires a diagnostic plan');
  }
}

export async function postJson({ origin, endpoint, requestText, headers = {}, decode = text => text, timeoutMs = 120000 }) {
  const base = new URL(origin);
  if (base.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(base.hostname) || !base.port ||
      base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw Error('Expected loopback HTTP origin with a port');
  if (typeof endpoint !== 'string' || !/^\/[A-Za-z0-9_/-]*$/.test(endpoint) || endpoint.startsWith('//') || endpoint.includes('/../')) throw Error('Invalid endpoint');
  if (typeof requestText !== 'string') throw Error('JSON request bytes missing');
  JSON.parse(requestText);
  const body = Buffer.from(requestText, 'utf8');
  const response = await new Promise((resolve, reject) => {
    const req = http.request(new URL(endpoint, base), { method: 'POST', signal: AbortSignal.timeout(timeoutMs),
      headers: { ...headers, 'content-type': 'application/json; charset=utf-8', 'content-length': String(body.length) } }, res => {
      const chunks = []; let length = 0;
      res.on('data', chunk => {
        length += chunk.length;
        if (length > 64 * 1024 * 1024) res.destroy(Error('Response exceeds 64 MiB'));
        else chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, raw: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end(body);
  });
  const wireText = new TextDecoder('utf-8', { fatal: true }).decode(response.raw);
  const decodedText = await decode(wireText, response.headers);
  if (typeof decodedText !== 'string') throw Error('Decoded response text missing');
  const recordedHeaders = ['content-type', 'encrypted', 'date', 'x-horosa-reference-phasis'];
  return { requestText, requestSha256: sha(body), httpStatus: response.status,
    responseHeaders: Object.fromEntries(recordedHeaders.filter(key => response.headers[key] !== undefined).map(key => [key, response.headers[key]])),
    encrypted: response.headers.encrypted === '1', rawBodyBase64: response.raw.toString('base64'),
    rawBodySha256: sha(response.raw), decodedText, decodedSha256: sha(Buffer.from(decodedText)) };
}

// A lower bound for Python repr length. Count punctuation and code points,
// without depending on Python's choice of string escapes or number formatting.
function pythonReprLengthLowerBound(value) {
  if (typeof value === 'string') {
    let length = 2;
    for (const character of value) length++;
    return length;
  }
  if (value === null || typeof value !== 'object') return 1;
  const entries = Object.entries(value);
  let length = 2 + 2 * Math.max(0, entries.length - 1);
  for (const [key, item] of entries) {
    if (!Array.isArray(value)) length += pythonReprLengthLowerBound(key) + 2;
    length += pythonReprLengthLowerBound(item);
  }
  return length;
}

/** Assert the original source test separately from strict full HTTP parity. */
export function validateUpstreamCase(item, response) {
  if (!Object.hasOwn(item, 'upstreamCase')) return;
  const source = item.upstreamCase;
  if (item.endpoint === '/bazi/direct' && source?.test === 'RealSunTimeOffsetTest') {
    const chart = JSON.parse(response.decodedText);
    const seconds = chart?.Result?.bazi?.timeOffset;
    const bounds = source.offsetSeconds;
    if (response.httpStatus !== 200 || chart.ResultCode !== 0 || !Number.isInteger(seconds) ||
        !Array.isArray(bounds) || bounds.length !== 2 || !bounds.every(Number.isInteger) ||
        seconds < bounds[0] || seconds > bounds[1]) {
      throw Error('Signed BaZi reply differs from the projected solar offset bounds');
    }
    return;
  }
  if (item.endpoint === '/qizhengkin/pan' && source?.test === 'test_polar_births_produce_a_full_chart') {
    const { ResultCode, Result } = JSON.parse(response.decodedText);
    if (response.httpStatus !== 200 || ResultCode !== 0 || !Result || typeof Result !== 'object' ||
        Array.isArray(Result) || Object.keys(Result).length < 15 || pythonReprLengthLowerBound(Result) <= 20_000) {
      throw Error('Upstream polar Qizheng response did not contain a full chart');
    }
    return;
  }
  if (item.endpoint === '/astroextra/babylontables' && source?.test === 'test_babylon_tables.py') {
    const result = JSON.parse(response.decodedText);
    if (response.httpStatus !== 200 || !Array.isArray(source.functions) || !source.functions.length ||
        ![result?.paths, result?.ziqpu?.rows, result?.goalYear, result?.phenomena].every(rows => Array.isArray(rows) && rows.length)) {
      throw Error('Upstream Babylon HTTP response did not contain all four tables');
    }
    return;
  }
  if (item.endpoint !== '/chart3d/state' || source?.test !== 'test_frozen_longitudes_all_centers') {
    throw Error('Unknown upstream test assertion');
  }
  const chart = JSON.parse(response.decodedText);
  const expected = Object.entries(source.expectedLongitudes ?? {});
  if (response.httpStatus !== 200 || !Number.isFinite(source.julianDay) || chart?.jd !== source.julianDay ||
      !expected.length || !Array.isArray(chart.bodies) || chart.bodies.length !== expected.length) {
    throw Error('Upstream frozen chart status, epoch or body count differs');
  }
  const bodies = new Map(chart.bodies.map(body => [body?.id, body?.lon]));
  for (const [body, longitude] of expected) {
    const actual = bodies.get(body);
    if (!Number.isFinite(longitude) || !Number.isFinite(actual) || Math.abs(actual - longitude) >= 1e-6) {
      throw Error('Upstream frozen chart longitude differs for ' + body);
    }
  }
}

export async function recordBatch({ cases, capture, snapshot, onCase = () => {} }) {
  if (!Array.isArray(cases) || !cases.length || new Set(cases.map(item => item.id)).size !== cases.length) throw Error('Nonempty unique recording plan required');
  const before = await snapshot(), observations = [];
  let faults = 0;
  const upstreamAssertions = { passed: 0, failed: 0 };
  for (const item of cases) {
    let row = { ...item };
    const startedUtc = new Date().toISOString();
    try {
      row = { ...row, ...await capture(item) };
      if (!Number.isSafeInteger(row.httpStatus) || row.httpStatus < 100 || row.httpStatus > 599) throw Error('HTTP status missing');
      JSON.parse(row.decodedText);
    } catch (error) { row.recordingError = error.message; faults++; }
    // Use the recorder clock on both success and failure, independent of the plan and response.
    row.startedUtc = startedUtc;
    row.finishedUtc = new Date().toISOString();
    if (!row.recordingError && Object.hasOwn(item, 'upstreamCase')) {
      try {
        validateUpstreamCase(item, row);
        upstreamAssertions.passed++;
      } catch (error) {
        row.upstreamAssertionError = error.message;
        upstreamAssertions.failed++;
      }
    }
    observations.push(row); onCase(row);
  }
  let after = null, snapshotError = null;
  try { after = await snapshot(); } catch (error) { snapshotError = error.message; faults++; }
  const sourceUnchanged = after !== null && isDeepStrictEqual(before.sources, after.sources);
  const runtimeUnchanged = after !== null && isDeepStrictEqual(before.runtime, after.runtime);
  const inputsUnchanged = after !== null && isDeepStrictEqual(before.inputs, after.inputs);
  if (!sourceUnchanged || !runtimeUnchanged || !inputsUnchanged) faults++;
  return { meta: { caseTiming: 'utc-request-window-v1', complete: faults === 0 && observations.length === cases.length, faults,
    planned: cases.length, caseCount: observations.length, sourceUnchanged, runtimeUnchanged, inputsUnchanged,
    upstreamAssertions, snapshotBefore: before, snapshotAfter: after, snapshotError }, cases: observations };
}
