// Complete source-bound AI relationship text through the real HTTP gateway.
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-relative-mount-v313-oracle.json'), 'utf8'));
const byId = id => fixture.cases.find(item => item.id === id);
const out = await build({ stdin: { contents: "export {computeRelativeMount} from './web/src/ai/relativeMountComputation.ts';", resolveDir: root, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, '__relative_automatic_audit.cjs'));
mod.filename = path.join(root, '__relative_automatic_audit.cjs'); mod.paths = Module._nodeModulePaths(root);
mod._compile(out.outputFiles[0].text, mod.filename);
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const endpoint = process.env.HOROSA_MOUNT_TEST_URL || 'http://127.0.0.1:19091';
async function request(pathname, body) {
  const response = await fetch(`${endpoint}${pathname}`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const result = await response.json();
  if (!response.ok || Number(result.ResultCode || result.response?.ResultCode || 0) !== 0)
    throw Error(`${pathname}: ${response.status} ${JSON.stringify(result).slice(0, 300)}`);
  return result.Result ?? result.response?.Result ?? result;
}
const native = (method, params) => request('/api/v1/predict/native', { endpoint: 'astro_predictive_native', method, params });
const pc = (operation, params) => request('/api/v1/pc/operations', { version: 1, operation, params });
function differences(want, got) {
  const a = want.split('\n'), b = got.split('\n');
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const removed = [], added = []; let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) removed.push(a[i++]);
    else added.push(b[j++]);
  }
  return { removed: [...removed, ...a.slice(i)], added: [...added, ...b.slice(j)] };
}
const inputs = ['default', 'sidereal'].map(suffix => {
  const comp = byId(`compare-${suffix}`), parts = [comp, byId(`composite-${suffix}`), byId(`influence-${suffix}`), byId(`score-${suffix}`)];
  const expected = parts.map((item, i) => i ? item.expected.slice(item.expected.indexOf('\n[') + 1) : item.expected).join('\n\n');
  return { id: suffix, item: comp, kind: 'relative', expected };
});
for (const id of ['composite-whole-family', 'composite-polar']) {
  const item = byId(id); inputs.push({ id, item, kind: 'composite', expected: item.expected });
}
let failures = 0;
for (const { id, item, kind, expected } of inputs) {
  const { inner, outer, relative: _relative, ...settings } = item.params;
  const a = { ...inner, ...settings, name: '合成甲' }, b = { ...outer, name: '合成乙' };
  try {
    const result = await mod.exports.computeRelativeMount(a, b, kind, { native, pc });
    if (result.content === expected && !result.missing.length) console.log(`${id}: ${result.content.length} 字全文一致`);
    else {
      const diff = differences(expected, result.content); failures++;
      console.log(`${id}: 缺 ${diff.removed.length} 行 / 增 ${diff.added.length} 行；缺项 ${result.missing.join(',') || '无'}\n参考: ${diff.removed.slice(0, 10).join('\n')}\n本地: ${diff.added.slice(0, 10).join('\n')}`);
    }
  } catch (error) { failures++; console.log(`${id}: ${error.message}`); }
}
process.exitCode = failures ? 1 : 0;
