import { apiErrors } from "../errors.js";
import { passwordByteLength } from "./password.js";

/**
 * backend/src/main/java/com/horosa/mobile/Input.java 的逐行复刻（只覆盖鉴权域用到的四个函数）。
 * 校验失败一律 400 INVALID_INPUT「请求参数不正确」（ApiError.bad()，ApiError.java:19-21）。
 */

export type JsonObject = Record<string, unknown>;

/** Input.java:38-46 —— 请求体必须是 JSON 对象；数组/null/标量一律 400。 */
export function asObject(value: unknown): JsonObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw apiErrors.invalidInput();
  return value as JsonObject;
}

/** Input.java:38-46 —— 任何不在白名单里的字段名都让整个请求 400（Spring 侧没有 @JsonIgnoreProperties）。 */
export function allowedFields(object: JsonObject, allowed: readonly string[]): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(object)) {
    if (!allowedSet.has(key)) throw apiErrors.invalidInput();
  }
}

/**
 * Input.java:7-14 —— 必须是 JSON 字符串，且**码点**数量在 [min, max] 内
 * （Java 用 codePointCount，不是 String.length，emoji 只算 1 个）。
 */
export function textField(object: JsonObject, key: string, min: number, max: number): string {
  const value = object[key];
  if (typeof value !== "string") throw apiErrors.invalidInput();
  const codePoints = [...value].length;
  if (codePoints < min || codePoints > max) throw apiErrors.invalidInput();
  return value;
}

/** Input.java:26-30 —— 先 3..254 码点，再 trim + toLowerCase，最后跑 Java 同款正则。 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailField(object: JsonObject): string {
  const email = textField(object, "email", 3, 254).trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw apiErrors.invalidInput();
  return email;
}

/** Input.java:32-36 —— 8..72 码点，且 UTF-8 字节数 ≤72（中文一个码点 3 字节，故 24 个汉字就超限）。 */
export function passwordField(object: JsonObject): string {
  const password = textField(object, "password", 8, 72);
  if (passwordByteLength(password) > 72) throw apiErrors.invalidInput();
  return password;
}