import type { ReactNode } from "react";

export interface StudioProColumn<T> {
  key: string;
  header: ReactNode;
  render: (row: T, index: number) => ReactNode;
  /** Align text & sort button; numeric columns default to right alignment. */
  align?: "left" | "right" | "center";
  /** Enforces monospace tabular numerals + non-wrapping telemetry display. */
  numeric?: boolean;
  /** Prevents mid-token or degree symbol wrapping in tight viewports. */
  nowrap?: boolean;
  /** Enables client-side column sorting when provided (or true to use key lookup). */
  sortable?: boolean;
  sortValue?: (row: T) => number | string | null | undefined;
  /** Extra plain-text extractor for keyword search filtering. */
  searchValue?: (row: T) => string;
  /** Render cell as semantic `<th scope="row">` instead of `<td>`. */
  rowHeader?: boolean;
  width?: string;
  headerTitle?: string;
}

export interface StudioProFilterChip<T> {
  key: string;
  label: string;
  predicate: (row: T) => boolean;
}

export type StudioProSortState = { key: string; dir: "asc" | "desc" } | null;

export function compareSortValues(
  a: number | string | null | undefined,
  b: number | string | null | undefined,
): number {
  const aMissing = a === null || a === undefined || a === "" || (typeof a === "number" && !Number.isFinite(a));
  const bMissing = b === null || b === undefined || b === "" || (typeof b === "number" && !Number.isFinite(b));
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "zh-Hans-CN", { numeric: true });
}

export function processProTableRows<T>(
  rows: readonly T[],
  columns: readonly StudioProColumn<T>[],
  query: string,
  activeFilters: readonly string[],
  filters: readonly StudioProFilterChip<T>[] | undefined,
  sort: StudioProSortState,
): T[] {
  const needle = query.trim().toLowerCase();
  const activeChipDefs = (filters ?? []).filter((chip) => activeFilters.includes(chip.key));

  let list = rows.filter((row) => {
    for (const chip of activeChipDefs) {
      if (!chip.predicate(row)) return false;
    }
    if (!needle) return true;
    const haystack = columns
      .map((col) => {
        if (col.searchValue) return col.searchValue(row);
        if (col.sortValue) {
          const val = col.sortValue(row);
          return val === null || val === undefined ? "" : String(val);
        }
        const raw = (row as Record<string, unknown>)?.[col.key];
        return typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
      })
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });

  if (sort) {
    const sortCol = columns.find((col) => col.key === sort.key);
    if (sortCol) {
      const factor = sort.dir === "asc" ? 1 : -1;
      list = list.toSorted((rowA, rowB) => {
        const valA = sortCol.sortValue
          ? sortCol.sortValue(rowA)
          : ((rowA as Record<string, unknown>)?.[sortCol.key] as string | number | undefined);
        const valB = sortCol.sortValue
          ? sortCol.sortValue(rowB)
          : ((rowB as Record<string, unknown>)?.[sortCol.key] as string | number | undefined);
        return compareSortValues(valA, valB) * factor;
      });
    }
  }
  return list;
}
