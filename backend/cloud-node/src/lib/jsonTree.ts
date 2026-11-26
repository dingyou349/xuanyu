// Jackson JsonNode 的常用只读语义，作用在 src/lib/jsonRaw.ts 的解析树上。
// 数字是 RawJsonNumber（保留字面量原文），字符串/布尔/null 用原生值，对象/数组用原生容器。
import { RawJsonNumber, isJsonObject, isRawJsonNumber, jsonNumberDouble, stringifyJsonTree } from "./jsonRaw.js";

export { isJsonObject, isRawJsonNumber, jsonNumberDouble, stringifyJsonTree };
export type JsonTree = unknown;

export const INTEGRAL_PATTERN = /^-?(?:0|[1-9][0-9]*)$/;

export function isTextual(value: unknown): value is string { return typeof value === "string"; }

export function isBoolean(value: unknown): value is boolean { return typeof value === "boolean"; }

export function isNull(value: unknown): value is null { return value === null; }

export function isArray(value: unknown): value is unknown[] { return Array.isArray(value); }

export function isIntegralNumber(value: unknown): value is RawJsonNumber {
  return value instanceof RawJsonNumber && INTEGRAL_PATTERN.test(value.raw);
}

export function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof RawJsonNumber) return value.raw;
  if (value === true) return "true";
  if (value === false) return "false";
  if (value === null || value === undefined) return "";
  return stringifyJsonTree(value);
}

export function asInt(value: unknown, fallback: number): number {
  if (value instanceof RawJsonNumber) {
    const parsed = Number(value.raw);
    if (Number.isFinite(parsed)) return Math.trunc(parsed);
    return fallback;
  }
  return fallback;
}

export function asDouble(value: unknown, fallback = Number.NaN): number {
  if (value instanceof RawJsonNumber) {
    const parsed = Number(value.raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

/** Jackson canConvertToInt()：整数字面量且落在 int32 区间。 */
export function canConvertToInt(value: unknown): boolean {
  if (!isIntegralNumber(value)) return false;
  const parsed = Number(value.raw);
  return Number.isSafeInteger(parsed) && parsed >= -2147483648 && parsed <= 2147483647;
}

export function codepointLength(text: string): number { return Array.from(text).length; }

const encoder = new TextEncoder();

export function utf8Length(text: string): number { return encoder.encode(text).length; }

export function treeByteLength(value: unknown): number { return utf8Length(stringifyJsonTree(value)); }

/** Jackson valueToTree(基础默认值) 的等价物：数字保整数写法、字符串/布尔原样。 */
export function defaultValueNode(value: unknown): unknown {
  if (typeof value === "number") return new RawJsonNumber(String(value));
  return value;
}

export function objectSize(value: Record<string, unknown>): number { return Object.keys(value).length; }

export function hasOwn(target: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

export function getField(target: Record<string, unknown>, key: string): unknown {
  return hasOwn(target, key) ? target[key] : undefined;
}

/** 浅拷贝并保持键序（Jackson deepCopy 的等价物，调用方负责不可变约束）。 */

/** 把保原文的解析树转成原生 JSON 值（pc-contract 校验器只认原生 number/string）。 */
export function toNativeJson(value: unknown): unknown {
  if (value instanceof RawJsonNumber) return Number(value.raw);
  if (Array.isArray(value)) return value.map((item) => toNativeJson(item));
  if (isJsonObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) out[key] = toNativeJson(value[key]);
    return out;
  }
  return value;
}

export function copyObject(target: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(target)) out[key] = target[key];
  return out;
}
