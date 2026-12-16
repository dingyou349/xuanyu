import { TWELVE_SIGNS } from './qizhengConstants';
import { LIMIT_SEQ, childYearsSpan } from './qizhengMoiraTables';
import { normDeg as norm } from './qizhengWheelCaptions';
import { asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';

export const STEM_BRANCHES = [
  '甲子', '乙丑', '丙寅', '丁卯', '戊辰', '己巳', '庚午', '辛未', '壬申', '癸酉',
  '甲戌', '乙亥', '丙子', '丁丑', '戊寅', '己卯', '庚辰', '辛巳', '壬午', '癸未',
  '甲申', '乙酉', '丙戌', '丁亥', '戊子', '己丑', '庚寅', '辛卯', '壬辰', '癸巳',
  '甲午', '乙未', '丙申', '丁酉', '戊戌', '己亥', '庚子', '辛丑', '壬寅', '癸卯',
  '甲辰', '乙巳', '丙午', '丁未', '戊申', '己酉', '庚戌', '辛亥', '壬子', '癸丑',
  '甲寅', '乙卯', '丙辰', '丁巳', '戊午', '己未', '庚申', '辛酉', '壬戌', '癸亥',
];

export interface DashaCell {
  age: number;
  year: number | null;
  thetaStart: number;
  thetaEnd: number;
}

export interface DashaPeriodRing {
  index: number;
  sector: number;
  startAge: number;
  endAge: number;
  years: number;
  startYear: number | null;
  endYear: number | null;
  palaceName: string;
  branchName: string;
  lord: string;
  cells: DashaCell[];
}

export interface DashaRingModel {
  periods: DashaPeriodRing[];
  cells: DashaCell[];
  currentAge: number | null;
  currentIndex: number;
  currentCell: DashaCell | null;
  ageCells: number;
}

interface NormalizedDashaPeriod {
  period: QizhengRecord;
  order: number;
  palaceIndex: number;
  branchName: string;
  startAge: number;
  endAge: number;
  years: number;
  startYear: number | null;
  endYear: number | null;
}

export function limitAnchor(life: number): number {
  return norm(Math.floor(norm(Number(life || 0)) / 30) * 30 + 30);
}

export function limitSegments(life: number, childBase = 9): number[] {
  return [childYearsSpan(life, childBase)].concat(LIMIT_SEQ.slice(1));
}

export function limitAgeOffset(life: number, age: number, birthFrac = 0, childBase = 9): number {
  const segments = limitSegments(life, childBase);
  let rest = Number(age || 1) - 1 - (Number(birthFrac) || 0);
  let offset = 0;
  for (let i = 0; i < segments.length; i++) {
    const span = Math.max(0.1, segments[i]);
    if (rest < span) return offset + (30 * rest) / span;
    offset += 30;
    rest -= span;
  }
  return offset;
}

export function limitDegreeForAge(life: number, age: number, birthFrac = 0, childBase = 9): number {
  return norm(limitAnchor(life) - limitAgeOffset(life, age, birthFrac, childBase));
}

function limitAgeAtOffset(life: number, offset: number, birthFrac = 0, childBase = 9): number {
  const segments = limitSegments(life, childBase);
  let rest = Math.max(0, Number(offset || 0));
  let years = 0;
  for (let i = 0; i < segments.length; i++) {
    const span = Math.max(0.1, segments[i]);
    if (rest <= 30) {
      years += (rest / 30) * span;
      break;
    }
    years += span;
    rest -= 30;
  }
  return 1 + years + (Number(birthFrac) || 0);
}

export function limitOffsetFromLife(life: number, degree: number): number {
  return norm(limitAnchor(life) - Number(degree || 0));
}

export function limitYearForDegree(birthYear: number, life: number, degree: number, birthFrac = 0, childBase = 9): number {
  return birthYear + Math.floor(limitAgeAtOffset(life, limitOffsetFromLife(life, degree), birthFrac, childBase) - 1);
}

export function shortPalaceName(name: unknown): string {
  const value = `${name ?? ''}`.trim();
  return value.length > 2 && value.endsWith('宫') ? value.slice(0, -1) : value;
}

export function stemBranchForYear(year: number): string {
  const idx = ((Number(year) - 1984) % 60 + 60) % 60;
  return STEM_BRANCHES[idx] || '';
}

export function birthYearFrom(
  root: QizhengRootResult | QizhengRecord | null | undefined,
  chart: QizhengChartData | QizhengRecord | null | undefined,
  fields: QizhengParams | QizhengRecord | null | undefined,
): number | null {
  const r = asRecord(root);
  const c = asRecord(chart);
  const f = asRecord(fields);
  const raw = asRecord(r?.params)?.date || r?.dateStr || f?.date || '';
  const match = `${raw}`.match(/-?\d{3,4}/);
  if (match) return parseInt(match[0], 10);
  const bazi = asRecord(asRecord(r?.nongli)?.bazi) ?? asRecord(asRecord(c?.nongli)?.bazi);
  const baziYear = asRecord(bazi?.year)?.year;
  if (baziYear !== undefined && baziYear !== null && Number.isFinite(Number(baziYear))) return Number(baziYear);
  return null;
}

export function buildDashaRing(dashaRaw: unknown, houses: unknown, birthYear: number | null): DashaRingModel | null {
  const dasha = asRecord(dashaRaw);
  const rawPeriods = Array.isArray(dasha?.periods) ? dasha.periods : [];
  if (!rawPeriods.length) return null;

  const mappedPeriods: NormalizedDashaPeriod[] = rawPeriods.map((rawPeriod, order): NormalizedDashaPeriod => {
    const period = asRecord(rawPeriod) ?? {};
    const palaceIndex = asFiniteNumber(period.palace_index) ?? order;
    const branchName = `${period.branch_name ?? ''}`.trim();
    const startAge = Number(period.start_age);
    const endAge = Number(period.end_age);
    const yearsRaw = Number(period.years);
    const years =
      Number.isFinite(yearsRaw) && yearsRaw > 0
        ? Math.round(yearsRaw)
        : Number.isFinite(startAge) && Number.isFinite(endAge)
          ? Math.round(endAge - startAge + 1)
          : 0;
    return {
      period,
      order,
      palaceIndex,
      branchName,
      startAge,
      endAge,
      years,
      startYear: asFiniteNumber(period.start_year),
      endYear: asFiniteNumber(period.end_year),
    };
  });
  const normalized = mappedPeriods
    .filter((item) => item.years > 0 && Number.isFinite(item.startAge))
    .sort((a, b) => a.palaceIndex - b.palaceIndex || a.order - b.order);

  if (!normalized.length) return null;

  const ageBaseOffset = normalized[0].startAge === 0 ? 1 : 0;
  const houseMap: Record<string, string> = {};
  if (Array.isArray(houses)) {
    houses.forEach((rawHouse) => {
      const house = asRecord(rawHouse);
      const branch = `${house?.branchName ?? ''}`.trim();
      const name = shortPalaceName(house?.name);
      if (branch && name) houseMap[branch] = name;
    });
  }

  const periods: DashaPeriodRing[] = normalized.map((item, idx) => {
    const branchName = item.branchName;
    const sectorByBranch = TWELVE_SIGNS.indexOf(branchName);
    const sector = sectorByBranch >= 0 ? sectorByBranch : (11 + idx) % 12;
    const cells: DashaCell[] = Array.from({ length: item.years }, (_, cellIdx) => {
      const fracStart = cellIdx / item.years;
      const fracEnd = (cellIdx + 1) / item.years;
      const age = item.startAge + cellIdx + ageBaseOffset;
      const year =
        item.startYear !== null
          ? item.startYear + cellIdx
          : birthYear !== null
            ? birthYear + age - 1
            : null;
      return { age, year, thetaStart: -30 * sector - 30 * fracStart, thetaEnd: -30 * sector - 30 * fracEnd };
    });
    return {
      index: item.palaceIndex,
      sector,
      startAge: item.startAge,
      endAge: item.endAge,
      years: item.years,
      startYear: item.startYear,
      endYear: item.endYear,
      palaceName: houseMap[branchName] || shortPalaceName(item.period.palace_name),
      branchName,
      lord: `${item.period.lord ?? ''}`.trim(),
      cells,
    };
  });

  const cells = periods.flatMap((period) => period.cells);
  const currentIndexRaw = asFiniteNumber(dasha?.currentIndex);
  const currentIndex =
    currentIndexRaw !== null && currentIndexRaw >= 0
      ? Math.min(periods.length - 1, Math.round(currentIndexRaw))
      : -1;
  const currentAgeRaw = asFiniteNumber(dasha?.currentAge);
  const currentAge = currentAgeRaw !== null ? currentAgeRaw + ageBaseOffset : null;
  const currentCell = currentAge !== null ? cells.find((cell) => cell.age === currentAge) || null : null;

  return { periods, cells, currentAge, currentIndex, currentCell, ageCells: cells.length };
}
