import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { verifyReferenceCaptureMode } from './lib/technique-http.mjs';
import { createMountReferenceRuntime, mountedCaptureFiles, mountSha256, referenceBackendClockHeaders, validateMountCapture } from './lib/ai-mount-reference-runtime.mjs';
import { defaultMountRuntime, mountVersionCommit, verifyMountReference } from './lib/ai-mount-reference-provenance.mjs';
import { captureDerivedReferenceMounts, captureRelativeReferenceScenario, REFERENCE_WESTERN_RECHECKS } from './lib/ai-mount-reference-derived.mjs';
import { buildReferenceSavedCase, REFERENCE_SAVED_CASE_KEYS, REFERENCE_SAVED_CASE_VARIANTS } from './lib/ai-mount-reference-saved-cases.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const catalogue = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-technique-catalog-v314.json'), 'utf8'));
const referenceVersion = process.env.XUANYU_AI_REFERENCE_VERSION || 'v3.14.0';
const commit = mountVersionCommit(referenceVersion, catalogue.source.commit);
const current = referenceVersion === 'v3.15.0';
const boundariesOnly = process.argv.length === 3 && process.argv[2] === '--boundaries';
if (process.argv.length !== 2 && !(current && boundariesOnly)) {
  throw Error('Reference recorder accepts --boundaries only for v3.15.0');
}
const prefix = catalogue.source.path.split('/astrostudyui/')[0];
const reference = realpathSync(process.env.XUANYU_REFERENCE_REPO || path.join(root, '../Horosa-Web-App-comprehensively-improved-Windows'));
const ui = path.join(reference, prefix, 'astrostudyui');
const runtimeRoot = realpathSync(process.env.XUANYU_REFERENCE_RUNTIME ||
  defaultMountRuntime(referenceVersion, root, process.env.LOCALAPPDATA));
function loopbackOrigin(variable, port) {
  const url = new URL(process.env[variable] || `http://127.0.0.1:${port}`);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) throw Error(`${variable} must be a local HTTP origin with an explicit port`);
  return url.origin;
}
const javaOrigin = loopbackOrigin('XUANYU_AI_REFERENCE_JAVA', 19999);
const pythonOrigin = loopbackOrigin('XUANYU_AI_REFERENCE_PYTHON', 18899);
const assetsOrigin = loopbackOrigin('XUANYU_AI_REFERENCE_ASSETS', 18004);
const servicePorts = (current ? [pythonOrigin, javaOrigin, assetsOrigin] : [pythonOrigin, javaOrigin])
  .map(origin => Number(new URL(origin).port));
const clock = '2026-11-15T00:00:10Z';
const out = path.join(root, 'target/reference-ai-mount');
const git = (...args) => execFileSync('git', ['-C', reference, ...args], { maxBuffer: 32 * 1024 * 1024 });
const payloadManifestPath = current ? process.env.XUANYU_REFERENCE_PAYLOAD_MANIFEST ||
  path.join(process.env.LOCALAPPDATA, 'Programs/Horosa/resources/rt/payload-manifest.json') : undefined;
const { sourceTrees, installedRuntime, javaClasses, javaClassesSha256 } = verifyMountReference({
  version: referenceVersion, commit, prefix, git, root, runtimeRoot, payloadManifestPath,
});

function serviceIdentity() {
  if (process.platform !== 'win32') throw Error('This recorder uses the installed Windows reference runtime');
  const shell = `
    $ErrorActionPreference = 'Stop'
    $services = foreach ($port in ${servicePorts.join(', ')}) {
      $listener = Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $port -State Listen
      if (@($listener).Count -ne 1) { throw "Expected one reference listener on $port" }
      $proc = Get-Process -Id $listener.OwningProcess
      $invocation = (Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $proc.Id)).CommandLine
      [pscustomobject]@{port=$port; pid=$proc.Id; executable=$proc.Path; started=$proc.StartTime.ToUniversalTime().Ticks.ToString(); invocation=$invocation}
    }
    ConvertTo-Json -InputObject @($services) -Compress
  `;
  const identities = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', shell], { encoding: 'utf8' }));
  const expected = [path.join(runtimeRoot, 'rt/python/python.exe'), path.join(runtimeRoot, 'rt/java/bin/java.exe')];
  for (const [index, item] of identities.slice(0, 2).entries()) {
    if (path.relative(expected[index], item.executable) !== '') throw Error(`Port ${item.port} belongs to another process`);
  }
  const pythonProfile = /(?<=\s)"?--horosa-reference-profile=([^"\s]*)"?\s*$/.exec(identities[0].invocation);
  verifyReferenceCaptureMode({ process: pythonProfile ? { referencePythonProfile: pythonProfile[1] } : {} });
  const java = identities[1].invocation.replaceAll('\\', '/');
  if (!java.includes(javaClasses.replaceAll('\\', '/')) || !java.includes(`--astrosrv=${pythonOrigin} `) ||
      !['paramhash.cache.enable', 'paramhash.cache.local.enable', 'paramhash.cache.redis.enable', 'cachehelper.needcache']
        .every(key => java.includes(`-D${key}=false `))) {
    throw Error('Start Java with start-ai-mount-reference.ps1 so it uses the pinned Python and no cached results');
  }
  if (current) {
    const assets = identities[2].invocation.replaceAll('\\', '/');
    const dist = path.join(runtimeRoot, 'rt/bundle/dist-file').replaceAll('\\', '/');
    if (!assets.includes(`-m http.server ${servicePorts[2]}`) || !assets.includes('--bind 127.0.0.1') || !assets.includes(dist)) {
      throw Error('Start the dedicated assets service from the pinned reference runtime');
    }
  }
  return identities.map(({ invocation, ...identity }) => ({ ...identity, executableSha256: mountSha256(readFileSync(identity.executable)),
    invocationSha256: mountSha256(invocation) }));
}
function writeCapture(name, value) {
  const file = path.join(out, name);
  const compressed = gzipSync(JSON.stringify(value), { level: 6 });
  writeFileSync(file + '.next', compressed);
  renameSync(file + '.next', file);
  return mountSha256(compressed);
}

function summarizeTrace(trace) {
  return trace.map(({ server, endpoint, method, status, error, requestText, wireRequestSha256, responseSha256, decodedText }) => ({
    server, endpoint, method, status, error, wireRequestSha256, responseSha256,
    ...(requestText === undefined ? {} : { requestSha256: mountSha256(requestText) }),
    ...(decodedText === undefined ? {} : { decodedSha256: mountSha256(decodedText) }),
  }));
}

const identities = serviceIdentity();
process.env.TZ = 'Asia/Shanghai';
const backendClockHeaders = referenceBackendClockHeaders(referenceVersion, clock, 480);
const runtime = await createMountReferenceRuntime({ ui, javaOrigin, pythonOrigin, assetsOrigin, now: clock, backendClockHeaders });
const { api } = runtime;
const profile = {
  chart: { kind: 'natal', birth: '1990-01-01 12:00:00', name: '合成目录验收', pos: '合成地点',
    zone: '+08:00', gpsLat: 30, gpsLon: 120, gender: 1 },
  case: { kind: 'timepoint', divTime: '2020-06-01 12:00:00', zone: '+08:00', gpsLat: 30, gpsLon: 120, gender: 1 },
};
const natalBoundary = { kind: 'natal', birth: '1985-06-20 09:30:00', name: '合成第二命盘', pos: '合成地点',
  zone: '+08:00', gpsLat: 30, gpsLon: 120, gender: 0 };
const eventBoundary = { kind: 'timepoint', divTime: '2020-06-01 23:46:00', name: '合成晚子时事盘',
  zone: '+08:00', gpsLat: 30, gpsLon: 120, gender: 0 };
const bodies = [];
const traces = [];
const variants = [];

function writeMountCapture(phase) {
  if (JSON.stringify(identities) !== JSON.stringify(serviceIdentity())) throw Error('Reference processes changed during capture');
  mkdirSync(out, { recursive: true });
  const files = mountedCaptureFiles(referenceVersion, phase);
  const provenance = { commit, sourceTrees, formatterBundleSha256: runtime.bundleSha256,
    installedRuntime, javaClassesSha256, javaOrigin, pythonOrigin, assetsOrigin, clock,
    ...(current ? { referenceVersion, backendClockHeaders, capturePhase: phase } : {}) };
  const httpArchiveSha256 = writeCapture(files.http, { version: 1, provenance, identities, profile, traces });
  writeCapture(files.bodies, { version: 2, provenance: { ...provenance, httpArchiveSha256 }, profile, bodies, variants });
  console.log(JSON.stringify({ phase, rows: bodies.length, ready: bodies.filter(row => row.status === 'ready').length,
    variants: variants.length, variantsReady: variants.filter(row => row.status === 'ready').length, output: out, files }));
}

async function referenceSource(scope, input) {
  const { source, error } = await api.buildSourceFromArgs(input);
  if (!source) throw Error(JSON.stringify(error));
  if (scope === 'chart') {
    // Both clients accept original archived coordinate strings as well as
    // equivalent coordinates entered using the map.
    Object.assign(source.record, { hsys: 1, zodiacal: 0, lat: input.lat ?? String(input.gpsLat),
      lon: input.lon ?? String(input.gpsLon), ...input.params });
  }
  return source;
}

function clearMountCaches(key) {
  api.clearRegisteredProcessCaches();
  for (const alias of api.getTechniqueAliasList(key)) api.clearModuleAISnapshot(alias);
}

async function captureV315Boundaries() {
  const entries = [
    { id: 'huangji-lunar-december', scope: 'chart', key: 'huangji', moment: '2013-02-08 12:00:00' },
    { id: 'huangji-before-lichun', scope: 'case', key: 'huangji', moment: '2024-02-04 16:25:00' },
    { id: 'taiyi-late-zi-before-lichun', scope: 'case', key: 'taiyi', moment: '2024-02-03 23:30:00' },
    { id: 'wuzhao-before-lichun', scope: 'case', key: 'wuzhao', moment: '2024-02-04 16:25:00' },
    { id: 'wuzhao-at-lichun-minute', scope: 'case', key: 'wuzhao', moment: '2024-02-04 16:26:00' },
    { id: 'shenyishu-at-lichun-minute', scope: 'case', key: 'shenyishu', moment: '2024-02-04 16:26:00' },
    { id: 'shenyishu-manual-hour', scope: 'case', key: 'shenyishu', moment: '2024-02-04 16:27:00',
      settings: { hourSource: 'manual', manualHour: 16 } },
    { id: 'guice-timepoint-baseline', scope: 'case', key: 'guice', moment: '2020-06-01 12:00:00' },
    { id: 'guice-timepoint-late-zi', scope: 'case', key: 'guice', moment: '2026-11-06 23:05:00' },
    { id: 'shaozi-civil-birth-year', scope: 'chart', key: 'shaozi', moment: '1990-05-17 08:30:00' },
    { id: 'suzhan-right-ascension-palaces', scope: 'chart', key: 'suzhan', moment: '1990-03-15 10:00:00',
      settings: { houseStartMode: 1 } },
    { id: 'qimen-overlays', scope: 'case', key: 'qimen', moment: '2024-02-04 16:26:00',
      settings: { showJiGan: true, showTianQin: true, showJianChu: true } },
  ];
  for (const { id, scope, key, moment, settings } of entries) {
    clearMountCaches(key);
    const input = scope === 'chart' ? { ...profile.chart, birth: moment } : { ...profile.case, divTime: moment };
    const source = await referenceSource(scope, input);
    const [entry] = await api.getAnalysisTechniqueContexts(source, [key], settings ? { techniqueOptions: { [key]: settings } } : {});
    const trace = runtime.takeTrace();
    const status = entry.status === 'regenerated' ? 'ready' : entry.status;
    variants.push({ id, scope, key, status, referenceStatus: entry.status, profile: input, settings, content: entry.content,
      bodySha256: mountSha256(entry.content), requests: summarizeTrace(trace) });
    traces.push({ id, scope, key, trace });
    console.log(`${id} ${status} · ${entry.content.length} 字符`);
  }
  validateMountCapture(bodies, variants, traces);
  writeMountCapture('boundaries');
}

if (boundariesOnly) {
  try {
    await captureV315Boundaries();
  } finally {
    runtime.close();
  }
  process.exit(0);
}

try {
  for (const [scope, keys] of [['chart', api.ANALYSIS_CHART_TECHNIQUES], ['case', api.ANALYSIS_CASE_TECHNIQUES]]) {
    if (JSON.stringify(keys) !== JSON.stringify(catalogue[scope])) throw Error(`Reference catalogue changed in ${scope}`);
    const source = await referenceSource(scope, profile[scope]);
    let derived;
    for (const key of keys) {
      api.clearRegisteredProcessCaches();
      let entry;
      let trace;
      let saved;
      if (scope === 'chart' && key === 'astrochart_like') derived = await captureDerivedReferenceMounts(runtime, source);
      const page = derived?.get(key);
      if (page) {
        ({ entry, trace } = page);
        if (page.issues.length) entry = { ...entry, status: 'incomplete', meta: { ...entry.meta, captureIssues: page.issues } };
      } else if (scope === 'chart' && key === 'relative') {
        const partner = await api.buildSourceFromArgs({ ...profile.chart, name: '合成对方', birth: '1991-02-03 04:05:06' });
        Object.assign(partner.source.record, { hsys: 1, zodiacal: 0, lat: source.record.lat, lon: source.record.lon });
        const content = await api.getPairSynastryText(source.record, partner.source.record);
        entry = { status: content ? 'ready' : 'missing', content, meta: { partner: partner.source.record } };
      } else {
        for (const alias of api.getTechniqueAliasList(key)) api.clearModuleAISnapshot(alias);
        if (scope === 'case' && REFERENCE_SAVED_CASE_KEYS.includes(key)) {
          const [withoutRecord] = await api.getAnalysisTechniqueContexts(source, [key]);
          const archived = await buildReferenceSavedCase(api, source, key);
          saved = { withoutRecord: withoutRecord.status, candidateInput: archived.candidateInput, record: archived.source.record };
          [entry] = await api.getAnalysisTechniqueContexts(archived.source, [key]);
        } else {
          [entry] = await api.getAnalysisTechniqueContexts(source, [key]);
        }
      }
      if (!entry || typeof entry.content !== 'string') throw Error(`Reference returned no context for ${scope}:${key}`);
      trace ??= runtime.takeTrace();
      const count = entry.content.length;
      traces.push({ scope, key, trace });
      bodies.push({ scope, key, status: entry.status, content: entry.content, meta: entry.meta,
        bodySha256: mountSha256(entry.content), requests: summarizeTrace(trace),
        ...(saved ? { saved: { withoutRecord: saved.withoutRecord, candidateInput: saved.candidateInput } } : {}) });
      if (saved) traces.at(-1).referenceRecord = saved.record;
      console.log(`${scope}/${key} ${entry.status} · ${count} 字符 · ${trace.length} 请求`);
    }
  }
  if (current) writeMountCapture('checkpoint');
  const relative = await captureRelativeReferenceScenario(runtime);
  variants.push({ id: relative.id, scope: 'chart', key: 'relative', status: relative.entry.status, content: relative.entry.content,
    candidateInput: relative.candidateInput, bodySha256: mountSha256(relative.entry.content), requests: summarizeTrace(relative.trace) });
  traces.push({ id: relative.id, scope: 'chart', key: 'relative', trace: relative.trace, meta: relative.entry.meta });
  const { source: timepoint } = await api.buildSourceFromArgs(profile.case);
  for (const { key, id } of REFERENCE_SAVED_CASE_VARIANTS) {
    clearMountCaches(key);
    const archived = await buildReferenceSavedCase(api, timepoint, key, id);
    const [entry] = await api.getAnalysisTechniqueContexts(archived.source, [key]);
    const trace = runtime.takeTrace();
    variants.push({ id, scope: 'case', key, status: entry.status, content: entry.content,
      bodySha256: mountSha256(entry.content), candidateInput: archived.candidateInput, requests: summarizeTrace(trace) });
    traces.push({ id, scope: 'case', key, trace, referenceRecord: archived.source.record });
  }
  for (const [scope, boundary] of [['chart', natalBoundary], ['case', eventBoundary]]) {
    const source = await referenceSource(scope, boundary);
    const excluded = new Set(scope === 'chart' ? ['relative'] : REFERENCE_SAVED_CASE_KEYS.filter(key => key !== 'mundane'));
    const derived = scope === 'chart' ? await captureDerivedReferenceMounts(runtime, source) : null;
    for (const key of catalogue[scope]) {
      if (excluded.has(key)) continue;
      const id = `${scope === 'chart' ? 'alternate-profile' : 'late-zi'}-${key}`;
      const page = derived?.get(key);
      let entry, trace, candidateInput, referenceRecord;
      if (page) {
        ({ entry, trace } = page);
        if (page.issues.length) entry = { ...entry, status: 'incomplete' };
      } else {
        clearMountCaches(key);
        if (scope === 'case' && key === 'mundane') {
          const archived = await buildReferenceSavedCase(api, source, key);
          referenceRecord = archived.source.record;
          [entry] = await api.getAnalysisTechniqueContexts(archived.source, [key]);
          candidateInput = archived.candidateInput;
        } else {
          [entry] = await api.getAnalysisTechniqueContexts(source, [key]);
        }
        trace = runtime.takeTrace();
      }
      variants.push({ id, scope, key, status: entry.status, content: entry.content, bodySha256: mountSha256(entry.content),
        ...(candidateInput ? { candidateInput } : { profile: boundary }), requests: summarizeTrace(trace) });
      traces.push({ id, scope, key, trace, ...(referenceRecord ? { referenceRecord } : {}) });
      console.log(`${id} ${entry.status} · ${entry.content.length} 字符`);
    }
  }
  for (const { id, key, profile, settings } of REFERENCE_WESTERN_RECHECKS) {
    clearMountCaches(key);
    const source = await referenceSource('chart', profile);
    const [entry] = await api.getAnalysisTechniqueContexts(source, [key], settings ? { techniqueOptions: { [key]: settings } } : {});
    const trace = runtime.takeTrace();
    const status = entry.status === 'regenerated' ? 'ready' : entry.status;
    variants.push({ id, scope: 'chart', key, status, referenceStatus: entry.status, content: entry.content,
      bodySha256: mountSha256(entry.content), profile, settings, requests: summarizeTrace(trace) });
    traces.push({ id, scope: 'chart', key, trace });
    console.log(`${id} ${entry.status} · ${entry.content.length} 字符`);
  }
  validateMountCapture(bodies, variants, traces);
  writeMountCapture('complete');
} finally {
  runtime.close();
}
// The reference browser modules register background cache maintenance timers.
process.exit(process.exitCode || 0);
