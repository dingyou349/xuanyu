import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MotionCollapse, MotionSharedPill } from "@/components/motion/MotionPrimitives";
import { ArrowRight, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";
import React, { useState } from "react";
import {
  formatCount,
  type CoreBundle,
  type DailyPickResponse,
  type FigureItem,
  type XuanShiCounts,
  type XuanShiSummary,
  type XuanxueEventItem,
} from "./dataService";
import { XuanShiDailyBento } from "./XuanShiDailyBento";
import { XuanShiDynastyPulse } from "./XuanShiDynastyPulse";
import XuanShiFacetSearch, { FACET_PRESET_EXAMPLES, type FacetSelection } from "./XuanShiFacetSearch";
import { XuanShiOverviewTools, type CollectionMetric } from "./XuanShiOverviewTools";
import { XuanShiOverviewSkeleton } from "./XuanShiSkeleton";
import type { SubpageKey } from "./xuanshiNavConfig";

export interface XuanShiOverviewProps {
  summary: XuanShiSummary | null;
  summaryLoading: boolean;
  summaryErr: string;
  coreBundle: CoreBundle;
  dailyPick?: DailyPickResponse | null;
  featuredEvents: XuanxueEventItem[];
  figuresTop: FigureItem[];
  searchTradition: string;
  onReloadSummary: () => void;
  onSetSubpage: (key: SubpageKey) => void;
  onFacetSearch: (sel: Partial<FacetSelection>) => void;
  onOpenEvent: (id: string) => void;
  onOpenFigure: (slug: string) => void;
  onOpenBookmark?: (kind: string, ref: string | number) => void;
}

export const XuanShiOverview: React.FC<XuanShiOverviewProps> = ({
  summary,
  summaryLoading,
  summaryErr,
  coreBundle,
  dailyPick,
  featuredEvents,
  figuresTop,
  searchTradition,
  onReloadSummary,
  onSetSubpage,
  onFacetSearch,
  onOpenEvent,
  onOpenFigure,
  onOpenBookmark,
}) => {
  const [quickQ, setQuickQ] = useState("");
  const [quickTradition, setQuickTradition] = useState<string>(searchTradition || "正史");
  const [advancedOpen, setAdvancedOpen] = useState(false);

  if (summaryLoading && !summary && !featuredEvents.length) {
    return <XuanShiOverviewSkeleton />;
  }
  if (summaryErr && !summary) {
    return (
      <div className="xuanshi-ov-error">
        <p className="xuanshi-ov-error-text">总览数据加载失败，请稍后重试</p>
        <Button variant="ghost" size="sm" type="button" className="xuanshi-link h-auto p-0" onClick={onReloadSummary}>
          重试
        </Button>
      </div>
    );
  }

  const c: Partial<XuanShiCounts> = summary?.counts || coreBundle.summary?.counts || {};
  const trad: Record<string, number> =
    summary?.events_by_tradition || coreBundle.summary?.events_by_tradition || {};
  const ed: Record<string, number | null> = summary?.editorial || {};
  const histCount = (summary?.event_facets?.histories || []).length || c.histories_count || undefined;
  const dynastyCounts = summary?.event_facets?.dynasties || coreBundle.summary?.event_facets?.dynasties || [];

  const collection: CollectionMetric[] = [
    {
      num: trad["正史"],
      label: "正史玄学",
      unit: "条实录",
      onClick: () => onFacetSearch({ tradition: "正史" }),
    },
    {
      num: trad["野载"],
      label: "野载玄学",
      unit: "条轶闻",
      onClick: () => onFacetSearch({ tradition: "野载" }),
    },
    {
      num: histCount,
      label: "索引古籍",
      unit: "部典藏",
      onClick: () => onSetSubpage("search"),
    },
    {
      num: ed.figures_total ?? c.figures_total,
      label: "名家列传",
      unit: "位方家",
      onClick: () => onSetSubpage("figures"),
    },
    {
      num: c.celestial_events,
      label: "天象记录",
      unit: "次观象",
      onClick: () => onSetSubpage("celestial"),
    },
  ];

  const feat = featuredEvents.length > 0 ? featuredEvents : (coreBundle.featured_events || []).slice(0, 6);
  const figs = figuresTop.length > 0 ? figuresTop : (coreBundle.top_figures || []).slice(0, 6);
  const dailyCelestial =
    dailyPick?.celestial || (coreBundle.featured_celestial && coreBundle.featured_celestial[0]) || null;
  const dailyFigure = dailyPick?.figure || figs[0] || null;

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onFacetSearch({ tradition: quickTradition, q: quickQ.trim() });
  };

  return (
    <div className="xuanshi-overview-root">
      <header className="xuanshi-ov-hero">
        <div className="xuanshi-ov-hero-copy">
          <p className="xuanshi-ov-hero-kicker">历代术数与观象大典</p>
          <h1 className="xuanshi-ov-hero-title">中国玄学史</h1>
          <p className="xuanshi-ov-hero-lead">卜筮 · 占梦 · 相术 · 道术 · 风水 · 天象</p>
        </div>
      </header>

      <section className="xuanshi-ov-spotlight-wrap" aria-labelledby="xuanshi-ov-spotlight-heading">
        <h2 id="xuanshi-ov-spotlight-heading" className="sr-only">
          多维检索大典
        </h2>
        <form className="xuanshi-ov-spotlight" onSubmit={handleQuickSubmit}>
          <div className="xuanshi-ov-trad-seg" role="group" aria-label="切换史料传统">
            {[
              { key: "正史", label: "正史", count: trad["正史"] },
              { key: "野载", label: "野载", count: trad["野载"] },
            ].map((item) => {
              const active = quickTradition === item.key;
              return (
                <Button
                  variant="ghost"
                  size="xs"
                  motionPreset="none"
                  type="button"
                  key={item.key}
                  className={`xuanshi-ov-trad-btn xuanshi-ios-seg-btn relative isolate h-auto rounded-full border-0 bg-transparent shadow-none aria-pressed:bg-transparent aria-pressed:shadow-none hover:border-transparent ${
                    active
                      ? "is-active font-semibold text-xy-accent hover:bg-transparent hover:text-xy-accent"
                      : "text-xy-text-secondary hover:bg-xy-text/[0.045] hover:text-xy-text"
                  }`}
                  aria-pressed={active}
                  onClick={() => setQuickTradition(item.key)}
                >
                  {active && <MotionSharedPill layoutId="xuanshi-ov-trad-pill" className="xuanshi-ios-seg-thumb" />}
                  <span>{item.label}</span>
                  <span className="xuanshi-ov-trad-num">{formatCount(item.count)}</span>
                </Button>
              );
            })}
          </div>

          <span className="xuanshi-ov-spotlight-div" aria-hidden="true" />

          <div className="xuanshi-ov-spotlight-field">
            <Search className="xuanshi-ov-search-ico" aria-hidden="true" />
            <Input
              type="text"
              className="xuanshi-ov-search-input h-9 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
              placeholder="搜人物、术数、古籍或天象…"
              aria-label="玄学史快捷检索"
              value={quickQ}
              autoComplete="off"
              onChange={(e) => setQuickQ(e.target.value)}
            />
            {quickQ ? (
              <Button
                variant="ghost"
                size="icon-xs"
                motionPreset="press"
                type="button"
                className="xuanshi-ov-clear-q size-6 rounded-full"
                aria-label="清空检索词"
                onClick={() => setQuickQ("")}
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>

          <div className="xuanshi-ov-spotlight-actions">
            <Button
              variant="default"
              size="sm"
              motionPreset="press"
              type="submit"
              className="xuanshi-ov-search-submit rounded-full"
            >
              检索
            </Button>
            <Button
              variant="secondary"
              size="sm"
              motionPreset="press"
              type="button"
              className={`xuanshi-ov-filter-toggle rounded-full${advancedOpen ? " is-open" : ""}`}
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((v) => !v)}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span>{advancedOpen ? "收起" : "筛选"}</span>
            </Button>
          </div>
        </form>

        <div className="xuanshi-ov-presets">
          <span className="xuanshi-ov-presets-label">快捷探寻</span>
          {FACET_PRESET_EXAMPLES.map((ex) => (
            <Button
              variant="ghost"
              size="xs"
              motionPreset="press"
              type="button"
              key={ex.label}
              className="xuanshi-ov-preset-chip h-auto rounded-full font-normal"
              onClick={() => onFacetSearch(ex.cfg)}
            >
              {ex.label}
            </Button>
          ))}
        </div>

        <MotionCollapse open={advancedOpen}>
          <div className="xuanshi-ov-facet-drawer">
            <XuanShiFacetSearch
              tradition={quickTradition}
              q={quickQ}
              defaultOpenGroups={["dynasty"]}
              compactHeader
              hideTraditionToggle
              onSearch={onFacetSearch}
            />
          </div>
        </MotionCollapse>
      </section>

      <XuanShiDailyBento
        dailyPick={dailyPick}
        fallbackPicks={coreBundle.daily_picks}
        leadEvent={feat[0]}
        celestial={dailyCelestial}
        figure={dailyFigure}
        onOpenEvent={onOpenEvent}
        onOpenFigure={onOpenFigure}
        onOpenBookmark={onOpenBookmark}
        onSetSubpage={onSetSubpage}
      />

      <XuanShiDynastyPulse
        dynastyCounts={dynastyCounts}
        onSelectDynasty={(dyn) => onFacetSearch({ tradition: "正史", dynasty: [dyn] })}
        onOpenTimeline={onSetSubpage}
      />

      <div className="xuanshi-ov-editorial-split">
        <section className="xuanshi-ov-col" aria-label="玄典甄选">
          <div className="xuanshi-ov-sec-head">
            <div className="xuanshi-ov-sec-title-wrap">
              <h2 className="xuanshi-ov-sec-title">玄典甄选</h2>
              <span className="xuanshi-ov-sec-sub">正史典范条目的白话与原文对照</span>
            </div>
            <Button
              variant="ghost"
              size="xs"
              motionPreset="press"
              type="button"
              className="xuanshi-ov-sec-link h-auto rounded-full px-2.5 py-1"
              aria-label="浏览玄学万象"
              onClick={() => onSetSubpage("events")}
            >
              <span>全部万象</span>
              <ArrowRight className="size-3" aria-hidden="true" />
            </Button>
          </div>

          <ul className="xuanshi-ov-grouped-list">
            {feat.slice(0, 6).map((e, idx) => {
              const firstTech = e.techniques ? String(e.techniques).split(/[;,、，]/)[0] : "";
              const excerpt = e.outcome || e.procedure || e.trigger || e.modern_text || "";
              return (
                <li key={e.event_id} className="xuanshi-ov-list-item">
                  <Button
                    variant="ghost"
                    motionPreset="press"
                    type="button"
                    className="xuanshi-ov-list-row h-auto w-full items-start justify-start rounded-none border-0 px-[18px] py-[15px] text-left font-normal whitespace-normal hover:border-transparent hover:bg-xy-text/[0.035]"
                    onClick={() => onOpenEvent(e.event_id)}
                  >
                    <span className="xuanshi-ov-list-idx" aria-hidden="true">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="xuanshi-ov-list-main">
                      <span className="xuanshi-ov-list-top">
                        <span className="xuanshi-ov-list-title">{e.title}</span>
                        {e.history ? (
                          <span className="xuanshi-ov-list-book">
                            《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                          </span>
                        ) : null}
                      </span>
                      {excerpt ? <span className="xuanshi-ov-list-excerpt">{excerpt}</span> : null}
                      <span className="xuanshi-ov-list-tags">
                        {e.dynasty ? <span className="xuanshi-ov-tag is-dyn">{e.dynasty}</span> : null}
                        {firstTech ? <span className="xuanshi-ov-tag is-tech">{firstTech}</span> : null}
                      </span>
                    </span>
                    <ChevronRight className="xuanshi-ov-list-chev" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="xuanshi-ov-col" aria-label="人物列传精选">
          <div className="xuanshi-ov-sec-head">
            <div className="xuanshi-ov-sec-title-wrap">
              <h2 className="xuanshi-ov-sec-title">人物列传</h2>
              <span className="xuanshi-ov-sec-sub">历代方士、太史与易学宗师</span>
            </div>
            <Button
              variant="ghost"
              size="xs"
              motionPreset="press"
              type="button"
              className="xuanshi-ov-sec-link h-auto rounded-full px-2.5 py-1"
              onClick={() => onSetSubpage("figures")}
            >
              <span>全部列传</span>
              <ArrowRight className="size-3" aria-hidden="true" />
            </Button>
          </div>

          <div className="xuanshi-ov-figure-grid">
            {figs.slice(0, 6).map((f) => (
              <Button
                variant="ghost"
                motionPreset="none"
                type="button"
                data-slot="glass-card"
                className="xy-ios-glass-card xuanshi-ov-figure-card xuanshi-action-card h-auto w-full flex-col items-stretch justify-start gap-2.5 rounded-[20px] border-[0.5px] border-[var(--xuanshi-card-border)] bg-[var(--xuanshi-card-bg)] p-4 text-left font-normal whitespace-normal text-xy-text hover:border-[var(--xuanshi-card-border-hover)] hover:bg-[var(--xuanshi-card-bg-hover)] hover:text-xy-text"
                key={f.slug || f.id || f.name}
                onClick={() => onOpenFigure(f.slug || f.name)}
              >
                <span className="xuanshi-ov-fig-head">
                  <span
                    className={`xuanshi-fig-seal xuanshi-ov-fig-seal${(f.name || "").length >= 3 ? " is-long" : ""}`}
                    aria-hidden="true"
                  >
                    {f.name}
                  </span>
                  <span className="xuanshi-ov-fig-id">
                    <span className="xuanshi-ov-fig-name">{f.name}</span>
                    {f.dynasty ? <span className="xuanshi-ov-fig-dyn">{f.dynasty}</span> : null}
                  </span>
                  <ChevronRight className="xuanshi-ov-fig-chev" aria-hidden="true" />
                </span>
                {f.one_liner ? <span className="xuanshi-ov-fig-liner">{f.one_liner}</span> : null}
              </Button>
            ))}
          </div>
        </aside>
      </div>

      <XuanShiOverviewTools
        celestialCount={c.celestial_events}
        collection={collection}
        onSetSubpage={onSetSubpage}
        onFacetSearch={onFacetSearch}
      />
    </div>
  );
};
