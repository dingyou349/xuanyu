// 生成 docs/parity/2026-10-22-conclusion-assertions.md + .artifacts/conclusion-assertions.json
// 用法: node scripts/conclusion-assertions/build.mjs   （只读金标，不改任何源码/金标/测试）
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const GOLD = path.join(ROOT, 'rust/server-rs/tests/goldens');
const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, 'spec.json'), 'utf8'));
const LEVEL = {
  synastry: ['partial', '结果只有 inner/outer 两张本命盘（result 键仅 inner, outer），无跨盘相位 / 合盘评分字段；结论只能落在两张盘各自的对象上。'],
  'liureng-gods': ['partial', 'keCuang=null：响应里没有三传 / 四课（六壬断法主体），只有四柱、旬空、神煞、十二宫神。'],
  solararc: ['partial', '无弧值(arc)字段：result 键仅 date/chart/natalChart/lots，弧数须由 chart 与 natalChart 位置差反推。'],
  profection: ['partial', '无年主星 / profection 落宫显式字段：result 键仅 date/chart/lots，年主与年宫须前端自行推算。'],
  zodiacalrelease: ['partial', '仅三级 period 时间线（zr[].sign/level/date/days + sublevel），无星曜、无断语。'],
};
const LINGQI = [
  'oracle.seededCases[0].expected.counts',
  'oracle.structuralCases[0].counts',
  'oracle.structuralCases[0].expectedGuaName',
  'oracle.structuralCases[0].expectedGuaYao',
  'oracle.structuralCases[0].expected.layers[0].xing',
  'oracle.timeCases[0].expectedSeed',
];
const resolve = (root, p) => {
  let cur = root;
  for (const seg of p.split('.').slice(1)) {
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
const disp = (v) => {
  let s;
  if (typeof v === "number") s = Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  else if (typeof v === "string") s = v.replace(/\s+/g, " ").trim();
  else s = JSON.stringify(v);
  if (s.length > 46) s = s.slice(0, 46) + "…";
  return s.split("|").join("\\|");
};
const method = (v) => {
  if (typeof v === "number") return Number.isInteger(v) ? "整数严格相等" : "浮点容差 1e-6";
  if (typeof v === "string") return "字符串严格相等";
  if (typeof v === "boolean") return "布尔相等";
  if (Array.isArray(v)) return "数组相等（" + v.length + " 项）";
  return "对象结构相等（键集合+值）";
};
const kinds = [];
for (const kind of Object.keys(SPEC)) {
  const file = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(GOLD, kind + '.json.gz'))).toString('utf8'));
  const first = file.cases[0];
  const rows = [];
  // spec 条目可为数组，或多 schema kind 的 {selector, default, groups}；本脚本只取 default 组。
  const specEntry = SPEC[kind];
  const specPaths = Array.isArray(specEntry) ? specEntry : specEntry.default;
  for (const p of specPaths) {
    const r0 = resolve(first.response.result, p);
    if (!r0.ok) throw new Error('path missing: ' + kind + ' :: ' + p);
    const seen = new Set();
    for (const c of file.cases) { const r = resolve(c.response.result, p); if (r.ok) seen.add(JSON.stringify(r.v)); }
    const distinct = seen.size;
    const constant = file.cases.length >= 8 && distinct === 1;
    rows.push({
      path: p,
      value: r0.v,
      type: Array.isArray(r0.v) ? 'array' : typeof r0.v,
      assertion: method(r0.v) + "；" + file.cases.length + " 例中 " + distinct + " 种取值" + (constant ? "，常量" : ""),
      distinctAcrossCases: distinct,
      constantAcrossCases: constant,
      display: disp(r0.v),
    });
  }
  const lv = LEVEL[kind] || ['full', ''];
  kinds.push({ kind, goldenFile: 'rust/server-rs/tests/goldens/' + kind + '.json.gz', cases: file.cases.length, firstCaseId: first.id, conclusionLevel: lv[0], note: lv[1], assertions: rows });
}
const oraclePath = 'web/src-tauri/test-data/lingqi-original-oracle.json';
const oracle = JSON.parse(fs.readFileSync(path.join(ROOT, oraclePath), "utf8"));
const lingqi = {
  kind: 'lingqijing',
  goldenFile: null,
  oraclePath,
  golden: false,
  oracleGroupSizes: { seededCases: oracle.seededCases.length, structuralCases: oracle.structuralCases.length, timeCases: oracle.timeCases.length, wuCases: oracle.wuCases.length, verseCases: oracle.verseCases.length },
  conclusionLevel: 'partial',
  note: '无金标：契约分支存在（rust/horosa-contract/src/lib.rs calculate_legacy_at → horosa_qimen::lingqi_engine::compute_lingqi），断言只能对 oracle 单列，未纳入 bff_goldens 779 例。',
  assertions: [],
};
for (const p of LINGQI) {
  const r = resolve(oracle, p);
  if (!r.ok) throw new Error('oracle path missing: ' + p);
  lingqi.assertions.push({ path: p, value: r.v, type: Array.isArray(r.v) ? 'array' : typeof r.v, assertion: method(r.v) + '；oracle 单例', display: disp(r.v) });
}
const totalCases = kinds.reduce((a, k) => a + k.cases, 0);
const allRows = kinds.reduce((a, k) => a + k.assertions.length, 0);
const constRows = kinds.reduce((a, k) => a + k.assertions.filter((r) => r.constantAcrossCases).length, 0);
const partialKinds = kinds.filter((k) => k.conclusionLevel !== "full").map((k) => k.kind).concat(["lingqijing"]);
const out = {
  schema: 'horosa.conclusion-assertions/1',
  generatedAt: new Date().toISOString(),
  generator: 'scripts/conclusion-assertions/build.mjs',
  checker: 'scripts/conclusion-assertions/verify.mjs',
  scope: '结论级（业务语义）断言底表：每种 kind 取金标首例 cases[0]，抽 4-5 条语义字段路径 + 实测值 + 断言方式；不替代 bff_goldens 的全字段逐值比较。',
  source: { goldensDir: 'rust/server-rs/tests/goldens', goldenFiles: kinds.length, cases: totalCases, firstCaseRule: 'cases[0]', comparator: 'rust/server-rs/tests/bff_goldens.rs' },
  totals: { kindsWithGoldens: kinds.length, kindsTotal: kinds.length + 1, rowsWithGoldens: allRows, rowsLingqijing: lingqi.assertions.length, rowsTotal: allRows + lingqi.assertions.length, constantRows: constRows, partialKinds },
  kinds,
  lingqijing: lingqi,
};
const B = [];
B.push('# 2026-10-22 结论级断言底表（40 kinds）');
B.push('');
B.push('> 只读可复跑工具（已入库）：生成器 scripts/conclusion-assertions/build.mjs；机读件 .artifacts/conclusion-assertions.json（gitignored，可再生）；自查 node scripts/conclusion-assertions/verify.mjs（回读金标复算 + 比对本文与 JSON）。字段路径全部由脚本在金标中定位，非人工书写。');
B.push('> 口径：每 kind 取金标首例 cases[0]（对应 id 见主表首列），值原样取自 cases[0].response.result；不含 calculatedAt / coreVersion 等非确定字段。');
B.push('');
B.push('## 0. 结论摘要');
B.push('');
B.push('- 覆盖：39 个 kind 有金标（rust/server-rs/tests/goldens/<kind>.json.gz，合计 ' + totalCases + ' 例），lingqijing 无金标、用 oracle 单列 → 共 40 kinds 全覆盖。');
B.push('- 主表 ' + allRows + ' 条断言（39 kind，每 kind 4-5 条）；其中 ' + constRows + ' 条在全部用例中取值恒定（附录 A，只证结构/口径，不证算法随输入变化），' + (allRows - constRows) + ' 条随输入变化。');
B.push('- 5 个 kind 结论字段缺失或稀薄，只能结构相等 + 少量语义字段：' + kinds.filter((k) => k.conclusionLevel !== 'full').map((k) => k.kind).join('、') + '（见第 3 节）；另有 lingqijing 无金标（第 4 节）。');
B.push('- 语义结论密度最高：bazi（四柱/日主/起运）、qimen（值符值使/局/旬空）、taiyi（太乙宫/主客算）、ziwei（命宫/五行局）、geomancy（判官/证人/调和者）、india（nakshatra/大运/瑜伽数）。');
B.push('');
B.push('## 1. 方法与断言口径');
B.push('');
B.push('1. 解压金标：node:zlib.gunzipSync + JSON.parse；外层 {kind, coreFingerprint, generatedAt, deterministic, cases[]}，每例 {id, request, status, response{kind,name,params,result}}。');
B.push('2. 路径定位：以 result 为根，按 a.b[0].c 逐段解析（数组下标固定、不做模糊匹配）；解析失败即构建报错，杜绝凭记忆编路径。');
B.push('3. 断言方式按值类型自动分派：整数/字符串/布尔严格相等；浮点 1e-6 容差（与 bff_goldens 允许 -0.0==0.0 的口径一致）；数组按长度+序列；对象按键集合+值。');
B.push('4. 离散度：同 kind 全部用例重放同一路径，统计 distinct；distinct=1 且 cases>=8 记为常量（附录 A）。');
B.push('5. 中文键（qimen/taiyi/wangji/liureng 等）原样保留，路径直接写 值符值使.值符星宮 这类键名。');
B.push('');
B.push('## 2. 主表：39 kinds × ' + allRows + ' 条结论断言');
B.push('');
B.push('| kind | 字段路径 | 首例实测值（cases[0]） | 断言方式 |');
B.push('| --- | --- | --- | --- |');
for (const k of kinds) {
  k.assertions.forEach((r, i) => { B.push('| ' + (i === 0 ? k.kind + '（' + k.cases + '例，' + k.firstCaseId + '）' : '') + ' | ' + r.path + ' | ' + r.display + ' | ' + r.assertion + ' |'); });
}
B.push('');
B.push('## 3. 结论字段缺失 / 稀薄清单（只能结构相等或需反推）');
B.push('');
B.push('| kind | 证据（响应键与实测） | 影响 |');
B.push('| --- | --- | --- |');
for (const k of kinds.filter((x) => x.conclusionLevel !== 'full')) B.push('| ' + k.kind + ' | ' + k.note + ' | 本表只能断言存在字段；业务结论需另建 oracle/金标 |');
B.push('| lingqijing | 无 rust/server-rs/tests/goldens/lingqijing.json.gz；契约分支 rust/horosa-contract/src/lib.rs:802 → horosa_qimen::lingqi_engine::compute_lingqi（has_legacy 白名单 :775-786） | 不在 779 例金标内，回归无门禁 |');
B.push('');
B.push('## 4. lingqijing（无金标，oracle 单列）');
B.push('');
B.push('oracle：' + oraclePath + '（seeded ' + oracle.seededCases.length + ' / structural ' + oracle.structuralCases.length + ' / time ' + oracle.timeCases.length + ' / wu ' + oracle.wuCases.length + ' / verse ' + oracle.verseCases.length + ' 例）。');
B.push('');
B.push('| kind | 字段路径 | 实测值 | 断言方式 |');
B.push('| --- | --- | --- | --- |');
for (const r of lingqi.assertions) B.push('| lingqijing | ' + r.path + ' | ' + r.display + ' | ' + r.assertion + ' |');
B.push('');
B.push('## 5. 附录 A：常量字段（' + constRows + ' 条，跨例恒同，仅证口径）');
B.push('');
for (const k of kinds) for (const r of k.assertions) if (r.constantAcrossCases) B.push('- ' + k.kind + ' · ' + r.path + ' = ' + r.display + '（' + k.cases + '/' + k.cases + ' 例同）');
B.push('');
B.push('## 6. 附录 B：落地建议');
B.push('');
B.push('- 本表用于结论级抽样断言与文档化：可在 rust/server-rs/tests/bff_goldens.rs 之外加一层 conclusion_assertions 测试，按 .artifacts/conclusion-assertions.json 的 path/value 从 response.result 取值比较，失败信息带 kind+path（生成/自查脚本 scripts/conclusion-assertions/）。');
B.push('- 常量行（附录 A）不适合做回归探针：只证明字段存在与序列化口径；回归灵敏度靠主表中随输入变化的 ' + (allRows - constRows) + ' 条。');
B.push('- 第 3 节的 5 个 kind 建议补金标/契约字段后再纳入结论断言：六壬三传四课、返照年主、太阳弧弧值、合盘交叉相位、黄道释放断语。');
B.push('- lingqijing 建议按 zip 内 oracle 结构生成 lingqijing.json.gz（同 40 kind 口径）后再进 bff_goldens。');
const mdLines = B.length;
B[2] = B[2] + '本文 ' + mdLines + ' 行（wc -l 计，文件末尾含换行符；按换行符切分得到 ' + (mdLines + 1) + ' 项）。';
out.totals.mdLines = mdLines;
fs.writeFileSync(path.join(ROOT, '.artifacts/conclusion-assertions.json'), JSON.stringify(out, null, 2));
fs.writeFileSync(path.join(ROOT, 'docs/parity/2026-10-22-conclusion-assertions.md'), B.join('\n') + '\n');
console.log('OK rows=' + allRows + ' +lingqi=' + lingqi.assertions.length + ' constants=' + constRows + ' mdLines=' + mdLines + ' cases=' + totalCases);