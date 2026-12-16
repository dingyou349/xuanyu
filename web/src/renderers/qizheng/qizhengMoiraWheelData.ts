import {
  findMoiraObject,
  moiraDisplayCoordinate,
  moiraDisplayPosition,
  moiraObjectPool,
} from './qizhengAspects';
import {
  HOUSE_BRANCH,
  MOIRA_PLANET_DEFS,
  MOIRA_TRANSIT_GOD_ORDER,
  TWELVE_SIGNS,
  starDignityStatuses,
} from './qizhengConstants';
import { resolveRingShifts } from './electionCore';
import { guolaoLifeCoordinates } from './qizhengFullChart';
import { deriveGuolaoMasters, mansionStartLon, resolveBranchShensha } from './qizhengMoiraTables';
import {
  STEM_BRANCHES,
  limitAgeOffset,
  limitSegments,
  shortPalaceName,
  type DashaCell,
  type DashaRingModel,
  type MoiraFixedStar,
  type MoiraPlanetItem,
} from './qizhengMoiraWheelModel';
import { asBodyList, asFiniteNumber, asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord, QizhengRootResult } from './qizhengTypes';
import { normDeg as norm } from './qizhengWheelCaptions';

export function resolveMoiraLifeDegree(
  rawChart: QizhengChartData,
  root: QizhengRecord,
  contractQz: QizhengRecord | null,
  stars: MoiraFixedStar[],
  params?: QizhengParams | QizhengRecord,
): number | null {
  if (root.guolaoSource === 'full-astrology') return guolaoLifeCoordinates(rawChart, params).display;
  const rootChart = asRecord(root.chart);
  const objs = asBodyList(rawChart.objects ?? rootChart?.objects);
  const obj = objs.find(
    (o) => o.id === 'LifeMasterDeg74' || o.id === 'Asc' || o.label === '升' || o.name === '命度上升',
  );
  const fromObj = asFiniteNumber(obj?.lon ?? obj?.ra ?? obj?.longitude);
  if (fromObj !== null) return norm(fromObj);
  const rawInnerChart = asRecord(rawChart.chart);
  const qzChart = asRecord(contractQz?.chart);
  const direct = asFiniteNumber(
    rawChart.liming ??
      rawChart.ascendant ??
      rawChart.ascendantDeg ??
      rawChart.lifeLongitude ??
      rawInnerChart?.liming ??
      rawInnerChart?.ascendant ??
      root.liming ??
      rootChart?.liming ??
      qzChart?.liming ??
      rootChart?.ascendant ??
      qzChart?.ascendant,
  );
  if (direct !== null) return norm(direct);
  const mansion = rawChart.mingDuMansion ?? rootChart?.mingDuMansion;
  const deg = asFiniteNumber(rawChart.mingDuDegree ?? rootChart?.mingDuDegree);
  if (mansion) {
    const start = mansionStartLon(
      mansion,
      stars.map((s) => [s.name, Number(s.ra)] as [string, number]),
    );
    if (start !== null) return norm(start + (deg ?? 0));
  }
  return null;
}

export function buildOrderedTransitGods(
  transitGods: Record<string, string[]> | undefined,
  tvRec: QizhengRecord | null,
  contractQz: QizhengRecord | null,
): Record<string, string[]> {
  const tvChart = asRecord(tvRec?.chart);
  const raw =
    transitGods ??
    resolveBranchShensha(
      tvRec?.shensha,
      tvChart?.shensha,
      tvChart?.nongli,
      tvRec?.nongli,
      contractQz?.transitShensha,
      asRecord(contractQz?.transit)?.shensha,
    );
  const rank = new Map(MOIRA_TRANSIT_GOD_ORDER.map((name, idx) => [name, idx]));
  const ordered: Record<string, string[]> = {};
  Object.keys(raw).forEach((zi) => {
    ordered[zi] = raw[zi].toSorted((a, b) => {
      const ra = rank.has(a) ? (rank.get(a) as number) : 999;
      const rb = rank.has(b) ? (rank.get(b) as number) : 999;
      return ra - rb || a.localeCompare(b, 'zh-Hans-CN');
    });
  });
  return ordered;
}

export function buildGodCategoryMap(contractQz: QizhengRecord | null): Record<string, string> {
  const map: Record<string, string> = {};
  const items = asRecord(contractQz?.shensha)?.items;
  if (Array.isArray(items)) {
    items.forEach((rawItem) => {
      const item = asRecord(rawItem);
      const name = `${item?.name ?? ''}`.trim();
      const category = `${item?.category ?? ''}`.trim();
      if (name && category) map[name] = category;
    });
  }
  return map;
}

export function buildContractHouseMap(
  contractHouseList: unknown[] | null,
  contractQz: QizhengRecord | null,
): Record<string, { name: string; number: string }> {
  const map: Record<string, { name: string; number: string }> = {};
  (contractHouseList || []).forEach((rawHouse, idx) => {
    const house = asRecord(rawHouse);
    const branch = `${house?.branchName ?? ''}`.trim();
    const name = shortPalaceName(house?.name);
    if (!branch || !name) return;
    const index = asFiniteNumber(house?.index) ?? idx;
    map[branch] = { name, number: `${index + 1}` };
  });
  const periods = asRecord(contractQz?.dasha)?.periods;
  if (Array.isArray(periods)) {
    periods.forEach((rawPeriod, idx) => {
      const period = asRecord(rawPeriod);
      const branch = `${period?.branch_name ?? ''}`.trim();
      const name = `${period?.palace_name ?? ''}`.trim();
      if (!branch || !name || map[branch]) return;
      const index = asFiniteNumber(period?.palace_index) ?? idx;
      map[branch] = { name, number: `${index + 1}` };
    });
  }
  return map;
}

export function buildMoiraLifeMasters(
  rawChart: QizhengChartData,
  contractQz: QizhengRecord | null,
  birthYear: number | null,
  lifeXiuName: string,
  contractHouseList: unknown[] | null,
) {
  const baziYear = `${asRecord(contractQz?.bazi)?.year_pillar ?? ''}`.trim();
  const yearStem = baziYear
    ? baziYear.slice(0, 1)
    : birthYear !== null
      ? STEM_BRANCHES[((birthYear - 1984) % 60 + 60) % 60]?.slice(0, 1) || ''
      : '';
  const firstHouseBranch = asRecord(contractHouseList?.[0])?.branchName;
  const lifePalace =
    `${rawChart.mingGongBranchName ?? ''}`.trim() ||
    (firstHouseBranch ? `${String(firstHouseBranch)}`.trim() : '');
  const bodyPalace = `${rawChart.bodyGongBranchName ?? rawChart.shenGongBranchName ?? ''}`.trim();
  const derived = deriveGuolaoMasters(
    lifePalace ? { zi: lifePalace } : null,
    bodyPalace ? { zi: bodyPalace } : null,
    lifeXiuName,
    yearStem,
  );
  const qzChart = asRecord(contractQz?.chart);
  return {
    lifeMaster: `${rawChart.lifeMaster ?? qzChart?.lifeMaster ?? derived.lifeMaster ?? ''}`.trim(),
    bodyMaster: `${rawChart.bodyMaster ?? qzChart?.bodyMaster ?? derived.bodyMaster ?? ''}`.trim(),
    degMaster: `${rawChart.degMaster ?? qzChart?.degMaster ?? derived.degMaster ?? ''}`.trim(),
  };
}

export function buildMoiraWheelBirthPlanets(
  rawChart: QizhengChartData,
  rootValue: QizhengRootResult | QizhengRecord | null | undefined,
  hiddenPlanets: string[] | undefined,
  contractQz: QizhengRecord | null,
  params?: QizhengParams | QizhengRecord,
): MoiraPlanetItem[] {
  const pool = moiraObjectPool(rawChart, rootValue);
  const hidden = new Set(hiddenPlanets || []);
  const items = MOIRA_PLANET_DEFS.flatMap((def, order) => {
    if (hidden.has(def.label)) return [];
    const found = findMoiraObject(pool, def);
    if (!found) return [];
    const position = moiraDisplayPosition(found, rawChart, params);
    if (!position) return [];
    const longitude = asFiniteNumber(found.lon ?? found.longitude);
    const normLon = longitude === null ? null : norm(longitude);
    const zhi = normLon === null ? '' : TWELVE_SIGNS[(Math.floor(normLon / 30) + 11) % 12] || '';
    const dignity = String(
      found.dignity || (contractQz ? '' : zhi ? starDignityStatuses(def.label, zhi)[0] : '') || '',
    );
    return [{
      ...def,
      order,
      obj: found,
      degree: position.degree,
      labelDegree: position.degree,
      coordinate: moiraDisplayCoordinate(found, rawChart, params),
      speed: position.speed,
      retrograde: found.retrograde === true || `${found.status ?? found.motion ?? ''}`.includes('逆'),
      dignity,
    }];
  });
  const shifted = resolveRingShifts(items.map((it) => it.degree), 9.5);
  return items.map((it, idx) => ({ ...it, labelDegree: shifted[idx] }));
}

export function buildMoiraWheelTransitPlanets(
  tvRec: QizhengRecord | null,
  contractQz: QizhengRecord | null,
  hiddenPlanets: string[] | undefined,
  rawChart: QizhengChartData,
  params?: QizhengParams | QizhengRecord,
): MoiraPlanetItem[] {
  const tChart = asRecord(tvRec?.chart);
  const contractTransitPlanets = asBodyList(asRecord(contractQz?.transit)?.planets);
  const pool = tChart
    ? [
        ...asBodyList(tChart.objects),
        ...asBodyList(tChart.planets ?? asRecord(tChart.qizheng)?.planets ?? contractQz?.planets),
      ]
    : contractTransitPlanets;
  if (!pool.length) return [];
  const hidden = new Set(hiddenPlanets || []);
  const items = MOIRA_PLANET_DEFS.flatMap((def, order) => {
    if (hidden.has(def.label)) return [];
    const found = findMoiraObject(pool, def);
    if (!found) return [];
    const position = moiraDisplayPosition(found, tChart || rawChart, params);
    if (!position) return [];
    return [{
      ...def,
      order,
      obj: found,
      degree: position.degree,
      labelDegree: position.degree,
      speed: position.speed,
      coordinate: moiraDisplayCoordinate(found, tChart || rawChart, params),
      retrograde: found.retrograde === true || `${found.status ?? found.motion ?? ''}`.includes('逆'),
    }];
  });
  const shifted = resolveRingShifts(items.map((it) => it.degree), 9.5);
  return items.map((it, idx) => ({ ...it, labelDegree: shifted[idx] }));
}

export function resolveCurrentDashaPeriod(
  dashaRing: DashaRingModel | null,
  showGuolaoLimit: boolean,
  lifeDegreeNum: number | null,
  limitCurrentAge: number | null,
  limitBirthFrac: number,
  limitChildBase: number,
): { palaceName: string; startAge: number; endAge: number; lord: string } | null {
  if (!dashaRing) {
    if (!showGuolaoLimit || lifeDegreeNum === null || limitCurrentAge === null || limitCurrentAge < 1) return null;
    const offset =
      limitCurrentAge === 1 ? 0 : limitAgeOffset(lifeDegreeNum, limitCurrentAge, limitBirthFrac, limitChildBase);
    if (offset >= 360) return null;
    const index = Math.min(11, Math.floor(Math.max(0, offset) / 30));
    const spans = limitSegments(lifeDegreeNum, limitChildBase);
    const firstAge = 1 + limitBirthFrac + spans.slice(0, index).reduce((sum, years) => sum + years, 0);
    return {
      palaceName: HOUSE_BRANCH[index],
      startAge: Math.round(firstAge),
      endAge: Math.round(firstAge + spans[index]) - 1,
      lord: '',
    };
  }
  if (dashaRing.currentIndex >= 0) {
    return (
      dashaRing.periods.find((period) => period.index === dashaRing.currentIndex) ||
      dashaRing.periods[dashaRing.currentIndex] ||
      null
    );
  }
  return dashaRing.currentCell
    ? dashaRing.periods.find((period) => period.cells.indexOf(dashaRing.currentCell as DashaCell) >= 0) || null
    : null;
}
