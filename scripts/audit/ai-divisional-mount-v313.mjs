// Real local gateway vs independent reference page snapshots (synthetic cases).
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const oracle = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-divisional-mount-v313-oracle.json'), 'utf8'));
const out = await build({ stdin: { contents: "export {computeDivisionalMount} from './web/src/ai/divisionalMountComputation.ts';", resolveDir: root, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, '__divisional_audit.cjs'));
mod.filename = path.join(root, '__divisional_audit.cjs'); mod.paths = Module._nodeModulePaths(root);
mod._compile(out.outputFiles[0].text, mod.filename);
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const base = process.env.HOROSA_MOUNT_TEST_URL || 'http://127.0.0.1:19091';
function differences(want, got) {
  const a = want.split('\n'), b = got.split('\n');
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const removed = [], added = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) removed.push(a[i++]);
    else added.push(b[j++]);
  }
  return { removed: [...removed, ...a.slice(i)], added: [...added, ...b.slice(j)] };
}
let failed = 0;
for (const item of oracle.cases) {
  const invoke = async (endpoint, payload) => {
    const response = await fetch(`${base}/api/v1/predict/native`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint, ...payload }), signal: AbortSignal.timeout(60000) });
    const data = await response.json();
    if (!response.ok || data.ResultCode !== 0) throw Error(`${item.id}: gateway error ${response.status}`);
    return data.Result;
  };
  const calculate = async ({ params }) => {
    const response = await fetch(`${base}/api/v1/pc/operations`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ version: 1, operation: 'astro.chart', params }), signal: AbortSignal.timeout(60000) });
    const data = await response.json();
    if (!response.ok || !data?.response?.Result) throw Error(`${item.id}: calendar error ${response.status}`);
    return { result: data.response.Result };
  };
  const key = item.method === 'chart13' ? 'hellenastro' : 'dwadasamsa';
  const actual = await mod.exports.computeDivisionalMount({ params: item.params }, item.params, key, { invoke, calculate });
  if (actual === item.expected) console.log(`${item.id}: 完整正文一致`);
  else {
    const diff = differences(item.expected, actual);
    console.log(`${item.id}: 缺 ${diff.removed.length} 行 / 增 ${diff.added.length} 行\n参考: ${diff.removed.slice(0, 10).join('\n')}\n本地: ${diff.added.slice(0, 10).join('\n')}`);
    failed++;
  }
}
process.exitCode = failed ? 1 : 0;
