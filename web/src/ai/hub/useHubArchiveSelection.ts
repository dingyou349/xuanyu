import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSession } from "../../api";
import { ARCHIVE_CHANGED_EVENT } from "../../archive/archiveRevision";
import { loadAllCloudSummaries } from "../../archive/cloudPagination";
import { archiveRepository } from "../../archive/repository";
import { newLocalId } from "../../archive/types";
import { cloudArchivesEnabled } from "../../cloudCapabilities";
import { getProfilesForSync } from "../../profile/profileManager";
import { validPlace } from "../../renderers/liuren/liurenSource";
import type { Chart } from "../../types";
import { pairSourceChart } from "../pairContext";
import {
  assertDistinctPair,
  currentSourceIdentity,
  loadMountedSource,
  loadPairSource,
  pairSourceKey,
  pairSourceOptions,
  type PairSourceOption,
} from "../pairSources";
import { buildQuickMountSource, newQuickMountDraft } from "../quickMount";
import { prepareQuickMountSave } from "../quickMountSave";
import type { RelocationTarget } from "../RelocationTargetInput";

export function useHubArchiveSelection(params: {
  currentChart?: Chart | null;
  sourceLaunchId?: number;
  enabled: boolean;
  hasCoordinator: boolean;
  onSourceEpochReset?: () => void;
}) {
  const { currentChart, sourceLaunchId, enabled, hasCoordinator, onSourceEpochReset } = params;
  const [choices, setChoices] = useState<PairSourceOption[]>([]);
  const [selfOverride, setSelfOverride] = useState<{ set: boolean; chart: Chart | null }>({
    set: false,
    chart: null,
  });
  const [partnerChart, setPartnerChart] = useState<Chart | null>(null);
  const [sourcePending, setSourcePending] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [savingStage, setSavingStage] = useState<"calculating" | "writing" | null>(null);
  const [saveNotice, setSaveNotice] = useState("");
  const savingRef = useRef<"calculating" | "writing" | null>(null);
  const [relocSelf, setRelocSelf] = useState<RelocationTarget | null>(null);
  const [relocPartner, setRelocPartner] = useState<RelocationTarget | null>(null);
  const [relocSelfDirty, setRelocSelfDirty] = useState(false);
  const [relocPartnerDirty, setRelocPartnerDirty] = useState(false);

  const sourceEpochRef = useRef(0);
  const currentIdentity = currentSourceIdentity(currentChart);
  const prevCurrentIdentityRef = useRef(currentIdentity);
  const prevLaunchIdRef = useRef(sourceLaunchId);

  useEffect(() => {
    const idChanged = prevCurrentIdentityRef.current !== currentIdentity;
    const launchChanged = prevLaunchIdRef.current !== sourceLaunchId;
    if (!idChanged && !launchChanged) return;
    prevCurrentIdentityRef.current = currentIdentity;
    prevLaunchIdRef.current = sourceLaunchId;
    sourceEpochRef.current += 1;
    setSelfOverride({ set: false, chart: null });
    setPartnerChart(null);
    setSourceError("");
    setRelocSelf(null);
    setRelocPartner(null);
    setRelocSelfDirty(false);
    setRelocPartnerDirty(false);
    onSourceEpochReset?.();
  }, [currentIdentity, onSourceEpochReset, sourceLaunchId]);

  const baseSelfChart = selfOverride.set ? selfOverride.chart : (currentChart ?? null);
  const selfIdentity = currentSourceIdentity(baseSelfChart);
  const partnerIdentity = currentSourceIdentity(partnerChart);

  const prevSelfIdRef = useRef(selfIdentity);
  useEffect(() => {
    if (prevSelfIdRef.current === selfIdentity) return;
    prevSelfIdRef.current = selfIdentity;
    setRelocSelf(null);
    setRelocSelfDirty(false);
  }, [selfIdentity]);

  const prevPartnerIdRef = useRef(partnerIdentity);
  useEffect(() => {
    if (prevPartnerIdRef.current === partnerIdentity) return;
    prevPartnerIdRef.current = partnerIdentity;
    setRelocPartner(null);
    setRelocPartnerDirty(false);
  }, [partnerIdentity]);

  const effectiveSelfChart = useMemo(() => {
    if (!baseSelfChart) return null;
    if (!relocSelf) return baseSelfChart;
    return { ...baseSelfChart, __aiRelocationTarget: relocSelf } as Chart;
  }, [baseSelfChart, relocSelf]);

  const effectivePartnerChart = useMemo(() => {
    if (!partnerChart) return null;
    if (!relocPartner) return partnerChart;
    return { ...partnerChart, __aiRelocationTarget: relocPartner } as Chart;
  }, [partnerChart, relocPartner]);

  const refreshSources = useCallback(async () => {
    try {
      const [localResult, cloudResult] = await Promise.allSettled([
        archiveRepository.listLocal(),
        getSession() && cloudArchivesEnabled() ? loadAllCloudSummaries() : Promise.resolve([]),
      ]);
      const localRows = localResult.status === "fulfilled" && Array.isArray(localResult.value) ? localResult.value : [];
      const cloudRows = cloudResult.status === "fulfilled" && Array.isArray(cloudResult.value) ? cloudResult.value : [];
      const profiles = getProfilesForSync().profiles;
      setChoices(pairSourceOptions(currentChart, localRows, cloudRows, profiles));
    } catch {
      // ignore archive read failure
    }
  }, [currentChart]);

  const selfKey = useMemo(() => {
    if (!baseSelfChart) return "";
    if ((baseSelfChart as { aiSource?: { namespace?: string } }).aiSource?.namespace === "quick") {
      return baseSelfChart.recordType === "case" ? "quick:event" : "quick:natal";
    }
    return pairSourceKey(baseSelfChart, currentChart) || "current";
  }, [baseSelfChart, currentChart]);

  const partnerKey = useMemo(
    () => pairSourceKey(partnerChart, currentChart),
    [currentChart, partnerChart],
  );

  const refreshMountedProfiles = useCallback(async () => {
    const ticket = ++sourceEpochRef.current;
    let nextSelf = baseSelfChart;
    if (selfKey.startsWith("profile:")) {
      try {
        nextSelf = await loadMountedSource(selfKey, currentChart);
        if (ticket !== sourceEpochRef.current) return;
        setSelfOverride({ set: true, chart: nextSelf });
      } catch (err) {
        if (ticket !== sourceEpochRef.current) return;
        setSelfOverride({ set: true, chart: null });
        setPartnerChart(null);
        setSourceError(`已关联的主体档案无法刷新，已取消关联：${err instanceof Error ? err.message : "请重新选择"}`);
        return;
      }
    }
    if (partnerKey.startsWith("profile:")) {
      try {
        const nextPartner = await loadPairSource(partnerKey, currentChart);
        if (ticket !== sourceEpochRef.current) return;
        assertDistinctPair(nextSelf, nextPartner);
        setPartnerChart(nextPartner);
      } catch (err) {
        if (ticket !== sourceEpochRef.current) return;
        setPartnerChart(null);
        setSourceError(`已关联的对方档案无法刷新，已取消关联：${err instanceof Error ? err.message : "请重新选择"}`);
      }
    }
  }, [baseSelfChart, currentChart, partnerKey, selfKey]);

  useEffect(() => {
    if (!enabled || hasCoordinator) return;
    void refreshSources();
    const onArchive = () => void refreshSources();
    const onProfilesChanged = () => {
      void refreshSources();
      if (selfKey.startsWith("profile:") || partnerKey.startsWith("profile:")) {
        void refreshMountedProfiles();
      }
    };
    window.addEventListener(ARCHIVE_CHANGED_EVENT, onArchive);
    window.addEventListener("xuanyu:profiles_changed", onProfilesChanged);
    return () => {
      sourceEpochRef.current += 1;
      setSourcePending(false);
      window.removeEventListener(ARCHIVE_CHANGED_EVENT, onArchive);
      window.removeEventListener("xuanyu:profiles_changed", onProfilesChanged);
    };
  }, [enabled, hasCoordinator, partnerKey, refreshMountedProfiles, refreshSources, selfKey]);

  const selectSource = useCallback(
    async (role: "self" | "partner", key: string) => {
      const ticket = ++sourceEpochRef.current;
      setSourceError("");
      if (role === "self" && (key === "quick:event" || key === "quick:natal")) {
        const draft = newQuickMountDraft(baseSelfChart || currentChart);
        if (!validPlace(draft)) {
          draft.latitude = 26.076417371316914;
          draft.longitude = 119.31516153077507;
          draft.cityName = "默认地点（福州）";
        }
        try {
          const quickChart = buildQuickMountSource(
            key === "quick:event" ? "event" : "natal",
            draft,
            newLocalId(),
          );
          if (quickChart.recordType === "case") setPartnerChart(null);
          setSelfOverride({ set: true, chart: quickChart });
        } catch (err) {
          setSourceError(err instanceof Error ? err.message : "时间资料无效");
        }
        return;
      }
      if (!key) {
        if (role === "self") setSelfOverride({ set: true, chart: null });
        setPartnerChart(null);
        return;
      }
      setSourcePending(true);
      try {
        const loaded = await (role === "self"
          ? loadMountedSource(key, currentChart)
          : loadPairSource(key, currentChart));
        if (ticket !== sourceEpochRef.current) return;
        if (role === "self") {
          if (
            partnerChart &&
            (loaded.recordType === "case" ||
              loaded === partnerChart ||
              (loaded.id && loaded.id === partnerChart.id))
          ) {
            setPartnerChart(null);
          }
          setSelfOverride({ set: true, chart: loaded });
        } else {
          assertDistinctPair(baseSelfChart, loaded);
          setPartnerChart(loaded);
        }
      } catch (err) {
        if (ticket === sourceEpochRef.current) {
          setSourceError(err instanceof Error ? err.message : "命盘加载失败");
        }
      } finally {
        if (ticket === sourceEpochRef.current) setSourcePending(false);
      }
    },
    [baseSelfChart, currentChart, partnerChart],
  );

  const applyQuickChart = useCallback((chart: Chart) => {
    sourceEpochRef.current += 1;
    if (chart.recordType === "case") setPartnerChart(null);
    setSelfOverride({ set: true, chart });
  }, []);

  const setPartnerChartDirect = useCallback((chart: Chart | null) => {
    sourceEpochRef.current += 1;
    setPartnerChart(chart);
  }, []);

  const cancelSaveQuick = useCallback(() => {
    if (savingRef.current !== "calculating") return;
    sourceEpochRef.current += 1;
    savingRef.current = null;
    setSavingStage(null);
    setSaveNotice("已取消保存。");
  }, []);

  const saveQuickSource = useCallback(async () => {
    const target = effectiveSelfChart;
    if (!target || (target as { aiSource?: { namespace?: string } }).aiSource?.namespace !== "quick") return;
    const ticket = ++sourceEpochRef.current;
    setSourceError("");
    setSaveNotice("");
    savingRef.current = "calculating";
    setSavingStage("calculating");
    try {
      const prepared = await prepareQuickMountSave(target);
      if (ticket !== sourceEpochRef.current) return;
      savingRef.current = "writing";
      setSavingStage("writing");
      const record = await archiveRepository.saveLocal(prepared, {
        name: prepared.name,
        recordType: prepared.recordType,
      });
      if (ticket !== sourceEpochRef.current) return;
      const savedChart = pairSourceChart({
        ...(record.chart ?? prepared),
        id: record.id,
        name: record.name || prepared.name,
        notes: record.notes,
        settings: record.settings,
        recordType: record.recordType,
        aiSource: { namespace: "local", id: record.id },
      } as Parameters<typeof pairSourceChart>[0]);
      setSelfOverride({ set: true, chart: savedChart });
      setSaveNotice(`已保存到本机档案：${savedChart.name}`);
      await refreshSources();
    } catch (err) {
      if (ticket === sourceEpochRef.current) {
        setSourceError(err instanceof Error ? err.message : "保存到本机档案失败");
      }
    } finally {
      if (ticket === sourceEpochRef.current) {
        savingRef.current = null;
        setSavingStage(null);
      }
    }
  }, [effectiveSelfChart, refreshSources]);

  const dstNotice = (chart: Chart | null, role: string) =>
    (chart as { aiSource?: { namespace?: string; dstNeedsCheck?: boolean } } | null)?.aiSource?.namespace ===
      "profile" &&
    (chart as { aiSource?: { dstNeedsCheck?: boolean } }).aiSource?.dstNeedsCheck
      ? `${role}档案标记夏令时，计算直接使用时区 ${chart?.params?.zone}。请确认这是出生时实际 UTC 偏移（已包含夏令时）；如有需要，请在档案地点设置中修改。`
      : "";

  const selfDstNotice = dstNotice(baseSelfChart, "本人");
  const partnerDstNotice = dstNotice(partnerChart, "对方");

  return {
    choices,
    selfKey,
    partnerKey,
    selfOverrideSet: selfOverride.set,
    sourcePending,
    sourceError,
    selfDstNotice,
    partnerDstNotice,
    refreshSources,
    selectSource,
    applyQuickChart,
    saveQuickSource,
    cancelSaveQuick,
    savingStage,
    saveNotice,
    setPartnerChartDirect,
    effectiveSelfChart,
    effectivePartnerChart,
    relocSelf,
    relocPartner,
    setRelocSelf,
    setRelocPartner,
    relocDirty: relocSelfDirty || relocPartnerDirty,
    setRelocSelfDirty,
    setRelocPartnerDirty,
  };
}
