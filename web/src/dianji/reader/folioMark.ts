import { scriptMatchKey } from "../../locale/scriptMode.js";
import { BASE_FIG_RE, baseFigBlock, inlineSourceText, NOTE_CLOSE, NOTE_OPEN, sourceText } from "../dianjiBlocks";
import type { DianjiBasePage, DianjiBlock } from "../dianjiTypes";

export { BASE_FIG_RE, baseFigBlock };

const CONTENT_RE = /[\p{L}\p{N}]/u;
const EDGE_MIN = 4;
const CTX = 24;
const CTX_OK = 8;
const EDGE_SENTINEL = "\u0000";

function foldChar(c: string): string {
  try {
    const k = scriptMatchKey(c, { anyScript: true });
    return k && Array.from(k).length === 1 ? k : c;
  } catch {
    return c;
  }
}

export interface ContentUnit { ch: string; line: number; at: number; len: number; }
export type LineRangeMap = Record<number, Array<[number, number]>>;
export interface FolioGoldPart { page: string; index: number; ranges: LineRangeMap; }
export interface FolioGoldMatch extends FolioGoldPart { partial: boolean; parts?: FolioGoldPart[]; }
export interface ParaGoldMatch { para: number; ranges: Array<[number, number]>; partial: boolean; parts?: Array<{ para: number; ranges: Array<[number, number]> }>; }

export function contentUnits(lines: readonly string[] | null | undefined): ContentUnit[] {
  const out: ContentUnit[] = [];
  (lines || []).forEach((ln, li) => {
    let i = 0;
    for (const c of `${ln || ""}`) {
      if (CONTENT_RE.test(c)) out.push({ ch: foldChar(c), line: li, at: i, len: c.length });
      i += c.length;
    }
  });
  return out;
}

export function contentKeys(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const c of `${text || ""}`) if (CONTENT_RE.test(c)) out.push(foldChar(c));
  return out;
}

function findSeq(units: readonly ContentUnit[], q: readonly string[], from = 0): number {
  outer: for (let i = from; i + q.length <= units.length; i += 1) {
    for (let k = 0; k < q.length; k += 1) if (units[i + k].ch !== q[k]) continue outer;
    return i;
  }
  return -1;
}

function allSeq(units: readonly ContentUnit[], q: readonly string[]): number[] {
  const out: number[] = [];
  for (let i = findSeq(units, q, 0); i >= 0; i = findSeq(units, q, i + 1)) out.push(i);
  return out;
}

const nearest = (list: readonly number[], near?: number): number =>
  Number.isFinite(near)
    ? list.reduce((b, x) => (Math.abs(x - (near as number)) < Math.abs(b - (near as number)) ? x : b), list[0])
    : list[0];

function sameUnits(units: readonly ContentUnit[], ui: number, q: readonly string[], qi: number, k: number): boolean {
  if (ui < 0 || ui + k > units.length || qi + k > q.length) return false;
  for (let j = 0; j < k; j += 1) if (units[ui + j].ch !== q[qi + j]) return false;
  return true;
}

export function locateUnits(units: readonly ContentUnit[], text: string, near?: number): { from: number; to: number; partial: boolean } | null {
  const q = contentKeys(text);
  if (!q.length || !units.length) return null;
  const all = allSeq(units, q);
  if (all.length) {
    const w = nearest(all, near);
    return { from: w, to: w + q.length, partial: false };
  }
  if (q.length <= EDGE_MIN) return null;
  const n = units.length;
  const top = Math.min(q.length - 1, n);
  for (let k = top; k >= EDGE_MIN; k -= 1) if (sameUnits(units, n - k, q, 0, k)) return { from: n - k, to: n, partial: true };
  for (let k = top; k >= EDGE_MIN; k -= 1) if (sameUnits(units, 0, q, q.length - k, k)) return { from: 0, to: k, partial: true };
  return null;
}

function chainSplit(
  unitsAt: (i: number) => ContentUnit[],
  n: number,
  i: number,
  q: readonly string[],
  allowShort: boolean,
): Array<{ idx: number; from: number; to: number }> | null {
  if (q.length <= EDGE_MIN && !allowShort) return null;
  const a = unitsAt(i);
  for (let k = Math.min(q.length - 1, a.length); k >= 1; k -= 1) {
    if (!sameUnits(a, a.length - k, q, 0, k)) continue;
    const parts = [{ idx: i, from: a.length - k, to: a.length }];
    let pos = k;
    for (let j = i + 1; j < n && pos < q.length; j += 1) {
      const v = unitsAt(j);
      const take = Math.min(v.length, q.length - pos);
      if (!sameUnits(v, 0, q, pos, take)) break;
      if (take) parts.push({ idx: j, from: 0, to: take });
      pos += take;
    }
    if (pos === q.length) return parts;
  }
  return null;
}

export function rangesByLine(units: readonly ContentUnit[], hit: { from: number; to: number } | null): LineRangeMap {
  const out: LineRangeMap = {};
  if (!hit) return out;
  for (let i = hit.from; i < hit.to; i += 1) {
    const u = units[i];
    const list = out[u.line] || (out[u.line] = []);
    const last = list[list.length - 1];
    if (last && last[1] >= u.at - 1 && last[1] <= u.at) last[1] = u.at + u.len;
    else list.push([u.at, u.at + u.len]);
  }
  return out;
}

const pageLines = (p: DianjiBasePage | undefined): string[] => (p?.lines || []).filter((ln) => !`${ln}`.startsWith("* "));
const baseText = (p: string | undefined): string => (BASE_FIG_RE.test(`${p || ""}`) ? "" : `${p || ""}`);

export function locateInFolios(
  pages: readonly DianjiBasePage[] | null | undefined,
  startPage: string | number,
  text: string,
  near?: number,
): FolioGoldMatch | null {
  const list = Array.isArray(pages) ? pages : [];
  const q = contentKeys(text);
  if (!q.length || !list.length) return null;
  const at = typeof startPage === "number" ? startPage : list.findIndex((p) => p.id === startPage);
  const memo = new Map<number, ContentUnit[]>();
  const unitsAt = (i: number) => {
    let u = memo.get(i);
    if (!u) { u = contentUnits(pageLines(list[i])); memo.set(i, u); }
    return u;
  };
  const pack = (i: number, u: ContentUnit[], hit: { from: number; to: number; partial: boolean }, parts?: FolioGoldPart[]): FolioGoldMatch => ({
    page: list[i].id, index: i, ranges: rangesByLine(u, hit), partial: hit.partial, ...(parts ? { parts } : {}),
  });
  const fromChain = (chain: Array<{ idx: number; from: number; to: number }>, main: number) => {
    const me = chain.find((c) => c.idx === main);
    if (!me) return null;
    const parts = chain.filter((c) => c !== me).map((c) => ({ page: list[c.idx].id, index: c.idx, ranges: rangesByLine(unitsAt(c.idx), c) }));
    return { from: me.from, hit: pack(main, unitsAt(main), { from: me.from, to: me.to, partial: true }, parts) };
  };
  const spanAt = (i: number, allowShort: boolean) => {
    const fwd = chainSplit(unitsAt, list.length, i, q, allowShort);
    if (fwd) return fromChain(fwd, i);
    for (let s = i - 1; s >= Math.max(0, i - 3); s -= 1) {
      const back = chainSplit(unitsAt, list.length, s, q, false);
      if (back && back.some((c) => c.idx === i)) return fromChain(back, i);
    }
    return null;
  };

  if (at >= 0 && at < list.length) {
    const u = unitsAt(at);
    const all = allSeq(u, q);
    const w = all.length ? nearest(all, near) : -1;
    const atEnd = Number.isFinite(near) && (near as number) >= u.length - q.length;
    const span = spanAt(at, atEnd);
    if (w >= 0 && !(span && Number.isFinite(near) && Math.abs(span.from - (near as number)) < Math.abs(w - (near as number)))) {
      return pack(at, u, { from: w, to: w + q.length, partial: false });
    }
    if (span) return span.hit;
    const edge = locateUnits(u, text);
    if (edge) return pack(at, u, edge);
  }
  const order = at < 0 ? list.map((_, i) => i) : [at + 1, at - 1].filter((i) => i >= 0 && i < list.length);
  for (const i of order) {
    const u = unitsAt(i);
    const hit = locateUnits(u, text, i === at - 1 ? u.length : 0);
    if (hit) return pack(i, u, hit);
  }
  return null;
}

const ctxBefore = (keys: readonly string[], at: number) => (at <= CTX ? [EDGE_SENTINEL, ...keys.slice(0, at)] : keys.slice(at - CTX, at));
const ctxAfter = (keys: readonly string[], at: number) => (keys.length - at <= CTX ? [...keys.slice(at), EDGE_SENTINEL] : keys.slice(at, at + CTX));
const sharedTail = (a: readonly string[], b: readonly string[]) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n += 1; return n; };
const sharedHead = (a: readonly string[], b: readonly string[]) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n += 1; return n; };

export function locateInParagraphs(
  paras: readonly string[] | null | undefined,
  prefer: number | null,
  text: string,
  near?: number,
  around?: { before: string; after: string },
): ParaGoldMatch | null {
  const list = Array.isArray(paras) ? paras : [];
  const q = contentKeys(text);
  if (!q.length || !list.length) return null;
  const order = list.map((_, i) => i);
  if (typeof prefer === "number" && Number.isInteger(prefer)) order.sort((a, b) => Math.abs(a - prefer) - Math.abs(b - prefer) || a - b);
  const memo = new Map<number, ContentUnit[]>();
  const unitsAt = (i: number) => {
    let u = memo.get(i);
    if (!u) { u = contentUnits([baseText(list[i])]); memo.set(i, u); }
    return u;
  };
  const pick = (i: number, w: number): ParaGoldMatch => ({
    para: i, ranges: rangesByLine(unitsAt(i), { from: w, to: w + q.length })[0] || [], partial: false,
  });

  if (around) {
    const rbKeys = contentKeys(around.before);
    const rb = ctxBefore(rbKeys, rbKeys.length);
    const ra = ctxAfter(contentKeys(around.after), 0);
    const okB = Math.min(CTX_OK, rb.length);
    const okA = Math.min(CTX_OK, ra.length);
    let best: { i: number; w: number; score: number } | null = null;
    for (const i of order) {
      const u = unitsAt(i);
      const all = allSeq(u, q);
      if (!all.length) continue;
      const ws = Number.isFinite(near) ? all.slice().sort((a, b) => Math.abs(a - (near as number)) - Math.abs(b - (near as number))) : all;
      const keys = u.map((x) => x.ch);
      for (const w of ws) {
        const b = sharedTail(rb, ctxBefore(keys, w));
        const a = sharedHead(ra, ctxAfter(keys, w + q.length));
        if (b >= okB && a >= okA) return pick(i, w);
        if (!best || b + a > best.score) best = { i, w, score: b + a };
      }
    }
    if (best) return pick(best.i, best.w);
  } else {
    for (const i of order) {
      const all = allSeq(unitsAt(i), q);
      if (all.length) return pick(i, nearest(all, near));
    }
  }
  for (const i of order) {
    const chain = chainSplit(unitsAt, list.length, i, q, false);
    if (chain) {
      const [first, ...rest] = chain;
      return {
        para: i,
        ranges: rangesByLine(unitsAt(i), first)[0] || [],
        partial: true,
        parts: rest.map((c) => ({ para: c.idx, ranges: rangesByLine(unitsAt(c.idx), c)[0] || [] })),
      };
    }
  }
  return null;
}

function blockBreaks(b: DianjiBlock | undefined): number[] {
  const pb = Array.isArray(b?.pb) ? b.pb : [];
  if (!pb.length) return [];
  if (b?.k === "v") {
    const starts: number[] = [];
    let acc = 0;
    (b.lines || []).forEach((ln) => { starts.push(acc); acc += inlineSourceText(ln).length + 1; });
    return pb.map((x) => starts[Math.min(Math.max(0, x[0]), Math.max(0, starts.length - 1))] || 0);
  }
  const t = `${b?.t || ""}`;
  return pb.map((x) => {
    let n = 0;
    for (let i = 0; i < Math.min(x[0], t.length); i += 1) if (t[i] !== NOTE_OPEN && t[i] !== NOTE_CLOSE) n += 1;
    return n;
  });
}

export function unitsIntoPage(blocks: readonly DianjiBlock[] | undefined, para: number, srcOff: number): number {
  const list = Array.isArray(blocks) ? blocks : [];
  let n = 0;
  for (let j = Math.min(para, list.length - 1); j >= 0; j -= 1) {
    const b = list[j];
    const src = sourceText(b);
    const end = j === para ? Math.max(0, Math.min(src.length, srcOff)) : src.length;
    let start = -1;
    blockBreaks(b).forEach((p) => { if (p <= end && p > start) start = p; });
    n += contentKeys(src.slice(Math.max(0, start), end)).length;
    if (start >= 0) return n;
  }
  return n;
}

export function paraByRatio(texts: readonly string[], para: number, srcOff: number, baseParas: readonly string[]): number | null {
  if (!baseParas.length) return null;
  const tCounts = texts.map((t) => contentKeys(t).length);
  const bCounts = baseParas.map((p) => contentKeys(baseText(p)).length);
  let before = 0;
  let total = 0;
  tCounts.forEach((n, j) => {
    total += n;
    if (j < para) before += n;
    else if (j === para) before += contentKeys(`${texts[j] || ""}`.slice(0, srcOff)).length;
  });
  if (!total) return Math.min(Math.max(0, para), baseParas.length - 1);
  const want = (before / total) * bCounts.reduce((a, c) => a + c, 0);
  let acc = 0;
  for (let i = 0; i < bCounts.length; i += 1) { acc += bCounts[i]; if (acc > want) return i; }
  return baseParas.length - 1;
}

export function splitGold(s: string, ranges: ReadonlyArray<[number, number]> | undefined, base = 0): Array<{ text: string; gold: boolean }> {
  const str = `${s || ""}`;
  const rs = (ranges || [])
    .map(([a, b]): [number, number] => [Math.max(0, a - base), Math.min(str.length, b - base)])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  if (!rs.length) return [{ text: str, gold: false }];
  const out: Array<{ text: string; gold: boolean }> = [];
  let pos = 0;
  for (const [a, b] of rs) {
    if (a > pos) out.push({ text: str.slice(pos, a), gold: false });
    if (b > Math.max(pos, a)) out.push({ text: str.slice(Math.max(pos, a), b), gold: true });
    pos = Math.max(pos, b);
  }
  if (pos < str.length) out.push({ text: str.slice(pos), gold: false });
  return out;
}

export const goldPages = (gold: FolioGoldMatch | null | undefined): FolioGoldPart[] =>
  gold ? [gold, ...(gold.parts || [])].sort((a, b) => a.index - b.index) : [];

export function goldRangesOn(gold: FolioGoldMatch | null | undefined, viewId: string): LineRangeMap | null {
  const found = goldPages(gold).find((x) => x.page === viewId);
  return found ? found.ranges : null;
}
