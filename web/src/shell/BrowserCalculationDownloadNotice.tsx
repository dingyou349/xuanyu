import { useRef, useSyncExternalStore } from "react";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { ToastPortal } from "../components/ui/toast";
import {
  answerBrowserDownloadPrompt,
  getBrowserDownloadPrompt,
  getBrowserDownloads,
  subscribeBrowserDownloads,
  type BrowserDownloadProgress,
} from "../platform/browserCalculationDownloads";

export type BrowserCalculationGroup = BrowserDownloadProgress["group"];

export const calculationResourceGroups = ["core", "history"] as const;
export const calculationResourceLabels: Record<BrowserCalculationGroup, string> = {
  core: "基础引擎",
  history: "历史星历",
};

const megabytes = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });

export function formatCalculationBytes(bytes: number): string {
  if (bytes > 0 && bytes < 10_000) return "<0.01 MB";
  return `${megabytes.format(bytes / 1_000_000)} MB`;
}

export function useBrowserCalculationDownloads() {
  return useSyncExternalStore(subscribeBrowserDownloads, getBrowserDownloads, getBrowserDownloads);
}

export function activeResourceDownload(downloads: readonly BrowserDownloadProgress[], group: BrowserCalculationGroup) {
  let active: BrowserDownloadProgress | undefined;
  for (const download of downloads) {
    if (download.group === group && (!active || download.received > active.received)) active = download;
  }
  return active;
}

export function CalculationResourceProgress({ download, label }: { download: BrowserDownloadProgress; label: string }) {
  const received = formatCalculationBytes(download.received);
  const total = download.total > 0 ? formatCalculationBytes(download.total) : undefined;
  return (
    <div className="xy-calculation-progress grid gap-1 text-[length:var(--xy-text-sm)]">
      <div className="xy-calculation-resource-line flex flex-wrap items-center justify-between gap-2">
        <span>{label}</span>
        <span className="xy-calculation-bytes text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary tabular-nums" aria-hidden="true">
          {total ? `${received} / ${total}` : received}
        </span>
      </div>
      <progress
        className="block h-1 w-full accent-xy-accent"
        aria-label={`${calculationResourceLabels[download.group]}下载进度`}
        aria-valuetext={total ? `已下载 ${received}，共 ${total}` : `已下载 ${received}`}
        value={total ? download.received : undefined}
        max={total ? download.total : undefined}
      />
    </div>
  );
}

export function BrowserCalculationDownloadNotice() {
  const automatic = useBrowserCalculationDownloads().filter(download => download.source === "calculation");
  const prompt = useSyncExternalStore(subscribeBrowserDownloads, getBrowserDownloadPrompt, getBrowserDownloadPrompt);
  const later = useRef<HTMLButtonElement>(null);
  const answer = (approved: boolean) => { if (prompt) answerBrowserDownloadPrompt(prompt, approved); };
  return (
    <>
      <Dialog open={Boolean(prompt)} onOpenChange={open => { if (!open) answer(false); }}>
        <DialogContent initialFocus={later} showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>下载计算资源</DialogTitle>
            <DialogDescription>
              {prompt && <>本次计算需要下载约 {formatCalculationBytes(prompt.bytes)} 的{calculationResourceLabels[prompt.group]}{prompt.mode === "delta" && prompt.savedBytes ? `（已启用增量更新，较完整包节省 ${formatCalculationBytes(prompt.savedBytes)}）` : ""}。资源用于本机计算，缓存可在设置中管理。</>}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row">
            <Button ref={later} type="button" variant="outline" className="min-h-(--xy-touch) flex-1 sm:flex-none" onClick={() => answer(false)}>稍后</Button>
            <Button type="button" className="min-h-(--xy-touch) flex-1 sm:flex-none" onClick={() => answer(true)}>确认下载</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ToastPortal className="xy-toast-stack xy-calculation-download-notice top-auto! bottom-5! left-[256px]! right-auto! max-lg:bottom-[calc(var(--xy-tabbar-h,64px)+var(--xy-safe-bottom,0px)+18px)]! max-lg:left-3! max-lg:right-3!">
        <span role="status" aria-live="polite" className="xy-sr-only">{automatic.length > 0 ? "正在下载本地计算资源" : ""}</span>
        {automatic.length > 0 && <div className="xy-toast pointer-events-none! grid! gap-3! p-3!">
          {calculationResourceGroups.map(group => {
            const download = activeResourceDownload(automatic, group);
            return download && <CalculationResourceProgress key={group} download={download} label={`正在下载${calculationResourceLabels[group]}`} />;
          })}
        </div>}
      </ToastPortal>
    </>
  );
}
