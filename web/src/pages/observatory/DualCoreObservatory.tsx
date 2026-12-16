import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { PanelLeftClose, PanelRightClose } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Icon } from "../../design/icons";
import { useOracleAskListener, useOracleProjectListener, type OracleProjectPayload } from "../../ai/oracleBridge";
import { useObservatoryStageFocusSync } from "../../ai/observatoryBus";
import type { TurnProvenanceRecord } from "../../ai/provenanceContracts";
import { haptic } from "../../mobile/mobileHaptics";
import {
  closeMobileArtifactSheet,
  openMobileArtifactSheet,
  setMobileArtifactChartLabel,
  setMobileArtifactSnap,
  setMobileHomeHasLiveChart,
  setMobileHomePane,
  useMobileHomeState,
} from "../../mobile/mobileHomeBridge";
import { useDesktopLayout } from "../../hooks/useDesktopLayout";
import { useLocalStorageState } from "../../hooks/useLocalStorageState";
import { TechniqueVisibility } from "../technique/TechniqueVisibility";
import type { UserProfile } from "../../profile/profileManager";
import type { ThemeId } from "../../theme";
import { MobileArtifactSheet } from "./MobileArtifactSheet";
import { ObservatoryFocusSyncPill } from "./ObservatoryFocusSyncPill";
import { ObservatoryChartEmptyState, ObservatoryDomeEmptyState } from "./ObservatoryEmptyStates";
import { PlainOverviewDrawer } from "./PlainOverviewDrawer";
import { hasPendingReopenOnboarding, REOPEN_ONBOARDING_EVENT } from "./onboardingSignal";
import "./dual-core-observatory.css";

const LiveArmillaryDial = lazy(() =>
  import("./LiveArmillaryDial").then((m) => ({ default: m.LiveArmillaryDial })),
);
const OnboardingWelcomeFlow = lazy(() =>
  import("./OnboardingWelcomeFlow").then((m) => ({ default: m.OnboardingWelcomeFlow })),
);

export type ObservatoryStageMode = "plain" | "chart" | "overview" | "dial" | "dome";
type FocusLayoutMode = "oracle" | "split" | "stage";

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
  const [splitPct, setSplitPct] = useLocalStorageState<number>(SPLIT_STORAGE_KEY, DEFAULT_SPLIT, SPLIT_STORAGE_OPTIONS);
  const [isDragging, setIsDragging] = useState(false);
  const [focusMode, setFocusMode] = useState<FocusLayoutMode>("oracle");
  const hasChart = Boolean(activeChartSlot);
  const [stageMode, setStageMode] = useState<ObservatoryStageMode>("plain");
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

  const stageExpanded = isDesktop && focusMode === "stage";
  const oracleFocused = isDesktop && focusMode === "oracle";
  const prevHasChartRef = useRef(hasChart);
  const prevChartLabelRef = useRef(activeChartLabel);
  const lastStageModeTokenRef = useRef<number | null>(null);

  useEffect(() => {
    setIsDragging(false);
    if (containerRef.current) {
      containerRef.current.scrollLeft = 0;
    }
  }, [isDesktop]);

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
    setStageMode(mode);
    if (mode === "chart") setChartFreshBadge(false);
  }, []);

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
      setStageMode("chart");
      setChartFreshBadge(false);
      setFocusMode("split");
      setProjectedSubject(payload.subjectSnapshot ?? null);
      if (!isDesktop) {
        openMobileArtifactSheet({ mode: "chart", snap: "full" });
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

  const stageCanvasContent = (
    <div className="xy-obs-stage-canvas">
      {stageMode === "plain" ? (
        <PlainOverviewDrawer
          profile={activeProfile}
          activeChartLabel={activeChartLabel}
          onClose={() => {
            setFocusMode("oracle");
            setMobileHomePane("oracle");
            closeMobileArtifactSheet();
          }}
          onExpandProChart={() => {
            setStageMode(hasChart ? "chart" : "overview");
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
              <TechniqueVisibility.Provider value={isDesktop || artifactSheetOpen}>
                {activeChartSlot}
              </TechniqueVisibility.Provider>
            </div>
          ) : (
            <ObservatoryChartEmptyState onSelectTechnique={(k, m, s) => { closeMobileArtifactSheet(); onSelectTechnique(k, m, s); }} />
          )}
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      ref={containerRef}
      className={`xy-obs-shell${stageExpanded ? " is-stage-expanded" : ""}${oracleFocused ? " is-oracle-focused" : ""}${isDragging ? " is-resizing" : ""}`}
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
        <section className="xy-obs-pane xy-obs-oracle-pane" aria-label="灵枢智能体工作舱" aria-hidden={stageExpanded ? true : undefined} inert={stageExpanded ? true : undefined}>
          <div className="xy-obs-oracle-edge" aria-hidden="true" />
          {isDesktop && oracleFocused ? (
            <Button type="button" variant="outline" size="xs" motionPreset="none" className="xy-obs-oracle-restore absolute top-2.5 right-6 z-20"
              onClick={() => { setStageMode("plain"); setFocusMode("split"); }}>
              <span>查看我的原盘</span><span aria-hidden="true">↗</span>
            </Button>
          ) : null}
          {isDesktop && !oracleFocused && stageMode !== "plain" ? <ObservatoryFocusSyncPill /> : null}
          <div className="xy-obs-oracle-body">{oracleSlot}</div>
        </section>

        {/* 桌面 1px 可拖拽游标分割线 */}
        {isDesktop && focusMode === "split" ? (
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

        {/* 桌面右核：联动实盘舞台 */}
        {isDesktop ? (
          <section
            className="xy-obs-pane xy-obs-stage-pane"
            aria-label="实时盘面与观象舞台"
            aria-hidden={oracleFocused ? true : undefined}
            inert={oracleFocused ? true : undefined}
          >
            {stageMode !== "plain" ? (
              <header className="xy-obs-stage-bar">
                <Tabs value={stageMode} onValueChange={(next) => handleSelectStageMode(next as ObservatoryStageMode)} className="xy-obs-mode-switch-wrap">
                  <TabsList variant="segmented" shape="pill" data-liquid-glass="pill" className="xy-obs-mode-switch" aria-label="实盘舞台视图">
                    {(
                      [
                        { mode: "plain" as const, icon: "sparkle" as const, label: "白话速览", title: "查看普通人白话速览" },
                        { mode: "chart" as const, icon: "technique" as const, label: stageMode === "chart" ? stageLabelForChart : "实时盘面", title: stageLabelForChart },
                        { mode: "overview" as const, icon: "grid" as const, label: "多维概览", title: "并排浏览各术数实算摘要" },
                        { mode: "dial" as const, icon: "solsticeDial" as const, label: "浑天观象", title: "节气星历仪" },
                        { mode: "dome" as const, icon: "planetariumDome" as const, label: "3D 穹顶", title: "3D 天文馆" },
                      ] as const
                    ).map((item) => (
                      <TabsTrigger key={item.mode} value={item.mode} title={item.title}
                        className={`xy-obs-mode-tab${stageMode === item.mode ? " is-active" : ""}${item.mode === "chart" && hasChart ? " has-chart" : ""}`}>
                        <Icon name={item.icon} size={14} />
                        <span className={item.mode === "chart" ? "xy-obs-mode-tab-label" : undefined}>{item.label}</span>
                        {item.mode === "chart" && hasChart ? <span className={`xy-obs-live-dot${chartFreshBadge ? " is-pulsing" : ""}`} aria-label="已有实时盘面" /> : null}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>

                <div className="xy-obs-stage-controls">
                  <div className="xy-obs-focus-group" data-liquid-glass="pill" role="group" aria-label="视口布局模式">
                    {([["oracle", "专注对话"], ["split", "同屏对照"], ["stage", "全屏星台"]] as const).map(([modeKey, label]) => (
                      <Button key={modeKey} type="button" variant="ghost" size="xs" motionPreset="none"
                        className={`xy-obs-focus-btn${focusMode === modeKey ? " is-active" : ""}`}
                        aria-label={label} title={label} aria-pressed={focusMode === modeKey} onClick={() => setFocusMode(modeKey)}>
                        {label}
                      </Button>
                    ))}
                  </div>
                  <div className="xy-obs-focus-compact" data-liquid-glass="pill" role="group" aria-label="视口布局切换">
                    <Button type="button" variant="ghost" size="icon-xs" motionPreset="none" className="xy-obs-focus-icon-btn"
                      aria-label="专注对话" title="专注对话（收起右侧实盘）" aria-pressed={focusMode === "oracle"} onClick={() => setFocusMode("oracle")}>
                      <PanelRightClose className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-xs" motionPreset="none" className="xy-obs-focus-icon-btn"
                      aria-label={stageExpanded ? "同屏对照" : "全屏星台"} title={stageExpanded ? "返回同屏对照" : "展开全屏星台"}
                      aria-pressed={stageExpanded} onClick={() => setFocusMode(stageExpanded ? "split" : "stage")}>
                      <PanelLeftClose className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                  <Button type="button" variant="ghost" size="xs" motionPreset="none" className="xy-obs-studio-link" data-liquid-glass="pill" onClick={onOpenFullStudio}>
                    <span>全屏精研</span><span aria-hidden="true">↗</span>
                  </Button>
                </div>
              </header>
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
            {artifactSheetOpen ? stageCanvasContent : null}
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
