// 六壬右栏八面板 · vendored 文档模块 + 逐字提取段 + 原版金标生成器。
//
// 产出：
//   1. web/src/platform/liureng/<Doc>.js  — 原版 liureng/*.js / dunjia/QimenXiangDoc.js 的逐字节复制
//      （仅 import 路径归一化为 .js 后缀；LRSanChuanRelationMini 含 JSX → 扩展名改为 .jsx，属模块格式改动）。
//      每个文件头注明来源与原文件 sha256。
//   2. web/src/platform/liureng/liurenReference.js — 从 lrzhan/LiuRengMain.js 按行号**逐字提取**的
//      大格/小局/概览参考数据与匹配器 + 上下文构建器 + 布局/四课/三传构建器（生成产物）。
//   3. web/tests/fixtures/liureng-panels-oracle.json — 用**原版函数体**独立执行（esbuild 打包原始文件 +
//      逐字提取段，未修改原版任何文件）产出的样例盘金标。
//
// 运行：node scripts/generate-liureng-panels-oracle.cjs
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const workspace = path.join(
  process.env.USERPROFILE, "Desktop", "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astrostudyui", "src",
);
const liurengDir = path.join(workspace, "components", "liureng");
const dunjiaDir = path.join(workspace, "components", "dunjia");
const lrzhanDir = path.join(workspace, "components", "lrzhan");
const outDir = path.join(__dirname, "..", "web", "src", "platform", "liureng");
const fixturePath = path.join(__dirname, "..", "web", "tests", "fixtures", "liureng-panels-oracle.json");

const sha = (value) => crypto.createHash("sha256").update(value).digest("hex");
const readNorm = (file) => fs.readFileSync(file, "utf8").split(String.fromCharCode(13)).join("");

// ───────────────────────── 1. vendored 文档模块 ─────────────────────────
// import 归一化：仅把相对 import 去掉扩展名改为 './X.js'（tsc `declare module "*.js"` 与 vite 均需显式后缀）。
// [文件, 原目录, 目标名, import 替换表]
const VENDORED = [
  ["LRZhangSheng.js", liurengDir, "LRZhangSheng.js", []],
  ["LRShenShaDoc.js", liurengDir, "LRShenShaDoc.js", []],
  ["LRZhanDuanDoc.js", liurengDir, "LRZhanDuanDoc.js", []],
  ["LRJianChuanDoc.js", liurengDir, "LRJianChuanDoc.js", []],
  ["LRBiFa.js", liurengDir, "LRBiFa.js", []],
  ["LRYingQiDoc.js", liurengDir, "LRYingQiDoc.js", []],
  ["LRKongDunNianDoc.js", liurengDir, "LRKongDunNianDoc.js", [
    ["import * as LRConst from './LRConst';", "import * as LRConst from './LRConst.js';"],
  ]],
  ["LRPanStyle.js", liurengDir, "LRPanStyle.js", [
    ["import * as LRConst from './LRConst';", "import * as LRConst from './LRConst.js';"],
  ]],
  ["LRBiFaDoc.js", liurengDir, "LRBiFaDoc.js", [
    ["import * as LRConst from './LRConst';", "import * as LRConst from './LRConst.js';"],
    ["import { ZhangSheng } from './LRZhangSheng';", "import { ZhangSheng } from './LRZhangSheng.js';"],
  ]],
  ["LRXiangDoc.js", liurengDir, "LRXiangDoc.js", [
    ["import * as LRConst from './LRConst';", "import * as LRConst from './LRConst.js';"],
    ["import { ZhangSheng, ZSList } from './LRZhangSheng';", "import { ZhangSheng, ZSList } from './LRZhangSheng.js';"],
    ["import { getShenPublic } from './LRShenJiangDoc';", "import { getShenPublic } from './LRShenJiangDoc.js';"],
    ["import { buildQimenXiangTipObj } from '../dunjia/QimenXiangDoc';", "import { buildQimenXiangTipObj } from './QimenXiangDoc.js';"],
  ]],
  ["QimenXiangDoc.js", dunjiaDir, "QimenXiangDoc.js", []],
  // 含 JSX 的组件文件：内容逐字节不变，仅扩展名 .js → .jsx（模块格式改动）+ import 归一化。
  ["LRSanChuanRelationMini.js", liurengDir, "LRSanChuanRelationMini.jsx", [
    ["import * as LRConst from './LRConst';", "import * as LRConst from './LRConst.js';"],
  ]],
];

const BODY_MARKER = "// @vendored-body-below";

function writeVendored() {
  const meta = {};
  for (const [srcName, srcDir, destName, replacements] of VENDORED) {
    const sourceRel = path.relative(workspace, path.join(srcDir, srcName)).replace(/\\/g, "/");
    // 逐字节复制：行尾（原版 CRLF）保持原样，仅替换单行 import 片段。
    const original = fs.readFileSync(path.join(srcDir, srcName), "utf8");
    let body = original;
    for (const [from, to] of replacements) {
      if (!body.includes(from)) {
        throw new Error(`${srcName}: 归一化目标 import 未找到: ${from}`);
      }
      body = body.split(from).join(to);
    }
    const header = [
      "// ─── vendored · 原版逐字节复制（仅 import 路径/模块格式归一化） ───",
      `// 来源: astrostudyui/src/${sourceRel}`,
      `// 原文件 sha256: ${sha(original)}`,
      `// 本文件正文 sha256: ${sha(body)}`,
      `// import 归一化: ${replacements.length ? replacements.map(([f, t]) => `${f.match(/from '([^']+)'/)[1]} → ${t.match(/from '([^']+)'/)[1]}`).join("; ") : "无"}`,
      `// 模块格式: ${destName !== srcName ? `原 .js 含 JSX → 改名 ${destName}（内容不变）` : "原样 ESM"}`,
      BODY_MARKER,
    ].join("\n") + "\n";
    fs.writeFileSync(path.join(outDir, destName), header + body, "utf8");
    meta[destName] = {
      source: `astrostudyui/src/${sourceRel}`,
      original: sha(original),
      body: sha(body),
      imports: replacements.length ? replacements.map(([f]) => f).join("; ") : "无",
    };
  }
  return meta;
}

// ───────────────────────── 2. liurenReference.js（逐字提取） ─────────────────────────
const mainFile = path.join(lrzhanDir, "LiuRengMain.js");
const mainSource = readNorm(mainFile);
const mainLines = mainSource.split("\n");
const mainHash = sha(mainSource);

function findLineIndex(predicate, from = 0) {
  for (let i = from; i < mainLines.length; i++) {
    if (predicate(mainLines[i], i)) return i;
  }
  return -1;
}
function functionEnd(startIdx) {
  for (let i = startIdx + 1; i < mainLines.length; i++) {
    if (mainLines[i] === "}") return i;
  }
  throw new Error(`函数结束行未找到（起始行 ${startIdx + 1}）`);
}
function sliceByName(name, matcher) {
  const start = findLineIndex((line) => matcher(line));
  if (start < 0) throw new Error(`提取起点未找到: ${name}`);
  const end = functionEnd(start);
  return { name, sourceStart: start + 1, sourceEnd: end + 1, text: mainLines.slice(start, end + 1).join("\n") };
}

// 大格/小局/概览参考数据与匹配器 + 快照行工具 + getChartYue：一整段连续区间（段内无 import/JSX，校验见下）。
const rangeStart = findLineIndex((line) => line === "export const DA_GE_META = {");
const yueStart = findLineIndex((line) => line === "function getChartYue(chartObj){", rangeStart);
const rangeEnd = functionEnd(yueStart); // getChartYue 的收尾 }
const referenceCore = {
  name: "reference-core",
  sourceStart: rangeStart + 1,
  sourceEnd: rangeEnd + 1,
  text: mainLines.slice(rangeStart, rangeEnd + 1).join("\n"),
};
for (const probe of ["export const DA_GE_META", "export const XIAO_JU_META", "function buildReferenceDocumentText", "function buildOverviewReferenceText", "function matchLiuRengOverviewReferences", "export function matchDaGeReferences", "export function matchXiaoJuReferences", "export function buildLiuRengReferenceContext", "function getChartYue"]) {
  if (!referenceCore.text.includes(probe)) throw new Error(`reference-core 缺 ${probe}（行号漂移？）`);
}
for (const toxic of ["\nimport ", "<Tag", "<Card", "<div", "React."]) {
  if (referenceCore.text.includes(toxic)) throw new Error(`reference-core 含非纯函数内容 ${toxic}（行号漂移？）`);
}

function sliceConstIife(name, header) {
  const start = findLineIndex((line) => line === header);
  if (start < 0) throw new Error(`提取起点未找到: ${name}`);
  const end = findLineIndex((line) => line === "})();", start);
  if (end < 0) throw new Error(`IIFE 结束未找到: ${name}`);
  return { name, sourceStart: start + 1, sourceEnd: end + 1, text: mainLines.slice(start, end + 1).join("\n") };
}

const slices = [
  referenceCore,
  sliceByName("clean-key", (line) => line === "function cleanKey(key){"),
  sliceByName("extract-ganzi", (line) => line === "function extractGanZi(text){"),
  sliceConstIife("jiazi-list", "const JiaZiList = (()=>{"),
  sliceByName("layout-builder", (line) => line === "export function buildLiuRengLayout(chartObj, guirengType, castOverride){"),
  sliceByName("ke-builder", (line) => line === "export function buildKeData(layout, chartObj){"),
  sliceByName("sanchuan-builder", (line) => line === "export function buildSanChuanData(layout, keRaw, chartObj, castOverride){"),
];

const bridge = `
// ─── 导出桥（生成器添加；仅为把提取段内未导出的私有函数/常量 re-export，正文零改动） ───
export { buildLiuRengReferenceBundle, buildReferenceDocumentText, buildOverviewReferenceText, buildQiZhengItems, XIAO_JU_REFERENCE_TAB_KEYS };
`;

function buildReferenceFile() {
  const lines = [
    "/**",
    " * 六壬右栏八面板 · 原版函数体/常量逐字提取（生成产物，请勿手改）。",
    " *",
    ` * 来源: astrostudyui/src/components/lrzhan/LiuRengMain.js（sha256 ${mainHash}），`,
    " * 由 scripts/generate-liureng-panels-oracle.cjs 按行号精确提取：",
    ...slices.map((s) => ` *   - ${s.name}: 行 ${s.sourceStart}-${s.sourceEnd}（${s.sourceEnd - s.sourceStart + 1} 行）`),
    " * 仅新增文件头与 import 行；提取段正文逐字未改。",
    " */",
    "import * as AstroConst from './shims/astroConst.js';",
    "import * as LRConst from './LRConst.js';",
    "import { normalizeLiuRengJiangName } from './LRShenJiangDoc.js';",
    "import { resolveLiuRengTwelvePanStyle } from './LRPanStyle.js';",
    "import ChuangChart from './ChuangChart.js';",
    "",
  ];
  const placed = [];
  for (const s of slices) {
    const start = lines.length + 1; // 1-based
    lines.push(...s.text.split("\n"));
    placed.push({ name: s.name, sourceStart: s.sourceStart, sourceEnd: s.sourceEnd, start, end: lines.length, sha: sha(s.text) });
    lines.push("");
  }
  lines.push(...bridge.trim().split("\n"), "");
  const text = lines.join("\n");
  fs.writeFileSync(path.join(outDir, "liurenReference.js"), text, "utf8");
  const fileLines = text.split("\n");
  const recorded = [];
  for (const p of placed) {
    const chunk = fileLines.slice(p.start - 1, p.end).join("\n");
    if (sha(chunk) !== p.sha) throw new Error(`段 ${p.name} 写入后行号错位（start ${p.start} end ${p.end}）`);
    recorded.push({ name: p.name, sourceStart: p.sourceStart, sourceEnd: p.sourceEnd, start: p.start, end: p.end, sha: p.sha });
  }
  return {
    source: "astrostudyui/src/components/lrzhan/LiuRengMain.js",
    original: mainHash,
    body: sha(text),
    slices: recorded,
  };
}

// ───────────────────────── 3. 金标执行 ─────────────────────────
const astroConstDefaults = { SUN: "Sun", MOON: "Moon", MERCURY: "Mercury", VENUS: "Venus", MARS: "Mars", JUPITER: "Jupiter", SATURN: "Saturn" };

function readOriginalPlanetIds() {
  const astroConst = readNorm(path.join(workspace, "constants", "AstroConst.js"));
  const out = {};
  for (const key of Object.keys(astroConstDefaults)) {
    const m = astroConst.match(new RegExp(`export const ${key} = '([^']+)'`));
    if (!m) throw new Error(`原版 AstroConst 缺 ${key}`);
    out[key] = m[1];
  }
  return out;
}

const plugin = {
  name: "liureng-doc-shims",
  setup(build) {
    build.onResolve({ filter: /constants\/AstroConst$/ }, () => ({ path: "astro", namespace: "liu" }));
    build.onResolve({ filter: /utils\/helper$/ }, () => ({ path: "helper", namespace: "liu" }));
    build.onResolve({ filter: /graph\/GraphHelper$/ }, () => ({ path: "graph", namespace: "liu" }));
    build.onLoad({ filter: /.*/, namespace: "liu" }, (args) => ({
      contents: args.path === "astro"
        ? `export const AstroColor={Stroke:'#cbd5e1'};
export const LIST_SIGNS=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
${Object.entries(astroConstDefaults).map(([k, v]) => `export const ${k}='${v}';`).join("\n")}
const _SIGNS=LIST_SIGNS;AstroColor.SignFill=Object.fromEntries(_SIGNS.map((s)=>[s,'#94a3b8']));for(const s of _SIGNS)AstroColor[s]='#94a3b8';`
        : args.path === "helper"
          ? "export function randomStr(){return 'x';}\nexport function creatTooltip(){return null;}"
          : "export function drawPath(){}\nexport function drawTextH(){}\nexport function drawTextV(){}",
      loader: "js",
    }));
    build.onLoad({ filter: /LRSanChuanRelationMini\.js$/ }, async (args) => ({
      contents: readNorm(args.path),
      loader: "jsx",
    }));
  },
};

function canonical(value) {
  const seen = new WeakSet();
  const walk = (v) => {
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out = {};
    for (const key of Object.keys(v).sort()) out[key] = walk(v[key]);
    return out;
  };
  return JSON.stringify(walk(value));
}
const canonicalSha = (v) => sha(canonical(v));
const bodySha = (text) => sha(text || "");

/** 输入 glue（与 web/src/platform/liureng/panels.ts 的 buildEngine* 同源同口径，两处独立书写、由金标互证）。 */
function buildHarnessGlue() {
  const abs = (p) => JSON.stringify(p.replace(/\\/g, "/"));
  return `
import * as LRConst from ${abs(path.join(liurengDir, "LRConst.js"))};
import { ZhangSheng, ZSList, liurengWangXiang, judgeKongWang } from ${abs(path.join(liurengDir, "LRZhangSheng.js"))};
import { matchBiFa, BIFA_LIST, BIFA_MATCHERS } from ${abs(path.join(liurengDir, "LRBiFaDoc.js"))};
import { computeFrontendShenSha, computeYearShenSha, computeMonthShenSha } from ${abs(path.join(liurengDir, "LRShenShaDoc.js"))};
import { buildXiangContext } from ${abs(path.join(liurengDir, "LRXiangDoc.js"))};
import { ZHANDUAN_CATEGORIES, ZHANDUAN_DOC, RELATED_BIFA } from ${abs(path.join(liurengDir, "LRZhanDuanDoc.js"))};
import { detectJianChuan } from ${abs(path.join(liurengDir, "LRJianChuanDoc.js"))};
import { analyzeKongLocations, analyzeDunGan, analyzeNianMing } from ${abs(path.join(liurengDir, "LRKongDunNianDoc.js"))};
import { detectGuiSpecials } from ${abs(path.join(liurengDir, "LRBiFa.js"))};
import { computeYingQi } from ${abs(path.join(liurengDir, "LRYingQiDoc.js"))};
import { buildSanChuanRelationFacts, sanChuanRelationSnapshotLines } from ${abs(path.join(liurengDir, "LRSanChuanRelationMini.js"))};
import { resolveLiuRengTwelvePanStyle } from ${abs(path.join(liurengDir, "LRPanStyle.js"))};
import { normalizeLiuRengJiangName } from ${abs(path.join(liurengDir, "LRShenJiangDoc.js"))};
import ChuangChart from ${abs(path.join(liurengDir, "ChuangChart.js"))};
import { createHash } from "node:crypto";
const AstroConst = ${JSON.stringify(astroConstDefaults)};
export { ZHANDUAN_DOC, RELATED_BIFA, BIFA_LIST };
const sha = (t) => createHash("sha256").update(t || "").digest("hex");
const canonicalize = (value) => {
	const seen = new WeakSet();
	const walk = (v) => {
		if (v === null || typeof v !== "object") { return v; }
		if (seen.has(v)) { return "[circular]"; }
		seen.add(v);
		if (Array.isArray(v)) { return v.map(walk); }
		const out = {};
		for (const key of Object.keys(v).sort()) { out[key] = walk(v[key]); }
		return out;
	};
	return JSON.stringify(walk(value));
};
const canonicalSha = (v) => sha(canonicalize(v));

${slices.map((s) => s.text).join("\n\n")}

${bridge.trimStart()}

export function buildEngineChartObject(input){
	return {
		objects: [{ id: AstroConst.SUN, sign: input.sign, lon: 15 }],
		isDiurnal: !!input.isDiurnal,
		nongli: {
			dayGanZi: input.dayGanZi,
			time: input.timeGanZi,
			monthGanZi: input.monthGanZi,
			yearGanZi: input.yearGanZi,
		},
	};
}

// 旬（旬首/旬尾/旬空/遁丁）：由原版 LRConst.getXun（旬十支）推导，日柱所在旬。
export function buildEngineLiurengObject(input){
	const dayGan = input.dayGanZi.substring(0, 1);
	const dayZhi = input.dayGanZi.substring(1, 2);
	const xunBranches = LRConst.getXun(dayGan, dayZhi);
	const xunKong = LRConst.ZiList.filter((z) => xunBranches.indexOf(z) < 0);
	const monthBranch = input.monthGanZi.substring(1, 2);
	const season = {};
	LRConst.ZiList.forEach((z) => { season[z] = liurengWangXiang(LRConst.GanZiWuXing[z] || "", monthBranch, "siji"); });
	return {
		xun: {
			旬首: "甲" + xunBranches[0],
			旬尾: "癸" + xunBranches[9],
			旬空: xunKong.join(""),
			遁丁: "丁" + xunBranches[3],
			旬丁: "丁" + xunBranches[3],
		},
		// 原版 liureng.gods 由后端神煞表提供；移动端仅可得「日支驿马」（原版 ZiYiMa 表），其余不编造。
		gods: { 驿马: LRConst.ZiYiMa[dayZhi] || "" },
		season,
		fourColumns: {
			year: { ganzi: input.yearGanZi },
			month: { ganzi: input.monthGanZi },
			day: { ganzi: input.dayGanZi },
			time: { ganzi: input.timeGanZi },
		},
		// 后端神煞表（干煞/月煞/支煞/年煞）未随包 → 空表：依赖它们的命门（毕法 19/20/92 等）如实不命中。
		godsGan: {},
		godsMonth: {},
		godsZi: {},
		godsYear: { taisui1: {} },
	};
}

/** 信息投影：与 web/src/platform/liureng/panels.ts 的 projectLiurenInfo 同源同口径。 */
export function projectLiurenInfo(context, fourColumns){
	return {
		fourColumns: fourColumns || {},
		dayGanZi: context.dayGanZi,
		dayGan: context.dayGan,
		dayZhi: context.dayZhi,
		yearBranch: context.yearBranch,
		monthBranch: context.monthBranch,
		timeBranch: context.timeBranch,
		yueGeneralBranch: context.yueGeneralBranch,
		guizi: context.guizi,
		dayGuiBranch: context.dayGuiBranch,
		nightGuiBranch: context.nightGuiBranch,
		dayNight: context.dayNight,
		xunHeadGanZi: context.xunHeadGanZi,
		xunHeadBranch: context.xunHeadBranch,
		xunTailBranch: context.xunTailBranch,
		xunKongBranches: context.xunKongBranches,
		yiMaBranches: context.yiMaBranches,
		dingHorseBranches: context.dingHorseBranches,
		horseBranches: context.horseBranches,
		ke1Up: context.ke1Up,
		ke3Up: context.ke3Up,
		runYearBranch: context.runYearBranch,
		courseName: context.courseName,
		sanChuanText: context.sanChuanText,
		sanChuanGodText: context.sanChuanGodText,
		season: context.season,
		seasonMap: context.seasonMap,
		guChenBranch: context.guChenBranch,
		guaSuBranch: context.guaSuBranch,
		panStyleName: context.panStyle ? context.panStyle.name : "",
		jieqi: context.jieqi,
		zhangshengElem: context.dayGanWuXing || "",
	};
}

const ZHAN_CATEGORIES = ZHANDUAN_CATEGORIES.map((c) => c.key);

export function runCase(input, options){
	const opts = options || {};
	const chartObj = buildEngineChartObject(input);
	const liureng = buildEngineLiurengObject(input);
	const bundle = buildLiuRengReferenceBundle(liureng, chartObj, input.guirengType, null, null, null);
	const context = bundle.context;
	const layout = context.layout;
	const keData = context.keData;
	const sanChuan = context.sanChuan;
	if (!context.dayGan) { return { ok: false }; }
	const elem = context.dayGanWuXing;
	const bifa = matchBiFa(context).map((h) => ({ no: h.no, name: h.name, evidence: h.evidence }));
	const guiSpecials = detectGuiSpecials(context).map((g) => g.type);
	const shensha = computeFrontendShenSha(context.dayGan, context.dayZhi, context.courseBranches).map((s) => ({ name: s.name, branch: s.branch, luck: s.luck, inCourse: !!s.inCourse }));
	const yearShenSha = computeYearShenSha(context.yearBranch, "sanyuan", context.courseBranches).map((s) => ({ name: s.name, branch: s.branch, luck: s.luck, inCourse: !!s.inCourse }));
	const monthShenSha = computeMonthShenSha(context.monthBranch, context.courseBranches).map((s) => ({ name: s.name, branch: s.branch, luck: s.luck, inCourse: !!s.inCourse }));
	const jianchuan = detectJianChuan(context.sanChuanBranches);
	const kongLoc = analyzeKongLocations(context);
	const dunGan = analyzeDunGan(context);
	const nianMing = analyzeNianMing(context);
	const wangShuai = (context.sanChuanBranches || []).map((z, i) => {
		const wx = LRConst.GanZiWuXing[(z || "").trim().substring(0, 1)] || "";
		return { pos: ["初传", "中传", "末传"][i] || "", zhi: z, wx, ws: liurengWangXiang(wx, context.monthBranch, "siji") };
	}).filter((x) => x.ws);
	const kongZhenJia = (context.xunKongBranches || []).map((z) => {
		const wx = LRConst.GanZiWuXing[(z || "").trim().substring(0, 1)] || "";
		const j = judgeKongWang(wx, context.monthBranch, "siji");
		return j ? { zhi: z, wx, kind: j.kind, ws: j.ws, inSanChuan: (context.sanChuanBranches || []).indexOf(z) >= 0 } : null;
	}).filter(Boolean);
	const pick = (item) => ({ key: item.key, name: item.name, ...(item.group ? { group: item.group } : {}), evidence: item.evidence || [] });
	const xiang = (context.courseBranches || []).map((z) => {
		const cx = buildXiangContext(z, context.dayGan, elem);
		if (!cx) { return null; }
		return {
			branch: cx.branch,
			wuxing: cx.wuxing,
			direction: cx.direction,
			liuqin: cx.liuqin,
			zhangsheng: cx.zhangsheng,
			zhangshengElem: cx.zhangshengElem,
			yima: cx.yima,
			shenName: cx.shenName,
			symbolSha: sha(cx.symbol || ""),
			relations: cx.relations,
			noteTypes: cx.relationNotes.map((n) => n.type),
		};
	}).filter(Boolean);
	const sanChuanRelations = sanChuanRelationSnapshotLines({
		branches: context.sanChuanBranches,
		gans: context.sanChuanGans || [],
		dayGan: context.dayGan || "",
		dayZhi: context.dayZhi || "",
		xunKong: context.xunKongBranches || [],
	});
	const zhanduan = {};
	for (const key of ZHAN_CATEGORIES) {
		if (key === "general" || !ZHANDUAN_DOC[key]) { zhanduan[key] = null; continue; }
		const zd = ZHANDUAN_DOC[key];
		const godValues = context.branchGodMap ? Object.keys(context.branchGodMap).map((k) => context.branchGodMap[k]) : [];
		// 料文（主用神/宜忌/提示）为常量数据 → 记 meta.zhanduanDocs 一份；逐盘只记关键神将的现/缺。
		zhanduan[key] = {
			keyJiangPresent: (zd.keyJiang || []).filter((j) => godValues.indexOf(j) >= 0),
			keyJiangAbsent: (zd.keyJiang || []).filter((j) => godValues.indexOf(j) < 0),
		};
	}
	const qizheng = buildQiZhengItems(chartObj).map((q) => ({ key: q.key, name: q.name, branch: q.branch, wx: q.wx, deg: q.deg, retro: q.retro, isYue: q.isYue }));
	return {
		ok: true,
		shas: {
			layout: canonicalSha(layout),
			ke: canonicalSha(keData),
			sanChuan: canonicalSha(sanChuan),
			context: canonicalSha(context),
		},
		layoutFields: {
			yue: layout.yue,
			timezi: layout.timezi,
			guizi: layout.guizi,
			downZi: layout.downZi,
			upZi: layout.upZi,
			houseTianJiang: layout.houseTianJiang,
		},
		outputs: {
			bifa,
			guiSpecials,
			shensha,
			yearShenSha,
			monthShenSha,
			jianchuan: jianchuan || null,
			kongLoc: {
				hits: kongLoc.hits.map((h) => ({ pos: h.pos, branch: h.branch })),
				xianKong: kongLoc.xianKong.map((x) => ({ seat: x.seat, god: x.god })),
				allSanChuanKong: kongLoc.allSanChuanKong,
			},
			dunGan: dunGan.map((d) => ({ pos: d.pos, branch: d.branch, gan: d.gan, flags: d.flags })),
			nianMing: nianMing.map((n) => n.label),
			wangShuai: wangShuai.map((w) => ({ pos: w.pos, zhi: w.zhi, ws: w.ws })),
			kongZhenJia: kongZhenJia.map((k) => ({ zhi: k.zhi, kind: k.kind })),
			dage: bundle.dage.map(pick),
			xiaoju: bundle.xiaoju.map(pick),
			overview: bundle.overview.map(pick),
			dageTextSha: bundle.dage.map((r) => sha(buildReferenceDocumentText(r, "dage"))),
			xiaojuTextSha: bundle.xiaoju.map((r) => sha(buildReferenceDocumentText(r, "xiaoju"))),
			overviewTextSha: bundle.overview.map((r) => sha(buildOverviewReferenceText(r))),
			xiang,
			sanChuanRelations,
			zhanduan,
			qizheng,
			infoProjection: projectLiurenInfo(context, {
				year: input.yearGanZi,
				month: input.monthGanZi,
				day: input.dayGanZi,
				time: input.timeGanZi,
			}),
			yingQi: computeYingQi(context).map((m) => ({ method: m.method, dirs: m.dirs })),
		},
	};
}
`;
}

const GAN = Array.from("甲乙丙丁戊己庚辛壬癸");
const ZHI = Array.from("子丑寅卯辰巳午未申酉戌亥");
const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

function buildCases() {
  // 与既有 3600 组核心金标同口径：g 为 60 甲子序；sign = SIGNS[(g + 时支序) % 12]；isDiurnal = (g + 时支序) % 2 === 0。
  const cases = [];
  const push = (g, hourIdx, guirengType) => {
    const dayGanZi = GAN[g % 10] + ZHI[g % 12];
    const hourZhi = ZHI[hourIdx];
    const sign = SIGNS[(g + hourIdx) % 12];
    const isDiurnal = (g + hourIdx) % 2 === 0;
    cases.push({
      input: { dayGanZi, hourZhi, guirengType, sign, isDiurnal, timeGanZi: "甲" + hourZhi, monthGanZi: "丙寅", yearGanZi: "丙寅" },
    });
  };
  for (let g = 0; g < 60; g++) {
    for (const hourIdx of [0, 6]) push(g, hourIdx, 2);
  }
  for (const g of [0, 13, 26, 39, 52]) {
    for (const hourIdx of [3, 9]) {
      for (const guirengType of [0, 1, 3, 4]) push(g, hourIdx, guirengType);
    }
  }
  return cases;
}

async function main() {
  if (!fs.existsSync(mainFile)) {
    throw new Error(`原版 LiuRengMain.js 未找到: ${mainFile}`);
  }
  const vendoredMeta = writeVendored();
  const referenceMeta = buildReferenceFile();

  const harness = buildHarnessGlue();
  const bundle = await esbuild.build({
    stdin: { contents: harness, resolveDir: lrzhanDir, sourcefile: "original-liureng-panels.js", loader: "jsx" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")], plugins: [plugin],
  });
  const outPath = path.join(lrzhanDir, "__liureng_panels_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  const { runCase, XIAO_JU_REFERENCE_TAB_KEYS, ZHANDUAN_DOC, RELATED_BIFA, BIFA_LIST } = mod.exports;

  const zhanduanDocs = {};
  for (const [key, zd] of Object.entries(ZHANDUAN_DOC)) {
    zhanduanDocs[key] = {
      name: zd.name,
      mainYong: (zd.mainYong || []).map((y) => `${y.role}：${y.mean}`),
      favor: zd.favor || [],
      avoid: zd.avoid || [],
      sanChuanTip: zd.sanChuanTip || "",
      relBifaNos: (RELATED_BIFA[key] || []).map((no) => (BIFA_LIST.find((b) => b.no === no) || {}).no).filter((no) => no !== undefined),
    };
  }

  const rawCases = buildCases();
  const cases = [];
  const meta = { bifaHitTotal: 0, dageTotal: 0, xiaojuTotal: 0, overviewTotal: 0, bifaNonEmpty: 0, xiaojuRefTotal: 0 };
  for (const c of rawCases) {
    const result = runCase(c.input, {});
    if (!result || !result.ok) throw new Error(`样例盘执行失败: ${c.input.dayGanZi} ${c.input.hourZhi} gui${c.input.guirengType}`);
    cases.push({
      input: c.input,
      shas: result.shas,
      layoutFields: result.layoutFields,
      outputs: result.outputs,
    });
    meta.bifaHitTotal += result.outputs.bifa.length;
    meta.dageTotal += result.outputs.dage.length;
    meta.xiaojuTotal += result.outputs.xiaoju.length;
    meta.overviewTotal += result.outputs.overview.length;
    if (result.outputs.bifa.length) meta.bifaNonEmpty += 1;
    meta.xiaojuRefTotal += result.outputs.xiaoju.filter((x) => !XIAO_JU_REFERENCE_TAB_KEYS.has(x.key)).length;
  }

  const payload = {
    schema: 1,
    meta: {
      basis: "LiuRengMain.js verbatim slices (right deck: 格局/信息/毕法/参考/概览/占断/取象/七政) + original liureng/*.js doc modules, executed in an isolated node harness",
      originalFiles: {
        "lrzhan/LiuRengMain.js": mainHash,
        ...Object.fromEntries(VENDORED.map(([name, dir, dest]) => [`${path.basename(dir)}/${name}`, vendoredMeta[dest].original])),
      },
      vendoredFiles: { ...vendoredMeta, "liurenReference.js": referenceMeta },
      astroConstPlanets: readOriginalPlanetIds(),
      zhanduanDocs,
      cases: cases.length,
      caseRule: "60 甲子 × {子,午} × 贵人法2（120）+ 5 甲子序 × {卯,酉} × 贵人法0/1/3/4（40）→ 160",
      hitTotals: meta,
    },
    cases,
  };
  fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
  fs.writeFileSync(fixturePath, JSON.stringify(payload) + "\n", "utf8");
  console.log(`liureng panels oracle: ${cases.length} cases -> ${fixturePath} (${(fs.statSync(fixturePath).size / 1024).toFixed(0)} KB)`);
  console.log(`hits: bifa ${meta.bifaHitTotal} (non-empty ${meta.bifaNonEmpty} cases) / dage ${meta.dageTotal} / xiaoju ${meta.xiaojuTotal} (参考键 ${meta.xiaojuRefTotal}) / overview ${meta.overviewTotal}`);
  console.log(`vendored: ${Object.keys(vendoredMeta).length} files; liurenReference.js ${(fs.statSync(path.join(outDir, "liurenReference.js")).size / 1024).toFixed(0)} KB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
