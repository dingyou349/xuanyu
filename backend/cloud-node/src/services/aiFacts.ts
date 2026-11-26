// AI 事实提取（B8-4）：逐行等价 AiFacts.java（backend/src/main/java/com/horosa/mobile/AiFacts.java）。
//
// 为什么不用 JSON.stringify 重新序列化：Java 侧 facts 的最终文本来自 JsonNode#toString()，
// 键序由 prune 时的插入顺序决定（PRIORITY 表 + 字典序），数字保留字面量。JS 对象对"整数样"
// 键会重排，所以这里用 Map + 自写紧凑序列化器，保证与 Jackson 输出逐字节一致。
import { createHash } from "node:crypto";

import { findModule } from "../catalog/modules.js";
import { apiErrors } from "../errors.js";
import { parseJsonBody, isRawJsonNumber } from "../lib/jsonRaw.js";
import type { RawJsonNumber } from "../lib/jsonRaw.js";
import type { SavedChartRecord } from "../repositories/charts.js";

export const PROMPT_VERSION = "horosa-facts-v1";
export const MAX_FACTS_TEXT = 6000;
export const MAX_NODES = 500;
export const MAX_DEPTH = 8;
export const MAX_TEXT = 512;
export const MAX_ARRAY_ITEMS = 32;
export const MAX_KEY_LENGTH = 80;

/** AiFacts.java:11-13 —— 优先保留的事实键（顺序即权重）。 */
const PRIORITY: readonly string[] = [
  "inputs", "result", "positions", "planets", "bodies", "pillars", "ganzhi",
  "palaces", "palacecards", "palace16", "branch12", "selected", "qizheng", "reading", "figures",
  "methods", "zr", "natal", "chart", "days", "basic", "sections", "rows", "plates", "raw",
];

/** AiFacts.java:14-16 —— 整键丢弃集合（键先小写并去掉非字母数字）。 */
const OMIT: ReadonlySet<string> = new Set([
  "name", "displayname", "html", "svg", "aiprompt", "prompt",
  "instructions", "system", "headers", "authorization", "url", "baseurl", "filepath", "path",
  "snapshot", "allraw", "full", "classics",
]);

const OMIT_FRAGMENTS: readonly string[] = [
  "email", "password", "token", "apikey", "prompt", "instruction", "html", "svg", "displayname",
];

const PRUNED = Symbol("pruned");

type FactNode = Map<string, unknown> | unknown[] | string | boolean | null | RawJsonNumber;

interface Budget {
  nodes: number;
  truncated: boolean;
}

export interface FactSummary {
  readonly chartId: string;
  readonly kind: string;
  readonly label: string;
  readonly coreVersion: string;
  readonly facts: string;
  readonly truncated: boolean;
}

export interface FactsPreview {
  readonly sourceSummaries: readonly FactSummary[];
  readonly promptVersion: string;
  readonly previewHash: string;
  readonly truncated: boolean;
}

function isContainer(value: unknown): boolean {
  return value instanceof Map || Array.isArray(value);
}

function sha256HexText(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Jackson JsonNode#toString 的紧凑形式（键序 = Map 插入顺序，数字原文）。 */
function renderCompact(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (isRawJsonNumber(value)) return value.raw;
  if (Array.isArray(value)) return "[" + value.map((item) => renderCompact(item)).join(",") + "]";
  if (value instanceof Map) {
    const parts: string[] = [];
    for (const [key, item] of value) parts.push(JSON.stringify(key) + ":" + renderCompact(item));
    return "{" + parts.join(",") + "}";
  }
  return "null";
}

function compareKeys(left: string, right: string): number {
  const leftRank = PRIORITY.indexOf(left.toLowerCase());
  const rightRank = PRIORITY.indexOf(right.toLowerCase());
  const leftValue = leftRank < 0 ? PRIORITY.length : leftRank;
  const rightValue = rightRank < 0 ? PRIORITY.length : rightRank;
  if (leftValue !== rightValue) return leftValue - rightValue;
  return left < right ? -1 : left > right ? 1 : 0;
}

/** AiFacts.java:105-110 —— 按 UTF-16 截断但绝不切开代理对。 */
export function boundedText(value: string, max: number): string {
  if (value.length <= max) return value;
  let end = max;
  if (end > 0) {
    const code = value.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) end -= 1;
  }
  return value.slice(0, end);
}

function shouldOmitKey(key: string): boolean {
  if (key.length > MAX_KEY_LENGTH) return true;
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (OMIT.has(normalized)) return true;
  return OMIT_FRAGMENTS.some((fragment) => normalized.includes(fragment));
}

function prune(source: unknown, depth: number, budget: Budget): unknown | typeof PRUNED {
  if (depth > MAX_DEPTH) {
    budget.truncated = true;
    return PRUNED;
  }
  budget.nodes += 1;
  if (budget.nodes > MAX_NODES) {
    budget.truncated = true;
    return PRUNED;
  }
  if (source instanceof Map) {
    const out = new Map<string, unknown>();
    const keys = Array.from(source.keys()).sort(compareKeys);
    for (const key of keys) {
      if (shouldOmitKey(key)) continue;
      if (budget.nodes >= MAX_NODES) {
        budget.truncated = true;
        break;
      }
      const value = prune(source.get(key), depth + 1, budget);
      if (value !== PRUNED) out.set(key, value);
    }
    return out;
  }
  if (Array.isArray(source)) {
    const out: unknown[] = [];
    let count = 0;
    for (const item of source) {
      if (count++ >= MAX_ARRAY_ITEMS || budget.nodes >= MAX_NODES) {
        budget.truncated = true;
        break;
      }
      const value = prune(item, depth + 1, budget);
      if (value !== PRUNED) out.push(value);
    }
    return out;
  }
  if (typeof source === "string") {
    if (source.includes("<") || source.includes(">") || source.includes("&lt;") || source.includes("@")) return PRUNED;
    if (source.length > MAX_TEXT) {
      budget.truncated = true;
      return boundedText(source, MAX_TEXT);
    }
    return source;
  }
  if (isRawJsonNumber(source) || typeof source === "boolean" || source === null) return source;
  return PRUNED;
}

/** AiFacts.java:89-104 —— 从尾部删掉一个叶子（容器递归，空容器视为不可删）。 */
function removeLastLeaf(tree: unknown): boolean {
  if (tree instanceof Map) {
    const keys = Array.from(tree.keys());
    if (keys.length === 0) return false;
    const last = keys[keys.length - 1] as string;
    const child = tree.get(last);
    if (!isContainer(child) || !removeLastLeaf(child)) tree.delete(last);
    return true;
  }
  if (Array.isArray(tree)) {
    if (tree.length === 0) return false;
    const child = tree[tree.length - 1];
    if (!isContainer(child) || !removeLastLeaf(child)) tree.pop();
    return true;
  }
  return false;
}

/** JSON 文本 → 可剪枝的树（RawJsonNumber 保字面量；对象转 Map 保插入顺序）。 */
function toFactTree(value: unknown): FactNode | undefined {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (isRawJsonNumber(value)) return value;
  if (Array.isArray(value)) return value.map((item) => toFactTree(item) ?? null);
  if (value instanceof Map) return value;
  if (typeof value === "object") {
    const map = new Map<string, unknown>();
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      const converted = toFactTree(item);
      map.set(key, converted === undefined ? null : converted);
    }
    return map;
  }
  return undefined;
}

export interface AiFacts {
  /** AiFacts.java:24-31 */
  preview(charts: readonly SavedChartRecord[]): FactsPreview;
  /** AiFacts.java:32-51 */
  extract(chart: SavedChartRecord): FactSummary;
}

export function createAiFacts(): AiFacts {
  function extract(chart: SavedChartRecord): FactSummary {
    if (chart.calculationFormat !== undefined && chart.calculationFormat !== null) {
      throw apiErrors.aiSourceUnsupported();
    }
    try {
      const budget: Budget = { nodes: 0, truncated: false };
      const source = new Map<string, unknown>();
      const params = toFactTree(parseJsonBody(chart.paramsJson));
      const result = toFactTree(parseJsonBody(chart.resultJson));
      source.set("inputs", params === undefined ? null : params);
      source.set("result", result === undefined ? null : result);
      let clean: unknown = prune(source, 0, budget);
      if (clean === PRUNED) clean = new Map<string, unknown>();
      // AiFacts.java:42-46 —— 整叶删除，绝不在 JSON token 中间截断。
      while (renderCompact(clean).length > MAX_FACTS_TEXT) {
        budget.truncated = true;
        if (!removeLastLeaf(clean)) {
          clean = new Map<string, unknown>();
          break;
        }
      }
      const label = findModule(chart.kind).metadata.label;
      return {
        chartId: chart.id,
        kind: chart.kind,
        label,
        coreVersion: chart.coreVersion,
        facts: renderCompact(clean),
        truncated: budget.truncated,
      };
    } catch (error) {
      if (error instanceof Error && "code" in error) throw error;
      throw apiErrors.aiSourceInvalid();
    }
  }

  function preview(charts: readonly SavedChartRecord[]): FactsPreview {
    const summaries = charts.map((chart) => extract(chart));
    const snapshot = JSON.stringify(summaries);
    return {
      sourceSummaries: summaries,
      promptVersion: PROMPT_VERSION,
      previewHash: sha256HexText(PROMPT_VERSION + "\n" + snapshot),
      truncated: summaries.some((summary) => summary.truncated),
    };
  }

  return { preview, extract };
}
