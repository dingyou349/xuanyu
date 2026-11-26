// 卜卦（horary）/ 骰子（dice）两辅盘技法：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   卜卦  components/horary/HoraryMain.js + HoraryJudgment.js + horaryOverlayData.js
//         → divination/horary/{horaryEngine,horarySchools,horarySnapshot,significators,timing,
//           describe,theftModule,topicModule,verdictScoring,questionGuide,antisciaTable}.js
//         → divination/engine/{chartFacts,radicality,perfection,moon,conditions,aspectsEngine,
//           reception,resultShapes,almuten,utils}.js
//         → divination/data/{planets,signs,dignities,houseMeanings,hellenisticData,fixedStars,lots,
//           bodyParts,aspects,accidentalDignity,decanImages,directions,naturalSignificators,
//           planetaryHours}.js + utils/{judgeLayerOverrides,divinationJudgeGlobals,safeStorage,
//           classicalChartGlobals}.js + constants/AstroText.js
//   骰子  components/dice/DiceMain.js（投掷 genParams 抽签段 / 星体行 / 相位段 / 快照全文 / 释义取数）
//
// 本脚本：
//   ① 把卜卦依赖闭包按「正文逐字 + 仅声明变更」复制到 web/src/platform/horary/；
//      已由 astroClassical 批次逐字随包的占星类副本（signs/planets/dignities/houseMeanings/
//      hellenisticData/almuten/chartFacts/chartUtils/safeStorage/classicalChartGlobals/AstroText）
//      不重复落盘，只把归一化目标指向它们（单一真值来源）。
//      行内 require（ESM 下不存在）逐条登记为「require→顶部静态 import」两段可逆变更。
//   ② 抽签段/纯函数按行区间与括号配平**逐字**提取为 horaryCore.js / diceCore.js / astroHelper.js。
//   ③ 用 esbuild 直接执行**未改动的原版模块**冻结金标：
//      卜卦 —— ≥150 组（12 份输入盘（原版真实后端 Result 一份 + 按 30° 整倍旋转的派生盘 11 份）
//        × 19 问题类别 × 七档流派 × 判读参数矩阵），冻结判定除 facts 外的全部中间量 + 快照 sha；
//      骰子 —— ≥100 组投掷（原版 DiceMain.genParams 里注入确定性随机源：Math.random 不可复现，
//        仅做可测试性注入、算法一字未改）+ 星体行/相位段/快照全文的逐字节金标。
//
// 运行：node scripts/generate-horary-dice-oracle.cjs
// 产出：① web/src/platform/{horary,dice}/*（vendored + 生成产物）
//      ② web/tests/fixtures/{horary,dice}-original-source-oracle.json（sha256 + 金标 cases；.gitignore 覆盖）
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
const HORARY_OUT = path.join(repoRoot, "web", "src", "platform", "horary");
const DICE_OUT = path.join(repoRoot, "web", "src", "platform", "dice");
const HORARY_FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "horary-original-source-oracle.json");
const DICE_FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "dice-original-source-oracle.json");
const SCRATCH = path.join(repoRoot, "web", "scratch", "horary-dice-oracle");

const HEADER_HORARY = "/* [vendored-horary]";
const HEADER_DICE = "/* [vendored-dice]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const eol = (s) => String(s).replace(/\r?\n/g, "\r\n");
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const readOriginalText = (rel) => readOriginal(rel).toString("utf8");

const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};
const uniqueOrThrow = (text, needle, label) => {
  const n = occurrences(text, needle);
  if (n !== 1) throw new Error(`${label}: 期望唯一出现，实得 ${n} 次 ${JSON.stringify(needle)}`);
  return true;
};

// ─────────────────────── 提取工具（与测试同式） ───────────────────────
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
    // 单行函数（`function f(a){ ... }` 一行写完）brace 在同一行即配平 → 必须在 i===start 就收，
    // 否则会把下一条函数一起吞进来（含 JSX 的 gly 会被卷进 slice）。
    if (depth === 0) return { start: start + 1, end: i + 1 };
    if (depth < 0) throw new Error("函数括号失衡 " + name);
  }
  throw new Error("原版函数未闭合 " + name);
}
function extractFunction(text, name) {
  const { start, end } = locateFunction(text, name);
  const chunk = text.split(/\r?\n/).slice(start - 1, end).join("\r\n");
  return { text: chunk.replace(/^export /, ""), start, end, kind: "function", name };
}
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
    // 单行常量（`const X = [...];` 一行写完）必须在 i===start 就收，否则会连吞下一条声明。
    if (depth === 0) return { text: lines.slice(start, i + 1).join("\r\n").replace(/^export /, ""), start: start + 1, end: i + 1, kind: "const", name };
  }
  throw new Error("原版常量未闭合 " + name);
}
function extractBlock(text, startLine, endLine) {
  const lines = text.split(/\r?\n/);
  const chunk = lines.slice(startLine - 1, endLine).join("\r\n");
  if (!chunk.trim()) throw new Error(`行区间块为空 ${startLine}-${endLine}`);
  return { text: chunk, start: startLine, end: endLine, kind: "block" };
}

// ─────────────────────── ① 卜卦 vendored（整文件逐字 + 声明变更） ───────────────────────
// 已随包副本（astroClassical 批次）→ 目标路径；其余按 basename 落到同目录。
const REUSE_TARGETS = {
  signs: "../../renderers/astroClassical/signs.js",
  planets: "../../renderers/astroClassical/planets.js",
  dignities: "../../renderers/astroClassical/dignities.js",
  hellenisticData: "../../renderers/astroClassical/hellenisticData.js",
  houseMeanings: "../../renderers/astroClassical/houseMeanings.js",
  almuten: "../../renderers/astroClassical/almuten.js",
  chartFacts: "../../renderers/astroClassical/chartFacts.js",
  utils: "../../renderers/astroClassical/chartUtils.js",        // divination/engine/utils.js
  safeStorage: "../../renderers/astroClassical/safeStorage.js",
  classicalChartGlobals: "../../renderers/astroClassical/classicalChartGlobals.js",
  AstroText: "../../renderers/astroClassical/astroText.js",
};
function targetFor(spec) {
  const base = spec.slice(spec.lastIndexOf("/") + 1);
  if (Object.prototype.hasOwnProperty.call(REUSE_TARGETS, base)) return REUSE_TARGETS[base];
  return "./" + base + ".js";
}

const HORARY_SOURCES = [
  "divination/engine/radicality.js",
  "divination/engine/perfection.js",
  "divination/engine/moon.js",
  "divination/engine/conditions.js",
  "divination/engine/aspectsEngine.js",
  "divination/engine/reception.js",
  "divination/engine/resultShapes.js",
  "divination/data/accidentalDignity.js",
  "divination/data/aspects.js",
  "divination/data/bodyParts.js",
  "divination/data/decanImages.js",
  "divination/data/directions.js",
  "divination/data/fixedStars.js",
  "divination/data/lots.js",
  "divination/data/naturalSignificators.js",
  "divination/data/planetaryHours.js",
  "divination/horary/significators.js",
  "divination/horary/timing.js",
  "divination/horary/describe.js",
  "divination/horary/theftModule.js",
  "divination/horary/topicModule.js",
  "divination/horary/verdictScoring.js",
  "divination/horary/questionGuide.js",
  "divination/horary/antisciaTable.js",
  "divination/horary/horaryEngine.js",
  "divination/horary/horarySchools.js",
  "divination/horary/horarySnapshot.js",
  "components/horary/horaryOverlayData.js",
  "utils/judgeLayerOverrides.js",
  "utils/divinationJudgeGlobals.js",
];

/** 归一化计划：行内 require→顶部静态 import（sub + insertBefore）、import 路径改写（sub）。分阶段计算计数。 */
function normalizationPlan(originalText, label) {
  const ops = [];
  const imports = [];
  let work = eol(originalText);
  // 阶段 1：行内 require 整句替换为可逆标记（先做——否则阶段 2 会把 require 里的 spec 一起改写）。
  const requireRe = /^([ \t]*)const \{([^}]*)\} = require\('([^']+)'\);$/gm;
  const statements = [];
  let r = requireRe.exec(work);
  while (r) { statements.push({ statement: r[0], indent: r[1], names: r[2], spec: r[3] }); r = requireRe.exec(work); }
  const byStatement = new Map();
  for (const item of statements) {
    if (!byStatement.has(item.statement)) byStatement.set(item.statement, { ...item, count: 0 });
    byStatement.get(item.statement).count += 1;
  }
  for (const item of byStatement.values()) {
    const target = targetFor(item.spec);
    const placeholder = `${item.indent}/* [req→import] { ${item.names.trim()} } ← ${item.spec} */`;
    ops.push({ op: "sub", from: eol(item.statement), to: eol(placeholder), count: item.count });
    imports.push(`import { ${item.names.trim()} } from '${target}';`);
    work = work.split(eol(item.statement)).join(eol(placeholder));
  }
  // 阶段 2：顶层 import 路径（在已替换 require 的文本上计数）。
  const importRe = /from\s+'(\.[^']+)'/g;
  const bySpec = new Map();
  let m = importRe.exec(work);
  while (m) {
    bySpec.set(m[1], (bySpec.get(m[1]) || 0) + 1);
    m = importRe.exec(work);
  }
  for (const [spec, count] of bySpec) {
    const target = targetFor(spec);
    ops.push({ op: "sub", from: `'${spec}'`, to: `'${target}'`, count });
    work = work.split(`'${spec}'`).join(`'${target}'`);
  }
  // 阶段 3：顶部静态 import（锚点取最终正文里唯一的一行）。
  const uniqueImports = [...new Set(imports)];
  imports.length = 0;
  imports.push(...uniqueImports);
  if (imports.length) {
    let anchorLine = null;
    for (const line of work.split("\r\n")) {
      if (line.trim() && occurrences(work, `${line}\r\n`) === 1) { anchorLine = line; break; }
    }
    if (!anchorLine) throw new Error(`${label}: 找不到可作插入锚点的唯一首行`);
    imports.forEach((text) => {
      ops.push({ op: "insertBefore", anchor: eol(anchorLine), text: eol(text) + "\r\n", count: 1 });
      work = work.split(eol(anchorLine)).join(eol(text) + "\r\n" + eol(anchorLine));
    });
  }
  if (/from\s+"\./.test(work)) throw new Error(`${label}: 残留双引号相对 import`);
  return { ops, imports, body: work };
}

function applyPlan(plan, label) {
  let text = null;   // 计划已分阶段落地：此处仅做最终校验
  if (!plan.body) throw new Error(`${label}: 归一化计划缺正文`);
  text = plan.body;
  if (occurrences(text, "require(") > 0) throw new Error(`${label}: 归一化后仍残留行内 require`);
  return text;
}

function writeVendoredHoraryFiles() {
  const files = {};
  fs.mkdirSync(HORARY_OUT, { recursive: true });
  for (const source of HORARY_SOURCES) {
    const name = source.slice(source.lastIndexOf("/") + 1);
    const originalBytes = readOriginal(source);
    const originalText = originalBytes.toString("utf8");
    const plan = normalizationPlan(originalText, name);
    const body = applyPlan(plan, name);
    const header = eol([
      `${HEADER_HORARY} 星阙原版逐字移植（Windows Horosa-Web）`,
      ` * 原版路径: ${source}`,
      ` * 原版 sha256: ${sha256(originalBytes)}`,
      ` * 归一化 ${plan.ops.length} 处声明变更（import/require 路径、行内 require → 顶部静态 import），逐条见`,
      ` *   web/tests/fixtures/horary-original-source-oracle.json（meta.files["${name}"].normalizations）`,
      ` * 正文与原版逐字一致；还原校验: web/tests/horary-original-source-parity.test.ts`,
      ` */`,
    ].join("\n"));
    const vendored = header + BODY_MARK + body;
    fs.writeFileSync(path.join(HORARY_OUT, name), Buffer.from(vendored, "utf8"));
    files[name] = {
      source,
      kind: "js",
      originalSha256: sha256(originalBytes),
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      normalizations: plan.ops,
      hoistedImports: plan.imports,
    };
  }
  return files;
}

// ─────────────────────── ② 逐字提取产物 ───────────────────────
const HORARY_MAIN = "components/horary/HoraryMain.js";
const HORARY_JUDGMENT = "components/horary/HoraryJudgment.js";
const ASTRO_HELPER = "components/astro/AstroHelper.js";
const DICE_MAIN = "components/dice/DiceMain.js";
const UTILS_HELPER = "utils/helper.js";

const HORARY_MAIN_FUNCTIONS = ["chipCls", "sphericalMidpoint", "horaryKeyPlanets", "activeSchoolId"];
const HORARY_MAIN_CONSTS = ["HORARY_CATEGORIES", "CAMP_OPTIONS", "PANEL_GROUP_ORDER", "PANEL_GROUP_OF"];
const HORARY_JUDGMENT_FUNCTIONS = ["dignCn", "pGlyph", "hasRefuse", "classicalReception", "cn", "clsPlanetCnUI", "plainState"];
const HORARY_JUDGMENT_CONSTS = ["RECEPTION_REFUSE_TOKENS", "CHALDEAN_SEQ", "ANG_CN", "LEAN"];
// renderGrounding 内联段（原版行号，1-based；逐行提取，行内容一字不改）
const HORARY_BLOCKS = [
  { file: HORARY_JUDGMENT, name: "groundingOverall", startLine: 100, endLine: 114, wrap: "grounding-overall" },
  { file: HORARY_JUDGMENT, name: "groundingStateOf", startLine: 115, endLine: 121, wrap: "grounding-stateof" },
];

function writeHoraryCore() {
  const mainText = readOriginalText(HORARY_MAIN);
  const judgmentText = readOriginalText(HORARY_JUDGMENT);
  const sources = {
    [HORARY_MAIN]: sha256(readOriginal(HORARY_MAIN)),
    [HORARY_JUDGMENT]: sha256(readOriginal(HORARY_JUDGMENT)),
  };
  const slices = {};
  const parts = [];
  const push = (slice, file, body) => {
    slices[slice.name] = {
      kind: slice.kind, source: file, sourceSha256: sources[file],
      startLine: slice.start, endLine: slice.end,
      sha256: sha256(Buffer.from(slice.text, "utf8")),
    };
    if (body) parts.push(body);
  };
  const consts = [];
  for (const name of HORARY_MAIN_CONSTS) {
    const slice = extractConst(mainText, name);
    consts.push("export " + slice.text);
    push(slice, HORARY_MAIN);
  }
  for (const name of HORARY_JUDGMENT_CONSTS) {
    const slice = extractConst(judgmentText, name);
    consts.push("export " + slice.text);
    push(slice, HORARY_JUDGMENT);
  }
  for (const name of HORARY_MAIN_FUNCTIONS) {
    const slice = extractFunction(mainText, name);
    push(slice, HORARY_MAIN, "export " + slice.text);
  }
  for (const name of HORARY_JUDGMENT_FUNCTIONS) {
    const slice = extractFunction(judgmentText, name);
    push(slice, HORARY_JUDGMENT, "export " + slice.text);
  }
  for (const block of HORARY_BLOCKS) {
    const slice = extractBlock(readOriginalText(block.file), block.startLine, block.endLine);
    slice.name = block.name;
    const startMark = `// [block-start ${block.wrap}]`;
    const endMark = `// [block-end ${block.wrap}]`;
    slices[block.name] = {
      kind: "block", source: block.file, sourceSha256: sources[block.file],
      startLine: slice.start, endLine: slice.end, sha256: sha256(Buffer.from(slice.text, "utf8")),
      startMark, endMark, wrap: block.wrap,
    };
    if (block.wrap === "grounding-overall") {
      parts.push([
        "// 原版 HoraryJudgment.renderGrounding 的定盘总判档（逐行提取，行内容一字不改）：",
        "// 三档硬度（宽松/警示/严格）下「可判 / 慎判 / 建议另述或另择时」的判据即此段。",
        "export const HoraryGrounding = {",
        "\toverall(cons, opts){",
        "\t\tconst hitsUnmitigated = cons.filter((c) => c.hit && !c.mitigated && c.severity === 'warn');",
        startMark,
        slice.text,
        endMark,
        "\t\treturn overall;",
        "\t},",
        "};",
      ].join("\r\n"));
    } else {
      parts.push([
        "// 原版 HoraryJudgment.renderGrounding 的 stateOf（逐行提取，行内容一字不改）：每条考量的三态呈现。",
        "export const HoraryGroundingStateOf = {",
        "\tstateOfFactory(){",
        startMark,
        slice.text,
        endMark,
        "\t\treturn stateOf;",
        "\t},",
        "};",
      ].join("\r\n"));
    }
  }
  const header = eol([
    "/* [vendored-horary] generated 产物 · 卜卦判读纯逻辑（原版 HoraryMain.js / HoraryJudgment.js 逐字提取）",
    ` * 原版路径: ${HORARY_MAIN} / ${HORARY_JUDGMENT}`,
    ` * 原版 sha256: ${sources[HORARY_MAIN]} / ${sources[HORARY_JUDGMENT]}`,
    " * 本文件为生成产物（scripts/generate-horary-dice-oracle.cjs），请勿手改；",
    " * 函数体 / 常量 / 行区间块一字未改，仅前置 `export ` 与包裹容器（容器行由生成器固定写明）；",
    " * 逐字复核见 web/tests/horary-original-source-parity.test.ts。",
    " */",
  ].join("\n"));
  const imports = eol([
    "import * as AstroText from '../../renderers/astroClassical/astroText.js';",
    "import { PLANETS } from '../../renderers/astroClassical/planets.js';",
    "import { SIGNS } from '../../renderers/astroClassical/signs.js';",
    "import { HORARY_SCHOOLS, presetOf } from './horarySchools.js';",
  ].join("\n"));
  const body = [...consts, "", ...parts].join("\r\n\r\n");
  const fileText = header + "\r\n" + BODY_MARK + imports + "\r\n\r\n" + body + "\r\n";
  fs.writeFileSync(path.join(HORARY_OUT, "horaryCore.js"), Buffer.from(fileText, "utf8"));
  return {
    name: "horaryCore.js",
    kind: "extracted",
    sources,
    sourceSha256: sources,
    vendoredSha256: sha256(Buffer.from(fileText, "utf8")),
    slices,
  };
}

const ASTRO_HELPER_FUNCTIONS = ["splitDegree", "convertLatToStr", "convertLonToStr", "convertLatStrToDegree", "convertLonStrToDegree"];
function writeAstroHelperShim() {
  const originalBytes = readOriginal(ASTRO_HELPER);
  const originalText = originalBytes.toString("utf8");
  const slices = {};
  const parts = [];
  for (const name of ASTRO_HELPER_FUNCTIONS) {
    const slice = extractFunction(originalText, name);
    slices[name] = {
      kind: "function", source: ASTRO_HELPER, sourceSha256: sha256(originalBytes),
      startLine: slice.start, endLine: slice.end, sha256: sha256(Buffer.from(slice.text, "utf8")),
    };
    parts.push("export " + slice.text);
  }
  const header = eol([
    "/* [vendored-horary] generated 产物 · 移动端 shim：原版 components/astro/AstroHelper.js 的经纬度换算五函数逐字提取",
    " * （原版 AstroHelper.js 其余 1400 余行依赖 antd / divination/data/hellenisticData 全量数据，",
    " *   卜卦面板只需这五个纯函数：度分拆解、经纬度串 ↔ 十进制度。）",
    ` * 原版路径: ${ASTRO_HELPER}`,
    ` * 原版 sha256: ${sha256(originalBytes)}`,
    " * 函数体一字未改，仅前置 `export `；逐字复核见 web/tests/horary-original-source-parity.test.ts。",
    " */",
    "",
  ].join("\r\n"));
  const fileText = header + eol(parts.join("\r\n\r\n")) + "\r\n";
  fs.writeFileSync(path.join(HORARY_OUT, "astroHelper.js"), Buffer.from(fileText, "utf8"));
  return {
    name: "astroHelper.js",
    kind: "extracted-shim",
    source: ASTRO_HELPER,
    originalSha256: sha256(originalBytes),
    vendoredSha256: sha256(Buffer.from(fileText, "utf8")),
    slices,
  };
}

// ─────────────────────── ③ 骰子逐字提取产物 ───────────────────────
const DICE_CONSTS = ["ALL_PLANETS", "TRAD_PLANETS"];
const DICE_FUNCTIONS = ["msg", "splitDegree", "buildChartObjectLines", "buildChartAspectLines", "buildDiceSnapshotText"];
const DICE_ROLL_BLOCK = { name: "genParamsRoll", startLine: 274, endLine: 282, wrap: "genparams-roll" };
const HELPER_FUNCTIONS = ["randomNum"];

function writeDiceCore() {
  const diceText = readOriginalText(DICE_MAIN);
  const helperBytes = readOriginal(UTILS_HELPER);
  const helperText = helperBytes.toString("utf8");
  const sources = { [DICE_MAIN]: sha256(readOriginal(DICE_MAIN)), [UTILS_HELPER]: sha256(helperBytes) };
  const slices = {};
  const body = [];

  const consts = DICE_CONSTS.map((name) => {
    const slice = extractConst(diceText, name);
    slices[name] = { kind: "const", source: DICE_MAIN, sourceSha256: sources[DICE_MAIN], startLine: slice.start, endLine: slice.end, sha256: sha256(Buffer.from(slice.text, "utf8")) };
    return "export " + slice.text;
  });

  const functions = DICE_FUNCTIONS.map((name) => {
    const slice = extractFunction(diceText, name);
    slices[name] = { kind: "function", source: DICE_MAIN, sourceSha256: sources[DICE_MAIN], startLine: slice.start, endLine: slice.end, sha256: sha256(Buffer.from(slice.text, "utf8")) };
    return "export " + slice.text;
  });

  const helperSlice = extractFunction(helperText, "randomNum");
  slices.randomNum = { kind: "function", source: UTILS_HELPER, sourceSha256: sources[UTILS_HELPER], startLine: helperSlice.start, endLine: helperSlice.end, sha256: sha256(Buffer.from(helperSlice.text, "utf8")) };

  const block = extractBlock(diceText, DICE_ROLL_BLOCK.startLine, DICE_ROLL_BLOCK.endLine);
  const startMark = `// [block-start ${DICE_ROLL_BLOCK.wrap}]`;
  const endMark = `// [block-end ${DICE_ROLL_BLOCK.wrap}]`;
  slices.genParamsRoll = {
    kind: "block", source: DICE_MAIN, sourceSha256: sources[DICE_MAIN],
    startLine: block.start, endLine: block.end, sha256: sha256(Buffer.from(block.text, "utf8")),
    startMark, endMark, wrap: DICE_ROLL_BLOCK.wrap,
  };

  body.push(...consts, "", ...functions.map((f) => f), "", "export " + helperSlice.text);

  const rollWrapper = [
    "// ── 投掷：原版 DiceMain.genParams 抽签段（行 274-282）逐字提取 ──",
    "// 抽签段原在 genParams（class 方法）内，故此处以对象字面量方法承载，缩进与调用口径",
    "// （this.state.tradition / randomNum(3)）与原版同；返回值三键取原版 params 字面量里的同式表达式。",
    "export const DiceRollCore = {",
    "\tgenParamsRoll(randomNum){",
    startMark,
    block.text,
    endMark,
    "\t\treturn { planet, sign: AstroConst.LIST_SIGNS[ranSign], house: ranHouse };",
    "\t},",
    "};",
    "",
    "// ── 移动端可测试性注入（非原版逐字）──",
    "// 原版 randomNum 直取 Math.random()（不可复现）。此处以同式换入外部随机源：",
    "// `Math.floor(random()*10^exp)` 与原版 `Math.floor(Math.random()*10^exp)` 逐点等价（见 parity 测试）。",
    "export function randomNumWithSource(exp, random){",
    "\tlet expn = exp > 0 ? exp : 4;",
    "\tlet p = Math.pow(10, expn);",
    "\tlet num = Math.floor((typeof random === 'function' ? random() : Math.random()) * p);",
    "\treturn num;",
    "}",
    "",
    "// 移动端投掷入口：state = { tradition }（原版 genParams 只从此处读 state）；random 缺省 = 原版 randomNum。",
    "export function rollDice(state, random){",
    "\tconst source = typeof random === 'function' ? random : null;",
    "\tconst rng = (exp) => (source ? randomNumWithSource(exp, source) : randomNum(exp));",
    "\treturn DiceRollCore.genParamsRoll.call({ state: state || {} }, rng);",
    "}",
  ].join("\r\n");

  const header = eol([
    "/* [vendored-dice] generated 产物 · 骰子占纯逻辑（原版 DiceMain.js 逐字提取 + 移动端可测试性注入）",
    ` * 原版路径: ${DICE_MAIN}`,
    ` * 原版 sha256: ${sources[DICE_MAIN]}`,
    ` * 另有 utils/helper.js 的 randomNum 逐字提取（原版 sha256: ${sources[UTILS_HELPER]}）。`,
    " * 本文件为生成产物（scripts/generate-horary-dice-oracle.cjs），请勿手改；",
    " * 星体行 / 相位段 / 快照全文 / 抽签段 / 星池常量一字未改，仅前置 `export ` 与包裹容器；",
    " * mobileShims = [randomNumWithSource, rollDice]（可测试性注入，不改算法）；",
    " * 逐字复核见 web/tests/dice-original-source-parity.test.ts。",
    " */",
  ].join("\n"));
  const imports = eol([
    "import * as AstroConst from '../../renderers/astroClassical/astroConst.js';",
    "import * as AstroText from '../../renderers/astroClassical/astroText.js';",
  ].join("\n"));
  const fileText = header + "\r\n" + BODY_MARK + imports + "\r\n\r\n" + body.join("\r\n\r\n") + "\r\n\r\n" + rollWrapper + "\r\n";
  fs.mkdirSync(DICE_OUT, { recursive: true });
  fs.writeFileSync(path.join(DICE_OUT, "diceCore.js"), Buffer.from(fileText, "utf8"));
  return {
    "diceCore.js": {
      name: "diceCore.js",
      kind: "extracted",
      source: DICE_MAIN,
      originalSha256: sources[DICE_MAIN],
      vendoredSha256: sha256(Buffer.from(fileText, "utf8")),
      sources,
      slices,
      mobileShims: ["randomNumWithSource", "rollDice"],
    },
  };
}

// ─────────────────────── esbuild 直执行原版 ───────────────────────
async function bundleOriginal(entrySource, resolveDir, entryName, plugins, loader) {
  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir, sourcefile: entryName, loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "warning", plugins: plugins || [],
    loader: loader || {},
  });
  const outPath = path.join(resolveDir, `__${entryName}.cjs`);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}
const origPlugin = {
  name: "oracle-orig-resolve",
  setup(build) {
    build.onResolve({ filter: /^@orig:/ }, (args) => ({
      path: path.join(SRC, args.path.slice("@orig:".length).split("/").join(path.sep)) + ".js",
    }));
  },
};

// ─────────────────────── 卜卦输入盘：真实 Result + 旋转派生盘 ───────────────────────
const SIGNS_ORDER = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const objectKeys = (o) => Object.keys(o).sort();
function rotateSign(sign, deg) {
  const idx = SIGNS_ORDER.indexOf(sign);
  if (idx < 0) return sign;
  return SIGNS_ORDER[(idx + deg / 30 + 12) % 12];
}
/** 真实盘 → 整盘旋转 deg 度的派生输入（几何字段精确旋转；旋转后不再自洽的段与字段一律移除）。 */
function deriveRotation(real, deg) {
  const rulerOfSign = {};
  real.chart.houses.forEach((h) => { rulerOfSign[h.sign] = h.ruler; });
  if (Object.keys(rulerOfSign).length !== 12) throw new Error("真实盘未覆盖十二座宫主，无法派生旋转盘");
  const rot = (lon) => ((lon + deg) % 360 + 360) % 360;
  const signlonOf = (lon) => ((lon % 30) + 30) % 30;
  const objects = real.chart.objects.map((o) => {
    if (typeof o.lon !== "number") return { id: o.id, type: o.type, house: o.house, movedir: o.movedir, lonspeed: o.lonspeed };
    const lon = rot(o.lon);
    const sign = SIGNS_ORDER[Math.floor(lon / 30) % 12];
    const next = { id: o.id, type: o.type, lon, sign, signlon: signlonOf(lon), house: o.house };
    if (o.movedir !== undefined) next.movedir = o.movedir;
    if (o.lonspeed !== undefined) next.lonspeed = o.lonspeed;
    if (o.isVOC !== undefined) next.isVOC = o.isVOC;
    return next;
  });
  const houses = real.chart.houses.map((h) => {
    const lon = rot(h.lon);
    const sign = SIGNS_ORDER[Math.floor(lon / 30) % 12];
    return { id: h.id, type: h.type, lon, sign, signlon: signlonOf(lon), ruler: rulerOfSign[sign], planets: h.planets || [] };
  });
  const chart = {
    zodiacal: real.chart.zodiacal,
    date: real.chart.date,
    geo: real.chart.geo,
    hsys: real.chart.hsys,
    houses,
    objects,
    isDiurnal: real.chart.isDiurnal,
    timerStar: real.chart.timerStar,
    dayerStar: real.chart.dayerStar,
    dayofweek: real.chart.dayofweek,
  };
  // 等距旋转不改变相位角与容许度 → 相位表原样保留（仅 immediateAsp 为按度派生的紧凑表，移除）。
  const aspects = { normalAsp: JSON.parse(JSON.stringify(real.aspects && real.aspects.normalAsp ? real.aspects.normalAsp : {})) };
  return { params: { ...real.params }, chart, aspects };
}

function buildHoraryInputs(realText) {
  const real = JSON.parse(realText);
  const inputs = [{
    id: "real",
    kind: "real",
    rotationDeg: 0,
    label: "原版仓真实后端 Result（1990-06-15 10:30 +08:00 / 121e28 31n14，Regiomontanus）",
    result: real,
  }];
  for (let k = 1; k <= 11; k += 1) {
    const deg = k * 30;
    inputs.push({
      id: `rot${deg}`,
      kind: "derived-rotation",
      rotationDeg: deg,
      label: `真实盘整体黄经旋转 ${deg}°（合成输入：几何字段精确旋转；赤道坐标与后端按座/度派生段一并移除）`,
      result: deriveRotation(real, deg),
    });
  }
  return inputs;
}

// ─────────────────────── 金标用例矩阵 ───────────────────────
const CATEGORIES = ["general", "wealth", "lost", "family", "message", "property", "father", "mother", "pregnancy", "health", "lost_animal", "marriage", "trade", "lawsuit", "theft", "death", "travel", "career", "hope", "enemy"];
const SCHOOLS = ["classical", "renaissance", "strict", "sequence", "hellenistic", "medieval", "modern"];
const OVERRIDE_SETS = [
  null,
  { verdictProfile: "v2" },
  { accidentalMode: "lilly" },
  { lotsSet: "core15" },
  { moonPromotion: "apply" },
  { onePlanetBoth: "A" },
  { onePlanetBoth: "B" },
  { onePlanetBoth: "C" },
  { onePlanetBoth: "D" },
  { onePlanetBoth: "E" },
  { personScope: "spouse" },
  { personScope: "child" },
  { personScope: "parent", parentHousesVariant: "modern" },
  { personScope: "sibling" },
  { personScope: "friend" },
  { personScope: "boss" },
  { personScope: "pet" },
  { querentGender: "male" },
  { querentGender: "female" },
  { orbMode: "sequence" },
  { detectAbscission: true },
  { refranationAsDestruction: true, refranationIncludeSignChange: true },
  { collectionRequireReception: true },
  { oppositionVerdict: "yes_but" },
  { combustExemptConjAnswer: true },
  { vocMitigateSigns: true },
  { considerationsMode: "strict" },
  { considerationsMode: "lenient" },
  { considerationsMode: "ignore" },
  { perfectionStrict: "strict" },
  { perfectionStrict: "lenient" },
  { perfectionCandidates: "classical7" },
  { receptionForHardAspects: "strong" },
  { receptionForHardAspects: "strong_or_double_minor" },
  { receptionPerfection: true },
  { rescueAfterDestruction: true },
  { timingStationAware: true },
  { backendConditionNotes: true },
  { naturalSignifEnhanced: true },
  { includeOuter: true },
  { hourAgreementVariant: "lilly" },
  { hourAgreementVariant: "bonatti" },
  { timingVariant: "applied" },
  { timingVariant: "byHouse" },
  { timingModifiers: true },
  { timingSecondLaw: true },
  { ascEarlyDeg: 0, ascLateDeg: 30 },
  { ascEarlyDeg: 5, ascLateDeg: 25 },
  { antisciaOrb: 3 },
  { verdictProfile: "v2", accidentalMode: "lilly", lotsSet: "core15", moonPromotion: "apply", backendConditionNotes: true },
];
const ASSESSMENT_SETS = [
  { sincerityConfirmed: false, confirmYouthMatch: false, isEventChart: false },
  { sincerityConfirmed: true, confirmYouthMatch: true, isEventChart: false },
  { sincerityConfirmed: true, confirmYouthMatch: false, isEventChart: true },
];

/** 与测试同式：除 facts（输入侧已单独冻结）外全部中间量定型。 */
function condense(judgment) {
  const out = {};
  for (const key of objectKeys(judgment || {})) {
    if (key === "facts") continue;
    out[key] = judgment[key];
  }
  return JSON.parse(JSON.stringify(out));
}

function buildHoraryCases(ORIG, inputs) {
  const cases = [];
  const byId = new Map(inputs.map((i) => [i.id, i]));
  const push = (inputId, category, school, overrides, assessments, questionText, castingCamp) => {
    const input = byId.get(inputId);
    // 自评三态缺省=面板缺省（真诚自评勾选、体貌不合、非事件盘）——显式落进用例，重放侧逐字同式。
    const assess = assessments || { sincerityConfirmed: true, confirmYouthMatch: false, isEventChart: false };
    const opts = { ...ORIG.horaryJudgeOpts(school, overrides || null, {}), ...assess };
    const judgment = ORIG.runHorary(input.result, category, opts);
    if (!judgment) throw new Error(`原版未产出判定 ${inputId}/${category}/${school}`);
    const snapshot = ORIG.buildHorarySnapshot(judgment, input.result, { questionText, castingCamp });
    cases.push({
      id: `${inputId}|${category}|${school}|${cases.length}`,
      inputId, category, school,
      overrides: overrides || null,
      assessments: assess,
      questionText, castingCamp,
      fields: condense(judgment),
      snapshotSha: sha256(Buffer.from(snapshot, "utf8")),
    });
  };
  // A1 真实盘 × 全部问题类别（含问句/阵营入快照）
  CATEGORIES.forEach((category, i) => {
    const questionText = ["这桩买卖能成吗", "失物还能寻回吗", "婚姻能否成事", ""][i % 4];
    const castingCamp = ["astrologer", "querent", "midpoint"][i % 3];
    push("real", category, "classical", null, null, questionText, castingCamp);
  });
  // A2 旋转派生盘 × 六个问题类别
  const derivedCats = ["general", "marriage", "wealth", "theft", "health", "career"];
  inputs.filter((i) => i.kind !== "real").forEach((input) => {
    derivedCats.forEach((category) => push(input.id, category, "classical", null, null, "", "astrologer"));
  });
  // B 七档流派 × 三个问题类别
  SCHOOLS.forEach((school) => {
    ["general", "career", "lost"].forEach((category) => push("real", category, school, null, null, "", "astrologer"));
  });
  // C 判读参数矩阵（真实盘；类别轮转以覆盖 nothing/topic/theft 分支）
  OVERRIDE_SETS.forEach((overrides, i) => {
    if (!overrides) return;   // null 已在 A1/B 覆盖
    push("real", CATEGORIES[(i * 3) % CATEGORIES.length], "classical", overrides, null, "", "astrologer");
  });
  // D 自评三态（真诚自评 / 年轻体貌合上升 / 事件盘）
  ASSESSMENT_SETS.forEach((assessments, i) => {
    push("real", ["general", "health", "career"][i], "classical", null, assessments, "", "astrologer");
  });
  return cases;
}

// ─────────────────────── 骰子：注入随机源执行原版 genParams ───────────────────────
function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return (s >>> 0) / 0xffffffff;
  };
}
const DICE_WRITE_HELPER = `// 生成期 stub（ESM）：原版 utils/helper.js 的 randomNum（同式换入确定性随机源）+ 骰子页用到的两个工具。
let __draws = null;
let __at = 0;
export function __setDraws(draws){ __draws = draws; __at = 0; }
export function randomNum(exp){
	let expn = exp > 0 ? exp : 4;
	let p = Math.pow(10, expn);
	const u = (__draws && __at < __draws.length) ? __draws[__at++] : Math.random();
	let num = Math.floor(u * p);
	return num;
}
export function randomStr(){ return 'stub'; }
export function gcj02ToGps(lat, lon){ return { lat, lon }; }
export default { randomNum, randomStr, gcj02ToGps };
`;
const DICE_WRITE_DATETIME = `// 生成期 stub（ESM）：原版 components/comp/DateTime 的最小格式面（yyyy-MM-dd / HH:mm:ss / ad / zone）。
let __now = { year: 2000, month: 1, date: 1, hour: 0, minute: 0, second: 0, zone: '+08:00' };
export function __setNow(v){ __now = v; }
export default class DateTime {
	constructor(o){
		const src = (o && o.year !== undefined) ? o : __now;
		this.ad = (o && o.ad !== undefined) ? o.ad : 1;
		this.zone = (o && o.zone) || src.zone || __now.zone;
		this._y = src.year; this._M = src.month; this._d = src.date;
		this._h = src.hour; this._m = src.minute; this._s = src.second;
	}
	format(fmt){
		const p = (n) => (n < 10 ? '0' + n : '' + n);
		if(fmt === 'yyyy-MM-dd'){ return this._y + '-' + p(this._M) + '-' + p(this._d); }
		if(fmt === 'HH:mm:ss'){ return p(this._h) + ':' + p(this._m) + ':' + p(this._s); }
		throw new Error('骰子金标未声明的时刻格式 ' + fmt);
	}
}
`;
const DICE_WRITE_MOMENT = `// 生成期 stub（ESM）：原版 moment().utcOffset(zone) 的墙钟读数（取值由用例注入）。
let __now = { year: 2000, month: 1, date: 1, hour: 0, minute: 0, second: 0 };
export function __setNow(v){ __now = v; }
export default function moment(){
	return { utcOffset: () => ({
		year: () => __now.year, month: () => __now.month, date: () => __now.date,
		hour: () => __now.hour, minute: () => __now.minute, second: () => __now.second,
	}) };
}
`;
const STUB_NAMESPACE = "dice-oracle-stub";
/** PC 组件依赖（antd / AstroChart / xq-ui …）一律不执行：按**导入方实际引用的具名导出**生成占位。 */
function stubContents(spec, importer) {
  const names = new Set();
  let importerText = "";
  try { importerText = fs.readFileSync(importer, "utf8"); } catch { importerText = ""; }
  const esc = spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // `[^;]*?` 保证不跨越语句边界（import 语句以 `;` 收），否则会从前一条 import 一路吞到本条。
  const re = new RegExp(`import([^;]*?)from\\s*['"]${esc}['"]`, "g");
  const valid = (name) => /^[A-Za-z_$][\w$]*$/.test(name);
  let m = re.exec(importerText);
  while (m) {
    const clause = m[1].trim();
    const braces = clause.match(/\{([\s\S]*)\}/);
    if (braces) {
      braces[1].split(",").forEach((raw) => {
        const name = raw.trim().split(/\s+as\s+/)[0].trim();   // 导出名（`A as B` 取 A）
        if (valid(name)) names.add(name);
      });
    } else if (!clause.includes("*")) {
      const name = clause.replace(/,$/, "").trim();
      if (valid(name)) names.add(name);
    }
    m = re.exec(importerText);
  }
  const any = "const any = new Proxy(function(){}, { get: (t, k) => (k === 'then' ? undefined : any), apply: () => any, construct: () => any });";
  const lines = [any, "export default any;"];
  for (const name of names) lines.push(`export const ${name} = any;`);
  return lines.join("\n") + "\n";
}
function diceStubPlugin() {
  const special = { helper: "helper.js", DateTime: "datetime.js", moment: "moment.js" };
  return {
    name: STUB_NAMESPACE,
    setup(build) {
      build.onResolve({ filter: /^@orig:/ }, (args) => ({
        path: path.join(SRC, args.path.slice("@orig:".length).split("/").join(path.sep)) + ".js",
      }));
      build.onResolve({ filter: /^@stub:/ }, (args) => ({ path: path.join(SCRATCH, args.path.slice("@stub:".length)) }));
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.path.startsWith("@orig:") || args.path.startsWith("@stub:")) return null;
        // constants/ 与 divination/ 走原版真身（AstroConst.LIST_SIGNS 等纯数据），其余一律 stub。
        if (args.path.startsWith(".")) {
          const resolved = path.resolve(path.dirname(args.importer), args.path);
          const norm = resolved.split(path.sep).join("/");
          if (/\/src\/(constants|divination|data)\//.test(norm)) {
            for (const ext of [".js", ".json", ""]) {
              if (fs.existsSync(resolved + ext) && fs.statSync(resolved + ext).isFile()) return { path: resolved + ext };
            }
          }
        }
        const base = args.path.slice(args.path.lastIndexOf("/") + 1);
        if (Object.prototype.hasOwnProperty.call(special, base)) {
          return { path: path.join(SCRATCH, special[base]) };
        }
        return { path: "stub:" + base, namespace: STUB_NAMESPACE, pluginData: { spec: args.path, importer: args.importer } };
      });
      build.onLoad({ filter: /.*/, namespace: STUB_NAMESPACE }, (args) => ({
        contents: stubContents(args.pluginData.spec, args.pluginData.importer),
        loader: "js",
      }));
    },
  };
}

async function buildDiceOracle(diceCoreMeta, realResult) {
  fs.mkdirSync(SCRATCH, { recursive: true });
  fs.writeFileSync(path.join(SCRATCH, "helper.js"), DICE_WRITE_HELPER, "utf8");
  fs.writeFileSync(path.join(SCRATCH, "datetime.js"), DICE_WRITE_DATETIME, "utf8");
  fs.writeFileSync(path.join(SCRATCH, "moment.js"), DICE_WRITE_MOMENT, "utf8");

  const diceText = readOriginalText(DICE_MAIN);
  const consts = DICE_CONSTS.map((n) => extractConst(diceText, n).text).join("\r\n");
  const funcs = DICE_FUNCTIONS.map((n) => extractFunction(diceText, n).text).join("\r\n\r\n");
  const entry = [
    "import * as AstroConst from '@orig:constants/AstroConst';",
    "import * as AstroText from '@orig:constants/AstroText';",
    "import DiceMain from '@orig:components/dice/DiceMain';",
    "import { __setDraws } from '@stub:helper.js';",
    "import { __setNow } from '@stub:datetime.js';",
    "import { __setNow as __setMomentNow } from '@stub:moment.js';",
    consts,
    funcs,
    "module.exports = { DiceMain, __setDraws, __setNow, __setMomentNow, msg, splitDegree, buildChartObjectLines, buildChartAspectLines, buildDiceSnapshotText };",
  ].join("\r\n\r\n");
  const ORIG = await bundleOriginal(entry, SCRATCH, "diceOriginal", [diceStubPlugin()], { ".js": "jsx" });
  for (const name of ["DiceMain", "buildChartObjectLines", "buildChartAspectLines", "buildDiceSnapshotText", "msg", "splitDegree"]) {
    if (!ORIG[name]) throw new Error("骰子原版未能执行: " + name);
  }

  // ── 投掷金标：≥100 组，注入确定性抽取序列，由原版 genParams 真算 ──
  const rolls = [];
  const states = [];
  const rng = makeRng(20261017);
  for (let i = 0; i < 128; i += 1) {
    const tradition = i % 2 === 0 ? 1 : 0;
    const state = {
      tradition,
      zone: ["+08:00", "+00:00", "-05:00", "+05:30"][i % 4],
      lon: ["121e28", "0e00", "74w00", "77e13"][i % 4],
      lat: ["31n14", "0n00", "40s42", "28n36"][i % 4],
      gpsLon: [121.4667, 0, -74, 77.2167][i % 4],
      gpsLat: [31.2333, 0, -40.7, 28.6][i % 4],
      hsys: [0, 1, 2, 3][i % 4],
      zodiacal: [0, 1][i % 2],
      siderealAyanamsa: ["", "Lahiri"][i % 2],
      virtualPointReceiveAsp: [0, 1][i % 2],
    };
    // 抽取序列：覆盖 [0,1) 全域（含边界档），使 12 座/12 宫/两档星池全部出现。
    const draws = [rng(), rng(), rng()];
    if (i % 16 === 0) draws[0] = 0;
    if (i % 16 === 8) draws[0] = 0.9999999;
    const wall = {
      year: 2026, month: (i % 12) + 1, date: (i % 28) + 1,
      hour: i % 24, minute: (i * 7) % 60, second: (i * 13) % 60,
    };
    ORIG.__setDraws(draws);
    ORIG.__setNow({ ...wall, zone: state.zone });
    ORIG.__setMomentNow({ year: wall.year, month: wall.month - 1, date: wall.date, hour: wall.hour, minute: wall.minute, second: wall.second });
    const params = ORIG.DiceMain.prototype.genParams.call({ state });
    rolls.push({
      id: `roll${i}`,
      state,
      draws,
      paramsEcho: { date: params.date, time: params.time, zone: params.zone, lon: params.lon, lat: params.lat, tradition: params.tradition },
      expect: { planet: params.planet, sign: params.sign, house: params.house },
    });
    states.push(state);
  }
  const drawConsumedOk = rolls.every((r) => r.draws.length === 3);
  if (!drawConsumedOk) throw new Error("原版抽签段抽取次数不是 3 次/组");

  // ── 文本金标：星体行 / 相位段 / 快照全文 ──
  const realChart = realResult.chart;
  const synthetic = {
    chart: {
      houses: [{ id: "House1" }, { id: "House2" }, { id: "House3" }],
      objects: [
        { id: "Sun", house: "House1", signlon: 15.3, sign: "Taurus", lonspeed: 0.98 },
        { id: "Moon", house: "House1", signlon: 2.7, sign: "Gemini" },
        { id: "Mars", house: "House3", signlon: 28.9, sign: "Leo", lonspeed: -0.2 },
        { id: "Asc", house: "House1", signlon: 1.0, sign: "Aries" },
      ],
      aspects: {
        normalAsp: {
          Sun: {
            Applicative: [{ id: "Moon", asp: 120, orb: 2.5347 }],
            Exact: [],
            Separative: [{ id: "Mars", asp: 90, orb: 0 }],
            None: [{ id: "Venus", asp: 60 }],
          },
        },
      },
    },
  };
  const texts = [];
  const addText = (fn, label, input, expected) => {
    texts.push({
      id: `${fn}#${texts.length}`,
      fn, label, input,
      expected,
      sha256: typeof expected === "string" ? sha256(Buffer.from(expected, "utf8")) : undefined,
    });
  };
  const chartInputs = [
    { label: "真实后端 Result 的 chart（31 星体 / 12 宫）", value: { chart: realChart } },
    { label: "真实后端 Result 的 chart（含 aspects.normalAsp）", value: { chart: { ...realChart, aspects: realResult.aspects } } },
    { label: "合成小盘（含逆行 lonspeed<0 与无速度角点）", value: synthetic },
    { label: "空 chart（无 houses / 无 objects）", value: { chart: {} } },
    { label: "null", value: null },
  ];
  for (const item of chartInputs) {
    addText("buildChartObjectLines", item.label, [item.value], ORIG.buildChartObjectLines(item.value));
    addText("buildChartAspectLines", item.label, [item.value], ORIG.buildChartAspectLines(item.value));
  }
  const paramsBase = { date: "1990-06-15", time: "10:30:00", zone: "+08:00", lon: "121e28", lat: "31n14", tradition: 1 };
  const paramsFull = { ...paramsBase, tradition: 0 };
  addText("buildDiceSnapshotText", "真实 Result 为背景天象盘（无骰子盘）", [paramsBase, { planet: "Saturn", sign: "Leo", house: 6, diceChart: null, chart: { chart: realChart } }, "测试问句"],
    ORIG.buildDiceSnapshotText(paramsBase, { planet: "Saturn", sign: "Leo", house: 6, diceChart: null, chart: { chart: realChart } }, "测试问句"));
  addText("buildDiceSnapshotText", "两盘皆为真（骰子盘=天象盘同源样本）", [paramsFull, { planet: "Moon", sign: "Cancer", house: 0, diceChart: { chart: realChart }, chart: { chart: realChart } }, ""],
    ORIG.buildDiceSnapshotText(paramsFull, { planet: "Moon", sign: "Cancer", house: 0, diceChart: { chart: realChart }, chart: { chart: realChart } }, ""));
  addText("buildDiceSnapshotText", "两盘未取数（缺 chart）", [paramsBase, { planet: "Uranus", sign: "Aquarius", house: 11, diceChart: null, chart: null }, "未取数"],
    ORIG.buildDiceSnapshotText(paramsBase, { planet: "Uranus", sign: "Aquarius", house: 11, diceChart: null, chart: null }, "未取数"));
  addText("buildDiceSnapshotText", "合成小盘两盘 + 逆行", [paramsFull, { planet: "Mars", sign: "Leo", house: 2, diceChart: synthetic, chart: synthetic }, "合成"],
    ORIG.buildDiceSnapshotText(paramsFull, { planet: "Mars", sign: "Leo", house: 2, diceChart: synthetic, chart: synthetic }, "合成"));

  // ── 单元金标：msg / splitDegree ──
  const units = [];
  const msgIds = [null, undefined, "Sun", "Moon", "Saturn", "Uranus", "North Node", "South Node", "Asc", "MC", "House1", "House12", "Aries", "Pisces", "Purple Clouds", "Dark Moon", "zzz"];
  msgIds.forEach((id, i) => units.push({ id: `msg${i}`, fn: "msg", input: id === undefined ? null : id, expected: ORIG.msg(id) }));
  [0, 1, 15.5, 29.999, 30, -0.25, 359.999, 360, 372.5, 1e9, "12.5", null].forEach((v, i) => {
    units.push({ id: `split${i}`, fn: "splitDegree", input: v, expected: ORIG.splitDegree(v) });
  });

  return {
    rolls,
    texts,
    units,
    meta: {
      originalSource: DICE_MAIN,
      helperSource: UTILS_HELPER,
      originalFunction: "DiceMain.prototype.genParams",
      randomInjection: "生成期以 esbuild 直执行未改动的 DiceMain.js，仅把 utils/helper.randomNum 的 Math.random() 换入确定性抽取序列（同式 floor(u*10^exp)）；移动端 diceCore.js 用同一注入口径回放。",
      stubs: ["utils/helper.js(randomNum/randomStr/gcj02ToGps)", "components/comp/DateTime.js(仅 yyyy-MM-dd / HH:mm:ss / ad / zone)", "moment(仅 utcOffset 墙钟读数)", "antd / AstroChart / xq-ui / request 等 PC 组件（一律不执行）"],
      realInputSource: "divination/engine/__tests__/fixtures/realChartResult.json",
      diceCoreSha256: diceCoreMeta.vendoredSha256,
    },
  };
}

// ─────────────────────── 主流程 ───────────────────────
async function main() {
  fs.mkdirSync(SCRATCH, { recursive: true });
  const horaryMeta = {
    basis: "卜卦：原版 astrostudyui/src 未改动 JS 经 esbuild 独立执行；HoraryMain/HoraryJudgment 纯逻辑与 AstroHelper 经纬换算逐字提取后同场执行。"
      + "输入盘 = 原版仓真实后端 Result（realChartResult.json）一份 + 其按 30° 整倍旋转的派生盘 11 份（合成输入：几何字段精确旋转，"
      + "旋转后不再自洽的赤道坐标与后端按座/度派生段一律移除，见 meta.golden.derivedPolicy）。",
    originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
    headerBegin: HEADER_HORARY,
    bodyMark: BODY_MARK,
    files: {},
    extracted: {},
    golden: {
      realSource: "divination/engine/__tests__/fixtures/realChartResult.json",
      derivedPolicy: "派生输入 = 真实盘整体黄经 +k×30°：objects/houses 的黄经/座/宫内度精确旋转，宫主按十二座庙主表随座重取（该表由真实盘 12 宫反查校验）；"
        + "等距旋转不改变相位角与容许度故 aspects.normalAsp 原样保留；赤道坐标（ra/decl/azimuth/altitude/size）、28 宿/月宿、必备尊贵（selfDignity/dignities/score/isPeregrining）、"
        + "度性/特殊度/monomoiria/ninthPart/darijan、后端的接纳 receptions / 互容 mutuals / 围攻 surround / 映点 antiscias / 恒星 stars / 阿拉伯点 lots / immediateAsp 一律移除——"
        + "这些字段旋转后不再自洽，宁可如实缺省（同时覆盖「后端段缺失」路径）。",
      inputCount: 0,
      caseCount: 0,
      schools: SCHOOLS,
      categories: CATEGORIES,
      overrideSets: OVERRIDE_SETS.filter(Boolean).length,
      assessmentSets: ASSESSMENT_SETS.length,
    },
  };
  horaryMeta.files = writeVendoredHoraryFiles();
  horaryMeta.extracted["horaryCore.js"] = writeHoraryCore();
  horaryMeta.extracted["astroHelper.js"] = writeAstroHelperShim();
  const diceCoreMeta = writeDiceCore();
  console.log(`已写出 ${Object.keys(horaryMeta.files).length} 个卜卦 vendored 文件 + horaryCore/astroHelper + diceCore`);

  // —— 卜卦金标 ——
  globalThis.localStorage = globalThis.localStorage || { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  const horaryEntry = [
    "import { runHorary } from '@orig:divination/horary/horaryEngine';",
    "import { horaryJudgeOpts, schoolOf, HORARY_SCHOOL_ORDER } from '@orig:divination/horary/horarySchools';",
    "import { buildHorarySnapshot } from '@orig:divination/horary/horarySnapshot';",
    "import { buildHoraryOverlay, __resetHoraryOverlayMemoForTest } from '@orig:components/horary/horaryOverlayData';",
    "import { turnedHouseOf } from '@orig:divination/horary/significators';",
    "module.exports = { runHorary, horaryJudgeOpts, schoolOf, HORARY_SCHOOL_ORDER, buildHorarySnapshot, buildHoraryOverlay, __resetHoraryOverlayMemoForTest, turnedHouseOf };",
  ].join("\r\n");
  const ORIG = await bundleOriginal(horaryEntry, SCRATCH, "horaryOriginal", [origPlugin]);
  const realText = readOriginalText("divination/engine/__tests__/fixtures/realChartResult.json");
  const realResult = JSON.parse(realText);
  const inputs = buildHoraryInputs(realText);
  const cases = buildHoraryCases(ORIG, inputs);
  // 叠加层（中栏判读叠层）取样：真实盘 × 四子层开关
  const overlayCases = [];
  const overlayToys = [
    { questionCategory: "general" },
    { questionCategory: "marriage", overlayAntiscia: false },
    { questionCategory: "career", overlayStars: false, overlayPerfection: false },
    { questionCategory: "general", overlayTerms: false, overlayAntiscia: false, overlayOverlayStars: false },
    { questionCategory: "theft", horaryOverrides: { includeOuter: true } },
  ];
  overlayToys.forEach((extra, i) => {
    ORIG.__resetHoraryOverlayMemoForTest();
    const value = ORIG.buildHoraryOverlay(realResult, extra);
    overlayCases.push({ id: `overlay${i}`, extra: JSON.parse(JSON.stringify(extra)), overlay: JSON.parse(JSON.stringify(value === undefined ? null : value)) });
  });
  horaryMeta.golden.inputCount = inputs.length;
  horaryMeta.golden.caseCount = cases.length;
  horaryMeta.golden.overlayCases = overlayCases.length;
  const horaryOut = {
    schema: "horosa.horary-original-source-oracle/1",
    meta: horaryMeta,
    inputs,
    cases,
    overlayCases,
  };
  fs.mkdirSync(path.dirname(HORARY_FIXTURE), { recursive: true });
  fs.writeFileSync(HORARY_FIXTURE, JSON.stringify(horaryOut) + "\n");
  console.log(`已写出 ${HORARY_FIXTURE}：${cases.length} 例 / ${inputs.length} 输入盘 / ${overlayCases.length} 叠层例`);

  // —— 骰子金标 ——
  const dice = await buildDiceOracle(diceCoreMeta["diceCore.js"], realResult);
  const diceOut = {
    schema: "horosa.dice-original-source-oracle/1",
    meta: {
      basis: "骰子：原版 DiceMain.js 经 esbuild 独立执行（PC 组件/antd/moment 以 stub 占位，constants/divination 取原版真身）；"
        + "抽签段、星体行、相位段、快照全文另经逐字提取后同场执行。",
      originalRoot: horaryMeta.originalRoot,
      headerBegin: HEADER_DICE,
      bodyMark: BODY_MARK,
      files: {},
      extracted: diceCoreMeta,
      golden: {
        rollCases: dice.rolls.length,
        textCases: dice.texts.length,
        unitCases: dice.units.length,
        originalSource: dice.meta.originalSource,
        originalFunction: dice.meta.originalFunction,
      },
    },
    rolls: dice.rolls,
    texts: dice.texts,
    units: dice.units,
  };
  fs.writeFileSync(DICE_FIXTURE, JSON.stringify(diceOut) + "\n");
  console.log(`已写出 ${DICE_FIXTURE}：${dice.rolls.length} 投掷 / ${dice.texts.length} 文本 / ${dice.units.length} 单元例`);

  // 清理 esbuild 产物（stub 保留在 gitignore 的 web/scratch 下，便于复核）
  for (const name of ["__horaryOriginal.cjs", "__diceOriginal.cjs"]) {
    const p = path.join(SCRATCH, name);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  const sizes = [HORARY_FIXTURE, DICE_FIXTURE].map((p) => `${path.basename(p)}=${(fs.statSync(p).size / 1024).toFixed(0)}KB`);
  console.log("完成：" + sizes.join(" "));
}

main().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
