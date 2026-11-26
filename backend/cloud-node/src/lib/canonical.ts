// ChartController.canonical / semantic 的等价物（用于 payloadHash 幂等判定）。
import { RawJsonNumber } from "./jsonRaw.js";
import { decimalCanonicalText } from "./javaTime.js";
import { isJsonObject, stringifyJsonTree } from "./jsonTree.js";

function jsonString(text: string): string { return JSON.stringify(text); }

/** Jackson JsonNode#toString()：字符串带引号、数字保原文、对象/数组递归。 */
export function nodeToString(value: unknown): string {
  if (typeof value === "string") return jsonString(value);
  if (value instanceof RawJsonNumber) return value.raw;
  if (value === null) return "null";
  if (value === true) return "true";
  if (value === false) return "false";
  if (Array.isArray(value)) return "[" + value.map((item) => nodeToString(item)).join(",") + "]";
  if (isJsonObject(value)) {
    const parts = Object.keys(value).map((key) => jsonString(key) + ":" + nodeToString(value[key]));
    return "{" + parts.join(",") + "}";
  }
  return stringifyJsonTree(value);
}

/** ChartController.java:188-198 —— 对象按键字典序、数字按 BigDecimal 去尾零。 */
export function canonicalText(value: unknown): string {
  if (isJsonObject(value)) {
    const keys = Object.keys(value).sort();
    const parts = keys.map((key) => nodeToString(key) + ":" + canonicalText(value[key]));
    return "{" + parts.join(",") + "}";
  }
  if (Array.isArray(value)) return "[" + value.map((item) => canonicalText(item)).join(",") + "]";
  if (value instanceof RawJsonNumber) return decimalCanonicalText(value.raw);
  return nodeToString(value);
}

/** Jackson JsonNode#deepCopy() 的等价物（RawJsonNumber 不可变，直接共享）。 */
export function deepCopyTree(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => deepCopyTree(item));
  if (isJsonObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) out[key] = deepCopyTree(value[key]);
    return out;
  }
  return value;
}
