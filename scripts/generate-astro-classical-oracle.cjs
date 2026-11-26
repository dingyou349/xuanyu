// 占星右栏「古典」缺口移植：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   components/astro/{AstroDispositor,AstroDodeca,AstroThemaMundi,AstroDerivedHouses,AstroEminence,AstroKlimata,AstroLifespan}.js
//     ← utils/{dispositorChain,wholeSignRulers,astroClassicalDerived,classicalChartGlobals,safeStorage,storageKeyRegistry,classicalParamSpec}
//     ← divination/{data/{signs,hellenisticData,hellenisticDataExt,hellenisticData.json,dignities,planets,houseMeanings},
//                   engine/{chartFacts,almuten,utils}, lifespan/{lifespanEngine,lifespanData}}
//   本脚本把上述依赖闭包按「正文逐字 + 仅声明变更（import 路径 / require→import / JSX 扩展名）」写入
//   web/src/renderers/astroClassical/，再用 esbuild 直接执行**未改动的原版模块**冻结金标。
//
// 运行：node scripts/generate-astro-classical-oracle.cjs
// 产出：① web/src/renderers/astroClassical/*（vendored）
//      ② web/tests/fixtures/astro-classical-original-source-oracle.json（sha256 + 金标 cases）
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const vm = require("vm");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
const OUT_DIR = path.join(repoRoot, "web", "src", "renderers", "astroClassical");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "astro-classical-original-source-oracle.json");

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

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const HEADER_BEGIN = "/* [vendored-astro-classical]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const eol = (s) => s.replace(/\n/g, "\r\n");

// ─────────────────────────── ① 文件表：正文 + 声明归一化 ───────────────────────────
// ops 逐条声明、可逆向（见 tests/astro-classical-vendored-sha256.test.tsx 逆向回放）。
const FILES = [
  { name: "signs.js", source: "divination/data/signs.js", ops: [] },
  { name: "chartUtils.js", source: "divination/engine/utils.js", ops: [] },
  { name: "houseMeanings.js", source: "divination/data/houseMeanings.js", ops: [] },
  { name: "planets.js", source: "divination/data/planets.js", ops: [] },
  { name: "lifespanData.js", source: "divination/lifespan/lifespanData.js", ops: [] },
  { name: "classicalParamSpec.js", source: "utils/classicalParamSpec.js", ops: [] },
  { name: "storageKeyRegistry.js", source: "utils/storageKeyRegistry.js", ops: [] },
  {
    name: "dispositorChain.js", source: "utils/dispositorChain.js",
    ops: [
      { op: "sub", from: "'../divination/data/signs'", to: "'./signs'", count: 1 },
      { op: "sub", from: "'../divination/engine/utils'", to: "'./chartUtils'", count: 1 },
    ],
  },
  {
    name: "dignities.js", source: "divination/data/dignities.js",
    ops: [],
  },
  {
    name: "almuten.js", source: "divination/engine/almuten.js",
    ops: [
      { op: "sub", from: "'../data/signs'", to: "'./signs'", count: 1 },
      { op: "sub", from: "'../data/dignities'", to: "'./dignities'", count: 1 },
      { op: "sub", from: "'../data/hellenisticData'", to: "'./hellenisticData'", count: 1 },
    ],
  },
  {
    name: "hellenisticData.js", source: "divination/data/hellenisticData.js",
    ops: [],
  },
  {
    name: "chartFacts.js", source: "divination/engine/chartFacts.js",
    ops: [
      { op: "sub", from: "'../data/houseMeanings'", to: "'./houseMeanings'", count: 1 },
      { op: "sub", from: "'../data/signs'", to: "'./signs'", count: 1 },
      { op: "sub", from: "'./utils'", to: "'./chartUtils'", count: 1 },
    ],
  },
  {
    name: "safeStorage.js", source: "utils/safeStorage.js",
    ops: [],
  },
  {
    name: "classicalChartGlobals.js", source: "utils/classicalChartGlobals.js",
    ops: [],
  },
  {
    name: "fortuneChartPrimitives.js", source: "utils/fortuneChartPrimitives.js",
    ops: [{ op: "sub", from: "'../constants/AstroConst'", to: "'./astroConst'", count: 1 }],
  },
  {
    name: "wholeSignRulers.js", source: "utils/wholeSignRulers.js",
    ops: [{ op: "sub", from: "'../constants/AstroConst'", to: "'./astroConst'", count: 1 }],
  },
  {
    name: "astroConst.js", source: "constants/AstroConst.js",
    ops: Array.from({ length: 9 }, (_, i) => ({
      op: "sub", from: `'./AstroColor${i}'`, to: `'./astroColor${i}'`, count: 1,
    })),
  },
  ...Array.from({ length: 9 }, (_, i) => ({
    name: `astroColor${i}.js`, source: `constants/AstroColor${i}.js`, ops: [],
  })),
  {
    name: "astroText.js", source: "constants/AstroText.js",
    ops: [
      { op: "sub", from: "'./AstroConst'", to: "'./astroConst'", count: 1 },
      { op: "sub", from: "'../data/uranianMeanings'", to: "'./uranianMeanings'", count: 1 },
    ],
  },
  {
    name: "uranianMeanings.js", source: "data/uranianMeanings.js",
    ops: [{ op: "sub", from: "'../constants/AstroConst'", to: "'./astroConst'", count: 1 }],
  },
  {
    name: "astroMeaningData.js", source: "components/astro/AstroMeaningData.js",
    ops: [
      { op: "sub", from: "'../../constants/AstroConst'", to: "'./astroConst'", count: 1 },
      { op: "sub", from: "'../../constants/AstroText'", to: "'./astroText'", count: 1 },
    ],
  },
  {
    name: "AstroExtraCommon.jsx", source: "components/astro/AstroExtraCommon.js",
    ops: [
      { op: "sub", from: "'../../constants/AstroText'", to: "'./astroText'", count: 1 },
      { op: "sub", from: "'../../utils/classicalChartGlobals'", to: "'./classicalChartGlobals'", count: 2 },
      { op: "sub", from: "'../../constants/AstroConst'", to: "'./astroConst'", count: 1 },
      { op: "sub", from: "'./AstroMeaningData'", to: "'./astroMeaningData'", count: 1 },
      { op: "sub", from: "'./AstroMeaningPopover'", to: "'./astroMeaningPopover'", count: 1 },
    ],
  },
  {
    name: "astroClassicalDerived.js", source: "utils/astroClassicalDerived.js",
    ops: [
      {
        op: "sub",
        from: "\tconst { SIGNS } = require('../divination/data/signs');\n",
        to: "\t// [mobile-vendored] SIGNS 改用文件顶部 import（原版为函数内运行期 require 局部影子）\n",
        count: 1,
      },
      {
        op: "sub",
        from: "\tconst { termRulerForVariant } = require('../divination/engine/almuten');\n",
        to: "\t// [mobile-vendored] termRulerForVariant 改用文件顶部 import（原版为函数内运行期 require）\n",
        count: 1,
      },
      { op: "sub", from: "'../constants/AstroConst'", to: "'./astroConst'", count: 1 },
      { op: "sub", from: "'../divination/data/signs'", to: "'./signs'", count: 1 },
      { op: "sub", from: "'../divination/data/hellenisticData'", to: "'./hellenisticData'", count: 1 },
      { op: "insertBefore", anchor: "import { KLIMATA, SIGN_CN, PLANET_CN, THEMA_MUNDI, parseSignDegree } from './hellenisticData';\n", text: "import { termRulerForVariant } from './almuten';\n", count: 1 },
    ],
  },
  {
    name: "lifespanEngine.js", source: "divination/lifespan/lifespanEngine.js",
    ops: [
      { op: "sub", from: "'../data/signs'", to: "'./signs'", count: 1 },
      { op: "sub", from: "'../data/dignities'", to: "'./dignities'", count: 1 },
      { op: "sub", from: "'../data/planets'", to: "'./planets'", count: 1 },
      { op: "sub", from: "'../engine/utils'", to: "'./chartUtils'", count: 1 },
      {
        op: "sub",
        from: "\t\t\tconst { termRulerForVariant } = require('../engine/almuten');\n",
        to: "\t\t\t// [mobile-vendored] termRulerForVariant 改用文件顶部 import（原版为函数内运行期 require）\n",
        count: 2,
      },
      {
        op: "sub",
        from: "\t\tconst { classicalGlobalValue } = require('../../utils/classicalChartGlobals');\n",
        to: "\t\t// [mobile-vendored] classicalGlobalValue 改用文件顶部 import（原版为函数内运行期 require）\n",
        count: 2,
      },
      { op: "insertBefore", anchor: "// ---- 几何/相位小工具", text: "import { termRulerForVariant } from './almuten';\n", count: 1 },
      { op: "insertBefore", anchor: "// ---- 几何/相位小工具", text: "import { classicalGlobalValue } from './classicalChartGlobals';\n", count: 1 },
    ],
  },
];

const JSON_FILES = [
  { name: "hellenisticData.json", source: "divination/data/hellenisticData.json" },
  { name: "hellenisticDataExt.json", source: "divination/data/hellenisticDataExt.json" },
];

// 无 antd 的移动端降级实现（非原版逐字副本，单独登记）。
const SHIM_POPOVER = eol(`/* [vendored-astro-classical-shim] mobile 端降级实现（非原版逐字副本）
 * 原版: components/astro/AstroMeaningPopover.js（依赖 antd Popover —— 移动端无 antd 依赖）
 * 语义: 释义总开关为关（移动端恒为关，即原版默认态）时逐字等价于原版（直接返回 node）；
 *       开关为开时原版包 antd Popover，此处降级为不包裹（仅此一处行为差异，已在 fixture 登记）。
 * isMeaningEnabled 与原版同式：flag === 1 || flag === true。
 */
export function isMeaningEnabled(flag){
	return flag === 1 || flag === true;
}

export function wrapWithMeaning(node, enabled, tip){
	if(!enabled || !tip){
		return node;
	}
	return node;   // mobile 降级：无 antd Popover，直接展示原节点（不伪造释义内容）
}
`);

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
      if (n !== op.count) {
        throw new Error(`${label} op#${i} sub 期望 ${op.count} 处 ${JSON.stringify(from)}，实得 ${n}`);
      }
      text = text.split(from).join(to);
    } else if (op.op === "insertBefore") {
      const anchor = eol(op.anchor);
      const inject = eol(op.text);
      const n = occurrences(text, anchor);
      if (n !== op.count) {
        throw new Error(`${label} op#${i} insertBefore 锚点 ${JSON.stringify(anchor)} 期望 ${op.count} 处，实得 ${n}`);
      }
      text = text.split(anchor).join(inject + anchor);
    } else {
      throw new Error(`${label} op#${i} 未知 op ${op.op}`);
    }
  });
  return text;
}

function headerFor(entry, originalSha) {
  const lines = [
    `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
    ` * 原版路径: ${entry.source}`,
    ` * 原版 sha256: ${originalSha}`,
    ` * 归一化 ${entry.ops.length} 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见`,
    ` *   web/tests/fixtures/astro-classical-original-source-oracle.json（meta.files["${entry.name}"].normalizations）`,
    ` * 正文与原版逐字一致；还原校验: web/tests/astro-classical-vendored-sha256.test.tsx`,
    ` */`,
  ];
  return eol(lines.join("\n"));
}

function mainWrite() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const meta = {
    basis: `原版 astrostudyui/src 未改动 JS 经 esbuild 独立执行（见 scripts/generate-astro-classical-oracle.cjs）；` +
      `require→import 处为 ESM 运行期等价改写（模块存在，恒不等价于原版 try/catch 降级路径的更差分支）。`,
    originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
    headerBegin: HEADER_BEGIN,
    bodyMark: BODY_MARK,
    files: {},
    shims: {},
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
      kind: "js",
      originalSha256: originalSha,
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      normalizations: entry.ops.map((op) => (op.op === "sub"
        ? { op: "sub", from: eol(op.from), to: eol(op.to), count: op.count }
        : { op: "insertBefore", anchor: eol(op.anchor), text: eol(op.text), count: op.count })),
    };
  }
  for (const entry of JSON_FILES) {
    const bytes = fs.readFileSync(path.join(SRC, entry.source.split("/").join(path.sep)));
    fs.writeFileSync(path.join(OUT_DIR, entry.name), bytes);
    meta.files[entry.name] = {
      source: entry.source,
      kind: "json",
      originalSha256: sha256(bytes),
      vendoredSha256: sha256(bytes),
      normalizations: [],
    };
  }
  const shimBytes = Buffer.from(SHIM_POPOVER, "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "astroMeaningPopover.jsx"), shimBytes);
  meta.shims["astroMeaningPopover.jsx"] = {
    source: "components/astro/AstroMeaningPopover.js",
    note: "antd 依赖缺失：移动端降级实现（关闭态与原版逐字等价；开启态不包 Popover）。",
    sha256: sha256(shimBytes),
  };
  return meta;
}

// ─────────────────────────── ② 原版金标（esbuild 直执行未改动原版） ───────────────────────────
async function bundleOriginal(entrySource, resolveDir, entryName) {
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
  return bundleOriginal(
    `import * as CD from "./astroClassicalDerived.js";
import * as DC from "./dispositorChain.js";
import * as WR from "./wholeSignRulers.js";
import * as SD from "../divination/data/signs.js";
module.exports = { CD, DC, WR, SD };`,
    path.join(SRC, "utils"), "astroClassicalOriginal",
  );
}

async function loadOriginalLifespan() {
  return bundleOriginal(
    `import * as LF from "./lifespanEngine.js";
import * as AM from "../engine/almuten.js";
import buildFacts from "../engine/chartFacts.js";
module.exports = { LF, AM, buildFacts };`,
    path.join(SRC, "divination", "lifespan"), "astroClassicalLifespanOriginal",
  );
}

function dodecaGoldens(SIGN_ORDER) {
  const src = fs.readFileSync(path.join(SRC, "components", "astro", "AstroDodeca.js"), "utf8");
  // 逐字提取函数体（大括号配平，含原注释不取；只取函数本体，一字不改）。
  const extract = (name) => {
    const at = src.indexOf(`function ${name}(`);
    if (at < 0) throw new Error(`未能从原版 AstroDodeca.js 提取 ${name}`);
    let depth = 0;
    let end = -1;
    for (let i = src.indexOf("{", at); i < src.length; i += 1) {
      if (src[i] === "{") depth += 1;
      else if (src[i] === "}") {
        depth -= 1;
        if (depth === 0) { end = i + 1; break; }
      }
    }
    if (end < 0) throw new Error(`原版 AstroDodeca.js ${name} 大括号不配平`);
    return src.slice(at, end);
  };
  const sandbox = { SIGN_ORDER, result: null };
  vm.createContext(sandbox);
  vm.runInContext(
    `${extract("norm360")}\n${extract("dodecaLon")}\n${extract("signOf")}\nresult = { norm360, dodecaLon, signOf };`,
    sandbox,
  );
  return sandbox.result;
}

// ─────────────────────────── ③ 金标样例 ───────────────────────────
const CHART_DAY = {
  params: { lat: "31n14", hsys: 1 },
  chart: {
    isDiurnal: true,
    objects: [
      { id: "Sun", lon: 135.5, sign: "Leo", signlon: 15.5, house: "House10", selfDignity: ["ruler"], ofSect: true },
      { id: "Moon", lon: 95.2, sign: "Cancer", signlon: 5.2, house: "House9", selfDignity: [], ofSect: false },
      { id: "Mercury", lon: 165.1, sign: "Virgo", signlon: 15.1, house: "House10", selfDignity: ["ruler", "exalt"], ofSect: true },
      { id: "Venus", lon: 200.3, sign: "Libra", signlon: 20.3, house: "House3", selfDignity: ["ruler"], ofSect: true },
      { id: "Mars", lon: 10.4, sign: "Aries", signlon: 10.4, house: "House8", selfDignity: [], ofSect: false },
      { id: "Jupiter", lon: 255.6, sign: "Sagittarius", signlon: 15.6, house: "House2", selfDignity: ["ruler"], ofSect: true },
      { id: "Saturn", lon: 285.7, sign: "Capricorn", signlon: 15.7, house: "House4", selfDignity: ["ruler"], ofSect: true },
      { id: "Pars Fortuna", lon: 100.0, sign: "Cancer", signlon: 10.0, house: "House1" },
      { id: "Asc", lon: 120, sign: "Leo", signlon: 0, house: "House1" },
    ],
    angles: [{ id: "Asc", lon: 120 }, { id: "MC", lon: 210 }],
    aspects: {
      normalAsp: {
        Sun: { Exact: [{ id: "Jupiter", asp: 120 }] },
        Jupiter: { Exact: [{ id: "Sun", asp: 120 }] },
        Moon: { Applicative: [{ id: "Venus", asp: 60 }] },
      },
    },
  },
  lots: [{ id: "Pars Spirit", lon: 250, sign: "Sagittarius", signlon: 10, house: "House2" }],
};

const CHART_NIGHT = {
  params: { lat: "39s55", hsys: 3 },
  chart: {
    isDiurnal: false,
    objects: [
      { id: "Sun", lon: 300.2, sign: "Aquarius", signlon: 0.2, house: "House4", selfDignity: ["exile"] },
      { id: "Moon", lon: 20.7, sign: "Aries", signlon: 20.7, house: "House7", selfDignity: ["exalt"], ofSect: true },
      { id: "Mercury", lon: 310.9, sign: "Aquarius", signlon: 10.9, house: "House5", selfDignity: ["face"] },
      { id: "Venus", lon: 340.1, sign: "Pisces", signlon: 10.1, house: "House7", selfDignity: ["exalt"], ofSect: true },
      { id: "Mars", lon: 260.4, sign: "Sagittarius", signlon: 20.4, house: "House1", selfDignity: ["face"], ofSect: true },
      { id: "Jupiter", lon: 130.8, sign: "Leo", signlon: 10.8, house: "House11", selfDignity: [] },
      { id: "Saturn", lon: 190.3, sign: "Libra", signlon: 10.3, house: "House3", selfDignity: ["exalt"] },
      { id: "Asc", lon: 255, sign: "Sagittarius", signlon: 15, house: "House1" },
    ],
    angles: [{ id: "Asc", lon: 255 }, { id: "MC", lon: 345 }],
  },
  lots: [],
};

const CHART_SPARSE = {
  params: {},
  chart: {
    isDiurnal: true,
    objects: [
      { id: "Sun", lon: 5, sign: "Aries", signlon: 5, house: "House12" },
      { id: "Moon", lon: 6, sign: "Aries", signlon: 6, house: "House12" },
    ],
    angles: [],
  },
};

function buildCases(CD, DC, WR, AM, LF, buildFacts, dodeca) {
  const cases = [];
  const add = (fn, payload, invoke) => {
    let expected;
    try {
      expected = invoke();
      expected = expected === undefined ? null : JSON.parse(JSON.stringify(expected));
    } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ fn, ...payload, expected });
  };

  const OBJECT_SETS = {
    rich: [
      { id: "Sun", sign: "Leo", house: "House1" },
      { id: "Moon", sign: "Cancer", house: "House2" },
      { id: "Mercury", sign: "Virgo", house: "House3" },
      { id: "Venus", sign: "Libra", house: "House4" },
      { id: "Mars", sign: "Aries", house: "House5" },
      { id: "Jupiter", sign: "Sagittarius", house: "House6" },
      { id: "Saturn", sign: "Capricorn", house: "House7" },
    ],
    loop: [
      { id: "Sun", lon: 15, house: "House1" },
      { id: "Moon", lon: 45, house: "House2" },
      { id: "Mercury", lon: 75, house: "House3" },
      { id: "Venus", lon: 105, house: "House4" },
      { id: "Mars", lon: 135, house: "House5" },
      { id: "Jupiter", lon: 165, house: "House6" },
      { id: "Saturn", lon: 195, house: "House7" },
    ],
    partial: [
      { id: "Sun", sign: "Taurus" },
      { id: "Moon", sign: "Scorpio" },
      { id: "Mars", sign: "Scorpio" },
      { id: "Venus", sign: "Taurus" },
    ],
  };
  Object.entries(OBJECT_SETS).forEach(([label, objects]) => {
    add("computeDispositors", { label, objects }, () => {
      const res = DC.computeDispositors(objects);
      return { ...res, finals: [...res.finals] };   // Set → 数组（JSON 可序列化，与测试同式）
    });
  });

  [["day", CHART_DAY], ["night", CHART_NIGHT], ["sparse", CHART_SPARSE]].forEach(([label, chartObj]) => {
    add("computeEminence", { label, chart: chartObj }, () => CD.computeEminence(chartObj));
    add("computePredominator:default", { label, chart: chartObj }, () => CD.computePredominator(chartObj, {}));
  });
  add("computePredominator:dynamical", { label: "day", chart: CHART_DAY }, () => CD.computePredominator(CHART_DAY, {
    busyPlaces: [1, 4, 5, 7, 10, 11], dynamicalDivisions: 1, domicileMasterMethod: "bound",
    termsVariant: 3, geminiBoundEmended: 0,
  }));
  add("computePredominator:night-bound", { label: "night", chart: CHART_NIGHT }, () => CD.computePredominator(CHART_NIGHT, {
    busyPlaces: [1, 4, 7, 10], dynamicalDivisions: 0, domicileMasterMethod: "bound", termsVariant: 1,
  }));
  add("computePredominator:night-default", { label: "night", chart: CHART_NIGHT }, () => CD.computePredominator(CHART_NIGHT, undefined));

  add("computeSevenRays:equal", { label: "day", chart: CHART_DAY, weighting: "equal" }, () => CD.computeSevenRays(CHART_DAY, "equal"));
  add("computeSevenRays:weighted", { label: "night", chart: CHART_NIGHT, weighting: "weighted" }, () => CD.computeSevenRays(CHART_NIGHT, "weighted"));

  [["day", CHART_DAY], ["night", CHART_NIGHT]].forEach(([label, chartObj]) => {
    [1, 4].forEach((base) => {
      add("deriveDerivedHouseRows", { label, chart: chartObj, base }, () => CD.deriveDerivedHouseRows(chartObj, base));
    });
    add("buildWholeSignRulerRows", { label, chart: chartObj }, () => WR.buildWholeSignRulerRows(chartObj));
    add("buildHouseSystemRulerRows", { label, chart: chartObj }, () => WR.buildHouseSystemRulerRows(chartObj));
    add("resolveHouseSystem", { label, chart: chartObj }, () => WR.resolveHouseSystem(chartObj, null));
  });
  add("resolveHouseSystem:fields", { label: "day", chart: CHART_DAY, fieldsHsys: 2 }, () => WR.resolveHouseSystem(CHART_DAY, { hsys: { value: 2 } }));

  add("buildBands", {}, () => CD.buildBands());
  [0, 23.85, 31.2, 51.5, -33.9, 66.6].forEach((lat) => {
    add("obliqueAscensions", { lat }, () => CD.obliqueAscensions(lat));
    add("currentBandIndex", { lat }, () => CD.currentBandIndex(CD.buildBands(), lat));
  });
  ["31n14", "26s04", "48.53", "abc", ""].forEach((raw) => {
    add("parseLat", { raw }, () => CD.parseLat(raw));
  });
  add("readLatDeg:params", { label: "day", chart: CHART_DAY }, () => CD.readLatDeg(CHART_DAY, null));
  add("readLatDeg:fields", { label: "none", raw: "31n14" }, () => CD.readLatDeg({ params: {} }, { lat: { value: "31n14" } }));
  add("toSiderealHour", { asc: 34.564 }, () => CD.toSiderealHour(34.564));
  add("themaPositions", {}, () => CD.themaPositions());

  const DODECA_LONS = [
    -0.1, 0, 0.5, 15, 29.999, 30, 59.999, 90.25, 120, 165.5, 179.999, 180,
    210.75, 240, 270.5, 300, 330.25, 359.999, 360, 372.5, -12.5,
    // 面板级测试所用真实盘黄经（CHART_DAY/CHART_NIGHT 全对象），供面板断言直接引金标。
    135.5, 95.2, 165.1, 200.3, 10.4, 255.6, 285.7, 100.0, 210,
    300.2, 20.7, 310.9, 340.1, 260.4, 130.8, 190.3, 255,
  ];
  // 一级与二级十二分度落点也须有金标（面板「再12分度」列据此对表）。
  const dodecaLonSet = new Set();
  DODECA_LONS.forEach((lon) => {
    dodecaLonSet.add(lon);
    const d1 = dodeca.dodecaLon(lon);
    dodecaLonSet.add(d1);
    dodecaLonSet.add(dodeca.dodecaLon(d1));
  });
  [...dodecaLonSet].forEach((lon) => {
    add("dodecaLon", { lon }, () => dodeca.dodecaLon(lon));
    add("dodecaSignOf", { lon }, () => dodeca.signOf(lon));
  });

  [0, 1, 2, 3, 4].forEach((tv) => {
    [0, 5, 14, 17, 25, 29].forEach((degInSign) => {
      add("termRulerForVariant", { lon: 90 + degInSign, termsVariant: tv, isDiurnal: true }, () => AM.termRulerForVariant(90 + degInSign, { termsVariant: tv, isDiurnal: true }));
      add("termRulerForVariant", { lon: 90 + degInSign, termsVariant: tv, isDiurnal: false }, () => AM.termRulerForVariant(90 + degInSign, { termsVariant: tv, isDiurnal: false }));
    });
  });

  ["ptolemy", "alcabitius", "dorotheus"].forEach((method) => {
    add("buildFacts", { label: "day", chart: CHART_DAY, method }, () => buildFacts(CHART_DAY, {}));
    add("runLifespan", { label: "day", chart: CHART_DAY, method }, () => LF.runLifespan(buildFacts(CHART_DAY, {}), { method }));
    add("runLifespan", { label: "night", chart: CHART_NIGHT, method }, () => LF.runLifespan(buildFacts(CHART_NIGHT, {}), { method }));
  });
  add("buildFacts:solarOrbs", { label: "day", chart: CHART_DAY, opts: { cazimiOrb: 1, combustOrb: 5, underBeamsOrb: 15 } }, () => buildFacts(CHART_DAY, { cazimiOrb: 1, combustOrb: 5, underBeamsOrb: 15 }));
  return cases;
}

async function main() {
  const meta = mainWrite();
  console.log(`已写出 ${Object.keys(meta.files).length} 个 vendored 文件 → ${OUT_DIR}`);

  const { CD, DC, WR, SD } = await loadOriginals();
  const { LF, AM, buildFacts } = await loadOriginalLifespan();
  const dodeca = dodecaGoldens(SD.SIGN_ORDER);
  const cases = buildCases(CD, DC, WR, AM, LF, buildFacts, dodeca);

  const out = { schema: "horosa.astro-classical-original-source-oracle/1", meta, cases };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(out, null, 1) + "\n");
  const errors = cases.filter((c) => c.expected && c.expected.__error);
  console.log(`已写出 ${FIXTURE}：${cases.length} 例（含 __error ${errors.length} 例）`);
  if (errors.length) {
    errors.slice(0, 8).forEach((c) => console.log(`  ! ${c.fn} ${JSON.stringify(c.label || c.lon)} ${c.expected.__error}`));
  }
}

main().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
