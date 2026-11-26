/**
 * 逐字移植核对（task-14）：`web/src/ai/original/astro/**` 是否仍是原版源码的**逐字副本**。
 *
 * 做法：重新读原版文件（基准真值）→ 只忽略「登记的改动」→ 与仓库里的移植件逐行比对。
 * 任何未登记的改写（换文案/换顺序/删段/改数值表达式）都会在这里变红。
 *
 * 登记的改动（与 port-astro-original.mjs / 各文件头注释一一对应）：
 *   A. import 行路径改指本仓既有移植；
 *   B. 注释行（原版把局部函数写在 import 区中间的说明性注释）允许差异；
 *   C. `require('./fortuneChartPrimitives')` → ESM import（该行被替换为一条注释）；
 *   D. `saveModuleAISnapshotLazy` → `saveTechniqueSnapshotLazy`，且 meta 多一行 `tab: moduleKey,`；
 *   E. astroAiSnapshot.ts 末尾追加 NOT_PORTED_ORIGINAL_SEGMENTS（本仓附加）。
 * 除上述之外，**所有代码行必须逐字相同**（含缩进、标点、中文全角）。
 *
 * 运行：node scripts/ai-oracle/check-astro-port-parity.mjs （HOROSA_ORIGINAL_SRC 可覆盖原版根）
 * 退出码：0 = 逐字一致；1 = 有漂移。
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const ORIGINAL_SRC =
  process.env.HOROSA_ORIGINAL_SRC ||
  "C:\\Users\\mi\\Desktop\\Horosa\\Horosa-Web-App-comprehensively-improved-Windows\\local\\workspace\\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\\astrostudyui\\src";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT_DIR = path.join(REPO_ROOT, "web", "src", "ai", "original", "astro");

/** 登记的 export 提升：原文件里这些私有 helper 在本仓被提升为 export（函数体不变）。 */
/** 登记的「本仓附加」代码行：允许移植件比原版多出这些行（逐条列明，不许含糊）。 */
const ALLOWED_EXTRA_CODE = new Set([
  "tab: moduleKey,",
  "export const NOT_PORTED_ORIGINAL_SEGMENTS = ['埃及历(buildEgyptSectionLines)'] as const;",
]);
/** 登记的「替换」：原版行 → 本仓行（两侧都不参与逐字比对，单独校验存在性）。 */
const REPLACEMENTS = [
  [
    "const { getObjectsMapPure: getObjectsMap } = require('./fortuneChartPrimitives');",
    "import { getObjectsMapPure as getObjectsMap } from '../../../renderers/astroClassical/fortuneChartPrimitives';",
  ],
  [
    "import { saveModuleAISnapshotLazy } from './moduleAiSnapshot';",
    "import { saveTechniqueSnapshotLazy } from '../../techniqueSnapshots';",
  ],
  ["saveModuleAISnapshotLazy(moduleKey,", "saveTechniqueSnapshotLazy(moduleKey,"],
];

function stripPortHeader(text) {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const m = /^\/\/ @ts-nocheck\r?\n\/\*\*[\s\S]*?\*\/\r?\n\r?\n/.exec(normalized);
  if (!m) throw new Error("移植件缺少标准头注释（// @ts-nocheck + /** 来源 sha256 */）");
  return normalized.slice(m[0].length);
}

/** 取「可比对代码行」：去掉空行、import 行、注释行、登记替换行与登记附加行。 */
function comparableCodeLines(text) {
  const replacementSources = new Set(REPLACEMENTS.map(([from]) => from));
  const replacementTargets = new Set(REPLACEMENTS.map(([, to]) => to));
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^import\s/.test(trimmed)) return false;
      if (/^\/\//.test(trimmed) || /^\/\*/.test(trimmed) || /^\*/.test(trimmed)) return false;
      // 登记改动：私有 helper 提升为 export（函数体一字不改）→ 比对时抹掉 export 前缀。
      if (/^(export )?function (msg|splitDegree|formatSignDegree|gfmTableLines|buildBaseInfoLines)\(/.test(trimmed)) return false;
      const isReplacementLine = (set) =>
        [...set].some((needle) => trimmed === needle || trimmed.startsWith(`${needle} `) || trimmed.startsWith(needle));
      if (isReplacementLine(replacementSources) || isReplacementLine(replacementTargets)) return false;
      if (ALLOWED_EXTRA_CODE.has(trimmed)) return false;
      return true;
    });
}

const CASES = [
  { original: "utils/astroAiSnapshot.js", port: "astroAiSnapshot.ts" },
  { original: "utils/planetHouseInfo.js", port: "planetHouseInfo.ts" },
  { original: "utils/timeBasisLine.js", port: "timeBasisLine.ts" },
  { original: "divination/data/bodyParts.js", port: "bodyParts.ts" },
  { original: "utils/astroPatternOverview.js", port: "astroPatternOverview.ts" },
  { original: "utils/profectionSummary.js", port: "profectionSummary.ts" },
  { original: "utils/derivedAstroSnapshot.js", port: "derivedAstroSnapshot.ts" },
  // task-14 第二批（germany）：3 个整体逐字小件（germanySnapshot.ts 是区间抽取，见 port-germany 脚本）
  { original: "components/germany/UranianSchools.js", port: "UranianSchools.ts" },
  { original: "data/uranianTnpReference.js", port: "uranianTnpReference.ts" },
  { original: "components/germany/UranianDialStyle.js", port: "UranianDialStyle.ts" },
  // task-19：主限法 label 字典整体逐字（primaryDirectSnapshot.ts / primaryDirChartSnapshot.ts 是区间抽取，
  // 其逐字性由 gen-primary-oracle.mjs 的「执行原版源码」字节比对保证）
  { original: "utils/primaryDirectionSync.js", port: "primaryDirectionSync.ts" },
  // task-20 次要推运族：4 个 utils builder 整体逐字（persianDirectedSnapshot.ts 是区间抽取，
  // 逐字性由 port-minor-original.mjs 的区间与 ai-snapshot-minor 测试覆盖）
  { original: "utils/balbillus.js", port: "balbillus.ts" },
  { original: "utils/triplicityRulers.js", port: "triplicityRulers.ts" },
  { original: "utils/keypoints120.js", port: "keypoints120.ts" },
  { original: "utils/lunationPhase.js", port: "lunationPhase.ts" },
];

async function main() {
  let failures = 0;
  for (const item of CASES) {
    const originalText = await readFile(path.join(ORIGINAL_SRC, item.original), "utf8");
    const portText = stripPortHeader(await readFile(path.join(PORT_DIR, item.port), "utf8"));
    const a = comparableCodeLines(originalText);
    const b = comparableCodeLines(portText);

    let mismatch = null;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] !== b[i]) {
        mismatch = `第 ${i + 1} 条可比对代码行不同：\n  原版: ${JSON.stringify(a[i])}\n  移植: ${JSON.stringify(b[i])}`;
        break;
      }
    }
    // 登记替换必须真的发生过（否则说明移植件偷偷没做替换）
    const missingReplacement = REPLACEMENTS.filter(([from, to]) =>
      originalText.includes(from) && !portText.includes(to),
    );
    if (mismatch || missingReplacement.length) {
      failures++;
      console.log(`✗ ${item.original} → ${item.port}`);
      if (mismatch) console.log(`  ${mismatch}`);
      for (const [from] of missingReplacement) console.log(`  缺少登记替换: ${from}`);
    } else {
      console.log(`✓ ${item.original} → ${item.port}（${a.length} 条代码行逐字一致）`);
    }
  }
  console.log(failures ? `\nFAIL: ${failures} 个移植件与原版不一致` : "\nPASS: 全部移植件与原版逐字一致（仅登记的改动）");
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error("check failed:", err?.message || err);
  process.exit(1);
});






