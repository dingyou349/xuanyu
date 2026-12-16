import React, { useState } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { rareSafeText } from "../../platform/rareChars";
import type { DianjiOfflineStatus } from "../dianjiOffline";
import { resolveDianjiCategoryPlate, type DianjiPlateKey } from "../dianjiPlate";
import type { DianjiRecentEntry } from "../dianjiState";
import { bookSizeText, type pickCuratedClassics } from "../dianjiText";
import type { DianjiBookSummary, DianjiCatalogResponse } from "../dianjiTypes";
import { CompBadge, ThreadBoundEdge, TitleHitText } from "./DianjiShelfTable";
import { coverTitle, dynastyShort } from "./shelfModel";
import plateStyles from "../dianji-curated-plate.module.css";

const identityText = (s: string) => s;

export function DianjiShelfShowcase({
  recent,
  curated,
  bookMap,
  displayText = identityText,
  onOpenBook,
}: {
  recent: DianjiRecentEntry[];
  curated: ReturnType<typeof pickCuratedClassics>;
  bookMap: Map<string, DianjiBookSummary>;
  displayText?: (s: string) => string;
  onOpenBook: (bookId: string, chapter?: number, paragraph?: number) => void;
}) {
  const [failedPlates, setFailedPlates] = useState<Partial<Record<DianjiPlateKey, boolean>>>({});

  return (
    <div className="xy-dianji-showcase">
      {recent.length > 0 && (
        <section className="xy-dianji-continue-section" aria-label="案头续读">
          <div className="xy-dianji-section-head">
            <div className="xy-dianji-section-title-row">
              <h2 className="xy-dianji-section-title">案头续读</h2>
              <span className="xy-dianji-section-sub">接着上次的卷目与段落继续研读</span>
            </div>
            <span className="xy-telemetry-num text-xs text-xy-text-muted">最近 {recent.length} 部</span>
          </div>

          <div className="xy-dianji-continue-grid">
            {recent.slice(0, 4).map((r) => {
              const summary = bookMap.get(r.book);
              const totalChapters = Math.max(1, r.totalChapters || summary?.chapterCount || 1);
              const currentChapter = Math.min(totalChapters, Math.max(1, (r.chapter || 0) + 1));
              const pct = Math.min(100, Math.max(1, Math.round((currentChapter / totalChapters) * 100)));
              const category = r.category || summary?.category || "";
              const fallbackSub = summary
                ? [dynastyShort(summary.dynasty) || summary.era, summary.author || "佚名"]
                    .filter(Boolean)
                    .join(" · ")
                : "";
              return (
                <button
                  key={r.book}
                  type="button"
                  className="xy-dianji-continue-card"
                  onClick={() => onOpenBook(r.book, r.chapter, r.paragraph)}
                >
                  <div className="xy-dianji-continue-top">
                    <span className="xy-dianji-continue-book xuanyu-script-keep">
                      《{rareSafeText(displayText(r.title))}》
                    </span>
                    {category && <span className="xy-dianji-continue-cat">{category}</span>}
                  </div>
                  <div className="xy-dianji-continue-chapter">
                    <BookOpen className="size-3.5 shrink-0 text-xy-accent" />
                    <span className="truncate xuanyu-script-keep">
                      {rareSafeText(displayText(r.chapterTitle || `第 ${currentChapter} 卷`))}
                    </span>
                  </div>
                  {(r.snippet || fallbackSub) && (
                    <p className="xy-dianji-continue-snippet xuanyu-script-keep">
                      {rareSafeText(displayText(r.snippet || fallbackSub))}
                    </p>
                  )}
                  <div className="xy-dianji-continue-foot">
                    <div className="xy-dianji-progress-bar" aria-hidden="true">
                      <div className="xy-dianji-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="xy-dianji-continue-meta">
                      <span className="xy-telemetry-num">
                        卷 {currentChapter}/{totalChapters} · {pct}%
                      </span>
                      <span className="xy-dianji-continue-cta">
                        续读 <ArrowRight className="size-3" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {curated.length > 0 && (
        <section className="xy-dianji-curated-section" aria-label="经典必读">
          <div className="xy-dianji-section-head">
            <div className="xy-dianji-section-title-row">
              <h2 className="xy-dianji-section-title">经典必读</h2>
              <span className="xy-dianji-section-sub">各门术数入门与精研代表作</span>
            </div>
            <span className="xy-telemetry-num text-xs text-xy-text-muted">精选 {curated.length} 部</span>
          </div>

          <div className="xy-dianji-curated-track">
            {curated.map(({ book, seal, blurb }) => {
              const plate = resolveDianjiCategoryPlate(book.category, seal);
              const showPlate = !failedPlates[plate.key];
              return (
                <button
                  key={book.id}
                  type="button"
                  className={`xy-dianji-curated-card ${plateStyles.curatedCardWithPlate}`}
                  data-plate={plate.key}
                  onClick={() => onOpenBook(book.id, 0)}
                >
                  {showPlate && (
                    <span className={`xy-dianji-curated-plate ${plateStyles.curatedPlate}`} aria-hidden="true">
                      <img
                        src={plate.src}
                        alt=""
                        width={480}
                        height={300}
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className={plateStyles.curatedPlateImg}
                        onError={() =>
                          setFailedPlates((prev) => ({
                            ...prev,
                            [plate.key]: true,
                          }))
                        }
                      />
                    </span>
                  )}
                  <div className="xy-dianji-curated-head">
                    <span className="xy-dianji-seal-tag xuanyu-script-keep">{displayText(seal)}</span>
                    <span className="xy-dianji-curated-cat">{book.category}</span>
                  </div>
                  <div className="xy-dianji-curated-title xuanyu-script-keep">
                    {rareSafeText(displayText(book.title))}
                  </div>
                  <p className="xy-dianji-curated-blurb xuanyu-script-keep">{displayText(blurb)}</p>
                  <div className="xy-dianji-curated-foot">
                    <span className="xy-telemetry-num">{bookSizeText(book)}</span>
                    <span className="xy-dianji-curated-open">
                      开卷 <ArrowRight className="size-3" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export function DianjiShelfCategorySidebar({
  categories,
  totalBooks,
  activeCategory,
  catsExpanded,
  onToggleExpanded,
  onSelectCategory,
}: {
  categories: DianjiCatalogResponse["categories"];
  totalBooks: number;
  activeCategory: string;
  catsExpanded: boolean;
  onToggleExpanded: () => void;
  onSelectCategory: (category: string) => void;
}) {
  return (
    <aside className="xy-dianji-cat-sidebar" aria-label="典籍门类筛选">
      <div className="xy-dianji-cat-sidebar-head">
        <span className="xy-dianji-cat-sidebar-title">门类目录</span>
        <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
          {categories.length} 门
        </span>
      </div>

      <div className="xy-dianji-cat-wrap" data-expanded={catsExpanded ? "true" : "false"}>
        <div className="xy-dianji-cat-bar" role="group" aria-label="典籍门类">
          <button
            type="button"
            className="xy-dianji-chip"
            aria-pressed={!activeCategory}
            onClick={() => onSelectCategory("")}
          >
            <span className="truncate">全部门类</span>
            <span className="xy-dianji-chip-count">{totalBooks}</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              type="button"
              className="xy-dianji-chip"
              aria-pressed={activeCategory === cat.name}
              onClick={() => onSelectCategory(activeCategory === cat.name ? "" : cat.name)}
            >
              <span className="truncate">{cat.name}</span>
              <span className="xy-dianji-chip-count">{cat.count}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="xy-dianji-cat-toggle"
          aria-expanded={catsExpanded}
          onClick={onToggleExpanded}
        >
          {catsExpanded ? "收起门类" : `展开全部 (${categories.length})`}
        </button>
      </div>
    </aside>
  );
}

export function DianjiShelfSpineGrid({
  books,
  trimmedQuery,
  offlineStatus,
  cachedBookIdSet,
  displayText = identityText,
  onOpenBook,
  onOpenDetail,
}: {
  books: DianjiBookSummary[];
  trimmedQuery: string;
  offlineStatus: DianjiOfflineStatus | null;
  cachedBookIdSet: Set<string>;
  displayText?: (s: string) => string;
  onOpenBook: (bookId: string, chapter?: number) => void;
  onOpenDetail: (book: DianjiBookSummary) => void;
}) {
  return (
    <div className="xy-dianji-spine-grid">
      {books.map((book) => {
        const displayTitle = displayText(book.title);
        const parts = coverTitle(displayTitle);
        const dn = displayText(dynastyShort(book.dynasty) || book.era);
        const displayAuthor = book.author ? displayText(book.author) : "";
        return (
          <article
            key={book.id}
            className="xy-dianji-book-card xy-dj-book-card-bound"
            data-layout={book.layout}
            data-book={book.id}
            onClick={() => onOpenBook(book.id, 0)}
          >
            <div className="xy-dj-book-card-inner">
              <div className="xy-dianji-book-body">
                <div className="xy-dj-cover-slip xuanyu-script-keep">
                  <button
                    type="button"
                    className="xy-dianji-book-title"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenBook(book.id, 0);
                    }}
                  >
                    <TitleHitText text={parts.main} query={trimmedQuery} />
                  </button>
                  {parts.note && (
                    <small className="xy-dj-cover-note">{rareSafeText(parts.note)}</small>
                  )}
                </div>

                <div className="xy-dianji-book-meta xuanyu-script-keep">
                  {dn ? `${dn}${displayAuthor ? " · " : ""}` : ""}
                  {displayAuthor ? <TitleHitText text={displayAuthor} query={trimmedQuery} /> : dn ? "" : "佚名"}
                </div>

                <div className="xy-dianji-book-tags">
                  <span className="xy-dianji-book-cat">{book.category}</span>
                  {offlineStatus?.mode === "partial" && cachedBookIdSet.has(book.id) && (
                    <span className="xy-dianji-offline-pill" title="已自动缓存在本机，断网可续读">
                      离线可阅
                    </span>
                  )}
                  <CompBadge book={book} />
                </div>
              </div>

              <div className="xy-dianji-book-foot">
                <span className="xy-telemetry-num truncate">{bookSizeText(book)}</span>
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
            </div>
            <ThreadBoundEdge />
          </article>
        );
      })}
    </div>
  );
}
