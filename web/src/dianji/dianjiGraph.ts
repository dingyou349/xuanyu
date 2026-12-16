/**
 * Dianji search co-occurrence graph builder & collision-avoiding radial layout.
 * Pure TypeScript, zero React.
 */
import { matchesUserQuery, scriptTextEquals } from "../locale/scriptMode.js";
import { findEntities, type DianjiEntityInfo, type DianjiEntityKind, type DianjiEntityMatcher, type DianjiEntitySourceBook } from "./dianjiEntities";
import type { DianjiParaText } from "./dianjiTypes";

export const GRAPH_ENTITY_MAX = 10;
export const GRAPH_SOURCE_MAX = 4;
export const GRAPH_CLAUSE_MAX = 10;
export const LABEL_TS: readonly number[] = [0.5, 0.44, 0.56, 0.38, 0.62, 0.32, 0.68];
export const NODE_WORD_MAX = 5;
export const SOURCE_WORD_MAX = 6;
export const CENTER_WORD_MAX = 4;

const CLAUSE_SPLIT = /[，。；：！？、,.;:!?\n「」『』“”‘’（）()【】〔〕\s\u3000⦅⦆]+/;
const arr = (s: unknown): string[] => Array.from(`${s || ""}`);

function containsNeutral(hay: string, query: string): boolean {
  if (!query) return true;
  try { return matchesUserQuery(hay, query, { ci: true, anyScript: true }); }
  catch { return hay.toLowerCase().includes(query.toLowerCase()); }
}

function equalsNeutral(a: string, b: string): boolean {
  try { return scriptTextEquals(a, b, { ci: false, anyScript: true }); }
  catch { return a === b; }
}

export interface DianjiGraphLocation { bookId: string; chapter: number; chapterTitle: string; paragraph: number; no: number | null; kind: string; head: string; }
export interface DianjiGraphEntityNode { id: string; ent: DianjiEntityInfo; kind: DianjiEntityKind; word: string; paras: number; bookCount: number; at: DianjiGraphLocation | null; clause: string; clauseAt: DianjiGraphLocation | null; }
export interface DianjiGraphSourceNode { id: string; kind: "source"; bookId: string; word: string; paras: number; clause?: string; }
export interface DianjiGraphBox { x: number; y: number; w: number; h: number; of?: string; }
export interface DianjiGraphLayoutNode {
  id: string; kind: DianjiEntityKind | "source"; word: string; paras: number; x: number; y: number; r: number;
  label: string; lx: number; ly: number; lsy: number; anchor: "middle" | "start" | "end"; lbox: DianjiGraphBox;
  bookId?: string; bookCount?: number; ent?: DianjiEntityInfo; at?: DianjiGraphLocation | null; clause?: string; clauseAt?: DianjiGraphLocation | null;
}
export interface DianjiGraphEdge { id: string; x1: number; y1: number; x2: number; y2: number; width: number; label: string; lx: number; ly: number; lw: number; }
export interface DianjiGraphLayout { center: { x: number; y: number; r: number; text: string; fs: number }; nodes: DianjiGraphLayoutNode[]; edges: DianjiGraphEdge[]; w: number; h: number; }

export function sameAsQuery(word: string, queries?: readonly string[] | null): boolean {
  const w = `${word || ""}`;
  return Boolean(w) && (queries || []).some((x) => Boolean(x) && (equalsNeutral(w, x) || containsNeutral(w, x) || containsNeutral(x, w)));
}

export function sharedClause(text: string, queries: readonly string[] | null | undefined, b: string, max = GRAPH_CLAUSE_MAX): string {
  let best = "";
  for (const c of `${text || ""}`.split(CLAUSE_SPLIT)) {
    if (!c || !c.includes(b) || !(queries || []).some((x) => Boolean(x) && containsNeutral(c, x))) continue;
    if (arr(c).length <= max && (!best || arr(c).length < arr(best).length)) best = c;
  }
  return best;
}

export function cooccurringEntities(
  paraTexts: readonly DianjiParaText[] | null | undefined,
  options: { matcher?: DianjiEntityMatcher | null; books?: readonly DianjiEntitySourceBook[] | null; queries?: readonly string[]; clauseQueries?: readonly string[]; max?: number } = {},
): DianjiGraphEntityNode[] {
  const { matcher, books, queries, clauseQueries, max = GRAPH_ENTITY_MAX } = options;
  const centerWords = clauseQueries || queries;
  const by = new Map<string, { id: string; ent: DianjiEntityInfo; kind: DianjiEntityKind; words: Map<string, number>; paras: number; books: Set<string>; at: DianjiGraphLocation | null; clause: string; clauseAt: DianjiGraphLocation | null }>();

  for (const p of paraTexts || []) {
    const text = `${p?.text || ""}`;
    if (!text) continue;
    const seen = new Set<string>();
    for (const { ent } of findEntities(text, matcher, books)) {
      const word = ent.surface || ent.label;
      if (!word || seen.has(ent.id) || sameAsQuery(word, queries) || sameAsQuery(ent.label, queries)) continue;
      seen.add(ent.id);
      let n = by.get(ent.id);
      if (!n) {
        n = { id: ent.id, ent, kind: ent.kind, words: new Map(), paras: 0, books: new Set(), at: null, clause: "", clauseAt: null };
        by.set(ent.id, n);
      }
      n.paras += 1;
      n.books.add(p.bookId);
      n.words.set(word, (n.words.get(word) || 0) + 1);
      const at: DianjiGraphLocation = { bookId: p.bookId, chapter: p.chapter, chapterTitle: p.chapterTitle || "", paragraph: p.paragraph, no: Number.isInteger(p.no) ? p.no : null, kind: p.kind || "", head: p.head || "" };
      if (!n.at) n.at = at;
      const c = sharedClause(text, centerWords, word);
      if (c && (!n.clause || arr(c).length < arr(n.clause).length)) { n.clause = c; n.clauseAt = at; }
    }
  }

  const all: DianjiGraphEntityNode[] = Array.from(by.values())
    .map((n) => {
      const word = Array.from(n.words.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hans-CN"))[0][0];
      return { id: n.id, ent: { ...n.ent, surface: word }, kind: n.kind, word, paras: n.paras, bookCount: n.books.size, at: n.at, clause: n.clause, clauseAt: n.clauseAt };
    })
    .sort((a, b) => b.paras - a.paras || b.bookCount - a.bookCount || a.word.localeCompare(b.word, "zh-Hans-CN"));

  const solid = all.filter((n) => n.paras >= 2);
  return (solid.length >= 4 ? solid : all).slice(0, max);
}

export function sourceBooks(bookFacet: ReadonlyArray<{ id: string; title: string; count: number }> | null | undefined, max = GRAPH_SOURCE_MAX): DianjiGraphSourceNode[] {
  return (bookFacet || []).slice(0, max).map((b) => ({ id: `src:${b.id}`, kind: "source", bookId: b.id, word: b.title, paras: b.count }));
}

const overlap = (a: DianjiGraphBox, b: DianjiGraphBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inCanvas = (b: DianjiGraphBox, w: number, h: number) => b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h;

export const labelWidth = (s: string, fs: number): number => arr(s).reduce((w, c) => w + (c.charCodeAt(0) < 256 ? fs * 0.6 : fs), 0) + 8;

export function shortWord(word: string, max: number, options: { dropNote?: boolean } = {}): string {
  let t = `${word || ""}`.trim();
  if (options.dropNote) {
    const cut = t.replace(/\s*[（(][^（）()]*[）)]\s*$/, "");
    if (cut) t = cut;
  }
  const chars = arr(t);
  return chars.length > max ? `${chars.slice(0, Math.max(1, max - 1)).join("")}…` : t;
}

type LabelPos = "below" | "above" | "right" | "left" | "below2";

function labelAt(n: { x: number; y: number; r: number; paras: number }, pos: LabelPos, label: string, fs: number) {
  const nameFs = fs + 1;
  const subFs = fs - 1;
  const lw = Math.max(labelWidth(label, nameFs), labelWidth(`${n.paras} 段`, subFs));
  const lh = nameFs + subFs + 6;
  let x = n.x - lw / 2;
  let y = n.y + n.r + 2;
  let anchor: "middle" | "start" | "end" = "middle";
  if (pos === "above") y = n.y - n.r - 2 - lh;
  else if (pos === "below2") y = n.y + n.r + 4 + lh;
  else if (pos === "right") { x = n.x + n.r + 3; y = n.y - lh / 2; anchor = "start"; }
  else if (pos === "left") { x = n.x - n.r - 3 - lw; y = n.y - lh / 2; anchor = "end"; }
  const lx = anchor === "middle" ? n.x : anchor === "start" ? x + 4 : x + lw - 4;
  return { box: { x, y, w: lw, h: lh }, anchor, lx, ly: y + nameFs, lsy: y + nameFs + subFs + 3 };
}

export const graphHeight = (w: number): number => Math.round(Math.min(460, Math.max(340, w * 0.95)));
export const entityCap = (w: number): number => Math.max(6, Math.min(GRAPH_ENTITY_MAX, Math.floor((w - 40) / 34)));

export function radialLayout(
  entities: readonly DianjiGraphEntityNode[] | null | undefined,
  sources: readonly DianjiGraphSourceNode[] | null | undefined,
  options: { w?: number; h?: number; fs?: number; centerWord?: string; centerSub?: string } = {},
): DianjiGraphLayout {
  const { w = 400, h = 380, fs = 11, centerWord = "", centerSub = "" } = options;
  const cx = w / 2;
  const ents = (entities || []).slice(0, entityCap(w));
  const srcs = sources || [];
  const cy = srcs.length ? h * 0.44 : h / 2;
  const R = Math.max(60, Math.min(w * 0.38, srcs.length ? h * 0.36 : h * 0.4));
  const text = shortWord(centerWord, CENTER_WORD_MAX);
  const cLen = arr(text).length;
  const center = { x: cx, y: cy, r: Math.max(22, Math.min(34, 8 + cLen * 8)), text, fs: cLen > 3 ? fs + 1 : fs + 4 };

  const span: [number, number] = srcs.length ? [160, 380] : [-90, 270];
  const slots = ents.map((_, i) => span[0] + ((span[1] - span[0]) * (i + 0.5)) / Math.max(1, ents.length));
  const order = slots.map((deg, k) => ({ deg, k })).sort((a, b) => Math.abs(a.deg - 270) - Math.abs(b.deg - 270));
  const k0 = order.length ? order[0].k : 0;
  const maxP = Math.max(1, ...ents.map((n) => n.paras));
  const maxS = Math.max(1, ...srcs.map((s) => s.paras));

  type Draft = { raw: DianjiGraphEntityNode | DianjiGraphSourceNode; x: number; y: number; r: number; max: number; dropNote: boolean; tries: readonly LabelPos[] };
  const drafts: Draft[] = ents.map((n, i) => {
    const { deg, k } = order[i];
    const rad = (deg * Math.PI) / 180;
    const rr = R * (Math.abs(k - k0) % 2 ? 0.84 : 1);
    return { raw: n, x: cx + rr * Math.cos(rad), y: cy + rr * Math.sin(rad), r: 6 + 8 * Math.sqrt(n.paras / maxP), max: NODE_WORD_MAX, dropNote: false, tries: ["below", "above", "right", "left", "below2"] };
  });
  const rowW = Math.min(w - 40, R * 1.9);
  srcs.forEach((s, i) => {
    drafts.push({ raw: s, x: cx - rowW / 2 + (rowW * (i + 0.5)) / srcs.length, y: cy + R * 0.86, r: 7 + 7 * Math.sqrt(s.paras / maxS), max: SOURCE_WORD_MAX, dropNote: true, tries: ["below", "below2", "right", "left", "above"] });
  });

  const subW = labelWidth(centerSub, fs);
  const boxes: DianjiGraphBox[] = [{ x: cx - Math.max(center.r, subW / 2), y: cy - center.r, w: Math.max(center.r * 2, subW), h: center.r * 2 + fs * 2.6 }];
  for (const d of drafts) boxes.push({ x: d.x - d.r, y: d.y - d.r, w: d.r * 2, h: d.r * 2, of: d.raw.id });

  const nodes: DianjiGraphLayoutNode[] = drafts.map((d) => {
    const full = shortWord(d.raw.word, d.max, { dropNote: d.dropNote });
    const shorter = shortWord(d.raw.word, Math.max(2, d.max - 2), { dropNote: d.dropNote });
    const free = (b: DianjiGraphBox) => inCanvas(b, w, h) && !boxes.some((o) => o.of !== d.raw.id && overlap(o, b));
    let got: (ReturnType<typeof labelAt> & { label: string }) | null = null;
    for (const label of [full, shorter]) {
      for (const pos of d.tries) {
        const at = labelAt({ x: d.x, y: d.y, r: d.r, paras: d.raw.paras }, pos, label, fs);
        if (free(at.box)) { got = { ...at, label }; break; }
      }
      if (got) break;
    }
    if (!got) got = { ...labelAt({ x: d.x, y: d.y, r: d.r, paras: d.raw.paras }, "below", shorter, fs), label: shorter };
    boxes.push(got.box);
    return { ...d.raw, x: d.x, y: d.y, r: d.r, label: got.label, lx: got.lx, ly: got.ly, lsy: got.lsy, anchor: got.anchor, lbox: got.box };
  });

  const edges: DianjiGraphEdge[] = nodes.map((n) => {
    const width = n.kind === "source" ? 1 + 4 * (n.paras / maxS) : 1 + 1.5 * (n.paras / maxP);
    const e: DianjiGraphEdge = { id: n.id, x1: center.x, y1: center.y, x2: n.x, y2: n.y, width, label: "", lx: 0, ly: 0, lw: 0 };
    if (n.clause) {
      const lw = labelWidth(n.clause, fs);
      const lh = fs + 6;
      const len = Math.max(1, Math.hypot(n.x - center.x, n.y - center.y));
      const px = -(n.y - center.y) / len;
      const py = (n.x - center.x) / len;
      const spot = LABEL_TS.flatMap((t) => [0, -1, 1].map((o) => ({ t, o })))
        .map(({ t, o }) => ({ x: center.x + (n.x - center.x) * t + px * o * lh * 0.7 - lw / 2, y: center.y + (n.y - center.y) * t + py * o * lh * 0.7 - lh / 2, w: lw, h: lh }))
        .find((b) => inCanvas(b, w, h) && !boxes.some((o) => overlap(o, b)));
      if (spot) { boxes.push(spot); e.label = n.clause; e.lx = spot.x + lw / 2; e.ly = spot.y + lh / 2; e.lw = lw; }
    }
    return e;
  });

  return { center, nodes, edges, w, h };
}
