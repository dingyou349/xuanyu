import { CheckCircle2, Copy, Download, ExternalLink, FileText } from "lucide-react";
import { Button } from "../../components/ui/button";
import type { DianjiExportFormat, DianjiExportScope } from "../dianjiExport";
import type { DianjiOfflineStatus } from "../dianjiOffline";
import { dianjiReadingStatusText } from "../dianjiText";
import type { DianjiBookDetail } from "../dianjiTypes";

export function DianjiColophonCard({
  book,
  offlineStatus,
  exportBusy,
  displayText,
  onCopyChapterSource,
  onExportOffline,
  onOpenOfflineManager,
}: {
  book: DianjiBookDetail;
  offlineStatus: DianjiOfflineStatus | null;
  exportBusy: string;
  displayText: (s: string) => string;
  onCopyChapterSource: () => void;
  onExportOffline: (scope: DianjiExportScope, format: DianjiExportFormat) => void;
  onOpenOfflineManager?: () => void;
}) {
  return (
    <section
      id="xy-dj-colophon"
      className="xy-dianji-colophon-card"
      aria-label="版本与开放来源牌记"
      data-testid="dianji-colophon-card"
    >
      <div className="xy-dianji-colophon-head">
        <span className="xy-dianji-colophon-seal">版本来源与开放许可牌记</span>
        <span className="xy-dianji-colophon-offline">
          {offlineStatus?.fullLibraryReady ? (
            <>
              <CheckCircle2 className="size-3.5 text-xy-success" />
              <span>全库已离线就绪</span>
            </>
          ) : (
            <span>本卷已自动缓存在本机</span>
          )}
        </span>
      </div>
      <div className="xy-dianji-colophon-grid">
        {book.edition && (
          <div>
            <strong className="text-xy-text">底本版本：</strong>
            <span className="xuanyu-script-keep">{displayText(book.edition)}</span>
          </div>
        )}
        <div>
          <strong className="text-xy-text">文本来源：</strong>
          <span>
            {book.source?.name || "玄语典籍库"}
            {book.source?.retrieved ? `（${book.source.retrieved} 采集）` : ""} · {book.source?.license || "CC BY-SA 4.0"}
          </span>
          {book.source?.url && (
            <a
              href={book.source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-2 inline-flex items-center gap-0.5 text-xy-accent underline"
            >
              原站文献 <ExternalLink className="size-3" />
            </a>
          )}
        </div>
        <div className="text-xy-text-muted">{dianjiReadingStatusText(book.readingStatus, false)}</div>
      </div>
      <div className="xy-dianji-colophon-actions">
        <Button size="xs" variant="outline" onClick={onCopyChapterSource}>
          <Copy className="size-3.5" /> 复制本卷出处
        </Button>
        <Button
          size="xs"
          variant="outline"
          disabled={Boolean(exportBusy)}
          onClick={() => onExportOffline("chapter", "html")}
        >
          <FileText className="size-3.5" /> 导出本卷离线页
        </Button>
        <Button size="xs" disabled={Boolean(exportBusy)} onClick={() => onExportOffline("book", "html")}>
          <Download className="size-3.5" /> 导出全书 HTML 电子书
        </Button>
        {onOpenOfflineManager && (
          <Button size="xs" variant="ghost" onClick={onOpenOfflineManager}>
            离线书库设置
          </Button>
        )}
      </div>
    </section>
  );
}
