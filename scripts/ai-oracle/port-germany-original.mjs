/**
 * 原版 → 本仓「量化盘（germany）AI 快照」逐字移植生成器（task-14 第二批）。
 *
 * 生成物（web/src/ai/original/astro/）：
 *  - `germanySnapshot.ts`  ← components/germany/AstroMidpoint.js 的**纯函数区间**
 *      [13..288]  SA_KEY_LABEL/SNAP_URANIAN/fieldsToParams/msg/round3/splitDegree/aspectText/
 *                 formatSignDegree/pickAstroSections/buildHamburgLines
 *      [362..604] HF_FRAMES/buildHouseFramesSection/RECTIFY_TYPE_CN/buildRectifySection/
 *                 buildGermanySnapshotText
 *      跳过 [289..361]：warmGermanyMidpoint / buildGermanySnapshotForFields 是 async + 后端 request
 *      （取数层），不属纯文本构建。
 *  - `UranianSchools.ts`        ← components/germany/UranianSchools.js（88 行）
 *  - `uranianTnpReference.ts`   ← data/uranianTnpReference.js（85 行）
 *  - `UranianDialStyle.ts`      ← components/germany/UranianDialStyle.js（163 行）
 *
 * 登记的改动（仅 import 路径 + 2 个 shim）：
 *  - moment → ./momentShim（原版用 moment 只做 3 件事：解析/是否有效/格式化 YYYY-MM-DD）
 *  - memoBySignature.memoEnabled → ./memoShim（本仓固定 false = 不记忆化，行为等价于缓存关闭）
 *
 * 运行：node scripts/ai-oracle/port-germany-original.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ORIGINAL_SRC =
  process.env.HOROSA_ORIGINAL_SRC ||
  "C:\\Users\\mi\\Desktop\\Horosa\\Horosa-Web-App-comprehensively-improved-Windows\\local\\workspace\\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\\astrostudyui\\src";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const OUT_DIR = path.join(REPO_ROOT, "web", "src", "ai", "original", "astro");

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function header(srcRel, sha, lines, note) {
  return `// @ts-nocheck
/**
 * 星阙原版 \`${srcRel}\` —— 逐字移植（本仓 web/src/ai/original/astro/，task-14 第二批）。
 *
 * 原版来源：astrostudyui/src/${srcRel}
 * 原版 sha256：${sha}
 * 原版行数：${lines}
 *
 * ${note}
 *
 * 重新生成：node scripts/ai-oracle/port-germany-original.mjs
 */

`;
}

async function readOriginal(rel) {
  const abs = path.join(ORIGINAL_SRC, rel);
  const buf = await readFile(abs);
  return { text: buf.toString("utf8").replace(/^\uFEFF/, ""), sha: sha256(buf) };
}

/** 小件：整体逐字，只改 import 路径。 */
const SMALL_PORTS = [
  {
    src: "components/germany/UranianSchools.js",
    out: "UranianSchools.ts",
    rewrites: [["from '../../constants/AstroConst'", "from '../../../renderers/astroClassical/astroConst'"]],
    note: "整体逐字；仅 import 改指本仓 renderers/astroClassical/astroConst.js。",
  },
  {
    src: "data/uranianTnpReference.js",
    out: "uranianTnpReference.ts",
    rewrites: [
      ["from '../constants/AstroConst'", "from '../../../renderers/astroClassical/astroConst'"],
      ["from './uranianMeanings'", "from '../../../renderers/astroClassical/uranianMeanings'"],
    ],
    note: "整体逐字；AstroConst/uranianMeanings 改指本仓既有移植。",
  },
  {
    src: "components/germany/UranianDialStyle.js",
    out: "UranianDialStyle.ts",
    rewrites: [
      ["from '../../utils/safeStorage'", "from '../../../renderers/astroClassical/safeStorage'"],
      ["from '../../utils/memoBySignature'", "from './memoShim'"],
    ],
    note: "整体逐字；safeStorage 改指本仓 renderers/astroClassical/safeStorage.js，memoBySignature → ./memoShim（固定不记忆化，等价缓存关闭）。",
  },
];

/** germany 主文件：按行号区间逐字抽取纯函数（跳过 async 取数区间 289..361）。 */
const GERMANY_RANGES = [
  [13, 288],
  [362, 604],
];

const GERMANY_IMPORTS = `import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { classicalBackendOverridesFromFields, classicalBackendOverridesFromPlain } from '../../../renderers/astroClassical/classicalChartGlobals';
import { buildAstroSnapshotContent } from './astroAiSnapshot';
import { getStoredUranianDisplay, URANIAN_DISPLAY_EVENT } from './UranianDialStyle';
import { personalSetForSchool, schoolToBackendParams, SCHOOL_OPTIONS } from './UranianSchools';
import { medicalMeaning, factorLabel } from '../../../renderers/astroClassical/uranianMeanings';
import { tnpReferenceList, TNP_CALIBRE_NOTE, TNP_GROUP_LABEL } from './uranianTnpReference';
import { planetaryPictures, midpointList, spiegelContacts, solarArcDirections, compositeChart, SA_RATE, planetHouse, rectificationHits } from '../../../platform/relative/uranianDial';
import moment from './momentShim';

`;

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const notes = [];

  // 1) 三个小件
  for (const port of SMALL_PORTS) {
    const { text, sha } = await readOriginal(port.src);
    let out = text;
    for (const [from, to] of port.rewrites) {
      if (!out.includes(from)) throw new Error(`${port.src} 结构变化：未找到 ${from}`);
      out = out.replace(from, to);
    }
    const lines = text.split(/\r?\n/).length;
    await writeFile(
      path.join(OUT_DIR, port.out),
      header(port.src, sha, lines, port.note) + out,
      "utf8",
    );
    notes.push(`${port.out} <- ${port.src} (sha=${sha.slice(0, 12)}…, ${lines} 行)`);
  }

  // 2) germany 主文件
  const germanySrc = await readOriginal("components/germany/AstroMidpoint.js");
  const all = germanySrc.text.replace(/\r\n/g, "\n").split("\n");
  // 抽取区间若夹带原版 import 行，一律剔除（import 由下方 GERMANY_IMPORTS 统一声明）。
  const chunks = GERMANY_RANGES.map(([start, end]) =>
    all
      .slice(start - 1, end)
      .filter((line) => !/^\s*import\s/.test(line))
      .join("\n"),
  );
  const body = chunks.join("\n\n");
  const note = `逐字移植**纯函数区间**（不搬 React 组件与 async 取数层）：
 *   [13..288]   SA_KEY_LABEL/SNAP_URANIAN/fieldsToParams/msg/round3/splitDegree/aspectText/
 *               formatSignDegree/pickAstroSections/buildHamburgLines
 *   [362..604]  HF_FRAMES/buildHouseFramesSection/RECTIFY_TYPE_CN/buildRectifySection/
 *               buildGermanySnapshotText
 *   跳过 [289..361]：warmGermanyMidpoint / buildGermanySnapshotForFields 是 async 且自带
 *   \`request(Constants.ServerRoot + '/germany/midpoint')\` 的后端取数层（属「取数层」，不属格式化层）。
 * 登记的改动：仅 import 路径改指本仓既有移植 + 2 个 shim（moment→./momentShim、memoEnabled→./memoShim）；
 * 正文（含全角标点、缩进、文案顺序）逐字未改。`;
  await writeFile(
    path.join(OUT_DIR, "germanySnapshot.ts"),
    header("components/germany/AstroMidpoint.js", germanySrc.sha, all.length, note) +
      GERMANY_IMPORTS +
      body +
      "\n",
    "utf8",
  );
  notes.push(`germanySnapshot.ts <- components/germany/AstroMidpoint.js (sha=${germanySrc.sha.slice(0, 12)}…, 抽取 ${GERMANY_RANGES.map(([s, e]) => `${s}-${e}`).join(" + ")} 行)`);

  console.log("[port-germany]");
  for (const line of notes) console.log("  " + line);
}

main().catch((err) => {
  console.error("[port-germany] FAILED:", err?.message || err);
  process.exit(1);
});

