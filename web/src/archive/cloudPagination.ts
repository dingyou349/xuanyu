import { api, getSessionGeneration, isSessionCurrent } from "../api";
import { throwIfAborted } from "../platform/abort";
import type { CalculationSummary } from "../types";
import { readCloudSummaries } from "./cloudDto";

const DEFAULT_PAGE_SIZE = 100;

export interface CloudSummaryPage {
  rows: ReturnType<typeof readCloudSummaries>;
  nextCursor?: string;
  nextOffset?: number;
}

export async function loadCloudSummaryPage(
  offset: number,
  cursor?: string,
  limit = DEFAULT_PAGE_SIZE,
  signal?: AbortSignal,
): Promise<CloudSummaryPage> {
  const position = cursor ? `cursor=${encodeURIComponent(cursor)}` : `offset=${offset}`;
  const query = !cursor && offset === 0 && limit === DEFAULT_PAGE_SIZE ? "" : `?limit=${limit}&${position}`;
  const raw = await api(`/charts/summaries${query}`, "GET", undefined, true, signal);
  const rows = readCloudSummaries(raw);
  const last = rows.at(-1);
  const nextCursor = last && "nextCursor" in last ? last.nextCursor : undefined;
  if (nextCursor !== undefined && (typeof nextCursor !== "string" || !nextCursor || nextCursor === cursor)) {
    throw new Error("云端档案列表返回异常，请重试。");
  }
  return {
    rows,
    nextCursor,
    // Old servers only support offset. Keep the running count for that fallback.
    nextOffset: rows.length === limit ? offset + rows.length : undefined,
  };
}

/** AI source pickers and approved archive tools need every page, including legacy accounts above the current quota. */
export async function loadAllCloudSummaries(signal?: AbortSignal): Promise<CalculationSummary[]> {
  const generation = getSessionGeneration();
  const summaries = new Map<string, CalculationSummary>();
  let offset = 0;
  let cursor: string | undefined;
  for (;;) {
    throwIfAborted(signal);
    const page = await loadCloudSummaryPage(offset, cursor, DEFAULT_PAGE_SIZE, signal);
    throwIfAborted(signal);
    if (!isSessionCurrent(generation)) throw new DOMException("会话已变化，请重新操作。", "AbortError");
    const priorCount = summaries.size;
    for (const row of page.rows) summaries.set(row.id, row);
    if (page.nextOffset === undefined) return [...summaries.values()];
    if (summaries.size === priorCount) throw new Error("云端档案列表返回异常，请重试。");
    offset = page.nextOffset;
    cursor = page.nextCursor;
  }
}
