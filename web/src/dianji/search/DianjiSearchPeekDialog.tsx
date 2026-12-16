import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Copy, Sparkles, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { rareSafeText } from "../../platform/rareChars";
import { copyToClipboard } from "../../platform/tauriBridge";
import { dianjiErrorText, fetchDianjiChapter } from "../dianjiClient";
import {
  blockSourceText,
  formatCitation,
  parseInterlinearNotes,
  replaceGaiji,
  splitByQueries,
  type CiteFormatKey,
} from "../dianjiText";
import type { DianjiChapterResponse } from "../dianjiTypes";
import type { DianjiAskAiPayload } from "../DianJiWorkspace";

export interface SearchPeekTarget {
  bookId: string;
  bookTitle: string;
  dynasty?: string | null;
  author?: string | null;
  category?: string;
  chapter: number;
  chapterTitle: string;
  paragraph: number;
  page?: string;
  head?: string;
}

export interface DianjiSearchPeekDialogProps {
  target: SearchPeekTarget | null;
  highlightQueries: readonly string[];
  citeFormat: CiteFormatKey;
  displayText?: (s: string) => string;
  onClose: () => void;
  onOpenHit: (bookId: string, chapter: number, paragraph: number, queries: string[]) => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
}

const identityText = (s: string) => s;

export function DianjiSearchPeekDialog({
  target,
  highlightQueries,
  citeFormat,
  displayText = identityText,
  onClose,
  onOpenHit,
  onAskAiQuote,
}: DianjiSearchPeekDialogProps) {
  const [chapter, setChapter] = useState<DianjiChapterResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const cacheRef = useRef<Map<string, DianjiChapterResponse>>(new Map());
  const matchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!target) return undefined;
    const key = `${target.bookId}:${target.chapter}`;
    const cached = cacheRef.current.get(key);
    setCopied(false);
    setError("");
    if (cached) {
      setChapter(cached);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    setChapter(null);
    setLoading(true);
    fetchDianjiChapter(target.bookId, target.chapter, "reading")
      .then((ch) => {
        if (!alive) return;
        cacheRef.current.set(key, ch);
        setChapter(ch);
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        setError(dianjiErrorText(err));
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [target]);

  const paras = useMemo(() => {
    if (!chapter || !target) return [];
    const reading = chapter.reading ?? [];
    const blocks = chapter.blocks;
    const texts =
      blocks && blocks.length
        ? blocks.map((b, i) => blockSourceText(b, reading[i] || ""))
        : reading.map((s) => replaceGaiji(s));
    const start = Math.max(0, target.paragraph - 2);
    const end = Math.min(texts.length - 1, target.paragraph + 2);
    const items: Array<{ idx: number; text: string; isMatch: boolean }> = [];
    for (let i = start; i <= end; i += 1) {
      items.push({ idx: i, text: texts[i] || "", isMatch: i === target.paragraph });
    }
    return items;
  }, [chapter, target]);

  const targetText = paras.find((p) => p.isMatch)?.text || "";

  useEffect(() => {
    if (!target || loading || !matchRef.current) return undefined;
    const id = window.requestAnimationFrame(() => {
      matchRef.current?.scrollIntoView({ block: "center" });
    });
    return () => window.cancelAnimationFrame(id);
  }, [target, loading, paras]);

  const highlightArr = useMemo(() => [...highlightQueries], [highlightQueries]);
  const effectiveHighlightArr = useMemo(() => {
    const out = new Set<string>();
    for (const q of highlightQueries) {
      if (!q) continue;
      out.add(q);
      const conv = displayText(q);
      if (conv) out.add(conv);
    }
    return Array.from(out);
  }, [highlightQueries, displayText]);

  const renderHighlighted = (text: string) =>
    splitByQueries(displayText(text), effectiveHighlightArr).map((c, idx) =>
      c.hit ? (
        <mark key={idx} className="xy-dianji-mark">
          {rareSafeText(c.text)}
        </mark>
      ) : (
        <React.Fragment key={idx}>{rareSafeText(c.text)}</React.Fragment>
      ),
    );

  const renderPeekParagraph = (raw: string) =>
    parseInterlinearNotes(raw).map((seg, i) => {
      const inner = renderHighlighted(seg.text);
      if (seg.isNote) {
        return (
          <span key={i} className="xy-dianji-inline-note">
            {inner}
          </span>
        );
      }
      return <React.Fragment key={i}>{inner}</React.Fragment>;
    });

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-2xl p-0" data-testid="dianji-context-peek">
        {target && (
          <div className="flex max-h-[82vh] flex-col gap-3.5 overflow-hidden p-5">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-xy-border pb-3">
              <div>
                <DialogTitle className="font-serif text-lg font-semibold xuanyu-script-keep">
                  《{rareSafeText(displayText(target.bookTitle))}》 · {rareSafeText(displayText(target.chapterTitle))}
                </DialogTitle>
                <p className="mt-1 text-xs text-xy-text-muted xuanyu-script-keep">
                  {[
                    target.dynasty ? displayText(target.dynasty) : "",
                    target.author ? displayText(target.author) : "",
                    target.head ? displayText(target.head) : "",
                    `第 ${target.paragraph + 1} 段上下文速览`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Button variant="ghost" size="icon-xs" aria-label="关闭上下文速览" onClick={onClose}>
                <X className="size-4" />
              </Button>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-xy-text-muted">正在展开上下文原文…</div>
            ) : error ? (
              <div className="rounded-md border border-xy-danger bg-xy-surface p-3 text-xs text-xy-danger">
                {error}
              </div>
            ) : (
              <div className="xy-dianji-peek-body min-h-0 flex-1 overflow-y-auto xuanyu-script-keep">
                {paras.map((p) => (
                  <div
                    key={p.idx}
                    ref={p.isMatch ? matchRef : undefined}
                    className={`xy-dianji-peek-para${p.isMatch ? " is-match" : ""}`}
                  >
                    <span className="xy-dianji-peek-num">{p.idx + 1}</span>
                    <div className="min-w-0 flex-1">{renderPeekParagraph(p.text)}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-xy-border pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="xs"
                  variant="outline"
                  disabled={!targetText}
                  onClick={async () => {
                    const formatted = formatCitation(
                      {
                        title: target.bookTitle,
                        dynasty: target.dynasty,
                        author: target.author,
                        chapterTitle: target.chapterTitle,
                        paragraph: target.paragraph,
                        page: target.page,
                        quote: Array.from(targetText).slice(0, 260).join(""),
                      },
                      citeFormat,
                    );
                    await copyToClipboard(formatted);
                    setCopied(true);
                  }}
                >
                  <Copy className="size-3.5" /> {copied ? "已复制引文" : "复制引用"}
                </Button>

                {onAskAiQuote && (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={!targetText}
                    onClick={() => {
                      const t = target;
                      onClose();
                      onAskAiQuote({
                        bookTitle: t.bookTitle,
                        chapterTitle: t.chapterTitle,
                        quote: Array.from(targetText).slice(0, 320).join(""),
                        paraNo: t.paragraph + 1,
                      });
                    }}
                  >
                    <Sparkles className="size-3.5 text-xy-accent" /> 问灵枢释读
                  </Button>
                )}
              </div>

              <Button
                size="xs"
                onClick={() => {
                  const t = target;
                  onClose();
                  onOpenHit(t.bookId, t.chapter, t.paragraph, highlightArr);
                }}
              >
                跳入正卷精读 <ArrowUpRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
