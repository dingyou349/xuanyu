import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { NativeSelect } from "../../components/ui/native-select";
import { dianjiErrorText, fetchDianjiScanPage, wikimediaCommonsFileUrl } from "../dianjiClient";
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

  if (!activeScanVol) return null;

  return (
    <div className="xy-dianji-scan-viewer" data-testid="dianji-scan-viewer">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-xy-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">原书影印本</Badge>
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
          <Button
            variant="outline"
            size="xs"
            disabled={scanPage <= 1}
            onClick={() => onChangeScanPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="size-3.5" /> 上一页
          </Button>
          <span className="xy-telemetry-num text-xs">
            第 {scanPage} / {activeScanVol.pages} 页
          </span>
          <Button
            variant="outline"
            size="xs"
            disabled={scanPage >= activeScanVol.pages}
            onClick={() => onChangeScanPage((p) => Math.min(activeScanVol.pages, p + 1))}
          >
            下一页 <ChevronRight className="size-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Button variant="ghost" size="xs" onClick={() => setScanZoom((z) => Math.max(60, z - 20))}>
            -
          </Button>
          <span className="xy-telemetry-num">{scanZoom}%</span>
          <Button variant="ghost" size="xs" onClick={() => setScanZoom((z) => Math.min(200, z + 20))}>
            +
          </Button>
          <a
            href={wikimediaCommonsFileUrl(activeScanVol.file)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xy-accent underline"
          >
            Commons 原档 <ExternalLink className="size-3" />
          </a>
        </div>
      </div>

      <div className="xy-dianji-scan-img-wrap">
        {scanLoading ? (
          <div className="text-sm text-xy-text-muted">正在加载影印页…</div>
        ) : scanError ? (
          <div className="max-w-md text-center text-sm text-xy-text-secondary">
            <p>{scanError}</p>
            <a
              href={wikimediaCommonsFileUrl(activeScanVol.file)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xy-accent underline"
            >
              在 Wikimedia Commons 查看原书 PDF/DjVu <ExternalLink className="size-3.5" />
            </a>
          </div>
        ) : scanImgUrl ? (
          <img
            src={scanImgUrl}
            alt={`${book.title} 第 ${scanPage} 页`}
            className="xy-dianji-scan-img"
            loading="lazy"
            decoding="async"
            style={{ width: `${scanZoom}%` }}
          />
        ) : null}
      </div>
    </div>
  );
}
