/**
 * 原版 → 本仓「主限法 AI 快照」逐字移植生成器（task-19）。
 *
 * 生成物（web/src/ai/original/astro/）：
 *  - primaryDirectionSync.ts      ← utils/primaryDirectionSync.js（281 行，整体逐字；仅 randomStr → ./helperShim）
 *  - primaryDirectSnapshot.ts     ← components/direction/AstroDirectMain.js[85..441]（AI_EXPORT_PLANET_INFO /
 *                                    CORE_PD_SUPPORTED_BASE_IDS / msg / msgWithHouse / degreeText /
 *                                    primaryDirectionMethodText / primaryDirectionTimeKeyText /
 *                                    extDirectionBaseText / directionObjText / isBoundDirectionRow /
 *                                    baseDirectionObjectId / isCoreUnsupportedDirectionRow /
 *                                    appendBirthAndChartInfo / buildPrimaryDirectSnapshotText）
 *                                  + components/astro/AstroHelper.js[34..69]（splitDegree，逐字）
 *  - primaryDirChartSnapshot.ts   ← components/astro/AstroPrimaryDirectionChart.js[70..84]（splitDegreeText）
 *                                    + [329..376]（buildSnapshotText）
 *
 * 登记的改动（逐条）：
 *  A. import 路径改指本仓既有移植；
 *  B. `AstroHelper.splitDegree(` → 本地同名 `splitDegree(`（函数体从 AstroHelper.js 逐字搬入）；
 *  C. 原文件里被 `export` 化：`buildPrimaryDirectSnapshotText` / `buildSnapshotText`
 *     （原版是文件内私有函数，本仓需跨文件调用；**函数体一字未改**）；
 *  D. 取数层替换（本仓原生结果 → 原版 chartObj 形状）见 primaryDirectPersist.ts 文件头；
 *  E. `readPdSphereStamp` → 本地 shim 恒返回 null（本仓无 3D 主限天球盖章机制，该段零输出）。
 *
 * 运行：node scripts/ai-oracle/port-primary-original.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ORIGINAL_SRC =
  process.env.HOROSA_ORIGINAL_SRC ||
  "C:\\Users\\mi\\Desktop\\Horosa\\Horosa-Web-App-comprehensively-improved-Windows\\local\\workspace\\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\\astrostudyui\\src";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const OUT_DIR = path.join(REPO_ROOT, "web", "src", "ai", "original", "astro");

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function header(srcRel, sha, lines, note) {
  return `// @ts-nocheck
/**
 * 星阙原版 \`${srcRel}\` —— 逐字移植（本仓 web/src/ai/original/astro/，task-19）。
 *
 * 原版来源：astrostudyui/src/${srcRel}
 * 原版 sha256：${sha}
 * 原版行数：${lines}
 *
 * ${note}
 *
 * 重新生成：node scripts/ai-oracle/port-primary-original.mjs
 */

`;
}

async function readOriginal(rel) {
  const abs = path.join(ORIGINAL_SRC, rel);
  const buf = await readFile(abs);
  const text = buf.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  return { text, sha: sha256(buf), lines: text.split("\n").length };
}

/** 按 1-based 闭区间抽取若干段。 */
function sliceRanges(text, ranges) {
  const all = text.split("\n");
  return ranges.map(([start, end]) => all.slice(start - 1, end).join("\n")).join("\n\n");
}

const SYNC_NOTE = `整体逐字（含全部 PD label 字典与 getter：PD_PROJECTION_LABELS / PD_FRAME_LABELS /
 * PD_FRAMEWORK_LABELS / PD_METHOD_LABELS / PD_TIME_KEY_LABELS / getPdMethodLabel / getPdTimeKeyLabel /
 * mergePrimaryDirectionChartObj 等）。登记改动：唯一 import \`./helper\` 的 \`randomStr\` → 本目录 \`./helperShim\`
 * （原版用于生成 chartId 短随机串，与本快照文本无关）；SYNC_REV 随本仓原生计算修正递增。`;

const PRIMARY_DIRECT_NOTE = `逐字移植两部分：
 *  ① components/direction/AstroDirectMain.js [66][85..441]（第 66 行 safeHelperLines 被 builder 尾部调用）：AI_EXPORT_PLANET_INFO / CORE_PD_SUPPORTED_BASE_IDS /
 *     msg / msgWithHouse / degreeText / primaryDirectionMethodText / primaryDirectionTimeKeyText /
 *     extDirectionBaseText / directionObjText / isBoundDirectionRow / baseDirectionObjectId /
 *     isCoreUnsupportedDirectionRow / appendBirthAndChartInfo / **buildPrimaryDirectSnapshotText**；
 *  ② components/astro/AstroHelper.js [34..69]：**splitDegree**（原版经 AstroHelper.splitDegree 调用；
 *     与 utils/astroAiSnapshot 里的同名函数实现不同，故此处逐字搬入而非替换）。
 * 登记改动：
 *  A. import 改指本仓既有移植（astroConst/astroText/planetHouseInfo/astroAiSnapshot/primaryDirectionSync）；
 *  B. \`AstroHelper.splitDegree(\` → 本地 \`splitDegree(\`（函数体见上，逐字）；
 *  C. \`buildPrimaryDirectSnapshotText\` 加 \`export\`（原版为文件内私有；函数体一字未改）；
 *  D. **取数层替换**：原版数据来自 \`chartObj.predictives.primaryDirection\`（后端 /predict/pd 原始元组），
 *     本仓由 primaryDirectPersist.ts 把原生 \`PdEventRow[]\` 还原成同一元组形状（[arc, promittor,
 *     significator, ·, dateUTC]，第 4 位 builder 不读）；
 *  E. \`readPdSphereStamp(obj.params)\` → 本地 shim 恒 null（本仓无 3D 主限天球「最近选中行」盖章，
 *     原版该段只在用户于 3D 球上选行后才出现 → 本仓等价于未选，零输出）。`;

const PRIMARY_DIRCHART_NOTE = `逐字移植 components/astro/AstroPrimaryDirectionChart.js 的两段纯函数：
 *  [70..84] \`splitDegreeText\`（Arc 度数文案）+ [329..376] **buildSnapshotText**（原版「主限法盘」快照）。
 * 登记改动：
 *  A. import 改指本仓既有移植（astroConst / astroAiSnapshot 的 buildStarAndLotPositionLines、
 *     buildHouseCuspLines / primaryDirectionSync 的 getPdMethodLabel、getPdTimeKeyLabel）；
 *  B. \`buildSnapshotText\` 加 \`export\` 并另导出别名 \`buildPrimaryDirChartSnapshotText\`（函数体一字未改）；
 *  C. **取数层替换**：原版的 \`currentDt/currentArc/dirChart\` 是该页 React state（时间换算 + 后台主限盘），
 *     本仓由 primaryDirChartPersist.ts 用原生主限表结果算出的 arc/时间 + 本仓派生盘喂入；缺 \`dirChart\`
 *     时该段按原版语义输出「无」（原始实现即如此），不伪造外圈星位。`;

async function main() {
  // This generator targets the old fixed-line source and writes three files.
  // Refuse before any write when a newer source has changed the chart format.
  const chartVersion = await readOriginal("components/astro/AstroPrimaryDirectionChart.js");
  if (chartVersion.text.includes("弧算法（主限法表用）")) {
    throw new Error("原版主限法盘已升级：旧版行号生成器不适用，未写入任何文件");
  }
  await mkdir(OUT_DIR, { recursive: true });

  // 1) primaryDirectionSync.ts（整体逐字）
  const sync = await readOriginal("utils/primaryDirectionSync.js");
  let syncBody = sync.text;
  if (!syncBody.includes("from './helper'")) {
    throw new Error("primaryDirectionSync.js 结构变化：未找到 './helper' import");
  }
  syncBody = syncBody.replace("from './helper'", "from './helperShim'");
  const revision = /^export const PD_SYNC_REV = 'pd_method_sync_v\d+';/m;
  if (!revision.test(syncBody)) throw new Error("primaryDirectionSync.js 结构变化：未找到 PD_SYNC_REV");
  syncBody = syncBody.replace(revision,
    "// v34 — invalidate persisted release events and tables after the native geometry corrections.\nexport const PD_SYNC_REV = 'pd_method_sync_v34';");
  await writeFile(
    path.join(OUT_DIR, "primaryDirectionSync.ts"),
    header("utils/primaryDirectionSync.js", sync.sha, sync.lines, SYNC_NOTE) + syncBody + "\n",
    "utf8",
  );
  console.log(`[port-primary] primaryDirectionSync.ts <- utils/primaryDirectionSync.js (${sync.lines} 行, sha=${sync.sha.slice(0, 12)}…)`);

  // 2) primaryDirectSnapshot.ts
  const direct = await readOriginal("components/direction/AstroDirectMain.js");
  const helper = await readOriginal("components/astro/AstroHelper.js");
  let splitDegreeBody = sliceRanges(helper.text, [[34, 69]]);
  if (!splitDegreeBody.includes("export function splitDegree(degree){")) {
    throw new Error("AstroHelper.js 结构变化：splitDegree 不在 [34..69]");
  }
  let directBody = sliceRanges(direct.text, [[66, 66], [85, 441]]);
  directBody = directBody.replace(/AstroHelper\.splitDegree\(/g, "splitDegree(");
  directBody = directBody.replace(
    "function buildPrimaryDirectSnapshotText(chartObj){",
    "export function buildPrimaryDirectSnapshotText(chartObj){",
  );
  const directImports = `import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { appendPlanetHouseInfoById } from './planetHouseInfo';
import { buildCurrentMomentLines, buildMethodNoteLines } from './astroAiSnapshot';
import { getPdMethodLabel, getPdTimeKeyLabel, PD_PROJECTION_LABELS, PD_FRAME_LABELS, PD_FRAMEWORK_LABELS } from './primaryDirectionSync';

// [登记 E] 原版 components/../utils/pdSphereStamp 的 readPdSphereStamp(obj.params)：
// 读「3D 主限天球上用户最近选中行」的盖章文本。本仓主限天球面板无该盖章机制（选中态只在页面本地），
// 因此恒返回 null —— 与原版「用户未在 3D 球上选行」完全等价，该段零输出。
function readPdSphereStamp(_params: any){
	return null;
}

// ── 以下为 components/astro/AstroHelper.js [34..69] 的 splitDegree（逐字搬入，登记 B）──
`;
  await writeFile(
    path.join(OUT_DIR, "primaryDirectSnapshot.ts"),
    header("components/direction/AstroDirectMain.js", direct.sha, direct.lines, PRIMARY_DIRECT_NOTE) +
      directImports +
      splitDegreeBody +
      "\n\n" +
      "// ── 以下为 components/direction/AstroDirectMain.js [85..441]（逐字）──\n" +
      directBody +
      "\n",
    "utf8",
  );
  console.log(`[port-primary] primaryDirectSnapshot.ts <- AstroDirectMain.js[85..441] + AstroHelper.js[34..69] (sha=${direct.sha.slice(0, 12)}…/${helper.sha.slice(0, 12)}…)`);

  // 3) primaryDirChartSnapshot.ts
  const dirchart = await readOriginal("components/astro/AstroPrimaryDirectionChart.js");
  let dirchartBody = sliceRanges(dirchart.text, [[70, 84], [329, 376]]);
  if (!dirchartBody.includes("function buildSnapshotText(chartObj, currentDt, currentArc, dirChart){")) {
    throw new Error("AstroPrimaryDirectionChart.js 结构变化：buildSnapshotText 不在 [329..376]");
  }
  dirchartBody = dirchartBody.replace(
    "function buildSnapshotText(chartObj, currentDt, currentArc, dirChart){",
    "export function buildSnapshotText(chartObj, currentDt, currentArc, dirChart){",
  );
  const dirchartImports = `import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import { buildStarAndLotPositionLines, buildHouseCuspLines } from './astroAiSnapshot';
import { getPdMethodLabel, getPdTimeKeyLabel } from './primaryDirectionSync';

`;
  await writeFile(
    path.join(OUT_DIR, "primaryDirChartSnapshot.ts"),
    header("components/astro/AstroPrimaryDirectionChart.js", dirchart.sha, dirchart.lines, PRIMARY_DIRCHART_NOTE) +
      dirchartImports +
      dirchartBody +
      "\n\n// [登记 B] 原版为文件内私有函数；本仓跨文件调用故导出别名（函数体一字未改）。\nexport { buildSnapshotText as buildPrimaryDirChartSnapshotText };\n",
    "utf8",
  );
  console.log(`[port-primary] primaryDirChartSnapshot.ts <- AstroPrimaryDirectionChart.js[70..84]+[329..376] (sha=${dirchart.sha.slice(0, 12)}…)`);
}

main().catch((err) => {
  console.error("[port-primary] FAILED:", err?.message || err);
  process.exit(1);
});

