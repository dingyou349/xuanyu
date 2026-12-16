import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Search, Send, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { matchesUserQuery } from "../../locale/scriptMode.js";
import { copyToClipboard } from "../../platform/tauriBridge";
import type { VerifyClaimEntry } from "../../verify/verifyStore";
import { getDianjiAiAnswerText } from "../dianjiCite";
import {
  DIANJI_NOTE_COLOR_LABELS,
  DIANJI_NOTE_COLORS,
  noteTagCounts,
  type DianjiMarkEntry,
  type DianjiNoteColor,
  type DianjiNoteEntry,
} from "../dianjiNotesStore";
import type { DianjiBookDetail } from "../dianjiTypes";
import { DianjiNoteCard } from "./DianjiNoteCard";
import { ClaimList, nextAskNonce, type NoteClaimDraft, type StudyOpenState } from "./DianjiNoteStudy";
import type { NoteStudyController } from "./useNoteStudy";

export const NOTES_MARKS_PAGE = 60;

export function notesExportNaming(
  book: Pick<DianjiBookDetail, "title" | "chapters"> | null | undefined,
  chapterIdx: number,
  loadedTitle: string,
  scope: "chapter" | "book" | "filtered",
): { name: string; title: string } {
  const ch = book && Array.isArray(book.chapters) ? book.chapters[chapterIdx] : null;
  const part = scope === "chapter" ? `${ch?.title || loadedTitle || ""}`.trim() : "";
  const tail = scope === "filtered" ? "（筛出的）" : "";
  const base = `${book?.title || "典籍"}${part ? `-${part}` : ""}`.replace(/[\\/:*?"<>|]/g, "");
  return {
    name: `${base}-笔记${tail}.md`,
    title: `《${book?.title || "典籍"}》${part ? `${part} ` : ""}笔记${tail}`,
  };
}

export interface DianjiNotesPanelProps {
  book: DianjiBookDetail | null;
  chapter: number;
  notes: readonly DianjiNoteEntry[];
  marks: readonly DianjiMarkEntry[];
  claims: readonly VerifyClaimEntry[];
  lostIds: ReadonlySet<string>;
  movedIds: ReadonlySet<string>;
  activeNoteId?: string;
  study: NoteStudyController;
  focusClaimsSeq?: number;
  onClaimsFocused?: () => void;
  paraNoOf: (n: DianjiNoteEntry) => number;
  onOpenNote: (n: DianjiNoteEntry) => void;
  onSaveNote: (n: DianjiNoteEntry, noteText: string, tags: string[]) => boolean;
  onRemoveNote: (n: DianjiNoteEntry) => void;
  onOpenPara: (paraIdx: number) => void;
  onOpenMark: (m: DianjiMarkEntry) => void;
  onDropMark: (m: DianjiMarkEntry) => void;
  onSendToAi: (notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[], scope: "chapter" | "book" | "filtered") => void;
  onExport: (notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[], scope: "chapter" | "book" | "filtered") => void;
  onToast: (msg: string) => void;
}

export function DianjiNotesPanel({
  book, chapter, notes, marks, claims, lostIds, movedIds, activeNoteId = "",
  study, focusClaimsSeq = 0, onClaimsFocused, paraNoOf, onOpenNote, onSaveNote,
  onRemoveNote, onOpenPara, onOpenMark, onDropMark, onSendToAi, onExport, onToast,
}: DianjiNotesPanelProps) {
  const hasInChapter = notes.some((n) => n.chapter === chapter) || marks.some((m) => m.chapter === chapter);
  const [scope, setScope] = useState<"chapter" | "book">(hasInChapter ? "chapter" : "book");
  const [query, setQuery] = useState("");
  const [color, setColor] = useState<"" | DianjiNoteColor>("");
  const [tag, setTag] = useState("");
  const [editId, setEditId] = useState("");
  const [draft, setDraft] = useState({ note: "", tags: "" });
  const [studyOpen, setStudyOpen] = useState<StudyOpenState | null>(null);
  const [aiModalNote, setAiModalNote] = useState<DianjiNoteEntry | null>(null);
  const [allMarks, setAllMarks] = useState(false);
  const claimDraftsRef = useRef<Map<string, NoteClaimDraft>>(new Map());
  const claimsHeadRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (!focusClaimsSeq) return;
    setScope("book");
    setColor("");
    setTag("");
    setQuery("");
    const timer = window.setTimeout(() => claimsHeadRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
    onClaimsFocused?.();
    return () => window.clearTimeout(timer);
  }, [focusClaimsSeq, onClaimsFocused]);

  useEffect(() => {
    const keep = studyOpen && (studyOpen.mode === "claim" || studyOpen.back === "claim") ? studyOpen.id : null;
    for (const id of claimDraftsRef.current.keys()) if (id !== keep) claimDraftsRef.current.delete(id);
  }, [studyOpen]);

  const word = query.trim();
  const hasWord = (parts: Array<string | undefined | null>) =>
    !word || parts.some((p) => {
      const s = `${p || ""}`;
      if (!s) return false;
      try { return matchesUserQuery(s, word, { ci: true, anyScript: true }); }
      catch { return s.toLowerCase().includes(word.toLowerCase()); }
    });

  const scopeNotes = useMemo(() => notes.filter((n) => scope !== "chapter" || n.chapter === chapter), [notes, scope, chapter]);
  const scopeMarks = useMemo(() => marks.filter((m) => scope !== "chapter" || m.chapter === chapter), [marks, scope, chapter]);
  const tags = useMemo(() => noteTagCounts(scopeNotes), [scopeNotes]);
  const colorCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const n of scopeNotes) if (n.color) map[n.color] = (map[n.color] || 0) + 1;
    return map;
  }, [scopeNotes]);

  const activeColor = color && colorCounts[color] ? color : "";
  const activeTagObj = tag ? tags.find((t) => t.tag === tag) : null;
  const activeTag = activeTagObj ? tag : "";
  const tagChips = activeTagObj && !tags.slice(0, 12).includes(activeTagObj) ? [...tags.slice(0, 12), activeTagObj] : tags.slice(0, 12);

  const shownNotes = useMemo(
    () => scopeNotes
      .filter((n) => (!activeColor || n.color === activeColor) && (!activeTag || n.tags.includes(activeTag)) && hasWord([n.anchor?.exact, n.note, n.chapterTitle, n.tags.join(" "), n.ai?.excerpt]))
      .sort((a, b) => a.chapter - b.chapter || (a.anchor?.para ?? 0) - (b.anchor?.para ?? 0) || (a.anchor?.start ?? 0) - (b.anchor?.start ?? 0)),
    [scopeNotes, activeColor, activeTag, word],
  );

  const filtered = Boolean(activeColor || activeTag);
  const narrowed = filtered || Boolean(word);
  const shownMarks = filtered ? [] : scopeMarks.filter((m) => hasWord([m.text, m.chapterTitle]));
  const shownClaims = filtered ? [] : claims.filter((c) => (scope !== "chapter" || c.source?.sourceChapter === chapter) && hasWord([c.quote, c.title, c.source?.sourceChapterTitle]));

  const bookCount = notes.length + marks.length;
  const chapterCount = notes.filter((n) => n.chapter === chapter).length + marks.filter((m) => m.chapter === chapter).length;
  const exportScope: "chapter" | "book" | "filtered" = narrowed ? "filtered" : scope;
  const sendLabel = narrowed ? "把筛出的发给 AI" : scope === "chapter" ? "把本卷笔记发给 AI" : "把本书笔记发给 AI";
  const exportLabel = narrowed ? "导出筛出的 (MD)" : scope === "chapter" ? "导出本卷笔记 (MD)" : "导出本书笔记 (MD)";

  const closeStudy = (id: string, mode: "claim" | "ask", leftPage = false) => {
    if (mode === "ask" && studyOpen?.id === id && studyOpen.back === "claim") { setStudyOpen({ id, mode: "claim" }); return; }
    if (mode === "claim" || leftPage) claimDraftsRef.current.delete(id);
    setStudyOpen(null);
  };
  const openAsk = (id: string, key: string, back?: "claim") =>
    setStudyOpen((cur) => ({ id, mode: "ask", key, ask: nextAskNonce(), back: back ?? (cur?.id === id ? cur.back : undefined) }));
  const consumeAsk = (nonce: number) => setStudyOpen((cur) => (cur && cur.ask === nonce ? { ...cur, ask: 0 } : cur));

  const aiModalText = aiModalNote?.ai?.materialId ? getDianjiAiAnswerText(aiModalNote.ai.materialId) : null;

  return (
    <section className="xy-dj-notes" aria-label="研读笔记" data-testid="dianji-notes-panel">
      {bookCount > 0 && (
        <div className="xy-dj-notes-top">
          <SegmentedControl<"chapter" | "book">
            ariaLabel="笔记范围"
            fullWidth
            value={scope}
            onValueChange={setScope}
            options={[{ value: "chapter", label: `本卷 ${chapterCount}` }, { value: "book", label: `本书 ${bookCount}` }]}
          />
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-xy-text-muted" />
            <Input
              aria-label="在笔记里找（简繁互通）"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="在笔记里找（原句、批注、标签、简繁都认）"
              className="h-7 pl-8 text-xs"
            />
          </div>
        </div>
      )}

      {scopeNotes.length > 0 && (
        <div className="xy-dj-notes-filter" role="group" aria-label="按色标和标签筛选">
          <button type="button" className={`xy-dj-chip${!filtered ? " is-on" : ""}`} aria-pressed={!filtered} onClick={() => { setColor(""); setTag(""); }}>
            全部 {scopeNotes.length}
          </button>
          {DIANJI_NOTE_COLORS.filter((c) => colorCounts[c] > 0).map((c) => (
            <button key={c} type="button" className={`xy-dj-chip${activeColor === c ? " is-on" : ""}`} aria-pressed={activeColor === c} onClick={() => setColor(activeColor === c ? "" : c)}>
              <span className={`xy-dj-dot is-${c}`} aria-hidden="true" />
              {DIANJI_NOTE_COLOR_LABELS[c]} {colorCounts[c]}
            </button>
          ))}
          {tagChips.map((t) => (
            <button key={t.tag} type="button" className={`xy-dj-chip${activeTag === t.tag ? " is-on" : ""}`} aria-pressed={activeTag === t.tag} onClick={() => setTag(activeTag === t.tag ? "" : t.tag)}>
              #{t.tag} {t.count}
            </button>
          ))}
        </div>
      )}

      {scope === "chapter" && chapterCount === 0 && bookCount > 0 && (
        <p className="xy-dj-side-hint">
          这一卷还没有笔记。<button type="button" className="xy-dj-link-btn ml-1" onClick={() => setScope("book")}>查看本书全部 {bookCount} 条</button>
        </p>
      )}
      {word && !shownNotes.length && !shownMarks.length && !shownClaims.length && (
        <p className="xy-dj-side-hint" role="status">{scope === "chapter" ? "本卷" : "本书"}笔记里没有找到「{word}」。</p>
      )}
      {bookCount === 0 && claims.length === 0 && (
        <p className="xy-dj-side-hint">暂无划线与批注。选中正文文字即可划线、写批注、原地问 AI 或发起验证；双击段号可整段收藏。</p>
      )}

      <ul className="xy-dj-notes-list">
        {shownNotes.map((n) => (
          <DianjiNoteCard
            key={n.id}
            note={n}
            bookTitle={book?.title || ""}
            chapter={chapter}
            paraNo={paraNoOf(n)}
            isLost={lostIds.has(n.id)}
            isMoved={movedIds.has(n.id)}
            isActive={n.id === activeNoteId}
            isEditing={editId === n.id}
            editDraft={draft}
            study={study}
            openStudy={studyOpen && studyOpen.id === n.id && !lostIds.has(n.id) ? studyOpen : null}
            claimDraft={claimDraftsRef.current.get(n.id) || null}
            onStartEdit={(item) => { setEditId(item.id); setDraft({ note: item.note, tags: item.tags.join(" ") }); }}
            onChangeEditDraft={setDraft}
            onCommitEdit={(item, txt, ts) => { if (onSaveNote(item, txt, ts)) setEditId(""); }}
            onCancelEdit={() => setEditId("")}
            onRemove={onRemoveNote}
            onOpenNote={onOpenNote}
            onOpenAiModal={setAiModalNote}
            onOpenPara={onOpenPara}
            onSetStudyOpen={setStudyOpen}
            onSaveClaimDraft={(d) => claimDraftsRef.current.set(n.id, d)}
            onCloseStudy={(mode, left) => closeStudy(n.id, mode, left)}
            onOpenAsk={(k, back) => openAsk(n.id, k, back)}
            onConsumeAsk={consumeAsk}
            onToast={onToast}
          />
        ))}
      </ul>

      {shownClaims.length > 0 && (
        <div className="xy-dj-notes-sec">
          <h4 ref={claimsHeadRef} className="xy-dj-notes-sub">
            {scope === "chapter" ? "本卷" : "本书"}起过的断语 ({shownClaims.length})
          </h4>
          <ClaimList claims={shownClaims} onOpen={study.openClaim} showChapter={scope !== "chapter"} label="本书起过的断语" />
        </div>
      )}

      {shownMarks.length > 0 && (
        <div className="xy-dj-notes-sec">
          <h4 className="xy-dj-notes-sub">整段收藏 ({shownMarks.length})</h4>
          <ul className="xy-dj-marks-list">
            {(allMarks ? shownMarks : shownMarks.slice(0, NOTES_MARKS_PAGE)).map((m) => (
              <li key={`${m.book}:${m.chapter}:${m.paragraph}`} className="xy-dj-marks-row">
                <button type="button" className="xy-dj-marks-jump" onClick={() => onOpenMark(m)}>
                  <span className="line-clamp-2 xuanyu-script-keep">{m.text}</span>
                  <span className="xy-dj-marks-ch">{m.chapter === chapter ? "本卷" : m.chapterTitle}</span>
                </button>
                <button type="button" aria-label="移出整段收藏" className="xy-dj-text-act is-danger" onClick={() => onDropMark(m)}>移出</button>
              </li>
            ))}
          </ul>
          {shownMarks.length > NOTES_MARKS_PAGE && (
            <button type="button" className="xy-dj-link-btn mt-1" onClick={() => setAllMarks((v) => !v)}>
              {allMarks ? `只看前 ${NOTES_MARKS_PAGE} 条` : `显示全部 ${shownMarks.length} 条`}
            </button>
          )}
        </div>
      )}

      {bookCount > 0 && (
        <div className="xy-dj-notes-foot">
          <Button size="xs" variant="outline" disabled={!shownNotes.length && !shownMarks.length} onClick={() => onSendToAi(shownNotes, shownMarks, exportScope)}>
            <Send className="size-3" /> {sendLabel}
          </Button>
          <Button size="xs" variant="outline" disabled={!shownNotes.length && !shownMarks.length} onClick={() => onExport(shownNotes, shownMarks, exportScope)}>
            <Download className="size-3" /> {exportLabel}
          </Button>
        </div>
      )}

      <Dialog open={Boolean(aiModalNote)} onOpenChange={(open) => !open && setAiModalNote(null)}>
        <DialogContent showCloseButton={false} className="sm:max-w-lg p-4">
          <div className="flex items-center justify-between gap-2 border-b border-xy-border pb-2">
            <DialogTitle className="font-serif text-base font-semibold">AI 解释 · 全文</DialogTitle>
            <Button size="icon-xs" variant="ghost" aria-label="关闭全文" onClick={() => setAiModalNote(null)}><X className="size-4" /></Button>
          </div>
          {aiModalNote?.ai?.question && <p className="text-xs text-xy-text-muted">问：{aiModalNote.ai.question}</p>}
          {aiModalText ? (
            <div className="max-h-[56vh] overflow-y-auto whitespace-pre-wrap rounded border border-xy-border bg-xy-surface-sunken p-3 text-xs leading-relaxed text-xy-text xuanyu-script-keep">
              {aiModalText}
            </div>
          ) : (
            <p className="xy-dj-warn" role="status">这份 AI 解释的全文已不在本地存储中，卡片上的摘录仍为你保留。</p>
          )}
          <div className="flex justify-end gap-2">
            {aiModalText && (
              <Button size="xs" variant="outline" onClick={() => { void copyToClipboard(aiModalText); onToast("已复制 AI 解释全文"); }}>
                复制全文
              </Button>
            )}
            <Button size="xs" onClick={() => setAiModalNote(null)}>关闭</Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
