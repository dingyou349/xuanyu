import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { publicApi } from "../api";
import { calculateChartNative } from "../platform/tauriBridge";
import { techniqueCalculationErrorMessage } from "../utils/techniqueCalculationError";
import { CLIENT_STANDALONE_MODULES } from "../ModuleForm";
import { isClientComputedKind } from "../platform/clientPanels";
import { resolveTechniqueCapabilities } from "../design/techniqueCapabilities";
import { COMPLETE_MODULE_DIRECTORY } from "../data/completeModuleDirectory";
import type { Chart, ModuleDefinition, ResultProvenance } from "../types";
import type { UserProfile } from "../profile/profileManager";
import { directionProfileKey } from "../profile/profileIdentity";
import { canonicalSourceValue } from "../ai/sourceIdentity";
import {
  buildContractChartCacheKey,
  clearChartPersistentCache,
  getPersistentChart,
  getPersistentChartSync,
  isPersistableChartKind,
  setPersistentChart,
} from "../platform/chartPersistentCache";
import { createIndiaChartRequestCache } from "../platform/india/indiaChartRequests";
import { indiaTableSettingsStore } from "../platform/india/indiaTableSettings";
import { runQimenCalculation } from "./runQimenCalculation";
import { runQizhengkinCalculation } from "./runQizhengkinCalculation";

const SHUSUAN_FAMILY_KINDS = new Set([
  "shusuan", "shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "canping", "heluo", "zhengchuan", "zhengguan",
]);
import {
  buildVargaPrewarmParams,
  getLruTechniqueChart,
  isRecord,
  parseIndiaStageMode,
  scheduleIdleWarm,
  setLruTechniqueChart,
  type TechniqueChartCacheEntry,
  type TechniqueTriggerOptions,
} from "./techniqueCalculationCache";
import {
  buildClientComputedChart,
  buildEnrichedChart,
  resolveTechniqueCalculationPlan,
  stripSecondPersonParams,
} from "./techniqueCalculationParams";

export interface UseTechniqueCalculationOptions {
  modules: ModuleDefinition[];
  chart: Chart | null;
  activeProfile: UserProfile;
  setKind: (kind: string) => void;
  setMobileView: (view: "portal" | "workbench") => void;
  setShowTimeEdit: (show: boolean) => void;
  setCoordinatesCollapsed: (collapsed: boolean) => void;
  setWorkspaceWide: (wide: boolean) => void;
  setNotice: (notice: string) => void;
  openResult: (
    chart: Chart,
    source: ResultProvenance,
    replaceSource?: Chart,
    options?: { deferSessionPersist?: boolean },
  ) => void;
  /** Records the identity of the profile that produced a result; null means unknown. */
  onResultProfile?: (chart: Chart, profileKey: string | null, temporaryOwnerKey?: string) => void;
}

function isBaziChartEnriched(value: Chart): boolean {
  const rec = value as unknown as { techniqueResult?: { technique?: string } };
  if (rec.techniqueResult?.technique === "bazi") return true;
  const result = isRecord(value.result) ? value.result : null;
  if (!result) return false;
  if (result.local === true) return true;
  const bazi = isRecord(result.bazi) ? result.bazi : null;
  return Boolean(bazi && isRecord(bazi.localDerived));
}

export function useTechniqueCalculation({
  modules,
  chart,
  activeProfile,
  setKind,
  setMobileView,
  setShowTimeEdit,
  setCoordinatesCollapsed,
  setWorkspaceWide,
  setNotice,
  openResult,
  onResultProfile,
}: UseTechniqueCalculationOptions) {
  const [calculating, setCalculating] = useState(false);
  const [inPlaceCalculating, setInPlaceCalculating] = useState(false);
  const [formError, setFormError] = useState("");
  const calculateEpoch = useRef(0);
  const techniqueChartCache = useRef<Map<string, TechniqueChartCacheEntry>>(new Map());
  const indiaRequests = useRef<ReturnType<typeof createIndiaChartRequestCache> | null>(null);
  if (!indiaRequests.current) indiaRequests.current = createIndiaChartRequestCache();
  const indiaSaved = useSyncExternalStore(
    indiaTableSettingsStore.subscribe,
    indiaTableSettingsStore.serialized,
    indiaTableSettingsStore.serialized,
  );
  const warmIdentity = canonicalSourceValue([chart?.params, activeProfile, parseIndiaStageMode(indiaSaved)]);
  const warmTrigger = useRef<(signal: AbortSignal) => void>(() => {});
  const parkedWarm = useRef("");

  useEffect(() => {
    if (!calculating) setInPlaceCalculating(false);
  }, [calculating]);

  useEffect(
    () => scheduleIdleWarm(Boolean(chart) && !calculating && chart?.kind !== "india", parkedWarm, warmIdentity, (signal) => warmTrigger.current(signal), true),
    [warmIdentity, calculating, chart],
  );

  // Balanced idle prewarm: while viewing India D1, warm D9 & D10 sequentially on idle
  // so quick-varga switching feels instant without competing with active user work.
  const parkedVargaWarm = useRef("");

  useEffect(() => {
    if (calculating || chart?.kind !== "india" || !chart?.params) return;
    const rawParams = chart.params as unknown as Record<string, unknown>;
    const rawOptions = isRecord(rawParams.options) ? rawParams.options : null;
    if (Number(rawParams.chartnum ?? rawOptions?.chartnum ?? 1) !== 1) return;
    const saveData = Boolean((navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
    if (saveData) return;
    const vargaWarmId = canonicalSourceValue([rawParams, chart.name]);
    return scheduleIdleWarm(true, parkedVargaWarm, vargaWarmId, (signal) => {
      void (async () => {
        for (const fractal of [9, 10]) {
          if (signal.aborted || document.visibilityState === "hidden") return;
          const nextParams = buildVargaPrewarmParams(rawParams, fractal);
          await indiaRequests.current!.load(nextParams, chart.name || "印度占星", { prewarm: true, signal });
        }
        parkedVargaWarm.current = vargaWarmId;
      })().catch(() => {
        if (!signal.aborted) parkedVargaWarm.current = vargaWarmId;
      });
    }, false, 2600);
  }, [calculating, chart]);

  const getCachedTechniqueChart = (key: string): TechniqueChartCacheEntry | undefined =>
    getLruTechniqueChart(techniqueChartCache.current, key);

  const setCachedTechniqueChart = (key: string, chartItem: Chart, profileKey: string): void => {
    setLruTechniqueChart(techniqueChartCache.current, key, chartItem, profileKey);
    if (isPersistableChartKind(chartItem.kind)) {
      setPersistentChart("technique", key, chartItem);
    }
  };

  const clearCache = () => {
    techniqueChartCache.current.clear();
    indiaRequests.current?.clear();
    parkedWarm.current = "";
    void clearChartPersistentCache();
  };

  function triggerTechnique(
    targetKind: string,
    overrideParams?: Partial<Chart["params"]> | Record<string, unknown>,
    overrideName?: string,
    triggerOptions?: TechniqueTriggerOptions,
  ) {
    const prewarm = triggerOptions?.prewarm === true && targetKind === "india";
    if (triggerOptions?.prewarm && !prewarm) return;
    const requestProfileKey = triggerOptions?.profileKey ?? directionProfileKey(activeProfile);
    const publishResult = (resultChart: Chart, resultProfileKey: string | null = requestProfileKey) => {
      onResultProfile?.(resultChart, resultProfileKey, triggerOptions?.temporaryOwnerKey);
      const shouldReplaceInPlace = Boolean((triggerOptions?.updateShuSuan || triggerOptions?.inPlace) && chart);
      const openOpts = triggerOptions?.deferSessionPersist ? { deferSessionPersist: true } : undefined;
      if (shouldReplaceInPlace && chart) {
        if (openOpts) openResult(resultChart, { origin: "anonymous" }, chart, openOpts);
        else openResult(resultChart, { origin: "anonymous" }, chart);
      } else {
        openResult(resultChart, { origin: "anonymous" });
      }
    };
    const targetModule =
      modules.find((m) => m.kind === targetKind) ||
      COMPLETE_MODULE_DIRECTORY.find((m) => m.kind === targetKind) ||
      CLIENT_STANDALONE_MODULES.find((m) => m.kind === targetKind);
    if (!targetModule) return;

    const sameShuSuanFamily =
      SHUSUAN_FAMILY_KINDS.has(targetKind) &&
      Boolean(chart?.kind && SHUSUAN_FAMILY_KINDS.has(chart.kind));

    if (!prewarm && !triggerOptions?.inPlace && !sameShuSuanFamily) {
      setKind(targetKind);
      setFormError("");
      setMobileView("workbench");
      setShowTimeEdit(false);
      setCoordinatesCollapsed(true);
      setWorkspaceWide(true);
    } else if (!prewarm) {
      setFormError("");
    }

    // A deliberately cleared input is not a request to reuse the old chart.
    if (
      (typeof overrideParams?.date === "string" && !overrideParams.date.trim()) ||
      (typeof overrideParams?.time === "string" && !overrideParams.time.trim())
    ) {
      if (prewarm) return;
      ++calculateEpoch.current;
      setCalculating(false);
      setInPlaceCalculating(false);
      const message = "请输入完整的日期和时间后再排盘";
      setFormError(message);
      setNotice(message);
      return;
    }

    const targetCaps = resolveTechniqueCapabilities({
      menuId: triggerOptions?.menuId,
      subtabId: triggerOptions?.subtabId,
      kind: targetKind,
    });
    const plan = resolveTechniqueCalculationPlan({
      targetKind,
      targetModule,
      targetCaps,
      chart,
      activeProfile,
      overrideParams,
      overrideName,
      triggerOptions,
    });
    const {
      effDate, effTime, effLat, effLon, effGender, effName, effCityName,
      mergedParams, qimenParams, kinArchiveOptions, kinOptions, fullAstrology, cacheKey,
    } = plan;

    if (prewarm) {
      if (!effDate || !effTime || !Number.isFinite(Number(effLat)) || !Number.isFinite(Number(effLon))) return;
      parkedWarm.current = warmIdentity;
      void indiaRequests.current!.load(mergedParams, effName, { prewarm: true, signal: triggerOptions?.signal }).catch(() => {
        if (triggerOptions?.signal?.aborted) parkedWarm.current = "";
        // Retry only on a real user action, a changed source, or changed stage.
      });
      return;
    }

    const contractBridgeParams = targetKind === "qizhengkin" && kinOptions
      ? { ...mergedParams, options: kinOptions }
      : mergedParams;
    const contractBridgeKey =
      !fullAstrology && targetKind !== "germany" && targetKind !== "chart3d"
        ? buildContractChartCacheKey(targetKind, contractBridgeParams)
        : null;

    if (!triggerOptions?.force) {
      const cached = getCachedTechniqueChart(cacheKey);
      if (cached) {
        // An earlier calculation can still be in flight when navigation returns
        // a cached chart. Its eventual response must not replace this selection.
        ++calculateEpoch.current;
        const instantChart: Chart = {
          ...cached.chart,
          name: effName,
          params: {
            ...cached.chart.params,
            ...(effCityName ? { cityName: effCityName, place: effCityName } : {}),
          },
        };
        setCalculating(false);
        setInPlaceCalculating(false);
        setNotice("");
        publishResult(instantChart, cached.profileKey === requestProfileKey ? requestProfileKey : null);
        return;
      }

      if (isPersistableChartKind(targetKind)) {
        const l2Sync =
          (targetKind === "india" ? indiaRequests.current?.peekSync(mergedParams, effName) : null) ??
          getPersistentChartSync<Chart>("technique", cacheKey) ??
          (contractBridgeKey ? getPersistentChartSync<Chart>("contract", contractBridgeKey) : null);
        if (l2Sync && (targetKind !== "bazi" || isBaziChartEnriched(l2Sync))) {
          ++calculateEpoch.current;
          const instantChart: Chart = {
            ...l2Sync,
            name: effName,
            params: {
              ...l2Sync.params,
              ...(effCityName ? { cityName: effCityName, place: effCityName } : {}),
            },
          };
          setLruTechniqueChart(techniqueChartCache.current, cacheKey, instantChart, requestProfileKey);
          setCalculating(false);
          setInPlaceCalculating(false);
          setNotice("");
          publishResult(instantChart, requestProfileKey);
          return;
        }
      }
    }

    const epoch = ++calculateEpoch.current;
    setInPlaceCalculating(Boolean((triggerOptions?.inPlace && chart?.kind === targetKind) || sameShuSuanFamily));
    setCalculating(true);
    setNotice("");

    // Both routes share the local calendar. Native requests carry only core options.
    if (targetKind === "qimen") {
      runQimenCalculation({
        epoch, calculateEpoch, qimenParams, effName, targetKind, targetLabel: targetModule.label,
        cacheKey, requestProfileKey, setCachedTechniqueChart, publishResult, setFormError, setNotice, setCalculating,
      });
      return;
    }

    if (targetKind === "qizhengkin") {
      runQizhengkinCalculation({
        calculateEpoch, mergedParams, kinArchiveOptions, kinOptions, effName, effGender,
        targetKind, targetLabel: targetModule.label, cacheKey, requestProfileKey,
        setCachedTechniqueChart, publishResult, setNotice, setCalculating,
      });
      return;
    }

    if (isClientComputedKind(targetKind)) {
      const clientChart = buildClientComputedChart(targetKind, effName, mergedParams);
      setCachedTechniqueChart(cacheKey, clientChart, requestProfileKey);
      setCalculating(false);
      setInPlaceCalculating(false);
      publishResult(clientChart);
      return;
    }

    // The auxiliary workbench carries classical and display choices beyond
    // the narrow calculate contract. Use the full native Germany endpoint so
    // those choices are calculated and remain attached to the resulting chart.
    const singleParams = stripSecondPersonParams(mergedParams);
    const computeLive = (): Promise<Chart> => (
      targetKind === "india"
        ? indiaRequests.current!.load(mergedParams, effName, { force: triggerOptions?.force })
        : targetKind === "germany"
          ? calculateChartNative<Chart>({ kind: targetKind, name: effName, params: mergedParams, fullGermany: true })
          : fullAstrology
            ? calculateChartNative<Chart>({ kind: targetKind, name: effName, params: singleParams, fullAstrology: true })
            : targetKind === "chart3d"
              ? calculateChartNative<Chart>({ kind: targetKind, name: effName, params: mergedParams, contractChart3d: true })
              : publicApi<Chart>("/charts/calculate", "POST", { kind: targetKind, name: effName, params: mergedParams })
    );
    const calculation: Promise<Chart> =
      !triggerOptions?.force && isPersistableChartKind(targetKind) && typeof indexedDB !== "undefined"
        ? (async () => {
            const l2Hit =
              (await getPersistentChart<Chart>("technique", cacheKey)) ??
              (contractBridgeKey ? await getPersistentChart<Chart>("contract", contractBridgeKey) : null);
            if (l2Hit) return l2Hit;
            return await computeLive();
          })()
        : computeLive();

    calculation
      .then(async (data) => {
        if (epoch !== calculateEpoch.current) return;
        // 八字：核心只给四柱/大运等基础段。按原版 BaZi.js 在取数入口把 Java
        // 岁数对齐为虚岁，再用原版前端引擎补齐「五行力量/格局·用神/月令司令」
        // 等桌面端派生段（只补缺、四柱不一致则拒绝合并，见 platform/bazi/）。
        const baziAlreadyEnriched = targetKind === "bazi" && isBaziChartEnriched(data);
        const mergedData = targetKind === "bazi" && !baziAlreadyEnriched
          ? ((await import("../platform/bazi/baziChartEnrich")).enrichBaziChart(data, mergedParams) as Chart)
          : data;
        if (epoch !== calculateEpoch.current) return;
        const enrichedChart = buildEnrichedChart(mergedData, plan, targetKind);
        setCachedTechniqueChart(cacheKey, enrichedChart, requestProfileKey);
        if (contractBridgeKey) {
          setPersistentChart("contract", contractBridgeKey, enrichedChart);
        }
        publishResult(enrichedChart);
      })
      .catch((error) => {
        if (epoch === calculateEpoch.current) {
          const message = techniqueCalculationErrorMessage(error, targetKind, targetModule.label);
          setFormError(message);
          setNotice(message);
        }
      })
      .finally(() => {
        if (epoch === calculateEpoch.current) {
          setCalculating(false);
          setInPlaceCalculating(false);
        }
      });
  }

  warmTrigger.current = (signal) => triggerTechnique("india", undefined, undefined, { prewarm: true, signal });

  return {
    calculating,
    inPlaceCalculating,
    setCalculating,
    formError,
    setFormError,
    calculateEpoch,
    triggerTechnique,
    indiaChartRequests: indiaRequests.current,
    clearCache,
  };
}
