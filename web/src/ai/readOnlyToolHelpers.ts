export const MAX_TOOL_OUTPUT_CHARS = 7800;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
export const asRecord = (value: unknown): Record<string, unknown> | undefined => (isRecord(value) ? value : undefined);
export const own = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);
export const hasOnlyKeys = (obj: Record<string, unknown>, allowed: readonly string[]): boolean =>
  Object.keys(obj).every(key => allowed.includes(key));
export const isIntIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
export const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T =>
  typeof value === 'string' && (options as readonly string[]).includes(value);
export const isSafeText = (value: unknown, min: number, max: number): value is string =>
  typeof value === 'string' && value.trim().length >= min && value.length <= max && !/[\x00-\x1f\x7f]/.test(value);
export const opt = (value: unknown, valid: (v: unknown) => boolean): boolean => value === undefined || valid(value);
export const sameJson = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

export function safeTextPrefix(text: string, end: number): string {
  return text.slice(0, end > 0 && /[\uD800-\uDBFF]/.test(text[end - 1]) ? end - 1 : end);
}

export function safeTextSlice(value: string, start: number, end: number): string {
  if (start > 0 && start < value.length && /[\uDC00-\uDFFF]/.test(value[start])) start--;
  if (end > start && end < value.length && /[\uD800-\uDBFF]/.test(value[end - 1])) end--;
  return value.slice(start, end);
}

/** Characters occupied by content after it is escaped in the tool-results JSON envelope. */
export const encodedToolContentLength = (content: string): number => JSON.stringify(content).length - 2;

export function limitEncodedToolContent(content: string, maxChars: number): string {
  const limit = Number.isFinite(maxChars) ? Math.max(0, Math.floor(maxChars)) : 0;
  if (encodedToolContentLength(content) <= limit) return content;
  const marker = '\n（资料已截断，以符合发送预算）';
  if (encodedToolContentLength(marker) > limit) return '';
  let low = 0, high = content.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (encodedToolContentLength(safeTextPrefix(content, mid) + marker) <= limit) low = mid;
    else high = mid - 1;
  }
  return safeTextPrefix(content, low) + marker;
}

/** Timezone estimates are limited to valid Common Era Gregorian dates. */
export function isPlaceDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day >= 1 && day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function clipText(value: unknown, maxChars: number): string {
  const text = value === undefined || value === null ? '' : String(value);
  return text.length <= maxChars ? text : `${text.slice(0, maxChars)}\n[truncated: 剩余 ${text.length - maxChars} 字符]`;
}

export function boundedJson(
  value: unknown,
  maxChars = MAX_TOOL_OUTPUT_CHARS,
  message = '工具返回内容超过发送预算，请缩小查询范围或降低 limit/maxChars。',
): string {
  const json = JSON.stringify(value);
  if (encodedToolContentLength(json) <= maxChars) return json;
  throw new Error(message);
}

export function pageOf<T>(rows: readonly T[], limit: number, offset = 0): {
  rows: T[]; total: number; offset: number; nextOffset: number | null;
} {
  const safeOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
  const safeLimit = Number.isInteger(limit) && limit >= 1 ? limit : 20;
  const sliced = rows.slice(safeOffset, safeOffset + safeLimit);
  return { rows: sliced, total: rows.length, offset: safeOffset, nextOffset: safeOffset + sliced.length < rows.length ? safeOffset + sliced.length : null };
}

export function queryMatches(query: string, ...fields: Array<unknown>): boolean {
  const q = query.trim().toLowerCase();
  return !q || fields.some(field => String(field ?? '').toLowerCase().includes(q));
}

export function assertAllowedObject(raw: unknown, toolName: string, allowed: readonly string[]): Record<string, unknown> {
  if (!isRecord(raw)) throw new Error(`${toolName} 参数须为对象。`);
  for (const key of Object.keys(raw)) if (!allowed.includes(key)) throw new Error(`${toolName} 不支持参数：${key}`);
  return raw;
}

export function directoryIdsFromPayload(
  entry: { content: string } | undefined,
  declaredIds: unknown,
  idField: string,
  validId: (id: string) => boolean,
  badListMsg: string,
  mismatchMsg: string,
): string[] {
  if (!entry) return [];
  let payload: unknown;
  try { payload = JSON.parse(entry.content); } catch { throw Error(badListMsg); }
  const items = asRecord(payload)?.items;
  if (!Array.isArray(items) || items.length > 40) throw Error(badListMsg);
  const ids = items.map(item => asRecord(item)?.[idField]);
  if (ids.some(id => typeof id !== 'string' || !validId(id)) || new Set(ids).size !== ids.length ||
      !Array.isArray(declaredIds) || declaredIds.length !== ids.length || declaredIds.some((id, i) => id !== ids[i]))
    throw Error(mismatchMsg);
  return ids as string[];
}

export type ToolParameters = {
  type: 'object'; additionalProperties: false;
  properties: Record<string, Record<string, unknown>>; required?: string[];
};
export const objectSchema = (properties: ToolParameters['properties'] = {}, required: string[] = []): ToolParameters =>
  ({ type: 'object', additionalProperties: false, properties, ...(required.length ? { required } : {}) });
export const textSchema = (maxLength: number, minLength = 0) => ({ type: 'string', minLength, maxLength });
export const intSchema = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });
export const enumSchema = (...values: string[]) => ({ type: 'string', enum: values });
export const patternSchema = (expression: string) => ({ type: 'string', pattern: expression });
export const arraySchema = (items: Record<string, unknown>, maxItems: number) => ({ type: 'array', items, maxItems });
