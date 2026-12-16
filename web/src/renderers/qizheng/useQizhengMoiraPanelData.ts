import { useMemo } from 'react';
import {
  evaluateQizhengMoiraPatterns,
  type QizhengPatternResult,
} from '../../platform/qizheng/qizhengMoiraRules';
import {
  contractQizhengNatalView,
  isQizhengkinContract,
  normalizeQizhengkinContract,
} from './qizhengNatalNormalize';
import {
  computeMoiraAspectPairs,
  moiraAspectRows,
  moiraCoordinateNotice,
} from './qizhengAspects';
import { HUAYAO_A } from './qizhengConstants';
import { buildFourRolesCompass } from './qizhengPlainGuide';
import {
  buildGuolaoMoiraInfoFacts,
  normalizeHuayaoStar,
  resolveBranchShensha,
  resolveShenshaNames,
  stellarTableOf,
} from './qizhengMoiraTables';
import {
  qizhengLifeFields,
  qizhengLunarMonth,
  qizhengSelfFields,
  qizhengSunTimes,
} from './qizhengLocalDerived';
import { asRecord } from './qizhengRecordHelpers';
import type { QizhengDisplayConfig, QizhengParams, QizhengRecord } from './qizhengTypes';
import {
  buildMoiraNatalPlanets,
  buildMoiraPatternRoot,
  buildMoiraTransitPlanets,
  buildOverviewMeta,
  extractContractSections,
  type MoiraContractSections,
  type MoiraHuayaoInfo,
  type MoiraNatalPlanetItem,
  type MoiraOverviewMeta,
  type MoiraTransitPlanetItem,
} from './qizhengMoiraPanelHelpers';
import {
  useQizhengMoiraPanelSnapshots,
  useQizhengMoiraRpcNatal,
} from './useQizhengMoiraPanelEffects';

export interface UseQizhengMoiraPanelDataInput {
  rawRootValue: unknown;
  value: unknown;
  params: QizhengParams | QizhengRecord | null | undefined;
  transitParams: QizhengParams | QizhengRecord | null | undefined;
  display: QizhengDisplayConfig | QizhengRecord;
  fields: QizhengRecord | undefined;
  moiraChart: unknown;
  transitValue: unknown;
  snapshotSourceSignature?: string;
}

export interface QizhengMoiraPanelData {
  rootValue: QizhengRecord | null;
  contractPan: QizhengRecord | null;
  fullSource: boolean;
  effectiveNatal: QizhengRecord | null;
  nativeError: string;
  transitError: string;
  facts: ReturnType<typeof buildGuolaoMoiraInfoFacts>;
  stellar: Array<[string, number]>;
  nativeSu28: boolean;
  natalPlanets: MoiraNatalPlanetItem[];
  transitPlanets: MoiraTransitPlanetItem[];
  aspectsList: ReturnType<typeof moiraAspectRows>;
  coordinateNotice: string;
  shenshaNames: string[];
  huayao: MoiraHuayaoInfo;
  patternResult: QizhengPatternResult;
  patternHits: QizhengPatternResult['hits'];
  overview: MoiraOverviewMeta;
  contract: MoiraContractSections;
  fourRoles: ReturnType<typeof buildFourRolesCompass>;
}

export function useQizhengMoiraPanelData({
  rawRootValue,
  value,
  params,
  transitParams,
  display,
  fields,
  moiraChart,
  transitValue,
  snapshotSourceSignature,
}: UseQizhengMoiraPanelDataInput): QizhengMoiraPanelData {
  const rootValue = useMemo(() => asRecord(normalizeQizhengkinContract(rawRootValue)), [rawRootValue]);
  const contractPan = useMemo(() => (isQizhengkinContract(rootValue) ? rootValue : null), [rootValue]);
  const contractQz = useMemo(() => asRecord(contractPan?.qizheng), [contractPan]);
  const contractNatalView = useMemo(
    () => (contractPan ? contractQizhengNatalView(contractPan) : null),
    [contractPan],
  );
  const contractMeta = useMemo(() => asRecord(rootValue?.qizhengkinContract), [rootValue]);

  const rawRec = asRecord(rawRootValue);
  const fullSource = rawRec?.guolaoSource === 'full-astrology';
  const rootedNatal = useMemo<QizhengRecord | null>(() => {
    const rawChart = asRecord(rawRec?.chart);
    if (fullSource && rawChart && Array.isArray(rawChart.objects)) {
      const nongli = asRecord(rawChart.nongli);
      return {
        chart: rawChart,
        planets: rawChart.objects,
        houses: rawChart.houses,
        bazi: nongli?.bazi,
      };
    }
    return rawRec && Array.isArray(rawRec.planets) ? rawRec : null;
  }, [rawRec, fullSource]);

  const { natalParams, effectiveNatal, nativeError, transitNatal, transitError } =
    useQizhengMoiraRpcNatal(params, transitParams, contractNatalView, rootedNatal, contractPan, fullSource);

  const lifeMode = String(asRecord(params)?.guolaoLifeMode || 'asc');
  const factsRoot = useMemo<QizhengRecord | null>(() => {
    const hideAscendant = fullSource || lifeMode !== 'asc';
    const effChart = asRecord(effectiveNatal?.chart);
    const chart = effChart
      ? {
          ...effChart,
          ...(hideAscendant ? { ascendant: undefined, ascendantText: undefined } : {}),
          ...(fullSource ? { liming: undefined } : {}),
        }
      : null;
    const bazi = effectiveNatal?.bazi ?? rootValue?.bazi;
    if (!chart && !bazi) return rootValue;
    return {
      ...(rootValue || {}),
      ...(chart ? { chart } : {}),
      ...(bazi ? { bazi } : {}),
      params: { ...(asRecord(rootValue?.params) || {}), ...(natalParams || {}) },
    };
  }, [effectiveNatal, rootValue, natalParams, lifeMode, fullSource]);

  const natalChart = useMemo<QizhengRecord>(() => {
    const effChart = asRecord(effectiveNatal?.chart);
    if (effChart) {
      return { ...effChart, planets: effectiveNatal?.planets, houses: effectiveNatal?.houses };
    }
    const rootQz = asRecord(rootValue?.qizheng);
    return asRecord(rootValue?.chart) || asRecord(rootQz?.chart) || rootQz || {};
  }, [effectiveNatal, rootValue]);

  const localSun = useMemo(() => qizhengSunTimes(params), [params]);
  const localSelfFields = useMemo(() => qizhengSelfFields(natalChart, params), [natalChart, params]);
  const localLifeFields = useMemo(() => qizhengLifeFields(natalChart, params), [natalChart, params]);
  const localBirthLunarMonth = useMemo(() => qizhengLunarMonth(params), [params]);
  const factsRootWithLocal = useMemo<QizhengRecord>(() => {
    const base = factsRoot || {};
    const lunar = localBirthLunarMonth !== null ? { lunarMonthNum: localBirthLunarMonth } : {};
    const baseChart = asRecord(base.chart);
    if (!baseChart) return { ...base, ...localSelfFields, ...localLifeFields, ...lunar };
    return { ...base, ...lunar, chart: { ...baseChart, ...localSelfFields, ...localLifeFields } };
  }, [factsRoot, localSelfFields, localLifeFields, localBirthLunarMonth]);

  const facts = useMemo(
    () =>
      buildGuolaoMoiraInfoFacts({
        rootValue: factsRootWithLocal,
        value: asRecord(value) ?? undefined,
        params,
        transitParams,
        transitValue: asRecord(transitValue) ?? undefined,
        display,
        fields,
      }),
    [factsRootWithLocal, value, params, transitParams, transitValue, display, fields],
  );

  const stellar = useMemo(
    () =>
      fullSource && (!Array.isArray(natalChart.fixedStarSu28) || natalChart.fixedStarSu28.length !== 28)
        ? []
        : stellarTableOf(natalChart),
    [natalChart, fullSource],
  );
  const transitPlanets = useMemo(
    () => buildMoiraTransitPlanets(transitNatal, transitValue, fullSource, stellar, params),
    [transitNatal, transitValue, fullSource, stellar, params],
  );
  const nativeSu28 = useMemo(
    () => Array.isArray(natalChart.fixedStarSu28) && natalChart.fixedStarSu28.length === 28,
    [natalChart],
  );
  const natalPlanets = useMemo(
    () => buildMoiraNatalPlanets(natalChart, rootValue, stellar, fullSource, contractPan, params),
    [natalChart, rootValue, stellar, fullSource, contractPan, params],
  );

  const aspectTargetChart = asRecord(asRecord(rootValue?.qizheng)?.chart) || natalChart;
  const aspectsList = useMemo(
    () => moiraAspectRows(computeMoiraAspectPairs(aspectTargetChart, rootValue, params, display)),
    [aspectTargetChart, rootValue, params, display],
  );
  const coordinateNotice = useMemo(
    () => moiraCoordinateNotice(aspectTargetChart, rootValue, params, display),
    [aspectTargetChart, rootValue, params, display],
  );

  const shenshaNames = useMemo(() => {
    const contractShensha = asRecord(contractQz?.shensha);
    const natalQz = asRecord(natalChart.qizheng);
    const rootQzChart = asRecord(asRecord(rootValue?.qizheng)?.chart);
    const listed = resolveShenshaNames(
      contractShensha?.items,
      contractQz?.shensha,
      effectiveNatal?.shensha,
      natalChart.shensha,
      rootValue?.shensha,
      natalQz?.shensha,
      rootQzChart?.shensha,
    );
    if (listed.length || !fullSource) return listed;
    return Array.from(new Set(Object.values(resolveBranchShensha(natalChart.nongli)).flat()));
  }, [contractQz, effectiveNatal, natalChart, rootValue, fullSource]);

  const huayao = useMemo<MoiraHuayaoInfo>(() => {
    const stem = facts.birthYearStem || '';
    const raw = stem ? HUAYAO_A[stem] || '' : '';
    const label = normalizeHuayaoStar(raw);
    const planet = label ? natalPlanets.find((p) => p.def.label === label) : null;
    return { stem, star: raw, fullName: planet ? planet.def.fullName : label, zhi: planet?.zhi || null };
  }, [facts.birthYearStem, natalPlanets]);

  const patternRoot = useMemo(
    () => buildMoiraPatternRoot(moiraChart, fullSource, params),
    [moiraChart, fullSource, params],
  );
  const patternResult: QizhengPatternResult = useMemo(() => {
    const effInput = asRecord(effectiveNatal?.input);
    const pRec = asRecord(params);
    const prNongli = asRecord(patternRoot?.nongli);
    const chartForRules = patternRoot || {
      ...natalChart,
      mansions: contractQz?.mansions ?? effectiveNatal?.mansions,
    };
    const planetsForRules = patternRoot?.objects ?? natalChart.planets ?? natalChart.objects;
    const housesForRules = patternRoot?.houses ?? natalChart.houses;
    return evaluateQizhengMoiraPatterns({
      chart: chartForRules,
      planets: Array.isArray(planetsForRules) ? planetsForRules : undefined,
      houses: Array.isArray(housesForRules) ? housesForRules : undefined,
      params: {
        date:
          typeof pRec?.date === 'string'
            ? pRec.date
            : (natalParams?.date ?? (typeof effInput?.date === 'string' ? effInput.date : undefined)),
        time:
          typeof pRec?.time === 'string'
            ? pRec.time
            : (natalParams?.time ?? (typeof effInput?.time === 'string' ? effInput.time : undefined)),
        guolaoLifeMode: typeof pRec?.guolaoLifeMode === 'string' ? pRec.guolaoLifeMode : undefined,
        guolaoBodyMode: typeof pRec?.guolaoBodyMode === 'string' ? pRec.guolaoBodyMode : undefined,
      },
      shensha: patternRoot ? undefined : (contractQz?.shensha ?? effectiveNatal?.shensha),
      bazi: prNongli?.bazi ?? effectiveNatal?.bazi ?? contractQz?.bazi,
    });
  }, [natalChart, contractQz, effectiveNatal, params, natalParams, patternRoot]);

  const patternHits = useMemo(
    () => patternResult.hits.filter((hit) => hit.source !== 'moira-hint'),
    [patternResult],
  );

  useQizhengMoiraPanelSnapshots({
    contractPan,
    fullSource,
    effectiveNatal,
    snapshotSourceSignature,
    facts,
    natalChart,
    params,
    natalPlanets,
    huayao,
    shenshaNames,
    patternResult,
    patternHits,
    coordinateNotice,
    aspectsList,
  });

  const overview = useMemo(
    () => buildOverviewMeta(rootValue, natalChart, params, facts.pillars, fullSource, localSun),
    [rootValue, natalChart, params, facts.pillars, fullSource, localSun],
  );
  const contract = useMemo(
    () => extractContractSections(contractQz, contractMeta),
    [contractQz, contractMeta],
  );
  const fourRoles = useMemo(() => buildFourRolesCompass(facts, natalPlanets), [facts, natalPlanets]);

  return {
    rootValue,
    contractPan,
    fullSource,
    effectiveNatal,
    nativeError,
    transitError,
    facts,
    stellar,
    nativeSu28,
    natalPlanets,
    transitPlanets,
    aspectsList,
    coordinateNotice,
    shenshaNames,
    huayao,
    patternResult,
    patternHits,
    overview,
    contract,
    fourRoles,
  };
}
