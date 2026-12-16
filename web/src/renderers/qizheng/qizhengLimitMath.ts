import { DIZHI, DONGWEI_PALACE_YEARS, GAN } from './qizhengConstants';

// 难/仇(财)/恩/用 查表
const LIFE_HELPER_TABLE: Record<string, [string, string, string, string]> = {
  日: ['木炁', '土计', '金水', '火罗'],
  月: ['土计', '火罗', '金水', '木炁'],
  金: ['火罗', '木炁', '土计', '水孛'],
  木: ['金', '土计', '水孛', '火罗'],
  水: ['土计', '火罗', '金', '木炁'],
  火: ['水孛', '金', '木炁', '土计'],
  土: ['木炁', '水孛', '火罗', '金'],
};

export function lifeHelperRow(element: string): [string, string, string, string] | null {
  return LIFE_HELPER_TABLE[element] || null;
}

// 虚实四柱 (虚=旬空支, 实=柱支)
const JIAZI: string[] = (() => {
  const out: string[] = [];
  for (let i = 0; i < 60; i++) {
    out.push(GAN[i % 10] + DIZHI[i % 12]);
  }
  return out;
})();

export function weakBranchOf(ganzhi: string): string {
  const i = JIAZI.indexOf(`${ganzhi || ''}`.slice(0, 2));
  if (i < 0) return '';
  let index = 10 - 2 * Math.floor(i / 10);
  if (i % 2 === 1) index++;
  return DIZHI[((index % 12) + 12) % 12];
}

function solidBranchOf(ganzhi: string): string {
  const s = `${ganzhi || ''}`;
  return s.length >= 2 ? s.charAt(1) : '';
}

export function weakSolidPillars(pillars: string[]): { weak: string[]; solid: string[] } {
  const list = (pillars || []).map((p) => `${p || ''}`);
  return {
    weak: list.map(weakBranchOf),
    solid: list.map(solidBranchOf),
  };
}

// 小限: 命宫黄经 + (虚岁-1)*30 所落黄道支 (白羊=戌 镜像)
export const SIGN_BRANCH = ['戌', '酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥'];

export function smallLimitBranch(lifeSignPos: number, age: number): string {
  const deg = (((Number(lifeSignPos) || 0) + (Math.max(1, age) - 1) * 30) % 360 + 360) % 360;
  return SIGN_BRANCH[Math.floor(deg / 30) % 12];
}

// 飞限
const FLY_SEQ_YANG1 = [0, 0, 6, 6, 8, 4];
const FLY_SEQ_YING1 = [0, 0, 6, 6, 4, 8];
const FLY_SEQ_YANG2 = [11, 11, 5, 5, 3, 7, 11, 11, 5, 5, 10, 10, 4, 4, 6, 2, 10, 10, 4, 4, 6, 9, 9, 3, 3, 1, 5, 9, 9, 3, 3, 1, 5, 9, 9, 3, 8, 8, 2, 2, 4, 0, 8, 8, 7, 7, 1, 1, 11, 3, 7, 6, 6, 0, 0, 2, 10, 6, 6, 0, 0, 2, 5, 5, 11, 11, 9, 4, 4, 10, 10, 0, 3, 3, 9, 9, 7, 2, 2, 8, 8, 10, 1, 1, 7, 7, 5];
const FLY_SEQ_YING2 = [11, 11, 5, 5, 7, 3, 11, 11, 5, 5, 10, 10, 4, 4, 2, 6, 10, 10, 4, 4, 2, 9, 9, 3, 3, 5, 1, 9, 9, 3, 3, 5, 1, 9, 9, 3, 8, 8, 2, 2, 0, 4, 8, 8, 7, 7, 1, 1, 3, 11, 7, 6, 6, 0, 0, 10, 2, 6, 6, 0, 0, 10, 5, 5, 11, 11, 1, 4, 4, 10, 10, 8, 3, 3, 9, 9, 11, 2, 2, 8, 8, 6, 1, 1, 7, 7, 9];
const FLY_SEQ_HALF_SHIFT = [66, 71, 75, 88];

export function flyLimitBranches(lifeSignPos: number, realAge: number, childAgeLimit = 5): { branches: string[]; halfYear: boolean } {
  const pos = (((Number(lifeSignPos) || 0)) % 360 + 360) % 360;
  const signIdx = Math.floor(pos / 30);
  const yang = (signIdx % 2) === 0;
  const branchAt = (offsetSigns: number) => SIGN_BRANCH[Math.floor((((pos + 30 * offsetSigns) % 360) + 360) % 360 / 30) % 12];
  let age = Math.max(0, Math.floor(realAge));
  if (age < childAgeLimit) {
    const seq = yang ? FLY_SEQ_YANG1 : FLY_SEQ_YING1;
    return { branches: [branchAt(seq[age % seq.length])], halfYear: false };
  }
  age -= childAgeLimit;
  const seq = yang ? FLY_SEQ_YANG2 : FLY_SEQ_YING2;
  if (age + 2 >= seq.length) {
    return { branches: [], halfYear: false };
  }
  let last: number;
  let cur: number;
  if (age >= FLY_SEQ_HALF_SHIFT[0] && age < FLY_SEQ_HALF_SHIFT[1]) {
    last = seq[age];
    cur = seq[age + 1];
  } else if (age >= FLY_SEQ_HALF_SHIFT[2] && age < FLY_SEQ_HALF_SHIFT[3]) {
    last = seq[age + 1];
    cur = seq[age + 2];
  } else if (age >= FLY_SEQ_HALF_SHIFT[1]) {
    last = cur = seq[age + 1];
  } else {
    last = cur = seq[age];
  }
  if (last !== cur) {
    return { branches: [branchAt(last), branchAt(cur)], halfYear: true };
  }
  return { branches: [branchAt(cur)], halfYear: false };
}

function childBaseOf(childBase?: number): number {
  return Number(childBase) === 10 ? 10 : 9;
}

export function childAgeLimitYears(lifeLonDeg: number, childBase?: number): number {
  const inSign = (((Number(lifeLonDeg) || 0) % 30) + 30) % 30;
  return Math.max(1, Math.round(childBaseOf(childBase) + inSign / 3));
}

export function childYearsSpan(lifeLonDeg: number, childBase?: number): number {
  const inSign = (((Number(lifeLonDeg) || 0) % 30) + 30) % 30;
  return childBaseOf(childBase) + inSign / 3;
}

const CHILD_SEQ = [0, 1, 7, 6, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
export function childLimitBranch(lifeSignPos: number, realAge: number): string {
  const cur = Math.max(0, Math.min(CHILD_SEQ.length - 1, Math.floor(Number(realAge) || 1) - 1));
  const deg = ((((Number(lifeSignPos) || 0) + 30 * CHILD_SEQ[cur]) % 360) + 360) % 360;
  return SIGN_BRANCH[Math.floor(deg / 30) % 12];
}

export function monthLimitBranch(lifeSignPos: number, realAge: number, birthMonthNum: number, nowMonthNum: number): string {
  const bm = Number(birthMonthNum);
  const nm = Number(nowMonthNum);
  if (!Number.isFinite(bm) || !Number.isFinite(nm)) return '';
  let index = nm - bm;
  if (index < 0) {
    index += 12;
    index += Math.max(0, Math.floor(Number(realAge) || 1) - 2);
  } else {
    index += Math.max(0, Math.floor(Number(realAge) || 1) - 1);
  }
  const deg = ((((Number(lifeSignPos) || 0) + index * 30) % 360) + 360) % 360;
  return SIGN_BRANCH[Math.floor(deg / 30) % 12];
}

export function lunarMonthNumFromBranch(zhi: string): number {
  const idx = DIZHI.indexOf(`${zhi || ''}`.slice(-1));
  return idx < 0 ? NaN : ((idx - 2 + 12) % 12) + 1;
}

// 限度/至
export const LIMIT_SEQ = [11.0, 10.0, 11.0, 15.0, 8.0, 7.0, 11.0, 4.5, 4.5, 4.5, 5.0, 5.0];

export function limitDegreeSpan(lifeSignPos: number, fractionalAge: number, childLimitYears = LIMIT_SEQ[0]): { from: number; to: number } {
  const norm = (d: number) => ((d % 360) + 360) % 360;
  const solve = (val: number) => {
    let degreeOffset = 0;
    for (let i = 0; i < LIMIT_SEQ.length; i++) {
      const year = i === 0 ? childLimitYears : LIMIT_SEQ[i];
      if (val < year) {
        return degreeOffset + 30.0 * val / year;
      }
      degreeOffset += 30.0;
      val -= year;
    }
    return degreeOffset;
  };
  const startVal = Math.max(0, fractionalAge - 1);
  const s = solve(startVal);
  const e = solve(startVal + 1);
  const base = Math.floor(norm(lifeSignPos) / 30.0) * 30.0 + 30.0;
  return {
    from: norm(base - s),
    to: norm(base - e),
  };
}

// 十二长生环
const NAYIN_WUXING: Record<string, string> = (() => {
  const pairs = ['金', '火', '木', '土', '金', '火', '水', '土', '金', '木', '水', '土', '火', '木', '水', '金', '火', '木', '土', '金', '火', '水', '土', '金', '木', '水', '土', '火', '木', '水'];
  const out: Record<string, string> = {};
  for (let i = 0; i < 60; i++) {
    out[GAN[i % 10] + DIZHI[i % 12]] = pairs[Math.floor(i / 2)];
  }
  return out;
})();

const LONG_LIFE_SIGNS = ['长生', '养', '胎', '绝', '墓', '死', '病', '衰', '帝旺', '临官', '冠带', '沐浴'];
const LONG_LIFE_POS: Record<string, number> = { 金: 4, 木: 10, 水: 1, 土: 1, 火: 7 };
const TWELVE_SIGNS_REV = ['酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥', '戌'];

export function longLifeMapForYear(yearGZ: string): Record<string, string> | null {
  const elem = NAYIN_WUXING[`${yearGZ || ''}`.slice(0, 2)];
  const n = LONG_LIFE_POS[elem];
  if (n === undefined) return null;
  const map: Record<string, string> = {};
  for (let j = 0; j < 12; j++) {
    map[TWELVE_SIGNS_REV[(n + j) % 12]] = LONG_LIFE_SIGNS[j];
  }
  return map;
}

export interface DongweiDiaoduPoint {
  age: number;
  deg: number;
}

export interface DongweiRow {
  index: number;
  palace: string;
  years: number;
  fromAge: number;
  toAge: number;
  perYearDeg: number;
  entryDeg: number;
  diaodu: DongweiDiaoduPoint[];
}

export interface GuolaoDefaultRunLawRow {
  index: number;
  palace: string;
  years: number;
  fromAge: number;
  toAge: number;
  fromYear: number;
  toYear: number;
}

export interface GuolaoLimitsInfo {
  age: number;
  transitYearText: string;
  fly: string;
  childZhi: string;
  small: string;
  monthZhi: string;
  spanFrom: string;
  spanTo: string;
  items: { label: string; value: string; missing?: boolean }[];
}

export interface GuolaoRunLawRow {
  index: number;
  palace: string;
  years: number;
  fromAge: number;
  toAge: number;
  fromYear?: number;
  toYear?: number;
  perYearDeg?: number;
  entryDeg?: number;
  diaodu?: DongweiDiaoduPoint[];
}

export interface GuolaoRunLaw {
  type: '' | 'dongwei' | 'tong' | 'month' | 'minor';
  rows?: GuolaoRunLawRow[];
  curIdx?: number;
  startAge?: number;
  curDiaodu?: DongweiDiaoduPoint | null;
  age?: number | null;
  baseName?: string;
  palaces?: string[];
  exitAge?: number;
  bMonth?: number;
  palaceName?: string;
  palaceZi?: string;
}

// 洞微大限、小限、月限、童限
export function computeDongwei(sunLonInSign: number, birthMonthSeq = 0): { startAge: number; rows: DongweiRow[]; totalSpan: number } {
  const inSign = Number.isFinite(Number(sunLonInSign)) ? ((Number(sunLonInSign) % 30) + 30) % 30 : 0;
  const monthSeq = Number.isFinite(Number(birthMonthSeq)) ? Number(birthMonthSeq) : 0;
  const startAge = 10 + inSign / 3 + monthSeq / 12;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  let acc = startAge;
  let entryDeg = inSign;
  const rows: DongweiRow[] = [];
  DONGWEI_PALACE_YEARS.forEach(([palace, years], i) => {
    const perYearDeg = 30 / years;
    const diaodu: DongweiDiaoduPoint[] = [];
    for (let y = 0; y < Math.ceil(years); y++) {
      diaodu.push({ age: r2(acc + y), deg: r2(((entryDeg + perYearDeg * y) % 30 + 30) % 30) });
    }
    rows.push({
      index: i + 1,
      palace,
      years,
      fromAge: r2(acc),
      toAge: r2(acc + years),
      perYearDeg: Math.round(perYearDeg * 1000) / 1000,
      entryDeg: r2(entryDeg),
      diaodu,
    });
    entryDeg = ((entryDeg + perYearDeg * years) % 30 + 30) % 30;
    acc += years;
  });
  return { startAge: r2(startAge), rows, totalSpan: r2(acc - startAge) };
}

const PALACE_NAMES_REVERSE = ['命宫', '财帛', '兄弟', '田宅', '男女', '奴仆', '妻妾', '疾厄', '迁移', '官禄', '福德', '相貌'];

function ziIndex(zi: string) {
  const s = String(zi || '');
  for (let i = 0; i < s.length; i++) {
    const k = DIZHI.indexOf(s[i]);
    if (k >= 0) return k;
  }
  return -1;
}

export function computeXiaoxian(mingZhi: string, age: number) {
  const mi = ziIndex(mingZhi);
  const a = Math.max(1, Number(age) || 1);
  if (mi < 0) return null;
  const k = (a - 1) % 12;
  return { age: a, palaceZi: DIZHI[((mi - k) % 12 + 12) % 12], palaceName: PALACE_NAMES_REVERSE[k] };
}

export function computeYuexian(mingZhi: string, age: number, lunarMonth: number) {
  const x = computeXiaoxian(mingZhi, age);
  if (!x) return null;
  const mi = ziIndex(mingZhi);
  const xi = ziIndex(x.palaceZi);
  const m = Math.max(1, Number(lunarMonth) || 1);
  const yi = ((xi - (m - 1)) % 12 + 12) % 12;
  const k = ((mi - yi) % 12 + 12) % 12;
  return { lunarMonth: m, palaceZi: DIZHI[yi], palaceName: PALACE_NAMES_REVERSE[k] };
}

const TONGXIAN_PALACES = ['命宫', '财帛', '疾厄', '妻妾', '福德'];

export function computeTongxian(sunLon: number, baseVariant?: string) {
  const lon = Number(sunLon);
  const backDeg = Number.isFinite(lon) ? (((lon % 15) + 15) % 15) : 0;
  const v: 'tong10' | 'gu9' | 'xu11' = (baseVariant === 'gu9' || baseVariant === 'xu11') ? baseVariant : 'tong10';
  const base = v === 'gu9' ? 9 : (v === 'xu11' ? 11 : 10);
  let exitAge = backDeg / 3 + base;
  if (v === 'xu11') exitAge = Math.min(20, Math.max(11, exitAge));
  return {
    palaces: TONGXIAN_PALACES.slice(),
    exitAge: Math.round(exitAge * 10) / 10,
    backDays: Math.round(backDeg * 10) / 10,
    baseVariant: v,
  };
}
