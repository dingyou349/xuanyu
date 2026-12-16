// ============================================================================
// 七政四余 / 果老星宗 核心计算与派生算法 (移植对齐 PC GuoLao 数据与算法)
// ============================================================================

import { DIZHI, GAN, HOUSE_BRANCH } from './qizhengConstants';
import { guolaoYearBasis } from './guolaoYearBasis';
import { dateTimeParts } from '../../ai/mountSourceValidation';
import { civilWallMs } from '../../platform/calendar/civilCalendar';
import { asRecord } from './qizhengRecordHelpers';
import type { QizhengDisplayConfig, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';
import {
  SIGN_BRANCH,
  LIMIT_SEQ,
  childAgeLimitYears,
  childLimitBranch,
  childYearsSpan,
  computeDongwei,
  computeTongxian,
  computeXiaoxian,
  computeYuexian,
  flyLimitBranches,
  lifeHelperRow,
  limitDegreeSpan,
  longLifeMapForYear,
  lunarMonthNumFromBranch,
  monthLimitBranch,
  smallLimitBranch,
  weakBranchOf,
  weakSolidPillars,
  type DongweiDiaoduPoint,
  type DongweiRow,
  type GuolaoDefaultRunLawRow,
  type GuolaoLimitsInfo,
  type GuolaoRunLaw,
} from './qizhengLimitMath';
import {
  baziColumn,
  baziColumnText,
  baziMonthNumber,
  deriveGuolaoMasters,
  firstFinite,
  ganzhiInText,
  glSuChar,
  localTransitMonth,
  lunarMonthOf,
  mansionAtLongitude,
  mansionStartLon,
  normalizeHuayaoStar,
  palaceLimitYears,
  palaceLordName,
  reportStarText,
  resolveBaziPillars,
  resolveGuolaoAnchor,
  stellarTableOf,
  sunLongitudeOf,
  sunriseText,
  sunsetText,
  zhiOfLongitude,
  type GuolaoAnchorInfo,
} from './qizhengChartExtractors';
import {
  guolaoShenShaTip,
  resolveBranchShensha,
  resolveShenshaNames,
} from './qizhengShenshaDocs';

export {
  lifeHelperRow,
  weakBranchOf,
  SIGN_BRANCH,
  smallLimitBranch,
  flyLimitBranches,
  childAgeLimitYears,
  childYearsSpan,
  childLimitBranch,
  monthLimitBranch,
  lunarMonthNumFromBranch,
  LIMIT_SEQ,
  limitDegreeSpan,
  longLifeMapForYear,
  computeDongwei,
  computeXiaoxian,
  computeYuexian,
  computeTongxian,
  guolaoShenShaTip,
  resolveShenshaNames,
  resolveBranchShensha,
  reportStarText,
  sunriseText,
  sunsetText,
  normalizeHuayaoStar,
  palaceLordName,
  palaceLimitYears,
  mansionStartLon,
  mansionAtLongitude,
  stellarTableOf,
  zhiOfLongitude,
  deriveGuolaoMasters,
};

export type {
  DongweiDiaoduPoint,
  DongweiRow,
  GuolaoAnchorInfo,
  GuolaoDefaultRunLawRow,
  GuolaoLimitsInfo,
  GuolaoRunLaw,
};

export interface BuildGuolaoMoiraInfoFactsInput {
  rootValue?: QizhengRootResult | QizhengRecord | null;
  value?: QizhengRecord | null;
  params?: QizhengParams | QizhengRecord | null;
  transitParams?: QizhengParams | QizhengRecord | null;
  transitValue?: QizhengRootResult | QizhengRecord | null;
  display?: QizhengDisplayConfig | QizhengRecord | null;
  fields?: QizhengParams | QizhengRecord | null;
}

function formatLimitDegree(deg: number): string {
  const v = ((Number(deg) % 360) + 360) % 360;
  const totalMin = Math.round(v * 60) % (360 * 60);
  const sign = Math.floor(totalMin / (30 * 60)) % 12;
  const rem = totalMin % (30 * 60);
  const d = Math.floor(rem / 60);
  const m = rem % 60;
  return `${String(d).padStart(2, '0')}${SIGN_BRANCH[sign]}${String(m).padStart(2, '0')}`;
}

// 事实单源构建器 (供分析甲板与轮盘消费)
// 严禁造假：所有派生值只引用真实输入（参数/盘面/后端字段）；缺真值时对应字段为 null/空，
// 由 UI 明确显示缺省文案，绝不回退到固定夹具。
export function buildGuolaoMoiraInfoFacts(input?: BuildGuolaoMoiraInfoFactsInput | QizhengRecord | null) {
  const o = asRecord(input) ?? {};
  const rootValue = asRecord(o.rootValue) ?? {};
  const value = asRecord(o.value) ?? {};
  const qz = asRecord(rootValue.qizheng);
  const birthChart = asRecord(rootValue.chart) ?? asRecord(qz?.chart) ?? qz ?? {};
  const params: QizhengRecord = {
    ...(asRecord(value.params) ?? {}),
    ...(asRecord(rootValue.params) ?? {}),
    ...(asRecord(o.params) ?? {}),
  };
  const transitParams = asRecord(o.transitParams) ?? {};
  const transitValue = asRecord(o.transitValue);
  const display = asRecord(o.display) ?? {};
  const fields = asRecord(o.fields) ?? {};
  const limitChildBase = Number(fields.limitChildBase ?? params.limitChildBase ?? display.limitChildBase ?? params.guolaoLimitChildBase) === 10 ? 10 : 9;

  const anchors = asRecord(value.anchors) ?? {};
  const stellar = stellarTableOf(birthChart);
  const life = resolveGuolaoAnchor({ anchor: anchors.life, chart: birthChart, mode: 'life', stellar });
  const self = resolveGuolaoAnchor({ anchor: anchors.self, chart: birthChart, mode: 'self', stellar });

  const birthDateStr = String(params.date || params.birth || '').trim();
  const birthMatch = birthDateStr.match(/-?\d{3,4}/);
  const birthYear = birthMatch ? Number(birthMatch[0]) : null;

  const transitDateStr = String(transitParams.date || '').trim();
  const transitMatch = transitDateStr.match(/-?\d{3,4}/);
  const transitYear = transitMatch ? Number(transitMatch[0]) : new Date().getFullYear();

  const yearPillar = ganzhiInText(baziColumnText(baziColumn(rootValue, 'year')))
    || resolveBaziPillars(rootValue.baziText, value.baziText)[0] || '';
  const civilYearText = birthYear !== null
    ? `${GAN[((birthYear - 4) % 10 + 10) % 10]}${DIZHI[((birthYear - 4) % 12 + 12) % 12]}` : '';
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
  const futureBirth = Boolean(
    birthParts && transitParts
    && civilWallMs(birthParts[0], birthParts[1], birthParts[2], birthParts[3], birthParts[4], birthParts[5])
      > civilWallMs(transitParts[0], transitParts[1], transitParts[2], transitParts[3], transitParts[4], transitParts[5]),
  );
  const years = birthYear !== null ? transitYear - birthYear + 1 : null;
  const age = !unsupportedBirth && !futureBirth && years !== null && years >= 1 ? years : null;

  // 命度宿主/身度宿主 (仅取真实宿名/度数)
  const lifeSuName = birthChart.mingDuMansion ? glSuChar(String(birthChart.mingDuMansion)) : '';
  const lifeSuHost = birthChart.mingDuMansion
    ? {
        name: lifeSuName,
        value: `${String(birthChart.mingDuMansion)} ${firstFinite(birthChart.mingDuDegree) !== null ? `${Number(birthChart.mingDuDegree).toFixed(2)}度` : '（度数暂无数据）'}`,
      }
    : null;
  const selfSuName = birthChart.shenDuMansion ? glSuChar(String(birthChart.shenDuMansion)) : '';
  const selfSuHost = birthChart.shenDuMansion
    ? {
        name: selfSuName,
        value: `${String(birthChart.shenDuMansion)} ${firstFinite(birthChart.shenDuDegree) !== null ? `${Number(birthChart.shenDuDegree).toFixed(2)}度` : '（度数暂无数据）'}`,
      }
    : null;

  const masterModeRaw = fields.lifeMasterMode ?? params.lifeMasterMode ?? display.lifeMasterMode;
  const masters = deriveGuolaoMasters(
    life,
    self,
    lifeSuHost?.name || '',
    birthYearStem,
    typeof masterModeRaw === 'string' ? masterModeRaw : undefined,
  );
  const useDu = masters.lifeMasterMode === 'du' || masters.lifeMasterMode === 'dudegrade';
  const masterItems: { label: string; value: string }[] = [];
  if (masters.lifeMasterStar) masterItems.push({ label: useDu ? '命主(度主)' : '命主(宫主)', value: masters.lifeMasterStar });
  if (masters.lifeMaster) masterItems.push({ label: '命宫宫主', value: masters.lifeMaster });
  if (masters.degMaster) masterItems.push({ label: '命度度主(宿主曜)', value: masters.degMaster });
  if (masters.bodyMaster) masterItems.push({ label: '身主(身宫宫主)', value: masters.bodyMaster });
  if (masters.mingStem && masters.mingPalaceZi) masterItems.push({ label: '命宫配干(五虎遁)', value: `${masters.mingStem}${masters.mingPalaceZi}` });
  if (masters.huayao) masterItems.push({ label: '生年化曜(A诀)', value: masters.huayao });

  const helperRows: { head: string; main: string; roles: [string, string, string, string] }[] = [];
  const duElem = masters.degMaster ? `${masters.degMaster}`.charAt(0) : '';
  const gongElem = masters.lifeMaster ? `${masters.lifeMaster}`.charAt(0) : '';
  const duRow = duElem ? lifeHelperRow(duElem) : null;
  const gongRow = gongElem ? lifeHelperRow(gongElem) : null;
  if (duRow) helperRows.push({ head: '度', main: duElem, roles: duRow });
  if (gongRow) helperRows.push({ head: '宫', main: gongElem, roles: gongRow });

  const birthNongli = asRecord(birthChart.nongli);
  const pillars = resolveBaziPillars(
    rootValue.baziText,
    value.baziText,
    asRecord(rootValue.nongli)?.bazi,
    asRecord(value.nongli)?.bazi,
    birthNongli?.bazi,
    birthChart.bazi,
    rootValue.bazi,
    value.bazi,
  );
  const weakSolid = pillars.length === 4 ? weakSolidPillars(pillars) : null;

  const anchorLife = asRecord(anchors.life);
  const lifeInput = firstFinite(anchorLife?.longitude, anchorLife?.lon, anchorLife?.ra, life?.longitude);
  const lifeRemainder = lifeInput === null ? null : lifeInput % 360;
  const rawLifeLon = lifeRemainder === null ? null : (lifeRemainder < 0 ? lifeRemainder + 360 : lifeRemainder);
  const lifeLon = rawLifeLon !== null && rootValue.guolaoSource === 'full-astrology' && !anchorLife
    ? Math.round(rawLifeLon * 10000) / 10000 : rawLifeLon;

  let limits: GuolaoLimitsInfo | null = null;
  if (lifeLon !== null && age !== null) {
    const childLimit = childAgeLimitYears(lifeLon, limitChildBase);
    const childSpan = childYearsSpan(lifeLon, limitChildBase);
    const fly = flyLimitBranches(lifeLon, Math.max(0, age - 1), childLimit);
    const span = limitDegreeSpan(lifeLon, age, childSpan);
    const childZhi = age <= childLimit ? childLimitBranch(lifeLon, age) : '';
    const smallZhi = smallLimitBranch(lifeLon, age);
    const birthLunarMonth = baziMonthNumber(rootValue, true)
      ?? (!birthNongli?.bazi ? lunarMonthOf(birthChart, rootValue, value, params) : null);
    const transitChartNongli = asRecord(asRecord(transitValue?.chart)?.nongli);
    const transitRootNongli = asRecord(transitValue?.nongli);
    const nowLunarMonth = baziMonthNumber(transitValue, true) ?? localTransitMonth(transitParams, params)
      ?? (!birthNongli?.bazi && !transitChartNongli?.bazi && !transitRootNongli?.bazi
        ? lunarMonthOf(transitParams, transitValue) : null);
    const monthZhi = birthLunarMonth !== null && nowLunarMonth !== null
      ? monthLimitBranch(lifeLon, age, birthLunarMonth, nowLunarMonth)
      : '';
    const flyText = fly.branches.length ? fly.branches.join('/') + (fly.halfYear ? '（各半年）' : '') : '';
    const items: { label: string; value: string; missing?: boolean }[] = [
      flyText
        ? { label: '飞限', value: flyText }
        : { label: '飞限', value: '暂无数据（超出飞限表岁数范围）', missing: true },
    ];
    if (childZhi) items.push({ label: '童限', value: childZhi });
    items.push({ label: '小限', value: smallZhi });
    items.push(
      monthZhi
        ? { label: '月限', value: monthZhi }
        : { label: '月限', value: '暂无数据（缺少农历月数据）', missing: true },
    );
    items.push({ label: '限度', value: formatLimitDegree(span.from) });
    items.push({ label: '至', value: formatLimitDegree(span.to) });
    limits = {
      age,
      transitYearText,
      fly: flyText,
      childZhi,
      small: smallZhi,
      monthZhi,
      spanFrom: formatLimitDegree(span.from),
      spanTo: formatLimitDegree(span.to),
      items,
    };
  }

  const requestedType = `${fields.minorLimitType ?? params.minorLimitType ?? display.minorLimitType ?? params.guolaoMinorLimitType ?? ''}`.trim();
  const limitType = requestedType === 'gudu' ? '' : requestedType;
  let runLaw: GuolaoRunLaw | null = null;
  if (birthYear !== null && !unsupportedBirth && !futureBirth) {
    if (limitType === '') {
      const boundary = String(fields.limitYearBoundary ?? params.limitYearBoundary ?? display.limitYearBoundary ?? params.guolaoLimitYearBoundary ?? 'gregorian');
      const basis = birthParts ? guolaoYearBasis({ ...params, date: birthDate, time: birthTime }, birthChart, boundary) : null;
      if (basis && lifeLon !== null) {
        let cursor = 1 + basis.frac;
        const spans = [childYearsSpan(lifeLon, limitChildBase), ...LIMIT_SEQ.slice(1)];
        const rows = spans.map((raw, i) => {
          const span = Math.max(0.5, raw || 0);
          const fromAge = Math.round(cursor);
          const toAge = Math.round(cursor + span) - 1;
          cursor += span;
          return {
            index: i + 1, palace: HOUSE_BRANCH[i], years: Math.round(span * 10) / 10,
            fromAge, toAge, fromYear: basis.year + fromAge - 1, toYear: basis.year + toAge - 1,
          };
        });
        const curIdx = age !== null ? rows.findIndex((r) => age >= r.fromAge && age <= r.toAge) : -1;
        runLaw = { type: '', rows, curIdx };
      }
    } else if (limitType === 'dongwei') {
      const sunLon = sunLongitudeOf(birthChart, params, birthChart, rootValue, value);
      if (sunLon !== null && life?.zi) {
        const dw = computeDongwei(sunLon % 30);
        const row = age !== null ? dw.rows.find((r) => age >= r.fromAge && age < r.toAge) : null;
        const curDiaodu = age !== null
          ? row?.diaodu.reduce<DongweiDiaoduPoint | null>(
              (best, point) => (point.age <= age + 1e-6 && (!best || point.age > best.age) ? point : best),
              null,
            ) ?? row?.diaodu[0] ?? null
          : null;
        runLaw = { type: 'dongwei', startAge: dw.startAge, rows: dw.rows, curDiaodu, age };
      }
    } else if (limitType === 'tong') {
      const sunLon = sunLongitudeOf(birthChart, params, birthChart, rootValue, value);
      if (sunLon !== null && life?.zi) {
        const baseRaw = fields.tongxianBase ?? params.tongxianBase ?? display.tongxianBase ?? params.guolaoTongxianBase ?? 'tong10';
        const tx = computeTongxian(sunLon, typeof baseRaw === 'string' ? baseRaw : 'tong10');
        const baseName = { tong10: '通行十年', gu9: '古九岁', xu11: '虚十一(早不过11)' }[tx.baseVariant];
        runLaw = { type: 'tong', baseName, palaces: tx.palaces, exitAge: tx.exitAge };
      }
    } else if (limitType === 'month') {
      const lunarMonth = baziMonthNumber(rootValue, false)
        ?? (!birthNongli?.bazi ? lunarMonthOf(birthChart, rootValue, value) : null);
      const yx = life?.zi && age !== null && lunarMonth !== null ? computeYuexian(life.zi, age, lunarMonth) : null;
      if (yx) runLaw = { type: 'month', bMonth: lunarMonth!, age: age!, palaceName: yx.palaceName, palaceZi: yx.palaceZi };
    } else if (limitType === 'minor') {
      const xx = life?.zi && age !== null ? computeXiaoxian(life.zi, age) : null;
      if (xx) runLaw = { type: 'minor', age: age!, palaceName: xx.palaceName, palaceZi: xx.palaceZi };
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
