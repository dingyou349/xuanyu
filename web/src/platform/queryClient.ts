import { QueryClient, type DefaultOptions } from "@tanstack/react-query";

const DEFAULT_QUERY_OPTIONS: DefaultOptions = {
  queries: {
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  },
};

export function createAppQueryClient(overrides?: DefaultOptions): QueryClient {
  return new QueryClient({
    defaultOptions: {
      ...DEFAULT_QUERY_OPTIONS,
      ...overrides,
      queries: {
        ...DEFAULT_QUERY_OPTIONS.queries,
        ...overrides?.queries,
      },
      mutations: {
        ...DEFAULT_QUERY_OPTIONS.mutations,
        ...overrides?.mutations,
      },
    },
  });
}

export const appQueryClient = createAppQueryClient();

/**
 * Hierarchical TanStack Query keys shared across Auth, AI, Archive, Community,
 * Dianji, XuanShi, Profile, Lidian, and Direction slices.
 */
export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    emailStatus: (generation: number, authenticated: boolean) =>
      ["auth", "email-status", generation, authenticated] as const,
    sessions: (generation: number, userId: string | null) => ["auth", "sessions", generation, userId] as const,
    oauthStatus: (generation: number, intent: string) => ["auth", "oauth-status", generation, intent] as const,
    avatar: (generation: number, userId: string | null) => ["auth", "avatar", generation, userId] as const,
  },
  ai: {
    all: ["ai"] as const,
    admission: (origin: number, userId: string | null, refresh: number) =>
      ["ai", "admission", origin, userId, refresh] as const,
    serverCatalog: (origin: number, userId: string | null, refresh: number) =>
      ["ai", "server-catalog", origin, userId, refresh] as const,
  },
  archive: {
    localList: (params: { search: string; view: "active" | "trash"; tag: string; group: string; refresh: number }) =>
      ["archive", "local", params.view, params.search, params.tag, params.group, params.refresh] as const,
    cloudPage: (params: {
      userId: string;
      generation: number;
      refresh: number;
      offset: number;
      cursor?: string;
      retry: number;
    }) =>
      [
        "archive",
        "cloud-page",
        params.userId,
        params.generation,
        params.refresh,
        params.offset,
        params.cursor,
        params.retry,
      ] as const,
  },
  community: {
    all: ["community"] as const,
    feed: (params: { postType: string; technique: string; sort: string; query: string; scope: string }) =>
      ["community", "feed", params.postType, params.technique, params.sort, params.query, params.scope] as const,
    detail: (postId: string) => ["community", "detail", postId] as const,
    calibrationAll: ["community", "calibration"] as const,
    calibrationMine: (refreshToken = 0) => ["community", "calibration", "mine", refreshToken] as const,
    calibrationBoard: (limit: number, refreshToken = 0) =>
      ["community", "calibration", "board", limit, refreshToken] as const,
  },
  dianji: {
    book: (bookId: string) => ["dianji", "book", bookId] as const,
    chapter: (bookId: string, chapter: number, layer: string) => ["dianji", "chapter", bookId, chapter, layer] as const,
  },
  xuanshi: {
    all: ["xuanshi"] as const,
    eventsMeta: (tradition: string) => ["xuanshi", "events-meta", tradition] as const,
    eventsList: (params: {
      tradition?: string;
      dynasty?: string;
      history?: string;
      q?: string;
      page: number;
      pageSize: number;
    }) =>
      [
        "xuanshi",
        "events",
        params.tradition ?? "",
        params.dynasty ?? "",
        params.history ?? "",
        params.q ?? "",
        params.page,
        params.pageSize,
      ] as const,
    eventDetail: (eventId: string) => ["xuanshi", "event-detail", eventId] as const,
    celestialList: (params: {
      dynasty?: string;
      omen?: string;
      history?: string;
      source?: string;
      yearFrom?: string;
      yearTo?: string;
      crosswalk?: string;
      inChapter?: string;
      q?: string;
      page: number;
      pageSize: number;
    }) => ["xuanshi", "celestial", params] as const,
    celestialDetail: (eventId: string) => ["xuanshi", "celestial-detail", eventId] as const,
    figuresList: (params: { dynasty?: string; q?: string; page: number; pageSize: number }) =>
      ["xuanshi", "figures", params.dynasty ?? "", params.q ?? "", params.page, params.pageSize] as const,
    figureDetail: (slug: string) => ["xuanshi", "figure-detail", slug] as const,
  },
  profile: {
    all: ["profile"] as const,
    journalSync: (generation: number, userId: string | null) =>
      ["profile", "journal-sync", generation, userId] as const,
  },
  lidian: {
    all: ["lidian"] as const,
    dailyCuration: (dayKey: string) => ["lidian", "daily-curation", dayKey] as const,
  },
  direction: {
    all: ["direction"] as const,
    calc: (source: string | null, channel: string, key: string) =>
      ["direction", "calc", source ?? "none", channel, key] as const,
  },
} as const;

const PRIVATE_QUERY_PREFIXES: ReadonlyArray<readonly string[]> = [
  ["auth"],
  ["archive", "cloud-page"],
  ["ai"],
  ["profile"],
  ["community", "calibration"],
];

/**
 * Wipe all user-private cached query entries upon logout or cross-tab account switch.
 */
export function clearPrivateQueryCache(client: QueryClient = appQueryClient): void {
  for (const queryKey of PRIVATE_QUERY_PREFIXES) {
    client.removeQueries({ queryKey });
  }
}
