import type { TimePlaceValue } from '../../components/time/TimePlaceControls';
import {
  evaluateQizhengMoiraPatterns,
  type QizhengPatternResult,
} from '../../platform/qizheng/qizhengMoiraRules';
import { chartZoneCurrentCivil } from '../shared/civilTime';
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
} from './qizhengConstants';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import { isQizhengUnknownGender } from './qizhengGlobalSettings';
import { mansionAtLongitude } from './qizhengMoiraTables';
import type { MoiraNatalPlanetItem } from './qizhengMoiraPanelHelpers';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import { asFiniteNumber, asNormDegree, asRecord } from './qizhengRecordHelpers';
import type { QizhengRecord } from './qizhengTypes';

export const QIZHENG_PLANET_ALIASES: ReadonlyArray<{ id: string; tokens: readonly string[] }> = [
  { id: 'Sun', tokens: ['太阳', '日', 'sun'] },
  { id: 'Moon', tokens: ['月亮', '太阴', '月', 'moon'] },
  { id: 'Mercury', tokens: ['水星', '水', 'mercury'] },
  { id: 'Venus', tokens: ['金星', '金', 'venus'] },
  { id: 'Mars', tokens: ['火星', '火', 'mars'] },
  { id: 'Jupiter', tokens: ['木星', '木', 'jupiter'] },
  { id: 'Saturn', tokens: ['土星', '土', 'saturn'] },
  { id: 'North Node', tokens: ['罗睺', '北交点', 'rahu', 'north node'] },
  { id: 'South Node', tokens: ['计都', '南交点', 'ketu', 'south node'] },
  { id: 'ZiQi', tokens: ['紫气', 'ziqi'] },
  { id: 'YueBei', tokens: ['月孛', '月悖', 'yuebei'] },
];

export const QIZHENG_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;

export function qizhengFieldsFromParams(params: unknown): QizhengRecord {
  const p = asRecord(params) || {};
  const opts = asRecord(p.options) || {};
  const initial: QizhengRecord = { ...opts, ...p };
  const gender = initial.gender;
  const female =
    gender === 0 ||
    gender === false ||
    ['0', 'female', '女', '坤造'].includes(String(gender).toLowerCase());
  const unknownGender = isQizhengUnknownGender(gender);
  const plateVal = typeof initial.plate === 'string' && ['tian', 'ren'].includes(initial.plate) ? initial.plate : 'di';
  return {
    date: initial.date ?? '',
    time: initial.time ?? '',
    zone: initial.zone ?? '',
    cityName: initial.cityName || initial.place || initial.pos || '',
    longitude: initial.longitude ?? initial.lon ?? '',
    latitude: initial.latitude ?? initial.lat ?? '',
    ad: initial.ad,
    after23NewDay: initial.after23NewDay,
    lateZiHourUseNextDay: initial.lateZiHourUseNextDay,
    gender: unknownGender ? -1 : female ? 0 : 1,
    doubingSu28: initial.doubingSu28 ?? 0,
    guolaoAyanamsa: initial.guolaoAyanamsa ?? '',
    guolaoLifeMode: initial.guolaoLifeMode || 'asc',
    guolaoNodeMode: initial.guolaoNodeMode || 'north_ketu',
    guolaoTrueSolarTime: initial.guolaoTrueSolarTime || 'true',
    guolaoNodeType: initial.guolaoNodeType || 'mean',
    guolaoLilithType: initial.guolaoLilithType || 'mean',
    guolaoBodyMode: initial.guolaoBodyMode || 'taiyin',
    guolaoTuibianMethod: initial.guolaoTuibianMethod || 'jiyuan',
    guolaoGufaPrecess: Number(initial.guolaoGufaPrecess ?? 0),
    guolaoEqTropicalAnchor: initial.guolaoEqTropicalAnchor || 'dongzhi',
    lifeMasterMode: initial.lifeMasterMode || 'gong',
    minorLimitType: initial.minorLimitType || '',
    tongxianBase: initial.tongxianBase || 'tong10',
    limitChildBase: initial.limitChildBase ?? 9,
    limitYearBoundary: initial.limitYearBoundary || 'gregorian',
    hsys: typeof initial.hsys === 'string' && /^[A-Z]$/.test(initial.hsys) ? initial.hsys : 'P',
    chartStyle: initial.chartStyle || 'moira',
    classicShape: initial.classicShape === 'circle' ? 'circle' : 'square',
    eleLifeMode: initial.eleLifeMode || 'sunrise',
    eleLifeCustomTime: initial.eleLifeCustomTime || '12:00:00',
    dynMode: initial.dynMode === 'quick' ? 'quick' : 'horizon',
    degreeDisplay: initial.degreeDisplay === 'zodiac' ? 'zodiac' : 'mountain',
    ziZheng: initial.ziZheng === 'magnetic' ? 'magnetic' : 'true',
    plate: plateVal,
    wuxing: initial.wuxing === 'combo' ? 'combo' : 'main',
    zuoShanDeg: initial.zuoShanDeg ?? 0,
    alignNorth: initial.alignNorth !== false,
    adjNorth: initial.adjNorth !== false,
    magShiftManual: initial.magShiftManual ?? 0,
    transitMode: initial.transitMode,
    transitDate: initial.transitDate,
    qizhengKinCurrentYear: initial.qizhengKinCurrentYear,
    qizhengKinTransitMode: initial.qizhengKinTransitMode,
    qizhengKinTransitDate: initial.qizhengKinTransitDate,
    qizhengKinTransitTime: initial.qizhengKinTransitTime,
    qizhengKinElectionalStartDate: initial.qizhengKinElectionalStartDate,
    qizhengKinElectionalCriteria: initial.qizhengKinElectionalCriteria,
    qizhengKinElectionalDays: initial.qizhengKinElectionalDays,
  };
}

export function birthTimePlaceValue(source: QizhengRecord | TimePlaceValue): TimePlaceValue {
  const rec = source as QizhengRecord;
  const lat = rec.latitude;
  const lon = rec.longitude;
  return {
    date: typeof rec.date === 'string' ? rec.date : '',
    time: typeof rec.time === 'string' ? rec.time : '',
    zone: typeof rec.zone === 'string' ? rec.zone : '',
    latitude: typeof lat === 'number' || typeof lat === 'string' ? lat : undefined,
    longitude: typeof lon === 'number' || typeof lon === 'string' ? lon : undefined,
    cityName: typeof rec.cityName === 'string' ? rec.cityName : '',
  };
}

export function currentTransitMoment(zone: unknown): { date: string; time: string; zone: string } {
  const transitZone = String(zone || '+00:00');
  try {
    return { ...chartZoneCurrentCivil(new Date(), transitZone), zone: transitZone };
  } catch {
    return { ...chartZoneCurrentCivil(new Date(), '+00:00'), zone: '+00:00' };
  }
}

export function buildStudioNatalPlanets(
  qzChart: QizhengRecord,
  rootValue: QizhengRecord,
  natalStellar: Array<[string, number]>,
  usingFull: boolean,
  fields: QizhengRecord,
  contractQz: QizhengRecord | null,
): MoiraNatalPlanetItem[] {
  const rootQz = asRecord(rootValue.qizheng);
  const raw = qzChart.objects ?? qzChart.planets ?? rootQz?.planets ?? rootValue.planets ?? [];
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
  }
  const sunFound = sourceObj.Sun || sourceObj['日'] || sourceObj['太阳'];
  const sunLon = usingFull
    ? (moiraDisplayPosition(sunFound, qzChart, fields)?.degree ?? null)
    : asFiniteNumber(sunFound?.longitude ?? sunFound?.lon ?? sunFound?.ra);

  return MOIRA_PLANET_DEFS.map((def) => {
    const found =
      (usingFull && Array.isArray(raw) ? asRecord(findMoiraObject(raw, def)) : null) ||
      sourceObj[def.id] ||
      sourceObj[def.label] ||
      sourceObj[def.fullName] ||
      null;
    const lon = asNormDegree(found?.longitude ?? found?.lon);
    const displayDegree = usingFull ? (moiraDisplayPosition(found, qzChart, fields)?.degree ?? null) : lon;
    const coordinate = usingFull ? moiraDisplayCoordinate(found, qzChart, fields) : '黄经';
    const zhi = displayDegree === null ? null : TWELVE_SIGNS[(Math.floor(displayDegree / 30) + 11) % 12] || null;
    const dignityList = zhi ? starDignityStatuses(def.label, zhi) : [];
    const foundDignity = typeof found?.dignity === 'string' ? found.dignity : '';
    const dignity = foundDignity || (contractQz ? '' : dignityList[0]) || '';
    const speed = asFiniteNumber(found?.speed ?? found?.dailySpeed ?? found?.lonspeed);
    const motion =
      speed !== null
        ? starMotionState(def.label, speed, starCombust(def.label, displayDegree ?? undefined, sunLon ?? undefined))
        : found
          ? starMotionState(def.label, undefined)
          : '';
    const mansion =
      typeof found?.mansion === 'string'
        ? found.mansion
        : typeof found?.mansionText === 'string'
          ? found.mansionText
          : displayDegree == null || (usingFull && !natalStellar.length)
            ? null
            : (() => {
                const at = mansionAtLongitude(displayDegree, natalStellar);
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

export function buildStudioPatternResult(
  qzChart: QizhengRecord,
  rootValue: QizhengRecord,
  fields: QizhengRecord,
  contractQz: QizhengRecord | null,
  usingFull: boolean,
): QizhengPatternResult {
  const rootQz = asRecord(rootValue.qizheng);
  const objects = Array.isArray(qzChart.objects) ? qzChart.objects : [];
  const ascObj = objects.map((entry) => asRecord(entry)).find((o) => o?.id === 'Asc') ?? null;
  const planets = qzChart.objects ?? qzChart.planets ?? rootQz?.planets ?? rootValue.planets;
  const houses = qzChart.houses ?? rootQz?.houses;
  return evaluateQizhengMoiraPatterns({
    chart: {
      ...qzChart,
      ...(usingFull
        ? {
            ascendant: moiraDisplayPosition(ascObj, qzChart, fields)?.degree,
            liming: guolaoLifeCoordinates(qzChart, fields).display,
          }
        : {}),
      mansions: rootQz?.mansions ?? qzChart.mansions,
    },
    planets: Array.isArray(planets) ? planets : undefined,
    houses: Array.isArray(houses) ? houses : undefined,
    params: {
      date: typeof fields.date === 'string' ? fields.date : undefined,
      time: typeof fields.time === 'string' ? fields.time : undefined,
      guolaoLifeMode: typeof fields.guolaoLifeMode === 'string' ? fields.guolaoLifeMode : undefined,
      guolaoBodyMode: typeof fields.guolaoBodyMode === 'string' ? fields.guolaoBodyMode : undefined,
    },
    shensha: contractQz?.shensha,
    bazi: rootQz?.bazi,
  });
}

export function resolveStudioAnchorTarget(
  anchor: { entityKey?: string; highlightText?: string; label?: string },
  natalPlanets: MoiraNatalPlanetItem[],
  qzChart: QizhengRecord,
): { target: QiZhengSelectedTarget | null; token?: string } {
  const hint = `${anchor.entityKey ?? ''} ${anchor.highlightText ?? ''} ${anchor.label ?? ''}`;
  const lower = hint.toLowerCase();
  const matchedAlias = QIZHENG_PLANET_ALIASES.find((entry) =>
    entry.tokens.some((t) => (t.length === 1 ? hint.includes(t) : lower.includes(t))),
  );
  if (matchedAlias) {
    const planet = natalPlanets.find(
      (p) =>
        p.def.id === matchedAlias.id ||
        p.def.label === matchedAlias.id ||
        p.def.fullName.includes(matchedAlias.tokens[0]),
    );
    return {
      token: matchedAlias.tokens[0],
      target: planet
        ? {
            kind: 'planet',
            id: planet.def.id,
            label: planet.def.label,
            fullName: planet.def.fullName,
            degree: planet.displayDegree,
            coordinate: planet.coordinate ?? undefined,
            branch: planet.zhi,
            mansion: planet.mansion,
            dignity: planet.dignity,
            motion: planet.motion,
            speed: planet.speed,
          }
        : null,
    };
  }
  const matchedBranch = QIZHENG_BRANCHES.find((b) => hint.includes(b));
  if (matchedBranch) {
    const houses = Array.isArray(qzChart.houses) ? qzChart.houses : [];
    const houseObj = houses
      .map((entry) => asRecord(entry))
      .find((h) => String(h?.branch || h?.zhi || h?.sign || '').includes(matchedBranch));
    return {
      target: {
        kind: 'palace',
        branch: matchedBranch,
        houseName: typeof houseObj?.name === 'string' && houseObj.name ? houseObj.name : `${matchedBranch}宫`,
      },
    };
  }
  return { target: null };
}
