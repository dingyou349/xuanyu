#!/usr/bin/env node
// 结论断言「全用例」冻结器：把每个金标 case 的结论字段值冻结成 scripts/conclusion-assertions/expected-all.json。
//
// 与 emit-expected.mjs 的分工：
//   emit-expected.mjs      -> expected.json      每 kind 只取 cases[0]（188 条，历史门禁，勿动）
//   emit-expected-all.mjs  -> expected-all.json  39 kind × 全部 779 例（本文件，覆盖录制样本全集）
//
// 口径：
//   - 字段路径来自 spec.json（{kind: ["result...."]}），逐路径在 case.response.result 上定位；
//   - 同一 kind 有多种响应 schema 时（当前仅 qimen：mode=year 的「年家」、mode=golden 的
//     「金函玉镜」），spec 里该 kind 写对象 {selector, default, groups}：按 selector 在
//     case 上取到的值选 groups[值]，取不到/未命中则退回 default；冻结件逐例记 group；
//   - 路径解析失败一律记为统一哨兵 `@@MISSING@@`（绝不静默跳过），并按 kind 计数；
//   - 非 200 例（当前仅 secondary/b01-tloc）冻结 status + error code，values 全为哨兵；
//   - case 按 id 字典序排序后写入，供 Rust 侧「有序指纹序列 + 逐例 id 对照」逐位比较。
//
// 用法：
//   node scripts/conclusion-assertions/emit-expected-all.mjs          # 写 expected-all.json
//   node scripts/conclusion-assertions/emit-expected-all.mjs --check  # 只校验不写，漂移则 exit 1
//
// 重录金标或改 spec.json 后必须重跑本脚本并 review diff，否则
// cargo test --test conclusion_assertions（all_golden_cases_match_frozen_conclusions）会红。

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

const ROOT = process.cwd();
const SPEC = 'scripts/conclusion-assertions/spec.json';
const GOLDENS = 'rust/server-rs/tests/goldens';
const OUT = 'scripts/conclusion-assertions/expected-all.json';
const SENTINEL = '@@MISSING@@';
const CHECK = process.argv.includes('--check');

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

// 与 Rust 侧 resolve() 同语义：段形如 name / name[3] / [3]。
function resolve(root, p) {
  let cur = root;
  for (const seg of p.split('.')) {
    const m = seg.match(/^(.*?)(?:\[(\d+)\])?$/);
    const name = m[1];
    const idx = m[2];
    if (name) {
      if (cur === null || typeof cur !== 'object' || !(name in cur)) return undefined;
      cur = cur[name];
    }
    if (idx !== undefined) {
      if (!Array.isArray(cur) || Number(idx) >= cur.length) return undefined;
      cur = cur[Number(idx)];
    }
  }
  return cur;
}

function resolveOrSentinel(result, p) {
  const v = resolve(result, p);
  if (v === undefined) return SENTINEL;
  if (v === SENTINEL) throw new Error(`字段 ${p} 的真实值恰为哨兵 ${SENTINEL}，需换哨兵`);
  return v;
}

const spec = JSON.parse(read(SPEC));
const kinds = Object.keys(spec);
const kindSet = new Set(kinds);
const files = readdirSync(path.join(ROOT, GOLDENS))
  .filter((f) => f.endsWith('.json.gz') && f !== 'modules-catalog.json.gz')
  .sort();
if (files.length !== kinds.length) {
  throw new Error(`金标文件 ${files.length} 个 != spec.json ${kinds.length} 个 kind`);
}

// spec 条目两种形态：legacy 数组；或 {selector, default, groups}（多 schema kind）。
function kindSpec(entry, kind) {
  if (Array.isArray(entry)) return { selector: null, defaultPaths: entry, groups: {} };
  if (entry && typeof entry === 'object' && Array.isArray(entry.default)) {
    const groups = entry.groups ?? {};
    for (const [name, paths] of Object.entries(groups)) {
      if (!Array.isArray(paths) || paths.length === 0) throw new Error(`spec ${kind}: 组 ${name} 必须是非空路径数组`);
    }
    return { selector: entry.selector ?? null, defaultPaths: entry.default, groups };
  }
  throw new Error(`spec ${kind}: 条目必须是路径数组或 {selector,default,groups} 对象`);
}

// selector 是金标 case 上的点路径（如 request.params.options.qimenMode）；取不到则默认组。
function pickGroup(selector, goldenCase, groups) {
  const v = resolve(goldenCase, selector);
  const group = typeof v === 'string' && v !== '' ? v : 'default';
  return Object.prototype.hasOwnProperty.call(groups, group) ? group : 'default';
}

const out = {
  schema: 1,
  provenance: {
    generatedBy: 'scripts/conclusion-assertions/emit-expected-all.mjs',
    spec: SPEC,
    goldensDir: GOLDENS,
    replayToday: [2026, 10, 19],
    sentinel: SENTINEL,
    note: '冻结每例结论字段；非 200 例冻结 status+code 且 values 全为哨兵。重录金标后重跑本脚本。',
  },
  totals: { kinds: 0, cases: 0, rows: 0, missingValues: 0, non200Cases: 0 },
  kinds: [],
};

let totalCases = 0;
let totalRows = 0;
let totalMissing = 0;
let non200 = 0;

for (const kind of kinds) {
  const file = path.join(GOLDENS, `${kind}.json.gz`);
  const golden = JSON.parse(gunzipSync(readFileSync(path.join(ROOT, file))).toString('utf8'));
  if (golden.kind !== kind) throw new Error(`${file}: kind 字段 ${golden.kind} != ${kind}`);
  const { selector, defaultPaths, groups } = kindSpec(spec[kind], kind);
  const cases = [...golden.cases].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let missing = 0;
  let rowsInKind = 0;
  const frozen = [];
  const groupCounts = {};
  const pathHits = new Map();
  for (const c of cases) {
    // 多 schema kind：先定组，再用该组路径；单 schema kind 恒用 defaultPaths。
    const group = selector === null ? null : pickGroup(selector, c, groups);
    // 'default'（selector 取不到，如 qimen 的 hour/minute/overall 不带 qimenMode）走 default 路径组。
    const paths =
      group === null || group === 'default' || !Object.prototype.hasOwnProperty.call(groups, group)
        ? defaultPaths
        : groups[group];
    if (group !== null) groupCounts[group] = (groupCounts[group] ?? 0) + 1;
    const status = c.status;
    const values = [];
    let code;
    if (status === 200) {
      for (const p of paths) {
        const v = resolveOrSentinel(c.response.result, p.replace(/^result\./, ''));
        values.push(v);
        if (v === SENTINEL) missing += 1;
        const hitKey = `${group ?? ''}|${p}`;
        pathHits.set(hitKey, (pathHits.get(hitKey) ?? 0) + 1);
      }
    } else {
      non200 += 1;
      code = c.response?.code;
      if (typeof code !== 'string' || code === '') {
        throw new Error(`${kind}/${c.id}: 非 200 例缺 error code`);
      }
      for (const _ of paths) {
        values.push(SENTINEL);
        missing += 1;
      }
    }
    rowsInKind += paths.length;
    const caseOut = { id: c.id, status };
    if (group !== null) caseOut.group = group;
    if (code !== undefined) caseOut.code = code;
    caseOut.values = values;
    frozen.push(caseOut);
  }
  if (selector !== null) {
    for (const [gname, gpaths] of Object.entries(groups)) {
      if (!groupCounts[gname]) throw new Error(`${kind}: group ${gname} 没有任何 case 命中（selector 写错？）`);
      for (const p of gpaths) {
        if (!pathHits.get(`${gname}|${p}`)) {
          throw new Error(`${kind}: group ${gname} 的路径 ${p} 在该组所有 case 中都不存在（路径组写错？）`);
        }
      }
    }
    const grouped = Object.values(groupCounts).reduce((a, b) => a + b, 0);
    if (grouped !== cases.length) throw new Error(`${kind}: 分组覆盖 ${grouped} != 例数 ${cases.length}`);
  }
  const kindOut = { kind, goldenFile: file };
  if (selector !== null) kindOut.selector = selector;
  kindOut.paths = defaultPaths;
  if (selector !== null) {
    kindOut.groups = groups;
    kindOut.groupCounts = groupCounts;
  }
  kindOut.missing = missing;
  kindOut.cases = frozen;
  out.kinds.push(kindOut);
  totalCases += cases.length;
  totalRows += rowsInKind;
  totalMissing += missing;
  const shape = selector === null ? `${defaultPaths.length} 路径` : `分组 ${JSON.stringify(groupCounts)}`;
  console.log(`${kind.padStart(18)}: ${String(cases.length).padStart(2)} 例 / ${shape} / 缺失 ${missing}`);
}

out.totals = { kinds: kinds.length, cases: totalCases, rows: totalRows, missingValues: totalMissing, non200Cases: non200 };
const text = JSON.stringify(out, null, 2) + '\n';
const hex = sha256(text);
console.log(
  `\ntotals kinds=${kinds.length} cases=${totalCases} rows=${totalRows} missing=${totalMissing} non200=${non200} bytes=${Buffer.byteLength(text)} sha256=${hex}`,
);

if (CHECK) {
  let old = '';
  try {
    old = read(OUT);
  } catch {
    console.error(`缺失 ${OUT}，先跑: node scripts/conclusion-assertions/emit-expected-all.mjs`);
    process.exit(1);
  }
  if (old !== text) {
    console.error(`${OUT} 与当前金标/spec 不一致，重跑 emit-expected-all.mjs 并 review diff`);
    process.exit(1);
  }
  console.log('expected-all.json 与金标/spec 一致');
} else {
  writeFileSync(path.join(ROOT, OUT), text);
  console.log(`wrote ${OUT}`);
}
