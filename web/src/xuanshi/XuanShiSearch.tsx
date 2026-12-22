import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { MotionCollapse } from "@/components/motion/MotionPrimitives";
import { Search, SlidersHorizontal, X } from "lucide-react";
import React, { useState, useEffect, useCallback, useRef } from "react";
import XuanShiFacetSearch, { type FacetSelection } from "./XuanShiFacetSearch";
import { XuanShiListSkeleton } from "./XuanShiSkeleton";
import {
  fetchEvents,
  fetchCelestial,
  fetchFigures,
  fetchStories,
  fetchTechniques,
  fetchDynasties,
  fetchCelestialTerms,
  type XuanShiCelestialResponse,
  type XuanShiEventsResponse,
  type XuanShiFiguresResponse,
} from "./dataService";
import {
  EMPTY_SEL,
  buildSearchGroups,
  normalizeRefItems,
  type SearchPersistState,
  type SearchRefKind,
  type SearchRefsBundle,
  type SearchResultGroup,
  type SearchSelection,
} from "./xuanshiSearchBuilders";
import { XuanShiSearchResults } from "./XuanShiSearchResults";

export type { SearchSelection };

export interface XuanShiSearchProps {
  ui?: {
    search?: {
      q?: string;
      tradition?: string;
      dynasty?: string[];
      technique?: string[];
      history?: string[];
      evidence?: string;
    };
  };
  onHome?: () => void;
  onOpenEvent?: (id: string) => void;
  onOpenFigure?: (slug: string) => void;
  /** 故事/术数/朝代/天象词条/天象的统一深链（本地 refs 均带 slug/event_id）。 */
  onOpenRef?: (kind: SearchRefKind, ref: string) => void;
  onPersist?: (key: string, state: SearchPersistState) => void;
}

const XuanShiSearch: React.FC<XuanShiSearchProps> = ({
  ui,
  onHome,
  onOpenEvent,
  onOpenFigure,
  onOpenRef,
  onPersist,
}) => {
  const f = ui?.search || {};
  const [q, setQ] = useState<string>(f.q || "");
  const [keywordInput, setKeywordInput] = useState<string>(f.q || "");
  const [tradition, setTradition] = useState<string>(f.tradition || "");
  const [sel, setSel] = useState<SearchSelection>({
    dynasty: Array.isArray(f.dynasty) ? f.dynasty.slice() : [],
    technique: Array.isArray(f.technique) ? f.technique.slice() : [],
    history: Array.isArray(f.history) ? f.history.slice() : [],
    evidence: f.evidence || "",
  });

  const [groups, setGroups] = useState<SearchResultGroup[] | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");
  const [searchErrors, setSearchErrors] = useState<string[]>([]);
  const [refErrors, setRefErrors] = useState<string[]>([]);
  const [retryVersion, setRetryVersion] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const requestSeq = useRef(0);
  const persistRef = useRef(onPersist);
  persistRef.current = onPersist;
  const [refs, setRefs] = useState<SearchRefsBundle>({
    techniques: [],
    dynasties: [],
    terms: [],
    stories: [],
  });

  const isActive = useCallback(() => {
    return !!(
      (q && q.trim()) ||
      tradition ||
      sel.dynasty.length ||
      sel.technique.length ||
      sel.history.length ||
      sel.evidence
    );
  }, [q, tradition, sel]);

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      fetchTechniques(),
      fetchDynasties(),
      fetchCelestialTerms(),
      fetchStories({}),
    ]).then((results) => {
      if (cancelled) return;
      const names = ["术数词条", "朝代词条", "天象词条", "故事专题"];
      setRefErrors(results.flatMap((result, i) => (result.status === "rejected" ? [names[i]] : [])));
      setRefs({
        techniques: results[0].status === "fulfilled" ? normalizeRefItems(results[0].value) : [],
        dynasties: results[1].status === "fulfilled" ? normalizeRefItems(results[1].value) : [],
        terms: results[2].status === "fulfilled" ? normalizeRefItems(results[2].value) : [],
        stories: results[3].status === "fulfilled" ? normalizeRefItems(results[3].value) : [],
      });
    });
    return () => {
      cancelled = true;
    };
  }, [retryVersion]);

  const run = useCallback(async () => {
    const requestId = ++requestSeq.current;
    if (!isActive()) {
      setGroups(null);
      setLoading(false);
      setErr("");
      setSearchErrors([]);
      persistRef.current?.("search", { q, tradition, ...sel });
      return;
    }
    setLoading(true);
    setErr("");
    setSearchErrors([]);
    const ql = (q || "").trim();
    try {
      const [evSettled, celSettled, figSettled] = await Promise.allSettled([
        fetchEvents({
          tradition: tradition || undefined,
          dynasties: sel.dynasty.length ? sel.dynasty : undefined,
          techniques: sel.technique.length ? sel.technique : undefined,
          histories: sel.history.length ? sel.history : undefined,
          evidence: sel.evidence || undefined,
          q: ql || undefined,
          page: 1,
          page_size: 40,
        }),
        ql ? fetchCelestial({ q: ql, page_size: 20 }) : Promise.resolve<Partial<XuanShiCelestialResponse>>({}),
        ql ? fetchFigures({ status: "all", q: ql, limit: 24 }) : Promise.resolve<Partial<XuanShiFiguresResponse>>({}),
      ]);
      if (requestId !== requestSeq.current) return;
      const sourceNames = ["玄学事件", "天象", "人物列传"];
      const failures = [evSettled, celSettled, figSettled].flatMap((result, i) =>
        result.status === "rejected" ? [sourceNames[i]] : [],
      );
      const evRes: Partial<XuanShiEventsResponse> = evSettled.status === "fulfilled" ? evSettled.value : {};
      const cel: Partial<XuanShiCelestialResponse> = celSettled.status === "fulfilled" ? celSettled.value : {};
      const fig: Partial<XuanShiFiguresResponse> = figSettled.status === "fulfilled" ? figSettled.value : {};

      const builtGroups = buildSearchGroups({ ql, evRes, cel, fig, refs });

      setGroups(builtGroups);
      setSearchErrors(failures);
      setLoading(false);
      persistRef.current?.("search", {
        q,
        tradition,
        dynasty: sel.dynasty,
        technique: sel.technique,
        history: sel.history,
        evidence: sel.evidence,
      });
    } catch (e: unknown) {
      if (requestId !== requestSeq.current) return;
      setLoading(false);
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, [isActive, q, tradition, sel, refs, retryVersion]);

  useEffect(() => {
    void run();
    return () => {
      requestSeq.current += 1;
    };
  }, [run]);

  const invalidateSearch = () => {
    requestSeq.current += 1;
    setLoading(false);
  };
  const submitSearch = () => {
    invalidateSearch();
    if (q === keywordInput) setRetryVersion((v) => v + 1);
    else setQ(keywordInput);
  };

  const removeFacet = (dim: "tradition" | "evidence" | "dynasty" | "technique" | "history", val: string) => {
    invalidateSearch();
    if (dim === "tradition") {
      setTradition("");
      return;
    }
    if (dim === "evidence") {
      setSel((prev) => ({ ...prev, evidence: "" }));
      return;
    }
    setSel((prev) => ({
      ...prev,
      [dim]: prev[dim].filter((x) => x !== val),
    }));
  };

  const clearAll = () => {
    invalidateSearch();
    setQ("");
    setKeywordInput("");
    setTradition("");
    setSel(EMPTY_SEL());
    setGroups(null);
    setSearchErrors([]);
    setErr("");
    persistRef.current?.("search", {
      q: "",
      tradition: "",
      dynasty: [],
      technique: [],
      history: [],
      evidence: "",
    });
  };

  const renderPills = () => {
    const pills: Array<{ dim: "tradition" | "evidence" | "dynasty" | "technique" | "history"; val: string; label: string }> = [];
    if (tradition) pills.push({ dim: "tradition", val: tradition, label: `传统 · ${tradition}` });
    sel.dynasty.forEach((v) => pills.push({ dim: "dynasty", val: v, label: `朝代 · ${v}` }));
    sel.technique.forEach((v) => pills.push({ dim: "technique", val: v, label: `术数 · ${v}` }));
    sel.history.forEach((v) => pills.push({ dim: "history", val: v, label: `典籍 · 《${v}》` }));
    if (sel.evidence) pills.push({ dim: "evidence", val: sel.evidence, label: `证据 · ${sel.evidence}` });
    if (!pills.length) return null;
    return (
      <div className="mt-2.5 mb-1 flex flex-wrap items-center gap-1.5">
        <span className="xuanshi-stat-sub mr-0.5">已选</span>
        {pills.map((p) => (
          <ShadcnButton
            variant="default"
            size="xs"
            motionPreset="press"
            type="button"
            data-xuanshi-action
            key={p.dim + p.val}
            className="xuanshi-chip is-vermilion h-7 rounded-full px-2.5 text-xs"
            onClick={() => removeFacet(p.dim, p.val)}
            title="移除"
            aria-label={`移除 ${p.label}`}
          >
            {p.label} <span className="ml-0.5 opacity-75">×</span>
          </ShadcnButton>
        ))}
        <ShadcnButton
          variant="ghost"
          size="xs"
          motionPreset="press"
          type="button"
          data-xuanshi-action
          className="xuanshi-link h-7 rounded-full px-2 text-xs hover:border-transparent hover:bg-xy-accent-soft"
          onClick={clearAll}
        >
          清空所有
        </ShadcnButton>
      </div>
    );
  };

  const evGroup = groups && groups.find((g) => g.key === "events");
  const totalItems = groups ? groups.reduce((n, g) => n + g.items.length, 0) : 0;
  const activeFacetCount =
    (tradition ? 1 : 0) + sel.dynasty.length + sel.technique.length + sel.history.length + (sel.evidence ? 1 : 0);

  const applyDrawerSelection = (next: FacetSelection) => {
    invalidateSearch();
    setTradition(next.tradition || "");
    setQ(next.q || "");
    setKeywordInput(next.q || "");
    setSel({
      dynasty: next.dynasty || [],
      technique: next.technique || [],
      history: next.history || [],
      evidence: next.evidence || "",
    });
    setDrawerOpen(false);
  };

  return (
    <div className="xuanshi-search-page">
      <div className="xuanshi-crumbs">
        <ShadcnButton variant="ghost" size="compact" motionPreset="press" type="button" data-xuanshi-action className="xuanshi-crumb h-auto p-0" onClick={() => onHome?.()}>
          首页
        </ShadcnButton>
        <span className="xuanshi-crumb-sep">/</span>
        <span>检索结果</span>
      </div>
      <h2 className="xuanshi-display is-h2 xuanshi-search-heading">
        事件 / 天象 / 人物 / 词条 全库检索
      </h2>

      <div className="xuanshi-search-toolbar">
        <div className="xuanshi-ov-search-field">
          <Search className="xuanshi-ov-search-ico" aria-hidden="true" />
          <ShadcnInput
            type="text"
            className="xuanshi-ov-search-input h-9 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            placeholder="再叠加关键词:人名 / 朝代 / 术法 / 天象 / 原文"
            aria-label="检索结果关键词"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === "Enter") submitSearch();
            }}
          />
          {keywordInput ? (
            <ShadcnButton
              variant="ghost"
              size="icon-xs"
              type="button"
              className="xuanshi-facet-subfilter-clear size-6"
              aria-label="清除关键词"
              onClick={() => setKeywordInput("")}
            >
              <X className="size-3.5" aria-hidden="true" />
            </ShadcnButton>
          ) : null}
        </div>
        <ShadcnButton variant="default" size="sm" type="button" className="xuanshi-ov-search-submit" onClick={submitSearch}>
          搜索
        </ShadcnButton>
        <ShadcnButton
          variant="outline"
          size="sm"
          type="button"
          className={`xuanshi-ov-filter-toggle${drawerOpen ? " is-open" : ""}`}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen((v) => !v)}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          <span>多维筛选{activeFacetCount > 0 ? ` (${activeFacetCount})` : ""}</span>
        </ShadcnButton>
      </div>

      <MotionCollapse open={drawerOpen}>
        <div className="xuanshi-search-facet-panel">
          <XuanShiFacetSearch
            tradition={tradition || "正史"}
            q={keywordInput}
            sel={sel}
            compactHeader
            defaultOpenGroups={["dynasty"]}
            onSearch={applyDrawerSelection}
          />
        </div>
      </MotionCollapse>

      {renderPills()}

      {!loading && isActive() && (searchErrors.length > 0 || (q.trim() && refErrors.length > 0)) && (
        <div role="status" className="xuanshi-hint xuanshi-search-warn">
          {[...searchErrors, ...(q.trim() ? refErrors : [])].join("、")}加载失败，以下仅显示已加载来源。
          <ShadcnButton
            variant="outline"
            size="xs"
            motionPreset="press"
            type="button"
            className="ml-2 rounded-full"
            onClick={() => {
              invalidateSearch();
              setRetryVersion((v) => v + 1);
            }}
          >
            重试
          </ShadcnButton>
        </div>
      )}

      {loading ? (
        <XuanShiListSkeleton rows={5} label="检索中…" />
      ) : err ? (
        <div className="xuanshi-ov-error">
          <span className="xuanshi-ov-error-text">检索暂未完成，请稍后重试</span>
        </div>
      ) : !groups ? (
        <div className="xuanshi-hint xuanshi-search-empty-guide">
          从上方「多维筛选」勾选 传统 / 朝代 / 术数 / 史书 / 证据，或直接输入关键词 —— 跨「玄学事件 / 天象 / 人物列传 / 故事 / 词条」全库检索。
        </div>
      ) : !totalItems ? (
        <div className="xuanshi-ov-error">
          <span className="xuanshi-ov-empty-text">
            {searchErrors.length || (q.trim() && refErrors.length)
              ? "已加载的来源暂无匹配；请重试失败的来源。"
              : "无匹配，试试放宽条件或换关键词"}
          </span>
        </div>
      ) : (
        <XuanShiSearchResults
          groups={groups}
          evGroup={evGroup ?? undefined}
          searchErrors={searchErrors}
          query={q.trim()}
          onOpenEvent={onOpenEvent}
          onOpenFigure={onOpenFigure}
          onOpenRef={onOpenRef}
        />
      )}
    </div>
  );
};

export default XuanShiSearch;
