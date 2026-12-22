import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { AnimatePresence, m } from "motion/react";
import { PanelRightOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MotionContentSwap } from "../../components/motion/MotionPrimitives";
import { STUDY_PANEL_SPRING, toMotionSpring } from "../../design/motion";
import { useOracleAskListener, useOracleProjectListener, type OracleProjectPayload } from "../../ai/oracleBridge";
import { useObservatoryStageFocusSync } from "../../ai/observatoryBus";
import type { TurnProvenanceRecord } from "../../ai/provenanceContracts";
import { haptic } from "../../mobile/mobileHaptics";
import { closeMobileArtifactSheet, openMobileArtifactSheet, setMobileArtifactChartLabel, setMobileArtifactSnap, setMobileHomeHasLiveChart, setMobileHomePane, useMobileHomeState } from "../../mobile/mobileHomeBridge";
import { useDesktopLayout } from "../../hooks/useDesktopLayout";
import { useFoldViewport } from "../../hooks/useFoldViewport";
import { useLocalStorageState } from "../../hooks/useLocalStorageState";
import { TechniqueVisibility } from "../technique/TechniqueVisibility";
import type { UserProfile } from "../../profile/profileManager";
import type { ThemeId } from "../../theme";
import { MobileArtifactSheet } from "./MobileArtifactSheet";
import { ObservatoryFocusSyncPill } from "./ObservatoryFocusSyncPill";
import { ObservatoryChartEmptyState, ObservatoryDomeEmptyState } from "./ObservatoryEmptyStates";
import { ObservatoryStageHeader, type ObservatoryFocusLayoutMode } from "./ObservatoryStageHeader";
import { PlainOverviewDrawer } from "./PlainOverviewDrawer";
import { hasPendingReopenOnboarding, REOPEN_ONBOARDING_EVENT } from "./onboardingSignal";
import "./dual-core-observatory.css";

const LiveArmillaryDial = lazy(() => import("./LiveArmillaryDial").then((m) => ({ default: m.LiveArmillaryDial })));
const OnboardingWelcomeFlow = lazy(() => import("./OnboardingWelcomeFlow").then((m) => ({ default: m.OnboardingWelcomeFlow })));

export type ObservatoryStageMode = "plain" | "chart" | "overview" | "dial" | "dome";
type FocusLayoutMode = ObservatoryFocusLayoutMode;

export interface DualCoreObservatoryProps {
  activeProfile: UserProfile;
  theme: ThemeId;
  oracleSlot: ReactNode;
  activeChartSlot?: ReactNode;
  activeChartLabel?: string;
  overviewSlot?: ReactNode;
  planetariumSlot?: ReactNode;
  stageModeRequest?: { mode: ObservatoryStageMode; token: number } | null;
  recent?: { name: string; label: string; date?: string } | null;
  onContinueRecent?: () => void;
  onOpenCommandPalette: () => void;
  onSelectTechnique: (kind: string, menu?: string, subtab?: string) => void;
  onOpenFullStudio: () => void;
  onOpenProfile: () => void;
  onNavigatePage: (page: string) => void;
}

const SPLIT_STORAGE_KEY = "xuanyu.observatory.split.v2";
const RESTORE_TRANSITION = toMotionSpring(STUDY_PANEL_SPRING);
const DEFAULT_SPLIT = 52;
const MIN_SPLIT = 36;
const MAX_SPLIT = 68;
let didInitMobilePane = false;

function clampSplit(value: number): number {
  return Math.max(MIN_SPLIT, Math.min(MAX_SPLIT, Math.round(value * 10) / 10));
}

const SPLIT_STORAGE_OPTIONS = {
  parse: (raw: string): number => (Number.isFinite(Number(raw)) ? clampSplit(Number(raw)) : DEFAULT_SPLIT),
  serialize: (value: number): string => String(clampSplit(value)),
};

export function DualCoreObservatory({
  activeProfile, theme, oracleSlot, activeChartSlot, activeChartLabel, overviewSlot, planetariumSlot,
  stageModeRequest, recent, onContinueRecent, onOpenCommandPalette, onSelectTechnique, onOpenFullStudio,
  onOpenProfile, onNavigatePage,
}: DualCoreObservatoryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartHostRef = useRef<HTMLDivElement>(null);
  const isDesktop = useDesktopLayout();
  const fold = useFoldViewport();
  const dualPaneCapable = isDesktop || fold.formFactor === "fold-inner-landscape" || fold.posture === "book" || fold.posture === "tabletop";
  const [splitPct, setSplitPct] = useLocalStorageState<number>(SPLIT_STORAGE_KEY, DEFAULT_SPLIT, SPLIT_STORAGE_OPTIONS);
  const [isDragging, setIsDragging] = useState(false);
  const [focusMode, setFocusMode] = useState<FocusLayoutMode>("oracle");
  const hasChart = Boolean(activeChartSlot);
  const [stageMode, setStageMode] = useState<ObservatoryStageMode>("plain");
  const [lastOpenStageMode, setLastOpenStageMode] = useState<ObservatoryStageMode | null>(null);
  const {
    pane: mobilePane,
    artifactSheetOpen,
    artifactSnap,
    artifactRequestedMode,
    artifactRequestToken,
  } = useMobileHomeState();
  const [chartFreshBadge, setChartFreshBadge] = useState<boolean>(false);
  const [projectedSubject, setProjectedSubject] = useState<NonNullable<TurnProvenanceRecord["chartPremise"]> | null>(null);
  const [onboardingMounted, setOnboardingMounted] = useState<boolean>(
    () => hasPendingReopenOnboarding(),
  );
  const lastArtifactTokenRef = useRef<number>(artifactRequestToken);

  useEffect(() => {
    if (onboardingMounted || typeof window === "undefined") return undefined;
    const onReopen = () => setOnboardingMounted(true);
    window.addEventListener(REOPEN_ONBOARDING_EVENT, onReopen);
    return () => window.removeEventListener(REOPEN_ONBOARDING_EVENT, onReopen);
  }, [onboardingMounted]);

  const stageExpanded = dualPaneCapable && focusMode === "stage";
  const oracleFocused = dualPaneCapable && focusMode === "oracle";
  const prevHasChartRef = useRef(hasChart);
  const prevChartLabelRef = useRef(activeChartLabel);
  const lastStageModeTokenRef = useRef<number | null>(null);

  useEffect(() => {
    setIsDragging(false);
    if (containerRef.current) {
      containerRef.current.scrollLeft = 0;
    }
  }, [dualPaneCapable]);

  useEffect(() => {
    if (!didInitMobilePane) {
      didInitMobilePane = true;
      setMobileHomePane("oracle");
    }
  }, []);

  useEffect(() => {
    setMobileHomeHasLiveChart(hasChart);
  }, [hasChart]);

  useEffect(() => {
    setMobileArtifactChartLabel(activeChartLabel ?? "");
  }, [activeChartLabel]);

  useEffect(() => {
    if (artifactRequestToken === lastArtifactTokenRef.current) return;
    lastArtifactTokenRef.current = artifactRequestToken;
    if (artifactRequestedMode) {
      setStageMode(artifactRequestedMode);
      if (artifactRequestedMode === "chart") setChartFreshBadge(false);
    }
  }, [artifactRequestToken, artifactRequestedMode]);

  // 有真实 Chart 算出或更新时点亮移动角标（不强行打断白话速览态）
  useEffect(() => {
    const justAppeared = !prevHasChartRef.current && hasChart;
    const labelChanged = hasChart && activeChartLabel && activeChartLabel !== prevChartLabelRef.current;
    if (justAppeared || labelChanged) {
      setChartFreshBadge(true);
    } else if (!hasChart) {
      setChartFreshBadge(false);
    }
    prevHasChartRef.current = hasChart;
    prevChartLabelRef.current = activeChartLabel;
  }, [hasChart, activeChartLabel]);

  useEffect(() => {
    if (stageMode === "chart" && chartHostRef.current) {
      chartHostRef.current.scrollTop = 0;
    }
  }, [stageMode, activeChartLabel]);

  useEffect(() => {
    if (!stageModeRequest || lastStageModeTokenRef.current === stageModeRequest.token) return;
    lastStageModeTokenRef.current = stageModeRequest.token;
    setLastOpenStageMode(stageModeRequest.mode);
    setStageMode(stageModeRequest.mode);
    if (stageModeRequest.mode === "chart") setChartFreshBadge(false);
    setFocusMode((curr) => (curr === "oracle" ? "split" : curr));
  }, [stageModeRequest]);

  useObservatoryStageFocusSync(
    stageMode === "overview" || stageMode === "plain" ? "chart" : stageMode,
    hasChart,
    activeChartLabel,
  );

  const handleSelectStageMode = useCallback((mode: ObservatoryStageMode) => {
    haptic("selection");
    setLastOpenStageMode(mode);
    setStageMode(mode);
    if (mode === "chart") setChartFreshBadge(false);
  }, []);

  const collapseStagePanel = useCallback(() => {
    haptic("selection");
    setLastOpenStageMode(stageMode);
    setFocusMode("oracle");
    setMobileHomePane("oracle");
    closeMobileArtifactSheet();
  }, [stageMode]);

  const expandStagePanel = useCallback(() => {
    haptic("selection");
    const nextStage: ObservatoryStageMode = lastOpenStageMode ?? (hasChart ? "chart" : "plain");
    setLastOpenStageMode(nextStage);
    setStageMode(nextStage);
    if (nextStage === "chart") setChartFreshBadge(false);
    setFocusMode("split");
  }, [hasChart, lastOpenStageMode]);

  useOracleAskListener(
    useCallback(() => {
      setFocusMode("split");
      setMobileHomePane("oracle");
      closeMobileArtifactSheet();
    }, []),
  );

  useOracleProjectListener(
    useCallback((rawPayload: OracleProjectPayload) => {
      const payload = rawPayload as OracleProjectPayload & {
        subjectSnapshot?: NonNullable<TurnProvenanceRecord["chartPremise"]>;
      };
      haptic("light");
      setLastOpenStageMode("chart");
      setStageMode("chart");
      setChartFreshBadge(false);
      setFocusMode("split");
      setProjectedSubject(payload.subjectSnapshot ?? null);
      if (!isDesktop) {
        openMobileArtifactSheet({ mode: "chart", snap: "half" });
      }
    }, [isDesktop]),
  );

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0) setSplitPct(clampSplit(((clientX - rect.left) / rect.width) * 100));
  }, [setSplitPct]);

  const handleDividerPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
    updateSplitFromClientX(event.clientX);
  }, [updateSplitFromClientX]);

  const handleDividerPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (isDragging) updateSplitFromClientX(event.clientX);
  }, [isDragging, updateSplitFromClientX]);

  const handleDividerPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setIsDragging(false);
  }, [isDragging]);

  const handleDividerKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 5 : 2;
    if (event.key === "ArrowLeft") { event.preventDefault(); setSplitPct((p) => clampSplit(p - step)); }
    else if (event.key === "ArrowRight") { event.preventDefault(); setSplitPct((p) => clampSplit(p + step)); }
    else if (event.key === "Home") { event.preventDefault(); setSplitPct(MIN_SPLIT); }
    else if (event.key === "End") { event.preventDefault(); setSplitPct(MAX_SPLIT); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSplitPct(DEFAULT_SPLIT); }
  }, [setSplitPct]);

  const projectedLabelSuffix =
    projectedSubject?.subjectName && projectedSubject.subjectName !== activeProfile.name
      ? `（${projectedSubject.subjectName}）`
      : "";
  const stageLabelForChart = activeChartLabel
    ? `实时盘面 · ${activeChartLabel}${projectedLabelSuffix}`
    : "实时盘面";
  const restorePanelLabel =
    lastOpenStageMode === "plain"
      ? "展开 · 速览"
      : lastOpenStageMode === "overview"
        ? "展开 · 概览"
        : lastOpenStageMode === "dial"
          ? "展开 · 观象"
          : lastOpenStageMode === "dome"
            ? "展开 · 穹顶"
            : lastOpenStageMode === "chart"
              ? activeChartLabel
                ? `展开 · ${activeChartLabel}`
                : "展开 · 盘面"
              : hasChart && activeChartLabel
                ? `展开 · ${activeChartLabel}`
                : "展开技法";

  const stageCanvasContent = (
    <div className="xy-obs-stage-canvas">
      <MotionContentSwap contentKey={stageMode} offsetY={4} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {stageMode === "plain" ? (
          <PlainOverviewDrawer
            profile={activeProfile}
            activeChartLabel={activeChartLabel}
            onClose={collapseStagePanel}
            onExpandProChart={() => {
              const next = hasChart ? "chart" : "overview";
              setLastOpenStageMode(next);
              setStageMode(next);
              setChartFreshBadge(false);
              if (!isDesktop) setMobileArtifactSnap("full");
            }}
            onEditProfile={onOpenProfile}
          />
        ) : null}

        {stageMode === "dial" ? (
          <div className="xy-obs-dial-scroll">
            <Suspense fallback={<div className="xy-obs-empty-state" role="status">正在加载浑天观象仪…</div>}>
              <LiveArmillaryDial
                activeProfile={activeProfile} theme={theme} recent={recent}
                onContinueRecent={() => { setProjectedSubject(null); closeMobileArtifactSheet(); onContinueRecent?.(); }}
                onOpenCommandPalette={onOpenCommandPalette}
                onSelectTechnique={(nextKind, nextMenu, nextSubtab) => { setProjectedSubject(null); closeMobileArtifactSheet(); onSelectTechnique(nextKind, nextMenu, nextSubtab); }}
                onOpenProfile={onOpenProfile} onNavigatePage={(p) => { closeMobileArtifactSheet(); onNavigatePage(p); }}
              />
            </Suspense>
          </div>
        ) : null}

        {stageMode === "overview" ? (
          <div className="xy-obs-overview-host">{overviewSlot}</div>
        ) : null}

        {stageMode === "dome" ? (
          <div className="xy-obs-dome-host">
            {planetariumSlot ?? <ObservatoryDomeEmptyState onOpenPlanetarium={() => { closeMobileArtifactSheet(); onNavigatePage("planetarium"); }} />}
          </div>
        ) : null}

        {stageMode === "chart" ? (
          <div ref={chartHostRef} className="xy-obs-chart-host">
            {activeChartSlot ? (
              <div className="xy-obs-chart-frame">
                <TechniqueVisibility.Provider value={dualPaneCapable || artifactSheetOpen}>
                  {activeChartSlot}
                </TechniqueVisibility.Provider>
              </div>
            ) : (
              <ObservatoryChartEmptyState onSelectTechnique={(k, m, s) => { closeMobileArtifactSheet(); onSelectTechnique(k, m, s); }} />
            )}
          </div>
        ) : null}
      </MotionContentSwap>
    </div>
  );

  return (
    <div
      ref={containerRef}
      className={`xy-obs-shell${stageExpanded ? " is-stage-expanded" : ""}${oracleFocused ? " is-oracle-focused" : ""}${dualPaneCapable ? " is-dual-pane-capable" : ""}${isDragging ? " is-resizing" : ""}`}
      data-mobile-pane={mobilePane}
      data-stage-mode={stageMode}
      style={
        {
          "--xy-obs-split": `${splitPct}%`,
        } as CSSProperties
      }
    >
      <div className="xy-obs-mobile-track">
        {/* 左核：灵枢智能体中枢 */}
        <section className="xy-obs-pane xy-obs-oracle-pane" data-ai-chat-surface="1" aria-label="灵枢智能体工作舱" aria-hidden={stageExpanded ? true : undefined} inert={stageExpanded ? true : undefined}>
          <div className="xy-obs-oracle-edge" aria-hidden="true" />
          <AnimatePresence>
            {dualPaneCapable && oracleFocused ? (
              <m.div key="stage-restore" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} transition={RESTORE_TRANSITION}>
                <Button type="button" variant="ghost" size="xs" motionPreset="none"
                  className="xy-obs-oracle-restore absolute top-2.5 right-4 z-20 h-8 max-w-[144px] gap-1.5 rounded-[9px] border-xy-hairline px-2.5 text-[13px] font-medium"
                  aria-label="展开右侧技法面板" title="展开右侧技法面板"
                  onClick={expandStagePanel}>
                  <PanelRightOpen className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{restorePanelLabel}</span>
                </Button>
              </m.div>
            ) : null}
          </AnimatePresence>
          {dualPaneCapable && !oracleFocused && stageMode !== "plain" ? <ObservatoryFocusSyncPill /> : null}
          <div className="xy-obs-oracle-body">{oracleSlot}</div>
        </section>

        {/* 桌面 1px 可拖拽游标分割线 */}
        {dualPaneCapable && focusMode === "split" ? (
          <div
            className="xy-obs-divider" role="separator" tabIndex={0}
            aria-orientation="vertical" aria-label="拖拽调整对话与实盘分屏比例，Enter 复位" aria-valuemin={MIN_SPLIT} aria-valuemax={MAX_SPLIT} aria-valuenow={Math.round(splitPct)}
            onPointerDown={handleDividerPointerDown} onPointerMove={handleDividerPointerMove} onPointerUp={handleDividerPointerUp} onPointerCancel={handleDividerPointerUp}
            onDoubleClick={() => setSplitPct(DEFAULT_SPLIT)} onKeyDown={handleDividerKeyDown}
          >
            <span className="xy-obs-divider-line" aria-hidden="true" />
            <span className="xy-obs-divider-pill" aria-hidden="true" />
          </div>
        ) : null}

        {/* 桌面/折叠屏双核：联动实盘舞台 */}
        {dualPaneCapable ? (
          <section
            className="xy-obs-pane xy-obs-stage-pane"
            data-home-stage-root="1"
            aria-label="实时盘面与观象舞台"
            aria-hidden={oracleFocused ? true : undefined}
            inert={oracleFocused ? true : undefined}
          >
            {stageMode !== "plain" ? (
              <ObservatoryStageHeader
                stageMode={stageMode}
                focusMode={focusMode}
                stageExpanded={stageExpanded}
                hasChart={hasChart}
                chartFreshBadge={chartFreshBadge}
                stageLabelForChart={stageLabelForChart}
                onSelectStageMode={handleSelectStageMode}
                onSelectFocusMode={setFocusMode}
                onCollapsePanel={collapseStagePanel}
                onOpenFullStudio={onOpenFullStudio}
              />
            ) : null}

            {stageCanvasContent}
          </section>
        ) : (
          <MobileArtifactSheet
            open={artifactSheetOpen}
            snap={artifactSnap}
            stageMode={stageMode}
            hasChart={hasChart}
            activeChartLabel={activeChartLabel}
            onSnapChange={setMobileArtifactSnap}
            onSelectStageMode={handleSelectStageMode}
            onOpenFullStudio={onOpenFullStudio}
            onClose={closeMobileArtifactSheet}
          >
            {artifactSheetOpen ? <div data-home-stage-root="1">{stageCanvasContent}</div> : null}
          </MobileArtifactSheet>
        )}
      </div>
      {onboardingMounted ? (
        <Suspense fallback={null}>
          <OnboardingWelcomeFlow
            onSelectTechnique={(nextKind, nextMenu, nextSubtab) => { setProjectedSubject(null); onSelectTechnique(nextKind, nextMenu, nextSubtab); }}
            onSwitchToOracle={() => { setFocusMode("split"); setMobileHomePane("oracle"); }}
            onFocusDial={() => { handleSelectStageMode("dial"); setMobileHomePane("stage"); }}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
