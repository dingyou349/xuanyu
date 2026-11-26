#!/usr/bin/env node
// 宿占（宿盘）· 参考固化金标 ↔ 我方随包副本 逐例对拍（只读参考工程）。
// 参考: <REF>/components/suzhan/SuZhanMain.js —— 纯逻辑函数体在 JSX 文件内，无法被纯 node import；
//       真值由 scripts/generate-suzhan-original-source-oracle.cjs 用原版函数体（逐字提取 + esbuild
//       执行原版 constants/AstroConst、AstroText、SZConst、Su28Helper、guolaoData）冻结为
//       web/tests/fixtures/suzhan-original-source-oracle.json（128 combos × 949 cases）。
//       本脚本核对两次提取的参考文件指纹并逐例重放。
// 我方: web/src/platform/suzhan/suzhanCore.js。
// 判等: 949 例逐字节 JSON 相等（NaN→"__NaN__"）；expected={"__error":msg} 例要求同抛同文案。
// 用法: node scripts/parity/suzhan-ref.mjs   退出码 0 PASS / 1 FAIL / 2 SKIP（参考不存在）
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ROOT, REF, REF_AVAILABLE, sha256Text, loadOur, compareCases, report } from './d-ref-shared.mjs';

const FAMILY = 'suzhan';
const REF_ENTRY = 'components/suzhan/SuZhanMain.js';
const OUR_ENTRY = 'web/src/platform/suzhan/suzhanCore.js';
const FIXTURE = 'web/tests/fixtures/suzhan-original-source-oracle.json';
const pins = [
  ['v3.11.3', 'originalSha256', '90e39d52a4a1ff2151746fef9529f45bac9fc21b3867753ac8e506c73f9030e7'],
  ['v3.15.0', 'palaceSha256', '1d03d2e47bcb54db780db1c8c7f7ef967bcaf12a3569d41004b24473ddc529bd'],
];
if (!REF_AVAILABLE) {
  console.log('RESULT suzhan SKIP 0/0');
  process.exit(2);
}

const oracle = JSON.parse(readFileSync(path.join(ROOT, FIXTURE), 'utf8'));
const fixtureSources = oracle?.meta?.extracted?.['suzhanCore.js'];
const git = (args) => execFileSync('git', ['-C', REF, ...args], { encoding: 'utf8' });
const sourcePath = path.relative(git(['rev-parse', '--show-toplevel']).trim(), path.join(REF, REF_ENTRY))
  .replaceAll(path.sep, '/');
for (const [tag, key, expected] of pins) {
  const source = git(['show', `${tag}:${sourcePath}`]).replace(/\r?\n/g, '\r\n');
  const actual = sha256Text(source);
  if (fixtureSources?.[key] !== expected || actual !== expected) {
    console.log(`[FAIL] suzhan ${tag} 来源指纹：夹具 ${fixtureSources?.[key]}，参考 ${actual}，期望 ${expected}`);
    process.exit(1);
  }
  console.log(`[sha] suzhan ${tag} ${actual.slice(0, 12)} ✓`);
}

const CORE = (await loadOur([OUR_ENTRY]))[OUR_ENTRY];

// ── 与 web/tests/suzhan-golden.test.ts:42-74 同式（适配器逻辑等价于
//    web/src/platform/suzhan/fieldsAdapter.ts:61-71 rehydrateSuzhanFields + :48-54 formatSuzhanMoment）
const NAN = '__NaN__';
const argValue = (v) => (v === NAN ? NaN : v);
function formatSuzhanMoment(date, time, fmt) {
  if (fmt === 'YYYY-MM-DD') return date;
  if (fmt === 'HH:mm:ss') return time;
  if (fmt === 'YYYY-MM-DD HH:mm:ss') return `${date} ${time}`;
  throw new Error(`宿占字段适配未声明时刻格式 ${fmt}`);
}
const timeValue = (date, time) => ({ format: (fmt) => formatSuzhanMoment(date, time, fmt) });
function rehydrateSuzhanFields(plain) {
  const out = {};
  const date = `${plain?.date?.value ?? ''}`;
  const time = `${plain?.time?.value ?? ''}`;
  for (const [key, field] of Object.entries(plain || {})) {
    if (field && field.__suzhanField === 'date') out[key] = { value: timeValue(date, time) };
    else if (field && field.__suzhanField === 'time') out[key] = { value: timeValue(date, time) };
    else out[key] = { value: field?.value };
  }
  return out;
}
const chartObjOf = (combo) => (combo.chartObj === null ? {} : { chart: combo.chart, nongli: combo.chartObj?.nongli });
const FUNCTIONS = {
  buildSuzhanSnapshotText: CORE.buildSuzhanSnapshotText,
  buildHouseObjectLines: CORE.buildHouseObjectLines,
  buildHouseSuLines: CORE.buildHouseSuLines,
  foldHouseSuLinesToTable: CORE.foldHouseSuLinesToTable,
  buildSu28ObjectLines: CORE.buildSu28ObjectLines,
  computeAscSignIndex: CORE.computeAscSignIndex,
  buildSuZhanCaseOptions: CORE.buildSuZhanCaseOptions,
  splitDegree: CORE.splitDegree,
  msg: CORE.msg,
  chartTypeName: CORE.chartTypeName,
  chartShapeName: CORE.chartShapeName,
  houseStartModeName: CORE.houseStartModeName,
  resolveHouseStartMode: CORE.resolveHouseStartMode,
  raSignIndex: CORE.raSignIndex,
  fieldValue: CORE.fieldValue,
};
function callCase(c) {
  const fn = FUNCTIONS[c.fn];
  if (typeof fn !== 'function') throw new Error(`金标出现未随包的函数 ${c.fn}`);
  if (c.combo === undefined) {
    return c.fn === 'fieldValue' ? fn(argValue(c.value), 'szchart', 'FALLBACK') : fn(argValue(c.value));
  }
  const combo = oracle.combos[c.combo];
  const fields = rehydrateSuzhanFields(combo.fields);
  switch (c.fn) {
    case 'buildSuzhanSnapshotText': return fn(chartObjOf(combo), fields, combo.planetDisplay);
    case 'buildHouseObjectLines': return fn(combo.chart || {});
    case 'buildSu28ObjectLines': return fn(combo.chart || {}, combo.planetDisplay);
    case 'buildHouseSuLines': return fn(chartObjOf(combo), combo.chart || {}, combo.planetDisplay, fields);
    case 'foldHouseSuLinesToTable': return fn(CORE.buildHouseSuLines(chartObjOf(combo), combo.chart || {}, combo.planetDisplay, fields));
    case 'computeAscSignIndex': return fn(chartObjOf(combo), combo.chart || {}, fields);
    case 'buildSuZhanCaseOptions': return fn(fields);
    default: throw new Error(`未知组合函数 ${c.fn}`);
  }
}
const labelOf = (c) => (c.combo === undefined ? c.label : oracle.combos[c.combo].label);
// NaN 归一化后比对：与 vitest toEqual 对同一批值类型等价（对象/数组/字符串/数字/布尔/null）。
function norm(v) { return JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'number' && Number.isNaN(x) ? NAN : x))); }
const isErrorCase = (e) => e && typeof e === 'object' && !Array.isArray(e) && '__error' in e;

const cases = oracle.cases.map((c, i) => ({
  id: `${c.fn}#${i}@${labelOf(c).slice(0, 40)}`,
  input: { fn: c.fn, combo: c.combo },
  ref: () => { if (isErrorCase(c.expected)) throw new Error(c.expected.__error); return norm(c.expected); },
  our: () => norm(callCase(c)),
}));
const rows = await compareCases(cases);

// 固定 12 例样本（combo0-11 快照，审计 §2.5 同表）单列
const samples = cases.slice(0, 12);
let sampleOk = 0;
for (const c of samples) {
  try { c.ref(); c.our(); sampleOk += 1; } catch { /* 计数即可，明细由 compareCases 报 */ }
}

const code = report(FAMILY, rows, `${cases.length} 例逐字节（${oracle.combos.length} 组盘面与定点输入）；样本 ${sampleOk}/12`);
process.exit(code);
