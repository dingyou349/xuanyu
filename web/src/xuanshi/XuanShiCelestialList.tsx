import { FieldRow } from "@/components/shared/FieldLayout";
import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MotionCollapse } from "@/components/motion/MotionPrimitives";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import React from "react";
import { formatCount } from "./dataService";
import { VirtualListViewport } from "../components/shared/dataTable/VirtualListViewport";
import { FieldSelect } from "../components/shared/FieldSelect";
import { XuanShiMobileFilterSheet } from "./XuanShiMobileFilterSheet";
import { XuanShiActiveFilterStrip, type ActiveFilterTag } from "./XuanShiMobileShell";
import { XuanShiPagination } from "./XuanShiPagination";
import type { CelestialSummary } from "./XuanShiCelestialCharts";
import { CelestialEntry, type CelestialRecord } from "./XuanShiCelestialDetail";
import { countedOptions } from "./XuanShiCelestialPanels";

export interface CelestialFilterPatch {
  dynasty?: string;
  omen?: string;
  history?: string;
  source?: string;
  yearFrom?: string;
  yearTo?: string;
  crosswalk?: string;
  inChapter?: string;
  q?: string;
}

export interface XuanShiCelestialFilterBarProps {
  sm: Partial<CelestialSummary>;
  yearId: string;
  q: string;
  qInput: string;
  dynasty: string;
  omen: string;
  history: string;
  source: string;
  yearFrom: string;
  yearTo: string;
  crosswalk: string;
  inChapter: string;
  advancedCount: number;
  advancedOpen: boolean;
  isFiltered: boolean;
  onQInputChange: (value: string) => void;
  onAdvancedOpenChange: (open: boolean) => void;
  onApplyFilter: (patch: CelestialFilterPatch) => void;
}

export const XuanShiCelestialFilterBar: React.FC<XuanShiCelestialFilterBarProps> = ({
  sm,
  yearId,
  q,
  qInput,
  dynasty,
  omen,
  history,
  source,
  yearFrom,
  yearTo,
  crosswalk,
  inChapter,
  advancedCount,
  advancedOpen,
  isFiltered,
  onQInputChange,
  onAdvancedOpenChange,
  onApplyFilter,
}) => {
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const totalFilterCount = [dynasty, omen, history, source, yearFrom, yearTo, crosswalk, inChapter].filter(
    Boolean,
  ).length;
  const resetAll = () =>
    onApplyFilter({
      dynasty: "",
      omen: "",
      history: "",
      source: "",
      yearFrom: "",
      yearTo: "",
      crosswalk: "",
      inChapter: "",
      q: "",
    });

  const searchForm = (
    <form
      className="xuanshi-cel-search flex-1"
      role="search"
      aria-label="按关键词检索天象"
      onSubmit={(event) => {
        event.preventDefault();
        onApplyFilter({ q: qInput });
      }}
    >
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden="true" className="xuanshi-cel-search-icon" />
        <Input
          type="text"
          className="ps-9"
          value={qInput}
          placeholder="搜索原文、解读或干支"
          aria-label="星象关键词"
          onChange={(event) => onQInputChange(event.target.value)}
          onBlur={() => {
            if (qInput !== q) onApplyFilter({ q: qInput });
          }}
        />
      </div>
      <Button type="submit" size="sm" motionPreset="press" className="rounded-[12px]">
        检索
      </Button>
    </form>
  );

  const primarySelects = (
    <>
      <FieldSelect
        ariaLabel="星象朝代"
        label={phone ? "朝代" : undefined}
        value={dynasty}
        onChange={(value) => onApplyFilter({ dynasty: value })}
        options={countedOptions(sm.by_dynasty, "全部朝代")}
      />
      <FieldSelect
        ariaLabel="星象天象类"
        label={phone ? "天象类" : undefined}
        value={omen}
        onChange={(value) => onApplyFilter({ omen: value })}
        options={countedOptions(sm.by_omen, "全部天象")}
      />
    </>
  );

  const advancedFields = (
    <div className="xuanshi-cel-advanced-filters">
      <FieldSelect
        ariaLabel="星象史书"
        label="史书"
        value={history}
        onChange={(value) => onApplyFilter({ history: value })}
        options={countedOptions(sm.by_history, "史书: 全部", true)}
      />
      <FieldSelect
        ariaLabel="星象原始条目"
        label="原始条目"
        value={source}
        onChange={(value) => onApplyFilter({ source: value })}
        options={countedOptions(sm.by_source, "原始条目: 全部")}
      />
      <FieldRow label="公历起年" htmlFor={yearId + "-from"}>
        <Input
          id={yearId + "-from"}
          type="number"
          placeholder="起年"
          aria-label="星象起年"
          value={yearFrom}
          onChange={(event) => onApplyFilter({ yearFrom: event.target.value })}
        />
      </FieldRow>
      <FieldRow label="公历终年" htmlFor={yearId + "-to"}>
        <Input
          id={yearId + "-to"}
          type="number"
          placeholder="终年"
          aria-label="星象终年"
          value={yearTo}
          onChange={(event) => onApplyFilter({ yearTo: event.target.value })}
        />
      </FieldRow>
      <FieldSelect
        ariaLabel="星象同日近日"
        label="同日近日"
        value={crosswalk}
        onChange={(value) => onApplyFilter({ crosswalk: value })}
        options={[
          { value: "", label: "同日近日: 不限" },
          { value: "1", label: "仅 ✓ 有交叉" },
          { value: "0", label: "仅 ✗ 无交叉" },
        ]}
      />
      <FieldSelect
        ariaLabel="星象章稿"
        label="章稿"
        value={inChapter}
        onChange={(value) => onApplyFilter({ inChapter: value })}
        options={[
          { value: "", label: "章稿: 不限" },
          { value: "1", label: "仅 ✓ 已收" },
          { value: "0", label: "仅 ✗ 未收" },
        ]}
      />
    </div>
  );

  if (phone) {
    const activeTags: ActiveFilterTag[] = [
      ...(dynasty ? [{ key: "dyn", label: `朝代：${dynasty}`, onRemove: () => onApplyFilter({ dynasty: "" }) }] : []),
      ...(omen ? [{ key: "omen", label: `天象：${omen}`, onRemove: () => onApplyFilter({ omen: "" }) }] : []),
      ...(history ? [{ key: "hist", label: `《${history}》`, onRemove: () => onApplyFilter({ history: "" }) }] : []),
      ...(source ? [{ key: "src", label: `源：${source}`, onRemove: () => onApplyFilter({ source: "" }) }] : []),
      ...(yearFrom || yearTo
        ? [
            {
              key: "yr",
              label: `${yearFrom || "?"}—${yearTo || "?"}年`,
              onRemove: () => onApplyFilter({ yearFrom: "", yearTo: "" }),
            },
          ]
        : []),
      ...(crosswalk
        ? [
            {
              key: "cw",
              label: crosswalk === "1" ? "有交叉" : "无交叉",
              onRemove: () => onApplyFilter({ crosswalk: "" }),
            },
          ]
        : []),
      ...(inChapter
        ? [
            {
              key: "ch",
              label: inChapter === "1" ? "已收章稿" : "未收章稿",
              onRemove: () => onApplyFilter({ inChapter: "" }),
            },
          ]
        : []),
      ...(q ? [{ key: "q", label: `词：${q}`, onRemove: () => onApplyFilter({ q: "" }) }] : []),
    ];
    return (
      <Card as="section" aria-label="筛选天象" className="xuanshi-cel-panel xuanshi-cel-filter">
        <div className="xy-ds-m-filter-row">
          {searchForm}
          <XuanShiMobileFilterSheet title="星象大典筛选" activeCount={totalFilterCount} onReset={resetAll}>
            {() => (
              <div className="flex flex-col gap-3">
                {primarySelects}
                {advancedFields}
              </div>
            )}
          </XuanShiMobileFilterSheet>
        </div>
        <XuanShiActiveFilterStrip tags={activeTags} onClearAll={resetAll} />
      </Card>
    );
  }

  return (
    <Card as="section" aria-label="筛选天象" className="xuanshi-cel-panel xuanshi-cel-filter">
      <div className="xuanshi-cel-primary-filters">
        {searchForm}
        {primarySelects}
      </div>

      <div className="xuanshi-cel-filter-actions">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          motionPreset="press"
          className="xuanshi-cel-filter-toggle rounded-full hover:border-transparent"
          aria-expanded={advancedOpen}
          onClick={() => onAdvancedOpenChange(!advancedOpen)}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" /> 更多筛选
          {advancedCount > 0 && <span className="xuanshi-cel-filter-count">{advancedCount}</span>}
          <ChevronDown className={`xuanshi-ev-chev size-3.5${advancedOpen ? " is-open" : ""}`} aria-hidden="true" />
        </Button>
        {isFiltered && (
          <Button type="button" size="xs" variant="ghost" motionPreset="press" className="rounded-full text-xy-accent hover:border-transparent hover:bg-xy-accent-soft" onClick={resetAll}>
            清空筛选
          </Button>
        )}
      </div>
      <MotionCollapse open={advancedOpen}>
        {advancedFields}
      </MotionCollapse>
    </Card>
  );
};

export interface XuanShiCelestialResultsSectionProps {
  resultsTitleRef: React.RefObject<HTMLHeadingElement | null>;
  loading: boolean;
  err: string;
  total: number;
  events: CelestialRecord[];
  page: number;
  pages: number;
  onRetry: () => void;
  onOpenRecord: (record: CelestialRecord) => void;
  onPreview: (anchor: Element, record: CelestialRecord) => void;
  onPreviewEnd: () => void;
  onPageChange: (next: number) => void;
}

export const XuanShiCelestialResultsSection: React.FC<XuanShiCelestialResultsSectionProps> = ({
  resultsTitleRef,
  loading,
  err,
  total,
  events,
  page,
  pages,
  onRetry,
  onOpenRecord,
  onPreview,
  onPreviewEnd,
  onPageChange,
}) => (
  <section aria-label="天象检索结果" aria-busy={loading} className="xuanshi-cel-results">
    <header className="xuanshi-cel-panel-head xuanshi-cel-results-head">
      <h2 className="xuanshi-cel-heading" tabIndex={-1} ref={resultsTitleRef}>
        检索结果
      </h2>
      {!loading && !err && (
        <span role="status" className="xuanshi-cel-result-count">
          {formatCount(total)} 条天象
        </span>
      )}
    </header>
    {loading ? (
      <ResultFeedback compact className="xuanshi-cel-feedback" loading loadingText="检索天象…" />
    ) : err ? (
      <ResultFeedback
        error="天象记录载入失败，请稍后重试。"
        action={
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            重试
          </Button>
        }
      />
    ) : !events.length ? (
      <ResultFeedback empty="无匹配天象，可尝试调整筛选条件。" />
    ) : events.length >= 36 ? (
      <VirtualListViewport
        items={events}
        getItemKey={(event) => event.event_id}
        estimateSize={108}
        virtualizeThreshold={36}
        maxHeight="76vh"
        className="xuanshi-cel-records"
        role="list"
        renderItem={(event) => (
          <CelestialEntry
            event={event}
            onOpen={onOpenRecord}
            bookmark
            onPreview={onPreview}
            onPreviewEnd={onPreviewEnd}
          />
        )}
      />
    ) : (
      <ul className="xuanshi-cel-records">
        {events.map((event) => (
          <CelestialEntry
            key={event.event_id}
            event={event}
            onOpen={onOpenRecord}
            bookmark
            onPreview={onPreview}
            onPreviewEnd={onPreviewEnd}
          />
        ))}
      </ul>
    )}
    <XuanShiPagination label="天象记录分页" page={page} pages={pages} edges onPage={onPageChange} />
  </section>
);
