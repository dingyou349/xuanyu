import { Button as ShadcnButton } from "@/components/ui/button";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  fetchEvents,
  fetchEvent,
  fetchEventsMeta,
  convertEventToProfile,
  formatCount,
} from "./dataService";
import { renderMarkdown } from "./xuanshiMarkdown";
import {
  resolveChartDate,
  collapseSoftBreaks,
  chartDateExactLabel,
} from "./xuanshiDate";
import { dynClass } from "./xuanshiDynClass";
import XuanShiStar from "./XuanShiStar";

// 白话与原文字符集重合度 >0.85 视为近乎相同(源库少数硬古文白话≈原文)→ 隐藏白话免冗余 (1:1 星阙端)
function nearSame(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const sa = new Set(a),
    sb = new Set(b);
  let inter = 0;
  sa.forEach((c) => {
    if (sb.has(c)) inter++;
  });
  return inter / Math.max(sa.size, sb.size, 1) > 0.85;
}

function splitList(s?: string | null): string[] {
  if (!s) return [];
  return `${s}`
    .split(/[;,、，]\s*/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export interface XuanShiEventsProps {
  openEventId?: string | null;
  onHome?: () => void;
  onImportProfile?: (profile: any, title?: string) => void;
  onChartLink?: (event: any, target: "astrochart" | "guolao" | "planetarium") => void;
  onPersist?: (key: string, state: any) => void;
  uiState?: any;
}

export const XuanShiEvents: React.FC<XuanShiEventsProps> = ({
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

  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [pages, setPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  const [meta, setMeta] = useState<any>(null);
  const [selected, setSelected] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);

  const loadSeqRef = useRef<number>(0);

  // 载入统计与朝代/史书元数据
  const loadMeta = useCallback(async (trad: string) => {
    try {
      const m = await fetchEventsMeta(trad);
      setMeta(m);
    } catch {
      /* 头部统计失败不挡列表 */
    }
  }, []);

  // 载入事件列表 (带序号守卫防止乱序响应覆盖)
  const load = useCallback(
    async (
      currTrad: string,
      currDyn: string,
      currHist: string,
      currQ: string,
      currPage: number
    ) => {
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
      } catch (e: any) {
        if (seq !== loadSeqRef.current) return;
        setLoading(false);
        setErr(`${e && e.message ? e.message : e}`);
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
    [onPersist]
  );

  // 打开事件详情 (从事件卡片或同朝代/同史书关联点击跳入)
  const openDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setSelected({ event_id: id });
    try {
      const d = await fetchEvent(id);
      setSelected(d);
      setDetailLoading(false);
    } catch (e: any) {
      setSelected({ event_id: id, _err: `${e?.message || e}` });
      setDetailLoading(false);
    }
  }, []);

  // 初始加载与 openEventId 响应
  useEffect(() => {
    loadMeta(tradition);
    load(tradition, dynasty, history, q, page);
  }, []); // 仅挂载运行

  useEffect(() => {
    if (openEventId) {
      openDetail(openEventId);
    }
  }, [openEventId, openDetail]);

  const setFilter = (
    patch: { tradition?: string; dynasty?: string; history?: string; q?: string },
    resetPage = true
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
    if ("q" in patch) {
      setSearchInput(nextQ);
    }
    setPage(nextPage);

    load(nextTrad, nextDyn, nextHist, nextQ, nextPage);
    if (tradChanged) {
      loadMeta(nextTrad);
    }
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
    if (patch) {
      setFilter(patch);
    }
  };

  // --------------------------------------------------------------------------
  // 详情模式 (1:1 星阙端 XuanShiEvents.renderDetail)
  // --------------------------------------------------------------------------
  const renderDetail = () => {
    const d = selected;
    if (detailLoading || !d?.title) {
      if (!d?._err) {
        return (
          <div className="xuanshi-center" style={{ padding: "48px 0" }}>
            <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>载入事件…</span>
          </div>
        );
      }
    }
    if (d?._err) {
      return (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <div style={{ color: "var(--vermilion)", marginBottom: 12 }}>载入失败: {d._err}</div>
          <ShadcnButton unstyled type="button" className="xuanshi-link" onClick={() => setSelected(null)}>
            ← 返回列表
          </ShadcnButton>
        </div>
      );
    }

    const isYezai = d.tradition === "野载";
    const techs = splitList(d.techniques);
    const sameDyn = d.same_dyn || [];
    const sameHist = d.same_hist || [];

    const fieldBox = (label: string, val: string, variant: string, isMd: boolean) =>
      val ? (
        <div className={`xuanshi-field is-${variant}`}>
          <div className="xuanshi-field-label">{label}</div>
          {isMd ? (
            <div
              className="xuanshi-field-body"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(collapseSoftBreaks(val)) }}
            />
          ) : (
            <div
              className={`xuanshi-field-body${variant === 'original' ? ' horosa-script-classic' : ''}`}
              style={{ whiteSpace: "pre-line", fontFamily: "var(--xs-serif)" }}
            >
              {val}
            </div>
          )}
        </div>
      ) : null;

    const relList = (title: string, arr: any[]) =>
      arr.length ? (
        <div style={{ flex: "1 1 240px", minWidth: 0 }}>
          <h3 className="xuanshi-display is-h2" style={{ fontSize: 15, marginBottom: 8 }}>
            {title}
          </h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {arr.map((r: any) => (
              <li key={r.event_id} style={{ marginBottom: 6 }}>
                <ShadcnButton unstyled type="button"
                  className="xuanshi-link"
                  style={{ fontSize: 13, lineHeight: 1.45 }}
                  onClick={() => openDetail(r.event_id)}
                >
                  {r.title || r.event_id}
                </ShadcnButton>
                {r.history ? (
                  <div className="xuanshi-stat-sub" style={{ fontSize: 11 }}>
                    《{r.history}》{r.volume_no ? `卷${r.volume_no}` : ""}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null;

    const rd = resolveChartDate(d);

    return (
      <div>
        {/* 面包屑 */}
        <div className="xuanshi-crumbs">
          <ShadcnButton unstyled type="button" className="xuanshi-crumb" onClick={() => backToList()}>
            玄学万象
          </ShadcnButton>
          <span className="xuanshi-crumb-sep">/</span>
          <ShadcnButton unstyled type="button" className="xuanshi-crumb" onClick={() => backToList({ tradition: d.tradition || "" })}>
            {d.tradition || "正史"}
          </ShadcnButton>
          {d.dynasty ? (
            <>
              <span className="xuanshi-crumb-sep">/</span>
              <ShadcnButton unstyled type="button"
                className="xuanshi-crumb"
                onClick={() => backToList({ tradition: d.tradition || "", dynasty: d.dynasty })}
              >
                {d.dynasty}
              </ShadcnButton>
            </>
          ) : null}
          {d.history ? (
            <>
              <span className="xuanshi-crumb-sep">/</span>
              <span style={{ color: "var(--ink-soft)" }}>《{d.history}》</span>
            </>
          ) : null}
        </div>

        {/* 头部 chips */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
          <span className={`xuanshi-chip ${isYezai ? "is-vermilion" : "is-gold"}`}>
            {d.tradition || "正史"}
          </span>
          {d.dynasty ? <span className="xuanshi-chip is-ink">{d.dynasty}</span> : null}
          {d.history ? (
            <span className="xuanshi-chip is-ink">
              《{d.history}》{d.volume_no ? `卷${d.volume_no}` : ""}
            </span>
          ) : null}
          {d.period ? <span className="xuanshi-chip">{d.period}</span> : null}
          {techs.slice(0, 3).map((t) => (
            <span className="xuanshi-chip is-jade" key={t}>
              {t}
            </span>
          ))}
          {d.evidence === "高" ? (
            <span className="xuanshi-chip is-gold">高证据</span>
          ) : d.evidence ? (
            <span className="xuanshi-chip">证据 {d.evidence}</span>
          ) : null}
        </div>

        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <h2 className="xuanshi-display is-h2" style={{ marginTop: 2 }}>
            {d.title}
          </h2>
          <XuanShiStar
            item={{
              kind: "event",
              ref: d.event_id,
              title: d.title,
              subtitle: d.dynasty || "",
            }}
          />
        </div>

        {d.citation ? (
          <div className="xuanshi-stat-sub" style={{ marginTop: 6, fontFamily: "var(--xs-serif)", fontSize: 13 }}>
            出处：{d.citation}
          </div>
        ) : null}

        {isYezai && d.reliability_note ? (
          <div style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.7, color: "var(--ink-muted)" }}>
            <span
              style={{
                fontSize: 10,
                letterSpacing: ".1em",
                textTransform: "uppercase",
                color: "var(--vermilion)",
                marginRight: 6,
              }}
            >
              史源
            </span>
            {d.reliability_note}
          </div>
        ) : null}

        <div className="xuanshi-detail-grid" style={{ marginTop: 18 }}>
          {/* 正文 */}
          <div style={{ minWidth: 0 }}>
            {fieldBox("原文", d.original_text, "original", false)}
            {nearSame(d.modern_text, d.original_text)
              ? null
              : fieldBox("白话译文", d.modern_text, "modern", true)}

            {/* 点睛 / 秘法 钩子卡 */}
            {d.dianjing || d.mifa ? (
              <div className="xuanshi-hook-card">
                {d.dianjing ? (
                  <div className="xuanshi-hook-row">
                    <span className="xuanshi-hook-tag is-dianjing">点睛</span>
                    <span
                      className="xuanshi-hook-text"
                      dangerouslySetInnerHTML={{ __html: renderMarkdown(collapseSoftBreaks(d.dianjing)) }}
                    />
                  </div>
                ) : null}
                {d.mifa ? (
                  <div className="xuanshi-hook-row">
                    <span className="xuanshi-hook-tag is-mifa">秘法</span>
                    <span
                      className="xuanshi-hook-text"
                      dangerouslySetInnerHTML={{ __html: renderMarkdown(collapseSoftBreaks(d.mifa)) }}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            {fieldBox("解读", d.reading, "reading", true)}

            {/* 事件脉络: 起因 ▸ 过程 ▸ 应验 */}
            {d.trigger || d.procedure || d.outcome ? (
              <div style={{ marginBottom: 18 }}>
                <div className="xuanshi-field-label" style={{ color: "var(--ink-muted)", marginBottom: 8 }}>
                  事件脉络
                </div>
                <div className="xuanshi-flow">
                  {d.trigger ? (
                    <div className="xuanshi-flow-step is-trigger">
                      <div className="xuanshi-flow-label">起因</div>
                      <div className="xuanshi-flow-text">{d.trigger}</div>
                    </div>
                  ) : null}
                  {d.procedure ? (
                    <div className="xuanshi-flow-step is-procedure">
                      <div className="xuanshi-flow-label">过程</div>
                      <div className="xuanshi-flow-text">{d.procedure}</div>
                    </div>
                  ) : null}
                  {d.outcome ? (
                    <div className="xuanshi-flow-step is-outcome">
                      <div className="xuanshi-flow-label">应验</div>
                      <div className="xuanshi-flow-text">{d.outcome}</div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* 版本风险与异文 */}
            {d.version_risk ? (
              <details style={{ marginBottom: 16 }}>
                <summary style={{ fontSize: 13, color: "var(--ink-muted)", cursor: "pointer" }}>
                  版本风险与异文
                </summary>
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 13.5,
                    lineHeight: 1.75,
                    color: "var(--ink-soft)",
                    fontFamily: "var(--xs-serif)",
                  }}
                >
                  {d.version_risk}
                </div>
              </details>
            ) : null}

            {/* 排盘联动 —— 原版 XuanShiEvents.js:203-220（[Q-488/T-450]）：「宁缺不猜」，
                无日期依据（resolveChartDate 为 null，库内事件 0 条带 modern_date/year）即整块不渲染，
                不得按「朝代纪年」猜测起盘。分支保留：条目一旦带上日期字段即自动生效。 */}
            {rd ? (
              <div style={{ marginTop: 6, marginBottom: 16 }}>
                <div className="xuanshi-hint" style={{ marginTop: 0, marginBottom: 8 }}>
                  {rd.exact
                    ? chartDateExactLabel(rd)
                    : `此事${d.period ? `「${d.period}」` : ""}——按 ${rd.disp} 起盘 · 地点按朝代都城近似`}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <ShadcnButton unstyled
                    type="button"
                    className="xuanshi-btn is-primary"
                    onClick={() => {
                      if (onChartLink) {
                        onChartLink(d, "astrochart");
                      } else {
                        const prof = convertEventToProfile(d);
                        if (prof && onImportProfile) onImportProfile(prof, `事件·${d.title}`);
                      }
                    }}
                  >
                    排此时 · 占星盘
                  </ShadcnButton>
                  <ShadcnButton unstyled
                    type="button"
                    className="xuanshi-btn"
                    onClick={() => {
                      if (onChartLink) {
                        onChartLink(d, "guolao");
                      } else {
                        const prof = convertEventToProfile(d);
                        if (prof && onImportProfile) onImportProfile(prof, `七政·${d.title}`);
                      }
                    }}
                  >
                    排此时 · 七政四余
                  </ShadcnButton>
                  <ShadcnButton unstyled
                    type="button"
                    className="xuanshi-btn"
                    onClick={() => {
                      if (onChartLink) {
                        onChartLink(d, "planetarium");
                      } else {
                        const prof = convertEventToProfile(d);
                        if (prof && onImportProfile) onImportProfile(prof, `天文馆·${d.title}`);
                      }
                    }}
                  >
                    此时此地 · 天文馆
                  </ShadcnButton>
                </div>
              </div>
            ) : (onChartLink || onImportProfile) ? (
              <div className="xuanshi-hint">这条事件缺少可用于排盘的日期。</div>
            ) : null}

            {/* 同朝代 / 同史书相关事件 */}
            {sameDyn.length > 0 || sameHist.length > 0 ? (
              <div
                style={{
                  marginTop: 18,
                  paddingTop: 16,
                  borderTop: "1px solid var(--line)",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 24,
                }}
              >
                {relList(`同朝代 · ${d.dynasty || ""}`, sameDyn)}
                {relList(`《${d.history || ""}》同史`, sameHist)}
              </div>
            ) : null}
          </div>

          {/* 右栏 meta */}
          <aside style={{ minWidth: 0 }}>
            <ShadcnButton unstyled type="button" className="xuanshi-link" onClick={() => setSelected(null)}>
              ← 返回列表
            </ShadcnButton>
            {d.operators || d.targets ? (
              <div className="xuanshi-meta-card" style={{ marginTop: 12 }}>
                {d.operators ? (
                  <div style={{ marginBottom: d.targets ? 10 : 0 }}>
                    <div className="xuanshi-meta-label">施术者</div>
                    <div style={{ fontSize: 13.5, color: "var(--ink)", fontFamily: "var(--xs-serif)" }}>
                      {d.operators}
                    </div>
                  </div>
                ) : null}
                {d.targets ? (
                  <div>
                    <div className="xuanshi-meta-label">求问者 / 受影响者</div>
                    <div style={{ fontSize: 13, color: "var(--ink-soft)" }}>{d.targets}</div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {techs.length > 0 ? (
              <div className="xuanshi-meta-card">
                <div className="xuanshi-meta-label">术类</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                  {techs.map((t) => (
                    <span className="xuanshi-chip is-jade" key={t}>
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="xuanshi-meta-card">
              <div className="xuanshi-meta-label">元信息</div>
              {d.event_id ? (
                <div className="xuanshi-meta-row">
                  <span className="k">事件 ID</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{d.event_id}</span>
                </div>
              ) : null}
              {d.history ? (
                <div className="xuanshi-meta-row">
                  <span className="k">史书</span>《{d.history}》
                </div>
              ) : null}
              {d.volume_no ? (
                <div className="xuanshi-meta-row">
                  <span className="k">卷次</span>
                  {d.volume_no}
                </div>
              ) : null}
              {d.region ? (
                <div className="xuanshi-meta-row">
                  <span className="k">地域</span>
                  {d.region}
                </div>
              ) : null}
              {d.evidence ? (
                <div className="xuanshi-meta-row">
                  <span className="k">证据强度</span>
                  {d.evidence}
                </div>
              ) : null}
              {d.cross_ref ? (
                <div className="xuanshi-meta-row">
                  <span className="k">互见</span>
                  {d.cross_ref}
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    );
  };

  // --------------------------------------------------------------------------
  // 富翻页器 (1:1 星阙端 XuanShiEvents.renderPager)
  // --------------------------------------------------------------------------
  const renderPager = () => {
    if (pages <= 1) return null;
    const go = (p: number) => {
      setPage(p);
      load(tradition, dynasty, history, q, p);
    };
    const from = Math.max(1, page - 2);
    const to = Math.min(pages, page + 2);
    const nums: number[] = [];
    for (let p = from; p <= to; p++) {
      nums.push(p);
    }
    return (
      <div className="xuanshi-evpager">
        {page > 1 ? (
          <ShadcnButton unstyled type="button" className="xuanshi-chip is-ink" onClick={() => go(1)}>
            « 首页
          </ShadcnButton>
        ) : null}
        {page > 1 ? (
          <ShadcnButton unstyled type="button" className="xuanshi-chip is-ink" onClick={() => go(page - 1)}>
            ‹ 上一页
          </ShadcnButton>
        ) : null}
        {nums.map((p) => (
          <ShadcnButton unstyled type="button"
            key={p}
            className={`xuanshi-chip ${p === page ? "is-vermilion" : "is-ink"}`}
            aria-label={`第 ${p} 页`}
            aria-current={p === page ? "page" : undefined}
            onClick={() => go(p)}
          >
            {p}
          </ShadcnButton>
        ))}
        {page < pages ? (
          <ShadcnButton unstyled type="button" className="xuanshi-chip is-ink" onClick={() => go(page + 1)}>
            下一页 ›
          </ShadcnButton>
        ) : null}
        {page < pages ? (
          <ShadcnButton unstyled type="button" className="xuanshi-chip is-ink" onClick={() => go(pages)}>
            末页 »
          </ShadcnButton>
        ) : null}
      </div>
    );
  };

  // --------------------------------------------------------------------------
  // 列表视图 (1:1 星阙端 XuanShiEvents.render)
  // --------------------------------------------------------------------------
  if (selected) {
    return renderDetail();
  }

  const isYezai = tradition === "野载";
  const stats = meta?.stats || {};
  // 元数据缺失时不再静默回退固定计数：计数留空，界面显示「—」。
  const tabs = (meta?.tradition_tabs as { key: string; label: string; count?: number }[] | undefined) || [
    { key: "正史", label: "正史玄学" },
    { key: "野载", label: "野载玄学" },
  ];
  const allDyn: any[] = meta?.all_dynasties || [];
  const selDynObj = allDyn.find((d) => d.name === dynasty);
  const subCap = isYezai ? 40 : 999;

  return (
    <div>
      {/* 面包屑 */}
      <div className="xuanshi-crumbs">
        {onHome ? (
          <ShadcnButton unstyled type="button" className="xuanshi-crumb" onClick={onHome}>首页</ShadcnButton>
        ) : <span>首页</span>}
        <span className="xuanshi-crumb-sep">/</span>
        <span>玄学万象</span>
      </div>

      {/* Hero + 统计 + 引导 */}
      <h1
        className="xuanshi-display is-hero"
        style={{ fontSize: "clamp(26px, calc(3.4 * var(--horosa-lvw, 1vw)), 38px)" }}
      >
        玄学万象
      </h1>
      <div className="xuanshi-stat-sub" style={{ marginTop: 8, fontSize: 13 }}>
        正史与野载典籍玄学实录 · <b style={{ color: "var(--vermilion)" }}>{(stats.total || total || 0).toLocaleString()}</b> 条事件
        · <b style={{ color: "var(--jade)" }}>{(stats.translated || 0).toLocaleString()}</b> 条已译白话
        {isYezai ? (
          <>
            {" "}
            · 跨 <b>{stats.dynasties || allDyn.length || 0}</b> 类语料 · <b>{stats.histories || 0}</b> 部典籍
          </>
        ) : (
          <>
            {" "}
            · 跨 <b>{stats.dynasties || allDyn.length || 0}</b> 朝代 · <b>{stats.histories || 0}</b> 部正史
          </>
        )}
      </div>
      <div className="xuanshi-section-sub" style={{ margin: "10px 0 18px" }}>
        占卜 · 占梦 · 相术 · 星占 · 道术 · 僧术 · 堪舆 · 六壬 · 遁甲 · 神霄。
        <span style={{ color: "var(--vermilion)" }}>点条目查看详细。</span>
      </div>

      {/* 传统切换 + 旁注 */}
      <div className="xuanshi-trad-tabs xy-has-tab-indicator">
        {tabs.map((t: any) => (
          <ShadcnButton unstyled type="button"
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

      {/* 朝代游历 / 语料分类 */}
      <div className="xuanshi-facet-row" style={{ gridTemplateColumns: "auto 1fr", marginBottom: 12 }}>
        <span className="xuanshi-facet-key" style={{ textAlign: "left", paddingTop: 5 }}>
          {isYezai ? "语料分类" : "朝代游历"}
        </span>
        <div className="xuanshi-facet-chips">
          <ShadcnButton unstyled type="button"
            className={`chip${!dynasty ? " chip-vermilion" : ""}`}
            style={{ cursor: "pointer" }}
            aria-pressed={!dynasty}
            onClick={() => setFilter({ dynasty: "", history: "" })}
          >
            全部 · {(stats.total || total || 0).toLocaleString()}
          </ShadcnButton>
          {allDyn.map((d) => (
            <ShadcnButton unstyled type="button"
              key={d.name}
              className={
                dynasty === d.name
                  ? "chip chip-vermilion"
                  : `chip chip-dyn chip-dyn-${dynClass(d.name)}`
              }
              style={{ cursor: "pointer" }}
              aria-pressed={dynasty === d.name}
              onClick={() => setFilter({ dynasty: d.name, history: "" })}
            >
              {d.icon ? d.icon + " " : ""}
              {d.name} · {d.count}
            </ShadcnButton>
          ))}
        </div>
      </div>

      {/* 当前朝代的史书 / 典籍二级细分 */}
      {selDynObj && selDynObj.histories && selDynObj.histories.length > 1 ? (
        <div
          className="xuanshi-facet-row"
          style={{
            gridTemplateColumns: "auto 1fr",
            marginBottom: 14,
            paddingLeft: 10,
            borderLeft: "2px solid var(--line-soft)",
          }}
        >
          <span className="xuanshi-facet-key" style={{ textAlign: "left", paddingTop: 5 }}>
            {isYezai ? "典籍" : "史书"}
          </span>
          <div className="xuanshi-facet-chips">
            <ShadcnButton unstyled type="button"
              className={`chip${!history ? " chip-jade" : ""}`}
              style={{ cursor: "pointer" }}
              aria-pressed={!history}
              onClick={() => setFilter({ history: "" })}
            >
              全部 · {selDynObj.count}
            </ShadcnButton>
            {selDynObj.histories.slice(0, subCap).map((h: any) => (
              <ShadcnButton unstyled type="button"
                key={h.name}
                className={`chip${history === h.name ? " chip-jade" : ""}`}
                style={{ cursor: "pointer" }}
                aria-pressed={history === h.name}
                onClick={() => setFilter({ history: h.name })}
              >
                《{h.name}》· {h.count}
              </ShadcnButton>
            ))}
            {selDynObj.histories.length > subCap ? (
              <span className="xuanshi-stat-sub">
                …等 {selDynObj.histories.length} 部(用搜索框检索其余)
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* 搜索框 */}
      <div style={{ margin: "14px 0", display: "flex", gap: 8, maxWidth: 520 }}>
        <ShadcnInput unstyled
          type="text"
          className="input"
          placeholder="搜索标题、原文、白话译文、人物、术类…" aria-label="搜索玄学事件"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              setFilter({ q: searchInput });
            }
          }}
          style={{ flex: 1 }}
        />
        <ShadcnButton unstyled
          type="button"
          className="xuanshi-btn is-primary"
          onClick={() => setFilter({ q: searchInput })}
        >
          搜索
        </ShadcnButton>
        {searchInput ? (
          <ShadcnButton unstyled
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

      {/* 计数 + 密度切换 + 页码 */}
      <div className="xuanshi-evbar">
        <span className="xuanshi-stat-sub" style={{ fontSize: 12.5 }}>
          共 <b style={{ color: "var(--ink)" }}>{(total || 0).toLocaleString()}</b> 条 ·{" "}
          <b style={{ color: "var(--ink)" }}>{tradition}玄学</b>
          {dynasty ? (
            <>
              {" "}
              · {isYezai ? "语料「" : "朝代「"}
              <b style={{ color: "var(--ink)" }}>{dynasty}</b>」
            </>
          ) : null}
          {history ? (
            <>
              {" "}
              · {isYezai ? "典籍《" : "史书《"}
              <b style={{ color: "var(--ink)" }}>{history}</b>》
            </>
          ) : null}
          {q ? (
            <>
              {" "}
              · 搜索「<b style={{ color: "var(--ink)" }}>{q}</b>」
            </>
          ) : null}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="xuanshi-density">
            <ShadcnButton unstyled type="button"
              className={`xuanshi-density-btn${density === "compact" ? " is-active" : ""}`}
              title="密:仅标题与朝代"
              aria-pressed={density === "compact"}
              onClick={() => handleDensityChange("compact")}
            >
              密
            </ShadcnButton>
            <ShadcnButton unstyled type="button"
              className={`xuanshi-density-btn${density === "medium" ? " is-active" : ""}`}
              title="中:含两行白话摘要"
              aria-pressed={density === "medium"}
              onClick={() => handleDensityChange("medium")}
            >
              中
            </ShadcnButton>
            <ShadcnButton unstyled type="button"
              className={`xuanshi-density-btn${density === "spacious" ? " is-active" : ""}`}
              title="摘:白话译文完整展开"
              aria-pressed={density === "spacious"}
              onClick={() => handleDensityChange("spacious")}
            >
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

      {/* 事件列表 (密度感知) */}
      {loading ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>检索事件中…</span>
        </div>
      ) : err ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <div style={{ color: "var(--vermilion)", marginBottom: 8 }}>载入失败: {err}</div>
          <ShadcnButton unstyled type="button"
            className="xuanshi-link"
            onClick={() => load(tradition, dynasty, history, q, page)}
          >
            重试
          </ShadcnButton>
        </div>
      ) : !items.length ? (
        <div className="xuanshi-center" style={{ padding: "48px 0", color: "var(--ink-muted)" }}>
          未找到符合条件的事件
        </div>
      ) : (
        <div className={`xuanshi-evlist is-${density}`}>
          {items.map((e) => (
            <div
              className="xuanshi-evrow"
              key={e.event_id}
              onClick={() => openDetail(e.event_id)}
            >
              <div className="xuanshi-evrow-chips">
                {e.dynasty ? (
                  <span className={`chip chip-dyn chip-dyn-${dynClass(e.dynasty)}`}>
                    {e.dynasty}
                  </span>
                ) : null}
                {e.history ? (
                  <span className="xuanshi-chip is-ink">
                    《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                  </span>
                ) : null}
                {e.period ? <span className="xuanshi-chip">{e.period}</span> : null}
                {splitList(e.techniques)[0] ? (
                  <span className="xuanshi-chip is-jade">{splitList(e.techniques)[0]}</span>
                ) : null}
                {e.evidence === "高" ? (
                  <span className="xuanshi-chip is-gold">高证据</span>
                ) : null}
                <span className="xuanshi-evrow-id">{e.event_id}</span>
              </div>
              <div className="xuanshi-evrow-title">
                <span className="xuanshi-evrow-dot" aria-hidden="true" />
                <ShadcnButton unstyled type="button" className="xuanshi-event-title-action" onClick={(event) => {
                  event.stopPropagation();
                  openDetail(e.event_id);
                }}>
                  {e.title || "—"}
                </ShadcnButton>
                {e.history ? (
                  <span className="xuanshi-evrow-src">
                    《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                  </span>
                ) : null}
              </div>
              {e.modern_text || e.original_text ? (
                <p className={`xuanshi-evrow-sum${e.modern_text ? '' : ' horosa-script-classic'}`}>
                  {e.modern_text
                    ? collapseSoftBreaks(e.modern_text)
                    : `${(e.original_text || "").slice(0, 200)}…`}
                </p>
              ) : null}
              {resolveChartDate(e) ? (
                <div style={{ marginTop: 8, display: "flex", justifyContent: "flex-end" }}>
                  <ShadcnButton unstyled
                    type="button"
                    className="xuanshi-btn is-primary"
                    style={{ fontSize: 11, padding: "3px 8px" }}
                    onClick={(evBtn) => {
                      evBtn.stopPropagation();
                      if (onChartLink) {
                        onChartLink(e, "astrochart");
                        return;
                      }
                      const prof = convertEventToProfile(e);
                      if (prof && onImportProfile) onImportProfile(prof, `事件·${e.title}`);
                    }}
                  >
                    以此事件排盘 ↗
                  </ShadcnButton>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {renderPager()}
    </div>
  );
};

export default XuanShiEvents;
