import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Minus, Plus, RotateCcw } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { NativeSelect } from "../../components/ui/native-select";
import { dianjiErrorText, fetchDianjiScanPage, wikimediaCommonsFileUrl } from "../dianjiClient";
import { resolveDianjiCategoryPlate } from "../dianjiPlate";
import { touchDianjiRecent } from "../dianjiState";
import type { DianjiBookDetail } from "../dianjiTypes";

export interface DianjiScanViewerProps {
  book: DianjiBookDetail;
  scanVolIdx: number;
  scanPage: number;
  onChangeScanVol: (idx: number) => void;
  onChangeScanPage: (updater: (prev: number) => number) => void;
}

export function DianjiScanViewer({
  book,
  scanVolIdx,
  scanPage,
  onChangeScanVol,
  onChangeScanPage,
}: DianjiScanViewerProps) {
  const [scanImgUrl, setScanImgUrl] = useState<string | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState("");
  const [scanZoom, setScanZoom] = useState(100);

  const activeScanVol = book.scans ? (book.scans[scanVolIdx] ?? book.scans[0]) : null;
  const totalPages = activeScanVol?.pages ?? 0;
  const plate = resolveDianjiCategoryPlate(book.category);

  useEffect(() => {
    if (!activeScanVol) return;
    const ctrl = new AbortController();
    setScanLoading(true);
    setScanError("");
    fetchDianjiScanPage(activeScanVol.file, scanPage, 1200, ctrl.signal)
      .then((url) => {
        if (!ctrl.signal.aborted) {
          setScanImgUrl(url);
          touchDianjiRecent({
            book: book.id,
            title: book.title,
            chapter: scanVolIdx,
            chapterTitle: activeScanVol.title || `第 ${scanVolIdx + 1} 册`,
            scanPage,
            totalChapters: book.scans?.length || book.chapterCount,
            category: book.category,
          });
        }
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) {
          setScanImgUrl(null);
          setScanError(dianjiErrorText(err));
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setScanLoading(false);
      });
    return () => ctrl.abort();
  }, [book, activeScanVol, scanPage, scanVolIdx]);

  useEffect(() => {
    if (!totalPages) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onChangeScanPage((p) => Math.max(1, p - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onChangeScanPage((p) => Math.min(totalPages, p + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [totalPages, onChangeScanPage]);

  if (!activeScanVol) return null;

  return (
    <div className="xy-dianji-scan-viewer xy-dj-scan-stage" data-plate={plate.key} data-testid="dianji-scan-viewer">
      <div className="xy-dj-scan-bar" role="toolbar" aria-label="影印本翻页与缩放">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="rounded-full">原书影印本</Badge>
          {book.scans && book.scans.length > 1 && (
            <NativeSelect
              size="sm"
              aria-label="选择影印分册"
              value={String(scanVolIdx)}
              onChange={(e) => onChangeScanVol(Number(e.target.value))}
            >
              {book.scans.map((s, si) => (
                <option key={s.file} value={si}>
                  {s.title || `第 ${si + 1} 册`}（{s.pages} 页）
                </option>
              ))}
            </NativeSelect>
          )}
          <div className="xy-dj-scan-pager">
            <Button
              variant="ghost"
              size="xs"
              className="rounded-full"
              disabled={scanPage <= 1}
              onClick={() => onChangeScanPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" /> 上一页
            </Button>
            <span className="xy-telemetry-num px-1.5 text-xs text-xy-text-secondary">
              第 {scanPage} / {activeScanVol.pages} 页
            </span>
            <Button
              variant="ghost"
              size="xs"
              className="rounded-full"
              disabled={scanPage >= activeScanVol.pages}
              onClick={() => onChangeScanPage((p) => Math.min(activeScanVol.pages, p + 1))}
            >
              下一页 <ChevronRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <div className="xy-dj-scan-zoom-group" role="group" aria-label="影印页缩放">
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-full"
              aria-label="缩小影印页"
              disabled={scanZoom <= 60}
              onClick={() => setScanZoom((z) => Math.max(60, z - 20))}
            >
              <Minus className="size-3" aria-hidden="true" />
            </Button>
            <button
              type="button"
              className="xy-dj-scan-zoom-val xy-telemetry-num"
              title="点击恢复 100% 适宽"
              onClick={() => setScanZoom(100)}
            >
              {scanZoom}%
            </button>
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-full"
              aria-label="放大影印页"
              disabled={scanZoom >= 200}
              onClick={() => setScanZoom((z) => Math.min(200, z + 20))}
            >
              <Plus className="size-3" aria-hidden="true" />
            </Button>
            {scanZoom !== 100 && (
              <Button
                variant="ghost"
                size="xs"
                className="rounded-full px-1.5"
                aria-label="恢复适宽"
                onClick={() => setScanZoom(100)}
              >
                <RotateCcw className="size-3" aria-hidden="true" /> 适宽
              </Button>
            )}
          </div>
          <a
            href={wikimediaCommonsFileUrl(activeScanVol.file)}
            target="_blank"
            rel="noopener noreferrer"
            className="xy-dj-scan-ext inline-flex items-center gap-1 text-xy-accent"
          >
            Commons 原档 <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="xy-dianji-scan-img-wrap xy-dj-scan-canvas">
        {scanLoading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-sm text-xy-text-muted" role="status">
            <div className="h-44 w-32 animate-pulse rounded-lg bg-xy-surface" aria-hidden="true" />
            <span>正在展开原书影印页…</span>
          </div>
        ) : scanError ? (
          <div className="max-w-md py-12 text-center text-sm text-xy-text-secondary">
            <p>{scanError}</p>
            <a
              href={wikimediaCommonsFileUrl(activeScanVol.file)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xy-accent underline"
            >
              在 Wikimedia Commons 查看原书 PDF/DjVu <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : scanImgUrl ? (
          <img
            src={scanImgUrl}
            alt={`${book.title} 第 ${scanPage} 页`}
            className="xy-dianji-scan-img xy-dj-scan-folio-img"
            loading="lazy"
            decoding="async"
            style={{ width: `${scanZoom}%` }}
          />
        ) : null}
      </div>
      <div className="flex items-center justify-between text-[11px] text-xy-text-muted">
        <span className="xuanyu-script-keep">《{book.title}》 · {activeScanVol.title || `第 ${scanVolIdx + 1} 册`}</span>
        <span>可用键盘 ← / → 快速翻页</span>
      </div>
    </div>
  );
}
