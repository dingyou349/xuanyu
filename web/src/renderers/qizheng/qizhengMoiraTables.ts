// ============================================================================
// 七政四余 / 果老星宗 核心计算与派生算法 (移植对齐 PC GuoLao 数据与算法)
// ============================================================================

import {
  GAN,
  DIZHI,
  SU28,
  SU28_DEGREE_LORD,
  PALACE_LORD,
  HUAYAO_A,
  DONGWEI_PALACE_YEARS,
  HOUSE_BRANCH,
  TWELVE_SIGNS,
  SIGN_NAMES,
  HALF_STELLAR,
} from './qizhengConstants';
import { COMPASS_STELLAR } from './electionCore';
import { pickDeepValue } from './qizhengWheelCaptions';
import { moiraDisplayPosition } from './qizhengAspects';
import { guolaoYearBasis } from './guolaoYearBasis';
import { dateTimeParts } from '../../ai/mountSourceValidation';
import { civilWallMs } from '../../platform/calendar/civilCalendar';
import { buildLocalNongliLite } from '../../platform/zeri/baziLunarLocal.js';

// 难/仇(财)/恩/用 查表
export const LIFE_HELPER_LABELS = ['难', '仇', '恩', '用'];
export const LIFE_HELPER_ALT_LABELS = ['难', '财', '恩', '用'];
export const LIFE_HELPER_TABLE: Record<string, [string, string, string, string]> = {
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

export function solidBranchOf(ganzhi: string): string {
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
export const FLY_SEQ_YANG1 = [0, 0, 6, 6, 8, 4];
export const FLY_SEQ_YING1 = [0, 0, 6, 6, 4, 8];
export const FLY_SEQ_YANG2 = [11, 11, 5, 5, 3, 7, 11, 11, 5, 5, 10, 10, 4, 4, 6, 2, 10, 10, 4, 4, 6, 9, 9, 3, 3, 1, 5, 9, 9, 3, 3, 1, 5, 9, 9, 3, 8, 8, 2, 2, 4, 0, 8, 8, 7, 7, 1, 1, 11, 3, 7, 6, 6, 0, 0, 2, 10, 6, 6, 0, 0, 2, 5, 5, 11, 11, 9, 4, 4, 10, 10, 0, 3, 3, 9, 9, 7, 2, 2, 8, 8, 10, 1, 1, 7, 7, 5];
export const FLY_SEQ_YING2 = [11, 11, 5, 5, 7, 3, 11, 11, 5, 5, 10, 10, 4, 4, 2, 6, 10, 10, 4, 4, 2, 9, 9, 3, 3, 5, 1, 9, 9, 3, 3, 5, 1, 9, 9, 3, 8, 8, 2, 2, 0, 4, 8, 8, 7, 7, 1, 1, 3, 11, 7, 6, 6, 0, 0, 10, 2, 6, 6, 0, 0, 10, 5, 5, 11, 11, 1, 4, 4, 10, 10, 8, 3, 3, 9, 9, 11, 2, 2, 8, 8, 6, 1, 1, 7, 7, 9];
export const FLY_SEQ_HALF_SHIFT = [66, 71, 75, 88];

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

export const CHILD_SEQ = [0, 1, 7, 6, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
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
export const NAYIN_WUXING: Record<string, string> = (() => {
  const pairs = ['金', '火', '木', '土', '金', '火', '水', '土', '金', '木', '水', '土', '火', '木', '水', '金', '火', '木', '土', '金', '火', '水', '土', '金', '木', '水', '土', '火', '木', '水'];
  const out: Record<string, string> = {};
  for (let i = 0; i < 60; i++) {
    out[GAN[i % 10] + DIZHI[i % 12]] = pairs[Math.floor(i / 2)];
  }
  return out;
})();

export const LONG_LIFE_SIGNS = ['长生', '养', '胎', '绝', '墓', '死', '病', '衰', '帝旺', '临官', '冠带', '沐浴'];
export const LONG_LIFE_POS: Record<string, number> = { 金: 4, 木: 10, 水: 1, 土: 1, 火: 7 };
export const TWELVE_SIGNS_REV = ['酉', '申', '未', '午', '巳', '辰', '卯', '寅', '丑', '子', '亥', '戌'];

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

export const BRANCH_ELEMENT: Record<string, string> = {
  子: '土', 丑: '土', 寅: '木', 卯: '火', 辰: '金', 巳: '水',
  午: '日', 未: '月', 申: '水', 酉: '金', 戌: '火', 亥: '木',
};

export const SU_ELEMENT: Record<string, string> = {
  角: '木', 亢: '金', 氐: '土', 房: '日', 心: '月', 尾: '火', 箕: '水',
  斗: '木', 牛: '金', 女: '土', 虚: '日', 危: '月', 室: '火', 壁: '水',
  奎: '木', 娄: '金', 胃: '土', 昴: '日', 毕: '月', 觜: '火', 参: '水',
  井: '木', 鬼: '金', 柳: '土', 星: '日', 张: '月', 翼: '火', 轸: '水',
};

export function branchElementOf(branch: string): string {
  return BRANCH_ELEMENT[branch] || '';
}

// 洞微大限、小限、月限、童限
export function computeDongwei(sunLonInSign: number, birthMonthSeq = 0) {
  const inSign = Number.isFinite(Number(sunLonInSign)) ? ((Number(sunLonInSign) % 30) + 30) % 30 : 0;
  const monthSeq = Number.isFinite(Number(birthMonthSeq)) ? Number(birthMonthSeq) : 0;
  const startAge = 10 + inSign / 3 + monthSeq / 12;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  let acc = startAge;
  let entryDeg = inSign;
  const rows: any[] = [];
  DONGWEI_PALACE_YEARS.forEach(([palace, years], i) => {
    const perYearDeg = 30 / years;
    const diaodu: { age: number; deg: number }[] = [];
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
  const v = (baseVariant === 'gu9' || baseVariant === 'xu11') ? baseVariant : 'tong10';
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

// 8系星值神煞
const ZHINAN_BY_MONTH = '金金日日月月火罗水孛木炁';
const DIWEI_BY_LIFE = '水土木木土火火土金金土水';
const BY_GAN: Record<string, Record<string, string>> = {
  职元: { 甲: '孛木金土月水炁计罗火孛火', 乙: '月水炁计罗火孛木孛木金土', 丙: '木金木金土月水炁计罗火孛', 丁: '水炁计罗火孛木金土金土月', 戊: '土月水炁计罗火孛木金土月', 己: '孛木金土月水月水炁计罗火', 庚: '月水炁水炁计罗火孛木金土', 辛: '土月水炁计炁计罗火孛木金', 壬: '罗火孛木金土月水炁计罗计', 癸: '金土月水炁计罗火罗火孛木' },
  局主: { 甲: '水炁计罗火孛木金土月水月', 乙: '火孛木金土月水炁水炁计罗', 丙: '炁计炁计罗火孛木金土月水', 丁: '孛木金土月水炁计罗计罗火', 戊: '罗火孛木金土月水炁计罗火', 己: '水炁计罗火孛火孛木金土月', 庚: '火孛木孛木金土月水炁计罗', 辛: '罗火孛木金木金土月水炁计', 壬: '土月水炁计罗火孛木金土金', 癸: '计罗火孛木金土月土月水炁' },
  天经: { 甲: '火火火火土土金金水水木木', 乙: '土土土土金金水水木木火火', 丙: '金金金金水水木木火火土土', 丁: '水水水水木木火火土土金金', 戊: '木木木木火火土土金金水水', 己: '火火火火土土金金水水木木', 庚: '土土土土金金水水木木火火', 辛: '金金金金水水木木火火土土', 壬: '水水水水木木火火土土金金', 癸: '木木木木火火土土金金水水' },
  天元: { 甲: '木金木金土月水炁计罗火孛', 乙: '土月土月水炁计罗火孛木金', 丙: '水炁水炁计罗火孛木金土月', 丁: '计罗计罗火孛木金土月水炁', 戊: '火孛火孛木金土月水炁计罗', 己: '木金木金土月水炁计罗火孛', 庚: '土月土月水炁计罗火孛木金', 辛: '水炁水炁计罗火孛木金土月', 壬: '计罗计罗火孛木金土月水炁', 癸: '火孛火孛木金土月水炁计罗' },
  地元: { 甲: '木木水水金金土土火火木木', 乙: '水水金金土土火火木火木木', 丙: '土火火火火木木水水金金土', 丁: '火木木水水金金土土火土火', 戊: '土土土火火木木水水金金土', 己: '木木水水金金土金土土火火', 庚: '水水金金金金土土火火木木', 辛: '火木木水水金水金金土土火', 壬: '水水金金土土火火木木水水', 癸: '金金土土火火木木水木水水' },
  人元: { 甲: '水木木火火土土金金水水水', 乙: '木火火土土金金水水木木木', 丙: '火土土金金水水木木火火火', 丁: '土金金水水木木火火土土土', 戊: '金水水木木火火土土金金金', 己: '水木木火火土土金金水水水', 庚: '木火火土土金金水水木木木', 辛: '火土土金金水水木木火火火', 壬: '土金金水水木木火火土土土', 癸: '金水水木木火火土土金金金' },
};

const idxZhi = (zhi?: string) => DIZHI.indexOf(`${zhi || ''}`.slice(-1));
const charAt = (rowStr: string, i: number) => (i >= 0 && i < 12 ? `${rowStr}`.charAt(i) : '');

export function lifeSignBranch(lifeLon: number) {
  const deg = (((Number(lifeLon) || 0) % 360) + 360) % 360;
  return SIGN_BRANCH[Math.floor(deg / 30) % 12];
}

export function yearGan(year: number) {
  return GAN[((((Number(year) || 0) - 4) % 10) + 10) % 10];
}

export function resolveStarShensha(opt: { birthYear?: number; lifeLon?: number; monthZhi?: string } = {}) {
  const li = idxZhi(lifeSignBranch(opt.lifeLon || 0));
  const mi = idxZhi(opt.monthZhi);
  const gan = yearGan(opt.birthYear || 2000);
  const byGan = (name: string) => charAt(BY_GAN[name]?.[gan] || '', li);
  return [
    { key: 'zhinan', name: '值难', star: charAt(ZHINAN_BY_MONTH, mi) },
    { key: 'zhiyuan', name: '职元', star: byGan('职元') },
    { key: 'juzhu', name: '局主', star: byGan('局主') },
    { key: 'tianjing', name: '天经', star: byGan('天经') },
    { key: 'diwei', name: '地纬', star: charAt(DIWEI_BY_LIFE, li) },
    { key: 'tianyuan', name: '天元', star: byGan('天元') },
    { key: 'diyuan', name: '地元', star: byGan('地元') },
    { key: 'renyuan', name: '人元', star: byGan('人元') },
  ];
}

export const STAR_SHENSHA_NAMES = ['值难', '职元', '局主', '天经', '地纬', '天元', '地元', '人元'];

// 神煞与星曜释义字典
export const GUOLAO_STAR_NOTES: Record<string, string> = {
  红鸾: "临限, 主婚喜",
  天喜: "临限, 主婚喜",
  禄勋: "主福禄, 入垣庙则位崇",
  文昌: "主聪明、智慧、文学, 入庙则贵",
  天厨: "主食禄",
  唐符: "主职权",
  国印: "主显爵、权印",
  阳刃: "主分离、横祸, 昼生忌阳刃",
  阴刃: "主分离、横祸, 夜生忌阴刃",
  飞刃: "主分离、凶刃, 夜生忌",
  天耗: "主失财, 忌入财帛宫",
  地耗: "主失财, 忌入财帛宫",
  月符: "主官非、口舌, 忌临身命限",
  月廉: "主不吉, 忌临身命",
  注受: "主化凶为吉, 身命逢之定富贵",
  月杀: "主误杀, 忌临命限",
  地丧: "主丧服、破财, 入夫妻宫, 主难为妻",
  天雄: "主破财、官事、疾病",
  地雌: "主丧服、破财, 忌入官禄宫",
  白虎: "主破财、官事、疾病",
  飞廉: "主横事、恶死, 忌临命限度",
  太岁: "主不测之灾, 忌临命限",
  剑锋: "身命值之, 更加年限值之, 主恶死",
  伏尸: "主脓血、落胎",
  太阳: "主男泰女否",
  太阴: "主女泰男否",
  天空: "主不利财、刑子, 忌临命限",
  勾神: "主官灾、徙流, 答杖",
  贯索: "主官灾、徙流, 答杖",
  五鬼: "主诉讼, 忌临命限",
  死符: "主争讼、灾病, 忌临命限",
  小耗: "主不利财, 散财",
  月德: "主逢凶化吉",
  大耗: "主不利财, 散财",
  阑干: "主伤残、自隘, 忌临命限",
  天厄: "主争讼、灾病、不测之灾",
  卷舌: "主官非、横事、有子不育",
  绞杀: "主官非、横事、丧事, 忌临限",
  天狗: "主血光、刑旭, 忌临流年命限",
  病符: "主争讼、灾病, 忌临命限",
  蓦越: "主争讼、灾病, 忌临命限",
  的杀: "主官非、破财, 忌临命宫",
  咸池: "主桃花、浪漫、风流",
  桃花: "主桃花、浪漫、风流",
  血刃: "男主血光灾, 女主疾厄患",
  浮沉: "主水厄, 临命限, 忌行船",
  解神: "主解凶化吉, 临命限, 能解一切凶神化吉",
  孤辰: "主刑害、损六亲, 男克妻孤独, 忌临身命、夫妻、男女宫",
  寡宿: "主刑害、损六亲, 女克夫寡居, 忌临身命、夫妻、男女宫",
  三刑: "主官灾、悲伤、不测, 忌临身命限、夫妻宫",
  六害: "主官灾、悲伤、不测, 忌临身命限、夫妻宫",
  劫杀: "主招贼、失脱, 忌外出",
  亡神: "主招贼、失脱, 忌外出",
  华盖: "主孤独、才艺, 逢空亡, 为方外之人",
  天哭: "主孝服、家宅不宁",
  天德: "主一生吉利",
  紫微: "主逢凶化吉, 吉上加吉",
  驿马: "主变动迁异, 板鞍同到命限, 少年腾达",
  黄幡: "主缠绵有病、损六畜、破财",
  豹尾: "主缠绵有病、损六畜、破财",
  地解: "主解凶化吉, 临命限, 能解一切凶神化吉",
  披头: "主丧事, 幼失双亲, 家事不宁",
  大杀: "主横事、恶死, 忌临命限度",
  玉贵: "主清贵荣显, 文翰之贵",
  天贵: "昼生主聪明智慧、逢凶化吉",
};

export const GUOLAO_SHENSHA_DOC: Record<string, { jx: string; desc: string }> = {
  禄勋: { jx: '吉', desc: '主爵禄俸禄、进财得位，居命主食禄丰足。' },
  文昌: { jx: '吉', desc: '主文章科甲、聪明智巧，利读书功名。' },
  天厨: { jx: '吉', desc: '主食禄丰盈、衣食不缺。' },
  天德: { jx: '吉', desc: '主逢凶化吉、阴德庇佑，百事吉利。' },
  天喜: { jx: '吉', desc: '主喜庆婚姻、添丁进口之事。' },
  红鸾: { jx: '吉', desc: '主婚姻喜事、男婚女嫁。' },
  天贵: { jx: '吉', desc: '天乙贵人，主贵人扶助、逢难有救。' },
  玉贵: { jx: '吉', desc: '玉堂贵人，主清贵荣显、文翰之贵。' },
  国印: { jx: '吉', desc: '主掌印权柄、官印之喜。' },
  解神: { jx: '吉', desc: '主解厄消灾、逢凶能解。' },
  地解: { jx: '吉', desc: '主解厄于下、消弭灾咎。' },
  紫微: { jx: '吉', desc: '帝座尊星，主尊贵制煞、逢凶呈祥。' },
  卦气: { jx: '吉', desc: '主生机时令得位、谋望顺遂。' },
  唐符: { jx: '中', desc: '岁前神煞，主官事文符之应，吉凶视所会。' },
  岁驾: { jx: '中', desc: '太岁所临，主一岁祸福之枢，宜静不宜犯。' },
  斗杓: { jx: '中', desc: '北斗杓柄所指，主岁时方位、动用所向。' },
  华盖: { jx: '中', desc: '主孤高艺术、聪明出世，临身多带孤寡。' },
  驿马: { jx: '中', desc: '主迁动出行、奔波变迁，吉则升迁、凶则奔劳。' },
  蓦越: { jx: '中', desc: '主越次超迁或意外变动。' },
  注受: { jx: '中', desc: '主承注禄命、受纳之应。' },
  游奕: { jx: '中', desc: '主游移巡行、往来不定。' },
  岁殿: { jx: '中', desc: '岁神所殿，主一岁所主之位。' },
  擎天: { jx: '中', desc: '主擎柱承力、担当之应。' },
  阑干: { jx: '中', desc: '主阻隔栏阻、进退迟滞。' },
  浮沉: { jx: '中', desc: '主升沉不定、起伏无常。' },
  天雄: { jx: '中', desc: '与地雌相对，主阳刚之气。' },
  地雌: { jx: '中', desc: '与天雄相对，主阴柔晦滞。' },
  劫杀: { jx: '凶', desc: '主劫夺破耗、意外伤灾。' },
  灾煞: { jx: '凶', desc: '主疾病灾厄、横逆之事。' },
  的杀: { jx: '凶', desc: '箭的所指，主伤灾刑克。' },
  大杀: { jx: '凶', desc: '主重大伤灾、凶险之应。' },
  月杀: { jx: '凶', desc: '主月内血光小灾。' },
  咸池: { jx: '凶', desc: '桃花煞，主色欲酒色、淫佚之事。' },
  伏尸: { jx: '凶', desc: '主旧疾沉疴、伏藏之灾。' },
  三刑: { jx: '凶', desc: '主刑伤刑罚、争讼牵连。' },
  勾神: { jx: '凶', desc: '勾绞之煞，主勾连牵绊、是非纠缠。' },
  黄幡: { jx: '凶', desc: '丧吊之煞，主孤寡招摇、丧吊之事。' },
  豹尾: { jx: '凶', desc: '与黄幡相对，丧煞随尾，主招凶带孝。' },
  孤辰: { jx: '凶', desc: '主孤独、刑克六亲。' },
  寡宿: { jx: '凶', desc: '主孤寡、刑克配偶。' },
  剑锋: { jx: '凶', desc: '主金刃血光之伤。' },
  飞廉: { jx: '凶', desc: '主口舌是非、飞灾横祸。' },
  病符: { jx: '凶', desc: '主疾病灾恙、旧病复发。' },
  六害: { jx: '凶', desc: '主六亲相害、暗中损耗。' },
  孤虚: { jx: '凶', desc: '主空亡孤虚、徒劳无功。' },
  年符: { jx: '凶', desc: '主一年官符是非。' },
  死符: { jx: '凶', desc: '主死丧疾厄、暗昧之灾。' },
  卷舌: { jx: '凶', desc: '主口舌官非、谗言争竞。' },
  绞杀: { jx: '凶', desc: '主缢绞血光之厄。' },
  亡神: { jx: '凶', desc: '主耗失败亡、精神恍惚。' },
  空亡: { jx: '凶', desc: '主虚耗落空、有名无实。' },
  天空: { jx: '凶', desc: '主虚空耗散、谋事落空。' },
  天厄: { jx: '凶', desc: '主厄难险阻、困顿之应。' },
  月廉: { jx: '凶', desc: '主月内廉察小煞、暗损。' },
  月符: { jx: '凶', desc: '主月内官符是非。' },
  天哭: { jx: '凶', desc: '主悲泣哭丧、忧戚之事。' },
  天狗: { jx: '凶', desc: '主伤灾血光、产育之忌。' },
  地耗: { jx: '凶', desc: '主田土耗损、家财消散。' },
  披头: { jx: '凶', desc: '主披麻孝服、丧事之应。' },
  飞刃: { jx: '凶', desc: '主飞来金刃之伤。' },
  阳刃: { jx: '凶', desc: '羊刃，主刚暴血刃、性烈招灾。' },
  血刃: { jx: '凶', desc: '主血光刀伤、产厄。' },
  贯索: { jx: '凶', desc: '主牢狱缧绁、官非系缚。' },
  五鬼: { jx: '凶', desc: '主鬼祟暗害、虚惊怪异。' },
  大耗: { jx: '凶', desc: '主大破财、耗散资财。' },
  小耗: { jx: '凶', desc: '主小破财、零星耗损。' },
};

const JX_TAG: Record<string, string> = { 吉: '【吉】', 凶: '【凶】', 中: '【中】' };

export function guolaoShenShaTip(name: string): string {
  const key = `${name || ''}`.trim();
  if (!key) return '';
  const doc = GUOLAO_SHENSHA_DOC[key];
  if (doc) {
    return `${JX_TAG[doc.jx] || ''}${key}：${doc.desc}`;
  }
  if (GUOLAO_STAR_NOTES[key]) {
    return `${key}：${GUOLAO_STAR_NOTES[key]}`;
  }
  return `${key}：神煞（果老星宗专列）`;
}

// ============================================================================
// 真值解析工具（严禁造假：取不到即返回空/null，由 UI 明确显示「未取数」）
// ============================================================================
const SHENSHA_LIST_KEYS = ['list', 'names', 'gods', 'items', 'values', 'shensha'];

export function norm360(deg: any): number {
  const v = Number(deg);
  if (!Number.isFinite(v)) return 0;
  return ((v % 360) + 360) % 360;
}

export function firstFinite(...values: any[]): number | null {
  for (const v of values) {
    if (v === undefined || v === null || v === '') continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function isGanzhiPair(v: any): boolean {
  const s = `${v ?? ''}`.trim();
  return s.length === 2 && GAN.indexOf(s.charAt(0)) >= 0 && DIZHI.indexOf(s.charAt(1)) >= 0;
}

function ganzhiInText(v: any): string {
  const m = `${v ?? ''}`.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/);
  return m ? m[0] : '';
}

function pillarOf(v: any): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') {
    return ganzhiInText(v.ganzi ?? v.gz ?? v.pillar ?? v.text ?? v.name ?? v.value);
  }
  return ganzhiInText(v);
}

// 真实四柱解析：支持 "庚辰 戊子 丙午 戊子" 字符串、四元数组、{year/month/day/time:{ganzi}} 对象
export function baziPillarsFrom(src: any): string[] {
  if (!src) return [];
  if (Array.isArray(src)) {
    const list = src.map((v) => `${v ?? ''}`.trim()).filter(isGanzhiPair);
    return list.length === 4 ? list : [];
  }
  if (typeof src === 'string') {
    const parts = src
      .split(/[\s,，、|/]+/)
      .map((s) => ganzhiInText(s))
      .filter(Boolean);
    return parts.length === 4 ? parts : [];
  }
  if (typeof src === 'object') {
    const list = ['year', 'month', 'day', 'time', 'hour'].slice(0, 4).map((k) => pillarOf((src as any)[k]));
    const keys = ['year_pillar', 'month_pillar', 'day_pillar', 'hour_pillar'];
    const alt = keys.map((k) => pillarOf((src as any)[k]));
    const camel = ['yearPillar', 'monthPillar', 'dayPillar', 'hourPillar'].map((k) => pillarOf((src as any)[k]));
    for (const candidate of [list, alt, camel]) {
      if (candidate.every((v) => v)) return candidate;
    }
  }
  return [];
}

export function resolveBaziPillars(...candidates: any[]): string[] {
  for (const c of candidates) {
    const got = baziPillarsFrom(c);
    if (got.length === 4) return got;
  }
  return [];
}

// 真实神煞名称解析：支持 ["禄勋",...] / {list|names|gods|items|values:[...]} / {branchMap:{子:[...]}}
export function shenshaNamesFrom(src: any): string[] {
  const out: string[] = [];
  const push = (v: any) => {
    const n = v && typeof v === 'object' ? v.name ?? v.god ?? v.label ?? v.key : v;
    const s = `${n ?? ''}`.trim();
    if (s && out.indexOf(s) < 0) out.push(s);
  };
  const collect = (v: any) => {
    if (!v) return;
    if (Array.isArray(v)) {
      v.forEach(push);
      return;
    }
    if (typeof v === 'object') {
      const branchMap = (v as any).branchMap || (v as any).byBranch;
      if (branchMap && typeof branchMap === 'object') {
        Object.keys(branchMap).forEach((k) => collect((branchMap as any)[k]));
      }
      SHENSHA_LIST_KEYS.forEach((k) => collect((v as any)[k]));
    }
  };
  collect(src);
  return out;
}

export function resolveShenshaNames(...candidates: any[]): string[] {
  for (const c of candidates) {
    const got = shenshaNamesFrom(c);
    if (got.length) return got;
  }
  return [];
}

// 分宫神煞解析：{branchMap|byBranch: {子: [...], ...}} → {子: [...]}
// 也接受历法盘 guolaoGods.ziGods（原版 getZiGods 同形），按
// good/neutral/bad/taisui 合并，名称照原版 formatGodName 取「/」前段并归一别名。
const GOD_NAME_ALIASES: Record<string, string> = {
  天乙贵人: '天贵',
  玉堂贵人: '玉贵',
};

function normalizeGodName(value: any): string {
  let name = `${value ?? ''}`.replace(/\s+/g, '');
  if (!name) return '';
  name = name.split(/[\/／]/)[0];
  return GOD_NAME_ALIASES[name] || name;
}

function branchGodsFromZiGods(src: any): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const ziGods = src?.ziGods
    || src?.guolaoGods?.ziGods
    || src?.bazi?.guolaoGods?.ziGods
    || src?.nongli?.bazi?.guolaoGods?.ziGods;
  if (!ziGods || typeof ziGods !== 'object') return out;
  Object.keys(ziGods).forEach((zi) => {
    const one = ziGods[zi] || {};
    const names: string[] = [];
    ['goodGods', 'neutralGods', 'badGods', 'taisuiGods'].forEach((key) => {
      const list = Array.isArray(one[key]) ? one[key] : [];
      list.forEach((raw: any) => {
        const name = normalizeGodName(raw);
        if (name && names.indexOf(name) < 0) names.push(name);
      });
    });
    if (names.length) out[zi] = names;
  });
  return out;
}

export function branchShenshaFrom(src: any): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
  const map = (src as any).branchMap || (src as any).byBranch;
  if (map && typeof map === 'object') {
    Object.keys(map).forEach((k) => {
      const names = shenshaNamesFrom((map as any)[k]);
      if (names.length) out[k] = names;
    });
    if (Object.keys(out).length) return out;
  }
  return branchGodsFromZiGods(src);
}

export function resolveBranchShensha(...candidates: any[]): Record<string, string[]> {
  for (const c of candidates) {
    const got = branchShenshaFrom(c);
    if (Object.keys(got).length) return got;
  }
  return {};
}

export function reportStarText(...sources: any[]): string {
  for (const src of sources) {
    const v = pickDeepValue(src, ['reportStar', 'report_star', 'timeStar', 'hourStar', 'reportingStar']);
    if (v !== null && v !== undefined && `${v}`.trim()) return `${v}`;
  }
  return '';
}

export function sunriseText(...sources: any[]): string {
  for (const src of sources) {
    const v = pickDeepValue(src, ['sunrise', 'sunRise', 'sunriseTime', 'sunRiseTime', 'sun_rise', 'guolaoSunRiseTime']);
    if (v !== null && v !== undefined && `${v}`.trim()) return `${v}`;
  }
  return '';
}

export function sunsetText(...sources: any[]): string {
  for (const src of sources) {
    const v = pickDeepValue(src, ['sunset', 'sunSet', 'sunsetTime', 'sunSetTime', 'sun_set']);
    if (v !== null && v !== undefined && `${v}`.trim()) return `${v}`;
  }
  return '';
}

// 长干化曜别名归一（HUAYAO_A 用「月孛」「紫炁」「计都」「罗睺」等长名）
const HUAYAO_ALIAS: Record<string, string> = {
  太阳: '日', 太阴: '月', 月孛: '孛', 紫炁: '炁', 紫气: '炁', 计都: '计', 罗睺: '罗', 炎: '火',
};
export function normalizeHuayaoStar(v: any): string {
  const s = `${v ?? ''}`.trim();
  if (!s) return '';
  if (HUAYAO_ALIAS[s]) return HUAYAO_ALIAS[s];
  if (s.length === 1) return s;
  return HUAYAO_ALIAS[s] || s.charAt(0);
}

// 宫主曜（真表 PALACE_LORD[支][1]）
const PALACE_LORD_LABEL: Record<string, string> = {
  日: '太阳', 月: '太阴', 金: '金星', 木: '木星', 水: '水星', 火: '火星', 土: '土星',
};
export function palaceLordName(zhi: string): string {
  const row = PALACE_LORD[`${zhi || ''}`.slice(-1)];
  if (!row || !row[1] || row[1] === '—') return '';
  return PALACE_LORD_LABEL[row[1]] || row[1];
}

// 宫位限年（真表 DONGWEI_PALACE_YEARS，按人事宫名；夫妻＝妻妾）
const PALACE_YEARS_ALIAS: Record<string, string> = { 夫妻: '妻妾' };
export function palaceLimitYears(palaceName: string): number | null {
  const raw = `${palaceName || ''}`.trim();
  const key = PALACE_YEARS_ALIAS[raw] || raw;
  const row = DONGWEI_PALACE_YEARS.find(([name]) => name === key);
  return row ? row[1] : null;
}

// 宿界起点黄经（距星表；缺宿名/不在表中返回 null）
export function mansionStartLon(mansionName: any, stellar?: [string, number][]): number | null {
  const name = glSuChar(mansionName);
  if (!name) return null;
  const table = stellar && stellar.length ? stellar : COMPASS_STELLAR;
  const hit = table.find(([n]) => n === name);
  return hit ? norm360(hit[1]) : null;
}

// 黄经所在宿 + 入宿度（取真实距星表；缺表返回 null）
export function mansionAtLongitude(lon: any, stellar?: [string, number][]): { name: string; degree: number } | null {
  const table = stellar && stellar.length ? stellar : COMPASS_STELLAR;
  if (!table.length) return null;
  const v = norm360(lon);
  for (let i = 0; i < table.length; i++) {
    const start = norm360(table[i][1]);
    const end = norm360(table[(i + 1) % table.length][1]);
    const inside = start <= end ? v >= start && v < end : v >= start || v < end;
    if (inside) {
      return { name: table[i][0], degree: norm360(v - start) };
    }
  }
  return null;
}

export function stellarTableOf(chart: any): [string, number][] {
  const src = chart && Array.isArray(chart.fixedStarSu28) && chart.fixedStarSu28.length === 28 ? chart.fixedStarSu28 : null;
  if (src) {
    return src.map((item: any, idx: number) => [
      item?.name || HALF_STELLAR[idx] || '',
      firstFinite(item?.ra, item?.lon) ?? 0,
    ] as [string, number]);
  }
  return COMPASS_STELLAR.map(([name, ra]) => [name, Number(ra)] as [string, number]);
}

// 黄道宫支（与本仓 Moira/果老盘面一致：戌＝[0,30)）
export function zhiOfLongitude(lon: any): string {
  const v = norm360(lon);
  return TWELVE_SIGNS[(Math.floor(v / 30) + 11) % 12] || '';
}

function sunLongitudeOf(chart: any, params: any, ...sources: any[]): number | null {
  for (const src of sources) {
    const lists = [src?.objects, src?.planets, src?.chart?.objects, src?.chart?.planets, src?.qizheng?.chart?.objects, src?.qizheng?.planets];
    for (const objs of lists) {
      if (!Array.isArray(objs)) continue;
      const sun = objs.find((o: any) => o && (o.id === 'Sun' || o.label === '日' || o.name === '日' || o.name === '太阳'));
      const v = moiraDisplayPosition(sun, chart, params)?.degree ?? null;
      if (v !== null) return norm360(v);
    }
  }
  return null;
}

// Moira 以节气月的月柱地支起限；优先级与参考端事实层一致。
function baziColumn(root: any, key: 'year' | 'month'): any {
  const chart = root?.chart || root?.qizheng?.chart || {};
  const bazi = chart?.nongli?.bazi || root?.nongli?.bazi || chart?.bazi || root?.bazi || {};
  const columns = bazi?.fourColumns || bazi?.fourcolumns || bazi?.fourPillars || bazi?.pillars || {};
  const chinese = key === 'year' ? '年' : '月';
  return [bazi[key], columns[key], bazi[`${key}Pole`], columns[`${key}Pole`],
    bazi[`${key}Pillar`], columns[`${key}Pillar`], bazi[`${key}Column`], columns[`${key}Column`],
    bazi[`${key}Ganzi`], columns[`${key}Ganzi`], (columns.fourZhuMap || bazi.fourZhuMap)?.[chinese],
    bazi[`${key}_pillar`], columns[`${key}_pillar`]]
    .find(v => v !== undefined && v !== null && v !== '');
}

function baziColumnText(column: any): string {
  if (column === undefined || column === null) return '';
  if (typeof column !== 'object') return String(column);
  return String(column.text || column.name || column.value || column.ganzi || column.ganZi || column.pillar || column.column ||
    `${column.stem?.cell || column.stem?.text || column.stem?.name || column.stem?.value || column.gan || column.stemText || column.tianGan || ''}${column.branch?.cell || column.branch?.text || column.branch?.name || column.branch?.value || column.zhi || column.branchText || column.diZhi || ''}`);
}

function baziMonthNumber(root: any, preferBranch: boolean): number | null {
  const column = baziColumn(root, 'month');
  const branch = preferBranch ? (column?.branch?.cell || column?.branch?.text) : '';
  const chart = root?.chart || root?.qizheng?.chart || {};
  const legacyPillar = !chart?.nongli?.bazi && !root?.nongli?.bazi
    ? resolveBaziPillars(root?.baziText, chart?.baziText)[1] : '';
  const text = branch || baziColumnText(column) || legacyPillar;
  const number = lunarMonthNumFromBranch(glZiChar(String(text).slice(-1)));
  return Number.isFinite(number) ? number : null;
}

function localTransitMonth(transit: any, birth: any): number | null {
  if (!dateTimeParts(`${transit?.date || ''} ${transit?.time || ''}`)) return null;
  const zone = transit.zone ?? birth.zone;
  if (!zone) return null;
  try {
    const lunar = buildLocalNongliLite({ ...transit, zone });
    const number = lunarMonthNumFromBranch(String(lunar?.bazi?.fourColumns?.month?.branch?.cell || ''));
    return Number.isFinite(number) ? number : null;
  } catch {
    return null;
  }
}

// 农历月解析（真值来源：nongli/params 字段；缺则 null）
export function lunarMonthOf(...sources: any[]): number | null {
  for (const src of sources) {
    if (!src || typeof src !== 'object') continue;
    const v = pickDeepValue(src, ['lunarMonthNum', 'lunarMonth', 'lunar_month']);
    const n = firstFinite(v);
    if (n !== null && n >= 1 && n <= 12) return Math.round(n);
  }
  return null;
}

// 命/身度解析：优先 anchors → 黄经字段 → 宿名+度数 还原；全缺返回 null
export function resolveGuolaoAnchor(opts: { anchor?: any; chart?: any; mode: 'life' | 'self'; stellar?: [string, number][] }): any {
  const { anchor, chart, mode, stellar } = opts;
  const c = chart || {};
  if (anchor && Object.keys(anchor).length) {
    const lon = firstFinite(anchor.longitude, anchor.lon, anchor.ra);
    const zi = glZiChar(anchor.zi);
    if (lon !== null || zi) {
      return {
        longitude: lon !== null ? norm360(lon) : null,
        zi,
        signName: lon !== null ? SIGN_NAMES[Math.floor(norm360(lon) / 30)] : `${anchor.signName || (PALACE_LORD[zi] ? PALACE_LORD[zi][0].split('·')[0] : '')}`,
        degreeText: lon !== null ? degreeTextOf(lon) : `${anchor.degreeText || ''}`,
        area: `${anchor.area || (PALACE_LORD[zi] && PALACE_LORD[zi][0].indexOf('·') >= 0 ? PALACE_LORD[zi][0].split('·')[1] : '')}`,
      };
    }
    return null;
  }
  const isLife = mode === 'life';
  const inner = c.chart && typeof c.chart === 'object' ? c.chart : {};
  const mansion = (isLife ? c.mingDuMansion : c.shenDuMansion) ?? (isLife ? inner.mingDuMansion : inner.shenDuMansion);
  const deg = firstFinite(isLife ? c.mingDuDegree : c.shenDuDegree, isLife ? inner.mingDuDegree : inner.shenDuDegree);
  let lon = firstFinite(
    isLife ? c.ascendant : c.moonDeg,
    isLife ? c.ascendantDeg : c.shenLongitude,
    isLife ? c.liming : c.shenGongLongitude,
    isLife ? c.lifeLongitude : undefined,
    isLife ? inner.ascendant : inner.shenLongitude,
    isLife ? inner.liming : inner.shenGongLongitude,
    isLife ? c.qizheng?.chart?.ascendant : c.qizheng?.chart?.shenLongitude,
    isLife ? c.qizheng?.chart?.liming : undefined
  );
  if (lon === null && mansion && deg !== null) {
    const start = mansionStartLon(mansion, stellar);
    if (start !== null) lon = norm360(start + deg);
  }
  const branchName =
    (isLife ? c.mingGongBranchName || c.mingGongBranch : c.shenGongBranchName || c.shenGongBranch) ||
    (isLife ? inner.mingGongBranchName || inner.mingGongBranch : inner.shenGongBranchName || inner.shenGongBranch);
  const zi = glZiChar(branchName) || (lon !== null ? zhiOfLongitude(lon) : '');
  if (lon === null && !zi) return null;
  const row = PALACE_LORD[zi];
  return {
    longitude: lon !== null ? norm360(lon) : null,
    zi,
    signName: lon !== null ? SIGN_NAMES[Math.floor(norm360(lon) / 30)] : row ? row[0].split('·')[0] : '',
    degreeText: lon !== null ? degreeTextOf(lon) : '',
    area: row && row[0].indexOf('·') >= 0 ? row[0].split('·')[1] : '',
  };
}

function degreeTextOf(lon: number): string {
  const inSign = norm360(lon) % 30;
  const deg = Math.floor(inSign);
  return `${deg}度${Math.floor((inSign - deg) * 60)}分`;
}

// 三主 (命主/身主/度主) 派生
function glZiChar(zi: any): string {
  const s = String(zi || '');
  for (let i = 0; i < s.length; i++) {
    if (DIZHI.indexOf(s[i]) >= 0) return s[i];
  }
  return '';
}

function glSuChar(name: any): string {
  const s = String(name || '');
  for (let i = 0; i < s.length; i++) {
    if (SU28.indexOf(s[i]) >= 0) return s[i];
  }
  return '';
}

export function deriveGuolaoMasters(
  life: any,
  self: any,
  lifeSuName: string,
  yearStem: string,
  lifeMasterMode?: string
) {
  const lz = glZiChar(life && life.zi);
  const sz = glZiChar(self && self.zi);
  const lmMode = (lifeMasterMode === 'du' || lifeMasterMode === 'dudegrade') ? lifeMasterMode : 'gong';
  const out = {
    mingPalaceZi: lz,
    bodyPalaceZi: sz,
    lifeMaster: '',
    bodyMaster: '',
    degMaster: '',
    mingStem: '',
    huayao: '',
    lifeMasterMode: lmMode,
    lifeMasterStar: '',
  };
  if (lz && PALACE_LORD[lz]) out.lifeMaster = PALACE_LORD[lz][1];
  if (sz && PALACE_LORD[sz]) out.bodyMaster = PALACE_LORD[sz][1];
  if (lifeSuName) {
    const i = SU28.indexOf(glSuChar(lifeSuName));
    if (i >= 0) out.degMaster = SU28_DEGREE_LORD[i];
  }
  const gi = GAN.indexOf(yearStem || '');
  if (gi >= 0 && lz) {
    const yin = (gi * 2 + 2) % 10;
    const bi = DIZHI.indexOf(lz);
    out.mingStem = GAN[(yin + (bi - 2 + 12) % 12) % 10];
  }
  out.huayao = HUAYAO_A[yearStem || ''] || '';
  out.lifeMasterStar = ((out.lifeMasterMode === 'du' || out.lifeMasterMode === 'dudegrade') && out.degMaster)
    ? out.degMaster
    : out.lifeMaster;
  return out;
}

// 事实单源构建器 (供分析甲板与轮盘消费)
// 严禁造假：所有派生值只引用真实输入（参数/盘面/后端字段）；缺真值时对应字段为 null/空，
// 由 UI 明确显示「未取数」，绝不回退到固定夹具。
export function buildGuolaoMoiraInfoFacts(input: any) {
  const o = input || {};
  const rootValue = o.rootValue || {};
  const value = o.value || {};
  const birthChart = rootValue.chart || rootValue.qizheng?.chart || rootValue.qizheng || {};
  const params = { ...(value.params || {}), ...(rootValue.params || {}), ...(o.params || {}) };
  const transitParams = o.transitParams || {};
  const display = o.display || {};
  const fields = o.fields || {};
  const limitChildBase = Number(fields.limitChildBase ?? params.limitChildBase ?? display.limitChildBase ?? params.guolaoLimitChildBase) === 10 ? 10 : 9;

  const anchors = value.anchors || {};
  const stellar = stellarTableOf(birthChart);
  const life = resolveGuolaoAnchor({ anchor: anchors.life, chart: birthChart, mode: 'life', stellar });
  const self = resolveGuolaoAnchor({ anchor: anchors.self, chart: birthChart, mode: 'self', stellar });

  const birthDateStr = String(params.date || params.birth || '').trim();
  const birthMatch = birthDateStr.match(/-?\d{3,4}/);
  const birthYear = birthMatch ? Number(birthMatch[0]) : null;

  const transitDateStr = String(transitParams.date || '').trim();
  const transitMatch = transitDateStr.match(/-?\d{3,4}/);
  const transitYear = transitMatch ? Number(transitMatch[0]) : new Date().getFullYear();

  const yearPillar = ganzhiInText(baziColumnText(baziColumn(rootValue, 'year'))) ||
    resolveBaziPillars(rootValue.baziText, value.baziText)[0] || '';
  const civilYearText = birthYear !== null ? `${GAN[((birthYear - 4) % 10 + 10) % 10]}${DIZHI[((birthYear - 4) % 12 + 12) % 12]}` : '';
  const birthYearText = yearPillar || civilYearText;
  const birthYearStem = birthYearText.charAt(0);
  const birthYearBranch = birthYearText.charAt(1);

  const transitYearStem = GAN[((transitYear - 4) % 10 + 10) % 10];
  const transitYearBranch = DIZHI[((transitYear - 4) % 12 + 12) % 12];
  const transitYearText = `${transitYearStem}${transitYearBranch}`;

  const rawBirth = String(params.date || params.birth || '');
  const birthDate = rawBirth.split(/[ T]/)[0];
  const birthTime = params.time !== undefined ? String(params.time) : (rawBirth.split(/[ T]/)[1] || '');
  const birthParts = dateTimeParts(`${birthDate} ${birthTime}`);
  const transitParts = dateTimeParts(`${transitParams.date || ''} ${transitParams.time || ''}`);
  const unsupportedBirth = Number(params.ad) === -1 || (birthYear !== null && birthYear <= 0);
  const futureBirth = birthParts && transitParts &&
    civilWallMs(birthParts[0], birthParts[1], birthParts[2], birthParts[3], birthParts[4], birthParts[5]) >
      civilWallMs(transitParts[0], transitParts[1], transitParts[2], transitParts[3], transitParts[4], transitParts[5]);
  const years = birthYear !== null ? transitYear - birthYear + 1 : null;
  const age = !unsupportedBirth && !futureBirth && years !== null && years >= 1 ? years : null;

  // 命度宿主/身度宿主 (仅取真实宿名/度数)
  const lifeSuName = birthChart.mingDuMansion ? glSuChar(String(birthChart.mingDuMansion)) : '';
  const lifeSuHost = birthChart.mingDuMansion
    ? {
        name: lifeSuName,
        value: `${birthChart.mingDuMansion} ${firstFinite(birthChart.mingDuDegree) !== null ? `${Number(birthChart.mingDuDegree).toFixed(2)}度` : '（度数未取数）'}`,
      }
    : null;
  const selfSuName = birthChart.shenDuMansion ? glSuChar(String(birthChart.shenDuMansion)) : '';
  const selfSuHost = birthChart.shenDuMansion
    ? {
        name: selfSuName,
        value: `${birthChart.shenDuMansion} ${firstFinite(birthChart.shenDuDegree) !== null ? `${Number(birthChart.shenDuDegree).toFixed(2)}度` : '（度数未取数）'}`,
      }
    : null;

  const masters = deriveGuolaoMasters(
    life,
    self,
    lifeSuHost?.name || '',
    birthYearStem,
    fields.lifeMasterMode ?? params.lifeMasterMode ?? display.lifeMasterMode
  );
  const useDu = masters.lifeMasterMode === 'du' || masters.lifeMasterMode === 'dudegrade';
  const masterItems: { label: string; value: string }[] = [];
  if (masters.lifeMasterStar) masterItems.push({ label: useDu ? '命主(度主)' : '命主(宫主)', value: masters.lifeMasterStar });
  if (masters.lifeMaster) masterItems.push({ label: '命宫宫主', value: masters.lifeMaster });
  if (masters.degMaster) masterItems.push({ label: '命度度主(宿主曜)', value: masters.degMaster });
  if (masters.bodyMaster) masterItems.push({ label: '身主(身宫宫主)', value: masters.bodyMaster });
  if (masters.mingStem && masters.mingPalaceZi) masterItems.push({ label: '命宫配干(五虎遁)', value: `${masters.mingStem}${masters.mingPalaceZi}` });
  if (masters.huayao) masterItems.push({ label: '生年化曜(A诀)', value: masters.huayao });

  // 难仇恩用 (仅在真实主曜可取到对应五行时输出)
  const helperRows: { head: string; main: string; roles: [string, string, string, string] }[] = [];
  const duElem = masters.degMaster ? `${masters.degMaster}`.charAt(0) : '';
  const gongElem = masters.lifeMaster ? `${masters.lifeMaster}`.charAt(0) : '';
  const duRow = duElem ? lifeHelperRow(duElem) : null;
  const gongRow = gongElem ? lifeHelperRow(gongElem) : null;
  if (duRow) helperRows.push({ head: '度', main: duElem, roles: duRow });
  if (gongRow) helperRows.push({ head: '宫', main: gongElem, roles: gongRow });

  // 虚实四柱 (仅真实四柱；缺则空，由 UI 显示未取数)
  const pillars = resolveBaziPillars(
    rootValue.baziText,
    value.baziText,
    rootValue.nongli?.bazi,
    value.nongli?.bazi,
    birthChart.nongli?.bazi,
    birthChart.bazi,
    rootValue.bazi,
    value.bazi
  );
  const weakSolid = pillars.length === 4 ? weakSolidPillars(pillars) : null;

  // 飞限/童限/小限/月限/限度 (需真实命度与岁数，缺则整体为 null)
  const lifeInput = firstFinite(anchors.life?.longitude, anchors.life?.lon, anchors.life?.ra, life?.longitude);
  const lifeRemainder = lifeInput === null ? null : lifeInput % 360;
  const rawLifeLon = lifeRemainder === null ? null : (lifeRemainder < 0 ? lifeRemainder + 360 : lifeRemainder);
  // 参考规则层返回四位命度；静盘年环仍保留原始坐标精度。
  const lifeLon = rawLifeLon !== null && rootValue.guolaoSource === 'full-astrology' && !anchors.life
    ? Math.round(rawLifeLon * 10000) / 10000 : rawLifeLon;
  const fmtLimitDeg = (deg: number) => {
    const v = ((Number(deg) % 360) + 360) % 360;
    const sign = Math.floor(v / 30);
    const inDeg = v - sign * 30;
    const d = Math.floor(inDeg);
    const m = Math.floor((inDeg - d) * 60);
    return `${String(d).padStart(2, '0')}${SIGN_BRANCH[sign]}${String(m).padStart(2, '0')}`;
  };
  let limits: any = null;
  if (lifeLon !== null && age !== null) {
    const childLimit = childAgeLimitYears(lifeLon, limitChildBase);
    const childSpan = childYearsSpan(lifeLon, limitChildBase);
    const fly = flyLimitBranches(lifeLon, Math.max(0, age - 1), childLimit);
    const span = limitDegreeSpan(lifeLon, age, childSpan);
    const childZhi = age <= childLimit ? childLimitBranch(lifeLon, age) : '';
    const smallZhi = smallLimitBranch(lifeLon, age);
    const birthLunarMonth = baziMonthNumber(rootValue, true) ??
      (!birthChart.nongli?.bazi ? lunarMonthOf(birthChart, rootValue, value, params) : null);
    const nowLunarMonth = baziMonthNumber(o.transitValue, true) ?? localTransitMonth(transitParams, params) ??
      (!birthChart.nongli?.bazi && !o.transitValue?.chart?.nongli?.bazi && !o.transitValue?.nongli?.bazi
        ? lunarMonthOf(transitParams, o.transitValue) : null);
    const monthZhi = birthLunarMonth !== null && nowLunarMonth !== null
      ? monthLimitBranch(lifeLon, age, birthLunarMonth, nowLunarMonth)
      : '';
    const flyText = fly.branches.length ? fly.branches.join('/') + (fly.halfYear ? '（各半年）' : '') : '';
    limits = {
      age,
      transitYearText,
      fly: flyText,
      childZhi,
      small: smallZhi,
      monthZhi,
      spanFrom: fmtLimitDeg(span.from),
      spanTo: fmtLimitDeg(span.to),
      items: [
        flyText
          ? { label: '飞限', value: flyText }
          : { label: '飞限', value: '未取数（超出飞限表岁数范围）', missing: true },
        childZhi ? { label: '童限', value: childZhi } : null,
        { label: '小限', value: smallZhi },
        monthZhi
          ? { label: '月限', value: monthZhi }
          : { label: '月限', value: '未取数（缺真实农历月）', missing: true },
        { label: '限度', value: fmtLimitDeg(span.from) },
        { label: '至', value: fmtLimitDeg(span.to) },
      ].filter(Boolean) as { label: string; value: string; missing?: boolean }[],
    };
  }

  // 行运算法 (真值：宫年表 + 生年；缺生年/所需真值即 null)
  const requestedType = `${fields.minorLimitType ?? params.minorLimitType ?? display.minorLimitType ?? params.guolaoMinorLimitType ?? ''}`.trim();
  const limitType = requestedType === 'gudu' ? '' : requestedType;
  let runLaw: any = null;
  if (birthYear !== null && !unsupportedBirth && !futureBirth) {
    if (limitType === '') {
      const boundary = fields.limitYearBoundary ?? params.limitYearBoundary ?? display.limitYearBoundary ?? params.guolaoLimitYearBoundary ?? 'gregorian';
      const basis = birthParts ? guolaoYearBasis({ ...params, date: birthDate, time: birthTime }, birthChart, boundary) : null;
      if (basis && lifeLon !== null) {
        let cursor = 1 + basis.frac;
        const spans = [childYearsSpan(lifeLon, limitChildBase), ...LIMIT_SEQ.slice(1)];
        const rows = spans.map((raw, i) => {
          const span = Math.max(0.5, raw || 0);
          const fromAge = Math.round(cursor);
          const toAge = Math.round(cursor + span) - 1;
          cursor += span;
          return { index: i + 1, palace: HOUSE_BRANCH[i], years: Math.round(span * 10) / 10,
            fromAge, toAge, fromYear: basis.year + fromAge - 1, toYear: basis.year + toAge - 1 };
        });
        const curIdx = age !== null ? rows.findIndex(r => age >= r.fromAge && age <= r.toAge) : -1;
        runLaw = { type: '', rows, curIdx };
      }
    } else if (limitType === 'dongwei') {
      const sunLon = sunLongitudeOf(birthChart, params, birthChart, rootValue, value);
      if (sunLon !== null && life?.zi) {
        const dw = computeDongwei(sunLon % 30);
        const row = age !== null ? dw.rows.find((r: any) => age >= r.fromAge && age < r.toAge) : null;
        const curDiaodu = age !== null ? row?.diaodu?.reduce((best: any, point: any) =>
          point.age <= age + 1e-6 && (!best || point.age > best.age) ? point : best, null) || row?.diaodu?.[0] || null : null;
        runLaw = { type: 'dongwei', startAge: dw.startAge, rows: dw.rows, curDiaodu, age };
      }
    } else if (limitType === 'tong') {
      const sunLon = sunLongitudeOf(birthChart, params, birthChart, rootValue, value);
      if (sunLon !== null && life?.zi) {
        const tx = computeTongxian(sunLon, fields.tongxianBase ?? params.tongxianBase ?? display.tongxianBase ?? params.guolaoTongxianBase ?? 'tong10');
        const baseName = { tong10: '通行十年', gu9: '古九岁', xu11: '虚十一(早不过11)' }[tx.baseVariant];
        runLaw = { type: 'tong', baseName, palaces: tx.palaces, exitAge: tx.exitAge };
      }
    } else if (limitType === 'month') {
      const lunarMonth = baziMonthNumber(rootValue, false) ??
        (!birthChart.nongli?.bazi ? lunarMonthOf(birthChart, rootValue, value) : null);
      const yx = life?.zi && age !== null && lunarMonth !== null ? computeYuexian(life.zi, age, lunarMonth) : null;
      if (yx) runLaw = { type: 'month', bMonth: lunarMonth, age, palaceName: yx.palaceName, palaceZi: yx.palaceZi };
    } else if (limitType === 'minor') {
      const xx = life?.zi && age !== null ? computeXiaoxian(life.zi, age) : null;
      if (xx) runLaw = { type: 'minor', age, palaceName: xx.palaceName, palaceZi: xx.palaceZi };
    }
  }

  return {
    anchors,
    life,
    self,
    lifeSuHost,
    selfSuHost,
    birthYear,
    transitYear,
    birthYearStem,
    birthYearBranch,
    birthYearText,
    transitYearStem,
    transitYearBranch,
    transitYearText,
    age,
    masters,
    useDu,
    masterItems,
    helperRows,
    helpers: helperRows,
    pillars,
    weakSolid,
    limits,
    runLaw,
  };
}
