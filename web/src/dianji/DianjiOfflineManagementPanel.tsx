import { useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  Cloud,
  Download,
  HardDrive,
  Pause,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { getSession } from "../api/sessionState";
import { SwitchField } from "../components/shared/SwitchField";
import { ConfirmDialog } from "../components/ui/adaptive-dialog";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  clearManagedCloudDianjiOfflineCache,
  getCloudDianjiOfflineSnapshot,
  subscribeCloudDianjiOffline,
  syncCloudDianjiBooksNow,
} from "./cloudDianjiOfflineManager";
import { formatOfflineBytes, requestDianjiPersistentStorage } from "./dianjiOffline";
import {
  checkAndApplyDianjiUpdate,
  clearManagedDianjiOfflineCache,
  getDianjiOfflineManagerSnapshot,
  pauseDianjiDownload,
  refreshDianjiOfflineSnapshot,
  resumeDianjiDownload,
  startManualDianjiDownload,
  subscribeDianjiOfflineManager,
  toggleDianjiAutoDownload,
  verifyAndRepairDianjiCache,
  type DianjiPauseReason,
} from "./dianjiOfflineManager";

function pauseReasonLabel(reason: DianjiPauseReason): string {
  if (reason === "save-data") return "省流模式下已自动暂停，关闭省流后自动恢复";
  if (reason === "slow-network") return "当前网络较慢，恢复高速网络后自动继续";
  if (reason === "offline") return "当前处于离线状态，联网后自动继续";
  if (reason === "quota") return "本机剩余存储空间偏低，释放空间后可继续缓存";
  if (reason === "user") return "已暂停后台缓存，随时可点击继续";
  return "";
}

function stageLabel(stage: string): string {
  if (stage === "assets") return "正在准备离线组件…";
  if (stage === "database") return "正在缓存 186 部古籍全库…";
  if (stage === "verifying") return "正在校验全库完整性…";
  return "正在写入本机离线存储…";
}

export interface DianjiOfflineManagementPanelProps {
  compact?: boolean;
}

export function DianjiOfflineManagementPanel({ compact = false }: DianjiOfflineManagementPanelProps) {
  const mgr = useSyncExternalStore(
    subscribeDianjiOfflineManager,
    getDianjiOfflineManagerSnapshot,
    getDianjiOfflineManagerSnapshot,
  );
  const cloud = useSyncExternalStore(
    subscribeCloudDianjiOffline,
    getCloudDianjiOfflineSnapshot,
    getCloudDianjiOfflineSnapshot,
  );

  const [pendingClearMode, setPendingClearMode] = useState<null | "pack" | "all" | "cloud">(null);
  const [persisting, setPersisting] = useState(false);

  const status = mgr.status;
  const offlineReady = Boolean(status?.fullLibraryReady);
  const isBusy = mgr.jobState === "downloading" || mgr.jobState === "verifying";
  const isPaused = mgr.jobState === "paused";
  const isBundled = status?.mode === "bundled";
  const targetLabel = formatOfflineBytes(status?.targetBytes || 21_750_000);
  const hasSession = Boolean(getSession()?.user.id);
  const showCloudSection = hasSession || cloud.summary.bookCount > 0;
  const pauseText = pauseReasonLabel(mgr.pauseReason);

  const handleEnablePersist = async () => {
    if (persisting) return;
    setPersisting(true);
    try {
      await requestDianjiPersistentStorage();
      await refreshDianjiOfflineSnapshot();
    } finally {
      setPersisting(false);
    }
  };

  return (
    <div className={`flex flex-col gap-3 text-xs leading-relaxed${compact ? "" : " gap-3.5"}`} data-testid="dianji-offline-panel">
      {isBundled ? (
        <>
          <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3.5 text-xy-text">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-4 text-xy-success" aria-hidden="true" />
              <span>全库 186 种典籍已随本机客户端内置</span>
            </div>
            <p className="mt-1.5 text-xy-text-secondary">
              文字版古籍与 662 万字全文检索默认完全在本机脱机运行，无需联网下载（影印本扫描页首次翻阅需联网，浏览后自动留存本机）。你还可以在任意书目「详情」或阅读器内导出单书离线电子书。
            </p>
          </div>
          {showCloudSection && (
            <div className="rounded-lg border border-xy-border bg-xy-surface p-3.5 text-xy-text-secondary">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-xy-text">
                  <Cloud className="size-3.5 text-xy-accent" aria-hidden="true" />
                  <span>我的云典离线缓存</span>
                </div>
                <span className="xy-telemetry-num text-[11px] text-xy-text-muted tabular-nums">
                  已缓存 {cloud.summary.completeBookCount} 部
                  {cloud.summary.chapterCount > 0 ? ` · ${cloud.summary.chapterCount} 卷` : ""}
                  {cloud.summary.pdfCount > 0 ? ` · ${cloud.summary.pdfCount} 份 PDF` : ""}
                  {cloud.summary.totalBytes > 0 ? ` · ${formatOfflineBytes(cloud.summary.totalBytes)}` : ""}
                </span>
              </div>
              <p className="mt-1">
                你上传到个人云盘的文字书（TXT / MD / EPUB）与 5 MB 以内 PDF 会在空闲时自动增量缓存到本机；超大 PDF 会在打开预览或点击单书「缓存离线」时保存。退出登录后会自动清理本机个人云典缓存。
              </p>
              {cloud.syncing && (
                <p className="mt-1.5 text-[11px] text-xy-accent" role="status">
                  正在同步云典{cloud.activeFileTitle ? `《${cloud.activeFileTitle}》` : ""}
                  {cloud.totalBooks > 0 ? `（${cloud.doneBooks}/${cloud.totalBooks}）` : "…"}
                </p>
              )}
              {cloud.error && (
                <p className="mt-1.5 text-[11px] text-xy-danger" role="alert">{cloud.error}</p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {hasSession && (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={cloud.syncing || !status?.online}
                    onClick={() => void syncCloudDianjiBooksNow({ manual: true, includeLargePdfs: false })}
                  >
                    <RefreshCw className={`size-3.5${cloud.syncing ? " animate-spin" : ""}`} aria-hidden="true" />
                    {cloud.syncing ? "同步中…" : "立即同步云典"}
                  </Button>
                )}
                {cloud.summary.bookCount > 0 && !cloud.syncing && (
                  <Button size="xs" variant="ghost" onClick={() => setPendingClearMode("cloud")}>
                    <Trash2 className="size-3.5" aria-hidden="true" /> 释放云典缓存
                  </Button>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="rounded-lg border border-xy-border bg-xy-surface p-3.5">
            <SwitchField
              size="sm"
              checked={mgr.autoEnabled}
              onChange={(checked) => toggleDianjiAutoDownload(checked)}
              label="空闲时自动后台缓存典籍"
              subtitle="空闲且网络顺畅时自动在后台缓存 186 部古籍全库及你的云典文字书，发版时静默热更新；省流或 2G 网络下自动暂停。"
              data-testid="dianji-auto-offline-switch"
            />
          </div>

          <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-xy-text">
                {offlineReady ? (
                  <CheckCircle2 className="size-4 text-xy-success" aria-hidden="true" />
                ) : (
                  <HardDrive className="size-4 text-xy-accent" aria-hidden="true" />
                )}
                <span>
                  {offlineReady
                    ? "全库 186 部古籍已保存在本机"
                    : "186 部古籍全库（662 万字 · 含全文检索）"}
                </span>
              </div>
              <Badge variant={offlineReady ? "success" : "outline"} className="text-[11px] tabular-nums">
                {offlineReady
                  ? formatOfflineBytes(status?.fullLibraryBytes || status?.targetBytes || 21_750_000)
                  : `约 ${targetLabel}`}
              </Badge>
            </div>

            <p className="mt-1.5 text-xy-text-secondary">
              {offlineReady
                ? `离线全库已就绪${status?.cachedAt ? `（缓存于 ${new Date(status.cachedAt).toLocaleDateString()}）` : ""}${status?.booksVersion ? ` · 版本 ${status.booksVersion.slice(0, 8)}` : ""}，断网也可秒开任意典籍与全文检索。`
                : "缓存一次后持久保存在本机，切换页面不会中断下载，断网也可查阅全部 186 部古籍目录、文字正文与全文检索。"}
            </p>

            {status && status.storagePersisted !== null && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-xy-border bg-xy-surface px-2.5 py-1.5 text-[11px] text-xy-text-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className={`size-3.5 ${status.storagePersisted ? "text-xy-success" : "text-xy-text-muted"}`} aria-hidden="true" />
                  {status.storagePersisted
                    ? "持久存储保护已开启，不易被系统自动清理"
                    : "防清理保护未开启，建议开启以长期保留离线书库"}
                </span>
                {status.storagePersisted === false && (
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={persisting}
                    onClick={() => void handleEnablePersist()}
                  >
                    {persisting ? "正在开启…" : "开启防清理保护"}
                  </Button>
                )}
              </div>
            )}

            {isBusy && mgr.progress && (
              <div className="mt-3 flex flex-col gap-1.5" role="status" aria-live="polite">
                <div className="flex items-center justify-between text-[11px] text-xy-text-muted">
                  <span>{stageLabel(mgr.progress.stage)}</span>
                  <span className="xy-telemetry-num tabular-nums">
                    {formatOfflineBytes(mgr.progress.loadedBytes)} / {formatOfflineBytes(mgr.progress.totalBytes)} · {mgr.progress.percent}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-xy-border">
                  <div
                    className="h-full bg-xy-accent transition-[width] duration-150"
                    style={{ width: `${mgr.progress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {mgr.jobState === "queued" && !offlineReady && (
              <p className="mt-2 text-[11px] text-xy-text-muted" role="status">
                已加入空闲队列，稍后将在后台静默缓存，你也可以点击下方按钮立即下载。
              </p>
            )}

            {isPaused && pauseText && (
              <p className="mt-2 text-[11px] text-xy-text-secondary" role="status">{pauseText}</p>
            )}

            {mgr.lastUpdateNotice && (
              <p className="mt-2 text-[11px] text-xy-accent" role="status">{mgr.lastUpdateNotice}</p>
            )}

            {mgr.verifyReport && (
              <p className="mt-2 text-[11px] text-xy-text-secondary" role="status">
                {mgr.verifyReport.corruptedFiles > 0
                  ? `检测到 ${mgr.verifyReport.corruptedFiles} 项异常文件并已清理，点击下方按钮即可重新下载修复。`
                  : mgr.verifyReport.missingFiles > 0
                    ? `已核验 ${mgr.verifyReport.validFiles} 项完整，另有 ${mgr.verifyReport.missingFiles} 项尚未缓存。`
                    : `校验通过：全部 ${mgr.verifyReport.validFiles} 项典籍离线文件完整可用（${formatOfflineBytes(mgr.verifyReport.bytes)}）。`}
              </p>
            )}

            {mgr.error && (
              <p className="mt-2 text-xy-danger" role="alert">{mgr.error}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isBusy ? (
                <Button size="xs" variant="outline" onClick={pauseDianjiDownload}>
                  <Pause className="size-3.5" aria-hidden="true" /> 暂停缓存
                </Button>
              ) : offlineReady ? (
                <>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={mgr.checkingUpdate}
                    onClick={() => void checkAndApplyDianjiUpdate({ silent: false, priority: "foreground" })}
                  >
                    <RefreshCw className={`size-3.5${mgr.checkingUpdate ? " animate-spin" : ""}`} aria-hidden="true" />
                    {mgr.checkingUpdate ? "正在检查更新…" : "检查更新"}
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void verifyAndRepairDianjiCache()}
                  >
                    <ShieldCheck className="size-3.5" aria-hidden="true" /> 校验完整性
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setPendingClearMode("pack")}>
                    <Trash2 className="size-3.5" aria-hidden="true" /> 释放全库缓存
                  </Button>
                </>
              ) : (
                <Button
                  size="xs"
                  disabled={!status?.cacheSupported}
                  onClick={() => void (isPaused ? resumeDianjiDownload() : startManualDianjiDownload(false))}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  {isPaused ? "继续下载全库" : `立即下载全库（约 ${targetLabel}）`}
                </Button>
              )}
            </div>
          </div>

          {showCloudSection && (
            <div className="rounded-lg border border-xy-border bg-xy-surface p-3.5 text-xy-text-secondary">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-xy-text">
                  <Cloud className="size-3.5 text-xy-accent" aria-hidden="true" />
                  <span>我的云典离线缓存</span>
                </div>
                <span className="xy-telemetry-num text-[11px] text-xy-text-muted tabular-nums">
                  已缓存 {cloud.summary.completeBookCount} 部
                  {cloud.summary.chapterCount > 0 ? ` · ${cloud.summary.chapterCount} 卷` : ""}
                  {cloud.summary.pdfCount > 0 ? ` · ${cloud.summary.pdfCount} 份 PDF` : ""}
                  {cloud.summary.totalBytes > 0 ? ` · ${formatOfflineBytes(cloud.summary.totalBytes)}` : ""}
                </span>
              </div>
              <p className="mt-1">
                你上传到个人云盘的文字书（TXT / MD / EPUB）与 5 MB 以内 PDF 会在空闲时自动增量缓存到本机；超大 PDF 会在打开预览或点击单书「缓存离线」时保存。退出登录后会自动清理本机个人云典缓存。
              </p>
              {cloud.syncing && (
                <p className="mt-1.5 text-[11px] text-xy-accent" role="status">
                  正在同步云典{cloud.activeFileTitle ? `《${cloud.activeFileTitle}》` : ""}
                  {cloud.totalBooks > 0 ? `（${cloud.doneBooks}/${cloud.totalBooks}）` : "…"}
                </p>
              )}
              {cloud.error && (
                <p className="mt-1.5 text-[11px] text-xy-danger" role="alert">{cloud.error}</p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {hasSession && (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={cloud.syncing || !status?.online}
                    onClick={() => void syncCloudDianjiBooksNow({ manual: true, includeLargePdfs: false })}
                  >
                    <RefreshCw className={`size-3.5${cloud.syncing ? " animate-spin" : ""}`} aria-hidden="true" />
                    {cloud.syncing ? "同步中…" : "立即同步云典"}
                  </Button>
                )}
                {cloud.summary.bookCount > 0 && !cloud.syncing && (
                  <Button size="xs" variant="ghost" onClick={() => setPendingClearMode("cloud")}>
                    <Trash2 className="size-3.5" aria-hidden="true" /> 释放云典缓存
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-xy-border bg-xy-surface p-3.5 text-xy-text-secondary">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-xy-text">已读典籍自动离线留存</strong>
              <span className="xy-telemetry-num text-[11px] text-xy-text-muted tabular-nums">
                已留存 {status?.cachedBookCount ?? 0} 部 · {status?.cachedChapterCount ?? 0} 卷
              </span>
            </div>
            <p className="mt-1">
              即使关闭全库自动缓存，凡打开过的典籍目录与卷目仍会自动留存在本机，断网可继续阅读；如需带至电纸书或其他设备，可在书目「详情」或阅读器内导出单书电子书。
            </p>
            {(status?.cachedBookCount ?? 0) > 0 && !isBusy && (
              <div className="mt-2">
                <Button size="xs" variant="ghost" onClick={() => setPendingClearMode("all")}>
                  清空全部典籍离线缓存（含自动留存）
                </Button>
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={pendingClearMode !== null}
        busy={isBusy || cloud.syncing}
        title={
          pendingClearMode === "cloud"
            ? "释放我的云典本地缓存"
            : pendingClearMode === "all"
              ? "清空全部典籍离线缓存"
              : "释放全库离线缓存"
        }
        description={
          pendingClearMode === "cloud"
            ? "仅清理本机离线副本，不会删除你保存在云端的典籍文件，联网后可随时重新同步，确认释放？"
            : pendingClearMode === "all"
              ? `将清除约 ${targetLabel} 古籍全库离线包以及已读典籍的自动离线留存，后续断网将无法阅读，确认清空？`
              : `将释放约 ${targetLabel} 古籍全库离线缓存，再次离线阅读全库需重新下载，确认释放？`
        }
        confirmLabel={pendingClearMode === "all" ? "确认清空" : "确认释放"}
        onCancel={() => setPendingClearMode(null)}
        onConfirm={() => {
          const mode = pendingClearMode;
          setPendingClearMode(null);
          if (mode === "cloud") {
            void clearManagedCloudDianjiOfflineCache();
          } else {
            void clearManagedDianjiOfflineCache(mode === "all");
          }
        }}
      />
    </div>
  );
}
