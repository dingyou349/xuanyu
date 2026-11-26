// 汉堡/宇宙生物学「图形星历」(Graphic Ephemeris) + 「太阳弧生命图」(Lebensdiagramm) 移植金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   components/germany/UranianGraphicEphemeris.js —— 纯前端折叠逻辑（fold / 行运 series 断段 /
//   月份竖网格 / 字形标签避让 vspread / 生命图采样 0..90 步长 0.5 / 聚焦因子交点 hits）。
//   行运逐日黄经来自后端 /astroextra/ephemeris 的 dailyPositions（Swiss Ephemeris 实算）。
//
// 本脚本（模式同 generate-*-oracle.cjs / generate-babylon-election-oracle.cjs）：
//   ① 从**未改动的原版文件**逐字提取纯函数段（fold / fv / fmt / fieldsToBase / paramsReady /
//      NATAL_LINE_IDS / natalLines / DEFAULT_PLANETS / GEPHEM_PLANET_TONE / planetName / toneOf）
//      与 render()/renderLife() 内的数据派生块（行运 series 块 / 生命图 series+hits 块），
//      以 new Function 注入原版依赖（AstroConst / AstroText 经 esbuild 独立执行原版模块取得）后直执行；
//   ② 冻结金标 ≥60 例：fold / fieldsToBase / paramsReady / natalLines / planetName / toneOf /
//      行运视图（series 断段 · 月份轴 · Y 刻度 · 标签避让）/ 生命图视图（采样 · 速率 · 交点 hits）。
//
// 行运输入（rows）＝原版 Python `/astroextra/ephemeris` 的**实算** dailyPositions
//   （web/tests/fixtures/astroextra-original-source-oracle.json，本脚本只做「真值输入 + 抽稀/挖空」，
//    不产生任何自造黄经；gap 用例仅在真实行上删除个别行星键，专测断段条件）。
// 落盘：web/tests/fixtures/uranian-gephem-original-source-oracle.json
//
// 运行：node scripts/generate-uranian-gephem-oracle.cjs
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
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
const COMPONENT_REL = "components/germany/UranianGraphicEphemeris.js";
const ASTROEXTRA_FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "astroextra-original-source-oracle.json");
const OUT_FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "uranian-gephem-original-source-oracle.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const jsonify = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

// ─────────────────────── ① 逐字提取原版纯函数段 ───────────────────────
const raw = fs.readFileSync(path.join(SRC, COMPONENT_REL.split("/").join(path.sep)), "utf8");
const src = raw.replace(/\r\n/g, "\n");
const originalSha = sha256(Buffer.from(raw, "utf8"));

/** 语句级提取：从 anchor 起按括号配平扫到顶层 ';'（原版该语句内无含括号的字符串字面量）。 */
function extractStatement(text, anchor, label) {
  const at = text.indexOf(anchor);
  if (at < 0) throw new Error(`${label}: 起始锚未找到 ${JSON.stringify(anchor)}`);
  let depth = 0;
  for (let i = at; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "{" || ch === "(" || ch === "[") depth += 1;
    else if (ch === "}" || ch === ")" || ch === "]") depth -= 1;
    else if (ch === ";" && depth === 0) return text.slice(at, i + 1);
  }
  throw new Error(`${label}: 语句未闭合`);
}

/** 函数级提取：行首 `function NAME(` 起大括号配平（同 acg parity 测试的提取口径）。 */
function extractFunctionText(text, name) {
  const lines = text.split("\n");
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?function ${name}\\s*\\(`).test(lines[i])) { start = i; break; }
  }
  if (start < 0) throw new Error(`${name}: 函数未找到`);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0 && i > start) return lines.slice(start, i + 1).join("\n");
  }
  throw new Error(`${name}: 未闭合`);
}

/** 区间切片：start 锚到 end 锚（含 end 锚），end 锚只取 start 之后的首次出现。 */
function sliceBetween(text, startAnchor, endAnchor, label) {
  const at = text.indexOf(startAnchor);
  if (at < 0) throw new Error(`${label}: start 锚未找到`);
  const end = text.indexOf(endAnchor, at);
  if (end < 0) throw new Error(`${label}: end 锚未找到`);
  return text.slice(at, end + endAnchor.length);
}

const EXTRACTED = {
  fold: extractStatement(src, "const fold = (lon, base) =>", "fold"),
  fv: extractStatement(src, "const fv = (fields, key)", "fv"),
  fmt: extractStatement(src, "const fmt = (val, pattern)", "fmt"),
  fieldsToBase: extractFunctionText(src, "fieldsToBase"),
  paramsReady: extractFunctionText(src, "paramsReady"),
  NATAL_LINE_IDS: extractStatement(src, "const NATAL_LINE_IDS = new Set([", "NATAL_LINE_IDS"),
  natalLines: extractFunctionText(src, "natalLines"),
  DEFAULT_PLANETS: extractStatement(src, "const DEFAULT_PLANETS = [", "DEFAULT_PLANETS"),
  GEPHEM_PLANET_TONE: extractStatement(src, "const GEPHEM_PLANET_TONE = {", "GEPHEM_PLANET_TONE"),
  planetName: extractFunctionText(src, "planetName"),
  toneOf: extractFunctionText(src, "toneOf"),
  transitView: sliceBetween(
    src,
    "const plotW = W - mL - mR, plotH = H - mT - mB;\n\t\tconst n = rows.length;",
    "const traLabels = vspread(series.filter((s) => s.endY != null).map((s) => ({ id: s.pid, y: s.endY, color: s.color })), 18, mT + 2, mT + plotH - 2);",
    "transitView",
  ),
  lifeView: sliceBetween(
    src,
    "const rate = SA_RATE[this.state.lifeRate] || SA_RATE.naibod;",
    "const traX = mL + plotW + 32;\n",
    "lifeView",
  ),
};

// 原版 AstroConst / AstroText（esbuild 独立执行未改动模块，仅供提取段注入真值依赖）
async function loadOriginalModule(entry) {
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: SRC, sourcefile: "gephem-oracle-entry.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(repoRoot, "web", "node_modules")],
    logLevel: "silent",
  });
  const outPath = path.join(SRC, "__gephem_oracle_probe.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

async function main() {
  const { C: AstroConst, T: AstroText } = await loadOriginalModule(`
import * as C from "./constants/AstroConst";
import * as T from "./constants/AstroText";
module.exports = { C, T };
`);

  // 原版 utils/uranianDial.js 的 SA_RATE（生命图三速率唯一真值源）
  const dialRaw = fs.readFileSync(path.join(SRC, "utils", "uranianDial.js"), "utf8");
  const saRateText = extractStatement(dialRaw.replace(/\r\n/g, "\n"), "export const SA_RATE = {", "SA_RATE");
  const SA_RATE = new Function(`${saRateText.replace("export const", "const")}; return SA_RATE;`)();

  // ── 纯函数执行环境（提取文本逐字执行；仅注入原版依赖对象）──
  const pure = new Function(
    "AstroConst", "AstroText",
    [
      EXTRACTED.fold, EXTRACTED.fv, EXTRACTED.fmt, EXTRACTED.fieldsToBase, EXTRACTED.paramsReady,
      EXTRACTED.NATAL_LINE_IDS, EXTRACTED.natalLines, EXTRACTED.DEFAULT_PLANETS,
      EXTRACTED.GEPHEM_PLANET_TONE, EXTRACTED.planetName, EXTRACTED.toneOf,
      "return { fold, fv, fmt, fieldsToBase, paramsReady, natalLines, DEFAULT_PLANETS, GEPHEM_PLANET_TONE, planetName, toneOf };",
    ].join("\n"),
  )(AstroConst, AstroText);

  // ── 行运视图块：注入 rows/planets/base/nat/几何参量/toneOf（softTone 由块内自带）──
  const transitFactory = new Function(
    "rows", "planets", "base", "nat", "mL", "mR", "mT", "mB", "W", "H", "fold", "toneOf",
    `${EXTRACTED.transitView}\nreturn { n, xAt, yAt, series, monthMarks, yTicks, natLabels, traLabels };`,
  );
  // ── 生命图视图块：`this` 绑定 {state:{lifeRate,lifeFocus}}（提取文本原样引用 this.state.*）──
  const lifeFactory = new Function(
    "nat", "base", "mL", "mR", "mT", "mB", "W", "H", "SA_RATE", "fold", "toneOf", "soft",
    `return function(){\n${EXTRACTED.lifeView}\nreturn { rate, MAX_AGE, series, focus, hits, yTicks, ageTicks, natLabels, traLabels, natX, traX }; };`,
  );

  const projectTransit = (v) => jsonify({
    n: v.n, series: v.series, monthMarks: v.monthMarks, yTicks: v.yTicks,
    natLabels: v.natLabels, traLabels: v.traLabels,
  });
  const projectLife = (v) => jsonify({
    rate: v.rate, series: v.series, focus: v.focus, hits: v.hits,
    yTicks: v.yTicks, ageTicks: v.ageTicks, natLabels: v.natLabels, traLabels: v.traLabels,
    natX: v.natX, traX: v.traX,
  });

  // ─────────────────────── ② 输入真值：原版 Python dailyPositions ───────────────────────
  const astroextra = JSON.parse(fs.readFileSync(ASTROEXTRA_FIXTURE, "utf8"));
  const real61 = astroextra.ephemeris.cases[0].data.dailyPositions;
  const real370 = astroextra.ephemeris.cases[6].data.dailyPositions;
  if (!Array.isArray(real61) || real61.length !== 61) throw new Error("astroextra case0 逐日行数不为 61");
  if (!Array.isArray(real370) || real370.length !== 370) throw new Error("astroextra case6 逐日行数不为 370");
  // gap 用例：真实行上挖空（不造数）——Mars 第 10..14 天删键、Uranus 全删键（专测 series 断段/缺段）
  const realGap = real61.slice(0, 40).map((row, i) => {
    const positions = { ...row.positions };
    if (i >= 10 && i <= 14) delete positions.Mars;
    delete positions.Uranus;
    return { ...row, positions };
  });

  const ROWSETS = {
    real2024q1: jsonify(real61),
    real370: jsonify(real370),
    realGap: jsonify(realGap),
  };

  // ─────────────────────── ③ 本命线输入（原版 natalLines 直执行取真值） ───────────────────────
  const CHARTS = {
    cFull: {
      chart: {
        objects: [
          { id: "Sun", lon: 45.25 }, { id: "Moon", lon: 135.5 }, { id: "Mercury", lon: 10.1 },
          { id: "Venus", lon: 300.7 }, { id: "Mars", lon: 195.2 }, { id: "Jupiter", lon: 200.1 },
          { id: "Saturn", lon: 12.3 }, { id: "Uranus", lon: 55.4 }, { id: "Neptune", lon: 330.9 },
          { id: "Pluto", lon: 210.5 }, { id: "North Node", lon: 60.25 }, { id: "South Node", lon: 240.25 },
          { id: "Cupido", lon: 15 }, { id: "Zzz", lon: 1 },
        ],
        angles: [{ id: "Asc", lon: 12.5 }, { id: "MC", lon: 282.5 }, { id: "Sun", lon: 45.25 }],
      },
    },
    cMin: { objects: [{ id: "Sun", lon: 359.5 }, { id: "Moon", lon: 0.4 }], angles: [{ id: "Asc", lon: 100 }] },
    cEmpty: { objects: [], angles: [] },
    cAries: { objects: [{ id: "AriesPoint", lon: 0 }, { id: "Sun", lon: 90 }], angles: [] },
  };
  const NATAL_SETS = {};
  for (const [name, root] of Object.entries(CHARTS)) NATAL_SETS[name] = jsonify(pure.natalLines(root));

  const GEOMS = { gMain: { W: 980, H: 640, mL: 46, mR: 84, mT: 14, mB: 30 } };

  // ─────────────────────── ④ 用例 ───────────────────────
  const cases = [];
  const add = (mod, fn, args, invoke) => {
    let expected;
    try { expected = jsonify(invoke()); } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ module: mod, fn, args: jsonify(args), expected });
  };

  // ── fold ──
  const FOLD_BASES = [90, 45, 22.5];
  const FOLD_LONS = [0, 15.5, 89.9, 90, 123.456, 179.5, 180, 270, 359.999, 360, 720.25, -12.3, 45.678, 1e-6];
  FOLD_LONS.forEach((lon) => FOLD_BASES.forEach((base) => add("fold", "fold", [lon, base], () => pure.fold(lon, base))));

  // ── paramsReady ──
  [
    { date: "1990/05/18", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24" },
    { date: "1990/05/18", time: "12:00:00", zone: "+08:00", lat: "", lon: "116e24" },
    { date: "1990/05/18", time: "12:00:00", zone: "+08:00", lon: "116e24" },
    { date: "1990/05/18", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 },
    { date: "1990/05/18", time: "12:00:00", zone: "+08:00", lat: null, lon: undefined },
  ].forEach((p) => add("paramsReady", "paramsReady", [p], () => pure.paramsReady(p)));
  add("paramsReady", "paramsReady", [null], () => pure.paramsReady(null));

  // ── fieldsToBase（moment 形字段包；date/time 仅暴露 format，与组件调用面一致）──
  // 冻结面为「plain 值 + raw 标记」（fixture 可逐例重建出同形字段包；函数不可 JSON 化）。
  const FIELD_PACKS = {
    full: { raw: false, plain: { date: "1990/05/18", time: "12:34:56", zone: "+08:00", lat: "39n54", lon: "116e24", gpsLat: "39n54", gpsLon: "116e24", hsys: 1, zodiacal: 0, siderealAyanamsa: "" } },
    noZone: { raw: false, plain: { date: "2026/10/18", time: "00:00:00", lat: 39.9, lon: 116.4 } },
    plainStrings: { raw: true, plain: { date: "2000/01/02", time: "06:07:08", zone: "-05:00", lat: "40n42", lon: "74w00", zodiacal: "Sidereal" } },
  };
  // 与消费端同式的字段包重建：date/time → {value:{format}}（format 恒回 plain 值）；raw → 字面值。
  const rehydrateFields = (pack) => {
    const out = {};
    for (const [key, value] of Object.entries(pack.plain)) {
      out[key] = pack.raw || (key !== "date" && key !== "time")
        ? { value }
        : { value: { format: () => value } };
    }
    return out;
  };
  Object.entries(FIELD_PACKS).forEach(([label, pack]) => {
    const fields = rehydrateFields(pack);
    add("fieldsToBase", "fieldsToBase", [label], () => pure.fieldsToBase(fields));
  });
  add("fieldsToBase", "fieldsToBase", [null], () => pure.fieldsToBase(null));

  // ── natalLines ──
  Object.keys(CHARTS).forEach((name) => add("natalLines", "natalLines", [CHARTS[name], name], () => pure.natalLines(CHARTS[name])));
  add("natalLines", "natalLines", [null], () => pure.natalLines(null));

  // ── DEFAULT_PLANETS / GEPHEM_PLANET_TONE（常量冻结）──
  add("const", "DEFAULT_PLANETS", [], () => pure.DEFAULT_PLANETS);
  add("const", "GEPHEM_PLANET_TONE", [], () => pure.GEPHEM_PLANET_TONE);

  // ── planetName / toneOf ──
  ["Sun", "Moon", "Pluto", "AriesPoint", "North Node", "Cupido", "Asc", "Zzz"].forEach((id) => {
    add("planetName", "planetName", [id], () => pure.planetName(id));
  });
  ["Sun", "Moon", "Mars", "AriesPoint", "Asc", "Cupido", "Zzz"].forEach((id) => {
    add("toneOf", "toneOf", [id, "var(--horosa-text-soft)"], () => pure.toneOf(id, "var(--horosa-text-soft)"));
    add("toneOf", "toneOf", [id], () => pure.toneOf(id));
  });

  // ── 行运视图（series 断段 / 月份轴 / Y 刻度 / 字形避让）──
  const SOFT = "var(--horosa-text-soft)";
  const DEFAULT7 = ["Sun", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
  const runTransit = (rowset, planets, base, natSet) => {
    const g = GEOMS.gMain;
    const view = transitFactory(ROWSETS[rowset], planets, base, NATAL_SETS[natSet], g.mL, g.mR, g.mT, g.mB, g.W, g.H, pure.fold, pure.toneOf);
    return projectTransit(view);
  };
  const transitArgs = (rowset, planets, base, natSet) => ({ rowset, planets, base, natSet, geom: "gMain" });
  ["real2024q1", "real370"].forEach((rowset) => {
    DEFAULT7.forEach((pid) => {
      add("transitView", "computeTransitView", transitArgs(rowset, [pid], 90, "cFull"), () => runTransit(rowset, [pid], 90, "cFull"));
      add("transitView", "computeTransitView", transitArgs(rowset, [pid], 45, "cFull"), () => runTransit(rowset, [pid], 45, "cFull"));
      add("transitView", "computeTransitView", transitArgs(rowset, [pid], 22.5, "cFull"), () => runTransit(rowset, [pid], 22.5, "cFull"));
    });
    add("transitView", "computeTransitView", transitArgs(rowset, ["Moon"], 90, "cMin"), () => runTransit(rowset, ["Moon"], 90, "cMin"));
    add("transitView", "computeTransitView", transitArgs(rowset, DEFAULT7, 90, "cFull"), () => runTransit(rowset, DEFAULT7, 90, "cFull"));
  });
  add("transitView", "computeTransitView", transitArgs("realGap", ["Mars", "Uranus", "Moon", "Sun"], 90, "cFull"), () => runTransit("realGap", ["Mars", "Uranus", "Moon", "Sun"], 90, "cFull"));
  add("transitView", "computeTransitView", transitArgs("realGap", ["Mars", "Uranus", "Moon", "Sun"], 45, "cFull"), () => runTransit("realGap", ["Mars", "Uranus", "Moon", "Sun"], 45, "cFull"));
  add("transitView", "computeTransitView", transitArgs("realGap", ["Mars", "Uranus", "Moon", "Sun"], 22.5, "cFull"), () => runTransit("realGap", ["Mars", "Uranus", "Moon", "Sun"], 22.5, "cFull"));
  add("transitView", "computeTransitView", transitArgs("real2024q1", ["Sun"], 90, "cEmpty"), () => runTransit("real2024q1", ["Sun"], 90, "cEmpty"));

  // ── 生命图视图（采样 0..90 步长 0.5 / 速率三选一 / 聚焦 hits）──
  const LIFE_BASES = [90, 45, 22.5];
  const LIFE_RATES = ["naibod", "cardan", "oneDeg"];
  const runLife = (natSet, base, lifeRate, lifeFocus) => {
    const g = GEOMS.gMain;
    const run = lifeFactory(NATAL_SETS[natSet], base, g.mL, g.mR, g.mT, g.mB, g.W, g.H, SA_RATE, pure.fold, pure.toneOf, SOFT);
    const view = run.call({ state: { lifeRate, lifeFocus } });
    return projectLife(view);
  };
  const lifeArgs = (natSet, base, lifeRate, lifeFocus) => ({ natSet, base, lifeRate, lifeFocus, geom: "gMain" });
  LIFE_BASES.forEach((base) => LIFE_RATES.forEach((rate) => {
    add("lifeView", "computeLifeView", lifeArgs("cFull", base, rate, "Sun"), () => runLife("cFull", base, rate, "Sun"));
  }));
  [[90, "naibod"], [45, "cardan"], [22.5, "oneDeg"]].forEach(([base, rate]) => {
    add("lifeView", "computeLifeView", lifeArgs("cMin", base, rate, "Moon"), () => runLife("cMin", base, rate, "Moon"));
    add("lifeView", "computeLifeView", lifeArgs("cEmpty", base, rate, "Sun"), () => runLife("cEmpty", base, rate, "Sun"));
  });
  add("lifeView", "computeLifeView", lifeArgs("cFull", 90, "naibod", "Moon"), () => runLife("cFull", 90, "naibod", "Moon"));
  add("lifeView", "computeLifeView", lifeArgs("cFull", 90, "naibod", "AriesPoint"), () => runLife("cFull", 90, "naibod", "AriesPoint"));
  add("lifeView", "computeLifeView", lifeArgs("cFull", 90, "naibod", "NoSuchPoint"), () => runLife("cFull", 90, "naibod", "NoSuchPoint"));

  // ─────────────────────── ⑤ 落盘 ───────────────────────
  const out = {
    schema: "uranian-gephem-original-source-oracle/v1",
    meta: {
      basis: "原版 astrostudyui/src/components/germany/UranianGraphicEphemeris.js **未改动文本**经逐字提取（fold / fieldsToBase / paramsReady / natalLines / planetName / toneOf / render()与renderLife()数据派生块）后直执行；依赖 AstroConst/AstroText 由 esbuild 独立执行原版 constants 模块取得，SA_RATE 取原版 utils/uranianDial.js。行运输入 rows 为原版 Python /astroextra/ephemeris 的实算 dailyPositions（astroextra-original-source-oracle.json）；REALGAP 仅在真实行上删键（不造数）。",
      originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
      originalFile: COMPONENT_REL,
      originalSha256: originalSha,
      astroextraFixture: "web/tests/fixtures/astroextra-original-source-oracle.json",
      rowsetSha256: Object.fromEntries(Object.entries(ROWSETS).map(([k, v]) => [k, sha256(Buffer.from(JSON.stringify(v), "utf8"))])),
      extracted: Object.fromEntries(Object.entries(EXTRACTED).map(([k, v]) => [k, { sha256: sha256(Buffer.from(v, "utf8")), text: v }])),
      saRate: { text: saRateText, sha256: sha256(Buffer.from(saRateText, "utf8")), value: SA_RATE, source: "utils/uranianDial.js" },
      soft: SOFT,
      geom: GEOMS,
      caseCount: cases.length,
      realOriginalText: true,
      testFile: "web/tests/uranian-gephem-original-source-parity.test.ts",
    },
    rowsets: ROWSETS,
    fieldPacks: FIELD_PACKS,
    charts: jsonify(CHARTS),
    natalSets: NATAL_SETS,
    cases,
  };
  fs.writeFileSync(OUT_FIXTURE, JSON.stringify(out));
  const byModule = {};
  cases.forEach((c) => { byModule[c.module] = (byModule[c.module] || 0) + 1; });
  console.log("URANIAN-GEPHEM", cases.length, "cases", JSON.stringify(byModule));
  console.log("fixture bytes:", fs.statSync(OUT_FIXTURE).size);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
