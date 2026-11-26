/**
 * 原版 → 本仓「占星次要推运」AI 快照逐字移植生成器（task-20 批次一：5 个同步 builder）。
 *
 * 生成物（web/src/ai/original/astro/）：
 *  - `balbillus.ts`          ← utils/balbillus.js（275 行，整体逐字）
 *  - `triplicityRulers.ts`   ← utils/triplicityRulers.js（317 行，整体逐字）
 *  - `keypoints120.ts`       ← utils/keypoints120.js（141 行，整体逐字）
 *  - `lunationPhase.ts`      ← utils/lunationPhase.js（131 行，整体逐字）
 *  - `persianDirectedSnapshot.ts` ← components/astro/AstroPersianDirected.js[14..16][26..189]
 *                                （astroAiSnapshot 包装 / 常量 / norm360 / lonOf / natalParams /
 *                                  buildPersianHits / buildPersianDirectedSnapshotText /
 *                                  directedAgeYears / selectNearbyPersianHits）
 *
 * 登记的改动：
 *  A. `moment` → `./momentShim`（本目录登记的等价实现：parse/add/diff/format/clone/valueOf）；
 *  B. `../constants/AstroConst|AstroText` → 本仓 `renderers/astroClassical/*`；
 *  C. `../divination/data/hellenisticData` → 本仓 `renderers/astroClassical/hellenisticData`；
 *  D. `./astroAiSnapshot` 在本目录即本仓逐字移植版（同名 import 无需改）；
 *  E. 见各文件头「取数层」说明。
 *
 * 运行：node scripts/ai-oracle/port-minor-original.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { RANGE_PORTS } from "./minor-port-specs.mjs";

const ORIGINAL_SRC =
  process.env.HOROSA_ORIGINAL_SRC ||
  "C:\\Users\\mi\\Desktop\\Horosa\\Horosa-Web-App-comprehensively-improved-Windows\\local\\workspace\\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\\astrostudyui\\src";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const OUT_DIR = path.join(REPO_ROOT, "web", "src", "ai", "original", "astro");

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

const COMMON_REWRITES = [
  ["from 'moment'", "from './momentShim'"],
  ["from '../constants/AstroConst'", "from '../../../renderers/astroClassical/astroConst'"],
  ["from '../constants/AstroText'", "from '../../../renderers/astroClassical/astroText'"],
  ["from '../divination/data/hellenisticData'", "from '../../../renderers/astroClassical/hellenisticData'"],
];

function header(srcRel, sha, lines, note) {
  return `// @ts-nocheck
/**
 * 星阙原版 \`${srcRel}\` —— 逐字移植（本仓 web/src/ai/original/astro/，task-20 次要推运族）。
 *
 * 原版来源：astrostudyui/src/${srcRel}
 * 原版 sha256：${sha}
 * 原版行数：${lines}
 *
 * ${note}
 *
 * 重新生成：node scripts/ai-oracle/port-minor-original.mjs
 */

`;
}

async function readOriginal(rel) {
  const abs = path.join(ORIGINAL_SRC, rel);
  const buf = await readFile(abs);
  const text = buf.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  return { text, sha: sha256(buf), lines: text.split("\n").length };
}

const NOTES = {
  "utils/balbillus.js": `整体逐字（常量表 BALBILLUS_YEARS/EXALT/YEAR_TYPES/MODES/DEFAULT_OPTS、helper、buildBalbillusSnapshotText 全在）。
 * 登记改动：moment → ./momentShim；AstroConst/AstroText → 本仓既有移植；./astroAiSnapshot → 本仓逐字移植版。
 * 取数层：原文只吃传入的 \`chartObj\`（本命盘）与 opts，无需替换。`,
  "utils/triplicityRulers.js": `整体逐字（TRIPLICITY_* 常量、resolveTripletForSign、buildTriplicityPeriods、
 * buildTriplicityRulersSnapshotText 全在）。登记改动同 balbillus；hellenisticData 的 TRIPLICITY 改指本仓移植。`,
  "utils/keypoints120.js": `整体逐字（PERIOD_NUMBERS/RELEASE_MODES/KEYPOINTS_DEFAULT_OPTS、buildKeypoints、
 * buildKeypointsSnapshotText 全在）。登记改动同 balbillus。`,
  "utils/lunationPhase.js": `整体逐字（PHASES_8/PROG_ELONG_RATE、computeLunationPhase、buildLunationPhases、
 * phaseAtAge、buildLunationPhaseSnapshotText 全在）。登记改动同 balbillus。`,
  "components/astro/AstroPersianDirected.js": `逐字移植 [14..16]（astroAiSnapshot helper 包装）+ [28..189]
 * （跳过 [26] 的 'const Option = Select.Option;' —— antd UI 别名，区间内零引用：
 * RATE/RATE_LABEL/PERSIAN_DEFAULT_OPTS/MOVERS/ASPECTS、norm360/lonOf/natalParams、
 * buildPersianHits、**buildPersianDirectedSnapshotText**、directedAgeYears、selectNearbyPersianHits）。
 * 未搬：React 组件本体（[190..EOF]）。
 * 登记改动：moment → ./momentShim；AstroConst/AstroText → 本仓既有移植；astroAiSnapshot → 本仓逐字移植版。
 * 取数层：原文 builder 只吃 \`chartObj\`+opts（本命盘推波斯向运），无需替换。`,
};

const FULL_PORTS = [
  "utils/balbillus.js",
  "utils/triplicityRulers.js",
  "utils/keypoints120.js",
  "utils/lunationPhase.js",
];

const OUT_NAMES = {
  "utils/balbillus.js": "balbillus.ts",
  "utils/triplicityRulers.js": "triplicityRulers.ts",
  "utils/keypoints120.js": "keypoints120.ts",
  "utils/lunationPhase.js": "lunationPhase.ts",
};

function sliceRange(text, ranges) {
  const all = text.split("\n");
  return ranges.map(([s, e]) => all.slice(s - 1, e).join("\n")).join("\n\n");
}

// 三键（planetaryarc / jaynesprog / extrareturns）的区间与取数层替换规格与 oracle 共用，
// 见 scripts/ai-oracle/minor-port-specs.mjs（两脚本同源，防止移植与金标各自漂移）。

async function main() {
  // 此生成器的固定行号和 moment 替换仅适用于旧版。3.13 的民用历及快照移植
  // 需要单独适配，必须在任何写入前拒绝，避免覆盖已经校验的实现。
  const persianSource = await readOriginal("components/astro/AstroPersianDirected.js");
  if (persianSource.text.includes("momentOfCivilDateTimeStr")) {
    throw new Error("3.13 民用历源码不兼容旧的固定区间生成器；请使用 gen-persian-v313.mjs 生成参考金标，不要覆盖已适配的快照");
  }
  await mkdir(OUT_DIR, { recursive: true });
  const done = [];

  // 1) 4 个 utils 文件整体逐字
  for (const rel of FULL_PORTS) {
    const src = await readOriginal(rel);
    let body = src.text;
    for (const [from, to] of COMMON_REWRITES) {
      body = body.split(from).join(to);
    }
    const out = OUT_NAMES[rel];
    await writeFile(path.join(OUT_DIR, out), header(rel, src.sha, src.lines, NOTES[rel]) + body + "\n", "utf8");
    done.push(`${out} <- ${rel} (${src.lines} 行, sha=${src.sha.slice(0, 12)}…)`);
  }

  // 2) 波斯向运：区间抽取
  const persianRel = "components/astro/AstroPersianDirected.js";
  const persian = await readOriginal(persianRel);
  // 从 28 起抽（跳过 26 的 'const Option = Select.Option;'——antd UI 别名，快照文本不用；已核实 Option 在区间内零引用）
  const persianBody = sliceRange(persian.text, [[14, 16], [27, 189]]);
  const persianHeader = `// @ts-nocheck
/**
 * 星阙原版 \`${persianRel}\` —— 逐字移植（区间抽取）。
 *
 * 原版来源：astrostudyui/src/${persianRel}
 * 原版 sha256：${persian.sha}
 * 原版行数：${persian.lines}
 *
 * ${NOTES[persianRel]}
 *
 * 重新生成：node scripts/ai-oracle/port-minor-original.mjs
 */
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import * as astroAiSnapshot from './astroAiSnapshot';
import moment from './momentShim';

`;
  await writeFile(path.join(OUT_DIR, "persianDirectedSnapshot.ts"), persianHeader + persianBody + "\n", "utf8");
  done.push(`persianDirectedSnapshot.ts <- ${persianRel}[14..16][27..189] (sha=${persian.sha.slice(0, 12)}…)`);

  // 3) 三个「组件内 async builder」：格式层逐字 + 取数层替换（逐条登记），见下方 RANGE_PORTS
  for (const spec of RANGE_PORTS) {
    const src = await readOriginal(spec.file);
    const lines = src.text.split("\n");
    const parts = [];
    for (const extra of spec.extraFiles || []) {
      const extSrc = await readOriginal(extra.file);
      const extLines = extSrc.text.split("\n");
      for (const [from, to] of extra.ranges) {
        parts.push(`// ── 原版 ${extra.file}[${from}..${to}]（逐字节，被正文引用）──`);
        parts.push(extLines.slice(from - 1, to).join("\n"));
        parts.push("");
      }
    }
    for (const chunk of spec.chunks) {
      if (Array.isArray(chunk)) {
        // 逐字区间（1-based 闭区间）
        let text = lines.slice(chunk[0] - 1, chunk[1]).join("\n");
        for (const [from, to] of spec.subs || []) text = text.split(from).join(to);
        parts.push(text);
      } else {
        parts.push(chunk);
      }
    }
    const body = parts.join("\n");
    const head = `// @ts-nocheck
/**
 * 星阙原版 \`${spec.file}\` —— 逐字移植（区间抽取 + 登记的取数层替换）。
 *
 * 原版来源：astrostudyui/src/${spec.file}
 * 原版 sha256：${src.sha}
 * 原版行数：${src.lines}
 *
 * ${spec.note}
 *
 * 重新生成：node scripts/ai-oracle/port-minor-original.mjs
 */
${spec.imports.join("\n")}

`;
    await writeFile(path.join(OUT_DIR, spec.out), head + body + "\n", "utf8");
    done.push(`${spec.out} <- ${spec.file} (sha=${src.sha.slice(0, 12)}…)`);
  }

  console.log("[port-minor]");
  for (const line of done) console.log("  " + line);
}

main().catch((err) => {
  console.error("[port-minor] FAILED:", err?.message || err);
  process.exit(1);
});


