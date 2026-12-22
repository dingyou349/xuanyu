import type { Chart } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import type { CustomApiConfig, ThinkingLevel } from "../../aiModelService";
import type { ModelRoute } from "../modelRouting";
import type { ChartAnchorRef } from "../provenanceContracts";

export type AgentIntentId =
  | "comprehensive_natal"
  | "annual_luck"
  | "career_wealth"
  | "relationship"
  | "divination"
  | "election"
  | "classical_study"
  | "general_guidance";

export type AgentServiceMode =
  | "multi_synthesis"
  | "instant_divination"
  | "election_scan"
  | "classical_study"
  | "guidance";

export interface RecommendedTechnique {
  key: string;
  label: string;
  reason: string;
  priority: 1 | 2 | 3;
  anchor?: ChartAnchorRef;
}

export interface AgentPlanRequest {
  query: string;
  hasSelfProfile: boolean;
  hasPartnerProfile: boolean;
  activeChartKind?: string;
  mountedTechniques?: string[];
  preferredMode?: "auto" | "custom";
}

export interface AgentPlanResponse {
  intent: AgentIntentId;
  intentLabel: string;
  serviceMode: AgentServiceMode;
  recommendedTechniques: RecommendedTechnique[];
  needsSelfBirth: boolean;
  needsPartnerBirth: boolean;
  needsInstantCase: boolean;
  primaryStageKind: string;
  followupHints: string[];
  source?: "server" | "local";
}

export type GroundedFactStatus = "computed" | "missing" | "unverified";

export interface GroundedFact {
  key: string;
  label: string;
  status: GroundedFactStatus;
  summary: string;
  detail?: string;
  sourceSignature: string;
  anchor?: ChartAnchorRef;
  techniqueKey?: string;
  kind?: string;
  menuId?: string;
  disclosure?: string;
}

export interface AgentStepTrace {
  id: string;
  phase: "planning" | "calculating" | "synthesizing" | "done" | "error";
  label: string;
  status: "pending" | "running" | "done" | "error";
  detail?: string;
  techniques?: string[];
}

export interface OrchestrationChartProjection {
  primaryChart: Chart | null;
  secondaryCharts: Record<string, Chart>;
  partnerChart?: Chart | null;
  primaryKind: string;
  primaryMenuId?: string;
  primarySubtabId?: string;
}

export interface ZeriScanWindowSummary {
  startDate: string;
  endDate: string;
  days: number;
  candidateCount: number;
  topPickDate?: string;
  topPickBadge?: string;
  eventLabel?: string;
}

export interface OrchestrationActionFlags {
  missingSelfProfile?: boolean;
  missingPartnerProfile?: boolean;
  usedDefaultLocation?: boolean;
  locationDisclosure?: string;
  zeriWindow?: ZeriScanWindowSummary;
}

export interface OrchestrationResult {
  plan: AgentPlanResponse;
  projection: OrchestrationChartProjection;
  groundedFacts: GroundedFact[];
  steps: AgentStepTrace[];
  actions: OrchestrationActionFlags;
  computedAt: number;
  subjectSignature: string;
}

export interface SynthesisBadge {
  key: string;
  label: string;
  status: GroundedFactStatus;
  kind?: string;
  sourceSignature?: string;
  anchor?: ChartAnchorRef;
}

export interface AgentActionChip {
  id: string;
  label: string;
  kind:
    | "focus_chart"
    | "select_partner"
    | "select_self"
    | "save_archive"
    | "open_zeri"
    | "cast_divination"
    | "configure_model";
  anchor?: ChartAnchorRef;
  targetKind?: string;
}

export interface SynthesisCard {
  id: string;
  title: string;
  summary: string;
  consensus: string[];
  divergence: string[];
  missing: string[];
  badges: SynthesisBadge[];
  actions: AgentActionChip[];
  kind?: string;
  isFallback?: boolean;
}

export interface SynthesisEnvelopeItem {
  id?: string;
  title?: string;
  summary?: string;
  consensus?: string[];
  divergence?: string[];
  missing?: string[];
  badges?: Array<{
    key?: string;
    label?: string;
    status?: GroundedFactStatus;
    kind?: string;
  }>;
  kind?: string;
}

export interface AgentTurnEnvelope {
  synthesis?: SynthesisEnvelopeItem[];
  followups?: string[];
}

export interface AgentTurnSubjectPayload {
  displayName: string;
  gender?: string;
  hasBirth: boolean;
  hasPartner: boolean;
  partnerLabel?: string;
  isSample?: boolean;
}

export interface AgentTurnContextPayload {
  intent: AgentIntentId;
  intentLabel: string;
  serviceMode: AgentServiceMode;
  primaryStageKind: string;
  subject?: AgentTurnSubjectPayload;
  groundedFacts: Array<{
    key: string;
    label: string;
    status: GroundedFactStatus;
    summary: string;
    sourceSignature?: string;
    kind?: string;
    menuId?: string;
  }>;
  requestedDimensions: string[];
}

export type AgentTurnExecutionMode = "server" | "custom" | "offline";

export interface AgentTurnPhaseEvent {
  type: "phase";
  phase: string;
  label: string;
}

export interface AgentTurnStreamCallbacks {
  onPhase?: (phase: AgentTurnPhaseEvent) => void;
  onChunk?: (visibleDelta: string, fullVisibleMarkdown: string, reasoningDelta?: string) => void;
  onSynthesis?: (cards: SynthesisCard[], fallbackUsed: boolean) => void;
  onFollowups?: (items: string[]) => void;
}

export interface AgentTurnRequestInput {
  query: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  orchestration: OrchestrationResult;
  selfProfile?: UserProfile | null;
  partnerProfile?: UserProfile | null;
  mode: AgentTurnExecutionMode;
  serverModel?: string;
  allowTrialModel?: boolean;
  trial?: { device: string; token?: string };
  customConfig?: CustomApiConfig;
  temperature?: number;
  topP?: number;
  thinkingLevel?: ThinkingLevel;
  routeOverride?: ModelRoute;
  systemPromptOverride?: string;
  extraSystemPrompt?: string;
  signal?: AbortSignal;
  callbacks?: AgentTurnStreamCallbacks;
}

export interface AgentTurnOutcome {
  markdown: string;
  reasoning?: string;
  synthesisCards: SynthesisCard[];
  followups: string[];
  fallbackUsed: boolean;
  partial: boolean;
  interruptedError?: string;
  mode: AgentTurnExecutionMode;
}

export type AgentTechniquePolicyMode = "auto" | "custom";

export interface AgentTechniquePolicy {
  mode: AgentTechniquePolicyMode;
  customKeys: string[];
}

export interface AgentConversationTurn {
  id: string;
  query: string;
  createdAt: number;
  status: "planning" | "calculating" | "streaming" | "done" | "partial" | "error" | "aborted";
  plan?: AgentPlanResponse;
  orchestration?: OrchestrationResult;
  markdown: string;
  reasoning?: string;
  synthesisCards: SynthesisCard[];
  followups: string[];
  fallbackUsed: boolean;
  errorMessage?: string;
  subjectSignature: string;
}

export interface SubmitAgentTurnOptions {
  query: string;
  mode: AgentTurnExecutionMode;
  activeChartKind?: string;
  serverModel?: string;
  allowTrialModel?: boolean;
  trial?: { device: string; token?: string };
  customConfig?: CustomApiConfig;
  temperature?: number;
  topP?: number;
  thinkingLevel?: ThinkingLevel;
  routeOverride?: ModelRoute;
  systemPromptOverride?: string;
  extraSystemPrompt?: string;
  historyOverride?: Array<{ role: "user" | "assistant"; content: string }>;
  preferRemotePlan?: boolean;
  calculateChart?: (
    kind: string,
    name: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
  ) => Promise<Chart>;
  onProjection?: (orchestration: OrchestrationResult) => void;
}

export interface AgentContextSnapshot {
  selfProfile: UserProfile | null;
  partnerProfile: UserProfile | null;
  techniquePolicy: AgentTechniquePolicy;
  turns: AgentConversationTurn[];
  activeTurnId: string | null;
  busy: boolean;
  orchestration: OrchestrationResult | null;
  switchNotification: string | null;
  subjectEpoch: number;
}
