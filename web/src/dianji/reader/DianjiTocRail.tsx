import { useMemo } from "react";
import { X } from "lucide-react";
import { Input } from "../../components/ui/input";
import { matchesUserQuery } from "../../locale/scriptMode.js";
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

  return (
    <aside className="xy-dianji-toc-rail" aria-label="卷目与篇目">
      <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-xy-text-muted">
        <span>卷目（{book?.chapters.length ?? 0}）</span>
        <button
          type="button"
          aria-label="收起卷目"
          className="text-xy-text-muted hover:text-xy-text"
          onClick={onCloseToc}
        >
          <X className="size-3.5" />
        </button>
      </div>
      <Input
        aria-label="筛选卷目"
        value={tocQuery}
        onChange={(e) => onChangeTocQuery(e.target.value)}
        placeholder="筛卷名或篇名…"
        className="mb-2 h-7 text-xs"
      />
      <div className="flex flex-col gap-0.5">
        {filteredChapters.map((c) => {
          const isCur = c.idx === chapter;
          return (
            <div key={c.idx}>
              <button
                type="button"
                className={`xy-dianji-toc-item${isCur ? " is-active" : ""}`}
                onClick={() => {
                  if (isCompactViewport) onCloseToc();
                  onSelectChapter(c.idx);
                }}
              >
                <span className="truncate xuanyu-script-keep">{displayText(c.title || `第 ${c.idx + 1} 卷`)}</span>
                {c.charCount > 0 && (
                  <span className="xy-telemetry-num shrink-0 text-[10px] opacity-70">{c.charCount}</span>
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
                        if (isCompactViewport) onCloseToc();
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
        })}
      </div>
    </aside>
  );
}
