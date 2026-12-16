import { Button as ShadcnButton } from "@/components/ui/button";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { useState, useEffect, useRef, useCallback } from "react";
import type { UserProfile } from "../profile/profileManager";
import {
  fetchEvents,
  fetchEvent,
  fetchEventsMeta,
  formatCount,
  type XuanShiEventsMetaDynasty,
  type XuanShiEventsMetaResponse,
  type XuanxueEventItem,
} from "./dataService";
import { dynClass } from "./xuanshiDynClass";
import { XuanShiEventDetail, type EventDetailRecord } from "./XuanShiEventDetail";
import { XuanShiEventsListSection } from "./XuanShiEventsListSection";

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
  onPersist?: (key: string, state: XuanShiEventsPersistState) => void;
  uiState?: {
    events?: XuanShiEventsPersistState;
  };
}

const XuanShiEvents: React.FC<XuanShiEventsProps> = ({
  openEventId,
  onHome,
  onImportProfile,
  onChartLink,
  onPersist,
  uiState,
}) => {
  const f = uiState?.events || {};
  let initialDensity: "compact" | "medium" | "spacious" = "medium";
  try {
    const d = localStorage.getItem("xuanshi:density:events");
    if (d === "compact" || d === "medium" || d === "spacious") {
      initialDensity = d;
    }
  } catch {
    /* noop */
  }

  const [tradition, setTradition] = useState<string>(f.tradition || "正史");
  const [dynasty, setDynasty] = useState<string>(f.dynasty || "");
  const [history, setHistory] = useState<string>(f.history || "");
  const [q, setQ] = useState<string>(f.q || "");
  const [searchInput, setSearchInput] = useState<string>(f.q || "");
  const [page, setPage] = useState<number>(f.page || 1);
  const [density, setDensity] = useState<"compact" | "medium" | "spacious">(initialDensity);

  const [items, setItems] = useState<XuanxueEventItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [pages, setPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  const [meta, setMeta] = useState<XuanShiEventsMetaResponse | null>(null);
  const [selected, setSelected] = useState<EventDetailRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);

  const loadSeqRef = useRef<number>(0);

  const loadMeta = useCallback(async (trad: string) => {
    try {
      const m = await fetchEventsMeta(trad);
      setMeta(m);
    } catch {
      /* 头部统计失败不挡列表 */
    }
  }, []);

  const load = useCallback(
    async (currTrad: string, currDyn: string, currHist: string, currQ: string, currPage: number) => {
      const seq = ++loadSeqRef.current;
      setLoading(true);
      setErr("");
      try {
        const r = await fetchEvents({
          tradition: currTrad || undefined,
          dynasty: currDyn || undefined,
          history: currHist || undefined,
          q: currQ || undefined,
          page: currPage,
          page_size: 20,
        });
        if (seq !== loadSeqRef.current) return;
        setItems(r.items || []);
        setTotal(r.total || 0);
        setPages(r.pages || r.total_pages || 0);
        setLoading(false);
      } catch (e: unknown) {
        if (seq !== loadSeqRef.current) return;
        setLoading(false);
        setErr(e instanceof Error ? e.message : String(e));
      }
      if (onPersist) {
        onPersist("events", {
          tradition: currTrad,
          dynasty: currDyn,
          history: currHist,
          q: currQ,
          page: currPage,
        });
      }
    },
    [onPersist],
  );

  const openDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setSelected({ event_id: id });
    try {
      const d = await fetchEvent(id);
      setSelected(d);
      setDetailLoading(false);
    } catch (e: unknown) {
      setSelected({ event_id: id, _err: e instanceof Error ? e.message : String(e) });
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMeta(tradition);
    void load(tradition, dynasty, history, q, page);
  }, []);

  useEffect(() => {
    if (openEventId) void openDetail(openEventId);
  }, [openEventId, openDetail]);

  const setFilter = (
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

    setTradition(nextTrad);
    setDynasty(nextDyn);
    setHistory(nextHist);
    setQ(nextQ);
    if ("q" in patch) setSearchInput(nextQ);
    setPage(nextPage);

    void load(nextTrad, nextDyn, nextHist, nextQ, nextPage);
    if (tradChanged) void loadMeta(nextTrad);
  };

  const handleDensityChange = (d: "compact" | "medium" | "spacious") => {
    setDensity(d);
    try {
      localStorage.setItem("xuanshi:density:events", d);
    } catch {
      /* noop */
    }
  };

  const backToList = (patch?: { tradition?: string; dynasty?: string; history?: string }) => {
    setSelected(null);
    if (patch) setFilter(patch);
  };

  if (selected) {
    return (
      <XuanShiEventDetail
        detail={selected}
        loading={detailLoading}
        onClose={() => setSelected(null)}
        onBackToList={backToList}
        onOpenDetail={(id) => void openDetail(id)}
        onImportProfile={onImportProfile}
        onChartLink={onChartLink}
      />
    );
  }

  const isYezai = tradition === "野载";
  const stats = meta?.stats || { total: 0, translated: 0, dynasties: 0, histories: 0 };
  const tabs: Array<{ key: string; label: string; count?: number }> = meta?.tradition_tabs || [
    { key: "正史", label: "正史玄学" },
    { key: "野载", label: "野载玄学" },
  ];
  const allDyn: XuanShiEventsMetaDynasty[] = meta?.all_dynasties || [];
  const selDynObj = allDyn.find((d) => d.name === dynasty);
  const subCap = isYezai ? 40 : 999;

  return (
    <div>
      <div className="xuanshi-crumbs">
        {onHome ? (
          <ShadcnButton variant="ghost" size="compact" type="button" className="xuanshi-crumb h-auto p-0" onClick={onHome}>首页</ShadcnButton>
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

      <div className="xuanshi-trad-tabs xy-has-tab-indicator">
        {tabs.map((t) => (
          <ShadcnButton
            variant="ghost"
            size="sm"
            type="button"
            key={t.key}
            className={`xuanshi-trad-tab${tradition === t.key ? " is-active" : ""}`}
            aria-pressed={tradition === t.key}
            onClick={() => setFilter({ tradition: t.key })}
          >
            {t.label} <span className="xuanshi-trad-n">{formatCount(t.count)}</span>
          </ShadcnButton>
        ))}
        <span className="xuanshi-trad-note">
          {isYezai ? "志怪 · 笔记 · 野史 · 道经 · 释藏 · 占书" : "二十四史天象与方术"}
        </span>
        <LiquidTabIndicator />
      </div>

      <div className="xuanshi-facet-row" style={{ gridTemplateColumns: "auto 1fr", marginBottom: 12 }}>
        <span className="xuanshi-facet-key" style={{ textAlign: "left", paddingTop: 5 }}>
          {isYezai ? "语料分类" : "朝代游历"}
        </span>
        <div className="xuanshi-facet-chips">
          <ShadcnButton
            variant={!dynasty ? "default" : "pill"}
            size="compact"
            type="button"
            className={`chip${!dynasty ? " chip-vermilion" : ""}`}
            aria-pressed={!dynasty}
            onClick={() => setFilter({ dynasty: "", history: "" })}
          >
            全部 · {(stats.total || total || 0).toLocaleString()}
          </ShadcnButton>
          {allDyn.map((d) => (
            <ShadcnButton
              variant={dynasty === d.name ? "default" : "pill"}
              size="compact"
              type="button"
              key={d.name}
              className={dynasty === d.name ? "chip chip-vermilion" : `chip chip-dyn chip-dyn-${dynClass(d.name)}`}
              aria-pressed={dynasty === d.name}
              onClick={() => setFilter({ dynasty: d.name, history: "" })}
            >
              {d.icon ? d.icon + " " : ""}
              {d.name} · {d.count}
            </ShadcnButton>
          ))}
        </div>
      </div>

      {selDynObj && selDynObj.histories && selDynObj.histories.length > 1 ? (
        <div
          className="xuanshi-facet-row"
          style={{ gridTemplateColumns: "auto 1fr", marginBottom: 14, paddingLeft: 10, borderLeft: "2px solid var(--line-soft)" }}
        >
          <span className="xuanshi-facet-key" style={{ textAlign: "left", paddingTop: 5 }}>
            {isYezai ? "典籍" : "史书"}
          </span>
          <div className="xuanshi-facet-chips">
            <ShadcnButton
              variant={!history ? "default" : "pill"}
              size="compact"
              type="button"
              className={`chip${!history ? " chip-jade" : ""}`}
              aria-pressed={!history}
              onClick={() => setFilter({ history: "" })}
            >
              全部 · {selDynObj.count}
            </ShadcnButton>
            {selDynObj.histories.slice(0, subCap).map((h) => (
              <ShadcnButton
                variant={history === h.name ? "default" : "pill"}
                size="compact"
                type="button"
                key={h.name}
                className={`chip${history === h.name ? " chip-jade" : ""}`}
                aria-pressed={history === h.name}
                onClick={() => setFilter({ history: h.name })}
              >
                《{h.name}》· {h.count}
              </ShadcnButton>
            ))}
            {selDynObj.histories.length > subCap ? (
              <span className="xuanshi-stat-sub">…等 {selDynObj.histories.length} 部(用搜索框检索其余)</span>
            ) : null}
          </div>
        </div>
      ) : null}

      <div style={{ margin: "14px 0", display: "flex", gap: 8, maxWidth: 520 }}>
        <ShadcnInput
          type="text"
          className="input flex-1"
          placeholder="搜索标题、原文、白话译文、人物、术类…"
          aria-label="搜索玄学事件"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") setFilter({ q: searchInput });
          }}
        />
        <ShadcnButton variant="default" size="sm" type="button" className="xuanshi-btn is-primary" onClick={() => setFilter({ q: searchInput })}>
          搜索
        </ShadcnButton>
        {searchInput ? (
          <ShadcnButton
            variant="outline"
            size="sm"
            type="button"
            className="xuanshi-btn"
            onClick={() => {
              setSearchInput("");
              setFilter({ q: "" });
            }}
          >
            清空
          </ShadcnButton>
        ) : null}
      </div>

      <div className="xuanshi-evbar">
        <span className="xuanshi-stat-sub" style={{ fontSize: 12.5 }}>
          共 <b style={{ color: "var(--ink)" }}>{(total || 0).toLocaleString()}</b> 条 ·{" "}
          <b style={{ color: "var(--ink)" }}>{tradition}玄学</b>
          {dynasty ? <> · {isYezai ? "语料「" : "朝代「"}<b style={{ color: "var(--ink)" }}>{dynasty}</b>」</> : null}
          {history ? <> · {isYezai ? "典籍《" : "史书《"}<b style={{ color: "var(--ink)" }}>{history}</b>》</> : null}
          {q ? <> · 搜索「<b style={{ color: "var(--ink)" }}>{q}</b>」</> : null}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="xuanshi-density">
            <ShadcnButton variant={density === "compact" ? "default" : "ghost"} size="compact" type="button" className={`xuanshi-density-btn${density === "compact" ? " is-active" : ""}`} title="密:仅标题与朝代" aria-pressed={density === "compact"} onClick={() => handleDensityChange("compact")}>
              密
            </ShadcnButton>
            <ShadcnButton variant={density === "medium" ? "default" : "ghost"} size="compact" type="button" className={`xuanshi-density-btn${density === "medium" ? " is-active" : ""}`} title="中:含两行白话摘要" aria-pressed={density === "medium"} onClick={() => handleDensityChange("medium")}>
              中
            </ShadcnButton>
            <ShadcnButton variant={density === "spacious" ? "default" : "ghost"} size="compact" type="button" className={`xuanshi-density-btn${density === "spacious" ? " is-active" : ""}`} title="摘:白话译文完整展开" aria-pressed={density === "spacious"} onClick={() => handleDensityChange("spacious")}>
              摘
            </ShadcnButton>
          </div>
          {pages > 1 ? (
            <span className="xuanshi-stat-sub" style={{ fontSize: 12 }}>
              第 <b style={{ color: "var(--ink)" }}>{page}</b> / {pages} 页
            </span>
          ) : null}
        </div>
      </div>

      <XuanShiEventsListSection
        items={items}
        density={density}
        loading={loading}
        err={err}
        page={page}
        pages={pages}
        onRetry={() => void load(tradition, dynasty, history, q, page)}
        onOpenDetail={(id) => void openDetail(id)}
        onGoPage={(p) => {
          setPage(p);
          void load(tradition, dynasty, history, q, p);
        }}
        onImportProfile={onImportProfile}
        onChartLink={onChartLink}
      />
    </div>
  );
};

export default XuanShiEvents;
