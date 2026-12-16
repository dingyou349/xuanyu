import {
  DIZHI,
  DONGWEI_PALACE_YEARS,
  GAN,
  HALF_STELLAR,
  HUAYAO_A,
  PALACE_LORD,
  SIGN_NAMES,
  SU28,
  SU28_DEGREE_LORD,
  TWELVE_SIGNS,
} from './qizhengConstants';
import { COMPASS_STELLAR } from './electionCore';
import { pickDeepValue } from './qizhengWheelCaptions';
import { moiraDisplayPosition } from './qizhengAspects';
import { lunarMonthNumFromBranch } from './qizhengLimitMath';
import { dateTimeParts } from '../../ai/mountSourceValidation';
import { buildLocalNongliLite } from '../../platform/zeri/baziLunarLocal.js';
import { asBodyList, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord } from './qizhengTypes';

export interface GuolaoAnchorInfo {
  longitude: number | null;
  zi: string;
  signName: string;
  degreeText: string;
  area: string;
}

export function norm360(deg: unknown): number {
  const v = Number(deg);
  if (!Number.isFinite(v)) return 0;
  return ((v % 360) + 360) % 360;
}

export function firstFinite(...values: unknown[]): number | null {
  for (const v of values) {
    if (v === undefined || v === null || v === '') continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function isGanzhiPair(v: unknown): boolean {
  const s = `${v ?? ''}`.trim();
  return s.length === 2 && GAN.indexOf(s.charAt(0)) >= 0 && DIZHI.indexOf(s.charAt(1)) >= 0;
}

export function ganzhiInText(v: unknown): string {
  const m = `${v ?? ''}`.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/);
  return m ? m[0] : '';
}

function pillarOf(v: unknown): string {
  if (v === undefined || v === null) return '';
  const rec = asRecord(v);
  if (rec) {
    return ganzhiInText(rec.ganzi ?? rec.gz ?? rec.pillar ?? rec.text ?? rec.name ?? rec.value);
  }
  return ganzhiInText(v);
}

// 真实四柱解析：支持 "庚辰 戊子 丙午 戊子" 字符串、四元数组、{year/month/day/time:{ganzi}} 对象
function baziPillarsFrom(src: unknown): string[] {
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
  const rec = asRecord(src);
  if (rec) {
    const list = ['year', 'month', 'day', 'time', 'hour'].slice(0, 4).map((k) => pillarOf(rec[k]));
    const keys = ['year_pillar', 'month_pillar', 'day_pillar', 'hour_pillar'];
    const alt = keys.map((k) => pillarOf(rec[k]));
    const camel = ['yearPillar', 'monthPillar', 'dayPillar', 'hourPillar'].map((k) => pillarOf(rec[k]));
    for (const candidate of [list, alt, camel]) {
      if (candidate.every((v) => v)) return candidate;
    }
  }
  return [];
}

export function resolveBaziPillars(...candidates: unknown[]): string[] {
  for (const c of candidates) {
    const got = baziPillarsFrom(c);
    if (got.length === 4) return got;
  }
  return [];
}

export function reportStarText(...sources: unknown[]): string {
  for (const src of sources) {
    const v = pickDeepValue(src, ['reportStar', 'report_star', 'timeStar', 'hourStar', 'reportingStar']);
    if (v !== null && v !== undefined && `${v}`.trim()) return `${v}`;
  }
  return '';
}

export function sunriseText(...sources: unknown[]): string {
  for (const src of sources) {
    const v = pickDeepValue(src, ['sunrise', 'sunRise', 'sunriseTime', 'sunRiseTime', 'sun_rise', 'guolaoSunRiseTime']);
    if (v !== null && v !== undefined && `${v}`.trim()) return `${v}`;
  }
  return '';
}

export function sunsetText(...sources: unknown[]): string {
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
export function normalizeHuayaoStar(v: unknown): string {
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

export function glZiChar(zi: unknown): string {
  const s = String(zi || '');
  for (let i = 0; i < s.length; i++) {
    if (DIZHI.indexOf(s[i]) >= 0) return s[i];
  }
  return '';
}

export function glSuChar(name: unknown): string {
  const s = String(name || '');
  for (let i = 0; i < s.length; i++) {
    if (SU28.indexOf(s[i]) >= 0) return s[i];
  }
  return '';
}

// 宿界起点黄经（距星表；缺宿名/不在表中返回 null）
export function mansionStartLon(mansionName: unknown, stellar?: [string, number][]): number | null {
  const name = glSuChar(mansionName);
  if (!name) return null;
  const table = stellar && stellar.length ? stellar : COMPASS_STELLAR;
  const hit = table.find(([n]) => n === name);
  return hit ? norm360(hit[1]) : null;
}

// 黄经所在宿 + 入宿度（取真实距星表；缺表返回 null）
export function mansionAtLongitude(lon: unknown, stellar?: [string, number][]): { name: string; degree: number } | null {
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

export function stellarTableOf(chart: QizhengChartData | QizhengRecord | null | undefined): [string, number][] {
  const c = asRecord(chart);
  const src = c && Array.isArray(c.fixedStarSu28) && c.fixedStarSu28.length === 28 ? c.fixedStarSu28 : null;
  if (src) {
    return src.map((rawItem, idx) => {
      const item = asRecord(rawItem);
      return [
        String(item?.name || HALF_STELLAR[idx] || ''),
        firstFinite(item?.ra, item?.lon) ?? 0,
      ] as [string, number];
    });
  }
  return COMPASS_STELLAR.map(([name, ra]) => [name, Number(ra)] as [string, number]);
}

// 黄道宫支（戌＝[0,30)）
export function zhiOfLongitude(lon: unknown): string {
  const v = norm360(lon);
  return TWELVE_SIGNS[(Math.floor(v / 30) + 11) % 12] || '';
}

export function sunLongitudeOf(
  chart: QizhengChartData | QizhengRecord | null | undefined,
  params: QizhengParams | QizhengRecord | null | undefined,
  ...sources: unknown[]
): number | null {
  for (const raw of sources) {
    const src = asRecord(raw);
    if (!src) continue;
    const sc = asRecord(src.chart);
    const sq = asRecord(src.qizheng);
    const sqc = asRecord(sq?.chart);
    const lists = [src.objects, src.planets, sc?.objects, sc?.planets, sqc?.objects, sq?.planets];
    for (const objs of lists) {
      const bodies = asBodyList(objs);
      if (!bodies.length) continue;
      const sun = bodies.find((o) => o.id === 'Sun' || o.label === '日' || o.name === '日' || o.name === '太阳');
      const v = moiraDisplayPosition(sun, chart, params)?.degree ?? null;
      if (v !== null) return norm360(v);
    }
  }
  return null;
}

// Moira 以节气月的月柱地支起限；优先级与参考端事实层一致。
export function baziColumn(root: unknown, key: 'year' | 'month'): unknown {
  const r = asRecord(root) ?? {};
  const qz = asRecord(r.qizheng);
  const chart = asRecord(r.chart) ?? asRecord(qz?.chart) ?? {};
  const cn = asRecord(chart.nongli);
  const rn = asRecord(r.nongli);
  const bazi = asRecord(cn?.bazi) ?? asRecord(rn?.bazi) ?? asRecord(chart.bazi) ?? asRecord(r.bazi) ?? {};
  const columns = asRecord(bazi.fourColumns) ?? asRecord(bazi.fourcolumns) ?? asRecord(bazi.fourPillars) ?? asRecord(bazi.pillars) ?? {};
  const chinese = key === 'year' ? '年' : '月';
  const fourZhuMap = asRecord(columns.fourZhuMap) ?? asRecord(bazi.fourZhuMap);
  return [
    bazi[key], columns[key], bazi[`${key}Pole`], columns[`${key}Pole`],
    bazi[`${key}Pillar`], columns[`${key}Pillar`], bazi[`${key}Column`], columns[`${key}Column`],
    bazi[`${key}Ganzi`], columns[`${key}Ganzi`], fourZhuMap?.[chinese],
    bazi[`${key}_pillar`], columns[`${key}_pillar`],
  ].find((v) => v !== undefined && v !== null && v !== '');
}

export function baziColumnText(column: unknown): string {
  if (column === undefined || column === null) return '';
  const rec = asRecord(column);
  if (!rec) return String(column);
  const direct = rec.text || rec.name || rec.value || rec.ganzi || rec.ganZi || rec.pillar || rec.column;
  if (direct) return String(direct);
  const stem = asRecord(rec.stem);
  const branch = asRecord(rec.branch);
  const stemText = stem?.cell || stem?.text || stem?.name || stem?.value || rec.gan || rec.stemText || rec.tianGan || '';
  const branchText = branch?.cell || branch?.text || branch?.name || branch?.value || rec.zhi || rec.branchText || rec.diZhi || '';
  return `${String(stemText)}${String(branchText)}`;
}

export function baziMonthNumber(root: unknown, preferBranch: boolean): number | null {
  const column = baziColumn(root, 'month');
  const colBranch = asRecord(asRecord(column)?.branch);
  const branch = preferBranch ? String(colBranch?.cell || colBranch?.text || '') : '';
  const r = asRecord(root) ?? {};
  const chart = asRecord(r.chart) ?? asRecord(asRecord(r.qizheng)?.chart) ?? {};
  const legacyPillar = !asRecord(chart.nongli)?.bazi && !asRecord(r.nongli)?.bazi
    ? resolveBaziPillars(r.baziText, chart.baziText)[1] || '' : '';
  const text = branch || baziColumnText(column) || legacyPillar;
  const num = lunarMonthNumFromBranch(glZiChar(String(text).slice(-1)));
  return Number.isFinite(num) ? num : null;
}

export function localTransitMonth(transit: QizhengRecord, birth: QizhengRecord): number | null {
  if (!dateTimeParts(`${transit.date || ''} ${transit.time || ''}`)) return null;
  const zone = transit.zone ?? birth.zone;
  if (!zone) return null;
  try {
    const lunar = buildLocalNongliLite({ ...transit, zone });
    const num = lunarMonthNumFromBranch(String(lunar?.bazi?.fourColumns?.month?.branch?.cell || ''));
    return Number.isFinite(num) ? num : null;
  } catch {
    return null;
  }
}

export function lunarMonthOf(...sources: unknown[]): number | null {
  for (const src of sources) {
    if (!asRecord(src)) continue;
    const v = pickDeepValue(src, ['lunarMonthNum', 'lunarMonth', 'lunar_month']);
    const n = firstFinite(v);
    if (n !== null && n >= 1 && n <= 12) return Math.round(n);
  }
  return null;
}

function degreeTextOf(lon: number): string {
  const inSign = norm360(lon) % 30;
  const totalSec = Math.round(inSign * 3600) % (30 * 3600);
  const deg = Math.floor(totalSec / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  return `${deg}度${String(min).padStart(2, '0')}分${String(sec).padStart(2, '0')}秒`;
}

export function resolveGuolaoAnchor(opts: {
  anchor?: unknown;
  chart?: QizhengChartData | QizhengRecord | null;
  mode: 'life' | 'self';
  stellar?: [string, number][];
}): GuolaoAnchorInfo | null {
  const { anchor, chart, mode, stellar } = opts;
  const c = asRecord(chart) ?? {};
  const anc = asRecord(anchor);
  if (anc && Object.keys(anc).length) {
    const lon = firstFinite(anc.longitude, anc.lon, anc.ra);
    const zi = glZiChar(anc.zi);
    if (lon !== null || zi) {
      return {
        longitude: lon !== null ? norm360(lon) : null,
        zi,
        signName: lon !== null ? SIGN_NAMES[Math.floor(norm360(lon) / 30)] : `${anc.signName || (PALACE_LORD[zi] ? PALACE_LORD[zi][0].split('·')[0] : '')}`,
        degreeText: lon !== null ? degreeTextOf(lon) : `${anc.degreeText || ''}`,
        area: `${anc.area || (PALACE_LORD[zi] && PALACE_LORD[zi][0].indexOf('·') >= 0 ? PALACE_LORD[zi][0].split('·')[1] : '')}`,
      };
    }
    return null;
  }
  const isLife = mode === 'life';
  const inner = asRecord(c.chart) ?? {};
  const qzChart = asRecord(asRecord(c.qizheng)?.chart) ?? {};
  const mansion = (isLife ? c.mingDuMansion : c.shenDuMansion) ?? (isLife ? inner.mingDuMansion : inner.shenDuMansion);
  const deg = firstFinite(isLife ? c.mingDuDegree : c.shenDuDegree, isLife ? inner.mingDuDegree : inner.shenDuDegree);
  let lon = firstFinite(
    isLife ? c.ascendant : c.moonDeg,
    isLife ? c.ascendantDeg : c.shenLongitude,
    isLife ? c.liming : c.shenGongLongitude,
    isLife ? c.lifeLongitude : undefined,
    isLife ? inner.ascendant : inner.shenLongitude,
    isLife ? inner.liming : inner.shenGongLongitude,
    isLife ? qzChart.ascendant : qzChart.shenLongitude,
    isLife ? qzChart.liming : undefined,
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

export function deriveGuolaoMasters(
  life: { zi?: string } | null | undefined,
  self: { zi?: string } | null | undefined,
  lifeSuName: string,
  yearStem: string,
  lifeMasterMode?: string,
) {
  const lz = glZiChar(life?.zi);
  const sz = glZiChar(self?.zi);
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
