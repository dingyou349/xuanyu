/**
 * Windows decennials four-level algorithm with source IDs and labels mapped below.
 * Its fixed-offset adapter uses the v3.12 civil calendar for parsing and labels;
 * the former pre-v3.12 hash 7900f8ca describes the older date handling only.
 */
import { decennialMoment as moment, type FixedOffsetDecennialMoment } from './decennialMomentCompat';
import { asRecord, type DirectionChartLike, type UnknownRecord } from './directionTypes';
import {
  DECENNIAL_CALENDAR_ACTUAL,
  DECENNIAL_CALENDAR_TRADITIONAL,
  DECENNIAL_DAY_METHOD_HEPHAISTIO,
  DECENNIAL_DAY_METHOD_VALENS,
  DECENNIAL_HEPHAISTIO_DAY_TABLE,
  DECENNIAL_ORDER_CHALDEAN,
  DECENNIAL_ORDER_ZODIACAL,
  DECENNIAL_PLANET_BASE_MONTHS,
  DECENNIAL_TRADITIONAL_PLANETS,
  resolveDecennialStartPlanet,
  type DecennialNode,
} from './decennialsOriginalTables';

export {
  DECENNIAL_START_MODE_SECT_LIGHT,
  DECENNIAL_ORDER_ZODIACAL,
  DECENNIAL_ORDER_CHALDEAN,
  DECENNIAL_DAY_METHOD_VALENS,
  DECENNIAL_DAY_METHOD_HEPHAISTIO,
  DECENNIAL_CALENDAR_TRADITIONAL,
  DECENNIAL_CALENDAR_ACTUAL,
  DECENNIAL_TRADITIONAL_PLANETS,
  DECENNIAL_PLANET_BASE_MONTHS,
  DECENNIAL_HEPHAISTIO_DAY_TABLE,
  resolveDecennialStartPlanet,
  getDecennialPlanetShortName,
  getDecennialPlanetLongName,
  getDecennialStartLabel,
  getDecennialOrderLabel,
  getDecennialDayMethodLabel,
  getDecennialCalendarLabel,
  getDecennialDisplayText,
  getDecennialNominalHint,
  type DecennialNode,
} from './decennialsOriginalTables';

export interface DecennialTimelineSettings {
  startMode?: string;
  orderType?: string;
  dayMethod?: string;
  calendarType?: string;
}

export interface DecennialTimelineResult {
  list: DecennialNode[];
  baseOrder: string[];
  resolvedStartPlanet: string;
  orderType: string;
  dayMethod: string;
  calendarType: string;
  birthMoment: FixedOffsetDecennialMoment;
}

const TOTAL_BASE_MONTHS = 129;
const TOTAL_L1_DAYS = TOTAL_BASE_MONTHS * 30;
const FIVE_MINUTES = 5;
const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_MONTH = 30 * MINUTES_PER_DAY;
const MINUTES_PER_YEAR = 12 * MINUTES_PER_MONTH;
const ACTUAL_YEAR_SCALE_NUMERATOR = 1461;
const ACTUAL_YEAR_SCALE_DENOMINATOR = 1440;

function parseBirthMoment(chartObj: DirectionChartLike): FixedOffsetDecennialMoment {
  return moment.fromChart(chartObj);
}

function getChartObject(chartObj: DirectionChartLike, objId: string): UnknownRecord | null {
  const chart = asRecord(asRecord(chartObj).chart);
  const objects = Array.isArray(chart.objects) ? chart.objects : [];
  for (let i = 0; i < objects.length; i++) {
    const item = asRecord(objects[i]);
    if (item.id === objId) return item;
  }
  return null;
}

function safeLon(val: unknown): number | null {
  const num = Number(val);
  if (Number.isNaN(num)) return null;
  let normalized = num % 360;
  if (normalized < 0) normalized += 360;
  return normalized;
}

function rotateList(list: readonly string[], startValue?: string): string[] {
  const ary = Array.isArray(list) ? list.slice() : [];
  if (!startValue || ary.length === 0) return ary;
  const idx = ary.indexOf(startValue);
  if (idx <= 0) return ary;
  return ary.slice(idx).concat(ary.slice(0, idx));
}

function buildZodiacalOrder(chartObj: DirectionChartLike): string[] {
  const ranked = DECENNIAL_TRADITIONAL_PLANETS.map((planet, idx) => {
    const obj = getChartObject(chartObj, planet);
    return { planet, idx, lon: obj ? safeLon(obj.lon) : null };
  }).filter((item): item is { planet: string; idx: number; lon: number } => item.lon !== null);
  if (ranked.length !== DECENNIAL_TRADITIONAL_PLANETS.length) {
    return DECENNIAL_TRADITIONAL_PLANETS.slice();
  }
  ranked.sort((a, b) => (a.lon !== b.lon ? a.lon - b.lon : a.idx - b.idx));
  return ranked.map((item) => item.planet);
}

export function getDecennialOrder(
  chartObj: DirectionChartLike,
  startPlanet: string,
  orderType?: string,
): string[] {
  const baseOrder =
    orderType === DECENNIAL_ORDER_CHALDEAN
      ? DECENNIAL_TRADITIONAL_PLANETS.slice()
      : buildZodiacalOrder(chartObj);
  return rotateList(baseOrder, startPlanet);
}

interface SegmentValue {
  planet: string;
  value: number;
}

function getRoundedDistribution(
  totalValue: number,
  order: readonly string[],
  roundUnit: number,
  preserveLast = true,
): SegmentValue[] {
  const segments: SegmentValue[] = [];
  let consumed = 0;
  for (let i = 0; i < order.length; i++) {
    const planet = order[i];
    const exact = (totalValue * DECENNIAL_PLANET_BASE_MONTHS[planet]) / TOTAL_BASE_MONTHS;
    let value = exact;
    if (i === order.length - 1 && preserveLast) {
      value = totalValue - consumed;
    } else if (roundUnit > 0) {
      value = Math.round(exact / roundUnit) * roundUnit;
    }
    if (value < 0) value = 0;
    consumed += value;
    segments.push({ planet, value });
  }
  return segments;
}

function minutesFromLevelThree(
  totalDays: number,
  dayMethod: string,
  monthLord: string,
  order: readonly string[],
): SegmentValue[] {
  if (dayMethod === DECENNIAL_DAY_METHOD_HEPHAISTIO) {
    const table = DECENNIAL_HEPHAISTIO_DAY_TABLE[monthLord];
    if (table) {
      return order.map((planet) => ({ planet, value: (table[planet] || 0) * 24 * 60 }));
    }
    return getRoundedDistribution(totalDays, order, 1).map((item) => ({
      planet: item.planet,
      value: item.value * 24 * 60,
    }));
  }
  const totalMinutes = totalDays * 24 * 60;
  return getRoundedDistribution(totalMinutes, order, FIVE_MINUTES);
}

function minutesFromLevelFour(totalMinutes: number, order: readonly string[]): SegmentValue[] {
  return getRoundedDistribution(totalMinutes, order, 1);
}

function scaleNominalMinutes(totalMinutes: number, calendarType: string): number {
  const normalized = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (calendarType !== DECENNIAL_CALENDAR_ACTUAL) return normalized;
  return Math.round((normalized * ACTUAL_YEAR_SCALE_NUMERATOR) / ACTUAL_YEAR_SCALE_DENOMINATOR);
}

function scaleNominalSegments(
  segments: readonly SegmentValue[],
  calendarType: string,
  roundUnit = 1,
): SegmentValue[] {
  const list = Array.isArray(segments) ? segments : [];
  if (calendarType !== DECENNIAL_CALENDAR_ACTUAL) {
    return list.map((item) => ({
      planet: item.planet,
      value: Math.max(0, Math.round(Number(item.value) || 0)),
    }));
  }
  const unit = roundUnit > 0 ? roundUnit : 1;
  const totalNominal = list.reduce((sum, item) => sum + Math.max(0, Number(item.value) || 0), 0);
  const totalScaled = Math.round(scaleNominalMinutes(totalNominal, calendarType) / unit) * unit;
  const scaled: SegmentValue[] = [];
  let consumed = 0;
  let cumulativeExact = 0;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const nominalValue = Math.max(0, Number(item.value) || 0);
    cumulativeExact += (nominalValue * ACTUAL_YEAR_SCALE_NUMERATOR) / ACTUAL_YEAR_SCALE_DENOMINATOR;
    let value =
      i === list.length - 1
        ? totalScaled - consumed
        : Math.round(cumulativeExact / unit) * unit - consumed;
    if (value < 0) value = 0;
    consumed += value;
    scaled.push({ planet: item.planet, value });
  }
  return scaled;
}

function formatRange(startMoment: FixedOffsetDecennialMoment, endMoment: FixedOffsetDecennialMoment, withTime: boolean): string {
  const fmt = withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD';
  return `${startMoment.format(fmt)} - ${endMoment.format(fmt)}`;
}

function formatNominalOffset(totalMinutes: number, level: number): string {
  let minutes = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const years = Math.floor(minutes / MINUTES_PER_YEAR);
  minutes -= years * MINUTES_PER_YEAR;
  const months = Math.floor(minutes / MINUTES_PER_MONTH);
  minutes -= months * MINUTES_PER_MONTH;
  const days = Math.floor(minutes / MINUTES_PER_DAY);
  minutes -= days * MINUTES_PER_DAY;
  const hours = Math.floor(minutes / 60);
  minutes -= hours * 60;

  if (level >= 4) {
    const dayParts: string[] = [];
    if (years > 0) dayParts.push(`${years}年`);
    if (months > 0) dayParts.push(`${months}个月`);
    if (days > 0) dayParts.push(`${days}天`);
    const prefix = dayParts.length > 0 ? dayParts.join('') : '0天';
    return `${prefix} ${`${hours}`.padStart(2, '0')}:${`${minutes}`.padStart(2, '0')}`;
  }
  if (level === 3) {
    const parts: string[] = [];
    if (years > 0) parts.push(`${years}年`);
    if (months > 0) parts.push(`${months}个月`);
    if (days > 0 || parts.length === 0) parts.push(`${days}天`);
    return parts.join('');
  }
  const parts: string[] = [];
  if (years > 0) parts.push(`${years}年`);
  if (months > 0 || parts.length === 0) parts.push(`${months}个月`);
  return parts.join('');
}

function formatNominalRange(startOffsetMinutes: number, endOffsetMinutes: number, level: number): string {
  return `${formatNominalOffset(startOffsetMinutes, level)} - ${formatNominalOffset(endOffsetMinutes, level)}`;
}

function buildNode(
  level: number,
  key: string,
  planet: string,
  startMoment: FixedOffsetDecennialMoment,
  endMoment: FixedOffsetDecennialMoment,
  nowMoment: FixedOffsetDecennialMoment | null,
  sublevel: DecennialNode[],
  startOffsetMinutes: number,
  endOffsetMinutes: number,
): DecennialNode {
  const withTime = level >= 4;
  const active =
    Boolean(nowMoment) &&
    nowMoment!.valueOf() >= startMoment.valueOf() &&
    nowMoment!.valueOf() < endMoment.valueOf();
  return {
    key,
    level,
    planet,
    date: formatRange(startMoment, endMoment, withTime),
    nominal: formatNominalRange(startOffsetMinutes, endOffsetMinutes, level),
    startText: startMoment.format(withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'),
    endText: endMoment.format(withTime ? 'YYYY-MM-DD HH:mm' : 'YYYY-MM-DD'),
    active,
    startOffsetMinutes,
    endOffsetMinutes,
    sublevel: Array.isArray(sublevel) ? sublevel : [],
  };
}

function buildLevelFour(
  levelThreeNode: { key: string; planet: string; startMoment: FixedOffsetDecennialMoment; nominalMinutes: number; startOffsetMinutes: number },
  baseOrder: readonly string[],
  nowMoment: FixedOffsetDecennialMoment,
  calendarType: string,
): DecennialNode[] {
  const order = rotateList(baseOrder, levelThreeNode.planet);
  const nominalSegments = minutesFromLevelFour(levelThreeNode.nominalMinutes, order);
  const actualSegments = scaleNominalSegments(nominalSegments, calendarType, 1);
  const list: DecennialNode[] = [];
  let cursor = levelThreeNode.startMoment.clone();
  let cursorOffset = levelThreeNode.startOffsetMinutes;
  for (let i = 0; i < nominalSegments.length; i++) {
    const nominalItem = nominalSegments[i];
    const actualItem = actualSegments[i];
    const next = cursor.clone().add(actualItem.value, 'minutes');
    const nextOffset = cursorOffset + nominalItem.value;
    list.push(buildNode(4, `${levelThreeNode.key}_l4_${i}`, actualItem.planet, cursor, next, nowMoment, [], cursorOffset, nextOffset));
    cursor = next;
    cursorOffset = nextOffset;
  }
  return list;
}

function buildLevelThree(
  levelTwoNode: { key: string; planet: string; nominalDays: number; startMoment: FixedOffsetDecennialMoment; startOffsetMinutes: number },
  baseOrder: readonly string[],
  dayMethod: string,
  nowMoment: FixedOffsetDecennialMoment,
  calendarType: string,
): DecennialNode[] {
  const order = rotateList(baseOrder, levelTwoNode.planet);
  const nominalSegments = minutesFromLevelThree(levelTwoNode.nominalDays, dayMethod, levelTwoNode.planet, order);
  const actualSegments = scaleNominalSegments(nominalSegments, calendarType, 1);
  const list: DecennialNode[] = [];
  let cursor = levelTwoNode.startMoment.clone();
  let cursorOffset = levelTwoNode.startOffsetMinutes;
  for (let i = 0; i < nominalSegments.length; i++) {
    const nominalItem = nominalSegments[i];
    const actualItem = actualSegments[i];
    const next = cursor.clone().add(actualItem.value, 'minutes');
    const meta = {
      key: `${levelTwoNode.key}_l3_${i}`,
      planet: actualItem.planet,
      startMoment: cursor,
      endMoment: next,
      nominalMinutes: nominalItem.value,
      startOffsetMinutes: cursorOffset,
      endOffsetMinutes: cursorOffset + nominalItem.value,
    };
    const sublevel = buildLevelFour(meta, baseOrder, nowMoment, calendarType);
    list.push(buildNode(3, meta.key, meta.planet, meta.startMoment, meta.endMoment, nowMoment, sublevel, meta.startOffsetMinutes, meta.endOffsetMinutes));
    cursor = next;
    cursorOffset = meta.endOffsetMinutes;
  }
  return list;
}

function buildLevelTwo(
  levelOneNode: { key: string; planet: string; startMoment: FixedOffsetDecennialMoment; startOffsetMinutes: number },
  baseOrder: readonly string[],
  dayMethod: string,
  nowMoment: FixedOffsetDecennialMoment,
  calendarType: string,
): DecennialNode[] {
  const order = rotateList(baseOrder, levelOneNode.planet);
  const nominalSegments = order.map((planet) => ({
    planet,
    value: DECENNIAL_PLANET_BASE_MONTHS[planet] * MINUTES_PER_MONTH,
  }));
  const actualSegments = scaleNominalSegments(nominalSegments, calendarType, 1);
  const list: DecennialNode[] = [];
  let cursor = levelOneNode.startMoment.clone();
  let cursorOffset = levelOneNode.startOffsetMinutes;
  for (let i = 0; i < order.length; i++) {
    const planet = nominalSegments[i].planet;
    const nominalMinutes = nominalSegments[i].value;
    const actualMinutes = actualSegments[i].value;
    const next = cursor.clone().add(actualMinutes, 'minutes');
    const meta = {
      key: `${levelOneNode.key}_l2_${i}`,
      planet,
      nominalDays: nominalMinutes / MINUTES_PER_DAY,
      startMoment: cursor,
      endMoment: next,
      startOffsetMinutes: cursorOffset,
      endOffsetMinutes: cursorOffset + nominalMinutes,
    };
    const sublevel = buildLevelThree(meta, baseOrder, dayMethod, nowMoment, calendarType);
    list.push(buildNode(2, meta.key, meta.planet, meta.startMoment, meta.endMoment, nowMoment, sublevel, meta.startOffsetMinutes, meta.endOffsetMinutes));
    cursor = next;
    cursorOffset = meta.endOffsetMinutes;
  }
  return list;
}

function resolveL1Count(
  birthMoment: FixedOffsetDecennialMoment,
  nowMoment: FixedOffsetDecennialMoment,
  calendarType: string,
): number {
  if (!birthMoment || !birthMoment.isValid()) return 7;
  const ageMinutes = Math.max(0, nowMoment.diff(birthMoment, 'minutes', true));
  const l1Minutes = scaleNominalMinutes(TOTAL_L1_DAYS * MINUTES_PER_DAY, calendarType);
  return Math.max(7, Math.ceil(ageMinutes / l1Minutes) + 2);
}

export function buildDecennialTimeline(
  chartObj: DirectionChartLike,
  settings: DecennialTimelineSettings = {},
): DecennialTimelineResult {
  const calendarType = settings.calendarType || DECENNIAL_CALENDAR_TRADITIONAL;
  const birthMoment = parseBirthMoment(chartObj);
  if (!birthMoment.isValid()) {
    return {
      list: [],
      baseOrder: [],
      resolvedStartPlanet: resolveDecennialStartPlanet(chartObj, settings.startMode),
      orderType: settings.orderType || DECENNIAL_ORDER_ZODIACAL,
      dayMethod: settings.dayMethod || DECENNIAL_DAY_METHOD_VALENS,
      calendarType,
      birthMoment,
    };
  }
  const nowMoment = moment().utcOffset(birthMoment.utcOffset());
  const resolvedStartPlanet = resolveDecennialStartPlanet(chartObj, settings.startMode);
  const orderType = settings.orderType || DECENNIAL_ORDER_ZODIACAL;
  const dayMethod = settings.dayMethod || DECENNIAL_DAY_METHOD_VALENS;
  const baseOrder = getDecennialOrder(chartObj, resolvedStartPlanet, orderType);
  const count = resolveL1Count(birthMoment, nowMoment, calendarType);
  const list: DecennialNode[] = [];
  const l1NominalMinutes = TOTAL_L1_DAYS * MINUTES_PER_DAY;
  const l1ActualMinutes = scaleNominalMinutes(l1NominalMinutes, calendarType);
  let cursor = birthMoment.clone();

  for (let i = 0; i < count; i++) {
    const planet = baseOrder[i % baseOrder.length];
    const startMoment = cursor.clone();
    const endMoment = startMoment.clone().add(l1ActualMinutes, 'minutes');
    const startOffsetMinutes = l1NominalMinutes * i;
    const endOffsetMinutes = startOffsetMinutes + l1NominalMinutes;
    const meta = { key: `l1_${i}`, planet, startMoment, endMoment, startOffsetMinutes, endOffsetMinutes };
    const sublevel = buildLevelTwo(meta, baseOrder, dayMethod, nowMoment, calendarType);
    list.push(buildNode(1, meta.key, meta.planet, meta.startMoment, meta.endMoment, nowMoment, sublevel, meta.startOffsetMinutes, meta.endOffsetMinutes));
    cursor = endMoment;
  }

  return { list, baseOrder, resolvedStartPlanet, orderType, dayMethod, calendarType, birthMoment };
}
