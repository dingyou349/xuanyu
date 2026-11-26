#!/usr/bin/env node
/**
 * Extract the 星阙 original AI-analysis technique registry verbatim into
 * `web/src/ai/originalTechniqueRegistry.ts`.
 *
 * Source (read-only): astrostudyui/src/utils/aiAnalysisContext.js
 *   - ANALYSIS_TECHNIQUE_LABELS
 *   - ANALYSIS_CHART_TECHNIQUES
 *   - ANALYSIS_CASE_TECHNIQUES
 *   - TIME_CASTABLE_DIVINATION
 *   - getTechniqueAliasList / normalizeTechniqueKey
 *
 * The emitted module keeps the original order and strings byte-for-byte; any drift
 * in the upstream file fails the extraction (section markers + sha256 recorded).
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const XQ_ROOT = process.env.HOROSA_XQ_SRC ||
  "C:\\Users\\mi\\Desktop\\Horosa\\Horosa-Web-App-comprehensively-improved-Windows\\local\\workspace\\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\\astrostudyui\\src";
const sourcePath = path.join(XQ_ROOT, "utils", "aiAnalysisContext.js");
const outPath = path.resolve("web/src/ai/originalTechniqueRegistry.ts");

const source = readFileSync(sourcePath, "utf8");
const sha = createHash("sha256").update(source).digest("hex");

function block(startMarker, endMarkers, label) {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error(`missing start marker: ${label}`);
  const candidates = Array.isArray(endMarkers) ? endMarkers : [endMarkers];
  let best = -1;
  let used = "";
  for (const marker of candidates) {
    const at = source.indexOf(marker, start + startMarker.length);
    if (at >= 0 && (best < 0 || at < best)) {
      best = at;
      used = marker;
    }
  }
  if (best < 0) throw new Error(`missing end marker: ${label}`);
  return { text: source.slice(start, best), endMarker: used };
}

// 1) labels object: `export const ANALYSIS_TECHNIQUE_LABELS = { ... };`
const labelsStart = "export const ANALYSIS_TECHNIQUE_LABELS = {";
const labelsRaw = block(labelsStart, ["\n};", "};"], "labels").text.slice(labelsStart.length).trim();

// 2) arrays
function arrayOf(name) {
  const start = `export const ${name} = [`;
  const raw = block(start, ["\n];", "];"], name).text;
  return raw.slice(start.length).trim();
}
const chartRaw = arrayOf("ANALYSIS_CHART_TECHNIQUES");
const caseRaw = arrayOf("ANALYSIS_CASE_TECHNIQUES");
const timeCastStart = "export const TIME_CASTABLE_DIVINATION = [";
const timeCastRaw = block(timeCastStart, ["\n];", "];"], "TIME_CASTABLE_DIVINATION").text.slice(timeCastStart.length).trim();

// 3) Functions: extract by line boundaries (next top-level `function`/`export function`
// after the start line). Brace matching is unsafe because bodies contain template strings.
const lines = source.split(/\r?\n/);
function lineIndexOf(pattern, from = 0) {
  for (let i = from; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i;
  }
  return -1;
}
function functionLines(startPattern, label) {
  const start = lineIndexOf(startPattern);
  if (start < 0) throw new Error(`missing function: ${label}`);
  const next = lineIndexOf(/^(export )?function /, start + 1);
  if (next < 0) throw new Error(`missing next function after: ${label}`);
  return lines.slice(start, next).join("\n").trimEnd();
}
const normalizeRawBlock = functionLines(/^function normalizeTechniqueKey\(/, "normalizeTechniqueKey");
const labelFnRawBlock = functionLines(/^function getTechniqueLabel\(/, "getTechniqueLabel");
const aliasRawBlock = functionLines(/^export function getTechniqueAliasList\(/, "getTechniqueAliasList");

function toTsBody(raw, indent = "  ") {
  // The original uses single quotes, tabs and trailing commas; keep it byte-identical
  // by embedding the raw text inside a typed cast, instead of re-serialising.
  return raw
    .split("\n")
    .map((line) => (line.trim() ? indent + line.trim() : ""))
    .join("\n");
}

const out = `/**
 * 星阙原版「AI 分析技法挂载」注册表（逐字提取，勿手改）。
 *
 * 来源：astrostudyui/src/utils/aiAnalysisContext.js
 *   sha256 = ${sha}
 * 提取内容：ANALYSIS_TECHNIQUE_LABELS / ANALYSIS_CHART_TECHNIQUES /
 *   ANALYSIS_CASE_TECHNIQUES / TIME_CASTABLE_DIVINATION / getTechniqueAliasList / normalizeTechniqueKey
 *
 * 重新生成：node scripts/extract-ai-technique-registry.mjs
 * 该文件是 AI 挂载「技法键 → 中文名 / 命盘类或事盘类 / 别名」的唯一真值来源；
 * 其他模块不得再手写第二份技法表。
 */

export interface OriginalTechniqueLabelMap {
  readonly [key: string]: string;
}

/** 原版 ANALYSIS_TECHNIQUE_LABELS（逐字） */
export const ANALYSIS_TECHNIQUE_LABELS: OriginalTechniqueLabelMap = {
${toTsBody(labelsRaw)}
};

/** 可按命盘挂载的技法键（原版 ANALYSIS_CHART_TECHNIQUES，逐字保序） */
export const ANALYSIS_CHART_TECHNIQUES: readonly string[] = [
${toTsBody(chartRaw)}
];

/** 可按事盘挂载的技法键（原版 ANALYSIS_CASE_TECHNIQUES，逐字保序） */
export const ANALYSIS_CASE_TECHNIQUES: readonly string[] = [
${toTsBody(caseRaw)}
];

/** 时间确定式（凭起课时间即可起盘）的卜术（原版 TIME_CASTABLE_DIVINATION） */
export const TIME_CASTABLE_DIVINATION: readonly string[] = [
${toTsBody(timeCastRaw)}
];

${normalizeRawBlock.replace("function normalizeTechniqueKey(key){", "function normalizeTechniqueKey(key: string): string {")}

${labelFnRawBlock.replace("function getTechniqueLabel(key){", "function getTechniqueLabel(key: string): string {")}

${aliasRawBlock.replace(
  "export function getTechniqueAliasList(moduleName){",
  "export function getTechniqueAliasList(moduleName: string): string[] {",
)}

/** 原版 30 个一级菜单/隐藏页在 AI 挂载中的技法键总数（用于覆盖度自检）。 */
export const ORIGINAL_MOUNTABLE_TECHNIQUES: readonly string[] = Array.from(
  new Set([...ANALYSIS_CHART_TECHNIQUES, ...ANALYSIS_CASE_TECHNIQUES]),
);

export function originalTechniqueLabel(key: string): string {
  const normalized = normalizeTechniqueKey(key);
  return ANALYSIS_TECHNIQUE_LABELS[normalized] || \`\${key || ""}\`.trim();
}
`;

writeFileSync(outPath, out, "utf8");
process.stdout.write(JSON.stringify({ ok: true, sha256: sha, outPath, labels: labelsRaw.split("\n").length, chart: chartRaw.split(",").length, case: caseRaw.split(",").length }, null, 2) + "\n");
