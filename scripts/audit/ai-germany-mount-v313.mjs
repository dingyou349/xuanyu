// Compare local full natal + midpoint calculations with frozen reference text.
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const oracle = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-germany-mount-v313-oracle.json'), 'utf8'));
const entry = `export {computeGermanyMount} from './web/src/ai/germanyMountComputation.ts';`;
const compiled = await build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
let stored = {};
globalThis.localStorage = { getItem: key => key === 'horosa.uranian.dial.v1' ? JSON.stringify(stored) : null, setItem: () => {}, removeItem: () => {} };
const module = new Module(path.join(root, '__germany_audit.cjs'));
module.filename = path.join(root, '__germany_audit.cjs'); module.paths = Module._nodeModulePaths(root);
module._compile(compiled.outputFiles[0].text, module.filename);
const { computeGermanyMount } = module.exports;
const base = process.env.HOROSA_GERMANY_LOCAL_API || 'http://127.0.0.1:19091';
async function request(operation, params) {
  const response = await fetch(`${base}/api/v1/pc/operations`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 1, operation, params }), signal: AbortSignal.timeout(60000) });
  const body = await response.json();
  if (!response.ok || Number(body?.response?.ResultCode) !== 0 || !body?.response?.Result) throw Error(`${operation}: ${body.message || response.status}`);
  return body.response.Result;
}
let failed = 0;
for (const item of oracle.cases) {
  stored = item.stored || {};
  const source = { name: '', params: item.params, settings: { germany: item.options } };
  const actual = await computeGermanyMount(source, item.params, {
    calculate: async call => ({ result: await request(call.kind === 'astrology' ? 'astro.chart' : 'astro.germany', call.params) }),
    loadPartner: async () => item.partner ? { recordType: 'chart', name: item.partner.name,
      chart: { kind: 'astrology', params: item.partner } } : undefined,
  });
  if (actual !== item.expected) {
    const expectedLines = item.expected.split('\n'), actualLines = actual.split('\n');
    const at = expectedLines.findIndex((line, i) => line !== actualLines[i]);
    console.log(`${item.id}: 差异第 ${at + 1} 行\n参考: ${expectedLines[at]}\n本地: ${actualLines[at]}`); failed++;
  } else console.log(`${item.id}: 完整正文一致`);
}
process.exitCode = failed ? 1 : 0;
