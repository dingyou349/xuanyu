import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { ChevronDown, Download, Star } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Table } from "@/components/ui/table";
import type { CalculationSummary } from "../../types";
import { archiveKindLabel, formatArchiveTime } from "../archiveWorkspacePrefs";
import { caseVerdictOf, OUTCOME_LABEL, OUTCOME_STATUS, statsExclusionReason } from "../caseOutcome";
import type { InterchangeExportFormat } from "../interchangeExport";
import type { ArchiveSummary } from "../types";
import { rowGroup, rowPinned, rowTags } from "./archivePanelUtils";

export function PinToggle({
  row,
  busy,
  onToggle,
}: {
  row: ArchiveSummary | CalculationSummary;
  busy: boolean;
  onToggle: (r: ArchiveSummary | CalculationSummary) => void;
}) {
  const pinned = rowPinned(row);
  return (
    <button
      type="button"
      className={`xy-aw-pin-btn is-sm ${pinned ? "is-pinned" : ""}`}
      aria-label={pinned ? `取消置顶 ${row.name}` : `置顶 ${row.name}`}
      aria-pressed={pinned}
      title={pinned ? "取消置顶" : "置顶档案"}
      disabled={busy}
      onClick={() => onToggle(row)}
    >
      <Star size={12} aria-hidden="true" fill={pinned ? "currentColor" : "none"} />
    </button>
  );
}

export function RowSelectCheckbox({
  row,
  selectedIds,
  onToggle,
}: {
  row: ArchiveSummary | CalculationSummary;
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <Checkbox
      className="xy-aw-checkbox"
      checked={row.id ? selectedIds.includes(row.id) : false}
      onCheckedChange={() => row.id && onToggle(row.id)}
      aria-label={`选择命盘档案 ${row.name}`}
    />
  );
}

export function TrashRowActions({
  id,
  busy,
  size,
  onRestore,
  onPurge,
}: {
  id: string;
  busy: boolean;
  size: "sm" | "compact";
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
}) {
  return (
    <>
      <ShadcnButton variant="outline" size={size} type="button" disabled={busy} onClick={() => onRestore(id)}>
        恢复
      </ShadcnButton>
      <ShadcnButton
        variant="destructive"
        size={size}
        type="button"
        disabled={busy}
        className={size === "sm" ? "danger quiet" : undefined}
        onClick={() => onPurge(id)}
      >
        彻底删除
      </ShadcnButton>
    </>
  );
}

export function renderOutcomeContent(row: ArchiveSummary | CalculationSummary, variant: "card" | "table") {
  if (row.recordType !== "case") {
    return variant === "table" ? <span className="text-xs text-xy-text-muted">—</span> : null;
  }
  const verdict = caseVerdictOf(row);
  const tone = OUTCOME_STATUS.find((item) => item.value === verdict.outcome.status)?.tone ?? "muted";
  const exclusion = statsExclusionReason(verdict);
  return (
    <div className={variant === "card" ? "xy-case-verdict-strip" : "xy-case-outcome-cell"}>
      <span className={`xy-case-outcome-badge is-${tone}`}>{OUTCOME_LABEL[verdict.outcome.status]}</span>
      {verdict.askCategory && <span className="xy-case-outcome-cat">{verdict.askCategory}</span>}
      {verdict.outcome.date && <span className="xy-case-outcome-date">应期 {verdict.outcome.date}</span>}
      {verdict.judgment?.text && (
        <span className="xy-case-outcome-judgment" title={verdict.judgment.text}>
          断：{verdict.judgment.text}
        </span>
      )}
      {exclusion && (
        <span className="xy-case-outcome-flag" title={`不计入应验率：${exclusion}`}>
          不计入统计
        </span>
      )}
    </div>
  );
}

export function ArchiveTableView({
  tab,
  view,
  busy,
  renderedRows,
  selectedIds,
  hasAskCase,
  editOpener,
  onToggleSelected,
  onQuickTogglePin,
  onOpen,
  onOpenVerdict,
  onBeginEdit,
  onSetDeleting,
  onSetPurging,
  onRestore,
}: {
  tab: "local" | "cloud";
  view: "active" | "trash";
  busy: boolean;
  renderedRows: Array<ArchiveSummary | CalculationSummary>;
  selectedIds: string[];
  hasAskCase: boolean;
  editOpener: MutableRefObject<HTMLButtonElement | null>;
  onToggleSelected: (id: string) => void;
  onQuickTogglePin: (row: ArchiveSummary | CalculationSummary) => void;
  onOpen: (id: string, askCase?: boolean) => void;
  onOpenVerdict: (row: ArchiveSummary) => void;
  onBeginEdit: (id: string) => void;
  onSetDeleting: Dispatch<SetStateAction<string | null>>;
  onSetPurging: Dispatch<SetStateAction<string | null>>;
  onRestore: (id: string) => void;
}) {
  return (
    <Table density="compact" containerProps={{ className: "xy-aw-table-wrap" }} className="xy-aw-table">
      <thead>
        <tr>
          {tab === "local" && <th scope="col" className="w-9">选</th>}
          <th scope="col">档案名称</th>
          <th scope="col">技法</th>
          <th scope="col">分组 / 标签</th>
          <th scope="col">结果</th>
          <th scope="col">更新时间</th>
          <th scope="col" className="text-right">操作</th>
        </tr>
      </thead>
      <tbody>
        {renderedRows.map((row) => {
          const isPinned = rowPinned(row);
          const timeInfo = formatArchiveTime(row.updatedAt || row.createdAt);
          return (
            <tr key={row.id} className={isPinned ? "is-active" : ""}>
              {tab === "local" && (
                <td><RowSelectCheckbox row={row} selectedIds={selectedIds} onToggle={onToggleSelected} /></td>
              )}
              <td>
                <div className="xy-aw-table-name-cell">
                  {tab === "local" && view === "active" && row.id && (
                    <PinToggle row={row} busy={busy} onToggle={onQuickTogglePin} />
                  )}
                  <strong>{row.name}</strong>
                </div>
              </td>
              <td>
                <span className="tag xy-archive-kind-tag">{archiveKindLabel(row.kind)}</span>
              </td>
              <td>
                <div className="flex flex-wrap gap-1">
                  {rowGroup(row) && <span className="tag">分组：{rowGroup(row)}</span>}
                  {rowTags(row).map((t) => (
                    <span className="tag" key={t}>
                      {t}
                    </span>
                  ))}
                </div>
              </td>
              <td>{renderOutcomeContent(row, "table")}</td>
              <td className="xy-telemetry-num text-xs text-xy-text-secondary" title={timeInfo.exact}>
                {timeInfo.relative}
              </td>
              <td>
                <div className="xy-aw-table-actions">
                  {tab === "local" && view === "trash" ? (
                    <TrashRowActions id={row.id!} busy={busy} size="compact" onRestore={onRestore} onPurge={(id) => onSetPurging(id)} />
                  ) : (
                    <>
                      <ShadcnButton variant="default" size="compact" type="button" title="查看命盘" disabled={busy} onClick={() => onOpen(row.id!)}>
                        查看
                      </ShadcnButton>
                      {tab === "local" && row.recordType === "case" && row.id && (
                        <ShadcnButton
                          variant="outline"
                          size="compact"
                          type="button"
                          title="断语与结果"
                          disabled={busy}
                          onClick={() => onOpenVerdict(row as ArchiveSummary)}
                        >
                          断语
                        </ShadcnButton>
                      )}
                      {hasAskCase && row.id && !("restoreLabel" in row && row.restoreLabel) && (
                        <ShadcnButton variant="outline" size="compact" type="button" title="案例问策" disabled={busy} onClick={() => onOpen(row.id!, true)}>
                          问策
                        </ShadcnButton>
                      )}
                      <ShadcnButton
                        variant="outline"
                        size="compact"
                        type="button"
                        disabled={busy}
                        onClick={(event) => {
                          editOpener.current = event.currentTarget;
                          onBeginEdit(row.id!);
                        }}
                      >
                        编辑
                      </ShadcnButton>
                      <ShadcnButton variant="ghost" size="compact" type="button" disabled={busy} onClick={() => onSetDeleting(row.id!)}>
                        删除
                      </ShadcnButton>
                    </>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

export function ArchiveBatchBar({
  view,
  busy,
  selectedIds,
  batchTagInput,
  batchGroupInput,
  onChangeBatchTagInput,
  onChangeBatchGroupInput,
  onBatchAddTag,
  onBatchSetGroup,
  onExportRecordsAs,
  onBatchDeleteOrRestore,
  onRequestBatchPurge,
  onClearSelected,
}: {
  view: "active" | "trash";
  busy: boolean;
  selectedIds: string[];
  batchTagInput: string;
  batchGroupInput: string;
  onChangeBatchTagInput: (value: string) => void;
  onChangeBatchGroupInput: (value: string) => void;
  onBatchAddTag: () => void;
  onBatchSetGroup: () => void;
  onExportRecordsAs: (format: InterchangeExportFormat, onlyIds?: string[]) => void;
  onBatchDeleteOrRestore: () => void;
  onRequestBatchPurge: () => void;
  onClearSelected: () => void;
}) {
  return (
    <div className="xy-aw-batch-bar" role="region" aria-label="批量操作栏">
      <span className="xy-aw-batch-count">
        已选 <strong className="xy-telemetry-num">{selectedIds.length}</strong> 条档案
      </span>
      <div className="xy-aw-batch-actions">
        {view === "active" ? (
          <>
            <div className="xy-archive-batch-inline">
              <ShadcnInput
                value={batchTagInput}
                onChange={(e) => onChangeBatchTagInput(e.target.value)}
                placeholder="批量加标签"
                aria-label="批量添加标签"
                className="h-8 w-28 text-xs"
              />
              <ShadcnButton variant="outline" size="compact" type="button" disabled={busy || !batchTagInput.trim()} onClick={onBatchAddTag}>
                加标签
              </ShadcnButton>
            </div>
            <div className="xy-archive-batch-inline">
              <ShadcnInput
                value={batchGroupInput}
                onChange={(e) => onChangeBatchGroupInput(e.target.value)}
                placeholder="批量设分组"
                aria-label="批量设置分组"
                className="h-8 w-28 text-xs"
              />
              <ShadcnButton variant="outline" size="compact" type="button" disabled={busy} onClick={onBatchSetGroup}>
                设分组
              </ShadcnButton>
            </div>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger
                disabled={busy}
                render={<ShadcnButton variant="outline" size="sm" type="button" />}
              >
                <Download size={13} aria-hidden="true" />
                <span>批量导出</span>
                <ChevronDown size={12} aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent aria-label="批量导出格式">
                <DropdownMenuItem onClick={() => onExportRecordsAs("csv", selectedIds)}>导出表格 (.csv)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExportRecordsAs("md", selectedIds)}>导出阅读版文稿 (.md)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExportRecordsAs("json", selectedIds)}>导出完整备份 (.json)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExportRecordsAs("ndjson", selectedIds)}>进阶迁移格式 (.ndjson)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <ShadcnButton variant="destructive" size="sm" type="button" disabled={busy} onClick={onBatchDeleteOrRestore}>
              移入回收站
            </ShadcnButton>
          </>
        ) : (
          <>
            <ShadcnButton variant="outline" size="sm" type="button" disabled={busy} onClick={onBatchDeleteOrRestore}>
              批量恢复
            </ShadcnButton>
            <ShadcnButton variant="destructive" size="sm" type="button" disabled={busy} onClick={onRequestBatchPurge}>
              批量彻底删除
            </ShadcnButton>
          </>
        )}
        <ShadcnButton variant="ghost" size="sm" type="button" onClick={onClearSelected}>
          取消选择
        </ShadcnButton>
      </div>
    </div>
  );
}
