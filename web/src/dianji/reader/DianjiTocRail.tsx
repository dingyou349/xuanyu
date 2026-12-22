import { useEffect, useMemo, useRef } from "react";
import { BookOpen, Search, X } from "lucide-react";
import { MotionDockedRail, MotionSideDrawer } from "../../components/motion/MotionPrimitives";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { matchesUserQuery } from "../../locale/scriptMode.js";
import { haptic } from "../../mobile/mobileHaptics";
import { resolveDianjiCategoryPlate } from "../dianjiPlate";
import type { DianjiBookDetail } from "../dianjiTypes";

function matchTocText(raw: string, rendered: string, q: string): boolean {
  if (raw.includes(q) || rendered.includes(q)) return true;
  try {
    return matchesUserQuery(raw, q, { ci: true, anyScript: true });
  } catch {
    return false;
  }
}

export interface DianjiTocRailProps {
  open?: boolean;
  book: DianjiBookDetail | null;
  chapter: number;
  tocQuery: string;
  onChangeTocQuery: (value: string) => void;
  isCompactViewport: boolean;
  displayText: (s: string) => string;
  onCloseToc: () => void;
  onSelectChapter: (idx: number) => void;
  onJumpParagraph: (para: number) => void;
}

export function DianjiTocRail({
  open = true,
  book,
  chapter,
  tocQuery,
  onChangeTocQuery,
  isCompactViewport,
  displayText,
  onCloseToc,
  onSelectChapter,
  onJumpParagraph,
}: DianjiTocRailProps) {
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  const filteredChapters = useMemo(() => {
    if (!book) return [];
    const q = tocQuery.trim();
    if (!q) return book.chapters;
    return book.chapters.filter(
      (c) =>
        matchTocText(c.title, displayText(c.title), q) ||
        (c.heads || []).some((h) => matchTocText(h.t, displayText(h.t), q)),
    );
  }, [book, tocQuery, displayText]);

  useEffect(() => {
    if (!open || !isCompactViewport) return;
    const timer = window.setTimeout(() => {
      activeItemRef.current?.scrollIntoView?.({ block: "center", behavior: "instant" });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, isCompactViewport, chapter, book?.id]);

  const chapterCount = book?.chapters.length ?? 0;
  const bookTitle = book ? `《${displayText(book.title)}》` : "典籍目录";
  const plate = resolveDianjiCategoryPlate(book?.category);
  const volProgressPct = chapterCount > 0 ? Math.round(((Math.min(chapter + 1, chapterCount)) / chapterCount) * 100) : 0;

  const chapterList = (
    <div className="flex flex-col gap-0.5">
      {filteredChapters.length === 0 ? (
        <div className="py-8 text-center text-xs text-xy-text-muted">未找到匹配的卷目或篇名</div>
      ) : (
        filteredChapters.map((c) => {
          const isCur = c.idx === chapter;
          return (
            <div key={c.idx}>
              <button
                ref={isCur ? activeItemRef : undefined}
                type="button"
                aria-current={isCur ? "true" : undefined}
                className={`xy-dianji-toc-item${isCur ? " is-active" : ""}`}
                onClick={() => {
                  if (isCompactViewport) {
                    haptic("selection");
                    onCloseToc();
                  }
                  onSelectChapter(c.idx);
                }}
              >
                <span className="truncate xuanyu-script-keep">{displayText(c.title || `第 ${c.idx + 1} 卷`)}</span>
                {c.charCount > 0 && (
                  <span className="xy-telemetry-num shrink-0 text-[10.5px] opacity-70">{c.charCount}</span>
                )}
              </button>
              {isCur && Array.isArray(c.heads) && c.heads.length > 0 && (
                <div className="my-1 flex flex-col gap-0.5">
                  {c.heads.slice(0, 80).map((h, hi) => (
                    <button
                      key={hi}
                      type="button"
                      className="xy-dianji-toc-item xy-dianji-toc-sub"
                      onClick={() => {
                        if (isCompactViewport) {
                          haptic("selection");
                          onCloseToc();
                        }
                        onJumpParagraph(h.para);
                      }}
                    >
                      <span className="truncate xuanyu-script-keep">{displayText(h.t)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );

  if (isCompactViewport) {
    return (
      <MotionSideDrawer
        open={open}
        side="left"
        width="min(82vw, 340px)"
        ariaLabel="卷目与篇目"
        testId="dianji-toc-drawer"
        className="xy-dj-side-drawer xy-dj-side-drawer--left"
        onClose={onCloseToc}
      >
        <div className="xy-dj-side-drawer-head">
          <div className="min-w-0 flex-1">
            <h2 className="m-0 flex items-center gap-1.5 truncate font-serif text-base font-semibold text-xy-text xuanyu-script-keep">
              <BookOpen className="size-4 shrink-0 text-xy-accent" aria-hidden="true" />
              <span className="truncate">{bookTitle}</span>
            </h2>
            <div className="mt-0.5 text-xs text-xy-text-muted xy-telemetry-num">
              共 {chapterCount} 卷 · 当前第 {Math.min(chapter + 1, Math.max(1, chapterCount))} 卷
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="收起卷目"
            className="shrink-0 rounded-full text-xy-text-muted"
            onClick={onCloseToc}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="xy-dj-side-drawer-search">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-xy-text-muted"
              aria-hidden="true"
            />
            <Input
              type="text"
              inputMode="search"
              aria-label="筛选卷目"
              value={tocQuery}
              onChange={(e) => onChangeTocQuery(e.target.value)}
              placeholder="筛卷名或篇名…"
              className="h-9 rounded-full pl-8 pr-8 text-xs"
            />
            {tocQuery && (
              <button
                type="button"
                aria-label="清空卷目筛选"
                className="xy-dj-side-drawer-clear"
                onClick={() => onChangeTocQuery("")}
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="xy-dj-side-drawer-body">{chapterList}</div>
      </MotionSideDrawer>
    );
  }

  return (
    <MotionDockedRail open={open} width={232} side="left">
      <aside className="xy-dianji-toc-rail xy-dj-toc-studio" aria-label="卷目与篇目">
        <div className="xy-dj-toc-head">
          <div className="xy-dj-toc-head-title">
            <span className="xy-dj-toc-plate-bar" data-plate={plate.key} aria-hidden="true" />
            <span>卷目</span>
            <span className="xy-telemetry-num xy-dj-toc-head-count">
              {Math.min(chapter + 1, Math.max(1, chapterCount))}/{chapterCount}
            </span>
          </div>
          <button
            type="button"
            aria-label="收起卷目"
            className="xy-dj-icon-close"
            onClick={onCloseToc}
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
        {chapterCount > 1 && (
          <div className="xy-dj-toc-progress" aria-hidden="true">
            <span className="xy-dj-toc-progress-fill" style={{ width: `${volProgressPct}%` }} />
          </div>
        )}
        <div className="xy-dj-toc-search-wrap">
          <Search className="xy-dj-toc-search-ic size-3.5" aria-hidden="true" />
          <Input
            aria-label="筛选卷目"
            value={tocQuery}
            onChange={(e) => onChangeTocQuery(e.target.value)}
            placeholder="筛卷名或篇名…"
            className="xy-dj-toc-search-input h-8 rounded-full pl-7 pr-7 text-xs"
          />
          {tocQuery && (
            <button
              type="button"
              aria-label="清空卷目筛选"
              className="xy-dj-side-drawer-clear"
              onClick={() => onChangeTocQuery("")}
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          )}
        </div>
        {chapterList}
      </aside>
    </MotionDockedRail>
  );
}
