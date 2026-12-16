/**
 * Classical text entity recognition (TEI P5 persName / title / term style)
 * plus reader-defined custom term & mute store. Pure TypeScript, zero React.
 */

export const DIANJI_TERMS_KEY = "xuanyu.dianji.terms.v1";
export const DIANJI_TERMS_LEGACY_KEY = "horosa.dianji.terms.v1";
export const DIANJI_TERMS_MAX = 2000;
export const DIANJI_TERMS_EVENT = "xuanyu:dianji-terms-changed";
export const DIANJI_ENTITY_KINDS = ["person", "book", "term"] as const;
export type DianjiEntityKind = (typeof DIANJI_ENTITY_KINDS)[number];
export type DianjiUserTermKind = DianjiEntityKind | "mute";
export const DIANJI_ENTITY_KIND_LABELS: Record<DianjiEntityKind, string> = { person: "人名", book: "书名", term: "术语" };
export const DIANJI_TERM_NOTE_MAX = 300;
const WORD_MAX = 24;

export interface DianjiUserTerm { id: string; word: string; kind: DianjiUserTermKind; note: string; updatedAt: number; }
export interface DianjiEntityInfo { kind: DianjiEntityKind; id: string; label: string; sub: string; note: string; surface: string; bookId?: string; user?: string; }
export interface DianjiEntityMatcher { byHead: Map<string, DianjiEntityInfo[]>; size: number; muted: Set<string>; }
export interface DianjiEntityHit { start: number; end: number; ent: DianjiEntityInfo; }
export interface DianjiEntitySourceFigure { slug?: string; name: string; alt_names?: string; dynasty?: string; one_liner?: string; }
export interface DianjiEntitySourceTerm { slug?: string; name: string; alt?: string; group?: string; note?: string; }
export interface DianjiEntitySourceBook { id: string; title: string; dynasty?: string | null; author?: string | null; }

/** Names that collide heavily with common classical vocabulary; excluded from auto-tagging. */
export const PERSON_COMMON_WORDS: readonly string[] = ["一行", "神龟", "灵龟", "天师", "卧龙", "王金", "干吉", "干君", "周宣"];

const str = (v: unknown, max: number): string => `${v === undefined || v === null ? "" : v}`.slice(0, max);
const blankish = (v: unknown): string => (v === undefined || v === null || /^(none|null|undefined)$/i.test(`${v}`.trim()) ? "" : `${v}`);

function readStorageRaw(): unknown[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) return [];
    const primary = window.localStorage.getItem(DIANJI_TERMS_KEY);
    const raw = primary !== null ? primary : window.localStorage.getItem(DIANJI_TERMS_LEGACY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStorageRaw(list: DianjiUserTerm[]): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(DIANJI_TERMS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function emitTermsChanged(): void {
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DIANJI_TERMS_EVENT));
  } catch { /* non-browser */ }
}

export function normalizeUserTerm(raw: unknown): DianjiUserTerm | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  if (typeof x.id !== "string" || !x.id) return null;
  const word = str(x.word, WORD_MAX).trim();
  if (Array.from(word).length < 2) return null;
  const kind: DianjiUserTermKind =
    x.kind === "person" || x.kind === "book" || x.kind === "term" || x.kind === "mute" ? x.kind : "term";
  return {
    id: x.id.slice(0, 64),
    word,
    kind,
    note: str(x.note, DIANJI_TERM_NOTE_MAX),
    updatedAt: Number.isFinite(Number(x.updatedAt)) ? Number(x.updatedAt) : Date.now(),
  };
}

export function listUserTerms(): DianjiUserTerm[] {
  const seen = new Set<string>();
  return readStorageRaw()
    .map(normalizeUserTerm)
    .filter((t): t is DianjiUserTerm => t !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((t) => {
      if (seen.has(t.word)) return false;
      seen.add(t.word);
      return true;
    })
    .slice(0, DIANJI_TERMS_MAX);
}

export function subscribeUserTerms(fn: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e || e.key === DIANJI_TERMS_KEY || e.key === DIANJI_TERMS_LEGACY_KEY || e.key === null) fn();
  };
  window.addEventListener(DIANJI_TERMS_EVENT, fn);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(DIANJI_TERMS_EVENT, fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function saveUserTerm(
  entry: Partial<DianjiUserTerm> & { word: string },
): { ok: boolean; entry: DianjiUserTerm | null; list: DianjiUserTerm[]; full?: boolean } {
  const list = listUserTerms();
  const word = str(entry?.word, WORD_MAX).trim();
  const prev = list.find((x) => (entry?.id && x.id === entry.id) || x.word === word);
  const nextItem = normalizeUserTerm({
    ...(prev || {}),
    ...(entry || {}),
    word,
    id: prev?.id || entry?.id || `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    updatedAt: Date.now(),
  });
  if (!nextItem) return { ok: false, entry: null, list };
  if (!prev && list.length >= DIANJI_TERMS_MAX) return { ok: false, entry: null, list, full: true };
  const out = [nextItem, ...list.filter((x) => x.id !== nextItem.id)];
  const ok = writeStorageRaw(out);
  if (ok) emitTermsChanged();
  return { ok, entry: ok ? nextItem : null, list: ok ? out : list };
}

export function removeUserTerm(id: string): { ok: boolean; list: DianjiUserTerm[] } {
  const list = listUserTerms();
  const out = list.filter((x) => x.id !== id);
  if (out.length === list.length) return { ok: true, list };
  const ok = writeStorageRaw(out);
  if (ok) emitTermsChanged();
  return { ok, list: ok ? out : list };
}

export function figureAliases(alt: unknown): string[] {
  return blankish(alt)
    .split(/[；;、,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (/^(字|本名|原名|改名|后改名|後改名|初名|小名|乳名)/.test(s) ? "" : s))
    .filter((s) => { const len = Array.from(s).length; return len >= 2 && len <= 8; });
}

export const bookCoreTitle = (title: unknown): string => `${title || ""}`.replace(/[（(][^）)]*[）)]/g, "").replace(/[《》]/g, "").trim();

export function mutedWords(user: readonly DianjiUserTerm[] = [], variantsOf: (w: string) => string[] = (w) => [w]): Set<string> {
  const muted = new Set<string>();
  for (const u of user) {
    if (u.kind !== "mute") continue;
    for (const v of [u.word, ...(variantsOf(u.word) || [])]) if (v) muted.add(v);
  }
  return muted;
}

export function entitySurfaces(input: {
  figures?: readonly DianjiEntitySourceFigure[];
  terms?: readonly DianjiEntitySourceTerm[];
  books?: readonly DianjiEntitySourceBook[];
  user?: readonly DianjiUserTerm[];
  variantsOf?: (w: string) => string[];
} = {}): DianjiEntityInfo[] {
  const { figures = [], terms = [], books = [], user = [], variantsOf = (w) => [w] } = input;
  const muted = mutedWords(user, variantsOf);
  const out: DianjiEntityInfo[] = [];
  const seen = new Set<string>();
  const add = (word: string, ent: Omit<DianjiEntityInfo, "surface">) => {
    for (const v of Array.from(new Set([word, ...(variantsOf(word) || [])]))) {
      if (!v || Array.from(v).length < 2 || muted.has(v) || seen.has(v)) continue;
      seen.add(v);
      out.push({ ...ent, surface: v });
    }
  };
  for (const u of user) {
    if (u.kind !== "mute") add(u.word, { kind: u.kind, id: `u:${u.id}`, label: u.word, sub: "我的词表", note: u.note, user: u.id });
  }
  for (const f of figures) {
    if (!f?.name) continue;
    const ent: Omit<DianjiEntityInfo, "surface"> = { kind: "person", id: `p:${f.slug || f.name}`, label: f.name, sub: [f.dynasty, "玄学史人物"].filter(Boolean).join(" · "), note: f.one_liner || "" };
    for (const w of [f.name, ...figureAliases(f.alt_names)].filter((x) => !PERSON_COMMON_WORDS.includes(x))) add(w, ent);
  }
  for (const b of books) {
    const core = bookCoreTitle(b?.title);
    if (Array.from(core).length < 3) continue;
    add(core, { kind: "book", id: `b:${b.id}`, label: b.title, sub: [b.dynasty, b.author].filter(Boolean).join(" · ") || "书库藏书", note: "", bookId: b.id });
  }
  for (const t of terms) {
    if (!t?.name) continue;
    const ent: Omit<DianjiEntityInfo, "surface"> = { kind: "term", id: `t:${t.slug || t.name}`, label: t.name, sub: t.group || "术语", note: t.note || "" };
    add(t.name, ent);
    for (const a of blankish(t.alt).split(/[；;、,，/]/).map((s) => s.trim())) if (Array.from(a).length >= 2) add(a, ent);
  }
  return out;
}

export function buildEntityMatcher(surfaces: readonly DianjiEntityInfo[], muted: Set<string> = new Set()): DianjiEntityMatcher {
  const byHead = new Map<string, DianjiEntityInfo[]>();
  for (const s of surfaces || []) {
    const h = s.surface[0];
    if (!h) continue;
    const bucket = byHead.get(h);
    if (bucket) bucket.push(s);
    else byHead.set(h, [s]);
  }
  byHead.forEach((list) => list.sort((a, b) => b.surface.length - a.surface.length));
  return { byHead, size: (surfaces || []).length, muted };
}

export function findEntities(
  text: string,
  matcher: DianjiEntityMatcher | null | undefined,
  books?: readonly DianjiEntitySourceBook[] | null,
  bounds?: readonly number[] | null,
): DianjiEntityHit[] {
  const s = `${text || ""}`;
  const out: DianjiEntityHit[] = [];
  if (!s) return out;
  const taken = new Uint8Array(s.length);
  const re = /《([^《》\n]{1,30})》/g;
  const crosses = (a: number, b: number) => (bounds || []).some((x) => x > a && x < b);
  const muted = matcher?.muted ?? new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    const inner = m[1].split(/[·・]/)[0].trim();
    if (!inner || muted.has(inner) || muted.has(m[1]) || crosses(m.index, m.index + m[0].length)) continue;
    const hit = (books || []).find((b) => bookCoreTitle(b.title) === bookCoreTitle(inner) || b.title === inner);
    out.push({
      start: m.index,
      end: m.index + m[0].length,
      ent: hit
        ? { kind: "book", id: `b:${hit.id}`, label: hit.title, sub: [hit.dynasty, hit.author].filter(Boolean).join(" · ") || "书库藏书", note: "", bookId: hit.id, surface: inner }
        : { kind: "book", id: `bx:${inner}`, label: inner, sub: "书库里没有这本", note: "", surface: inner },
    });
    for (let i = m.index; i < m.index + m[0].length; i += 1) taken[i] = 1;
  }
  if (matcher && matcher.size > 0) {
    for (let i = 0; i < s.length; i += 1) {
      if (taken[i]) continue;
      const list = matcher.byHead.get(s[i]);
      if (!list) continue;
      const hit = list.find((x) => {
        if (!s.startsWith(x.surface, i) || crosses(i, i + x.surface.length)) return false;
        for (let k = i; k < i + x.surface.length; k += 1) if (taken[k]) return false;
        return true;
      });
      if (hit) {
        out.push({ start: i, end: i + hit.surface.length, ent: hit });
        for (let k = i; k < i + hit.surface.length; k += 1) taken[k] = 1;
        i += hit.surface.length - 1;
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export function chapterEntities(
  texts: readonly string[],
  heads: readonly boolean[] | null | undefined,
  matcher: DianjiEntityMatcher | null | undefined,
  books?: readonly DianjiEntitySourceBook[] | null,
  bounds?: readonly (readonly number[])[] | null,
): DianjiEntityHit[][] {
  const seen = new Set<string>();
  return (texts || []).map((t, i) => {
    if (heads && heads[i]) { seen.clear(); return []; }
    return findEntities(t, matcher, books, bounds ? bounds[i] : null).filter((x) => {
      if (seen.has(x.ent.id)) return false;
      seen.add(x.ent.id);
      return true;
    });
  });
}
