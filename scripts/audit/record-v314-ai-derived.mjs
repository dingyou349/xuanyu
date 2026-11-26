// Re-run the independent reference recorders against the pinned 3.14 source.
// Old 3.13 fixtures remain intact. No Horosa native endpoint is used here.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const referenceRepo = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows');
const prefix = 'local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const pin = 'b22bf2d0310a779ed9d4d3b5c55071dc0130c43f';
const referenceSrc = path.join(referenceRepo, prefix, 'astrostudyui/src');
const definitions = {
  divisional: ['gen-ai-divisional-mount-v313.mjs', 'ai-divisional-mount-v313-oracle.json', 'ai-divisional-mount-v314-oracle.json'],
  transformed: ['gen-ai-transformed-mount-v313.mjs', 'ai-transformed-mount-v313-oracle.json', 'ai-transformed-mount-v314-oracle.json'],
  relative: ['gen-ai-relative-mount-v313.mjs', 'ai-relative-mount-v313-oracle.json', 'ai-relative-mount-v314-oracle.json'],
  germany: ['gen-germany-mount-v313.mjs', 'ai-germany-mount-v313-oracle.json', 'ai-germany-mount-v314-oracle.json'],
  relocation: ['gen-ai-relocation-mount-v314.mjs', 'ai-relocation-mount-v314-oracle.json', 'ai-relocation-mount-v314-oracle.json'],
};
const [group, option] = process.argv.slice(2);
if (!Object.hasOwn(definitions, group) || (option && option !== '--write'))
  throw Error('Usage: node scripts/audit/record-v314-ai-derived.mjs divisional|transformed|relative|germany|relocation [--write]');
const git = (...args) => execFileSync('git', ['-C', referenceRepo, ...args], { maxBuffer: 32 * 1024 * 1024 });
// Git compares tracked source to the exact release commit, including unstaged edits.
// Existing untracked pycache files are not executable source inputs.
const scopes = ['astropy', 'flatlib-ctrad2', 'astrostudysrv', 'astrostudyui/src'];
git('diff', '--exit-code', pin, '--', ...scopes.map(dir => `${prefix}/${dir}`));
const treeObjects = Object.fromEntries(scopes.map(dir => [dir, git('rev-parse', `${pin}:${prefix}/${dir}`).toString().trim()]));
const manifestFiles = [
  'astrostudyui/src/utils/astroAiSnapshot.js',
  'astrostudyui/src/components/astro/AstroRelative.js',
  'astrostudyui/src/components/germany/AstroMidpoint.js',
  'astropy/websrv/webchartsrv.py',
  'astropy/astrostudy/perchart.py',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java',
  'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java',
  ...(group === 'relocation' ? [
    'astrostudyui/src/components/auxchart/AstroRelocationLab.js',
    'astrostudyui/src/utils/chartDetails.js',
    'astrostudyui/src/utils/derivedAstroSnapshot.js',
    'astropy/astrostudy/chart_details.py',
  ] : []),
];
const sourceFiles = Object.fromEntries(manifestFiles.map(file => {
  const bytes = git('show', `${pin}:${prefix}/${file}`);
  return [file, { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }];
}));
const [recorderName, oldFixture, newFixture] = definitions[group];
const recorderPath = path.join(root, 'scripts/ai-oracle', recorderName);
const recorder = readFileSync(recorderPath, 'utf8');
const provenance = {
  referenceCommit: pin, referenceTreeObjects: treeObjects, sourceFiles,
  recorder: `scripts/ai-oracle/${recorderName}`,
  recorderSha256: createHash('sha256').update(recorder).digest('hex'),
  referenceTransport: 'Original recorder transport: Java 127.0.0.1:9999 and Python 127.0.0.1:8899; no endpoint substitution',
};
// Curated, compressed reference fixtures follow the existing relocation fixture.
const output = path.join(root, 'web/tests/fixtures', `${newFixture}.gz`);
const nativeOutput = group === 'relative'
  ? path.join(root, 'rust/horosa-contract/test-data/relative-composite-v314-lots.json')
  : group === 'germany' ? path.join(root, 'rust/horosa-contract/test-data/germany-declination-v314.json') : null;
const sectProjection = chart => ({
  isDiurnal: chart.isDiurnal,
  planets: chart.objects.filter(point => ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(point.id))
    .map(({ id, ofSect, hayyiz }) => ({ id, ofSect, hayyiz })),
});
const nativeProjection = data => group === 'relative' ? ({
  source: data.source, provenance: data.provenance,
  cases: data.cases.filter(item => item.tab === 'Composite').map(item => ({
    id: item.id, params: item.params, lots: item.snapshot.result.lots,
    points: item.snapshot.result.chart.objects.filter(point => ['Asc', 'Pars Fortuna'].includes(point.id)),
  })),
  influenceCases: data.cases.filter(item => item.tab === 'Synastry').map(item => ({
    id: item.id, params: item.params,
    innerLots: item.snapshot.result.inner.lots, outerLots: item.snapshot.result.outer.lots,
    sect: { inner: sectProjection(item.snapshot.result.inner.chart), outer: sectProjection(item.snapshot.result.outer.chart) },
  })),
}) : ({
  source: data.source, provenance: data.provenance,
  cases: data.cases.filter(item => item.midpoint?.declination).map(item => ({
    id: item.id,
    params: { ...item.params, school: item.disp.school, orb: item.disp.orb, frames: false, declination: true },
    expected: item.midpoint.declination,
  })),
});
if (!option) {
  const prior = JSON.parse(gunzipSync(readFileSync(output)).toString('utf8'));
  const { runtime: _runtime, ...recorded } = prior.provenance || {};
  if (JSON.stringify(recorded) !== JSON.stringify(provenance)) throw Error('Pinned source/recorder provenance changed');
  if (!Array.isArray(prior.cases) || !prior.cases.length) throw Error('Reference capture is empty');
  if (nativeOutput && JSON.stringify(JSON.parse(readFileSync(nativeOutput, 'utf8'))) !== JSON.stringify(nativeProjection(prior)))
    throw Error('Native regression projection differs from the independently captured response');
  console.log(JSON.stringify({ group, cases: prior.cases.length, provenanceVerified: true }));
  process.exit(0);
}

// The source checkout and the server's installed source are different trees.
// Prove the executing Python files match the release, allowing CRLF only,
// and record the installed Java artifacts rather than assuming the envelope
// is a transparent proxy (it also adds the calendar and true solar time).
const runtimeRoot = process.env.HOROSA_REFERENCE_RUNTIME;
if (!runtimeRoot) throw Error('Set HOROSA_REFERENCE_RUNTIME to the running reference embedded-runtime directory');
const pythonScopes = ['astropy/astrostudy', 'astropy/websrv', 'flatlib-ctrad2/flatlib'];
const runtimeSources = git('ls-tree', '-r', '--name-only', pin, '--', ...pythonScopes.map(dir => `${prefix}/${dir}`))
  .toString().trim().split('\n').filter(file => file.endsWith('.py')).map(file => file.slice(prefix.length + 1));
const runtimeHashes = runtimeSources.map(file => {
  const expected = git('show', `${pin}:${prefix}/${file}`).toString().replace(/\r\n/g, '\n');
  const installed = readFileSync(path.join(runtimeRoot, 'project', file), 'utf8').replace(/\r\n/g, '\n');
  if (installed !== expected) throw Error(`Running reference source differs from the release: ${file}`);
  return [file, createHash('sha256').update(installed).digest('hex')];
});
const artifacts = ['runtime.manifest.json', ...['astrostudy-1.0.0.jar', 'astrostudycn-1.0.0.jar']
  .map(file => `astrostudyboot-exploded/BOOT-INF/lib/${file}`)];
const runtime = {
  sourceFiles: runtimeHashes.length,
  normalizedSourceTreeSha256: createHash('sha256').update(JSON.stringify(runtimeHashes)).digest('hex'),
  artifacts: Object.fromEntries(artifacts.map(file => {
    const bytes = readFileSync(path.join(runtimeRoot, 'rt/bundle', file));
    return [file, { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }];
  })),
};

const capture = path.join(root, 'target/.v314-ui-preview', `ai-${group}-reference-capture.json`);
mkdirSync(path.dirname(capture), { recursive: true });
const replaceOnce = (text, before, after) => {
  if (text.split(before).length !== 2) throw Error(`Recorder adapter boundary changed: ${before}`);
  return text.replace(before, after);
};
let code = replaceOnce(recorder,
  "const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');",
  `const root = ${JSON.stringify(root)};`);
code = replaceOnce(code, `path.join(root, 'web/tests/fixtures/${oldFixture}')`, JSON.stringify(capture));
code = code.replace(/from '(\.\.?\/[^']+)'/g, (_match, specifier) =>
  `from ${JSON.stringify(pathToFileURL(path.resolve(path.dirname(recorderPath), specifier)).href)}`);

const originalFetch = globalThis.fetch;
const previousSource = process.env.HOROSA_ORIGINAL_SRC;
process.env.HOROSA_ORIGINAL_SRC = referenceSrc;
let requestCount = 0;
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  if (url.hostname !== '127.0.0.1' || !['9999', '8899'].includes(url.port))
    throw Error('Reference recorder attempted a non-reference endpoint');
  requestCount++;
  const response = await originalFetch(url, init);
  if (!response.ok) throw Error(`Reference ${url.pathname} returned HTTP ${response.status}`);
  return response;
};
try {
  try {
    await import(`data:text/javascript;base64,${Buffer.from(code + '\n//# sourceURL=horosa-reference-recorder.mjs').toString('base64')}`);
  } catch (error) {
    // Data URL stacks contain the entire recorder; keep diagnostics readable.
    throw Error(`${group}: ${error instanceof Error ? error.message : String(error)}`);
  }
} finally {
  globalThis.fetch = originalFetch;
  if (previousSource === undefined) delete process.env.HOROSA_ORIGINAL_SRC;
  else process.env.HOROSA_ORIGINAL_SRC = previousSource;
}
const data = JSON.parse(readFileSync(capture, 'utf8'));
data.source = `Independent Starque v3.14 ${pin}; synthetic inputs, original reference service chain plus reference UI formatter`;
data.provenance = { ...provenance, runtime };
writeFileSync(output, gzipSync(JSON.stringify(data, null, 2) + '\n', { level: 9 }));
if (nativeOutput) writeFileSync(nativeOutput, JSON.stringify(nativeProjection(data), null, 2) + '\n');
console.log(JSON.stringify({ group, cases: data.cases.length, referenceRequests: requestCount, output }));
