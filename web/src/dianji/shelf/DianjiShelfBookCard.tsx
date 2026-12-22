import React, { useState } from "react";
import { BookmarkCheck, BookOpen, CloudOff, Info, NotebookPen, Star } from "lucide-react";
import { IosContextMenuCard, type IosContextMenuAction } from "../../components/motion/IosContextMenuCard";
import { haptic } from "../../mobile/mobileHaptics";
import { rareSafeText } from "../../platform/rareChars";
import type { DianjiOfflineStatus } from "../dianjiOffline";
import { resolveDianjiCategoryPlate, type DianjiPlateKey } from "../dianjiPlate";
import type { DianjiRecentEntry } from "../dianjiState";
import { bookSizeText } from "../dianjiText";
import type { DianjiBookSummary } from "../dianjiTypes";
import { DianjiBookCoverEmblem, resolveBookBindingSpec } from "./DianjiBookCoverEmblem";
import { ThreadBoundEdge, TitleHitText } from "./DianjiShelfTable";
import { coverTitle, dynastyShort } from "./shelfModel";

const identityText = (s: string) => s;

export interface DianjiShelfSpineGridProps {
  books: DianjiBookSummary[];
  trimmedQuery: string;
  offlineStatus: DianjiOfflineStatus | null;
  cachedBookIdSet: Set<string>;
  favoriteSet?: ReadonlySet<string>;
  recentByBook?: ReadonlyMap<string, DianjiRecentEntry>;
  notesCountByBook?: ReadonlyMap<string, number>;
  displayText?: (s: string) => string;
  onToggleFavorite?: (bookId: string) => void;
  onOpenBook: (bookId: string, chapter?: number, paragraph?: number) => void;
  onOpenDetail: (book: DianjiBookSummary) => void;
}

function calcReadingProgress(book: DianjiBookSummary, entry?: DianjiRecentEntry): number | null {
  if (!entry) return null;
  const total = Math.max(1, entry.totalChapters || book.chapterCount || 1);
  const current = Math.min(total, Math.max(1, (entry.chapter || 0) + 1));
  return Math.min(100, Math.max(1, Math.round((current / total) * 100)));
}

/**
 * 藏经阁立式线装古籍书封网格（Apple Books 实体书陈列 × 文渊阁四眼线装工艺）：
 * - 上半（3:4 实体书体）：六大门类真丝染绢底图 + 一书一韵深浅色差 + 极细线描门类图腾
 *   + 左上正统竖排宣纸双框题签 + 左下朱砂朝代印 + 右侧古法四眼丝线订口 + 悬停藏书星标；
 * - 下半（无边框极简两行牌记）：朝代·作者（含版本附注）、卷字数与按需在读/笔记/离线微标。
 */
export function DianjiShelfSpineGrid({
  books,
  trimmedQuery,
  offlineStatus,
  cachedBookIdSet,
  favoriteSet,
  recentByBook,
  notesCountByBook,
  displayText = identityText,
  onToggleFavorite,
  onOpenBook,
  onOpenDetail,
}: DianjiShelfSpineGridProps) {
  const [failedPlates, setFailedPlates] = useState<Partial<Record<DianjiPlateKey, boolean>>>({});

  return (
    <div className="xy-dianji-spine-grid" data-testid="dianji-shelf-spine-grid">
      {books.map((book) => {
        const displayTitle = displayText(book.title);
        const parts = coverTitle(displayTitle);
        const dn = displayText(dynastyShort(book.dynasty) || book.era);
        const displayAuthor = book.author ? displayText(book.author) : "";
        const plate = resolveDianjiCategoryPlate(book.category);
        const binding = resolveBookBindingSpec(book, parts.main);
        const showPlate = !failedPlates[plate.key];
        const isFav = Boolean(favoriteSet?.has(book.id));
        const recentEntry = recentByBook?.get(book.id);
        const progressPct = calcReadingProgress(book, recentEntry);
        const noteCount = notesCountByBook?.get(book.id) || 0;
        const isOfflineCached = offlineStatus?.mode === "partial" && cachedBookIdSet.has(book.id);
        const openResume = () =>
          recentEntry
            ? onOpenBook(book.id, recentEntry.chapter, recentEntry.paragraph)
            : onOpenBook(book.id, 0);

        const ctxActions: IosContextMenuAction[] = [
          {
            id: "read",
            label: recentEntry ? "继续研读" : "开始研读",
            icon: <BookOpen className="size-4" />,
            onSelect: openResume,
          },
          ...(onToggleFavorite
            ? [
                {
                  id: "fav",
                  label: isFav ? "移出我的藏书" : "收入我的藏书",
                  icon: <Star className="size-4" fill={isFav ? "currentColor" : "none"} />,
                  onSelect: () => onToggleFavorite(book.id),
                },
              ]
            : []),
          {
            id: "detail",
            label: "查看书目详情",
            icon: <Info className="size-4" />,
            dividerBefore: true,
            onSelect: () => onOpenDetail(book),
          },
        ];

        return (
          <IosContextMenuCard
            key={book.id}
            title={`《${displayTitle}》`}
            subtitle={[dn, displayAuthor || "佚名", bookSizeText(book)].filter(Boolean).join(" · ")}
            actions={ctxActions}
          >
          <article
            className="xy-dianji-book-card xy-dj-book-folio"
            data-layout={book.layout}
            data-plate={plate.key}
            data-shade={binding.shade}
            data-book={book.id}
            data-fav={isFav ? "true" : undefined}
            onClick={openResume}
          >
            <div
              className="xy-dj-codex-volume"
              data-plate={plate.key}
              data-shade={binding.shade}
              data-corners={binding.hasCorners ? "true" : undefined}
            >
              <div className="xy-dj-codex-face">
                {showPlate && (
                  <img
                    src={plate.src}
                    alt=""
                    width={360}
                    height={480}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="xy-dj-codex-silk"
                    style={{ objectPosition: binding.silkPos }}
                    onError={() =>
                      setFailedPlates((prev) => ({
                        ...prev,
                        [plate.key]: true,
                      }))
                    }
                  />
                )}
                <span className="xy-dj-codex-tint" aria-hidden="true" />
                <span className="xy-dj-codex-foreedge" aria-hidden="true" />
                <DianjiBookCoverEmblem plate={plate.key} shade={binding.shade} />

                <div className="xy-dj-cover-slip xuanyu-script-keep" data-tier={binding.titleTier}>
                  <span className="xy-dj-slip-frame">
                    <button
                      type="button"
                      data-slot="card-trigger"
                      className="xy-dianji-book-title"
                      onClick={(e) => {
                        e.stopPropagation();
                        openResume();
                      }}
                    >
                      <TitleHitText text={parts.main} query={trimmedQuery} />
                    </button>
                  </span>
                </div>

                {onToggleFavorite && (
                  <button
                    type="button"
                    className={`xy-dj-fav-btn xy-dj-codex-fav${isFav ? " is-fav" : ""}`}
                    aria-pressed={isFav}
                    aria-label={isFav ? `取消收藏《${displayTitle}》` : `收藏《${displayTitle}》到我的藏书`}
                    title={isFav ? "已收入我的藏书（点此取消）" : "收入我的藏书"}
                    onClick={(e) => {
                      e.stopPropagation();
                      haptic("selection");
                      onToggleFavorite(book.id);
                    }}
                  >
                    <Star className="size-3.5" fill={isFav ? "currentColor" : "none"} />
                  </button>
                )}

                <span
                  className={`xy-dj-codex-seal xuanyu-script-keep${binding.sealText.length > 1 ? " is-two" : ""}`}
                  aria-hidden="true"
                >
                  {displayText(binding.sealText)}
                </span>

                {binding.statusTag && (
                  <span className={`xy-dj-codex-ribbon is-${binding.statusTag.tone}`}>
                    {binding.statusTag.label}
                  </span>
                )}

                {progressPct !== null && (
                  <div className="xy-dj-plate-progress" aria-hidden="true">
                    <span className="xy-dj-plate-progress-fill" style={{ width: `${progressPct}%` }} />
                  </div>
                )}
              </div>

              <ThreadBoundEdge />
            </div>

            <div className="xy-dj-codex-caption">
              <div className="xy-dj-caption-head">
                <div className="xy-dianji-book-meta xuanyu-script-keep">
                  {dn ? `${dn}${displayAuthor ? " · " : ""}` : ""}
                  {displayAuthor ? <TitleHitText text={displayAuthor} query={trimmedQuery} /> : dn ? "" : "佚名"}
                </div>
                <button
                  type="button"
                  aria-label={`查看《${displayTitle}》详情`}
                  className="xy-dianji-book-detail-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenDetail(book);
                  }}
                >
                  详情
                </button>
              </div>

              {parts.note && (
                <small className="xy-dj-cover-note xuanyu-script-keep">{rareSafeText(parts.note)}</small>
              )}

              <div className="xy-dj-caption-foot">
                <span className="xy-telemetry-num truncate">{bookSizeText(book)}</span>
                <div className="xy-dj-caption-badges">
                  {progressPct !== null && (
                    <span className="xy-dj-study-pill is-reading xy-telemetry-num" title="上次阅读进度">
                      <BookmarkCheck className="size-2.5" aria-hidden="true" />
                      {progressPct}%
                    </span>
                  )}
                  {noteCount > 0 && (
                    <span className="xy-dj-study-pill is-note xy-telemetry-num" title={`本书已有 ${noteCount} 条笔记或划线`}>
                      <NotebookPen className="size-2.5" aria-hidden="true" />
                      {noteCount}
                    </span>
                  )}
                  {isOfflineCached && (
                    <span className="xy-dianji-offline-pill" title="已自动缓存在本机，断网可续读">
                      <CloudOff className="size-2.5" aria-hidden="true" />
                      离线
                    </span>
                  )}
                </div>
              </div>
            </div>
          </article>
          </IosContextMenuCard>
        );
      })}
    </div>
  );
}
