/**
 * Tiered speculative prewarming for chart calculations and studio dependencies.
 *
 * - Tier 0 (`startApplication`): warms cached WASM on boot; optionally fetches core
 *   engine in the background on fast non-saveData connections.
 * - Tier 1 (`WanxiangPage` / `/techniques`): sequentially precomputes the active
 *   profile's top-5 high-frequency charts (`astrology`, `bazi`, `ziwei`, `qizhengkin`,
 *   `india`) into L2 IndexedDB using `priority: "idle"`, so any foreground click
 *   immediately preempts idle work. Automatically degrades to pointer-intent-only
 *   on low-power / saveData / slow-network devices.
 * - Tier 2 (`pointerdown` / hover): warms the target technique's workspace JS chunk
 *   and (when engine is already warm) triggers an idle L2 fill for that technique.
 */
import { publicApi } from "./api";
import { usesDeviceBrowserCalculation } from "./platform/apiTransport";
import { isBrowserCalculationEngineReady, warmBrowserCalculationEngine } from "./platform/browserCalculation";
import {
  buildContractChartCacheKey,
  getPersistentChart,
  getPersistentChartSync,
  setPersistentChart,
} from "./platform/chartPersistentCache";
import { indiaChartRequestKey, indiaWorkspaceDefaults } from "./platform/india/indiaChartRequests";
import { qizhengKinDayBoundaryOptions } from "./platform/qizheng/qizhengDayBoundary";
import { preloadResultWorkspace } from "./resultWorkspaceLoaders";
import type { UserProfile } from "./profile/profileManager";
import type { Chart } from "./types";

interface NetworkInfoLike {
  saveData?: boolean;
  effectiveType?: string;
}

const TOP_FIVE_KINDS = ["astrology", "bazi", "ziwei", "qizhengkin", "india"] as const;
type TopFiveKind = (typeof TOP_FIVE_KINDS)[number];
let latestPrewarmProfile: UserProfile | undefined;

export function setActivePrewarmProfile(profile: UserProfile | undefined): void {
  latestPrewarmProfile = profile;
}

function isDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

/** Returns false on save-data, 2G, low-core/low-RAM mobile devices, or hidden tabs. */
export function canRunBackgroundPrewarm(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (isDocumentHidden()) return false;
  const nav = navigator as Navigator & { connection?: NetworkInfoLike; deviceMemory?: number };
  if (nav.connection?.saveData) return false;
  if (nav.connection?.effectiveType === "slow-2g" || nav.connection?.effectiveType === "2g") return false;
  if (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) return false;
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) return false;
  return true;
}

export function canBackgroundDownloadCoreEngine(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (document.visibilityState === "hidden") return false;
  const nav = navigator as Navigator & { connection?: NetworkInfoLike };
  if (nav.connection?.saveData) return false;
  return nav.connection?.effectiveType !== "slow-2g" && nav.connection?.effectiveType !== "2g";
}

function isProfileComplete(profile: UserProfile | undefined): profile is UserProfile {
  return Boolean(
    profile &&
      profile.date &&
      profile.time &&
      profile.zone &&
      Number.isFinite(Number(profile.latitude)) &&
      Number.isFinite(Number(profile.longitude)),
  );
}

function buildPrewarmParams(kind: TopFiveKind, profile: UserProfile): Record<string, unknown> {
  const gender = profile.gender === "female" ? "female" : "male";
  const time = profile.time.length === 5 ? `${profile.time}:00` : profile.time;
  const base: Record<string, unknown> = {
    date: profile.date,
    time,
    zone: profile.zone,
    latitude: Number(profile.latitude),
    longitude: Number(profile.longitude),
    lat: Number(profile.latitude),
    lon: Number(profile.longitude),
    gender,
    ...(profile.cityName ? { cityName: profile.cityName, place: profile.cityName } : {}),
  };
  if (kind === "astrology") {
    return { ...base, hsys: 1, zodiacal: 0 };
  }
  if (kind === "bazi") {
    return { ...base, options: { gender: gender === "female" ? 0 : 1 } };
  }
  if (kind === "qizhengkin") {
    return { ...base, options: qizhengKinDayBoundaryOptions(base) };
  }
  if (kind === "india") {
    return indiaWorkspaceDefaults({ ...base, hsys: 1, zodiacal: 0 });
  }
  return base;
}

async function prewarmSingleKind(kind: TopFiveKind, profile: UserProfile, signal: AbortSignal): Promise<void> {
  if (signal.aborted || document.visibilityState === "hidden") return;
  const params = buildPrewarmParams(kind, profile);
  const name = profile.name || "命主";

  if (kind === "india") {
    const indiaKey = indiaChartRequestKey(params);
    if (getPersistentChartSync<Chart>("india", indiaKey)) return;
    const l2 = await getPersistentChart<Chart>("india", indiaKey);
    if (l2 || signal.aborted) return;
    const chart = await publicApi<Chart>(
      "/charts/calculate",
      "POST",
      { kind: "india", name, params },
      signal,
      { priority: "idle" },
    );
    if (signal.aborted) return;
    const rec = chart?.result as Record<string, unknown> | undefined;
    if (rec?.chart && rec?.jyotish) {
      setPersistentChart("india", indiaKey, chart);
    }
    return;
  }

  const contractKey = buildContractChartCacheKey(kind, params);
  if (!contractKey) return;
  const existing = getPersistentChartSync<Chart>("contract", contractKey)
    ?? (await getPersistentChart<Chart>("contract", contractKey));
  if (signal.aborted) return;

  if (!existing) {
    if (kind === "qizhengkin") {
      const data = await publicApi<{ result?: Record<string, unknown> }>(
        "/charts/calculate",
        "POST",
        { kind: "qizhengkin", name, params: { ...params, hsys: undefined } },
        signal,
        { priority: "idle" },
      );
      if (signal.aborted) return;
      const pan = (data?.result ?? data) as Record<string, unknown> | undefined;
      if (pan && typeof pan === "object" && (pan.qizheng || pan.sections)) {
        const contractChart: Chart = {
          kind: "qizhengkin",
          name,
          coreVersion: String(pan.engine || "qizhengkin-contract-panel-1.0"),
          calculatedAt: new Date().toISOString(),
          params: params as unknown as Chart["params"],
          result: { ...pan, qizhengkinContract: { mode: "contract", endpoint: "/charts/calculate" } },
        };
        setPersistentChart("contract", contractKey, contractChart);
      }
    } else {
      const chart = await publicApi<Chart>(
        "/charts/calculate",
        "POST",
        { kind, name, params },
        signal,
        { priority: "idle" },
      );
      if (signal.aborted) return;
      if (chart && typeof chart === "object" && chart.result) {
        setPersistentChart("contract", contractKey, {
          ...chart,
          params: {
            ...chart.params,
            ...(profile.cityName ? { cityName: profile.cityName, place: profile.cityName } : {}),
          },
        });
      }
    }
  }

  if (kind === "qizhengkin" && !signal.aborted && typeof indexedDB !== "undefined") {
    const [{ prefetchGuolaoFullChart }, { qizhengFieldsFromParams }] = await Promise.all([
      import("./renderers/qizheng/qizhengFullChart"),
      import("./renderers/qizheng/qizhengStudioModel"),
    ]);
    if (!signal.aborted) {
      prefetchGuolaoFullChart(params, qizhengFieldsFromParams(params), name);
    }
  }
}

/**
 * Tier 1: enters `/techniques`, waits for idle, warms core WASM + top-5 JS chunks,
 * then sequentially populates L2 IndexedDB for the active profile with `idle` priority.
 */
export function scheduleProfileTop5Prewarm(profile: UserProfile | undefined): () => void {
  latestPrewarmProfile = profile;
  if (!isProfileComplete(profile) || !canRunBackgroundPrewarm()) return () => {};
  const controller = new AbortController();
  let idleId: number | undefined;
  let timerId: number | undefined;

  const start = () => {
    void (async () => {
      if (controller.signal.aborted || isDocumentHidden()) return;
      if (usesDeviceBrowserCalculation()) {
        const warmed = await warmBrowserCalculationEngine({ allowDownload: true });
        if (!warmed || controller.signal.aborted) return;
      }
      for (const kind of TOP_FIVE_KINDS) {
        if (controller.signal.aborted || isDocumentHidden()) return;
        preloadResultWorkspace(kind);
        try {
          await prewarmSingleKind(kind, profile, controller.signal);
        } catch {
          /* Best-effort idle prewarm never surfaces errors to the user. */
        }
      }
    })();
  };

  if (typeof window.requestIdleCallback === "function") {
    idleId = window.requestIdleCallback(start, { timeout: 1400 });
  } else {
    timerId = window.setTimeout(start, 650);
  }

  return () => {
    controller.abort();
    if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
    if (timerId !== undefined) window.clearTimeout(timerId);
  };
}

/**
 * Tier 2: invoked on `pointerdown` / hover over a technique card so even devices in
 * power-saving mode get a 150-300ms head-start when the WASM engine is already ready.
 */
export function warmTechniqueOnPointerIntent(kind: string, profile: UserProfile | undefined = latestPrewarmProfile): void {
  if (!isProfileComplete(profile)) return;
  if (!TOP_FIVE_KINDS.includes(kind as TopFiveKind)) return;
  if (usesDeviceBrowserCalculation() && !isBrowserCalculationEngineReady()) return;
  const controller = new AbortController();
  void prewarmSingleKind(kind as TopFiveKind, profile, controller.signal).catch(() => {});
}

/**
 * Launches parallel secondary dependencies the moment a user enters qizheng or liuren
 * so the studio does not wait sequentially after the entry contract calculation.
 */
export function prefetchTechniqueEntryDependencies(
  resolvedKind: string,
  launchParams: Record<string, unknown>,
  launchName: string,
): void {
  if ((resolvedKind === "qizhengkin" || resolvedKind === "qizheng") && typeof indexedDB !== "undefined") {
    void Promise.all([
      import("./renderers/qizheng/qizhengFullChart"),
      import("./renderers/qizheng/qizhengStudioModel"),
    ])
      .then(([{ prefetchGuolaoFullChart }, { qizhengFieldsFromParams }]) => {
        prefetchGuolaoFullChart(launchParams, qizhengFieldsFromParams(launchParams), launchName);
      })
      .catch(() => {});
  }
  if (resolvedKind === "liureng-gods") {
    void Promise.all([
      import("./platform/liureng/liurenSource"),
      import("./platform/tauriBridge"),
    ])
      .then(([{ liurenEventRequests, optionsFrom, validPlace, placeFrom, rememberPrefetchedLiurenAstro }, { calculateChartNative }]) => {
        const place = placeFrom(launchParams);
        if (!validPlace(place)) return;
        const reqs = liurenEventRequests(launchParams, optionsFrom(launchParams));
        const promise = calculateChartNative(reqs.astro);
        rememberPrefetchedLiurenAstro(reqs.astro, promise);
        void promise.catch(() => {});
      })
      .catch(() => {});
  }
}
