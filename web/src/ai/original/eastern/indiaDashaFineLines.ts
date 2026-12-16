// 印占第 3–5 级大运钻取（子运 Pratyantar / 微运 Sūkṣma / 息运 Prāṇa）AI 快照行。
// 与参考端 Horosa-Web-55c75c5b indiaChart/dashaLines.js + indiaMain/dasha.js 逐字节同源。
import { civilJdnOfYmd, gregJdnOfYmd, civilYmdOfLocalDate } from '../../../platform/calendar/civilCalendar';
import { parseDateTimeMs } from '../../../platform/calendar/dateTimeParse';
import { formatSignedDate } from './dateStrSafe';

interface DashaLord {
  key?: string;
  label?: string;
  en?: string;
  years?: number;
  idx?: number;
}

interface DashaItem {
  lord?: DashaLord;
  years?: number;
  start?: string | number;
  end?: string | number;
  startIso?: string;
  endIso?: string;
  active?: boolean;
  antardashas?: DashaItem[];
  pratyantardashas?: DashaItem[];
}

const DASHA_SEQUENCE: ReadonlyArray<Required<DashaLord>> = [
  { key: 'Ketu', label: '计都', en: 'Ketu', years: 7, idx: 0 },
  { key: 'Venus', label: '金星', en: 'Venus', years: 20, idx: 1 },
  { key: 'Sun', label: '太阳', en: 'Sun', years: 6, idx: 2 },
  { key: 'Moon', label: '月亮', en: 'Moon', years: 10, idx: 3 },
  { key: 'Mars', label: '火星', en: 'Mars', years: 7, idx: 4 },
  { key: 'Rahu', label: '罗睺', en: 'Rahu', years: 18, idx: 5 },
  { key: 'Jupiter', label: '木星', en: 'Jupiter', years: 16, idx: 6 },
  { key: 'Saturn', label: '土星', en: 'Saturn', years: 19, idx: 7 },
  { key: 'Mercury', label: '水星', en: 'Mercury', years: 17, idx: 8 },
];

const DASHA_BY_KEY = Object.fromEntries(DASHA_SEQUENCE.map((item) => [item.key, item]));

const DASHA_LEVEL_LABELS = [
  { cn: '大运', en: 'Mahā' },
  { cn: '小运', en: 'Antar' },
  { cn: '子运', en: 'Pratyantar' },
  { cn: '微运', en: 'Sūkṣma' },
  { cn: '息运', en: 'Prāṇa' },
] as const;

export function civilInstantMsOfStr(value: unknown): number {
  const s = `${value ?? ''}`;
  const ms = parseDateTimeMs(s);
  const match = /^(-?\d{1,5})[-/](\d{1,2})[-/](\d{1,2})/.exec(s.trim());
  if (!match || !Number.isFinite(ms)) return ms;
  const [year, month, day] = match.slice(1).map(Number);
  return ms + (civilJdnOfYmd(year, month, day) - gregJdnOfYmd(year, month, day)) * 86400000;
}

function toInstantMs(iso?: string, dateVal?: string | number): number {
  if (typeof dateVal === 'number' && Number.isFinite(dateVal)) return dateVal;
  if (iso) {
    const t = parseDateTimeMs(iso);
    if (Number.isFinite(t)) return t;
  }
  if (typeof dateVal === 'string' && dateVal.trim()) {
    const raw = dateVal.trim();
    const withTime = /^\-?\d{1,5}[-/]\d{1,2}[-/]\d{1,2}$/.test(raw) ? `${raw}T00:00:00` : raw;
    const t = civilInstantMsOfStr(withTime);
    if (Number.isFinite(t)) return t;
  }
  return NaN;
}

function formatJyotishDateTime(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  const d = new Date(ms);
  const q = civilYmdOfLocalDate(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatSignedDate(q.year, q.month, q.day)} ${hh}:${mm}`;
}

function formatDurationFine(years: number, yearDays: number): string {
  const totalMs = Math.max(0, Number(years) || 0) * yearDays * 86400000;
  const days = totalMs / 86400000;
  if (days >= 1) {
    const d = Math.floor(days);
    const hrs = Math.round((days - d) * 24);
    return hrs ? `${d}天${hrs}时` : `${d}天`;
  }
  const hours = totalMs / 3600000;
  if (hours >= 1) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return m ? `${h}时${m}分` : `${h}时`;
  }
  return `${Math.max(1, Math.round(totalMs / 60000))}分`;
}

function normalizeLord(lord?: DashaLord): Required<DashaLord> {
  if (!lord) return { key: '', label: '—', en: '', years: 0, idx: -1 };
  const local = (lord.key && DASHA_BY_KEY[lord.key]) || DASHA_SEQUENCE.find((x) => x.en === lord.key || x.key === lord.key);
  return {
    key: lord.key || local?.key || '',
    label: lord.label || local?.label || lord.key || '—',
    en: lord.en || lord.key || local?.en || '',
    years: lord.years ?? local?.years ?? 0,
    idx: lord.idx ?? local?.idx ?? -1,
  };
}

function deriveSequence(list: DashaItem[]): { sequence: Required<DashaLord>[]; totalYears: number } | null {
  const seen = new Set<string>();
  const sequence: Required<DashaLord>[] = [];
  for (const it of list) {
    const lord = it?.lord;
    const key = lord?.key;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const years = lord.years != null ? Number(lord.years) : Number(it.years);
    sequence.push({
      key,
      label: lord.label || key,
      en: lord.en || key,
      years: Number.isFinite(years) ? years : 0,
      idx: sequence.length,
    });
  }
  const totalYears = sequence.reduce((sum, l) => sum + (l.years || 0), 0);
  return sequence.length >= 2 && totalYears > 0 ? { sequence, totalYears } : null;
}

interface ResolvedPeriod {
  lord: Required<DashaLord>;
  years: number;
  start: number;
  end: number;
  startIso?: string;
  endIso?: string;
  active?: boolean;
  antardashas?: DashaItem[];
  pratyantardashas?: DashaItem[];
}

function buildSubPeriods(
  item: ResolvedPeriod | DashaItem,
  system: string,
  seqCtx: { sequence: Required<DashaLord>[]; totalYears: number } | null,
  yearDays: number,
): ResolvedPeriod[] {
  const backendSubs = Array.isArray(item.antardashas)
    ? item.antardashas
    : Array.isArray(item.pratyantardashas)
      ? item.pratyantardashas
      : null;
  if (backendSubs) {
    return backendSubs.map((sub) => ({
      ...sub,
      lord: normalizeLord(sub.lord),
      years: Number(sub.years) || 0,
      start: toInstantMs(sub.startIso, sub.start),
      end: toInstantMs(sub.endIso, sub.end),
    }));
  }
  const startMs = typeof item.start === 'number' ? item.start : toInstantMs(item.startIso, item.start);
  const endMs = typeof item.end === 'number' ? item.end : toInstantMs(item.endIso, item.end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || !item.lord) return [];

  const seq = system === 'vimshottari' ? DASHA_SEQUENCE : seqCtx?.sequence;
  const total = system === 'vimshottari' ? 120 : seqCtx?.totalYears || 0;
  if (!seq?.length || !total) return [];

  const li = seq.findIndex((l) => l.key === item.lord?.key);
  if (li < 0) return [];
  const out: ResolvedPeriod[] = [];
  let cur = startMs;
  const parentYears = Number(item.years) || 0;
  for (let i = 0; i < seq.length; i++) {
    const idx = (li + i) % seq.length;
    const lord = { ...seq[idx], idx };
    const years = (parentYears * (lord.years || 0)) / total;
    const nextEnd = i === seq.length - 1 ? endMs : cur + years * yearDays * 86400000;
    if (!Number.isFinite(nextEnd)) break;
    out.push({ lord, years, start: cur, end: nextEnd });
    cur = nextEnd;
  }
  return out;
}

export function buildDashaFineLines(
  mahadashas: DashaItem[] | undefined,
  system: string,
  yearDays = 365.25,
  nowMs = Date.now(),
): string[] {
  const list = Array.isArray(mahadashas) ? mahadashas : [];
  const seqCtx = deriveSequence(list);
  const maha = list.find((m) => m && m.active);
  if (!maha) return [];

  const containsNow = (x: ResolvedPeriod) => Number.isFinite(x.start) && Number.isFinite(x.end) && nowMs >= x.start && nowMs < x.end;
  const pickNow = (items: ResolvedPeriod[]) => items.find((x) => x.active || containsNow(x)) || null;

  const antars = buildSubPeriods(maha, system, seqCtx, yearDays);
  const antar = pickNow(antars);
  if (!antar) return [];

  const prats = buildSubPeriods(antar, system, seqCtx, yearDays);
  if (!prats.length) return [];
  const prat = pickNow(prats);

  const name = (l: DashaLord) => l.label || l.key || '—';
  const L = DASHA_LEVEL_LABELS;
  const row = (x: ResolvedPeriod) =>
    `| ${pickNow([x]) ? '▶' : ''} | ${name(x.lord)} | ${formatJyotishDateTime(x.start)} | ${formatJyotishDateTime(x.end)} | ${formatDurationFine(x.years, yearDays)} |`;

  const out: string[] = [
    `${L[2].cn}序列(${L[2].en};当前小运 ${name(antar.lord)} 之内,▶ = 当下;与印占页大运钻取同一细分):`,
    '| 标记 | 主星 | 起 | 讫 | 时长 |',
    '| --- | --- | --- | --- | --- |',
    ...prats.map(row),
  ];

  if (!prat) return out;
  const suks = buildSubPeriods(prat, system, seqCtx, yearDays);
  if (suks.length) {
    out.push(
      `${L[3].cn}序列(${L[3].en};当前子运 ${name(prat.lord)} 之内):`,
      '| 标记 | 主星 | 起 | 讫 | 时长 |',
      '| --- | --- | --- | --- | --- |',
      ...suks.map(row),
    );
    const suk = pickNow(suks);
    const prana = suk ? pickNow(buildSubPeriods(suk, system, seqCtx, yearDays)) : null;
    if (prana) {
      out.push(
        `当下${L[4].cn}(${L[4].en}):${name(prana.lord)}(${formatJyotishDateTime(prana.start)} → ${formatJyotishDateTime(prana.end)},${formatDurationFine(prana.years, yearDays)})`,
      );
    }
  }
  return out;
}
