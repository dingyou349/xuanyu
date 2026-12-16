import { useEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { useXuanyuQuery } from "../../hooks/useXuanyuQuery";
import type { LocalStorageMode } from "../../storage/serviceStorage";
import type { CalculationSummary, SavedCalculation, Session } from "../../types";
import {
  cloudArchivePageQueryOptions,
  formatCloudArchiveError,
  localArchiveListQueryOptions,
} from "../archiveQueries";
import { archiveKindLabel, type ArchiveSortKey } from "../archiveWorkspacePrefs";
import { caseMatchesOutcome, outcomeStatusOf, type OutcomeStatus } from "../caseOutcome";
import {
  getArchivePendingToken,
  getArchiveStorageMode,
  getArchiveStorageWarning,
} from "../repository";
import { archiveError } from "../SavePanel";
import type { ArchiveSummary } from "../types";
import {
  isCurrentCloudScope,
  LOCAL_RENDER_CHUNK,
  parseTimestamp,
  rowGroup,
  rowPinned,
  rowTags,
  sameScope,
  type ArchiveFacetCounts,
  type CloudListing,
  type CloudScope,
  type EditDraft,
} from "./archivePanelUtils";

export interface UseArchiveDataSourceArgs {
  session: Session | null;
  generation: number;
  showArchiveLocations: boolean;
  tab: "local" | "cloud";
  view: "active" | "trash";
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  tagFilter: string;
  groupFilter: string;
  kindFilter: string;
  outcomeFilter: OutcomeStatus | "";
  pinnedOnly: boolean;
  sortBy: ArchiveSortKey;
  refresh: number;
  setRefresh: Dispatch<SetStateAction<number>>;
  edit: EditDraft | null;
  setEdit: Dispatch<SetStateAction<EditDraft | null>>;
  setConflict: Dispatch<SetStateAction<SavedCalculation | null>>;
  setDeleting: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setError: Dispatch<SetStateAction<string>>;
  alive: MutableRefObject<boolean>;
}

/**
 * Owns local & cloud archive list queries (via TanStack Query v5), storage-mode bridge events,
 * session-generation invalidation, dynamic facet aggregation, and filtering/sorting.
 */
export function useArchiveDataSource({
  session,
  generation,
  showArchiveLocations,
  tab,
  view,
  search,
  setSearch,
  tagFilter,
  groupFilter,
  kindFilter,
  outcomeFilter,
  pinnedOnly,
  sortBy,
  refresh,
  setRefresh,
  edit,
  setEdit,
  setConflict,
  setDeleting,
  setNotice,
  setError,
  alive,
}: UseArchiveDataSourceArgs) {
  const [cloudAccumulated, setCloudAccumulated] = useState<{
    scope: CloudScope;
    refresh: number;
    rows: CalculationSummary[];
  } | null>(null);
  const [cloudPage, setCloudPage] = useState<{ scope: CloudScope; refresh: number; offset: number; cursor?: string } | null>(null);
  const [cloudRetry, setCloudRetry] = useState(0);
  const [visibleLimit, setVisibleLimit] = useState<number>(LOCAL_RENDER_CHUNK);
  const [storageMode, setStorageMode] = useState<LocalStorageMode>(getArchiveStorageMode);
  const [storageWarning, setStorageWarning] = useState<string | null>(getArchiveStorageWarning);
  const [browserBackupToken, setBrowserBackupToken] = useState<string | null>(null);
  const previousGeneration = useRef(generation);

  useEffect(() => {
    const mode = () => {
      setStorageMode(getArchiveStorageMode());
      setStorageWarning(getArchiveStorageWarning());
    };
    mode();
    const archiveModeChanged = () => {
      mode();
      setBrowserBackupToken(null);
    };
    const bridge = (event: Event) => {
      const detail = (event as CustomEvent<{ imported?: number; conflicts?: number; error?: string }>).detail;
      if (detail?.imported || detail?.conflicts) {
        setNotice(
          `已将 ${detail.imported ?? 0} 条浏览器档案迁入本机档案库${detail.conflicts ? `；${detail.conflicts} 条已有记录保留原本地版本` : ""}。`,
        );
      } else if (detail?.error) {
        setNotice(`浏览器档案迁入本机档案库失败：${detail.error}`);
      }
    };
    const otherTab = () => {
      if (getArchiveStorageMode() === "sqlite" && getArchivePendingToken()) {
        setStorageWarning("另一个标签页有待处理的浏览器档案修改；请重新加载后导出并核对。");
        setBrowserBackupToken(null);
      }
    };
    window.addEventListener("storage", otherTab);
    window.addEventListener("xuanyu:local-storage-mode", mode);
    window.addEventListener("xuanyu:archive-storage-mode", archiveModeChanged);
    window.addEventListener("xuanyu:archive-bridge", bridge);
    return () => {
      window.removeEventListener("storage", otherTab);
      window.removeEventListener("xuanyu:local-storage-mode", mode);
      window.removeEventListener("xuanyu:archive-storage-mode", archiveModeChanged);
      window.removeEventListener("xuanyu:archive-bridge", bridge);
    };
  }, [setNotice]);

  useEffect(() => {
    if (previousGeneration.current === generation) return;
    previousGeneration.current = generation;
    if (edit?.scope) {
      setEdit(null);
      setConflict(null);
    }
    if (tab === "cloud") setSearch("");
    setCloudAccumulated(null);
    setDeleting(null);
    setNotice("");
    setError("");
  }, [generation]);

  const localQuery = useXuanyuQuery(
    localArchiveListQueryOptions({
      enabled: tab === "local",
      search,
      view,
      tag: tagFilter,
      group: groupFilter,
      refresh,
    }),
  );

  useEffect(() => {
    if (tab !== "local") return;
    setError("");
  }, [tab, search, refresh, view, tagFilter, groupFilter, setError]);

  useEffect(() => {
    if (tab !== "local" || !alive.current || !localQuery.isError) return;
    setError(archiveError(localQuery.error));
  }, [tab, localQuery.isError, localQuery.error, alive, setError]);

  const activeCloudScope = useMemo<CloudScope | null>(
    () => (session?.user.id ? { userId: session.user.id, generation } : null),
    [session?.user.id, generation],
  );
  const cloudEnabled = Boolean(tab === "cloud" && activeCloudScope && showArchiveLocations);
  const activeCloudPage =
    activeCloudScope && cloudPage && cloudPage.refresh === refresh && sameScope(cloudPage.scope, activeCloudScope)
      ? cloudPage
      : null;
  const activeCloudOffset = activeCloudPage?.offset ?? 0;

  const cloudQuery = useXuanyuQuery(
    cloudArchivePageQueryOptions({
      enabled: cloudEnabled,
      scope: activeCloudScope,
      refresh,
      offset: activeCloudOffset,
      cursor: activeCloudPage?.cursor,
      retry: cloudRetry,
    }),
  );

  useEffect(() => {
    if (!cloudEnabled || !activeCloudScope || !cloudQuery.data) return;
    if (!isCurrentCloudScope(activeCloudScope)) return;
    const page = cloudQuery.data;
    setCloudAccumulated((previous) => {
      const keepPrev =
        activeCloudOffset > 0 && previous && sameScope(previous.scope, activeCloudScope) ? previous.rows : [];
      const rows = new Map(keepPrev.map((row) => [row.id, row]));
      for (const row of page.rows) rows.set(row.id, row);
      return {
        scope: activeCloudScope,
        refresh,
        rows: [...rows.values()],
      };
    });
  }, [cloudEnabled, activeCloudScope, activeCloudOffset, refresh, cloudQuery.data, cloudQuery.dataUpdatedAt]);

  useEffect(() => {
    if (!cloudEnabled) return;
    const reconnect = () => setRefresh((value) => value + 1);
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [cloudEnabled, setRefresh]);

  const retainedCloud =
    activeCloudScope && cloudAccumulated && sameScope(cloudAccumulated.scope, activeCloudScope)
      ? cloudAccumulated
      : null;

  const cloudListing = useMemo<CloudListing | null>(() => {
    if (!cloudEnabled || !activeCloudScope) return null;
    if (cloudQuery.isPending) {
      return { scope: activeCloudScope, rows: retainedCloud?.rows ?? [], phase: "loading" };
    }
    if (cloudQuery.isError) {
      return {
        scope: activeCloudScope,
        rows: retainedCloud?.rows ?? [],
        phase: "error",
        error: formatCloudArchiveError(cloudQuery.error),
      };
    }
    const merged = new Map(
      (activeCloudOffset > 0 && retainedCloud ? retainedCloud.rows : []).map((row) => [row.id, row]),
    );
    for (const row of cloudQuery.data?.rows ?? []) merged.set(row.id, row);
    return {
      scope: activeCloudScope,
      rows: [...merged.values()],
      phase: "ready",
      nextOffset: cloudQuery.data?.nextOffset,
      nextCursor: cloudQuery.data?.nextCursor,
    };
  }, [
    cloudEnabled,
    activeCloudScope,
    activeCloudOffset,
    cloudQuery.isPending,
    cloudQuery.isError,
    cloudQuery.error,
    cloudQuery.data,
    retainedCloud,
  ]);

  const cloudPhase = cloudListing?.phase ?? "loading";
  const local = localQuery.data ?? [];

  const baseRows =
    tab === "local"
      ? local
      : (cloudListing?.rows.filter((row) =>
          [row.name, row.notes ?? "", row.kind, archiveKindLabel(row.kind)].some((value) =>
            value.toLowerCase().includes(search.toLowerCase()),
          ),
        ) ?? []);

  const facetCounts = useMemo<ArchiveFacetCounts>(() => {
    const kinds = new Map<string, number>();
    const groups = new Map<string, number>();
    const tags = new Map<string, number>();
    let pinned = 0;
    let cases = 0;
    let pendingFollowup = 0;
    for (const row of baseRows) {
      kinds.set(row.kind, (kinds.get(row.kind) ?? 0) + 1);
      const g = rowGroup(row);
      if (g) groups.set(g, (groups.get(g) ?? 0) + 1);
      for (const t of rowTags(row)) tags.set(t, (tags.get(t) ?? 0) + 1);
      if (rowPinned(row)) pinned += 1;
      if (row.recordType === "case") {
        cases += 1;
        if (outcomeStatusOf(row) === "pending") pendingFollowup += 1;
      }
    }
    return {
      kinds: [...kinds.entries()].sort((a, b) => b[1] - a[1]),
      groups: [...groups.entries()].sort((a, b) => b[1] - a[1]),
      tags: [...tags.entries()].sort((a, b) => b[1] - a[1]),
      pinned,
      cases,
      pendingFollowup,
    };
  }, [baseRows]);

  const rows = useMemo(() => {
    let filtered: (ArchiveSummary | CalculationSummary)[] = baseRows;
    if (kindFilter) filtered = filtered.filter((row) => row.kind === kindFilter);
    if (outcomeFilter) filtered = filtered.filter((row) => caseMatchesOutcome(row, outcomeFilter));
    if (pinnedOnly) filtered = filtered.filter((row) => rowPinned(row));
    if (sortBy === "pinned") return filtered;
    return filtered.toSorted((a, b) => {
      if (sortBy === "updated") return parseTimestamp(b.updatedAt || b.createdAt) - parseTimestamp(a.updatedAt || a.createdAt);
      if (sortBy === "created") return parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt);
      return a.name.localeCompare(b.name, "zh-Hans-CN");
    });
  }, [baseRows, kindFilter, outcomeFilter, pinnedOnly, sortBy]);

  useEffect(() => {
    setVisibleLimit(LOCAL_RENDER_CHUNK);
  }, [tab, view, search, tagFilter, groupFilter, kindFilter, outcomeFilter, pinnedOnly, sortBy]);

  const renderedRows = tab === "local" ? rows.slice(0, visibleLimit) : rows;

  return {
    cloudListing,
    cloudPhase,
    setCloudPage,
    loadMoreCloud: () => {
      if (cloudListing?.nextOffset === undefined) return;
      const { scope, nextOffset: offset, nextCursor: cursor } = cloudListing;
      setCloudPage({ scope, refresh, offset, cursor });
    },
    setCloudRetry,
    baseRows,
    facetCounts,
    rows,
    renderedRows,
    setVisibleLimit,
    storageMode,
    storageWarning,
    browserBackupToken,
    setBrowserBackupToken,
  };
}
