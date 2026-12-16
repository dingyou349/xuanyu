import React from "react";
import { CheckCircle2, Download, ExternalLink, HardDrive, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "../components/ui/adaptive-dialog";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../components/ui/dialog";
import {
  formatOfflineBytes,
  type DianjiOfflineProgress,
  type DianjiOfflineStatus,
} from "./dianjiOffline";
import type { DianjiAboutResponse } from "./dianjiTypes";

export function DianJiWorkspaceDialogs({
  offlineOpen,
  onChangeOfflineOpen,
  offlineStatus,
  offlineReady,
  offlineBusy,
  offlineProgress,
  offlineError,
  onStartOfflineDownload,
  onCancelOfflineDownload,
  pendingClearMode,
  onChangePendingClearMode,
  onConfirmClearOfflineCache,
  aboutOpen,
  onChangeAboutOpen,
  aboutData,
}: {
  offlineOpen: boolean;
  onChangeOfflineOpen: (open: boolean) => void;
  offlineStatus: DianjiOfflineStatus | null;
  offlineReady: boolean;
  offlineBusy: boolean;
  offlineProgress: DianjiOfflineProgress | null;
  offlineError: string;
  onStartOfflineDownload: () => void;
  onCancelOfflineDownload: () => void;
  pendingClearMode: null | "pack" | "all";
  onChangePendingClearMode: (mode: null | "pack" | "all") => void;
  onConfirmClearOfflineCache: (includeAuto: boolean) => void;
  aboutOpen: boolean;
  onChangeAboutOpen: (open: boolean) => void;
  aboutData: DianjiAboutResponse | null;
}) {
  return (
    <>
      <Dialog open={offlineOpen} onOpenChange={onChangeOfflineOpen}>
        <DialogContent showCloseButton={false} className="sm:max-w-lg p-0" data-testid="dianji-offline-dialog">
          <div className="flex max-h-[82vh] flex-col gap-4 overflow-y-auto p-5 text-xs leading-relaxed">
            <div className="flex items-start justify-between gap-3 border-b border-xy-border pb-3">
              <div>
                <DialogTitle className="font-serif text-lg font-semibold">
                  本地离线阅读与书库管理
                </DialogTitle>
                <p className="mt-1 text-xy-text-muted">
                  断网或外出时亦可随时研读古籍、检索全文，并完整保留版本与开放来源署名。
                </p>
              </div>
              <Button variant="ghost" size="icon-xs" aria-label="关闭离线管理" onClick={() => onChangeOfflineOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>

            {offlineStatus?.mode === "bundled" ? (
              <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3.5 text-xy-text">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="size-4 text-xy-success" />
                  <span>全库 186 种典籍已随本机桌面版内置</span>
                </div>
                <p className="mt-1.5 text-xy-text-secondary">
                  文字版古籍与 662 万字全文检索默认完全在本地脱机运行（影印本扫描页首次翻阅需联网，浏览后自动留存本机）。你还可以在任意书目「详情」或阅读器内导出单书离线电子书。
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-xy-text">
                      {offlineReady ? (
                        <CheckCircle2 className="size-4 text-xy-success" />
                      ) : (
                        <HardDrive className="size-4 text-xy-accent" />
                      )}
                      <span>
                        {offlineReady
                          ? "全库 186 种典籍已持久缓存在本机"
                          : "一键离线缓存全库（186 种 · 662 万字）"}
                      </span>
                    </div>
                    <Badge variant={offlineReady ? "success" : "outline"} className="text-[11px]">
                      {offlineReady
                        ? formatOfflineBytes(offlineStatus?.fullLibraryBytes || 21_750_000)
                        : "约 21.5 MB"}
                    </Badge>
                  </div>

                  <p className="mt-1.5 text-xy-text-secondary">
                    {offlineReady
                      ? `离线全库已就绪${offlineStatus?.cachedAt ? `（缓存于 ${new Date(offlineStatus.cachedAt).toLocaleDateString()}）` : ""}，即使完全断网也可秒开任意典籍与全文检索。`
                      : "下载一次后持久保存在当前设备的本地离线存储中，无网络时仍可阅读全部 186 种文字典籍并全文检索。"}
                  </p>

                  {offlineBusy && offlineProgress && (
                    <div className="mt-3 flex flex-col gap-1.5" role="status" aria-live="polite">
                      <div className="flex items-center justify-between text-[11px] text-xy-text-muted">
                        <span>
                          {offlineProgress.stage === "assets"
                            ? "正在准备离线组件…"
                            : offlineProgress.stage === "database"
                              ? "正在下载 186 种典籍全库…"
                              : "正在写入本机持久存储…"}
                        </span>
                        <span className="xy-telemetry-num">
                          {formatOfflineBytes(offlineProgress.loadedBytes)} / {formatOfflineBytes(offlineProgress.totalBytes)} · {offlineProgress.percent}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-xy-border">
                        <div
                          className="h-full bg-xy-accent transition-[width] duration-150"
                          style={{ width: `${offlineProgress.percent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {offlineError && (
                    <p className="mt-2 text-xy-danger" role="alert">{offlineError}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {offlineBusy ? (
                      <Button size="xs" variant="outline" onClick={onCancelOfflineDownload}>
                        取消下载
                      </Button>
                    ) : offlineReady ? (
                      <>
                        <Button size="xs" variant="outline" onClick={onStartOfflineDownload}>
                          <Download className="size-3.5" /> 更新离线全库
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => onChangePendingClearMode("pack")}>
                          <Trash2 className="size-3.5" /> 释放全库缓存
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="xs"
                        disabled={!offlineStatus?.cacheSupported}
                        onClick={onStartOfflineDownload}
                      >
                        <Download className="size-3.5" /> 一键缓存全库（约 21.5 MB）
                      </Button>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-xy-border bg-xy-surface p-3.5 text-xy-text-secondary">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-xy-text">已读典籍自动离线留存</strong>
                    <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                      已自动留存 {offlineStatus?.cachedBookCount ?? 0} 部 · {offlineStatus?.cachedChapterCount ?? 0} 卷
                    </span>
                  </div>
                  <p className="mt-1">
                    即使暂未下载全库，凡在书房打开过的典籍目录与卷目均会自动缓存至本机，断网后可继续阅读；如需带至其他设备或电纸书，请在书目「详情」或阅读器内导出单文件 HTML 电子书、Markdown 或 TXT（自带版本与开放许可牌记）。
                  </p>
                  {(offlineStatus?.cachedBookCount ?? 0) > 0 && !offlineBusy && (
                    <div className="mt-2">
                      <Button size="xs" variant="ghost" onClick={() => onChangePendingClearMode("all")}>
                        清空全部离线缓存（含自动留存）
                      </Button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={aboutOpen} onOpenChange={onChangeAboutOpen}>
        <DialogContent showCloseButton={false} className="sm:max-w-2xl p-0">
          <div className="flex max-h-[82vh] flex-col gap-4 overflow-y-auto p-5 text-xs leading-relaxed">
            <div className="flex items-start justify-between gap-3 border-b border-xy-border pb-3">
              <div>
                <DialogTitle className="font-serif text-lg font-semibold">
                  典籍书库 · 开放来源与许可声明
                </DialogTitle>
                <p className="mt-1 text-xy-text-muted">
                  古籍书库收录 186 种术数典籍，保留原出处、版次与开放许可署名。
                </p>
              </div>
              <Button variant="ghost" size="icon-xs" aria-label="关闭许可声明" onClick={() => onChangeAboutOpen(false)}>
                <X className="size-4" />
              </Button>
            </div>

            <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3.5 text-xy-text">
              {aboutData?.statement ??
                "古籍原作属公版；本库的数字文本取自漢籍リポジトリ (Kanripo) 与中文维基文库 (Wikisource)，按「署名—相同方式共享 4.0 (CC BY-SA 4.0)」许可使用；影印本取自维基共享资源 (Wikimedia Commons) 公有领域扫描件。"}
            </div>

            {aboutData?.providers && (
              <div className="grid gap-2.5">
                {aboutData.providers.map((p) => (
                  <div key={p.key} className="rounded-lg border border-xy-border bg-xy-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm text-xy-text">{p.name}</strong>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{p.books} 种</Badge>
                        <Badge variant="secondary">{p.license}</Badge>
                      </div>
                    </div>
                    <p className="mt-1 text-xy-text-secondary">{p.note}</p>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xy-accent underline"
                    >
                      {p.url} <ExternalLink className="size-3" />
                    </a>
                  </div>
                ))}
              </div>
            )}

            {aboutData?.readingLayerNote && (
              <div className="rounded-lg border border-xy-border bg-xy-surface-sunken p-3 text-xy-text-secondary">
                <strong className="text-xy-text">阅读层与底本层说明：</strong>
                {aboutData.readingLayerNote}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingClearMode !== null}
        busy={offlineBusy}
        title={pendingClearMode === "all" ? "清空全部离线缓存" : "释放全库离线缓存"}
        description={pendingClearMode === "all"
          ? "将清除约 21.5 MB 全库离线包以及已读典籍的自动离线留存，后续断网将无法阅读，确认清空？"
          : "将释放约 21.5 MB 全库离线缓存，再次离线阅读全库需重新下载，确认释放？"}
        confirmLabel={pendingClearMode === "all" ? "确认清空" : "确认释放"}
        onCancel={() => onChangePendingClearMode(null)}
        onConfirm={() => {
          const includeAuto = pendingClearMode === "all";
          onChangePendingClearMode(null);
          onConfirmClearOfflineCache(includeAuto);
        }}
      />
    </>
  );
}
