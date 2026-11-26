import { parseCivilInputDate } from '../platform/calendar/civilCalendar';

export const PUBLIC_READ_TOOL_NAMES = ['list_techniques', 'get_lunar_month', 'get_reference', 'browse_xuanshi'] as const;
type PublicReadToolName = typeof PUBLIC_READ_TOOL_NAMES[number];
export type TechniqueSource = 'record' | 'natal' | 'timepoint';

const XUANSHI_VIEWS = ['summary', 'dynasties', 'terms', 'facets', 'timeline', 'decade_omens', 'microchronology', 'daily', 'map', 'persons'] as const;
type XuanshiView = typeof XUANSHI_VIEWS[number];
const viewKeys: Record<XuanshiView, readonly string[]> = {
  summary: [], dynasties: [], terms: [], facets: ['tradition'], timeline: ['macro', 'limit'],
  decade_omens: [], microchronology: ['history', 'omen', 'decade', 'limit'], daily: ['date'],
  map: ['period', 'limit'], persons: ['minWeight', 'limit'],
};

export type PublicReadToolCall =
  | { id: string; name: 'list_techniques'; args: { source?: TechniqueSource; group?: 'chart' | 'case'; query?: string; offset?: number; limit?: number } }
  | { id: string; name: 'get_lunar_month'; args: { month: string; zone?: string; lon?: string; offset?: number; maxChars?: number } }
  | { id: string; name: 'get_reference'; args: { table: 'guasym' | 'cuangong12' | 'pithy'; yao?: string; char?: string; offset?: number; maxChars?: number } }
  | { id: string; name: 'browse_xuanshi'; args: { view: XuanshiView; tradition?: 'zhengshi' | 'yezai'; macro?: string; history?: string;
      omen?: string; decade?: number; date?: string; period?: string; limit?: number; minWeight?: number; offset?: number; maxChars?: number } };

const pagination = ['offset', 'maxChars'];
const acceptsKeys = (args: Record<string, unknown>, allowed: readonly string[]) => Object.keys(args).every(key => allowed.includes(key));
const optionalInt = (value: unknown, min: number, max: number) => value === undefined ||
  (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max);
const optionalOneOf = (value: unknown, options: readonly string[]) => value === undefined ||
  (typeof value === 'string' && options.includes(value));
const optionalText = (value: unknown, max: number) => value === undefined ||
  (typeof value === 'string' && value.length <= max && !/[\x00-\x1f\x7f]/.test(value));

function optionalZone(zone: unknown) {
  if (zone === undefined) return true;
  if (typeof zone !== 'string' || !/^[+-]\d{2}:[0-5]\d$/.test(zone)) return false;
  const minutes = Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4));
  return minutes <= (zone[0] === '-' ? 12 : 14) * 60;
}

function optionalLongitude(lon: unknown) {
  if (lon === undefined) return true;
  if (typeof lon !== 'string' || lon.length > 12) return false;
  if (/^[+-]?\d{1,3}(?:\.\d+)?$/.test(lon)) return Math.abs(Number(lon)) <= 180;
  const matched = /^(\d{1,3})[ew]([0-5]?\d)$/i.exec(lon);
  return !!matched && Number(matched[1]) + Number(matched[2]) / 60 <= 180;
}

export function isPublicReadToolName(name: string): name is PublicReadToolName {
  return (PUBLIC_READ_TOOL_NAMES as readonly string[]).includes(name);
}

export function parsePublicReadToolCall(id: string, name: PublicReadToolName, args: Record<string, unknown>): PublicReadToolCall {
  const invalid = () => { throw Error(`${name} 的参数无效，本轮未执行。`); };
  if (!optionalInt(args.offset, 0, 1_000_000)) invalid();
  if (name === 'list_techniques') {
    if (!acceptsKeys(args, ['source', 'group', 'query', 'offset', 'limit']) ||
        !optionalOneOf(args.source, ['record', 'natal', 'timepoint']) || !optionalOneOf(args.group, ['chart', 'case']) ||
        !optionalText(args.query, 40) || !optionalInt(args.limit, 1, 60)) invalid();
    return { id, name, args };
  }
  if (!optionalInt(args.maxChars, 500, 6000)) invalid();
  if (name === 'get_lunar_month') {
    if (!acceptsKeys(args, ['month', 'zone', 'lon', ...pagination]) || typeof args.month !== 'string' ||
        !/^(?!0000)\d{4}-(?:0[1-9]|1[0-2])$/.test(args.month) || !optionalZone(args.zone) || !optionalLongitude(args.lon)) invalid();
    return { id, name, args: args as Extract<PublicReadToolCall, { name: 'get_lunar_month' }>['args'] };
  }
  if (name === 'get_reference') {
    if (!acceptsKeys(args, ['table', 'yao', 'char', ...pagination]) || args.table === undefined ||
        !optionalOneOf(args.table, ['guasym', 'cuangong12', 'pithy']) ||
        (args.table === 'guasym' ? typeof args.yao !== 'string' || !/^[01]{6}$/.test(args.yao) : args.yao !== undefined) ||
        (args.char !== undefined && (args.table !== 'cuangong12' || typeof args.char !== 'string' || !/^[甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥]$/.test(args.char)))) invalid();
    return { id, name, args: args as Extract<PublicReadToolCall, { name: 'get_reference' }>['args'] };
  }
  const view = args.view;
  if (typeof view !== 'string' || !(XUANSHI_VIEWS as readonly string[]).includes(view) ||
      !acceptsKeys(args, ['view', ...viewKeys[view as XuanshiView], ...pagination]) ||
      !optionalOneOf(args.tradition, ['zhengshi', 'yezai']) || !optionalText(args.macro, 30) ||
      !optionalText(args.history, 30) || !optionalText(args.omen, 30) || !optionalInt(args.decade, -3000, 3000) ||
      (args.period !== undefined && (typeof args.period !== 'string' || !/^\p{Script=Han}{1,12}$/u.test(args.period))) ||
      (args.date !== undefined && (typeof args.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(args.date) || !parseCivilInputDate(args.date))) ||
      !optionalInt(args.limit, 1, 200) || !optionalInt(args.minWeight, 1, 50)) invalid();
  return { id, name, args: args as Extract<PublicReadToolCall, { name: 'browse_xuanshi' }>['args'] };
}
