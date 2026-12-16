// Horosa · Indian Astrology Vimshottari & Dasha Calculations
import {
  NAKSHATRAS,
  NAKSHATRA_SIZE,
  DASHA_SEQUENCE,
  DASHA_BY_KEY,
  DashaSequenceDef,
} from './vedicConstants';
import { civilInputMomentWallMs, formatCivilMomentWallMs } from '../../platform/calendar/civilCalendar';
import { asChartObject, asRecord, extractVedicChartObjects } from './vedicTypes';

/** Prefer the birth context attached to the calculated chart over edited fields. */
export function dashaChartBirth(chart: unknown, date: string, time: string, zone: unknown): { date: string; time: string; zone: unknown } {
  const params = asChartObject(chart).params;
  const raw = typeof params?.birth === 'string' ? params.birth.trim() : '';
  if (!raw) return { date, time, zone };
  const parts = /^([+-]?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})[ T](\d{1,2}:\d{1,2}(?::\d{1,2})?)$/.exec(raw);
  if (!parts) return { date: '', time: '', zone: params?.zone ?? zone };
  const nativeDate = Number(params?.ad) < 0 && !parts[1].startsWith('-') ? `-${parts[1].replace(/^\+/, '')}` : parts[1];
  return { date: nativeDate, time: parts[2], zone: params?.zone ?? zone };
}

/** Parse the birthplace wall clock without relying on the browser's timezone. */
export function dashaBirthClock(date: string, time: string, zone: unknown): { timestamp: number; offset: number } | null {
  const raw = String(zone ?? '').trim();
  const match = /^([+-]?)(\d{1,2})(?::?(\d{2}))?$/.exec(raw);
  let offset: number;
  if (match) {
    const minutes = Number(match[3] || 0);
    if (minutes > 59) return null;
    offset = (Number(match[2]) * 60 + minutes) * (match[1] === '-' ? -1 : 1);
  } else if (/^[+-]?\d+(?:\.\d+)?$/.test(raw)) {
    offset = Math.round(Number(raw) * 60);
  } else return null;
  const wall = civilInputMomentWallMs(`${date} ${time}`);
  if (!Number.isFinite(wall) || !Number.isFinite(offset) || Math.abs(offset) > 14 * 60) return null;
  return { timestamp: wall - offset * 60000, offset };
}

/** ISO for arithmetic and a civil-calendar label for display share one instant. */
export function dashaMoment(timestamp: number, offset: number): { iso: string; label: string } | null {
  const wall = timestamp + offset * 60000;
  const date = new Date(wall);
  if (!Number.isFinite(date.getTime())) return null;
  const abs = Math.abs(offset);
  const zone = `${offset < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  return { iso: date.toISOString().replace('Z', zone), label: formatCivilMomentWallMs(wall) };
}

export interface DashaPeriodItem {
  lord: DashaSequenceDef & { idx: number };
  years: number;
  startDate: Date;
  endDate: Date;
  startStr: string;
  endStr: string;
  startAge: number;
  endAge: number;
  active: boolean;
  isBirthBalance: boolean;
  antardashas?: DashaSubPeriodItem[];
}

export interface DashaSubPeriodItem {
  lord: DashaSequenceDef & { idx: number };
  years: number;
  startDate: Date;
  endDate: Date;
  startStr: string;
  endStr: string;
  startAge: number;
  endAge: number;
  active: boolean;
}

export interface VimshottariDashaResult {
  moonLon: number;
  nakshatra: {
    index: number;
    name: string;
    sanskrit: string;
    lord: DashaSequenceDef;
    progress: number;
    remainingRatio: number;
  };
  firstBalanceYears: number;
  firstElapsedYears: number;
  currentLord: DashaSequenceDef | null;
  items: DashaPeriodItem[];
}

export function normalizeDegree(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return ((num % 360) + 360) % 360;
}

function formatDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDuration(years: number): string {
  if (!Number.isFinite(years) || years <= 0) return '0年';
  const totalMonths = Math.round(years * 12);
  const y = Math.floor(totalMonths / 12);
  const m = totalMonths % 12;
  if (y === 0) return `${m}月`;
  if (m === 0) return `${y}年`;
  return `${y}年${m}月`;
}

export function formatDurationFine(years: number, yearDays: number): string {
  const days = Math.max(0, years) * yearDays;
  if (days >= 1) {
    const hours = Math.round(days * 24);
    const wholeDays = Math.floor(hours / 24);
    return `${wholeDays}天${hours % 24 ? `${hours % 24}时` : ''}`;
  }
  const minutes = Math.max(1, Math.round(days * 24 * 60));
  if (minutes >= 60) return `${Math.floor(minutes / 60)}时${minutes % 60 ? `${minutes % 60}分` : ''}`;
  return `${minutes}分`;
}

export function formatAge(age: number): string {
  if (age < 0) return `出生前${Math.abs(age).toFixed(1)}年`;
  return `${age.toFixed(1)}岁`;
}

export function calculateVimshottariDasha(
  chartObj: unknown,
  birthTime?: string | Date,
  yearLengthDays: number = 365.25
): VimshottariDashaResult | null {
  // 1. Try to read backend calculated dasha if available
  const root = asChartObject(chartObj);
  const dashaBlock = asRecord(asRecord(root.jyotish)?.dasha);
  const backend = asRecord(dashaBlock?.vimshottari);
  const now = new Date();

  // 严禁造假：缺少真实月亮黄经时显式报错，
  // 不得用写死的固定黄经冒充月宿与起运点。
  let moonLon: number | null = null;
  if (backend && backend.moonLongitude !== undefined && backend.moonLongitude !== null && Number.isFinite(Number(backend.moonLongitude))) {
    moonLon = normalizeDegree(backend.moonLongitude);
  } else {
    const objects = extractVedicChartObjects(root);
    const moonObj = objects.find((o) => o.id === 'Moon' || o.id === 'Luna' || o.name === 'Moon');
    if (
      moonObj &&
      moonObj.lon !== undefined &&
      moonObj.lon !== null &&
      Number.isFinite(Number(moonObj.lon))
    ) {
      moonLon = normalizeDegree(moonObj.lon);
    }
  }
  if (moonLon === null) {
    throw new Error(
      '缺少月亮位置，暂无法排算达莎大运。'
    );
  }

  // 严禁造假：缺少（或不可解析的）出生时间时显式报错，
  // 不得回退到写死的出生时刻。
  let birthDate: Date | null = null;
  if (birthTime instanceof Date && !isNaN(birthTime.getTime())) {
    birthDate = birthTime;
  } else if (typeof birthTime === 'string') {
    const parsed = new Date(birthTime.replace(' ', 'T'));
    if (!isNaN(parsed.getTime())) birthDate = parsed;
  }
  if (!birthDate && root.chart?.date) {
    const d = root.chart.date;
    const fromChart = new Date(
      Number(d.year), (Number(d.month) || 1) - 1, Number(d.day ?? d.date) || 1, Number(d.hour) || 0, Number(d.minute) || 0, Number(d.second) || 0
    );
    if (!isNaN(fromChart.getTime())) birthDate = fromChart;
  }
  if (!birthDate) {
    throw new Error(
      '缺少出生时间，暂无法排算达莎大运。'
    );
  }

  const nakIndex = Math.min(26, Math.max(0, Math.floor(moonLon / NAKSHATRA_SIZE)));
  const nak = NAKSHATRAS[nakIndex];
  const nakStart = nakIndex * NAKSHATRA_SIZE;
  const progress = (moonLon - nakStart) / NAKSHATRA_SIZE;
  const remainingRatio = Math.max(0, Math.min(1, 1 - progress));

  const firstLord = DASHA_BY_KEY[nak.lord];
  if (!firstLord) {
    throw new Error(
      `月宿 ${nak.name} 对应运元异常，暂无法排算大运。`
    );
  }
  const firstBalanceYears = backend && Number.isFinite(Number(backend.firstBalanceYears))
    ? Number(backend.firstBalanceYears)
    : firstLord.years * remainingRatio;
  const firstElapsedYears = firstLord.years - firstBalanceYears;

  const msPerYear = yearLengthDays * 86400000;
  let periodStartMs = birthDate.getTime() - firstElapsedYears * msPerYear;

  const items: DashaPeriodItem[] = [];
  let lordIndex = firstLord.idx;
  let activeLord: DashaSequenceDef | null = null;

  for (let i = 0; i < 10; i++) {
    const currentLordIndex = lordIndex % DASHA_SEQUENCE.length;
    const lord = {
      ...DASHA_SEQUENCE[currentLordIndex],
      idx: currentLordIndex,
    };
    const years = lord.years;
    const periodEndMs = periodStartMs + years * msPerYear;
    const startDate = new Date(periodStartMs);
    const endDate = new Date(periodEndMs);

    const startAge = (periodStartMs - birthDate.getTime()) / msPerYear;
    const endAge = (periodEndMs - birthDate.getTime()) / msPerYear;

    const isActive = now.getTime() >= periodStartMs && now.getTime() < periodEndMs;
    if (isActive) {
      activeLord = lord;
    }

    // Generate 9 Antardashas
    const antardashas: DashaSubPeriodItem[] = [];
    let subStartMs = periodStartMs;
    for (let j = 0; j < DASHA_SEQUENCE.length; j++) {
      const subIdx = (currentLordIndex + j) % DASHA_SEQUENCE.length;
      const subLord = { ...DASHA_SEQUENCE[subIdx], idx: subIdx };
      const subYears = years * (subLord.years / 120);
      const subEndMs = subStartMs + subYears * msPerYear;
      const subActive = now.getTime() >= subStartMs && now.getTime() < subEndMs;

      antardashas.push({
        lord: subLord,
        years: subYears,
        startDate: new Date(subStartMs),
        endDate: new Date(subEndMs),
        startStr: formatDateStr(new Date(subStartMs)),
        endStr: formatDateStr(new Date(subEndMs)),
        startAge: (subStartMs - birthDate.getTime()) / msPerYear,
        endAge: (subEndMs - birthDate.getTime()) / msPerYear,
        active: subActive,
      });
      subStartMs = subEndMs;
    }

    items.push({
      lord,
      years,
      startDate,
      endDate,
      startStr: formatDateStr(startDate),
      endStr: formatDateStr(endDate),
      startAge: Math.max(0, startAge),
      endAge: Math.max(0, endAge),
      active: isActive,
      isBirthBalance: i === 0,
      antardashas,
    });

    periodStartMs = periodEndMs;
    lordIndex += 1;
  }

  // 严禁造假：无活跃运期时如实返回 null（currentLord 为空），
  // 不得回退到某个固定运期冒充“当前大运”。

  return {
    moonLon,
    nakshatra: {
      index: nak.index,
      name: nak.name,
      sanskrit: nak.sanskrit,
      lord: firstLord,
      progress,
      remainingRatio,
    },
    firstBalanceYears,
    firstElapsedYears,
    currentLord: activeLord,
    items,
  };
}
