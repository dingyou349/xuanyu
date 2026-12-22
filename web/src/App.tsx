import { version as appVersion } from "../package.json";
import { Matches, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import { dispatchAppNotice } from "./stores/useAppChromeStore";
import { AppNoticeLeaf } from "./stores/AppNoticeLeaf";
import { AgentObservatoryCoordinatorProvider } from "./ai/hub/coordinatorContext";
import { AppAccountButton, AiReturnTraceBanner, AppMobileTopBar, DirectionRecoveryAlert } from "./app/AppMobileChrome";
import { AppOverlays } from "./app/AppOverlays";
import { AppRouterHost } from "./app/AppRouterHost";
import { AppSecondaryPages } from "./app/AppSecondaryPages";
import { AppWorkbenchStage } from "./app/AppWorkbenchStage";
import { computeAppShellViewFlags, identityForProfile, resolveMobilePageLabel, resolveRouteMotion } from "./app/appRouteHelpers";
import { useAppWorkspaceUpdaters } from "./app/appWorkspaceUpdaters";
import { useAgentObservatoryCoordinator } from "./app/useAgentObservatoryCoordinator";
import { useAppCalculationActions } from "./app/useAppCalculationActions";
import { useAppCoreState } from "./app/useAppCoreState";
import { useAppDerivedAiState } from "./app/useAppDerivedAiState";
import { useAppDirectionState } from "./app/useAppDirectionState";
import { useAppModalState } from "./app/useAppModalState";
import { useAppResultRouter } from "./app/useAppResultRouter";
import { useAppRouteRestore } from "./app/useAppRouteRestore";
import { useAppShareAndBridge } from "./app/useAppShareAndBridge";
import { useAppShellEffects, useAppShellPreferences } from "./app/useAppShellListeners";
import { useAppTheme } from "./app/useAppThemeAndTasks";
import { useAppWorkbenchChrome } from "./app/useAppWorkbenchChrome";
import { useAppWorkbenchSelection } from "./app/useAppWorkbenchSelection";
import { useCalendarColdEntry } from "./app/useCalendarColdEntry";
import { LocalBackendNotice } from "./components/LocalBackendNotice";
import { OfflineBanner } from "./components/OfflineBanner";
import { AppToastProvider, ToastNotice } from "./components/shared/ToastHost";
import { SystemAnnouncementBanner } from "./components/SystemAnnouncementBanner";
import { WorkbenchChromeProvider } from "./components/workbench/WorkbenchChromeContext";
import type { WorkspaceChunkStatus } from "./components/WorkspaceChunk";
import { DEDICATED_PAGE_BASE, resolveTechniqueCapabilities } from "./design/techniqueCapabilities";
import type { QuantifiedView } from "./design/techniqueMenu";
import { resolveThemeId } from "./design/theme";
import { useDesktopLayout } from "./hooks/useDesktopLayout";
import { useTechniqueCalculation } from "./hooks/useTechniqueCalculation";
import { isPlanetariumRoute, isPushStackRoute, type RouteMode } from "./routes/appRoute";
import { AppRouteOutletProvider } from "./routes/appRouteOutletContext";
import type { AppRouter } from "./routes/router";
import { loadMostRecentWorkbenchView, type WorkbenchView } from "./routes/workbenchSession";
import { AppShell } from "./shell/AppShell";
import type { Kind } from "./types";

const NOOP = () => {};

export default function App({ router }: { router?: AppRouter } = {}) {
  return <AppRouterHost router={router}><AppToastProvider><AppContent /></AppToastProvider></AppRouterHost>;
}

function AppContent() {
  const tanstackRouter = useRouter();
  const { theme, setTheme, paperTone, setPaperTone } = useAppTheme();
  const { sidebarCollapsed, toggleSidebar, customShortcuts, toggleCustomShortcut } = useAppShellPreferences();
  const setNotice = dispatchAppNotice;
  const ui = useAppModalState({ theme, setTheme, setPaperTone, setNotice });
  const core = useAppCoreState();
  const { page, step, chart, pcChart, provenance, session, generation, activeProfile, profileIdentity } = core;

  const onFormInterruptRef = useRef<() => void>(NOOP);
  const sel = useAppWorkbenchSelection({
    initialRoute: core.initial.current, page, step, chart, pcChart, provenance, modules: core.modules,
    profileIdentity, route: core.route, views: core.views, currentView: core.currentView,
    onFormInterrupt: () => onFormInterruptRef.current(),
  });
  const { kind, setKind, menuId, setMenuId, subtabId, setSubtabId, activeMenu, activeSubtab } = sel;
  const pushStack = isPushStackRoute({ page, step, subtab: core.lidianSubtab });
  const mode: RouteMode = menuId === "direction" ? "direction" : "natal";

  const dir = useAppDirectionState({
    initialRoute: core.initial.current, page, mode, aiUsesDirectionSource: core.aiUsesDirectionSource,
    activeProfile, profileIdentity, chart, chartProfileKey: core.chartProfileKey,
  });

  useAppShellEffects({
    page, pushStack, readyCount: core.readyCount, generation, session, route: core.route, views: core.views,
    currentView: core.currentView, pendingSave: core.pendingSave, saveOperations: core.saveOperations,
    setChart: core.setChart, setStep: core.setStep, setSaveChart: core.setSaveChart, setNotice,
    updateGeneration: core.updateGeneration, updateSession: core.updateSession,
    setPickerOpen: ui.setPickerOpen, setCommandPaletteOpen: ui.setCommandPaletteOpen,
    setAboutModalTab: ui.setAboutModalTab, setShowAboutModal: ui.setShowAboutModal,
    setModules: core.setModules, setCatalogNotice: core.setCatalogNotice,
  });

  const resultSubtab = activeSubtab?.id;
  const setResultWorkspaceStatus = useCallback(
    (status: WorkspaceChunkStatus) => core.setResultWorkspace({ status, chart, subtab: resultSubtab, kind }),
    [chart, resultSubtab, kind, core.setResultWorkspace],
  );
  const resultWorkspaceStatus: WorkspaceChunkStatus =
    core.resultWorkspace?.chart === chart && core.resultWorkspace?.subtab === resultSubtab && core.resultWorkspace?.kind === kind
      ? core.resultWorkspace.status
      : "loading";

  const showRef = useRef<(view: WorkbenchView | null, preserveResultIdentity?: boolean) => void>(NOOP);
  const updaters = useAppWorkspaceUpdaters({
    chartKind: chart?.kind, route: core.route, views: core.views, currentView: core.currentView,
    show: (v, p) => showRef.current(v, p), setNotice,
  });

  const derivedAi = useAppDerivedAiState({
    page, generation, chart, provenance, aiUsesDirectionSource: core.aiUsesDirectionSource,
    reuseAiChart: core.reuseAiChart, aiSourceLaunchId: core.aiSourceLaunchId,
    directionContext: dir.directionContext, directionRecoveryRequired: dir.directionRecoveryRequired,
    directionWorkspaceStatus: dir.directionWorkspaceStatus, directionCurrentChart: dir.directionCurrentChart,
    updaters, pendingSave: core.pendingSave, setSaveChart: core.setSaveChart,
  });

  const activeCapabilities = resolveTechniqueCapabilities({
    menuId: mode === "direction" ? "direction" : activeMenu?.id,
    subtabId: mode === "direction" ? undefined : activeSubtab?.id,
    kind,
  });
  const aiExportChart =
    page === "ai"
      ? (core.aiUsesDirectionSource && !dir.directionCurrentChart ? null : (derivedAi.aiWorkspace?.chart ?? null))
      : chart;
  const pageCapabilities =
    page === "chart"
      ? activeCapabilities
      : page === "ai" && (aiExportChart || core.aiUsesDirectionSource)
        ? resolveTechniqueCapabilities({ kind: aiExportChart?.kind ?? "astrology" })
        : DEDICATED_PAGE_BASE;

  const setFormErrorRef = useRef<(v: string) => void>(NOOP);
  const autoStartRef = useRef<(nextKind: Kind, nextMenuId?: string, nextSubtabId?: string, opts?: { view?: QuantifiedView }) => void>(NOOP);
  const canSaveRef = useRef(false);

  const router = useAppResultRouter({
    tanstackRouter, page, step, kind, subtabId, lidianSubtab: core.lidianSubtab, activeMenu, activeSubtab,
    hasCalendarResult: sel.hasCalendarResult, chart, pcChart, saveChart: core.saveChart, session, generation,
    profileIdentity, directionContext: dir.directionContext, directionCurrentChart: dir.directionCurrentChart,
    get canSaveCurrent() { return canSaveRef.current; },
    route: core.route, routeEpoch: core.routeEpoch, pageScroll: core.pageScroll, lastAiRoute: core.lastAiRoute,
    aiUsesDirectionSourceRef: core.aiUsesDirectionSourceRef, currentView: core.currentView, views: core.views,
    pendingResultProfile: core.pendingResultProfile, pendingSave: core.pendingSave,
    homeProjectionRef: core.homeProjectionRef, pendingChartFocusRef: core.pendingChartFocusRef,
    resetLiveEdits: updaters.resetLiveEdits, resolveSyncChartForSave: updaters.resolveSyncChartForSave,
    resolveChartForSave: updaters.resolveChartForSave, setResultViewIdentity: core.setResultViewIdentity,
    setPcChart: core.setPcChart, setChart: core.setChart, setChartProfileKey: core.setChartProfileKey,
    setProvenance: core.setProvenance, setKind, setMenuId, setSubtabId, setLidianSubtab: core.setLidianSubtab, setXuanshiSubtab: core.setXuanshiSubtab,
    setPage: core.setPage, setStep: core.setStep, setPageMotionMode: core.setPageMotionMode,
    setFormError: (v) => setFormErrorRef.current(v), setAiUsesDirectionSource: core.setAiUsesDirectionSource,
    setReuseAiChart: core.setReuseAiChart, setAiSourceLaunchId: core.setAiSourceLaunchId,
    setAiCaseLaunch: core.setAiCaseLaunch, setQuickAskOrigin: ui.setQuickAskOrigin,
    setQuickAskVisited: ui.setQuickAskVisited, setQuickAskOpen: ui.setQuickAskOpen, setAuth: ui.setAuth,
    setSaveChart: core.setSaveChart, setSaveKey: core.setSaveKey, setNotice,
    setActiveObservationTrace: core.setActiveObservationTrace, setDirectionSource: dir.setDirectionSource,
    setDirectionRecoveryRequired: dir.setDirectionRecoveryRequired, setPickerOpen: ui.setPickerOpen,
    setCommandPaletteOpen: ui.setCommandPaletteOpen, openSmallTools: ui.openSmallTools,
    autoStartTechnique: (k, m, s, o) => autoStartRef.current(k, m, s, o),
  });
  showRef.current = router.show;

  const calc = useTechniqueCalculation({
    modules: core.modules, chart, activeProfile, setKind, setMobileView: NOOP, setShowTimeEdit: NOOP,
    setCoordinatesCollapsed: NOOP, setWorkspaceWide: core.setWorkspaceWide, setNotice,
    openResult: (result, source, replaceSource, options) =>
      router.openResult(result, source, undefined, undefined, replaceSource, options),
    onResultProfile: (resultChart, resultProfileKey, temporaryOwnerKey) => {
      core.pendingResultProfile.current = { chart: resultChart, profileKey: resultProfileKey, temporaryOwnerKey };
    },
  });
  onFormInterruptRef.current = () => { calc.calculateEpoch.current++; calc.setCalculating(false); };
  setFormErrorRef.current = calc.setFormError;

  const resultActionsReady =
    Boolean(chart && chart.kind === kind) &&
    (!calc.calculating || calc.inPlaceCalculating) &&
    (Boolean(pcChart) || resultWorkspaceStatus === "ready");
  const canExportCurrent =
    page === "chart"
      ? activeCapabilities.supportsExport &&
        (dir.directionContext
          ? Boolean(dir.directionCurrentChart) && dir.directionWorkspaceStatus === "ready"
          : step !== "result" || Boolean(pcChart) || resultActionsReady)
      : page === "ai" && Boolean(aiExportChart);
  const canSaveCurrent =
    page === "chart" &&
    activeCapabilities.supportsSave &&
    (dir.directionContext ? Boolean(dir.directionCurrentChart) : Boolean(chart) && (step !== "result" || resultActionsReady));
  canSaveRef.current = canSaveCurrent;

  useEffect(() => {
    if (!dir.directionContext) return;
    calc.calculateEpoch.current++;
    calc.setCalculating(false);
  }, [dir.directionContext, calc.calculateEpoch, calc.setCalculating]);

  const calcActions = useAppCalculationActions({
    kind, setKind, setMenuId, setSubtabId, page, step, modules: core.modules, selectedModule: sel.selectedModule,
    activeMenu, activeSubtab, activeProfile, profileIdentity, chart, chartProfileKey: core.chartProfileKey,
    formSource: sel.formSource, setFormSource: sel.setFormSource, formDraft: sel.formDraft, setFormDraft: sel.setFormDraft,
    formError: calc.formError, setFormError: calc.setFormError, calculating: calc.calculating, setCalculating: calc.setCalculating,
    calculateEpoch: calc.calculateEpoch, route: core.route, views: core.views, currentView: core.currentView,
    liveSanshiOptions: updaters.liveSanshiOptions, relativeReturnTarget: core.relativeReturnTarget,
    readyCount: core.readyCount, setDirectionSource: dir.setDirectionSource,
    setDirectionRecoveryRequired: dir.setDirectionRecoveryRequired, setNotice, show: router.show, push: router.push,
    openResult: router.openResult, triggerTechnique: calc.triggerTechnique,
  });
  autoStartRef.current = calcActions.autoStartTechnique;

  useCalendarColdEntry({
    page, activeMenuId: activeMenu?.id, step, route: core.route, calculating: calc.calculating, hasPcChart: Boolean(pcChart),
    hasCalendarResult: sel.hasCalendarResult, chartKind: chart?.kind, subtabId, rememberedSubtabId: sel.rememberedSubtabId,
    autoStartTechnique: calcActions.autoStartTechnique,
  });

  const { applyProfileToForm } = useAppRouteRestore({
    tanstackRouter, kind, setKind, modules: core.modules, page, setPage: core.setPage, step, setStep: core.setStep, mode, setMenuId,
    setSubtabId, setLidianSubtab: core.setLidianSubtab, setXuanshiSubtab: core.setXuanshiSubtab, chart, setPcChart: core.setPcChart,
    setActiveProfile: core.setActiveProfile, setFormSource: sel.setFormSource, setFormDraft: sel.setFormDraft,
    setFormError: calc.setFormError, setCalculating: calc.setCalculating, setAuth: ui.setAuth, setSaveChart: core.setSaveChart,
    setNotice, setPageMotionMode: core.setPageMotionMode, setReuseAiChart: core.setReuseAiChart,
    setAiUsesDirectionSource: core.setAiUsesDirectionSource, aiUsesDirectionSource: core.aiUsesDirectionSource,
    aiUsesDirectionSourceRef: core.aiUsesDirectionSourceRef, directionContext: dir.directionContext,
    setDirectionSource: dir.setDirectionSource, setDirectionRecoveryRequired: dir.setDirectionRecoveryRequired,
    calculateEpoch: calc.calculateEpoch, route: core.route, routeEpoch: core.routeEpoch, views: core.views,
    currentView: core.currentView, lastAiRoute: core.lastAiRoute, pendingSave: core.pendingSave,
    recentEntryId: core.recentEntryId, restoreRecentFocus: core.restoreRecentFocus, profileIdentityRef: core.profileIdentityRef,
    applyingProfile: core.applyingProfile, handledProfileEvent: core.handledProfileEvent, identityForProfile,
    resolveRouteMotion, rememberPageExit: router.rememberPageExit, show: router.show, triggerTechnique: calc.triggerTechnique,
  });

  const isDesktopLayout = useDesktopLayout();
  const { copyAiExport, exportAi, shareUrl, aiReturnTrace, setAiReturnTrace } = useAppShareAndBridge({
    page, lidianSubtab: core.lidianSubtab, step, kind, chart, aiExportChart, activeMenu, activeSubtab, activeProfile, isDesktopLayout,
    canExportCurrent, directionContext: dir.directionContext, directionTab: dir.directionTab,
    directionCurrentChart: dir.directionCurrentChart, directionProfileName: dir.directionProfile.name,
    route: core.route, routeEpoch: core.routeEpoch, astrodataHostRef: core.astrodataHostRef,
    astrodataEdgeRef: core.astrodataEdgeRef, homeProjectionRef: core.homeProjectionRef,
    pendingChartFocusRef: core.pendingChartFocusRef, resolveCurrentSanshiChart: updaters.resolveCurrentSanshiChart,
    setFormSource: sel.setFormSource, setFormDraft: sel.setFormDraft, setKind, setMenuId, setSubtabId,
    setDirectionTab: dir.setDirectionTab, setNotice, push: router.push, navigate: router.navigate,
    navigatePushStackBack: router.navigatePushStackBack, openResult: router.openResult,
    autoStartTechnique: calcActions.autoStartTechnique, triggerTechnique: calc.triggerTechnique,
  });

  const viewFlags = computeAppShellViewFlags({
    page, step, mode, kind, activeMenuId: activeMenu?.id, activeSubtabId: activeSubtab?.id,
    lidianSubtab: core.lidianSubtab, chart, chartProfileKey: core.chartProfileKey, activeProfile,
    formSource: sel.formSource, formDraftName: sel.formDraft.name, hasDirectionSource: Boolean(dir.sourceForDirection),
  });
  const recentHomeView =
    page === "home" ? (core.currentView.current ?? loadMostRecentWorkbenchView(session?.user.id, generation)?.view ?? null) : null;
  const directionRecovery = <DirectionRecoveryAlert onOpenProfileModal={() => ui.openProfileModal()} />;

  const sharedResultProps = {
    provenance, kind, selectedModule: sel.selectedModule, activeSubtabId: activeSubtab?.id,
    variant: activeSubtab?.variant ?? (kind === "zeri" ? activeSubtab?.id : undefined),
    workspaceView: core.route.current.view, referenceDate: core.route.current.referenceDate,
    onSave: router.save, onLoad: () => router.navigate("/profile?tab=charts"), onOpenAi: router.openAiForChart,
    onSelectCalendarView: (view: string) => router.openPickerTarget("calendar", view),
    onSanshiOptionsChange: updaters.updateSanshiOptions, onSanshiWorkspaceChange: updaters.updateSanshiWorkspace,
    onSanshiSnapshotChange: updaters.updateSanshiSnapshot, onTaiyiWorkspaceChange: updaters.updateTaiyiWorkspace,
    onLiuyaoWorkspaceChange: updaters.updateLiuyaoWorkspace, onLiuyaoSaveParams: updaters.updateLiuyaoSaveParams,
    onTarotWorkspaceChange: updaters.updateTarotWorkspace, onLingqiWorkspaceChange: updaters.updateLingqiWorkspace,
    resultViewIdentity: core.resultViewIdentity, indiaChartRequests: calc.indiaChartRequests, profileIdentity,
    calculating: calc.calculating, inPlaceCalculating: calc.inPlaceCalculating, onTriggerRecalculate: calc.triggerTechnique,
    onRecalculateCancel: () => { calc.calculateEpoch.current++; calc.setCalculating(false); },
    onOpenMulti: calcActions.openMultiFromSingle, theme, activeProfile,
    onOpenDirection: (technique?: string) => { if (technique) dir.setDirectionTab(technique); calcActions.autoStartTechnique("astrology", "direction"); },
  };

  const agentCoordinator = useAgentObservatoryCoordinator({
    page, activeProfile, appChart: chart, onSelectSelfProfile: applyProfileToForm,
    onOpenProfileModal: () => ui.openProfileModal(), onPrepareSave: router.prepareSave, onNotice: setNotice,
    onOpenStudio: (nextKind, nextMenu, nextSubtab) => { if (nextKind) calcActions.autoStartTechnique(nextKind, nextMenu, nextSubtab); else router.navigate("chart"); },
    onProjectToWorkbench: (_projectedChart, nextMenu, nextSubtab) => {
      if (nextMenu && nextMenu !== "direction") setMenuId(nextMenu);
      if (nextSubtab && nextMenu !== "direction") setSubtabId(nextSubtab);
    },
  });

  const desktopWorkbenchChrome = useAppWorkbenchChrome({
    isDesktopLayout, page, kind, menuId: mode === "direction" ? "direction" : activeMenu?.id, subtabId,
    topBarKindLabel: sel.topBarKindLabel, chartName: step === "result" ? chart?.name : undefined,
    activeProfileName: activeProfile.name, activeCapabilities, hasActiveChart: Boolean(chart || pcChart || dir.directionContext),
    openTechniquePicker: ui.openTechniquePicker, openCommandPalette: ui.openCommandPalette,
    quickProfileTrigger: ui.quickProfileTrigger, setQuickProfileVisited: ui.setQuickProfileVisited,
    setQuickProfileOpen: ui.setQuickProfileOpen, setPickerOpen: ui.setPickerOpen,
    setCommandPaletteOpen: ui.setCommandPaletteOpen, setShowSmallTools: ui.setShowSmallTools,
    setShowAboutModal: ui.setShowAboutModal, setProfileEditorEntry: ui.setProfileEditorEntry,
    openProfileModal: ui.openProfileModal, openAiForChart: router.openAiForChart, save: router.save,
    recalculateChart: calcActions.recalculateChart, autoStartTechnique: calcActions.autoStartTechnique, route: core.route,
  });

  return (
    <div className={`app ${sidebarCollapsed ? "sidebar-collapsed" : ""}`} data-theme={resolveThemeId(theme)}>
      <AppShell
        page={page} transitionKey={viewFlags.transitionKey}
        notice={<><OfflineBanner /><SystemAnnouncementBanner /><LocalBackendNotice status={core.localBackendStatus} onRetry={core.retryLocalBackend} /></>}
        onNavigate={router.navigate} onMore={() => ui.setMoreOpen(true)} moreOpen={ui.moreOpen} onCloseMore={() => ui.setMoreOpen(false)}
        sidebarCollapsed={sidebarCollapsed} onToggleSidebar={toggleSidebar}
        theme={resolveThemeId(theme)} paperTone={paperTone} onSelectAppearance={ui.selectAppearance}
        onOpenCommandPalette={ui.openCommandPalette}
        activeTab={mode === "direction" && page === "chart" ? "technique" : undefined}
        directionWorkspace={(mode === "direction" && page === "chart") || isPlanetariumRoute({ page, subtab: core.lidianSubtab })}
        account={<AppAccountButton session={session} onNavigateProfile={() => router.navigate("profile")} onNavigateMember={() => router.navigate("member")} onOpenAuth={router.openAuth} onSignOut={() => void ui.signOutFromTopBar()} />}
        showMobileBar={viewFlags.showMobileBar} hideBottomBar={pushStack} motionMode={core.pageMotionMode}
        onEdgeBack={pushStack ? () => router.navigatePushStackBack(page === "chart" ? "techniques" : page === "member" || page === "payment-return" ? "profile" : "lidian") : undefined}
        moreActions={{ isDark: ui.isDarkAppearance, onToggleTheme: ui.toggleAppearance, onOpenHelp: ui.openHelp, onOpenTools: ui.openSmallTools, onOpenAbout: ui.openAbout }}
        immersiveAsk={page === "ai"} onOpenPicker={ui.openTechniquePicker}
        onQuickAskAi={() => router.openQuickAsk(page === "chart" ? "workbench" : "tabbar")}
        showFooter={viewFlags.showFooter}
        header={
          !isDesktopLayout ? (
            <AppMobileTopBar
              page={page} lidianSubtab={core.lidianSubtab} step={step} mode={mode} kind={kind} chart={chart} aiExportChart={aiExportChart}
              activeCapabilities={activeCapabilities} pageCapabilities={pageCapabilities}
              topBarKindLabel={sel.topBarKindLabel} mobilePageLabel={resolveMobilePageLabel(page, sel.topBarKindLabel, core.lidianSubtab)}
              pushStack={pushStack} isDesktopLayout={isDesktopLayout} isDarkAppearance={ui.isDarkAppearance}
              paperTone={paperTone} canExportCurrent={canExportCurrent} canSaveCurrent={canSaveCurrent}
              directionContext={dir.directionContext} directionCurrentChart={dir.directionCurrentChart}
              directionWorkspaceStatus={dir.directionWorkspaceStatus} directionProfile={dir.directionProfile}
              sourceForDirectionProfileName={dir.sourceForDirection?.profile.name} activeProfile={activeProfile}
              isChartResultActive={viewFlags.isChartResultActive} quickProfileName={viewFlags.quickProfileName}
              provenance={provenance} resultActionsReady={resultActionsReady} shareUrl={shareUrl} session={session}
              onNavigatePushStackBack={router.navigatePushStackBack} onOpenPicker={ui.openTechniquePicker}
              activeMenuId={mode === "direction" ? "direction" : activeMenu?.id} activeSubtabId={subtabId} activeView={core.route.current.view}
              onJumpRecentTechnique={(entry) => entry.menu ? router.openPickerTarget(entry.menu, entry.subtab, entry.view) : calcActions.autoStartTechnique(entry.kind, entry.menu, entry.subtab, entry.view ? { view: entry.view } : undefined)}
              onToggleAppearance={ui.toggleAppearance} onPaperToneChange={ui.changePaperTone}
              onSelectAppearance={ui.selectAppearance} onNewChart={calcActions.startNewChart}
              onRecalculate={calcActions.recalculateChart} onSave={router.save} onNavigate={router.navigate}
              onOpenHelp={ui.openHelp} onOpenTools={ui.openSmallTools} onOpenAbout={ui.openAbout}
              onCopyAiExport={() => void copyAiExport()} onExportAi={(format) => void exportAi(format)}
              onOpenAuth={router.openAuth} onSignOut={() => void ui.signOutFromTopBar()} onSwitchProfile={ui.openProfileModal}
              onQuickSwitchProfile={(trigger) => { ui.quickProfileTrigger.current = trigger; ui.setQuickProfileVisited(true); ui.setQuickProfileOpen(true); }}
              onOpenAiForChart={router.openAiForChart} onOpenQuickAsk={() => router.openQuickAsk("workbench")}
              onEditWorkbenchInput={calcActions.editWorkbenchInput}
            />
          ) : undefined
        }
      >
        <AppNoticeLeaf />
        <ToastNotice message={core.catalogNotice} tone="warning" onConsumed={() => core.setCatalogNotice("")} />
        {page === "chart" && aiReturnTrace && !core.activeObservationTrace ? (
          <AiReturnTraceBanner
            aiReturnTrace={aiReturnTrace} aiUsesDirectionSourceRef={core.aiUsesDirectionSourceRef}
            calculateEpoch={calc.calculateEpoch} setCalculating={calc.setCalculating}
            setAiReturnTrace={setAiReturnTrace} push={router.push} navigate={router.navigate}
          />
        ) : null}

        <AgentObservatoryCoordinatorProvider value={agentCoordinator}>
          <AppRouteOutletProvider value={{ renderView: () => null }}><Matches /></AppRouteOutletProvider>
          <WorkbenchChromeProvider value={desktopWorkbenchChrome}>
            <AppWorkbenchStage
              page={page} step={step} mode={mode} kind={kind} setKind={setKind} setMenuId={setMenuId}
              theme={theme} isDarkAppearance={ui.isDarkAppearance} session={session} generation={generation}
              activeProfile={activeProfile} profileIdentity={profileIdentity} modules={core.modules}
              selectedModule={sel.selectedModule} moduleForKind={sel.moduleForKind} activeMenu={activeMenu}
              activeSubtab={activeSubtab} activeTabs={sel.activeTabs} kindSubtabLabel={sel.kindSubtabLabel}
              topBarKindLabel={sel.topBarKindLabel} resultOwnsSubtabs={sel.resultOwnsSubtabs}
              chart={chart} pcChart={pcChart} chartForAi={derivedAi.chartForAi} aiProvenance={derivedAi.aiProvenance}
              aiCaseLaunch={core.aiCaseLaunch} aiSourceSignature={derivedAi.aiSourceSignature}
              aiSourceLaunchId={core.aiSourceLaunchId} quickHandoff={ui.quickHandoff}
              aiUsesDirectionSource={core.aiUsesDirectionSource} directionAi={derivedAi.directionAi}
              directionContext={dir.directionContext} directionRecoveryRequired={dir.directionRecoveryRequired}
              directionRecovery={directionRecovery} directionTab={dir.directionTab} setDirectionTab={dir.setDirectionTab}
              directionRadix={dir.directionRadix} setDirectionWorkspaceStatus={dir.setDirectionWorkspaceStatus}
              setDirectionTechniqueStatus={dir.setDirectionTechniqueStatus}
              setResultWorkspaceStatus={setResultWorkspaceStatus} recentHomeView={recentHomeView}
              recentEntryId={core.recentEntryId} activeObservationTrace={core.activeObservationTrace}
              setActiveObservationTrace={core.setActiveObservationTrace} workspaceWide={core.workspaceWide}
              setWorkspaceWide={core.setWorkspaceWide} calculating={calc.calculating} setCalculating={calc.setCalculating}
              formError={calc.formError} formDraft={sel.formDraft} setFormDraft={sel.setFormDraft}
              formSource={sel.formSource} changeFormSource={sel.changeFormSource} changeFormDraft={sel.changeFormDraft}
              calculate={calcActions.calculate} retryFailedChart={calcActions.retryFailedChart}
              editWorkbenchInput={calcActions.editWorkbenchInput} calculateEpoch={calc.calculateEpoch}
              route={core.route} currentView={core.currentView} relativeReturnTarget={core.relativeReturnTarget}
              sharedResultProps={sharedResultProps} push={router.push} navigate={router.navigate}
              openAuth={router.openAuth} openProfileModal={ui.openProfileModal} openAiForChart={router.openAiForChart}
              openCommandPalette={ui.openCommandPalette} openPickerTarget={router.openPickerTarget}
              openResult={router.openResult} autoStartTechnique={calcActions.autoStartTechnique}
              setShowWheelDatePicker={ui.setShowWheelDatePicker} setShowWheelCityPicker={ui.setShowWheelCityPicker} setNotice={setNotice}
            />
          </WorkbenchChromeProvider>
          <AppSecondaryPages
            page={page} isDesktopLayout={isDesktopLayout} isDarkAppearance={ui.isDarkAppearance}
            theme={theme} paperTone={paperTone} setTheme={setTheme}
            activeProfile={activeProfile} setActiveProfile={core.setActiveProfile}
            applyingProfile={core.applyingProfile} identityForProfile={identityForProfile}
            session={session} generation={generation} modules={core.modules} kind={kind} setKind={setKind}
            chart={chart} pcChart={pcChart} topBarKindLabel={sel.topBarKindLabel}
            activeMenu={activeMenu} activeSubtab={activeSubtab} directionTab={dir.directionTab}
            directionContext={dir.directionContext} directionAi={derivedAi.directionAi}
            directionRecoveryRequired={dir.directionRecoveryRequired} directionRecovery={directionRecovery}
            directionWorkspaceStatus={dir.directionWorkspaceStatus} directionRadixStatus={dir.directionRadix.status}
            showAiWorkspace={derivedAi.showAiWorkspace} aiWorkspace={derivedAi.aiWorkspace} aiCaseLaunch={core.aiCaseLaunch}
            quickHandoff={ui.quickHandoff} lidianSubtab={core.lidianSubtab} xuanshiSubtab={core.xuanshiSubtab}
            astrodataHostRef={core.astrodataHostRef} astrodataEdgeRef={core.astrodataEdgeRef}
            openedHelp={ui.openedHelp} showHelp={ui.showHelp} setShowHelp={ui.setShowHelp}
            route={core.route} calculateEpoch={calc.calculateEpoch} setCalculating={calc.setCalculating}
            setFormDraft={sel.setFormDraft} setWorkspaceWide={core.setWorkspaceWide} setMoreOpen={ui.setMoreOpen}
            setAboutModalTab={ui.setAboutModalTab} setShowAboutModal={ui.setShowAboutModal}
            setProfileEditorEntry={ui.setProfileEditorEntry} setNotice={setNotice}
            push={router.push} show={router.show} navigate={router.navigate}
            navigatePushStackBack={router.navigatePushStackBack} exitAskPage={router.exitAskPage}
            openAuth={router.openAuth} openProfileModal={ui.openProfileModal} openAiForChart={router.openAiForChart}
            openAiCase={router.openAiCase} openResult={router.openResult} prepareSave={router.prepareSave}
            quickCastQimen={calcActions.quickCastQimen} openPickerTarget={router.openPickerTarget}
            applyProfileToForm={applyProfileToForm} autoStartTechnique={calcActions.autoStartTechnique}
            triggerTechnique={calc.triggerTechnique}
          />
        </AgentObservatoryCoordinatorProvider>
      </AppShell>

      <AppOverlays
        pickerOpen={ui.pickerOpen} onOpenPicker={ui.openTechniquePicker} onClosePicker={() => ui.setPickerOpen(false)}
        commandPaletteOpen={ui.commandPaletteOpen} onOpenCommandPalette={ui.openCommandPalette} onCloseCommandPalette={() => ui.setCommandPaletteOpen(false)}
        onToggleShortcut={toggleCustomShortcut} activeProfile={activeProfile} page={page}
        pickerMenuId={sel.pickerMenuId} pickerSubtabId={sel.pickerSubtabId} customShortcuts={customShortcuts}
        theme={theme} paperTone={paperTone}
        onSelectTechnique={(nextKind, nextMenu, nextSubtab, nextView) => calcActions.autoStartTechnique(nextKind, nextMenu, nextSubtab, nextView ? { view: nextView } : undefined)}
        onOpenPickerTarget={router.openPickerTarget}
        onApplyProfile={applyProfileToForm} onNotice={setNotice} onNavigate={router.navigate}
        onSelectAppearance={ui.selectAppearance} onQuickCastQimen={calcActions.quickCastQimen}
        onOpenSmallTools={ui.openSmallTools} onNewChart={calcActions.startNewChart}
        quickProfileVisited={ui.quickProfileVisited} quickProfileOpen={ui.quickProfileOpen} usingProfile={viewFlags.usingProfile}
        onCloseQuickProfile={() => ui.setQuickProfileOpen(false)} quickProfileTrigger={ui.quickProfileTrigger}
        showProfileModal={ui.showProfileModal} onOpenProfileModal={ui.openProfileModal} onSetProfileEditorEntry={ui.setProfileEditorEntry}
        saveChart={derivedAi.validSaveDraft ? core.saveChart : null} saveKey={core.saveKey} generation={generation}
        saveOperations={core.saveOperations.current} saveProvenance={core.pendingSave.current?.provenance ?? { origin: "anonymous" }}
        onOpenAuth={router.openAuth} onCloseModal={router.closeModal} auth={ui.auth}
        onAuthenticated={router.completeAuthentication} onToggleAuthMode={ui.setAuth}
        profileEditorEntry={ui.profileEditorEntry} profileModalTrigger={ui.profileModalTrigger}
        onCloseProfileModal={() => { ui.setShowProfileModal(false); ui.setProfileEditorEntry(undefined); }}
        handledProfileEvent={core.handledProfileEvent}
        showWheelDatePicker={ui.showWheelDatePicker} onCloseWheelDatePicker={() => ui.setShowWheelDatePicker(false)}
        datePickerTimeKind={activeCapabilities.timeKind} allowTrueSolarTime={activeCapabilities.usesTrueSolarTime}
        formDraft={sel.formDraft} onChangeFormDraft={sel.changeFormDraft}
        showWheelCityPicker={ui.showWheelCityPicker} onCloseWheelCityPicker={() => ui.setShowWheelCityPicker(false)}
        showAboutModal={ui.showAboutModal} onCloseAboutModal={() => ui.setShowAboutModal(false)}
        appVersion={appVersion} aboutModalTab={ui.aboutModalTab}
        openedSmallTools={ui.openedSmallTools} showSmallTools={ui.showSmallTools} onCloseSmallTools={() => ui.setShowSmallTools(false)}
        quickAskVisited={ui.quickAskVisited} quickAskOpen={ui.quickAskOpen} quickAskOrigin={ui.quickAskOrigin}
        chartForAi={derivedAi.chartForAi} topBarKindLabel={sel.topBarKindLabel} session={session}
        shareUrl={shareUrl} activeKind={kind} onCopyExport={copyAiExport} onExportFormat={exportAi}
        onCloseQuickAsk={() => ui.setQuickAskOpen(false)}
        onExpandQuickAsk={({ id, chatId, draft, hasSourceChart }) => { ui.setQuickHandoff({ id, chatId, draft }); if (hasSourceChart) router.openAiForChart(); else router.push({ page: "ai", step: "input" }); }}
      />
    </div>
  );
}
