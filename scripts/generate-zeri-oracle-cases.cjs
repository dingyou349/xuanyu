// 择日金标 cases（由 scripts/generate-zeri-oracle.cjs require 调用）。
//
// 全部金标由 **未改动的原版模块**（esbuild 直接执行 astrostudyui/src 原文件）现算；
// 仅四类声明替换（详见 fixture meta.stubbed）：
//   services/electionScan 等后端模块 → 确定性桩（桩源码存入 fixture meta.stubSource，测试侧同源求值）；
//   utils/astroAiSnapshot → fail-closed（tianxingSnapshot try/catch 内，缺段不产；两侧同桩）；
//   components/lrzhan/LiuRengMain.js → 逐字切片组装（见 meta.extracted）。
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const esbuild = require("../web/node_modules/esbuild");

// ── 确定性桩（唯一真值源：oracle 侧写入 scratch 模块；fixture 存函数声明源码文本，
//    测试侧以 new Function('payload', src + "\nreturn <entry>(payload);") 求值）──
const SCAN_STUB_SRC = `function stubScanResponse(payload){
	// [金标测试双] 由请求体确定性派生「后端响应」，仅为扫描编排链（切段/拼接/截断/进度）的可复现
	// 服务；不是星历结果。产品链路不可达（platform/zeri/shims/electionScan.js 恒 fail-closed，
	// 只有测试注入 globalThis.__HOROSA_ZERI_SCAN_FETCH__ 时才会走到本函数）。
	const text = JSON.stringify(payload);
	let h = 2166136261 >>> 0;
	for (let i = 0; i < text.length; i += 1) { h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0; }
	const pad = (v)=>(v < 10 ? '0' + v : '' + v);
	const startDate = String(payload && payload.startDate || '').replace(/\\//g, '-');
	const n = h % 3;
	const intervals = [];
	for (let i = 0; i < n; i += 1) {
		const a = (h >>> ((i * 5) % 24)) % 22;
		const b = a + 1 + ((h >>> ((i * 3) % 24)) % 3);
		const day = ((h >>> ((i * 7) % 24)) % 28) + 1;
		const date = startDate.slice(0, 7) + '-' + pad(day);
		const startJd = 2460000 + day + a / 24;
		const endJd = 2460000 + day + b / 24;
		intervals.push({
			start: date + ' ' + pad(a) + ':00', end: date + ' ' + pad(b) + ':00',
			pick: date + ' ' + pad(a) + ':00', pickEnd: date + ' ' + pad(b) + ':00',
			startJd, endJd,
		});
	}
	return { intervals, truncated: (h & 4) === 4, stats: { evalPoints: 1440 } };
}`;
const SCAN_STUB_ENTRY = "stubScanResponse";

const SEG_STUB_SRC = `function segFetchStub(payload){
	// [金标测试函数] runSegmentedRemoteScan 的注入 fetchFn（与 SCAN_STUB 同思想：纯确定性，
	// 文本行结构 {start,end,pick}；不是星历结果，仅编排链金标）。
	const text = JSON.stringify(payload);
	let h = 5381 >>> 0;
	for (let i = 0; i < text.length; i += 1) { h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; }
	const n = h % 4;
	const intervals = [];
	for (let i = 0; i < n; i += 1) {
		intervals.push({ start: payload.startDate + ' 0' + (i % 9) + ':00', end: payload.startDate + ' 0' + ((i % 9) + 1) + ':30', pick: payload.startDate + ' 0' + (i % 9) + ':10' });
	}
	return Promise.resolve({ intervals, truncated: (h & 8) === 8, stats: { evalPoints: 31 * 24 } });
}`;
const SEG_STUB_ENTRY = "segFetchStub";

const JSON_NORM = (value) => JSON.parse(JSON.stringify(value === undefined ? null : value));

function writeStubs(SCRATCH) {
  const dir = path.join(SCRATCH, "stubs");
  fs.mkdirSync(dir, { recursive: true });
  const files = {
    "electionScan.js": `// [zeri oracle stub] services/electionScan 的确定性替身（金标专用；桩源见 fixture meta.stubSource）
${SCAN_STUB_SRC}
export function fetchElectionScan(values, options){ return stubScanResponse(values); }
export function fetchElectionExplain(){ throw new Error("oracle stub: fetchElectionExplain 未使用"); }
export function fetchElectionConditionTypes(){ throw new Error("oracle stub: fetchElectionConditionTypes 未使用"); }
export function fetchQizhengElectionScan(values){ return stubScanResponse(values); }
export function fetchQizhengElectionExplain(){ throw new Error("oracle stub: fetchQizhengElectionExplain 未使用"); }
export function fetchIndiaElectionScan(values){ return stubScanResponse(values); }
export function fetchIndiaElectionExplain(){ throw new Error("oracle stub: fetchIndiaElectionExplain 未使用"); }
export default { fetchElectionScan, fetchElectionExplain };
`,
    "astroAiSnapshot.js": `// [zeri oracle stub] 与 platform/zeri/shims/astroAiSnapshot.js 同形（fail-closed，两侧同桩）。
export function buildAstroSnapshotContent(){ throw new Error("未随包：astroAiSnapshot（选中时刻星盘正文段）未接线，快照不产该段"); }
export function buildAstroSnapshotText(){ throw new Error("未随包：astroAiSnapshot（选中时刻星盘正文段）未接线，快照不产该段"); }
export default { buildAstroSnapshotContent, buildAstroSnapshotText };
`,
    "request.js": `export default function request(){ throw new Error("oracle: request 未接线"); }`,
    "helper.js": `// [zeri oracle stub] 与仓库 platform/liureng/shims/helper.js 同口径：只保留 ChuangChart 实际使用的
// 两个绘图/提示函数（不参与三传计算）；randomStr 固定返回，保证金标可复现。
export function randomStr(){ return 'x'; }
export function creatTooltip(){ return null; }
export function randomNum(){ return 0; }
export function littleEndian(v){ return v; }
export function isObject(v){ return !!v && typeof v === 'object'; }`,
    "graphHelper.js": `export function drawPath(){} export function drawTextH(){} export function drawTextV(){}`,
    "kentangServiceRoot.js": `export function buildKentangEndpoint(){ throw new Error("oracle: buildKentangEndpoint 未接线"); } export const KENTANG_SERVICE_CONFIG = {};`,
    "kentangCache.js": `export async function cachedKentangFetch(){ throw new Error("oracle: cachedKentangFetch 未接线"); } export async function prefetchKentang(){ throw new Error("oracle: prefetchKentang 未接线"); } export function buildKentangCacheKey(){ throw new Error("oracle: buildKentangCacheKey 未接线"); }`,
  };
  const paths = {};
  for (const [name, text] of Object.entries(files)) {
    const target = path.join(dir, name);
    fs.writeFileSync(target, text.replace(/\r?\n/g, "\n"), "utf8");
    paths[name] = target;
  }
  return paths;
}

async function buildModule(SRC, SCRATCH, buildLiurengCoreOracle) {
  const stubs = writeStubs(SCRATCH);
  const liurengCore = buildLiurengCoreOracle().outPath;
  const entry = [
    `import * as CT from '@original/divination/zeri/conditionTypes';`,
    `import * as CFC from '@original/divination/zeri/conditionFieldCheck';`,
    `import * as CG from '@original/divination/zeri/conditionGlyph';`,
    `import * as IO from '@original/divination/zeri/intervalOps';`,
    `import * as SO from '@original/divination/zeri/scanOrchestrator';`,
    `import * as HSE from '@original/divination/zeri/hourlyScanEngine';`,
    `import * as SS from '@original/divination/zeri/schemeStore';`,
    `import * as CM from '@original/divination/zeri/zeriCoverageMap';`,
    `import * as ZET from '@original/divination/zeri/zeriExplainText';`,
    `import * as TXS from '@original/divination/zeri/tianxingSnapshot';`,
    `import * as BZCT from '@original/divination/zeri/baziZeriConditionTypes';`,
    `import * as BZSE from '@original/divination/zeri/baziZeriScanEngine';`,
    `import * as BZS from '@original/divination/zeri/baziZeriSnapshot';`,
    `import * as HLCT from '@original/divination/zeri/huangliZeriConditionTypes';`,
    `import * as HLSE from '@original/divination/zeri/huangliZeriScanEngine';`,
    `import * as HLS from '@original/divination/zeri/huangliZeriSnapshot';`,
    `import * as QMCT from '@original/divination/zeri/qimenConditionTypes';`,
    `import * as QMSE from '@original/divination/zeri/qimenScanEngine';`,
    `import * as QMS from '@original/divination/zeri/qimenZeriSnapshot';`,
    `import * as TYCT from '@original/divination/zeri/taiyiZeriConditionTypes';`,
    `import * as TYSE from '@original/divination/zeri/taiyiZeriScanEngine';`,
    `import * as TYS from '@original/divination/zeri/taiyiZeriSnapshot';`,
    `import * as ZWCT from '@original/divination/zeri/ziweiZeriConditionTypes';`,
    `import * as ZWSE from '@original/divination/zeri/ziweiZeriScanEngine';`,
    `import * as ZWS from '@original/divination/zeri/ziweiZeriSnapshot';`,
    `import * as LRCT from '@original/divination/zeri/liurengZeriConditionTypes';`,
    `import * as LRSE from '@original/divination/zeri/liurengZeriScanEngine';`,
    `import * as LRS from '@original/divination/zeri/liurengZeriSnapshot';`,
    `import * as SSCT from '@original/divination/zeri/sanshiZeriConditionTypes';`,
    `import * as SSSE from '@original/divination/zeri/sanshiZeriScanEngine';`,
    `import * as SSS from '@original/divination/zeri/sanshiZeriSnapshot';`,
    `import * as SSO from '@original/divination/zeri/sanshiOptionSplit';`,
    `import * as QZCT from '@original/divination/zeri/qizhengZeriConditionTypes';`,
    `import * as QZS from '@original/divination/zeri/qizhengZeriSnapshot';`,
    `import * as INCT from '@original/divination/zeri/indiaZeriConditionTypes';`,
    `import * as INS from '@original/divination/zeri/indiaZeriSnapshot';`,
    `import * as QDI from '@original/components/dunjia/DunJiaCalc';`,
    `module.exports = { CT, CFC, CG, IO, SO, HSE, SS, CM, ZET, TXS, BZCT, BZSE, BZS, HLCT, HLSE, HLS, QMCT, QMSE, QMS, TYCT, TYSE, TYS, ZWCT, ZWSE, ZWS, LRCT, LRSE, LRS, SSCT, SSSE, SSS, SSO, QZCT, QZS, INCT, INS, QDI };`,
  ].join("\n");
  const originalResolver = (spec) => {
    const rel = spec.replace(/^@original\//, "");
    const candidates = [rel, `${rel}.js`, `${rel}.jsx`, `${rel}.json`, `${rel}/index.js`];
    for (const candidate of candidates) {
      const full = path.join(SRC, candidate.split("/").join(path.sep));
      if (fs.existsSync(full)) return full;
    }
    throw new Error(`@original 解析失败: ${spec}`);
  };
  const absOriginal = (rel) => path.join(SRC, rel.split("/").join(path.sep));
  const stubByAbs = new Map([
    [absOriginal("services/electionScan.js"), stubs["electionScan.js"]],
    [absOriginal("utils/request.js"), stubs["request.js"]],
    [absOriginal("integrations/kentang/serviceRoot.js"), stubs["kentangServiceRoot.js"]],
    [absOriginal("utils/kentangCache.js"), stubs["kentangCache.js"]],
    [absOriginal("utils/astroAiSnapshot.js"), stubs["astroAiSnapshot.js"]],
    [absOriginal("components/lrzhan/LiuRengMain.js"), liurengCore],
    // 绘图/提示工具（ChuangChart 原文不改；二者不参与三传计算——与仓库 liureng 批次的 shims 同口径）
    [absOriginal("utils/helper.js"), stubs["helper.js"]],
    [absOriginal("components/graph/GraphHelper.js"), stubs["graphHelper.js"]],
  ]);
  const plugin = {
    name: "zeri-oracle",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.path.startsWith("@original/")) { return { path: originalResolver(args.path) }; }
        if (!args.path.startsWith(".")) { return undefined; }
        const abs = path.resolve(args.resolveDir, args.path);
        for (const candidate of [abs, `${abs}.js`, `${abs}.jsx`, `${abs}.json`, path.join(abs, "index.js")]) {
          if (stubByAbs.has(candidate)) { return { path: stubByAbs.get(candidate) }; }
        }
        return undefined;
      });
    },
  };
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: SRC, sourcefile: "zeri-oracle-entry.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")],
    plugins: [plugin], logLevel: "silent",
  });
  const outPath = path.join(SCRATCH, "__zeri_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

function installStorageDouble() {
  const map = new Map();
  const double = {
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    clear: () => { map.clear(); },
    key: (i) => Array.from(map.keys())[i] ?? null,
    get length() { return map.size; },
  };
  const previousLocal = globalThis.localStorage;
  const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
  const previousWindow = globalThis.window;
  // 原版 safeStorage 走 window.localStorage（typeof window 判）—— 两侧同见同一确定性存储：
  // window 指向 globalThis，localStorage 即该双。
  Object.defineProperty(globalThis, "localStorage", { value: double, configurable: true, writable: true });
  Object.defineProperty(globalThis, "window", { value: globalThis, configurable: true, writable: true });
  return {
    double,
    restore: () => {
      Object.defineProperty(globalThis, "localStorage", { value: previousLocal, configurable: true, writable: true });
      if (hadWindow) Object.defineProperty(globalThis, "window", { value: previousWindow, configurable: true, writable: true });
      else delete globalThis.window;
    },
  };
}

const GEO = { zone: "+08:00", lon: 119.3, lat: 26.08, gpsLon: 119.3, gpsLat: 26.08, ad: 1 };
const WIN_DAY = { startDate: "2026-10-17", startTime: "00:00", endDate: "2026-10-17", endTime: "23:59" };
const WIN_LATEZI = { startDate: "2026-10-16", startTime: "22:00", endDate: "2026-10-17", endTime: "01:59" };
const WIN_SPAN3 = { startDate: "2026-10-17", startTime: "06:00", endDate: "2026-10-19", endTime: "05:59" };

async function buildGolden({ SRC, ZERI_OUT, SCRATCH, sha256, eol, buildLiurengCoreOracle, readOriginalText }) {
  const M = await buildModule(SRC, SCRATCH, buildLiurengCoreOracle);
  const cases = [];
  const scans = [];
  const orchestrator = [];
  const push = (group, fn, args, invoke) => {
    let expected;
    try {
      expected = JSON_NORM(invoke());
    } catch (error) {
      expected = { __error: String(error && error.message ? error.message : error) };
    }
    cases.push({ group, fn, args, expected });
  };

  // ── 各分册条件注册表通用面（派生自原版运行期注册表，全类型覆盖） ──
  const BOOKS = [
    { key: "tianxing", types: M.CT.CONDITION_TYPES, newLeaf: M.CT.newLeaf, newGroup: M.CT.newGroup, compile: M.CT.compileTree, summary: M.CG.conditionSummaryText, summaryObj: M.CG.conditionSummary, audit: (tree) => M.CT.auditTreeAgainstRegistry(tree, M.CT.CONDITION_TYPES) },
    { key: "qimen", types: M.QMCT.QIMEN_CONDITION_TYPES, newLeaf: M.QMCT.newQimenLeaf, newGroup: M.QMCT.newQimenGroup, compile: M.QMCT.compileQimenTree, summary: M.QMCT.qimenLeafSummary },
    { key: "huangli", types: M.HLCT.HUANGLI_CONDITION_TYPES, newLeaf: M.HLCT.newHuangliLeaf, newGroup: M.HLCT.newHuangliGroup, compile: M.HLCT.compileHuangliTree, summary: M.HLCT.huangliLeafSummary },
    { key: "bazi", types: M.BZCT.BAZI_CONDITION_TYPES, newLeaf: M.BZCT.newBaziLeaf, newGroup: M.BZCT.newBaziGroup, compile: M.BZCT.compileBaziTree, summary: M.BZCT.baziLeafSummary },
    { key: "taiyi", types: M.TYCT.TAIYI_CONDITION_TYPES, newLeaf: M.TYCT.newTaiyiLeaf, newGroup: M.TYCT.newTaiyiGroup, compile: M.TYCT.compileTaiyiTree, summary: M.TYCT.taiyiLeafSummary },
    { key: "ziwei", types: M.ZWCT.ZIWEI_CONDITION_TYPES, newLeaf: M.ZWCT.newZiweiLeaf, newGroup: M.ZWCT.newZiweiGroup, compile: M.ZWCT.compileZiweiTree, summary: M.ZWCT.ziweiLeafSummary },
    { key: "liureng", types: M.LRCT.LIURENG_CONDITION_TYPES, newLeaf: M.LRCT.newLiurengLeaf, newGroup: M.LRCT.newLiurengGroup, compile: M.LRCT.compileLiurengTree, summary: M.LRCT.liurengLeafSummary },
    { key: "sanshi", types: M.SSCT.SANSHI_CONDITION_TYPES, newLeaf: M.SSCT.newSanshiLeaf, newGroup: M.SSCT.newSanshiGroup, compile: M.SSCT.compileSanshiTree, summary: M.SSCT.sanshiLeafSummary },
    { key: "qizheng", types: M.QZCT.QIZHENG_CONDITION_TYPES, newLeaf: M.QZCT.newQizhengLeaf, newGroup: M.QZCT.newQizhengGroup, compile: M.QZCT.compileQizhengTree, summary: M.QZCT.qizhengLeafSummary },
    { key: "india", types: M.INCT.INDIA_CONDITION_TYPES, newLeaf: M.INCT.newIndiaLeaf, newGroup: M.INCT.newIndiaGroup, compile: M.INCT.compileIndiaTree, summary: M.INCT.indiaLeafSummary },
  ];
  const typeKeys = {};
  for (const book of BOOKS) {
    const keys = Object.keys(book.types);
    typeKeys[book.key] = keys;
    for (const type of keys) {
      push("compile-default", `${book.key}:compileTree`, [type], () => book.compile({ ...book.newGroup("all"), children: [book.newLeaf(type)] }));
      push("leaf-summary", `${book.key}:leafSummary`, [type], () => book.summary(book.newLeaf(type)));
      const spec = book.types[type];
      const numberField = (spec.fields || []).find((f) => f && f.kind === "number");
      if (numberField) {
        push("field-check", `${book.key}:emptyNumberFieldError`, [type, numberField.key], () => M.CFC.emptyNumberFieldError(spec, { ...spec.defaults, [numberField.key]: "" }));
      }
    }
    // 多条件树（与/或/异或/非 嵌套）
    push("compile-tree", `${book.key}:nested`, [keys.slice(0, 5)], () => {
      const [t0, t1, t2, t3] = keys;
      const inner = { ...book.newGroup("any"), children: [book.newLeaf(t1), { ...book.newLeaf(t2), negate: true }] };
      const third = t3 ? { ...book.newLeaf(t3), joiner: "xor" } : null;
      const children = [book.newLeaf(t0), { ...inner, joiner: "any" }, ...(third ? [third] : [])];
      return book.compile({ ...book.newGroup("all"), children });
    });
    push("compile-tree", `${book.key}:empty-group-error`, [], () => book.compile(book.newGroup("all")));
    push("compile-tree", `${book.key}:unknown-type-error`, [keys.slice(0, 1)], () => book.compile({ ...book.newGroup("all"), children: [book.newLeaf(keys[0]), { kind: "leaf", type: "__no_such_type__", negate: false, joiner: "all", params: {} }] }));
  }
  push("leaf-summary", "tianxing:conditionSummary-obj", ["aspect"], () => M.CG.conditionSummary(M.CT.newLeaf("aspect")));
  // 注册表值域审计（天星）
  push("registry-audit", "audit:unknown-type", [], () => M.CT.auditTreeAgainstRegistry({ kind: "group", children: [{ kind: "leaf", type: "__dead__", params: {} }] }, M.CT.CONDITION_TYPES));
  push("registry-audit", "audit:dead-option", [], () => M.CT.auditTreeAgainstRegistry({ kind: "group", children: [{ kind: "leaf", type: "in_sign", params: { planet: "Moon", signs: [0, 99] } }] }, M.CT.CONDITION_TYPES));
  push("registry-audit", "audit:all-legal", [], () => M.CT.auditTreeAgainstRegistry({ kind: "group", children: [M.CT.newLeaf("aspect")] }, M.CT.CONDITION_TYPES));
  push("registry-audit", "audit:multi-form-targetId", [], () => M.CT.auditTreeAgainstRegistry(M.CT.newLeaf("midpoint"), M.CT.CONDITION_TYPES));
  // 选项表/常量（供移动端 UI 显示与值域）
  push("options", "tianxing:SCAN_BODIES", [], () => M.CT.SCAN_BODIES);
  push("options", "tianxing:JOINER_CN", [], () => M.CT.JOINER_CN);
  push("options", "tianxing:GROUP_TYPES", [], () => M.CT.GROUP_TYPES);
  push("options", "qimen:QIMEN_PALACE_OPTIONS", [], () => M.QMCT.QIMEN_PALACE_OPTIONS);
  push("options", "huangli:JIANCHU_NAMES", [], () => M.HLCT.JIANCHU_NAMES);
  push("options", "taiyi:GONG16", [], () => M.TYCT.GONG16);
  push("options", "ziwei:ZW_MAIN14", [], () => M.ZWCT.ZW_MAIN14);
  push("options", "liureng:LR_KE_FAMILY", [], () => M.LRCT.LR_KE_FAMILY);
  push("options", "sanshi:SANSHI_FAMILIES-prefixes", [], () => M.SSCT.SANSHI_FAMILIES.map((f) => ({ prefix: f.prefix, famKey: f.famKey, cn: f.cn })));
  push("options", "qizheng:QZ_BODIES", [], () => M.QZCT.QZ_BODIES);
  push("options", "india:IN_SIGNS", [], () => M.INCT.IN_SIGNS);
  push("coverage", "ZERI_COVERAGE_MAP", [], () => M.CM.ZERI_COVERAGE_MAP);
  push("explain-text", "ZERI_GATE_CN", [], () => M.ZET.ZERI_GATE_CN);
  push("explain-text", "collectZeriUiLeaves", [], () => M.ZET.collectZeriUiLeaves({ kind: "group", children: [M.CT.newLeaf("aspect"), { ...M.CT.newLeaf("in_sign"), negate: true }] }));
  push("explain-text", "zeriRowDurationMin", [], () => [
    M.ZET.zeriRowDurationMin({ durationMin: 90 }),
    M.ZET.zeriRowDurationMin({ start: "2026-10-17 01:00", end: "2026-10-17 03:30" }),
    M.ZET.zeriRowDurationMin({ start: "2026-10-17 03:30", end: "2026-10-17 01:00" }),
  ]);
  push("explain-text", "buildZeriRowExplainLines", [], () => M.ZET.buildZeriRowExplainLines({ tree: { kind: "group", op: "all", pass: true, children: [{ kind: "leaf", type: "aspect", pass: true, actual: "月刑日" }] } }, M.CT.newLeaf("aspect"), M.CG.conditionSummaryText, "  "));
  push("explain-text", "buildZeriRowExplainLines-err", [], () => M.ZET.buildZeriRowExplainLines({ tree: null, err: "invalid_time" }, null, M.CG.conditionSummaryText, "  "));

  // ── intervalOps / hourlyScanEngine 墙钟 ──
  push("interval-ops", "splitByMonth:single", [], () => M.IO.splitByMonth("2026/10/17", "00:00:00", "2026/10/17", "23:59:59"));
  push("interval-ops", "splitByMonth:three", [], () => M.IO.splitByMonth("2026/10/30", "06:00:00", "2026/12/02", "05:59:59"));
  push("interval-ops", "splitByMonth:year", [], () => M.IO.splitByMonth("2026/12/15", "12:00:00", "2027/02/02", "03:00:00"));
  push("interval-ops", "splitByMonth:leapFeb", [], () => M.IO.splitByMonth("2028/02/01", "00:00:00", "2028/03/01", "00:00:00"));
  push("interval-ops", "splitByMonth:reversed", [], () => M.IO.splitByMonth("2026/10/17", "00:00:00", "2026/10/16", "23:59:59"));
  push("interval-ops", "splitByMonth:default-times", [], () => M.IO.splitByMonth("2026/10/31", "", "2026/11/01", ""));
  push("interval-ops", "stitchIntervals:merge", [], () => M.IO.stitchIntervals([[{ start: "a1", end: "a2", startJd: 1, endJd: 1.5 }], [{ start: "a2", end: "a3", startJd: 1.5 - 0.4 / 1440, endJd: 2 }]]));
  push("interval-ops", "stitchIntervals:unsorted-gap", [], () => M.IO.stitchIntervals([[{ start: "x", end: "y", startJd: 3, endJd: 3.5 }, { start: "a", end: "b", startJd: 1, endJd: 1.5 }]]));
  push("interval-ops", "stitchIntervals:contain", [], () => M.IO.stitchIntervals([[{ start: "a", end: "b", startJd: 1, endJd: 3 }, { start: "c", end: "d", startJd: 1.5, endJd: 2 }]]));
  push("interval-ops", "stitchIntervals:empty", [], () => M.IO.stitchIntervals([]));
  push("interval-ops", "stitchIntervals:durationMin-round", [], () => M.IO.stitchIntervals([[{ start: "a", end: "b", startJd: 10, endJd: 10 + 25 / 1440 }]]));
  push("hourly-shell", "zoneOffsetMinutes", [], () => [M.HSE.zoneOffsetMinutes(8), M.HSE.zoneOffsetMinutes(8.5), M.HSE.zoneOffsetMinutes(-3), M.HSE.zoneOffsetMinutes("+08:00"), M.HSE.zoneOffsetMinutes("8"), M.HSE.zoneOffsetMinutes("-0530"), M.HSE.zoneOffsetMinutes(undefined), M.HSE.zoneOffsetMinutes("bogus")]);
  push("hourly-shell", "wallToMs/msToWall", [], () => {
    const out = [];
    for (const [d, t, off] of [["2026-10-17", "12:34", 480], ["1984-02-02", "23:30", 480], ["2026-10-17", "00:00", -180], ["0-99", "00:00", 480]]) {
      const ms = M.HSE.wallToMs(d, t, off);
      out.push({ ms, wall: M.HSE.msToWall(ms, off), text: M.HSE.wallText(M.HSE.msToWall(ms, off)) });
    }
    return out;
  });
  push("hourly-shell", "makeHourlyScanEngine:missing-args-throw", [], () => M.HSE.makeHourlyScanEngine({ name: "x" }));

  // ── runScan（天星；后端确定性桩） ──
  const tianxingTree = M.CT.compileTree({ ...M.CT.newGroup("all"), children: [M.CT.newLeaf("aspect")] });
  const runScanCase = async (id, base) => {
    const progress = [];
    const out = await M.SO.runScan({
      base,
      tree: tianxingTree,
      onProgress: (p) => progress.push({ done: p.done, total: p.total, hits: p.hits, partial: JSON_NORM(p.partial) }),
    });
    return { result: JSON_NORM(out), progress };
  };
  for (const [id, base] of [
    ["day", { ...WIN_DAY, zone: "+08:00", gpsLat: 26.08, gpsLon: 119.3, ad: 1, precision: "minute" }],
    ["split3", { startDate: "2026/10/30", startTime: "00:00:00", endDate: "2026/12/02", endTime: "23:59:59", zone: "+08:00", gpsLat: 26.08, gpsLon: 119.3, ad: 1, precision: "minute" }],
    ["latezi", { startDate: "2026/10/16", startTime: "22:00:00", endDate: "2026/10/17", endTime: "01:59:59", zone: "+08:00", gpsLat: 26.08, gpsLon: 119.3, ad: 1, precision: "minute" }],
  ]) {
    orchestrator.push({ id, fn: "runScan", input: { base }, expected: await runScanCase(id, base) });
  }
  const scanErr = (e) => ({ error: String(e && e.message), name: e && e.name ? e.name : null, code: e && e.code ? e.code : null });
  {
    const base = { startDate: "2026/10/17", endDate: "2026/10/16", startTime: "00:00:00", endTime: "00:00:00", zone: "+08:00" };
    let expected;
    try { expected = await runScanCase("invalid-range", base); } catch (e) { expected = scanErr(e); }
    orchestrator.push({ id: "invalid-range", fn: "runScan", input: { base }, expected });
  }
  {
    const base = { startDate: "2000/01/01", startTime: "00:00:00", endDate: "2026/01/02", endTime: "00:00:00", zone: "+08:00" };
    let expected;
    try { expected = await runScanCase("span-too-long", base); } catch (e) { expected = scanErr(e); }
    orchestrator.push({ id: "span-too-long", fn: "runScan", input: { base }, expected });
  }
  orchestrator.push({ id: "constants", fn: "runScanConstants", input: {}, expected: { maxHits: M.SO.MAX_TOTAL_HITS, maxSpanDays: M.SO.MAX_SPAN_DAYS_TOTAL } });

  // runSegmentedRemoteScan（七政/印度远端分段编排；fetchFn 注入 = fixture stubSource.seg 同源求值）
  const SEG_FETCH = new Function("payload", `${SEG_STUB_SRC}\nreturn ${SEG_STUB_ENTRY}(payload);`);
  for (const [id, payload, extra] of [
    ["seg-3mo", { startDate: "2026-10-30", endDate: "2026-12-02", zone: "+08:00" }, {}],
    ["seg-truncate", { startDate: "2026-10-30", endDate: "2026-12-02" }, { maxTotalHits: 1 }],
    ["seg-abort", { startDate: "2026-10-30", endDate: "2026-12-02" }, { abortAfter: 1 }],
    ["seg-span-guard", { startDate: "2000-01-01", endDate: "2026-01-02" }, {}],
  ]) {
    let expected;
    try {
      const progress = [];
      const controller = { aborted: false, hit: 0 };
      const signal = { get aborted() { return controller.aborted; } };
      const fetchFn = async (body) => {
        controller.hit += 1;
        if (extra.abortAfter && controller.hit > extra.abortAfter) { controller.aborted = true; }
        return SEG_FETCH(body);
      };
      const out = await M.SO.runSegmentedRemoteScan({
        payload, fetchFn, signal,
        onProgress: (p) => progress.push({ done: p.done, total: p.total, hits: p.hits, partial: JSON_NORM(p.partial) }),
        ...(extra.maxTotalHits ? { maxTotalHits: extra.maxTotalHits } : {}),
      });
      expected = { result: JSON_NORM(out), progress };
    } catch (e) {
      expected = { error: String(e && e.message), name: e && e.name ? e.name : null, code: e && e.code ? e.code : null };
    }
    orchestrator.push({ id, fn: "runSegmentedRemoteScan", input: { payload, options: extra }, expected });
  }

  // ── 十技法扫描（逐时辰/逐日 × 多时段 × 边界 × 流派开关） ──
  const usedKeys = {};
  const pickKeys = (book, n) => {
    if (!usedKeys[book.key]) {
      const ok = [];
      for (const type of typeKeys[book.key]) {
        try { book.compile({ ...book.newGroup("all"), children: [book.newLeaf(type)] }); ok.push(type); } catch (e) { /* 缺省即非法/未实现? 仍入编译金标为错误样例，但不进扫描树 */ }
      }
      usedKeys[book.key] = ok;
    }
    return usedKeys[book.key].slice(0, n);
  };
  // 扫描树用 any 根组：任一类命中即行（保扫描金标有足量行可比对）；严格 all 树另在
  // compile-tree 组全类型覆盖。叶 joiner 全 any：链式模型下与根并联成单一 any 组。
  const uiTreeOf = (book, keys) => ({ ...book.newGroup("any"), children: keys.map((k, i) => ({ ...book.newLeaf(k), joiner: i === 0 ? "all" : "any" })) });

  const treeOf = {};
  for (const book of BOOKS) {
    const keys = pickKeys(book, 4);
    treeOf[book.key] = { ui: uiTreeOf(book, keys), compiled: book.compile(uiTreeOf(book, keys)), keys };
  }
  const sanshiTree = M.SSCT.compileSanshiTree(uiTreeOf(BOOKS.find((b) => b.key === "sanshi"), pickKeys(BOOKS.find((b) => b.key === "sanshi"), 3)));

  const scanCase = async (book, id, args, invoke) => {
    let expected;
    try {
      const progress = [];
      const out = await invoke({ ...args, onProgress: (p) => progress.push({ done: p.done, total: p.total, hits: p.hits, partial: JSON_NORM(p.partial) }) });
      expected = { result: JSON_NORM(out), progress };
    } catch (e) {
      expected = { error: String(e && e.message), code: e && e.code ? e.code : null, name: e && e.name ? e.name : null };
    }
    scans.push({ book, id, input: args, expected });
    return expected;
  };

  // 奇门
  const QM_OPTS = [
    { paiPanType: 3, qijuMethod: "zhirun", school: "转盘", timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1 },
    { paiPanType: 3, qijuMethod: "chaibu", school: "飞盘", timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 0 },
    { paiPanType: 3, qijuMethod: "maoshan", school: "混合", timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, kongMode: "time", yimaMode: "time" },
    { paiPanType: 2, qijuMethod: "zhirun", school: "转盘", timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 },
  ];
  await scanCase("qimen", "day-zhuan", { cfg: WIN_DAY, geoParams: GEO, options: QM_OPTS[0], tree: treeOf.qimen.compiled }, (a) => M.QMSE.scanQimen(a));
  await scanCase("qimen", "latezi-fei", { cfg: WIN_LATEZI, geoParams: GEO, options: QM_OPTS[1], tree: treeOf.qimen.compiled }, (a) => M.QMSE.scanQimen(a));
  await scanCase("qimen", "day3-hunhe", { cfg: WIN_SPAN3, geoParams: GEO, options: QM_OPTS[2], tree: treeOf.qimen.compiled }, (a) => M.QMSE.scanQimen(a));
  await scanCase("qimen", "day-rijia", { cfg: WIN_DAY, geoParams: GEO, options: QM_OPTS[3], tree: treeOf.qimen.compiled }, (a) => M.QMSE.scanQimen(a));
  await scanCase("qimen", "limits-maxhits-2", { cfg: WIN_DAY, geoParams: GEO, options: QM_OPTS[0], tree: treeOf.qimen.compiled, limits: { maxHits: 2 } }, (a) => M.QMSE.scanQimen(a));
  await scanCase("qimen", "explainAt", { geoParams: GEO, options: QM_OPTS[0], tree: treeOf.qimen.compiled, t: "2026-10-17 09:20:00" }, (a) => M.QMSE.explainQimenAt(a));

  // 八字
  const BZ_OPTS = [
    { timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, godKeyPos: "年" },
    { timeAlg: 1, after23NewDay: 0, lateZiHourUseNextDay: 0, godKeyPos: "日", phaseType: "year" },
    { timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, godKeyPos: "年日" },
  ];
  await scanCase("bazi", "day-trueSolar", { cfg: WIN_DAY, geoParams: GEO, options: BZ_OPTS[0], tree: treeOf.bazi.compiled }, (a) => M.BZSE.scanBazi(a));
  await scanCase("bazi", "latezi-direct", { cfg: WIN_LATEZI, geoParams: GEO, options: BZ_OPTS[1], tree: treeOf.bazi.compiled }, (a) => M.BZSE.scanBazi(a));
  await scanCase("bazi", "day3-godkeyNianRi", { cfg: WIN_SPAN3, geoParams: GEO, options: BZ_OPTS[2], tree: treeOf.bazi.compiled }, (a) => M.BZSE.scanBazi(a));
  await scanCase("bazi", "explainAt", { geoParams: GEO, options: BZ_OPTS[0], tree: treeOf.bazi.compiled, t: "2026-10-17 23:30:00" }, (a) => M.BZSE.explainBaziAt(a));

  // 太乙
  await scanCase("taiyi", "day-tn0", { cfg: WIN_DAY, geoParams: GEO, options: { tn: 0 }, tree: treeOf.taiyi.compiled }, (a) => M.TYSE.scanTaiyi(a));
  await scanCase("taiyi", "day-tn1", { cfg: WIN_DAY, geoParams: GEO, options: { tn: 1 }, tree: treeOf.taiyi.compiled }, (a) => M.TYSE.scanTaiyi(a));
  await scanCase("taiyi", "latezi-tn3", { cfg: WIN_LATEZI, geoParams: GEO, options: { tn: 3, after23NewDay: 1 }, tree: treeOf.taiyi.compiled }, (a) => M.TYSE.scanTaiyi(a));
  await scanCase("taiyi", "explainAt", { geoParams: GEO, options: { tn: 0 }, tree: treeOf.taiyi.compiled, t: "2026-10-17 09:20:00" }, (a) => M.TYSE.explainTaiyiAt(a));

  // 紫微
  await scanCase("ziwei", "day-zichu", { cfg: WIN_DAY, geoParams: GEO, options: { lateZi: "zi_chu" }, tree: treeOf.ziwei.compiled }, (a) => M.ZWSE.scanZiwei(a));
  await scanCase("ziwei", "day-zizheng", { cfg: WIN_DAY, geoParams: GEO, options: { lateZi: "zi_zheng", timeAlg: 0 }, tree: treeOf.ziwei.compiled }, (a) => M.ZWSE.scanZiwei(a));
  await scanCase("ziwei", "latezi-licheng", { cfg: WIN_LATEZI, geoParams: GEO, options: { yearBoundary: "lichun" }, tree: treeOf.ziwei.compiled }, (a) => M.ZWSE.scanZiwei(a));
  await scanCase("ziwei", "explainAt", { geoParams: GEO, options: { lateZi: "zi_chu" }, tree: treeOf.ziwei.compiled, t: "2026-10-17 09:20:00" }, (a) => M.ZWSE.explainZiweiAt(a));

  // 六壬
  await scanCase("liureng", "day-guireng0", { cfg: WIN_DAY, geoParams: GEO, options: { guirengType: 0 }, tree: treeOf.liureng.compiled }, (a) => M.LRSE.scanLiureng(a));
  await scanCase("liureng", "day-guireng2", { cfg: WIN_DAY, geoParams: GEO, options: { guirengType: 2 }, tree: treeOf.liureng.compiled }, (a) => M.LRSE.scanLiureng(a));
  await scanCase("liureng", "latezi-guireng1", { cfg: WIN_LATEZI, geoParams: GEO, options: { guirengType: 1 }, tree: treeOf.liureng.compiled }, (a) => M.LRSE.scanLiureng(a));
  await scanCase("liureng", "explainAt", { geoParams: GEO, options: { guirengType: 0 }, tree: treeOf.liureng.compiled, t: "2026-10-17 09:20:00" }, (a) => M.LRSE.explainLiurengAt(a));

  // 三式合一
  const SANSHI_OPTS = { paiPanType: 3, qijuMethod: "zhirun", school: "转盘", timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1, taiyiAccum: 0, guirengType: 0 };
  await scanCase("sanshi", "day", { cfg: WIN_DAY, geoParams: GEO, options: SANSHI_OPTS, tree: sanshiTree }, (a) => M.SSSE.scanSanshi(a));
  await scanCase("sanshi", "latezi-fei", { cfg: WIN_LATEZI, geoParams: GEO, options: { ...SANSHI_OPTS, school: "飞盘", guirengType: 2, taiyiAccum: 1 }, tree: sanshiTree }, (a) => M.SSSE.scanSanshi(a));
  await scanCase("sanshi", "explainAt", { geoParams: GEO, options: SANSHI_OPTS, tree: sanshiTree, t: "2026-10-17 09:20:00" }, (a) => M.SSSE.explainSanshiAt(a));
  push("sanshi-split", "splitSanshiOptions", [], () => M.SSO.splitSanshiOptions(SANSHI_OPTS));
  push("sanshi-split", "splitSanshiOptions:empty", [], () => M.SSO.splitSanshiOptions());
  push("sanshi-split", "SANSHI_SPLIT_ALL_KEYS", [], () => M.SSO.SANSHI_SPLIT_ALL_KEYS);

  // 黄历（日粒度）
  const HL_WIN = [
    ["day", { startDate: "2026-10-17", endDate: "2026-10-17" }],
    ["week", { startDate: "2026-10-12", endDate: "2026-10-18" }],
    ["month-cross", { startDate: "2026-10-29", endDate: "2026-11-02" }],
    ["lichun", { startDate: "2026-02-03", endDate: "2026-02-05" }],
    ["year-cross", { startDate: "2026-12-30", endDate: "2027-01-02" }],
  ];
  const huangliTree = M.HLCT.compileHuangliTree(uiTreeOf(BOOKS.find((b) => b.key === "huangli"), pickKeys(BOOKS.find((b) => b.key === "huangli"), 3)));
  for (const [id, cfg] of HL_WIN) {
    await scanCase("huangli", id, { cfg, tree: huangliTree }, (a) => M.HLSE.scanHuangli(a));
  }
  await scanCase("huangli", "limits-maxhits-1", { cfg: { startDate: "2026-10-12", endDate: "2026-10-18" }, tree: huangliTree, limits: { maxHits: 1 } }, (a) => M.HLSE.scanHuangli(a));
  await scanCase("huangli", "invalid-range", { cfg: { startDate: "2026-10-18", endDate: "2026-10-17" }, tree: huangliTree }, (a) => M.HLSE.scanHuangli(a));
  await scanCase("huangli", "explainAt", { tree: huangliTree, t: "2026-10-17" }, (a) => M.HLSE.explainHuangliAt(a));
  push("huangli", "explainHuangliAt:invalid", [], () => M.HLSE.explainHuangliAt({ tree: huangliTree, t: "bogus" }));

  // ── 快照 builders（十家；用扫描真值 + 判读树。args 全 JSON、可重放：含 ui 树/行/判读缓存） ──
  const snapshotOf = (book, scanId) => scans.find((s) => s.book === book && s.id === scanId);
  const SN = [
    ["qimen", "day-zhuan", M.QMS.buildQimenZeriSnapshotExtra, { cfg: WIN_DAY, geo: { zone: "+08:00", pos: "福州" }, options: QM_OPTS[0] }, (t) => M.QMSE.explainQimenAt({ geoParams: GEO, options: QM_OPTS[0], tree: treeOf.qimen.compiled, t })],
    ["huangli", "week", M.HLS.buildHuangliZeriSnapshotExtra, { cfg: { startDate: "2026-10-12", endDate: "2026-10-18" } }, (t) => M.HLSE.explainHuangliAt({ tree: huangliTree, t })],
    ["bazi", "day-trueSolar", M.BZS.buildBaziZeriSnapshotExtra, { cfg: WIN_DAY, geo: { zone: "+08:00", pos: "福州" }, natal: { label: "本人" } }, (t) => M.BZSE.explainBaziAt({ geoParams: GEO, options: BZ_OPTS[0], tree: treeOf.bazi.compiled, t })],
    ["taiyi", "day-tn0", M.TYS.buildTaiyiZeriSnapshotExtra, { cfg: WIN_DAY, geo: { zone: "+08:00", pos: "福州" } }, (t) => M.TYSE.explainTaiyiAt({ geoParams: GEO, options: { tn: 0 }, tree: treeOf.taiyi.compiled, t })],
    ["ziwei", "day-zichu", M.ZWS.buildZiweiZeriSnapshotExtra, { cfg: WIN_DAY, geo: { zone: "+08:00", pos: "福州" }, natal: { label: "本人" }, options: { lateZi: "zi_chu" } }, (t) => M.ZWSE.explainZiweiAt({ geoParams: GEO, options: { lateZi: "zi_chu" }, tree: treeOf.ziwei.compiled, t })],
    ["liureng", "day-guireng0", M.LRS.buildLiurengZeriSnapshotExtra, { cfg: WIN_DAY, geo: { zone: "+08:00", pos: "福州" }, natal: { label: "本人" } }, (t) => M.LRSE.explainLiurengAt({ geoParams: GEO, options: { guirengType: 0 }, tree: treeOf.liureng.compiled, t })],
    ["sanshi", "day", M.SSS.buildSanshiZeriSnapshotExtra, { cfg: WIN_DAY, geo: { zone: "+08:00", pos: "福州" }, natal: { label: "本人" } }, (t) => M.SSSE.explainSanshiAt({ geoParams: GEO, options: SANSHI_OPTS, tree: sanshiTree, t })],
  ];
  for (const [book, scanId, builder, base, explainFn] of SN) {
    const scan = snapshotOf(book, scanId);
    const rows = scan && scan.expected.result ? scan.expected.result.intervals : [];
    const truncated = scan && scan.expected.result ? !!scan.expected.result.truncated : false;
    const ui = treeOf[book].ui;
    // 判读缓存（oracle 现算后冻进 args；测试侧直接回放该缓存，判读本身另由 explainAt 用例覆盖）
    const times = rows.slice(0, 2).map((row) => row.pick || row.start);
    const explainList = times.map((t) => { try { return JSON_NORM(explainFn(t)); } catch (e) { return null; } });
    const mkArgs = (mode) => [{
      mode, book, base: JSON_NORM(base), uiTree: JSON_NORM(ui), rows: JSON_NORM(rows), truncated,
      times, explainList, maxRows: mode === "with-explain" ? 2 : 60, explainRows: mode === "with-explain" ? 3 : 0,
      resultsNull: mode === "empty",
    }];
    const invoke = (spec) => builder({
      ...spec.base,
      tree: spec.uiTree,
      results: spec.resultsNull ? null : spec.rows,
      truncated: spec.truncated,
      maxRows: spec.maxRows,
      explainRows: spec.explainRows,
      ...(spec.mode === "with-explain" ? { explainAt: (row, i) => (i < spec.explainList.length ? JSON.parse(JSON.stringify(spec.explainList[i])) : null) } : {}),
    });
    for (const mode of ["no-explain", "with-explain", "empty"]) {
      const args = mkArgs(mode);
      push("snapshot", `${book}:${mode}`, args, () => invoke(JSON.parse(JSON.stringify(args[0]))));
    }
  }
  // 七政 / 印度（引擎侧仅条件类型 + 快照；扫描走后端 runSegmentedRemoteScan——编排已单独冻结）
  for (const [bookKey, builder] of [["qizheng", M.QZS.buildQizhengZeriSnapshotExtra], ["india", M.INS.buildIndiaZeriSnapshotExtra]]) {
    const ui = treeOf[bookKey].ui;
    const rows = [
      { start: "2026-10-17 09:00", end: "2026-10-17 11:00", pick: "2026-10-17 09:00", durationMin: 120 },
      { start: "2026-10-18 13:00", end: "2026-10-18 13:30", pick: "2026-10-18 13:00", durationMin: 30 },
      { start: "2026-10-19 07:00", end: "2026-10-19 07:10", pick: "2026-10-19 07:00", durationMin: 10 },
      { start: "2026-10-20 07:00", end: "2026-10-20 07:10", pick: "2026-10-20 07:00", durationMin: 10 },
    ];
    const args = [{ mode: "rows", book: bookKey, base: { cfg: { startDate: "2026-10-17", startTime: "00:00", endDate: "2026-10-20", endTime: "23:59" }, geo: { zone: "+08:00", pos: "福州" } }, uiTree: JSON_NORM(ui), rows, truncated: true, maxRows: 3, explainRows: 0, times: [], explainList: [] }];
    push("snapshot", `${bookKey}:rows`, args, () => builder({ ...args[0].base, tree: args[0].uiTree, results: rows, truncated: true, maxRows: 3, explainRows: 0 }));
  }

  // ── 天星快照（backend 桩 + astroAiSnapshot fail-closed 同桩） ──
  const realChartPath = path.join(SRC, "divination", "engine", "__tests__", "fixtures", "realChartResult.json");
  const realChart = JSON.parse(fs.readFileSync(realChartPath, "utf8"));
  push("tianxing-snapshot", "formatGpsDms", [], () => [
    M.TXS.formatGpsDms(119.3167, 26.0833),
    M.TXS.formatGpsDms(-0.5, 0),
    M.TXS.formatGpsDms(0, -30.5),
    M.TXS.formatGpsDms(undefined, undefined),
  ]);
  const makeTxFields = (spec) => ({
    date: { value: { format: (f) => (f === "YYYY-MM-DD" ? spec.date : `${spec.date} ${spec.time}`) } },
    time: { value: { format: (f) => (f === "HH:mm:ss" ? spec.time : `${spec.date} ${spec.time}`) } },
    pos: { value: spec.pos }, lon: { value: spec.lon }, lat: { value: spec.lat },
    zone: { value: spec.zone }, zodiacal: { value: spec.zodiacal }, siderealAyanamsa: { value: spec.siderealAyanamsa },
  });
  const TX_FIELDS_SPEC = { date: "2026-10-17", time: "09:20:00", pos: "福州", lon: "119E19", lat: "26N05", zone: "+08:00", zodiacal: 0, siderealAyanamsa: "" };
  const txSnapshot = (id, spec) => {
    const args = [{ spec: JSON_NORM(spec), fieldsSpec: TX_FIELDS_SPEC, uiTree: JSON_NORM(treeOf.tianxing.ui), chartRef: spec.chartRef || null }];
    push("tianxing-snapshot", id, args, () => M.TXS.buildTianxingSnapshot(
      spec.chartRef === "realChart" ? realChart : null,
      spec.fields === false ? null : makeTxFields(TX_FIELDS_SPEC),
      null,
      {
        cfg: spec.cfg, tree: spec.tree === false ? null : treeOf.tianxing.ui, results: spec.results,
        truncated: !!spec.truncated, maxRows: spec.maxRows, explainRows: spec.explainRows || 0,
        ...(spec.explainList ? { explainAt: (row, i) => (spec.explainList[i] ? JSON.parse(JSON.stringify(spec.explainList[i])) : null) } : {}),
      },
    ));
  };
  txSnapshot("no-chart", {
    cfg: { startDate: "2026-10-17", startTime: "00:00", endDate: "2026-11-16", endTime: "23:59", pos: "福州", gpsLon: 119.3, gpsLat: 26.08, hsys: 0, zodiacal: 0 },
    results: [], truncated: false, maxRows: 60,
  });
  txSnapshot("no-chart-rows-tail", {
    cfg: { startDate: "2026-10-17", startTime: "00:00", endDate: "2026-11-16", endTime: "23:59", pos: "福州" },
    results: [
      { start: "2026-10-17 01:00", end: "2026-10-17 03:30", durationMin: 150, pick: "2026-10-17 01:01" },
      { start: "2026-10-18 12:00", end: "2026-10-18 12:40", durationMin: 40, pick: "2026-10-18 12:01" },
      { start: "2026-10-19 07:00", end: "2026-10-19 07:20", durationMin: 20, pick: "2026-10-19 07:01" },
    ],
    truncated: true, maxRows: 2,
  });
  txSnapshot("configured-rows-explain", {
    cfg: { startDate: "2026-10-17", startTime: "00:00", endDate: "2026-11-16", endTime: "23:59", pos: "福州" },
    results: [
      { start: "2026-10-20 07:00", end: "2026-10-20 07:10", durationMin: 10, pick: "2026-10-20 07:01" },
      { start: "2026-10-21 08:00", end: "2026-10-21 09:00", durationMin: 60, pick: "2026-10-21 08:01" },
    ],
    truncated: false, maxRows: 60, explainRows: 2,
    explainList: [
      { t: "2026-10-20 07:01", tree: { kind: "group", op: "all", pass: true, children: [{ kind: "leaf", type: "aspect", pass: true, actual: "月刑日(测试判读缓存)" }] } },
      { t: "2026-10-21 08:01", tree: { kind: "group", op: "all", pass: false, children: [{ kind: "leaf", type: "aspect", pass: false, actual: "" }] } },
    ],
  });
  txSnapshot("empty", { cfg: null, fields: false, tree: false, results: null });
  txSnapshot("real-chart-astro-stubbed", {
    chartRef: "realChart",
    cfg: { startDate: "2026-10-17", startTime: "00:00", endDate: "2026-11-16", endTime: "23:59", pos: "福州", gpsLon: 119.3, gpsLat: 26.08, hsys: 2, zodiacal: 0 },
    results: [], truncated: false, maxRows: 60,
  });

  // ── schemeStore（storage 双；import/rename/delete/list 全链） ──
  {
    const { restore } = installStorageDouble();
    try {
      push("scheme-store", "import:bad-json", [], () => M.SS.importSchemes("not json"));
      push("scheme-store", "import:format-mismatch", [], () => M.SS.importSchemes(JSON.stringify({ format: "nope", schemes: [] })));
      push("scheme-store", "import:ok+list+rename+delete", [], () => {
        const imported = M.SS.importSchemes(JSON.stringify({
          format: "horosa-zeri-schemes",
          schemes: [
            { id: "s_fixed_1", name: "方案甲", savedAt: "2026-10-01T00:00:00.000Z", config: { hsys: 0 }, tree: { kind: "group", children: [] } },
            { id: "s_fixed_2", name: "方案乙", savedAt: "2026-10-02T00:00:00.000Z", config: { hsys: 2 }, tree: { kind: "group", children: [] } },
          ],
        }));
        const listed = M.SS.listSchemes().map((s) => ({ id: s.id, name: s.name, savedAt: s.savedAt }));
        const renamed = M.SS.renameScheme("s_fixed_1", "方案甲改");
        const renamedBlank = M.SS.renameScheme("s_fixed_1", "  ");
        const renamedMissing = M.SS.renameScheme("nope", "X");
        const afterRename = M.SS.listSchemes().map((s) => ({ id: s.id, name: s.name }));
        M.SS.deleteScheme("s_fixed_2");
        const afterDelete = M.SS.listSchemes().map((s) => s.id);
        const exported = JSON.parse(M.SS.exportSchemes());
        delete exported.exportedAt;
        const qimenStore = M.SS.qimenZeriSchemeStore.importSchemes(JSON.stringify({ format: "horosa-zeri-schemes", schemes: [{ id: "x", name: "x", tree: {} }] }));
        return { imported, listed, renamed, renamedBlank, renamedMissing, afterRename, afterDelete, exported, qimenMismatch: qimenStore };
      });
    } finally {
      restore();
    }
  }

  // ── 计数 ──
  const counts = (payload) => {
    const summary = {};
    for (const item of payload.cases || []) summary[item.group] = (summary[item.group] || 0) + 1;
    summary.scans = (payload.scans || []).length;
    summary.orchestrator = (payload.orchestrator || []).length;
    summary.total = (payload.cases || []).length + (payload.scans || []).length + (payload.orchestrator || []).length;
    return summary;
  };

  return {
    cases,
    scans,
    orchestrator,
    typeKeys,
    inputs: { realChart },
    stubSource: { scan: SCAN_STUB_SRC, seg: SEG_STUB_SRC },
    counts,
  };
}

module.exports = { buildGolden };
