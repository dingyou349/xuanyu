import { useCallback, useEffect, useState } from "react";
import { getSession, getSessionGeneration } from "../api";
import type { WorkspaceChunkStatus } from "../components/WorkspaceChunk";
import { DIRECTION_TECHNIQUES } from "../direction/directionConstants";
import { temporaryDirectionSource, type TemporaryDirectionSource } from "../direction/temporaryDirectionSource";
import { useDirectionRadix } from "../direction/useDirectionRadix";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import type { UserProfile } from "../profile/profileManager";
import type { Route, RouteMode } from "../routes/appRoute";
import { loadWorkbenchView } from "../routes/workbenchSession";
import type { Chart } from "../types";

export interface UseAppDirectionStateArgs {
  initialRoute: Route;
  page: string;
  mode: RouteMode;
  aiUsesDirectionSource: boolean;
  activeProfile: UserProfile;
  profileIdentity: string;
  chart: Chart | null;
  chartProfileKey: string | null;
}

type DirectionChunkSnapshot = {
  status: WorkspaceChunkStatus;
  tab: string;
  profileKey: string;
  requestId: number;
  radixStatus: string;
};

export function useAppDirectionState({
  initialRoute,
  page,
  mode,
  aiUsesDirectionSource,
  activeProfile,
  profileIdentity,
  chart,
  chartProfileKey,
}: UseAppDirectionStateArgs) {
  const [directionSource, setDirectionSource] = useState<TemporaryDirectionSource | null>(() => {
    if (
      !initialRoute.viewId ||
      !(
        initialRoute.menu === "direction" ||
        initialRoute.mode === "direction" ||
        (initialRoute.page === "ai" && history.state?.aiUsesDirectionSource === true)
      )
    ) {
      return null;
    }
    return temporaryDirectionSource(
      loadWorkbenchView(initialRoute.viewId, getSession()?.user.id, getSessionGeneration()),
      initialRoute.viewId,
      profileIdentity,
    );
  });

  const [directionRecoveryRequired, setDirectionRecoveryRequired] = useState(() => {
    const isDirection =
      (initialRoute.page === "chart" && (initialRoute.menu === "direction" || initialRoute.mode === "direction")) ||
      (initialRoute.page === "ai" && history.state?.aiUsesDirectionSource === true);
    return Boolean(isDirection && initialRoute.viewId && !directionSource);
  });

  const [directionWorkspace, setDirectionWorkspace] = useState<DirectionChunkSnapshot | null>(null);
  const [directionTechnique, setDirectionTechnique] = useState<DirectionChunkSnapshot | null>(null);

  const [directionTab, setDirectionTab] = useState(() => {
    const isPhone =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 767px)").matches
        : false;
    try {
      const saved = sessionStorage.getItem("xuanyu.direction.currentTab");
      if (
        saved &&
        ((saved === "overview" && isPhone) || DIRECTION_TECHNIQUES.some((item) => item.key === saved))
      ) {
        return saved;
      }
    } catch {
      /* session storage is optional */
    }
    return isPhone ? "overview" : "primarydirect";
  });

  useEffect(() => {
    try {
      sessionStorage.setItem("xuanyu.direction.currentTab", directionTab);
    } catch {
      /* keep in-memory selection */
    }
  }, [directionTab]);

  const directionContext = (page === "chart" && mode === "direction") || (page === "ai" && aiUsesDirectionSource);
  const sourceForDirection = directionSource?.ownerKey === profileIdentity ? directionSource : null;
  const directionProfile = sourceForDirection?.profile ?? activeProfile;
  const directionRadix = useDirectionRadix({
    enabled: directionContext && !directionRecoveryRequired,
    profile: directionProfile,
    initialChart: sourceForDirection?.view.chart ?? chart,
    initialProfileKey: sourceForDirection ? profileKey(directionProfile) : chartProfileKey,
  });
  const directionCurrentChart = directionRecoveryRequired && directionContext ? null : directionRadix.chart;

  const setDirectionWorkspaceStatus = useCallback(
    (status: WorkspaceChunkStatus) => {
      setDirectionWorkspace({
        status,
        tab: directionTab,
        profileKey: directionRadix.profileKey,
        requestId: directionRadix.requestId,
        radixStatus: directionRadix.status,
      });
    },
    [directionTab, directionRadix.profileKey, directionRadix.requestId, directionRadix.status],
  );

  const setDirectionTechniqueStatus = useCallback(
    (status: WorkspaceChunkStatus) => {
      setDirectionTechnique({
        status,
        tab: directionTab,
        profileKey: directionRadix.profileKey,
        requestId: directionRadix.requestId,
        radixStatus: directionRadix.status,
      });
    },
    [directionTab, directionRadix.profileKey, directionRadix.requestId, directionRadix.status],
  );

  const directionStatusForCurrent = (state: DirectionChunkSnapshot | null): WorkspaceChunkStatus =>
    state?.tab === directionTab &&
    state.profileKey === directionRadix.profileKey &&
    state.requestId === directionRadix.requestId &&
    state.radixStatus === directionRadix.status
      ? state.status
      : "loading";

  const outerDirectionStatus = directionStatusForCurrent(directionWorkspace);
  const techniqueDirectionStatus = directionStatusForCurrent(directionTechnique);
  const directionWorkspaceStatus: WorkspaceChunkStatus =
    outerDirectionStatus === "error" || techniqueDirectionStatus === "error"
      ? "error"
      : outerDirectionStatus === "ready" && techniqueDirectionStatus === "ready"
        ? "ready"
        : "loading";

  return {
    directionSource,
    setDirectionSource,
    directionRecoveryRequired,
    setDirectionRecoveryRequired,
    directionTab,
    setDirectionTab,
    directionContext,
    sourceForDirection,
    directionProfile,
    directionRadix,
    directionCurrentChart,
    directionWorkspaceStatus,
    setDirectionWorkspaceStatus,
    setDirectionTechniqueStatus,
  };
}
