import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import {
  createAppColumnHelper,
  flexRender,
  useAppTable,
  type ColumnVisibilityState,
  type SortingState,
} from "../../components/shared/dataTable/xuanyuTableHook";
import type { PdEventRow } from "../primaryDirectionEngine";
import { formatDegree, formatLegacyDegree } from "../directionConstants";
import { primaryStarFilterOptions, PD_PROM_FILTER_EXTRA } from "../pdOriginalTable";
import { PdColumnFilter } from "./PdColumnFilter";
import { PdSourceText } from "./PdSourceText";

export interface PdTableViewProps {
  mobileViewMode: "cards" | "table";
  visibleCols: string[];
  pagedRows: PdEventRow[];
  loading: boolean;
  orbYears?: number;
  allRows?: PdEventRow[];
  promFilters?: string[];
  sigFilters?: string[];
  dateFilter?: string;
  onColumnFilter?: (column: "prom" | "sig" | "date", values: string[]) => void;
  onSelect?: (row: PdEventRow) => void;
  eventSelectionDisabled?: boolean;
  selectedSeq?: number | null;
  nearestCurrentSeq?: number | null;
  stickyFirstColumn?: boolean;
  legacyDisplay?: boolean;
  setActiveLens: (lens: { row: PdEventRow; x: number; y: number } | null) => void;
}

const columnHelper = createAppColumnHelper<PdEventRow>();

const HEADER_CLASS_BY_ID: Record<string, string> = {
  dc: "pd-col-dc",
  degree: "pd-col-arc",
  age: "pd-col-age",
  prom: "pd-col-prom",
  sig: "pd-col-sig",
  date: "pd-col-date",
  orb: "pd-col-orb",
  pole: "pd-col-pole",
  action: "pd-col-action",
};

const CELL_CLASS_BY_ID: Record<string, string> = {
  dc: "pd-dc-cell",
  degree: "font-mono-val pd-arc-cell xy-telemetry-num",
  age: "font-mono-val age-cell xy-telemetry-num",
  date: "font-mono-val date-cell xy-telemetry-num",
  orb: "font-mono-val orb-cell xy-telemetry-num",
  pole: "font-mono-val xy-telemetry-num",
  action: "pd-action-cell",
};

export function PdTableView({
  mobileViewMode,
  visibleCols,
  pagedRows,
  loading,
  orbYears = 0.25,
  allRows = [],
  promFilters = [],
  sigFilters = [],
  dateFilter = "",
  onColumnFilter,
  setActiveLens,
  onSelect,
  selectedSeq,
  nearestCurrentSeq = null,
  stickyFirstColumn = false,
  eventSelectionDisabled = false,
  legacyDisplay = false,
}: PdTableViewProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const starOptions = useMemo(() => primaryStarFilterOptions(allRows), [allRows]);

  const columnVisibility = useMemo<ColumnVisibilityState>(
    () => ({
      dc: visibleCols.includes("dc"),
      age: visibleCols.includes("age"),
      orb: visibleCols.includes("orb"),
      pole: visibleCols.includes("pole"),
      action: Boolean(onSelect),
    }),
    [visibleCols, onSelect],
  );

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("dcText", {
          id: "dc",
          header: "顺/逆",
          enableSorting: false,
          cell: (info) => {
            const row = info.row.original;
            return <span className={`pd-dc-badge ${row.isConverse ? "is-converse" : "is-direct"}`}>{row.dcText}</span>;
          },
        }),
        columnHelper.accessor("degree", {
          id: "degree",
          header: legacyDisplay ? "赤经" : "Arc",
          sortDescFirst: false,
          cell: (info) => (legacyDisplay ? formatLegacyDegree : formatDegree)(info.getValue()),
        }),
        columnHelper.accessor("ageNum", {
          id: "age",
          header: "年龄",
          sortDescFirst: false,
          cell: (info) => {
            const row = info.row.original;
            const isNearCurrent = nearestCurrentSeq === row.seq;
            return (
              <>
                <span>{row.age}</span>
                {isNearCurrent && <span className="pd-current-age-tag">近今</span>}
              </>
            );
          },
        }),
        columnHelper.accessor("promittorId", {
          id: "prom",
          enableSorting: false,
          header: () => (
            <div className="pd-col-heading">
              迫星
              {onColumnFilter && (
                <PdColumnFilter
                  label="迫星"
                  selected={promFilters}
                  options={[...starOptions, ...PD_PROM_FILTER_EXTRA]}
                  onApply={(values) => onColumnFilter("prom", values)}
                />
              )}
            </div>
          ),
          cell: (info) => {
            const row = info.row.original;
            return (
              <div
                className="promittor-cell-hoverable"
                tabIndex={0}
                onMouseEnter={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setActiveLens({ row, x: rect.left, y: rect.bottom + 4 });
                }}
                onMouseLeave={() => setActiveLens(null)}
                onFocus={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setActiveLens({ row, x: rect.left, y: rect.bottom + 4 });
                }}
                onBlur={() => setActiveLens(null)}
              >
                <span className="prom-full-name">
                  <PdSourceText id={row.promittorId} />
                </span>
              </div>
            );
          },
        }),
        columnHelper.accessor("significatorId", {
          id: "sig",
          enableSorting: false,
          header: () => (
            <div className="pd-col-heading">
              应星
              {onColumnFilter && (
                <PdColumnFilter
                  label="应星"
                  selected={sigFilters}
                  options={starOptions}
                  onApply={(values) => onColumnFilter("sig", values)}
                />
              )}
            </div>
          ),
          cell: (info) => <PdSourceText id={info.getValue()} />,
        }),
        columnHelper.accessor("date", {
          id: "date",
          header: () => (
            <div className="pd-col-heading">
              <span title="应期日期为世界时(UTC)墙钟;本地时区换算后可能相差一天">日期(UTC)</span>
              {onColumnFilter && (
                <PdColumnFilter
                  label="日期"
                  date
                  selected={dateFilter ? [dateFilter] : []}
                  onApply={(values) => onColumnFilter("date", values)}
                />
              )}
            </div>
          ),
          cell: (info) => info.getValue(),
        }),
        columnHelper.accessor("orbRange", {
          id: "orb",
          enableSorting: false,
          header: `影响期(±${orbYears < 1 ? `${Math.round(orbYears * 12)}月` : `${orbYears}年`})`,
          cell: (info) => info.getValue(),
        }),
        columnHelper.accessor("pole", {
          id: "pole",
          enableSorting: false,
          header: "极点",
          cell: (info) => info.getValue(),
        }),
        columnHelper.display({
          id: "action",
          header: () => <span className="sr-only">操作</span>,
          cell: (info) => {
            if (!onSelect) return null;
            const row = info.row.original;
            return (
              <ShadcnButton
                unstyled
                className="pd-event-action"
                type="button"
                aria-label={`查看第${row.seq}条主限事件法盘`}
                disabled={eventSelectionDisabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(row);
                }}
              >
                法盘
              </ShadcnButton>
            );
          },
        }),
      ]),
    [
      dateFilter,
      eventSelectionDisabled,
      legacyDisplay,
      nearestCurrentSeq,
      onColumnFilter,
      onSelect,
      orbYears,
      promFilters,
      setActiveLens,
      sigFilters,
      starOptions,
    ],
  );

  const table = useAppTable({
    data: pagedRows,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    getRowId: (row) => `${row.seq}-${row.degree}`,
  });

  const rows = table.getRowModel().rows;
  const visibleColumnCount = table.getVisibleLeafColumns().length;

  return (
    <SharedTable
      stickyHeader
      stickyFirstColumn={stickyFirstColumn}
      density="compact"
      containerProps={{
        className: `desktop-table-container ${mobileViewMode === "table" ? "mobile-visible" : ""}`,
        tabIndex: 0,
        role: "region",
        "aria-label": "主限推运数据表格",
      }}
      className="xuanyu-pd-pixel-table"
    >
      <thead>
        {table.getHeaderGroups().map((headerGroup) => (
          <tr key={headerGroup.id}>
            {headerGroup.headers.map((header) => {
              const colId = header.column.id;
              const canSort = header.column.getCanSort();
              const sorted = header.column.getIsSorted();
              return (
                <th
                  key={header.id}
                  className={HEADER_CLASS_BY_ID[colId]}
                  aria-label={colId === "action" ? "操作" : undefined}
                  aria-sort={
                    sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : canSort ? "none" : undefined
                  }
                >
                  {canSort && colId !== "date" ? (
                    <ShadcnButton
                      unstyled
                      type="button"
                      className="inline-flex items-center gap-1 font-inherit text-inherit"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {sorted === "asc" ? (
                        <ArrowUp className="size-3" aria-hidden="true" />
                      ) : sorted === "desc" ? (
                        <ArrowDown className="size-3" aria-hidden="true" />
                      ) : null}
                    </ShadcnButton>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {rows.map((tableRow, idx) => {
          const row = tableRow.original;
          const isSelected = selectedSeq === row.seq;
          const isNearCurrent = nearestCurrentSeq === row.seq;
          const canSelect = Boolean(onSelect && !eventSelectionDisabled);
          return (
            <tr
              key={tableRow.id}
              className={`${idx % 2 === 1 ? "odd-row" : ""}${canSelect ? " is-interactive" : ""}${isSelected ? " is-selected" : ""}${isNearCurrent ? " is-near-current" : ""}`.trim()}
              aria-selected={isSelected}
              onClick={canSelect ? () => onSelect!(row) : undefined}
            >
              {tableRow.getVisibleCells().map((cell) => {
                const colId = cell.column.id;
                return (
                  <td
                    key={cell.id}
                    className={CELL_CLASS_BY_ID[colId]}
                    data-col={colId === "pole" ? "pole" : undefined}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                );
              })}
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr>
            <td colSpan={Math.max(1, visibleColumnCount)} className="empty-table-cell">
              {loading ? "正在高精度计算主限表…" : "当前筛选条件下暂无命中的主限事件"}
            </td>
          </tr>
        )}
      </tbody>
    </SharedTable>
  );
}
