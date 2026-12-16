import "@/styles/modules/xuanshi/xuanshi-styles";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import React, { useState, useEffect, useCallback, useRef } from "react";
import type { ThemeId } from "../theme";
import type { UserProfile } from "../profile/profileManager";
import { Button } from "../components/ui/button";
import { triggerHaptic } from "../platform/tauriBridge";
import {
  getCoreBundle,
  isXuanshiFallbackActive,
  resetXuanshiFallbackCache,
  pushSearchHistory,
  fetchSummary,
  fetchEvents,
  fetchFigures,
  fetchDaily,
  FALLBACK_CORE,
  type CoreBundle,
  type FigureItem,
  type XuanShiSummary,
  type XuanxueEventItem,
} from "./dataService";
import { subscribeBookmarks } from "./xuanshiBookmarks";
import type { FacetSelection } from "./XuanShiFacetSearch";
import {
  XuanShiDesktopSideNav,
  XuanShiMobileNav,
  XuanShiReadingPill,
  XuanShiTopbar,
  useXuanShiReadingChrome,
} from "./XuanShiNavigationChrome";
import { XuanShiSubpageStage } from "./XuanShiSubpageStage";
import {
  SUBPAGES,
  XUANSHI_STATE_KEY,
  buildInitialSearchSelection,
  loadXuanshiBoot,
  type SubpageKey,
  type XuanShiChartTarget,
  type XuanShiUiState,
} from "./xuanshiNavConfig";
import "../styles/modules/xuanshi/xuanshi.css";
import "./xuanshi-navigation.css";

export { SUBPAGES };
export type { SubpageKey, XuanShiChartTarget };

export interface XuanShiViewProps {
  theme?: ThemeId;
  /** When hosted in the main shell, navigation and title already exist there. */
  embedded?: boolean;
  onNavigateBack?: () => void;
  onProfileImported?: (profile: UserProfile, target?: XuanShiChartTarget) => void;
  notice?: (msg: string) => void;
}

export const XuanShiView: React.FC<XuanShiViewProps> = ({
  theme,
  embedded = false,
  onNavigateBack,
  onProfileImported,
  notice,
}) => {
  const desktop = useMediaQuery(RESPONSIVE_QUERIES.shellDesktop, false, { widthFallback: true });
  const compactNavigation = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const stageRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLDivElement>(null);
  const [boot] = useState(loadXuanshiBoot);
  const [subpage, setSubpageState] = useState<SubpageKey>(boot.subpage);
  const [uiState, setUiState] = useState<XuanShiUiState>(boot.ui);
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
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [summary, setSummary] = useState<XuanShiSummary | null>(FALLBACK_CORE.summary || null);
  const [summaryLoading, setSummaryLoading] = useState<boolean>(false);
  const [summaryErr, setSummaryErr] = useState<string>("");
  const [featuredEvents, setFeaturedEvents] = useState<XuanxueEventItem[]>([]);
  const [figuresTop, setFiguresTop] = useState<FigureItem[]>([]);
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

  const persistUi = useCallback((key: string, patch: object) => {
    if (!key) return;
    setUiState((prev) => {
      const record = prev as Record<string, Record<string, unknown> | undefined>;
      return { ...prev, [key]: { ...(record[key] || {}), ...patch } };
    });
  }, []);

  useEffect(() => {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(XUANSHI_STATE_KEY, JSON.stringify({ subpage, ...uiState }));
      }
    } catch {
      /* 存储不可用：保持内存态，不阻断页面 */
    }
  }, [subpage, uiState]);

  useEffect(() => {
    setUiState((prev) => ({ ...prev, search: { ...(prev.search || {}), ...searchSelection } }));
  }, [searchSelection]);

  const setSubpage = (key: SubpageKey) => {
    triggerHaptic();
    setSubpageState(key);
    try {
      if (typeof history !== "undefined") history.replaceState(history.state, "", `#xuanshi/${key}`);
    } catch {
      /* noop */
    }
    if (key !== "figures") {
      setSelectedFigureSlug(undefined);
      setOpenFigureSlug(null);
    }
    if (key !== "events") setOpenEventId(null);
    if (key !== "stories") setOpenStorySlug(null);
    if (key !== "encyclopedia") setOpenEncEntry(null);
    if (key !== "celestial") setOpenCelestialEvent(null);
  };

  const goEvent = (id: string) => {
    setOpenEventId(id);
    setSubpageState("events");
  };

  const goFigure = (slug: string) => {
    setSelectedFigureSlug(slug);
    setOpenFigureSlug(slug);
    setSubpageState("figures");
  };

  const goBookmark = (kind: string, ref: string | number) => {
    setOpenEventId(null);
    setOpenFigureSlug(null);
    setSelectedFigureSlug(undefined);
    setOpenStorySlug(null);
    setOpenEncEntry(null);
    setOpenCelestialEvent(null);

    if (kind === "event") {
      goEvent(String(ref));
      return;
    }
    if (kind === "figure") {
      goFigure(String(ref));
      return;
    }
    if (kind === "story") {
      setOpenStorySlug(String(ref));
      setSubpageState("stories");
      return;
    }
    if (kind === "celestial") {
      setOpenCelestialEvent(String(ref));
      setSubpageState("celestial");
      return;
    }
    if (kind === "technique" || kind === "dynasty" || kind === "celestial_term") {
      const catMap: Record<string, string> = {
        technique: "techniques",
        dynasty: "dynasties",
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

    fetchDaily().catch(() => {});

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

  return (
    <div
      className={`xuanshi-root theme-${theme || "ink"}${embedded ? " is-embedded" : ""}`}
      data-theme={theme || "ink"}
    >
      {!embedded && (
        <XuanShiTopbar
          onNavigateBack={onNavigateBack}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onSubmitSearch={goTopbarSearch}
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
          />
        ) : (
          <XuanShiDesktopSideNav
            subpage={subpage}
            embedded={embedded}
            searchQuery={searchQuery}
            navListRef={navListRef}
            onSearchQueryChange={setSearchQuery}
            onSubmitSearch={goTopbarSearch}
            onSelectSubpage={setSubpage}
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
            <XuanShiSubpageStage
              subpage={subpage}
              uiState={uiState}
              summary={summary}
              summaryLoading={summaryLoading}
              summaryErr={summaryErr}
              coreBundle={coreBundle}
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
    </div>
  );
};
