import { useEffect, useRef, useState } from "react";
import type { CaseLaunch } from "../ai/caseConversation";
import type { ChartAnchorRef } from "../ai/provenanceContracts";
import { prefetchServerAiCatalog } from "../ai/serverCatalogQueries";
import { getSession, getSessionGeneration } from "../api";
import { hostedCloudAiEnabled } from "../cloudCapabilities";
import { appQueryClient } from "../platform/queryClient";
import type { SaveOperation } from "../archive/SavePanel";
import { COMPLETE_MODULE_DIRECTORY } from "../components/module-form/completeModuleDirectory";
import { useAppToast } from "../components/shared/ToastHost";
import type { WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import { useLocalBackendStatus } from "../hooks/useLocalBackendStatus";
import type { PageMotionMode } from "../hooks/usePageMotion";
import type { ObservationTraceTarget } from "../pages/home/observation/observationTrace";
import type { PcChart } from "../pc/contract";
import { getActiveProfile, type UserProfile } from "../profile/profileManager";
import { readInitialRoute, type Route } from "../routes/appRoute";
import type { RelativeReturnTarget, WorkbenchView } from "../routes/workbenchSession";
import { setShellScrollTop } from "../shell/shellScroll";
import type { Chart, Kind, ModuleDefinition, ResultProvenance, SavedCalculation } from "../types";
import { identityForProfile } from "./appRouteHelpers";
import { useBackgroundTaskRunners } from "./useAppThemeAndTasks";

export function useAppCoreState() {
  const [activeObservationTrace, setActiveObservationTrace] = useState<ObservationTraceTarget | null>(null);
  const homeProjectionRef = useRef<{ targetKind: string; anchor?: ChartAnchorRef; expiresAt: number } | null>(null);
  const pendingChartFocusRef = useRef<{ targetKind: string; anchor: ChartAnchorRef; expiresAt: number } | null>(null);

  const [session, updateSession] = useState(getSession);
  const [generation, updateGeneration] = useState(getSessionGeneration);
  const toast = useAppToast();
  useBackgroundTaskRunners(session, generation, toast);

  // Warm cloud AI admission & model catalog early during app boot (skipped in unit tests).
  useEffect(() => {
    const isTest = (import.meta as { env?: { MODE?: string } }).env?.MODE === "test";
    if (isTest || !hostedCloudAiEnabled()) return;
    prefetchServerAiCatalog(appQueryClient, generation, session?.user.id ?? null);
  }, [generation, session?.user.id]);

  const initial = useRef(readInitialRoute());
  const route = useRef<Route>(initial.current);
  const routeEpoch = useRef(0);
  const [page, setPage] = useState(initial.current.page);
  const [step, setStep] = useState(initial.current.step);
  const [pageMotionMode, setPageMotionMode] = useState<PageMotionMode>("tab");
  const astrodataHostRef = useRef<HTMLDivElement>(null);
  const astrodataEdgeRef = useRef<HTMLDivElement>(null);
  const [lidianSubtab, setLidianSubtab] = useState(
    initial.current.page === "lidian" ? initial.current.subtab : undefined,
  );
  const [xuanshiSubtab, setXuanshiSubtab] = useState(
    initial.current.page === "xuanshi" ? initial.current.subtab : undefined,
  );
  const lastAiRoute = useRef<{ route: Route; generation: number; direction: boolean } | null>(null);
  const [reuseAiChart, setReuseAiChart] = useState(false);
  const [aiSourceLaunchId, setAiSourceLaunchId] = useState(0);
  const [aiCaseLaunch, setAiCaseLaunch] = useState<(CaseLaunch & { generation: number }) | null>(null);
  const pageScroll = useRef<Record<string, number>>({});
  const recentHomeButton = useRef<HTMLButtonElement>(null);
  const recentEntryId = useRef<string | undefined>(undefined);
  const restoreRecentFocus = useRef(false);

  useEffect(() => {
    const target = pageScroll.current[page] ?? 0;
    let cancelled = false;
    let settleTimer: number | null = null;
    const cancelSettle = () => {
      cancelled = true;
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
    };
    window.addEventListener("wheel", cancelSettle, { passive: true, once: true });
    window.addEventListener("touchstart", cancelSettle, { passive: true, once: true });
    const frame = requestAnimationFrame(() => {
      setShellScrollTop(target);
      if (page === "home" && restoreRecentFocus.current) {
        restoreRecentFocus.current = false;
        recentHomeButton.current?.focus({ preventScroll: true });
      }
      if (target > 0 && !cancelled) {
        settleTimer = window.setTimeout(() => {
          if (!cancelled) setShellScrollTop(target);
        }, 120);
      }
    });
    return () => {
      cancelSettle();
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", cancelSettle);
      window.removeEventListener("touchstart", cancelSettle);
    };
  }, [page]);

  const [chart, setChart] = useState<Chart | null>(null);
  const [chartProfileKey, setChartProfileKey] = useState<string | null>(null);
  const [provenance, setProvenance] = useState<ResultProvenance>({ origin: "anonymous" });
  const currentView = useRef<WorkbenchView | null>(null);
  const views = useRef(new Map<string, WorkbenchView>());
  const [resultViewIdentity, setResultViewIdentity] = useState(0);
  const pendingResultProfile = useRef<{ chart: Chart; profileKey: string | null; temporaryOwnerKey?: string } | null>(null);
  const [saveChart, setSaveChart] = useState<SavedCalculation | null>(null);
  const [pcChart, setPcChart] = useState<PcChart | null>(null);
  const [saveKey, setSaveKey] = useState("");
  const pendingSave = useRef<{
    chart: SavedCalculation;
    provenance: ResultProvenance;
    directionSourceSignature?: string;
  } | null>(null);
  const saveOperations = useRef<SaveOperation[]>([]);
  const [modules, setModules] = useState<ModuleDefinition[]>(COMPLETE_MODULE_DIRECTORY);
  const [catalogNotice, setCatalogNotice] = useState("");
  const { status: localBackendStatus, readyCount, retry: retryLocalBackend } = useLocalBackendStatus();
  const [workspaceWide, setWorkspaceWide] = useState(false);

  const [activeProfile, setActiveProfile] = useState<UserProfile>(getActiveProfile);
  const profileIdentity = identityForProfile(activeProfile);
  const profileIdentityRef = useRef(profileIdentity);
  profileIdentityRef.current = profileIdentity;
  const applyingProfile = useRef(false);
  const handledProfileEvent = useRef<{ key: string } | null>(null);
  const [aiUsesDirectionSource, setAiUsesDirectionSource] = useState(
    () => initial.current.page === "ai" && history.state?.aiUsesDirectionSource === true,
  );
  const aiUsesDirectionSourceRef = useRef(aiUsesDirectionSource);
  const [resultWorkspace, setResultWorkspace] = useState<{
    status: WorkspaceChunkStatus;
    chart: Chart | null;
    subtab: string | undefined;
    kind: Kind;
  } | null>(null);
  const relativeReturnTarget = useRef<RelativeReturnTarget | null>(null);

  return {
    activeObservationTrace, setActiveObservationTrace, homeProjectionRef, pendingChartFocusRef,
    session, updateSession, generation, updateGeneration,
    initial, route, routeEpoch, page, setPage, step, setStep, pageMotionMode, setPageMotionMode,
    astrodataHostRef, astrodataEdgeRef, lidianSubtab, setLidianSubtab, xuanshiSubtab, setXuanshiSubtab, lastAiRoute,
    reuseAiChart, setReuseAiChart, aiSourceLaunchId, setAiSourceLaunchId, aiCaseLaunch, setAiCaseLaunch,
    pageScroll, recentEntryId, restoreRecentFocus,
    chart, setChart, chartProfileKey, setChartProfileKey, provenance, setProvenance,
    currentView, views, resultViewIdentity, setResultViewIdentity, pendingResultProfile,
    saveChart, setSaveChart, pcChart, setPcChart, saveKey, setSaveKey, pendingSave, saveOperations,
    modules, setModules, catalogNotice, setCatalogNotice, localBackendStatus, readyCount, retryLocalBackend,
    workspaceWide, setWorkspaceWide, activeProfile, setActiveProfile, profileIdentity, profileIdentityRef,
    applyingProfile, handledProfileEvent, aiUsesDirectionSource, setAiUsesDirectionSource,
    aiUsesDirectionSourceRef, resultWorkspace, setResultWorkspace, relativeReturnTarget,
  };
}
