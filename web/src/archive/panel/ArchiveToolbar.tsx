import { CheckSquare, LayoutGrid, List, PanelLeftOpen, Search, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import type { ArchiveSortKey, WorkspaceViewMode } from "../archiveWorkspacePrefs";
import { ARCHIVE_SORT_LABELS } from "./archivePanelUtils";

export interface ArchiveToolbarProps {
  tab: "local" | "cloud";
  railCollapsed: boolean;
  search: string;
  onChangeSearch: (value: string) => void;
  sortBy: ArchiveSortKey;
  onChangeSort: (next: ArchiveSortKey) => void;
  viewMode: WorkspaceViewMode;
  onChangeViewMode: (next: WorkspaceViewMode) => void;
  rowsCount: number;
  batchMode: boolean;
  onToggleBatchMode: () => void;
  onToggleRail: () => void;
}

export function ArchiveToolbar({
  tab,
  railCollapsed,
  search,
  onChangeSearch,
  sortBy,
  onChangeSort,
  viewMode,
  onChangeViewMode,
  rowsCount,
  batchMode,
  onToggleBatchMode,
  onToggleRail,
}: ArchiveToolbarProps) {
  return (
    <div className="xy-aw-toolbar">
      {railCollapsed && (
        <button
          type="button"
          className="xy-aw-icon-btn hidden lg:inline-flex"
          aria-label="展开左侧目录"
          onClick={onToggleRail}
        >
          <PanelLeftOpen size={15} aria-hidden="true" />
        </button>
      )}

      <label data-slot="search-label" className="xy-aw-search-wrap xy-archive-search-label">
        <Search size={14} aria-hidden="true" className="xy-aw-search-icon" />
        <span className="sr-only">搜索档案</span>
        <ShadcnInput
          type="search"
          placeholder="搜索档案名称、备注、技法…"
          value={search}
          onChange={(e) => onChangeSearch(e.target.value)}
          className="xy-aw-search-input [&::-webkit-search-cancel-button]:hidden"
        />
        {search && (
          <button
            type="button"
            className="xy-aw-search-clear"
            aria-label="清空档案搜索"
            onClick={() => onChangeSearch("")}
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </label>

      <div className="xy-aw-toolbar-controls">
        <div className="xy-aw-view-toggle xy-archive-sort-pills" role="group" aria-label="命盘档案排序">
          {(Object.keys(ARCHIVE_SORT_LABELS) as ArchiveSortKey[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`xy-archive-sort-pill ${sortBy === key ? "is-active" : ""}`}
              aria-pressed={sortBy === key}
              onClick={() => onChangeSort(key)}
            >
              {ARCHIVE_SORT_LABELS[key]}
            </button>
          ))}
        </div>

        <div className="xy-aw-view-toggle" role="group" aria-label="档案视图切换">
          <button
            type="button"
            className={`xy-aw-view-btn ${viewMode === "card" ? "is-active" : ""}`}
            aria-label="档案卡片视图"
            aria-pressed={viewMode === "card"}
            onClick={() => onChangeViewMode("card")}
          >
            <LayoutGrid size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`xy-aw-view-btn ${viewMode === "table" ? "is-active" : ""}`}
            aria-label="档案紧凑表格视图"
            aria-pressed={viewMode === "table"}
            onClick={() => onChangeViewMode("table")}
          >
            <List size={14} aria-hidden="true" />
          </button>
        </div>

        {tab === "local" && rowsCount > 0 && (
          <ShadcnButton
            variant={batchMode ? "default" : "outline"}
            size="compact"
            type="button"
            aria-pressed={batchMode}
            onClick={onToggleBatchMode}
          >
            <CheckSquare size={13} aria-hidden="true" />
            <span>{batchMode ? "退出批量" : "批量管理"}</span>
          </ShadcnButton>
        )}
      </div>
    </div>
  );
}
