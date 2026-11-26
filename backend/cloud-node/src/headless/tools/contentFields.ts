import { HeadlessError, type ToolArgs } from "../toolTypes.js";

export const objectSchema = (properties: ToolArgs, required: string[] = []) => ({
  type: "object", additionalProperties: false, properties, ...(required.length ? { required } : {}),
});
export const stringSchema = (maxLength: number, minLength?: number) => ({
  type: "string", maxLength, ...(minLength === undefined ? {} : { minLength }),
});
export const listSchema = (maxItems: number, maxLength: number, minItems?: number) => ({
  type: "array", maxItems, items: stringSchema(maxLength), ...(minItems ? { minItems } : {}),
});

export function invalidContentInput(field: string): never {
  throw new HeadlessError(400, "E_ARGS_INVALID", `${field} 无效`);
}

export function textField(value: unknown, name: string, max: number, required = false): string {
  if (value === undefined && !required) return "";
  if (typeof value !== "string" || value.length > max) return invalidContentInput(name);
  const trimmed = value.trim();
  if (required && !trimmed) return invalidContentInput(name);
  return trimmed;
}

export function textList(value: unknown, name: string, count: number, length: number): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > count) return invalidContentInput(name);
  return [...new Set(value.map(entry => textField(entry, name, length)).filter(Boolean))];
}

export function requirePrivateContent(allowed: boolean): void {
  if (!allowed) throw new HeadlessError(403, "E_TOOL_DISABLED", "需要开启私人内容可读权限");
}

export function requireActiveContentCall(signal: AbortSignal): void {
  if (signal.aborted) throw new HeadlessError(408, "E_ABORTED", "请求已停止");
}
