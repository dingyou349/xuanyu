import { Button as ShadcnButton } from "@/components/ui/button";
import { MotionDirectionalSwap, MotionSharedPill } from "@/components/motion/MotionPrimitives";
import React, { useState, useEffect, useCallback, useRef, useTransition } from "react";
import { useXuanyuQueryClient } from "../hooks/useXuanyuQuery";
import type { UserProfile } from "../profile/profileManager";
import type { XuanShiEventsMetaDynasty, XuanxueEventItem } from "./dataService";
import {
  useXuanShiEventsListQuery,
  useXuanShiEventsMetaQuery,
  xuanshiEventDetailQueryOptions,
} from "./xuanshiQueries";
import { scrollAnchorIfClipped, usePaintFirstSchedule, useXuanShiEventsPrefetch } from "./useXuanShiEventsPrefetch";
import { XuanShiEventDetail, type EventDetailRecord } from "./XuanShiEventDetail";
import { XuanShiEventsFilterDeck } from "./XuanShiEventsFilterDeck";
import { XuanShiEventsListSection } from "./XuanShiEventsListSection";
import { XuanShiMasterDetailSplit } from "./XuanShiMasterDetailSplit";
import { useXuanShiMobile, XuanShiActiveFilterStrip, type ActiveFilterTag } from "./XuanShiMobileShell";

export interface XuanShiEventsPersistState {
  tradition?: string;
  dynasty?: string;
  history?: string;
  q?: string;
  page?: number;
}

export interface XuanShiEventsProps {
  openEventId?: string | null;
  onHome?: () => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  onChartLink?: (event: XuanxueEventItem, target: "astrochart" | "guolao" | "planetarium") => void;
  onOpenBook?: (bookId: string) => void;
  onAskAi?: (label: string, prompt: string) => void;
  onPersist?: (key: string, state: XuanShiEventsPersistState) => void;
  uiState?: {
    events?: XuanShiEventsPersistState;
  };
}

const DENSITY_OPTIONS = [
  { key: "compact", label: "密", title: "密:仅标题与朝代" },
  { key: "medium", label: "中", title: "中:含两行白话摘要" },
  { key: "spacious", label: "摘", title: "摘:白话译文完整展开" },
] as const;

type SwapDir = -1 | 0 | 1;

interface QueryFilterState {
  tradition: string;
  dynasty: string;
  history: string;
  q: string;
  page: number;
  direction: SwapDir;
}

interface CommittedEventsView extends QueryFilterState {
  key: string;
}

function resolveOrderedDirection(order: readonly string[], from: string, to: string): SwapDir {
  if (from === to) return 0;
  const fromIdx = order.indexOf(from);
  const toIdx = order.indexOf(to);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return 0;
  return toIdx > fromIdx ? 1 : -1;
}

function readInitialDensity(): "compact" | "medium" | "spacious" {
  try {
    const d = localStorage.getItem("xuanshi:density:events");
    if (d === "compact" || d === "medium" || d === "spacious") return d;
  } catch { /* noop */ }
  return "medium";
}

function buildFilterKey(v: { tradition: string; dynasty: string; history: string; q: string; page: number }): string {
  return `${v.tradition}:${v.dynasty}:${v.history}:${v.q}:${v.page}`;
}

const XuanShiEvents: React.FC<XuanShiEventsProps> = ({
  openEventId, onHome, onImportProfile, onChartLink, onOpenBook, onAskAi, onPersist, uiState,
}) => {
  const f = uiState?.events || {};
  const initFilter: QueryFilterState = {
    tradition: f.tradition || "正史", dynasty: f.dynasty || "", history: f.history || "", q: f.q || "", page: f.page || 1, direction: 0,
  };
  const [tradition, setTradition] = useState<string>(initFilter.tradition);
  const [dynasty, setDynasty] = useState<string>(initFilter.dynasty);
  const [history, setHistory] = useState<string>(initFilter.history);
  const [q, setQ] = useState<string>(initFilter.q);
  const [searchInput, setSearchInput] = useState<string>(initFilter.q);
  const [page, setPage] = useState<number>(initFilter.page);
  const [density, setDensity] = useState<"compact" | "medium" | "spacious">(readInitialDensity);
  const [, startListTransition] = useTransition();
  const listAnchorRef = useRef<HTMLDivElement | null>(null);
  const refetchRef = useRef<() => unknown>(() => undefined);
  const pageStateRef = useRef({ page: initFilter.page, committedPage: initFilter.page });
  const scheduleAfterPaint = usePaintFirstSchedule();

  const [queryFilter, setQueryFilter] = useState<QueryFilterState>(initFilter);
  const queryKey = buildFilterKey(queryFilter);
  const [committed, setCommitted] = useState<CommittedEventsView>(() => ({ key: buildFilterKey(initFilter), ...initFilter }));

  const [selected, setSelected] = useState<EventDetailRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [splitFiltersOpen, setSplitFiltersOpen] = useState<boolean>(false);
  const { phone, compactHeader } = useXuanShiMobile();
  const queryClient = useXuanyuQueryClient();

  const metaQuery = useXuanShiEventsMetaQuery(tradition);
  const eventsQuery = useXuanShiEventsListQuery({
    tradition: queryFilter.tradition, dynasty: queryFilter.dynasty, history: queryFilter.history, q: queryFilter.q, page: queryFilter.page, pageSize: 20,
  });

  const meta = metaQuery.data ?? null;
  if (eventsQuery.data && !eventsQuery.isPlaceholderData && committed.key !== queryKey) {
    setCommitted({ key: queryKey, ...queryFilter });
  }
  const items = eventsQuery.data?.items || [];
  const total = eventsQuery.data?.total || 0;
  const pages = eventsQuery.data?.pages || eventsQuery.data?.total_pages || 0;
  const loading = eventsQuery.isLoading && items.length === 0;
  const err = eventsQuery.error instanceof Error ? eventsQuery.error.message : eventsQuery.error ? String(eventsQuery.error) : "";

  useEffect(() => {
    refetchRef.current = eventsQuery.refetch;
  }, [eventsQuery.refetch]);

  useEffect(() => {
    pageStateRef.current = { page, committedPage: committed.page };
  }, [page, committed.page]);

  useEffect(() => {
    onPersist?.("events", { tradition, dynasty, history, q, page });
  }, [tradition, dynasty, history, q, page, onPersist]);

  const openDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setSelected({ event_id: id });
    try {
      const d = await queryClient.fetchQuery(xuanshiEventDetailQueryOptions(id));
      setSelected(d);
      setDetailLoading(false);
    } catch (e: unknown) {
      setSelected({ event_id: id, _err: e instanceof Error ? e.message : String(e) });
      setDetailLoading(false);
    }
  }, [queryClient]);

  useEffect(() => {
    if (openEventId) void openDetail(openEventId);
  }, [openEventId, openDetail]);

  const tabs: Array<{ key: string; label: string; count?: number }> = meta?.tradition_tabs || [
    { key: "正史", label: "正史玄学" },
    { key: "野载", label: "野载玄学" },
  ];
  const allDyn: XuanShiEventsMetaDynasty[] = meta?.all_dynasties || [];
  const selDynObj = allDyn.find((d) => d.name === dynasty);
  const {
    prefetchTradition,
    prefetchDynasty,
    prefetchHistory,
    prefetchPage,
  } = useXuanShiEventsPrefetch({ tradition, dynasty, history, q, allDyn });

  const scheduleQueryFilter = useCallback((next: React.SetStateAction<QueryFilterState>) => {
    scheduleAfterPaint(() => {
      startListTransition(() => { setQueryFilter(next); });
      scrollAnchorIfClipped(listAnchorRef.current);
    });
  }, [scheduleAfterPaint]);

  const setFilter = useCallback((
    patch: { tradition?: string; dynasty?: string; history?: string; q?: string },
    resetPage = true,
  ) => {
    const nextTrad = "tradition" in patch ? patch.tradition! : tradition;
    const tradChanged = "tradition" in patch && patch.tradition !== tradition;

    let nextDyn = "dynasty" in patch ? patch.dynasty! : dynasty;
    let nextHist = "history" in patch ? patch.history! : history;
    const nextQ = "q" in patch ? patch.q! : q;
    const nextPage = resetPage ? 1 : page;

    if (tradChanged) {
      nextDyn = "";
      nextHist = "";
    }

    const tabOrder = tabs.map((t) => t.key);
    const dynOrder = ["", ...allDyn.map((d) => d.name)];
    const histOrder = ["", ...(selDynObj?.histories ?? []).map((h) => h.name)];

    let nextListDir: SwapDir = 0;
    if (nextTrad !== committed.tradition) {
      nextListDir = resolveOrderedDirection(tabOrder, committed.tradition, nextTrad);
    } else if (nextDyn !== committed.dynasty) {
      nextListDir = resolveOrderedDirection(dynOrder, committed.dynasty, nextDyn);
    } else if (nextHist !== committed.history) {
      nextListDir = resolveOrderedDirection(histOrder, committed.history, nextHist);
    } else if (nextPage !== committed.page) {
      nextListDir = nextPage > committed.page ? 1 : -1;
    }

    setTradition(nextTrad);
    setDynasty(nextDyn);
    setHistory(nextHist);
    setQ(nextQ);
    if ("q" in patch) setSearchInput(nextQ);
    setPage(nextPage);
    scheduleQueryFilter({
      tradition: nextTrad,
      dynasty: nextDyn,
      history: nextHist,
      q: nextQ,
      page: nextPage,
      direction: nextListDir,
    });
  }, [allDyn, committed.dynasty, committed.history, committed.page, committed.tradition, dynasty, history, page, q, scheduleQueryFilter, selDynObj?.histories, tabs, tradition]);

  const handleGoPage = useCallback((nextPage: number) => {
    const { page: curPage, committedPage } = pageStateRef.current;
    if (nextPage === curPage) return;
    const dir: SwapDir = nextPage > committedPage ? 1 : nextPage < committedPage ? -1 : 0;
    setPage(nextPage);
    scheduleQueryFilter((prev) => ({ ...prev, page: nextPage, direction: dir }));
  }, [scheduleQueryFilter]);

  const handleRetry = useCallback(() => {
    void refetchRef.current();
  }, []);

  const handleOpenDetail = useCallback((id: string) => {
    void openDetail(id);
  }, [openDetail]);

  const handleDensityChange = (d: "compact" | "medium" | "spacious") => {
    setDensity(d);
    try { localStorage.setItem("xuanshi:density:events", d); } catch { /* noop */ }
  };

  const backToList = (patch?: { tradition?: string; dynasty?: string; history?: string }) => {
    setSelected(null);
    if (patch) setFilter(patch);
  };

  const detailView = selected ? (
    <XuanShiEventDetail
      detail={selected}
      loading={detailLoading}
      onClose={() => setSelected(null)}
      onBackToList={backToList}
      onOpenDetail={(id) => void openDetail(id)}
      onImportProfile={onImportProfile}
      onChartLink={onChartLink}
      onOpenBook={onOpenBook}
      onAskAi={onAskAi}
    />
  ) : null;

  const isYezai = tradition === "野载";
  const committedIsYezai = committed.tradition === "野载";
  const stats = meta?.stats || { total: 0, translated: 0, dynasties: 0, histories: 0 };
  const activeFilterCount = [dynasty, history].filter(Boolean).length;
  const hasDetail = Boolean(selected);

  const activeFilterTags: ActiveFilterTag[] = [
    ...(dynasty ? [{ key: "dyn", label: `${isYezai ? "语料" : "朝代"}：${dynasty}`, onRemove: () => setFilter({ dynasty: "", history: "" }) }] : []),
    ...(history ? [{ key: "hist", label: `《${history}》`, onRemove: () => setFilter({ history: "" }) }] : []),
    ...(q ? [{ key: "q", label: `搜索：${q}`, onRemove: () => { setSearchInput(""); setFilter({ q: "" }); } }] : []),
  ];

  const masterView = (
    <div>
      {compactHeader ? (
        <div className="xy-xs-m-summary-bar" role="status" data-testid="xuanshi-compact-header">
          {meta ? (
            <span>
              <strong>{(stats.total || total || 0).toLocaleString()}</strong> 条实录 ·{" "}
              <strong>{(stats.translated || 0).toLocaleString()}</strong> 条白话 ·{" "}
              {stats.dynasties || allDyn.length || 0} {isYezai ? "类语料" : "朝代"}
            </span>
          ) : (
            <span>正在统计{tradition}玄学典录…</span>
          )}
        </div>
      ) : (
        <>
          <div className="xuanshi-crumbs">
            {onHome ? (
              <ShadcnButton variant="ghost" size="compact" motionPreset="press" type="button" className="xuanshi-crumb h-auto p-0" onClick={onHome}>首页</ShadcnButton>
            ) : (
              <span>首页</span>
            )}
            <span className="xuanshi-crumb-sep">/</span>
            <span>玄学万象</span>
          </div>

          <h1 className="xuanshi-display is-hero" style={{ fontSize: "clamp(26px, 3.4vw, 38px)" }}>
            玄学万象
          </h1>
          <div className="xuanshi-stat-sub" style={{ marginTop: 8, fontSize: 13 }}>
            正史与野载典籍玄学实录 · <b className="text-xy-text">{(stats.total || total || 0).toLocaleString()}</b> 条事件
            · <b className="text-xy-accent">{(stats.translated || 0).toLocaleString()}</b> 条已译白话
            {isYezai ? (
              <> · 跨 <b>{stats.dynasties || allDyn.length || 0}</b> 类语料 · <b>{stats.histories || 0}</b> 部典籍</>
            ) : (
              <> · 跨 <b>{stats.dynasties || allDyn.length || 0}</b> 朝代 · <b>{stats.histories || 0}</b> 部正史</>
            )}
          </div>
          <div className="xuanshi-section-sub" style={{ margin: "10px 0 18px" }}>
            占卜 · 占梦 · 相术 · 星占 · 道术 · 僧术 · 堪舆 · 六壬 · 遁甲 · 神霄。
            <span className="text-xy-accent">点条目查看详细。</span>
          </div>
        </>
      )}

      <XuanShiEventsFilterDeck
        tradition={tradition}
        isYezai={isYezai}
        tabs={tabs}
        allDyn={allDyn}
        selDynObj={selDynObj}
        dynasty={dynasty}
        history={history}
        searchInput={searchInput}
        statsTotal={stats.total}
        listTotal={total}
        activeFilterCount={activeFilterCount}
        phone={phone}
        hasDetail={hasDetail}
        splitFiltersOpen={splitFiltersOpen}
        onSearchInputChange={setSearchInput}
        onFilter={setFilter}
        onPrefetchTradition={prefetchTradition}
        onPrefetchDynasty={prefetchDynasty}
        onPrefetchHistory={prefetchHistory}
        onToggleSplitFilters={() => setSplitFiltersOpen((v) => !v)}
      />

      {(phone || (hasDetail && !splitFiltersOpen)) && activeFilterTags.length > 0 && (
        <XuanShiActiveFilterStrip
          tags={activeFilterTags}
          onClearAll={() => {
            setSearchInput("");
            setFilter({ dynasty: "", history: "", q: "" });
          }}
        />
      )}

      <div ref={listAnchorRef} className="xuanshi-evbar">
        <MotionDirectionalSwap
          contentKey={`${committed.tradition}:${committed.dynasty}:${committed.history}:${committed.q}:${total}`}
          direction={0}
          distance={0}
          feel="snappy"
          className="xuanshi-evbar-meta"
        >
          <span className="xuanshi-stat-sub" style={{ fontSize: 12.5 }}>
            共 <b style={{ color: "var(--ink)" }}>{(total || 0).toLocaleString()}</b> 条 ·{" "}
            <b style={{ color: "var(--ink)" }}>{committed.tradition}玄学</b>
            {committed.dynasty ? (
              <> · {committedIsYezai ? "语料「" : "朝代「"}<b style={{ color: "var(--ink)" }}>{committed.dynasty}</b>」</>
            ) : null}
            {committed.history ? (
              <> · {committedIsYezai ? "典籍《" : "史书《"}<b style={{ color: "var(--ink)" }}>{committed.history}</b>》</>
            ) : null}
            {committed.q ? <> · 搜索「<b style={{ color: "var(--ink)" }}>{committed.q}</b>」</> : null}
          </span>
        </MotionDirectionalSwap>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {pages > 1 ? (
            <MotionDirectionalSwap
              contentKey={`${committed.page}:${pages}`}
              direction={0}
              distance={0}
              feel="snappy"
              className="xuanshi-evbar-page"
            >
              <span className="xuanshi-stat-sub" style={{ fontSize: 12 }}>
                第 <b style={{ color: "var(--ink)" }}>{committed.page}</b> / {pages} 页
              </span>
            </MotionDirectionalSwap>
          ) : null}
          {!phone && (
            <div className="xuanshi-density" role="group" aria-label="阅读密度">
              {DENSITY_OPTIONS.map((opt) => {
                const active = density === opt.key;
                return (
                  <ShadcnButton
                    key={opt.key}
                    variant="ghost"
                    size="compact"
                    motionPreset="none"
                    type="button"
                    className={`xuanshi-density-btn xuanshi-ios-seg-btn relative isolate h-auto rounded-full border-0 bg-transparent shadow-none aria-pressed:bg-transparent aria-pressed:shadow-none hover:border-transparent ${
                      active
                        ? "is-active font-semibold text-xy-accent hover:bg-transparent hover:text-xy-accent"
                        : "text-xy-text-secondary hover:bg-xy-text/[0.045] hover:text-xy-text"
                    }`}
                    title={opt.title}
                    aria-pressed={active}
                    onClick={() => handleDensityChange(opt.key)}
                  >
                    {active && <MotionSharedPill layoutId="xuanshi-ev-density-pill" layoutDependency={density} className="xuanshi-ios-seg-thumb" />}
                    {opt.label}
                  </ShadcnButton>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <XuanShiEventsListSection
        items={items}
        listKey={committed.key}
        direction={committed.direction}
        isUpdating={eventsQuery.isPlaceholderData}
        selectedEventId={selected?.event_id}
        density={density}
        loading={loading}
        err={err}
        page={page}
        pages={pages}
        onRetry={handleRetry}
        onOpenDetail={handleOpenDetail}
        onGoPage={handleGoPage}
        onPrefetchPage={prefetchPage}
        onImportProfile={onImportProfile}
        onChartLink={onChartLink}
      />
    </div>
  );

  return <XuanShiMasterDetailSplit hasDetail={Boolean(selected)} master={masterView} detail={detailView} detailLabel="事件详情" detailKey={selected?.event_id ?? null} onCloseDetail={() => setSelected(null)} />;
};

export default XuanShiEvents;
