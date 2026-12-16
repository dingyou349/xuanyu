import { asRecord, type DirectionChartLike } from './directionTypes';

export const DECENNIAL_ASTRO_CONST = {
  SATURN: 'Saturn',
  JUPITER: 'Jupiter',
  MARS: 'Mars',
  SUN: 'Sun',
  VENUS: 'Venus',
  MERCURY: 'Mercury',
  MOON: 'Moon',
} as const;

const ASTRO_TXT_MSG: Record<string, string> = {
  Saturn: '土', Jupiter: '木', Mars: '火', Sun: '日', Venus: '金', Mercury: '水', Moon: '月',
};

const ASTRO_MSG_CN: Record<string, string> = {
  Saturn: '土星', Jupiter: '木星', Mars: '火星', Sun: '太阳', Venus: '金星', Mercury: '水星', Moon: '月亮',
};

export const DECENNIAL_START_MODE_SECT_LIGHT = 'sect_light';
export const DECENNIAL_ORDER_ZODIACAL = 'zodiacal';
export const DECENNIAL_ORDER_CHALDEAN = 'chaldean';
export const DECENNIAL_DAY_METHOD_VALENS = 'valens';
export const DECENNIAL_DAY_METHOD_HEPHAISTIO = 'hephaistio';
export const DECENNIAL_CALENDAR_TRADITIONAL = 'calendar_360';
export const DECENNIAL_CALENDAR_ACTUAL = 'calendar_365_25';

export const DECENNIAL_TRADITIONAL_PLANETS: string[] = [
  DECENNIAL_ASTRO_CONST.SATURN,
  DECENNIAL_ASTRO_CONST.JUPITER,
  DECENNIAL_ASTRO_CONST.MARS,
  DECENNIAL_ASTRO_CONST.SUN,
  DECENNIAL_ASTRO_CONST.VENUS,
  DECENNIAL_ASTRO_CONST.MERCURY,
  DECENNIAL_ASTRO_CONST.MOON,
];

export const DECENNIAL_PLANET_BASE_MONTHS: Record<string, number> = {
  [DECENNIAL_ASTRO_CONST.SATURN]: 30,
  [DECENNIAL_ASTRO_CONST.JUPITER]: 12,
  [DECENNIAL_ASTRO_CONST.MARS]: 15,
  [DECENNIAL_ASTRO_CONST.SUN]: 19,
  [DECENNIAL_ASTRO_CONST.VENUS]: 8,
  [DECENNIAL_ASTRO_CONST.MERCURY]: 20,
  [DECENNIAL_ASTRO_CONST.MOON]: 25,
};

// Hephaistio's day allocations are given as fixed tables in the source material.
// These do not always sum back to the parent month-lord period, so we keep them verbatim.
export const DECENNIAL_HEPHAISTIO_DAY_TABLE: Record<string, Record<string, number>> = {
  [DECENNIAL_ASTRO_CONST.SATURN]: {
    [DECENNIAL_ASTRO_CONST.SATURN]: 210,
    [DECENNIAL_ASTRO_CONST.JUPITER]: 84,
    [DECENNIAL_ASTRO_CONST.MARS]: 105,
    [DECENNIAL_ASTRO_CONST.SUN]: 133,
    [DECENNIAL_ASTRO_CONST.VENUS]: 56,
    [DECENNIAL_ASTRO_CONST.MERCURY]: 150,
    [DECENNIAL_ASTRO_CONST.MOON]: 175,
  },
  [DECENNIAL_ASTRO_CONST.JUPITER]: {
    [DECENNIAL_ASTRO_CONST.JUPITER]: 34,
    [DECENNIAL_ASTRO_CONST.SATURN]: 85,
    [DECENNIAL_ASTRO_CONST.MARS]: 42,
    [DECENNIAL_ASTRO_CONST.SUN]: 54,
    [DECENNIAL_ASTRO_CONST.VENUS]: 22,
    [DECENNIAL_ASTRO_CONST.MERCURY]: 57,
    [DECENNIAL_ASTRO_CONST.MOON]: 71,
  },
  [DECENNIAL_ASTRO_CONST.MARS]: {
    [DECENNIAL_ASTRO_CONST.MARS]: 52,
    [DECENNIAL_ASTRO_CONST.SUN]: 66,
    [DECENNIAL_ASTRO_CONST.VENUS]: 28,
    [DECENNIAL_ASTRO_CONST.MERCURY]: 70,
    [DECENNIAL_ASTRO_CONST.MOON]: 87,
    [DECENNIAL_ASTRO_CONST.SATURN]: 105,
    [DECENNIAL_ASTRO_CONST.JUPITER]: 42,
  },
  [DECENNIAL_ASTRO_CONST.SUN]: {
    [DECENNIAL_ASTRO_CONST.SUN]: 83,
    [DECENNIAL_ASTRO_CONST.MOON]: 118,
    [DECENNIAL_ASTRO_CONST.SATURN]: 130,
    [DECENNIAL_ASTRO_CONST.JUPITER]: 52,
    [DECENNIAL_ASTRO_CONST.MARS]: 64,
    [DECENNIAL_ASTRO_CONST.VENUS]: 35,
    [DECENNIAL_ASTRO_CONST.MERCURY]: 87,
  },
  [DECENNIAL_ASTRO_CONST.VENUS]: {
    [DECENNIAL_ASTRO_CONST.VENUS]: 15,
    [DECENNIAL_ASTRO_CONST.SUN]: 36,
    [DECENNIAL_ASTRO_CONST.MOON]: 47,
    [DECENNIAL_ASTRO_CONST.SATURN]: 57,
    [DECENNIAL_ASTRO_CONST.JUPITER]: 22,
    [DECENNIAL_ASTRO_CONST.MARS]: 28,
    [DECENNIAL_ASTRO_CONST.MERCURY]: 38,
  },
  [DECENNIAL_ASTRO_CONST.MERCURY]: {
    [DECENNIAL_ASTRO_CONST.MERCURY]: 96,
    [DECENNIAL_ASTRO_CONST.SUN]: 90,
    [DECENNIAL_ASTRO_CONST.MOON]: 117,
    [DECENNIAL_ASTRO_CONST.SATURN]: 141,
    [DECENNIAL_ASTRO_CONST.JUPITER]: 56,
    [DECENNIAL_ASTRO_CONST.MARS]: 70,
    [DECENNIAL_ASTRO_CONST.VENUS]: 36,
  },
  [DECENNIAL_ASTRO_CONST.MOON]: {
    [DECENNIAL_ASTRO_CONST.MOON]: 148,
    [DECENNIAL_ASTRO_CONST.SUN]: 115,
    [DECENNIAL_ASTRO_CONST.SATURN]: 177,
    [DECENNIAL_ASTRO_CONST.JUPITER]: 71,
    [DECENNIAL_ASTRO_CONST.MARS]: 87,
    [DECENNIAL_ASTRO_CONST.VENUS]: 47,
    [DECENNIAL_ASTRO_CONST.MERCURY]: 119,
  },
};

export interface DecennialNode {
  key: string;
  level: number;
  planet: string;
  date: string;
  nominal: string;
  startText: string;
  endText: string;
  active: boolean;
  startOffsetMinutes: number;
  endOffsetMinutes: number;
  sublevel: DecennialNode[];
}

export function resolveDecennialStartPlanet(chartObj: DirectionChartLike, startMode?: string): string {
  if (startMode && startMode !== DECENNIAL_START_MODE_SECT_LIGHT) {
    return startMode;
  }
  const chart = asRecord(asRecord(chartObj).chart);
  return Boolean(chart.isDiurnal) ? DECENNIAL_ASTRO_CONST.SUN : DECENNIAL_ASTRO_CONST.MOON;
}

export function getDecennialPlanetShortName(planet: string): string {
  return ASTRO_TXT_MSG[planet] || planet;
}

export function getDecennialPlanetLongName(planet: string): string {
  return ASTRO_MSG_CN[planet] || ASTRO_TXT_MSG[planet] || planet;
}

export function getDecennialStartLabel(chartObj: DirectionChartLike, startMode?: string): string {
  if (startMode === DECENNIAL_START_MODE_SECT_LIGHT || !startMode) {
    const resolved = resolveDecennialStartPlanet(chartObj, startMode);
    return `得时光体（${getDecennialPlanetShortName(resolved)}）`;
  }
  return getDecennialPlanetLongName(startMode);
}

export function getDecennialOrderLabel(orderType?: string): string {
  if (orderType === DECENNIAL_ORDER_CHALDEAN) return '迦勒底星序';
  return '实际黄道次序';
}

export function getDecennialDayMethodLabel(dayMethod?: string): string {
  if (dayMethod === DECENNIAL_DAY_METHOD_HEPHAISTIO) return 'Hephaistio（原表日数）';
  return 'Valens（精确）';
}

export function getDecennialCalendarLabel(calendarType?: string): string {
  if (calendarType === DECENNIAL_CALENDAR_ACTUAL) {
    return '365.25天/年（儒略年；回归年为 365.2422 天）';
  }
  return '360天/年（按30天/月换算）';
}

export function getDecennialDisplayText(
  item: { date?: string; nominal?: string } | null | undefined,
  calendarType?: string,
): string {
  if (!item) return '';
  if (calendarType === DECENNIAL_CALENDAR_TRADITIONAL) {
    return item.date && item.nominal ? `${item.date}（名义：${item.nominal}）` : item.date || '';
  }
  return item.date || '';
}

export function getDecennialNominalHint(
  item: { nominal?: string } | null | undefined,
  calendarType?: string,
): string {
  if (!item || calendarType !== DECENNIAL_CALENDAR_TRADITIONAL) return '';
  return item.nominal || '';
}
