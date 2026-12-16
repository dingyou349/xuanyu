import { FieldRow } from "@/components/shared/FieldLayout";
import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import React from "react";
import { formatCount } from "./dataService";
import { FieldSelect } from "../components/shared/FieldSelect";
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
}) => (
  <Card as="section" aria-label="筛选天象" className="xuanshi-cel-panel xuanshi-cel-filter">
    <div className="xuanshi-cel-primary-filters">
      <form
        className="xuanshi-cel-search"
        role="search"
        aria-label="按关键词检索天象"
        onSubmit={(event) => {
          event.preventDefault();
          onApplyFilter({ q: qInput });
        }}
      >
        <div className="relative min-w-0">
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
        <Button type="submit" size="sm">检索</Button>
      </form>
      <FieldSelect
        ariaLabel="星象朝代"
        value={dynasty}
        onChange={(value) => onApplyFilter({ dynasty: value })}
        options={countedOptions(sm.by_dynasty, "全部朝代")}
      />
      <FieldSelect
        ariaLabel="星象天象类"
        value={omen}
        onChange={(value) => onApplyFilter({ omen: value })}
        options={countedOptions(sm.by_omen, "全部天象")}
      />
    </div>

    <Collapsible open={advancedOpen} onOpenChange={onAdvancedOpenChange}>
      <div className="xuanshi-cel-filter-actions">
        <CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" className="xuanshi-cel-filter-toggle" />}>
          <SlidersHorizontal aria-hidden="true" /> 更多筛选
          {advancedCount > 0 && <span className="xuanshi-cel-filter-count">{advancedCount}</span>}
          <ChevronDown aria-hidden="true" />
        </CollapsibleTrigger>
        {isFiltered && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() =>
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
              })
            }
          >
            清空筛选
          </Button>
        )}
      </div>
      <CollapsibleContent>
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
      </CollapsibleContent>
    </Collapsible>
  </Card>
);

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
      <h2 className="xuanshi-cel-heading" tabIndex={-1} ref={resultsTitleRef}>检索结果</h2>
      {!loading && !err && <span role="status" className="xuanshi-cel-result-count">{formatCount(total)} 条天象</span>}
    </header>
    {loading ? (
      <ResultFeedback compact className="xuanshi-cel-feedback" loading loadingText="检索天象…" />
    ) : err ? (
      <ResultFeedback
        error="天象记录载入失败，请稍后重试。"
        action={<Button type="button" size="sm" variant="outline" onClick={onRetry}>重试</Button>}
      />
    ) : !events.length ? (
      <ResultFeedback empty="无匹配天象，可尝试调整筛选条件。" />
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
    <XuanShiPagination
      label="天象记录分页"
      page={page}
      pages={pages}
      edges
      onPage={onPageChange}
    />
  </section>
);
