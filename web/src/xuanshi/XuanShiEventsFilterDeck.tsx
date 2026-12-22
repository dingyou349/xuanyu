import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { MotionCollapse, MotionDirectionalSwap, MotionSharedPill } from "@/components/motion/MotionPrimitives";
import { Search, SlidersHorizontal, X } from "lucide-react";
import React, { memo } from "react";
import {
  formatCount,
  type XuanShiEventsMetaDynasty,
} from "./dataService";
import { dynClass } from "./xuanshiDynClass";
import { XuanShiHorizontalChipRail, type HorizontalChipOption } from "./XuanShiHorizontalChipRail";
import { XuanShiMobileFilterSheet } from "./XuanShiMobileFilterSheet";

const SEG_BTN_BASE =
  "xuanshi-ios-seg-btn relative isolate h-auto rounded-full border-0 bg-transparent shadow-none aria-pressed:bg-transparent aria-pressed:shadow-none hover:border-transparent";
const SEG_BTN_ACTIVE =
  "is-active font-semibold text-xy-accent hover:bg-transparent hover:text-xy-accent";
const SEG_BTN_IDLE =
  "text-xy-text-secondary hover:bg-xy-text/[0.045] hover:text-xy-text";

export interface XuanShiEventsFilterDeckProps {
  tradition: string;
  isYezai: boolean;
  tabs: Array<{ key: string; label: string; count?: number }>;
  allDyn: XuanShiEventsMetaDynasty[];
  selDynObj?: XuanShiEventsMetaDynasty;
  dynasty: string;
  dynastyDirection?: -1 | 0 | 1;
  history: string;
  searchInput: string;
  statsTotal: number;
  listTotal: number;
  activeFilterCount: number;
  phone: boolean;
  hasDetail: boolean;
  splitFiltersOpen: boolean;
  onSearchInputChange: (value: string) => void;
  onFilter: (patch: { tradition?: string; dynasty?: string; history?: string; q?: string }) => void;
  onPrefetchTradition?: (tradition: string) => void;
  onPrefetchDynasty?: (dynasty: string) => void;
  onPrefetchHistory?: (history: string) => void;
  onToggleSplitFilters: () => void;
}

export const XuanShiEventsFilterDeck: React.FC<XuanShiEventsFilterDeckProps> = memo(({
  tradition,
  isYezai,
  tabs,
  allDyn,
  selDynObj,
  dynasty,
  history,
  searchInput,
  statsTotal,
  listTotal,
  activeFilterCount,
  phone,
  hasDetail,
  splitFiltersOpen,
  onSearchInputChange,
  onFilter,
  onPrefetchTradition,
  onPrefetchDynasty,
  onPrefetchHistory,
  onToggleSplitFilters,
}) => {
  const subCap = isYezai ? 40 : 999;
  const showDesktopFacets = !phone && (!hasDetail || splitFiltersOpen);
  const dynastyGroupLabel = isYezai ? "语料分类" : "朝代游历";
  const subGroupLabel = isYezai ? "典籍" : "史书";

  const dynastyOptions: HorizontalChipOption[] = [
    {
      value: "",
      label: `全部 · ${(statsTotal || listTotal || 0).toLocaleString()}`,
      activeClassName: "chip-vermilion",
    },
    ...allDyn.map((d) => ({
      value: d.name,
      label: `${d.icon ? `${d.icon} ` : ""}${d.name} · ${d.count}`,
      idleClassName: `chip-dyn chip-dyn-${dynClass(d.name)}`,
      activeClassName: "chip-vermilion",
    })),
  ];

  const subHistories = selDynObj?.histories ?? [];
  const hasSubRow = Boolean(selDynObj && subHistories.length > 0);
  const hasMultipleHistories = subHistories.length > 1;

  const historyOptions: HorizontalChipOption[] = selDynObj && hasMultipleHistories
    ? [
        {
          value: "",
          label: `全部 · ${selDynObj.count}`,
          activeClassName: "chip-jade",
        },
        ...subHistories.slice(0, subCap).map((h) => ({
          value: h.name,
          label: `《${h.name}》· ${h.count}`,
          activeClassName: "chip-jade",
        })),
      ]
    : [];

  const subContent = selDynObj && hasSubRow ? (
    hasMultipleHistories ? (
      <XuanShiHorizontalChipRail
        ariaLabel={`${selDynObj.name}${subGroupLabel}`}
        options={historyOptions}
        value={history}
        onSelect={(nextHist) => onFilter({ history: nextHist })}
        onPrefetch={onPrefetchHistory}
        trailingNote={
          subHistories.length > subCap ? (
            <span className="xuanshi-stat-sub">…等 {subHistories.length} 部（可用搜索框检索其余）</span>
          ) : null
        }
      />
    ) : (
      <div className="xuanshi-ev-sub-single">
        <span className="xuanshi-ev-sub-badge">
          《{subHistories[0]!.name}》· {subHistories[0]!.count}
        </span>
        <span className="xuanshi-ev-sub-hint">
          {isYezai ? "本类核心典籍" : "本朝收录正史"}
        </span>
      </div>
    )
  ) : null;

  const facetControls = (
    <div className="xuanshi-ev-facets">
      <div className="xuanshi-ev-facet-block">
        <div className="xuanshi-ev-facet-row">
          <span className="xuanshi-ev-facet-key">{dynastyGroupLabel}</span>
          <XuanShiHorizontalChipRail
            ariaLabel={dynastyGroupLabel}
            options={dynastyOptions}
            value={dynasty}
            onSelect={(nextDyn) => onFilter({ dynasty: nextDyn, history: "" })}
            onPrefetch={onPrefetchDynasty}
          />
        </div>
      </div>

      {phone ? (
        selDynObj && hasSubRow ? (
          <div className="xuanshi-ev-facet-row is-sub">
            <span className="xuanshi-ev-facet-key">{subGroupLabel}</span>
            <div className="xuanshi-ev-sub-swap">{subContent}</div>
          </div>
        ) : null
      ) : (
        <MotionCollapse open={hasSubRow}>
          {selDynObj && hasSubRow ? (
            <div className="xuanshi-ev-facet-row is-sub">
              <span className="xuanshi-ev-facet-key">{subGroupLabel}</span>
              <MotionDirectionalSwap
                contentKey={selDynObj.name}
                direction={0}
                distance={0}
                feel="snappy"
                className="xuanshi-ev-sub-swap"
              >
                {subContent}
              </MotionDirectionalSwap>
            </div>
          ) : null}
        </MotionCollapse>
      )}
    </div>
  );

  return (
    <section className="xuanshi-ev-deck" aria-label="玄学万象筛选栏">
      <div className="xuanshi-ev-deck-head">
        <div className="xuanshi-trad-tabs xuanshi-ev-trad-seg" role="group" aria-label="切换史料传统">
          {tabs.map((t) => {
            const active = tradition === t.key;
            return (
              <ShadcnButton
                variant="ghost"
                size="sm"
                motionPreset="none"
                type="button"
                key={t.key}
                className={`xuanshi-trad-tab ${SEG_BTN_BASE} ${active ? SEG_BTN_ACTIVE : SEG_BTN_IDLE}`}
                aria-pressed={active}
                onPointerEnter={() => onPrefetchTradition?.(t.key)}
                onFocus={() => onPrefetchTradition?.(t.key)}
                onClick={() => onFilter({ tradition: t.key })}
              >
                {active && (
                  <MotionSharedPill
                    layoutId="xuanshi-ev-trad-pill"
                    layoutDependency={tradition}
                    className="xuanshi-ios-seg-thumb"
                  />
                )}
                {t.label} <span className="xuanshi-trad-n">{formatCount(t.count)}</span>
              </ShadcnButton>
            );
          })}
        </div>
        <span className="xuanshi-ev-trad-note">
          {isYezai ? "志怪 · 笔记 · 野史 · 道经 · 释藏 · 占书" : "二十四史天象与方术"}
        </span>
      </div>

      <div className="xuanshi-ev-search-row">
        <div className="xuanshi-ov-search-field">
          <Search className="xuanshi-ov-search-ico" aria-hidden="true" />
          <ShadcnInput
            type="text"
            className="xuanshi-ov-search-input h-9 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            placeholder="搜索标题、原文、白话译文、人物、术类…"
            aria-label="搜索玄学事件"
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === "Enter") onFilter({ q: searchInput });
            }}
          />
          {searchInput ? (
            <ShadcnButton
              variant="ghost"
              size="icon-xs"
              motionPreset="press"
              type="button"
              aria-label="清空搜索"
              className="size-6 rounded-full text-xy-text-muted"
              onClick={() => {
                onSearchInputChange("");
                onFilter({ q: "" });
              }}
            >
              <X className="size-3.5" aria-hidden="true" />
            </ShadcnButton>
          ) : null}
        </div>
        <ShadcnButton
          variant="default"
          size="sm"
          motionPreset="press"
          type="button"
          className="xuanshi-ov-search-submit rounded-[14px]"
          onClick={() => onFilter({ q: searchInput })}
        >
          搜索
        </ShadcnButton>
        {!phone && hasDetail && (
          <ShadcnButton
            variant="outline"
            size="sm"
            motionPreset="press"
            type="button"
            className={`xuanshi-ov-filter-toggle rounded-[14px]${splitFiltersOpen ? " is-open" : ""}`}
            aria-expanded={splitFiltersOpen}
            onClick={onToggleSplitFilters}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            <span>{splitFiltersOpen ? "收起朝代" : `朝代筛选${activeFilterCount ? ` (${activeFilterCount})` : ""}`}</span>
          </ShadcnButton>
        )}
        {phone && (
          <XuanShiMobileFilterSheet
            title={isYezai ? "语料与典籍筛选" : "朝代与史书筛选"}
            activeCount={activeFilterCount}
            summaryText={`查看 ${(listTotal || 0).toLocaleString()} 条事件`}
            onReset={() => onFilter({ dynasty: "", history: "" })}
          >
            {() => facetControls}
          </XuanShiMobileFilterSheet>
        )}
      </div>

      <MotionCollapse open={showDesktopFacets}>
        {facetControls}
      </MotionCollapse>
    </section>
  );
});
