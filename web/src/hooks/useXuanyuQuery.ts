import { useContext, useState } from "react";
import {
  keepPreviousData,
  QueryClientContext,
  useInfiniteQuery,
  useMutation,
  useQuery,
  type DefaultError,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
  type UseInfiniteQueryOptions,
  type UseInfiniteQueryResult,
  type UseMutationOptions,
  type UseMutationResult,
  type UseQueryOptions,
  type UseQueryResult,
} from "@tanstack/react-query";
import { createAppQueryClient } from "../platform/queryClient";

export { keepPreviousData };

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

/**
 * Standard Xuanyu TanStack Mutation v5 hook bound to the active QueryClient.
 */
export function useXuanyuMutation<TData = unknown, TError = DefaultError, TVariables = void, TContext = unknown>(
  options: UseMutationOptions<TData, TError, TVariables, TContext>,
): UseMutationResult<TData, TError, TVariables, TContext> {
  const client = useXuanyuQueryClient();
  return useMutation(options, client);
}

/**
 * Standard Xuanyu TanStack Infinite Query v5 hook bound to the active QueryClient.
 */
export function useXuanyuInfiniteQuery<
  TQueryFnData,
  TError = DefaultError,
  TData = InfiniteData<TQueryFnData>,
  TQueryKey extends QueryKey = QueryKey,
  TPageParam = unknown,
>(
  options: UseInfiniteQueryOptions<TQueryFnData, TError, TData, TQueryKey, TPageParam>,
): UseInfiniteQueryResult<TData, TError> {
  const client = useXuanyuQueryClient();
  return useInfiniteQuery(options, client);
}
