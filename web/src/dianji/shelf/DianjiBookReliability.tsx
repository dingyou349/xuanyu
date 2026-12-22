import { navigateAppPath } from "../../routes/router";
import React, { useState } from "react";
import { BookOpen, Check, CheckCircle2, Copy, Download, ExternalLink, User, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { DialogTitle } from "../../components/ui/dialog";
import { Table } from "../../components/ui/table";
import {
  dispatchOpenDianshi,
  findCanonByDianjiBookId,
  findFigureSlugForBook,
} from "../../dianshi/data/dianshiBridge";
import { rareSafeText } from "../../platform/rareChars";
import { copyToClipboard } from "../../platform/tauriBridge";
import type { DianjiExportFormat } from "../dianjiExport";
import type { DianjiOfflineStatus } from "../dianjiOffline";
import type { DianjiRecentEntry } from "../dianjiState";
import { bookSizeText, charCountText, dianjiReadingStatusText, readableUrl } from "../dianjiText";
import type { DianjiBookDetail } from "../dianjiTypes";
import { CompBadge } from "./DianjiShelfTable";
import {
  PROVIDER_LABELS,
  byLine,
  completenessTone,
  coverTitle,
  readingShort,
  urlSegments,
} from "./shelfModel";

export interface DianjiBookReliabilityProps {
  book: DianjiBookDetail;
  loading: boolean;
  recentEntry?: DianjiRecentEntry | null;
  offlineStatus?: DianjiOfflineStatus | null;
  isCached: boolean;
  exportBusy: string;
  exportNotice: string;
  displayText?: (s: string) => string;
  onExport: (format: DianjiExportFormat) => void;
  onOpenChapter: (bookId: string, chapter: number) => void;
  onClose: () => void;
}

function ReliabilityMark({ tone }: { tone: "good" | "warn" | "info" | "" }) {
  if (tone === "good") {
    return (
      <span className="xy-dj-rel-mk is-good" aria-hidden="true">
        <Check className="size-3" />
      </span>
    );
  }
  if (tone === "warn") {
    return (
      <>
        <span className="xy-dj-rel-mk is-warn" aria-hidden="true">
          !
        </span>
        <span className="sr-only">需留意：</span>
      </>
    );
  }
  if (tone === "info") {
    return (
      <span className="xy-dj-rel-mk is-info" aria-hidden="true">
        i
      </span>
    );
  }
  return <span className="xy-dj-rel-mk is-none" aria-hidden="true" />;
}

function ThumbCover({ title }: { title: string }) {
  const main = rareSafeText(coverTitle(title).main);
  const n = Array.from(main).length;
  const cols = n <= 6 ? 1 : n <= 12 ? 2 : 3;
  const per = Math.max(2, Math.ceil(n / cols));
  const styleVars = {
    "--xy-dj-thumb-cols": cols,
    "--xy-dj-thumb-per": per,
  } as React.CSSProperties;
  return (
    <span className="xy-dj-thumb" aria-hidden="true" style={styleVars}>
      <span className="xy-dj-thumb-slip">{main}</span>
      <span className="xy-dj-thumb-bind">
        <i />
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}

function BreakableUrl({ url }: { url: string }) {
  return (
    <>
      {urlSegments(readableUrl(url)).map((seg, i) => (
        <React.Fragment key={i}>
          {seg.keep ? <span className="xy-dj-url-seg">{seg.text}</span> : seg.text}
          <wbr />
        </React.Fragment>
      ))}
    </>
  );
}

const identityText = (s: string) => s;

export function DianjiBookReliability({
  book,
  loading,
  recentEntry = null,
  offlineStatus = null,
  isCached,
  exportBusy,
  exportNotice,
  displayText = identityText,
  onExport,
  onOpenChapter,
  onClose,
}: DianjiBookReliabilityProps) {
  const [urlCopied, setUrlCopied] = useState(false);
  const isScan = book.layout === "scan";
  const unit = isScan ? "册" : "卷";
  const chapters = book.chapters || [];
  const chapterVals = chapters.map((c) =>
    isScan ? book.scans?.[c.idx]?.pages || 0 : c.charCount || 0,
  );
  const maxVal = Math.max(1, ...chapterVals);

  const readShort = readingShort(book.readingStatus);
  const readDetail = dianjiReadingStatusText(book.readingStatus, false)
    .replace(/^[^：:]*[：:]/, "")
    .replace(/。$/, "");

  const sourceName =
    book.source?.name || PROVIDER_LABELS[book.provider || ""] || book.provider || "玄语典籍库";
  const sourceUrl = book.source?.url || "";
  const safeExternal = /^https?:\/\//i.test(sourceUrl);

  const reliabilityRows: Array<{ key: string; tone: "good" | "warn" | "info" | ""; value: React.ReactNode }> = [
    {
      key: "完整程度",
      tone: completenessTone(book.completeness),
      value: `${book.completenessLabel || "未登记"}${
        book.missingFigureCount ? `；原书有 ${book.missingFigureCount} 处图在来源里就缺` : ""
      }${book.figureCount ? `；原书图 ${book.figureCount} 幅` : ""}`,
    },
    {
      key: "数字文本",
      tone: "",
      value: (
        <>
          {sourceName}
          {book.source?.license ? (
            <>
              {" · "}
              <span className="whitespace-nowrap">{book.source.license}</span>
            </>
          ) : null}
        </>
      ),
    },
    {
      key: "取得日期",
      tone: "",
      value: book.source?.retrieved || "未登记",
    },
    ...(book.edition
      ? [
          {
            key: "底本",
            tone: "" as const,
            value: <span className="xuanyu-script-keep">{rareSafeText(displayText(book.edition))}</span>,
          },
        ]
      : []),
    {
      key: "句读",
      tone: readShort.tone,
      value: (
        <>
          <b className={`xy-dj-rel-k is-${readShort.tone}`}>{readShort.label}</b>
          {readDetail}
        </>
      ),
    },
  ];

  const handleCopyUrl = async () => {
    if (!sourceUrl) return;
    await copyToClipboard(sourceUrl);
    setUrlCopied(true);
    window.setTimeout(() => setUrlCopied(false), 1800);
  };

  const linkedFigureSlug = findFigureSlugForBook(book.id, book.author);
  const curatedCanon = findCanonByDianjiBookId(book.id);

  return (
    <div className="flex max-h-[82vh] flex-col gap-4 overflow-y-auto p-5">
      {/* Header with miniature 4-hole cover + title + chips */}
      <div className="flex items-start gap-3.5 border-b border-xy-border pb-3.5">
        <ThumbCover title={displayText(book.title)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <DialogTitle className="font-serif text-xl font-semibold xuanyu-script-keep">
              《{rareSafeText(displayText(book.title))}》
            </DialogTitle>
            <Button variant="ghost" size="icon-xs" aria-label="关闭书目详情" onClick={onClose}>
              <X className="size-4" />
            </Button>
          </div>
          <p className="mt-1 text-xs text-xy-text-secondary xuanyu-script-keep">
            {displayText(byLine(book, true))}
          </p>
          {curatedCanon && (
            <p className="mt-1.5 rounded-md bg-xy-surface-sunken px-2.5 py-1.5 text-xs leading-5 text-xy-text-secondary">
              <strong className="text-xy-accent">白话导读：</strong>
              {curatedCanon.plainSummary}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="xy-dianji-book-cat">{book.category}</span>
            <CompBadge book={book} alwaysChip />
            <span className="xy-dianji-book-cat xy-telemetry-num">{bookSizeText(book)}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => onOpenChapter(book.id, recentEntry ? recentEntry.chapter : 0)}
            >
              <BookOpen className="size-3.5" />
              {recentEntry
                ? `接着读 · ${displayText(recentEntry.chapterTitle || `第 ${recentEntry.chapter + 1} ${unit}`)}`
                : "开始阅读"}
            </Button>
            {recentEntry && (
              <Button size="sm" variant="outline" onClick={() => onOpenChapter(book.id, 0)}>
                从首{unit}开读
              </Button>
            )}
            {linkedFigureSlug && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  onClose();
                  dispatchOpenDianshi({ channel: "people", subtab: "figures", figureSlug: linkedFigureSlug });
                  navigateAppPath("/xuanshi/figures");
                }}
              >
                <User className="size-3.5" />
                <span>查阅作者玄史列传</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Reliability Breakdown: 这本书可靠吗 */}
      <section className="xy-dj-rel-section" aria-label="这本书可靠吗" data-testid="dianji-book-reliability">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 font-serif text-sm font-semibold text-xy-text">这本书可靠吗</h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-xy-text-muted">
            {offlineStatus?.fullLibraryReady || isCached ? (
              <>
                <CheckCircle2 className="size-3 text-xy-success" />
                <span>{offlineStatus?.fullLibraryReady ? "已随全库离线就绪" : "本机已留存缓存"}</span>
              </>
            ) : (
              <span>可导出离线单书保存</span>
            )}
          </span>
        </div>

        <Table density="compact" fitToPane className="xy-dj-rel-table">
          <tbody>
            {reliabilityRows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.key}</th>
                <td>
                  <span className="xy-dj-rel-cell">
                    <ReliabilityMark tone={row.tone} />
                    <span className="xy-dj-rel-val">{row.value}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>

        {book.editionNote && (
          <div className="xy-dj-rel-block">
            <h4>版本说明</h4>
            <p className="xuanyu-script-keep">{rareSafeText(displayText(book.editionNote))}</p>
          </div>
        )}

        {(book.caveats ?? []).length > 0 && (
          <div className="xy-dj-rel-block">
            <h4>
              注意 <i>{book.caveats.length}</i>
            </h4>
            <ol className="xy-dj-caveats xuanyu-script-keep">
              {book.caveats.map((c, i) => (
                <li key={i}>{rareSafeText(displayText(c))}</li>
              ))}
            </ol>
          </div>
        )}

        {sourceUrl && (
          <div className="xy-dj-rel-block">
            <div className="xy-dj-rel-srch">
              <h4>来源地址</h4>
              <div className="flex items-center gap-2">
                <button type="button" className="xy-dj-inline-link" onClick={() => void handleCopyUrl()}>
                  <Copy className="size-3" /> {urlCopied ? "已复制" : "复制"}
                </button>
                {safeExternal && (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="xy-dj-inline-link"
                  >
                    在浏览器打开 <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            </div>
            <code className="xy-dj-url-code">
              <BreakableUrl url={sourceUrl} />
            </code>
          </div>
        )}

        {!isScan && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-xy-border pt-2.5 text-xs">
            <span className="font-medium text-xy-text">
              <Download className="mr-1 inline size-3.5 text-xy-accent" />
              离线导出全书（附来源牌记）
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="xs"
                variant="outline"
                disabled={Boolean(exportBusy) || loading}
                onClick={() => onExport("html")}
              >
                HTML 电子书
              </Button>
              <Button
                size="xs"
                variant="ghost"
                disabled={Boolean(exportBusy) || loading}
                onClick={() => onExport("md")}
              >
                Markdown
              </Button>
              <Button
                size="xs"
                variant="ghost"
                disabled={Boolean(exportBusy) || loading}
                onClick={() => onExport("txt")}
              >
                TXT
              </Button>
            </div>
          </div>
        )}
        {exportBusy && (
          <div className="mt-1.5 text-[11px] text-xy-accent" role="status">
            {exportBusy}
          </div>
        )}
        {exportNotice && (
          <div className="mt-1.5 text-[11px] text-xy-success" role="status">
            {exportNotice}
          </div>
        )}
      </section>

      {/* Chapter list with proportional length bars */}
      <section aria-label="卷目">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h4 className="m-0 text-xs font-semibold text-xy-text">
            卷目{" "}
            <span className="font-normal text-xy-text-muted">
              {book.chapterCount} {unit}
              {chapters.length > 1 ? ` · 细条长短 = ${isScan ? "页数" : "字数"}` : ""}
            </span>
          </h4>
        </div>

        {loading ? (
          <div className="py-4 text-center text-xs text-xy-text-muted">正在加载卷目…</div>
        ) : (
          <ol className={`xy-dj-book-toc xuanyu-script-keep${chapters.length > 1 ? " is-two" : ""}`}>
            {chapters.map((ch, idx) => {
              const val = chapterVals[idx] || 0;
              const pct = Math.max(3, Math.round((val / maxVal) * 100));
              return (
                <li key={ch.idx}>
                  <button
                    type="button"
                    className="xy-dj-toc-btn"
                    onClick={() => onOpenChapter(book.id, ch.idx)}
                  >
                    <span className="xy-dj-toc-title">{rareSafeText(displayText(ch.title || `第 ${ch.idx + 1} ${unit}`))}</span>
                    <span className="xy-dj-toc-n xy-telemetry-num">
                      {isScan ? `${val} 页` : charCountText(ch.charCount)}
                    </span>
                    {chapters.length > 1 && (
                      <span className="xy-dj-book-bar" aria-hidden="true">
                        <i style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
