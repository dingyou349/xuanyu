/**
 * 生成「占星主限法」AI 快照金标（oracle）—— **直接执行星阙原版源码**，不重写逻辑（task-19）。
 *
 * 用法（仓库根）：node scripts/ai-oracle/gen-primary-oracle.mjs
 *
 * 通道：行区间通道 —— 按 sha256 校验原版文件后，按 1-based 行区间**逐字节抽取** builder 源码，
 * 拼成临时 ESM 入口（import 全部解析到**原版树**的 constants/* 或本文件内的原版片段）再执行。
 * 因此 oracle 侧**不经过本仓移植实现**（避免自证），输出才是真金标。
 *
 * 覆盖键：
 *  - primarydirect   ← components/direction/AstroDirectMain.js[85..441] + AstroHelper.js[34..69]
 *                      + utils/astroAiSnapshot.js[45..61]/[1956..2146]（buildPredictiveBirthLines 起至末尾，
 *                        含 PREDICTIVE_METHOD_NOTES / buildCurrentMomentLines / buildMethodNoteLines）
 *                      + utils/planetHouseInfo.js[1..131] + utils/primaryDirectionSync.js 的 label/getter 段
 *  - primarydirchart ← components/astro/AstroPrimaryDirectionChart.js[70..84] + [329..376]
 *
 * 冻结时钟：把 Date 冻结为 fixtures.frozenNow；本仓测试用 vi.setSystemTime 同刻，
 * 使「[当前时点]／表中距今最近行」可复现。
 *
 * 输出：web/tests/fixtures/ai-primary-oracle.json（含 sources/sha256/ranges/expected + expectedSha256）
 * 输入：web/tests/fixtures/ai-primary-fixtures.json（本仓真实录制 fixture + 期望输入形状）
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const WEB = path.join(REPO, "web");
const REF_ROOT = path.resolve(
  REPO,
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
  "astrostudyui",
  "src",
);
const FIXTURES = path.join(WEB, "tests", "fixtures", "ai-primary-fixtures.json");
const OUT = path.join(WEB, "tests", "fixtures", "ai-primary-oracle.json");

const SOURCES = {
  direct: {
    file: "components/direction/AstroDirectMain.js",
    sha256: "54DBF645278112DB3212B9CA6745695773EE34D9BD678B025B7961B7ADA05122",
  },
  helper: {
    file: "components/astro/AstroHelper.js",
    sha256: null, // 运行时校验存在性；sha 记录进输出
  },
  astroSnapshot: {
    file: "utils/astroAiSnapshot.js",
    sha256: "FA6C91296A4740BFD65A6BF8EA7C0816900ED2CB537E6D6D1674E79067B282EA",
  },
  planetHouse: { file: "utils/planetHouseInfo.js", sha256: null },
  pdSync: { file: "utils/primaryDirectionSync.js", sha256: null },
  dirChart: { file: "components/astro/AstroPrimaryDirectionChart.js", sha256: null },
};

const cache = new Map();
function readOriginal(rel) {
  if (cache.has(rel)) return cache.get(rel);
  const buf = readFileSync(path.join(REF_ROOT, rel));
  const text = buf.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const record = { text, lines: text.split("\n"), sha256: createHash("sha256").update(buf).digest("hex").toUpperCase() };
  cache.set(rel, record);
  return record;
}

function sliceRange(record, from, to) {
  return record.lines.slice(from - 1, to).join("\n");
}

/** 冻结时钟入口辅助（与 gen-predictive-oracle.mjs 同法）。 */
const FROZEN_DATE_PRELUDE = `
const __RealDate = Date;
function __installFrozenDate(iso){
  const fixed = __RealDate.parse(iso);
  class FrozenDate extends __RealDate {
    constructor(...args){ if(args.length === 0){ super(fixed); return; } super(...args); }
    static now(){ return fixed; }
  }
  globalThis.Date = FrozenDate;
  return () => { globalThis.Date = __RealDate; };
}
`;

function buildEntry() {
  const direct = readOriginal(SOURCES.direct.file);
  const helper = readOriginal(SOURCES.helper.file);
  const astroSnapshot = readOriginal(SOURCES.astroSnapshot.file);
  const planetHouse = readOriginal(SOURCES.planetHouse.file);
  const pdSync = readOriginal(SOURCES.pdSync.file);
  const chunks = [];

  chunks.push(`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`);
  chunks.push(`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`);
  chunks.push(FROZEN_DATE_PRELUDE);

  // ── 原版 utils/primaryDirectionSync.js：PD label 字典 + 2 个 getter（逐字节） ──
  chunks.push("// ── 原版 utils/primaryDirectionSync.js[7..13][26..54][74..120][170..182]（逐字节）──");
  chunks.push(sliceRange(pdSync, 7, 13));   // DEFAULT_PD_* 常量
  chunks.push(sliceRange(pdSync, 26, 54));  // PD_PROJECTION/FRAME/FRAMEWORK_LABELS
  chunks.push(sliceRange(pdSync, 74, 120)); // PD_METHOD_LABELS / PD_TIME_KEY_LABELS
  chunks.push(sliceRange(pdSync, 170, 182)); // getPdMethodLabel / getPdTimeKeyLabel

  // ── 原版 utils/astroAiSnapshot.js：buildPredictiveBirthLines 起至文件末尾（msg 由 AstroDirectMain 段提供）──
  chunks.push("// ── 原版 utils/astroAiSnapshot.js[1956..EOF]（逐字节；尾部 [当前时点]/[方法说明] helper）──");
  chunks.push(sliceRange(astroSnapshot, 1956, astroSnapshot.lines.length));

  // ── 原版 utils/planetHouseInfo.js 整文件（131 行，无 import）──
  chunks.push("// ── 原版 utils/planetHouseInfo.js[1..131]（逐字节）──");
  chunks.push(sliceRange(planetHouse, 1, planetHouse.lines.length));

  // ── 原版 components/astro/AstroHelper.js[34..69]：splitDegree ──
  // AstroDirectMain 段自带同名 splitDegree 之外的冲突：AstroHelper.splitDegree 改名（函数体逐字）
  chunks.push("// ── 原版 components/astro/AstroHelper.js[34..69]（逐字节；仅函数名加前缀避免与 astroAiSnapshot 同名）──");
  chunks.push(sliceRange(helper, 34, 69).replace(/splitDegree/g, "helperSplitDegree"));

  // ── 原版 components/direction/AstroDirectMain.js[85..441]（逐字节；AstroHelper.splitDegree → 本地 splitDegree）──
  chunks.push("// ── 原版 components/direction/AstroDirectMain.js[66][89..441]（逐字节）──");
  chunks.push(sliceRange(direct, 66, 66)); // safeHelperLines（原版第 66 行；builder 尾部调用）
  chunks.push(`const AI_EXPORT_PLANET_INFO = { showHouse: 1, showRuler: 1 };`);
  chunks.push(
    sliceRange(direct, 89, 441).replace(/AstroHelper\.splitDegree\(/g, "helperSplitDegree("),
  );
  chunks.push(`
// [登记 E] 原版 utils/pdSphereStamp.readPdSphereStamp：本仓无 3D 主限天球盖章机制 → oracle 同样返回 null
// （等价于原版「用户未在 3D 球上选行」，该段零输出）。
function readPdSphereStamp(_params){ return null; }
`);
  chunks.push(`
export function runPrimaryOracle(fixtures){
  const restore = __installFrozenDate(fixtures.frozenNow);
  try {
    const out = {};
    for (const [key, fixture] of Object.entries(fixtures.cases)) {
      if (key === "primarydirect") out[key] = buildPrimaryDirectSnapshotText(fixture.chartObj);
    }
    return out;
  } finally { restore(); }
}
`);
  return chunks.join("\n");
}

function buildDirChartEntry() {
  const dirChart = readOriginal(SOURCES.dirChart.file);
  const chunks = [];
  chunks.push(`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`);
  chunks.push(`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`);
  chunks.push(FROZEN_DATE_PRELUDE);
  const astroSnapshot = readOriginal(SOURCES.astroSnapshot.file);
  // buildStarAndLotPositionLines 依赖原版 utils/fortuneChartPrimitives 的 getObjectsMapPure
  chunks.push(`import { getObjectsMapPure as getObjectsMap } from ${JSON.stringify(path.join(REF_ROOT, "utils", "fortuneChartPrimitives"))};`);
  chunks.push(`import { appendPlanetHouseInfoById } from ${JSON.stringify(path.join(REF_ROOT, "utils", "planetHouseInfo"))};`);
  chunks.push("// ── 原版 utils/astroAiSnapshot.js 的宫头表/星与虚点表（逐字节；两张表是 primarydirchart 正文的唯一星位来源）──");
  // buildHouseCuspLines [521..534] / buildStarAndLotPositionLines [535..552] 需要 msg/formatSignDegree/gfmTableLines 等前缀
  chunks.push(sliceRange(astroSnapshot, 29, 32));       // DEFAULT_PLANET_INFO_EXPORT / PLANET_HOUSE_INFO_NOTE
  chunks.push(sliceRange(astroSnapshot, 41, 43));       // isEncodedToken（msg 内部用）
  chunks.push(sliceRange(astroSnapshot, 45, 68));       // msg / normalizeAiPlanetLabel / normalizeAiExportText
  chunks.push(sliceRange(astroSnapshot, 98, 101));      // msgWithHouse
  chunks.push(sliceRange(astroSnapshot, 103, 178));     // round3/splitDegree/whichTerm/formatSignDegree/formatRetrogradeText/lonToSignDegree
  chunks.push(sliceRange(astroSnapshot, 507, 552));     // EMPTY_CELL/gfmTableLines/buildHouseCuspLines/buildStarAndLotPositionLines
  const pdSync = readOriginal(SOURCES.pdSync.file);
  chunks.push("// ── 原版 utils/primaryDirectionSync.js[74..120][170..182]（PD label 字典 + getter）──");
  chunks.push(sliceRange(pdSync, 74, 120));
  chunks.push(sliceRange(pdSync, 170, 182));
  chunks.push("// ── 原版 components/astro/AstroPrimaryDirectionChart.js[70..84][329..376]（逐字节）──");
  chunks.push(sliceRange(dirChart, 70, 84));
  chunks.push(sliceRange(dirChart, 329, 376));
  chunks.push(`
export function runDirChartOracle(fixtures){
  const restore = __installFrozenDate(fixtures.frozenNow);
  try {
    const out = {};
    for (const [key, fixture] of Object.entries(fixtures.cases)) {
      if (key === "primarydirchart") {
        // 原版 builder 只对 currentDt 调 .format('YYYY-MM-DD HH:mm:ss')；夹具给的就是该格式文本。
        const currentDt = fixture.currentDtText
          ? { format: (fmt) => (fmt === "YYYY-MM-DD HH:mm:ss" ? fixture.currentDtText : fixture.currentDtText) }
          : null;
        out[key] = buildSnapshotText(fixture.chartObj, currentDt, fixture.currentArc, fixture.dirChart);
      }
    }
    return out;
  } finally { restore(); }
}
`);
  return chunks.join("\n");
}

/** 把只被无关 UI/网络依赖用到的裸包与样式顶掉（builder 文本不依赖它们）。 */
const STUB_PLUGIN = {
  name: "oracle-stubs",
  setup(buildApi) {
    buildApi.onResolve({ filter: /(\.less|\.css|\.png|\.svg|\.jpg)$/ }, (args) => ({ path: args.path, namespace: "oracle-stub" }));
    buildApi.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: "jsx-runtime", namespace: "oracle-jsx" }));
    buildApi.onLoad({ filter: /.*/, namespace: "oracle-jsx" }, () => ({
      contents: "const el = () => ({}); export const jsx = el; export const jsxs = el; export const Fragment = {}; export default { jsx: el, jsxs: el, Fragment: {} };",
      loader: "js",
    }));
    buildApi.onResolve({ filter: /.*/ }, (args) => {
      const spec = args.path;
      const isRelative = spec.startsWith(".") || spec.startsWith("/") || /^[A-Za-z]:[\\/]/.test(spec);
      if (isRelative) return undefined;
      return { path: spec, namespace: "oracle-stub" };
    });
    buildApi.onLoad({ filter: /.*/, namespace: "oracle-stub" }, () => ({
      contents: "const stub = new Proxy(function(){}, { get: () => stub, apply: () => stub, construct: () => stub }); module.exports = stub;",
      loader: "js",
    }));
  },
};

async function runEntry(source, name) {
  const dir = mkdtempSync(path.join(tmpdir(), `horosa-oracle-${name}-`));
  const entryPath = path.join(dir, "entry.js");
  writeFileSync(entryPath, source, "utf8");
  // esbuild 走本仓 web/node_modules（与原版树无关，避免依赖原版 node_modules）。
  const { build: esbuild } = await import(pathToFileURL(path.join(WEB, "node_modules", "esbuild", "lib", "main.js")).href);
  const outfile = path.join(dir, "bundle.mjs");
  await esbuild({
    entryPoints: [entryPath],
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node18",
    outfile,
    logLevel: "silent",
    plugins: [STUB_PLUGIN],
    loader: { ".js": "jsx", ".jsx": "jsx" },
    jsx: "automatic",
  });
  return import(pathToFileURL(outfile).href);
}

async function main() {
  const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));

  // sha256 校验（只对登记了 sha 的原版文件；其余记录实际 sha 供审计）
  const sources = {};
  for (const [key, src] of Object.entries(SOURCES)) {
    const record = readOriginal(src.file);
    sources[key] = { file: src.file, sha256: record.sha256.toLowerCase(), lines: record.lines.length };
    if (src.sha256 && record.sha256 !== src.sha256) {
      throw new Error(`原版文件 sha256 不符：${src.file}\n  期望 ${src.sha256}\n  实际 ${record.sha256}`);
    }
  }

  const directMod = await runEntry(buildEntry(), "primarydirect");
  const rangeExpected = directMod.runPrimaryOracle(fixtures);

  const dirChartMod = await runEntry(buildDirChartEntry(), "primarydirchart");
  const dirChartExpected = dirChartMod.runDirChartOracle(fixtures);

  const expected = { ...rangeExpected, ...dirChartExpected };
  const payload = {
    note: "由 node scripts/ai-oracle/gen-primary-oracle.mjs 生成：直接执行星阙原版源码（行区间逐字节抽取 + esbuild），不经过本仓移植实现。",
    frozenNow: fixtures.frozenNow,
    sources,
    ranges: {
      primarydirect: [
        "utils/astroAiSnapshot.js[45..61][1956..EOF]",
        "utils/planetHouseInfo.js[1..EOF]",
        "utils/primaryDirectionSync.js[7..13][26..54][74..120][170..182]",
        "components/astro/AstroHelper.js[34..69]",
        "components/direction/AstroDirectMain.js[85..441]",
      ],
      primarydirchart: [
        "utils/astroAiSnapshot.js[45..61][103..178][507..552]",
        "utils/primaryDirectionSync.js[74..120][170..182]",
        "components/astro/AstroPrimaryDirectionChart.js[70..84][329..376]",
      ],
    },
    expected,
    expectedSha256: Object.fromEntries(
      Object.entries(expected).map(([k, v]) => [k, createHash("sha256").update(`${v}`, "utf8").digest("hex")]),
    ),
  };
  writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`[primary-oracle] wrote ${path.relative(REPO, OUT)}`);
  for (const [key, value] of Object.entries(expected)) {
    console.log(`  ${key}: ${`${value}`.length} chars, sha256=${payload.expectedSha256[key].slice(0, 16)}…`);
  }
}

main().catch((err) => {
  console.error("[primary-oracle] FAILED:", err?.stack || err?.message || err);
  process.exit(1);
});








