import type { FastifyReply } from "fastify";

/**
 * 原始 JSON 保真（设计文档 §4.3 规则 1 / §9.2）：
 * Spring 用 Jackson BigDecimal 输出，能保住 1.0、0.10、20 位小数与超过 Number.MAX_SAFE_INTEGER 的整数
 * （backend/src/main/java/com/horosa/mobile/JsonPrecision.java:11-17）。
 * JS 的 JSON.parse 会把 1.0 变 1、把大整数四舍五入，所以凡是"从旧核心/旧库/客户端拿到的
 * params/result/settings/payload"，在 Node 内部必须以原始文本流转，输出时原样拼接。
 *
 * 用法：serializeWithRaw({ result: rawJson(originalText), id: "c1" })
 */
export class RawJsonText {
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }
}

export function rawJson(text: string): RawJsonText {
  return new RawJsonText(text);
}

/** 与 JSON.stringify 语义一致的序列化，但 RawJsonText 走原文拼接（不解析、不重排、不丢尾零）。 */
export function serializeWithRaw(value: unknown): string {
  return write(value, new Set<object>());
}

function write(value: unknown, stack: Set<object>): string {
  if (value instanceof RawJsonText) return value.text;
  if (value === null) return "null";
  switch (typeof value) {
    case "string":
      return JSON.stringify(value);
    case "number":
      if (!Number.isFinite(value)) throw new TypeError(`serializeWithRaw 不支持非有限数字：${String(value)}`);
      return JSON.stringify(value);
    case "boolean":
      return value ? "true" : "false";
    case "bigint":
      return value.toString();
    case "undefined":
      throw new TypeError("serializeWithRaw 不支持 undefined：wire 要求显式 null（设计文档 §4.3 规则 4）");
    case "object":
      break;
    default:
      throw new TypeError(`serializeWithRaw 不支持的类型：${typeof value}`);
  }

  if (Array.isArray(value)) {
    if (stack.has(value)) throw new TypeError("serializeWithRaw 不支持循环引用");
    stack.add(value);
    const items = value.map((item) => (item === undefined ? "null" : write(item, stack)));
    stack.delete(value);
    return `[${items.join(",")}]`;
  }

  if (stack.has(value)) throw new TypeError("serializeWithRaw 不支持循环引用");
  stack.add(value);
  const parts: string[] = [];
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    // 缺省字段不补（undefined 直接省略），null 必须显式输出 —— 与 Spring 默认 Jackson 配置一致。
    if (entry === undefined) continue;
    parts.push(`${JSON.stringify(key)}:${write(entry, stack)}`);
  }
  stack.delete(value);
  return `{${parts.join(",")}}`;
}

/** 统一 JSON 响应出口：content-type 与 Spring 一致（application/json, UTF-8），不经二次序列化。 */
export function respondJson(reply: FastifyReply, value: unknown): void {
  reply.code(200).type("application/json; charset=utf-8").send(serializeWithRaw(value));
}
