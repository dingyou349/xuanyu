import { lazy } from "react";
import { useAgentObservatoryCoordinatorContext } from "../ai/hub/coordinatorContext";
import { archiveRepository } from "../archive/repository";
import { EmptyChartState } from "../components/chart/EmptyChartState";
import { WorkspaceChunk } from "../components/WorkspaceChunk";
import { EmbeddedPreviewProvider } from "../components/workbench/WorkbenchChromeContext";
import { rememberSubTab } from "../design/subTabMemory";
import { resolveTechniqueCapabilities } from "../design/techniqueCapabilities";
import { filterDraftCommonForCapabilities } from "../design/techniqueCapabilityParams";
import { resolveThemeId } from "../design/theme";
import { menuForKind, techniqueLabelForKind } from "../design/workbench";
import { clearObservationReturnState } from "../pages/home/observation/observationTrace";
import { DualCoreObservatory } from "../pages/observatory/DualCoreObservatory";
import { relativePairIdentity } from "../platform/relative/relativeOrbSession";
import {
  loadWorkbenchDraft,
  saveRelativeReturnTarget,
  saveWorkbenchDraft,
  saveWorkbenchSource,
  workbenchDraftIdentity,
} from "../routes/workbenchSession";
import type { Kind } from "../types";
import { AppResultPanelSlot } from "./AppResultPanelSlot";
import { RetainedPage } from "./AppSecondaryPages";
import {
  extractSingleAstroSettings,
  ObservationTraceBanner,
  type AppWorkbenchStageProps,
} from "./AppWorkbenchStageParts";

export type { AppWorkbenchStageProps, SharedResultSlotProps } from "./AppWorkbenchStageParts";

const PcDirectHost = lazy(() => import("../pc/PcDirectHost").then((module) => ({ default: module.PcDirectHost })));
const AstroDirectBoard = lazy(() =>
  import("../direction/AstroDirectBoard").then((module) => ({ default: module.AstroDirectBoard })),
);
const AIPanel = lazy(() => import("../AIPanel").then((module) => ({ default: module.AIPanel })));
const AgentStageSidebar = lazy(() =>
  import("../ai/hub/AgentStageSidebar").then((module) => ({ default: module.AgentStageSidebar })),
);
const PlanetariumPage = lazy(() =>
  import("../pages/planetarium/PlanetariumPage").then((module) => ({ default: module.PlanetariumPage })),
);
const TechniquePage = lazy(() =>
  import("../pages/technique/TechniquePage").then((module) => ({ default: module.TechniquePage })),
);
const TechniqueInput = lazy(() =>
  import("../pages/technique/TechniqueInput").then((module) => ({ default: module.TechniqueInput })),
);

const NOOP = () => {};

/**
 * Primary home observatory + chart/direction technique workbench views rendered
 * inside AppShell. Kept separate from App.tsx shell state orchestration.
 */
export function AppWorkbenchStage(props: AppWorkbenchStageProps) {
  const {
    page, step, mode, kind, setKind, setMenuId, theme, isDarkAppearance, session, generation,
    activeProfile, profileIdentity, modules, selectedModule, moduleForKind, activeMenu, activeSubtab,
    activeTabs, kindSubtabLabel, topBarKindLabel, resultOwnsSubtabs, chart, pcChart, chartForAi,
    aiProvenance, aiCaseLaunch, aiSourceSignature, aiSourceLaunchId, quickHandoff, aiUsesDirectionSource,
    directionAi, directionContext, directionRecoveryRequired, directionRecovery, directionTab, setDirectionTab,
    directionRadix, setDirectionWorkspaceStatus, setDirectionTechniqueStatus, setResultWorkspaceStatus,
    recentHomeView, recentEntryId, activeObservationTrace, setActiveObservationTrace, workspaceWide, setWorkspaceWide,
    calculating, setCalculating, formError, formDraft, setFormDraft, formSource, changeFormSource, changeFormDraft,
    calculate, retryFailedChart, editWorkbenchInput, calculateEpoch, route, currentView, relativeReturnTarget,
    sharedResultProps, push, navigate, openAuth, openProfileModal, openAiForChart, openCommandPalette,
    openPickerTarget, openResult, autoStartTechnique, setShowWheelDatePicker, setShowWheelCityPicker, setNotice,
  } = props;

  const coordinator = useAgentObservatoryCoordinatorContext();
  const homeStageChart = coordinator?.activeStageChart ?? (chart && !pcChart ? chart : null);
  const homeStageKind = (homeStageChart?.kind ?? kind) as Kind;
  const homeStageModule = modules.find((item) => item.kind === homeStageKind) ?? selectedModule;
  const homeStageMenu = menuForKind(homeStageKind);
  const homeStageVariant =
    homeStageKind === kind ? sharedResultProps.variant : homeStageMenu?.subtabs?.[0]?.variant;
  const openFullStudioChart = (nextKind?: string, nextMenu?: string, nextSubtab?: string) => {
    const cached = nextKind
      ? coordinator?.snapshot.orchestration?.projection.secondaryCharts[nextKind]
      : homeStageChart;
    if (cached) openResult(cached, { origin: "anonymous" }, profileIdentity);
    else if (nextKind) autoStartTechnique(nextKind, nextMenu, nextSubtab);
    else navigate("chart");
  };

  return (
    <>
      <RetainedPage active={page === "home"}>
        <DualCoreObservatory
          activeProfile={activeProfile}
          theme={resolveThemeId(theme)}
          stageModeRequest={coordinator?.stageModeRequest ?? null}
          oracleSlot={
            <WorkspaceChunk key={`home-ai-${generation}`} label="AI 问策" skeleton={{ page: "ai" }}>
              <AIPanel
                embedded
                visible={page === "home"}
                session={session}
                currentChart={chartForAi}
                currentProvenance={aiProvenance}
                caseLaunch={aiCaseLaunch?.generation === generation ? aiCaseLaunch : undefined}
                requiredSourceSignature={aiSourceSignature}
                sourceLaunchId={aiSourceLaunchId}
                quickHandoff={quickHandoff}
                onLogin={openAuth}
                onExit={() => navigate("home")}
                onLaunchTechnique={(nextKind, nextMenu, nextSubtab) => autoStartTechnique(nextKind, nextMenu, nextSubtab)}
                dark={isDarkAppearance}
              />
            </WorkspaceChunk>
          }
          overviewSlot={
            page === "home" ? (
              <WorkspaceChunk label="多维概览" skeleton={{ page: "home" }}>
                <AgentStageSidebar
                  activeProfile={activeProfile}
                  orchestration={coordinator?.snapshot.orchestration ?? null}
                  activeStageKind={coordinator?.activeStageKind ?? homeStageKind}
                  hydratingKeys={coordinator?.hydratingKeys}
                  selectedExtensionKeys={coordinator?.selectedOverviewExtensions}
                  onToggleExtension={(techKey) => void coordinator?.toggleOverviewExtension(techKey)}
                  onRemoveExtension={(techKey) => coordinator?.removeOverviewExtension(techKey)}
                  onHydrateTechnique={(techKey) => void coordinator?.hydrateOverviewTechnique(techKey)}
                  onOpenProfile={openProfileModal}
                  onFocusStage={(target) => coordinator?.focusStageTarget(target)}
                  onOpenFullStudio={openFullStudioChart}
                  onQuickStartTechnique={(nextKind, nextMenu) => autoStartTechnique(nextKind, nextMenu)}
                />
              </WorkspaceChunk>
            ) : undefined
          }
          activeChartSlot={
            homeStageChart ? (
              <EmbeddedPreviewProvider>
                <div className="xy-observatory-chart-preview">
                  <AppResultPanelSlot
                    {...sharedResultProps}
                    chart={homeStageChart}
                    kind={homeStageKind}
                    selectedModule={homeStageModule}
                    variant={homeStageVariant}
                    isWide={false}
                    onToggleWide={() => navigate("chart")}
                    onEditCoordinates={() => push({ ...route.current, step: "input", page: "chart", mode })}
                  />
                </div>
              </EmbeddedPreviewProvider>
            ) : undefined
          }
          activeChartLabel={
            homeStageChart
              ? (techniqueLabelForKind(homeStageChart.kind) ??
                modules.find((item) => item.kind === homeStageChart.kind)?.label ??
                topBarKindLabel)
              : undefined
          }
          planetariumSlot={
            page === "home" ? (
              <WorkspaceChunk label="星象馆" skeleton={{ page: "planetarium" }}>
                <PlanetariumPage theme={resolveThemeId(theme)} activeProfile={activeProfile} onBack={NOOP} />
              </WorkspaceChunk>
            ) : undefined
          }
          recent={
            recentHomeView
              ? {
                  name: recentHomeView.chart.name || "未命名命盘",
                  label:
                    techniqueLabelForKind(recentHomeView.chart.kind) ??
                    modules.find((item) => item.kind === recentHomeView.chart.kind)?.label ??
                    recentHomeView.chart.kind,
                  date: recentHomeView.chart.calculatedAt?.slice(0, 10),
                }
              : null
          }
          onContinueRecent={() => {
            if (!recentHomeView) return;
            setActiveObservationTrace(null);
            clearObservationReturnState();
            openResult(
              recentHomeView.chart,
              recentHomeView.provenance,
              recentHomeView.profileKey ?? undefined,
              recentHomeView.temporaryOwnerKey,
            );
            recentEntryId.current = route.current.viewId;
          }}
          onOpenCommandPalette={openCommandPalette}
          onSelectTechnique={(nextKind, nextMenu, nextSubtab) => {
            setActiveObservationTrace(null);
            autoStartTechnique(nextKind, nextMenu, nextSubtab);
          }}
          onOpenFullStudio={() => openFullStudioChart()}
          onOpenProfile={() => openProfileModal()}
          onNavigatePage={navigate}
        />
      </RetainedPage>

      {(page === "chart" || (page === "ai" && aiUsesDirectionSource)) && (
        <WorkspaceChunk label="排盘工作台" skeleton={{ kind }} loadingVariant="technique">
          <TechniquePage
          hidden={page !== "chart"}
          kind={kind}
          traceBanner={
            activeObservationTrace && page === "chart" ? (
              <ObservationTraceBanner
                trace={activeObservationTrace}
                onReturnHome={() => {
                  calculateEpoch.current++;
                  setCalculating(false);
                  setActiveObservationTrace(null);
                  navigate("home");
                }}
                onDismiss={() => {
                  setActiveObservationTrace(null);
                  clearObservationReturnState();
                }}
              />
            ) : undefined
          }
          label={
            mode === "direction"
              ? "星运推运"
              : (activeSubtab?.label ??
                kindSubtabLabel ??
                (route.current.menu ? activeMenu?.label : undefined) ??
                moduleForKind?.label ??
                activeMenu?.label ??
                selectedModule.label)
          }
          mode={directionAi ? "direction" : mode}
          step={step}
          subTabs={resultOwnsSubtabs ? [] : activeTabs}
          subTabsLabel={activeMenu?.label}
          activeSubtab={activeSubtab?.id}
          onSelectSubtab={(id) => {
            if (!activeMenu) return;
            openPickerTarget(activeMenu.id, id);
          }}
          input={
            <TechniqueInput
              activeProfile={activeProfile}
              menuId={activeMenu?.id}
              subtabId={activeSubtab?.id}
              module={selectedModule}
              formError={formError}
              calculating={calculating}
              onSubmit={calculate}
              onOpenProfile={() => openProfileModal()}
              onOpenDate={() => setShowWheelDatePicker(true)}
              onOpenCity={() => setShowWheelCityPicker(true)}
              draft={formDraft}
              source={formSource}
              onSourceChange={changeFormSource}
              onDraftChange={changeFormDraft}
              onQuickLaunchPartner={
                activeMenu?.id === "relativechart" || kind === "synastry"
                  ? (partner) => {
                      if (activeSubtab?.id) rememberSubTab("relativechart", activeSubtab.id);
                      sharedResultProps.onOpenMulti?.(undefined, partner);
                    }
                  : undefined
              }
              modules={modules}
              onKindChange={(nextKind) => {
                if (nextKind === kind) return;
                calculateEpoch.current++;
                setCalculating(false);
                const menu = menuForKind(nextKind);
                const tab = menu?.subtabs?.find((item) => item.kind === nextKind);
                const prevCaps = resolveTechniqueCapabilities({ menuId: activeMenu?.id, subtabId: activeSubtab?.id, kind });
                const nextCaps = resolveTechniqueCapabilities({ menuId: menu?.id, subtabId: tab?.id, kind: nextKind });
                const common = filterDraftCommonForCapabilities(formDraft, prevCaps, nextCaps);
                const nextDraft = {
                  ...loadWorkbenchDraft(nextKind, workbenchDraftIdentity(profileIdentity, formSource)),
                  ...common,
                };
                setFormDraft(nextDraft);
                saveWorkbenchSource(nextKind, profileIdentity, formSource);
                saveWorkbenchDraft(nextKind, workbenchDraftIdentity(profileIdentity, formSource), nextDraft);
                setKind(nextKind as Kind);
                setMenuId(menu?.id);
                push({
                  page: "chart",
                  step: "input",
                  inputKind: nextKind,
                  ...(menu ? { menu: menu.id } : {}),
                  ...(tab ? { subtab: tab.id } : {}),
                });
              }}
            />
          }
          result={
            pcChart ? (
              <div className="pc-source-host-view p-3">
                <WorkspaceChunk
                  label="本命工作台"
                  skeleton={{ kind: "astrology" }}
                  loadingVariant="technique"
                  resetOn={[pcChart]}
                >
                  <PcDirectHost
                    init={{ mode: "restore", chart: pcChart }}
                    onSave={async (snapshot) => {
                      try {
                        await archiveRepository.saveLocal(
                          snapshot as unknown as Parameters<typeof archiveRepository.saveLocal>[0],
                          { name: snapshot.name },
                        );
                        setNotice("命盘档案已保存到本地");
                      } catch (error) {
                        setNotice(error instanceof Error ? error.message : "命盘档案保存失败");
                      }
                    }}
                    onView={NOOP}
                    onError={(message) => setNotice(`经典工作台暂时无法加载：${message}`)}
                    onNavigate={({ target }) => {
                      if (target === "direction") {
                        push({ page: "chart", step: "input", mode: "direction", menu: "direction" });
                      } else if (target === "aianalysis") openAiForChart();
                      else setNotice("该技法入口请从首页技法菜单打开");
                    }}
                  />
                </WorkspaceChunk>
              </div>
            ) : chart ? (
              <AppResultPanelSlot
                {...sharedResultProps}
                chart={chart}
                isWide={workspaceWide}
                onToggleWide={() => setWorkspaceWide((w) => !w)}
                onEditCoordinates={() => {
                  push({ ...route.current, step: "input", page: "chart", mode });
                  setWorkspaceWide(false);
                }}
                onStatusChange={setResultWorkspaceStatus}
                onOpenSingle={(settings) => {
                  const source = currentView.current?.provenance;
                  const pairIdentity = relativePairIdentity(chart?.params) || undefined;
                  const target =
                    source?.origin === "local"
                      ? { localId: source.id, pairIdentity }
                      : route.current.viewId
                        ? { viewId: route.current.viewId, pairIdentity }
                        : null;
                  relativeReturnTarget.current = target;
                  saveRelativeReturnTarget(target);
                  autoStartTechnique("astrology", "astrochart", undefined, {
                    settings: extractSingleAstroSettings(settings),
                    fullAstrology: true,
                  });
                }}
              />
            ) : (
              <EmptyChartState
                calculating={calculating}
                moduleLabel={topBarKindLabel}
                skeleton={{ kind, variant: activeSubtab?.variant ?? (kind === "zeri" ? activeSubtab?.id : undefined) }}
                error={formError}
                onEditInput={editWorkbenchInput}
                onRetry={formError ? retryFailedChart : undefined}
                onStartNow={!formError && kind !== "synastry" && kind !== "composite" ? retryFailedChart : undefined}
              />
            )
          }
          directionContent={
            directionContext ? (
              directionRecoveryRequired ? (
                directionRecovery
              ) : (
                <WorkspaceChunk
                  label="星运工作台"
                  skeleton={{ directionTab }}
                  loadingVariant="technique"
                  resetOn={[directionTab, directionRadix.profileKey]}
                  onStatusChange={setDirectionWorkspaceStatus}
                >
                  <AstroDirectBoard
                    radix={directionRadix}
                    currentTab={directionTab}
                    visible={page === "chart"}
                    onActiveTechniqueChange={setDirectionTab}
                    onTechniqueStatusChange={setDirectionTechniqueStatus}
                    onNavigateBack={() => push({ page: "chart", step: "input", mode: "natal", menu: "astrochart" })}
                    onSwitchProfile={() => openProfileModal()}
                  />
                </WorkspaceChunk>
              )
            ) : undefined
          }
        />
        </WorkspaceChunk>
      )}
    </>
  );
}
