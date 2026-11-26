import { apiErrors } from "../errors.js";
import { javaBigDecimalToString } from "./javaDecimal.js";
import { RawJsonText } from "./rawJson.js";

/**
 * 保数字面量原文的 JSON 解析（B8-4）。
 *
 * 为什么必须自己解析：Spring 用 Jackson 树模型，数字节点保留输入文本的**写法**
 * （backend/src/main/java/com/horosa/mobile/JsonPrecision.java:11-17 刻意开启 BigDecimal），
 * 所以 1.0 仍是 "1.0"、超长整数不丢精度；而 JS 的 JSON.parse 会把 1.0 变成 1、
 * 把 9007199254740993 变成 9007199254740992。B8-4 的 /charts/calculate 与 /predict/*
 * 都要把客户端 params 原样回显、并把 Result 原样回给前端，任何一步 JSON.parse 都会破坏 wire 格式。
 *
 * 设计：数字解析成 RawJsonNumber（RawJsonText 的子类，文本即字面量原文），其余类型用原生
 * object/array/string/boolean/null。输出统一走 src/lib/rawJson.ts 的 serializeWithRaw —— 它遇到
 * RawJsonText 直接拼接原文，因此数字写法、键序（插入序）与 null 显式输出都能保住。
 *
 * 已知边界（刻意，见 docs/architecture/2026-10-23-b8-4-charts-ai-pc.md）：
 * - 空白与转义写法会被规范化（Jackson 也会，不算偏差）；
 * - 重复键按后者覆盖（Jackson 默认同样后者覆盖）；
 * - 纯数字键会被 JS 对象按升序重排（Jackson 保留原序）—— 只在键名是 "0"/"12" 这类纯数字时出现，
 *   现有核心响应没有这种键。
 */

/** 数值字面量原文节点；serializeWithRaw 见到 RawJsonText 直接拼原文。 */
export class RawJsonNumber extends RawJsonText {
  readonly raw: string;

  constructor(raw: string) {
    super(raw);
    this.raw = raw;
  }
}

export function isRawJsonNumber(value: unknown): value is RawJsonNumber {
  return value instanceof RawJsonNumber;
}

/** 等价于 Jackson 的 JsonNode.asDouble()/doubleValue()（用于范围与有限性判定）。 */
export function jsonNumberDouble(value: RawJsonNumber): number {
  return Number(value.raw);
}

/** Jackson 的 isObject()：JSON 对象（排除 RawJsonText 这类容器外节点）。 */
export function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !(value instanceof RawJsonText);
}

/**
 * Java 的 JsonNode#toString() 等价物：把解析树重新序列化（数字保原文）。
 * 用于 settingsJson / payloadHash 这类必须逐字节稳定的场景。
 */
export { serializeWithRaw as stringifyJsonTree } from "./rawJson.js";

const MAX_DEPTH = 512;
const MAX_NUMBER_LENGTH = 1000;
const NUMBER_PATTERN = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;

/**
 * 严格 JSON 解析（RFC 8259）：不接受尾随内容、注释、NaN/Infinity、单引号、裸控制字符。
 * 任何不合法输入抛 400 INVALID_INPUT（与 Jackson HttpMessageNotReadableException 的 ErrorAdvice 口径一致）。
 */
export function parseJsonBody(text: string): unknown {
  let index = 0;

  function fail(): never {
    throw apiErrors.invalidInput();
  }

  function skipWhitespace(): void {
    while (index < text.length) {
      const code = text.charCodeAt(index);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) index += 1;
      else break;
    }
  }

  function parseValue(depth: number): unknown {
    if (depth > MAX_DEPTH) fail();
    skipWhitespace();
    if (index >= text.length) fail();
    const char = text[index];
    if (char === undefined) fail();
    if (char === "{") return parseObject(depth);
    if (char === "[") return parseArray(depth);
    if (char === "\"") return parseString();
    if (char === "-" || (char >= "0" && char <= "9")) return parseNumber();
    if (text.startsWith("true", index)) {
      index += 4;
      return true;
    }
    if (text.startsWith("false", index)) {
      index += 5;
      return false;
    }
    if (text.startsWith("null", index)) {
      index += 4;
      return null;
    }
    return fail();
  }

  function parseObject(depth: number): Record<string, unknown> {
    index += 1;
    const result: Record<string, unknown> = {};
    skipWhitespace();
    if (text[index] === "}") {
      index += 1;
      return result;
    }
    for (;;) {
      skipWhitespace();
      if (text[index] !== "\"") fail();
      const key = parseString();
      skipWhitespace();
      if (text[index] !== ":") fail();
      index += 1;
      result[key] = parseValue(depth + 1);
      skipWhitespace();
      const separator = text[index];
      if (separator === ",") {
        index += 1;
        continue;
      }
      if (separator === "}") {
        index += 1;
        return result;
      }
      fail();
    }
  }

  function parseArray(depth: number): unknown[] {
    index += 1;
    const result: unknown[] = [];
    skipWhitespace();
    if (text[index] === "]") {
      index += 1;
      return result;
    }
    for (;;) {
      result.push(parseValue(depth + 1));
      skipWhitespace();
      const separator = text[index];
      if (separator === ",") {
        index += 1;
        continue;
      }
      if (separator === "]") {
        index += 1;
        return result;
      }
      fail();
    }
  }

  function parseString(): string {
    index += 1;
    let result = "";
    for (;;) {
      if (index >= text.length) fail();
      const code = text.charCodeAt(index);
      if (code === 0x22) {
        index += 1;
        return result;
      }
      if (code < 0x20) fail();
      if (code === 0x5c) {
        index += 1;
        const escape = text[index];
        if (escape === "\"" || escape === "\\" || escape === "/") {
          result += escape;
          index += 1;
        } else if (escape === "b") {
          result += "\b";
          index += 1;
        } else if (escape === "f") {
          result += "\f";
          index += 1;
        } else if (escape === "n") {
          result += "\n";
          index += 1;
        } else if (escape === "r") {
          result += "\r";
          index += 1;
        } else if (escape === "t") {
          result += "\t";
          index += 1;
        } else if (escape === "u") {
          const hex = text.slice(index + 1, index + 5);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail();
          result += String.fromCharCode(Number.parseInt(hex, 16));
          index += 5;
        } else {
          fail();
        }
        continue;
      }
      result += text[index];
      index += 1;
    }
  }

  function parseNumber(): RawJsonNumber {
    NUMBER_PATTERN.lastIndex = index;
    const match = NUMBER_PATTERN.exec(text);
    if (match === null || match[0].length === 0) fail();
    const raw = match[0];
    if (raw.length > MAX_NUMBER_LENGTH) fail();
    index += raw.length;
    // 归一成 Java BigDecimal.toString() 的写法（B8-9）：Spring 读数字时就是 BigDecimal，
    // 1e-7 会变成 1E-7、-7.060185185185186E-4 会变成 -0.0007060185185185186。
    // 见 src/lib/javaDecimal.ts 与 docs/architecture/2026-10-23-b8-9-core-proxy-fix.md。
    return new RawJsonNumber(javaBigDecimalToString(raw));
  }

  const value = parseValue(0);
  skipWhitespace();
  if (index !== text.length) fail();
  return value;
}
