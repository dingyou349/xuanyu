// Compare local full natal computations with captured reference /chart and full mount text.
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-suzhan-mount-v313-oracle.json'), 'utf8'));
const entry = `export {buildSuzhanSnapshotText} from './web/src/platform/suzhan/suzhanCore.js';\nexport {buildSuzhanFields} from './web/src/platform/suzhan/fieldsAdapter.ts';`;
const compiled = await build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const module = new Module(path.join(root, '__suzhan-audit.cjs'));
module.filename = path.join(root, '__suzhan-audit.cjs');
module.paths = Module._nodeModulePaths(root);
module._compile(compiled.outputFiles[0].text, module.filename);
const { buildSuzhanSnapshotText, buildSuzhanFields } = module.exports;
let failures = 0;
for (const item of fixture.cases) {
  const params = { ...item.input, guolaoLifeMode: 'asc', ...(item.input.doubingSu28 === 4 ? { zodiacal: 1 } : {}) };
  const response = await fetch(`${process.env.HOROSA_SUZHAN_LOCAL_API || 'http://127.0.0.1:19091'}/api/v1/pc/operations`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ version: 1, operation: 'astro.chart', params }), signal: AbortSignal.timeout(60000),
  });
  const body = await response.json();
  const actual = body?.response?.Result;
  if (!response.ok || Number(body?.response?.ResultCode) !== 0 || !actual?.chart?.nongli?.bazi?.time?.branch?.cell) throw Error(`${item.id}: local full natal response unavailable`);
  const options = { szchart: 1, szshape: 1, doubingSu28: 0, houseStartMode: 0, hsys: 1, zodiacal: 0, ...item.options };
  const fields = buildSuzhanFields(item.birth, options);
  const text = buildSuzhanSnapshotText(actual, fields, null);
  if (text !== item.expected) {
    const expectedLines = item.expected.split('\n'), actualLines = text.split('\n');
    const at = expectedLines.findIndex((line, i) => line !== actualLines[i]);
    console.log(`${item.id}: 差异第 ${at + 1} 行\n参考: ${expectedLines[at]}\n本地: ${actualLines[at]}`);
    failures++;
  } else console.log(`${item.id}: 完整正文一致`);
  const coordinate = value => {
    const [, degree, dir, minute] = /^(\d+)([nsew])(\d+)$/i.exec(value) || [];
    if (!dir) throw Error(`${item.id}: invalid reference coordinate`);
    return (Number(degree) + Number(minute) / 60) * (/[sw]/i.test(dir) ? -1 : 1);
  };
  const fallbackOptions = { timeAlg: 0,
    ...(item.input.after23NewDay === undefined ? {} : { after23NewDay: item.input.after23NewDay === 1 }),
    ...(item.input.lateZiHourUseNextDay === undefined ? {} : { lateZiHourUseNextDay: item.input.lateZiHourUseNextDay === 1 }) };
  const fallbackResponse = await fetch(`${process.env.HOROSA_SUZHAN_LOCAL_API || 'http://127.0.0.1:19091'}/api/v1/calculate`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'bazi', name: '宿盘四柱', params: { date: item.birth.date, time: item.birth.time, zone: item.birth.zone,
      latitude: coordinate(item.birth.lat), longitude: coordinate(item.birth.lon), gender: item.birth.gender, options: fallbackOptions } }),
    signal: AbortSignal.timeout(60000),
  });
  const fallback = await fallbackResponse.json();
  const actualTime = fallback?.result?.bazi?.fourColumns?.time?.ganzi;
  const expectedTime = item.chart.nongli.bazi.time.ganzi;
  if (item.fallbackError && !fallbackResponse.ok && fallback?.message === item.fallbackError) {
    console.log(`${item.id}: 四柱回退按参考接口返回 ${item.fallbackError}`);
  } else if (!fallbackResponse.ok || actualTime !== expectedTime) {
    console.log(`${item.id}: 四柱回退时柱不一致（参考 ${expectedTime}，本地 ${actualTime}）`);
    failures++;
  } else console.log(`${item.id}: 四柱回退时柱一致`);
}
process.exitCode = failures ? 1 : 0;
