import React from "react";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
} from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { rareSafeText, snippetHead, snippetTail } from "../../platform/rareChars";
import { splitByQueries } from "../dianjiText";
import type { DianjiSearchResponse } from "../dianjiTypes";
import type { SearchPeekTarget } from "./DianjiSearchPeekDialog";

export type SearchViewMode = "books" | "hits";

const SNIPPET_BEFORE_MAX = 36;
const SNIPPET_AFTER_MAX = 60;
const identityText = (s: string) => s;

export function DianjiSearchResultList({
  result,
  effectiveViewMode,
  highlightTerms,
  expandedBooks,
  offset,
  pageSize,
  totalParas,
  displayText = identityText,
  onToggleExpandBook,
  onChangeOffset,
  onPeek,
  onOpenHit,
}: {
  result: DianjiSearchResponse;
  effectiveViewMode: SearchViewMode;
  highlightTerms: string[];
  expandedBooks: Record<string, boolean>;
  offset: number;
  pageSize: number;
  totalParas: number;
  displayText?: (s: string) => string;
  onToggleExpandBook: (bookId: string) => void;
  onChangeOffset: (nextOffset: number) => void;
  onPeek: (target: SearchPeekTarget) => void;
  onOpenHit: (bookId: string, chapter: number, paragraph: number, highlightQueries: string[]) => void;
}) {
  const effectiveHighlightTerms = React.useMemo(() => {
    const out = new Set<string>();
    for (const q of highlightTerms) {
      if (!q) continue;
      out.add(q);
      const conv = displayText(q);
      if (conv) out.add(conv);
    }
    return Array.from(out);
  }, [highlightTerms, displayText]);

  const renderHighlighted = (text: string) => {
    const chunks = splitByQueries(displayText(text), effectiveHighlightTerms);
    return chunks.map((c, idx) =>
      c.hit ? (
        <mark key={idx} className="xy-dianji-mark">
          {rareSafeText(c.text)}
        </mark>
      ) : (
        <React.Fragment key={idx}>{rareSafeText(c.text)}</React.Fragment>
      ),
    );
  };

  const renderSafeSnippet = (before: string, match: string, after: string) => {
    const safeBefore = snippetTail(before, SNIPPET_BEFORE_MAX);
    const safeAfter = snippetHead(after, SNIPPET_AFTER_MAX);
    return (
      <>
        {safeBefore ? "…" : ""}
        {renderHighlighted(safeBefore)}
        <mark className="xy-dianji-mark">{rareSafeText(displayText(match))}</mark>
        {renderHighlighted(safeAfter)}
        {safeAfter ? "…" : ""}
      </>
    );
  };

  return (
    <>
      {result.titleHits.length > 0 && (
        <div className="mb-4 rounded-lg border border-xy-border bg-xy-surface p-3">
          <div className="mb-2 text-xs font-semibold text-xy-text-muted">书名 / 著者直达</div>
          <div className="flex flex-wrap gap-2">
            {result.titleHits.slice(0, 10).map((b) => (
              <button
                key={b.id}
                type="button"
                className="xy-dianji-term-pill"
                onClick={() => onOpenHit(b.id, 0, 0, highlightTerms)}
              >
                <BookOpen className="size-3.5 text-xy-accent" />
                <span className="font-serif font-semibold xuanyu-script-keep">
                  《{rareSafeText(displayText(b.title))}》
                </span>
                <span className="text-xy-text-muted">{b.category}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {result.hits.length === 0 ? (
        <div className="rounded-lg border border-xy-border bg-xy-surface p-8 text-center text-sm text-xy-text-muted">
          没有检索到匹配段落。可尝试改用更短的二三字词，或取消「只搜正文 / 精确原词 / 同段共现词」。
        </div>
      ) : effectiveViewMode === "books" ? (
        <div className="xy-dianji-book-group-list" data-testid="dianji-search-books">
          {result.books.map((grp) => {
            const isExpanded = Boolean(expandedBooks[grp.id]);
            const visibleItems = isExpanded ? grp.items : grp.items.slice(0, 3);
            const hiddenCount = grp.items.length - visibleItems.length;
            const firstHit = grp.items[0];
            return (
              <section key={grp.id} className="xy-dianji-book-group-card">
                <header className="xy-dianji-book-group-head">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                    <button
                      type="button"
                      className="xy-dianji-book-group-title xuanyu-script-keep"
                      onClick={() =>
                        onOpenHit(
                          grp.id,
                          firstHit?.chapter ?? 0,
                          firstHit?.paragraph ?? 0,
                          highlightTerms,
                        )
                      }
                    >
                      《{rareSafeText(displayText(grp.title))}》
                    </button>
                    <span className="text-xs text-xy-text-muted xuanyu-script-keep">
                      {[grp.dynasty || grp.era, grp.author ? displayText(grp.author) : ""].filter(Boolean).join(" · ")}
                    </span>
                    <Badge variant="outline" className="text-[10.5px]">
                      {grp.category}
                    </Badge>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="xy-telemetry-num text-xs font-semibold text-xy-accent">
                      命中 {grp.hits} 处
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() =>
                        onOpenHit(
                          grp.id,
                          firstHit?.chapter ?? 0,
                          firstHit?.paragraph ?? 0,
                          highlightTerms,
                        )
                      }
                    >
                      入卷 <ArrowUpRight className="size-3" />
                    </Button>
                  </div>
                </header>

                <div className="xy-dianji-book-group-items">
                  {visibleItems.map((it, idx) => (
                    <div
                      key={`${grp.id}:${it.chapter}:${it.paragraph}:${idx}`}
                      className="xy-dianji-group-hit"
                    >
                      <div className="xy-dianji-group-hit-head">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-xy-text-muted">
                          <span className="font-medium text-xy-text-secondary xuanyu-script-keep">
                            {rareSafeText(displayText(it.chapterTitle || `第 ${it.chapter + 1} 卷`))}
                          </span>
                          {it.head && <span className="xuanyu-script-keep">· {rareSafeText(displayText(it.head))}</span>}
                          {it.page && (
                            <span className="xy-telemetry-num">叶{it.page.replace(/^\d+-/, "")}</span>
                          )}
                          <span className="xy-telemetry-num">第 {it.paragraph + 1} 段</span>
                          {it.inNote && (
                            <Badge variant="secondary" className="text-[10px]">
                              小注
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            className="xy-dianji-para-act"
                            onClick={() =>
                              onPeek({
                                bookId: grp.id,
                                bookTitle: grp.title,
                                dynasty: grp.dynasty,
                                author: grp.author,
                                category: grp.category,
                                chapter: it.chapter,
                                chapterTitle: it.chapterTitle || `第 ${it.chapter + 1} 卷`,
                                paragraph: it.paragraph,
                                page: it.page,
                                head: it.head,
                              })
                            }
                          >
                            <Eye className="mr-0.5 inline size-3" /> 速览
                          </button>
                          <button
                            type="button"
                            className="xy-dianji-para-act"
                            onClick={() => onOpenHit(grp.id, it.chapter, it.paragraph, highlightTerms)}
                          >
                            精读 <ArrowUpRight className="ml-0.5 inline size-3" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="xy-dianji-hit-snippet xy-dianji-group-hit-text xuanyu-script-keep"
                        onClick={() => onOpenHit(grp.id, it.chapter, it.paragraph, highlightTerms)}
                      >
                        {renderSafeSnippet(it.before, it.match, it.after)}
                      </button>
                    </div>
                  ))}
                </div>

                {(hiddenCount > 0 || isExpanded) && grp.items.length > 3 && (
                  <div className="xy-dianji-book-group-foot">
                    <button
                      type="button"
                      className="xy-dianji-group-expand"
                      onClick={() => onToggleExpandBook(grp.id)}
                    >
                      {isExpanded ? (
                        <>
                          收起本册命中 <ChevronUp className="size-3.5" />
                        </>
                      ) : (
                        <>
                          展开本册其余 {hiddenCount} 条命中 <ChevronDown className="size-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <>
          <div className="xy-dianji-hit-list" data-testid="dianji-search-hits">
            {result.hits.map((hit, idx) => (
              <article
                key={`${hit.bookId}:${hit.chapter}:${hit.paragraph}:${idx}`}
                className="xy-dianji-hit-card"
              >
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <div className="xy-dianji-hit-meta m-0">
                    <button
                      type="button"
                      className="xy-dianji-hit-book hover:text-xy-accent xuanyu-script-keep"
                      onClick={() => onOpenHit(hit.bookId, hit.chapter, hit.paragraph, highlightTerms)}
                    >
                      《{rareSafeText(displayText(hit.bookTitle))}》
                    </button>
                    <span className="xuanyu-script-keep">
                      {rareSafeText(displayText(hit.chapterTitle || `第 ${hit.chapter + 1} 卷`))}
                    </span>
                    {hit.head && <span className="xuanyu-script-keep">· {rareSafeText(displayText(hit.head))}</span>}
                    {hit.page && <span className="xy-telemetry-num">叶{hit.page.replace(/^\d+-/, "")}</span>}
                    <Badge variant="outline" className="text-[10px]">
                      {hit.category}
                    </Badge>
                    {hit.inNote && (
                      <Badge variant="secondary" className="text-[10px]">
                        双行小注
                      </Badge>
                    )}
                    {hit.count > 1 && (
                      <span className="xy-telemetry-num text-[11px] text-xy-accent">
                        此段 {hit.count} 处
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="xy-dianji-para-act"
                      onClick={() =>
                        onPeek({
                          bookId: hit.bookId,
                          bookTitle: hit.bookTitle,
                          dynasty: hit.dynasty,
                          author: hit.author,
                          category: hit.category,
                          chapter: hit.chapter,
                          chapterTitle: hit.chapterTitle || `第 ${hit.chapter + 1} 卷`,
                          paragraph: hit.paragraph,
                          page: hit.page,
                          head: hit.head,
                        })
                      }
                    >
                      <Eye className="mr-0.5 inline size-3" /> 速览
                    </button>
                    <button
                      type="button"
                      className="xy-dianji-para-act"
                      onClick={() => onOpenHit(hit.bookId, hit.chapter, hit.paragraph, highlightTerms)}
                    >
                      精读 <ArrowUpRight className="ml-0.5 inline size-3" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="xy-dianji-hit-snippet xy-dianji-group-hit-text xuanyu-script-keep"
                  onClick={() => onOpenHit(hit.bookId, hit.chapter, hit.paragraph, highlightTerms)}
                >
                  {renderSafeSnippet(hit.before, hit.match, hit.after)}
                </button>
              </article>
            ))}
          </div>

          {totalParas > pageSize && (
            <div className="mt-4 flex items-center justify-between border-t border-xy-border pt-3 text-xs">
              <Button
                variant="outline"
                size="xs"
                disabled={offset <= 0}
                onClick={() => onChangeOffset(Math.max(0, offset - pageSize))}
              >
                <ChevronLeft className="size-3.5" /> 上一页
              </Button>
              <span className="xy-telemetry-num text-xy-text-muted">
                第 {offset + 1} – {Math.min(offset + pageSize, totalParas)} 段 / 共 {totalParas} 段
              </span>
              <Button
                variant="outline"
                size="xs"
                disabled={!result.truncated}
                onClick={() => onChangeOffset(offset + pageSize)}
              >
                下一页 <ChevronRight className="size-3.5" />
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
