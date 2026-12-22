import React from "react";
import { Network, Search, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { rareSafeText } from "../../platform/rareChars";

export type SearchSort = "relevance" | "era" | "book";

export interface SearchFilterChip {
  key: string;
  text: string;
  isAlso: boolean;
  keepScript: boolean;
  drop: () => void;
}

export function DianjiSearchBar({
  input,
  loading,
  bodyOnly,
  exact,
  sort,
  showGraphToggle,
  graphOpen,
  onChangeInput,
  onSubmit,
  onClearInput,
  onChangeBodyOnly,
  onChangeExact,
  onChangeSort,
  onToggleGraph,
}: {
  input: string;
  loading: boolean;
  bodyOnly: boolean;
  exact: boolean;
  sort: SearchSort;
  showGraphToggle: boolean;
  graphOpen: boolean;
  onChangeInput: (value: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
  onClearInput: () => void;
  onChangeBodyOnly: (checked: boolean) => void;
  onChangeExact: (checked: boolean) => void;
  onChangeSort: (sort: SearchSort) => void;
  onToggleGraph: () => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="xy-dj-search-bar-glass mb-5 flex flex-wrap items-center gap-2.5"
    >
      <div className="xy-dj-search-input-shell relative flex-1" style={{ minWidth: 220 }}>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-xy-text-muted" />
        <Input
          aria-label="全文检索词句"
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          placeholder="输入古籍词句（繁简互通，如：羊刃、贵人、紫微、奇门）…"
          className="h-9 rounded-full border-0 bg-transparent pl-9 pr-8 shadow-none focus-visible:ring-0"
        />
        {input && (
          <button
            type="button"
            aria-label="清空检索词"
            className="xy-dianji-omnibar-clear absolute right-2 top-1/2 -translate-y-1/2"
            onClick={onClearInput}
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <Button type="submit" motionPreset="press" className="h-9 rounded-full px-4" disabled={loading}>
        {loading ? "检索中…" : "全文检索"}
      </Button>

      <div className="flex flex-wrap items-center gap-2 text-xs text-xy-text-secondary">
        <label
          data-slot="inline-label"
          className={`xy-dj-toggle-chip${bodyOnly ? " is-active" : ""}`}
        >
          <input
            type="checkbox"
            className="sr-only"
            checked={bodyOnly}
            onChange={(e) => onChangeBodyOnly(e.target.checked)}
          />
          <span className="xy-dj-toggle-chip-dot" aria-hidden="true" />
          <span>只搜正文（略小注）</span>
        </label>
        <label
          data-slot="inline-label"
          className={`xy-dj-toggle-chip${exact ? " is-active" : ""}`}
        >
          <input
            type="checkbox"
            className="sr-only"
            checked={exact}
            onChange={(e) => onChangeExact(e.target.checked)}
          />
          <span className="xy-dj-toggle-chip-dot" aria-hidden="true" />
          <span>精确原词（不跨简繁）</span>
        </label>
      </div>

      <SegmentedControl<SearchSort>
        ariaLabel="检索结果排序"
        value={sort}
        onValueChange={onChangeSort}
        options={[
          { value: "relevance", label: "相关度" },
          { value: "era", label: "按时代" },
          { value: "book", label: "按书序" },
        ]}
      />

      {showGraphToggle && (
        <Button
          type="button"
          size="xs"
          variant={graphOpen ? "secondary" : "outline"}
          motionPreset="press"
          className="rounded-full"
          aria-expanded={graphOpen}
          onClick={onToggleGraph}
        >
          <Network className="size-3.5" />
          <span>关系图谱</span>
        </Button>
      )}
    </form>
  );
}

export function DianjiSearchFilterChips({
  chips,
  onClearAll,
}: {
  chips: SearchFilterChip[];
  onClearAll: () => void;
}) {
  if (chips.length === 0) return null;
  return (
    <div
      className="xy-dj-search-chips"
      role="group"
      aria-label="当前检索筛选范围"
      data-testid="dianji-search-chips"
    >
      {chips.map((chip) => (
        <span
          key={chip.key}
          className={`xy-dj-search-chip${chip.isAlso ? " is-also" : ""}`}
        >
          <span className={chip.keepScript ? "xuanyu-script-keep" : undefined}>
            {rareSafeText(chip.text)}
          </span>
          <button
            type="button"
            onClick={chip.drop}
            aria-label={`去掉：${chip.text}`}
            title="去掉"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      {chips.length > 1 && (
        <button
          type="button"
          className="xy-dj-search-chip-clear"
          onClick={onClearAll}
        >
          全部去掉
        </button>
      )}
    </div>
  );
}
