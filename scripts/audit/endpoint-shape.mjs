#!/usr/bin/env node
// scripts/audit/endpoint-shape.mjs
// 端点金标形状底账（零依赖，node 直跑）：
//   node scripts/audit/endpoint-shape.mjs
// 读 rust/server-rs/tests/endpoints/{predict-pd,predict-native,pc-operations}.json.gz，
// 产出 .artifacts/endpoint-shape.json（operation -> 顶层键/嵌套键 -> 类型 -> 样本值），
// 并跑内置 frozen 断言；任一项不符 exit 1（供 rust-engine 端点 runner 逐项断言前的底账门）。
// 注意：.json.gz 必须先 readFileSync 取 Buffer 再 gunzipSync；按 utf8 字符串读会 incorrect header check。
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC_NAMES = ['predict-pd', 'predict-native', 'pc-operations'];
const OUT = resolve(ROOT, '.artifacts/endpoint-shape.json');
const MAX_DEPTH = 6;
const SAMPLE_MAX = 110;

// frozen：2026-10-23 实测（本脚本首次跑出的真值，写死用于回归）。
// 与上一轮口头报告的差异见 leadReported：116807/138901 为旧报告的误值，不是当前金标字节。
const FROZEN = {
  cases: { 'predict-pd': 14, 'predict-native': 62, 'pc-operations': 39 },
  opCases: { pd_sky_geometry: 6, transits: 5, solar_return: 5 },
  pd3d: { rows: 687, points: 99, circles: 15, frameBytes: 178 },
  transits: { dirChartBytes: 121287, resultBytes: 142397, componentSum: 142339 },
  solarReturn: { dirChartBytes: 119825, resultBytes: 141919, componentSum: 141861 }
};
const LEAD_REPORTED = {
  dirChartBytes: 116807,
  returnComponentSum: 138901,
  note: '上一轮报告值，2026-10-23 复查实测不符（差 4480 / 2960 B），以本脚本实测为准'
};

function b(v) { return Buffer.byteLength(JSON.stringify(v)); }
function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}
function sampleOf(v) {
  if (v === null) return null;
  if (Array.isArray(v)) {
    return { len: v.length, elem: v.length ? sampleOf(v[0]) : null };
  }
  if (typeof v === 'object') return { keys: Object.keys(v).length };
  if (typeof v === 'string') return v.length > SAMPLE_MAX ? v.slice(0, SAMPLE_MAX) + '...' : v;
  return v;
}
function walk(v, path, depth, acc) {
  const t = typeOf(v);
  const rec = acc.get(path) || { path: path, types: [], count: 0, sample: undefined };
  if (rec.types.indexOf(t) < 0) rec.types.push(t);
  rec.count += 1;
  if (rec.sample === undefined) rec.sample = sampleOf(v);
  acc.set(path, rec);
  if (depth >= MAX_DEPTH) return acc;
  if (Array.isArray(v)) {
    const n = Math.min(v.length, 3);
    for (let i = 0; i < n; i++) walk(v[i], path + '[]', depth + 1, acc);
    return acc;
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    for (let i = 0; i < keys.length; i++) {
      walk(v[keys[i]], path ? path + '.' + keys[i] : keys[i], depth + 1, acc);
    }
  }
  return acc;
}
function pathsOf(acc, total) {
  const out = [];
  for (const rec of acc.values()) {
    out.push({
      path: rec.path,
      type: rec.types.join('|'),
      count: rec.count,
      required: rec.count === total,
      sample: rec.sample === undefined ? null : rec.sample
    });
  }
  out.sort(function (x, y) { return x.path < y.path ? -1 : x.path > y.path ? 1 : 0; });
  return out;
}
function opOf(c) {
  const body = c.request && c.request.body ? c.request.body : {};
  return body.method || body.endpoint || (c.request ? c.request.path : 'unknown');
}

const sources = [];
const operations = {};
const caseCounts = {};
const opCounts = {};

for (const name of SRC_NAMES) {
  const rel = 'rust/server-rs/tests/endpoints/' + name + '.json.gz';
  const abs = resolve(ROOT, rel);
  const buf = readFileSync(abs);
  const doc = JSON.parse(gunzipSync(buf).toString('utf8'));
  const cases = doc.cases || [];
  caseCounts[name] = cases.length;
  const sha = createHash('sha256').update(buf).digest('hex');
  sources.push({
    name: name,
    file: rel,
    gzipBytes: buf.length,
    sha256: sha,
    endpoint: doc.endpoint || null,
    goldenGeneratedAt: doc.generatedAt || null,
    deterministic: doc.deterministic === undefined ? null : doc.deterministic,
    volatileKeys: doc.volatileKeys || [],
    cases: cases.length,
    mtime: new Date(statSync(abs).mtimeMs).toISOString()
  });
  const byOp = new Map();
  for (const c of cases) {
    const op = opOf(c);
    opCounts[op] = (opCounts[op] || 0) + 1;
    if (!byOp.has(op)) byOp.set(op, []);
    byOp.get(op).push(c);
  }
  for (const entry of byOp.entries()) {
    const op = entry[0];
    const rows = entry[1];
    const reqAcc = new Map();
    const resAcc = new Map();
    for (const c of rows) {
      walk(c.request ? c.request.body || {} : {}, '', 0, reqAcc);
      const resp = c.response || {};
      const sub = resp.Result === undefined ? resp : resp.Result;
      walk(sub, '', 0, resAcc);
    }
    const first = rows[0];
    const firstResp = first.response || {};
    const firstSub = firstResp.Result === undefined ? firstResp : firstResp.Result;
    const topLevel = {};
    if (firstSub && typeof firstSub === 'object' && !Array.isArray(firstSub)) {
      for (const k of Object.keys(firstSub)) topLevel[k] = b(firstSub[k]);
    }
    const bytes = { resultCompact: b(firstSub), componentSum: b(firstSub), topLevel: topLevel };
    if (firstSub && typeof firstSub === 'object') {
      bytes.componentSum = Object.keys(firstSub).reduce(function (a, k) { return a + b(firstSub[k]); }, 0);
      if (firstSub.dirChart) bytes.dirChart = b(firstSub.dirChart);
    }
    const key = operations[op] ? name + ':' + op : op;
    operations[key] = {
      file: rel,
      source: name,
      cases: rows.length,
      ids: rows.map(function (c) { return c.id; }),
      methods: Array.from(new Set(rows.map(function (c) {
        return (c.request && c.request.body ? c.request.body.method : undefined) || null;
      }))),
      requestPaths: pathsOf(reqAcc, rows.length),
      responsePaths: pathsOf(resAcc, rows.length),
      responseTopKeys: firstSub && typeof firstSub === 'object' && !Array.isArray(firstSub) ? Object.keys(firstSub) : [],
      bytes: bytes
    };
  }
}

function readFirstResult(name, method) {
  const rel = 'rust/server-rs/tests/endpoints/' + name + '.json.gz';
  const doc = JSON.parse(gunzipSync(readFileSync(resolve(ROOT, rel))).toString('utf8'));
  const c = (doc.cases || []).filter(function (x) {
    return ((x.request && x.request.body ? x.request.body.method : null)) === method;
  })[0];
  return c ? c.response.Result : null;
}

const checks = [];
function chk(id, expected, actual) {
  checks.push({ id: id, expected: expected, actual: actual, pass: expected === actual });
}
chk('cases.predict-pd', FROZEN.cases['predict-pd'], caseCounts['predict-pd']);
chk('cases.predict-native', FROZEN.cases['predict-native'], caseCounts['predict-native']);
chk('cases.pc-operations', FROZEN.cases['pc-operations'], caseCounts['pc-operations']);
chk('ops.pd_sky_geometry', FROZEN.opCases.pd_sky_geometry, opCounts['pd_sky_geometry']);
chk('ops.transits', FROZEN.opCases.transits, opCounts['transits']);
chk('ops.solar_return', FROZEN.opCases.solar_return, opCounts['solar_return']);

const pdRes = readFirstResult('predict-native', 'pd_sky_geometry');
const trRes = readFirstResult('predict-native', 'transits');
const srRes = readFirstResult('predict-native', 'solar_return');
const pdCounts = {
  rows: pdRes.rows.length,
  points: Object.keys(pdRes.points).length,
  circles: Object.keys(pdRes.circles).length,
  frameBytes: b(pdRes.frame)
};
chk('pd3d.rows', FROZEN.pd3d.rows, pdCounts.rows);
chk('pd3d.points', FROZEN.pd3d.points, pdCounts.points);
chk('pd3d.circles', FROZEN.pd3d.circles, pdCounts.circles);
chk('pd3d.frameBytes', FROZEN.pd3d.frameBytes, pdCounts.frameBytes);
const trBytes = {
  dirChartBytes: b(trRes.dirChart),
  resultBytes: b(trRes),
  componentSum: Object.keys(trRes).reduce(function (a, k) { return a + b(trRes[k]); }, 0)
};
chk('transits.dirChartBytes', FROZEN.transits.dirChartBytes, trBytes.dirChartBytes);
chk('transits.resultBytes', FROZEN.transits.resultBytes, trBytes.resultBytes);
chk('transits.componentSum', FROZEN.transits.componentSum, trBytes.componentSum);
const srBytes = {
  dirChartBytes: b(srRes.dirChart),
  resultBytes: b(srRes),
  componentSum: Object.keys(srRes).reduce(function (a, k) { return a + b(srRes[k]); }, 0)
};
chk('solar_return.dirChartBytes', FROZEN.solarReturn.dirChartBytes, srBytes.dirChartBytes);
chk('solar_return.resultBytes', FROZEN.solarReturn.resultBytes, srBytes.resultBytes);
chk('solar_return.componentSum', FROZEN.solarReturn.componentSum, srBytes.componentSum);

const failed = checks.filter(function (c) { return !c.pass; });
const report = {
  schema: 'horosa.endpoint-shape/1',
  tool: 'scripts/audit/endpoint-shape.mjs',
  generatedAt: new Date().toISOString(),
  note: 'operation = body.method || body.endpoint || request.path; response 取 response.Result，无 Result 时取整个 response; bytes 为紧凑 JSON 的 UTF-8 字节数; count < cases 的路径即 optional',
  sources: sources,
  caseCounts: caseCounts,
  operations: operations,
  collections: { pd3d: pdCounts, transits: trBytes, solarReturn: srBytes },
  frozen: {
    expected: FROZEN,
    leadReported: LEAD_REPORTED,
    checks: checks,
    allPass: failed.length === 0
  }
};
writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');

for (const c of checks) {
  console.log((c.pass ? 'PASS' : 'FAIL') + ' ' + c.id + ' expected=' + c.expected + ' actual=' + c.actual);
}
const opKeys = Object.keys(operations);
console.log('operations=' + opKeys.length + ' sources=' + sources.map(function (s) { return s.name + ':' + s.cases; }).join(','));
console.log('pd3d rows/points/circles/frameB=' + [pdCounts.rows, pdCounts.points, pdCounts.circles, pdCounts.frameBytes].join('/'));
console.log('transits dirChart/result/componentSum=' + [trBytes.dirChartBytes, trBytes.resultBytes, trBytes.componentSum].join('/'));
console.log('solar_return dirChart/result/componentSum=' + [srBytes.dirChartBytes, srBytes.resultBytes, srBytes.componentSum].join('/'));
console.log('NOTE lead-reported ' + LEAD_REPORTED.dirChartBytes + '/' + LEAD_REPORTED.returnComponentSum + ' vs actual ' + trBytes.dirChartBytes + '/' + srBytes.componentSum + ' (old report values; actual wins)');
console.log('wrote .artifacts/endpoint-shape.json');
if (failed.length) {
  console.error('FROZEN FAIL ' + failed.length + '/' + checks.length);
  process.exit(1);
}
console.log('FROZEN PASS ' + checks.length + '/' + checks.length);
