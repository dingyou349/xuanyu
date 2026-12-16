import { blockLabel, blockPlain, displayNumbers, sourceText } from "../dianjiBlocks";
import type { DianjiCiteSource } from "../dianjiCite";
import { fetchDianjiChapter } from "../dianjiClient";
import { resolveAnchor, type DianjiNoteEntry } from "../dianjiNotesStore";
import type { DianjiBlock, DianjiBookDetail } from "../dianjiTypes";
import type { VerifyClaimEntry } from "../../verify/verifyStore";

const EMPTY_BLOCKS: DianjiBlock[] = [];
const CLAIM_INDEX = new WeakMap<readonly VerifyClaimEntry[], Map<string, VerifyClaimEntry[]>>();

export function claimIndexOf(list: readonly VerifyClaimEntry[]): Map<string, VerifyClaimEntry[]> {
  let idx = CLAIM_INDEX.get(list);
  if (!idx) {
    idx = new Map();
    for (const c of list) {
      const s = c?.source;
      const bookId = s?.sourceBookId || "";
      if (!bookId) continue;
      const k = `${bookId}|${s?.mine ? 1 : 0}|${s?.sourceChapter ?? 0}`;
      const arr = idx.get(k);
      if (arr) arr.push(c);
      else idx.set(k, [c]);
    }
    CLAIM_INDEX.set(list, idx);
  }
  return idx;
}

export const claimKeyOfNote = (n: DianjiNoteEntry): string => `${n.book}|${n.mine ? 1 : 0}|${n.chapter}`;

export function noteSourcePayload(n: DianjiNoteEntry, book: DianjiBookDetail | null) {
  return {
    sourceBookId: n.book,
    sourceBookTitle: n.title || book?.title || "",
    sourceChapter: n.chapter,
    sourceChapterTitle: n.chapterTitle || "",
    sourceParagraph: n.anchor?.para,
    sourceQuote: n.anchor?.exact || "",
    mine: Boolean(n.mine),
    page: n.page || "",
    anchor: n.anchor,
    bookCategory: book?.category || "",
  };
}

export interface ResolvedNotePassage {
  para: number;
  start: number;
  end: number;
  paragraph: string;
  texts: readonly string[];
  paraNo: number;
  label: string;
  labels: string[];
  head: string;
  chapterTitle: string;
}

export async function resolveNotePassage(args: {
  note: DianjiNoteEntry;
  isHere: boolean;
  book: DianjiBookDetail | null;
  chapterTitle: string;
  sourceTexts: readonly string[];
  blocks?: readonly DianjiBlock[];
  plainTexts: readonly string[];
}): Promise<ResolvedNotePassage | null> {
  const { note, isHere, book, chapterTitle, sourceTexts, blocks, plainTexts } = args;
  if (!note.anchor) return null;
  let bl: readonly DianjiBlock[];
  let texts: readonly string[];
  let plain: readonly string[];
  let ct = note.chapterTitle || "";
  if (isHere) {
    bl = blocks || EMPTY_BLOCKS;
    texts = sourceTexts;
    plain = plainTexts;
    ct = chapterTitle;
  } else {
    if (!book) throw new Error("chapter");
    let d;
    try {
      d = await fetchDianjiChapter(book.id, note.chapter, "reading");
    } catch (err) {
      const msg = err instanceof Error ? err.message : `${err ?? ""}`;
      throw new Error(/not_found/.test(msg) ? "gone" : "chapter");
    }
    bl = Array.isArray(d.blocks) ? d.blocks : EMPTY_BLOCKS;
    texts = bl.length ? bl.map(sourceText) : d.reading || [];
    plain = bl.length ? bl.map(blockPlain) : texts;
    if (d.title) ct = d.title;
  }
  const at = resolveAnchor(note.anchor, texts);
  if (!at || at.status === "lost") return null;
  const nums = bl.length ? displayNumbers(bl) : texts.map((_, i) => i + 1);
  const labels = bl.length ? bl.map((b, i) => blockLabel(b, nums[i])) : texts.map((_, i) => `第 ${i + 1} 段`);
  let headIdx = -1;
  bl.forEach((b, i) => {
    if (b.k === "h" && i <= at.para) headIdx = i;
  });
  return {
    para: at.para,
    start: at.start,
    end: at.end,
    paragraph: plain[at.para] || "",
    texts: plain,
    paraNo: nums[at.para] || 0,
    label: labels[at.para] || "",
    labels,
    head: headIdx >= 0 ? plain[headIdx] : "",
    chapterTitle: ct,
  };
}

export function buildNoteCiteSource(
  n: DianjiNoteEntry,
  book: DianjiBookDetail | null,
  passage: ResolvedNotePassage | null,
): DianjiCiteSource {
  return {
    title: n.title || book?.title || "",
    author: book?.author,
    dynasty: book?.dynasty,
    chapterTitle: passage?.chapterTitle || n.chapterTitle || "",
    head: passage?.head || "",
    edition: book?.edition,
    page: n.page || "",
    sourceName: book?.source?.name,
    license: book?.source?.license,
    url: book?.source?.url,
    mine: Boolean(n.mine),
  };
}
