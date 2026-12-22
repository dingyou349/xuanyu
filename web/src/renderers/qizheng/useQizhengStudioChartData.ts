import { useEffect, useMemo, useRef, useState } from 'react';
import type { TimePlaceValue } from '../../components/time/TimePlaceControls';
import { invalidateTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { sourceSignature } from '../../ai/sourceIdentity';
import {
  computeMoiraAspectPairs,
  moiraAspectRows,
  moiraCoordinateNotice,
} from './qizhengAspects';
import { contractMansionSystemLabel } from './qizhengConstants';
import { readQizhengDisplay, writeQizhengDisplay } from './qizhengDisplayStore';
import {
  applyGuolaoNodeMode,
  guolaoChartForDisplay,
  useGuolaoFullChart,
} from './qizhengFullChart';
import { qizhengLifeFields, qizhengSelfFields } from './qizhengLocalDerived';
import { getQizhengMagneticDeclination } from './qizhengMagneticDeclination';
import { moiraGodBranches, useQizhengMoiraStudy } from './qizhengMoiraStudy';
import {
  buildGuolaoMoiraInfoFacts,
  resolveBranchShensha,
  resolveShenshaNames,
  stellarTableOf,
} from './qizhengMoiraTables';
import { normalizeQizhengkinContract } from './qizhengNatalNormalize';
import { buildFourRolesCompass } from './qizhengPlainGuide';
import { asRecord } from './qizhengRecordHelpers';
import type { QizhengDisplayConfig, QizhengRecord } from './qizhengTypes';
import { qizhengKinContractOptions } from './QiZhengKinSettings';
import { useQizhengElectionPan } from './useQizhengElectionPan';
import {
  birthTimePlaceValue,
  buildStudioNatalPlanets,
  buildStudioPatternResult,
  qizhengFieldsFromParams,
} from './qizhengStudioModel';
import { useQizhengStudioTransit } from './useQizhengStudioTransit';

const invalidateQizhengSnapshots = () => {
  invalidateTechniqueSnapshot('qizhengkin');
  invalidateTechniqueSnapshot('guolao');
};

export interface UseQizhengStudioChartDataInput {
  chart: unknown;
  result?: unknown;
  zeriMode: boolean;
  isVisible: boolean;
  /** True when the Moira wheel is in clean/plain density where western house cusps are hidden. */
  skipWesternHouseGrid?: boolean;
  onRecalculate?: (patch: Record<string, unknown>) => void;
  onRecalculateCancel?: () => void;
  onChartReady?: (result: unknown) => void;
  onResetSelection: () => void;
  onResetStudyTab: () => void;
}

export function useQizhengStudioChartData({
  chart,
  result,
  zeriMode,
  isVisible,
  skipWesternHouseGrid = false,
  onRecalculate,
  onRecalculateCancel,
  onChartReady,
  onResetSelection,
  onResetStudyTab,
}: UseQizhengStudioChartDataInput) {
  const chartRec = asRecord(chart);
  const chartParams = asRecord(chartRec?.params);
  const chartName = typeof chartRec?.name === 'string' ? chartRec.name : undefined;

  const [fields, setFields] = useState<QizhengRecord>(() => qizhengFieldsFromParams(chartParams));
  const [display, setDisplay] = useState<QizhengDisplayConfig>(readQizhengDisplay);
  useEffect(() => {
    if (!zeriMode) writeQizhengDisplay(display);
  }, [display, zeriMode]);
  const displayFields = useMemo<QizhengRecord>(
    () => ({ ...fields, guolaoAscRaMode: display.ascRaMode }),
    [fields, display.ascRaMode],
  );

  const [birthDraft, setBirthDraft] = useState<TimePlaceValue>(() => birthTimePlaceValue(fields));
  const birthDraftPending =
    JSON.stringify(birthTimePlaceValue(birthDraft)) !== JSON.stringify(birthTimePlaceValue(fields));
  useEffect(() => {
    setBirthDraft(birthTimePlaceValue(fields));
  }, [fields.date, fields.time, fields.zone, fields.latitude, fields.longitude, fields.cityName]);

  const incomingFields = qizhengFieldsFromParams(chartParams);
  const incomingSignature = JSON.stringify(incomingFields);
  const [appliedSignature, setAppliedSignature] = useState(incomingSignature);
  const profileUpdating = incomingSignature !== appliedSignature;
  useEffect(() => {
    if (incomingSignature === appliedSignature) return;
    invalidateQizhengSnapshots();
    setFields(incomingFields);
    setAppliedSignature(incomingSignature);
    onResetSelection();
  }, [incomingSignature, appliedSignature]);

  const style = String(fields.chartStyle || 'moira').toLowerCase();
  const fullMode = style !== 'qizhengkin' && style !== 'vertical';
  const full = useGuolaoFullChart(chartParams, fields, fullMode && !profileUpdating, chartName || '七政');
  const usingFull = fullMode;

  const legacyWaiting = !usingFull && JSON.stringify(fields) !== incomingSignature;
  const fullWaiting = profileUpdating || legacyWaiting || (usingFull && full.status !== 'ready');
  const snapshotSourceSignature =
    !zeriMode &&
    !fullWaiting &&
    !birthDraftPending &&
    JSON.stringify(fields) === incomingSignature &&
    ['date', 'time', 'zone', 'latitude', 'longitude'].every(
      (key) => fields[key] !== undefined && fields[key] !== null && fields[key] !== '',
    )
      ? sourceSignature(chart)
      : undefined;

  const rawRootValue =
    profileUpdating || legacyWaiting
      ? {}
      : usingFull
        ? full.value || {}
        : result || chartRec?.result || {};

  useEffect(() => {
    onChartReady?.(fullWaiting ? null : usingFull ? full.value : result || chartRec?.result || null);
  }, [onChartReady, fullWaiting, usingFull, full.value, result, chartRec?.result]);

  const rootValue = useMemo<QizhengRecord>(() => {
    const value = asRecord(normalizeQizhengkinContract(rawRootValue)) || {};
    if (value.guolaoSource !== 'full-astrology') return value;
    const selected = applyGuolaoNodeMode(value, fields.guolaoNodeMode);
    const displayChart = guolaoChartForDisplay(asRecord(selected?.chart), displayFields);
    return {
      ...(selected || value),
      chart: {
        ...(displayChart || {}),
        ...qizhengLifeFields(displayChart, displayFields),
        ...qizhengSelfFields(displayChart, displayFields),
      },
    };
  }, [rawRootValue, displayFields, fields.guolaoNodeMode]);

  const rootQz = asRecord(rootValue.qizheng);
  const qzChart = useMemo<QizhengRecord>(
    () => asRecord(rootQz?.chart) || asRecord(rootValue.chart) || {},
    [rootQz, rootValue.chart],
  );
  const contractQz = useMemo<QizhengRecord | null>(
    () =>
      rootQz && (rootQz.dasha || rootQz.electional || rootQz.zhangguo || rootQz.sections)
        ? rootQz
        : null,
    [rootQz],
  );
  const contractTransit = asRecord(contractQz?.transit);

  const fullParamKey = JSON.stringify(full.params);
  const transit = useQizhengStudioTransit({
    zone: fields.zone,
    usingFull,
    fullStatus: full.status,
    fullParamKey,
    chartName,
    chartParams,
    guolaoNodeMode: fields.guolaoNodeMode,
  });

  const mansionSystem = useMemo(() => contractMansionSystemLabel(fields.doubingSu28), [fields.doubingSu28]);

  const handleFieldsChange = (patch: Record<string, unknown>) => {
    const updated: QizhengRecord = { ...fields, ...patch };
    invalidateQizhengSnapshots();
    setFields(updated);
    const complete = ['date', 'time', 'zone', 'latitude', 'longitude'].every(
      (key) => updated[key] !== undefined && updated[key] !== null && updated[key] !== '',
    );
    if (!complete) {
      onRecalculateCancel?.();
      return;
    }
    const nextStyle = String(updated.chartStyle || 'moira').toLowerCase();
    if (nextStyle !== style) {
      onResetStudyTab();
      onResetSelection();
    }
    if (nextStyle === 'qizhengkin' || nextStyle === 'vertical') {
      const baseOptions = asRecord(chartParams?.options) || {};
      const options = {
        ...baseOptions,
        ...qizhengKinContractOptions(updated, typeof updated.date === 'string' ? updated.date : ''),
      };
      onRecalculate?.({ ...updated, options });
      return;
    }
    onRecalculate?.(updated);
  };

  const dayBoundaryKey = `${full.params.after23NewDay}:${full.params.lateZiHourUseNextDay}`;
  const previousKinDayBoundary = useRef(dayBoundaryKey);
  useEffect(() => {
    if (previousKinDayBoundary.current === dayBoundaryKey) return;
    previousKinDayBoundary.current = dayBoundaryKey;
    if (!usingFull && !profileUpdating) onRecalculate?.(fields);
  }, [dayBoundaryKey, fields, onRecalculate, profileUpdating, usingFull]);

  const updateBirthTime = (value: TimePlaceValue, commit: boolean) => {
    setBirthDraft(value);
    if (commit) handleFieldsChange({ ...value, place: value.cityName });
    else {
      invalidateQizhengSnapshots();
      onRecalculateCancel?.();
    }
  };

  const handleDisplayChange = (patch: Record<string, unknown>) => {
    setDisplay((prev) => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    if (!isVisible) return;
    const onRecalcEvent = () => onRecalculate?.(fields);
    window.addEventListener('xuanyu:recalculate-chart', onRecalcEvent);
    return () => window.removeEventListener('xuanyu:recalculate-chart', onRecalcEvent);
  }, [isVisible, onRecalculate, fields]);

  const facts = useMemo(() => {
    const factsRoot = usingFull
      ? { ...rootValue, chart: { ...qzChart, ascendant: undefined, ascendantText: undefined, liming: undefined } }
      : rootValue;
    return buildGuolaoMoiraInfoFacts({
      rootValue: factsRoot,
      value: rootValue,
      params: displayFields,
      transitParams: transit.transitParams,
      transitValue: transit.displayTransit,
      display,
      fields: displayFields,
    });
  }, [rootValue, qzChart, displayFields, transit.transitParams, transit.displayTransit, display, usingFull]);

  const localTransitChart = asRecord(transit.localTransit?.chart);
  // Moira wheel only consumes western house cusps (independent of transit extraBodies) and hides
  // them in clean ring density; restricting transitObjects to pick mode avoids a duplicate RPC
  // once localTransit arrives.
  const electionPan = useQizhengElectionPan({
    enabled:
      !fullWaiting &&
      ((style === 'pick' && transit.transitActive) ||
        (style === 'moira' && !skipWesternHouseGrid && display.westernHouseGrid !== false)),
    date: transit.transitParams.date,
    time: transit.transitParams.time,
    zone: transit.transitParams.zone,
    staticDate: typeof fields.date === 'string' ? fields.date : undefined,
    staticTime: typeof fields.time === 'string' ? fields.time : undefined,
    latitude: fields.latitude as string | number | undefined,
    longitude: fields.longitude as string | number | undefined,
    eleLifeMode: typeof fields.eleLifeMode === 'string' ? fields.eleLifeMode : undefined,
    eleLifeCustomTime: typeof fields.eleLifeCustomTime === 'string' ? fields.eleLifeCustomTime : undefined,
    nodeType: typeof fields.guolaoNodeType === 'string' ? fields.guolaoNodeType : undefined,
    lilithType: typeof fields.guolaoLilithType === 'string' ? fields.guolaoLilithType : undefined,
    transitObjects: style === 'pick' && Array.isArray(localTransitChart?.objects) ? localTransitChart.objects : undefined,
  });

  const studyRequest = useMemo(() => {
    if (fullWaiting || transit.transitPending || (style !== 'moira' && style !== 'pick')) return null;
    return {
      chartObj: rootValue,
      params: JSON.parse(fullParamKey) as object,
      ...(transit.displayTransit ? { transitChartObj: transit.displayTransit, transitParams: transit.transitParams } : {}),
    };
  }, [fullWaiting, transit.transitPending, style, rootValue, fullParamKey, transit.displayTransit, transit.transitParams]);
  const moiraStudy = useQizhengMoiraStudy(studyRequest);

  const birthGods = useMemo(() => {
    const branches = moiraGodBranches(moiraStudy?.godHits);
    const qzNested = asRecord(qzChart.qizheng);
    return Object.keys(branches).length
      ? branches
      : resolveBranchShensha(
          qzChart.shensha,
          rootValue.shensha,
          qzNested?.shensha,
          contractQz?.shensha,
          qzChart.nongli,
          rootValue.nongli,
        );
  }, [moiraStudy, qzChart, rootValue, contractQz]);

  const transitGods = useMemo(() => {
    const branches = moiraGodBranches(transit.displayTransit ? moiraStudy?.transitGodHits : undefined);
    const dtChart = asRecord(transit.displayTransit?.chart);
    return Object.keys(branches).length
      ? branches
      : resolveBranchShensha(
          transit.displayTransit?.shensha,
          dtChart?.shensha,
          dtChart?.nongli,
          transit.displayTransit?.nongli,
          rootQz?.transitShensha,
          contractTransit?.shensha,
        );
  }, [moiraStudy, transit.displayTransit, rootQz, contractTransit]);

  const magneticOffset = useMemo(
    () =>
      style === 'pick' && fields.adjNorth !== false
        ? getQizhengMagneticDeclination({
            date: transit.transitParams.date,
            latitude: fields.latitude as string | number | undefined,
            longitude: fields.longitude as string | number | undefined,
          })
        : null,
    [style, fields.adjNorth, fields.latitude, fields.longitude, transit.transitParams.date],
  );
  const manualDeclination = Number(fields.magShiftManual);
  const pickDeclination =
    fields.adjNorth === false
      ? Number.isFinite(manualDeclination)
        ? manualDeclination
        : undefined
      : magneticOffset?.declination;

  const natalStellar = useMemo(
    () =>
      usingFull && (!Array.isArray(qzChart.fixedStarSu28) || qzChart.fixedStarSu28.length !== 28)
        ? []
        : stellarTableOf(qzChart),
    [qzChart, usingFull],
  );
  const natalPlanets = useMemo(
    () => buildStudioNatalPlanets(qzChart, rootValue, natalStellar, usingFull, fields, contractQz),
    [qzChart, rootValue, natalStellar, usingFull, fields, contractQz],
  );
  const fourRoles = useMemo(() => buildFourRolesCompass(facts, natalPlanets), [facts, natalPlanets]);
  const patternResult = useMemo(
    () => buildStudioPatternResult(qzChart, rootValue, fields, contractQz, usingFull),
    [qzChart, rootValue, fields, contractQz, usingFull],
  );
  const aspectsList = useMemo(
    () => moiraAspectRows(computeMoiraAspectPairs(qzChart, rootValue, fields, display)),
    [qzChart, rootValue, fields, display],
  );
  const coordinateNotice = useMemo(
    () => moiraCoordinateNotice(qzChart, rootValue, fields, display),
    [qzChart, rootValue, fields, display],
  );
  const shenshaNames = useMemo(() => {
    const cShensha = asRecord(contractQz?.shensha);
    const rQzChart = asRecord(rootQz?.chart);
    const listed = resolveShenshaNames(
      cShensha?.items,
      contractQz?.shensha,
      qzChart.shensha,
      rootValue.shensha,
      rQzChart?.shensha,
    );
    if (listed.length || !usingFull) return listed;
    return Array.from(new Set(Object.values(birthGods).flat()));
  }, [contractQz, qzChart, rootValue, rootQz, usingFull, birthGods]);

  return {
    chartName,
    fields,
    display,
    displayFields,
    birthDraft,
    style,
    usingFull,
    full,
    legacyWaiting,
    fullWaiting,
    snapshotSourceSignature,
    rootValue,
    qzChart,
    contractTransit,
    ...transit,
    mansionSystem,
    facts,
    electionPan,
    moiraStudy,
    birthGods,
    transitGods,
    magneticOffset,
    pickDeclination,
    natalPlanets,
    fourRoles,
    patternResult,
    aspectsList,
    coordinateNotice,
    shenshaNames,
    handleFieldsChange,
    updateBirthTime,
    handleDisplayChange,
  };
}
