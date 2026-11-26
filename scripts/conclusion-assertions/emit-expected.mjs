// 生成 scripts/conclusion-assertions/expected.json：把 188 条结论级断言（182 kind 级 +
// 6 条 lingqijing 参考 oracle）与 8 条端点级样本的**精确期望值冻结**成 Rust 测试夹具。
//
// 为什么需要这个文件：spec.json 只有「kind -> 字段路径」（不含期望值），金标本身每 kind
// 有几十上百例；Rust 测试若边读金标边取期望值就是自己比自己。这里一次性把当前已 review
// 的结论值抽出来入库，Rust 侧 rust/server-rs/tests/conclusion_assertions.rs 逐条比对，
// 从而把「结构相同、结论漂移」变成红。
//
// 重录金标（scripts/generate-bff-goldens.py）或改 spec.json 之后必须重跑本脚本并 review
// diff；忘记重跑会让 cargo test 变红，这是刻意的。
//
// 用法: node scripts/conclusion-assertions/emit-expected.mjs
// 只读 spec.json / 金标 / oracle，只写本目录 expected.json。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const GOLD_DIR = 'rust/server-rs/tests/goldens';
const ORACLE = 'web/src-tauri/test-data/lingqi-original-oracle.json';
const SPECP = path.join(__dirname, 'spec.json');
const OUTP = path.join(__dirname, 'expected.json');

// 端点级样本：18 个技法 kind 目前只有 /charts/calculate 的 kind 级金标、没有任何端点级
// 对照（docs/parity/2026-10-22-golden-coverage-audit.md §4 末段）。每条样本钉住
// 「CATALOG path -> 某个 kind 的某条 golden case -> 该 case 的结论字段值」，
// 端点改名、case 消失或结论漂移都会红。case 优先取与首例不同的（见 differsFromFirst）。
const ENDPOINTS = [
  { endpoint: '/qimen/pan', kind: 'qimen', caseId: 'b03-overall-wurun-飞盘', fields: ['selected.排盤方式', 'selected.值符值使.值使門宮', 'selected.節氣'] },
  { endpoint: '/taiyi/pan', kind: 'taiyi', caseId: 'b02-s5-t3', fields: ['taiyiPalace', 'raw.太乙落宮', 'raw.主算[0]'] },
  { endpoint: '/jinkou/pan', kind: 'jinkou', caseId: 'b02-yjzs', fields: ['difen', 'yuejiang', 'yongYao.label', 'rows[0].content'] },
  { endpoint: '/taixuan/pan', kind: 'taixuan', caseId: 'b01-s2147483647', fields: ['taixuan.guaNumber', 'taixuan.gua.text', 'ganzhi.year'] },
  { endpoint: '/jingjue/pan', kind: 'jingjue', caseId: 'b01-s123456789', fields: ['jingjue.method', 'jingjue.key', 'jingjue.gua'] },
  { endpoint: '/beiji/pan', kind: 'beiji', caseId: 'b12', fields: ['beiji.yearStem', 'beiji.keValue', 'beiji.queries[0].palaceName', 'beiji.verseCount'] },
  { endpoint: '/nanji/pan', kind: 'nanji', caseId: 'b12', fields: ['nanji.mode', 'nanji.palaceSection', 'nanji.palaceEntries[0].verse'] },
  { endpoint: '/geomancy/reading', kind: 'geomancy', caseId: 'b02-q', fields: ['reading.ascendantFigure.nameZh', 'reading.judge.nameZh', 'figures[0].nameZh'] },
];

const SPEC = JSON.parse(fs.readFileSync(SPECP, 'utf8'));
const resolve = (root, p) => {
  let cur = root;
  for (const seg of p.split('.')) {
    if (cur == null) return { ok: false };
    const m = seg.match(/^(.*?)\[(\d+)\]$/);
    if (m) {
      const base = m[1] ? cur[m[1]] : cur;
      if (!Array.isArray(base) || base.length <= Number(m[2])) return { ok: false };
      cur = base[Number(m[2])];
    } else {
      if (typeof cur !== 'object' || !(seg in cur)) return { ok: false };
      cur = cur[seg];
    }
  }
  return { ok: true, v: cur };
};
// spec.json 的路径带 "result." 前缀（金标 case.response.result 之下的路径），
// oracle 的路径带 "oracle." 前缀。冻结件里原样保留前缀，Rust 侧按前缀选根。
const stripResult = (p) => (p.startsWith('result.') ? p.slice('result.'.length) : p);
const loadGolden = (kind) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, GOLD_DIR, kind + '.json.gz'))).toString('utf8'));

const kinds = [];
let rows = 0;
for (const kind of Object.keys(SPEC)) {
  const file = loadGolden(kind);
  const first = file.cases[0];
  const assertions = [];
  // spec 条目可为数组，或多 schema kind 的 {selector, default, groups} 对象（此处只取 default）。
  const specEntry = SPEC[kind];
  const specPaths = Array.isArray(specEntry) ? specEntry : specEntry && specEntry.default;
  if (!Array.isArray(specPaths)) throw new Error('spec ' + kind + ' 必须是路径数组或 {default:[...]} 对象');
  for (const p of specPaths) {
    const rel = stripResult(p);
    const r0 = resolve(first.response.result, rel);
    if (!r0.ok) throw new Error('path missing in first case: ' + kind + ' :: ' + p);
    const seen = new Set();
    for (const c of file.cases) { const r = resolve(c.response.result, rel); if (r.ok) seen.add(JSON.stringify(r.v)); }
    assertions.push({
      path: p,
      value: r0.v,
      distinctAcrossCases: seen.size,
      constantAcrossCases: file.cases.length >= 8 && seen.size === 1,
    });
  }
  rows += assertions.length;
  kinds.push({ kind, goldenFile: GOLD_DIR + '/' + kind + '.json.gz', cases: file.cases.length, firstCaseId: first.id, assertions });
}

// lingqijing 与 build.mjs 的 LINGQI 列表一致：参考真值在桌面端 JS oracle，不在 BFF 金标。
const LINGQI = [
  'oracle.seededCases[0].expected.counts',
  'oracle.structuralCases[0].counts',
  'oracle.structuralCases[0].expectedGuaName',
  'oracle.structuralCases[0].expectedGuaYao',
  'oracle.structuralCases[0].expected.layers[0].xing',
  'oracle.timeCases[0].expectedSeed',
];
const oracle = JSON.parse(fs.readFileSync(path.join(ROOT, ORACLE), 'utf8'));
const lingqi = { oraclePath: ORACLE, assertions: [] };
for (const p of LINGQI) {
  const r = resolve(oracle, p.slice('oracle.'.length));
  if (!r.ok) throw new Error('path missing in oracle: ' + p);
  lingqi.assertions.push({ path: p, value: r.v });
}

const endpoints = [];
for (const e of ENDPOINTS) {
  const file = loadGolden(e.kind);
  const c = file.cases.find((x) => x.id === e.caseId);
  if (!c) throw new Error('case missing: ' + e.kind + ' :: ' + e.caseId);
  if (c.status !== 200) throw new Error('endpoint sample must be a 200 case: ' + e.kind + ' :: ' + e.caseId);
  const assertions = [];
  for (const f of e.fields) {
    const r = resolve(c.response.result, f);
    if (!r.ok) throw new Error('path missing: ' + e.kind + ' :: ' + e.caseId + ' :: ' + f);
    assertions.push({ path: f, value: r.v });
  }
  const firstVals = e.fields.map((f) => { const r = resolve(file.cases[0].response.result, f); return r.ok ? JSON.stringify(r.v) : null; });
  endpoints.push({
    endpoint: e.endpoint,
    kind: e.kind,
    goldenFile: GOLD_DIR + '/' + e.kind + '.json.gz',
    caseId: e.caseId,
    differsFromFirstCase: JSON.stringify(assertions.map((a) => a.value)) !== JSON.stringify(firstVals),
    assertions,
  });
}

const payload = {
  schema: 1,
  provenance: 'scripts/conclusion-assertions/emit-expected.mjs <= ' + GOLD_DIR + '/*.json.gz + ' + ORACLE + '；冻结当前结论值，重录金标或改 spec.json 后必须重跑本脚本并 review diff',
  spec: 'scripts/conclusion-assertions/spec.json',
  kinds,
  lingqijing: lingqi,
  endpoints,
};
const text = JSON.stringify(payload, null, 2) + '\n';
fs.writeFileSync(OUTP, text, 'utf8');
const sha = crypto.createHash('sha256').update(text).digest('hex');
console.log('expected.json: kinds ' + kinds.length + ' / rows ' + rows + ' + lingqi ' + lingqi.assertions.length + ' = ' + (rows + lingqi.assertions.length) + ' / endpoints ' + endpoints.length);
console.log('endpoint cases differing from first case: ' + endpoints.filter((e) => e.differsFromFirstCase).length + '/' + endpoints.length);
console.log('bytes ' + Buffer.byteLength(text) + ' sha256 ' + sha);
