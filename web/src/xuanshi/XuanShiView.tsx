import "@/styles/modules/xuanshi/xuanshi-styles";
import "./xuanshi-ios27-adaptive.css";
import "./xuanshi-ios27-polish.css";
import "./xuanshi-overview-ios27.css";
import "./xuanshi-overview-stage.css";
import "./xuanshi-overview-sections.css";
import "./xuanshi-overview-responsive.css";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import React, { useState, useEffect, useCallback, useRef } from "react";
import type { ThemeId } from "../theme";
import type { Session } from "../types";
import type { UserProfile } from "../profile/profileManager";
import { buildXuanshiCompanionRequest, StudyCompanionHost, useStudyCompanion, useXuanshiJumpBridge } from "../dianshi/companion/useWorkspaceCompanion";
import { useXuanShiAdaptiveSidebar, XuanShiSplitProvider } from "./XuanShiMasterDetailSplit";
import { Button } from "../components/ui/button";
import { withAppBasepath } from "../routes/appRoute";
import { triggerHaptic } from "../platform/tauriBridge";
import {
  FALLBACK_CORE, fetchDaily, fetchEvents, fetchFigures, fetchSummary, getCoreBundle, isXuanshiFallbackActive,
  pushSearchHistory, resetXuanshiFallbackCache,
  type CoreBundle, type DailyPickResponse, type FigureItem, type XuanShiSummary, type XuanxueEventItem,
} from "./dataService";
import { subscribeBookmarks } from "./xuanshiBookmarks";
import type { FacetSelection } from "./XuanShiFacetSearch";
import {
  XuanShiDesktopSideNav, XuanShiMobileNav, XuanShiReadingPill, XuanShiSideReopenBar, XuanShiTopbar,
  useXuanShiReadingChrome,
} from "./XuanShiNavigationChrome";
import { XuanShiSubpageStage } from "./XuanShiSubpageStage";
import {
  SUBPAGES, XUANSHI_STATE_KEY, buildInitialSearchSelection, loadXuanshiBoot, loadXuanshiSideCollapsed,
  saveXuanshiSideCollapsed, type SubpageKey, type XuanShiChartTarget, type XuanShiUiState,
} from "./xuanshiNavConfig";
import "../styles/modules/xuanshi/xuanshi.css";
import "./xuanshi-navigation.css";

export { SUBPAGES };
export type { SubpageKey, XuanShiChartTarget };

export interface XuanShiViewProps {
  theme?: ThemeId;
  /** When hosted in the main shell, navigation and title already exist there. */
  embedded?: boolean;
  session?: Session | null;
  initialSubtab?: SubpageKey;
  onLogin?: () => void;
  onAskAiTopic?: (label: string, prompt: string) => void;
  onNavigateBack?: () => void;
  onProfileImported?: (profile: UserProfile, target?: XuanShiChartTarget) => void;
  notice?: (msg: string) => void;
}

export const XuanShiView: React.FC<XuanShiViewProps> = ({
  theme,
  embedded = false,
  session,
  initialSubtab,
  onLogin,
  onAskAiTopic,
  onNavigateBack,
  onProfileImported,
  notice,
}) => {
  const desktop = useMediaQuery(RESPONSIVE_QUERIES.shellDesktop, false, { widthFallback: true });
  const compactNavigation = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const companion = useStudyCompanion();
  const stageRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLDivElement>(null);
  const [boot] = useState(loadXuanshiBoot);
  const [subpageState, setSubpageInternal] = useState<{ key: SubpageKey; dir: -1 | 0 | 1 }>(() => ({ key: initialSubtab ?? boot.subpage, dir: 0 }));
  const subpage = subpageState.key;
  const setSubpageState = useCallback((next: SubpageKey) => {
    setSubpageInternal((prev) => {
      if (prev.key === next) return prev;
      const p = SUBPAGES.findIndex((s) => s.key === prev.key);
      const n = SUBPAGES.findIndex((s) => s.key === next);
      return { key: next, dir: p >= 0 && n >= 0 ? (n > p ? 1 : -1) : 0 };
    });
  }, []);
  const [coreBundle, setCoreBundle] = useState<CoreBundle>(FALLBACK_CORE);

  const { readingImmersive, showReadingPill, readingPillHidden, readingProgress } = useXuanShiReadingChrome({
    subpage,
    embedded,
    desktop,
    compactNavigation,
    stageRef,
    navListRef,
  });

  const isMountedRef = useRef<boolean>(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  const [summary, setSummary] = useState<XuanShiSummary | null>(FALLBACK_CORE.summary || null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
  const [summaryErr, setSummaryErr] = useState<string>("");
  const [featuredEvents, setFeaturedEvents] = useState<XuanxueEventItem[]>([]);
  const [figuresTop, setFiguresTop] = useState<FigureItem[]>([]);
  const [dailyPick, setDailyPick] = useState<DailyPickResponse | null>(null);
  const [sideCollapsed, setSideCollapsed] = useState<boolean>(loadXuanshiSideCollapsed);
  const adaptiveSide = useXuanShiAdaptiveSidebar(stageRef, compactNavigation, sideCollapsed);
  const toggleSideCollapsed = () => {
    triggerHaptic();
    setSideCollapsed((prev) => { const next = !prev; saveXuanshiSideCollapsed(next); return next; });
  };
  const [openEventId, setOpenEventId] = useState<string | null>(null);
  const [openFigureSlug, setOpenFigureSlug] = useState<string | null>(null);
  const [selectedFigureSlug, setSelectedFigureSlug] = useState<string | undefined>(undefined);
  const [openStorySlug, setOpenStorySlug] = useState<string | null>(null);
  const [openEncEntry, setOpenEncEntry] = useState<{ cat: string; slug: string } | null>(null);
  const [openCelestialEvent, setOpenCelestialEvent] = useState<string | null>(null);
  const [searchSelection, setSearchSelection] = useState<FacetSelection>(() =>
    buildInitialSearchSelection(boot.ui),
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [reloadSeq, setReloadSeq] = useState<number>(0);
  const [encyclopediaTab, setEncyclopediaTab] = useState<"techniques" | "dynasties" | "terms">(() => {
    const saved = boot.ui.encyclopedia?.cat;
    return saved === "dynasties" || saved === "terms" ? saved : "techniques";
  });

  const uiStateRef = useRef<XuanShiUiState>(boot.ui);
  const subpageRef = useRef<SubpageKey>(subpage);
  subpageRef.current = subpage;
  const persistTimerRef = useRef<number | null>(null);
  const flushPersist = useCallback(() => {
    try { if (typeof localStorage !== "undefined") localStorage.setItem(XUANSHI_STATE_KEY, JSON.stringify({ subpage: subpageRef.current, ...uiStateRef.current })); } catch { /* noop */ }
  }, []);
  const schedulePersist = useCallback(() => {
    if (typeof localStorage === "undefined") return;
    if (persistTimerRef.current != null) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => { persistTimerRef.current = null; flushPersist(); }, 320);
  }, [flushPersist]);
  const persistUi = useCallback((key: string, patch: object) => {
    if (!key) return;
    const record = uiStateRef.current as Record<string, Record<string, unknown> | undefined>;
    uiStateRef.current = { ...uiStateRef.current, [key]: { ...(record[key] || {}), ...patch } };
    schedulePersist();
  }, [schedulePersist]);
  useEffect(() => {
    schedulePersist();
    return () => { if (persistTimerRef.current != null) { window.clearTimeout(persistTimerRef.current); persistTimerRef.current = null; flushPersist(); } };
  }, [subpage, schedulePersist, flushPersist]);
  useEffect(() => {
    uiStateRef.current = { ...uiStateRef.current, search: { ...(uiStateRef.current.search || {}), ...searchSelection } };
    schedulePersist();
  }, [searchSelection, schedulePersist]);

  const setSubpage = (key: SubpageKey) => {
    triggerHaptic();
    setSubpageState(key);
    try {
      const nextHref = key === "overview" ? "/xuanshi" : `/xuanshi/${key}`;
      if (typeof history !== "undefined") history.replaceState(history.state, "", withAppBasepath(nextHref));
    } catch { /* noop */ }
    if (key !== "figures") {
      setSelectedFigureSlug(undefined);
      setOpenFigureSlug(null);
    }
    if (key !== "events") setOpenEventId(null);
    if (key !== "stories") setOpenStorySlug(null);
    if (key !== "encyclopedia") setOpenEncEntry(null);
    if (key !== "celestial") setOpenCelestialEvent(null);
  };

  useEffect(() => {
    if (initialSubtab) setSubpageState(initialSubtab);
  }, [initialSubtab]);

  const handleBridgeJump = useCallback((payload: { figureSlug?: string; eventId?: string; encEntry?: { cat: string; slug: string }; celestialEventId?: string }) => {
    if (payload.figureSlug) { setSelectedFigureSlug(payload.figureSlug); setOpenFigureSlug(payload.figureSlug); setSubpageState("figures"); }
    else if (payload.eventId) { setOpenEventId(payload.eventId); setSubpageState("events"); }
    else if (payload.encEntry) { setOpenEncEntry(payload.encEntry); setSubpageState("encyclopedia"); }
    else if (payload.celestialEventId) { setOpenCelestialEvent(payload.celestialEventId); setSubpageState("celestial"); }
  }, []);
  useXuanshiJumpBridge(handleBridgeJump);

  const goEvent = (id: string) => { setOpenEventId(id); setSubpageState("events"); };
  const goFigure = (slug: string) => { setSelectedFigureSlug(slug); setOpenFigureSlug(slug); setSubpageState("figures"); };

  const goBookmark = (kind: string, ref: string | number) => {
    setOpenEventId(null);
    setOpenFigureSlug(null);
    setSelectedFigureSlug(undefined);
    setOpenStorySlug(null);
    setOpenEncEntry(null);
    setOpenCelestialEvent(null);

    if (kind === "event") { goEvent(String(ref)); return; }
    if (kind === "figure") { goFigure(String(ref)); return; }
    if (kind === "story") { setOpenStorySlug(String(ref)); setSubpageState("stories"); return; }
    if (kind === "celestial") { setOpenCelestialEvent(String(ref)); setSubpageState("celestial"); return; }
    if (kind === "technique" || kind === "dynasty" || kind === "dynasty_term" || kind === "celestial_term") {
      const catMap: Record<string, string> = {
        technique: "techniques",
        dynasty: "dynasties",
        dynasty_term: "dynasties",
        celestial_term: "terms",
      };
      setOpenEncEntry({ cat: catMap[kind] || "techniques", slug: String(ref) });
      setSubpageState("encyclopedia");
      return;
    }
    setSubpageState("overview");
  };

  const goFacetSearch = (sel: Partial<FacetSelection>) => {
    const fullSel: FacetSelection = {
      tradition: sel.tradition || "正史",
      q: sel.q || "",
      dynasty: Array.isArray(sel.dynasty) ? sel.dynasty : [],
      technique: Array.isArray(sel.technique) ? sel.technique : [],
      history: Array.isArray(sel.history) ? sel.history : [],
      evidence: sel.evidence || "",
    };
    setSearchSelection(fullSel);
    if (sel.q) pushSearchHistory(sel.q, fullSel);
    setSubpageState("search");
  };

  const goTopbarSearch = (kw: string) => {
    const trimmed = (kw || "").trim();
    if (!trimmed) return;
    const sel: FacetSelection = { tradition: "", q: trimmed, dynasty: [], technique: [], history: [], evidence: "" };
    setSearchSelection(sel);
    pushSearchHistory(trimmed, sel);
    setSubpageState("search");
  };

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryErr("");

    fetchEvents({ page: 1, page_size: 6 })
      .then((r) => {
        if (!isMountedRef.current) return;
        if (r && r.items && r.items.length > 0) setFeaturedEvents(r.items);
      })
      .catch(() => {});

    fetchFigures({ status: "all", limit: 6 })
      .then((r) => {
        if (!isMountedRef.current) return;
        const rows = r?.items || r?.figures;
        if (rows) setFiguresTop(rows);
      })
      .catch(() => {});

    fetchDaily()
      .then((d) => {
        if (isMountedRef.current && d && (d.title || d.blurb || d.celestial || d.figure)) setDailyPick(d);
      })
      .catch(() => {});

    try {
      const sum = await fetchSummary();
      if (!isMountedRef.current) return;
      setSummary(sum);
      setSummaryLoading(false);
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      setSummaryLoading(false);
      setSummaryErr(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    const unsub = subscribeBookmarks(() => {});
    return () => unsub();
  }, []);

  const handleReloadFullData = useCallback(() => {
    resetXuanshiFallbackCache();
    setReloadSeq((n) => n + 1);
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const bundle = await getCoreBundle();
        if (isMounted && bundle) setCoreBundle(bundle);
      } catch (err) {
        console.warn("XuanShi core bundle load error:", err);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [reloadSeq]);

  const handleImportProfile = (prof: UserProfile, label: string, target?: XuanShiChartTarget) => {
    triggerHaptic();
    onProfileImported?.(prof, target);
    notice?.(`正在打开「${label}」`);
  };

  const openXuanshiCompanion = () => {
    const label = SUBPAGES.find((item) => item.key === subpage)?.label ?? "总览";
    companion.openCompanion(buildXuanshiCompanionRequest({ subpageLabel: label }));
  };

  return (
    <div
      className={`xuanshi-root theme-${theme || "ink"}${embedded ? " is-embedded" : ""}`}
      data-theme={theme || "ink"}
      data-testid="xuanshi-workspace"
    >
      {!embedded && (
        <XuanShiTopbar
          onNavigateBack={onNavigateBack}
          onHome={() => setSubpage("overview")}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onSubmitSearch={goTopbarSearch}
          onOpenCompanion={openXuanshiCompanion}
        />
      )}

      {isXuanshiFallbackActive() && (
        <div
          role="status"
          className="xuanshi-fallback-banner flex flex-wrap items-center justify-between gap-2"
        >
          <span>完整史料暂未加载完成，当前仅显示精选条目；联网或点击「重新载入」可查看全部内容。</span>
          <Button type="button" size="xs" variant="outline" onClick={handleReloadFullData}>
            重新载入
          </Button>
        </div>
      )}
      <div className="xuanshi-app" data-theme={theme || "ink"}>
        {compactNavigation ? (
          <XuanShiMobileNav
            subpage={subpage}
            readingImmersive={readingImmersive}
            readingProgress={readingProgress}
            onSelectSubpage={setSubpage}
            onOpenCompanion={openXuanshiCompanion}
          />
        ) : (
          <XuanShiDesktopSideNav
            subpage={subpage}
            embedded={embedded}
            collapsed={adaptiveSide.effectiveSideCollapsed}
            overlayOpen={adaptiveSide.sideOverlayOpen}
            navListRef={navListRef}
            onToggleCollapsed={toggleSideCollapsed}
            onCloseOverlay={adaptiveSide.closeSidebarOverlay}
            onSelectSubpage={setSubpage}
            onOpenCompanion={openXuanshiCompanion}
          />
        )}

        <div
          ref={stageRef}
          className="xuanshi-stage"
          data-subpage={subpage}
          role="region"
          aria-label="玄学史正文"
          tabIndex={desktop ? 0 : undefined}
        >
          <div className="xuanshi-stage-inner">
            {!compactNavigation && adaptiveSide.effectiveSideCollapsed && !adaptiveSide.autoYieldSidebar && (
              <XuanShiSideReopenBar
                subpage={subpage}
                onExpand={toggleSideCollapsed}
                onOpenCompanion={embedded ? openXuanshiCompanion : undefined}
              />
            )}
            <XuanShiSplitProvider
              enabled
              stageWidth={adaptiveSide.stageWidth}
              willAutoYieldSidebar={adaptiveSide.willAutoYieldSidebar}
              sidebarAutoYielded={adaptiveSide.autoYieldSidebar}
              onOpenSidebarOverlay={adaptiveSide.openSidebarOverlay}
              onDetailActiveChange={adaptiveSide.setDetailActive}
            >
            <XuanShiSubpageStage
              subpage={subpage}
              subpageDirection={subpageState.dir}
              uiState={uiStateRef.current}
              summary={summary}
              summaryLoading={summaryLoading}
              summaryErr={summaryErr}
              coreBundle={coreBundle}
              dailyPick={dailyPick}
              featuredEvents={featuredEvents}
              figuresTop={figuresTop}
              searchSelection={searchSelection}
              openEventId={openEventId}
              openFigureSlug={openFigureSlug}
              selectedFigureSlug={selectedFigureSlug}
              openStorySlug={openStorySlug}
              openEncEntry={openEncEntry}
              openCelestialEvent={openCelestialEvent}
              encyclopediaTab={encyclopediaTab}
              onPersistUi={persistUi}
              onSetSubpage={setSubpage}
              onSetSubpageDirect={setSubpageState}
              onClearEventId={() => setOpenEventId(null)}
              onClearFigure={() => {
                setSelectedFigureSlug(undefined);
                setOpenFigureSlug(null);
              }}
              onSelectPersonFigure={setSelectedFigureSlug}
              onSetEncyclopediaTab={setEncyclopediaTab}
              onReloadSummary={() => void loadSummary()}
              onGoEvent={goEvent}
              onGoFigure={goFigure}
              onGoBookmark={goBookmark}
              onGoFacetSearch={goFacetSearch}
              onImportProfile={handleImportProfile}
              onProfileImported={onProfileImported}
              notice={notice}
            />
            </XuanShiSplitProvider>
          </div>
        </div>
      </div>
      {compactNavigation && showReadingPill && (
        <XuanShiReadingPill
          subpage={subpage}
          readingPillHidden={readingPillHidden}
          onSelectSubpage={setSubpage}
        />
      )}
      <StudyCompanionHost
        request={companion.request}
        isPhone={compactNavigation}
        session={session}
        onClose={companion.closeCompanion}
        onLogin={onLogin}
        onNotice={notice}
        onHandoffFullChat={onAskAiTopic}
      />
    </div>
  );
};
