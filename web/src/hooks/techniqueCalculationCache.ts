import type { MutableRefObject } from "react";
import type { Chart } from "../types";
import { canonicalSourceValue } from "../ai/sourceIdentity";
import { INDIA_CHART_CACHE_REV } from "../platform/india/indiaChartRequests";

export interface TechniqueTriggerOptions {
  force?: boolean;
  fullAstrology?: boolean;
  profileKey?: string;
  temporaryOwnerKey?: string;
  prewarm?: boolean;
  signal?: AbortSignal;
  updateShuSuan?: boolean;
  inPlace?: boolean;
  deferSessionPersist?: boolean;
  freshProfile?: boolean;
  menuId?: string;
  subtabId?: string;
}

export interface TechniqueChartCacheEntry {
  chart: Chart;
  profileKey: string;
}

const MAX_TECHNIQUE_CACHE_ENTRIES = 128;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * 技法排盘结果内存 LRU 高速缓存键。
 * 针对相同生辰参数（date/time/zone/lat/lon/gender/options），在技法切换时实现零延迟即时呈现（0ms 切换），
 * 彻底消除每次切技法、切子页签时重复调用核心与空白骨架屏闪烁。
 */
export function computeTechniqueCacheKey(
  targetKind: string,
  params: Record<string, unknown>,
  options?: { fullAstrology?: boolean },
): string {
  return canonicalSourceValue({
    targetKind,
    endpoint: targetKind === "astrology" && options?.fullAstrology ? "full" : "standard",
    params: JSON.parse(JSON.stringify(params)) as unknown,
    ...(targetKind === "india" ? { revision: INDIA_CHART_CACHE_REV, day: new Date().toISOString().slice(0, 10) } : {}),
  });
}

export function pickDefinedKeys(
  source: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  return Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));
}

export function getLruTechniqueChart(
  cache: Map<string, TechniqueChartCacheEntry>,
  key: string,
): TechniqueChartCacheEntry | undefined {
  const item = cache.get(key);
  if (item) {
    cache.delete(key);
    cache.set(key, item);
  }
  return item;
}

export function setLruTechniqueChart(
  cache: Map<string, TechniqueChartCacheEntry>,
  key: string,
  chartItem: Chart,
  profileKey: string,
): void {
  if (cache.size >= MAX_TECHNIQUE_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { chart: chartItem, profileKey });
}

export function parseIndiaStageMode(serialized: string): unknown {
  const parsed: unknown = JSON.parse(serialized);
  return isRecord(parsed) ? parsed.indiaStageMode : undefined;
}

export function buildVargaPrewarmParams(
  rawParams: Record<string, unknown>,
  fractal: number,
): Record<string, unknown> {
  const options = isRecord(rawParams.options) ? rawParams.options : null;
  return {
    ...rawParams,
    chartnum: fractal,
    ...(options ? { options: { ...options, chartnum: fractal } } : {}),
  };
}

export function scheduleIdleWarm(
  enabled: boolean,
  parkedRef: MutableRefObject<string>,
  identity: string,
  onRun: (signal: AbortSignal) => void,
  watchForm = false,
  delayMs = 1200,
): (() => void) | undefined {
  if (!enabled) return;
  let timer: number | undefined;
  let idle: number | undefined;
  let controller: AbortController | undefined;
  const cancel = () => {
    window.clearTimeout(timer);
    if (idle !== undefined) window.cancelIdleCallback?.(idle);
    controller?.abort();
  };
  const schedule = () => {
    cancel();
    if (document.visibilityState === "hidden" || parkedRef.current === identity) return;
    timer = window.setTimeout(() => {
      const run = () => {
        if (document.visibilityState === "hidden") return;
        controller = new AbortController();
        onRun(controller.signal);
      };
      if (window.requestIdleCallback) idle = window.requestIdleCallback(run, { timeout: 1500 });
      else run();
    }, delayMs);
  };
  const visibility = () => (document.visibilityState === "hidden" ? cancel() : schedule());
  const input = (event: Event) => {
    if ((event.target as Element | null)?.closest?.("form")) {
      parkedRef.current = "";
      schedule();
    }
  };
  schedule();
  document.addEventListener("visibilitychange", visibility);
  if (watchForm) {
    document.addEventListener("input", input);
    document.addEventListener("change", input);
  }
  return () => {
    cancel();
    document.removeEventListener("visibilitychange", visibility);
    if (watchForm) {
      document.removeEventListener("input", input);
      document.removeEventListener("change", input);
    }
  };
}
