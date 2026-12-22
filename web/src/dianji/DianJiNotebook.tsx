import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Copy, Download, Search } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { SegmentedControl } from "../components/ui/segmented-control";
import { copyToClipboard } from "../platform/tauriBridge";
import {
  DIANJI_NOTE_COLOR_LABELS,
  DIANJI_NOTE_COLORS,
  listDianjiMarks,
  listDianjiNotes,
  notesToMarkdown,
  removeDianjiNote,
  saveDianjiNote,
  subscribeDianjiNotes,
  toggleDianjiMark,
  type DianjiMarkEntry,
  type DianjiNoteColor,
  type DianjiNoteEntry,
} from "./dianjiState";
import { formatCitation, type CiteFormatKey } from "./dianjiText";
import {
  DianJiNotebookMarkCard,
  DianJiNotebookNoteCard,
  type InlineEditDraft,
  type QuoteCopyPayload,
} from "./DianJiNotebookCards";
import type { DianjiAskAiPayload } from "./DianJiWorkspace";

export interface DianJiNotebookProps {
  citeFormat?: CiteFormatKey;
  displayText?: (s: string) => string;
  onJumpToLocation: (bookId: string, chapter: number, paragraph: number) => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
}

type NotebookGroupMode = "books" | "timeline";
const identityText = (s: string) => s;

export function DianJiNotebook({
  citeFormat = "short",
  displayText = identityText,
  onJumpToLocation,
  onAskAiQuote,
}: DianJiNotebookProps) {
  const [notes, setNotes] = useState<DianjiNoteEntry[]>(() => listDianjiNotes());
  const [marks, setMarks] = useState<DianjiMarkEntry[]>(() => listDianjiMarks());
  const [query, setQuery] = useState("");
  const [colorFilter, setColorFilter] = useState<"" | DianjiNoteColor>("");
  const [tagFilter, setTagFilter] = useState("");
  const [groupMode, setGroupMode] = useState<NotebookGroupMode>("books");
  const [editing, setEditing] = useState<InlineEditDraft | null>(null);
  const [toast, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = subscribeDianjiNotes(() => { setNotes(listDianjiNotes()); setMarks(listDianjiMarks()); });
    return () => { unsub(); if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current); };
  }, []);

  const flashToast = (msg: string, undo?: () => void) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ msg, undo });
    toastTimerRef.current = window.setTimeout(() => { toastTimerRef.current = null; setToast(null); }, 4000);
  };

  const uniqueBookCount = useMemo(() => {
    const ids = new Set<string>();
    for (const n of notes) ids.add(n.book);
    for (const m of marks) ids.add(m.book);
    return ids.size;
  }, [notes, marks]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      for (const t of n.tags) counts.set(t, (counts.get(t) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (colorFilter && n.color !== colorFilter) return false;
      if (tagFilter && !n.tags.includes(tagFilter)) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q)
        || displayText(n.title).toLowerCase().includes(q)
        || n.note.toLowerCase().includes(q)
        || (n.anchor?.exact.toLowerCase().includes(q) ?? false)
        || (n.anchor?.exact ? displayText(n.anchor.exact).toLowerCase().includes(q) : false)
        || n.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [notes, query, colorFilter, tagFilter, displayText]);

  const filteredMarks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (colorFilter || tagFilter) return [];
    if (!q) return marks;
    return marks.filter(
      (m) =>
        m.title.toLowerCase().includes(q)
        || displayText(m.title).toLowerCase().includes(q)
        || m.text.toLowerCase().includes(q)
        || displayText(m.text).toLowerCase().includes(q),
    );
  }, [marks, query, colorFilter, tagFilter, displayText]);

  const groupedByBook = useMemo(() => {
    const map = new Map<
      string,
      { bookId: string; title: string; notes: DianjiNoteEntry[]; marks: DianjiMarkEntry[] }
    >();
    const ensure = (bookId: string, title: string) => {
      let g = map.get(bookId);
      if (!g) {
        g = { bookId, title: title || bookId, notes: [], marks: [] };
        map.set(bookId, g);
      }
      return g;
    };
    for (const n of filteredNotes) ensure(n.book, n.title).notes.push(n);
    for (const m of filteredMarks) ensure(m.book, m.title).marks.push(m);
    return Array.from(map.values()).sort(
      (a, b) => (b.notes.length + b.marks.length) - (a.notes.length + a.marks.length),
    );
  }, [filteredNotes, filteredMarks]);

  const handleCopyMarkdown = async () => {
    const md = notesToMarkdown(filteredNotes, filteredMarks);
    await copyToClipboard(md);
    flashToast("已复制 Markdown 笔记到剪贴板");
  };

  const handleDownloadMarkdown = () => {
    const md = notesToMarkdown(filteredNotes, filteredMarks);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `xuanyu-dianji-notes-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyQuote = async (payload: QuoteCopyPayload) => {
    const formatted = formatCitation(payload, citeFormat);
    await copyToClipboard(formatted);
    flashToast("已复制规范引文");
  };

  const handleSaveEdit = (orig: DianjiNoteEntry) => {
    if (!editing || editing.id !== orig.id) return;
    const res = saveDianjiNote({
      id: orig.id,
      book: orig.book,
      chapter: orig.chapter,
      title: orig.title,
      chapterTitle: orig.chapterTitle,
      page: orig.page,
      paraNo: orig.paraNo,
      anchor: orig.anchor,
      color: editing.color,
      note: editing.note,
      tags: editing.tags.split(/[\s,，、#]+/).filter(Boolean),
    });
    if (res.ok) {
      setEditing(null);
      flashToast("批注已更新");
    }
  };

  const handleDeleteNote = (id: string) => {
    const { removed } = removeDianjiNote(id);
    if (removed) {
      flashToast("已删除批注", () => { saveDianjiNote(removed); });
    }
  };

  const handleRemoveMark = (mark: DianjiMarkEntry) => {
    toggleDianjiMark(mark);
    flashToast("已移出整段收藏", () => { toggleDianjiMark(mark); });
  };

  return (
    <div data-testid="dianji-notebook" className="flex flex-col gap-4">
      <div className="xy-dianji-nb-summary">
        <div className="xy-telemetry-num flex flex-wrap items-center gap-2 text-xs text-xy-text-muted">
          <span>
            共 <strong className="text-xy-text">{notes.length}</strong> 条划线批注
          </span>
          <span>·</span>
          <span>
            <strong className="text-xy-text">{marks.length}</strong> 条整段收藏
          </span>
          <span>·</span>
          <span>
            涵盖 <strong className="text-xy-text">{uniqueBookCount}</strong> 部典籍
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<NotebookGroupMode>
            ariaLabel="笔记归档视图"
            value={groupMode}
            onValueChange={setGroupMode}
            options={[
              { value: "books", label: "按典籍归档" },
              { value: "timeline", label: "时间轴" },
            ]}
          />
          <Button
            size="xs"
            variant="outline"
            disabled={filteredNotes.length + filteredMarks.length === 0}
            onClick={() => void handleCopyMarkdown()}
          >
            <Copy className="size-3.5" /> 复制 Markdown
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={filteredNotes.length + filteredMarks.length === 0}
            onClick={handleDownloadMarkdown}
          >
            <Download className="size-3.5" /> 导出 .md
          </Button>
        </div>
      </div>

      <div className="xy-dj-nb-filter-card flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="xy-dj-nb-search relative" style={{ minWidth: 232 }}>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-xy-text-muted" />
            <Input
              aria-label="检索笔记与摘句"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜书名、摘句、批注或标签…"
              className="h-8 rounded-full border-0 bg-transparent pl-8 text-xs shadow-none focus-visible:ring-0"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按划线色标筛选">
            <button
              type="button"
              className={`xy-dianji-color-pill xy-dj-ink-pill${!colorFilter ? " is-active" : ""}`}
              onClick={() => setColorFilter("")}
            >
              <span>全色</span>
            </button>
            {DIANJI_NOTE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`xy-dianji-color-pill xy-dj-ink-pill${colorFilter === c ? " is-active" : ""}`}
                onClick={() => setColorFilter(colorFilter === c ? "" : c)}
              >
                <span className={`xy-dj-dot is-${c}`} aria-hidden="true" />
                <span>{DIANJI_NOTE_COLOR_LABELS[c]}</span>
              </button>
            ))}
          </div>
        </div>

        {(query || colorFilter || tagFilter) && (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              setQuery("");
              setColorFilter("");
              setTagFilter("");
            }}
          >
            清空筛选
          </Button>
        )}
      </div>

      {toast && (
        <div className="xy-dianji-toast m-0" role="status">
          <span>{toast.msg}</span>
          {toast.undo && (
            <Button size="xs" variant="outline" onClick={() => { toast.undo?.(); setToast(null); }}>
              撤销
            </Button>
          )}
        </div>
      )}

      {allTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-xy-text-muted">标签：</span>
          {allTags.map(([tag, count]) => (
            <button
              key={tag}
              type="button"
              className={`xy-dianji-color-pill${tagFilter === tag ? " is-active" : ""}`}
              onClick={() => setTagFilter(tagFilter === tag ? "" : tag)}
            >
              <span>#{tag}</span>
              <span className="xy-dianji-chip-count ml-1">{count}</span>
            </button>
          ))}
        </div>
      )}

      {filteredNotes.length === 0 && filteredMarks.length === 0 ? (
        <div className="xy-dj-nb-empty">
          <span className="xy-dj-nb-empty-icon" aria-hidden="true">
            <Bookmark className="size-5" />
          </span>
          <h3 className="m-0 font-serif text-[15px] font-semibold text-xy-text">案头尚无批注与摘录</h3>
          <p className="m-0 max-w-[420px] text-xs leading-relaxed text-xy-text-muted">
            尚无匹配的划线批注或整段收藏。在「阅读」视图中直接选中文字，或悬停段落即可一键划线与批注。
          </p>
        </div>
      ) : groupMode === "books" ? (
        <div className="flex flex-col gap-5" data-testid="dianji-notebook-grouped">
          {groupedByBook.map((grp) => (
            <section key={grp.bookId} className="xy-dianji-nb-book-group">
              <header className="xy-dianji-nb-book-head">
                <h3 className="m-0 font-serif text-base font-semibold text-xy-text xuanyu-script-keep">
                  《{displayText(grp.title)}》
                </h3>
                <span className="xy-telemetry-num text-xs text-xy-text-muted">
                  {grp.notes.length + grp.marks.length} 条记录
                </span>
              </header>
              <div className="grid gap-3">
                {grp.notes.map((n) => (
                  <DianJiNotebookNoteCard
                    key={n.id}
                    entry={n}
                    compactBook
                    displayText={displayText}
                    editing={editing}
                    tagFilter={tagFilter}
                    onJumpToLocation={onJumpToLocation}
                    onCopyQuote={(payload) => void handleCopyQuote(payload)}
                    onAskAiQuote={onAskAiQuote}
                    onSetEditing={setEditing}
                    onSaveEdit={handleSaveEdit}
                    onDeleteNote={handleDeleteNote}
                    onToggleTagFilter={setTagFilter}
                  />
                ))}
                {grp.marks.map((m) => (
                  <DianJiNotebookMarkCard
                    key={`${m.book}:${m.chapter}:${m.paragraph}`}
                    entry={m}
                    compactBook
                    displayText={displayText}
                    onJumpToLocation={onJumpToLocation}
                    onCopyQuote={(payload) => void handleCopyQuote(payload)}
                    onAskAiQuote={onAskAiQuote}
                    onRemoveMark={handleRemoveMark}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid gap-3" data-testid="dianji-notebook-timeline">
          {filteredNotes.map((n) => (
            <DianJiNotebookNoteCard
              key={n.id}
              entry={n}
              displayText={displayText}
              editing={editing}
              tagFilter={tagFilter}
              onJumpToLocation={onJumpToLocation}
              onCopyQuote={(payload) => void handleCopyQuote(payload)}
              onAskAiQuote={onAskAiQuote}
              onSetEditing={setEditing}
              onSaveEdit={handleSaveEdit}
              onDeleteNote={handleDeleteNote}
              onToggleTagFilter={setTagFilter}
            />
          ))}
          {filteredMarks.map((m) => (
            <DianJiNotebookMarkCard
              key={`${m.book}:${m.chapter}:${m.paragraph}`}
              entry={m}
              displayText={displayText}
              onJumpToLocation={onJumpToLocation}
              onCopyQuote={(payload) => void handleCopyQuote(payload)}
              onAskAiQuote={onAskAiQuote}
              onRemoveMark={handleRemoveMark}
            />
          ))}
        </div>
      )}
    </div>
  );
}
