// 自查：回读金标复算 + 比对 docs/parity/2026-10-22-conclusion-assertions.md 与 .artifacts/conclusion-assertions.json
// 用法: node scripts/conclusion-assertions/verify.mjs   （只读金标与产物；失败 exit 1）
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const GOLD = path.join(ROOT, 'rust/server-rs/tests/goldens');
const JSONP = path.join(ROOT, '.artifacts/conclusion-assertions.json');
const MDP = path.join(ROOT, 'docs/parity/2026-10-22-conclusion-assertions.md');
const SPECP = path.join(__dirname, 'spec.json');
const fail = [];
const ok = (c, m) => { if (!c) fail.push(m); };
const resolve = (root, p) => {
  let cur = root;
  for (const seg of p.split('.').slice(1)) {
    if (cur == null) return { ok: false };
    const m = seg.match(/^(.*?)\[(\d+)\]$/);
    if (m) { const base = m[1] ? cur[m[1]] : cur; if (!Array.isArray(base) || base.length <= Number(m[2])) return { ok: false }; cur = base[Number(m[2])]; }
    else { if (typeof cur !== 'object' || !(seg in cur)) return { ok: false }; cur = cur[seg]; }
  }
  return { ok: true, v: cur };
};
const disp = (v) => {
  let s;
  if (typeof v === 'number') s = Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  else if (typeof v === 'string') s = v.replace(/\s+/g, ' ').trim();
  else s = JSON.stringify(v);
  if (s.length > 46) s = s.slice(0, 46) + '…';
  return s.split('|').join('\\|');
};
const J = JSON.parse(fs.readFileSync(JSONP, 'utf8'));
const SPEC = JSON.parse(fs.readFileSync(SPECP, 'utf8'));
// 0. 工具自身可复跑性：generator/checker 指向入库路径且 spec.json 与机读件一致
ok(J.generator === 'scripts/conclusion-assertions/build.mjs', 'generator 字段未指向入库脚本: ' + J.generator);
ok(J.checker === 'scripts/conclusion-assertions/verify.mjs', 'checker 字段未指向入库脚本: ' + J.checker);
ok(fs.existsSync(path.join(ROOT, J.generator)), '生成器不存在: ' + J.generator);
ok(fs.existsSync(path.join(ROOT, J.checker)), '自查器不存在: ' + J.checker);
ok(Object.keys(SPEC).length === J.kinds.length, 'spec.json kind 数 ' + Object.keys(SPEC).length + ' != 机读件 ' + J.kinds.length);
// A. 回读金标复算（值 / display / cross-case distinct / constant 标记）
let rechecked = 0;
for (const k of J.kinds) {
  const specEntry = SPEC[k.kind];
  const specPaths = Array.isArray(specEntry) ? specEntry : specEntry.default;
  ok(JSON.stringify(specPaths) === JSON.stringify(k.assertions.map((a) => a.path)), k.kind + ': spec.json 路径与机读件不一致');
  const f = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(GOLD, k.kind + '.json.gz'))).toString('utf8'));
  ok(f.cases.length === k.cases, k.kind + ': cases ' + f.cases.length + ' != ' + k.cases);
  for (const a of k.assertions) {
    const r = resolve(f.cases[0].response.result, a.path);
    ok(r.ok, k.kind + ' :: ' + a.path + ' 在金标中不存在');
    if (!r.ok) continue;
    ok(JSON.stringify(r.v) === JSON.stringify(a.value), k.kind + ' :: ' + a.path + ' 复算值不一致');
    ok(disp(r.v) === a.display, k.kind + ' :: ' + a.path + ' display 不一致');
    const seen = new Set();
    for (const c of f.cases) { const rr = resolve(c.response.result, a.path); if (rr.ok) seen.add(JSON.stringify(rr.v)); }
    ok(seen.size === a.distinctAcrossCases, k.kind + ' :: ' + a.path + ' distinct 不一致 ' + seen.size + ' vs ' + a.distinctAcrossCases);
    ok((seen.size === 1 && f.cases.length >= 8) === a.constantAcrossCases, k.kind + ' :: ' + a.path + ' constant 标记不一致');
    rechecked++;
  }
}
const oracle = JSON.parse(fs.readFileSync(path.join(ROOT, 'web/src-tauri/test-data/lingqi-original-oracle.json'), 'utf8'));
for (const a of J.lingqijing.assertions) {
  const r = resolve(oracle, a.path);
  ok(r.ok, 'lingqijing :: ' + a.path + ' 在 oracle 中不存在');
  if (r.ok) { ok(JSON.stringify(r.v) === JSON.stringify(a.value), 'lingqijing :: ' + a.path + ' 复算值不一致'); ok(disp(r.v) === a.display, 'lingqijing :: ' + a.path + ' display 不一致'); rechecked++; }
}
// B. 解析 MD 主表与 lingqi 表，与 JSON 逐行比对
const raw = fs.readFileSync(MDP, 'utf8');
const md = raw.split('\n');
const lineCount = raw.endsWith('\n') ? md.length - 1 : md.length;
ok(lineCount >= 150 && lineCount <= 260, 'md 行数越界: ' + lineCount);
ok(J.totals.mdLines === lineCount, 'md 行数口径不一致: 文档 ' + lineCount + ' vs JSON totals.mdLines ' + J.totals.mdLines);
ok(raw.endsWith('\n'), 'md 末尾缺换行符（否则 wc -l 与行数不一致）');
const rows = [];
let sec = '';
for (const line of md) {
  if (line.indexOf('## ') === 0) { sec = line; continue; }
  if (sec.indexOf('## 2.') !== 0 && sec.indexOf('## 4.') !== 0) continue;
  if (!line.startsWith('| ')) continue;
  if (line.indexOf('| kind |') === 0 || line.indexOf('| --- |') === 0) continue;
  const cells = line.replace(/^\| /, '').replace(/ \|$/, '').split(/(?<!\\)\|/).map((s) => s.trim());
  if (cells.length !== 4) { fail.push('表行不是 4 列: ' + line.slice(0, 80)); continue; }
  rows.push(cells);
}
const flat = [];
for (const k of J.kinds) for (const a of k.assertions) flat.push([k.kind, a.path, a.display, a.assertion]);
for (const a of J.lingqijing.assertions) flat.push(['lingqijing', a.path, a.display, a.assertion]);
ok(rows.length === flat.length, 'MD 表行数 ' + rows.length + ' != JSON 断言数 ' + flat.length);
const mainRows = rows.slice(0, flat.length - J.lingqijing.assertions.length);
const lingRows = rows.slice(flat.length - J.lingqijing.assertions.length);
let curKind = null; let mi = 0;
for (const c of mainRows) {
  if (c[0]) curKind = c[0].replace(/（.*$/, '');
  const exp = flat[mi++];
  ok(curKind === exp[0], 'kind 顺序不一致 at #' + mi + ': ' + curKind + ' vs ' + exp[0]);
  ok(c[1] === exp[1], 'path 不一致 at ' + exp[0] + ' #' + mi + ': ' + c[1] + ' vs ' + exp[1]);
  ok(c[2] === exp[2], 'display 不一致 at ' + exp[0] + ' ' + exp[1] + ': ' + c[2] + ' vs ' + exp[2]);
  ok(c[3] === exp[3], 'assertion 不一致 at ' + exp[0] + ' ' + exp[1]);
}
for (let i = 0; i < lingRows.length; i++) {
  const c = lingRows[i]; const exp = flat[flat.length - lingRows.length + i];
  ok(c[0] === 'lingqijing', 'lingqi kind 列不一致');
  ok(c[1] === exp[1] && c[2] === exp[2] && c[3] === exp[3], 'lingqi 行不一致: ' + exp[1]);
}
// C. 汇总数与文档声明一致
const mdAll = md.join('\n');
ok(mdAll.indexOf('主表 ' + J.totals.rowsWithGoldens + ' 条断言') >= 0, '文档未声明 ' + J.totals.rowsWithGoldens + ' 条断言');
ok(mdAll.indexOf(J.totals.kindsWithGoldens + ' 个 kind 有金标') >= 0, '文档未声明 ' + J.totals.kindsWithGoldens + ' 个 kind 有金标');
ok(J.totals.rowsWithGoldens === flat.length - J.lingqijing.assertions.length, 'totals.rowsWithGoldens 与表行不符');
ok(J.totals.rowsTotal === flat.length, 'totals.rowsTotal 与表行不符');
if (fail.length) { console.log('FAIL ' + fail.length); console.log(fail.slice(0, 20).join('\n')); process.exit(1); }
console.log('PASS kinds=' + J.kinds.length + ' rows=' + rechecked + ' mdLines=' + lineCount + ' constants=' + J.totals.constantRows);
