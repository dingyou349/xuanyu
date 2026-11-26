// Four-request diagnostic: three previously recorded Java-forwarded Python
// inputs and one chart with the first input. --repeat-true instead makes two
// identical analysis requests followed by one chart, using the third input.
// No Java cache operation, nonce, reference import, environment change, or
// local calculation is used.
// The forwarding bodies are reconstructed from the reviewed controller/helper
// source, not observed Java-to-Python wire bytes. Loaded process identity and
// configuration cannot be proved merely from on-disk file hashes.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { closeSync, fsyncSync, openSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync } from 'node:zlib';

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const reference = realpathSync(path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const embedded = realpathSync('C:/Users/mi/AppData/Local/HorosaDesktop/embedded-runtime/89b68dde9e3daaf4a90e12d1de049a94311cf225');
const candidateProject = realpathSync(path.join(embedded, 'project'));
const scratch = realpathSync(path.join(root, '.scratch/backend-technique-completion'));
const python = 'http://127.0.0.1:8899';
const expectedHead = '1f86099610876ae7a4ba6d8c36840a483d57c916';
const inputs = {
  'rust/server-rs/tests/endpoints/pc-operations.json.gz': '2bc380ef3334eebc32db9a3f0cd2b7f25f5a1090c376e79699164253ecfde110',
  'web/src-tauri/test-data/pc-analysis-current-source.json.gz': '0589dc734767c9cb94a89da9bee7fbbd39d0e808e3ee626332ac258e54bcfd2a',
  'rust/horosa-contract/test-data/reference-final-jdn-pc-analysis-astrology.jsonl': '2c4beb72aaf8eefe87434f1ca1b66164aa0855a56e76ea3081e3f8fd04661701',
};
const controller = 'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java';
const helper = 'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java';
const javaSourceHashes = {
  [controller]: 'eb04f231d654098be13a3a3b16af45e3c364f5970a8b4bfdeaa412252b939149',
  [helper]: '55d866176401bbb673b850aa4eb5e495b4c8c82a5c3c03fb94b50b06623dc2b6',
};
const sourceFiles = [
  'astropy/websrv/webchartsrv.py', 'astropy/websrv/webastroextrasrv.py',
  'astropy/astrostudy/astroextra.py', 'astropy/astrostudy/astroextra_parts/analysis.py',
  'astropy/astrostudy/astroextra_parts/common.py', 'astropy/astrostudy/perchart.py',
  'astropy/astrostudy/perchart_parts/lots.py', 'flatlib-ctrad2/flatlib/chart.py',
  'flatlib-ctrad2/flatlib/angle.py', 'flatlib-ctrad2/flatlib/tools/arabicparts.py',
  'flatlib-ctrad2/flatlib/ephem/ephem.py', 'flatlib-ctrad2/flatlib/ephem/eph.py',
  'flatlib-ctrad2/flatlib/ephem/tools.py', 'flatlib-ctrad2/flatlib/ephem/swe.py',
];
const ids = [
  'actual-factory-nondefault-custom-signed/egypt-calendar/absent',
  'actual-factory-nondefault-custom-signed/analysis-lab/False',
  'actual-factory-nondefault-custom-signed/analysis-lab/True',
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = file => sha(readFileSync(file));
function requireThat(value, why) { if (!value) throw Error(why); }
function one(items, predicate, label) {
  const selected = items.filter(predicate);
  requireThat(selected.length === 1, `Expected exactly one ${label}, got ${selected.length}`);
  return selected[0];
}
function textHashes(file) {
  const bytes = readFileSync(file);
  return { rawSha256: sha(bytes), lfNormalizedSha256: sha(Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')) };
}
function git(...args) {
  return execFileSync('git', ['-C', reference, ...args], { encoding: 'utf8', windowsHide: true }).trimEnd();
}
function listeners() {
  // Read only process identity, not command line or environment (which may
  // contain credentials). Addresses/ports are fixed, never process-name kill.
  const ps = `
    $ErrorActionPreference = 'Stop'
    $items = foreach ($port in @(8899, 9999)) {
      $sockets = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $port -State Listen)
      if ($sockets.Count -ne 1) { throw 'Unexpected listening socket count' }
      $p = Get-CimInstance Win32_Process -Filter "ProcessId = $($sockets[0].OwningProcess)"
      if ($null -eq $p) { throw 'Missing listener process' }
      $parent = Get-CimInstance Win32_Process -Filter "ProcessId = $($p.ParentProcessId)"
      [ordered]@{ port=$port; pid=[int]$p.ProcessId; parentPid=[int]$p.ParentProcessId;
        executable=$p.ExecutablePath; startedUtc=$p.CreationDate.ToUniversalTime().ToString('o');
        parentExecutable=$parent.ExecutablePath; parentStartedUtc=$parent.CreationDate.ToUniversalTime().ToString('o') }
    }
    ConvertTo-Json -InputObject @($items) -Depth 4 -Compress`;
  const value = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true }));
  requireThat(Array.isArray(value) && value.length === 2 && value[0].port === 8899 && value[1].port === 9999, 'Unexpected listener identity');
  const candidateExe = path.join(embedded, 'rt/python/python.exe');
  requireThat(path.resolve(value[0].executable).toLowerCase() === path.resolve(candidateExe).toLowerCase(), 'Python listener executable is not the observed candidate; review first');
  return value;
}
function snapshot() {
  const head = git('rev-parse', 'HEAD');
  requireThat(head === expectedHead, 'Reference checkout HEAD changed');
  const sourcePairs = Object.fromEntries(sourceFiles.map(file => {
    const checkout = textHashes(path.join(reference, file));
    const installed = textHashes(path.join(candidateProject, file));
    return [file, { checkout, installed, lfNormalizedEqual: checkout.lfNormalizedSha256 === installed.lfNormalizedSha256 }];
  }));
  const javaSources = Object.fromEntries(Object.keys(javaSourceHashes).map(file => [file, hashFile(path.join(reference, file))]));
  for (const [file, expected] of Object.entries(javaSourceHashes)) requireThat(javaSources[file] === expected, `Java projection source changed: ${file}`);
  const inputHashes = Object.fromEntries(Object.keys(inputs).map(file => [file, hashFile(path.join(root, file))]));
  for (const [file, expected] of Object.entries(inputs)) requireThat(inputHashes[file] === expected, `Evidence input changed: ${file}`);
  const epheFiles = Object.fromEntries(['semom06.se1', 'semo_00.se1', 'seplm06.se1', 'sepl_00.se1'].map(file => [file, {
    candidateInstalled: hashFile(path.join(candidateProject, 'flatlib-ctrad2/flatlib/resources/swefiles', file)),
    offlineSource0: hashFile(path.join(root, 'web/src-tauri/resources/ephe', file)),
  }]));
  return {
    head, trackedChangesUnderReference: git('status', '--porcelain', '--untracked-files=no', '--', '.'),
    listeners: listeners(), sourcePairs, javaSources, inputHashes, epheFiles,
    candidateSwissephExtensionSha256: hashFile(path.join(embedded, 'rt/python/Lib/site-packages/swisseph.cp311-win_amd64.pyd')),
    recorderSha256: hashFile(fileURLToPath(import.meta.url)),
  };
}
function readEvidence() {
  for (const [file, expected] of Object.entries(inputs)) requireThat(hashFile(path.join(root, file)) === expected, `Evidence input changed: ${file}`);
  const old = JSON.parse(gunzipSync(readFileSync(path.join(root, Object.keys(inputs)[0]))));
  const source = JSON.parse(gunzipSync(readFileSync(path.join(root, Object.keys(inputs)[1]))));
  const java = readFileSync(path.join(root, Object.keys(inputs)[2]), 'utf8').trimEnd().split('\n').map(line => JSON.parse(line));
  requireThat(source.git.head === expectedHead && source.cases.length === 9 && source.swissephVersion === '2.10.03', 'Unexpected source0 evidence');
  requireThat(java[0].event === 'manifest' && java.at(-1).event === 'completion' && java.at(-1).complete === true, 'Unexpected Java recording');
  const javaController = readFileSync(path.join(reference, controller), 'utf8');
  const javaHelper = readFileSync(path.join(reference, helper), 'utf8');
  for (const [file, expected] of Object.entries(javaSourceHashes)) requireThat(hashFile(path.join(reference, file)) === expected, `Java source changed: ${file}`);
  const block = javaController.split('private static final String[] OPTIONAL_KEYS = new String[] {')[1]?.split('};')[0];
  requireThat(block && javaHelper.split('params.put("_v", "cls1");').length === 2, 'Java forwarding structure changed');
  const clean = block.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const keys = [...clean.matchAll(/"([A-Za-z0-9_]+)"/g)].map(match => match[1]);
  requireThat(keys.length === 141 && new Set(keys).size === 141, 'Java optional key inventory changed');
  const allowed = new Set(keys);
  const planned = ids.map(id => {
    const prior = one(old.cases, item => item.id === id, `old ${id}`);
    const src = one(source.cases, item => item.id === id, `source0 ${id}`);
    const javaPlan = one(java[0].cases, item => item.id === id && item.suite === 'pc-analysis-original-params-to-java', `Java plan ${id}`);
    const recorded = one(java, item => item.id === id && item.suite === 'pc-analysis-original-params-to-java' && item.event === 'decoded', `Java response ${id}`);
    requireThat(prior.status === 200 && isDeepStrictEqual(prior.request, javaPlan.original), `Old request mismatch ${id}`);
    requireThat(isDeepStrictEqual(prior.request.body, src.oldRequestBody) && isDeepStrictEqual(prior.request.body.params, javaPlan.request.body), `Input mismatch ${id}`);
    requireThat(recorded.decodeError === null && recorded.decodedJson?.ResultCode === 0 && recorded.decodedJson?.Result, `Invalid recorded Java response ${id}`);
    const p = prior.request.body.params;
    for (const key of ['date', 'time', 'zone', 'lat', 'lon']) requireThat(typeof p[key] === 'string', `Unexpected input ${id}/${key}`);
    requireThat(Number.isInteger(p.hsys), `Unexpected hsys ${id}`);
    const projected = Object.fromEntries(['date', 'time', 'zone', 'lat', 'lon', 'hsys'].map(key => [key, p[key]]));
    for (const [key, value] of Object.entries(p)) if (allowed.has(key)) projected[key] = value;
    projected._v = 'cls1';
    const body = src.javaForwardedPythonRequestReconstructed;
    requireThat(isDeepStrictEqual(projected, body) && src.javaForwardedPythonObservation.ok === true, `Forwarded projection mismatch ${id}`);
    return { suite: 'active-python-analysis', id, endpoint: '/astroextra/analysis', body,
      source0: src.javaForwardedPythonObservation.pythonResponse, java: recorded.decodedJson.Result };
  });
  const oldChart = one(old.cases, item => item.id === 'actual-factory-nondefault-custom-signed', 'old chart');
  // WebChartSrv is mounted at /; Java's AstroHelper.getChart also posts to /.
  planned.push({ suite: 'active-python-chart', id: ids[0], endpoint: '/', body: planned[0].body,
    oldChart: oldChart.response?.response?.Result });
  return planned;
}
function differences(actual, expected) {
  let exactCount = 0, outsidePolicyCount = 0;
  const examples = [];
  const bits = new DataView(new ArrayBuffer(8));
  function bitPattern(number) { bits.setFloat64(0, number, false); return bits.getBigUint64(0, false); }
  function record(pointer, a, b, outside) {
    exactCount++; if (outside) outsidePolicyCount++;
    if (examples.length < 200) examples.push({ pointer, actual: a, expected: b, outsidePolicy: outside });
  }
  function walk(a, b, pointer) {
    if (a === b) return;
    if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b)) {
      const x = bitPattern(a), y = bitPattern(b), deltaBits = x > y ? x - y : y - x;
      record(pointer, a, b, !(deltaBits <= 8n || Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(b), 1)));
      return;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length) record(`${pointer}/length`, a.length, b.length, true);
      for (let i = 0; i < Math.min(a.length, b.length); i++) walk(a[i], b[i], `${pointer}/${i}`);
      return;
    }
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (['receivedAt', 'coreVersion', 'timingMs', 'calculatedAt'].includes(key)) continue;
        const child = `${pointer}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`;
        if (!(key in a) || !(key in b)) record(child, key in a ? a[key] : null, key in b ? b[key] : null, true);
        else walk(a[key], b[key], child);
      }
      return;
    }
    record(pointer, a, b, true);
  }
  walk(actual, expected, '');
  return { exactDifferenceCount: exactCount, outsidePolicyCount, policy: '8 ULP or 1e-12 relative with floor 1', examples, examplesTruncated: exactCount > examples.length };
}
function points(chartResult) {
  const objects = chartResult?.chart?.objects;
  const lots = chartResult?.lots;
  requireThat(Array.isArray(objects) && Array.isArray(lots), 'Chart response lacks objects or lots');
  return Object.fromEntries(['Asc', 'Moon', 'Syzygy'].map(id => [id, one(objects, item => item.id === id, `chart ${id}`)]).concat(
    ['Pars Life', 'Pars Radix'].map(id => [id, one(lots, item => item.id === id, `chart ${id}`)])));
}
function outputPath(argument) {
  requireThat(argument.endsWith('.jsonl'), 'Output must end in .jsonl');
  const absolute = path.resolve(argument);
  requireThat(realpathSync(path.dirname(absolute)).toLowerCase() === scratch.toLowerCase(), 'Output must be a new file directly in the task scratch directory');
  return path.join(scratch, path.basename(absolute));
}

const args = process.argv.slice(2);
const repeatTrue = args[0] === '--repeat-true';
if (repeatTrue) args.shift();
requireThat((args.length === 1 && args[0] === '--manifest') || (args.length === 2 && args[0] === '--output'),
  'Usage: node scripts/audit/record-pc-analysis-live-python.mjs [--repeat-true] (--manifest | --output .scratch/backend-technique-completion/NEW.jsonl)');
const allEvidence = readEvidence();
const plan = repeatTrue
  ? [{ ...allEvidence[2], iteration: 1 }, { ...allEvidence[2], iteration: 2 },
     { ...allEvidence[3], id: allEvidence[2].id, body: allEvidence[2].body }]
  : allEvidence;
const before = snapshot();
const manifest = {
  event: 'manifest', format: 'horosa-pc-analysis-active-python-diagnostic-v1', createdUtc: new Date().toISOString(), complete: false,
  scope: 'Fixed Python HTTP requests; forwarded bodies reconstructed from source, not observed wire bytes. No Java request, cache clearing, nonce, or environment mutation.',
  endpointBase: python, reference, candidateProject, sourceBuildVerified: false, processLoadedModulesVerified: false, environmentVerified: false,
  referenceSnapshotBefore: before, planned: plan.map(({ suite, id, endpoint, body, iteration }) => ({ suite, id, iteration: iteration ?? null, request: { method: 'POST', endpoint, body, bodyText: JSON.stringify(body) } })),
};
if (args[0] === '--manifest') { process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`); process.exit(0); }

const output = outputPath(args[1]);
// The Python service normally returns plaintext JSON. Support its encrypted
// flag with the same in-memory UI decryptor used by the Java final recorder.
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const secret = /export const SignatureKey = ['"]([^'"]+)/.exec(constants)?.[1];
requireThat(Boolean(secret), 'Reference protocol secret unavailable for response redaction');
const { build } = await import(pathToFileURL(path.join(root, 'web/node_modules/esbuild/lib/main.js')).href);
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'pc-analysis-live-python-recorder.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const module = new Module(path.join(root, 'pc-analysis-live-python-recorder.cjs'));
module.filename = path.join(root, 'pc-analysis-live-python-recorder.cjs');
module.paths = Module._nodeModulePaths(root);
module._compile(bundle.outputFiles[0].text, module.filename);
requireThat(typeof module.exports.decryptRSA === 'function', 'Reference decryptor unavailable');
requireThat(isDeepStrictEqual(snapshot(), before), 'Snapshot changed while preparing recorder');
const fd = openSync(output, 'wx', 0o600);
const emit = event => { writeFileSync(fd, `${JSON.stringify(event)}\n`); fsyncSync(fd); };
let started = 0, responded = 0, decoded = 0, errors = 0;
const previous = new Map();
try {
  emit(manifest);
  for (const item of plan) {
    const bodyText = JSON.stringify(item.body);
    emit({ event: 'request-start', suite: item.suite, id: item.id, iteration: item.iteration ?? null, utc: new Date().toISOString(), request: { method: 'POST', endpoint: item.endpoint, body: item.body, bodyText } });
    started++;
    let response, raw;
    try {
      response = await fetch(python + item.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: bodyText, redirect: 'manual', signal: AbortSignal.timeout(120000) });
      raw = Buffer.from(await response.arrayBuffer());
    } catch (error) {
      errors++;
      const code = typeof error?.cause?.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(error.cause.code) ? error.cause.code : null;
      emit({ event: 'request-error', suite: item.suite, id: item.id, utc: new Date().toISOString(), stage: 'fetch-or-read', httpStatus: response?.status ?? null, errorType: String(error?.name || 'Error'), code });
      break;
    }
    const omittedResponseHeaderNames = [], responseHeaders = [];
    const privateHeader = /^(?:set-cookie|cookie|authorization|proxy-authorization|signature|token|x-auth-token)$/i;
    for (const [name, value] of response.headers) (privateHeader.test(name) ? omittedResponseHeaderNames : responseHeaders).push(privateHeader.test(name) ? name : [name, value]);
    if (raw.includes(Buffer.from(secret)) || response.statusText.includes(secret) || responseHeaders.some(([, value]) => value.includes(secret))) {
      errors++;
      emit({ event: 'request-error', suite: item.suite, id: item.id, utc: new Date().toISOString(), httpStatus: response.status, stage: 'sensitive-response-blocked', errorType: 'SensitiveResponseBlocked' });
      break;
    }
    emit({ event: 'response', suite: item.suite, id: item.id, utc: new Date().toISOString(), httpStatus: response.status, statusText: response.statusText,
      responseHeaders, omittedResponseHeaderNames, rawBodyBase64: raw.toString('base64'), rawBodySha256: sha(raw), bodyByteSemantics: 'Fetch-delivered body after HTTP content decoding' });
    responded++;
    let decodedText, decodedJson, decodeError = null;
    try {
      const rawText = new TextDecoder('utf-8', { fatal: true }).decode(raw);
      const encrypted = response.headers.get('Encrypted');
      if (encrypted === '1') decodedText = module.exports.decryptRSA(rawText);
      else if (encrypted === null || encrypted === '0') decodedText = rawText;
      else throw Error('Unsupported encrypted response mode');
      decodedJson = JSON.parse(decodedText);
      if (response.status !== 200 || decodedJson?.err) throw Error('Python response is not a successful payload');
      if (item.suite === 'active-python-analysis') requireThat(Array.isArray(decodedJson?.extraLots), 'Analysis response lacks lots');
      else points(decodedJson);
    } catch (error) {
      decodeError = { stage: decodedText === undefined ? 'decrypt-or-utf8' : decodedJson === undefined ? 'json-parse' : 'payload-validation', errorType: String(error?.name || 'Error') };
    }
    if (typeof decodedText === 'string' && decodedText.includes(secret)) {
      errors++;
      emit({ event: 'request-error', suite: item.suite, id: item.id, utc: new Date().toISOString(), stage: 'sensitive-response-blocked', errorType: 'SensitiveResponseBlocked' });
      break;
    }
    emit({ event: 'decoded', suite: item.suite, id: item.id, utc: new Date().toISOString(), decodedText: decodedText ?? null, decodedJson: decodedJson ?? null, decodeError });
    if (decodeError) { errors++; console.log(`${item.suite}/${item.id}: HTTP ${response.status}, invalid payload`); continue; }
    decoded++;
    if (item.suite === 'active-python-analysis') {
      const prior = previous.get(bodyText);
      emit({ event: 'comparison', suite: item.suite, id: item.id, iteration: item.iteration ?? null, utc: new Date().toISOString(),
        liveVsSource0: differences(decodedJson, item.source0), liveVsRecordedJava: differences(decodedJson, item.java),
        liveVsPreviousIdenticalInput: prior === undefined ? null : differences(decodedJson, prior) });
      previous.set(bodyText, decodedJson);
    } else {
      emit({ event: 'chart-points', suite: item.suite, id: item.id, utc: new Date().toISOString(), live: points(decodedJson), oldPcChart: points(item.oldChart) });
    }
    console.log(`${item.suite}/${item.id}: HTTP ${response.status}, decoded`);
  }
  let after = null, snapshotError = null;
  try { after = snapshot(); } catch (error) { snapshotError = String(error?.name || 'Error'); }
  const unchanged = after !== null && isDeepStrictEqual(before, after);
  const complete = started === plan.length && responded === plan.length && decoded === plan.length && errors === 0 && unchanged;
  emit({ event: 'completion', utc: new Date().toISOString(), planned: plan.length, started, responded, decoded, errors, complete,
    referenceSnapshotAfter: after, referenceSnapshotUnchanged: unchanged, snapshotError });
  if (!complete) process.exitCode = 1;
} finally { closeSync(fd); }
