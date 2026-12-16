import { useContext, useState } from "react";
import {
  QueryClientContext,
  useQuery,
  type DefaultError,
  type QueryClient,
  type QueryKey,
  type UseQueryOptions,
  type UseQueryResult,
} from "@tanstack/react-query";
import { createAppQueryClient } from "../platform/queryClient";

/**
 * Returns the nearest QueryClientProvider client in production, or an isolated
 * per-component ephemeral QueryClient when a component is rendered standalone
 * in unit tests without a provider wrapper.
 */
export function useXuanyuQueryClient(): QueryClient {
  const provided = useContext(QueryClientContext);
  const [fallback] = useState<QueryClient | null>(() =>
    provided ? null : createAppQueryClient({ queries: { retry: false, staleTime: 0, gcTime: 0 } }),
  );
  return provided ?? fallback!;
}

/**
 * Standard Xuanyu TanStack Query v5 hook with automatic standalone-test fallback.
 */
export function useXuanyuQuery<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(options: UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>): UseQueryResult<TData, TError> {
  const client = useXuanyuQueryClient();
  return useQuery(options, client);
}
