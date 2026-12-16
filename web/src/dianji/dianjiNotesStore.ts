import type { DianjiNoteAiLink } from "./dianjiTypes";

export const DIANJI_MARKS_KEY = "xuanyu.dianji.marks.v1";
export const DIANJI_NOTES_KEY = "xuanyu.dianji.notes.v1";
export const DIANJI_NOTES_EVENT = "xuanyu:dianji-notes-changed";
export const DIANJI_MARKS_MAX = 500;
export const DIANJI_NOTES_MAX = 3000;
export const DIANJI_NOTE_TEXT_MAX = 2000;
export const DIANJI_NOTE_EXACT_MAX = 400;
export const DIANJI_NOTE_CONTEXT = 16;
export const DIANJI_NOTE_TAGS_MAX = 8;
export const DIANJI_NOTE_TAG_MAX = 20;
export const DIANJI_NOTE_AI_EXCERPT_MAX = 300;

export type DianjiNoteColor = "yellow" | "red" | "blue" | "green";
export const DIANJI_NOTE_COLORS: readonly DianjiNoteColor[] = ["yellow", "red", "blue", "green"];
export const DIANJI_NOTE_COLOR_LABELS: Record<DianjiNoteColor, string> = { yellow: "雌黄", red: "朱批", blue: "石青", green: "石绿" };

export interface DianjiMarkEntry { book: string; mine?: boolean; chapter: number; paragraph: number; title: string; chapterTitle: string; text: string; ts: number; }
export interface DianjiNoteAnchor { para: number; start: number; end: number; exact: string; prefix: string; suffix: string; }
export interface DianjiNoteEntry {
  id: string; book: string; mine?: boolean; chapter: number; title: string; chapterTitle: string; page: string;
  anchor: DianjiNoteAnchor | null; color: DianjiNoteColor | null; note: string; tags: string[]; paraNo: number;
  ai?: DianjiNoteAiLink; createdAt: number; updatedAt: number;
}
export interface ResolvedAnchor { para: number; start: number; end: number; status: "exact" | "moved" | "lost"; }

function readStorageJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined" || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}

function writeStorageJson(key: string, value: unknown): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

function emitNotesChanged(): void {
  try { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DIANJI_NOTES_EVENT)); }
  catch { /* non-browser */ }
}

export function subscribeDianjiNotes(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => { if (!e || e.key === DIANJI_NOTES_KEY || e.key === DIANJI_MARKS_KEY || e.key === null) fn(); };
  window.addEventListener(DIANJI_NOTES_EVENT, fn);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(DIANJI_NOTES_EVENT, fn); window.removeEventListener("storage", onStorage); };
}

const sameMark = (
  a: Pick<DianjiMarkEntry, "book" | "mine" | "chapter" | "paragraph">,
  b: Pick<DianjiMarkEntry, "book" | "mine" | "chapter" | "paragraph">,
) => a.book === b.book && !!a.mine === !!b.mine && a.chapter === b.chapter && a.paragraph === b.paragraph;

export function listDianjiMarks(): DianjiMarkEntry[] {
  const raw = readStorageJson<unknown[]>(DIANJI_MARKS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is DianjiMarkEntry => Boolean(x && typeof x === "object" && typeof (x as DianjiMarkEntry).book === "string"))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0))
    .slice(0, DIANJI_MARKS_MAX);
}

export function toggleDianjiMark(entry: Omit<DianjiMarkEntry, "ts">): { ok: boolean; marked: boolean; list: DianjiMarkEntry[]; full: boolean } {
  const list = listDianjiMarks();
  if (list.some((m) => sameMark(m, entry))) {
    const next = list.filter((m) => !sameMark(m, entry));
    const ok = writeStorageJson(DIANJI_MARKS_KEY, next);
    if (ok) emitNotesChanged();
    return { ok, marked: !ok, list: ok ? next : list, full: false };
  }
  if (list.length >= DIANJI_MARKS_MAX) return { ok: false, marked: false, list, full: true };
  const item: DianjiMarkEntry = {
    book: entry.book.slice(0, 120),
    ...(entry.mine ? { mine: true } : {}),
    chapter: Math.max(0, Math.floor(entry.chapter)),
    paragraph: Math.max(0, Math.floor(entry.paragraph)),
    title: `${entry.title || ""}`.slice(0, 80),
    chapterTitle: `${entry.chapterTitle || ""}`.slice(0, 80),
    text: `${entry.text || ""}`.slice(0, 240),
    ts: Date.now(),
  };
  const next = [item, ...list];
  const ok = writeStorageJson(DIANJI_MARKS_KEY, next);
  if (ok) emitNotesChanged();
  return { ok, marked: ok, list: ok ? next : list, full: false };
}

export function normalizeNoteTags(tags: string[] | string | undefined): string[] {
  const out: string[] = [];
  for (const t of Array.isArray(tags) ? tags : `${tags || ""}`.split(/[\s,，、;；#]+/)) {
    const clean = `${t || ""}`.replace(/^#+/, "").trim().slice(0, DIANJI_NOTE_TAG_MAX);
    if (clean && !out.includes(clean) && out.length < DIANJI_NOTE_TAGS_MAX) out.push(clean);
  }
  return out;
}

export function normalizeNoteAiLink(raw: unknown): DianjiNoteAiLink | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const materialId = typeof r.materialId === "string" ? r.materialId.trim().slice(0, 80) : "";
  if (!materialId) return undefined;
  return {
    materialId,
    question: `${r.question ?? ""}`.slice(0, 300),
    excerpt: `${r.excerpt ?? ""}`.slice(0, DIANJI_NOTE_AI_EXCERPT_MAX),
    at: Number.isFinite(Number(r.at)) ? Number(r.at) : 0,
  };
}

export function makeAnchor(text: string, para: number, start: number, end: number): DianjiNoteAnchor {
  const s = `${text || ""}`;
  const a = Math.max(0, Math.min(s.length, start));
  const b = Math.max(a, Math.min(s.length, end, a + DIANJI_NOTE_EXACT_MAX));
  return { para, start: a, end: b, exact: s.slice(a, b), prefix: s.slice(Math.max(0, a - DIANJI_NOTE_CONTEXT), a), suffix: s.slice(b, b + DIANJI_NOTE_CONTEXT) };
}

function ctxScore(text: string, at: number, len: number, prefix: string, suffix: string): number {
  let score = 0;
  for (let k = 1; k <= prefix.length && at - k >= 0 && text[at - k] === prefix[prefix.length - k]; k += 1) score += 1;
  for (let k = 0; k < suffix.length && at + len + k < text.length && text[at + len + k] === suffix[k]; k += 1) score += 1;
  return score;
}

export function resolveAnchor(anchor: DianjiNoteAnchor | null | undefined, texts: readonly string[]): ResolvedAnchor {
  if (!anchor || (!anchor.exact && anchor.end === anchor.start)) return { para: 0, start: 0, end: 0, status: "lost" };
  const t0 = texts[anchor.para];
  if (typeof t0 === "string" && t0.slice(anchor.start, anchor.end) === anchor.exact) {
    return { para: anchor.para, start: anchor.start, end: anchor.end, status: "exact" };
  }
  if (!anchor.exact) return { para: anchor.para, start: anchor.start, end: anchor.end, status: "lost" };
  const order: number[] = [anchor.para];
  for (let d = 1; d < texts.length; d += 1) {
    if (anchor.para - d >= 0) order.push(anchor.para - d);
    if (anchor.para + d < texts.length) order.push(anchor.para + d);
  }
  let best: { para: number; start: number; end: number; sc: number; ctx: number } | null = null;
  for (const p of order) {
    const t = texts[p];
    if (typeof t !== "string") continue;
    let at = t.indexOf(anchor.exact);
    while (at >= 0) {
      const ctx = ctxScore(t, at, anchor.exact.length, anchor.prefix, anchor.suffix);
      const sc = ctx * 100 - Math.abs(p - anchor.para) - (p === anchor.para ? Math.abs(at - anchor.start) / 1000 : 0);
      if (!best || sc > best.sc) best = { para: p, start: at, end: at + anchor.exact.length, sc, ctx };
      at = t.indexOf(anchor.exact, at + 1);
    }
    if (best && best.sc >= (anchor.prefix.length + anchor.suffix.length) * 100 - Math.abs(best.para - anchor.para)) break;
  }
  const len = Array.from(anchor.exact).length;
  const ctxAll = anchor.prefix.length + anchor.suffix.length;
  let sure = false;
  if (best && best.para === anchor.para) sure = len >= 4 || best.ctx >= Math.ceil(ctxAll / 2);
  else if (best) {
    const need = ctxAll ? Math.min(ctxAll, Math.max(4, Math.ceil(ctxAll / 4))) : 0;
    sure = len >= 16 || (need > 0 ? best.ctx >= need : len >= 8);
  }
  return sure && best ? { para: best.para, start: best.start, end: best.end, status: "moved" } : { para: anchor.para, start: anchor.start, end: anchor.end, status: "lost" };
}

export function listDianjiNotes(): DianjiNoteEntry[] {
  const raw = readStorageJson<unknown[]>(DIANJI_NOTES_KEY, []);
  if (!Array.isArray(raw)) return [];
  const out: DianjiNoteEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const x = item as Record<string, unknown>;
    if (typeof x.id !== "string" || !x.id || typeof x.book !== "string" || !x.book) continue;
    const ai = normalizeNoteAiLink(x.ai);
    out.push({
      id: x.id.slice(0, 64),
      book: x.book.slice(0, 120),
      ...(x.mine === true ? { mine: true } : {}),
      chapter: Number.isInteger(x.chapter) && (x.chapter as number) >= 0 ? (x.chapter as number) : 0,
      title: `${x.title ?? ""}`.slice(0, 120),
      chapterTitle: `${x.chapterTitle ?? ""}`.slice(0, 80),
      page: `${x.page ?? ""}`.slice(0, 24),
      anchor: x.anchor && typeof x.anchor === "object" ? (x.anchor as DianjiNoteAnchor) : null,
      color: typeof x.color === "string" && DIANJI_NOTE_COLORS.includes(x.color as DianjiNoteColor) ? (x.color as DianjiNoteColor) : null,
      note: `${x.note ?? ""}`.slice(0, DIANJI_NOTE_TEXT_MAX),
      tags: normalizeNoteTags(x.tags as string[] | string | undefined),
      paraNo: Number.isInteger(x.paraNo) && (x.paraNo as number) >= 0 ? (x.paraNo as number) : 0,
      ...(ai ? { ai } : {}),
      createdAt: Number.isFinite(Number(x.createdAt)) ? Number(x.createdAt) : 0,
      updatedAt: Number.isFinite(Number(x.updatedAt)) ? Number(x.updatedAt) : 0,
    });
  }
  return out.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, DIANJI_NOTES_MAX);
}

export function notesOf(list: readonly DianjiNoteEntry[], scope: { book?: string; mine?: boolean; chapter?: number | null } = {}): DianjiNoteEntry[] {
  return (list || []).filter((n) => n.book === scope.book && !!n.mine === !!scope.mine && (scope.chapter === undefined || scope.chapter === null || n.chapter === scope.chapter));
}

export function saveDianjiNote(entry: Partial<DianjiNoteEntry> & { book: string; chapter: number }): { ok: boolean; note: DianjiNoteEntry | null; list: DianjiNoteEntry[]; full: boolean } {
  const list = listDianjiNotes();
  const prev = entry.id ? list.find((n) => n.id === entry.id) : undefined;
  if (!prev && list.length >= DIANJI_NOTES_MAX) return { ok: false, note: null, list, full: true };
  const now = Date.now();
  const id = prev?.id || entry.id || `n${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const color = entry.color !== undefined ? entry.color : prev?.color ?? null;
  const ai = Object.prototype.hasOwnProperty.call(entry, "ai") ? normalizeNoteAiLink(entry.ai) : prev?.ai;
  const mine = entry.mine !== undefined ? entry.mine === true : prev?.mine === true;
  const note: DianjiNoteEntry = {
    id: id.slice(0, 64),
    book: entry.book.slice(0, 120),
    ...(mine ? { mine: true } : {}),
    chapter: Math.max(0, Math.floor(entry.chapter)),
    title: `${entry.title ?? prev?.title ?? ""}`.slice(0, 120),
    chapterTitle: `${entry.chapterTitle ?? prev?.chapterTitle ?? ""}`.slice(0, 80),
    page: `${entry.page ?? prev?.page ?? ""}`.slice(0, 24),
    anchor: entry.anchor !== undefined ? entry.anchor : prev?.anchor ?? null,
    color: color && DIANJI_NOTE_COLORS.includes(color) ? color : null,
    note: `${entry.note ?? prev?.note ?? ""}`.slice(0, DIANJI_NOTE_TEXT_MAX),
    tags: normalizeNoteTags(entry.tags ?? prev?.tags),
    paraNo: Number.isInteger(entry.paraNo) ? (entry.paraNo as number) : prev?.paraNo ?? 0,
    ...(ai ? { ai } : {}),
    createdAt: prev?.createdAt ?? entry.createdAt ?? now,
    updatedAt: now,
  };
  const next = [note, ...list.filter((x) => x.id !== note.id)];
  const ok = writeStorageJson(DIANJI_NOTES_KEY, next);
  if (ok) emitNotesChanged();
  return { ok, note: ok ? note : null, list: ok ? next : list, full: false };
}

export function updateDianjiNoteById(id: string, patch: Partial<Omit<DianjiNoteEntry, "id">>): { ok: boolean; note: DianjiNoteEntry | null; prev: DianjiNoteEntry | null; list: DianjiNoteEntry[]; missing: boolean } {
  const list = listDianjiNotes();
  const prev = list.find((n) => n.id === id) ?? null;
  if (!prev) return { ok: false, note: null, prev: null, list, missing: true };
  const saved = saveDianjiNote({ ...prev, ...patch, id: prev.id, book: patch.book ?? prev.book, chapter: patch.chapter ?? prev.chapter });
  return { ok: saved.ok, note: saved.note, prev, list: saved.list, missing: false };
}

export function restoreDianjiNoteAi(id: string, prevAi: DianjiNoteAiLink | null | undefined): { ok: boolean; note: DianjiNoteEntry | null; list: DianjiNoteEntry[]; missing: boolean } {
  const res = updateDianjiNoteById(id, { ai: prevAi ?? undefined });
  return { ok: res.ok, note: res.note, list: res.list, missing: res.missing };
}

export function removeDianjiNote(id: string): { ok: boolean; list: DianjiNoteEntry[]; removed: DianjiNoteEntry | null } {
  const list = listDianjiNotes();
  const removed = list.find((x) => x.id === id) ?? null;
  if (!removed) return { ok: true, list, removed: null };
  const next = list.filter((x) => x.id !== id);
  const ok = writeStorageJson(DIANJI_NOTES_KEY, next);
  if (ok) emitNotesChanged();
  return { ok, list: ok ? next : list, removed };
}

export function notesCountParts(notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[] = []) {
  const list = Array.isArray(notes) ? notes : [];
  const withText = list.filter((n) => Boolean(n.note?.trim()) || Boolean(n.ai)).length;
  const markCount = Array.isArray(marks) ? marks.length : 0;
  return { highlights: list.length - withText, annotated: withText, marks: markCount, total: list.length + markCount };
}

export function noteTagCounts(list: readonly DianjiNoteEntry[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const n of list || []) for (const tag of n.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([tag, count]) => ({ tag, count }));
}

export function notesToMarkdown(notes: readonly DianjiNoteEntry[], marks: readonly DianjiMarkEntry[] = [], title = "玄语典籍笔记"): string {
  const lines: string[] = [`# ${title}`, ""];
  const groups = new Map<string, { head: string; notes: DianjiNoteEntry[]; marks: DianjiMarkEntry[] }>();
  const ensure = (book: string, mine: boolean | undefined, bookTitle: string, chapter: number, chapterTitle: string) => {
    const key = `${mine ? "m" : "b"}:${book}:${chapter}`;
    let g = groups.get(key);
    if (!g) { g = { head: `《${bookTitle || book}》 ${chapterTitle || ""}`.trim(), notes: [], marks: [] }; groups.set(key, g); }
    return g;
  };
  for (const n of notes) ensure(n.book, n.mine, n.title, n.chapter, n.chapterTitle).notes.push(n);
  for (const m of marks) ensure(m.book, m.mine, m.title, m.chapter, m.chapterTitle).marks.push(m);
  for (const g of groups.values()) {
    lines.push(`## ${g.head}`, "");
    for (const n of g.notes.toSorted((a, b) => (a.anchor?.para ?? 0) - (b.anchor?.para ?? 0))) {
      if (n.anchor?.exact) lines.push(`> ${n.anchor.exact.replace(/\n/g, " ")}`);
      if (n.note.trim()) lines.push("", n.note.trim());
      if (n.ai?.excerpt) lines.push("", `AI 解释${n.ai.question ? `（问：${n.ai.question}）` : ""}：${n.ai.excerpt}${n.ai.excerpt.length >= DIANJI_NOTE_AI_EXCERPT_MAX ? "…" : ""}`);
      const meta = [n.color ? `色标：${DIANJI_NOTE_COLOR_LABELS[n.color]}` : "", n.tags.length ? n.tags.map((t) => `#${t}`).join(" ") : "", n.page ? `叶${n.page.replace(/^\d+-/, "")}` : "", n.paraNo ? `第 ${n.paraNo} 段` : ""].filter(Boolean).join(" · ");
      if (meta) lines.push("", `<sub>${meta}</sub>`);
      lines.push("");
    }
    for (const m of g.marks) lines.push(`> ${m.text.replace(/\n/g, " ")}`, "", `<sub>整段收藏 · 第 ${m.paragraph + 1} 段</sub>`, "");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}
