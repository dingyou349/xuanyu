import { ApiError } from "../api";
import { pairComputationSignature, type PairComputedResults } from "./pairContext";
import { isDirectedFigureKey } from "../direction/directedFigureSettings";
import { buildDerivedMountAggregate, DERIVED_MOUNT_PARTS } from "./derivedMountKeys";
import {
  asRecord,
  AutomaticTechniqueUnavailable,
  createTechniqueComputationCache,
  defaultCalculate,
  sourceParams,
  withZiweiScope,
  ziweiPerson,
  type ChartSourceInput,
  type ComputationOptions,
  type DataRecord,
  type SourceParamsResult,
  type TechniqueComputationCache,
} from "./pairComputationSources";
import {
  computePairRelationships,
  computeSingleTechniqueLayer,
  RELATIVE_KEYS,
  type PairRunContext,
} from "./pairTechniqueRunner";

export { createTechniqueComputationCache, sourceParams, withZiweiScope, ziweiPerson };
export type { SourceParamsResult, TechniqueComputationCache };

/** Source-bound results live in the AI view; never overwrite another page's latest snapshot. */
export async function preparePairTechniqueResults(
  self: ChartSourceInput,
  partner: ChartSourceInput | null,
  keys: string[],
  options: ComputationOptions = {},
): Promise<PairComputedResults> {
  const selfRec = asRecord(self);
  const partnerRec = partner ? asRecord(partner) : null;
  const calculated: PairComputedResults = {
    signature: pairComputationSignature(self, partner, keys),
    self: {},
    partner: {},
    relationships: [],
  };
  const calculate = options.calculate || defaultCalculate;
  const selected = [...new Set(keys)];
  const cache = [new Map<string, Promise<unknown>>(), new Map<string, Promise<unknown>>()];
  const localSnapshots = [new Map<string, Promise<string>>(), new Map<string, Promise<string>>()];
  const ziweiCharts: Array<Promise<{ params: DataRecord; result: unknown }> | undefined> = [undefined, undefined];
  const astroSnapshots: Array<Promise<{ content: string; complete: boolean }> | undefined> = [undefined, undefined];
  const incomplete = [new Set<string>(), new Set<string>()];

  const publish = () => {
    if (!options.signal?.aborted) {
      options.onProgress?.({
        ...calculated,
        self: { ...calculated.self },
        partner: { ...calculated.partner },
        relationships: [...calculated.relationships],
      });
    }
  };
  const cachedAstrology = (index: number, natalParams: DataRecord) => {
    let task = cache[index]!.get("astrology");
    if (!task) {
      task = calculate("astrology", natalParams, options.signal);
      cache[index]!.set("astrology", task);
    }
    return task;
  };
  const ziweiChart = (source: DataRecord, index: number) => {
    let task = ziweiCharts[index];
    if (!task) {
      task = import("./ziweiMountSnapshot").then((mount) =>
        mount.calculateZiweiMountChart(
          ziweiPerson(source).birth,
          options.signal,
          (payload) => calculate("ziwei-contract", asRecord(payload), options.signal),
        ),
      );
      ziweiCharts[index] = task;
    }
    return task;
  };

  const runCtx: PairRunContext = {
    selected,
    options,
    calculate,
    cache,
    localSnapshots,
    astroSnapshots,
    incomplete,
    cachedAstrology,
    ziweiChart,
  };

  const selectedSet = new Set(selected);
  const withAggregate = selectedSet.has("astrochart_like");
  const jobKeys = selected.filter((key) => !RELATIVE_KEYS.has(key) && key !== "astrochart_like");
  if (withAggregate) for (const [key] of DERIVED_MOUNT_PARTS) if (!jobKeys.includes(key)) jobKeys.push(key);
  const derivedParts: Array<PairComputedResults["self"]> = [{}, {}];
  const publishAggregate = (index: number) => {
    const parts = derivedParts[index]!;
    if (!DERIVED_MOUNT_PARTS.every(([key]) => parts[key])) return;
    (index ? calculated.partner : calculated.self).astrochart_like = {
      ...buildDerivedMountAggregate(parts),
      parts: { ...parts },
    };
  };
  const jobs = jobKeys.flatMap((key) =>
    (partnerRec ? [selfRec, partnerRec] : [selfRec]).map((source, index) => ({ key, source, index })),
  );
  let next = 0;
  async function worker() {
    while (next < jobs.length && !options.signal?.aborted) {
      const { key, source, index } = jobs[next++]!;
      const target = index ? calculated.partner : calculated.self;
      let entry: PairComputedResults["self"][string];
      const resultCache = options.archiveOnly && key === "germany" ? undefined : options.cache;
      try {
        const value =
          resultCache?.read(source, key) ?? (await computeSingleTechniqueLayer(runCtx, source, index, key));
        const body = typeof value === "string" ? { content: value } : value;
        if (options.signal?.aborted) break;
        if (!body.content.trim() || /\bundefined\b|\bNaN\b/.test(body.content)) throw Error("未取得可用的完整快照");
        entry = { ...body, status: "ready", ...(incomplete[index]!.has(key) ? { partial: true } : {}) };
        if (!incomplete[index]!.has(key) && calculated.signature === pairComputationSignature(self, partner, keys)) {
          resultCache?.set(source, key, body);
        }
      } catch (error) {
        if (options.signal?.aborted) break;
        entry = {
          content: `未提供：${error instanceof Error ? error.message : String(error)}`,
          status: "missing",
          ...(error instanceof AutomaticTechniqueUnavailable ||
          (error instanceof ApiError && error.status === 501 && error.code === "NOT_MIGRATED")
            ? { reason: "unsupported" as const }
            : {}),
        };
      }
      if (selectedSet.has(key)) target[key] = entry;
      if (withAggregate && DERIVED_MOUNT_PARTS.some(([part]) => part === key)) {
        derivedParts[index]![key] = entry;
        publishAggregate(index);
      }
      publish();
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, () => worker()));
  if (options.signal?.aborted) throw Error("计算已取消");
  if (!partnerRec) return calculated;

  await computePairRelationships({
    selfRec,
    partnerRec,
    selected,
    calculated,
    signal: options.signal,
    ziweiChart,
    publish,
  });
  return calculated;
}

/** Reuse the same source-bound calculations without issuing a second person's requests. */
export function prepareSingleTechniqueResults(
  source: ChartSourceInput,
  keys: string[],
  options: ComputationOptions = {},
): Promise<PairComputedResults> {
  return preparePairTechniqueResults(source, null, keys, options);
}

/** Single-chart counterpart of pair computation, kept local to the AI view. */
export async function prepareSingleDirectedFigureResults(
  source: ChartSourceInput,
  keys: string[],
  signal?: AbortSignal,
  onProgress?: (results: Record<string, { content: string; status: "ready" | "missing" }>) => void,
): Promise<Record<string, { content: string; status: "ready" | "missing" }>> {
  const { computeDirectedFigureSnapshot } = await import("./directedFigureComputation");
  const results: Record<string, { content: string; status: "ready" | "missing" }> = {};
  await Promise.all(
    [...new Set(keys)].filter(isDirectedFigureKey).map(async (key) => {
      try {
        const sourceRec = asRecord(source);
        const content = await computeDirectedFigureSnapshot(sourceRec, sourceParams(sourceRec, key), key, signal);
        if (signal?.aborted) return;
        results[key] = { content, status: "ready" };
      } catch (error) {
        if (signal?.aborted) return;
        results[key] = {
          content: `未提供：${error instanceof Error ? error.message : String(error)}`,
          status: "missing",
        };
      }
      if (!signal?.aborted) onProgress?.({ ...results });
    }),
  );
  if (signal?.aborted) throw Error("计算已取消");
  return results;
}
