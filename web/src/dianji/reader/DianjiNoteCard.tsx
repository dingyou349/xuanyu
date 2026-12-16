import { Pencil, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { leafText } from "../dianjiCite";
import { DIANJI_NOTE_TEXT_MAX, normalizeNoteTags, type DianjiNoteEntry } from "../dianjiNotesStore";
import {
  NoteAskPanel,
  NoteClaimForm,
  NoteStudyBar,
  type NoteClaimDraft,
  type StudyOpenState,
} from "./DianjiNoteStudy";
import type { NoteStudyController } from "./useNoteStudy";

export interface DianjiNoteCardProps {
  note: DianjiNoteEntry;
  bookTitle: string;
  chapter: number;
  paraNo: number;
  isLost: boolean;
  isMoved: boolean;
  isActive: boolean;
  isEditing: boolean;
  editDraft: { note: string; tags: string };
  study: NoteStudyController;
  openStudy: StudyOpenState | null;
  claimDraft: NoteClaimDraft | null;
  onStartEdit: (n: DianjiNoteEntry) => void;
  onChangeEditDraft: (draft: { note: string; tags: string }) => void;
  onCommitEdit: (n: DianjiNoteEntry, noteText: string, tags: string[]) => void;
  onCancelEdit: () => void;
  onRemove: (n: DianjiNoteEntry) => void;
  onOpenNote: (n: DianjiNoteEntry) => void;
  onOpenAiModal: (n: DianjiNoteEntry) => void;
  onOpenPara: (paraIdx: number) => void;
  onSetStudyOpen: (next: StudyOpenState | null) => void;
  onSaveClaimDraft: (draft: NoteClaimDraft) => void;
  onCloseStudy: (mode: "claim" | "ask", leftPage?: boolean) => void;
  onOpenAsk: (key: string, back?: "claim") => void;
  onConsumeAsk: (nonce: number) => void;
  onToast: (msg: string) => void;
}

export function DianjiNoteCard({
  note, bookTitle, chapter, paraNo, isLost, isMoved, isActive, isEditing, editDraft,
  study, openStudy, claimDraft, onStartEdit, onChangeEditDraft, onCommitEdit, onCancelEdit,
  onRemove, onOpenNote, onOpenAiModal, onOpenPara, onSetStudyOpen, onSaveClaimDraft,
  onCloseStudy, onOpenAsk, onConsumeAsk, onToast,
}: DianjiNoteCardProps) {
  const hereCh = note.chapter === chapter;
  const jumpable = hereCh && study.here(note);
  const whereStr = `《${note.title || bookTitle || note.book}》${note.chapterTitle ? ` ${note.chapterTitle}` : ""}${paraNo ? ` · 第 ${paraNo} 段` : ""}`;

  return (
    <li data-note={note.id} className={`xy-dj-notecard${isActive ? " is-active" : ""}`}>
      <button
        type="button"
        className="xy-dj-notecard-quote xuanyu-script-keep"
        disabled={isLost && hereCh}
        onClick={() => onOpenNote(note)}
        title={isLost ? "原处已找不到这段原文" : "跳回原文位置"}
      >
        {note.color && <span className={`xy-dj-dot is-${note.color}`} aria-hidden="true" />}
        <span>
          {note.anchor?.exact
            ? `「${note.anchor.exact.length > 64 ? `${note.anchor.exact.slice(0, 64)}…` : note.anchor.exact}」`
            : "（整段批注）"}
        </span>
      </button>

      {isEditing ? (
        <div className="xy-dj-notecard-edit">
          <Textarea
            aria-label="编辑批注内容"
            rows={3}
            maxLength={DIANJI_NOTE_TEXT_MAX}
            value={editDraft.note}
            onChange={(e) => onChangeEditDraft({ ...editDraft, note: e.target.value })}
            className="xy-dj-textarea min-h-0"
          />
          <Input
            aria-label="编辑标签"
            value={editDraft.tags}
            onChange={(e) => onChangeEditDraft({ ...editDraft, tags: e.target.value })}
            placeholder="标签（空格隔开）"
            className="h-7 text-xs"
          />
          <div className="flex justify-end gap-1.5">
            <Button size="xs" variant="ghost" onClick={onCancelEdit}>取消</Button>
            <Button size="xs" onClick={() => onCommitEdit(note, editDraft.note.trim(), normalizeNoteTags(editDraft.tags))}>
              保存
            </Button>
          </div>
        </div>
      ) : (
        note.note && <p className="xy-dj-notecard-body">{note.note}</p>
      )}

      {note.ai && (
        <div className="xy-dj-notecard-ai">
          <div className="xy-dj-notecard-ai-h">
            <strong>AI 解释</strong>
            {note.ai.question && <span className="truncate">问：{note.ai.question}</span>}
          </div>
          <p>{note.ai.excerpt}{note.ai.excerpt.length >= 300 ? "…" : ""}</p>
          {note.ai.materialId && (
            <button type="button" className="xy-dj-link-btn" onClick={() => onOpenAiModal(note)}>
              看全文
            </button>
          )}
        </div>
      )}

      <div className="xy-dj-notecard-meta">
        <span className="xuanyu-script-keep">
          {hereCh ? "本卷" : note.chapterTitle}
          {note.page ? ` · ${leafText(note.page)}` : ""}
          {paraNo ? ` · 第 ${paraNo} 段` : ""}
        </span>
        {isLost && <span className="xy-dj-warn-badge">原处未找到</span>}
        {hereCh && isMoved && <span className="xy-dj-warn-badge">按原文重定位</span>}
        {note.tags.map((t) => <span key={t} className="xy-dj-tag">#{t}</span>)}
      </div>

      {note.anchor?.exact && !isLost && !isEditing && (
        <NoteStudyBar note={note} study={study} open={openStudy} onOpen={onSetStudyOpen} />
      )}

      {openStudy?.mode === "claim" && (
        <NoteClaimForm
          note={note}
          study={study}
          where={whereStr}
          draft={claimDraft}
          onDraft={onSaveClaimDraft}
          onClose={(left) => onCloseStudy("claim", left)}
          onAskSplit={() => onOpenAsk("claim", "claim")}
        />
      )}

      {openStudy?.mode === "ask" && openStudy.key && (
        <NoteAskPanel
          key={openStudy.key}
          note={note}
          study={study}
          qkey={openStudy.key}
          autoAsk={openStudy.ask || 0}
          onConsumed={onConsumeAsk}
          onClose={() => onCloseStudy("ask")}
          onOpenPara={jumpable ? onOpenPara : null}
          onSwitch={(k) => onOpenAsk(k)}
          onToast={onToast}
        />
      )}

      {!isEditing && (
        <div className="xy-dj-notecard-acts">
          <button type="button" className="xy-dj-text-act" onClick={() => onStartEdit(note)}>
            <Pencil className="size-3" /> {note.note ? "编辑批注" : "写批注"}
          </button>
          <button type="button" className="xy-dj-text-act is-danger" onClick={() => onRemove(note)}>
            <Trash2 className="size-3" /> 删除
          </button>
        </div>
      )}
    </li>
  );
}
