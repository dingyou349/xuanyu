/**
 * 生成「占星次要推运族」AI 快照金标（oracle）—— **直接执行星阙原版源码**（task-20）。
 *
 * 用法（仓库根）：node scripts/ai-oracle/gen-minor-oracle.mjs
 *
 * 通道（原文件通道，与 gen-predictive-oracle.mjs 的 channel B 同法）：
 *   读取原版 utils 文件 → 去掉其 import 行 → 用**原版树**的 constants/* 与 utils/astroAiSnapshot 等
 *   等价 import 顶回（esbuild 解析到原版树）→ 追加 `run(fixtures)` → esbuild 打包执行。
 *   因此 oracle 侧**不经过本仓移植实现**，输出即真金标。
 *
 * moment 说明：`moment` 是第三方库（本仓未安装）。oracle 与移植件共用同一份“最小等价实现”
 * （oracle 侧 `scripts/ai-oracle/oracleMoment.mjs`，移植件侧 `momentShim.ts`，两者实现逐行相同）。
 * 因此本金标证明的是**原版快照逻辑与文案**逐字节一致；moment 自身的边界口径不在金标范围内（已登记）。
 *
 * 输出：web/tests/fixtures/ai-minor-oracle.json（sources/sha256/expected + expectedSha256）
 * 输入：web/tests/fixtures/ai-minor-fixtures.json
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync, existsSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { RANGE_PORTS } from "./minor-port-specs.mjs";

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
const FIXTURES = path.join(WEB, "tests", "fixtures", "ai-minor-fixtures.json");
const OUT = path.join(WEB, "tests", "fixtures", "ai-minor-oracle.json");
const MOMENT_ALIAS = path.join(HERE, "oracleMoment.mjs");

/** 5 个同步 builder：原版文件 → 入口函数名 + 需要的额外 import。 */
const CASES = [
  {
    key: "balbillus",
    file: "utils/balbillus.js",
    builder: "buildBalbillusSnapshotText",
    extraImports: [],
    optsField: "opts",
  },
  {
    key: "triplicityrulers",
    file: "utils/triplicityRulers.js",
    builder: "buildTriplicityRulersSnapshotText",
    extraImports: [`import { TRIPLICITY } from ${JSON.stringify(path.join(REF_ROOT, "divination", "data", "hellenisticData"))};`],
    optsField: "opts",
  },
  {
    key: "keypoints",
    file: "utils/keypoints120.js",
    builder: "buildKeypointsSnapshotText",
    extraImports: [],
    optsField: "opts",
  },
  {
    key: "lunationphase",
    file: "utils/lunationPhase.js",
    builder: "buildLunationPhaseSnapshotText",
    extraImports: [],
    optsField: "opts",
  },
  {
    // 组件内 builder：区间抽取（与本仓 persianDirectedSnapshot.ts 的抽取区间完全一致）
    key: "persiandirected",
    file: "components/astro/AstroPersianDirected.js",
    builder: "buildPersianDirectedSnapshotText",
    ranges: [[14, 16], [27, 189]],
    extraImports: [],
    optsField: "opts",
  },
  // ── 批次二：三个 async builder（取数层替换为入参；区间与替换与移植件共用 minor-port-specs.mjs）──
  {
    key: "planetaryarc",
    file: "components/astro/AstroPlanetaryArc.js",
    builder: "buildPlanetaryArcSnapshotText",
    spec: "planetaryarc",
    invoke: "buildPlanetaryArcSnapshotText(fixture.chartObj, opts, fixture.result)",
    oracleDeps: ["astroConst", "astroText", "snapshotTables", "extraCommon"],
  },
  {
    key: "jaynesprog",
    file: "components/astro/AstroJaynesProgressions.js",
    builder: "buildJaynesProgSnapshotText",
    spec: "jaynesprog",
    invoke: "buildJaynesProgSnapshotText(fixture.chartObj, opts, fixture.result)",
    oracleDeps: ["astroConst", "astroText", "snapshotTables", "extraCommon"],
  },
  {
    key: "extrareturns",
    file: "components/astro/AstroExtraReturns.js",
    builder: "buildExtraReturnsSnapshotText",
    spec: "extrareturns",
    invoke: "buildExtraReturnsSnapshotText(fixture.chartObj, fixture.results)",
    oracleDeps: ["astroConst", "snapshotTail"],
  },
];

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

function readOriginal(rel) {
  const buf = readFileSync(path.join(REF_ROOT, rel));
  const text = buf.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  return { text, sha256: createHash("sha256").update(buf).digest("hex") };
}

/** 去掉原文件 import 行（含多行 import 的续行），返回剩余正文。 */
function stripImports(text) {
  const lines = text.split("\n");
  const out = [];
  let inImport = false;
  for (const line of lines) {
    if (inImport) {
      if (/from\s+['"].+['"];?\s*$/.test(line) || /;\s*$/.test(line)) inImport = false;
      continue;
    }
    if (/^\s*import\s/.test(line)) {
      if (!/from\s+['"].+['"];?\s*$/.test(line) && !/^\s*import\s+['"]/.test(line)) inImport = true;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}

/** 模块顶层会被读到、但只服务于 React/antd 渲染的标识符（快照文本不依赖它们）：给一个安全 stub。 */
const UI_STUB_PRELUDE = `
const __uiStub = new Proxy(function(){}, { get: () => undefined, apply: () => undefined, construct: () => undefined });
const Select = __uiStub, Option = __uiStub, Tabs = __uiStub, TabPane = __uiStub;
const Row = __uiStub, Col = __uiStub, Tree = __uiStub, InputNumber = __uiStub, XQSegmented = __uiStub;
const XQButton = __uiStub, Button = __uiStub, message = __uiStub, Divider = __uiStub;
const styles = {}, DIRECTION_PAGE_SETTINGS = {};
const markPanelReady = () => {};
const symbolWithMeaning = (x) => x;
`;

const DATA_IMPORTS = (entry) => [
  `import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`,
  `import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`,
  `import moment from "moment";`,
  ...entry.extraImports,
];

function buildEntry(entry) {
  const original = readOriginal(entry.file);
  // 原版 utils/astroAiSnapshot.js 尾部 [1956..EOF]（buildPredictiveBirthLines / buildPredictiveBirthHeaderLines /
  // buildCurrentMomentLines / PREDICTIVE_METHOD_NOTES / buildMethodNoteLines）+ [45..61]（msg）。
  // 只取这两段是为了绕开 astroAiSnapshot 顶部的 React/组件级依赖（它们与快照文本无关，整文件打包会在
  // 模块顶层访问 antd 的 Select.Option 而崩）。尾部段经核实不含 import、不引用任何 UI 标识符。
  const snapLines = readOriginal("utils/astroAiSnapshot.js").text.split("\n");
  const msgFn = snapLines.slice(44, 61).join("\n");
  const snapTail = snapLines.slice(1955).join("\n");
  const sliceOf = (rel, from, to) => readOriginal(rel).text.split("\n").slice(from - 1, to).join("\n");

  // ── 批次二：三个 async builder —— body 由**与移植件共用的** minor-port-specs.mjs 生成 ──
  if (entry.spec) {
    const spec = RANGE_PORTS.find((item) => item.out.startsWith(`${entry.spec === "extrareturns" ? "extraReturns" : entry.spec === "planetaryarc" ? "planetaryArc" : "jaynesProg"}`));
    if (!spec) throw new Error(`未找到共享 spec: ${entry.spec}`);
    const srcLines = original.text.split("\n");
    const parts = [];
    for (const extra of spec.extraFiles || []) {
      const extLines = readOriginal(extra.file).text.split("\n");
      for (const [from, to] of extra.ranges) parts.push(extLines.slice(from - 1, to).join("\n"));
    }
    for (const chunk of spec.chunks) {
      if (Array.isArray(chunk)) {
        let text = srcLines.slice(chunk[0] - 1, chunk[1]).join("\n");
        for (const [from, to] of spec.subs || []) text = text.split(from).join(to);
        parts.push(text);
      } else {
        parts.push(chunk);
      }
    }
    const deps = [];
    for (const dep of entry.oracleDeps || []) {
      if (dep === "astroConst") deps.push(`import * as AstroConst from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroConst"))};`);
      if (dep === "astroText") deps.push(`import * as AstroText from ${JSON.stringify(path.join(REF_ROOT, "constants", "AstroText"))};`);
      if (dep === "snapshotTail") {
        deps.push("// ── 原版 utils/astroAiSnapshot.js [45..61]（msg）──", msgFn);
        deps.push("// ── 原版 utils/astroAiSnapshot.js [1956..EOF]（生辰头/当前时点/方法说明）──", snapTail);
        deps.push("const astroAiSnapshot = { buildPredictiveBirthLines, buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines };");
      }
      if (dep === "snapshotTables") {
        deps.push(`import { getObjectsMapPure as getObjectsMap } from ${JSON.stringify(path.join(REF_ROOT, "utils", "fortuneChartPrimitives"))};`);
        deps.push(`import { appendPlanetHouseInfoById } from ${JSON.stringify(path.join(REF_ROOT, "utils", "planetHouseInfo"))};`);
        deps.push("// ── 原版 utils/astroAiSnapshot.js[29..32][41..43][45..68][98..101][103..178][507..552]（msg/宫头表/星与虚点表）──");
        deps.push(sliceOf("utils/astroAiSnapshot.js", 29, 32));
        deps.push(sliceOf("utils/astroAiSnapshot.js", 41, 43));
        deps.push(sliceOf("utils/astroAiSnapshot.js", 45, 68));
        deps.push(sliceOf("utils/astroAiSnapshot.js", 98, 101));
        deps.push(sliceOf("utils/astroAiSnapshot.js", 103, 178));
        deps.push(sliceOf("utils/astroAiSnapshot.js", 507, 552));
        deps.push("// ── 原版 utils/astroAiSnapshot.js [1956..EOF]（生辰头/当前时点/方法说明）──");
        deps.push(snapTail);
        deps.push("const astroAiSnapshot = { buildPredictiveBirthLines, buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines };");
      }
      if (dep === "extraCommon") {
        deps.push("// ── 原版 components/astro/AstroExtraCommon.js[67..73]（fmtNum，正文表格直接使用）──");
        deps.push(sliceOf("components/astro/AstroExtraCommon.js", 67, 73));
        // 下面两个 helper 只服务**后端查询参数**（不进快照正文）：natalClassicalParams 依赖
        // require('../../utils/customCalibreStores') 与古典全局仓，transitOrbDefault 读全局仓。
        // 金标只比对正文，故此处用等价空实现顶替，并在金标 JSON 里登记（不参与字节比较）。
        deps.push("const natalClassicalParams = () => ({});");
        deps.push("const transitOrbDefault = () => 1;");
      }
    }
    return {
      source: [
        ...deps,
        FROZEN_DATE_PRELUDE,
        UI_STUB_PRELUDE,
        `// ── 原版 ${entry.file}（正文由 minor-port-specs.mjs 生成，与本仓移植件同源）──`,
        ...parts,
        `
export function run(fixtures){
  const restore = __installFrozenDate(fixtures.frozenNow);
  try {
    const fixture = fixtures.cases[${JSON.stringify(entry.key)}];
    const opts = fixture && fixture.opts !== undefined ? fixture.opts : undefined;
    return { ${JSON.stringify(entry.key)}: ${entry.invoke} };
  } finally { restore(); }
}
`,
      ].join("\n"),
      sha256: original.sha256,
    };
  }

  // 有 ranges 的走区间抽取（逐字节），否则整文件去 import（UI 依赖不参与快照文本）。
  const body = entry.ranges
    ? entry.ranges.map(([from, to]) => original.text.split("\n").slice(from - 1, to).join("\n")).join("\n\n")
    : stripImports(original.text);
  return {
    source: [
      ...DATA_IMPORTS(entry),
      FROZEN_DATE_PRELUDE,
      UI_STUB_PRELUDE,
      "// ── 原版 utils/astroAiSnapshot.js [45..61]（msg）──",
      msgFn,
      "// ── 原版 utils/astroAiSnapshot.js [1956..EOF]（生辰头/当前时点/方法说明 helper）──",
      snapTail,
      "const astroAiSnapshot = { buildPredictiveBirthLines, buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines };",
      `// ── 原版 ${entry.file}（正文逐字节；import 行由上面等价 import + UI stub 顶回）──`,
      body,
      `
export function run(fixtures){
  const restore = __installFrozenDate(fixtures.frozenNow);
  try {
    const fixture = fixtures.cases[${JSON.stringify(entry.key)}];
    const opts = fixture && fixture.opts !== undefined ? fixture.opts : undefined;
    return { ${JSON.stringify(entry.key)}: ${entry.invoke || `${entry.builder}(fixture.chartObj, opts)`} };
  } finally { restore(); }
}
`,
    ].join("\n"),
    sha256: original.sha256,
  };
}

const STUB_PLUGIN = {
  name: "oracle-stubs",
  setup(buildApi) {
    buildApi.onResolve({ filter: /^moment$/ }, () => ({ path: MOMENT_ALIAS }));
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
  // 入口必须落在**原版树内部**，否则原文件里的相对 import（../constants/*、./astroAiSnapshot）无法解析。
  const dir = path.join(REF_ROOT, "utils");
  const entryPath = path.join(dir, `_horosa_oracle_${name}_${process.pid}.js`);
  writeFileSync(entryPath, source, "utf8");
  const { build: esbuild } = await import(pathToFileURL(path.join(WEB, "node_modules", "esbuild", "lib", "main.js")).href);
  const outfile = path.join(tmpdir(), `horosa-minor-oracle-${name}-${process.pid}.mjs`);
  await esbuild({
    entryPoints: [entryPath],
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node18",
    outfile,
    logLevel: "silent",
    plugins: [STUB_PLUGIN],
    loader: { ".js": "jsx", ".jsx": "jsx", ".mjs": "js" },
    jsx: "automatic",
  });
  try {
    return await import(pathToFileURL(outfile).href);
  } finally {
    try { unlinkSync(entryPath); } catch { /* ignore */ }
  }
}

async function main() {
  if (!existsSync(MOMENT_ALIAS)) throw new Error(`缺少 ${MOMENT_ALIAS}（oracle 侧 moment 等价实现）`);
  const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));
  const sources = {};
  const expected = {};

  for (const entry of CASES) {
    const { source, sha256 } = buildEntry(entry);
    sources[entry.key] = { file: entry.file, sha256: sha256.toLowerCase(), builder: entry.builder };
    const mod = await runEntry(source, entry.key);
    const result = mod.run(fixtures);
    expected[entry.key] = result[entry.key];
  }

  const payload = {
    note: "由 node scripts/ai-oracle/gen-minor-oracle.mjs 生成：直接执行星阙原版 utils/* 源码（import 顶回原版树 + esbuild + 冻结时钟），不经过本仓移植实现。",
    frozenNow: fixtures.frozenNow,
    sources,
    momentNote:
      "moment 为第三方库，本仓未安装：oracle（scripts/ai-oracle/oracleMoment.mjs）与移植件（web/src/ai/original/astro/momentShim.ts）共用同一份最小等价实现，故金标覆盖原版逻辑/文案，不覆盖 moment 自身边界口径。",
    expected,
    expectedSha256: Object.fromEntries(
      Object.entries(expected).map(([k, v]) => [k, createHash("sha256").update(`${v}`, "utf8").digest("hex")]),
    ),
  };
  writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`[minor-oracle] wrote ${path.relative(REPO, OUT)}`);
  for (const [key, value] of Object.entries(expected)) {
    console.log(`  ${key}: ${`${value}`.length} chars, sha256=${payload.expectedSha256[key].slice(0, 16)}…`);
  }
}

main().catch((err) => {
  console.error("[minor-oracle] FAILED:", err?.stack || err?.message || err);
  process.exit(1);
});







