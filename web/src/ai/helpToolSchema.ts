import { hasOnlyKeys, isIntIn, isSafeText, opt } from './readOnlyToolHelpers';

/** Fixed local help resources; model input never supplies a URL or file path. */
export type HelpToolCall =
  | { id: string; name: 'list_help'; args: { query?: string; offset?: number; limit?: number } }
  | { id: string; name: 'get_help'; args: { tab: string; chapter?: string; offset?: number; maxChars?: number } };
export const HELP_TOOL_RUN_CHARS = 20_000;
const key = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,59}$/.test(value);
export function parseHelpToolCall(id: string, name: HelpToolCall['name'], args: Record<string, unknown>): HelpToolCall {
  const list = name === 'list_help';
  if (!hasOnlyKeys(args, list ? ['query', 'offset', 'limit'] : ['tab', 'chapter', 'offset', 'maxChars']) ||
    !opt(args.offset, v => isIntIn(v, 0, 100_000))) throw Error('帮助查询参数无效，本轮未执行。');
  if (list) {
    if (!opt(args.query, v => isSafeText(v, 0, 60)) || !opt(args.limit, v => isIntIn(v, 1, 40))) throw Error('帮助目录参数无效，本轮未执行。');
    return { id, name, args: { ...(typeof args.query === 'string' ? { query: args.query.trim() } : {}), ...(typeof args.offset === 'number' ? { offset: args.offset } : {}), ...(typeof args.limit === 'number' ? { limit: args.limit } : {}) } };
  }
  if (!key(args.tab) || !opt(args.chapter, key) || !opt(args.maxChars, v => isIntIn(v, 500, 6000))) throw Error('帮助章节参数无效，本轮未执行。');
  return { id, name, args: { tab: args.tab, ...(typeof args.chapter === 'string' ? { chapter: args.chapter } : {}), ...(typeof args.offset === 'number' ? { offset: args.offset } : {}), ...(typeof args.maxChars === 'number' ? { maxChars: args.maxChars } : {}) } };
}
