import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import "../styles/serifFont";
import "./dianji-workspace.css";
import "./dianji-ios27-adaptive.css";
import "./dianji-ios27-studio.css";
import "./dianji-ios27-subviews.css";
import { MobileStackDrillDown } from "../components/motion/MobileStackDrillDown";
import { MotionDirectionalSwap } from "../components/motion/MotionPrimitives";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { armSharedMorphOrigin } from "../design/sharedElementMorph";
import { runViewTransition } from "../design/viewTransition";
import { useCompactViewport } from "../hooks/useCompactViewport";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { matchesUserQuery } from "../locale/scriptMode.js";
import type { Session } from "../types";
import { consumePendingDianjiJump, NAV_OPEN_DIANJI_EVENT, type DianjiJumpPayload } from "../verify/verifyNav";
import { dianjiErrorText, fetchDianjiAbout, fetchDianjiCatalog } from "./dianjiClient";
import { subscribeDianjiOffline } from "./dianjiOffline";
import {
  getDianjiOfflineManagerSnapshot,
  refreshDianjiOfflineSnapshot,
  scheduleDianjiBackgroundSync,
  subscribeDianjiOfflineManager,
} from "./dianjiOfflineManager";
import {
  getCloudDianjiOfflineSnapshot,
  scheduleCloudDianjiBackgroundSync,
  subscribeCloudDianjiOffline,
} from "./cloudDianjiOfflineManager";
import { DianJiCloudLibrary } from "./DianJiCloudLibrary";
import { DianjiFigures } from "./DianjiFigures";
import { DianJiNotebook } from "./DianJiNotebook";
import { DianJiReader } from "./DianJiReader";
import { DianJiSearch } from "./DianJiSearch";
import { DianJiShelf } from "./DianJiShelf";
import { DianJiWorkspaceDialogs } from "./DianJiWorkspaceDialogs";
import { DianJiWorkspaceHeader } from "./DianJiWorkspaceHeader";
import { listDianjiMarks, listDianjiNotes, listDianjiRecent, loadDianjiState, pushDianjiSearchHistory, saveDianjiState, subscribeDianjiNotes, type DianjiRecentEntry, type DianjiUiState, type DianjiViewMode } from "./dianjiState";
import { buildDianjiCompanionRequest, StudyCompanionHost, useStudyCompanion } from "../dianshi/companion/useWorkspaceCompanion";
import { DIANJI_STATE_CHANGED_EVENT } from "../settings/settingsEvents";
import type { DianjiAboutResponse, DianjiBookSummary, DianjiCatalogResponse } from "./dianjiTypes";
import { useDianjiScriptDisplay } from "./reader/useDianjiScriptDisplay";

export interface DianjiAskAiPayload {
  bookId?: string;
  bookTitle: string;
  chapter?: number;
  chapterTitle?: string;
  quote: string;
  paraNo: number;
}

export interface DianJiWorkspaceProps {
  session?: Session | null;
  onReaderActiveChange?: (active: boolean) => void;
  onBackToLidian?: () => void;
  onLogin?: () => void;
  onOpenMemberPage?: () => void;
  onOpenVerifyPage?: () => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
  onAskAiTopic?: (label: string, prompt: string) => void;
  notice?: (message: string) => void;
}

const DIANJI_BROWSE_ORDER = ["shelf", "cloud", "search", "notebook"] as const;
type DianjiBrowseView = (typeof DIANJI_BROWSE_ORDER)[number];

function matchCatalogText(hay: string, query: string): boolean {
  try {
    return matchesUserQuery(hay, query, { ci: true, anyScript: true });
  } catch {
    return hay.toLowerCase().includes(query.toLowerCase());
  }
}

export function DianJiWorkspace(props: DianJiWorkspaceProps) {
  return <DianjiFigures><DianJiWorkspaceBody {...props} /></DianjiFigures>;
}

function DianJiWorkspaceBody({
  session,
  onReaderActiveChange,
  onBackToLidian,
  onLogin,
  onOpenMemberPage,
  onOpenVerifyPage,
  onAskAiQuote,
  onAskAiTopic,
  notice,
}: DianJiWorkspaceProps) {
  const compactOmnibar = useCompactViewport("(width <= 480px)");
  const isPhone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const companion = useStudyCompanion();
  const [state, setState] = useState<DianjiUiState>(() => loadDianjiState());
  const [browseNav, setBrowseNav] = useState<{ view: DianjiBrowseView; dir: -1 | 0 | 1 }>(() => ({
    view: state.view === "reader" ? "shelf" : state.view,
    dir: 0,
  }));
  const commitBrowseView = useCallback((next: DianjiBrowseView) => {
    setBrowseNav((prev) => {
      if (prev.view === next) return prev;
      const p = DIANJI_BROWSE_ORDER.indexOf(prev.view);
      const n = DIANJI_BROWSE_ORDER.indexOf(next);
      return { view: next, dir: n > p ? 1 : -1 };
    });
  }, []);
  useEffect(() => {
    onReaderActiveChange?.(state.view === "reader");
    return () => onReaderActiveChange?.(false);
  }, [state.view, onReaderActiveChange]);
  useEffect(() => {
    const syncDianjiState = () => setState(loadDianjiState());
    window.addEventListener(DIANJI_STATE_CHANGED_EVENT, syncDianjiState);
    return () => window.removeEventListener(DIANJI_STATE_CHANGED_EVENT, syncDianjiState);
  }, []);
  const displayText = useDianjiScriptDisplay(state.scriptDisplay);
  const [catalog, setCatalog] = useState<DianjiCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<DianjiRecentEntry[]>(() => listDianjiRecent());
  const [noteCount, setNoteCount] = useState(() => listDianjiNotes().length + listDianjiMarks().length);
  const [quickQuery, setQuickQuery] = useState("");
  const deferredQuickQuery = useDeferredValue(quickQuery);
  const [omnibarOpen, setOmnibarOpen] = useState(false);
  const [targetParagraph, setTargetParagraph] = useState<number | null>(null);
  const [highlightQueries, setHighlightQueries] = useState<string[]>([]);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutData, setAboutData] = useState<DianjiAboutResponse | null>(null);
  const [offlineOpen, setOfflineOpen] = useState(false);
  const offlineMgr = useSyncExternalStore(
    subscribeDianjiOfflineManager,
    getDianjiOfflineManagerSnapshot,
    getDianjiOfflineManagerSnapshot,
  );
  const cloudOffline = useSyncExternalStore(
    subscribeCloudDianjiOffline,
    getCloudDianjiOfflineSnapshot,
    getCloudDianjiOfflineSnapshot,
  );
  const offlineStatus = offlineMgr.status;
  const offlineBusy = offlineMgr.jobState === "downloading" || offlineMgr.jobState === "verifying";
  const offlineProgress = offlineMgr.progress;
  const omnibarRef = useRef<HTMLFormElement | null>(null);

  const patchState = useCallback((patch: Partial<DianjiUiState>) => {
    setState((prev) => saveDianjiState({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchDianjiCatalog()
      .then((res) => {
        if (!alive) return;
        setCatalog(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        setError(dianjiErrorText(err));
        setLoading(false);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    return subscribeDianjiNotes(() => {
      setNoteCount(listDianjiNotes().length + listDianjiMarks().length);
    });
  }, []);

  useEffect(() => {
    void refreshDianjiOfflineSnapshot();
    // 进入典籍馆立即将后台队列提权，并在切页离开时继续后台运行不中断。
    scheduleDianjiBackgroundSync({ priority: "foreground" });
    if (session?.user.id) {
      scheduleCloudDianjiBackgroundSync({ userId: session.user.id, priority: "foreground" });
    }
    return subscribeDianjiOffline(() => {
      void refreshDianjiOfflineSnapshot();
    });
  }, [session?.user.id]);

  useEffect(() => {
    if (!omnibarOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (omnibarRef.current && !omnibarRef.current.contains(ev.target as Node)) {
        setOmnibarOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [omnibarOpen]);

  useEffect(() => {
    const applyJump = (jump: DianjiJumpPayload | null) => {
      if (!jump || !jump.bookId) return;
      setTargetParagraph(typeof jump.paragraph === "number" ? jump.paragraph : null);
      setHighlightQueries(jump.highlight ? [jump.highlight] : []);
      patchState({ view: "reader", bookId: jump.bookId, chapter: jump.chapter || 0 });
    };
    applyJump(consumePendingDianjiJump());
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<DianjiJumpPayload>).detail;
      applyJump(detail || consumePendingDianjiJump());
    };
    window.addEventListener(NAV_OPEN_DIANJI_EVENT, handler);
    return () => window.removeEventListener(NAV_OPEN_DIANJI_EVENT, handler);
  }, [patchState]);

  const openBook = (bookId: string, chapter = 0, paragraph?: number, queries?: string[]) => {
    const commit = () => {
      setOmnibarOpen(false);
      setTargetParagraph(typeof paragraph === "number" ? paragraph : null);
      setHighlightQueries(queries ?? []);
      patchState({ view: "reader", bookId, chapter });
      setRecent(listDianjiRecent());
    };
    if (isPhone) {
      commit();
      return;
    }
    const active = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    armSharedMorphOrigin(active?.closest<HTMLElement>(".xy-dianji-book-card, .xy-dianji-curated-card, .xy-dianji-continue-card, tr") ?? null, ".xy-dianji-reader-stage");
    runViewTransition(commit, { type: "push", sync: true });
  };

  const launchFullSearch = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;
    setOmnibarOpen(false);
    pushDianjiSearchHistory(trimmed);
    commitBrowseView("search");
    patchState({ view: "search", query: trimmed });
  };

  const omnibarMatches = useMemo<DianjiBookSummary[]>(() => {
    const q = deferredQuickQuery.trim();
    if (!q || !catalog?.books?.length) return [];
    const hits: DianjiBookSummary[] = [];
    for (const b of catalog.books) {
      const hay = `${b.title} ${b.author || ""} ${b.dynasty || ""} ${b.category}`;
      if (matchCatalogText(hay, q)) {
        hits.push(b);
        if (hits.length >= 6) break;
      }
    }
    return hits;
  }, [catalog, deferredQuickQuery]);

  const openAboutDialog = async () => {
    setAboutOpen(true);
    if (!aboutData) {
      try {
        setAboutData(await fetchDianjiAbout());
      } catch {
        // Fallback summary still displays cleanly.
      }
    }
  };

  const handleSelectView = (view: DianjiViewMode) => {
    if (view === "reader" && !state.bookId && recent[0]) {
      patchState({ view: "reader", bookId: recent[0].book, chapter: recent[0].chapter });
      return;
    }
    if (view !== "reader") commitBrowseView(view);
    patchState({ view });
    if (view === "shelf") setRecent(listDianjiRecent());
  };

  const handleCloseReader = useCallback(() => {
    const fallbackView: DianjiBrowseView = state.bookId.startsWith("cloud:") ? "cloud" : browseNav.view;
    const commit = () => {
      setRecent(listDianjiRecent());
      commitBrowseView(fallbackView);
      patchState({ view: fallbackView });
    };
    if (isPhone) commit();
    else runViewTransition(commit, { type: "pop", sync: true });
  }, [browseNav.view, commitBrowseView, isPhone, patchState, state.bookId]);

  const isReaderView = state.view === "reader";
  const activeBrowseView: DianjiBrowseView = state.view === "reader" ? browseNav.view : state.view;
  const showOmnibarDrop = omnibarOpen && quickQuery.trim().length > 0;
  const offlineReady = Boolean(offlineStatus?.fullLibraryReady);
  const currentBookTitle = useMemo(() => catalog?.books.find((b) => b.id === state.bookId)?.title, [catalog, state.bookId]);
  const openDianjiCompanion = useCallback(() => {
    companion.openCompanion(buildDianjiCompanionRequest({
      bookId: isReaderView ? state.bookId || undefined : undefined,
      bookTitle: isReaderView ? currentBookTitle : undefined,
      chapter: isReaderView ? state.chapter : undefined,
    }));
  }, [companion, isReaderView, state.bookId, state.chapter, currentBookTitle]);
  const handleAskQuoteCompanion = useCallback((payload: DianjiAskAiPayload) => {
    if (onAskAiTopic) companion.openCompanion(buildDianjiCompanionRequest(payload));
    else onAskAiQuote?.(payload);
  }, [companion, onAskAiQuote, onAskAiTopic]);

  const browseViewNode = (
    <>
      <DianJiWorkspaceHeader
        catalog={catalog} state={state} noteCount={noteCount} compactOmnibar={compactOmnibar}
        offlineStatus={offlineStatus} offlineReady={offlineReady} offlineBusy={offlineBusy}
        offlineProgress={offlineProgress} cloudSyncing={cloudOffline.syncing}
        quickQuery={quickQuery} showOmnibarDrop={showOmnibarDrop}
        omnibarMatches={omnibarMatches} omnibarRef={omnibarRef} displayText={displayText}
        onBackToLidian={onBackToLidian} onChangeScriptDisplay={(scriptDisplay) => patchState({ scriptDisplay })}
        onOpenOffline={() => setOfflineOpen(true)} onOpenAbout={() => void openAboutDialog()}
        onOpenCompanion={openDianjiCompanion} onSelectView={handleSelectView}
        onChangeQuickQuery={setQuickQuery} onSetOmnibarOpen={setOmnibarOpen}
        onClearOmnibar={() => setOmnibarOpen(false)} onLaunchFullSearch={launchFullSearch}
        onSelectOmnibarBook={(bookId) => { setQuickQuery(""); openBook(bookId, 0); }}
      />
      <div className="xy-dianji-body">
        <MotionDirectionalSwap contentKey={activeBrowseView} direction={browseNav.dir} distance={20} feel="smooth" singleLayer>
          {error && activeBrowseView === "shelf" && (
            <div className="rounded-lg border border-xy-danger bg-xy-surface p-6 text-center text-sm text-xy-danger">{error}</div>
          )}
          {loading && !catalog && activeBrowseView === "shelf" && (
            <div className="rounded-lg border border-xy-border bg-xy-surface p-6" role="status" aria-live="polite">
              <div className="mb-4 text-xs text-xy-text-muted">正在载入 186 种古典术数典籍书目…</div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
                {[0, 1, 2].map((i) => <div key={i} data-solid-glass="skeleton" className="h-24 animate-pulse rounded-lg bg-xy-surface-sunken" />)}
              </div>
            </div>
          )}
          {activeBrowseView === "shelf" && catalog && (
            <DianJiShelf
              catalog={catalog} state={state} recent={recent} offlineStatus={offlineStatus}
              shelfQuery={deferredQuickQuery} displayText={displayText}
              onClearShelfQuery={() => { setQuickQuery(""); setOmnibarOpen(false); }}
              onTriggerFullSearch={launchFullSearch} onPatchState={patchState}
              onOpenBook={(bid, ch, para) => openBook(bid, ch ?? 0, para)}
            />
          )}
          {activeBrowseView === "cloud" && (
            <DianJiCloudLibrary session={session} onLogin={onLogin} onOpenMemberPage={onOpenMemberPage} onOpenCloudBook={(bid, ch) => openBook(bid, ch ?? 0)} />
          )}
          {activeBrowseView === "search" && (
            <DianJiSearch
              initialQuery={state.query} catalog={catalog} citeFormat={state.citeFormat} displayText={displayText}
              onQueryChange={(q) => patchState({ query: q })}
              onOpenHit={(bid, ch, para, qs) => openBook(bid, ch, para, qs)} onAskAiQuote={handleAskQuoteCompanion}
            />
          )}
          {activeBrowseView === "notebook" && (
            <DianJiNotebook citeFormat={state.citeFormat} displayText={displayText} onJumpToLocation={(bid, ch, para) => openBook(bid, ch, para)} onAskAiQuote={handleAskQuoteCompanion} />
          )}
        </MotionDirectionalSwap>
      </div>
    </>
  );

  const readerViewNode = isReaderView ? (
    <DianJiReader
      bookId={state.bookId} chapter={state.chapter} targetParagraph={targetParagraph}
      highlightQueries={highlightQueries} noteCount={noteCount} offlineStatus={offlineStatus}
      state={state} onPatchState={patchState} onOpenOfflineManager={() => setOfflineOpen(true)}
      onBackToShelf={handleCloseReader}
      onSwitchView={(view) => {
        if (view === "shelf") setRecent(listDianjiRecent());
        if (view !== "reader") commitBrowseView(view);
        patchState({ view });
      }}
      onNavigateChapter={(ch, para) => { setTargetParagraph(typeof para === "number" ? para : null); patchState({ chapter: ch }); }}
      onOpenExternalHit={(bid, ch, para, q) => openBook(bid, ch, para, q ? [q] : undefined)}
      onJumpToVerify={onOpenVerifyPage} onAskAiQuote={handleAskQuoteCompanion}
    />
  ) : null;

  return (
    <div
      className={`xy-dianji-root xy-dianji-workspace${isReaderView && !isPhone ? " xy-dianji-root--reader" : ""}`}
      data-testid="dianji-workspace"
    >
      {isPhone ? (
        <MobileStackDrillDown
          open={isReaderView}
          detailKey={`${state.bookId}:${state.chapter}`}
          detailLabel="典籍阅读器"
          onClose={handleCloseReader}
          detailScopeClassName="xy-dianji-root xy-dianji-workspace xy-dianji-root--reader"
          detailBodyClassName="xy-dianji-body xy-dianji-body--reader"
          flushBody
          master={browseViewNode}
          detail={readerViewNode}
        />
      ) : isReaderView ? (
        <div className="xy-dianji-body xy-dianji-body--reader">{readerViewNode}</div>
      ) : (
        browseViewNode
      )}

      <StudyCompanionHost
        request={companion.request}
        isPhone={isPhone}
        session={session}
        onClose={companion.closeCompanion}
        onLogin={onLogin}
        onNotice={notice}
        onHandoffFullChat={onAskAiTopic}
      />

      <DianJiWorkspaceDialogs
        offlineOpen={offlineOpen}
        onChangeOfflineOpen={setOfflineOpen}
        aboutOpen={aboutOpen}
        onChangeAboutOpen={setAboutOpen}
        aboutData={aboutData}
      />
    </div>
  );
}
