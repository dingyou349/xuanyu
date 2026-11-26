import { SHUSUAN_KINDS, shusuanOptionDefaults } from "../renderers/shusuan/shusuanPageSettings";
import { useEffect,useRef,useState,useSyncExternalStore } from "react";
import { publicApi } from "../api";
import { calculateChartNative, invokeUniversalBackendRpc } from "../platform/tauriBridge";
import {
  isQizhengkinContract,
  normalizeQizhengNatal,
} from "../renderers/qizheng/qizhengNatalNormalize";
import { techniqueCalculationErrorMessage } from "../utils/techniqueCalculationError";
import { CLIENT_STANDALONE_MODULES } from "../ModuleForm";
import { isClientComputedKind } from "../platform/clientPanels";
import { hasManticCastOptions, manticCastOptions } from "../platform/manticCastOptions";
import { enrichBaziChart } from "../platform/bazi/baziChartEnrich";
import { resolveQimenRoute, buildLocalQimenChart } from "../platform/qimen/route";
import { computeQimenFull, type QimenCalendarSource } from "../platform/qimen/qimenAdapter";
import { calculateQimenWorkspace, resolveQimenCalendar } from "../platform/qimen/qimenWorkspace";
import { COMPLETE_MODULE_DIRECTORY } from "../components/moduleForm/completeModuleDirectory";
import type { Chart, ModuleDefinition, ResultProvenance } from "../types";
import type { UserProfile } from "../profile/profileManager";
import { directionProfileKey } from "../profile/profileIdentity";
import { canonicalSourceValue } from "../ai/sourceIdentity";
import {createIndiaChartRequestCache,indiaWorkspaceDefaults,INDIA_CHART_CACHE_REV} from '../platform/india/indiaChartRequests';
import {indiaTableSettingsStore} from '../platform/india/indiaTableSettings';
import { isQizhengUnknownGender, qizhengKinDayBoundaryOptions } from "../renderers/qizheng/qizhengGlobalSettings";

/**
 * 技法排盘结果内存 LRU 高速缓存。
 * 针对相同生辰参数（date/time/zone/lat/lon/gender/options），在技法切换时实现零延迟即时呈现（0ms 切换），
 * 彻底消除每次切技法、切子页签时重复调用核心与空白骨架屏闪烁。
 */
export function computeTechniqueCacheKey(
  targetKind: string,
  params: Record<string, any>,
  options?: { fullAstrology?: boolean },
): string {
  // Every request field can affect a native calculation. Stable object-key
  // ordering avoids misses from insertion order without rounding coordinates.
  return canonicalSourceValue({
    targetKind,
    endpoint: targetKind === "astrology" && options?.fullAstrology ? "full" : "standard",
    // Mirror JSON request encoding: absent object keys and explicit null must
    // remain distinct, while key order is canonicalized.
    params: JSON.parse(JSON.stringify(params)),
    ...(targetKind==='india'?{revision:INDIA_CHART_CACHE_REV,clock:Math.floor(Date.now()/60_000)}:{}),
  });
}

/** 契约端点失败的**真实**原因（501/NOT_MIGRATED 与结构问题分开描述）。 */
function qizhengkinContractFailureReason(error: unknown): string {
  const anyError = error as any;
  const status = Number(anyError?.status);
  const code = String(anyError?.code ?? "").toUpperCase();
  const message = error instanceof Error
    ? error.message
    : String(anyError?.message ?? anyError ?? "").trim();
  if (status === 501 || code === "NOT_MIGRATED") {
    return `契约端点尚未迁移（${status === 501 ? "HTTP 501" : code}${message ? `：${message}` : ""}）`;
  }
  if (message) return message;
  return "契约端点未返回可用结果";
}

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
  openResult: (chart: Chart, source: ResultProvenance, replaceSource?: Chart) => void;
  /** Records the identity of the profile that produced a result; null means unknown. */
  onResultProfile?: (chart: Chart, profileKey: string | null, temporaryOwnerKey?: string) => void;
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
  const [formError, setFormError] = useState("");
  const calculateEpoch = useRef(0);
  const techniqueChartCache = useRef<Map<string, { chart: Chart; profileKey: string }>>(new Map());
  const indiaRequests=useRef<ReturnType<typeof createIndiaChartRequestCache>|null>(null);
  if(!indiaRequests.current)indiaRequests.current=createIndiaChartRequestCache();
  const indiaSaved=useSyncExternalStore(indiaTableSettingsStore.subscribe,indiaTableSettingsStore.serialized,indiaTableSettingsStore.serialized);
  const warmIdentity=canonicalSourceValue([chart?.params,activeProfile,JSON.parse(indiaSaved).indiaStageMode]);
  const warmTrigger=useRef<(signal:AbortSignal)=>void>(()=>{});
  const parkedWarm=useRef('');
  useEffect(()=>{
    if(calculating||chart?.kind==='india')return;
    let timer:number|undefined,idle:number|undefined,controller:AbortController|undefined;
    const cancel=()=>{window.clearTimeout(timer);if(idle!==undefined)window.cancelIdleCallback?.(idle);controller?.abort();};
    const schedule=()=>{
      cancel();if(document.visibilityState==='hidden'||parkedWarm.current===warmIdentity)return;
      timer=window.setTimeout(()=>{
        const run=()=>{if(document.visibilityState==='hidden')return;controller=new AbortController();warmTrigger.current(controller.signal);};
        if(window.requestIdleCallback)idle=window.requestIdleCallback(run,{timeout:1500});else run();
      },1200);
    };
    const input=(event:Event)=>{if((event.target as Element)?.closest?.('form')){parkedWarm.current='';schedule();}};
    const visibility=()=>document.visibilityState==='hidden'?cancel():schedule();
    schedule();document.addEventListener('visibilitychange',visibility);document.addEventListener('input',input);document.addEventListener('change',input);
    return()=>{cancel();document.removeEventListener('visibilitychange',visibility);document.removeEventListener('input',input);document.removeEventListener('change',input);};
  },[warmIdentity,calculating,chart?.kind]);

  const getCachedTechniqueChart = (key: string): { chart: Chart; profileKey: string } | undefined => {
    const item = techniqueChartCache.current.get(key);
    if (item) {
      techniqueChartCache.current.delete(key);
      techniqueChartCache.current.set(key, item);
    }
    return item;
  };

  const setCachedTechniqueChart = (key: string, chartItem: Chart, profileKey: string): void => {
    if (techniqueChartCache.current.size >= 128) {
      const oldest = techniqueChartCache.current.keys().next().value;
      if (oldest) techniqueChartCache.current.delete(oldest);
    }
    techniqueChartCache.current.set(key, {chart: chartItem, profileKey});
  };

  const clearCache = () => {
    techniqueChartCache.current.clear();
    indiaRequests.current?.clear();parkedWarm.current='';
  };

  function triggerTechnique(
    targetKind: string,
    overrideParams?: Partial<Chart["params"]>,
    overrideName?: string,
    triggerOptions?: { force?: boolean; fullAstrology?: boolean; profileKey?: string; temporaryOwnerKey?: string;prewarm?:boolean;signal?:AbortSignal; updateShuSuan?: boolean },
  ) {
    const prewarm=triggerOptions?.prewarm===true&&targetKind==='india';
    if(triggerOptions?.prewarm&&!prewarm)return;
    const requestProfileKey = triggerOptions?.profileKey ?? directionProfileKey(activeProfile);
    const publishResult = (resultChart: Chart, resultProfileKey: string | null = requestProfileKey) => {
      onResultProfile?.(resultChart, resultProfileKey, triggerOptions?.temporaryOwnerKey);
      if (triggerOptions?.updateShuSuan && chart) openResult(resultChart, {origin: "anonymous"}, chart);
      else openResult(resultChart, {origin: "anonymous"});
    };
    const targetModule =
      modules.find((m) => m.kind === targetKind) ||
      COMPLETE_MODULE_DIRECTORY.find((m) => m.kind === targetKind) ||
      CLIENT_STANDALONE_MODULES.find((m) => m.kind === targetKind);
    if (!targetModule) return;

    if(!prewarm){
      setKind(targetKind);setFormError("");setMobileView("workbench");setShowTimeEdit(false);setCoordinatesCollapsed(true);setWorkspaceWide(true);
    }

    const form = document.querySelector(".input-card form, form") as HTMLFormElement | null;
    const formDate = form?.elements.namedItem("date") as HTMLInputElement | null;
    const formTime = form?.elements.namedItem("time") as HTMLInputElement | null;
    const formZone = form?.elements.namedItem("zone") as HTMLSelectElement | null;
    const formLat = form?.elements.namedItem("latitude") as HTMLInputElement | null;
    const formLon = form?.elements.namedItem("longitude") as HTMLInputElement | null;
    const formGender = form?.elements.namedItem("gender") as HTMLSelectElement | null;
    const formName = form?.elements.namedItem("name") as HTMLInputElement | null;

    // A deliberately cleared input is not a request to reuse the old chart.
    if ((typeof overrideParams?.date === "string" && !overrideParams.date.trim()) ||
        (typeof overrideParams?.time === "string" && !overrideParams.time.trim())) {
      if(prewarm)return;
      ++calculateEpoch.current;
      setCalculating(false);
      const message = "请输入完整的日期和时间后再排盘";
      setFormError(message);
      setNotice(message);
      return;
    }
    const effDate = overrideParams?.date ?? (formDate?.value || chart?.params?.date || activeProfile.date);
    let effTime = overrideParams?.time ?? (formTime?.value || chart?.params?.time || activeProfile.time);
    if (effTime && effTime.length === 5) effTime = `${effTime}:00`;
    const effZone = overrideParams?.zone || formZone?.value || chart?.params?.zone || activeProfile.zone || "+08:00";
    const effLat = typeof overrideParams?.latitude === "number"
      ? overrideParams.latitude
      : formLat?.value
        ? Number(formLat.value)
        : typeof chart?.params?.latitude === "number"
          ? chart.params.latitude
          : activeProfile.latitude;
    const effLon = typeof overrideParams?.longitude === "number"
      ? overrideParams.longitude
      : formLon?.value
        ? Number(formLon.value)
        : typeof chart?.params?.longitude === "number"
          ? chart.params.longitude
          : activeProfile.longitude;
    const rawGender: any =
      overrideParams?.gender !== undefined && overrideParams?.gender !== null && (overrideParams.gender as any) !== ""
        ? overrideParams.gender
        : formGender?.value || chart?.params?.gender || activeProfile.gender || "male";
    const effGender: "male" | "female" =
      rawGender === 0 || rawGender === "0" || rawGender === "female" || rawGender === "Female" || rawGender === "女" || rawGender === "坤造"
        ? "female"
        : "male";
    const numGender = effGender === "female" ? 0 : 1;
    const storedGender = targetKind === "qizhengkin" && isQizhengUnknownGender(rawGender)
      ? "unknown" : effGender;
    const effName = overrideName || (overrideParams as any)?.name || formName?.value || chart?.name || activeProfile.name || targetModule.label;
    const effHsys = typeof overrideParams?.hsys === "number" ? overrideParams.hsys
      : typeof chart?.params?.hsys === "number" ? chart.params.hsys : 1;
    const effZodiacal = typeof overrideParams?.zodiacal === "number" ? overrideParams.zodiacal : (chart?.params?.zodiacal ?? 0);
    const effCityName =
      (overrideParams as any)?.cityName ||
      (overrideParams as any)?.place ||
      (form?.elements.namedItem("cityName") as HTMLInputElement)?.value ||
      (form?.elements.namedItem("place") as HTMLInputElement)?.value ||
      chart?.params?.cityName ||
      (chart?.params as any)?.place ||
      activeProfile.cityName;

    // The workbench starts with automatic 地分. The protocol still defaults
    // to 子 for older or third-party clients that omit the option.
    const optionDefaults = targetKind === "jinkou" ? { difen: "auto" } : shusuanOptionDefaults(targetKind);
    const canonicalShusuanKind=(kind: string | undefined) => kind === "shusuan" ? "shaozi" : kind;
    // The workbench sends a complete set, with cleared queries and overrides omitted.
    const inheritOptions = !SHUSUAN_KINDS.has(targetKind) ||
      (canonicalShusuanKind(chart?.kind) === canonicalShusuanKind(targetKind) && !triggerOptions?.updateShuSuan);
    const manticCast = hasManticCastOptions(targetKind);
    const inheritedOptions = inheritOptions && (!manticCast || chart?.kind === targetKind) ? chart?.params?.options || {} : {};
    const mergedParams = {
      ...(chart?.params || {}),
      ...(overrideParams || {}),
      date: effDate,
      time: effTime,
      zone: effZone,
      latitude: effLat,
      longitude: effLon,
      lat: effLat,
      lon: effLon,
      gender: storedGender,
      // 果老面板存的是字母代码；切换到其他技法时使用数值分宫制默认值，
      // 避免把它带入只接受数字的计算契约。显式传入的目标技法设置仍优先。
      hsys: targetKind !== "qizhengkin" && chart?.kind === "qizhengkin" && overrideParams?.hsys == null
        && typeof chart?.params?.hsys === "string" ? effHsys
        : overrideParams?.hsys ?? chart?.params?.hsys ?? effHsys,
      zodiacal: effZodiacal,
      cityName: effCityName,
      place: effCityName,
      ...(manticCast || targetModule.optionFields?.length || targetKind === "bazi" || targetKind === "qizhengkin" || SHUSUAN_KINDS.has(targetKind)
        ? {
            options: manticCastOptions(targetKind, {
              ...optionDefaults,
              ...inheritedOptions,
              ...(overrideParams?.options || {}),
              ...(targetKind === "bazi"
                ? {
                    gender:
                      typeof overrideParams?.gender === "number"
                        ? overrideParams.gender
                        : typeof (overrideParams as any)?.options?.gender === "number"
                          ? (overrideParams as any).options.gender
                          : numGender,
                  }
                : {}),
            }),
          }
        : {}),
    };
    if(targetKind==='india')Object.assign(mergedParams,indiaWorkspaceDefaults(mergedParams));

    if(prewarm){
      if(!effDate||!effTime||!Number.isFinite(Number(effLat))||!Number.isFinite(Number(effLon)))return;
      parkedWarm.current=warmIdentity;
      void indiaRequests.current!.load(mergedParams,effName,{prewarm:true,signal:triggerOptions?.signal}).catch(()=>{
        if(triggerOptions?.signal?.aborted)parkedWarm.current='';
        // Retry only on a real user action, a changed source, or changed stage.
      });
      return;
    }

    // 奇门专用参数重建
    const qimenParams: Record<string, any> = targetKind === "qimen"
      ? JSON.parse(JSON.stringify({
          ...mergedParams,
          ...(overrideParams as Record<string, any> | undefined),
          paiPanType: (overrideParams as any)?.paiPanType ?? (overrideParams as any)?.options?.paiPanType
            ?? (chart?.kind === "qimen" ? (chart.params as any)?.paiPanType ?? chart.params.options?.paiPanType : undefined) ?? 3,
          qijuMethod: (overrideParams as any)?.qijuMethod ?? (overrideParams as any)?.options?.qijuMethod
            ?? (chart?.kind === "qimen" ? (chart.params as any)?.qijuMethod ?? chart.params.options?.qijuMethod : undefined) ?? "zhirun",
          options: {
            ...(chart?.kind === "qimen" ? chart.params.options : {}),
            ...((overrideParams as any)?.options || {}),
          },
        }))
      : mergedParams;

    // 内存 LRU 排盘缓存命中检查：实现技法间零延迟秒切
    const kinArchiveOptions = targetKind === "qizhengkin"
      ? Object.fromEntries(Object.entries(mergedParams.options || {}).filter(([, value]) => value !== undefined))
      : null;
    const kinOptions = kinArchiveOptions ? { ...kinArchiveOptions, ...qizhengKinDayBoundaryOptions(mergedParams) } : null;
    const effectiveParamsForCache = targetKind === "qimen" ? qimenParams
      : kinOptions ? { ...mergedParams, options: kinOptions } : mergedParams;
    // Editing an existing natal chart must use the full endpoint: the narrow
    // calculate contract discards classical and sidereal settings.
    const fullAstrology = targetKind === "astrology" && Boolean(triggerOptions?.fullAstrology ||
      (triggerOptions?.force && chart?.kind === "astrology"));
    const cacheKey = computeTechniqueCacheKey(targetKind, effectiveParamsForCache, { fullAstrology });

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
        setNotice("");
        publishResult(instantChart, cached.profileKey === requestProfileKey ? requestProfileKey : null);
        return;
      }
    }

    const epoch = ++calculateEpoch.current;
    setCalculating(true);
    setNotice("");

    // Both routes share the local calendar. Native requests carry only core options.
    if (targetKind === "qimen") {
      const decision = resolveQimenRoute(qimenParams);
      let calendar: QimenCalendarSource | undefined;
      const localChart = () => buildLocalQimenChart(qimenParams, {
        computeQimenFull: params => computeQimenFull(params, calendar),
      }) as unknown as Chart;

      resolveQimenCalendar(qimenParams)
        .then(resolved => {
          if (epoch !== calculateEpoch.current) return;
          calendar = resolved;
          return decision.needsLocalEngine ? localChart() : calculateQimenWorkspace(effName, qimenParams, resolved);
        })
        .then(data => {
          if (data && epoch === calculateEpoch.current) {
            setCachedTechniqueChart(cacheKey, data, requestProfileKey);
            publishResult(data);
          }
        })
        .catch(error => {
          if (epoch !== calculateEpoch.current) return;
          const message = techniqueCalculationErrorMessage(error, targetKind, targetModule.label);
          if (calendar && decision.needsLocalEngine) {
            setNotice(message);
            return;
          }
          try {
            const offlineChart = localChart();
            const note = calendar ? "核心请求失败，已改用本地引擎" : "历法服务请求失败，已使用离线历法与本地引擎";
            setNotice(`${message}（${note}）`);
            publishResult(offlineChart);
          } catch (localError) {
            setNotice(`${message} ${techniqueCalculationErrorMessage(localError, targetKind, targetModule.label)}`);
          }
        })
        .finally(() => {
          if (epoch === calculateEpoch.current) setCalculating(false);
        });
      return;
    }
    // 七政本命：优先 `/charts/calculate {kind:"qizhengkin"}` 的契约全段
    // （chart/planets/houses/dasha/transit/electional/zhangguo/shensha/mansions/
    // sections/snapshot）。仅当契约端点 501/NOT_MIGRATED 或结构不可用时，才回退
    // `qizheng/natal` 本命盘，并在结果里显式标记「契约段未取数」，绝不补造。
    if (targetKind === "qizhengkin") {
      const epochNow = calculateEpoch.current;
      // The editor uses undefined for unset options. Archived charts require JSON values.
      const params = Object.fromEntries(Object.entries(mergedParams).filter(([, value]) => value !== undefined)) as typeof mergedParams;
      params.options = kinArchiveOptions ?? {};
      const shellChart: Chart = {
        kind: "qizhengkin",
        name: effName,
        coreVersion: "qizhengkin-contract-panel-1.0",
        calculatedAt: new Date().toISOString(),
        params,
        result: {},
      };
      const fallbackToNatal = async (contractReason: string) => {
        try {
          const response = await invokeUniversalBackendRpc<any>("qizheng/natal", { ...params, ...kinOptions, gender: effGender });
          if (epochNow !== calculateEpoch.current) return;
          const native: any = normalizeQizhengNatal(response?.Result ?? response);
          if (!native || typeof native !== "object" || !Array.isArray(native.planets)) {
            throw new Error("qizheng/natal 未返回可用本命盘（缺 planets）");
          }
          const natalChart: Chart = {
            ...shellChart,
            coreVersion: "qizheng-natal-panel-1.0",
            result: {
              ...native,
              qizhengkinContract: {
                mode: "natal-only",
                endpoint: "/charts/calculate",
                fallbackEndpoint: "qizheng/natal",
                reason: contractReason,
              },
            },
          };
          setCachedTechniqueChart(cacheKey, natalChart, requestProfileKey);
          publishResult(natalChart);
          setNotice(
            `七政盘面数据不完整：${contractReason}；已按可用的本命盘展示`
            + "（缺失项显示「未取数」）。",
          );
        } catch (natalError) {
          if (epochNow !== calculateEpoch.current) return;
          const natalReason = techniqueCalculationErrorMessage(natalError, targetKind, targetModule.label);
          setNotice(`七政盘面数据不完整：${contractReason}；本命盘取数亦失败：${natalReason}`);
          publishResult({
            ...shellChart,
            result: {
              qizhengkinContract: {
                mode: "unavailable",
                endpoint: "/charts/calculate",
                fallbackEndpoint: "qizheng/natal",
                reason: contractReason,
                fallbackReason: natalReason,
              },
            },
          });
        }
      };

      (async () => {
        try {
          const data = await publicApi<any>("/charts/calculate", "POST", {
            kind: "qizhengkin",
            name: effName,
            // 果老工作台使用 Swiss 字母分宫制，坚七政契约只接受数值且引擎不使用此项。
            // 仅从该请求中移除字母值；shellChart 仍保留原选择供工作台和存档使用。
            // 星阙以男命算法计算性别未知的盘，档案仍记住用户的选择。
            params: { ...params, gender: effGender, options: kinOptions, hsys: typeof params.hsys === "number" ? params.hsys : undefined },
          });
          if (epochNow !== calculateEpoch.current) return;
          const pan = data?.result ?? data;
          if (!isQizhengkinContract(pan)) {
            await fallbackToNatal("契约结构不可用（缺 qizheng.chart/planets/houses 全段）");
            return;
          }
          const contractChart: Chart = {
            ...shellChart,
            coreVersion: String(pan.engine || shellChart.coreVersion),
            result: {
              ...pan,
              qizhengkinContract: { mode: "contract", endpoint: "/charts/calculate" },
            },
          };
          setCachedTechniqueChart(cacheKey, contractChart, requestProfileKey);
          publishResult(contractChart);
          setNotice("");
        } catch (error) {
          if (epochNow !== calculateEpoch.current) return;
          await fallbackToNatal(qizhengkinContractFailureReason(error));
        } finally {
          if (epochNow === calculateEpoch.current) setCalculating(false);
        }
      })();
      return;
    }
    if (isClientComputedKind(targetKind)) {
      const nowIso = new Date().toISOString();
      const clientChart: Chart = {
        kind: targetKind,
        name: effName,
        coreVersion: "client-interactive-1.0",
        calculatedAt: nowIso,
        params: mergedParams,
        result: {},
      };
      setCachedTechniqueChart(cacheKey, clientChart, requestProfileKey);
      setCalculating(false);
      publishResult(clientChart);
      return;
    }

    // The auxiliary workbench carries classical and display choices beyond
    // the narrow calculate contract. Use the full native Germany endpoint so
    // those choices are calculated and remain attached to the resulting chart.
    const singleParams = Object.fromEntries(Object.entries(mergedParams).filter(([key]) => !key.startsWith("second")));
    if (singleParams.options && typeof singleParams.options === "object") {
      singleParams.options = Object.fromEntries(Object.entries(singleParams.options).filter(([key]) => !key.startsWith("second")));
    }
    const calculation = targetKind==='india'
      ? indiaRequests.current!.load(mergedParams,effName,{force:triggerOptions?.force})
      : targetKind === "germany"
      ? calculateChartNative<Chart>({ kind: targetKind, name: effName, params: mergedParams, fullGermany: true })
      : fullAstrology
        ? calculateChartNative<Chart>({ kind: targetKind, name: effName, params: singleParams, fullAstrology: true })
      : targetKind === "chart3d"
        ? calculateChartNative<Chart>({ kind: targetKind, name: effName, params: mergedParams, contractChart3d: true })
      : publicApi<Chart>("/charts/calculate", "POST", { kind: targetKind, name: effName, params: mergedParams });
    calculation
      .then((data) => {
        if (epoch === calculateEpoch.current) {
          // 八字：核心只给四柱/大运等基础段。按原版 BaZi.js 在取数入口把 Java
          // 岁数对齐为虚岁，再用原版前端引擎补齐「五行力量/格局·用神/月令司令」
          // 等桌面端派生段（只补缺、四柱不一致则拒绝合并，见 platform/bazi/）。
          const mergedData = targetKind === "bazi" ? enrichBaziChart(data, mergedParams) : data;
          const enrichedChart: Chart = {
            ...mergedData,
            params: {
              // The narrow 3D endpoint consumes only its own options, while
              // its geocentric details also need the selected natal settings.
              ...(targetKind === "chart3d" ? mergedParams : {}),
              ...mergedData.params,
              ...(manticCast || ["chart3d", "shaozi", "shusuan", "tieban"].includes(targetKind) ? { options: { ...mergedParams.options, ...mergedData.params?.options } } : {}),
              gender:
                typeof mergedData.params?.gender === "string" && (mergedData.params.gender === "male" || mergedData.params.gender === "female")
                  ? mergedData.params.gender
                  : effGender,
              ...(effCityName ? { cityName: effCityName, place: effCityName } : {}),
              // India display choices are not accepted by the calculation
              // contract, but belong to the workspace and its saved chart.
              ...(targetKind === "india" ? Object.fromEntries([
                "indiaSchool", "indiaAspectParadigm", "indiaDirection", "indiaLagnaRef",
                "indiaLangLabel", "indiaNakScheme", "indiaNaisargikaMethod",
              ].filter(key => (mergedParams as Record<string, unknown>)[key] !== undefined)
                .map(key => [key, (mergedParams as Record<string, unknown>)[key]])) : {}),
              ...(targetKind === "synastry" ? {
                name: effName,
                ...((mergedParams as any).secondName ? { secondName: (mergedParams as any).secondName } : {}),
                ...((mergedParams as any).secondCityName ? { secondCityName: (mergedParams as any).secondCityName } : {}),
                // These settings are used by the full relationship panels, but
                // the strict initial calculation response does not echo them.
                ...Object.fromEntries(["siderealAyanamsa", "userAyanT0", "userAyanDeg", "termsVariant", "triplicity",
                  "lotReversal", "sectBuffer", "aspectModel", "lotsDocReverse"]
                  .filter(key => (mergedParams as Record<string, unknown>)[key] !== undefined)
                  .map(key => [key, (mergedParams as Record<string, unknown>)[key]])),
              } : {}),
            },
          };
          setCachedTechniqueChart(cacheKey, enrichedChart, requestProfileKey);
          publishResult(enrichedChart);
        }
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
        }
      });
  }
  warmTrigger.current=signal=>triggerTechnique('india',undefined,undefined,{prewarm:true,signal});

  return {
    calculating,
    setCalculating,
    formError,
    setFormError,
    calculateEpoch,
    triggerTechnique,
    indiaChartRequests:indiaRequests.current,
    clearCache,
  };
}

