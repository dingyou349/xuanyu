import { DIANJI_ERAS } from "../dianji/dianjiText";
import { hasOnlyKeys, isIntIn, isOneOf, isSafeText, opt } from "./readOnlyToolHelpers";

export const DIANJI_TOOL_NAMES = ["list_classics", "search_classics", "read_classic"] as const;
export type DianjiToolName = (typeof DIANJI_TOOL_NAMES)[number];

export const CLASSICS_LIST_LIMIT_MAX = 120;
export const CLASSICS_SEARCH_LIMIT_MAX = 100;
export const CLASSICS_SEARCH_PER_BOOK_MAX = 50;
export const CLASSICS_SEARCH_ALSO_MAX = 4;
export const CLASSICS_READ_CHARS_MAX = 7800;

export interface ListClassicsArgs {
  view?: "books" | "categories" | "marks"; bookId?: string; category?: string; query?: string; limit?: number; offset?: number;
}
export interface SearchClassicsArgs {
  query: string; also?: string[]; category?: string; eras?: string[]; bookId?: string; bodyOnly?: boolean;
  sort?: "relevance" | "era" | "book"; limit?: number; perBook?: number;
}
export interface ReadClassicArgs {
  bookId: string; chapter?: number; paragraph?: number; layer?: "reading" | "base"; maxChars?: number;
}
export type DianjiToolCall =
  | { id: string; name: "list_classics"; args: ListClassicsArgs }
  | { id: string; name: "search_classics"; args: SearchClassicsArgs }
  | { id: string; name: "read_classic"; args: ReadClassicArgs };

export function isDianjiToolName(name: string): name is DianjiToolName { return isOneOf(name, DIANJI_TOOL_NAMES); }

export function parseDianjiToolCall(id: string, name: DianjiToolName, args: Record<string, unknown>): DianjiToolCall {
  if (name === "list_classics") {
    if (!hasOnlyKeys(args, ["view", "bookId", "category", "query", "limit", "offset"])
      || !opt(args.view, v => isOneOf(v, ["books", "categories", "marks"]))
      || !opt(args.bookId, v => isSafeText(v, 1, 80))
      || (args.category !== undefined && (typeof args.category !== "string" || args.category.length > 24))
      || (args.query !== undefined && (typeof args.query !== "string" || args.query.length > 40))
      || !opt(args.limit, v => isIntIn(v, 1, CLASSICS_LIST_LIMIT_MAX)) || !opt(args.offset, v => isIntIn(v, 0, 100_000))) {
      throw Error("典籍目录查询参数无效，本轮未执行。");
    }
    return {
      id, name: "list_classics",
      args: {
        ...(args.view ? { view: args.view as ListClassicsArgs["view"] } : {}),
        ...(typeof args.bookId === "string" ? { bookId: args.bookId.trim() } : {}),
        ...(typeof args.category === "string" ? { category: args.category.trim() } : {}),
        ...(typeof args.query === "string" ? { query: args.query.trim() } : {}),
        ...(typeof args.limit === "number" ? { limit: args.limit } : {}),
        ...(typeof args.offset === "number" ? { offset: args.offset } : {}),
      },
    };
  }
  if (name === "search_classics") {
    if (!hasOnlyKeys(args, ["query", "also", "category", "eras", "bookId", "bodyOnly", "sort", "limit", "perBook"])
      || !isSafeText(args.query, 1, 40)
      || (args.also !== undefined && (!Array.isArray(args.also) || args.also.length > CLASSICS_SEARCH_ALSO_MAX || args.also.some(w => !isSafeText(w, 1, 40))))
      || (args.category !== undefined && (typeof args.category !== "string" || args.category.length > 24))
      || !opt(args.bookId, v => isSafeText(v, 1, 80))
      || !opt(args.bodyOnly, v => typeof v === "boolean")
      || !opt(args.sort, v => isOneOf(v, ["relevance", "era", "book"]))
      || !opt(args.limit, v => isIntIn(v, 1, CLASSICS_SEARCH_LIMIT_MAX))
      || !opt(args.perBook, v => isIntIn(v, 1, CLASSICS_SEARCH_PER_BOOK_MAX))
      || (args.eras !== undefined && (!Array.isArray(args.eras) || args.eras.length > 7 || args.eras.some(e => !isOneOf(e, DIANJI_ERAS))))) {
      throw Error("典籍全文检索参数无效，本轮未执行。");
    }
    const cleanAlso = Array.isArray(args.also)
      ? (args.also as string[]).map(w => w.trim()).filter(Boolean)
      : [];
    return {
      id, name: "search_classics",
      args: {
        query: (args.query as string).trim(),
        ...(cleanAlso.length ? { also: cleanAlso } : {}),
        ...(typeof args.category === "string" && args.category.trim() ? { category: args.category.trim() } : {}),
        ...(Array.isArray(args.eras) && args.eras.length ? { eras: args.eras as string[] } : {}),
        ...(typeof args.bookId === "string" ? { bookId: args.bookId.trim() } : {}),
        ...(typeof args.bodyOnly === "boolean" ? { bodyOnly: args.bodyOnly } : {}),
        ...(args.sort ? { sort: args.sort as SearchClassicsArgs["sort"] } : {}),
        ...(typeof args.limit === "number" ? { limit: args.limit } : {}),
        ...(typeof args.perBook === "number" ? { perBook: args.perBook } : {}),
      },
    };
  }
  if (!hasOnlyKeys(args, ["bookId", "chapter", "paragraph", "layer", "maxChars"])
    || !isSafeText(args.bookId, 1, 80)
    || !opt(args.chapter, v => isIntIn(v, 0, 5000)) || !opt(args.paragraph, v => isIntIn(v, 0, 100_000))
    || !opt(args.layer, v => isOneOf(v, ["reading", "base"]))
    || !opt(args.maxChars, v => isIntIn(v, 200, CLASSICS_READ_CHARS_MAX))) {
    throw Error("典籍正文读取参数无效，本轮未执行。");
  }
  return {
    id, name: "read_classic",
    args: {
      bookId: (args.bookId as string).trim(),
      ...(typeof args.chapter === "number" ? { chapter: args.chapter } : {}),
      ...(typeof args.paragraph === "number" ? { paragraph: args.paragraph } : {}),
      ...(args.layer ? { layer: args.layer as ReadClassicArgs["layer"] } : {}),
      ...(typeof args.maxChars === "number" ? { maxChars: args.maxChars } : {}),
    },
  };
}
