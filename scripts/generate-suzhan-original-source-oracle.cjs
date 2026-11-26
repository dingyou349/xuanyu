// 宿占（宿盘 / 演禽二十八宿）整技法移植：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   components/suzhan/{SuZhanMain,SZChart,SZChartComm,SZConst}.js
//     → components/su28/{Su28Chart,Su28ChartCircle,Su28Helper,HouseSu*,HouseSuCenter}.js
//     → components/sz{sign,bagua,dunjia,taiyi,fangwei,fengye,nixiang}/SZ*Chart*.js（八种外盘 × 圆/方）
//     → components/graph/GraphHelper.js、components/astro/AstroHelper.js（splitDegree）
//     → constants/{AstroConst,AstroText}.js（已由 astroClassical 批次逐字随包，本脚本复用其路径）
//     → utils/helper.js（antd/umi/forge 依赖不可随包 → 移动端 shim，见 OUT_DIR/helper.js 头注）
//
// 本脚本：
//   ① 把依赖闭包按「正文逐字 + 仅声明变更（import 路径）」复制到 web/src/platform/suzhan/；
//   ② 把 SuZhanMain.js 的纯逻辑函数体、AstroHelper.splitDegree、utils/helper 的三个纯函数
//      **逐字**（大括号配平，函数体一字不改，仅前置 `export `）提取为生成产物；
//   ③ 用 esbuild 直接执行**未改动的原版模块 + 逐字提取的函数体**冻结金标
//      （≥100 组：16 真实日期 × 8 宿度制 × 盘型/外盘/边界样本）。
//
// 运行：node scripts/generate-suzhan-original-source-oracle.cjs
// 仅更新 SuZhanMain.js 提取和对应金标时传 --core-only，保留盘面类的原有版本和哈希。
// 产出：① web/src/platform/suzhan/*（vendored + 生成产物 + 移动端 shim）
//      ② web/tests/fixtures/suzhan-original-source-oracle.json（sha256 + 金标 cases）
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
const { execFileSync } = require("node:child_process");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const wsRoot = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
);
const SRC = path.join(wsRoot, "astrostudyui", "src");
const OUT_DIR = path.join(repoRoot, "web", "src", "platform", "suzhan");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "suzhan-original-source-oracle.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const HEADER_BEGIN = "/* [vendored-suzhan]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const eol = (s) => s.replace(/\r?\n/g, "\r\n");

const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const referenceRepo = path.resolve(wsRoot, "..", "..", "..");
const referenceSrc = path.relative(referenceRepo, SRC).replaceAll(path.sep, "/");
const readReference = (tag, rel) => eol(execFileSync("git", [
  "-C", referenceRepo, "show", `${tag}:${referenceSrc}/${rel}`,
], { encoding: "utf8" }));

// ─────────────────────── ① 整文件 vendored：仅改写 import 说明符 ───────────────────────
// 原版组件均在 components/<dir>/<file>.js（相对 src 深度 2），本批次展平到 platform/suzhan/，
// 故「../suzhan/SZConst」→「./SZConst.js」等一律按 basename 归置；三个外部目标另行登记。
const IMPORT_TARGETS = {
  AstroConst: "../../renderers/astroClassical/astroConst.js",
  AstroText: "../../renderers/astroClassical/astroText.js",
  helper: "./helper.js",
  AstroHelper: "./astroHelper.js",
};
const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};
function importOps(text) {
  const ops = [];
  const seen = new Map();
  const re = /from\s+'(\.[^']+)'/g;
  let m = re.exec(text);
  while (m) {
    const spec = m[1];
    const base = spec.slice(spec.lastIndexOf("/") + 1);
    const target = Object.prototype.hasOwnProperty.call(IMPORT_TARGETS, base)
      ? IMPORT_TARGETS[base]
      : "./" + base + ".js";
    const from = "'" + spec + "'";
    if (seen.has(from)) {
      seen.get(from).count += 1;
    } else {
      const op = { op: "sub", from, to: "'" + target + "'", count: 1 };
      seen.set(from, op);
      ops.push(op);
    }
    m = re.exec(text);
  }
  return ops;
}
function applyOps(originalText, ops, label) {
  let text = originalText;
  ops.forEach((op, i) => {
    const from = eol(op.from);
    const to = eol(op.to);
    const n = occurrences(text, from);
    if (n !== op.count) {
      throw new Error(`${label} op#${i} 期望 ${op.count} 处 ${JSON.stringify(from)}，实得 ${n}`);
    }
    text = text.split(from).join(to);
  });
  return text;
}
function headerFor(entry, originalSha, testFile) {
  const lines = [
    `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
    ` * 原版路径: ${entry.source}`,
    ` * 原版 sha256: ${originalSha}`,
    ` * 归一化 ${entry.ops.length} 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见`,
    ` *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.files["${entry.name}"].normalizations）`,
    ` * 正文与原版逐字一致；还原校验: ${testFile}`,
    ` */`,
  ];
  return eol(lines.join("\n"));
}

const SU28_FILES = [];
for (let i = 0; i < 28; i += 1) SU28_FILES.push(`components/su28/HouseSu${i}.js`);
const VENDORED_SOURCES = [
  "components/guolao/guolaoData.js",
  "components/suzhan/SZConst.js",
  "components/suzhan/SZChart.js",
  "components/suzhan/SZChartComm.js",
  "components/graph/GraphHelper.js",
  "components/su28/Su28Helper.js",
  "components/su28/Su28Chart.js",
  "components/su28/Su28ChartCircle.js",
  "components/su28/HouseSu.js",
  ...SU28_FILES,
  "components/su28/HouseSuCenter.js",
  "components/szsign/SZSignChart.js",
  "components/szsign/SZSignChartCircle.js",
  "components/szbagua/SZBaGuaChart.js",
  "components/szbagua/SZBaGuaChartCircle.js",
  "components/szdunjia/SZDunJiaChart.js",
  "components/szdunjia/SZDunJiaChartCircle.js",
  "components/sztaiyi/SZTaiYiChart.js",
  "components/sztaiyi/SZTaiYiChartCircle.js",
  "components/szfangwei/SZFangWeiChart.js",
  "components/szfangwei/SZFangWeiChartCircle.js",
  "components/szfengye/SZFengYeChart.js",
  "components/szfengye/SZFengYeChartCircle.js",
  "components/sznixiang/SZNiXiangChart.js",
  "components/sznixiang/SZNiXiangChartCircle.js",
];

function writeVendoredFiles() {
  const files = {};
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const source of VENDORED_SOURCES) {
    const name = source.slice(source.lastIndexOf("/") + 1);
    const originalBytes = readOriginal(source);
    const originalText = originalBytes.toString("utf8");
    const originalSha = sha256(originalBytes);
    const ops = importOps(originalText);
    const body = applyOps(originalText, ops, name);
    const vendored = headerFor({ name, source, ops }, originalSha, "web/tests/suzhan-vendored-sha256.test.ts")
      + BODY_MARK + body;
    fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(vendored, "utf8"));
    files[name] = {
      source,
      kind: "js",
      originalSha256: originalSha,
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      normalizations: ops.map((op) => ({ op: "sub", from: eol(op.from), to: eol(op.to), count: op.count })),
    };
  }
  return files;
}

// ─────────────────────── ② 逐字提取（函数体一字不改） ───────────────────────
/** 定位 `function NAME(` 起点的行首，返回 {start,end} 行区间（含结尾 `}` 行，按列 0 收）。 */
function locateFunction(text, name) {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp("^(export )?function " + name + "\\s*\\(").test(lines[i])) { start = i; break; }
  }
  if (start < 0) throw new Error("原版缺少函数 " + name);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0 && i > start) return { start: start + 1, end: i + 1 };
  }
  throw new Error("原版函数未闭合 " + name);
}
/** 函数体逐字提取：去掉可能的 `export ` 前缀后原样返回。 */
function extractFunction(text, name) {
  const { start, end } = locateFunction(text, name);
  const chunk = text.split(/\r?\n/).slice(start - 1, end).join("\r\n");
  return { text: chunk.replace(/^export /, ""), start, end };
}
/** `const NAME = {...};` 声明逐字提取。 */
function extractConst(text, name) {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp("^(export )?const " + name + "\\s*=").test(lines[i])) { start = i; break; }
  }
  if (start < 0) throw new Error("原版缺少常量 " + name);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (/[{([]/.test(ch)) depth += 1;
      else if (/[})\]]/.test(ch)) depth -= 1;
    }
    if (depth === 0 && i > start) {
      return { text: lines.slice(start, i + 1).join("\r\n"), start: start + 1, end: i + 1 };
    }
  }
  throw new Error("原版常量未闭合 " + name);
}

const CORE_FUNCTIONS = [
  "splitDegree", "isEncodedToken", "msg", "chartTypeName", "chartShapeName", "houseStartModeName",
  "resolveHouseStartMode", "computeAscSignIndex", "palaceLabel", "raSignIndex",
  "buildHouseObjectLines", "buildSu28ObjectLines", "buildHouseSuLines", "foldHouseSuLinesToTable",
  "buildSuzhanSnapshotText", "fieldValue", "buildSuZhanCaseOptions",
];
const HELPER_FUNCTIONS = ["randomStr", "detectOS", "distanceInCircleAbs"];
const PALACE_FUNCTIONS = new Set(["palaceLabel", "raSignIndex", "buildHouseSuLines"]);

function readCoreSources() {
  const source = "components/suzhan/SuZhanMain.js";
  const baseline = readReference("v3.11.3", source);
  const palace = readReference("v3.15.0", source);
  const tokenMap = extractConst(baseline, "SIMPLE_TOKEN_MAP");
  const slices = {};
  const parts = [];
  for (const name of CORE_FUNCTIONS) {
    const isPalace = PALACE_FUNCTIONS.has(name);
    const text = isPalace ? palace : baseline;
    const fn = extractFunction(text, name);
    slices[name] = {
      source, release: isPalace ? "v3.15.0" : "v3.11.3", sourceSha256: sha256(text),
      startLine: fn.start, endLine: fn.end, sha256: sha256(Buffer.from(fn.text, "utf8")),
    };
    parts.push("export " + fn.text);
  }
  return { source, tokenMap, slices, parts, originalSha256: sha256(baseline), palaceSha256: sha256(palace) };
}

function writeSuzhanCore({ source, tokenMap, slices, parts, originalSha256, palaceSha256 }) {
  const header = eol([
    "/* [generated-suzhan] 宿占纯逻辑函数体（原版 SuZhanMain.js 逐字提取）",
    ` * 原版路径: ${source}`,
    ` * v3.11.3 原版 sha256: ${originalSha256}`,
    ` * v3.15.0 宫宿表原版 sha256: ${palaceSha256}`,
    " * 本文件为生成产物（scripts/generate-suzhan-original-source-oracle.cjs），请勿手改；",
    " * 函数体一字未改，仅前置 `export `；逐字复核见 web/tests/suzhan-vendored-sha256.test.ts。",
    " */",
  ].join("\n"));
  const imports = eol([
    "import * as AstroConst from '../../renderers/astroClassical/astroConst.js';",
    "import * as AstroText from '../../renderers/astroClassical/astroText.js';",
    "import * as SZConst from './SZConst.js';",
    "import * as Su28Helper from './Su28Helper.js';",
    "import { SU28_MODE_LABEL } from './guolaoData.js';",
  ].join("\n"));
  const body = [
    tokenMap.text,
    "",
    "const signDegMin = splitDegree;",
    "",
    ...parts.flatMap((p) => [p, ""]),
  ].join("\r\n");
  const fileText = header + "\r\n" + imports + "\r\n\r\n" + body;
  fs.writeFileSync(path.join(OUT_DIR, "suzhanCore.js"), Buffer.from(fileText, "utf8"));
  return {
    name: "suzhanCore.js",
    kind: "extracted",
    source,
    originalSha256,
    palaceSha256,
    vendoredSha256: sha256(Buffer.from(fileText, "utf8")),
    constants: {
      SIMPLE_TOKEN_MAP: {
        startLine: tokenMap.start, endLine: tokenMap.end,
        sha256: sha256(Buffer.from(tokenMap.text, "utf8")),
      },
    },
    slices,
  };
}

const HELPER_SHIM_HEAD = (originalSha) => `/* [vendored-suzhan · 移动端 shim] 原版 utils/helper.js 的宿盘绘图闭包子集（mobile 降级实现，不冒充原版逐字副本）。
 * 原版路径: utils/helper.js
 * 原版 sha256: ${originalSha}
 * 逐字提取: randomStr / detectOS / distanceInCircleAbs（生成产物，逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.extracted["helper.js"].slices））。
 * 移动端不移植原版工具提示富文本子系统（antd/Msg/forge 依赖不可随包）：宿盘宿主一律传 divTooltip=null，
 * 原版 setupToolTip/genTooltip 在该入参下亦整体早退，故此四处为显式移动端 stub，不伪造任何提示内容。
 */
`;
const HELPER_STUBS = `
export function genHtml(){ return ''; }
export function setupFloatingTooltip(){}
export function positionFloatingTooltip(){}
export function creatTooltip(){ return null; }
`;

function writeHelperShim() {
  const source = "utils/helper.js";
  const originalBytes = readOriginal(source);
  const originalText = originalBytes.toString("utf8");
  const slices = {};
  const parts = [];
  for (const name of HELPER_FUNCTIONS) {
    const fn = extractFunction(originalText, name);
    slices[name] = {
      source, sourceSha256: sha256(originalBytes),
      startLine: fn.start, endLine: fn.end, sha256: sha256(Buffer.from(fn.text, "utf8")),
    };
    parts.push("export " + fn.text);
  }
  const fileText = eol(HELPER_SHIM_HEAD(sha256(originalBytes))) + eol(HELPER_STUBS)
    + "\r\n" + parts.join("\r\n\r\n") + "\r\n";
  fs.writeFileSync(path.join(OUT_DIR, "helper.js"), Buffer.from(fileText, "utf8"));
  return {
    name: "helper.js",
    kind: "extracted-shim",
    source,
    originalSha256: sha256(originalBytes),
    sha256: sha256(Buffer.from(fileText, "utf8")),
    slices,
  };
}

function writeAstroHelperShim() {
  const source = "components/astro/AstroHelper.js";
  const originalBytes = readOriginal(source);
  const originalText = originalBytes.toString("utf8");
  const fn = extractFunction(originalText, "splitDegree");
  const head = [
    "/* [vendored-suzhan · 移动端 shim] 原版 components/astro/AstroHelper.js 的 splitDegree 单函数逐字提取",
    " * （原版 AstroHelper.js 其余 1400 余行依赖 divination/data/hellenisticData 与 antd 组件，宿盘绘图闭包不引用）。",
    ` * 原版路径: ${source}`,
    ` * 原版 sha256: ${sha256(originalBytes)}`,
    " * 函数体一字未改，仅前置 `export `；逐字复核见 web/tests/suzhan-vendored-sha256.test.ts。",
    " */",
    "",
  ].join("\r\n");
  const fileText = eol(head) + eol("export " + fn.text) + "\r\n";
  fs.writeFileSync(path.join(OUT_DIR, "astroHelper.js"), Buffer.from(fileText, "utf8"));
  return {
    name: "astroHelper.js",
    kind: "extracted-shim",
    source,
    originalSha256: sha256(originalBytes),
    sha256: sha256(Buffer.from(fileText, "utf8")),
    slices: {
      splitDegree: {
        source, sourceSha256: sha256(originalBytes),
        startLine: fn.start, endLine: fn.end, sha256: sha256(Buffer.from(fn.text, "utf8")),
      },
    },
  };
}

// ─────────────────────── ③ 金标：esbuild 直执行未改动原版 ───────────────────────
async function bundleOriginal(entrySource, resolveDir, entryName) {
  const origPlugin = {
    name: "suzhan-original-resolve",
    setup(build) {
      build.onResolve({ filter: /^@orig:/ }, (args) => ({
        path: path.join(SRC, args.path.slice("@orig:".length).split("/").join(path.sep)) + ".js",
      }));
    },
  };
  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir, sourcefile: entryName, loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "warning", plugins: [origPlugin],
  });
  const outPath = path.join(resolveDir, `__${entryName}.cjs`);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s >>> 0) / 0xffffffff;
  };
}
const ZI_BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const TRAD_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "North Node", "South Node", "Asc", "MC"];
const SU28 = "角亢氐房心尾箕斗牛女虚危室壁奎娄胃昴毕觜参井鬼柳星张翼轸".split("");
const CHART_VARIANTS = [
  "std", "empty", "no-houses", "no-objects", "nan-coords", "negative-coords", "huge-coords",
  "drop-su28", "drop-bazi", "bad-branch", "single-house", "many-objects", "sparse", "unknown-su28",
];

/** 合成「后端排盘产物」形态 chart（输入侧数据，非结果；与真实后端同字段口径）。 */
function synthChart(seed, variant) {
  const rng = makeRng(seed);
  const opts = {
    houseCount: 12, objCount: TRAD_IDS.length, nanCoords: false, negCoords: false,
    hugeCoords: false, dropSu28: false, dropBazi: false, badBranch: false,
  };
  if (variant === "empty") return { chart: {}, chartObj: {} };
  if (variant === "no-houses") opts.houseCount = 0;
  if (variant === "no-objects") opts.objCount = 0;
  if (variant === "nan-coords") opts.nanCoords = true;
  if (variant === "negative-coords") opts.negCoords = true;
  if (variant === "huge-coords") opts.hugeCoords = true;
  if (variant === "drop-su28") opts.dropSu28 = true;
  if (variant === "drop-bazi") opts.dropBazi = true;
  if (variant === "bad-branch") opts.badBranch = true;
  if (variant === "single-house") { opts.houseCount = 1; opts.objCount = 3; }
  if (variant === "many-objects") opts.objCount = 40;
  if (variant === "sparse") { opts.objCount = 2; opts.dropSu28 = true; }

  const houses = [];
  for (let i = 0; i < opts.houseCount; i += 1) {
    const lon = i * 30 + rng() * 30;
    houses.push({ id: `House${i + 1}`, lon, ra: lon });
  }
  const fixedStarSu28 = SU28.map((name, i) => ({ name, ra: (i * (360 / 28) + rng() * 3) % 360 }));
  const objects = [];
  for (let i = 0; i < opts.objCount; i += 1) {
    const id = TRAD_IDS[i % TRAD_IDS.length];
    let ra = rng() * 360;
    if (opts.nanCoords && i % 3 === 0) ra = NaN;
    if (opts.hugeCoords && i % 4 === 0) ra = 1e9 + rng();
    if (opts.negCoords && i % 5 === 0) ra = -rng() * 720;
    const house = houses.length ? houses[i % houses.length].id : `House${i + 1}`;
    const su28 = opts.dropSu28 && i % 2 === 0
      ? undefined
      : (variant === "unknown-su28" && i % 3 === 0 ? "非宿名" : SU28[i % SU28.length]);
    let signlon = ((ra % 30) + 30) % 30;
    if (opts.nanCoords && i % 3 === 0) signlon = NaN;
    objects.push({
      id, house, ra, signlon,
      sign: Number.isNaN(ra) ? undefined : ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"][Math.floor(((ra % 360) + 360) % 360 / 30) % 12],
      su28,
    });
  }
  const chart = { houses, objects, fixedStarSu28, aspects: {}, lots: [] };
  if (!opts.dropBazi) {
    const branch = ZI_BRANCHES[Math.floor(rng() * ZI_BRANCHES.length)];
    chart.nongli = { bazi: { time: { branch: opts.badBranch ? { cell: "??" } : { cell: branch } } } };
  }
  return { chart, chartObj: { chart, nongli: chart.nongli } };
}

const DATES = [
  ["1900-01-01", "00:00:00"], ["1969-12-31", "23:59:59"], ["1970-01-01", "00:00:00"],
  ["1987-06-15", "12:34:56"], ["1988-02-29", "06:00:00"], ["1999-12-31", "23:00:00"],
  ["2000-02-29", "00:30:00"], ["2004-05-04", "00:00:00"], ["2012-06-30", "23:59:59"],
  ["2020-04-23", "00:15:00"], ["2023-03-22", "03:03:03"], ["2024-02-29", "23:45:00"],
  ["2025-12-31", "23:59:59"], ["2026-07-18", "08:20:00"], ["2026-10-17", "21:20:00"],
  ["2027-01-01", "00:00:00"],
];
const FIELD_JSON = (date, time, extra) => ({
  date: { __suzhanField: "date", value: date },
  time: { __suzhanField: "time", value: time },
  ad: { __suzhanField: "plain", value: true },
  zone: { __suzhanField: "plain", value: extra.zone !== undefined ? extra.zone : "+08:00" },
  lon: { __suzhanField: "plain", value: extra.lon !== undefined ? extra.lon : "116e24" },
  lat: { __suzhanField: "plain", value: extra.lat !== undefined ? extra.lat : "39n54" },
  gender: { __suzhanField: "plain", value: -1 },
  szchart: { __suzhanField: "plain", value: extra.szchart },
  szshape: { __suzhanField: "plain", value: extra.szshape },
  doubingSu28: { __suzhanField: "plain", value: extra.doubingSu28 },
  houseStartMode: { __suzhanField: "plain", value: extra.houseStartMode },
});

const PLANET_DISPLAYS = [null, [], ["Sun", "Moon"], ["NonexistentPlanetId"], TRAD_IDS.slice()];
const MOMENT = {
  formatDate: (v, fmt) => {
    const [date, time] = [v.slice(0, 10), v.slice(11)];
    if (fmt === "YYYY-MM-DD") return date;
    if (fmt === "HH:mm:ss") return time;
    if (fmt === "YYYY-MM-DD HH:mm:ss") return `${date} ${time}`;
    throw new Error("宿占金标未声明的时刻格式 " + fmt);
  },
};
/** 与 vendored 代码调用口径一致的最小字段包（date/time 仅暴露 format）。 */
function rehydrateFields(plain) {
  const out = {};
  for (const [key, field] of Object.entries(plain)) {
    if (field && field.__suzhanField === "date") {
      out[key] = { value: { format: (fmt) => MOMENT.formatDate(`${field.value} ${plain.time.value}`, fmt) } };
    } else if (field && field.__suzhanField === "time") {
      out[key] = { value: { format: (fmt) => MOMENT.formatDate(`${plain.date.value} ${field.value}`, fmt) } };
    } else {
      out[key] = { value: field.value };
    }
  }
  return out;
}

const NAN = "__NaN__";

/**
 * 金标输入一律先经 JSON 定型（夹具与测试同源）：NaN → null、undefined 键消失。
 * 生成期与重放期因此看到**完全相同**的输入，杜绝「NaN vs null」这类只存在于序列化边界的差异。
 */
function jsonStable(value) {
  return JSON.parse(JSON.stringify(value));
}

function buildGoldenCases(ORIG) {
  const cases = [];
  // 输入（盘面）只登记一次，用例按 combo 索引引用 —— 否则同一份盘面在 7 个函数里各存一遍。
  const combos = [];
  const registerCombo = (input) => {
    const combo = jsonStable(input);
    combos.push(combo);
    return combos.length - 1;
  };
  const push = (fn, comboIndex, invoke) => {
    let expected;
    try {
      const value = invoke();
      expected = value === undefined ? null : jsonStable(value);
    } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ fn, combo: comboIndex, expected });
  };
  const pushUnit = (fn, label, value, invoke) => {
    let expected;
    try {
      const v = invoke();
      expected = v === undefined ? null : jsonStable(v);
    } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ fn, label, value, expected });
  };

  let index = 0;
  for (let d = 0; d < DATES.length; d += 1) {
    for (let mode = 0; mode < 8; mode += 1) {
      const [date, time] = DATES[d];
      const variant = CHART_VARIANTS[index % CHART_VARIANTS.length];
      const options = {
        szchart: index % 8,
        szshape: index % 2,
        doubingSu28: mode,
        houseStartMode: index % 2,
      };
      const extra = { ...options };
      if (index % 7 === 3) { extra.lon = "121w30"; extra.lat = "33s52"; extra.zone = "-11:00"; }
      if (index % 11 === 5) { extra.lon = "180e00"; extra.lat = "89n59"; extra.zone = "+14:00"; }
      const fieldsPlain = FIELD_JSON(date, time, extra);
      const { chartObj } = synthChart(2000 + index * 17, variant);
      const planetDisplay = PLANET_DISPLAYS[index % PLANET_DISPLAYS.length];
      const label = `${date} ${time}|su28=${mode}|szchart=${options.szchart}|szshape=${options.szshape}|houseStart=${options.houseStartMode}|variant=${variant}`;
      // 序列化定型后再求值：与 web/tests/suzhan-golden.test.ts 的 callCase 逐字同式。
      const input = {
        label,
        fields: fieldsPlain,
        chartObj,
        chart: chartObj ? chartObj.chart : null,
        planetDisplay,
      };
      const comboIndex = registerCombo(input);
      const combo = combos[comboIndex];
      const fields = () => rehydrateFields(combo.fields);
      const rootObj = () => (combo.chartObj === null
        ? {}
        : { chart: combo.chart, nongli: combo.chartObj?.nongli });
      push("buildSuzhanSnapshotText", comboIndex,
        () => ORIG.buildSuzhanSnapshotText(rootObj(), fields(), combo.planetDisplay));
      push("buildHouseObjectLines", comboIndex, () => ORIG.buildHouseObjectLines(combo.chart || {}));
      push("buildHouseSuLines", comboIndex,
        () => ORIG.buildHouseSuLines(rootObj(), combo.chart || {}, combo.planetDisplay, fields()));
      push("foldHouseSuLinesToTable", comboIndex,
        () => ORIG.foldHouseSuLinesToTable(ORIG.buildHouseSuLines(
          rootObj(), combo.chart || {}, combo.planetDisplay, fields())));
      push("buildSu28ObjectLines", comboIndex, () => ORIG.buildSu28ObjectLines(combo.chart || {}, combo.planetDisplay));
      push("computeAscSignIndex", comboIndex,
        () => ORIG.computeAscSignIndex(rootObj(), combo.chart || {}, fields()));
      push("buildSuZhanCaseOptions", comboIndex, () => ORIG.buildSuZhanCaseOptions(fields()));
      index += 1;
    }
  }

  // 小函数定点金标（含边界：NaN/负数/极大/未声明 ID）。NaN 以 "__NaN__" 哨兵过 JSON，
  // 重放侧（callCase）把它还原成真正的 NaN —— 保证「NaN 入参」而非「null 入参」被真金标钉住。
  const single = (fn, label, value, invoke) => {
    pushUnit(fn, label, Number.isNaN(value) ? NAN : value, invoke);
  };
  [0, 1, 15.5, 29.999, 30, -0.25, 359.999, 360, 372.5, NaN, 1e9, "12.5", null].forEach((v) => {
    single("splitDegree", `splitDegree(${String(v)})`, v,
      () => ORIG.splitDegree(Number.isNaN(v) ? NaN : v));
  });
  [null, 0, 12, "Sun", "Asc", "zzz", "North Node", "天王"].forEach((v, i) => {
    single("msg", `msg#${i}`, v, () => ORIG.msg(v));
  });
  [0, 1, 2, 3, 4, 5, 6, 7, 99].forEach((v) => {
    single("chartTypeName", `chartType(${v})`, v, () => ORIG.chartTypeName(v));
  });
  [0, 1, 2].forEach((v) => single("chartShapeName", `shape(${v})`, v, () => ORIG.chartShapeName(v)));
  [0, 1, 2].forEach((v) => single("houseStartModeName", `houseStart(${v})`, v, () => ORIG.houseStartModeName(v)));
  [null, { value: 0 }, { value: 1 }, { value: "1" }, { value: 2 }].forEach((v, i) => {
    single("resolveHouseStartMode", `resolve#${i}`, v, () => ORIG.resolveHouseStartMode(v));
  });
  [undefined, 0, 29.999, 30, 360, -30, "45"].forEach((ra) => {
    const object = { ra };
    single("raSignIndex", `raSignIndex(${String(ra)})`, object, () => ORIG.raSignIndex(object));
  });
  [null, {}, { value: null }, { value: 0 }, { value: 3 }].forEach((v, i) => {
    pushUnit("fieldValue", `fieldValue#${i}`, v, () => ORIG.fieldValue(v, "szchart", "FALLBACK"));
  });
  return { cases, combos };
}

function buildMountPalaces(ORIG) {
  const mountBytes = fs.readFileSync(path.join(path.dirname(FIXTURE), "ai-suzhan-mount-v313-oracle.json"));
  const { cases } = JSON.parse(mountBytes);
  const header = "[宿盘宫位与二十八宿星曜]\n";
  const projections = cases.map((item) => {
    const [prefix, before] = item.expected.split(header);
    if (!prefix || !before) throw new Error(`${item.id}: expected the reference palace section`);
    const fields = { houseStartMode: { value: item.options.houseStartMode ?? 0 } };
    const lines = ORIG.buildHouseSuLines({ chart: item.chart }, item.chart, null, fields);
    const after = ORIG.foldHouseSuLinesToTable(lines).join("\n");
    return { id: item.id, before, after };
  });
  return { referenceRelease: "v3.15.0", captureSha256: sha256(mountBytes), projections };
}

async function main() {
  const previous = process.argv.includes("--core-only")
    ? JSON.parse(fs.readFileSync(FIXTURE, "utf8"))
    : null;
  const meta = {
    basis: "原版 astrostudyui/src 未改动 JS 经 esbuild 独立执行；SuZhanMain.js 纯逻辑函数体逐字提取后同场执行；"
      + "utils/helper.js、AstroHelper.js 仅提取宿盘绘图闭包真正引用的纯函数（工具提示富文本子系统为移动端 stub，不伪造内容）。",
    originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
    headerBegin: HEADER_BEGIN,
    bodyMark: BODY_MARK,
    files: previous?.meta.files || {},
    extracted: { ...previous?.meta.extracted },
    shims: previous?.meta.shims || {},
  };
  if (!previous) {
    meta.files = writeVendoredFiles();
    meta.extracted["helper.js"] = { ...writeHelperShim(), mobileShim: true };
    meta.extracted["astroHelper.js"] = { ...writeAstroHelperShim(), mobileShim: true };
  }
  const core = readCoreSources();
  meta.extracted["suzhanCore.js"] = writeSuzhanCore(core);
  console.log(previous ? "已更新宿占主逻辑提取" :
    `已写出 ${Object.keys(meta.files).length} 个 vendored 文件与 3 个生成产物 → ${OUT_DIR}`);

  const entry = [
    "import * as AstroConst from '@orig:constants/AstroConst';",
    "import * as AstroText from '@orig:constants/AstroText';",
    "import * as SZConst from '@orig:components/suzhan/SZConst';",
    "import * as Su28Helper from '@orig:components/su28/Su28Helper';",
    "import { SU28_MODE_LABEL } from '@orig:components/guolao/guolaoData';",
    core.tokenMap.text,
    "const signDegMin = splitDegree;",
    ...core.parts,
    "module.exports = { " + CORE_FUNCTIONS.join(", ") + " };",
  ].join("\r\n\r\n");
  globalThis.localStorage = globalThis.localStorage || {
    getItem: () => null, setItem: () => {}, removeItem: () => {},
  };
  const ORIG = await bundleOriginal(entry, repoRoot, "suzhanOriginal");
  for (const name of CORE_FUNCTIONS) {
    if (typeof ORIG[name] !== "function") throw new Error("原版函数未能执行: " + name);
  }
  const { cases, combos } = buildGoldenCases(ORIG);
  if (previous && JSON.stringify(combos) !== JSON.stringify(previous.combos)) {
    throw new Error("--core-only 要求原有盘面输入保持一致");
  }
  const out = {
    schema: "horosa.suzhan-original-source-oracle/1",
    meta: {
      ...meta,
      golden: {
        originalFunctions: CORE_FUNCTIONS,
        dateCount: DATES.length,
        su28Modes: 8,
        comboCount: combos.length,
        caseCount: cases.length,
      },
    },
    mountPalaces: buildMountPalaces(ORIG),
    combos,
    cases,
  };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(out) + "\n");
  const errors = cases.filter((c) => c.expected && c.expected.__error);
  console.log(`已写出 ${FIXTURE}：${cases.length} 例 / ${combos.length} 盘面输入（__error ${errors.length} 例）`);
  errors.slice(0, 8).forEach((c) => console.log(`  ! ${c.fn} ${c.label} ${c.expected.__error}`));
}

main().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
