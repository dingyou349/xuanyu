// 世俗占星（mundane）· 星阙原版逐字随包 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   components/mundane/MundaneMain.js（世俗盘主组件：入宫/朔望/日月食/地区盘/行星周期/恒星派入境/吠陀世运/世运卜卦）
//     ← divination/mundane/{momentPipeline,describe,ruleset,greatConjTable,conjunctionEras,saros,solunar,vedicMundane,
//                           mundaneHorary,omenology,greatYear,chorography,progressions,patterns}
//     ← divination/data/regionCharts ← utils/safeStorage ← utils/storageKeyRegistry
//     ← divination/engine/chartFacts ← divination/data/{signs,houseMeanings} + divination/engine/utils
//     ← divination/lifespan/lifespanEngine ← divination/engine/almuten + divination/data/{dignities,planets,hellenisticData}
//   本脚本把上述依赖闭包按「正文逐字 + 仅声明变更（import 路径 / require→import / JSX 扩展名）」写入
//   web/src/platform/mundane/（已在 web/src/renderers/astroClassical/ 随包的 data/engine/lifespan 小工具按
//   suzhan 先例跨目录复用，只在归一化表里声明路径改写），再用 esbuild 直接执行**未改动的原版模块**冻结金标。
//
// 三个含网络依赖的模块（momentPipeline / solunar / vedicMundane）会把 utils/request、services/astro、
// components/comp/DateTime 拖进 antd/dva/node-forge，无法整体打包；其**纯函数区段**按锚点从原版源码
// 逐字切出（区间文本是原版文件的字面子串，一字不改）后交给 esbuild 执行 —— 与 astroClassical 生成器
// 里 dodeca 的「逐字提取函数体 + vm 执行」同一手法，只换 esbuild 做 ESM→CJS。
//
// 运行：node scripts/generate-mundane-oracle.cjs
// 产出：① web/src/platform/mundane/*（vendored；适配层 .ts 为手写，本脚本不写）
//      ② web/tests/fixtures/mundane-original-source-oracle.json（sha256 + 金标 cases）
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const OUT_DIR = path.join(repoRoot, "web", "src", "platform", "mundane");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "mundane-original-source-oracle.json");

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

// 复用的 astroClassical 逐字随包目录（同仓先例：platform/suzhan 亦复用它）。
const AC = "../../renderers/astroClassical";

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const HEADER_BEGIN = "/* [vendored-mundane]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const eol = (s) => s.replace(/\n/g, "\r\n");

// ─────────────────────────── ① 文件表：正文 + 声明归一化 ───────────────────────────
const FILES = [
  {
    name: "momentPipeline.js", source: "divination/mundane/momentPipeline.js",
    ops: [
      { op: "sub", from: "'../../utils/request'", to: "'./nativeRequest'", count: 1 },
      { op: "sub", from: "'../../utils/constants'", to: "'./nativeConstants'", count: 1 },
      { op: "sub", from: "'../../services/astro'", to: "'./nativeAstroService'", count: 1 },
      { op: "sub", from: "'../../components/comp/DateTime'", to: "'./nativeDateTime'", count: 1 },
      { op: "sub", from: "'../data/signs'", to: `'${AC}/signs.js'`, count: 1 },
    ],
  },
  {
    name: "describe.js", source: "divination/mundane/describe.js",
    ops: [
      { op: "sub", from: "'../engine/chartFacts'", to: `'${AC}/chartFacts.js'`, count: 1 },
      { op: "sub", from: "'../data/signs'", to: `'${AC}/signs.js'`, count: 1 },
      { op: "sub", from: "'../lifespan/lifespanEngine'", to: `'${AC}/lifespanEngine.js'`, count: 1 },
    ],
  },
  { name: "ruleset.js", source: "divination/mundane/ruleset.js", ops: [] },
  { name: "greatConjTable.js", source: "divination/mundane/greatConjTable.js", ops: [] },
  { name: "conjunctionEras.js", source: "divination/mundane/conjunctionEras.js", ops: [] },
  { name: "saros.js", source: "divination/mundane/saros.js", ops: [] },
  {
    name: "solunar.js", source: "divination/mundane/solunar.js",
    ops: [{ op: "sub", from: "'../engine/chartFacts'", to: `'${AC}/chartFacts.js'`, count: 1 }],
  },
  { name: "vedicMundane.js", source: "divination/mundane/vedicMundane.js", ops: [] },
  { name: "mundaneHorary.js", source: "divination/mundane/mundaneHorary.js", ops: [] },
  { name: "omenology.js", source: "divination/mundane/omenology.js", ops: [] },
  { name: "greatYear.js", source: "divination/mundane/greatYear.js", ops: [] },
  { name: "chorography.js", source: "divination/mundane/chorography.js", ops: [] },
  { name: "progressions.js", source: "divination/mundane/progressions.js", ops: [] },
  { name: "patterns.js", source: "divination/mundane/patterns.js", ops: [] },
  {
    name: "regionCharts.js", source: "divination/data/regionCharts.js",
    ops: [{ op: "sub", from: "'../../utils/safeStorage'", to: `'${AC}/safeStorage.js'`, count: 1 }],
  },
];

// 手写的移动端适配层（非原版逐字副本）：登记在 fixture meta.adapters 内备查。
const ADAPTERS = [
  {
    name: "nativeConstants.ts",
    replaces: ["utils/constants（ServerRoot）"],
    note: "原版 ServerRoot 的移动端等价：固定 scheme 标记「由适配层转译到本仓 Rust 端点」，并集中登记端点映射表。",
  },
  {
    name: "nativeRequest.ts",
    replaces: ["utils/request（default export request）"],
    note: "原版 request(ServerRoot/astroextra/*) → 本仓 Rust astro_predictive_native / universal_backend_rpc；未知端点 fail-closed 抛「需后端」。",
  },
  {
    name: "nativeAstroService.ts",
    replaces: ["services/astro（fetchChart）"],
    note: "原版 fetchChart → calculate_chart(astrology)。",
  },
  {
    name: "nativeDateTime.ts",
    replaces: ["components/comp/DateTime"],
    note: "原版 DateTime 的移动端最小忠实实现（YYYY-MM-DD[ HH:mm:ss] + zone 偏移解析/格式化/JD），只供 chartAtMoment 组参用。",
  },
];

// ───────── ② 逐字区段文件（锚点切片；区间文本 = 原版文件字面子串） ─────────
// 两类：
//   (a) 含网络依赖的原版模块（momentPipeline / solunar / vedicMundane）：整文件仍逐字随包，
//       金标只执行其纯函数区段（utils/request→antd 的依赖链无法整体打包）。
//   (b) 原版组件 components/mundane/MundaneMain.js 内的纯逻辑（判定表/盘面要素/推运年代分组）：
//       以 declaredPrefix + regions + declaredSuffix 组装成 web/src/platform/mundane/mundaneMainLogic.js，
//       组装件与各区间 sha256 一并登记，测试按锚点回定位逐段核对，多一个字节都过不了。
const DECLARED_IMPORTS = [
  'import { buildFacts } from "../../renderers/astroClassical/chartFacts.js";',
  'import { SIGNS } from "../../renderers/astroClassical/signs.js";',
].join("\n") + "\n";
// 金标执行用同一批 import 的**原版**写法（resolveDir = 原版 components/mundane/）：
// 两处声明变更一一对应，只有路径不同。
const DECLARED_IMPORTS_ORIGINAL = [
  "import { buildFacts } from '../../divination/engine/chartFacts';",
  "import { SIGNS } from '../../divination/data/signs';",
].join("\n") + "\n";

const MUNDANE_MAIN_LOGIC_EXPORTS = [
  "MUNDANE_TYPES", "INGRESSES", "SIGN_KEYS", "norm360m", "SEVEN", "PLANET_CN", "PLANET_ZH",
  "ELEMENT_COLOR", "ELEMENT_BG", "ELEMENT_CN", "ELEMENT_SHORT", "MODALITY_CN", "SEASON_INGRESS_CN",
  "MUNDANE_ORB_SCHEME_CN", "MUNDANE_INGRESS_RULE_CN", "CYCLE_PAIRS", "CYCLE_ASPECTS", "BARBAULT_SETS",
  "triadPhase", "AGE_EPOCHS", "currentYear", "clampYear", "yearLabel", "ymd", "ageEpochFor",
  // formatMundaneHouseTable / formatMundaneChorographyTable 在原版即为 `export function`，
  // 由区段本身导出，不再进 declaredSuffix（否则重名导出）。
  "dignities", "dignityText", "computeAges", "ascRuler",
];

const REGION_FILES = [
  {
    name: "mundaneMainLogic.js",
    source: "components/mundane/MundaneMain.js",
    preamble: DECLARED_IMPORTS,
    execPreamble: DECLARED_IMPORTS_ORIGINAL,
    suffix: `export { ${MUNDANE_MAIN_LOGIC_EXPORTS.join(", ")} };\n`,
    regions: [
      { from: "const MUNDANE_TYPES = [", to: "// 复用 App 自带的占星字体 glyph" },
      { from: "const CYCLE_PAIRS = [", to: "// AI 快照段:世俗宫义/地理分野 逐行 → GFM 表" },
      { from: "export function formatMundaneHouseTable(rows){", to: "// ── [Q-444/T-407] 右栏 33 卡 → AI 快照段" },
    ],
    exports: MUNDANE_MAIN_LOGIC_EXPORTS,
  },
  {
    name: "momentPipeline.js",
    source: "divination/mundane/momentPipeline.js",
    preamble: 'import { SIGNS } from "../data/signs";\n',
    regions: [
      { from: "const SIGN_KEYS = ['aries'", to: "// 扫描一段时间内的世俗事件。opts:" },
    ],
    exports: ["signKeyFromLon", "nodeDistance", "ingressDurationMonths", "ingressGovernance"],
  },
  {
    name: "solunar.js",
    source: "divination/mundane/solunar.js",
    preamble: "",
    regions: [
      { from: "const norm360 = (x) =>", to: "// ── 恒星入境求根" },
      { from: "export function describeSolunar(typeKey, weightScheme){", to: "return { ...t, weight: weights[t.weightIdx], weightsCn: w.cn };\n}" },
    ],
    exports: [
      "SOLUNAR_TYPES", "SOLUNAR_WEIGHTS", "ANGULARITY_ORBS", "PLANET_ANGULAR_OMEN", "OMEN_COMBOS",
      "mundoPositionOf", "computeAngularity", "isDormantChart", "rulerDeathSignature", "describeSolunar",
    ],
  },
  {
    name: "vedicMundane.js",
    source: "divination/mundane/vedicMundane.js",
    preamble: "",
    regions: [
      { from: "const norm360 = (x) => { const r = x % 360;", to: "// ── L2 年之九主(" },
      { from: "// ── L2 年之九主(", to: "// 事件目标恒星黄经" },
      { from: "export function varaLordOf(momentStr){", to: "// L2 主计算:9 事件求根" },
      { from: "// ── L3 世运 Vimshottari ──", to: "// ── L4 KP 副主" },
      { from: "// ── L4 KP 副主", to: "// ── L5 二十七宿" },
      { from: "// ── L5 二十七宿", to: "// ── L6 天气与农业 ──" },
      { from: "// ── L6 天气与农业 ──", to: "// 物价(古籍仅给金例+通则,不扩表):" },
      { from: "// 物价(古籍仅给金例+通则,不扩表):", to: "// ── L7 过境/分野 ──" },
      { from: "// ── L7 过境/分野 ──", to: "// Muntha(年进一座)" },
      { from: "// Muntha(年进一座)", to: "return SIGN_KEYS_V[(i + Math.floor(age)) % 12];\n}" },
    ],
    exports: [
      "VARA_LORDS", "PLANET_CN_V", "NAVANAYAKA_OFFICES", "NAVANAYAKA_NOTES", "varaLordOf",
      "VIMSHOTTARI_SEQ", "VIMSHOTTARI_MUNDANE_MEANINGS", "vimshottariFromMoon", "kpSubLordAt", "KP_NOTES",
      "NAKSHATRA_27", "NAK_KEYPOINTS", "GARBHA_CONST", "GARBHA_OMENS", "garbhaDeliveryDate",
      "SAPTA_NADI_COLS", "buildSaptaNadi", "SAPTA_NADI_READING", "ARGHA_RULES", "TRANSIT_RULES",
      "ECLIPSE_VEDIC_RULES", "KURMA_MODERN", "KURMA_DISCLAIMER", "munthaSign",
    ],
  },
];

function readOriginalText(source) {
  return fs.readFileSync(path.join(SRC, source.split("/").join(path.sep)), "utf8").replace(/\r\n/g, "\n");
}

/**
 * 按锚点逐字切片（**含终点锚点本身**，使测试可在组装正文里 from→to 回定位整段）。
 * 起点/终点锚点在原版文件中必须唯一且次序正确。
 */
function sliceRegion(originalText, region, label) {
  const from = occurrences(originalText, region.from);
  const to = occurrences(originalText, region.to);
  if (from !== 1) throw new Error(`${label} 区段起点锚点 ${JSON.stringify(region.from)} 期望唯一，实得 ${from}`);
  if (to !== 1) throw new Error(`${label} 区段终点锚点 ${JSON.stringify(region.to)} 期望唯一，实得 ${to}`);
  const a = originalText.indexOf(region.from);
  const b = originalText.indexOf(region.to);
  if (b <= a) throw new Error(`${label} 区段锚点次序错误：${JSON.stringify(region.from)}`);
  return originalText.slice(a, b + region.to.length);
}

const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};

function applyOps(originalText, ops, label) {
  let text = originalText;
  ops.forEach((op, i) => {
    if (op.op === "sub") {
      const from = eol(op.from);
      const to = eol(op.to);
      const n = occurrences(text, from);
      if (n !== op.count) throw new Error(`${label} op#${i} sub 期望 ${op.count} 处 ${JSON.stringify(from)}，实得 ${n}`);
      text = text.split(from).join(to);
    } else if (op.op === "insertBefore") {
      const anchor = eol(op.anchor);
      const inject = eol(op.text);
      const n = occurrences(text, anchor);
      if (n !== op.count) throw new Error(`${label} op#${i} insertBefore 锚点 ${JSON.stringify(anchor)} 期望 ${op.count} 处，实得 ${n}`);
      text = text.split(anchor).join(inject + anchor);
    } else {
      throw new Error(`${label} op#${i} 未知 op ${op.op}`);
    }
  });
  return text;
}

function headerFor(entry, originalSha, extraLine) {
  const lines = [
    `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
    ` * 原版路径: ${entry.source}`,
    ` * 原版 sha256: ${originalSha}`,
    ` * 归一化 ${entry.ops.length} 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见`,
    ` *   web/tests/fixtures/mundane-original-source-oracle.json（meta.files["${entry.name}"].normalizations）`,
    ` * 正文与原版逐字一致；还原校验: web/tests/mundane-original-source-parity.test.ts`,
  ];
  if (extraLine) lines.push(` * ${extraLine}`);
  lines.push(` */`);
  return eol(lines.join("\n"));
}

function mainWrite() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const meta = {
    basis: "原版 astrostudyui/src 未改动 JS 经 esbuild 独立执行（见 scripts/generate-mundane-oracle.cjs）；" +
      "momentPipeline/solunar/vedicMundane 因拖入 utils/request→antd 的依赖链，改按其纯函数区段（原版文件字面子串，逐字未改）执行。",
    originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
    headerBegin: HEADER_BEGIN,
    bodyMark: BODY_MARK,
    files: {},
    adapters: ADAPTERS,
    regionFiles: {},
  };
  for (const entry of FILES) {
    const originalBytes = fs.readFileSync(path.join(SRC, entry.source.split("/").join(path.sep)));
    const originalText = originalBytes.toString("utf8");
    const originalSha = sha256(originalBytes);
    const body = applyOps(originalText, entry.ops, entry.name);
    const vendored = headerFor(entry, originalSha) + BODY_MARK + body;
    fs.writeFileSync(path.join(OUT_DIR, entry.name), Buffer.from(vendored, "utf8"));
    meta.files[entry.name] = {
      source: entry.source,
      originalSha256: originalSha,
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      normalizations: entry.ops.map((op) => ({ op: "sub", from: eol(op.from), to: eol(op.to), count: op.count })),
    };
  }
  // 区段登记：金标执行用的逐字切片锚点 + 每片 sha256（测试按锚点回定位逐段核对）。
  for (const entry of REGION_FILES) {
    const originalText = readOriginalText(entry.source);
    meta.regionFiles[entry.name] = {
      source: entry.source,
      regions: entry.regions.map((r) => {
        const slice = sliceRegion(originalText, r, entry.name);
        return { from: r.from, to: r.to, sha256: sha256(Buffer.from(eol(slice), "utf8")) };
      }),
      exports: entry.exports,
    };
    // 组装件（仅 MundaneMain 组件内纯逻辑这一类）落盘：declaredPrefix + regions + declaredSuffix。
    if (entry.suffix) {
      const body = entry.preamble + entry.regions
        .map((r) => sliceRegion(originalText, r, entry.name)).join("\n") + "\n" + entry.suffix;
      const vendored = headerFor(
        { name: entry.name, source: entry.source, ops: [] },
        sha256(Buffer.from(eol(originalText), "utf8")),
        "组装件：declaredPrefix（import 归一化）+ 下表锚点区段逐字原文 + declaredSuffix（导出表）；逐段核对见测试。",
      ) + BODY_MARK + eol(body);
      fs.writeFileSync(path.join(OUT_DIR, entry.name), Buffer.from(vendored, "utf8"));
      meta.files[entry.name] = {
        source: entry.source,
        kind: "regions",
        originalSha256: sha256(Buffer.from(eol(originalText), "utf8")),
        vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
        declaredPrefix: eol(entry.preamble),
        declaredJoiner: eol("\n"),
        declaredSuffix: eol(entry.suffix),
        regions: meta.regionFiles[entry.name].regions.map((r) => ({
          from: eol(r.from), to: eol(r.to), sha256: r.sha256,
        })),
        normalizations: [],
      };
    }
  }
  for (const adapter of ADAPTERS) {
    const file = path.join(OUT_DIR, adapter.name);
    if (!fs.existsSync(file)) throw new Error(`缺手写适配层 ${adapter.name}（本脚本不生成 .ts 适配层）`);
    const text = fs.readFileSync(file, "utf8");
    if (!text.includes("mobile")) throw new Error(`适配层 ${adapter.name} 必须自证为移动端实现（含 mobile 字样）`);
  }
  return meta;
}

// ─────────────────────────── ③ 原版金标（esbuild 直执行未改动原版） ───────────────────────────
async function bundleSource(entrySource, resolveDir, entryName) {
  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir, sourcefile: entryName, loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "warning",
  });
  const outPath = path.join(resolveDir, `__${entryName}.cjs`);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

async function loadOriginals() {
  const dir = path.join(SRC, "divination", "mundane");
  // 注意：momentPipeline.js 会把 utils/request→antd/dva 拖进闭包，不在此整体打包；
  // 其纯函数区段由 REGION_FILES 逐字切出后单独执行（见 loadRegionModule）。
  return bundleSource(
    `import * as DE from "./describe.js";
import * as RU from "./ruleset.js";
import * as GC from "./greatConjTable.js";
import * as CE from "./conjunctionEras.js";
import * as SA from "./saros.js";
import * as OM from "./omenology.js";
import * as GY from "./greatYear.js";
import * as CH from "./chorography.js";
import * as PR from "./progressions.js";
import * as PA from "./patterns.js";
import * as MH from "./mundaneHorary.js";
import buildFacts from "../engine/chartFacts.js";
import * as SIGNS from "../data/signs.js";
import * as REGION from "../data/regionCharts.js";
module.exports = { DE, RU, GC, CE, SA, OM, GY, CH, PR, PA, MH, buildFacts, SIGNS, REGION };`,
    dir, "mundaneOriginal",
  );
}

/** 按锚点逐字切出纯函数区段 → esbuild 执行（区段文本为原版文件字面子串）。 */
async function loadRegionModule(entry, key) {
  const dir = path.join(SRC, path.dirname(entry.source));
  const originalText = readOriginalText(entry.source);
  const chunks = entry.regions.map((r) => sliceRegion(originalText, r, entry.name));
  return bundleSource((entry.execPreamble || entry.preamble) + chunks.join("\n")
    + (entry.suffix ? "\n" + entry.suffix : ""), dir, key);
}

async function loadAll() {
  const originals = await loadOriginals();
  const regions = {};
  for (const entry of REGION_FILES) {
    const mod = await loadRegionModule(entry, `mundaneRegion${entry.name.replace(/\.js$/, "")}`);
    regions[entry.name] = mod;
    for (const name of entry.exports) {
      if (mod[name] === undefined) throw new Error(`${entry.name} 区段未产出导出 ${name}`);
    }
  }
  return { originals, regions };
}

// ─────────────────────────── ④ 金标样例 ───────────────────────────
// 输入盘为「后端 /chart 的 Result 形」样例数据（仅为**输入**，不是期望输出：期望输出一律由原版执行得出）。
const HOUSE_IDS = ["House1", "House2", "House3", "House4", "House5", "House6", "House7", "House8", "House9", "House10", "House11", "House12"];
const SIGN_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

function housesFrom(ascLon, rulership) {
  return HOUSE_IDS.map((id, i) => ({
    id,
    lon: (ascLon + i * 30) % 360,
    sign: SIGN_NAMES[Math.floor(((ascLon + i * 30) % 360) / 30)],
    size: 30,
    ruler: rulership[i],
    planets: [],
  }));
}

function chartOf(cfg) {
  const objects = cfg.planets.map((p) => ({
    id: p.id, lon: p.lon, sign: SIGN_NAMES[Math.floor(((p.lon % 360) + 360) % 360 / 30)],
    signlon: ((p.lon % 30) + 30) % 30, house: p.house,
    movedir: p.retro ? "Retrograde" : "Direct",
    lonspeed: p.retro ? -0.05 : 1.0, aboveHorizon: !!p.above,
    isPeregrining: !!p.peregrine, isVOC: false,
    selfDignity: p.selfDignity || [], dignities: p.dignities || {},
    antisciaPoint: p.antiscia || null, hayyiz: p.hayyiz || null,
    ofSect: p.ofSect, phase: p.phase || null, joy: !!p.joy,
    score: p.score != null ? p.score : 0, decl: p.decl != null ? p.decl : null,
    mansion: p.mansion || null, monomoiria: p.monomoiria || null,
  }));
  const houses = housesFrom(cfg.ascLon, cfg.rulers);
  objects.forEach((o) => {
    const h = houses.find((x) => x.id === o.house);
    if (h) h.planets.push(o.id);
  });
  return {
    params: { lat: cfg.lat || "31n14", lon: cfg.lon || "121e28", hsys: cfg.hsys != null ? cfg.hsys : 1, zone: cfg.zone || "+08:00" },
    isDiurnal: !!cfg.isDiurnal,
    timerStar: cfg.timerStar || "Sun",
    dayerStar: cfg.dayerStar || "Sun",
    chart: { isDiurnal: !!cfg.isDiurnal, hsys: cfg.hsysName || "Alcabitus", objects, houses, angles: [{ id: "Asc", lon: cfg.ascLon }, { id: "MC", lon: cfg.mcLon }] },
    lots: cfg.lots || [],
    objectMap: cfg.objectMap || null,
    declParallel: cfg.declParallel || null,
    nongli: cfg.nongli || null,
    dayofweek: cfg.dayofweek != null ? cfg.dayofweek : 3,
  };
}

const RULERS_A = ["Sun", "Mercury", "Venus", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const RULERS_B = ["Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter", "Mars", "Venus", "Mercury"];

// 昼盘：太阳 10 宫、土星 4 宫（临轴）、木土无相位（元首之死复合判据的素材之一）。
const CHART_DAY = chartOf({
  isDiurnal: true, ascLon: 120, mcLon: 210, rulers: RULERS_A,
  planets: [
    { id: "Sun", lon: 135.5, house: "House10", selfDignity: ["ruler"], ofSect: true, above: true, score: 5 },
    { id: "Moon", lon: 95.2, house: "House9", selfDignity: [], ofSect: false, above: true, decl: 21.5 },
    { id: "Mercury", lon: 165.1, house: "House10", selfDignity: ["ruler", "exalt"], ofSect: true, above: true, decl: 3.2 },
    { id: "Venus", lon: 200.3, house: "House3", selfDignity: ["ruler"], ofSect: true, decl: -8.4 },
    { id: "Mars", lon: 10.4, house: "House8", selfDignity: [], ofSect: false, retro: true, decl: -20.1 },
    { id: "Jupiter", lon: 255.6, house: "House2", selfDignity: ["ruler"], ofSect: true, decl: -18.0 },
    { id: "Saturn", lon: 285.7, house: "House4", selfDignity: ["ruler"], ofSect: true, decl: -14.5 },
    { id: "Uranus", lon: 47.9, house: "House12", selfDignity: [], decl: 17.4 },
    { id: "Neptune", lon: 333.2, house: "House1", selfDignity: [], decl: -6.1, above: true },
    { id: "Pluto", lon: 302.6, house: "House5", selfDignity: [], decl: -22.7 },
    { id: "North Node", lon: 42.0, house: "House12" },
    { id: "South Node", lon: 222.0, house: "House6" },
    { id: "Pars Fortuna", lon: 100.0, house: "House1" },
    { id: "Asc", lon: 120, house: "House1" },
    { id: "MC", lon: 210, house: "House10" },
  ],
  lots: [{ id: "Pars Spirit", lon: 250, sign: "Sagittarius", signlon: 10, house: "House2" }],
  objectMap: { Syzygy: { id: "Syzygy", lon: 61.25, sign: "Gemini", signlon: 1.25, house: "House11" } },
  declParallel: { parallel: [["Sun", "Moon"], ["Venus", "Jupiter"]], contraParallel: { Saturn: ["Uranus", "Mars"] } },
});

// 夜盘：木土合于双子（会合指示星支）+ 土日皆临角且无相位（复合判据支）。
const CHART_NIGHT = chartOf({
  isDiurnal: false, ascLon: 255, mcLon: 345, rulers: RULERS_B,
  planets: [
    { id: "Sun", lon: 300.2, house: "House4", selfDignity: ["exile"], above: false, decl: -22.9 },
    { id: "Moon", lon: 20.7, house: "House7", selfDignity: ["exalt"], ofSect: true, decl: 6.3 },
    { id: "Mercury", lon: 310.9, house: "House5", selfDignity: ["face"], decl: -19.4 },
    { id: "Venus", lon: 340.1, house: "House7", selfDignity: ["exalt"], ofSect: true, decl: -15.2 },
    { id: "Mars", lon: 260.4, house: "House1", selfDignity: ["face"], ofSect: true, above: true, decl: -25.0 },
    { id: "Jupiter", lon: 130.8, house: "House11", selfDignity: [], decl: 16.8 },
    { id: "Saturn", lon: 190.3, house: "House10", selfDignity: ["exalt"], above: true, decl: 9.9 },
    { id: "Uranus", lon: 62.4, house: "House5", selfDignity: [], decl: 18.6 },
    { id: "Neptune", lon: 355.5, house: "House9", selfDignity: [], decl: -2.4 },
    { id: "Pluto", lon: 288.1, house: "House2", selfDignity: [], decl: -23.4 },
    { id: "North Node", lon: 208.5, house: "House12" },
    { id: "South Node", lon: 28.5, house: "House6" },
    { id: "Pars Fortuna", lon: 280.6, house: "House2" },
    { id: "Asc", lon: 255, house: "House1" },
    { id: "MC", lon: 345, house: "House10" },
  ],
  lots: [{ id: "Pars Spirit", lon: 60.2, sign: "Gemini", signlon: 0.2, house: "House12" }],
  objectMap: { Syzygy: { id: "Syzygy", lon: 200.4, sign: "Libra", signlon: 20.4, house: "House11" } },
});

// 稀疏盘：外行星缺、无 lots、无 objectMap（覆盖面分支/空值分支）。
const CHART_SPARSE = chartOf({
  isDiurnal: true, ascLon: 5, mcLon: 95, rulers: RULERS_B,
  planets: [
    { id: "Sun", lon: 5.5, house: "House1", selfDignity: ["ruler"], above: true },
    { id: "Moon", lon: 6.2, house: "House1", selfDignity: [], decl: 3.1 },
    { id: "Mars", lon: 100.7, house: "House4", selfDignity: [] },
    { id: "Asc", lon: 5, house: "House1" },
    { id: "MC", lon: 95, house: "House4" },
  ],
});

// 木土紧合盘（会合指示星判据：角距 ≤12°）+ 太阳10宫/土星1宫（临角）。
const CHART_CONJ = chartOf({
  isDiurnal: true, ascLon: 300, mcLon: 30, rulers: RULERS_A,
  planets: [
    { id: "Sun", lon: 310.4, house: "House10", selfDignity: ["exile"], above: true },
    { id: "Moon", lon: 120.5, house: "House3", selfDignity: [] },
    { id: "Mercury", lon: 315.2, house: "House10", selfDignity: [] },
    { id: "Venus", lon: 280.1, house: "House12", selfDignity: [] },
    { id: "Mars", lon: 210.9, house: "House7", selfDignity: [] },
    { id: "Jupiter", lon: 300.6, house: "House1", selfDignity: ["ruler"], above: true },
    { id: "Saturn", lon: 305.8, house: "House1", selfDignity: ["ruler"], above: true },
    { id: "Uranus", lon: 60.2, house: "House11", selfDignity: [] },
    { id: "Neptune", lon: 350.3, house: "House6", selfDignity: [] },
    { id: "Pluto", lon: 315.1, house: "House10", selfDignity: [] },
    { id: "Asc", lon: 300, house: "House1" },
    { id: "MC", lon: 30, house: "House10" },
  ],
});

// 食盘：日月皆在风象固定座、带受冲行星（对食点硬相位）。
const CHART_ECLIPSE = chartOf({
  isDiurnal: true, ascLon: 200, mcLon: 290, rulers: RULERS_A,
  planets: [
    { id: "Sun", lon: 20.5, house: "House10", sign: "Aries", selfDignity: ["exalt"], above: true, decl: 11.2 },
    { id: "Moon", lon: 200.5, house: "House7", selfDignity: [], decl: -4.4 },
    { id: "Mercury", lon: 350.4, house: "House6", selfDignity: [], decl: -1.2 },
    { id: "Venus", lon: 25.9, house: "House10", selfDignity: [], decl: 12.8 },
    { id: "Mars", lon: 110.6, house: "House3", selfDignity: [], decl: 20.4 },
    { id: "Jupiter", lon: 92.3, house: "House2", selfDignity: [], decl: 21.1 },
    { id: "Saturn", lon: 291.0, house: "House11", selfDignity: [], decl: -17.8 },
    { id: "Uranus", lon: 203.8, house: "House7", selfDignity: [], decl: -5.0 },
    { id: "Neptune", lon: 22.1, house: "House10", selfDignity: [], decl: 9.6 },
    { id: "Pluto", lon: 302.7, house: "House11", selfDignity: [], decl: -22.2 },
    { id: "North Node", lon: 351.0, house: "House6" },
    { id: "South Node", lon: 171.0, house: "House12" },
    { id: "Asc", lon: 200, house: "House1" },
    { id: "MC", lon: 290, house: "House10" },
  ],
  objectMap: { Syzygy: { id: "Syzygy", lon: 20.4, sign: "Aries", signlon: 0.4, house: "House10" } },
});

// 北交族食盘（月更近北交）。
const CHART_ECLIPSE_NORTH = chartOf({
  isDiurnal: false, ascLon: 40, mcLon: 130, rulers: RULERS_B,
  planets: [
    { id: "Sun", lon: 126.4, house: "House4", selfDignity: [], decl: 18.2 },
    { id: "Moon", lon: 306.2, house: "House3", selfDignity: [], decl: -18.9 },
    { id: "Mercury", lon: 140.1, house: "House4", selfDignity: [], decl: 19.5 },
    { id: "Venus", lon: 100.6, house: "House2", selfDignity: [], decl: 15.4 },
    { id: "Mars", lon: 66.9, house: "House12", selfDignity: [], decl: 22.6 },
    { id: "Jupiter", lon: 240.3, house: "House11", selfDignity: [], decl: -21.0 },
    { id: "Saturn", lon: 170.7, house: "House7", selfDignity: [], decl: -2.4 },
    { id: "North Node", lon: 302.0, house: "House3" },
    { id: "South Node", lon: 122.0, house: "House4" },
    { id: "Asc", lon: 40, house: "House1" },
    { id: "MC", lon: 130, house: "House4" },
  ],
});

const CHARTS = [
  ["day", CHART_DAY],
  ["night", CHART_NIGHT],
  ["sparse", CHART_SPARSE],
  ["conj", CHART_CONJ],
  ["eclipse", CHART_ECLIPSE],
  ["eclipseNorth", CHART_ECLIPSE_NORTH],
];

const MUNDANE_FIXED_STARS_FOR_CASES = [
  ["algol", 2015], ["regulus", 2020], ["spica", 1900], ["antares", 2100], ["fomalhaut", 1750],
];

function buildCases(originals, regions) {
  const { DE, RU, GC, CE, SA, OM, GY, CH, PR, PA, MH, buildFacts, SIGNS, REGION } = originals;
  const SO = regions["solunar.js"];
  const VM = regions["vedicMundane.js"];
  const PMC = regions["momentPipeline.js"];
  const MC = regions["mundaneMainLogic.js"];

  const cases = [];
  const add = (fn, args, invoke) => {
    let expected;
    try {
      const value = invoke();
      expected = value === undefined ? null : JSON.parse(JSON.stringify(value));
    } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    // JSON.stringify 会把数组里的 undefined 变成 null（语义失真），故以令牌显式编码。
    cases.push({ fn, args: JSON.parse(JSON.stringify(args.map((v) => (v === undefined ? { __undefined: true } : v)))), expected });
  };
  // facts/整盘以引用令牌登记（真值在 meta.charts 内只存一份；测试侧用 vendored buildFacts 现算），
  // 避免每例都塞进整张 Result 把夹具撑到十倍。
  const addFacts = (fn, label, extraArgs, invoke) => add(fn, [{ __factsOf: label }, ...(extraArgs || [])], invoke);
  const addChart = (fn, label, extraArgs, invoke) => add(fn, [{ __chartOf: label }, ...(extraArgs || [])], invoke);

  // ---- 逐盘 facts（由原版 buildFacts 生成；JSON 往返后与测试侧输入逐字节相同） ----
  const FACT_LIST = [];
  CHARTS.forEach(([label, result]) => {
    const factsRaw = buildFacts(result);
    const facts = JSON.parse(JSON.stringify(factsRaw === undefined ? null : factsRaw));
    FACT_LIST.push([label, facts, result]);
  });

  // ---- 入宫/节气判定（momentPipeline 纯区段） ----
  const LONS = [-12.5, -0.0001, 0, 1e-9, 29.999, 30, 30.0001, 59.999, 60, 90, 119.9, 150, 179.999, 180, 210, 240, 269.99, 270, 300, 330, 359.999, 360, 372.5, 720.25];
  LONS.forEach((lon) => add("signKeyFromLon", [lon], () => PMC.signKeyFromLon(lon)));
  add("signKeyFromLon", [null], () => PMC.signKeyFromLon(null));
  add("signKeyFromLon", ["abc"], () => PMC.signKeyFromLon("abc"));
  add("signKeyFromLon", [undefined], () => PMC.signKeyFromLon(undefined));

  [[0, 0], [0, 180], [10, 175], [45, 45], [45, 225], [359, 1], [90, 268], [180, 350], [270, 90], [12, 190]].forEach(([a, b]) => {
    add("nodeDistance", [a, b], () => PMC.nodeDistance(a, b));
    add("nodeDistance", [b, a], () => PMC.nodeDistance(b, a));
  });
  add("nodeDistance", [null, 30], () => PMC.nodeDistance(null, 30));
  add("nodeDistance", [30, undefined], () => PMC.nodeDistance(30, undefined));

  SIGNS.SIGN_ORDER.forEach((k) => {
    add("ingressDurationMonths", [k], () => PMC.ingressDurationMonths(k));
  });
  add("ingressDurationMonths", [null], () => PMC.ingressDurationMonths(null));
  add("ingressDurationMonths", ["not_a_sign"], () => PMC.ingressDurationMonths("not_a_sign"));

  const INGRESS_RULES = ["quarterly", "aries_annual", "capricorn_year", undefined, "bogus"];
  INGRESS_RULES.forEach((rule) => {
    SIGNS.SIGN_ORDER.forEach((k) => {
      const terms = rule === undefined ? [undefined, "春分"] : ["春分", "冬至"];
      terms.forEach((term) => {
        add("ingressGovernance", [k, rule, term], () => PMC.ingressGovernance(k, rule, term));
      });
    });
  });

  // ---- 世运规则集 ----
  ["ptolemaic", "medieval", "modern", "barbault", "bogus", undefined].forEach((k) => {
    add("rulesetConfig", [k], () => RU.rulesetConfig(k));
    add("hiddenBodiesFor", [k], () => RU.hiddenBodiesFor(k));
  });

  // ---- 恒星命中（describe 纯函数） ----
  const STAR_BY_KEY = {};
  DE.MUNDANE_FIXED_STARS.forEach((st) => { STAR_BY_KEY[st.key] = st; });
  MUNDANE_FIXED_STARS_FOR_CASES.forEach(([key, year]) => {
    add("mundaneStarLon", [STAR_BY_KEY[key], year], () => DE.mundaneStarLon(STAR_BY_KEY[key], year));
  });
  add("mundaneStarLon", [null, 2000], () => DE.mundaneStarLon(null, 2000));
  add("mundaneStarLon", [STAR_BY_KEY.algol, undefined], () => DE.mundaneStarLon(STAR_BY_KEY.algol, undefined));

  FACT_LIST.forEach(([label, facts]) => {
    addFacts("buildMundaneStarPoints", label, [], () => DE.buildMundaneStarPoints(facts));
    [1950, 2024].forEach((year) => {
      // 1.5° = 原版面板/判读卡的默认 orb；0.5/3 覆盖阈值两侧边界。
      [0.5, 1.5, 3].forEach((orb) => {
        add("mundaneFixedStarHits", [DE.buildMundaneStarPoints(facts), year, orb], () => DE.mundaneFixedStarHits(DE.buildMundaneStarPoints(facts), year, orb));
      });
    });
  });
  add("mundaneFixedStarHits", [[{ key: "x", cn: "试验点", lon: 45.9 }], 2000, 1.5], () => DE.mundaneFixedStarHits([{ key: "x", cn: "试验点", lon: 45.9 }], 2000, 1.5));
  add("mundaneFixedStarHits", [[]], () => DE.mundaneFixedStarHits([]));
  add("mundaneFixedStarHits", [null], () => DE.mundaneFixedStarHits(null));

  // ---- 判读层（describe） ----
  FACT_LIST.forEach(([label, facts]) => {
    addFacts("describeMundaneChart", label, [], () => DE.describeMundaneChart(facts));
    addFacts("describeIngressSkeleton", label, [], () => DE.describeIngressSkeleton(facts));
    addFacts("describeMundaneWeather", label, [], () => DE.describeMundaneWeather(facts));
    addFacts("describeMundaneSyzygy", label, [], () => DE.describeMundaneSyzygy(facts));
    addFacts("describeSpecialAxes", label, [], () => DE.describeSpecialAxes(facts));
    addFacts("mundaneConjunctionIndicator", label, [], () => DE.mundaneConjunctionIndicator(facts));
    addFacts("sarosNodeType", label, [], () => SA.sarosNodeType(facts));
    addFacts("describeSarosFamily", label, [], () => SA.describeSarosFamily(facts));
    addFacts("describeSarosFamily", label, [3], () => SA.describeSarosFamily(facts, 3));
    addFacts("describeQuadrantNations", label, [], () => OM.describeQuadrantNations(facts));
    addFacts("describeQuadrantNations", label, [45], () => OM.describeQuadrantNations(facts, 45));
    addFacts("describeWarQuestion", label, [], () => MH.describeWarQuestion(facts));
    addFacts("describeWeatherQuestion", label, [], () => MH.describeWeatherQuestion(facts));
    addFacts("describePriceQuestion", label, [], () => MH.describePriceQuestion(facts));
    [true, false].forEach((allowOuter) => {
      addFacts("mundaneDistribution", label, [allowOuter], () => PA.mundaneDistribution(facts, allowOuter));
    });
    ["solar", "lunar"].forEach((kind) => {
      addFacts("describeEclipse", label, [kind], () => DE.describeEclipse(facts, kind));
      ["by_aspect", "moiety"].forEach((scheme) => {
        addFacts("describeEclipseAfflictions", label, [kind, scheme], () => DE.describeEclipseAfflictions(facts, kind, scheme));
      });
    });
    ["ptolemaic", "modern", undefined].forEach((rulesetKey) => {
      addFacts("describeMundaneVictor", label, [rulesetKey], () => DE.describeMundaneVictor(facts, rulesetKey));
    });
    ["classical", "modern", undefined].forEach((ds) => {
      addFacts("describeChorography", label, [ds], () => CH.describeChorography(facts, ds));
    });
    addChart("describeMundaneFromChart", label, [], () => DE.describeMundaneFromChart(facts.result));
  });
  add("describeMundaneChart", [null], () => DE.describeMundaneChart(null));
  add("describeMundaneChart", [{}], () => DE.describeMundaneChart({}));
  add("describeIngressSkeleton", [null], () => DE.describeIngressSkeleton(null));
  add("describeEclipse", [null, "solar"], () => DE.describeEclipse(null, "solar"));
  add("describeEclipseAfflictions", [null, "lunar", "moiety"], () => DE.describeEclipseAfflictions(null, "lunar", "moiety"));
  add("describeMundaneWeather", [null], () => DE.describeMundaneWeather(null));
  add("describeMundaneSyzygy", [null], () => DE.describeMundaneSyzygy(null));
  add("describeSpecialAxes", [null], () => DE.describeSpecialAxes(null));
  add("mundaneConjunctionIndicator", [null], () => DE.mundaneConjunctionIndicator(null));
  add("describeMundaneVictor", [null], () => DE.describeMundaneVictor(null));
  add("describeChorography", [null], () => CH.describeChorography(null));
  add("sarosNodeType", [{}], () => SA.sarosNodeType({}));
  add("describeSarosFamily", [{}], () => SA.describeSarosFamily({}));
  add("describeQuadrantNations", [null], () => OM.describeQuadrantNations(null));
  add("describeWarQuestion", [null], () => MH.describeWarQuestion(null));
  add("describeWeatherQuestion", [null], () => MH.describeWeatherQuestion(null));
  add("describePriceQuestion", [null], () => MH.describePriceQuestion(null));
  add("mundaneDistribution", [null], () => PA.mundaneDistribution(null));

  // ---- 盘型/格局 ----
  const JONES_SETS = {
    splash: [0, 55, 110, 165, 220, 275, 330],
    bundle: [10, 25, 40, 55, 70, 85, 100],
    bowl: [0, 30, 60, 90, 120, 150],
    bucket: [0, 25, 50, 75, 100, 125, 200],
    sling: [0, 10, 20, 30, 40, 50, 200],
    seesaw: [0, 10, 20, 190, 200, 210],
    locomotive: [0, 30, 60, 195, 210, 240],
    splay: [0, 70, 140, 210, 300],
    twoOnly: [0, 90],
  };
  Object.entries(JONES_SETS).forEach(([label, lons]) => {
    [false, true].forEach((withSling) => {
      add("jonesType", [lons, withSling], () => PA.jonesType(lons, withSling));
    });
  });
  add("jonesType", [[-30, 30, 400.5]], () => PA.jonesType([-30, 30, 400.5]));
  add("jonesType", [[]], () => PA.jonesType([]));
  add("jonesType", [null], () => PA.jonesType(null));

  ["grand_trine", "grand_cross", "t_square", "yod", "kite", "mystic_rectangle", "stellium_sign", "stellium_orb", "grand_sextile", "cradle", "unknown_type"].forEach((t) => {
    add("mundanePatternMeaning", [t], () => PA.mundanePatternMeaning(t));
  });

  // ---- 大合相分期 ----
  const GC_TABLE = JSON.parse(JSON.stringify(GC.GREAT_CONJ_TABLE));
  add("computeConjunctionEras", [GC_TABLE], () => CE.computeConjunctionEras(GC_TABLE));
  add("computeConjunctionEras", [GC_TABLE.slice(0, 1)], () => CE.computeConjunctionEras(GC_TABLE.slice(0, 1)));
  add("computeConjunctionEras", [[]], () => CE.computeConjunctionEras([]));
  add("computeConjunctionEras", [null], () => CE.computeConjunctionEras(null));
  // 元素字段/座数字段/乱序三支。
  add("computeConjunctionEras", [[{ year: 1652, element: "fire", sign: "leo" }, { year: 1603, element: "fire", sign: "sagittarius" }, { year: 1643, element: "water", sign: "pisces" }, { year: 1703, element: "fire", sign: "aries" }]], () =>
    CE.computeConjunctionEras([{ year: 1652, element: "fire", sign: "leo" }, { year: 1603, element: "fire", sign: "sagittarius" }, { year: 1643, element: "water", sign: "pisces" }, { year: 1703, element: "fire", sign: "aries" }]));
  add("computeConjunctionEras", [[{ year: 1, sign: 8 }, { year: 21, sign: 9 }, { year: 41, sign: 9 }, { year: 61, sign: 9 }]], () =>
    CE.computeConjunctionEras([{ year: 1, sign: 8 }, { year: 21, sign: 9 }, { year: 41, sign: 9 }, { year: 61, sign: 9 }]));
  add("computeConjunctionEras", [[{ year: 100, sign: "Cancer" }, { year: 120, sign: "LeO" }, { year: 140, sign: "leo" }, { year: 160, sign: "leo" }]], () =>
    CE.computeConjunctionEras([{ year: 100, sign: "Cancer" }, { year: 120, sign: "LeO" }, { year: 140, sign: "leo" }, { year: 160, sign: "leo" }]));

  const MS_ROWS = [
    { year: -572, month: 3, sign: "cancer", lon: 10.2 }, { year: 1918, month: 7, sign: 3, lon: 25.8 },
    { year: 1993, month: 5, sign: "Cancer", lon: 4.4 }, { year: 2024, month: 12, sign: "gemini", lon: 18.0 },
  ];
  add("detectMarsSaturnCancer", [MS_ROWS], () => CE.detectMarsSaturnCancer(MS_ROWS));
  add("detectMarsSaturnCancer", [[]], () => CE.detectMarsSaturnCancer([]));
  add("detectMarsSaturnCancer", [null], () => CE.detectMarsSaturnCancer(null));

  // ---- 大年与时代 ----
  ["fagan", "lahiri", undefined].forEach((model) => {
    [-500, 1, 1413, 1950, 2024, 3597].forEach((year) => {
      add("ayanamsaAt", [year, model], () => GY.ayanamsaAt(year, model));
    });
    [1413, 2024, 2376, 2600].forEach((year) => {
      add("computeCurrentAge", [year, model], () => GY.computeCurrentAge(year, model));
    });
  });

  // ---- 推运（小限/法达） ----
  SIGNS.SIGN_ORDER.forEach((signKey) => {
    [0, 7, 12, 47].forEach((age) => {
      add("mundaneProfection", [signKey, age], () => PR.mundaneProfection(signKey, age));
    });
  });
  add("mundaneProfection", ["not_a_sign", 3], () => PR.mundaneProfection("not_a_sign", 3));
  add("mundaneProfection", ["aries", -1], () => PR.mundaneProfection("aries", -1));
  add("mundaneProfection", ["aries", null], () => PR.mundaneProfection("aries", null));
  ["day", "night", "bogus"].forEach((sect) => {
    [0, 6, 7, 9, 16, 27, 41, 70, 74, 75, 90].forEach((age) => {
      add("mundaneFirdaria", [sect, age], () => PR.mundaneFirdaria(sect, age));
    });
  });
  add("mundaneFirdaria", ["day", -3], () => PR.mundaneFirdaria("day", -3));
  add("mundaneFirdaria", ["day", null], () => PR.mundaneFirdaria("day", null));

  // ---- 恒星派入境（solunar 纯区段） ----
  SO.SOLUNAR_TYPES.forEach((t) => {
    ["scheme_a", "scheme_b", undefined, "bogus"].forEach((scheme) => {
      add("describeSolunar", [t.key, scheme], () => SO.describeSolunar(t.key, scheme));
    });
  });
  add("describeSolunar", ["bogus", "scheme_a"], () => SO.describeSolunar("bogus", "scheme_a"));

  const HOUSE_TABLE = { 1: { lon: 0, sign: "aries" }, 2: { lon: 30 }, 3: { lon: 60 }, 4: { lon: 90 }, 5: { lon: 120 }, 6: { lon: 150 }, 7: { lon: 180 }, 8: { lon: 210 }, 9: { lon: 240 }, 10: { lon: 270 }, 11: { lon: 300 }, 12: { lon: 330 } };
  [
    [1, 0], [1, 15], [1, 29.9], [6, 150], [6, 175], [10, 270], [10, 285], [12, 355],
  ].forEach(([house, lon]) => {
    add("mundoPositionOf", [{ lon, house }, HOUSE_TABLE], () => SO.mundoPositionOf({ lon, house }, HOUSE_TABLE));
  });
  add("mundoPositionOf", [{ lon: 10 }, HOUSE_TABLE], () => SO.mundoPositionOf({ lon: 10 }, HOUSE_TABLE));
  add("mundoPositionOf", [null, HOUSE_TABLE], () => SO.mundoPositionOf(null, HOUSE_TABLE));
  add("mundoPositionOf", [{ lon: 10, house: 1 }, null], () => SO.mundoPositionOf({ lon: 10, house: 1 }, null));
  add("mundoPositionOf", [{ lon: 10, house: 13 }, HOUSE_TABLE], () => SO.mundoPositionOf({ lon: 10, house: 13 }, HOUSE_TABLE));

  FACT_LIST.forEach(([label, facts]) => {
    [1, 3, 10].forEach((orb) => {
      addFacts("computeAngularity", label, [orb], () => SO.computeAngularity(facts, orb));
      addFacts("isDormantChart", label, [orb], () => SO.isDormantChart(facts, orb));
      addFacts("rulerDeathSignature", label, [orb], () => SO.rulerDeathSignature(facts, orb));
    });
    addFacts("computeAngularity", label, [], () => SO.computeAngularity(facts));
    addFacts("isDormantChart", label, [], () => SO.isDormantChart(facts));
    addFacts("rulerDeathSignature", label, [], () => SO.rulerDeathSignature(facts));
  });
  add("computeAngularity", [null], () => SO.computeAngularity(null));
  add("isDormantChart", [null], () => SO.isDormantChart(null));
  add("rulerDeathSignature", [null], () => SO.rulerDeathSignature(null));

  // ---- 吠陀世运（vedicMundane 纯区段） ----
  ["2024-06-15 12:00:00", "2001-03-20 08:00:00", "1900-12-31 23:59:59", "2026-10-17 00:00:00", "1999-01-01 00:00:00"].forEach((s) => {
    add("varaLordOf", [s], () => VM.varaLordOf(s));
  });
  add("varaLordOf", ["not-a-date"], () => VM.varaLordOf("not-a-date"));
  add("varaLordOf", [null], () => VM.varaLordOf(null));

  const MOON_LONS = [0, 13 + 20 / 60, 26 + 40 / 60, 100.25, 180, 359.9, 133 + 20 / 60 + 0.0001];
  MOON_LONS.forEach((lon) => {
    [365.2425, 360].forEach((yearLen) => {
      add("vimshottariFromMoon", [lon, "2024-06-15", yearLen], () => VM.vimshottariFromMoon(lon, "2024-06-15", yearLen));
    });
  });
  add("vimshottariFromMoon", [40, "2001-03-20", 360], () => VM.vimshottariFromMoon(40, "2001-03-20", 360));
  add("vimshottariFromMoon", [13.3333333, "2024-06-15", undefined], () => VM.vimshottariFromMoon(13.3333333, "2024-06-15", undefined));

  const KP_LONS = [-0.01, 0, 13.3333, 13.3334, 26.6667, 66.6667, 120, 180.5, 240.25, 300, 359.999, 360, 372.1];
  KP_LONS.forEach((lon) => {
    add("kpSubLordAt", [lon], () => VM.kpSubLordAt(lon));
  });

  ["2024-06-15", "2001-03-20", "2026-10-17"].forEach((s) => {
    add("garbhaDeliveryDate", [s], () => VM.garbhaDeliveryDate(s));
  });
  add("garbhaDeliveryDate", ["bad-date"], () => VM.garbhaDeliveryDate("bad-date"));
  add("garbhaDeliveryDate", [null], () => VM.garbhaDeliveryDate(null));

  add("buildSaptaNadi", [], () => VM.buildSaptaNadi());

  SIGNS.SIGN_ORDER.forEach((signKey) => {
    [0, 1, 12, 35].forEach((age) => {
      add("munthaSign", [signKey, age], () => VM.munthaSign(signKey, age));
    });
  });
  add("munthaSign", ["Aries", 3], () => VM.munthaSign("Aries", 3));
  add("munthaSign", ["bogus", 3], () => VM.munthaSign("bogus", 3));
  add("munthaSign", ["aries", -1], () => VM.munthaSign("aries", -1));
  add("munthaSign", ["aries", null], () => VM.munthaSign("aries", null));

  // ---- 原版组件内纯逻辑（判定表 / 盘面要素 / 推运年代分组 / 快照表化） ----
  [-720, -360, -0.0001, 0, 1e-9, 359.999, 360, 372.5, 1000.25].forEach((v) => {
    add("norm360m", [v], () => MC.norm360m(v));
  });

  [[undefined, 2026], ["abc", 2026], [null, 2026], ["1900", 2026], [5000, 2000], [-5000, 2000],
    [1500.7, 1300], [1300, 2200], [2200, 1300], [0, 2026], [-3000, 2026], [3000, 2026], [-3001, 2026]].forEach(([v, dflt]) => {
    add("clampYear", [v, dflt], () => MC.clampYear(v, dflt));
  });

  [2024, 0, -1, 1, -500, -3000, 3000].forEach((y) => {
    add("yearLabel", [y], () => MC.yearLabel(y));
  });

  [[2024, 1, 5], [2024, 12, 31], [-500, 3, 1], [1, 1, 1], [0, 2, 29]].forEach(([y, m, d]) => {
    add("ymd", [y, m, d], () => MC.ymd(y, m, d));
  });

  [-3200, -1300, -1199, -959, 113, 114, 1602, 1603, 2019, 2020, 2025, 2258, 2259, 3000].forEach((y) => {
    add("ageEpochFor", [y], () => MC.ageEpochFor(y));
  });

  MC.AGE_EPOCHS.forEach((_ep, idx) => {
    add("dignities", [idx], () => MC.dignities(idx));
  });
  [12, -1, 100].forEach((idx) => {
    add("dignities", [idx], () => MC.dignities(idx));
  });
  MC.AGE_EPOCHS.forEach((_ep, idx) => {
    add("dignityText", [MC.dignities(idx)], () => MC.dignityText(MC.dignities(idx)));
  });

  // 三合相态：纯/摄/摄大全支。
  const TRIAD_CASES = [
    ["pureFire", [{ sign: "aries" }, { sign: "leo" }, { sign: "sagittarius" }], "fire"],
    ["twoFireOneEarth", [{ sign: "aries" }, { sign: "leo" }, { sign: "taurus" }], "fire"],
    ["oneFireTwoEarth", [{ sign: "aries" }, { sign: "taurus" }, { sign: "capricorn" }], "fire"],
    ["allEarthInFireAge", [{ sign: "taurus" }, { sign: "virgo" }, { sign: "capricorn" }], "fire"],
    ["airMixed", [{ sign: "gemini" }, { sign: "libra" }, { sign: "aquarius" }], "air"],
    ["partialUnknown", [{ sign: "gemini" }, { sign: "unknown" }], "air"],
  ];
  TRIAD_CASES.forEach(([_label, triad, ageEl]) => {
    add("triadPhase", [triad, ageEl], () => MC.triadPhase(triad, ageEl));
  });

  // 时代分组（按 AGE_EPOCHS 归并合相行）。
  add("computeAges", [GC_TABLE], () => MC.computeAges(GC_TABLE));
  add("computeAges", [GC_TABLE.slice(0, 3)], () => MC.computeAges(GC_TABLE.slice(0, 3)));
  add("computeAges", [[]], () => MC.computeAges([]));
  add("computeAges", [null], () => MC.computeAges(null));
  add("computeAges", [[{ year: 1900, month: 1, sign: 1, lon: 5 }, { year: 1901, month: 2, sign: 1, lon: 6 }, { year: 1920, month: 3, sign: 2, lon: 7 }]], () =>
    MC.computeAges([{ year: 1900, month: 1, sign: 1, lon: 5 }, { year: 1901, month: 2, sign: 1, lon: 6 }, { year: 1920, month: 3, sign: 2, lon: 7 }]));

  // 入境盘上升座 → 年主星（盘面要素）。
  CHARTS.forEach(([label, result]) => {
    addChart("ascRuler", label, [], () => MC.ascRuler(result));
  });
  add("ascRuler", [null], () => MC.ascRuler(null));
  add("ascRuler", [{}, {}], () => MC.ascRuler({}));

  // 快照表化（与 [世俗宫义]/[地理分野] 段同源）。
  FACT_LIST.forEach(([label, facts]) => {
    add("formatMundaneHouseTable", [{ __houseRowsOf: label }], () => MC.formatMundaneHouseTable(DE.describeMundaneChart(facts)));
    add("formatMundaneChorographyTable", [{ __choroAxesOf: label }], () => MC.formatMundaneChorographyTable(CH.describeChorography(facts, "modern").axes));
  });
  add("formatMundaneHouseTable", [[]], () => MC.formatMundaneHouseTable([]));
  add("formatMundaneHouseTable", [null], () => MC.formatMundaneHouseTable(null));
  add("formatMundaneChorographyTable", [[]], () => MC.formatMundaneChorographyTable([]));
  add("formatMundaneChorographyTable", [null], () => MC.formatMundaneChorographyTable(null));

  // ---- 地区盘预置数据（原版 regionCharts） ----
  add("allRegions", [], () => REGION.allRegions());
  add("regionCandidates", ["philadelphia_1776"], () => REGION.regionCandidates("philadelphia_1776"));
  add("regionCandidates", ["nope"], () => REGION.regionCandidates("nope"));

  // ---- 大合相参考表逐行（静态表逐行校验；表本身不是函数，按行取用） ----
  GC.GREAT_CONJ_TABLE.forEach((row, i) => {
    add("greatConjTableRow", [i], () => GC.GREAT_CONJ_TABLE[i]);
  });

  return { cases, FACT_LIST };
}

async function main() {
  const meta = mainWrite();
  console.log(`已写出 ${Object.keys(meta.files).length} 个 vendored 文件 → ${OUT_DIR}`);

  const { originals, regions } = await loadAll();
  const { cases } = buildCases(originals, regions);

  meta.factsBasis = "cases 中 {__factsOf:label}/{__chartOf:label} 令牌指向 meta.charts[label]；" +
    "测试侧以 vendored chartFacts.buildFacts 现算 facts（与原版逐字同源），故夹具只存一份盘。";
  meta.charts = {};
  CHARTS.forEach(([label, result]) => { meta.charts[label] = result; });
  const out = { schema: "horosa.mundane-original-source-oracle/1", meta, cases };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(out, null, 1) + "\n");
  const errors = cases.filter((c) => c.expected && c.expected.__error);
  console.log(`已写出 ${FIXTURE}：${cases.length} 例（含 __error ${errors.length} 例）`);
  if (errors.length) {
    errors.slice(0, 12).forEach((c) => console.log(`  ! ${c.fn} ${JSON.stringify(c.args).slice(0, 90)} ${c.expected.__error}`));
  }
}

main().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
