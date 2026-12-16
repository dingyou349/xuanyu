/**
 * Pure block utilities for Dianji reader, collation, and vertical Meipi layout:
 * display paragraph numbering, block labels, duplicate page key disambiguation,
 * inline run/boundary parsing, and RTL Meipi collision packing.
 * Pure TypeScript, zero React.
 */
import { classifyParagraph, NOTE_CLOSE, NOTE_OPEN, splitByQueries } from "./dianjiText";
import type { DianjiBasePage, DianjiBlock, DianjiChapterResponse } from "./dianjiTypes";

export { NOTE_CLOSE, NOTE_OPEN };
export const PAGE_DUP_SEP = "~";

export function pageIdOf(key: string | null | undefined): string {
  const s = `${key || ""}`;
  const i = s.lastIndexOf(PAGE_DUP_SEP);
  return i > 0 && /^\d+$/.test(s.slice(i + 1)) ? s.slice(0, i) : s;
}

function keyReadingPages<T extends Pick<DianjiChapterResponse, "blocks" | "firstPage">>(d: T): T {
  const blocks = Array.isArray(d?.blocks) ? d.blocks : null;
  if (!blocks) return d;
  const count: Record<string, number> = {};
  if (d.firstPage) count[d.firstPage] = 1;
  let first = true;
  let dup = false;
  const out = blocks.map((b) => {
    if (!Array.isArray(b.pb) || !b.pb.length) return b;
    return {
      ...b,
      pb: b.pb.map((x): [number, string] => {
        const id = x[1];
        const atStart = first && id === d.firstPage;
        first = false;
        if (atStart) return x;
        const n = (count[id] = (count[id] || 0) + 1);
        if (n < 2) return x;
        dup = true;
        return [x[0], `${id}${PAGE_DUP_SEP}${n}`];
      }),
    };
  });
  return dup ? { ...d, blocks: out } : d;
}

export function uniquePageKeys<
  T extends Pick<DianjiChapterResponse, "blocks" | "firstPage"> & { basePages?: DianjiBasePage[] },
>(d: T): T {
  const pages = d && Array.isArray(d.basePages) ? d.basePages : null;
  if (!pages) return keyReadingPages(d);
  const seen: Record<string, number> = {};
  let dup = false;
  const keyed = pages.map((p) => {
    const n = (seen[p.id] = (seen[p.id] || 0) + 1);
    if (n > 1) { dup = true; return { ...p, id: `${p.id}${PAGE_DUP_SEP}${n}` }; }
    return p;
  });
  if (!dup) return d;
  let cur = Math.max(0, keyed.findIndex((p) => pageIdOf(p.id) === d.firstPage));
  let moved = false;
  const step = (id: string) => {
    if (!moved && keyed[cur] && pageIdOf(keyed[cur].id) === id) return cur;
    for (let i = cur + 1; i < keyed.length; i += 1) {
      if (pageIdOf(keyed[i].id) === id) return i;
    }
    return keyed.findIndex((p) => pageIdOf(p.id) === id);
  };
  const blocks = (d.blocks || []).map((b) => {
    if (!Array.isArray(b.pb) || !b.pb.length) return b;
    return {
      ...b,
      pb: b.pb.map((x): [number, string] => {
        const i = step(x[1]);
        moved = true;
        if (i < 0) return x;
        cur = i;
        return [x[0], keyed[i].id];
      }),
    };
  });
  return { ...d, basePages: keyed, blocks };
}

export interface DianjiPageLabel {
  juan?: number;
  leaf?: number;
  side?: "a" | "b";
  short: string;
  long: string;
}

export function pageLabel(key: string | null | undefined): DianjiPageLabel {
  const id = pageIdOf(key);
  const m = /^(\d+)-(\d+)([ab])$/.exec(`${id || ""}`);
  if (!m) return { short: `${id || ""}`, long: `${id || ""}` };
  const leaf = Number(m[2]);
  const side = m[3] as "a" | "b";
  return { juan: Number(m[1]), leaf, side, short: `${leaf}${side}`, long: `第 ${leaf} 叶${side === "a" ? "前" : "后"}半叶` };
}

export interface DianjiInlineRun {
  text: string;
  note: boolean;
  pb?: string;
}

export function inlineRuns(text: string | null | undefined, pbs?: ReadonlyArray<[number, string]>): DianjiInlineRun[] {
  const s = `${text || ""}`;
  const cuts = (Array.isArray(pbs) ? pbs : [])
    .filter((x) => Array.isArray(x) && x[0] > 0)
    .map((x): [number, string] => [x[0], x[1]])
    .sort((a, b) => a[0] - b[0]);
  const runs: DianjiInlineRun[] = [];
  let note = false;
  let buf = "";
  let pendingPb: string | null = null;
  let ci = 0;
  const flush = () => {
    if (buf || pendingPb) {
      runs.push({ text: buf, note, ...(pendingPb ? { pb: pendingPb } : {}) });
      buf = "";
      pendingPb = null;
    }
  };
  for (let i = 0; i < s.length; i += 1) {
    while (ci < cuts.length && cuts[ci][0] === i) { flush(); pendingPb = cuts[ci][1]; ci += 1; }
    const ch = s[i];
    if (ch === NOTE_OPEN) { flush(); note = true; continue; }
    if (ch === NOTE_CLOSE) { flush(); note = false; continue; }
    buf += ch;
  }
  while (ci < cuts.length) { flush(); pendingPb = cuts[ci][1]; ci += 1; }
  flush();
  return runs;
}

function runGroups(runs: readonly DianjiInlineRun[]) {
  const groups: Array<{ note: boolean; runs: DianjiInlineRun[]; text: string }> = [];
  for (const r of runs) {
    const g = groups[groups.length - 1];
    if (g && g.note === r.note) { g.runs.push(r); g.text += r.text; }
    else groups.push({ note: r.note, runs: [r], text: r.text });
  }
  return groups;
}

export function inlineHitCount(text: string | null | undefined, queries: string[] | undefined, pbs?: ReadonlyArray<[number, string]>): number {
  if (!queries || !queries.length) return 0;
  return runGroups(inlineRuns(text, pbs)).reduce((n, g) => n + splitByQueries(g.text, queries).filter((x) => x.hit).length, 0);
}

export function inlineBounds(b: DianjiBlock | null | undefined): number[] {
  const out: number[] = [];
  if (!b || b.k === "f") return out;
  let base = 0;
  for (const line of b.k === "v" ? b.lines || [] : [b.t || ""]) {
    let off = 0;
    runGroups(inlineRuns(line, [])).forEach((g, gi) => { if (gi > 0) out.push(base + off); off += g.text.length; });
    base += off + 1;
  }
  return out;
}

export const inlineSourceText = (text: string | null | undefined): string => inlineRuns(text, []).map((r) => r.text).join("");

export function sourceText(b: DianjiBlock | null | undefined): string {
  if (!b) return "";
  if (b.k === "v") return (b.lines || []).map(inlineSourceText).join("\n");
  if (b.k === "f") return "";
  return inlineSourceText(b.t);
}

export function blockHitCount(b: DianjiBlock | null | undefined, queries: string[] | undefined): number {
  if (!b || !queries || !queries.length) return 0;
  if (b.k === "v") return (b.lines || []).reduce((n, line) => n + inlineHitCount(line, queries), 0);
  if (b.k === "p" || b.k === "n" || b.k === "h" || b.k === "by") return inlineHitCount(b.t, queries, b.pb);
  return 0;
}

export function blockPlain(b: DianjiBlock | null | undefined): string {
  if (!b) return "";
  const paren = (t: string | undefined) => `${t || ""}`.split(NOTE_OPEN).join("（").split(NOTE_CLOSE).join("）");
  if (b.k === "v") return (b.lines || []).map(paren).join("\n");
  if (b.k === "n") return `（${paren(b.t)}）`;
  if (b.k === "f" || b.k === "fig") return `〔图:${b.t || "原书图"}〕`;
  return paren(b.t);
}

export function blocksFromParagraphs(paras: readonly string[] | null | undefined): DianjiBlock[] {
  return (paras || []).map((p) => {
    const c = classifyParagraph(p);
    if (c.kind === "heading") return { k: "h", lv: Math.max(1, Math.min(3, c.level - 2)), t: c.text };
    if (c.kind === "figure") return { k: "f", t: c.text };
    if (c.kind === "verse" || c.kind === "table") return { k: "v", lines: c.text.split("\n") };
    return { k: "p", t: c.text };
  });
}

/** Display paragraph numbering: skips `h` (heading), `by` (byline), and `f` (figure) as `0`. */
export function displayNumbers(blocks: readonly DianjiBlock[] | null | undefined): number[] {
  let n = 0;
  return (blocks || []).map((b) => (b.k === "h" || b.k === "by" || b.k === "f" ? 0 : (n += 1)));
}

export function blockLabel(b: DianjiBlock | null | undefined, no: number): string {
  if (no > 0) return `第 ${no} 段`;
  if (b && b.k === "by") return "题署";
  if (b && (b.k === "f" || b.k === "fig")) return "原书图";
  return "篇名";
}

export function pageAtOffset(b: DianjiBlock | null | undefined, startPage: string, srcOff: number): string {
  if (!b) return startPage || "";
  const pb = Array.isArray(b.pb) ? b.pb : [];
  if (!pb.length) return startPage || "";
  let marked = 0;
  if (b.k === "v") {
    let acc = 0;
    const lines = b.lines || [];
    for (let li = 0; li < lines.length; li += 1) {
      const n = inlineSourceText(lines[li]).length;
      marked = li;
      if (srcOff <= acc + n) break;
      acc += n + 1;
    }
  } else {
    const t = `${b.t || ""}`;
    let seen = 0;
    marked = t.length;
    for (let i = 0; i < t.length; i += 1) {
      if (t[i] === NOTE_OPEN || t[i] === NOTE_CLOSE) continue;
      if (seen === srcOff) { marked = i; break; }
      seen += 1;
    }
  }
  let page = startPage || "";
  for (const [off, pid] of pb) if (off <= marked) page = pid;
  return page;
}

export function blockPages(blocks: readonly DianjiBlock[] | null | undefined, firstPage?: string): string[] {
  let page = firstPage || "";
  return (blocks || []).map((b) => {
    const pb = Array.isArray(b.pb) ? b.pb : [];
    if (pb.length && pb[0][0] === 0) page = pb[0][1];
    const here = page;
    if (pb.length) page = pb[pb.length - 1][1];
    return here;
  });
}

// ── Base-layer figure line parsing & Vertical Meipi RTL collision packer ──

export const BASE_FIG_RE = /^!\[([^\]]*)\]\(([^)]*)\)\s*$/;
const BASE_FIG_IMG_RE = /^images\/([0-9a-f]{8,64}\.(?:png|jpe?g|gif|webp))$/;

export function baseFigBlock(line: string | null | undefined): DianjiBlock | null {
  const m = BASE_FIG_RE.exec(`${line || ""}`);
  if (!m) return null;
  const img = BASE_FIG_IMG_RE.exec(m[2].trim());
  return { k: "f", t: m[1].trim() || "原书图", ...(img ? { img: img[1] } : {}) };
}

export const MEI_CHARS = 8;
export const MEI_COLS_MAX = 3;
export const MEI_MIN_CHARS = 4;
export const MEI_TEXT_MIN = 8;
export const MEI_GAP = 6;
export const MEI_LANES = 3;
const PAD = 24 + MEI_LANES * 3;

export const meiFontPx = (fs: number): number => Math.max(11, (Number(fs) || 17) * 0.78);
const meiCharPx = (fs: number): number => meiFontPx(fs) * 1.08;
const meiColPx = (fs: number): number => meiFontPx(fs) * 1.5;
export const meiDriftMax = (fs: number): number => Math.max(64, Math.round(meiColPx(fs) * 3.5));
export const meiBandPx = (fs: number, colH: number): number =>
  Math.min(Math.ceil(meiCharPx(fs) * MEI_CHARS) + PAD, Math.floor(Math.max(0, Number(colH) || 0) * 0.3));
export const meiPerCol = (fs: number, bandPx: number): number => Math.max(0, Math.floor((bandPx - PAD) / meiCharPx(fs)));
export const meiTextRoom = (fs: number, colH: number, bandPx: number): number => {
  const f = Number(fs) || 17;
  return Math.max(0, Math.floor(((Number(colH) || 0) - bandPx - (1.9 * f + 30)) / (f * 1.05)));
};

export function meiText(note: string, perCol: number, maxCols = MEI_COLS_MAX): { text: string; cols: number; cut: boolean } {
  const chars = Array.from(`${note || ""}`.replace(/\s+/g, " ").trim());
  const cap = Math.max(1, perCol * maxCols);
  const cut = chars.length > cap;
  const shown = cut ? `${chars.slice(0, cap - 1).join("")}…` : chars.join("");
  return { text: shown, cols: Math.max(1, Math.ceil(Array.from(shown).length / Math.max(1, perCol))), cut };
}

export interface MeipiPackInput {
  id: string;
  x: number;
  w: number;
  w1?: number;
}

export type MeipiPackedItem<T extends MeipiPackInput = MeipiPackInput> =
  | (T & { left: number; cx: number; narrow?: boolean; hidden?: boolean; more?: false })
  | { more: true; id: string; ids: string[]; x: number; left: number; cx: number; w: number; hidden?: false };

export function packMeipi<T extends MeipiPackInput>(
  items: readonly T[] | null | undefined,
  gap = MEI_GAP,
  drift = Infinity,
  moreW = 0,
): Array<MeipiPackedItem<T>> {
  const sorted = (items || []).slice().sort((a, b) => b.x - a.x);
  const run = (start: number, edge: number, narrow: boolean) => {
    const res: Array<MeipiPackedItem<T>> = [];
    let e = edge;
    let more: { more: true; id: string; ids: string[]; x: number; left: number; cx: number; w: number } | null = null;
    let j = start;
    for (; j < sorted.length; j += 1) {
      const it = sorted[j];
      const w = narrow && it.w1 ? it.w1 : it.w;
      if (j > start && it.x + w / 2 <= e - gap) break;
      const right = Math.min(it.x + w / 2, e - gap);
      const left = right - w;
      const cx = left + w / 2;
      if (narrow && it.x - cx > drift) {
        if (!more) {
          const mr = Math.min(it.x + moreW / 2, e - gap);
          more = { more: true, id: `more:${it.id}`, ids: [], x: it.x, left: mr - moreW, cx: mr - moreW / 2, w: moreW };
          res.push(more);
          e = more.left;
        }
        more.ids.push(it.id);
        res.push({ ...it, w, left, cx, hidden: true });
        continue;
      }
      more = null;
      res.push({ ...it, w, left, cx, narrow: narrow && w !== it.w });
      e = left;
    }
    return { res, edge: e, next: j };
  };
  const out: Array<MeipiPackedItem<T>> = [];
  let edge = Infinity;
  let i = 0;
  while (i < sorted.length) {
    let r = run(i, edge, false);
    if (r.res.some((p) => !p.more && p.x - p.cx > drift)) r = run(i, edge, true);
    out.push(...r.res);
    edge = r.edge;
    i = r.next;
  }
  return out;
}

export function laneOf(spans: ReadonlyArray<[number, number]>, lanes = MEI_LANES): number[] {
  const used: Array<Array<[number, number]>> = Array.from({ length: lanes }, () => []);
  return spans.map(([a, b], i) => {
    const lo = Math.min(a, b) - 2;
    const hi = Math.max(a, b) + 2;
    let k = used.findIndex((list) => list.every(([x, y]) => hi < x || lo > y));
    if (k < 0) k = i % lanes;
    used[k].push([lo, hi]);
    return k;
  });
}
