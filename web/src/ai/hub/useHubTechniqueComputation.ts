import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_TECHNIQUE_KEYS, SUPPORTED_TECHNIQUES } from "../../aiTechniqueContext";
import {
  DIRECTED_FIGURES_SETTINGS_EVENT, directedFigureSettingsFingerprint, isDirectedFigureKey,
} from "../../direction/directedFigureSettings";
import { CLASSICAL_GLOBALS_EVENT } from "../../renderers/astroClassical/classicalChartGlobals.js";
import { GLOBAL_SETTINGS_EVENT } from "../../shell/globalSettings";
import { TONGSHU_SETTINGS_EVENT } from "../../platform/calendar/tongshuSettings";
import type { Chart } from "../../types";
import type { TechniquePreviewLayer } from "../AiTechniqueSelector";
import { createCaseTechniqueCache, prepareCaseTechniqueResults, type CaseTechniqueCache } from "../caseTechniqueComputation";
import {
  createTechniqueComputationCache, preparePairTechniqueResults, prepareSingleDirectedFigureResults,
  prepareSingleTechniqueResults, type TechniqueComputationCache,
} from "../pairComputation";
import {
  buildPairTechniqueContext, buildSingleTechniqueContext, pairComputationSignature, type PairComputedResults,
} from "../pairContext";
import { sourceSignature } from "../sourceIdentity";
import { listTechniqueSnapshots, resolveTechniqueSnapshotForChart, TECHNIQUE_SNAPSHOT_EVENT } from "../techniqueSnapshots";
import { useProgressionDateRevision } from "../useProgressionDateRevision";
import { inferOwnCaseKey } from "./hubChartAndGuide";
import { useHubArchiveSelection } from "./useHubArchiveSelection";

const COMPUTE_TIMEOUT_MS = 30000;

export type ComputePhaseStatus = "idle" | "computing" | "ready" | "stopped" | "timeout";

export interface UseHubTechniqueComputationParams {
  currentChart?: Chart | null;
  sourceLaunchId?: number;
  selectedTechniqueKeys: string[];
  hasCustomPolicy: boolean;
  enabled: boolean;
  hasCoordinator: boolean;
  requiredSourceSignature?: string;
}

export function useHubTechniqueComputation({
  currentChart,
  sourceLaunchId,
  selectedTechniqueKeys,
  hasCustomPolicy,
  enabled,
  hasCoordinator,
  requiredSourceSignature,
}: UseHubTechniqueComputationParams) {
  const [snapshotTick, setSnapshotTick] = useState(0);
  const [directedRev, setDirectedRev] = useState(0);
  const [singleRetryTick, setSingleRetryTick] = useState(0);
  const [pairRetryTick, setPairRetryTick] = useState(0);
  const [directedRetryTick, setDirectedRetryTick] = useState(0);
  const [singleStatus, setSingleStatus] = useState<ComputePhaseStatus>("idle");
  const [pairStatus, setPairStatus] = useState<ComputePhaseStatus>("idle");
  const [directedComputing, setDirectedComputing] = useState(false);

  const [singleComputed, setSingleComputed] = useState<PairComputedResults | null>(null);
  const [pairComputed, setPairComputed] = useState<PairComputedResults | null>(null);
  const [caseComputed, setCaseComputed] = useState<{
    sourceKey: string;
    result: PairComputedResults;
  } | null>(null);
  const [directedState, setDirectedState] = useState<{
    sig: string;
    entries: Record<string, { content: string; status: "ready" | "missing" }>;
  }>({ sig: "", entries: {} });

  const resetComputed = useCallback(() => {
    setSingleComputed(null);
    setPairComputed(null);
    setCaseComputed(null);
    setSingleStatus("idle");
    setPairStatus("idle");
  }, []);

  const archive = useHubArchiveSelection({
    currentChart,
    sourceLaunchId,
    enabled,
    hasCoordinator,
    onSourceEpochReset: resetComputed,
  });

  const { effectiveSelfChart, effectivePartnerChart } = archive;
  const cacheRef = useRef<TechniqueComputationCache | null>(null);
  if (!cacheRef.current) cacheRef.current = createTechniqueComputationCache();
  const caseCacheRef = useRef<CaseTechniqueCache | null>(null);
  if (!caseCacheRef.current) caseCacheRef.current = createCaseTechniqueCache();

  const singleAbortRef = useRef<{ controller: AbortController; stop: () => void } | null>(null);
  const pairAbortRef = useRef<{ controller: AbortController; stop: () => void } | null>(null);

  const ownCaseKey = useMemo(() => inferOwnCaseKey(effectiveSelfChart), [effectiveSelfChart]);
  const isCaseLike = Boolean(effectiveSelfChart && (effectiveSelfChart.recordType === "case" || ownCaseKey));
  const effectiveKeys = useMemo(() => {
    if (hasCustomPolicy) return [...new Set(selectedTechniqueKeys)];
    if (isCaseLike && ownCaseKey) return [ownCaseKey];
    return [...DEFAULT_TECHNIQUE_KEYS];
  }, [hasCustomPolicy, isCaseLike, ownCaseKey, selectedTechniqueKeys]);

  const progRev = useProgressionDateRevision(effectiveSelfChart, effectivePartnerChart, effectiveKeys);

  useEffect(() => {
    const onSnapshot = () => {
      setSnapshotTick((n) => n + 1);
      if (effectiveSelfChart) {
        const snaps = listTechniqueSnapshots();
        setDirectedState((prev) => {
          const nextEntries = { ...prev.entries };
          let changed = false;
          for (const key of Object.keys(nextEntries)) {
            const def = SUPPORTED_TECHNIQUES.find((t) => t.key === key);
            if (resolveTechniqueSnapshotForChart(def?.originalKey || key, effectiveSelfChart, snaps)) {
              delete nextEntries[key];
              changed = true;
            }
          }
          return changed ? { ...prev, entries: nextEntries } : prev;
        });
      }
    };
    const onDirected = () => {
      caseCacheRef.current = createCaseTechniqueCache();
      setDirectedRev((n) => n + 1);
    };
    const events = [
      DIRECTED_FIGURES_SETTINGS_EVENT,
      "horosa:divination-judge-globals-changed",
      GLOBAL_SETTINGS_EVENT,
      CLASSICAL_GLOBALS_EVENT,
      TONGSHU_SETTINGS_EVENT,
    ];
    window.addEventListener(TECHNIQUE_SNAPSHOT_EVENT, onSnapshot);
    window.addEventListener("xuanyu:ai-snapshot-changed", onSnapshot);
    for (const ev of events) window.addEventListener(ev, onDirected);
    return () => {
      window.removeEventListener(TECHNIQUE_SNAPSHOT_EVENT, onSnapshot);
      window.removeEventListener("xuanyu:ai-snapshot-changed", onSnapshot);
      for (const ev of events) window.removeEventListener(ev, onDirected);
    };
  }, [effectiveSelfChart]);

  const lockedWorkbench = Boolean(
    requiredSourceSignature !== undefined && !archive.selfOverrideSet && !effectivePartnerChart,
  );
  const caseSourceKey = useMemo(
    () => (effectiveSelfChart ? `${sourceSignature(effectiveSelfChart)}:${progRev}:${directedRev}` : ""),
    [directedRev, effectiveSelfChart, progRev],
  );
  const compSig = useMemo(
    () =>
      effectiveSelfChart
        ? pairComputationSignature(effectiveSelfChart, effectivePartnerChart, effectiveKeys)
        : "",
    [directedRev, effectiveKeys, effectivePartnerChart, effectiveSelfChart, progRev],
  );
  const keysSignature = useMemo(() => effectiveKeys.join(","), [effectiveKeys]);

  useEffect(() => {
    if (!enabled || hasCoordinator || !effectiveSelfChart || !effectiveKeys.length) {
      setSingleStatus("idle");
      setPairStatus("idle");
      setDirectedComputing(false);
      return;
    }
    const controller = new AbortController();
    let disposed = false;
    let userStopped = false;
    let timedOut = false;

    const markStop = (kind: "single" | "pair") => {
      userStopped = true;
      controller.abort();
      if (kind === "single") setSingleStatus("stopped");
      else setPairStatus("stopped");
    };

    if (effectivePartnerChart) {
      singleAbortRef.current = null;
      setSingleStatus("idle");
      pairAbortRef.current = { controller, stop: () => markStop("pair") };
      setPairStatus("computing");
      setPairComputed(null);
      const timer = window.setTimeout(() => {
        if (disposed || userStopped) return;
        timedOut = true;
        controller.abort();
        setPairStatus("timeout");
      }, COMPUTE_TIMEOUT_MS);

      void preparePairTechniqueResults(effectiveSelfChart, effectivePartnerChart, effectiveKeys, {
        cache: cacheRef.current ?? undefined,
        signal: controller.signal,
        onProgress: (partial) => {
          if (!disposed && !controller.signal.aborted && !userStopped && !timedOut) setPairComputed(partial);
        },
      })
        .then((res) => {
          if (disposed || controller.signal.aborted || userStopped || timedOut) return;
          setPairComputed(res);
          setPairStatus("ready");
        })
        .catch(() => {
          if (!disposed && !userStopped && !timedOut && !controller.signal.aborted) setPairStatus("ready");
        })
        .finally(() => window.clearTimeout(timer));

      return () => {
        disposed = true;
        window.clearTimeout(timer);
        controller.abort();
        if (pairAbortRef.current?.controller === controller) pairAbortRef.current = null;
      };
    }

    pairAbortRef.current = null;
    setPairStatus("idle");

    if (isCaseLike) {
      const caseKeys = ownCaseKey ? [...new Set([ownCaseKey, ...effectiveKeys])] : effectiveKeys;
      void prepareCaseTechniqueResults(effectiveSelfChart, caseKeys, {
        cache: caseCacheRef.current ?? undefined,
        signal: controller.signal,
      })
        .then((res) => {
          if (!disposed && !controller.signal.aborted) {
            setCaseComputed({
              sourceKey: caseSourceKey,
              result: { signature: compSig, self: res.self, partner: {}, relationships: [] },
            });
          }
        })
        .catch(() => {});
      return () => {
        disposed = true;
        controller.abort();
      };
    }

    if (lockedWorkbench) {
      const snaps = listTechniqueSnapshots();
      const directedKeys = effectiveKeys.filter((key) => {
        if (!isDirectedFigureKey(key)) return false;
        const origKey = SUPPORTED_TECHNIQUES.find((t) => t.key === key)?.originalKey || key;
        const snap = resolveTechniqueSnapshotForChart(origKey, effectiveSelfChart, snaps);
        return !(snap && snap.meta?.settingsFingerprint === directedFigureSettingsFingerprint([key]));
      });
      if (!directedKeys.length) {
        setDirectedComputing(false);
        return;
      }
      setDirectedComputing(true);
      void prepareSingleDirectedFigureResults(effectiveSelfChart, directedKeys, controller.signal, (partial) => {
        if (!disposed && !controller.signal.aborted) setDirectedState({ sig: compSig, entries: partial });
      })
        .then((res) => {
          if (disposed || controller.signal.aborted) return;
          const freshSnaps = listTechniqueSnapshots();
          const filtered: typeof res = {};
          for (const [key, entry] of Object.entries(res)) {
            const origKey = SUPPORTED_TECHNIQUES.find((t) => t.key === key)?.originalKey || key;
            const snap = resolveTechniqueSnapshotForChart(origKey, effectiveSelfChart, freshSnaps);
            if (snap && snap.meta?.settingsFingerprint === directedFigureSettingsFingerprint([key])) continue;
            filtered[key] = entry;
          }
          setDirectedState({ sig: compSig, entries: filtered });
          setDirectedComputing(false);
        })
        .catch(() => {
          if (!disposed && !controller.signal.aborted) setDirectedComputing(false);
        });
      return () => {
        disposed = true;
        controller.abort();
      };
    }

    singleAbortRef.current = { controller, stop: () => markStop("single") };
    setSingleStatus("computing");
    setSingleComputed(null);
    const timer = window.setTimeout(() => {
      if (disposed || userStopped) return;
      timedOut = true;
      controller.abort();
      setSingleStatus("timeout");
    }, COMPUTE_TIMEOUT_MS);

    void prepareSingleTechniqueResults(effectiveSelfChart, effectiveKeys, {
      cache: cacheRef.current ?? undefined,
      signal: controller.signal,
      onProgress: (partial) => {
        if (!disposed && !controller.signal.aborted && !userStopped && !timedOut) setSingleComputed(partial);
      },
    })
      .then((res) => {
        if (disposed || controller.signal.aborted || userStopped || timedOut) return;
        setSingleComputed(res);
        setSingleStatus("ready");
      })
      .catch(() => {
        if (!disposed && !userStopped && !timedOut && !controller.signal.aborted) setSingleStatus("ready");
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      disposed = true;
      window.clearTimeout(timer);
      controller.abort();
      if (singleAbortRef.current?.controller === controller) singleAbortRef.current = null;
    };
  }, [
    caseSourceKey,
    compSig,
    directedRev,
    directedRetryTick,
    effectivePartnerChart,
    effectiveSelfChart,
    enabled,
    hasCoordinator,
    isCaseLike,
    keysSignature,
    lockedWorkbench,
    ownCaseKey,
    pairRetryTick,
    progRev,
    singleRetryTick,
  ]);

  const stopSingle = useCallback(() => singleAbortRef.current?.stop(), []);
  const retrySingle = useCallback(() => setSingleRetryTick((n) => n + 1), []);
  const stopPair = useCallback(() => pairAbortRef.current?.stop(), []);
  const retryPair = useCallback(() => setPairRetryTick((n) => n + 1), []);
  const markPairError = useCallback(() => setPairStatus("stopped"), []);
  const retryDirected = useCallback(() => setDirectedRetryTick((n) => n + 1), []);

  const computedForContext = useMemo((): PairComputedResults | null => {
    if (!effectiveSelfChart) return null;
    if (effectivePartnerChart) return pairComputed?.signature === compSig ? pairComputed : null;
    if (isCaseLike) {
      if (!caseComputed) return null;
      if (caseComputed.result.signature === compSig) return caseComputed.result;
      if (caseComputed.sourceKey !== caseSourceKey) return null;
      const retained = Object.fromEntries(
        Object.entries(caseComputed.result.self).filter(
          ([key, value]) => effectiveKeys.includes(key) && value.status === "ready",
        ),
      );
      return Object.keys(retained).length > 0
        ? { signature: compSig, self: retained, partner: {}, relationships: [] }
        : null;
    }
    if (lockedWorkbench) {
      if (directedState.sig !== compSig || Object.keys(directedState.entries).length === 0) return null;
      return { signature: compSig, self: directedState.entries, partner: {}, relationships: [] };
    }
    return singleComputed?.signature === compSig ? singleComputed : null;
  }, [
    caseComputed,
    caseSourceKey,
    compSig,
    directedState.entries,
    directedState.sig,
    effectiveKeys,
    effectivePartnerChart,
    effectiveSelfChart,
    isCaseLike,
    lockedWorkbench,
    pairComputed,
    singleComputed,
  ]);

  const techniqueContext = useMemo(() => {
    if (!effectiveSelfChart) return null;
    const snapshots = snapshotTick >= 0 && progRev >= 0 ? listTechniqueSnapshots() : [];
    const reqSig = requiredSourceSignature ?? sourceSignature(effectiveSelfChart);
    if (effectivePartnerChart) {
      return buildPairTechniqueContext(effectiveSelfChart, effectivePartnerChart, effectiveKeys, {
        computed: computedForContext,
        snapshots,
      });
    }
    return buildSingleTechniqueContext(effectiveSelfChart, effectiveKeys, {
      computed: computedForContext,
      snapshots,
      includeMountedSnapshots: true,
      requiredSourceSignature: archive.selfOverrideSet ? sourceSignature(effectiveSelfChart) : reqSig,
    });
  }, [
    archive.selfOverrideSet,
    computedForContext,
    directedRev,
    effectiveKeys,
    effectivePartnerChart,
    effectiveSelfChart,
    progRev,
    requiredSourceSignature,
    snapshotTick,
  ]);

  const computing = singleStatus === "computing" || pairStatus === "computing" || directedComputing;

  const previewLayers = useMemo<TechniquePreviewLayer[]>(() => {
    if (!techniqueContext) return [];
    return techniqueContext.layers.map((layer) => {
      if (computing && layer.status === "missing" && !computedForContext?.self[layer.key]) {
        return { ...layer, status: "loading" as const };
      }
      return layer;
    });
  }, [computedForContext?.self, computing, techniqueContext]);

  const directedError = useMemo(() => {
    for (const [key, entry] of Object.entries(computedForContext?.self ?? {})) {
      if (isDirectedFigureKey(key) && entry.status === "missing" && entry.content) return entry.content;
    }
    return "";
  }, [computedForContext?.self]);

  const directedStatusMap = useMemo(() => {
    const out: Record<string, "loading" | "ready" | "missing"> = {};
    for (const key of effectiveKeys) {
      if (!isDirectedFigureKey(key)) continue;
      const entry = computedForContext?.self[key];
      if (entry) out[key] = entry.status;
      else if (directedComputing) out[key] = "loading";
    }
    return out;
  }, [computedForContext?.self, directedComputing, effectiveKeys]);

  return {
    ...archive,
    effectiveKeys,
    singleStatus,
    pairStatus,
    directedComputing,
    directedError,
    directedStatusMap,
    computing,
    stopSingle, retrySingle, stopPair, retryPair, markPairError, retryDirected,
    techniqueContext,
    previewLayers,
  };
}
