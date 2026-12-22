import React from "react";
import {
  Bookmark,
  BookPlus,
  Copy,
  FlaskConical,
  Highlighter,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { blockLabel, pageLabel as formatPageLabel } from "./dianjiBlocks";
import type { DianjiEntityHit } from "./dianjiEntities";
import {
  DIANJI_NOTE_COLOR_LABELS,
  DIANJI_NOTE_COLORS,
  type DianjiNoteColor,
  type DianjiNoteEntry,
  type ResolvedAnchor,
} from "./dianjiState";
import { classifyParagraph } from "./dianjiText";
import type { DianjiBlock } from "./dianjiTypes";
import { DianjiFigure } from "./DianjiFigures";
import { renderDianjiRichText } from "./reader/dianjiInlineRender";

export interface ConvertedParaNoteItem {
  note: DianjiNoteEntry;
  resolved: ResolvedAnchor;
  convertedExact: string;
}

export interface EditingParaDraft {
  para: number;
  quote: string;
  start: number;
  end: number;
  color: DianjiNoteColor;
  note: string;
  tags: string;
  existingId?: string;
}

export interface DianjiParagraphRowProps {
  bookId: string;
  idx: number;
  displayNo?: number;
  convertedText: string;
  convertedBlock?: DianjiBlock;
  pageLabel?: string;
  paraNotes?: readonly ConvertedParaNoteItem[];
  paraEntities?: readonly DianjiEntityHit[];
  combinedHighlights: string[];
  showParaNo: boolean;
  showPages: boolean;
  foldNotes: boolean;
  zhupi: boolean;
  isMarked: boolean;
  isTarget: boolean;
  isFocused: boolean;
  isDeferred: boolean;
  isCompactViewport: boolean;
  openInlineNoteIndex: number | null;
  editingDraft: EditingParaDraft | null;
  hasAskAi: boolean;
  hotMeipiId?: string;
  activeEntityKey?: string;
  citeCount?: number;
  displayText?: (s: string) => string;
  onFocusToggle: (paraIdx: number) => void;
  onToggleInlineNote: (paraIdx: number, segIdx: number | null) => void;
  onOpenNoteInRail: (noteId?: string) => void;
  onOpenEntity?: (key: string) => void;
  onOpenPage?: (pageKey: string) => void;
  onCitePara?: (paraIdx: number) => void;
  onToggleMark: (paraIdx: number) => void;
  onOpenNoteEditor: (paraIdx: number) => void;
  onCopyCitation: (paraIdx: number) => void;
  onAskAi: (paraIdx: number) => void;
  onVerifyQuote: (paraIdx: number) => void;
  onChangeEditingDraft: (next: EditingParaDraft | null) => void;
  onSaveNote: () => void;
}

export const DianjiParagraphRow = React.memo(function DianjiParagraphRow({
  bookId,
  idx,
  displayNo,
  convertedText,
  convertedBlock,
  pageLabel,
  paraNotes,
  paraEntities,
  combinedHighlights,
  showParaNo,
  showPages,
  foldNotes,
  zhupi,
  isMarked,
  isTarget,
  isFocused,
  isDeferred,
  isCompactViewport,
  openInlineNoteIndex,
  editingDraft,
  hasAskAi,
  hotMeipiId = "",
  activeEntityKey = "",
  citeCount = 0,
  displayText,
  onFocusToggle,
  onToggleInlineNote,
  onOpenNoteInRail,
  onOpenEntity,
  onOpenPage,
  onCitePara,
  onToggleMark,
  onOpenNoteEditor,
  onCopyCitation,
  onAskAi,
  onVerifyQuote,
  onChangeEditingDraft,
  onSaveNote,
}: DianjiParagraphRowProps) {
  const showGutter = showParaNo || showPages;
  const resolvedNo = typeof displayNo === "number" ? displayNo : idx + 1;
  const paraTitle = blockLabel(convertedBlock, resolvedNo);
  const leaf = pageLabel ? formatPageLabel(pageLabel) : null;

  const renderRich = (converted: string) =>
    renderDianjiRichText({
      converted,
      paraIdx: idx,
      paraNotes,
      paraEntities,
      combinedHighlights,
      foldNotes,
      openInlineNoteIndex,
      hotMeipiId,
      activeEntityKey,
      view: displayText,
      onToggleInlineNote,
      onOpenNoteInRail,
      onOpenEntity,
    });

  const renderBlockContent = () => {
    if (convertedBlock) {
      if (convertedBlock.k === "h") {
        return <h3 className="xy-dianji-heading-block xuanyu-script-classic">{renderRich(convertedBlock.t || "")}</h3>;
      }
      if (convertedBlock.k === "by") {
        return <p className="xy-dianji-byline-block xuanyu-script-classic">{renderRich(convertedBlock.t || "")}</p>;
      }
      if (convertedBlock.k === "n") {
        return <div className="xy-dianji-note-block xuanyu-script-classic">{renderRich(convertedBlock.t || "")}</div>;
      }
      if (convertedBlock.k === "v") {
        return <div className="xy-dianji-verse-block xuanyu-script-classic">{renderRich((convertedBlock.lines || []).join("\n"))}</div>;
      }
      if (convertedBlock.k === "fig" || convertedBlock.k === "f") {
        return <DianjiFigure key={convertedBlock.img || `f-${idx}`} book={bookId} img={convertedBlock.img} caption={convertedBlock.t ?? ""} />;
      }
      if (convertedBlock.k === "tbl") {
        const text = (convertedBlock.rows || []).map((r) => `| ${r.join(" | ")} |`).join("\n");
        return <pre className="xy-dianji-table-block xuanyu-script-classic">{text}</pre>;
      }
      return <p className="xy-dianji-prose-p xuanyu-script-classic">{renderRich(convertedBlock.t || "")}</p>;
    }
    const cls = classifyParagraph(convertedText);
    if (cls.kind === "heading") return <h3 className="xy-dianji-heading-block xuanyu-script-classic">{renderRich(cls.text)}</h3>;
    if (cls.kind === "figure") return <div className="xy-dianji-fig-block">〔原书插图说明：{cls.text}〕</div>;
    if (cls.kind === "table") return <pre className="xy-dianji-table-block xuanyu-script-classic">{cls.text}</pre>;
    if (cls.kind === "verse") return <div className="xy-dianji-verse-block xuanyu-script-classic">{renderRich(cls.text)}</div>;
    return <p className="xy-dianji-prose-p xuanyu-script-classic">{renderRich(cls.text)}</p>;
  };

  const zhupiNotes = zhupi && paraNotes ? paraNotes.filter((x) => x.note.note.trim()) : null;

  return (
    <div
      id={`xy-dj-p-${idx}`}
      data-dj-para={idx}
      data-dj-no={resolvedNo}
      aria-label={paraTitle}
      onClick={(ev) => {
        if (!isCompactViewport) return;
        const t = ev.target as HTMLElement | null;
        if (t?.closest("button, a, input, textarea")) return;
        onFocusToggle(idx);
      }}
      className={`xy-dianji-para${showGutter ? "" : " no-gutter"}${isTarget ? " is-target" : ""}${isFocused ? " is-focused" : ""}${isDeferred ? " is-deferred" : ""}`}
    >
      {showGutter && (
        <div
          className="xy-dianji-para-gutter"
          title={`${paraTitle} · 双击收藏本段`}
          onDoubleClick={() => onToggleMark(idx)}
        >
          {showParaNo && resolvedNo > 0 && <span>{resolvedNo}</span>}
          {showPages && leaf && leaf.short && (
            onOpenPage ? (
              <button
                type="button"
                className="xy-dj-para-page-btn"
                title={`原书${leaf.long} · 点开对照底本`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPage(pageLabel!);
                }}
              >
                叶{leaf.short}
              </button>
            ) : (
              <span title={`原书${leaf.long}`}>叶{leaf.short}</span>
            )
          )}
        </div>
      )}

      <div className="xy-dianji-para-body">
        {renderBlockContent()}

        {zhupiNotes &&
          zhupiNotes.map((x) => (
            <div key={x.note.id} className="xy-dianji-zhupi">
              <span className="xy-dianji-zhupi-tag">朱批</span>
              <span>{x.note.note}</span>
            </div>
          ))}

        <div className="xy-dianji-para-actions">
          <button
            type="button"
            className={`xy-dianji-para-act${isMarked ? " is-active" : ""}`}
            onClick={() => onToggleMark(idx)}
          >
            <Bookmark className="mr-0.5 inline size-3" />
            {isMarked ? "已收藏" : "收藏"}
          </button>
          <button type="button" className="xy-dianji-para-act" onClick={() => onOpenNoteEditor(idx)}>
            <Highlighter className="mr-0.5 inline size-3" />
            划线批注
          </button>
          {onCitePara && (
            <button
              type="button"
              className={`xy-dianji-para-act${citeCount > 0 ? " is-active" : ""}`}
              onClick={() => onCitePara(idx)}
            >
              <BookPlus className="mr-0.5 inline size-3" />
              {citeCount > 0 ? `被引 ${citeCount}` : "加入参考"}
            </button>
          )}
          <button type="button" className="xy-dianji-para-act" onClick={() => onCopyCitation(idx)}>
            <Copy className="mr-0.5 inline size-3" />
            引用
          </button>
          {hasAskAi && (
            <button
              type="button"
              className="xy-dianji-para-act xy-dianji-para-act--ai"
              onClick={() => onAskAi(idx)}
            >
              <Sparkles className="mr-0.5 inline size-3" />
              白话释读
            </button>
          )}
          <button type="button" className="xy-dianji-para-act" onClick={() => onVerifyQuote(idx)}>
            <FlaskConical className="mr-0.5 inline size-3" />
            验证 ↗
          </button>
        </div>

        {editingDraft && (
          <div className="mt-2.5 rounded-lg border border-xy-border-strong bg-xy-surface-raised p-3 font-sans text-xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-xy-text">
                {editingDraft.existingId ? "编辑划线与批注" : "添加划线与批注"}
              </span>
              <button type="button" aria-label="关闭批注编辑" onClick={() => onChangeEditingDraft(null)}>
                <X className="size-3.5" />
              </button>
            </div>
            <div className="mb-2 rounded border border-xy-border bg-xy-surface-sunken p-2 font-serif text-xy-text-secondary">
              「{editingDraft.quote}」
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xy-text-muted">色标：</span>
              {DIANJI_NOTE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`xy-dianji-color-pill${editingDraft.color === c ? " is-active" : ""}`}
                  onClick={() => onChangeEditingDraft({ ...editingDraft, color: c })}
                >
                  <span className={`xy-dj-hl-${c} px-1`}>{DIANJI_NOTE_COLOR_LABELS[c]}</span>
                </button>
              ))}
            </div>
            <Textarea
              aria-label="批注内容"
              rows={3}
              value={editingDraft.note}
              onChange={(e) => onChangeEditingDraft({ ...editingDraft, note: e.target.value })}
              placeholder="写下你的读后心得、考据或断语备注…"
              className="mb-2 min-h-0 p-2 text-xs"
            />
            <Input
              aria-label="批注标签"
              value={editingDraft.tags}
              onChange={(e) => onChangeEditingDraft({ ...editingDraft, tags: e.target.value })}
              placeholder="标签（空格或逗号分隔，如：格局 羊刃）"
              className="mb-2 h-7 text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button size="xs" variant="ghost" onClick={() => onChangeEditingDraft(null)}>
                取消
              </Button>
              <Button size="xs" onClick={onSaveNote}>
                {editingDraft.existingId ? "保存修改" : "保存批注"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
