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
 * Hierarchical TanStack Query keys shared across AI, Archive, and Dianji slices.
 */
export const queryKeys = {
  ai: {
    admission: (origin: number, userId: string | null, refresh: number) =>
      ["ai", "admission", origin, userId, refresh] as const,
    serverCatalog: (origin: number, userId: string | null, refresh: number) =>
      ["ai", "server-catalog", origin, userId, refresh] as const,
  },
  archive: {
    localList: (params: {
      search: string;
      view: "active" | "trash";
      tag: string;
      group: string;
      refresh: number;
    }) => ["archive", "local", params.view, params.search, params.tag, params.group, params.refresh] as const,
    cloudPage: (params: {
      userId: string;
      generation: number;
      refresh: number;
      offset: number;
      cursor?: string;
      retry: number;
    }) => ["archive", "cloud-page", params.userId, params.generation, params.refresh, params.offset, params.cursor, params.retry] as const,
  },
  dianji: {
    book: (bookId: string) => ["dianji", "book", bookId] as const,
    chapter: (bookId: string, chapter: number, layer: string) =>
      ["dianji", "chapter", bookId, chapter, layer] as const,
  },
} as const;
