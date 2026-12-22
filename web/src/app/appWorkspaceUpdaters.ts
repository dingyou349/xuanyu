import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { getSession, isSessionCurrent } from "../api";
import { SMALL_DIVINATION_KEYS } from "../platform/caseSourceKeys";
import {
  getCachedSanshiArchive, getCachedSnapshotResolver, getCachedTaiyiArchive,
  loadSanshiArchive, loadSnapshotResolver, loadTaiyiArchive, type CaseArchiveResolver,
} from "./appWorkspaceCaseLoaders";
import { canonicalSourceValue, sourceSignature } from "../ai/sourceIdentity";
import { newLocalId } from "../archive/types";
import { routeToRouterPath, withAppBasepath, type Route } from "../routes/appRoute";
import { saveWorkbenchView, type WorkbenchView } from "../routes/workbenchSession";
import type { Chart, Kind, ResultProvenance } from "../types";

const SANSHI_OPTION_KINDS = new Set([
  "sanshi", "suzhan", "jinkou", "wuzhao", "taixuan", "jingjue", "shenyishu",
  "yizhangjing", "cetian-yiyu", "xianqin", "heluo", "zhengchuan",
  "liureng-gods", "liureng", "liuren",
]);

export function chartWithSanshiOptions(
  source: Chart,
  options: Record<string, string | number | boolean>,
  workspace: Record<string, string | number>,
): Chart {
  return {
    ...source,
    params: {
      ...source.params,
      ...workspace,
      ...(options.sex === 0 || options.sex === 1 ? { gender: options.sex === 0 ? "female" : "male" } : {}),
      options: { ...source.params.options, ...options },
    },
  };
}

function isStaleCloudView(view: { provenance: ResultProvenance }): boolean {
  return (
    view.provenance.origin === "cloud" &&
    (view.provenance.userId !== getSession()?.user.id || !isSessionCurrent(view.provenance.generation))
  );
}

export interface WorkspaceUpdaterDeps {
  chartKind?: Kind;
  route: MutableRefObject<Route>;
  views: MutableRefObject<Map<string, WorkbenchView>>;
  currentView: MutableRefObject<WorkbenchView | null>;
  show: (view: WorkbenchView | null, preserveResultIdentity?: boolean) => void;
  setNotice: (message: string) => void;
}

export function useAppWorkspaceUpdaters({
  chartKind,
  route,
  views,
  currentView,
  show,
  setNotice,
}: WorkspaceUpdaterDeps) {
  const [caseModuleTick, setCaseModuleTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (chartKind === "taiyi" && !getCachedTaiyiArchive()) {
      void loadTaiyiArchive().then(() => { if (!cancelled) setCaseModuleTick((n) => n + 1); });
    } else if (chartKind === "sanshi" && !getCachedSanshiArchive()) {
      void loadSanshiArchive().then(() => { if (!cancelled) setCaseModuleTick((n) => n + 1); });
    }
    return () => { cancelled = true; };
  }, [chartKind]);
  const liveSanshiOptions = useRef<{
    source: Chart;
    options: Record<string, string | number | boolean>;
    workspace: Record<string, string | number>;
  } | null>(null);
  const liveTaiyiWorkspace = useRef<{ source: Chart; current: Chart } | null>(null);
  const liveLiuyaoEdit = useRef<{ source: Chart; updated: Chart } | null>(null);
  const liveLiuyaoSave = useRef<{ source: Chart; params: Chart["params"] | null } | null>(null);
  const liveTarotEdit = useRef<{ source: Chart; updated: Chart } | null>(null);
  const liveLingqiEdit = useRef<{ source: Chart; updated: Chart; valid: boolean } | null>(null);

  function resetLiveEdits() {
    liveSanshiOptions.current = null;
    liveTaiyiWorkspace.current = null;
    liveLiuyaoEdit.current = null;
    liveLiuyaoSave.current = null;
    liveTarotEdit.current = null;
    liveLingqiEdit.current = null;
  }

  function currentSanshiChart(source: Chart | null): Chart | null {
    if (source?.kind === "taiyi") {
      const live = liveTaiyiWorkspace.current;
      if (live?.source === source) return live.current;
      const taiyiArchive = getCachedTaiyiArchive();
      const resolveSnapshot = getCachedSnapshotResolver();
      if (!taiyiArchive || !resolveSnapshot) return source;
      try {
        return taiyiArchive(source, resolveSnapshot("taiyi", source));
      } catch {
        return source;
      }
    }
    if (source?.kind !== "sanshi") return source;
    try {
      const sanshiArchive = getCachedSanshiArchive();
      const resolveSnapshot = getCachedSnapshotResolver();
      if (sanshiArchive && resolveSnapshot) {
        return sanshiArchive(source, resolveSnapshot("sanshiunited", source));
      }
    } catch {
      /* fall through to draft assembly */
    }
    const live = liveSanshiOptions.current;
    const current = live?.source === source ? chartWithSanshiOptions(source, live.options, live.workspace) : source;
    const draft = { ...current, recordType: "case" as const };
    const changed = canonicalSourceValue(draft.params) !== canonicalSourceValue(source.params);
    const draftResult = draft.result && typeof draft.result === "object" ? (draft.result as Record<string, unknown>) : null;
    return changed && draftResult?.schema === "sanshi-case-v1" ? { ...draft, result: {} } : draft;
  }

  async function resolveCurrentSanshiChart(source: Chart | null): Promise<Chart | null> {
    if (source?.kind === "taiyi") await loadTaiyiArchive();
    else if (source?.kind === "sanshi") await loadSanshiArchive();
    return currentSanshiChart(source);
  }

  function replaceRouteViewId(id: string) {
    const { localId: _archiveId, ...currentRoute } = route.current;
    const next = { ...currentRoute, viewId: id };
    route.current = next;
    history.replaceState({ ...history.state, xuanyu: next }, "", withAppBasepath(routeToRouterPath(next)));
  }

  function persistSanshiWorkspace(
    view: { chart: Chart; provenance: ResultProvenance; profileKey?: string | null },
    options: Record<string, string | number | boolean>,
    workspace: Record<string, string | number>,
    completeChart?: Chart,
  ) {
    const detachArchive = Boolean(route.current.localId);
    const id = detachArchive || !route.current.viewId ? newLocalId() : route.current.viewId;
    const provenance: ResultProvenance =
      view.provenance.origin === "local" ? { origin: "anonymous" } : view.provenance;
    const draft = chartWithSanshiOptions(view.chart, options, workspace);
    const draftResult = draft.result && typeof draft.result === "object" ? (draft.result as Record<string, unknown>) : null;
    const staleSanshi =
      draft.kind === "sanshi" &&
      draftResult?.schema === "sanshi-case-v1" &&
      canonicalSourceValue(draft.params) !== canonicalSourceValue(view.chart.params);
    const updated = { ...view, provenance, chart: completeChart ?? (staleSanshi ? { ...draft, result: {} } : draft) };
    views.current.set(id, updated);
    const saved = saveWorkbenchView(id, updated);
    if (detachArchive || !route.current.viewId) replaceRouteViewId(id);
    if (!saved) setNotice("本次设置无法保留到刷新后；可先保存到本地档案。");
  }

  function updateSanshiOptions(source: Chart, options: Record<string, string | number | boolean>) {
    const view = currentView.current;
    if (!view || view.chart !== source || !SANSHI_OPTION_KINDS.has(source.kind)) return;
    if (isStaleCloudView(view)) return;
    const prior = liveSanshiOptions.current;
    const workspace = prior?.source === source ? prior.workspace : {};
    liveSanshiOptions.current = { source, options, workspace };
    persistSanshiWorkspace(view, options, workspace);
  }

  function updateSanshiWorkspace(source: Chart, patch: Record<string, string | number>) {
    const view = currentView.current;
    if (!view || view.chart !== source || source.kind !== "sanshi") return;
    if (isStaleCloudView(view)) return;
    const prior = liveSanshiOptions.current;
    const options = prior?.source === source ? prior.options : {};
    const workspace = { ...(prior?.source === source ? prior.workspace : {}), ...patch };
    liveSanshiOptions.current = { source, options, workspace };
    persistSanshiWorkspace(view, options, workspace);
  }

  function updateTaiyiWorkspace(source: Chart, current: Chart) {
    const view = currentView.current;
    if (!view || view.chart !== source || source.kind !== "taiyi") return;
    if (isStaleCloudView(view)) return;
    const prior = liveTaiyiWorkspace.current;
    if (prior?.source === source && canonicalSourceValue(prior.current) === canonicalSourceValue(current)) return;
    liveTaiyiWorkspace.current = { source, current };
    const detachArchive = Boolean(route.current.localId);
    const id = detachArchive || !route.current.viewId ? newLocalId() : route.current.viewId;
    const provenance: ResultProvenance =
      view.provenance.origin === "local" ? { origin: "anonymous" } : view.provenance;
    const updated = { ...view, provenance, chart: current };
    views.current.set(id, updated);
    if (!saveWorkbenchView(id, updated)) setNotice("本次太乙设置无法保留到刷新后；可先保存到本地档案。");
    if (detachArchive || !route.current.viewId) replaceRouteViewId(id);
  }

  function updateSanshiSnapshot(source: Chart, snapshot: string) {
    const view = currentView.current;
    if (!snapshot || !view || view.chart !== source || source.kind !== "sanshi") return;
    if (isStaleCloudView(view)) return;
    const live = liveSanshiOptions.current;
    if (live?.source !== source) return;
    const apply = (archiveFn: CaseArchiveResolver) => {
      if (currentView.current !== view || liveSanshiOptions.current !== live) return;
      try {
        const resolveSnapshot = getCachedSnapshotResolver();
        const complete = archiveFn(source, resolveSnapshot ? resolveSnapshot("sanshiunited", source) : null);
        persistSanshiWorkspace(view, live.options, live.workspace, complete);
      } catch {
        /* Pending results keep their draft inputs until all three boards are ready. */
      }
    };
    const sanshiArchive = getCachedSanshiArchive();
    if (sanshiArchive) apply(sanshiArchive);
    else void loadSanshiArchive().then(apply);
  }

  function updateLiuyaoWorkspace(source: Chart, params: Chart["params"]) {
    const view = currentView.current;
    const prior = liveLiuyaoEdit.current;
    if (
      !view ||
      source.kind !== "guazhan" ||
      view.chart.kind !== "guazhan" ||
      (view.chart !== source && !(prior?.source === source && prior.updated === view.chart))
    ) {
      return;
    }
    if (isStaleCloudView(view)) return;
    const updatedChart = { ...view.chart, params };
    const provenance: ResultProvenance =
      view.provenance.origin === "local" ? { origin: "anonymous" } : view.provenance;
    const updatedView = { ...view, chart: updatedChart, provenance };
    const id = route.current.viewId || newLocalId();
    views.current.set(id, updatedView);
    const saved = saveWorkbenchView(id, updatedView);
    show(updatedView);
    liveLiuyaoEdit.current = { source, updated: updatedChart };
    if (!route.current.viewId || route.current.localId) replaceRouteViewId(id);
    if (!saved) setNotice("本次时地修改无法保留到刷新后；可先保存到本地档案。");
  }

  function updateTarotWorkspace(source: Chart, result: Record<string, unknown> | null) {
    const view = currentView.current;
    const prior = liveTarotEdit.current;
    if (
      !view ||
      source.kind !== "tarot" ||
      view.chart.kind !== "tarot" ||
      (view.chart !== source && !(prior?.source === source && prior.updated === view.chart))
    ) {
      return;
    }
    if (isStaleCloudView(view)) return;
    const raw = view.chart.result;
    const nextResult: Record<string, unknown> =
      raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
    if (result) nextResult.tarot = result;
    else delete nextResult.tarot;
    const updatedChart = { ...view.chart, result: nextResult };
    const provenance: ResultProvenance =
      view.provenance.origin === "local" ? { origin: "anonymous" } : view.provenance;
    const updatedView = { ...view, chart: updatedChart, provenance };
    const id = route.current.viewId || newLocalId();
    views.current.set(id, updatedView);
    const saved = saveWorkbenchView(id, updatedView);
    show(updatedView, true);
    liveTarotEdit.current = { source, updated: updatedChart };
    if (!route.current.viewId || route.current.localId) replaceRouteViewId(id);
    if (!saved) setNotice("本次塔罗结果无法保留到刷新后；可先保存到本地档案。");
  }

  function updateLingqiWorkspace(
    source: Chart,
    workspace: import("../renderers/lingqi/LingQiJingBoard").LingQiWorkspace | null,
  ) {
    const view = currentView.current;
    const prior = liveLingqiEdit.current;
    if (
      !view ||
      source.kind !== "lingqijing" ||
      view.chart.kind !== "lingqijing" ||
      (view.chart !== source && !(prior?.source === source && prior.updated === view.chart))
    ) {
      return;
    }
    if (isStaleCloudView(view)) return;
    if (!workspace) {
      liveLingqiEdit.current = { source, updated: view.chart, valid: false };
      return;
    }
    const updatedChart: Chart = {
      ...view.chart,
      params: { ...view.chart.params, ...workspace.params },
      result: workspace.result,
    };
    if (
      JSON.stringify(updatedChart.params) === JSON.stringify(view.chart.params) &&
      JSON.stringify(updatedChart.result) === JSON.stringify(view.chart.result)
    ) {
      liveLingqiEdit.current = { source, updated: view.chart, valid: true };
      return;
    }
    const provenance: ResultProvenance =
      view.provenance.origin === "local" ? { origin: "anonymous" } : view.provenance;
    const updatedView = { ...view, chart: updatedChart, provenance };
    const id = route.current.viewId || newLocalId();
    views.current.set(id, updatedView);
    const saved = saveWorkbenchView(id, updatedView);
    show(updatedView, true);
    liveLingqiEdit.current = { source, updated: updatedChart, valid: true };
    if (!route.current.viewId || route.current.localId) replaceRouteViewId(id);
    if (!saved) setNotice("本次灵棋结果无法保留到刷新后；可先保存到本地档案。");
  }

  function updateLiuyaoSaveParams(source: Chart, params: Chart["params"] | null) {
    const view = currentView.current;
    if (!view || view.chart !== source || source.kind !== "guazhan") return;
    if (isStaleCloudView(view)) return;
    liveLiuyaoSave.current = { source, params };
  }

  function resolveSyncChartForSave(view: WorkbenchView): Chart | "async" | null {
    const k = view.chart.kind;
    if (
      k === "guazhan" || k === "sanshi" || k === "taiyi" || k === "wangji" ||
      k === "guice" || k === "tarot" || k === "lingqijing" ||
      SMALL_DIVINATION_KEYS.includes(k as (typeof SMALL_DIVINATION_KEYS)[number])
    ) {
      return "async";
    }
    const live = liveSanshiOptions.current;
    return live && live.source === view.chart
      ? chartWithSanshiOptions(view.chart, live.options, live.workspace)
      : view.chart;
  }

  async function resolveChartForSave(view: WorkbenchView): Promise<Chart | null> {
    const live = liveSanshiOptions.current;
    let value =
      live && live.source === view.chart
        ? chartWithSanshiOptions(view.chart, live.options, live.workspace)
        : view.chart;
    if (view.chart.kind === "guazhan") {
      const snapshot = liveLiuyaoSave.current;
      if (!snapshot || snapshot.source !== view.chart || !snapshot.params) {
        setNotice("当前六爻尚未成盘，请先完成起卦并检查事盘设置。");
        return null;
      }
      value = { ...view.chart, params: snapshot.params };
    }
    if (SMALL_DIVINATION_KEYS.includes(view.chart.kind as (typeof SMALL_DIVINATION_KEYS)[number])) {
      try {
        const [{ smallDivinationCaseForArchive }, resolveSnapshot] = await Promise.all([
          import("../platform/smallDivinationCase"),
          loadSnapshotResolver(),
        ]);
        value = smallDivinationCaseForArchive(value, resolveSnapshot(view.chart.kind, view.chart));
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "当前术数无法保存。");
        return null;
      }
    }
    if (view.chart.kind === "sanshi") {
      try {
        const [archive, resolveSnapshot] = await Promise.all([loadSanshiArchive(), loadSnapshotResolver()]);
        value = archive(view.chart, resolveSnapshot("sanshiunited", view.chart));
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "当前三式盘无法保存。");
        return null;
      }
    }
    if (view.chart.kind === "taiyi") {
      try {
        const [archive, resolveSnapshot] = await Promise.all([loadTaiyiArchive(), loadSnapshotResolver()]);
        value = archive(view.chart, resolveSnapshot("taiyi", view.chart));
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "当前太乙盘无法保存。");
        return null;
      }
    }
    if (view.chart.kind === "wangji") {
      try {
        const [{ huangjiCaseForArchive }, resolveSnapshot] = await Promise.all([
          import("../platform/huangjiCase"),
          loadSnapshotResolver(),
        ]);
        value = huangjiCaseForArchive(value, resolveSnapshot("huangji", view.chart));
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "当前皇极盘无法保存。");
        return null;
      }
    }
    if (view.chart.kind === "guice") {
      try {
        const [{ guiceCaseForArchive }, resolveSnapshot] = await Promise.all([
          import("../platform/guice/guiceCase"),
          loadSnapshotResolver(),
        ]);
        value = guiceCaseForArchive(value, resolveSnapshot("guice", view.chart));
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "轨策事盘无法保存。");
        return null;
      }
    }
    if (view.chart.kind === "tarot") {
      if (liveTarotEdit.current?.updated !== view.chart) {
        setNotice("当前塔罗尚未完成抽牌，请等待计算成功后保存。");
        return null;
      }
      try {
        const { tarotCaseForArchive } = await import("../renderers/tarot/tarotCaseArchive");
        value = tarotCaseForArchive(value);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "塔罗事盘无法保存。");
        return null;
      }
    }
    if (
      view.chart.kind === "lingqijing" &&
      (!liveLingqiEdit.current?.valid || liveLingqiEdit.current.updated !== view.chart)
    ) {
      setNotice("当前灵棋经尚未成卦，请等待起卦完成后保存。");
      return null;
    }
    return value;
  }

  return {
    caseModuleTick,
    liveSanshiOptions,
    liveLiuyaoSave,
    resetLiveEdits,
    currentSanshiChart,
    resolveCurrentSanshiChart,
    updateSanshiOptions,
    updateSanshiWorkspace,
    updateTaiyiWorkspace,
    updateSanshiSnapshot,
    updateLiuyaoWorkspace,
    updateTarotWorkspace,
    updateLingqiWorkspace,
    updateLiuyaoSaveParams,
    resolveSyncChartForSave,
    resolveChartForSave,
  };
}
