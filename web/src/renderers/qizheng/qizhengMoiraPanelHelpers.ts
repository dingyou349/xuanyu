import { buildKinAstroSnapshotText, buildQizhengkinSections } from '../../ai/original/eastern';
import { coordinateMinutes } from '../../ai/mountSourceValidation';
import {
  findMoiraObject,
  moiraDisplayCoordinate,
  moiraDisplayPosition,
} from './qizhengAspects';
import {
  MOIRA_PLANET_DEFS,
  TWELVE_SIGNS,
  starCombust,
  starDignityStatuses,
  starMotionState,
  type PlanetDef,
} from './qizhengConstants';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import {
  qizhengLunarText,
  qizhengReportStar,
  qizhengSunTimes,
  qizhengTrueSolarText,
} from './qizhengLocalDerived';
import {
  mansionAtLongitude,
  reportStarText,
  stellarTableOf,
  sunriseText,
  sunsetText,
} from './qizhengMoiraTables';
import { asFiniteNumber, asNormDegree, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord } from './qizhengTypes';
import { apparentSolarText, lunarText, pickDeepValue } from './qizhengWheelCaptions';

export type QiZhengTab =
  | 'overview'
  | 'stars'
  | 'palace'
  | 'gods'
  | 'limits'
  | 'judgment'
  | 'transit'
  | 'mansions'
  | 'pattern'
  | 'aspects'
  | 'ancient'
  | 'election'
  | 'pick';

export type QiZhengTabGroupKey =
  | 'pick'
  | 'overviewGroup'
  | 'limitsGroup'
  | 'patternGroup'
  | 'godsGroup'
  | 'ancientGroup';

export interface QiZhengTabGroupDef {
  key: QiZhengTabGroupKey;
  label: string;
  items: Array<{ value: QiZhengTab; label: string }>;
}

export const QIZHENG_TAB_GROUPS: QiZhengTabGroupDef[] = [
  { key: 'overviewGroup', label: '总览星度', items: [{ value: 'overview', label: '概览' }, { value: 'stars', label: '星度' }] },
  { key: 'limitsGroup', label: '宫限流年', items: [{ value: 'limits', label: '年限' }, { value: 'palace', label: '宫限' }, { value: 'transit', label: '流时' }] },
  { key: 'patternGroup', label: '格局相位', items: [{ value: 'pattern', label: '格局' }, { value: 'aspects', label: '相位' }] },
  { key: 'godsGroup', label: '神煞宿度', items: [{ value: 'gods', label: '神煞' }, { value: 'mansions', label: '宿度' }] },
  { key: 'ancientGroup', label: '古历择日', items: [{ value: 'ancient', label: '古历' }, { value: 'election', label: '择日判据' }, { value: 'judgment', label: '断语' }] },
];

export interface MoiraNatalPlanetItem {
  def: PlanetDef;
  lon: number | null;
  displayDegree: number | null;
  coordinate: string | null;
  zhi: string | null;
  dignity: string;
  motion: string;
  speed: number | null;
  house: string | null;
  mansion: string | null;
}

export interface MoiraTransitPlanetItem {
  id: string;
  label: string;
  lon: number | null;
  displayDegree: number | null;
  coordinate: string | null;
  mansion: string;
}

export interface MoiraHuayaoInfo {
  stem: string;
  star: string;
  fullName: string;
  zhi: string | null;
}

export interface MoiraContractSections {
  dasha: QizhengRecord | null;
  dashaPeriods: QizhengRecord[];
  transit: QizhengRecord | null;
  transitPlanets: QizhengRecord[];
  electional: QizhengRecord | null;
  ratedDates: QizhengRecord[];
  zhangguo: QizhengRecord | null;
  readings: QizhengRecord[];
  patternGroups: Array<[string, QizhengRecord[]]>;
  shenshaItems: unknown[];
  shenshaBranchMap: Record<string, unknown[]>;
  mansions: QizhengRecord[];
  fallback: QizhengRecord | null;
}

export interface MoiraOverviewMeta {
  baziText: string;
  lunarDisplay: string;
  trueSolar: string;
  solarTimeText: string;
  geoText: string;
  reportStar: string;
  sunriseTextValue: string;
  sunsetTextValue: string;
}

export function asRecordList(value: unknown): QizhengRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is QizhengRecord => item !== null && typeof item === 'object' && !Array.isArray(item));
}

export function firstText(...values: unknown[]): string {
  for (const v of values) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') continue;
    const s = `${v}`.trim();
    if (s) return s;
  }
  return '';
}

export function contractValueText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '暂无数据';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.length ? value.map(contractValueText).join('、') : '暂无数据';
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** 非契约路径沿用快照构建器；缺少真实星曜时不生成内容。 */
export function qizhengkinNatalSnapshot(result: unknown): string {
  try {
    const pan = buildQizhengkinSections(result);
    const text = pan ? buildKinAstroSnapshotText(pan) : '';
    return text && !/^暂无 kinastro 数据$/.test(text.trim()) ? text : '';
  } catch {
    return '';
  }
}

export function buildMoiraTransitPlanets(
  transitNatal: QizhengRecord | null,
  transitValue: unknown,
  fullSource: boolean,
  stellar: Array<[string, number]>,
  params: QizhengParams | QizhengRecord | null | undefined,
): MoiraTransitPlanetItem[] {
  const tvRec = asRecord(transitValue);
  const tvChart = asRecord(tvRec?.chart) as QizhengChartData | null;
  const raw = fullSource ? tvChart?.objects : transitNatal?.planets;
  if (!Array.isArray(raw)) return [];
  const fixed = tvChart?.fixedStarSu28;
  const transitStellar =
    fullSource &&
    Array.isArray(fixed) &&
    fixed.length === 28 &&
    fixed.every((star) => {
      const s = asRecord(star);
      return !!s?.name && asFiniteNumber(s.ra) !== null;
    })
      ? stellarTableOf(tvChart)
      : [];

  const list: Array<{ def: PlanetDef | null; item: QizhengRecord }> = fullSource
    ? MOIRA_PLANET_DEFS.flatMap((def) => {
        const found = asRecord(findMoiraObject(raw, def));
        return found ? [{ def, item: found }] : [];
      })
    : raw.flatMap((entry) => {
        const item = asRecord(entry);
        return item ? [{ def: null, item }] : [];
      });

  return list.map(({ item, def }) => {
    const lonRaw = item.longitude ?? item.lon ?? (fullSource ? undefined : item.ra);
    const safeLon = asNormDegree(lonRaw);
    const degree = fullSource ? (moiraDisplayPosition(item, tvChart, params)?.degree ?? null) : safeLon;
    const coordinate = fullSource ? moiraDisplayCoordinate(item, tvChart, params) : '黄经';
    const at =
      degree == null || (fullSource && !transitStellar.length)
        ? null
        : mansionAtLongitude(degree, fullSource ? transitStellar : stellar);
    return {
      id: firstText(def?.id, item.id, item.label, item.name) || '—',
      label: firstText(def?.fullName, item.label, item.name, item.id) || '—',
      lon: safeLon,
      displayDegree: degree,
      coordinate,
      mansion:
        typeof item.mansion === 'string'
          ? item.mansion
          : at
            ? `${at.name}宿 ${at.degree.toFixed(1)}°`
            : '暂无数据',
    };
  });
}

export function buildMoiraNatalPlanets(
  natalChart: QizhengRecord,
  rootValue: QizhengRecord | null,
  stellar: Array<[string, number]>,
  fullSource: boolean,
  contractPan: QizhengRecord | null,
  params: QizhengParams | QizhengRecord | null | undefined,
): MoiraNatalPlanetItem[] {
  const natalQz = asRecord(natalChart.qizheng);
  const rootQz = asRecord(rootValue?.qizheng);
  const raw =
    natalChart.objects ??
    natalChart.planets ??
    natalQz?.planets ??
    rootQz?.planets ??
    rootValue?.planets ??
    [];
  const sourceObj: Record<string, QizhengRecord> = {};
  if (Array.isArray(raw)) {
    raw.forEach((entry) => {
      const cur = asRecord(entry);
      if (!cur) return;
      if (typeof cur.id === 'string' && cur.id) sourceObj[cur.id] = cur;
      if (typeof cur.name === 'string' && cur.name) sourceObj[cur.name] = cur;
      if (typeof cur.label === 'string' && cur.label) sourceObj[cur.label] = cur;
      if (typeof cur.fullName === 'string' && cur.fullName) sourceObj[cur.fullName] = cur;
    });
  } else {
    const rawObj = asRecord(raw);
    if (rawObj) {
      Object.entries(rawObj).forEach(([k, v]) => {
        const rec = asRecord(v);
        if (rec) sourceObj[k] = rec;
      });
    }
  }

  const sunFound = sourceObj.Sun || sourceObj['日'] || sourceObj['太阳'];
  const sunLonRaw = sunFound?.longitude ?? sunFound?.lon ?? sunFound?.ra;
  const sunLon = fullSource
    ? (moiraDisplayPosition(sunFound, natalChart, params)?.degree ?? null)
    : asFiniteNumber(sunLonRaw);

  return MOIRA_PLANET_DEFS.map((def) => {
    const found =
      (fullSource && Array.isArray(raw) ? asRecord(findMoiraObject(raw, def)) : null) ||
      sourceObj[def.id] ||
      sourceObj[def.label] ||
      sourceObj[def.fullName] ||
      null;
    const lon = asNormDegree(found?.longitude ?? found?.lon);
    const displayDegree = fullSource ? (moiraDisplayPosition(found, natalChart, params)?.degree ?? null) : lon;
    const coordinate = fullSource ? moiraDisplayCoordinate(found, natalChart, params) : '黄经';
    const zhi = displayDegree === null ? null : TWELVE_SIGNS[(Math.floor(displayDegree / 30) + 11) % 12] || null;
    const foundDignity = typeof found?.dignity === 'string' ? found.dignity : '';
    const dignity =
      foundDignity || (contractPan ? '' : fullSource && zhi ? starDignityStatuses(def.label, zhi)[0] || '' : '');
    const speed = asFiniteNumber(found?.speed ?? found?.dailySpeed ?? found?.lonspeed);
    const explicitMotion =
      !speed && def.type !== 'angle' && typeof found?.motion === 'string' ? found.motion.replace(/行$/, '') : '';
    const motion =
      speed !== null
        ? starMotionState(def.label, speed, starCombust(def.label, displayDegree ?? undefined, sunLon ?? undefined))
        : found
          ? explicitMotion || starMotionState(def.label, undefined)
          : '';
    const mansion =
      typeof found?.mansion === 'string'
        ? found.mansion
        : displayDegree == null || (fullSource && !stellar.length)
          ? null
          : (() => {
              const at = mansionAtLongitude(displayDegree, stellar);
              return at ? `${at.name}宿 ${at.degree.toFixed(1)}°` : null;
            })();
    return {
      def,
      lon,
      displayDegree,
      coordinate,
      zhi,
      dignity,
      motion,
      speed,
      house: displayDegree === null ? null : `${(Math.floor(displayDegree / 30) % 12) + 1}宫`,
      mansion,
    };
  });
}

export function buildMoiraPatternRoot(
  moiraChart: unknown,
  fullSource: boolean,
  params: QizhengParams | QizhengRecord | null | undefined,
): QizhengRecord | null {
  const mc = asRecord(moiraChart);
  if (!mc) return null;
  const objects = Array.isArray(mc.objects) ? mc.objects : [];
  const ascObj = objects.map((entry) => asRecord(entry)).find((item) => item?.id === 'Asc') ?? null;
  const lifeObj = objects.map((entry) => asRecord(entry)).find((item) => item?.id === 'LifeMasterDeg74') ?? null;
  const asc = fullSource ? moiraDisplayPosition(ascObj, mc, params)?.degree : asFiniteNumber(ascObj?.lon);
  const lifeLon = fullSource
    ? guolaoLifeCoordinates(mc, params).display
    : asFiniteNumber(lifeObj?.lon ?? ascObj?.lon);
  return {
    ...mc,
    ...(asc !== null && asc !== undefined && Number.isFinite(asc) ? { ascendant: asc } : {}),
    ...(lifeLon !== null && Number.isFinite(lifeLon) ? { liming: lifeLon } : {}),
  };
}

export function extractContractSections(
  contractQz: QizhengRecord | null,
  contractMeta: QizhengRecord | null,
): MoiraContractSections {
  const dasha = asRecord(contractQz?.dasha);
  const transit = asRecord(contractQz?.transit);
  const electional = asRecord(contractQz?.electional);
  const zhangguo = asRecord(contractQz?.zhangguo);
  const shensha = asRecord(contractQz?.shensha);
  const patternsByCategory = asRecord(zhangguo?.patternsByCategory);
  const patternGroups: Array<[string, QizhengRecord[]]> = patternsByCategory
    ? Object.entries(patternsByCategory).map(([cat, list]) => [cat, asRecordList(list)])
    : [];
  const rawBranchMap = asRecord(shensha?.branchMap);
  const shenshaBranchMap: Record<string, unknown[]> = {};
  if (rawBranchMap) {
    Object.entries(rawBranchMap).forEach(([branch, list]) => {
      shenshaBranchMap[branch] = Array.isArray(list) ? list : [];
    });
  }
  return {
    dasha,
    dashaPeriods: asRecordList(dasha?.periods),
    transit,
    transitPlanets: asRecordList(transit?.planets),
    electional,
    ratedDates: asRecordList(electional?.ratedDates),
    zhangguo,
    readings: asRecordList(zhangguo?.readings),
    patternGroups,
    shenshaItems: Array.isArray(shensha?.items) ? shensha.items : [],
    shenshaBranchMap,
    mansions: asRecordList(contractQz?.mansions),
    fallback: contractMeta && contractMeta.mode && contractMeta.mode !== 'contract' ? contractMeta : null,
  };
}

export function buildOverviewMeta(
  rootValue: QizhengRecord | null,
  natalChart: QizhengRecord,
  params: QizhengParams | QizhengRecord | null | undefined,
  pillars: string[],
  fullSource: boolean,
  localSun: ReturnType<typeof qizhengSunTimes>,
): MoiraOverviewMeta {
  const pRec = asRecord(params);
  const baziText = firstText(pickDeepValue(rootValue, ['baziText', 'bazi_text', 'baziGanZhi']), pillars.join(' '));
  const lunarDisplay = firstText(
    pickDeepValue(rootValue, ['lunarText', 'nongliText', 'lunar']),
    lunarText(rootValue, natalChart),
    qizhengLunarText(params),
  );
  const trueSolar = apparentSolarText(rootValue || {}, natalChart) || qizhengTrueSolarText(params);
  const solarTimeText = firstText(pRec?.date ? `${pRec.date} ${pRec.time || ''}` : '');
  const geoLon = coordinateMinutes(pRec?.longitude ?? pRec?.lon, 'lon');
  const geoLat = coordinateMinutes(pRec?.latitude ?? pRec?.lat, 'lat');
  const axis = (minutes: number, positive: string, negative: string) =>
    `${(Math.abs(minutes) / 60).toFixed(2)}°${minutes < 0 ? negative : positive}`;
  const geoText = geoLon !== null && geoLat !== null ? `${axis(geoLon, 'E', 'W')} · ${axis(geoLat, 'N', 'S')}` : '';
  const timerStar =
    MOIRA_PLANET_DEFS.find((item) => item.id === natalChart.timerStar)?.fullName ||
    (typeof natalChart.timerStar === 'string' ? natalChart.timerStar : '');
  const reportStar =
    firstText(reportStarText(rootValue, natalChart), timerStar) || (fullSource ? '' : qizhengReportStar(params, localSun));
  const sunriseTextValue = firstText(sunriseText(rootValue, natalChart)) || (fullSource ? '' : localSun.sunrise);
  const sunsetTextValue = firstText(sunsetText(rootValue, natalChart)) || (fullSource ? '' : localSun.sunset);
  return {
    baziText,
    lunarDisplay,
    trueSolar,
    solarTimeText,
    geoText,
    reportStar,
    sunriseTextValue,
    sunsetTextValue,
  };
}
