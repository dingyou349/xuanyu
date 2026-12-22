import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  createTableHook,
  filterFns,
  flexRender,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  type ColumnVisibilityState,
  type SortingState,
} from "@tanstack/react-table";

/**
 * Shared tree-shakable TanStack Table v9 feature set for Xuanyu data workbenches.
 * Runs natively on TanStack Store (100% React Compiler 19 compatible).
 */
export const xuanyuTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns,
  sortFns,
});

export const { useAppTable, createAppColumnHelper } = createTableHook({
  features: xuanyuTableFeatures,
  tableComponents: {},
  cellComponents: {},
  headerComponents: {},
});

export { flexRender, type ColumnVisibilityState, type SortingState };
