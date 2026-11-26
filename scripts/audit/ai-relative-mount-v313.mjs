// Full snapshot comparison against synthetic reference cases and the real local gateway.
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-relative-mount-v313-oracle.json'), 'utf8'));
const out = await build({ stdin: { contents: `import {buildRelativeSnapshotText} from './web/src/ai/original/misc/relativeSnapshot.ts';
  import {buildAstroSnapshotContent} from './web/src/ai/original/astro/astroAiSnapshot.ts';
  export const format = snapshot => buildRelativeSnapshotText(snapshot, buildAstroSnapshotContent);`, resolveDir: root, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, '__relative_audit.cjs'));
mod.filename = path.join(root, '__relative_audit.cjs'); mod.paths = Module._nodeModulePaths(root);
mod._compile(out.outputFiles[0].text, mod.filename);
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const endpoint = process.env.HOROSA_MOUNT_TEST_URL || 'http://127.0.0.1:19091';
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
async function request(pathname, body) {
  const response = await fetch(`${endpoint}${pathname}`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const result = await response.json();
  if (!response.ok || Number(result.ResultCode || result.response?.ResultCode || 0) !== 0)
    throw Error(`${pathname}: ${response.status} ${JSON.stringify(result).slice(0, 300)}`);
  return result.Result ?? result.response?.Result ?? result;
}
function print(id, reference, actual) {
  if (reference === actual) { console.log(`${id}: 完整正文一致`); return 0; }
  const diff = differences(reference, actual);
  console.log(`${id}: 缺 ${diff.removed.length} 行 / 增 ${diff.added.length} 行\n参考: ${diff.removed.slice(0, 8).join('\n')}\n本地: ${diff.added.slice(0, 8).join('\n')}`);
  return 1;
}
let failures = 0;
for (const item of fixture.cases) {
  failures += print(`${item.id} 参考回包`, item.expected, mod.exports.format(item.snapshot));
  const result = item.tab === 'Comp'
    ? await request('/api/v1/predict/native', { endpoint: 'astro_predictive_native', method: 'relative_compare', params: item.params })
    : await request('/api/v1/pc/operations', { version: 1, operation: 'astro.relative', params: item.params });
  failures += print(`${item.id} 本地网关`, item.expected, mod.exports.format({ ...item.snapshot, result }));
  if (item.tab === 'Comp') {
    const { inner, outer, relative: _relative, ...options } = item.params;
    const [fullInner, fullOuter] = await Promise.all([inner, outer].map(birth =>
      request('/api/v1/pc/operations', { version: 1, operation: 'astro.relative.chart', params: { ...birth, ...options } })));
    failures += print(`${item.id} 完整双盘`, item.expected,
      mod.exports.format({ ...item.snapshot, result: { ...result, inner: fullInner, outer: fullOuter } }));
  }
}
process.exitCode = failures ? 1 : 0;
