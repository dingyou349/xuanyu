export interface CelebritySearchArgs {
  query?: string; scope?: 'any' | 'name' | 'bio'; gender?: 'male' | 'female';
  birthYear?: number; birthYearFrom?: number; birthYearTo?: number;
  rodden?: string[]; sun?: string; moon?: string; asc?: string; categories?: string[]; category?: string;
  hasTime?: boolean; sort?: 'relevance' | 'name' | 'birth_asc' | 'birth_desc'; limit?: number; offset?: number;
}
export type CelebrityToolCall =
  | { id: string; name: 'search_celebrities'; args: CelebritySearchArgs }
  | { id: string; name: 'list_celebrity_categories'; args: { query?: string; limit?: number } }
  | { id: string; name: 'get_celebrity'; args: { id?: string; name?: string; maxChars?: number } };

const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\x00-\x1f\x7f]/.test(value);
const int = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const optional = (value: unknown, valid: (v: unknown) => boolean) => value === undefined || valid(value);
const among = (values: string[]) => (value: unknown) => typeof value === 'string' && values.includes(value);
const list = (maxItems: number, check: (v: unknown) => boolean) => (value: unknown) =>
  Array.isArray(value) && value.length <= maxItems && value.every(check) && new Set(value).size === value.length;

/** Parse model input without allowing unknown fields or coercion. */
export function parseCelebrityCall(id: string, name: CelebrityToolCall['name'], args: Record<string, unknown>): CelebrityToolCall {
  const invalid = () => { throw Error('名人资料查询参数无效，本轮未执行。'); };
  if (name === 'list_celebrity_categories') {
    if (Object.keys(args).some(key => !['query', 'limit'].includes(key)) ||
      !optional(args.query, v => text(v, 60)) || !optional(args.limit, v => int(v, 1, 100))) return invalid();
    return { id, name, args: { ...(typeof args.query === 'string' ? { query: args.query.trim() } : {}),
      ...(typeof args.limit === 'number' ? { limit: args.limit } : {}) } };
  }
  if (name === 'get_celebrity') {
    if (Object.keys(args).some(key => !['id', 'name', 'maxChars'].includes(key)) ||
      (args.id === undefined) === (args.name === undefined) ||
      !optional(args.id, v => typeof v === 'string' && /^adb-\d{1,15}$/.test(v)) ||
      !optional(args.name, v => text(v, 80)) || !optional(args.maxChars, v => int(v, 200, 6000))) return invalid();
    return { id, name, args: { ...(typeof args.id === 'string' ? { id: args.id } : {}),
      ...(typeof args.name === 'string' ? { name: args.name.trim() } : {}),
      ...(typeof args.maxChars === 'number' ? { maxChars: args.maxChars } : {}) } };
  }
  const keys = ['query', 'scope', 'gender', 'birthYear', 'birthYearFrom', 'birthYearTo', 'rodden', 'sun', 'moon', 'asc',
    'categories', 'category', 'hasTime', 'sort', 'limit', 'offset'];
  if (Object.keys(args).some(key => !keys.includes(key)) || !optional(args.query, v => text(v, 60)) ||
    !optional(args.scope, among(['any', 'name', 'bio'])) || !optional(args.gender, among(['male', 'female'])) ||
    !['birthYear', 'birthYearFrom', 'birthYearTo'].every(k => optional(args[k], v => int(v, -3000, 2100))) ||
    !optional(args.rodden, list(7, among(['AA', 'A', 'B', 'C', 'DD', 'X', 'XX']))) ||
    !['sun', 'moon', 'asc'].every(k => optional(args[k], v => text(v, 12))) ||
    !optional(args.categories, list(6, v => text(v, 120))) || !optional(args.category, v => text(v, 60)) ||
    !optional(args.hasTime, v => typeof v === 'boolean') || !optional(args.sort, among(['relevance', 'name', 'birth_asc', 'birth_desc'])) ||
    !optional(args.limit, v => int(v, 1, 50)) || !optional(args.offset, v => int(v, 0, 100_000))) return invalid();
  const { birthYear, birthYearFrom, birthYearTo } = args as CelebritySearchArgs;
  if ((birthYearFrom !== undefined && birthYearTo !== undefined && birthYearFrom > birthYearTo) ||
    (birthYear !== undefined && birthYearFrom !== undefined && birthYear < birthYearFrom) ||
    (birthYear !== undefined && birthYearTo !== undefined && birthYear > birthYearTo)) return invalid();
  const copy = { ...args } as CelebritySearchArgs;
  for (const key of ['query', 'sun', 'moon', 'asc', 'category'] as const) if (copy[key] !== undefined) copy[key] = copy[key]!.trim();
  if (copy.categories) copy.categories = copy.categories.map(v => v.trim());
  if (copy.categories && new Set(copy.categories).size !== copy.categories.length) return invalid();
  return { id, name, args: copy };
}
