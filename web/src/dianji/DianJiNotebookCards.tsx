import React from "react";
import { BookOpen, Copy, Pencil, Sparkles, Trash2, X } from "lucide-react";
import { IosSwipeActionRow } from "../components/motion/IosSwipeActionRow";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import {
  DIANJI_NOTE_COLOR_LABELS,
  DIANJI_NOTE_COLORS,
  type DianjiMarkEntry,
  type DianjiNoteColor,
  type DianjiNoteEntry,
} from "./dianjiState";
import type { DianjiAskAiPayload } from "./DianJiWorkspace";

export interface InlineEditDraft {
  id: string;
  color: DianjiNoteColor;
  note: string;
  tags: string;
}

export interface QuoteCopyPayload {
  title: string;
  chapterTitle?: string;
  paragraph?: number;
  page?: string;
  quote: string;
}

const identityText = (s: string) => s;

export function DianJiNotebookNoteCard({
  entry: n,
  compactBook = false,
  displayText = identityText,
  editing,
  tagFilter,
  onJumpToLocation,
  onCopyQuote,
  onAskAiQuote,
  onSetEditing,
  onSaveEdit,
  onDeleteNote,
  onToggleTagFilter,
}: {
  entry: DianjiNoteEntry;
  compactBook?: boolean;
  displayText?: (s: string) => string;
  editing: InlineEditDraft | null;
  tagFilter: string;
  onJumpToLocation: (bookId: string, chapter: number, paragraph: number) => void;
  onCopyQuote: (payload: QuoteCopyPayload) => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
  onSetEditing: (draft: InlineEditDraft | null) => void;
  onSaveEdit: (orig: DianjiNoteEntry) => void;
  onDeleteNote: (id: string) => void;
  onToggleTagFilter: (tag: string) => void;
}) {
  const isEditing = editing?.id === n.id;
  const paraIdx = n.anchor?.para ?? Math.max(0, n.paraNo - 1);
  const quoteText = n.anchor?.exact || "";

  return (
    <IosSwipeActionRow
      disabled={isEditing}
      actions={[
        {
          id: "delete",
          label: "删除",
          icon: <Trash2 className="size-3.5" aria-hidden="true" />,
          tone: "danger",
          onAction: () => onDeleteNote(n.id),
        },
      ]}
    >
      <article className="xy-dianji-note-card">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 font-serif text-sm font-semibold text-xy-text hover:text-xy-accent xuanyu-script-keep"
            onClick={() => onJumpToLocation(n.book, n.chapter, paraIdx)}
          >
            <BookOpen className="size-3.5 text-xy-accent" />
            {compactBook
              ? displayText(n.chapterTitle || `第 ${n.chapter + 1} 卷`)
              : `《${displayText(n.title || n.book)}》 ${displayText(n.chapterTitle)}`}
          </button>
          {n.color && (
            <span className={`xy-dj-hl-${n.color} rounded px-1.5 py-0.5 text-[11px]`}>
              {DIANJI_NOTE_COLOR_LABELS[n.color]}
            </span>
          )}
          {n.paraNo > 0 && <span className="xy-telemetry-num text-xy-text-muted">第 {n.paraNo} 段</span>}
          {n.page && <span className="xy-telemetry-num text-xy-text-muted">叶{n.page.replace(/^\d+-/, "")}</span>}
        </div>

        <div className="flex items-center gap-1">
          {quoteText && (
            <Button
              variant="ghost"
              size="xs"
              aria-label="复制引文"
              onClick={() =>
                onCopyQuote({
                  title: n.title || n.book,
                  chapterTitle: n.chapterTitle,
                  paragraph: paraIdx,
                  page: n.page,
                  quote: quoteText,
                })
              }
            >
              <Copy className="size-3" /> 引用
            </Button>
          )}
          {onAskAiQuote && quoteText && (
            <Button
              variant="ghost"
              size="xs"
              className="text-xy-accent"
              aria-label="问灵枢释读此句"
              onClick={() =>
                onAskAiQuote({
                  bookTitle: n.title || n.book,
                  chapterTitle: n.chapterTitle,
                  quote: quoteText,
                  paraNo: n.paraNo || paraIdx + 1,
                })
              }
            >
              <Sparkles className="size-3" /> 问灵枢
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="编辑笔记"
            title="编辑批注与标签"
            onClick={() =>
              onSetEditing(
                isEditing
                  ? null
                  : {
                      id: n.id,
                      color: n.color || "yellow",
                      note: n.note || "",
                      tags: n.tags.join(" "),
                    },
              )
            }
          >
            {isEditing ? <X className="size-3.5" /> : <Pencil className="size-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="删除笔记"
            onClick={() => onDeleteNote(n.id)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      {quoteText && <blockquote className="xy-dianji-quote-box m-0 xuanyu-script-keep">{displayText(quoteText)}</blockquote>}

      {isEditing && editing ? (
        <div className="mt-1 flex flex-col gap-2 rounded-md border border-xy-border-strong bg-xy-surface-raised p-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xy-text-muted">色标：</span>
            {DIANJI_NOTE_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`xy-dianji-color-pill${editing.color === c ? " is-active" : ""}`}
                onClick={() => onSetEditing({ ...editing, color: c })}
              >
                <span className={`xy-dj-hl-${c} px-1`}>{DIANJI_NOTE_COLOR_LABELS[c]}</span>
              </button>
            ))}
          </div>
          <Textarea
            aria-label="编辑批注内容"
            rows={3}
            value={editing.note}
            onChange={(e) => onSetEditing({ ...editing, note: e.target.value })}
            placeholder="补充你的读后心得、考据或断语备注…"
            className="min-h-0 p-2 text-xs"
          />
          <Input
            aria-label="编辑批注标签"
            value={editing.tags}
            onChange={(e) => onSetEditing({ ...editing, tags: e.target.value })}
            placeholder="标签（空格或逗号分隔）"
            className="h-7 text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button size="xs" variant="ghost" onClick={() => onSetEditing(null)}>取消</Button>
            <Button size="xs" onClick={() => onSaveEdit(n)}>保存修改</Button>
          </div>
        </div>
      ) : (
        <>
          {n.note.trim() && <p className="m-0 text-sm leading-relaxed text-xy-text-secondary">{n.note}</p>}
          {n.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {n.tags.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="xy-dianji-nb-tag"
                  onClick={() => onToggleTagFilter(tagFilter === t ? "" : t)}
                >
                  #{t}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      </article>
    </IosSwipeActionRow>
  );
}

export function DianJiNotebookMarkCard({
  entry: m,
  compactBook = false,
  displayText = identityText,
  onJumpToLocation,
  onCopyQuote,
  onAskAiQuote,
  onRemoveMark,
}: {
  entry: DianjiMarkEntry;
  compactBook?: boolean;
  displayText?: (s: string) => string;
  onJumpToLocation: (bookId: string, chapter: number, paragraph: number) => void;
  onCopyQuote: (payload: QuoteCopyPayload) => void;
  onAskAiQuote?: (payload: DianjiAskAiPayload) => void;
  onRemoveMark: (mark: DianjiMarkEntry) => void;
}) {
  return (
    <IosSwipeActionRow
      actions={[
        {
          id: "remove",
          label: "移出",
          icon: <Trash2 className="size-3.5" aria-hidden="true" />,
          tone: "danger",
          onAction: () => onRemoveMark(m),
        },
      ]}
    >
      <article className="xy-dianji-note-card">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 font-serif text-sm font-semibold text-xy-text hover:text-xy-accent xuanyu-script-keep"
            onClick={() => onJumpToLocation(m.book, m.chapter, m.paragraph)}
          >
            <BookOpen className="size-3.5 text-xy-gold" />
            {compactBook
              ? displayText(m.chapterTitle || `第 ${m.chapter + 1} 卷`)
              : `《${displayText(m.title)}》 ${displayText(m.chapterTitle)}`}
          </button>
          <span className="xy-telemetry-num text-xy-text-muted">第 {m.paragraph + 1} 段</span>
          <Badge variant="secondary" className="text-[10.5px]">整段收藏</Badge>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            onClick={() =>
              onCopyQuote({
                title: m.title,
                chapterTitle: m.chapterTitle,
                paragraph: m.paragraph,
                quote: m.text,
              })
            }
          >
            <Copy className="size-3" /> 引用
          </Button>
          {onAskAiQuote && (
            <Button
              variant="ghost"
              size="xs"
              className="text-xy-accent"
              onClick={() =>
                onAskAiQuote({
                  bookTitle: m.title,
                  chapterTitle: m.chapterTitle,
                  quote: m.text.slice(0, 320),
                  paraNo: m.paragraph + 1,
                })
              }
            >
              <Sparkles className="size-3" /> 问灵枢
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="移出整段收藏"
            onClick={() => onRemoveMark(m)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
      <blockquote className="xy-dianji-quote-box m-0 xuanyu-script-keep">{displayText(m.text)}</blockquote>
      </article>
    </IosSwipeActionRow>
  );
}
