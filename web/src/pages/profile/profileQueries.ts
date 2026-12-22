import { queryOptions } from "@tanstack/react-query";
import { useAuthSession } from "../../auth/useAuthSession";
import { cloudAccountEnabled, cloudArchivesEnabled } from "../../cloudCapabilities";
import { syncObservationJournalCloud, type JournalSyncStatus } from "../../companion/journalCloudSync";
import { useXuanyuMutation, useXuanyuQuery, useXuanyuQueryClient } from "../../hooks/useXuanyuQuery";
import { queryKeys } from "../../platform/queryClient";

export function journalCloudSyncQueryOptions(generation: number, userId: string | null) {
  return queryOptions<{ status: JournalSyncStatus }>({
    queryKey: queryKeys.profile.journalSync(generation, userId),
    queryFn: () => syncObservationJournalCloud(),
    staleTime: 60_000,
  });
}

export function useJournalCloudSyncQuery() {
  const { authenticated, generation, userId } = useAuthSession();
  return useXuanyuQuery({
    ...journalCloudSyncQueryOptions(generation, userId),
    enabled: authenticated && cloudAccountEnabled() && cloudArchivesEnabled(),
  });
}

export function useManualJournalSyncMutation() {
  const queryClient = useXuanyuQueryClient();
  const { generation, userId } = useAuthSession();
  return useXuanyuMutation<{ status: JournalSyncStatus }, Error, void>({
    mutationFn: () => syncObservationJournalCloud(),
    onSuccess: (res) => {
      queryClient.setQueryData(queryKeys.profile.journalSync(generation, userId), res);
    },
  });
}
