import { RotateCcw, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToastNotice } from "../../components/shared";
import type { LocalStorageMode } from "../../storage/serviceStorage";
import type { Session } from "../../types";
import type { BackupImportResult } from "../backup";
import { ARCHIVE_HISTORY_HANDOFF_WARNING } from "../repository";

export function ArchiveHeaderBar({
  tab,
  compact,
  showArchiveLocations,
  storageMode,
  storageWarning,
  browserBackupToken,
  busy,
  session,
  onChangeLocation,
  onSwitchToSqlite,
}: {
  tab: "local" | "cloud";
  compact: boolean;
  showArchiveLocations: boolean;
  storageMode: LocalStorageMode;
  storageWarning: string | null;
  browserBackupToken: string | null;
  busy: boolean;
  session: Session | null;
  onChangeLocation: (next: "local" | "cloud") => void;
  onSwitchToSqlite: () => void;
}) {
  return (
    <>
      <div className="xy-archive-header-bar">
        <div className="xy-archive-header-left">
          <section className="intro">
            <h2>命盘档案</h2>
          </section>
          {(!compact || showArchiveLocations) && (
            <TabsList fill={false} activateOnFocus className="actions xy-archive-loc-tabs" aria-label="档案位置">
              <TabsTrigger
                value="local"
                onClick={() => {
                  if (tab === "local") onChangeLocation("local");
                }}
              >
                本地
              </TabsTrigger>
              {showArchiveLocations && (
                <TabsTrigger
                  value="cloud"
                  onClick={() => {
                    if (tab === "cloud") onChangeLocation("cloud");
                  }}
                >
                  云端
                </TabsTrigger>
              )}
            </TabsList>
          )}
        </div>
        <p className="archive-location-summary" aria-label="当前档案位置">
          {tab === "local"
            ? `当前查看：本地档案（${storageMode === "sqlite" ? "本机档案库" : storageMode === "detecting" ? "存储位置检测中" : "当前浏览器"}）${showArchiveLocations ? "；与云端独立，需手动复制。" : "。"}`
            : session
              ? "当前查看：云端档案；与本地独立，需手动复制。"
              : "当前查看：云端档案；登录不会自动上传本地档案。"}
        </p>
      </div>

      {storageWarning && (
        <div role="status" className="archive-storage-warning">
          <span>{storageWarning}</span>{" "}
          {browserBackupToken && storageWarning !== ARCHIVE_HISTORY_HANDOFF_WARNING && (
            <ShadcnButton variant="outline" size="sm" type="button" disabled={busy} onClick={onSwitchToSqlite}>
              已保存备份，切换本机档案库
            </ShadcnButton>
          )}
        </div>
      )}
    </>
  );
}

export function ArchiveStatusBanners({
  tab,
  view,
  dragOver,
  error,
  undoTrash,
  busy,
  notice,
  report,
  onRestoreUndo,
  onDismissUndo,
  onConsumedNotice,
  onCloseReport,
}: {
  tab: "local" | "cloud";
  view: "active" | "trash";
  dragOver: boolean;
  error: string;
  undoTrash: { id: string; name: string } | null;
  busy: boolean;
  notice: string;
  report: BackupImportResult | null;
  onRestoreUndo: (id: string) => void;
  onDismissUndo: () => void;
  onConsumedNotice: () => void;
  onCloseReport: () => void;
}) {
  return (
    <>
      {dragOver && (
        <div className="xy-archive-drop-hint" role="status">
          松开导入档案备份
        </div>
      )}

      {error && (
        <p className="danger xy-archive-alert" role="alert">
          {error}
        </p>
      )}

      {undoTrash && tab === "local" && view === "active" && (
        <div className="xy-archive-undo-bar" role="status">
          <span>已将「{undoTrash.name}」移入回收站</span>
          <div className="xy-archive-undo-actions">
            <ShadcnButton variant="outline" size="compact" type="button" disabled={busy} onClick={() => onRestoreUndo(undoTrash.id)}>
              <RotateCcw size={12} aria-hidden="true" />
              <span>撤销</span>
            </ShadcnButton>
            <button type="button" className="xy-aw-search-clear" aria-label="关闭撤销提示" onClick={onDismissUndo}>
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <ToastNotice message={notice} onConsumed={onConsumedNotice} />

      {report && (
        <section className="card xy-archive-report" role="status">
          <div className="xy-archive-report-head">
            <h2>导入报告</h2>
            <button type="button" className="xy-aw-search-clear" aria-label="关闭导入报告" onClick={onCloseReport}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
          <p>
            共 {report.total} 条：导入 {report.imported}，跳过 {report.skipped}，冲突 {report.conflicts.length}
            ；旧版桌面档案 {report.legacyOnly}
            {report.trashed > 0 ? `；回收站 ${report.trashed}` : ""}。
          </p>
          {report.conflicts.map((row) => (
            <p key={row.id}>冲突记录 {row.id}：保留已有档案。</p>
          ))}
          {report.warnings.map((warning, index) => (
            <p key={index}>
              记录 {warning.recordId}：
              {warning.code === "legacy-only"
                ? "原始记录已完整保留，暂不支持在此还原盘面。"
                : warning.code === "unmapped-fields"
                  ? "以下信息项已按原样保留：" + warning.fields?.join("、")
                  : "缺少唯一标识，已分配新的本地编号。"}
            </p>
          ))}
        </section>
      )}
    </>
  );
}
