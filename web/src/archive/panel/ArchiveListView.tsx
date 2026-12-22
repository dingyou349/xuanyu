import { useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { Compass, MessageSquare, Pencil, Target } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import { Button as ShadcnButton } from "@/components/ui/button";
import { cloudArchivesEnabled } from "../../cloudCapabilities";
import type { CalculationSummary, Session } from "../../types";
import { archiveKindLabel, formatArchiveTime, type WorkspaceViewMode } from "../archiveWorkspacePrefs";
import type { InterchangeExportFormat } from "../interchangeExport";
import type { ArchiveRecord, ArchiveSummary } from "../types";
import { LOCAL_RENDER_CHUNK, rowDeletedAt, rowGroup, rowPinned, rowTags, type CloudListing } from "./archivePanelUtils";
import {
  ArchiveBatchBar,
  ArchiveTableView,
  PinToggle,
  RowSelectCheckbox,
  TrashRowActions,
  renderOutcomeContent,
} from "./ArchiveListSections";

export interface ArchiveListViewProps {
  tab: "local" | "cloud";
  view: "active" | "trash";
  session: Session | null;
  cloudListing: CloudListing | null;
  cloudPhase: "loading" | "ready" | "error";
  viewMode: WorkspaceViewMode;
  busy: boolean;
  batchMode: boolean;
  rows: Array<ArchiveSummary | CalculationSummary>;
  renderedRows: Array<ArchiveSummary | CalculationSummary>;
  selectedIds: string[];
  deleting: string | null;
  purging: string | null;
  batchTagInput: string;
  batchGroupInput: string;
  legacy: ArchiveRecord | null;
  hasAskCase: boolean;
  editOpener: MutableRefObject<HTMLButtonElement | null>;
  onLogin: () => void;
  onRetryCloud: () => void;
  onLoadMoreLocal: (delta: number) => void;
  onLoadMoreCloud: () => void;
  onToggleSelected: (id: string) => void;
  onClearSelected: () => void;
  onQuickTogglePin: (row: ArchiveSummary | CalculationSummary) => void;
  onOpen: (id: string, askCase?: boolean) => void;
  onOpenVerdict: (row: ArchiveSummary) => void;
  onBeginEdit: (id: string) => void;
  onTransfer: (id: string) => void;
  onSetDeleting: Dispatch<SetStateAction<string | null>>;
  onRemove: (id: string, name?: string) => void;
  onSetPurging: Dispatch<SetStateAction<string | null>>;
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
  onChangeBatchTagInput: (value: string) => void;
  onChangeBatchGroupInput: (value: string) => void;
  onBatchAddTag: () => void;
  onBatchSetGroup: () => void;
  onExportRecordsAs: (format: InterchangeExportFormat, onlyIds?: string[]) => void;
  onBatchDeleteOrRestore: () => void;
  onBatchPurge: () => void;
  onCloseLegacy: () => void;
}

export function ArchiveListView({
  tab, view, session, cloudListing, cloudPhase, viewMode, busy, batchMode, rows, renderedRows, selectedIds,
  deleting, purging, batchTagInput, batchGroupInput, legacy, hasAskCase, editOpener,
  onLogin, onRetryCloud, onLoadMoreLocal, onLoadMoreCloud, onToggleSelected, onClearSelected, onQuickTogglePin,
  onOpen, onOpenVerdict, onBeginEdit, onTransfer, onSetDeleting, onRemove, onSetPurging, onRestore, onPurge,
  onChangeBatchTagInput, onChangeBatchGroupInput, onBatchAddTag, onBatchSetGroup, onExportRecordsAs,
  onBatchDeleteOrRestore, onBatchPurge, onCloseLegacy,
}: ArchiveListViewProps) {
  const [confirmBatchPurge, setConfirmBatchPurge] = useState(false);
  const tableDeletingRow = viewMode === "table" && deleting ? rows.find((r) => r.id === deleting) ?? null : null;
  const tablePurgingRow = viewMode === "table" && purging ? rows.find((r) => r.id === purging) ?? null : null;
  return (
    <>
      {tab === "cloud" && !session ? (
        <section className="card empty">
          <h2>云端档案需要登录</h2>
          <p>登录不会自动上传或下载档案。</p>
          <ShadcnButton variant="default" type="button" onClick={onLogin}>
            登录 / 注册
          </ShadcnButton>
        </section>
      ) : (
        <>
          {tab === "cloud" && cloudPhase === "loading" && <p role="status">正在读取云端档案…</p>}
          {tab === "cloud" && cloudPhase === "error" && (
            <section className="card empty">
              <p className="danger" role="alert">
                {cloudListing?.error}
              </p>
              <ShadcnButton type="button" variant="outline" onClick={onRetryCloud}>
                重试读取云端档案
              </ShadcnButton>
            </section>
          )}
          {rows.length === 0 && (tab === "local" || cloudPhase === "ready") && (
            <div className="card empty">
              {tab === "cloud" && cloudListing?.nextOffset !== undefined
                ? "已加载的云端档案中暂无匹配项。"
                : `暂无匹配的${tab === "local" ? (view === "trash" ? "回收站" : "本地") : "云端"}档案。`}
            </div>
          )}

          {rows.length > 0 && viewMode === "card" && (
            <div className="archive-grid">
              {renderedRows.map((row) => {
                const isPinned = rowPinned(row);
                const isSelected = row.id ? selectedIds.includes(row.id) : false;
                const timeInfo = formatArchiveTime(row.updatedAt || row.createdAt);
                const deletedInfo = rowDeletedAt(row) ? formatArchiveTime(rowDeletedAt(row)) : null;
                return (
                  <article
                    className={`xy-ios-glass-card archive-item ${isPinned ? "is-pinned" : ""} ${isSelected ? "is-selected" : ""}`}
                    key={row.id}
                  >
                    <div className="xy-archive-card-meta-row">
                      <div className="xy-archive-card-tags">
                        {batchMode && tab === "local" && row.id && (
                          <RowSelectCheckbox row={row} selectedIds={selectedIds} onToggle={onToggleSelected} />
                        )}
                        <span className="tag xy-archive-kind-tag">
                          {row.recordType === "case" ? "案例" : "命盘"} · {archiveKindLabel(row.kind)}
                        </span>
                        {isPinned && <span className="tag xy-archive-pin-badge">置顶</span>}
                        {rowGroup(row) && <span className="tag">分组：{rowGroup(row)}</span>}
                        {rowTags(row).map((tag) => (
                          <span className="tag" key={tag}>
                            {tag}
                          </span>
                        ))}
                      </div>
                      {tab === "local" && view === "active" && row.id && (
                        <PinToggle row={row} busy={busy} onToggle={onQuickTogglePin} />
                      )}
                    </div>

                    <h2>{row.name}</h2>

                    {("notesPreview" in row ? row.notesPreview : [...(row.notes ?? "")].slice(0, 200).join("")) ? (
                      <p className="xy-archive-notes-preview">
                        {"notesPreview" in row ? row.notesPreview : [...(row.notes ?? "")].slice(0, 200).join("")}
                      </p>
                    ) : null}

                    {renderOutcomeContent(row, "card")}

                    {"restoreLabel" in row && row.restoreLabel && (
                      <p className="xy-archive-restore-badge">{row.restoreLabel}</p>
                    )}

                    <div className="xy-archive-time-row xy-telemetry-num">
                      <small title={timeInfo.exact}>
                        {timeInfo.relative}
                        {timeInfo.exact && timeInfo.relative !== timeInfo.exact ? ` · ${timeInfo.exact}` : ""}
                      </small>
                      {deletedInfo && <small>已删除：{deletedInfo.exact || rowDeletedAt(row)}</small>}
                    </div>

                    <div className="actions">
                      {tab === "local" && view === "trash" ? (
                        <TrashRowActions id={row.id!} busy={busy} size="sm" onRestore={onRestore} onPurge={(id) => onSetPurging(id)} />
                      ) : (
                        <>
                          <ShadcnButton variant="default" size="sm" type="button" disabled={busy} onClick={() => onOpen(row.id!)}>
                            <Compass size={13} aria-hidden="true" />
                            <span>{"restoreLabel" in row && row.restoreLabel ? "查看原始档案" : "查看命盘"}</span>
                          </ShadcnButton>
                          {hasAskCase && row.id && !("restoreLabel" in row && row.restoreLabel) && (
                            <ShadcnButton type="button" variant="outline" size="sm" disabled={busy} onClick={() => onOpen(row.id!, true)}>
                              <MessageSquare size={13} aria-hidden="true" />
                              <span>案例问策</span>
                            </ShadcnButton>
                          )}
                          {tab === "local" && view === "active" && row.recordType === "case" && row.id && (
                            <ShadcnButton
                              variant="outline"
                              size="sm"
                              type="button"
                              disabled={busy}
                              onClick={() => onOpenVerdict(row as ArchiveSummary)}
                            >
                              <Target size={12} aria-hidden="true" />
                              <span>断语与结果</span>
                            </ShadcnButton>
                          )}
                          <ShadcnButton
                            variant="outline"
                            size="sm"
                            type="button"
                            disabled={busy}
                            onClick={(event) => {
                              editOpener.current = event.currentTarget;
                              onBeginEdit(row.id!);
                            }}
                          >
                            <Pencil size={12} aria-hidden="true" />
                            <span>编辑</span>
                          </ShadcnButton>
                          {cloudArchivesEnabled() && (
                            <ShadcnButton variant="outline" size="sm" type="button" disabled={busy} onClick={() => onTransfer(row.id!)}>
                              {tab === "local" ? "复制到云端" : "复制到本地"}
                            </ShadcnButton>
                          )}
                          <ShadcnButton
                            variant="ghost"
                            size="sm"
                            type="button"
                            disabled={busy}
                            className="danger quiet xy-archive-delete-btn"
                            onClick={() => onSetDeleting(row.id!)}
                          >
                            删除
                          </ShadcnButton>
                        </>
                      )}
                    </div>

                    {deleting === row.id && (
                      <div className="delete-confirm">
                        <p>
                          {tab === "local"
                            ? `确认将“${row.name}”的本地档案移入回收站？可在回收站中恢复或彻底删除。`
                            : `确认删除“${row.name}”的云端档案？此操作不可恢复。`}
                        </p>
                        <div className="actions">
                          <ShadcnButton variant="destructive" size="sm" type="button" disabled={busy} onClick={() => onRemove(row.id!, row.name)}>
                            确认删除
                          </ShadcnButton>
                          <ShadcnButton variant="ghost" size="sm" type="button" onClick={() => onSetDeleting(null)}>
                            取消
                          </ShadcnButton>
                        </div>
                      </div>
                    )}

                    {purging === row.id && (
                      <div className="delete-confirm">
                        <p>彻底删除“{row.name}”？此操作不可恢复。</p>
                        <div className="actions">
                          <ShadcnButton variant="destructive" size="sm" type="button" disabled={busy} onClick={() => onPurge(row.id!)}>
                            确认彻底删除
                          </ShadcnButton>
                          <ShadcnButton variant="ghost" size="sm" type="button" onClick={() => onSetPurging(null)}>
                            取消
                          </ShadcnButton>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {rows.length > 0 && viewMode === "table" && (
            <ArchiveTableView
              tab={tab}
              view={view}
              busy={busy}
              renderedRows={renderedRows}
              selectedIds={selectedIds}
              hasAskCase={hasAskCase}
              editOpener={editOpener}
              onToggleSelected={onToggleSelected}
              onQuickTogglePin={onQuickTogglePin}
              onOpen={onOpen}
              onOpenVerdict={onOpenVerdict}
              onBeginEdit={onBeginEdit}
              onSetDeleting={onSetDeleting}
              onSetPurging={onSetPurging}
              onRestore={onRestore}
            />
          )}

          {tab === "local" && rows.length > renderedRows.length && (
            <div className="mt-3 flex justify-center">
              <ShadcnButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onLoadMoreLocal(LOCAL_RENDER_CHUNK)}
              >
                显示更多（已显示 {renderedRows.length} / {rows.length} 条）
              </ShadcnButton>
            </div>
          )}

          {tab === "cloud" && cloudListing?.phase === "ready" && cloudListing.nextOffset !== undefined && (
            <div className="mt-3 flex justify-center">
              <ShadcnButton type="button" variant="outline" onClick={onLoadMoreCloud}>
                加载更多云端档案
              </ShadcnButton>
            </div>
          )}
        </>
      )}

      {tab === "local" && selectedIds.length > 0 && (
        <ArchiveBatchBar
          view={view}
          busy={busy}
          selectedIds={selectedIds}
          batchTagInput={batchTagInput}
          batchGroupInput={batchGroupInput}
          onChangeBatchTagInput={onChangeBatchTagInput}
          onChangeBatchGroupInput={onChangeBatchGroupInput}
          onBatchAddTag={onBatchAddTag}
          onBatchSetGroup={onBatchSetGroup}
          onExportRecordsAs={onExportRecordsAs}
          onBatchDeleteOrRestore={onBatchDeleteOrRestore}
          onRequestBatchPurge={() => setConfirmBatchPurge(true)}
          onClearSelected={onClearSelected}
        />
      )}

      {legacy && (
        <section className="card xy-archive-legacy-card">
          <h2>{legacy.name} · 旧版桌面档案</h2>
          <p>原始记录已完整保留，当前暂不支持在此还原为可计算命盘或上传云端。</p>
          <p>暂未识别的信息项：{legacy.legacy?.unmappedFields.join("、") || "无"}</p>
          <pre className="raw-result">{JSON.stringify(legacy.legacy?.raw, null, 2)}</pre>
          <ShadcnButton variant="outline" size="sm" type="button" onClick={onCloseLegacy}>
            关闭原始档案
          </ShadcnButton>
        </section>
      )}
      <ConfirmDialog
        open={Boolean(tableDeletingRow || tablePurgingRow || confirmBatchPurge)} busy={busy}
        title={confirmBatchPurge ? "批量彻底删除档案" : tablePurgingRow ? "彻底删除档案" : tab === "local" ? "移入回收站" : "删除云端档案"}
        description={confirmBatchPurge ? `确认彻底删除已选的 ${selectedIds.length} 条档案？删除后不可恢复。` : tablePurgingRow ? `确认彻底删除“${tablePurgingRow.name}”？此操作不可恢复。` : tableDeletingRow ? (tab === "local" ? `确认将“${tableDeletingRow.name}”移入回收站？可在回收站中恢复或彻底删除。` : `确认删除“${tableDeletingRow.name}”的云端档案？此操作不可恢复。`) : ""}
        confirmLabel={confirmBatchPurge || tablePurgingRow ? "确认彻底删除" : "确认删除"}
        onCancel={() => { setConfirmBatchPurge(false); onSetDeleting(null); onSetPurging(null); }}
        onConfirm={() => { if (confirmBatchPurge) { setConfirmBatchPurge(false); onBatchPurge(); } else if (tablePurgingRow?.id) { onPurge(tablePurgingRow.id); } else if (tableDeletingRow?.id) { onRemove(tableDeletingRow.id, tableDeletingRow.name); } }}
      />
    </>
  );
}
