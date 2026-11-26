/**
 * 原版 → 本仓「占星 AI 快照」族的逐字移植脚本（task-14）。
 *
 * 用途：把星阙原版（astrostudyui）的 AI 快照构建器逐字搬到
 * `web/src/ai/original/astro/`，文件头自动写入「原版相对路径 + sha256 + 行数」，
 * 便于日后回原版复核逐字一致性（重跑本脚本即是重放移植）。
 *
 * 口径：
 *  - 只改下列最小项：import 路径（指向本仓既有移植）、`require` → ESM import、
 *    `buildEgyptSectionLines` → 本目录 astroEgyptLines（未移植，零输出）；
 *  - 函数体 / 变量名 / 文案顺序一律不改；
 *  - 缺依赖时不静默补：脚本会抛错并列出缺项。
 *
 * 运行：node scripts/ai-oracle/port-astro-original.mjs
 *      （环境变量 HOROSA_ORIGINAL_SRC 可覆盖原版 src 根路径）
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ORIGINAL_SRC =
  process.env.HOROSA_ORIGINAL_SRC ||
  "C:\\Users\\mi\\Desktop\\Horosa\\Horosa-Web-App-comprehensively-improved-Windows\\local\\workspace\\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\\astrostudyui\\src";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const OUT_DIR = path.join(REPO_ROOT, "web", "src", "ai", "original", "astro");

/** 逐字移植清单：原版相对路径 → 本仓文件名 + import 改写表 + 头注释补充。 */
const PORTS = [
  {
    src: "utils/planetHouseInfo.js",
    out: "planetHouseInfo.ts",
    rewrites: [],
    note: "原文件无 import，函数体零改动。",
  },
  {
    src: "utils/timeBasisLine.js",
    out: "timeBasisLine.ts",
    rewrites: [],
    note: "原文件无 import，函数体零改动。",
  },
  {
    src: "divination/data/bodyParts.js",
    out: "bodyParts.ts",
    rewrites: [
      ["from './signs'", "from '../../../renderers/astroClassical/signs'"],
    ],
    note: "import 改指本仓 renderers/astroClassical/signs.js（同一 SIGNS 表）。",
  },
  {
    src: "utils/astroPatternOverview.js",
    out: "astroPatternOverview.ts",
    rewrites: [
      [
        "import { SIGNS } from '../divination/data/signs';",
        "import { SIGNS } from '../../../renderers/astroClassical/signs';",
      ],
      [
        "import { computeDispositors, chartIdOfKey, keyOfChartId } from './dispositorChain';",
        "import { computeDispositors } from '../../../platform/zeri/dispositorChain';\\nimport { chartIdOfKey, keyOfChartId } from '../../../renderers/astroClassical/chartUtils';",
      ],
      [
        "import * as AstroConst from '../constants/AstroConst';",
        "import * as AstroConst from '../../../renderers/astroClassical/astroConst';",
      ],
    ],
    note:
      "computeDispositors 取自本仓 platform/zeri/dispositorChain.js；chartIdOfKey/keyOfChartId 取自本仓 renderers/astroClassical/chartUtils.js（两者即原 ./dispositorChain 在本仓的落点）。",
  },
  {
    src: "utils/profectionSummary.js",
    out: "profectionSummary.ts",
    rewrites: [
      [
        "import * as AstroConst from '../constants/AstroConst';",
        "import * as AstroConst from '../../../renderers/astroClassical/astroConst';",
      ],
      [
        "import * as AstroText from '../constants/AstroText';",
        "import * as AstroText from '../../../renderers/astroClassical/astroText';",
      ],
      [
        "import DateTime from '../components/comp/DateTime';",
        "import DateTime from '../../../platform/mundane/nativeDateTime';",
      ],
      [
        "import { SIGNS } from '../divination/data/signs';",
        "import { SIGNS } from '../../../renderers/astroClassical/signs';",
      ],
    ],
    note:
      "import 改指本仓既有移植；`components/comp/DateTime` → 本仓 platform/mundane/nativeDateTime.ts（API 同原版：parse(str,'YYYY-MM-DD HH:mm:ss') / setZone / calcJdn / format / ad / zone）。",
  },
];

/** astroAiSnapshot.js 的 import 区（原文件第 1–25 行）整体替换为本块。 */
const ASTRO_IMPORT_BLOCK = `import { scheduleStorageWrite } from './deferredStorage';
import { buildTimeBasisLine } from './timeBasisLine';
import { lazySnapshotBuildEnabled } from './perfFlags';
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { appendPlanetHouseInfoById } from './planetHouseInfo';
import * as Constants from './constants';
import buildFacts from '../../../renderers/astroClassical/chartFacts';
import { runLifespan } from '../../../renderers/astroClassical/lifespanEngine';
import { bodyPartsOf, degreePosition } from './bodyParts';
import { buildPatternOverview } from './astroPatternOverview';
import { SIGNS } from '../../../renderers/astroClassical/signs';
import { buildEgyptSectionLines } from './astroEgyptLines';
import { classicalBackendOverridesFromFields, classicalGlobalValue, classicalSnapshotNeverSig } from '../../../renderers/astroClassical/classicalChartGlobals';
import { currentEgyptSchool, egyptSchoolFromFields } from '../../../renderers/astroEgypt/egyptianSchools';
import { buildDerivedHousesSnapshotLines, buildKlimataSnapshotLines, buildEminenceSnapshotLines, buildThemaMundiSnapshotLines } from '../../../renderers/astroClassical/astroClassicalDerived';
import { buildWholeSignRulerRows, buildHouseSystemRulerRows, resolveHouseSystem, derivedWholeSignLabelOf, rulerOfSign, WHOLE_SIGN_RULERS_HEADERS, HOUSE_SYSTEM_RULERS_HEADERS } from '../../../renderers/astroClassical/wholeSignRulers';
import { getObjectsMapPure as getObjectsMap } from '../../../renderers/astroClassical/fortuneChartPrimitives';

// ── 以下 4 行取自原文件第 17-20 行（原版把该局部函数写在 import 区中间，逐字保留）──
// [WP-4] 全局仓安全读(headless/jest 环境 storage 缺失守默认)。
function classicalGlobalValueSafe(key){
	try{ return classicalGlobalValue(key); }catch(e){ return undefined; }
}

`;

const ASTRO_NOTE = `移植口径（task-14 约定）：函数体、变量名、文案顺序**逐字不改**；仅做下列最小改动，逐条登记：
 *   1) import 路径改指本仓既有移植（renderers/astroClassical/* 等），语义不变；
 *   2) 原第 254 行 \`const { getObjectsMapPure: getObjectsMap } = require('./fortuneChartPrimitives')\`
 *      → 文件顶部 ESM import（浏览器/Vite 无 \`require\`）；
 *   3) \`buildEgyptSectionLines\` 改从本目录 \`./astroEgyptLines\` 导入 —— 原版把它写在
 *      components/astro/AstroEgypt.js（React 组件文件）内，本仓尚未移植该纯函数，故该段零输出
 *      （不产空段头）；未移植登记见文件末尾 NOT_PORTED_ORIGINAL_SEGMENTS；
 *   4) 原版 saveAstroAISnapshot 的 localStorage/global 双写由本仓统一快照仓库
 *      web/src/ai/techniqueSnapshots.ts 承担（见 astroSnapshotPersist.ts），
 *      buildAstroSnapshotContent/createAstroSnapshotSignature 等纯函数一字不动。`;

function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function header({ src, sha, lines, note }) {
  return `// @ts-nocheck
/**
 * 星阙原版 \`${src}\` —— 逐字移植（本仓 web/src/ai/original/astro/）。
 *
 * 原版来源：astrostudyui/src/${src}
 * 原版 sha256：${sha}
 * 原版行数：${lines}
 *
 * ${note}
 *
 * 重新生成：node scripts/ai-oracle/port-astro-original.mjs
 */

`;
}

async function readOriginal(rel) {
  const abs = path.join(ORIGINAL_SRC, rel);
  const buf = await readFile(abs);
  const text = buf.toString("utf8");
  return { abs, text, sha: sha256(buf) };
}


/** task-14 追加（非原版内容，仅为可核对性）：本文件里**未移植**的原版段落登记。 */
const ASTRO_PORT_TAIL = `

/* ══════════════════════════════════════════════════════════════════════════════
 * task-14 追加（非原版内容，仅供核对）：本文件里**未移植**的原版段落登记。
 * 逐字移植的铁律是「文案不改」，所以缺段必须显式登记，而不是悄悄少一段。
 * 目前唯一零输出的段落是 [埃及历]（见 ./astroEgyptLines.ts 文件头说明）。
 * ══════════════════════════════════════════════════════════════════════════════ */
export const NOT_PORTED_ORIGINAL_SEGMENTS = ['埃及历(buildEgyptSectionLines)'] as const;
`;

/** 登记的改动（便于任务间复用）：把原文件里的私有 helper 提升为 export，函数体一字不改。 */
const EXPORT_PROMOTIONS = [
  "function msg(id){",
  "function splitDegree(degree){",
  "function formatSignDegree(sign, signlon){",
  "function gfmTableLines(headers, rows){",
  "function buildBaseInfoLines(chartObj, fields, options){",
];

function promoteExports(body) {
  let out = body;
  for (const needle of EXPORT_PROMOTIONS) {
    if (!out.includes(needle)) continue;
    out = out.replace(needle, `export ${needle}`);
  }
  return out;
}
async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  // 1) 主文件：astroAiSnapshot.js（替换 import 区 + require 行）
  const mainSrc = await readOriginal("utils/astroAiSnapshot.js");
  const mainLines = mainSrc.text.split(/\r?\n/);
  // 原文件第 26 行(index 25)起为正文（第 1–25 行为 import 区）。
  const body = mainLines.slice(25).join("\n");
  const requireLine =
    "const { getObjectsMapPure: getObjectsMap } = require('./fortuneChartPrimitives');";
  if (!body.includes(requireLine)) {
    throw new Error("astroAiSnapshot.js 结构变化：未找到 getObjectsMapPure 的 require 行，需人工复核 rewrite");
  }
  const bodyFixed = body.replace(
    requireLine,
    "// [移植改动 2] getObjectsMap 已改为顶部 ESM import（原为 require('./fortuneChartPrimitives')）。",
  );
  const mainOut =
    header({
      src: "utils/astroAiSnapshot.js",
      sha: mainSrc.sha,
      lines: mainLines.length,
      note: ASTRO_NOTE,
    }) +
    ASTRO_IMPORT_BLOCK +
    promoteExports(bodyFixed) +
    ASTRO_PORT_TAIL;
  await writeFile(path.join(OUT_DIR, "astroAiSnapshot.ts"), mainOut, "utf8");
  console.log(`[port] astroAiSnapshot.ts  <- utils/astroAiSnapshot.js  sha256=${mainSrc.sha}  lines=${mainLines.length}`);

  // 2) 依赖小件
  for (const port of PORTS) {
    const { text, sha } = await readOriginal(port.src);
    let out = text.replace(/^\uFEFF/, "");
    for (const [from, to] of port.rewrites) {
      if (!out.includes(from)) {
        throw new Error(`${port.src} 结构变化：未找到 import 行 ${from}`);
      }
      out = out.replace(from, to.replace(/\\n/g, "\n"));
    }
    const lines = text.split(/\r?\n/).length;
    const content =
      header({ src: port.src, sha, lines, note: port.note }) + out;
    await writeFile(path.join(OUT_DIR, port.out), content, "utf8");
    console.log(`[port] ${port.out}  <- ${port.src}  sha256=${sha}  lines=${lines}`);
  }
}

main().catch((err) => {
  console.error("[port] FAILED:", err?.message || err);
  process.exit(1);
});




