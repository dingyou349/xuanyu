/**
 * Dianji -> AI material citation backlinks & race-safe AI explanation persistence.
 * Pure TypeScript, zero React.
 */
import { createMaterialRecord, loadMaterials, saveMaterials } from "../ai/aiWorkspaceStore";
import {
  DIANJI_NOTE_AI_EXCERPT_MAX,
  listDianjiNotes,
  notesToMarkdown,
  restoreDianjiNoteAi,
  saveDianjiNote,
  type DianjiMarkEntry,
  type DianjiNoteAnchor,
  type DianjiNoteEntry,
} from "./dianjiNotesStore";
import { citeTextDiffers, reanchorRange, type DianjiCiteSource } from "./dianjiCiteFormat";
import type { DianjiNoteAiLink } from "./dianjiTypes";

export * from "./dianjiCiteFormat";

export const DIANJI_CITE_TAG = "典籍引文";
export const DIANJI_AI_NOTE_TAG = "典籍AI解释";
export const DIANJI_CITE_MAX_CHARS = 200_000;
export const DIANJI_CITE_NO_MAX = 999_999;

export const DIANJI_CITE_META_KEY = "xuanyu.dianji.cites.v1";
export const DIANJI_CITE_SEQ_KEY = "xuanyu.dianji.cite_seq.v1";
export const DIANJI_CITE_SEQ_LEGACY_KEY = "horosa.dianji.citeSeq.v1";
export const DIANJI_AI_ANSWERS_KEY = "xuanyu.dianji.ai_answers.v1";
export const DIANJI_CITES_EVENT = "xuanyu:dianji-cites-changed";

export interface DianjiCiteNoteAnchor {
  book: string;
  mine?: boolean;
  chapter: number;
  title?: string;
  chapterTitle?: string;
  page?: string;
  anchor: DianjiNoteAnchor;
  paraNo?: number;
}

export interface DianjiCiteMetaRecord {
  materialId: string;
  citeKey: string;
  citeNo: number;
  name: string;
  extractedText: string;
  noteAnchor?: DianjiCiteNoteAnchor;
  citeSrc?: DianjiCiteSource;
  updatedAt: number;
}

export interface DianjiChapterCiteItem {
  materialId: string;
  name: string;
  citeNo: number;
  active: boolean;
  key: string;
  single: boolean;
  retired: boolean;
}

type SavedAnswerMap = Record<string, { id: string; text: string; name: string; at: number }>;

function readJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined" || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function emitCitesChanged(): void {
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DIANJI_CITES_EVENT));
  } catch { /* non-browser */ }
}

export function subscribeDianjiCites(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e || e.key === DIANJI_CITE_META_KEY || e.key === null) fn();
  };
  window.addEventListener(DIANJI_CITES_EVENT, fn);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(DIANJI_CITES_EVENT, fn);
    window.removeEventListener("storage", onStorage);
  };
}

function listCiteMeta(): DianjiCiteMetaRecord[] {
  const raw = readJson<unknown[]>(DIANJI_CITE_META_KEY, []);
  return Array.isArray(raw)
    ? raw.filter((x): x is DianjiCiteMetaRecord => Boolean(x && typeof x === "object" && typeof (x as DianjiCiteMetaRecord).materialId === "string"))
    : [];
}

function saveCiteMeta(list: DianjiCiteMetaRecord[]): boolean {
  const ok = writeJson(DIANJI_CITE_META_KEY, list);
  if (ok) emitCitesChanged();
  return ok;
}

function readCiteHwm(): number {
  const parse = (v: unknown) => {
    const n = v && typeof v === "object" ? (v as { hwm?: unknown }).hwm : 0;
    return typeof n === "number" && Number.isInteger(n) && n > 0 && n <= DIANJI_CITE_NO_MAX ? n : 0;
  };
  return Math.max(parse(readJson(DIANJI_CITE_SEQ_KEY, null)), parse(readJson(DIANJI_CITE_SEQ_LEGACY_KEY, null)));
}

function nextCiteNo(all: readonly DianjiCiteMetaRecord[]): number {
  const maxExisting = all.reduce((m, x) => Math.max(m, Number.isInteger(x.citeNo) ? x.citeNo : 0), 0);
  const n = Math.max(readCiteHwm(), maxExisting) + 1;
  writeJson(DIANJI_CITE_SEQ_KEY, { hwm: n });
  return n;
}

export function citeKeyOf(input: {
  book: string;
  mine?: boolean;
  chapter?: number;
  from?: number;
  to?: number;
  span?: [number, number] | null;
}): string {
  const range = Number.isInteger(input.from) ? `${input.from}-${Number.isInteger(input.to) ? input.to : input.from}` : "all";
  const at = Array.isArray(input.span) && Number.isInteger(input.span[0]) && Number.isInteger(input.span[1]) ? `@${input.span[0]}-${input.span[1]}` : "";
  return `${input.mine ? "mine" : "dianji"}:${input.book}:${Number.isInteger(input.chapter) ? input.chapter : "all"}:${range}${at}`;
}

export async function citeToAiAnalysis(input: {
  key: string;
  name?: string;
  text: string;
  noteAnchor?: DianjiCiteNoteAnchor;
  citeSrc?: DianjiCiteSource;
}): Promise<{ materialId: string; citeNo: number; created: boolean; live: boolean; total: number }> {
  const body = `${input.text || ""}`.trim();
  if (!input.key || !body) throw new Error("dianji.cite.empty");
  if (body.length > DIANJI_CITE_MAX_CHARS) throw new Error("dianji.cite.too_long");

  const meta = listCiteMeta();
  let hit = meta.find((m) => m.citeKey === input.key) ?? null;

  if (hit && citeTextDiffers(hit.extractedText, body)) {
    hit.citeKey = `${input.key}:r${Number.isInteger(hit.citeNo) ? hit.citeNo : 0}`;
    hit.updatedAt = Date.now();
    hit = null;
  }

  if (!hit) {
    const base = input.key.replace(/(@\d+-\d+)?$/, "");
    const scope = base.slice(0, base.lastIndexOf(":") + 1);
    const back = scope
      ? meta.find((m) => /:r\d+$/.test(m.citeKey) && m.citeKey.startsWith(scope) && !citeTextDiffers(m.extractedText, body))
      : undefined;
    if (back) {
      back.citeKey = input.key;
      back.updatedAt = Date.now();
      hit = back;
    }
  }

  const materials = loadMaterials();
  const created = !hit;
  if (!hit) {
    const citeNo = nextCiteNo(meta);
    const rec = createMaterialRecord({ name: `${input.name || "典籍引文"}`.slice(0, 120), content: body, enabled: true });
    if (!saveMaterials([rec, ...materials])) throw new Error("dianji.cite.write");
    hit = {
      materialId: rec.id,
      citeKey: input.key,
      citeNo,
      name: rec.name,
      extractedText: body,
      ...(input.noteAnchor ? { noteAnchor: input.noteAnchor } : {}),
      ...(input.citeSrc ? { citeSrc: input.citeSrc } : {}),
      updatedAt: Date.now(),
    };
    meta.unshift(hit);
  } else {
    if (input.noteAnchor && !hit.noteAnchor) hit.noteAnchor = input.noteAnchor;
    if (input.citeSrc && !hit.citeSrc) hit.citeSrc = input.citeSrc;
    hit.updatedAt = Date.now();
    const existingMat = materials.find((m) => m.id === hit!.materialId);
    const updatedMats = existingMat
      ? materials.map((m) => (m.id === hit!.materialId ? { ...m, enabled: true, updatedAt: Date.now() } : m))
      : [createMaterialRecord({ name: hit.name, content: hit.extractedText, enabled: true }), ...materials];
    if (!existingMat) hit.materialId = updatedMats[0].id;
    if (!saveMaterials(updatedMats)) throw new Error("dianji.cite.write");
  }

  saveCiteMeta(meta);
  return { materialId: hit.materialId, citeNo: hit.citeNo, created, live: true, total: loadMaterials().filter((m) => m.enabled).length };
}

export async function listActiveCites(): Promise<Record<string, string>> {
  const enabledIds = new Set(loadMaterials().filter((m) => m.enabled).map((m) => m.id));
  const out: Record<string, string> = {};
  for (const m of listCiteMeta()) {
    if (m.citeKey && enabledIds.has(m.materialId)) out[m.citeKey] = m.materialId;
  }
  return out;
}

export async function unciteFromAiAnalysis(key: string): Promise<{ removed: boolean; total: number }> {
  if (!key) return { removed: false, total: 0 };
  const hit = listCiteMeta().find((m) => m.citeKey === key);
  const materials = loadMaterials();
  if (!hit) return { removed: false, total: materials.filter((m) => m.enabled).length };
  let removed = false;
  const next = materials.map((m) => {
    if (m.id === hit.materialId && m.enabled) {
      removed = true;
      return { ...m, enabled: false, updatedAt: Date.now() };
    }
    return m;
  });
  if (removed) {
    saveMaterials(next);
    emitCitesChanged();
  }
  return { removed, total: next.filter((m) => m.enabled).length };
}

export function citeErrorText(err: unknown, what = "这些笔记"): string {
  const code = err instanceof Error ? err.message : `${err ?? ""}`;
  if (code === "dianji.cite.too_long") return `${what}太长（超过 ${DIANJI_CITE_MAX_CHARS / 10000} 万字）：先按书、颜色或标签筛出一部分再发`;
  if (code === "dianji.cite.empty") return `${what}里没有可发的文字`;
  return "没能加入参考：本机存储写不进，请腾出空间后再试";
}

export async function sendNotesToAiAnalysis(
  list: readonly DianjiNoteEntry[],
  options: { title?: string; marks?: readonly DianjiMarkEntry[] } = {},
) {
  const { title = "典籍笔记", marks = [] } = options;
  const ids = (list || [])
    .map((n) => `${n.id}@${n.updatedAt || 0}`)
    .concat((marks || []).map((m) => `${m.mine ? "m" : "b"}${m.book}.${m.chapter}.${m.paragraph}`))
    .sort();
  let h = 2166136261;
  for (const ch of ids.join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const n = (list || []).length + (marks || []).length;
  return citeToAiAnalysis({ key: `notes:${h.toString(36)}:${n}`, name: `${title}（${n} 条）`, text: notesToMarkdown(list, marks, title) });
}

export function getDianjiAiAnswerText(materialId: string): string | null {
  if (!materialId) return null;
  const fromAnswers = readJson<SavedAnswerMap>(DIANJI_AI_ANSWERS_KEY, {})[materialId];
  if (fromAnswers && typeof fromAnswers.text === "string") return fromAnswers.text;
  return loadMaterials().find((m) => m.id === materialId)?.content ?? null;
}

function deleteSavedAnswer(materialId: string): void {
  const map = readJson<SavedAnswerMap>(DIANJI_AI_ANSWERS_KEY, {});
  if (materialId in map) {
    delete map[materialId];
    writeJson(DIANJI_AI_ANSWERS_KEY, map);
  }
}

export async function saveAiAnswerToNote(input: {
  answer: string;
  question?: string;
  cite: { noteAnchor?: DianjiCiteNoteAnchor; name?: string; citeKey?: string };
  noteId?: string;
}): Promise<{ ok: true; note: DianjiNoteEntry; materialId: string; duplicate: boolean; replaced: DianjiNoteAiLink | null }> {
  const body = `${input.answer || ""}`.trim();
  const at = input.cite?.noteAnchor;
  if (!body || !at || !at.book || !at.anchor) throw new Error("dianji.note.no_anchor");
  const q = `${input.question || ""}`.trim();
  const fullText = `${q ? `问：${q}\n\n` : ""}${body}`;

  const findSame = (): DianjiNoteEntry | undefined => {
    const all = listDianjiNotes();
    return (
      (input.noteId ? all.find((n) => n.id === input.noteId) : undefined) ||
      all.find(
        (n) =>
          n.book === at.book &&
          !!n.mine === !!at.mine &&
          n.chapter === at.chapter &&
          n.anchor?.para === at.anchor.para &&
          n.anchor?.start === at.anchor.start &&
          n.anchor?.end === at.anchor.end,
      )
    );
  };

  const same = findSame();
  if (input.noteId && !same) throw new Error("dianji.note.gone");
  if (same?.ai?.materialId && getDianjiAiAnswerText(same.ai.materialId) === fullText) {
    return { ok: true, note: same, materialId: same.ai.materialId, duplicate: true, replaced: null };
  }

  const materialId = `djai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const map = readJson<SavedAnswerMap>(DIANJI_AI_ANSWERS_KEY, {});
  map[materialId] = { id: materialId, name: `AI 解释 · ${input.cite.name || at.title || ""}`.slice(0, 120), text: fullText, at: Date.now() };
  if (!writeJson(DIANJI_AI_ANSWERS_KEY, map)) throw new Error("dianji.note.write");

  const ai: DianjiNoteAiLink = {
    materialId,
    question: q.slice(0, 300),
    excerpt: body.replace(/\s+/g, " ").slice(0, DIANJI_NOTE_AI_EXCERPT_MAX),
    at: Date.now(),
  };

  const latest = findSame();
  if (same && (!latest || latest.id !== same.id)) {
    deleteSavedAnswer(materialId);
    throw new Error("dianji.note.gone");
  }
  const saved = saveDianjiNote(
    latest
      ? { ...latest, ai }
      : { book: at.book, mine: !!at.mine, chapter: at.chapter, title: at.title, chapterTitle: at.chapterTitle, page: at.page, anchor: at.anchor, paraNo: at.paraNo ?? 0, color: null, ai },
  );
  if (!saved.ok || !saved.note) {
    deleteSavedAnswer(materialId);
    throw new Error(saved.full ? "dianji.note.full" : "dianji.note.write");
  }
  return { ok: true, note: saved.note, materialId, duplicate: false, replaced: latest?.ai ?? null };
}

export function restoreAiAnswerLink(
  noteId: string,
  prevAi: DianjiNoteAiLink | null | undefined,
): { ok: boolean; note: DianjiNoteEntry | null } {
  if (!prevAi) return { ok: false, note: null };
  const res = restoreDianjiNoteAi(noteId, prevAi);
  return { ok: res.ok, note: res.note };
}

export async function listChapterCiteRecs(input: {
  book: string;
  mine?: boolean;
  chapter: number;
  texts?: readonly string[];
}): Promise<{ byPara: Record<number, DianjiChapterCiteItem[]>; movedKeys: Record<string, true> }> {
  const enabledIds = new Set(loadMaterials().filter((m) => m.enabled).map((m) => m.id));
  const byPara: Record<number, DianjiChapterCiteItem[]> = {};
  const movedKeys: Record<string, true> = {};
  const re = /^(dianji|mine):([^:]+):(\d+):(\d+)-(\d+)(?:@\d+-\d+)?((?::r\d+)+)?$/;
  for (const m of listCiteMeta()) {
    const key = `${m.citeKey || ""}`;
    const k = re.exec(key);
    if (!k || k[2] !== input.book || (k[1] === "mine") !== !!input.mine || Number(k[3]) !== input.chapter) continue;
    let from = Number(k[4]);
    let to = Number(k[5]);
    if (Array.isArray(input.texts) && input.texts.length) {
      const at = reanchorRange(input.texts, from, to, m.extractedText);
      if (at.status === "lost") continue;
      if (at.from !== from || at.to !== to) {
        movedKeys[key] = true;
        from = at.from;
        to = at.to;
      }
    }
    for (let p = from; p <= to; p += 1) {
      (byPara[p] = byPara[p] || []).push({
        materialId: m.materialId,
        name: m.name || "",
        citeNo: m.citeNo,
        active: enabledIds.has(m.materialId),
        key,
        single: Number(k[4]) === Number(k[5]),
        retired: Boolean(k[6]),
      });
    }
  }
  return { byPara, movedKeys };
}

export async function listChapterCites(args: { book: string; mine?: boolean; chapter: number; texts?: readonly string[] }) {
  return (await listChapterCiteRecs(args)).byPara;
}
