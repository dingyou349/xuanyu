import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useCompactViewport } from "../hooks/useCompactViewport";
import { matchesUserQuery } from "../locale/scriptMode.js";
import type { Session } from "../types";
import { consumePendingDianjiJump, NAV_OPEN_DIANJI_EVENT, type DianjiJumpPayload } from "../verify/verifyNav";
import {
  dianjiErrorText,
  fetchDianjiAbout,
  fetchDianjiCatalog,
  resetDianjiOfflineWorker,
} from "./dianjiClient";
import {
  clearDianjiOfflineLibrary,
  downloadFullDianjiOfflineLibrary,
  getDianjiOfflineStatus,
  subscribeDianjiOffline,
  type DianjiOfflineProgress,
  type DianjiOfflineStatus,
} from "./dianjiOffline";
import { DianJiCloudLibrary } from "./DianJiCloudLibrary";
import { DianjiFigures } from "./DianjiFigures";
import { DianJiNotebook } from "./DianJiNotebook";
import { DianJiReader } from "./DianJiReader";
import { DianJiSearch } from "./DianJiSearch";
import { DianJiShelf } from "./DianJiShelf";
import { DianJiWorkspaceDialogs } from "./DianJiWorkspaceDialogs";
import { DianJiWorkspaceHeader } from "./DianJiWorkspaceHeader";
import {
  listDianjiMarks,
  listDianjiNotes,
  listDianjiRecent,
  loadDianjiState,
  pushDianjiSearchHistory,
  saveDianjiState,
  subscribeDianjiNotes,
  type DianjiRecentEntry,
  type DianjiUiState,
  type DianjiViewMode,
} from "./dianjiState";
import type { DianjiAboutResponse, DianjiBookSummary, DianjiCatalogResponse } from "./dianjiTypes";
import { useDianjiScriptDisplay } from "./reader/useDianjiScriptDisplay";
import "../styles/serifFont";
import "./dianji-workspace.css";

export interface DianjiAskAiPayload {
  bookTitle: string;
  chapterTitle?: string;
  quote: string;
  paraNo: number;
}

export interface DianJiWorkspaceProps {
  session?: Session | null;
  onBackToLidian?: () => void;
  onLogin?: () => void;
  onOpenMemberPage?: () => void;
  onOpenVerifyPage?: () => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
}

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
  onBackToLidian,
  onLogin,
  onOpenMemberPage,
  onOpenVerifyPage,
  onAskAiQuote,
}: DianJiWorkspaceProps) {
  const compactOmnibar = useCompactViewport("(width <= 480px)");
  const [state, setState] = useState<DianjiUiState>(() => loadDianjiState());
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
  const [offlineStatus, setOfflineStatus] = useState<DianjiOfflineStatus | null>(null);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [offlineProgress, setOfflineProgress] = useState<DianjiOfflineProgress | null>(null);
  const [offlineError, setOfflineError] = useState("");
  const [pendingClearMode, setPendingClearMode] = useState<null | "pack" | "all">(null);
  const offlineAbortRef = useRef<AbortController | null>(null);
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
    let alive = true;
    const refresh = () => {
      void getDianjiOfflineStatus().then((st) => {
        if (alive) setOfflineStatus(st);
      });
    };
    refresh();
    const unsub = subscribeDianjiOffline(refresh);
    return () => {
      alive = false;
      unsub();
      offlineAbortRef.current?.abort();
    };
  }, []);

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
    setOmnibarOpen(false);
    setTargetParagraph(typeof paragraph === "number" ? paragraph : null);
    setHighlightQueries(queries ?? []);
    patchState({ view: "reader", bookId, chapter });
    setRecent(listDianjiRecent());
  };

  const launchFullSearch = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return;
    setOmnibarOpen(false);
    pushDianjiSearchHistory(trimmed);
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

  const handleStartOfflineDownload = async () => {
    if (offlineBusy) return;
    const ctrl = new AbortController();
    offlineAbortRef.current = ctrl;
    setOfflineBusy(true);
    setOfflineError("");
    setOfflineProgress({ stage: "assets", loadedBytes: 0, totalBytes: 21_750_000, percent: 2 });
    try {
      const next = await downloadFullDianjiOfflineLibrary({
        signal: ctrl.signal,
        onProgress: (p) => setOfflineProgress(p),
      });
      resetDianjiOfflineWorker();
      setOfflineStatus(next);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setOfflineError(err instanceof Error ? err.message : "离线缓存未完成，请稍后重试");
      }
    } finally {
      offlineAbortRef.current = null;
      setOfflineBusy(false);
    }
  };

  const handleCancelOfflineDownload = () => {
    offlineAbortRef.current?.abort();
    offlineAbortRef.current = null;
    setOfflineBusy(false);
    setOfflineProgress(null);
  };

  const handleClearOfflineCache = async (includeReadCache = false) => {
    setOfflineError("");
    const next = await clearDianjiOfflineLibrary(includeReadCache);
    resetDianjiOfflineWorker();
    setOfflineStatus(next);
    setOfflineProgress(null);
  };

  const handleSelectView = (view: DianjiViewMode) => {
    if (view === "reader" && !state.bookId && recent[0]) {
      patchState({ view: "reader", bookId: recent[0].book, chapter: recent[0].chapter });
      return;
    }
    patchState({ view });
    if (view === "shelf") setRecent(listDianjiRecent());
  };

  const isReaderView = state.view === "reader";
  const showOmnibarDrop = omnibarOpen && quickQuery.trim().length > 0;
  const offlineReady = Boolean(offlineStatus?.fullLibraryReady);

  return (
    <div
      className={`xy-dianji-root${isReaderView ? " xy-dianji-root--reader" : ""}`}
      data-testid="dianji-workspace"
    >
      {!isReaderView && (
        <DianJiWorkspaceHeader
          catalog={catalog}
          state={state}
          noteCount={noteCount}
          compactOmnibar={compactOmnibar}
          offlineStatus={offlineStatus}
          offlineReady={offlineReady}
          offlineBusy={offlineBusy}
          offlineProgress={offlineProgress}
          quickQuery={quickQuery}
          showOmnibarDrop={showOmnibarDrop}
          omnibarMatches={omnibarMatches}
          omnibarRef={omnibarRef}
          displayText={displayText}
          onBackToLidian={onBackToLidian}
          onChangeScriptDisplay={(scriptDisplay) => patchState({ scriptDisplay })}
          onOpenOffline={() => setOfflineOpen(true)}
          onOpenAbout={() => void openAboutDialog()}
          onSelectView={handleSelectView}
          onChangeQuickQuery={setQuickQuery}
          onSetOmnibarOpen={setOmnibarOpen}
          onClearOmnibar={() => setOmnibarOpen(false)}
          onLaunchFullSearch={launchFullSearch}
          onSelectOmnibarBook={(bookId) => {
            setQuickQuery("");
            openBook(bookId, 0);
          }}
        />
      )}

      <div className={`xy-dianji-body${isReaderView ? " xy-dianji-body--reader" : ""}`}>
        {error && state.view === "shelf" && (
          <div className="rounded-lg border border-xy-danger bg-xy-surface p-6 text-center text-sm text-xy-danger">
            {error}
          </div>
        )}

        {loading && !catalog && state.view === "shelf" && (
          <div className="rounded-lg border border-xy-border bg-xy-surface p-6" role="status" aria-live="polite">
            <div className="mb-4 text-xs text-xy-text-muted">正在载入 186 种古典术数典籍书目…</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} data-solid-glass="skeleton" className="h-24 animate-pulse rounded-lg bg-xy-surface-sunken" />)}
            </div>
          </div>
        )}

        {state.view === "shelf" && catalog && (
          <DianJiShelf
            catalog={catalog}
            state={state}
            recent={recent}
            offlineStatus={offlineStatus}
            shelfQuery={deferredQuickQuery}
            displayText={displayText}
            onClearShelfQuery={() => { setQuickQuery(""); setOmnibarOpen(false); }}
            onTriggerFullSearch={launchFullSearch}
            onPatchState={patchState}
            onOpenBook={(bid, ch, para) => openBook(bid, ch ?? 0, para)}
          />
        )}

        {state.view === "cloud" && (
          <DianJiCloudLibrary
            session={session}
            onLogin={onLogin}
            onOpenMemberPage={onOpenMemberPage}
            onOpenCloudBook={(bid, ch) => openBook(bid, ch ?? 0)}
          />
        )}

        {state.view === "search" && (
          <DianJiSearch
            initialQuery={state.query}
            catalog={catalog}
            citeFormat={state.citeFormat}
            displayText={displayText}
            onQueryChange={(q) => patchState({ query: q })}
            onOpenHit={(bid, ch, para, qs) => openBook(bid, ch, para, qs)}
            onAskAiQuote={onAskAiQuote}
          />
        )}

        {state.view === "reader" && (
          <DianJiReader
            bookId={state.bookId}
            chapter={state.chapter}
            targetParagraph={targetParagraph}
            highlightQueries={highlightQueries}
            noteCount={noteCount}
            offlineStatus={offlineStatus}
            state={state}
            onPatchState={patchState}
            onOpenOfflineManager={() => setOfflineOpen(true)}
            onBackToShelf={() => {
              setRecent(listDianjiRecent());
              patchState({ view: state.bookId.startsWith("cloud:") ? "cloud" : "shelf" });
            }}
            onSwitchView={(view) => {
              if (view === "shelf") setRecent(listDianjiRecent());
              patchState({ view });
            }}
            onNavigateChapter={(ch, para) => {
              setTargetParagraph(typeof para === "number" ? para : null);
              patchState({ chapter: ch });
            }}
            onJumpToVerify={onOpenVerifyPage}
            onAskAiQuote={onAskAiQuote}
          />
        )}

        {state.view === "notebook" && (
          <DianJiNotebook
            citeFormat={state.citeFormat}
            displayText={displayText}
            onJumpToLocation={(bid, ch, para) => openBook(bid, ch, para)}
            onAskAiQuote={onAskAiQuote}
          />
        )}
      </div>

      <DianJiWorkspaceDialogs
        offlineOpen={offlineOpen}
        onChangeOfflineOpen={setOfflineOpen}
        offlineStatus={offlineStatus}
        offlineReady={offlineReady}
        offlineBusy={offlineBusy}
        offlineProgress={offlineProgress}
        offlineError={offlineError}
        onStartOfflineDownload={() => void handleStartOfflineDownload()}
        onCancelOfflineDownload={handleCancelOfflineDownload}
        pendingClearMode={pendingClearMode}
        onChangePendingClearMode={setPendingClearMode}
        onConfirmClearOfflineCache={(includeAuto) => void handleClearOfflineCache(includeAuto)}
        aboutOpen={aboutOpen}
        onChangeAboutOpen={setAboutOpen}
        aboutData={aboutData}
      />
    </div>
  );
}
