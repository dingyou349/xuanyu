import { queryOptions } from "@tanstack/react-query";
import { queryKeys } from "../platform/queryClient";
import { fetchDianjiBook, fetchDianjiChapter } from "./dianjiClient";
import type { DianjiBookDetail, DianjiChapterResponse, DianjiLayer } from "./dianjiTypes";

const DIANJI_STALE_MS = 10 * 60_000;

export function dianjiBookQueryOptions(bookId: string) {
  return queryOptions<DianjiBookDetail>({
    queryKey: queryKeys.dianji.book(bookId),
    enabled: Boolean(bookId),
    staleTime: DIANJI_STALE_MS,
    gcTime: 30 * 60_000,
    queryFn: () => fetchDianjiBook(bookId),
  });
}

export function dianjiChapterQueryOptions(bookId: string, chapter: number, layer: DianjiLayer) {
  return queryOptions<DianjiChapterResponse>({
    queryKey: queryKeys.dianji.chapter(bookId, chapter, layer),
    enabled: Boolean(bookId),
    staleTime: DIANJI_STALE_MS,
    gcTime: 30 * 60_000,
    queryFn: () => fetchDianjiChapter(bookId, chapter, layer),
  });
}
