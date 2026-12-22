import React, { useEffect, useState } from "react";
import { AdaptiveDialog } from "../../components/ui/adaptive-dialog";
import { fetchDianjiBook } from "../dianjiClient";
import { exportDianjiOfflineFile, type DianjiExportFormat } from "../dianjiExport";
import type { DianjiOfflineStatus } from "../dianjiOffline";
import type { DianjiRecentEntry } from "../dianjiState";
import type { DianjiBookDetail, DianjiBookSummary, DianjiLayer } from "../dianjiTypes";
import { DianjiBookReliability } from "./DianjiBookReliability";
import { PROVIDER_LABELS } from "./shelfModel";

export interface DianjiShelfDetailDialogProps {
  bookSummary: DianjiBookSummary | null;
  recentEntry: DianjiRecentEntry | null;
  offlineStatus: DianjiOfflineStatus | null;
  isCached: boolean;
  layer: DianjiLayer;
  displayText: (s: string) => string;
  onOpenChapter: (bookId: string, chapter: number) => void;
  onClose: () => void;
}

export function DianjiShelfDetailDialog({
  bookSummary,
  recentEntry,
  offlineStatus,
  isCached,
  layer,
  displayText,
  onOpenChapter,
  onClose,
}: DianjiShelfDetailDialogProps) {
  const [drawerBook, setDrawerBook] = useState<DianjiBookDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [exportBusy, setExportBusy] = useState("");
  const [exportNotice, setExportNotice] = useState("");

  useEffect(() => {
    if (!bookSummary) {
      setDrawerBook(null);
      setDrawerLoading(false);
      setExportBusy("");
      setExportNotice("");
      return undefined;
    }
    let cancelled = false;
    setDrawerLoading(true);
    setExportNotice("");
    setDrawerBook({
      ...bookSummary,
      caveats: Array.isArray(bookSummary.caveats) ? bookSummary.caveats : [],
      source: bookSummary.source ?? {
        provider: bookSummary.provider ?? null,
        name: PROVIDER_LABELS[bookSummary.provider || ""] || bookSummary.provider || "玄语典籍库",
        url: null,
        license: null,
        licenseUrl: "",
        retrieved: null,
      },
      chapters: [],
    });
    fetchDianjiBook(bookSummary.id)
      .then((detail) => {
        if (cancelled) return;
        setDrawerBook({
          ...detail,
          caveats: Array.isArray(detail.caveats) ? detail.caveats : [],
        });
      })
      .catch(() => {
        // Keep summary data visible if chapter list fails.
      })
      .finally(() => {
        if (!cancelled) setDrawerLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookSummary]);

  const handleExport = async (format: DianjiExportFormat) => {
    if (!drawerBook || drawerBook.layout === "scan" || exportBusy) return;
    setExportNotice("");
    setExportBusy("准备打包…");
    try {
      const detail = drawerBook.chapters.length > 0 ? drawerBook : await fetchDianjiBook(drawerBook.id);
      const res = await exportDianjiOfflineFile({
        book: detail,
        scope: "book",
        format,
        layer,
        onProgress: (done, total) => setExportBusy(`正在整理 ${done}/${total} 卷…`),
      });
      setExportNotice(
        `已导出《${displayText(detail.title)}》共 ${res.chapterCount} 卷（${res.filename}），已附完整来源与许可牌记。`,
      );
    } catch {
      setExportNotice("导出失败：请确认网络或本机离线书库可用后重试。");
    } finally {
      setExportBusy("");
    }
  };

  return (
    <AdaptiveDialog
      open={Boolean(drawerBook)}
      onClose={onClose}
      title={drawerBook ? `《${displayText(drawerBook.title)}》` : "典籍详情"}
      width={680}
      popupClassName="p-0"
    >
      {drawerBook && (
        <DianjiBookReliability
          book={drawerBook}
          loading={drawerLoading}
          recentEntry={recentEntry}
          offlineStatus={offlineStatus}
          isCached={isCached}
          exportBusy={exportBusy}
          exportNotice={exportNotice}
          displayText={displayText}
          onExport={(fmt) => void handleExport(fmt)}
          onOpenChapter={(bid, ch) => {
            onClose();
            onOpenChapter(bid, ch);
          }}
          onClose={onClose}
        />
      )}
    </AdaptiveDialog>
  );
}
