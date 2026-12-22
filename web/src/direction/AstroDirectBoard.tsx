import "@/styles/modules/astro/astro-styles";
import "@/styles/modules/direction/direction-styles";
import { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Sparkles } from "lucide-react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useDesktopLayout } from "../hooks/useDesktopLayout";
import { useCompactViewport } from "../hooks/useCompactViewport";
import { DIRECTION_TECHNIQUES, ORDERED_DIRECTION_TECHNIQUES } from "./directionConstants";
import type { GivenYearSession } from "./AstroGivenYearOriginalPanel";
import type { ProfectionSession } from "./AstroProfectionOriginalPanel";
import type { TimedPredictiveSession } from "./timedPredictiveSession";
import type { PersianPanelSession } from "./AstroPersianOriginalPanel";
import type { EphemerisViewState } from "./AstroEphemerisOriginalPanel";
import type { PlanetaryArcSession } from "./AstroPlanetaryArcNativePanel";
import type { ReturnPanelSession } from "./AstroSolarLunarReturnOriginalPanel";
import { zodiacalCode } from "../renderers/astro/astroOriginalRadixParams";
import { primaryNatalKey } from "./primaryEventSelection";
import { SlideDrawer } from "../components/shared";
import { MobileSheetScopeProvider } from "../components/shared/MobileSheetScope";
import { Tabs, TabsContent } from "../components/ui/tabs";
import { WorkbenchLayout } from "../components/workbench/WorkbenchLayout";
import { ChartDisplayOptions } from "../renderers/astroSettings/ChartDisplayOptions";
import { useReturnSettingsSession } from "../renderers/astroSettings/returnSettingsSession";
import { useRetainedTechniqueSource } from "./useRetainedTechniqueSource";
import type { DirectionRadixController } from "./useDirectionRadix";
import { useDirectionRadixEditor } from "./useDirectionRadixEditor";
import { DirectionDesktopRail } from "./DirectionDesktopRail";
import { DirectionContextBar } from "./DirectionContextBar";
import { DirectionMobileBar } from "./DirectionMobileBar";
import { DirectionTechniqueSheet } from "./DirectionTechniqueSheet";
import { DirectionRadixModal } from "./DirectionRadixModal";
import { DirectionStageRouter } from "./DirectionStageRouter";
import { useDirectionFavorites } from "./directionFavoritesStore";
import { sourceSignature } from "../ai/sourceIdentity";
import { TransitOrbProvider } from "./transitOrbFollow";
import { WorkspaceChunk, type WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { dispatchOracleAsk } from "../ai/oracleBridge";
import {
  findAnchorElementByText,
  pulseAnchorElement,
  useChartAnchorFocus,
} from "../components/workbench/useChartAnchorFocus";
import { asRecord, type UnknownRecord } from "./directionTypes";
import {
  preloadDirectionTechnique,
  AstroLunationPhasePanel,
  AstroPersianOriginalPanel,
  AstroPlanetaryArcNativePanel,
  AstroZodiacalReleaseOriginalPanel,
} from "./directionPanelWorkspaces";

const EMPTY_NATAL_PARAMS: UnknownRecord = {};
const DIRECTION_RAIL_STORAGE_KEY = "xuanyu.direction.railCollapsed.v1";
const FEATURED_DIRECTION_KEYS = new Set(["givenyear", "solarreturn", "lunarreturn", "profection", "firdaria", "progressions"]);

interface Props {
  radix: DirectionRadixController;
  currentTab: string;
  visible?: boolean;
  onNavigateBack?: () => void;
  onSwitchProfile?: () => void;
  onActiveTechniqueChange: (tab: string) => void;
  onTechniqueStatusChange?: (status: WorkspaceChunkStatus) => void;
}

export function AstroDirectBoard(props: Props) {
  return (
    <MobileSheetScopeProvider minimalWorkbenchSheet nativeMobileSelect>
      <TransitOrbProvider>
        <AstroDirectBoardContent {...props} />
      </TransitOrbProvider>
    </MobileSheetScopeProvider>
  );
}

function AstroDirectBoardContent({
  radix,
  currentTab: selectedTab,
  visible = true,
  onNavigateBack,
  onSwitchProfile,
  onActiveTechniqueChange,
  onTechniqueStatusChange,
}: Props) {
  const compactViewport = useCompactViewport();
  const compactTechniqueRail = useCompactViewport(RESPONSIVE_QUERIES.progressionCompact);
  const techniquePickerOnly = useCompactViewport(RESPONSIVE_QUERIES.techniqueTabs);
  const desktopShell = useDesktopLayout();
  const [toolsHost, setToolsHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setToolsHost(visible ? document.querySelector<HTMLElement>(".xy-direction-tools-slot") : null);
  }, [desktopShell, visible]);

  const [railCollapsed, setRailCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DIRECTION_RAIL_STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleRailCollapsed = () => {
    setRailCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(DIRECTION_RAIL_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const desktopProgression = useMediaQuery(RESPONSIVE_QUERIES.progressionDesktop, false, { widthFallback: true });
  const { favorites, toggleFavorite } = useDirectionFavorites();
  const currentTab =
    (selectedTab === "overview" && compactViewport) || DIRECTION_TECHNIQUES.some((t) => t.key === selectedTab)
      ? selectedTab
      : "primarydirect";
  const currentTechniqueName =
    currentTab === "overview"
      ? "此刻运势"
      : DIRECTION_TECHNIQUES.find((t) => t.key === currentTab)?.name;
  const [tabDir, setTabDir] = useState<"forward" | "backward" | undefined>(undefined);
  const selectDirectionTab = (next: string) => {
    const prevIdx = ORDERED_DIRECTION_TECHNIQUES.findIndex((t) => t.key === currentTab);
    const nextIdx = ORDERED_DIRECTION_TECHNIQUES.findIndex((t) => t.key === next);
    if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) setTabDir(nextIdx > prevIdx ? "forward" : "backward");
    onActiveTechniqueChange(next);
  };
  const phonePanel = techniquePickerOnly ? ({ role: "region", "aria-label": currentTechniqueName } as const) : {};

  const ephemerisViewRef = useRef<EphemerisViewState | null>(null);
  const returnSessionsRef = useRef<Partial<Record<"solar" | "lunar", ReturnPanelSession>>>({});
  const givenYearSessionRef = useRef<GivenYearSession | undefined>(undefined);
  const persianSessionRef = useRef<PersianPanelSession | undefined>(undefined);
  const planetaryArcSessionRef = useRef<PlanetaryArcSession | undefined>(undefined);
  const profectionSessionRef = useRef<ProfectionSession | undefined>(undefined);
  const solarArcSessionRef = useRef<TimedPredictiveSession | undefined>(undefined);

  const [techniqueDrawerOpen, setTechniqueDrawerOpen] = useState(false);
  const techniqueDrawerTrigger = useRef<HTMLButtonElement>(null);
  const [toolsDrawerOpen, setToolsDrawerOpen] = useState(false);
  const [displayDrawerOpen, setDisplayDrawerOpen] = useState(false);
  useEffect(() => {
    if (!visible) {
      setTechniqueDrawerOpen(false);
      setToolsDrawerOpen(false);
      setDisplayDrawerOpen(false);
    }
  }, [visible]);

  const effectiveChart = radix.status === "ready" ? radix.chart : null;
  const autoLoading = radix.status === "idle" || radix.status === "loading";
  const autoFailed = radix.status === "error";
  const nativeNatalParams: UnknownRecord = effectiveChart?.params ? asRecord(effectiveChart.params) : EMPTY_NATAL_PARAMS;
  const source: UnknownRecord = effectiveChart ? nativeNatalParams : asRecord(radix.params);

  const queryParams = useMemo(() => {
    const params: UnknownRecord = { ...asRecord(nativeNatalParams.options), ...nativeNatalParams };
    const code = zodiacalCode(params.zodiacal);
    return code === null ? params : { ...params, zodiacal: code };
  }, [nativeNatalParams]);

  const returnSession = useReturnSettingsSession(effectiveChart, queryParams);
  const { solarReturnVariant: returnVariant, returnLatitudeMode: returnLatitude } = returnSession;
  const returnParams = useMemo(
    () => ({ ...queryParams, solarReturnVariant: returnVariant, returnLatitudeMode: returnLatitude }),
    [queryParams, returnVariant, returnLatitude],
  );

  const radixEditor = useDirectionRadixEditor({
    radix,
    source,
    returnEdited: returnSession.edited,
    autoLoading,
    autoFailed,
    compactViewport,
  });

  const natalPaneKey = useMemo(() => {
    const result = effectiveChart?.result as { chart?: { objects?: Array<{ id: string; lon?: number }> } } | undefined;
    return JSON.stringify([
      primaryNatalKey(queryParams),
      effectiveChart ? sourceSignature(effectiveChart) : null,
      effectiveChart?.id ?? effectiveChart?.name ?? "",
      result?.chart?.objects?.find((o) => o.id === "Sun")?.lon ?? null,
    ]);
  }, [effectiveChart, queryParams]);

  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), [currentTab, visible, desktopProgression, compactViewport]);
  const prepareTechnique = (tab: string, phase: "hover" | "press" | "leave") => {
    window.clearTimeout(hoverTimer.current);
    if (phase === "leave" || !visible || tab === currentTab) return;
    const load = () => {
      void preloadDirectionTechnique(tab, desktopProgression, compactViewport).catch(() => {});
    };
    if (phase === "hover") hoverTimer.current = window.setTimeout(load, 90);
    else load();
  };

  const hasRadix = Boolean(effectiveChart);
  useEffect(() => {
    if (!visible || !hasRadix || !window.requestIdleCallback) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const common = ["givenyear", "primarydirect", "progressions", "vedicprog", "solarreturn"];
    let cancelled = false;
    let idle: number | undefined;
    const warm = (index: number) => {
      const tab = common[index];
      if (!tab || cancelled || document.visibilityState === "hidden") return;
      idle = window.requestIdleCallback(() => {
        if (cancelled || document.visibilityState === "hidden") return;
        void preloadDirectionTechnique(tab, desktopProgression, compactViewport)
          .catch(() => {})
          .then(() => warm(index + 1));
      });
    };
    const timer = window.setTimeout(() => warm(0), 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, [hasRadix, visible, desktopProgression, compactViewport]);

  const planetaryArcSource = useRetainedTechniqueSource(currentTab === "planetaryarc", effectiveChart, queryParams);
  const persianSource = useRetainedTechniqueSource(currentTab === "persiandirected", effectiveChart, queryParams);
  const zodiacalReleaseSource = useRetainedTechniqueSource(currentTab === "zodialrelease", effectiveChart, queryParams);
  const lunationSource = useRetainedTechniqueSource(currentTab === "lunationphase", effectiveChart, queryParams);
  const retainedTab =
    currentTab === "planetaryarc" ||
    currentTab === "persiandirected" ||
    currentTab === "zodialrelease" ||
    currentTab === "lunationphase";

  const directionTechKeys = useMemo(() => ["direction", ...DIRECTION_TECHNIQUES.map((t) => t.key)], []);
  useChartAnchorFocus(directionTechKeys, (anchor) => {
    const requestedTab = [anchor.subtabId, anchor.techniqueKey, anchor.entityKey].find((candidate) =>
      Boolean(candidate && DIRECTION_TECHNIQUES.some((t) => t.key === candidate)),
    );
    if (requestedTab && requestedTab !== currentTab) onActiveTechniqueChange(requestedTab);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const activePanel = document.querySelector(".direction-stage-main:not([hidden])");
        const targetEl = findAnchorElementByText(activePanel, anchor.highlightText || anchor.label) || activePanel;
        pulseAnchorElement(targetEl);
      });
    });
  });

  const handleAskDirectionTechnique = () => {
    const techName = currentTab === "overview" ? "此刻运势总览" : (DIRECTION_TECHNIQUES.find((t) => t.key === currentTab)?.name || currentTab);
    const chartLabel = effectiveChart?.name ? `${effectiveChart.name} · ${techName}` : `星运 · ${techName}`;
    dispatchOracleAsk({
      label: chartLabel,
      prompt: `请结合我的本命盘与「${techName}」推运结果，深度解读当前运限的核心主题、关键征象与趋吉避凶建议。`,
      technique: currentTab === "overview" ? "direction" : currentTab,
      anchor: techName,
      ...({
        anchorRef: { kind: "astrology", menuId: "direction", subtabId: currentTab, techniqueKey: currentTab, entityType: "technique", entityKey: currentTab, label: chartLabel, highlightText: techName },
      } as object),
    });
  };

  const contextBar = !compactTechniqueRail ? (
    <DirectionContextBar
      currentTab={currentTab}
      chartName={effectiveChart?.name}
      source={source}
      hasChart={Boolean(effectiveChart)}
      autoLoading={autoLoading}
      railCollapsed={railCollapsed}
      onToggleRail={toggleRailCollapsed}
      onOpenRadixEditor={radixEditor.openEditor}
      onOpenDisplay={() => setDisplayDrawerOpen(true)}
      onOpenTools={() => setToolsDrawerOpen(true)}
      onAskAi={handleAskDirectionTechnique}
    />
  ) : null;

  return (
    <Tabs
      className="xuanyu-direction-super-board gap-0"
      value={currentTab}
      orientation={compactTechniqueRail ? "horizontal" : "vertical"}
      onValueChange={(value) => {
        if (typeof value === "string") selectDirectionTab(value);
      }}
    >
      <SlideDrawer open={visible && toolsDrawerOpen} onClose={() => setToolsDrawerOpen(false)} title="星运工具" aria-label="星运工具" width="min(360px, 100vw)">
        <div className="direction-tools-list">
          <ShadcnButton variant="outline" size="sm" type="button" onClick={() => { setToolsDrawerOpen(false); setDisplayDrawerOpen(true); }}>显示与样式</ShadcnButton>
          {effectiveChart && (
            <ShadcnButton variant="outline" size="sm" type="button" onClick={() => { setToolsDrawerOpen(false); handleAskDirectionTechnique(); }}>
              <Sparkles size={14} aria-hidden="true" />
              <span>追问此运限</span>
            </ShadcnButton>
          )}
          <ShadcnButton variant="outline" size="sm" type="button" disabled={autoLoading} onClick={() => { setToolsDrawerOpen(false); radixEditor.openEditor(); }}>设定本命基准</ShadcnButton>
          {autoLoading && <p role="status">正在计算本命盘，请稍候</p>}
          {autoFailed && !effectiveChart && <p role="alert">自动排盘失败，请检查本命基准后重试。</p>}
          {onSwitchProfile && <ShadcnButton variant="outline" size="sm" type="button" onClick={() => { setToolsDrawerOpen(false); onSwitchProfile(); }}>切换当前档案</ShadcnButton>}
          {onNavigateBack && <ShadcnButton variant="outline" size="sm" type="button" onClick={() => { setToolsDrawerOpen(false); onNavigateBack(); }}>返回本命盘</ShadcnButton>}
        </div>
      </SlideDrawer>

      <SlideDrawer open={visible && displayDrawerOpen} onClose={() => setDisplayDrawerOpen(false)} title="星盘设置" aria-label="星盘设置" width="min(480px, 100vw)">
        <ChartDisplayOptions returnValues={returnParams} />
      </SlideDrawer>

      {contextBar && (toolsHost ? createPortal(contextBar, toolsHost) : contextBar)}

      <DirectionMobileBar
        currentTab={currentTab}
        currentTechniqueName={currentTechniqueName}
        compactTechniqueRail={compactTechniqueRail}
        techniquePickerOnly={techniquePickerOnly}
        autoLoading={autoLoading}
        hasChart={Boolean(effectiveChart)}
        favorites={favorites}
        techniqueDrawerOpen={techniqueDrawerOpen}
        techniqueDrawerTrigger={techniqueDrawerTrigger}
        onSelectTechnique={selectDirectionTab}
        onPrepare={prepareTechnique}
        onOpenTechniqueDrawer={() => setTechniqueDrawerOpen(true)}
        onOpenDisplay={() => setDisplayDrawerOpen(true)}
        onOpenRadixEditor={radixEditor.openEditor}
        onOpenToolsDrawer={() => setToolsDrawerOpen(true)}
        onAskAi={handleAskDirectionTechnique}
      />

      <WorkbenchLayout className="direction-workspace-layout" data-rail-collapsed={railCollapsed ? "true" : undefined}>
        {!compactTechniqueRail && (
          <DirectionDesktopRail
            currentTab={currentTab}
            featuredKeys={FEATURED_DIRECTION_KEYS}
            drawerOpen={techniqueDrawerOpen}
            collapsed={railCollapsed}
            onOpenDrawer={() => setTechniqueDrawerOpen(true)}
            onPrepare={prepareTechnique}
          />
        )}

        <WorkspaceChunk
          label="星运技法"
          skeleton={{ directionTab: currentTab }}
          loadingVariant="technique"
          resetOn={[currentTab, radix.profileKey, radix.requestId, radix.status]}
          onStatusChange={onTechniqueStatusChange}
        >
          <TabsContent render={<section />} keepMounted key={natalPaneKey} {...phonePanel} value={retainedTab ? "inactive-direction-stage" : currentTab} className="direction-stage-main" data-tab-dir={tabDir} hidden={retainedTab}>
            {!effectiveChart ? (
              !retainedTab && (autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)
            ) : (
              <DirectionStageRouter
                currentTab={currentTab}
                effectiveChart={effectiveChart}
                queryParams={queryParams}
                returnParams={returnParams}
                nativeNatalParams={nativeNatalParams}
                desktopProgression={desktopProgression}
                compactViewport={compactViewport}
                ephemerisViewRef={ephemerisViewRef}
                returnSessionsRef={returnSessionsRef}
                givenYearSessionRef={givenYearSessionRef}
                profectionSessionRef={profectionSessionRef}
                solarArcSessionRef={solarArcSessionRef}
                onSelectTechnique={selectDirectionTab}
                onOpenTechniqueDrawer={() => setTechniqueDrawerOpen(true)}
              />
            )}
          </TabsContent>

          <TabsContent render={<section />} keepMounted {...phonePanel} value="planetaryarc" className="direction-stage-main" data-tab-dir={tabDir} hidden={currentTab !== "planetaryarc"}>
            {currentTab === "planetaryarc" && !effectiveChart && (autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
            {planetaryArcSource.source && (
              <AstroPlanetaryArcNativePanel
                chartParams={planetaryArcSource.source.chartParams}
                chart={planetaryArcSource.source.chart}
                visible={planetaryArcSource.sourceValid}
                active={visible && currentTab === "planetaryarc"}
                savedSession={planetaryArcSessionRef.current}
                onSessionChange={(session) => { planetaryArcSessionRef.current = session; }}
              />
            )}
          </TabsContent>
          <TabsContent render={<section />} keepMounted {...phonePanel} value="persiandirected" className="direction-stage-main" data-tab-dir={tabDir} hidden={currentTab !== "persiandirected"}>
            {currentTab === "persiandirected" && !effectiveChart && (autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
            {persianSource.source && (
              <AstroPersianOriginalPanel
                chart={persianSource.source.chart}
                chartParams={persianSource.source.chartParams}
                visible={persianSource.sourceValid}
                active={visible && currentTab === "persiandirected"}
                savedSession={persianSessionRef.current}
                onSessionChange={(session) => { persianSessionRef.current = session; }}
              />
            )}
          </TabsContent>
          <TabsContent render={<section />} keepMounted {...phonePanel} value="zodialrelease" className="direction-stage-main" data-tab-dir={tabDir} hidden={currentTab !== "zodialrelease"}>
            {currentTab === "zodialrelease" && !effectiveChart && (autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
            {zodiacalReleaseSource.source && (
              <AstroZodiacalReleaseOriginalPanel
                chart={zodiacalReleaseSource.source.chart}
                chartParams={zodiacalReleaseSource.source.chartParams}
                sourceValid={zodiacalReleaseSource.sourceValid}
                active={visible && currentTab === "zodialrelease"}
              />
            )}
          </TabsContent>
          <TabsContent render={<section />} keepMounted {...phonePanel} value="lunationphase" className="direction-stage-main" data-tab-dir={tabDir} hidden={currentTab !== "lunationphase"}>
            {currentTab === "lunationphase" && !effectiveChart && (autoFailed ? <p role="alert">本命盘计算失败，无法初始化推运。</p> : <TechniqueSkeleton label="本命盘" action="计算" layout="wheel" />)}
            {lunationSource.sourceValid && lunationSource.source && (
              <AstroLunationPhasePanel chart={lunationSource.source.chart} active={visible && currentTab === "lunationphase"} />
            )}
          </TabsContent>
        </WorkspaceChunk>
      </WorkbenchLayout>

      <DirectionTechniqueSheet
        open={techniqueDrawerOpen}
        visible={visible}
        currentTab={currentTab}
        featuredKeys={FEATURED_DIRECTION_KEYS}
        phone={techniquePickerOnly}
        favorites={favorites}
        onToggleFavorite={toggleFavorite}
        triggerRef={techniqueDrawerTrigger}
        onOpenChange={setTechniqueDrawerOpen}
        onSelectTechnique={selectDirectionTab}
        onPrepare={prepareTechnique}
      />

      <DirectionRadixModal {...radixEditor.modalProps} />
    </Tabs>
  );
}
