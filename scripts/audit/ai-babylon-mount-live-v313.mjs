// Compare the complete local automatic Babylon body against the frozen live-reference output.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const esbuild = require('../../web/node_modules/esbuild');
const Module = require('node:module');
const repo = process.cwd();
const fixture = JSON.parse(await readFile(path.join(repo, 'web/tests/fixtures/ai-babylon-mount-v313-oracle.json'), 'utf8'));
const rpc = {
  name: 'live-service',
  setup(build) {
    build.onResolve({ filter: /(?:^|\/)tauriBridge$/ }, args => ({ path: args.path, namespace: 'live-service' }));
    build.onLoad({ filter: /.*/, namespace: 'live-service' }, () => ({ contents: 'export const invokeUniversalBackendRpc = (...args) => globalThis.__babylonLiveRpc(...args);', loader: 'js' }));
  },
};
globalThis.__babylonLiveRpc = async (endpoint, params) => {
  const res = await fetch('http://127.0.0.1:8090/api/v1/predict/native', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, params }),
    signal: AbortSignal.timeout(120000),
  });
  const body = await res.json();
  if (!res.ok) throw Error(`local ephemeris HTTP ${res.status}: ${JSON.stringify(body).slice(0, 500)}`);
  return body;
};
const bundle = await esbuild.build({
  stdin: { contents: "export * from './platform/babylon/mountSnapshot';", resolveDir: path.join(repo, 'web/src'), loader: 'ts' },
  bundle: true, write: false, platform: 'node', format: 'cjs', target: 'node20', plugins: [rpc], logLevel: 'silent',
});
const mod = new Module(path.join(repo, 'web/src/__babylon_live.cjs'));
mod.filename = path.join(repo, 'web/src/__babylon_live.cjs');
mod.paths = Module._nodeModulePaths(path.dirname(mod.filename));
mod._compile(bundle.outputFiles[0].text, mod.filename);
const { babylonMountParams, buildBabylonMountSnapshot } = mod.exports;
const fields = require('../../pc-contract/operations.v1.json').operations['astro.chart'].fields;
const inputs = fixture.cases.map(item => ({ item, params: { ...item.birth, ...item.settings }, name: item.id }));
const first = fixture.cases[0];
// sourceParams normalizes directional coordinates to numeric degrees before the automatic path.
inputs.push({ item: first, params: { ...first.birth, ...first.settings, lat: 26 + 4 / 60, lon: 119 + 19 / 60 }, name: 'numeric-source' });
for (const { item, params, name } of inputs) {
  const requested = babylonMountParams(params);
  const input = Object.fromEntries(Object.entries(requested).filter(([key]) => Object.hasOwn(fields, key)));
  input.lat = String(input.lat); input.lon = String(input.lon);
  const response = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 1, operation: 'astro.chart', params: input }), signal: AbortSignal.timeout(120000),
  });
  const body = await response.json();
  if (!response.ok || body.response?.ResultCode !== 0) throw Error(`${name}: chart failed: ${JSON.stringify(body).slice(0, 500)}`);
  const text = await buildBabylonMountSnapshot(body.response.Result, params);
  if (text !== item.expected) {
    const expected = item.expected.split('\n');
    const actual = text.split('\n');
    const differences = Array.from({ length: Math.max(expected.length, actual.length) }, (_, i) => ({ line: i + 1, expected: expected[i], actual: actual[i] })).filter(x => x.expected !== x.actual);
    throw Error(`${name}: ${differences.length} line differences ${JSON.stringify(differences.slice(0, 6))}`);
  }
  process.stdout.write(`${name}: full text matches live reference\n`);
}
