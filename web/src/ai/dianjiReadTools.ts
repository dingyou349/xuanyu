import {
  dianjiErrorText,
  fetchDianjiBook,
  fetchDianjiCatalog,
  fetchDianjiChapter,
  searchDianji,
} from "../dianji/dianjiClient";
import { listDianjiMarks } from "../dianji/dianjiState";
import { computeParagraphPages, dianjiReadingStatusText, replaceGaiji } from "../dianji/dianjiText";
import type { DianjiBookSummary, DianjiSourceInfo } from "../dianji/dianjiTypes";
import { ensureScriptConverter, matchesUserQuery } from "../locale/scriptMode.js";
import { CLASSICS_READ_CHARS_MAX, type DianjiToolCall } from "./dianjiSchema";
import { limitEncodedToolContent, MAX_TOOL_OUTPUT_CHARS, pageOf } from "./readOnlyToolHelpers";
import type { ReadOnlyToolData } from "./readOnlyTools";

const CLASSICS_SEARCH_CANDIDATES = 200;

function bookCard(b: DianjiBookSummary) {
  return {
    id: b.id,
    title: b.title,
    author: b.author || "佚名",
    dynasty: b.dynasty || "",
    category: b.category,
    completeness: b.completenessLabel,
    chars: b.charCount,
    chapters: b.chapterCount,
  };
}

function sourceLine(s: DianjiSourceInfo | undefined): string {
  if (!s) return "";
  return `${s.name}${s.retrieved ? `（${s.retrieved} 取）` : ""} · ${s.license || "CC BY-SA 4.0"}`;
}

function encodeBounded(payload: unknown): string {
  return limitEncodedToolContent(JSON.stringify(payload), MAX_TOOL_OUTPUT_CHARS);
}

async function runListClassics(args: Extract<DianjiToolCall, { name: "list_classics" }>["args"]): Promise<ReadOnlyToolData> {
  const limit = args.limit ?? 60;
  if (args.bookId) {
    try {
      const d = await fetchDianjiBook(args.bookId);
      const page = pageOf(d.chapters || [], limit, args.offset ?? 0);
      return {
        tool: "list_classics",
        label: `典籍卷目 · 《${d.title}》`,
        content: encodeBounded({
          view: "book",
          book: {
            ...bookCard(d),
            edition: d.edition || "",
            editionNote: d.editionNote || "",
            caveats: d.caveats || [],
            source: sourceLine(d.source),
            sourceUrl: d.source?.url || "",
            punctuation: dianjiReadingStatusText(d.readingStatus, true),
            ...(d.figureCount ? { figures: `原书图 ${d.figureCount} 幅，本库保留图注` } : {}),
          },
          items: page.rows.map((c) => ({ chapter: c.idx, title: c.title, chars: c.charCount })),
          total: page.total,
          offset: page.offset,
          nextOffset: page.nextOffset,
        }),
      };
    } catch (err) {
      return {
        tool: "list_classics",
        label: "典籍卷目（未找到）",
        content: encodeBounded({
          ok: false,
          error: dianjiErrorText(err),
          hint: "书的 id 请用 list_classics 查询；卷号从 0 起。",
        }),
      };
    }
  }

  const view = args.view || "books";
  if (view === "marks") {
    const all = listDianjiMarks().filter((m) => !m.mine);
    const page = pageOf(all, limit, args.offset ?? 0);
    return {
      tool: "list_classics",
      label: `典籍摘句（${page.total} 条）`,
      content: encodeBounded({
        view,
        items: page.rows.map((m) => ({
          bookId: m.book,
          title: m.title,
          chapter: m.chapter,
          chapterTitle: m.chapterTitle || "",
          paragraph: m.paragraph,
          text: m.text,
          at: m.ts > 0 ? new Date(m.ts).toISOString() : "",
        })),
        total: page.total,
        offset: page.offset,
        nextOffset: page.nextOffset,
      }),
    };
  }

  const cat = await fetchDianjiCatalog();
  if (view === "categories") {
    return {
      tool: "list_classics",
      label: `典籍门类（${cat.categories.length} 类）`,
      content: encodeBounded({
        view,
        items: cat.categories.map((c) => ({ category: c.name, books: c.count })),
        total: cat.categories.length,
        offset: 0,
        nextOffset: null,
        totals: { books: cat.totals.books, chars: cat.totals.chars },
      }),
    };
  }

  try {
    await ensureScriptConverter();
  } catch {
    // Fallback to direct matching if script converter fails to load.
  }

  const wantCat = (args.category || "").trim();
  if (wantCat && !cat.categories.some((c) => c.name === wantCat)) {
    return {
      tool: "list_classics",
      label: "典籍书目（门类无效）",
      content: encodeBounded({
        ok: false,
        error: `没有「${wantCat}」这个门类`,
        hint: `可用门类：${cat.categories.map((c) => c.name).join("、")}`,
      }),
    };
  }
  const q = (args.query || "").trim();
  const rows = cat.books.filter((b) => {
    if (wantCat && b.category !== wantCat) return false;
    if (!q) return true;
    const hay = `${b.title} ${b.author || ""}`;
    try {
      return matchesUserQuery(hay, q, { ci: true, anyScript: true });
    } catch {
      return hay.toLowerCase().includes(q.toLowerCase());
    }
  });
  const page = pageOf(rows, limit, args.offset ?? 0);
  return {
    tool: "list_classics",
    label: `典籍书目（${page.total} 种）`,
    content: encodeBounded({
      view,
      items: page.rows.map(bookCard),
      total: page.total,
      offset: page.offset,
      nextOffset: page.nextOffset,
    }),
  };
}

async function runSearchClassics(
  args: Extract<DianjiToolCall, { name: "search_classics" }>["args"],
  signal?: AbortSignal,
): Promise<ReadOnlyToolData> {
  const limit = args.limit ?? 30;
  const perBook = args.perBook ?? 3;
  const ask = perBook >= limit ? limit : CLASSICS_SEARCH_CANDIDATES;
  const r = await searchDianji(
    {
      q: args.query,
      ...(args.also?.length ? { also: args.also } : {}),
      category: args.category,
      book: args.bookId,
      eras: args.eras,
      bodyOnly: Boolean(args.bodyOnly),
      sort: args.sort || "relevance",
      limit: ask,
      perBook,
    },
    signal,
  );
  const tidy = (t: string) => replaceGaiji(t).replace(/[\s\u3000]+/g, " ");
  const seenPerBook: Record<string, number> = {};
  const capped = (r.hits || [])
    .filter((h) => {
      seenPerBook[h.bookId] = (seenPerBook[h.bookId] || 0) + 1;
      return seenPerBook[h.bookId] <= perBook;
    })
    .slice(0, limit);

  const items = capped.map((h) => ({
    bookId: h.bookId,
    title: h.bookTitle,
    category: h.category,
    era: h.era,
    chapter: h.chapter,
    chapterTitle: h.chapterTitle || "",
    paragraph: h.paragraph,
    ...(h.head ? { section: h.head } : {}),
    ...(h.page ? { page: h.page } : {}),
    ...(h.inNote ? { inNote: true } : {}),
    ...(h.count > 1 ? { hitsInParagraph: h.count } : {}),
    text: `…${tidy(h.before)}【${h.match}】${tidy(h.after)}…`,
  }));

  const payload = {
    query: args.query,
    queries: r.queries || [args.query],
    ...(args.also?.length ? { also: args.also } : {}),
    totalHits: r.totalHits || 0,
    totalParagraphs: r.totalParas ?? items.length,
    bookHits: r.bookHits || 0,
    truncated: Boolean(r.truncated) || items.length < (r.totalParas ?? r.hits.length),
    books: (r.books || []).slice(0, 30).map((g) => ({
      bookId: g.id,
      title: g.title,
      category: g.category,
      hits: g.hits,
    })),
    items,
    ...(r.facets?.category?.length
      ? { byCategory: r.facets.category.map((x) => ({ category: x.name, paragraphs: x.count })) }
      : {}),
    ...(r.facets?.era?.length
      ? { byEra: r.facets.era.map((x) => ({ era: x.name, paragraphs: x.count })) }
      : {}),
    ...(!r.totalHits
      ? { hint: "没有命中：可换异体字或别称，或缩短为二三字词；查书名与作者请用 list_classics。" }
      : {}),
  };

  return {
    tool: "search_classics",
    label: `典籍检索「${args.query}」（${r.bookHits} 书 ${r.totalHits} 处）`,
    content: encodeBounded(payload),
  };
}

async function runReadClassic(args: Extract<DianjiToolCall, { name: "read_classic" }>["args"]): Promise<ReadOnlyToolData> {
  const idx = args.chapter ?? 0;
  const layer = args.layer === "base" ? "base" : "reading";
  let book;
  let ch;
  try {
    book = await fetchDianjiBook(args.bookId);
    ch = await fetchDianjiChapter(args.bookId, idx, layer);
  } catch (err) {
    return {
      tool: "read_classic",
      label: "读取典籍（失败）",
      content: encodeBounded({
        ok: false,
        error: dianjiErrorText(err),
        hint: "书的 id 请用 list_classics 查；卷号从 0 起。",
      }),
    };
  }

  if (book.layout === "scan") {
    return {
      tool: "read_classic",
      label: `《${book.title}》（影印本）`,
      content: encodeBounded({
        ok: false,
        error: `《${book.title}》仅有原书影印本（扫描件），正文尚未录入，没有可提取文字。`,
        hint: "请在「典籍」页面直接浏览影印页，或换用有文字的典籍。",
      }),
    };
  }

  const all = (layer === "base" ? ch.base : ch.reading) || [];
  const pages = layer === "reading" ? computeParagraphPages(ch.blocks, ch.firstPage, all.length) : [];
  const from = Math.max(0, args.paragraph ?? 0);
  if (from > 0 && from >= all.length) {
    return {
      tool: "read_classic",
      label: `《${book.title}》（段号越界）`,
      content: encodeBounded({
        ok: false,
        error: `这一卷只有 ${all.length} 段（段号 0 到 ${Math.max(0, all.length - 1)}）`,
        hint: "请将 paragraph 调整到有效范围内。",
      }),
    };
  }

  const maxChars = Math.min(args.maxChars ?? 5200, CLASSICS_READ_CHARS_MAX);
  const paragraphs: Array<{ n: number; text: string; page?: string; truncated?: boolean }> = [];
  let used = 0;
  let cut = false;
  let rare = false;

  for (let i = from; i < all.length; i += 1) {
    const text = replaceGaiji(all[i] || "");
    if (text.includes("〓")) rare = true;
    if (paragraphs.length > 0 && used + text.length > maxChars) break;
    if (paragraphs.length === 0 && text.length > maxChars) {
      paragraphs.push({ n: i, text: `${text.slice(0, maxChars)}…`, truncated: true });
      used = maxChars;
      cut = true;
      break;
    }
    paragraphs.push({ n: i, text, ...(pages[i] ? { page: pages[i] } : {}) });
    used += text.length;
  }

  const last = paragraphs.length ? paragraphs[paragraphs.length - 1].n : from - 1;
  const totalChapters = book.chapters?.length ?? 0;
  const who = [book.dynasty, book.author].filter(Boolean).join(" · ");
  const citation = `《${book.title}》${who ? ` ${who}` : ""} · ${ch.title || `第 ${idx + 1} 卷`} · 数字文本：${sourceLine(book.source)}`;

  return {
    tool: "read_classic",
    label: `《${book.title}》${ch.title || `第 ${idx + 1} 卷`} 第 ${from}–${last} 段`,
    content: encodeBounded({
      bookId: book.id,
      title: book.title,
      chapter: idx,
      chapterTitle: ch.title || "",
      chapters: totalChapters,
      layer,
      paragraphs,
      paragraphCount: all.length,
      ...(Array.isArray(ch.outline) && ch.outline.length
        ? { sections: ch.outline.slice(0, 120).map((h) => ({ title: h.t, paragraph: h.para, level: h.lv })) }
        : {}),
      nextParagraph: last + 1 < all.length ? last + 1 : null,
      nextChapter: idx + 1 < totalChapters ? idx + 1 : null,
      citation,
      ...(rare ? { rareChars: "〓 = 来源用编号替代的罕用字（原书有字，非缺文）" } : {}),
      ...(cut ? { note: `第 ${from} 段超过 ${maxChars} 字已截断` } : {}),
      ...(layer === "reading" && book.readingStatus === "machine-punctuated-initial"
        ? { punctuation: "本书阅读层句读由机器初步添加，逐字引述请用 layer=base 对照底本层。" }
        : {}),
    }),
  };
}

export async function readDianjiToolData(
  calls: readonly DianjiToolCall[],
  signal?: AbortSignal,
): Promise<ReadOnlyToolData[]> {
  const out: ReadOnlyToolData[] = [];
  for (const call of calls) {
    if (call.name === "list_classics") out.push(await runListClassics(call.args));
    else if (call.name === "search_classics") out.push(await runSearchClassics(call.args, signal));
    else if (call.name === "read_classic") out.push(await runReadClassic(call.args));
  }
  return out;
}
