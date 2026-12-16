import { parseDateTimeMs } from '../../platform/calendar/dateTimeParse';
import { dashaBirthClock, dashaMoment } from './vedicDashaHelper';
import {
  asRecord,
  asRecordArray,
  asString,
  type VedicNormalizedDashaPeriod,
  type VedicRecord,
} from './vedicTypes';

/** 3.14 Parashari 增加补充表，其余流派沿用原页签。 */
export const DECK_TABS = [
  { id: 'vargas', label: '分盘' },
  { id: 'panchanga', label: '五支' },
  { id: 'dashas', label: '大运' },
  { id: 'planets', label: '星曜' },
  { id: 'ashtaka', label: '八分' },
  { id: 'kp', label: 'KP/详时' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'upagraha', label: '副星' },
  { id: 'arudha', label: '映象' },
  { id: 'transit', label: '行运' },
  { id: 'annual', label: '年度' },
  { id: 'remedies', label: '化解' },
  { id: 'friendship', label: '敌友' },
  { id: 'prashna', label: '问事' },
  { id: 'rectify', label: '校时' },
  { id: 'nadi', label: '纳迪' },
  { id: 'extra', label: '补充表' },
] as const;

export type VedicDeckTabId = (typeof DECK_TABS)[number]['id'];

export type VedicDeckGroupId = 'overview' | 'timing' | 'power' | 'traits' | 'tools';

export interface VedicDeckGroupDef {
  id: VedicDeckGroupId;
  label: string;
  tabs: readonly VedicDeckTabId[];
}

export const VEDIC_DECK_GROUPS: readonly VedicDeckGroupDef[] = [
  { id: 'overview', label: '星盘总览', tabs: ['vargas', 'panchanga', 'planets'] },
  { id: 'timing', label: '大运时序', tabs: ['dashas', 'transit', 'annual'] },
  { id: 'power', label: '格局力量', tabs: ['yoga', 'ashtaka', 'arudha'] },
  { id: 'traits', label: '星性化解', tabs: ['friendship', 'upagraha', 'remedies'] },
  { id: 'tools', label: '专项工具', tabs: ['kp', 'prashna', 'rectify', 'nadi', 'extra'] },
];

export interface VedicDashaDeckResult {
  nakshatra: {
    index: number | string;
    name: string;
    lord: { label: string; en: string };
  };
  firstBalanceYears: number;
  currentLord: { label: string; en: string } | null;
  items: VedicNormalizedDashaPeriod[];
}

export interface VedicD60Row {
  id: string;
  name: string;
  d60Index: unknown;
  deityName: unknown;
  isKrura: boolean;
  d60Sign: unknown;
}

export interface VedicD60Summary {
  available: boolean;
  rows: VedicD60Row[];
  shubhaCount: number;
  kruraCount: number;
}

export function dashaLordToPlanetId(key: string): string {
  if (key === 'Rahu') return 'North Node';
  if (key === 'Ketu') return 'South Node';
  return key;
}

// Conditional systems provide lengths but no calendar boundaries. The reference
// starts the first full period before birth and expands its subdivisions in order.
export function conditionalPeriods(
  data: VedicRecord | null,
  birthDate: string,
  birthTime: string,
  zone: unknown,
  yearDays: number,
): VedicRecord[] | null {
  const birth = dashaBirthClock(birthDate, birthTime, zone);
  const elapsed = Number(data?.firstElapsedYears);
  const rows = Array.isArray(data?.mahadashas) ? asRecordArray(data.mahadashas) : null;
  if (
    !birth || !rows || !rows.length || !Number.isFinite(elapsed) || elapsed < 0 ||
    !Number.isFinite(yearDays) || yearDays <= 0 ||
    rows.some((p) => !Number.isFinite(Number(p.fullYears ?? p.years)) || Number(p.fullYears ?? p.years) <= 0) ||
    elapsed > Number(rows[0].fullYears ?? rows[0].years)
  ) {
    return null;
  }
  const msPerYear = yearDays * 86400000;
  let start = birth.timestamp - elapsed * msPerYear;
  const period = (raw: VedicRecord, from: number, to: number, years: number): VedicRecord | null => {
    const a = dashaMoment(from, birth.offset);
    const b = dashaMoment(to, birth.offset);
    if (!a || !b) return null;
    return {
      ...raw,
      years,
      start: a.label.split(' ')[0],
      end: b.label.split(' ')[0],
      startIso: a.iso,
      endIso: b.iso,
      startAge: (from - birth.timestamp) / msPerYear,
      endAge: (to - birth.timestamp) / msPerYear,
      active: Date.now() >= from && Date.now() < to,
    };
  };
  const result = rows.map((row) => {
    const years = Number(row.fullYears ?? row.years);
    const end = start + years * msPerYear;
    const item = period(row, start, end, years);
    if (!item) return null;
    const subs = asRecordArray(row.antardashas);
    const total = subs.reduce((sum, sub) => sum + Number(sub.years || 0), 0);
    if (total > 0 && subs.every((sub) => Number.isFinite(Number(sub.years)) && Number(sub.years) >= 0)) {
      let cursor = start;
      item.antardashas = subs
        .map((sub, index) => {
          const duration = (years * Number(sub.years)) / total;
          const next = index === subs.length - 1 ? end : cursor + duration * msPerYear;
          const child = period(sub, cursor, next, duration);
          cursor = next;
          return child;
        })
        .filter((child): child is VedicRecord => child !== null);
    }
    item.birthBalance = !!row.balance;
    start = end;
    return item;
  });
  return result.every((item): item is VedicRecord => item !== null) ? result : null;
}

function toNormalizedPeriod(p: VedicRecord): VedicNormalizedDashaPeriod {
  const lordObj = asRecord(p.lord);
  const key = typeof p.lord === 'string'
    ? p.lord
    : (asString(lordObj?.key) || asString(p.planet) || asString(p.rasi) || '');
  const label = asString(p.rasiLabel) || asString(p.planetCN) || asString(lordObj?.label) || key;
  return {
    lord: { key, label, en: asString(p.rasi) || asString(p.planet) || key },
    lordYears: typeof lordObj?.years === 'number' ? lordObj.years : undefined,
    years: Number(p.years ?? p.periodYears ?? 0),
    startStr: asString(p.start) || '',
    endStr: asString(p.end) || '',
    startIso: asString(p.startIso) || '',
    endIso: asString(p.endIso) || '',
    startAge: typeof p.startAge === 'number' ? p.startAge : null,
    endAge: typeof p.endAge === 'number' ? p.endAge : null,
    active: !!p.active,
    isBirthBalance: !!p.birthBalance,
    antardashas: Array.isArray(p.antardashas) ? asRecordArray(p.antardashas).map(toNormalizedPeriod) : undefined,
    pratyantardashas: Array.isArray(p.pratyantardashas)
      ? asRecordArray(p.pratyantardashas).map(toNormalizedPeriod)
      : undefined,
  };
}

export function buildDashaDeckResult(
  nativeDasha: VedicRecord | null,
  isConditional: boolean,
  birth: { date: string; time: string; zone: unknown },
  activeYearDays: number,
): VedicDashaDeckResult | null {
  if (!nativeDasha || nativeDasha.available === false) return null;
  const conditionalRows = isConditional
    ? conditionalPeriods(nativeDasha, birth.date, birth.time, birth.zone, activeYearDays)
    : null;
  const rawRows = conditionalRows ?? (Array.isArray(nativeDasha.mahadashas)
    ? asRecordArray(nativeDasha.mahadashas)
    : Array.isArray(nativeDasha.periods)
      ? asRecordArray(nativeDasha.periods)
      : null);
  if (!rawRows) return null;

  const nak = asRecord(nativeDasha.moonNakshatra) ?? {};
  const firstLord = asRecord(nativeDasha.firstLord);
  const currentObj = asRecord(nativeDasha.current);
  const currentLordObj = asRecord(currentObj?.lord);
  const items = rawRows.map(toNormalizedPeriod);
  const current = items.find((item) => item.active)?.lord;
  return {
    nakshatra: {
      index: (typeof nak.index === 'number' || typeof nak.index === 'string') ? nak.index : '—',
      name: asString(nak.name) ?? '—',
      lord: {
        label: asString(firstLord?.label) || asString(nak.lord) || '—',
        en: asString(firstLord?.key) || asString(nak.lord) || '',
      },
    },
    firstBalanceYears: typeof nativeDasha.firstBalanceYears === 'number' ? nativeDasha.firstBalanceYears : 0,
    currentLord: currentLordObj
      ? { label: asString(currentLordObj.label) || '', en: asString(currentLordObj.key) || '' }
      : (current ? { label: current.label, en: current.en } : null),
    items,
  };
}

export function buildDashaSequence(
  dashaResult: VedicDashaDeckResult | null,
  dashaSystem: string,
  nativeDasha: VedicRecord | null,
): Array<VedicNormalizedDashaPeriod & { lordYears: number }> {
  const seen = new Set<string>();
  const rows: Array<VedicNormalizedDashaPeriod & { lordYears: number }> = [];
  for (const item of dashaResult?.items || []) {
    if (!item.lord.key || seen.has(item.lord.key) || !(typeof item.lordYears === 'number' && item.lordYears > 0)) continue;
    seen.add(item.lord.key);
    rows.push({ ...item, lordYears: item.lordYears });
  }
  const total = dashaSystem === 'vimshottari' ? 120 : Number(nativeDasha?.totalYears);
  const sum = rows.reduce((acc, item) => acc + item.lordYears, 0);
  return rows.length >= 2 && Number.isFinite(total) && Math.abs(sum - total) < 1e-6 ? rows : [];
}

export function expandDashaChildren(
  item: VedicNormalizedDashaPeriod,
  depth: number,
  sequence: Array<VedicNormalizedDashaPeriod & { lordYears: number }>,
  activeYearDays: number,
): VedicNormalizedDashaPeriod[] {
  const native = item.antardashas ?? item.pratyantardashas;
  if (Array.isArray(native) && native.length) return native;
  if (depth < 1 || depth >= 4 || sequence.length < 2 || !item.startIso || !item.endIso || !(item.years > 0)) return [];
  const startText = String(item.startIso);
  const endText = String(item.endIso);
  const zone = /([+-]\d{2}:\d{2}|Z)$/.exec(startText)?.[1] || 'Z';
  const parse = (s: string) => parseDateTimeMs(/[+-]\d{2}:\d{2}$|Z$/.test(s) ? s : `${s}Z`);
  const start = parse(startText);
  const end = parse(endText);
  const total = sequence.reduce((sum, p) => sum + p.lordYears, 0);
  const first = sequence.findIndex((p) => p.lord.key === item.lord.key);
  if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end) || end <= start || first < 0 || !(total > 0)) {
    return [];
  }
  const offset = zone === 'Z' ? 0 : (zone[0] === '-' ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4, 6)));
  let at = start;
  const out: VedicNormalizedDashaPeriod[] = [];
  for (let i = 0; i < sequence.length; i++) {
    const lord = sequence[(first + i) % sequence.length];
    const next = i === sequence.length - 1 ? end : at + ((item.years * lord.lordYears) / total) * activeYearDays * 86400000;
    const a = dashaMoment(at, offset);
    const b = dashaMoment(next, offset);
    at = next;
    if (!a || !b) continue;
    const startIso = a.iso;
    const endIso = b.iso;
    const parsedStart = parse(startIso);
    const parsedEnd = parse(endIso);
    out.push({
      lord: lord.lord,
      lordYears: lord.lordYears,
      years: (item.years * lord.lordYears) / total,
      startIso,
      endIso,
      startStr: a.label.slice(0, -3),
      endStr: b.label.slice(0, -3),
      startAge: null,
      endAge: null,
      active: parsedStart !== null && parsedEnd !== null && Date.now() >= parsedStart && Date.now() < parsedEnd,
      isBirthBalance: false,
    });
  }
  return out;
}

export function buildD60Data(shashtiamsa: unknown): VedicD60Summary {
  const native = asRecord(shashtiamsa);
  if (!native?.available || !Array.isArray(native.planets)) {
    return { available: false, rows: [], shubhaCount: 0, kruraCount: 0 };
  }
  const labels: Record<string, string> = {
    Sun: '太阳', Moon: '月亮', Mars: '火星', Mercury: '水星',
    Jupiter: '木星', Venus: '金星', Saturn: '土星',
    'North Node': '罗睺', 'South Node': '计都',
  };
  return {
    available: true,
    rows: asRecordArray(native.planets).map((p) => {
      const planet = String(p.planet ?? '');
      return {
        id: planet,
        name: labels[planet] || planet,
        d60Index: p.segment,
        deityName: p.deity,
        isKrura: p.nature === 'malefic',
        d60Sign: p.signLabel || p.sign,
      };
    }),
    shubhaCount: Number(native.beneficCount ?? 0),
    kruraCount: Number(native.maleficCount ?? 0),
  };
}
