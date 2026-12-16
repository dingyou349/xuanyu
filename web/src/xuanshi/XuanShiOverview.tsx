import { Button as ShadcnButton } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import React from "react";
import { Button } from "../components/ui/button";
import {
  formatCount,
  type CoreBundle,
  type FigureItem,
  type XuanShiCounts,
  type XuanShiSummary,
  type XuanxueEventItem,
} from "./dataService";
import XuanShiFacetSearch, { type FacetSelection } from "./XuanShiFacetSearch";
import type { SubpageKey } from "./xuanshiNavConfig";

export interface XuanShiOverviewProps {
  summary: XuanShiSummary | null;
  summaryLoading: boolean;
  summaryErr: string;
  coreBundle: CoreBundle;
  featuredEvents: XuanxueEventItem[];
  figuresTop: FigureItem[];
  searchTradition: string;
  onReloadSummary: () => void;
  onSetSubpage: (key: SubpageKey) => void;
  onFacetSearch: (sel: Partial<FacetSelection>) => void;
  onOpenEvent: (id: string) => void;
  onOpenFigure: (slug: string) => void;
}

const TOOL_CARDS: Array<{ key: SubpageKey; name: string; sub: string }> = [
  { key: "celestial", name: "星象大典", sub: "27K 天象事件" },
  { key: "timeline", name: "朝代时间轴", sub: "三千年事件分布" },
  { key: "micro", name: "天象微年表", sub: "逐年逐旬观象" },
  { key: "map", name: "地理地图", sub: "分野与地脉" },
  { key: "persons", name: "人物关系图", sub: "史料共现网络" },
];

export const XuanShiOverview: React.FC<XuanShiOverviewProps> = ({
  summary,
  summaryLoading,
  summaryErr,
  coreBundle,
  featuredEvents,
  figuresTop,
  searchTradition,
  onReloadSummary,
  onSetSubpage,
  onFacetSearch,
  onOpenEvent,
  onOpenFigure,
}) => {
  if (summaryLoading && !summary && !featuredEvents.length) {
    return (
      <div className="xuanshi-center" style={{ padding: "64px 0" }}>
        <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>载入玄学史…</span>
      </div>
    );
  }
  if (summaryErr && !summary) {
    return (
      <div className="xuanshi-center" style={{ padding: "64px 0" }}>
        <div style={{ color: "var(--vermilion)", marginBottom: 8, fontSize: 14 }}>
          总览数据加载失败，请稍后重试
        </div>
        <ShadcnButton
          unstyled
          type="button"
          className="xuanshi-link"
          onClick={onReloadSummary}
          style={{ cursor: "pointer" }}
        >
          重试
        </ShadcnButton>
      </div>
    );
  }

  // 计数一律取自真实 summary/coreBundle（含离线兜底包的真实计数）；取不到即由 formatCount 显「—」。
  const c: Partial<XuanShiCounts> = summary?.counts || coreBundle.summary?.counts || {};
  const trad: Record<string, number> =
    summary?.events_by_tradition || coreBundle.summary?.events_by_tradition || {};
  const ed: Record<string, number | null> = summary?.editorial || {};
  const histCount =
    (summary?.event_facets?.histories || []).length ||
    c.histories_count ||
    undefined;

  const collection = [
    { num: trad["正史"], label: "正史玄学" },
    { num: trad["野载"], label: "野载玄学" },
    { num: histCount, label: "索引古籍" },
    { num: ed.figures_total, label: "名家列传" },
    { num: c.celestial_events, label: "天象记录" },
  ];

  const feat = featuredEvents.length > 0 ? featuredEvents : (coreBundle.featured_events || []).slice(0, 6);
  const figs = figuresTop.length > 0 ? figuresTop : (coreBundle.top_figures || []).slice(0, 6);

  return (
    <div>
      <header className="xuanshi-overview-head">
        <div>
          <h1 className="xuanshi-display is-hero">中国玄学史</h1>
          <p className="xuanshi-overview-lead">卜筮 · 占梦 · 相术 · 道术 · 风水 · 天象</p>
        </div>
        <div className="xuanshi-overview-actions">
          <Button type="button" size="field" aria-label="浏览玄学万象" onClick={() => onSetSubpage("events")}>
            玄学万象 <ArrowRight aria-hidden="true" />
          </Button>
          <Button type="button" size="field" variant="outline" aria-label="查看星象大典" onClick={() => onSetSubpage("celestial")}>
            星象大典
          </Button>
          <Button type="button" size="field" variant="outline" onClick={() => onSetSubpage("figures")}>
            名家列传
          </Button>
        </div>
      </header>

      <section className="xuanshi-card xuanshi-overview-search" aria-label="多维检索大典">
        <div className="xuanshi-eyebrow">多维检索大典</div>
        <XuanShiFacetSearch onSearch={onFacetSearch} tradition={searchTradition || "正史"} />
      </section>

      <div className="xuanshi-home-taster">
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              marginBottom: 14,
            }}
          >
            <h2 className="xuanshi-display is-h2" style={{ margin: 0 }}>
              玄典甄选
            </h2>
            <ShadcnButton
              unstyled
              type="button"
              className="xuanshi-link"
              style={{ cursor: "pointer" }}
              onClick={() => onSetSubpage("events")}
            >
              看更多 →
            </ShadcnButton>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
              gap: 14,
            }}
          >
            {feat.slice(0, 6).map((e) => (
              <ShadcnButton
                unstyled
                type="button"
                className="xuanshi-card is-link xuanshi-action-card"
                key={e.event_id}
                onClick={() => onOpenEvent(e.event_id)}
              >
                <span
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 6,
                    flexWrap: "wrap",
                    marginBottom: 8,
                  }}
                >
                  {e.dynasty ? <span className="xuanshi-chip is-ink">{e.dynasty}</span> : null}
                  {e.techniques ? (
                    <span className="xuanshi-chip is-jade">
                      {String(e.techniques).split(/[;,、，]/)[0]}
                    </span>
                  ) : null}
                  {e.history ? (
                    <span className="xuanshi-stat-sub" style={{ marginLeft: "auto", fontSize: 10 }}>
                      《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                    </span>
                  ) : null}
                </span>
                <span className="xuanshi-display is-h2" style={{ display: "block", fontSize: 15, lineHeight: 1.4 }}>
                  {e.title}
                </span>
                <span
                  className="xuanshi-stat-sub"
                  style={{
                    marginTop: 8,
                    fontSize: 12,
                    lineHeight: 1.6,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {e.outcome || e.procedure || e.trigger || e.modern_text || ""}
                </span>
              </ShadcnButton>
            ))}
          </div>
        </div>

        <aside>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              marginBottom: 14,
            }}
          >
            <h2 className="xuanshi-display is-h2" style={{ margin: 0 }}>
              玄学名家
            </h2>
            <ShadcnButton
              unstyled
              type="button"
              className="xuanshi-link"
              style={{ cursor: "pointer" }}
              onClick={() => onSetSubpage("figures")}
            >
              全部 →
            </ShadcnButton>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
            {figs.slice(0, 6).map((f) => (
              <ShadcnButton
                unstyled
                type="button"
                className="xuanshi-card is-link xuanshi-action-card"
                key={f.slug || f.id || f.name}
                style={{ padding: 14 }}
                onClick={() => onOpenFigure(f.slug || f.name)}
              >
                <span style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                  <span
                    className="xuanshi-fig-seal"
                    style={{
                      width: 40,
                      height: 40,
                      flex: "0 0 40px",
                      fontSize: (f.name || "").length >= 3 ? 12 : 15,
                    }}
                  >
                    {f.name}
                  </span>
                  <span style={{ display: "block", minWidth: 0 }}>
                    <span className="xuanshi-display" style={{ display: "block", fontSize: 14, color: "var(--ink)" }}>
                      {f.name}
                    </span>
                    {f.dynasty ? (
                      <span className="xuanshi-stat-sub" style={{ display: "block", fontSize: 10, marginTop: 1 }}>
                        {f.dynasty}
                      </span>
                    ) : null}
                  </span>
                </span>
                {f.one_liner ? (
                  <span
                    className="xuanshi-stat-sub"
                    style={{
                      fontSize: 11,
                      marginTop: 8,
                      lineHeight: 1.5,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {f.one_liner}
                  </span>
                ) : null}
              </ShadcnButton>
            ))}
          </div>
        </aside>
      </div>

      <h2 className="xuanshi-display is-h2" style={{ marginTop: 36 }}>
        图谱工具
      </h2>
      <div className="xuanshi-tool-grid">
        {TOOL_CARDS.map((t) => (
          <ShadcnButton
            unstyled
            type="button"
            className="xuanshi-tool-card xuanshi-action-card"
            key={t.key}
            onClick={() => onSetSubpage(t.key)}
          >
            <span className="xuanshi-tool-name">{t.name}</span>
            <span className="xuanshi-tool-sub">{t.sub}</span>
          </ShadcnButton>
        ))}
      </div>

      <h2 className="xuanshi-display is-h2" style={{ marginTop: 36 }}>
        馆藏
      </h2>
      <div className="xuanshi-collection">
        {collection.map((s) => (
          <div className="xuanshi-coll-cell" key={s.label}>
            <div className="xuanshi-coll-num">{formatCount(s.num)}</div>
            <div className="xuanshi-coll-label">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
