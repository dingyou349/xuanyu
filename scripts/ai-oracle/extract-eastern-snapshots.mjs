#!/usr/bin/env node
/**
 * 东方命理/数术族 AI 快照构建器「逐字提取」工具（task-16）。
 *
 * 目的：把星阙原版 `astrostudyui/src` 里的 `build*Snapshot*` 文本构建器**逐字**切出来，
 * 生成 `web/src/ai/original/eastern/<key>Snapshot.ts`（文件头带来源相对路径 + sha256），
 * 而不是手抄一份（手抄既慢又无法证明「逐字」）。
 *
 * 做法：
 * 1. 只切「顶层声明块」（function / const / let / var / class），用花括号配对切片，保持原文缩进；
 * 2. 从 roots 出发做**传递闭包**：正文里出现的标识符若在同文件有顶层声明，一并切出；
 * 3. 正文里出现但同文件没有的导入名，记进文件头 `UNRESOLVED` 注释（由人工补 shim 或裁剪）；
 * 4. 输出文件顶部固定写：来源相对路径、源文件 sha256、提取条目、生成命令。
 *
 * 用法：
 *   node scripts/ai-oracle/extract-eastern-snapshots.mjs            # 生成全部
 *   node scripts/ai-oracle/extract-eastern-snapshots.mjs bazi       # 只生成一个
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
const ORIGINAL_ROOT = resolve(
  REPO,
  "../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
);
const OUT_DIR = resolve(REPO, "web/src/ai/original/eastern");

/** 每个键：输出文件名 / 源文件 / 要提取的根符号 / 期望导出名。 */
const SPECS = [
  {
    key: "bazi",
    out: "baziSnapshot.ts",
    src: "components/cntradition/BaZi.js",
    roots: ["buildBaziSnapshotText"],
    imports: [
      'import { buildTimeBasisLine } from "./timeBasisLine";',
      'import { baziAgeText, baziAgeValue } from "./baziAgeText";',
      'import { addDisplayYears, parseDateParts } from "./dateStrSafe";',
      'import { filterShenShaByGroups } from "./baziShenSha";',
      'import { isSouthLatitude, getSelfZuo } from "./baziLunarLocal";',
      'import { Solar } from "lunar-javascript";',
    ],
    stubs: [
      'function buildLocalBaziResult(){ throw new Error("bazi 本地起盘 helper（原版 utils/baziLunarLocal.buildLocalBaziResult）本仓未移植：该段不产出"); }',
      'function buildFlowMonthsByYear(){ throw new Error("bazi 流月 helper（原版 utils/baziLunarLocal.buildFlowMonthsByYear）本仓未移植：多运限段不产出"); }',
      'function buildFlowDays(){ throw new Error("bazi 流日 helper（原版 utils/baziLunarLocal.buildFlowDays）本仓未移植：多运限段不产出"); }',
      'function buildFlowHours(){ throw new Error("bazi 流时 helper（原版 utils/baziLunarLocal.buildFlowHours）本仓未移植：多运限段不产出"); }',
    ],
    exports: { buildBaziSnapshotText: "buildBaziSnapshotText" },
  },
  {
    key: "timebasis",
    out: "timeBasisLine.ts",
    src: "utils/timeBasisLine.js",
    roots: ["buildTimeBasisLine"],
    exports: { buildTimeBasisLine: "buildTimeBasisLine" },
  },
  {
    key: "baziagetext",
    out: "baziAgeText.ts",
    src: "components/cntradition/baziAgeText.js",
    roots: ["baziAgeText", "baziAgeValue"],
    exports: { baziAgeText: "baziAgeText", baziAgeValue: "baziAgeValue" },
  },
  {
    key: "datestr",
    out: "dateStrSafe.ts",
    src: "utils/dateStrSafe.js",
    roots: ["addDisplayYears", "parseDateParts"],
    exports: { addDisplayYears: "addDisplayYears", parseDateParts: "parseDateParts" },
  },
  {
    key: "bazishensha",
    out: "baziShenSha.ts",
    src: "utils/baziShenShaLocal.js",
    roots: ["filterShenShaByGroups"],
    exports: { filterShenShaByGroups: "filterShenShaByGroups" },
  },
  {
    key: "bazilunar",
    out: "baziLunarLocal.ts",
    src: "utils/baziLunarLocal.js",
    roots: ["isSouthLatitude", "getSelfZuo"],
    imports: ['import { LunarUtil } from "lunar-javascript";'],
    exports: { isSouthLatitude: "isSouthLatitude", getSelfZuo: "getSelfZuo" },
  },
  {
    // 皇极经世：原版真实符号是 `buildSnapshotText(pan, xinyi, opts)`（HuangJiMain.js:188），
    // 不是 buildHuangJiSnapshotText。入参是本仓 HuangJi 面板的 pan + 心意盘 xinyi；
    // 与 bazi/ziwei 一样，adapter 由 index.ts 提供（面板结果对象 → 原版入参）。
    key: "huangji",
    out: "huangjiSnapshot.ts",
    src: "components/huangji/HuangJiMain.js",
    roots: ["buildSnapshotText"],
    imports: ['import { formatHumanValue } from "./humanValueFormat";'],
    exports: { buildSnapshotText: "buildHuangJiSnapshotText" },
  },
  {
    key: "ziwei",
    out: "ziweiSnapshot.ts",
    src: "components/ziwei/ZiWeiMain.js",
    roots: ["buildZiWeiSnapshotText"],
    task: "task-23",
    // 14 个依赖 helper 已按「整文件/符号闭包逐字搬运」落到 ./ziweiVerbatim/**（task-23）。
    imports: [
      'import * as ZWConst from "./ziweiVerbatim/ZWConst";',
      'import * as ZWText from "./ziweiVerbatim/ZWText";',
      'import * as ZiWeiHelper from "./ziweiVerbatim/ZiWeiHelper";',
      'import { ZWEngineOptions } from "./ziweiVerbatim/ziweiOptions";',
      'import { taiSuiRuGua, qiShuWei, allBorrowedStars } from "./ziweiVerbatim/ziweiOverlays";',
      'import { isLaiyinPalace } from "./ziweiVerbatim/ziweiSchools";',
      'import { starLightOf } from "./ziweiVerbatim/ziweiTables";',
      'import { zhongxianOf, childLimits } from "./ziweiVerbatim/ziweiCore";',
      'import { buildDaxianItems, buildLiunianItems, buildXiaoxianItems, buildLiuyueItems, buildLiuriItems, buildLiushiItems, houseName as luckHouseName, houseIdxByBranch as luckHouseIdxByBranch } from "./ziweiVerbatim/ZWLuckPanel";',
    ],
    stubs: [],
    exports: { buildZiWeiSnapshotText: "buildZiWeiSnapshotText" },
  },
  // ── task-23：紫微逐字版的依赖 helper（整文件逐字 / 符号闭包逐字） ──
  {
    key: "zwconst",
    outDir: "ziweiVerbatim",
    out: "ZWConst.ts",
    src: "constants/ZWConst.js",
    task: "task-23",
    copyWhole: true,
    rewriteImports: { "../components/ziwei/ziweiSchools": "./ziweiSchools" },
  },
  {
    key: "zwtext",
    outDir: "ziweiVerbatim",
    out: "ZWText.ts",
    src: "constants/ZWText.js",
    task: "task-23",
    copyWhole: true,
  },
  {
    key: "ziweischools",
    outDir: "ziweiVerbatim",
    out: "ziweiSchools.ts",
    src: "components/ziwei/ziweiSchools.js",
    task: "task-23",
    copyWhole: true,
  },
  {
    key: "ziweitables",
    outDir: "ziweiVerbatim",
    out: "ziweiTables.ts",
    src: "components/ziwei/data/ziweiTables.js",
    task: "task-23",
    copyWhole: true,
    rewriteImports: { "./tables/": "../../../../platform/ziwei/tables/" },
  },
  {
    key: "ziweioptions",
    outDir: "ziweiVerbatim",
    out: "ziweiOptions.ts",
    src: "components/ziwei/ziweiOptions.js",
    task: "task-23",
    copyWhole: true,
    rewriteImports: { "./data/ziweiTables": "./ziweiTables" },
  },
  {
    key: "ziweioverlays",
    outDir: "ziweiVerbatim",
    out: "ziweiOverlays.ts",
    src: "components/ziwei/ziweiOverlays.js",
    task: "task-23",
    copyWhole: true,
    rewriteImports: {
      "../../constants/ZWConst": "./ZWConst",
      "./data/ziweiTables": "./ziweiTables",
      "./ziweiOptions": "./ziweiOptions",
    },
  },
  {
    key: "ziweicore",
    outDir: "ziweiVerbatim",
    out: "ziweiCore.ts",
    src: "components/ziwei/ziweiCore.js",
    task: "task-23",
    copyWhole: true,
    rewriteImports: { "../../constants/ZWConst": "./ZWConst" },
  },
  {
    key: "ziweihelper",
    outDir: "ziweiVerbatim",
    out: "ZiWeiHelper.ts",
    src: "components/ziwei/ZiWeiHelper.js",
    task: "task-23",
    copyWhole: true,
    rewriteImports: {
      "../../constants/ZWConst": "./ZWConst",
      "./data/ziweiTables": "./ziweiTables",
      "./ziweiCore": "./ziweiCore",
    },
  },
  {
    key: "zwluckpanel",
    outDir: "ziweiVerbatim",
    out: "ZWLuckPanel.ts",
    src: "components/ziwei/ZWLuckPanel.js",
    task: "task-23",
    roots: [
      "buildDaxianItems",
      "buildLiunianItems",
      "buildXiaoxianItems",
      "buildLiuyueItems",
      "buildLiuriItems",
      "buildLiushiItems",
      "houseName",
      "houseIdxByBranch",
    ],
    imports: [
      'import { Lunar, LunarMonth } from "lunar-javascript";',
      'import * as ZWConst from "./ZWConst";',
      'import * as ZiWeiHelper from "./ZiWeiHelper";',
      'import { parseYearFromDateStr } from "../dateStrSafe";',
      'import { childLimits, zhongxianOf } from "./ziweiCore";',
      'import { XIAOXIAN_START } from "./ziweiTables";',
      'import { ZWEngineOptions } from "./ziweiOptions";',
      'import { ganzhiYearBase } from "./ganzhiYearBase";',
      'import { julianDayIndex } from "./julianDayIndex";',
    ],
    exports: {
      buildDaxianItems: "buildDaxianItems",
      buildLiunianItems: "buildLiunianItems",
      buildXiaoxianItems: "buildXiaoxianItems",
      buildLiuyueItems: "buildLiuyueItems",
      buildLiuriItems: "buildLiuriItems",
      buildLiushiItems: "buildLiushiItems",
      houseName: "houseName",
      houseIdxByBranch: "houseIdxByBranch",
    },
  },
  {
    key: "ganzhiyearbase",
    outDir: "ziweiVerbatim",
    out: "ganzhiYearBase.ts",
    src: "utils/ganzhiYearBase.js",
    task: "task-23",
    copyWhole: true,
  },
  {
    key: "juliandayindex",
    outDir: "ziweiVerbatim",
    out: "julianDayIndex.ts",
    src: "utils/julianDayIndex.js",
    task: "task-23",
    copyWhole: true,
  },
  {
    key: "indiachart",
    out: "indiaSnapshot.ts",
    src: "components/astro/IndiaChart.js",
    roots: ["buildIndiaSnapshotText", "pickIndiaVargaBriefLines"],
    // 西占核心段（原版 utils/astroAiSnapshot.buildAstroSnapshotContent）由 task-15 的逐字移植提供；
    // 印度口径常量（原版 constants/AstroConst.js）只提取本文件真正用到的 13 个符号。
    imports: [
      'import { buildAstroSnapshotContent } from "../astro/astroAiSnapshot";',
      'import * as AstroConst from "./AstroConst";',
    ],
    exports: {
      buildIndiaSnapshotText: "buildIndiaSnapshotText",
      pickIndiaVargaBriefLines: "pickIndiaVargaBriefLines",
    },
  },
  {
    key: "astroconst",
    out: "AstroConst.ts",
    src: "constants/AstroConst.js",
    roots: [
      "INDIA_AYANAMSA_DEFAULT",
      "INDIA_HOUSE_SYSTEM_DEFAULT",
      "INDIA_HOUSE_SYSTEM_OPTIONS",
      "INDIA_SCHOOL_DEFAULT",
      "INDIA_SCHOOL_OPTIONS",
      "INDIA_DASHA_VARIANT_SPECS",
      "getIndiaSchoolDefaults",
      "normalizeIndiaAyanamsa",
      "normalizeIndiaDashaSystem",
      "normalizeIndiaDashaVariants",
      "normalizeIndiaHouseSystem",
      "normalizeIndiaSchool",
      "indiaMountVargaLabel",
      "zodiacalDisplayText",
    ],
    exports: {},
  },
  {
    key: "humanvalue",
    out: "humanValueFormat.ts",
    src: "utils/humanReadableFields.js",
    roots: ["formatHumanValue"],
    exports: { formatHumanValue: "formatHumanValue" },
  },
  {
    key: "kinastro",
    out: "kinAstroSnapshot.ts",
    src: "components/kinastro/KinAstroMain.js",
    roots: ["buildSnapshotText", "fmtValue", "textValue"],
    imports: ['import { formatHumanValue } from "./humanValueFormat";'],
    exports: { buildSnapshotText: "buildKinAstroSnapshotText" },
  },
];

const IDENT = /[A-Za-z_$][A-Za-z0-9_$]*/g;

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

/** 建立顶层符号表：name -> { start, end, text, kind, exported, depsImported } */
function indexTopLevel(source) {
  const index = new Map();
  const declRe =
    /^(?:export\s+)?(?:async\s+)?(function\s+([A-Za-z_$][\w$]*)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=|class\s+([A-Za-z_$][\w$]*))/gm;
  let match;
  while ((match = declRe.exec(source))) {
    const name = match[2] || match[3] || match[4];
    const start = match.index;
    // 顶层块结束：函数/类用花括号配对；const/let 用分号 + 行首归属（保守取到配对括号或行尾分号）
    const end = findDeclEnd(source, start);
    if (end <= start) continue;
    index.set(name, {
      start,
      end,
      text: source.slice(start, end),
      exported: /^export\s/.test(match[0]),
    });
  }
  return index;
}

/** 找声明结束位置：平衡 ()/[]/{}，遇到顶层分号或行尾即止。 */
function findDeclEnd(source, start) {
  let i = start;
  let depthBrace = 0;
  let depthParen = 0;
  let depthBracket = 0;
  let seenBrace = false;
  for (; i < source.length; i += 1) {
    const c = source[i];
    if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      i += 1;
      while (i < source.length && source[i] !== quote) {
        if (source[i] === "\\") i += 1;
        i += 1;
      }
      continue;
    }
    if (c === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (c === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 1;
      continue;
    }
    if (c === "{") {
      depthBrace += 1;
      seenBrace = true;
    } else if (c === "}") {
      depthBrace -= 1;
      if (seenBrace && depthBrace === 0 && depthParen === 0 && depthBracket === 0) {
        // 箭头函数体或函数体结束：吞掉紧随的 `;`
        let k = i + 1;
        while (k < source.length && source[k] === " ") k += 1;
        return source[k] === ";" ? k + 1 : i + 1;
      }
    } else if (c === "(") depthParen += 1;
    else if (c === ")") depthParen -= 1;
    else if (c === "[") depthBracket += 1;
    else if (c === "]") depthBracket -= 1;
    else if (c === ";" && depthBrace === 0 && depthParen === 0 && depthBracket === 0) {
      return i + 1;
    } else if (c === "\n" && depthBrace === 0 && depthParen === 0 && depthBracket === 0) {
      // 无花括号的单行声明（如 const X = 1）
      const tail = source.slice(start, i).trim();
      if (tail && !tail.endsWith("=") && !tail.endsWith(",") && !tail.endsWith("+")) return i;
    }
  }
  return source.length;
}

function collectImports(source) {
  const imported = new Map(); // localName -> spec
  const re = /import\s+([^;]+?)\s+from\s+['"]([^'"]+)['"];?/g;
  let m;
  while ((m = re.exec(source))) {
    const clause = m[1];
    const spec = m[2];
    // `import * as NS from` —— 命名空间导入（原版大量使用），此前漏识别会导致
    // 「标识符既非本地声明也非导入」被静默丢弃（ZWText 就是这类坑）。
    const namespace = clause.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
    if (namespace) {
      imported.set(namespace[1], spec);
      continue;
    }
    const named = clause.match(/\{([^}]*)\}/);
    if (named) {
      for (const part of named[1].split(",")) {
        const piece = part.trim();
        if (!piece) continue;
        const alias = piece.split(/\s+as\s+/);
        const local = (alias[1] || alias[0]).trim();
        if (local) imported.set(local, spec);
      }
    }
    const def = clause.replace(/\{[^}]*\}/, "").replace(/^\s*,|,\s*$/g, "").trim();
    if (def && !def.startsWith("*")) imported.set(def, spec);
  }
  return imported;
}

/** 从 roots 做传递闭包，返回按源文件顺序排列的块列表。 */
function closure(source, index, roots) {
  const imports = collectImports(source);
  const included = new Set();
  const unresolved = new Set();
  const missingRoots = [];
  const queue = [...roots];
  for (const root of roots) if (!index.has(root)) missingRoots.push(root);
  while (queue.length) {
    const name = queue.shift();
    if (!name || included.has(name)) continue;
    const node = index.get(name);
    if (!node) continue;
    included.add(name);
    const identifiers = new Set(node.text.match(IDENT) || []);
    for (const id of identifiers) {
      if (id === name) continue;
      if (index.has(id) && !included.has(id)) queue.push(id);
      else if (imports.has(id)) unresolved.add(`${id} ← ${imports.get(id)}`);
    }
  }
  const blocks = [...included]
    .map((name) => ({ name, ...index.get(name) }))
    .sort((a, b) => a.start - b.start);
  // 去重叠：`findDeclEnd` 对某些单行声明会多吞后续代码，导致同一函数体出现在两个块里
  // （esbuild 会报 "already been declared"）。按起点排序后把每块裁到下一块起点之前。
  for (let i = 0; i < blocks.length - 1; i += 1) {
    if (blocks[i].end > blocks[i + 1].start) {
      blocks[i] = {
        ...blocks[i],
        end: blocks[i + 1].start,
        text: source.slice(blocks[i].start, blocks[i + 1].start),
      };
    }
  }
  return { blocks, unresolved, missingRoots, imports };
}

function emit(spec, source, sourceHash, absoluteSrc) {
  const task = spec.task || "task-16";
  // copyWhole：整文件逐字搬运（命名空间 import 的模块必须整份搬，不能按符号裁）。
  if (spec.copyWhole) {
    let body = source;
    for (const [from, to] of Object.entries(spec.rewriteImports || {})) {
      // 按**路径前缀**替换（含 `./tables/xxx.json` 这类带文件名的情况），不带引号匹配。
      body = body.split(from).join(to);
    }
    const header = [
      "/**",
      ` * 东方命理/数术族 AI 快照 · 原版模块**整文件逐字搬运**（${task}）`,
      " *",
      ` * 来源（相对 astrostudyui/src）：${spec.src}`,
      ` * 源文件 sha256：${sourceHash}`,
      ` * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs ${spec.key}`,
      " *",
      ` * 搬运方式：整文件逐字（仅 import 路径按本仓落点改写${Object.keys(spec.rewriteImports || {}).length ? "：" + JSON.stringify(spec.rewriteImports) : ""}）。`,
      " * 严禁造假：不新造字段、不补默认值。",
      " */",
      "// @ts-nocheck —— 原版 JS 逐字搬运（保留原缩进与宽松比较）。",
    ];
    if (spec.imports?.length) header.push("", ...spec.imports);
    return {
      text: [...header, "", body].join("\n"),
      blocks: [{ name: "(whole-file)", text: body, start: 0, end: body.length, exported: true }],
      unresolved: new Set(),
      missingRoots: [],
    };
  }
  const index = indexTopLevel(source);
  const { blocks, unresolved, missingRoots } = closure(source, index, spec.roots);
  const header = [
    "/**",
    ` * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（${task}）`,
    " *",
    ` * 来源（相对 astrostudyui/src）：${spec.src}`,
    ` * 源文件 sha256：${sourceHash}`,
    ` * 提取符号：${blocks.map((b) => b.name).join(", ") || "（无）"}`,
    ` * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs ${spec.key}`,
    " *",
    " * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。",
    " * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。",
    " */",
    "// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。",
  ];
  if (unresolved.size) {
    header.push("/*");
    header.push(" * UNRESOLVED：以下标识符来自原版跨模块导入，需在 web/src/ai/original/eastern/index.ts");
    header.push(" * 注入等价实现（本仓同构 helper），或证明该分支在本仓不可达后裁剪：");
    for (const line of [...unresolved].sort()) header.push(` *   - ${line}`);
    header.push(" */");
  }
  if (missingRoots.length) {
    header.push(`/* MISSING ROOTS（原版源里不存在，需人工确认）：${missingRoots.join(", ")} */`);
  }
  if (spec.imports?.length) header.push("", ...spec.imports);
  if (spec.stubs?.length) {
    header.push("", "/* 本仓未移植的原版跨模块 helper：显式抛错（绝不静默补默认值）。 */", ...spec.stubs);
  }
  const exportLines = Object.entries(spec.exports || {})
    .filter(([local, exported]) => {
      // 原版已 `export function X` / `export const X` 且导出名相同 → 不再重复导出（否则 esbuild 报
      // "Multiple exports with the same name"）。
      const block = blocks.find((b) => b.name === local);
      if (!block) return false;
      const alreadyExported = block.exported && local === exported;
      return !alreadyExported;
    })
    .map(([local, exported]) => `export { ${local} as ${exported} };`);
  const body = blocks.map((b) => b.text).join("\n\n");
  return { text: [...header, "", body, "", ...exportLines, ""].join("\n"), blocks, unresolved, missingRoots };
}

function main() {
  const only = process.argv[2];
  mkdirSync(OUT_DIR, { recursive: true });
  const report = [];
  for (const spec of SPECS) {
    if (only && spec.key !== only) continue;
    const absoluteSrc = join(ORIGINAL_ROOT, spec.src);
    let source;
    try {
      source = readFileSync(absoluteSrc, "utf8");
    } catch (error) {
      report.push({ key: spec.key, status: "SOURCE-MISSING", detail: String(error.message || error) });
      continue;
    }
    const hash = sha256(source);
    const { text, blocks, unresolved, missingRoots } = emit(spec, source, hash, absoluteSrc);
    const outDir = spec.outDir ? join(OUT_DIR, spec.outDir) : OUT_DIR;
    mkdirSync(outDir, { recursive: true });
    const outPath = join(outDir, spec.out);
    writeFileSync(outPath, text, "utf8");
    report.push({
      key: spec.key,
      status: "ok",
      out: relative(REPO, outPath),
      blocks: blocks.length,
      lines: text.split("\n").length,
      unresolved: [...unresolved],
      missingRoots,
    });
  }
  console.log(JSON.stringify(report, null, 2));
}

main();




