import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, BookMarked, ChevronDown, ChevronUp, Link2, Plus } from "lucide-react";
import { Button } from "../../components/ui/button";
import { SearchField } from "../../components/ui/search-field";
import type { DianjiEntityHit } from "../dianjiEntities";
import {
  addItemToSourceSheet,
  DIANJI_SHEETS_CHANGED_EVENT,
  ensureDefaultSourceSheet,
  listSourceSheets,
} from "../dianjiSheetStore";
import { DianjiSourceSheetModal } from "../DianjiSourceSheetModal";
import type { DianjiBookDetail } from "../dianjiTypes";
import {
  extractParagraphKeywords,
  queryCrossBookConnections,
  type CrossBookConnectionGroup,
  type CrossBookConnectionHit,
} from "./dianjiConnectionsQuery";

export interface DianjiConnectionsPanelProps {
  book: DianjiBookDetail | null;
  chapter: number;
  focusedPara: number | null;
  focusedParaText: string;
  focusedParaEntities?: readonly DianjiEntityHit[];
  displayText?: (s: string) => string;
  onOpenExternalHit?: (bookId: string, chapter: number, paragraph: number, query?: string) => void;
  onToast?: (msg: string) => void;
}

const identityText = (s: string) => s;

/**
 * Sefaria-style paragraph-level Cross-Book Connections tray ("跨书互证").
 */
export function DianjiConnectionsPanel({
  book,
  chapter,
  focusedPara,
  focusedParaText,
  focusedParaEntities,
  displayText = identityText,
  onOpenExternalHit,
  onToast,
}: DianjiConnectionsPanelProps) {
  const autoKeywords = useMemo(
    () => extractParagraphKeywords(focusedParaText, focusedParaEntities),
    [focusedParaEntities, focusedParaText],
  );
  const [activeTerm, setActiveTerm] = useState("");
  const [customQuery, setCustomQuery] = useState("");
  const [groups, setGroups] = useState<CrossBookConnectionGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetItemCount, setSheetItemCount] = useState(
    () => listSourceSheets().reduce((sum, s) => sum + s.items.length, 0),
  );

  useEffect(() => {
    const sync = () =>
      setSheetItemCount(listSourceSheets().reduce((sum, s) => sum + s.items.length, 0));
    window.addEventListener(DIANJI_SHEETS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(DIANJI_SHEETS_CHANGED_EVENT, sync);
  }, []);

  useEffect(() => {
    if (autoKeywords.length > 0) {
      setActiveTerm(autoKeywords[0]);
      setCustomQuery("");
    }
  }, [autoKeywords, focusedPara]);

  const effectiveTerm = (customQuery.trim() || activeTerm).trim();

  useEffect(() => {
    if (!book || effectiveTerm.length < 2) {
      setGroups([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      void queryCrossBookConnections({
        currentBookId: book.id,
        term: effectiveTerm,
        signal: ctrl.signal,
      })
        .then((res) => {
          if (!ctrl.signal.aborted) setGroups(res);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setGroups([]);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [book, effectiveTerm]);

  const handleAddToSheet = (hit: CrossBookConnectionHit) => {
    const sheet = ensureDefaultSourceSheet();
    const res = addItemToSourceSheet(sheet.id, {
      bookId: hit.bookId,
      bookTitle: hit.bookTitle,
      chapter: hit.chapter,
      chapterTitle: hit.chapterTitle,
      paragraph: hit.paragraph,
      excerpt: hit.fullSnippet,
    });
    onToast?.(
      res.duplicate
        ? `该条文已在「${res.sheet.title}」中`
        : `已加入研习单「${res.sheet.title}」`,
    );
  };

  const handleAddCurrentParagraph = () => {
    if (!book || !focusedParaText.trim()) return;
    const sheet = ensureDefaultSourceSheet();
    const res = addItemToSourceSheet(sheet.id, {
      bookId: book.id,
      bookTitle: book.title,
      chapter,
      chapterTitle: book.chapters[chapter]?.title || `第 ${chapter + 1} 卷`,
      paragraph: focusedPara ?? 0,
      excerpt: focusedParaText,
    });
    onToast?.(
      res.duplicate
        ? `本段已在「${res.sheet.title}」中`
        : `已将本段收入「${res.sheet.title}」`,
    );
  };

  return (
    <div className="flex flex-col gap-3 text-xs" data-testid="dianji-connections-panel">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-xy-text">
          <Link2 className="size-3.5 text-xy-accent" aria-hidden="true" />
          <span>跨书互证</span>
        </span>
        <div className="flex items-center gap-1">
          {focusedParaText.trim() ? (
            <Button type="button" size="xs" variant="ghost" onClick={handleAddCurrentParagraph}>
              <Plus className="size-3" aria-hidden="true" />
              <span>收本段</span>
            </Button>
          ) : null}
          <Button type="button" size="xs" variant="outline" onClick={() => setSheetOpen(true)}>
            <BookMarked className="size-3" aria-hidden="true" />
            <span>研习单{sheetItemCount > 0 ? ` (${sheetItemCount})` : ""}</span>
          </Button>
        </div>
      </div>

      <SearchField
        size="sm"
        value={customQuery}
        onValueChange={setCustomQuery}
        aria-label="跨书互证关键词"
        placeholder="输入术数专词，查找他书平行条文…"
      />

      {autoKeywords.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="本段提取术数词">
          <span className="text-[11px] text-xy-text-muted">
            {focusedPara !== null ? `第 ${focusedPara + 1} 段：` : "当前聚焦："}
          </span>
          {autoKeywords.map((kw) => {
            const active = !customQuery.trim() && activeTerm === kw;
            return (
              <Button
                key={kw}
                type="button"
                size="xs"
                variant={active ? "secondary" : "ghost"}
                onClick={() => {
                  setCustomQuery("");
                  setActiveTerm(kw);
                }}
              >
                {displayText(kw)}
              </Button>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] leading-relaxed text-xy-text-muted">
          点击正文任意段落，将自动提取其中术数专词并在全库其他典籍中检索平行条文；也可直接在上方输入专词检索。
        </p>
      )}

      {loading ? (
        <p className="py-4 text-center text-xy-text-muted" role="status">正在全库检索「{effectiveTerm}」的跨书互证…</p>
      ) : effectiveTerm.length < 2 ? null : groups.length === 0 ? (
        <p className="rounded-md border border-dashed border-xy-hairline p-3 text-center text-xy-text-muted">
          其他典籍中暂未检索到「{displayText(effectiveTerm)}」的平行条文，可切换上方词条或换词再试。
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {groups.map((group) => (
            <section key={group.bookId} className="rounded-md border border-xy-hairline bg-xy-surface p-2.5">
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <strong className="font-serif text-xs text-xy-text">《{displayText(group.bookTitle)}》</strong>
                <span className="text-[10.5px] text-xy-text-muted">
                  {[group.era, group.category].filter(Boolean).join(" · ")}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {group.items.map((item) => {
                  const key = `${item.bookId}:${item.chapter}:${item.paragraph}`;
                  const expanded = expandedKey === key;
                  return (
                    <div key={key} className="rounded border border-xy-hairline bg-xy-surface-sunken p-2">
                      <div className="mb-1 text-[11px] text-xy-text-muted">
                        {displayText(item.chapterTitle)}
                        {item.head ? ` · ${displayText(item.head)}` : ""}
                      </div>
                      <p className={`m-0 font-serif text-xs leading-relaxed text-xy-text-secondary${expanded ? "" : " line-clamp-3"}`}>
                        {displayText(item.before)}
                        <mark className="rounded bg-xy-accent-soft px-0.5 text-xy-accent">
                          {displayText(item.match)}
                        </mark>
                        {displayText(item.after)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => setExpandedKey(expanded ? null : key)}
                        >
                          {expanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                          <span>{expanded ? "收起" : "预览全文"}</span>
                        </Button>
                        {onOpenExternalHit ? (
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            onClick={() => onOpenExternalHit(item.bookId, item.chapter, item.paragraph, item.matchedTerm)}
                          >
                            <ArrowUpRight className="size-3" />
                            <span>跳转对照</span>
                          </Button>
                        ) : null}
                        <Button type="button" size="xs" variant="ghost" onClick={() => handleAddToSheet(item)}>
                          <Plus className="size-3" />
                          <span>加入研习单</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <DianjiSourceSheetModal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onJumpToLocation={
          onOpenExternalHit
            ? (bid, ch, para) => onOpenExternalHit(bid, ch, para)
            : undefined
        }
        onToast={onToast}
      />
    </div>
  );
}
