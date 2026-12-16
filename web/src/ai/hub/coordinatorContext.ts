import { createContext, useContext } from "react";
import type { SubmitAgentTurnOptions } from "../agent/agentContextStore";
import type { AgentContextSnapshot, AgentConversationTurn, AgentTechniquePolicy } from "../agent/types";
import type { ChartAnchorRef } from "../provenanceContracts";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";

export interface AgentObservatoryCoordinator {
  snapshot: AgentContextSnapshot;
  activeStageChart: Chart | null;
  activeStageKind: string;
  stageModeRequest: { mode: "chart" | "overview" | "dial" | "dome"; token: number } | null;
  submitTurn: (
    options: Omit<SubmitAgentTurnOptions, "calculateChart" | "onProjection">,
  ) => Promise<AgentConversationTurn | null>;
  abortActiveTurn: () => void;
  resetConversation: () => void;
  setSelfProfile: (profile: UserProfile) => void;
  setPartnerProfile: (profile: UserProfile | null) => void;
  setTechniquePolicy: (policy: AgentTechniquePolicy) => void;
  dismissSwitchNotification: () => void;
  focusStageTarget: (target: { kind?: string; anchor?: ChartAnchorRef; switchToChart?: boolean }) => void;
  requestStageMode: (mode: "chart" | "overview" | "dial" | "dome") => void;
  selectedOverviewExtensions: readonly string[];
  toggleOverviewExtension: (techniqueKey: string) => Promise<void>;
  removeOverviewExtension: (techniqueKey: string) => void;
  hydrateOverviewTechnique: (techniqueKey: string) => Promise<void>;
  hydratingKeys: readonly string[];
  saveChartToArchive: (chart?: Chart | null) => void;
  openProfileModal: () => void;
  openFullStudio: (kind?: string, menuId?: string, subtabId?: string) => void;
}

const AgentObservatoryCoordinatorContext = createContext<AgentObservatoryCoordinator | null>(null);

export const AgentObservatoryCoordinatorProvider = AgentObservatoryCoordinatorContext.Provider;

export function useAgentObservatoryCoordinatorContext(): AgentObservatoryCoordinator | null {
  return useContext(AgentObservatoryCoordinatorContext);
}
