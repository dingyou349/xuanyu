import type { Dispatch, RefObject, SetStateAction } from "react";
import {
  Archive,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Folder,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Star,
  Tag,
  Target,
  Trash2,
  Upload,
} from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input as ShadcnInput } from "@/components/ui/input";
import { hasNative } from "../../bridge";
import { FieldSelect } from "../../components/shared";
import { archiveKindLabel } from "../archiveWorkspacePrefs";
import { OUTCOME_STATUS, type OutcomeStatus } from "../caseOutcome";
import type { InterchangeExportFormat } from "../interchangeExport";
import type { ArchiveFacetCounts } from "./archivePanelUtils";

export interface ArchiveFacetRailProps {
  tab: "local" | "cloud";
  view: "active" | "trash";
  compact: boolean;
  busy: boolean;
  railCollapsed: boolean;
  toolsOpen: boolean;
  setToolsOpen: Dispatch<SetStateAction<boolean>>;
  toolsTrigger: RefObject<HTMLButtonElement | null>;
  returnFromTrash: RefObject<HTMLButtonElement | null>;
  baseRowsCount: number;
  rowsCount: number;
  facetCounts: ArchiveFacetCounts;
  kindFilter: string;
  setKindFilter: Dispatch<SetStateAction<string>>;
  outcomeFilter: OutcomeStatus | "";
  setOutcomeFilter: Dispatch<SetStateAction<OutcomeStatus | "">>;
  pinnedOnly: boolean;
  setPinnedOnly: Dispatch<SetStateAction<boolean>>;
  tagFilter: string;
  setTagFilter: Dispatch<SetStateAction<string>>;
  groupFilter: string;
  setGroupFilter: Dispatch<SetStateAction<string>>;
  hasAnyFilter: boolean;
  emptying: boolean;
  setEmptying: Dispatch<SetStateAction<boolean>>;
  onToggleRail: () => void;
  onToggleTrash: () => void;
  onClearAllFilters: () => void;
  onRestoreLast: () => void;
  onDownload: () => void;
  onExportRecordsAs: (format: InterchangeExportFormat) => void;
  onImportFile: (file?: File) => void;
  onEmptyTrash: () => void;
}

export function ArchiveFacetRail({
  tab,
  view,
  compact,
  busy,
  railCollapsed,
  toolsOpen,
  setToolsOpen,
  toolsTrigger,
  returnFromTrash,
  baseRowsCount,
  rowsCount,
  facetCounts,
  kindFilter,
  setKindFilter,
  outcomeFilter,
  setOutcomeFilter,
  pinnedOnly,
  setPinnedOnly,
  tagFilter,
  setTagFilter,
  groupFilter,
  setGroupFilter,
  hasAnyFilter,
  emptying,
  setEmptying,
  onToggleRail,
  onToggleTrash,
  onClearAllFilters,
  onRestoreLast,
  onDownload,
  onExportRecordsAs,
  onImportFile,
  onEmptyTrash,
}: ArchiveFacetRailProps) {
  const localTools = (
    <div className="xy-archive-tool-actions">
      <div className="xy-archive-tool-group">
        {view === "active" && (
          <ShadcnButton
            variant="outline"
            size="sm"
            type="button"
            ref={compact ? undefined : toolsTrigger}
            disabled={busy}
            className="w-full justify-start"
            onClick={onToggleTrash}
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>回收站</span>
          </ShadcnButton>
        )}
        <ShadcnButton
          variant="outline"
          size="sm"
          type="button"
          disabled={busy}
          className="w-full justify-start"
          onClick={onRestoreLast}
        >
          <History size={13} aria-hidden="true" />
          <span>恢复上次命盘</span>
        </ShadcnButton>
      </div>

      <div className="xy-archive-tool-group">
        <ShadcnButton
          variant="outline"
          size="sm"
          type="button"
          disabled={busy}
          className="w-full justify-start"
          onClick={onDownload}
        >
          <Download size={13} aria-hidden="true" />
          <span>导出备份</span>
        </ShadcnButton>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger
            disabled={busy}
            render={<ShadcnButton variant="outline" size="sm" type="button" className="w-full justify-between" />}
          >
            <span className="inline-flex items-center gap-1.5">
              <FileSpreadsheet size={13} aria-hidden="true" />
              <span>多格式导出</span>
            </span>
            <ChevronDown size={13} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-label="档案多格式导出">
            <DropdownMenuItem onClick={() => onExportRecordsAs("csv")}>导出表格 (.csv)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExportRecordsAs("md")}>导出阅读版文稿 (.md)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExportRecordsAs("json")}>导出完整备份 (.json)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExportRecordsAs("ndjson")}>进阶迁移格式 (.ndjson)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {hasNative() ? (
          <ShadcnButton
            variant="outline"
            size="sm"
            type="button"
            disabled={busy}
            className="w-full justify-start"
            onClick={() => onImportFile()}
          >
            <Upload size={13} aria-hidden="true" />
            <span>导入备份</span>
          </ShadcnButton>
        ) : (
          <label className="backup-import xy-archive-import-btn">
            <Upload size={13} aria-hidden="true" />
            <span>导入备份</span>
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportFile(file);
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
    </div>
  );

  return (
    <aside className="xy-archive-controls" aria-label="档案筛选与目录">
      <div className="xy-archive-rail-head">
        <span className="xy-aw-rail-title">{view === "trash" ? "回收站管理" : "案牍索引"}</span>
        <button
          type="button"
          className="xy-aw-rail-collapse-btn hidden lg:inline-flex"
          aria-label={railCollapsed ? "展开左侧目录" : "折叠左侧目录"}
          onClick={onToggleRail}
        >
          {railCollapsed ? <PanelLeftOpen size={14} aria-hidden="true" /> : <PanelLeftClose size={14} aria-hidden="true" />}
        </button>
      </div>

      {tab === "local" && view === "trash" && (
        <ShadcnButton
          variant="outline"
          type="button"
          ref={returnFromTrash}
          onClick={onToggleTrash}
          disabled={busy}
          className="xy-archive-return w-full justify-start"
        >
          <RotateCcw size={13} aria-hidden="true" />
          <span>返回档案</span>
        </ShadcnButton>
      )}

      {view === "active" && (
        <div className="xy-aw-rail-section" role="group" aria-label="快捷筛选">
          <button
            type="button"
            className={`xy-aw-rail-item ${!kindFilter && !outcomeFilter && !pinnedOnly && !groupFilter && !tagFilter ? "is-active" : ""}`}
            onClick={() => {
              setKindFilter("");
              setOutcomeFilter("");
              setPinnedOnly(false);
              setGroupFilter("");
              setTagFilter("");
            }}
          >
            <Archive size={13} aria-hidden="true" />
            <span className="xy-aw-rail-label">全部命盘</span>
            <span className="xy-aw-rail-count xy-telemetry-num">{baseRowsCount}</span>
          </button>
          {tab === "local" && (
            <button
              type="button"
              className={`xy-aw-rail-item ${pinnedOnly ? "is-active" : ""}`}
              onClick={() => setPinnedOnly((v) => !v)}
            >
              <Star size={13} aria-hidden="true" />
              <span className="xy-aw-rail-label">已置顶</span>
              <span className="xy-aw-rail-count xy-telemetry-num">{facetCounts.pinned}</span>
            </button>
          )}
          {tab === "local" && (facetCounts.cases > 0 || outcomeFilter !== "") && (
            <button
              type="button"
              className={`xy-aw-rail-item ${outcomeFilter === "pending" ? "is-active" : ""}`}
              onClick={() => setOutcomeFilter((prev) => (prev === "pending" ? "" : "pending"))}
            >
              <Target size={13} aria-hidden="true" />
              <span className="xy-aw-rail-label">待回访事盘</span>
              <span className="xy-aw-rail-count xy-telemetry-num">{facetCounts.pendingFollowup}</span>
            </button>
          )}
        </div>
      )}

      {facetCounts.kinds.length > 0 && (
        <div className="xy-aw-rail-section" role="group" aria-label="按技法筛选">
          <div className="xy-aw-rail-caption">技法分类</div>
          {facetCounts.kinds.map(([kind, count]) => (
            <button
              key={kind}
              type="button"
              className={`xy-aw-rail-item ${kindFilter === kind ? "is-active" : ""}`}
              onClick={() => setKindFilter(kindFilter === kind ? "" : kind)}
            >
              <span className="xy-aw-rail-dot" aria-hidden="true" />
              <span className="xy-aw-rail-label">{archiveKindLabel(kind)}</span>
              <span className="xy-aw-rail-count xy-telemetry-num">{count}</span>
            </button>
          ))}
        </div>
      )}

      {tab === "local" && view === "active" && (
        <div className="xy-archive-filters grid grid-cols-2 gap-2 lg:grid-cols-1">
          <label>
            标签筛选
            <ShadcnInput
              value={tagFilter}
              placeholder="输入或点选标签"
              onChange={(e) => setTagFilter(e.target.value)}
              disabled={busy}
            />
          </label>
          <label>
            分组筛选
            <ShadcnInput
              value={groupFilter}
              placeholder="输入或点选分组"
              onChange={(e) => setGroupFilter(e.target.value)}
              disabled={busy}
            />
          </label>
          <div className="col-span-full">
            <FieldSelect
              label="事盘结果筛选"
              ariaLabel="按事盘结果筛选"
              density="compact"
              disabled={busy}
              value={outcomeFilter}
              onChange={(value) => setOutcomeFilter(value as OutcomeStatus | "")}
              options={[
                { value: "", label: "全部结果" },
                ...OUTCOME_STATUS.map((item) => ({ value: item.value, label: item.label })),
              ]}
            />
          </div>
        </div>
      )}

      {tab === "local" && view === "active" && facetCounts.groups.length > 0 && (
        <div className="xy-aw-rail-section" role="group" aria-label="已有分组">
          <div className="xy-aw-rail-caption">已有分组</div>
          <div className="xy-archive-facet-chips">
            {facetCounts.groups.map(([groupName, count]) => (
              <button
                key={groupName}
                type="button"
                className={`xy-archive-facet-chip ${groupFilter.trim() === groupName ? "is-active" : ""}`}
                onClick={() => setGroupFilter(groupFilter.trim() === groupName ? "" : groupName)}
              >
                <Folder size={11} aria-hidden="true" />
                <span>{groupName}</span>
                <span className="xy-telemetry-num opacity-70">{count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "local" && view === "active" && facetCounts.tags.length > 0 && (
        <div className="xy-aw-rail-section" role="group" aria-label="已有标签">
          <div className="xy-aw-rail-caption">已有标签</div>
          <div className="xy-archive-facet-chips">
            {facetCounts.tags.map(([tagName, count]) => (
              <button
                key={tagName}
                type="button"
                className={`xy-archive-facet-chip ${tagFilter.trim() === tagName ? "is-active" : ""}`}
                onClick={() => setTagFilter(tagFilter.trim() === tagName ? "" : tagName)}
              >
                <Tag size={11} aria-hidden="true" />
                <span>#{tagName}</span>
                <span className="xy-telemetry-num opacity-70">{count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {hasAnyFilter && (
        <ShadcnButton variant="ghost" size="sm" type="button" onClick={onClearAllFilters}>
          清除筛选
        </ShadcnButton>
      )}

      {tab === "local" && (
        <div className="xy-archive-rail-tools-wrap">
          {compact && view === "active" ? (
            <Collapsible open={toolsOpen} onOpenChange={setToolsOpen}>
              <CollapsibleTrigger
                ref={toolsTrigger}
                render={<ShadcnButton variant="outline" />}
                className="xy-archive-tools-trigger"
              >
                档案工具 <ChevronDown size={16} aria-hidden="true" />
              </CollapsibleTrigger>
              <CollapsibleContent>{localTools}</CollapsibleContent>
            </Collapsible>
          ) : (
            !compact && localTools
          )}
          {view === "trash" && rowsCount > 0 && !emptying && (
            <ShadcnButton
              variant="destructive"
              size="sm"
              type="button"
              className="w-full"
              disabled={busy}
              onClick={() => setEmptying(true)}
            >
              清空回收站
            </ShadcnButton>
          )}
          {view === "trash" && emptying && (
            <div className="delete-confirm">
              <p>确认清空回收站？回收站中的全部档案将被彻底删除，此操作不可恢复。</p>
              <div className="actions">
                <ShadcnButton variant="destructive" size="sm" type="button" disabled={busy} onClick={onEmptyTrash}>
                  确认清空
                </ShadcnButton>
                <ShadcnButton variant="ghost" size="sm" type="button" onClick={() => setEmptying(false)}>
                  取消
                </ShadcnButton>
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
