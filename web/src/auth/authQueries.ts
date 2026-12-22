import { queryOptions } from "@tanstack/react-query";
import {
  getEmailAuthStatus,
  getOAuthStatus,
  logoutAllSessions,
  patchAccountAvatar,
  unlinkOAuthProvider,
  type AccountAvatarUpdate,
  type EmailAuthStatus,
  type OAuthIntent,
} from "../api";
import { useXuanyuMutation, useXuanyuQuery, useXuanyuQueryClient } from "../hooks/useXuanyuQuery";
import { clearPrivateQueryCache, queryKeys } from "../platform/queryClient";
import {
  listAccountSessions,
  revokeAccountSession,
  revokeOtherAccountSessions,
  updateAccountDisplayName,
  type ActiveDeviceSession,
} from "./accountSessionsApi";

export interface AccountSessionsResult {
  sessions: ActiveDeviceSession[];
  total: number;
}
import type { OAuthProviderName } from "./oauthProviders";
import { useAuthSession } from "./useAuthSession";

export function emailAuthStatusQueryOptions(authenticated: boolean, generation: number) {
  return queryOptions<EmailAuthStatus | null>({
    queryKey: queryKeys.auth.emailStatus(generation, authenticated),
    queryFn: async ({ signal }) => {
      try {
        return await getEmailAuthStatus(authenticated, signal);
      } catch {
        return null;
      }
    },
    staleTime: 30_000,
  });
}

export function accountSessionsQueryOptions(generation: number, userId: string | null) {
  return queryOptions<AccountSessionsResult>({
    queryKey: queryKeys.auth.sessions(generation, userId),
    queryFn: ({ signal }) => listAccountSessions(signal),
    staleTime: 15_000,
  });
}

export function oauthStatusQueryOptions(intent: OAuthIntent, generation: number) {
  return queryOptions({
    queryKey: queryKeys.auth.oauthStatus(generation, intent),
    queryFn: ({ signal }) => getOAuthStatus(intent, signal),
    staleTime: 30_000,
  });
}

export function useAccountSessionsQuery(enabled = true) {
  const { generation, userId, authenticated } = useAuthSession();
  return useXuanyuQuery({
    ...accountSessionsQueryOptions(generation, userId),
    enabled: enabled && authenticated,
  });
}

export function useRevokeAccountSessionMutation() {
  const queryClient = useXuanyuQueryClient();
  const { generation, userId } = useAuthSession();
  const sessionsKey = queryKeys.auth.sessions(generation, userId);

  return useXuanyuMutation<
    { revokedCurrent: boolean },
    Error,
    ActiveDeviceSession,
    { previous?: AccountSessionsResult }
  >({
    mutationFn: (item) => revokeAccountSession(item.id),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: sessionsKey });
      const previous = queryClient.getQueryData<AccountSessionsResult>(sessionsKey);
      if (previous) {
        const nextSessions = previous.sessions.filter((s) => s.id !== item.id);
        queryClient.setQueryData<AccountSessionsResult>(sessionsKey, {
          sessions: nextSessions,
          total: nextSessions.length,
        });
      }
      return { previous };
    },
    onError: (_err, _item, context) => {
      if (context?.previous) {
        queryClient.setQueryData(sessionsKey, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

export function useRevokeOtherSessionsMutation() {
  const queryClient = useXuanyuQueryClient();
  const { generation, userId } = useAuthSession();
  const sessionsKey = queryKeys.auth.sessions(generation, userId);

  return useXuanyuMutation<number, Error, void, { previous?: AccountSessionsResult }>({
    mutationFn: () => revokeOtherAccountSessions(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: sessionsKey });
      const previous = queryClient.getQueryData<AccountSessionsResult>(sessionsKey);
      if (previous) {
        const currentOnly = previous.sessions.filter((s) => s.current);
        queryClient.setQueryData<AccountSessionsResult>(sessionsKey, {
          sessions: currentOnly,
          total: currentOnly.length,
        });
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(sessionsKey, context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

export function useLogoutAllSessionsMutation() {
  const queryClient = useXuanyuQueryClient();
  return useXuanyuMutation({
    mutationFn: () => logoutAllSessions(),
    onSuccess: () => {
      clearPrivateQueryCache(queryClient);
    },
  });
}

export function useUpdateDisplayNameMutation() {
  const queryClient = useXuanyuQueryClient();
  return useXuanyuMutation({
    mutationFn: (displayName: string) => updateAccountDisplayName(displayName),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

export function useUpdateAvatarMutation() {
  const queryClient = useXuanyuQueryClient();
  return useXuanyuMutation({
    mutationFn: (payload: AccountAvatarUpdate) => patchAccountAvatar(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

export function useUnlinkOAuthMutation() {
  const queryClient = useXuanyuQueryClient();
  return useXuanyuMutation({
    mutationFn: ({ provider, currentPassword }: { provider: OAuthProviderName; currentPassword?: string }) =>
      unlinkOAuthProvider(provider, currentPassword),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}
