import { hasOnlyKeys, isIntIn, isOneOf, isSafeText, opt } from './readOnlyToolHelpers';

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

const list = (maxItems: number, check: (v: unknown) => boolean) => (value: unknown) =>
  Array.isArray(value) && value.length <= maxItems && value.every(check) && new Set(value).size === value.length;

/** Parse model input without allowing unknown fields or coercion. */
export function parseCelebrityCall(id: string, name: CelebrityToolCall['name'], args: Record<string, unknown>): CelebrityToolCall {
  const invalid = () => { throw Error('名人资料查询参数无效，本轮未执行。'); };
  if (name === 'list_celebrity_categories') {
    if (!hasOnlyKeys(args, ['query', 'limit']) || !opt(args.query, v => isSafeText(v, 1, 60)) || !opt(args.limit, v => isIntIn(v, 1, 100))) return invalid();
    return { id, name, args: { ...(typeof args.query === 'string' ? { query: args.query.trim() } : {}),
      ...(typeof args.limit === 'number' ? { limit: args.limit } : {}) } };
  }
  if (name === 'get_celebrity') {
    if (!hasOnlyKeys(args, ['id', 'name', 'maxChars']) || (args.id === undefined) === (args.name === undefined) ||
      !opt(args.id, v => typeof v === 'string' && /^adb-\d{1,15}$/.test(v)) ||
      !opt(args.name, v => isSafeText(v, 1, 80)) || !opt(args.maxChars, v => isIntIn(v, 200, 6000))) return invalid();
    return { id, name, args: { ...(typeof args.id === 'string' ? { id: args.id } : {}),
      ...(typeof args.name === 'string' ? { name: args.name.trim() } : {}),
      ...(typeof args.maxChars === 'number' ? { maxChars: args.maxChars } : {}) } };
  }
  const keys = ['query', 'scope', 'gender', 'birthYear', 'birthYearFrom', 'birthYearTo', 'rodden', 'sun', 'moon', 'asc',
    'categories', 'category', 'hasTime', 'sort', 'limit', 'offset'];
  if (!hasOnlyKeys(args, keys) || !opt(args.query, v => isSafeText(v, 1, 60)) ||
    !opt(args.scope, v => isOneOf(v, ['any', 'name', 'bio'])) || !opt(args.gender, v => isOneOf(v, ['male', 'female'])) ||
    !['birthYear', 'birthYearFrom', 'birthYearTo'].every(k => opt(args[k], v => isIntIn(v, -3000, 2100))) ||
    !opt(args.rodden, list(7, v => isOneOf(v, ['AA', 'A', 'B', 'C', 'DD', 'X', 'XX']))) ||
    !['sun', 'moon', 'asc'].every(k => opt(args[k], v => isSafeText(v, 1, 12))) ||
    !opt(args.categories, list(6, v => isSafeText(v, 1, 120))) || !opt(args.category, v => isSafeText(v, 1, 60)) ||
    !opt(args.hasTime, v => typeof v === 'boolean') || !opt(args.sort, v => isOneOf(v, ['relevance', 'name', 'birth_asc', 'birth_desc'])) ||
    !opt(args.limit, v => isIntIn(v, 1, 50)) || !opt(args.offset, v => isIntIn(v, 0, 100_000))) return invalid();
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
