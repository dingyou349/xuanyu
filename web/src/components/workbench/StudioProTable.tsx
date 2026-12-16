import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Rows3, Rows4 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table as SharedTable } from "@/components/ui/table";
import { FilterChip } from "@/components/ui/badge";
import { cn } from "../../design/cn";
import { useProTableDensity, type StudioTableDensity } from "../../hooks/useStudioPreferences";
import { StudioDeltaBadge, type StudioDeltaTone } from "./StudioDeltaBadge";
import {
  processProTableRows,
  type StudioProColumn,
  type StudioProFilterChip,
  type StudioProSortState,
} from "./studioProTableUtils";

export { StudioDeltaBadge };
export type { StudioDeltaTone, StudioProColumn, StudioProFilterChip };

export interface StudioProTableProps<T> {
  title: string;
  note?: ReactNode;
  rows: readonly T[];
  columns: readonly StudioProColumn<T>[];
  getRowKey: (row: T, index: number) => string;
  /** Optional key matched against selectedKey / hoveredKey for chart cross-highlighting. */
  getHighlightKey?: (row: T, index: number) => string | null;
  selectedKey?: string | null;
  hoveredKey?: string | null;
  onSelectRow?: (row: T, highlightKey: string | null) => void;
  onHoverRow?: (row: T | null, highlightKey: string | null) => void;
  /** Enable keyword search input in table toolbar. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Optional quick filter chips (e.g. 仅看变动 / 仅看角化). */
  filters?: readonly StudioProFilterChip<T>[];
  /** Default sort state (optional). */
  defaultSort?: { key: string; dir: "asc" | "desc" } | null;
  /** Allow switching between compact ("标准") and dense ("极密") row spacing. */
  densityToggle?: boolean;
  /** Override density instead of reading shared preference. */
  density?: StudioTableDensity;
  stickyHeader?: boolean;
  /** Allow multi-line wrapping inside non-numeric text cells (forwards to SharedTable `wrap`). */
  wrap?: boolean;
  emptyText?: string;
  interactionHint?: string;
  headerExtra?: ReactNode;
  /** Root landmark tag; pass "div" when already embedded inside a semantic `<section>`. */
  as?: "section" | "div";
  className?: string;
  testId?: string;
}

/**
 * Unified pro-grade data table: single hairline frame (no nested cards),
 * non-wrapping tabular telemetry cells, client-side filter/sort/density toggle,
 * and keyboard-accessible row selection for bidirectional chart cross-highlighting.
 */
export function StudioProTable<T>({
  title,
  note,
  rows,
  columns,
  getRowKey,
  getHighlightKey,
  selectedKey,
  hoveredKey,
  onSelectRow,
  onHoverRow,
  searchable = false,
  searchPlaceholder = "筛选星体 / 宫位 / 关键词…",
  filters,
  defaultSort = null,
  densityToggle = true,
  density: controlledDensity,
  stickyHeader = true,
  wrap = false,
  emptyText = "当前筛选范围内无数据",
  interactionHint,
  headerExtra,
  as: Wrapper = "section",
  className,
  testId,
}: StudioProTableProps<T>) {
  const [sharedDensity, setSharedDensity] = useProTableDensity();
  const effectiveDensity: StudioTableDensity = controlledDensity ?? sharedDensity;
  const [query, setQuery] = useState("");
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [sort, setSort] = useState<StudioProSortState>(defaultSort);

  const toggleFilter = (key: string) => {
    setActiveFilters((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const cycleSort = (colKey: string) => {
    setSort((prev) => {
      if (!prev || prev.key !== colKey) return { key: colKey, dir: "asc" };
      if (prev.dir === "asc") return { key: colKey, dir: "desc" };
      return null;
    });
  };

  const processedRows = useMemo(
    () => processProTableRows(rows, columns, query, activeFilters, filters, sort),
    [rows, query, activeFilters, filters, columns, sort],
  );

  const interactive = Boolean(onSelectRow || onHoverRow);
  const showToolbar = searchable || Boolean(filters?.length);
  const countLabel =
    processedRows.length === rows.length
      ? `${rows.length} 项`
      : `${processedRows.length} / ${rows.length} 项`;

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: T, hlKey: string | null) => {
    if (!onSelectRow) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectRow(row, hlKey);
    }
  };

  return (
    <Wrapper
      className={cn(
        "xy-pro-table-shell flex min-w-0 flex-col overflow-hidden rounded-lg border border-xy-hairline bg-xy-surface",
        className,
      )}
      aria-label={Wrapper === "section" ? title : undefined}
      data-testid={testId}
      data-pro-density={effectiveDensity}
    >
      <header className="xy-pro-table-head flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 border-b border-xy-hairline bg-xy-surface-raised px-2.5 py-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <h4 className="m-0 text-[13px] font-semibold leading-[1.3] text-xy-text">{title}</h4>
          <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-xy-text-muted">
            {countLabel}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {headerExtra}
          {densityToggle && !controlledDensity ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              aria-pressed={effectiveDensity === "dense"}
              title={effectiveDensity === "dense" ? "切换标准行距" : "切换紧凑行距"}
              onClick={() => setSharedDensity(effectiveDensity === "dense" ? "compact" : "dense")}
            >
              {effectiveDensity === "dense" ? (
                <>
                  <Rows4 size={13} aria-hidden="true" />
                  <span>紧凑</span>
                </>
              ) : (
                <>
                  <Rows3 size={13} aria-hidden="true" />
                  <span>标准</span>
                </>
              )}
            </Button>
          ) : null}
        </div>
      </header>

      {note ? (
        <p className="m-0 border-b border-xy-hairline bg-xy-surface-sunken px-2.5 py-1.5 text-[11.5px] leading-normal text-xy-text-secondary">
          {note}
        </p>
      ) : null}

      {showToolbar ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-xy-hairline bg-xy-surface px-2.5 py-1.5">
          {searchable ? (
            <div className="min-w-[110px] max-w-[220px] flex-[1_1_130px]">
              <Input
                type="search"
                aria-label={`筛选${title}`}
                placeholder={searchPlaceholder}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          ) : null}
          {filters?.length ? (
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`${title}快捷筛选`}>
              {filters.map((chip) => (
                <FilterChip
                  key={chip.key}
                  checked={activeFilters.includes(chip.key)}
                  onChange={() => toggleFilter(chip.key)}
                  label={chip.label}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <SharedTable
        density={effectiveDensity}
        stickyHeader={stickyHeader}
        wrap={wrap}
        data-table-fit="true"
        aria-label={title}
        containerProps={{
          className: "xy-pro-table-scroll-wrap rounded-none border-0 bg-transparent",
        }}
      >
        <thead>
          <tr>
            {columns.map((col) => {
              const align = col.align ?? (col.numeric ? "right" : "left");
              const isSorted = sort?.key === col.key;
              const ariaSort = col.sortable
                ? isSorted
                  ? sort.dir === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
                : undefined;
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={ariaSort}
                  title={col.headerTitle}
                  data-nowrap=""
                  style={col.width ? { width: col.width } : undefined}
                  className={cn(
                    align === "right" && "text-right",
                    align === "center" && "text-center",
                  )}
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      className="inline-flex min-h-[22px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-codex border-0 bg-transparent p-0 font-[inherit] tracking-[inherit] text-inherit uppercase hover:text-xy-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xy-focus data-[active=true]:text-xy-accent"
                      data-active={isSorted || undefined}
                      onClick={() => cycleSort(col.key)}
                    >
                      <span>{col.header}</span>
                      {isSorted ? (
                        sort.dir === "asc" ? (
                          <ArrowUp size={12} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={12} aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown size={12} aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {processedRows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-[18px] text-center text-xs text-xy-text-muted">
                {emptyText}
              </td>
            </tr>
          ) : (
            processedRows.map((row, index) => {
              const rowKey = getRowKey(row, index);
              const hlKey = getHighlightKey ? getHighlightKey(row, index) : rowKey;
              const isSelected = Boolean(hlKey && selectedKey && hlKey === selectedKey);
              const isHovered = Boolean(hlKey && hoveredKey && hlKey === hoveredKey);
              return (
                <tr
                  key={rowKey}
                  data-highlight-key={hlKey ?? undefined}
                  data-interactive={interactive || undefined}
                  data-selected={isSelected || undefined}
                  data-hovered={isHovered || undefined}
                  aria-selected={onSelectRow ? isSelected : undefined}
                  tabIndex={onSelectRow ? 0 : undefined}
                  onClick={onSelectRow ? () => onSelectRow(row, hlKey) : undefined}
                  onKeyDown={onSelectRow ? (event) => handleRowKeyDown(event, row, hlKey) : undefined}
                  onMouseEnter={onHoverRow ? () => onHoverRow(row, hlKey) : undefined}
                  onMouseLeave={onHoverRow ? () => onHoverRow(null, null) : undefined}
                >
                  {columns.map((col) => {
                    const align = col.align ?? (col.numeric ? "right" : "left");
                    const cellClass = cn(
                      col.numeric && "xy-telemetry-num",
                      align === "right" && "text-right",
                      align === "center" && "text-center",
                    );
                    if (col.rowHeader) {
                      return (
                        <th
                          key={col.key}
                          scope="row"
                          data-nowrap={col.nowrap || col.numeric ? "" : undefined}
                          className={cellClass}
                        >
                          {col.render(row, index)}
                        </th>
                      );
                    }
                    return (
                      <td
                        key={col.key}
                        data-nowrap={col.nowrap || col.numeric ? "" : undefined}
                        className={cellClass}
                      >
                        {col.render(row, index)}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </SharedTable>

      {interactionHint ? (
        <footer className="flex items-center justify-between gap-2 border-t border-xy-hairline bg-xy-surface-sunken px-2.5 py-[5px] text-[11px] text-xy-text-muted">
          <span>{interactionHint}</span>
        </footer>
      ) : null}
    </Wrapper>
  );
}
