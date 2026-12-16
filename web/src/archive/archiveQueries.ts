import { queryOptions } from "@tanstack/react-query";
import { ApiError } from "../api";
import { queryKeys } from "../platform/queryClient";
import { loadCloudSummaryPage, type CloudSummaryPage } from "./cloudPagination";
import { archiveRepository } from "./repository";
import { archiveError } from "./SavePanel";
import type { ArchiveSummary } from "./types";
import { CLOUD_PAGE_SIZE, isCurrentCloudScope, type CloudScope } from "./panel/archivePanelUtils";

export function localArchiveListQueryOptions(params: {
  enabled: boolean;
  search: string;
  view: "active" | "trash";
  tag: string;
  group: string;
  refresh: number;
}) {
  const tag = params.tag.trim();
  const group = params.group.trim();
  return queryOptions<ArchiveSummary[]>({
    queryKey: queryKeys.archive.localList({
      search: params.search,
      view: params.view,
      tag,
      group,
      refresh: params.refresh,
    }),
    enabled: params.enabled,
    staleTime: 0,
    gcTime: 60_000,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const query =
        params.view === "trash" || tag || group
          ? {
              search: params.search,
              trash: params.view === "trash",
              ...(tag ? { tags: [tag] } : {}),
              ...(group ? { group } : {}),
            }
          : params.search;
      return archiveRepository.listLocal(query);
    },
  });
}

export function cloudArchivePageQueryOptions(params: {
  enabled: boolean;
  scope: CloudScope | null;
  refresh: number;
  offset: number;
  cursor?: string;
  retry: number;
}) {
  const userId = params.scope?.userId ?? "";
  const generation = params.scope?.generation ?? -1;
  return queryOptions<CloudSummaryPage>({
    queryKey: queryKeys.archive.cloudPage({
      userId,
      generation,
      refresh: params.refresh,
      offset: params.offset,
      cursor: params.cursor,
      retry: params.retry,
    }),
    enabled: params.enabled && Boolean(params.scope),
    staleTime: 0,
    gcTime: 60_000,
    queryFn: async ({ signal }) => {
      const scope = params.scope;
      if (!scope) return { rows: [] };
      const page = await loadCloudSummaryPage(params.offset, params.cursor, CLOUD_PAGE_SIZE, signal);
      if (!isCurrentCloudScope(scope)) {
        throw new DOMException("Stale cloud archive scope", "AbortError");
      }
      return page;
    },
  });
}

export function formatCloudArchiveError(failure: unknown): string {
  return failure instanceof ApiError && failure.status === 404
    ? "云端档案服务暂不可用，请稍后重试。"
    : archiveError(failure);
}
