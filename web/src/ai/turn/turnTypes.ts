import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from "react";
import type {
  AiMode,
  ChatMessage,
  ChatSampling,
  ChatSession,
  CustomApiConfig,
  CustomModelSelection,
  loadCustomApiProfiles,
} from "../../aiModelService";
import type { Chart, Session } from "../../types";
import type { PlanDataSource } from "../actionPlan";
import type { AskMode } from "../AiAgentModeMenu";
import type { ComparisonPlan, loadComparisonSettings } from "../aiComparison";
import type { AiConversationSync } from "../aiConversationSync";
import type { AiMemoryState, loadAiMemory } from "../aiMemory";
import type { TechniquePreviewLayer } from "../AiTechniqueSelector";
import type { composePersonalStyle } from "../personalStyleLayers";
import type { MountBudgetSource } from "../mountBudget";
import type { buildMaterialContext } from "../aiSendContext";
import type {
  AiAdvancedSettings,
  AiPromptTemplate,
  sanitizeAdvancedSettings,
} from "../aiWorkspaceStore";
import type { CaseSource } from "../caseConversation";
import type { CommandContext } from "../commandSupport";
import type { ModelRoute, ModelRoutes, ModelRouteSlot, readModelRouting } from "../modelRouting";
import type { resolveMountReferences } from "../mountReferences";
import type { AiWorkspaceTab } from "../oracle/aiPanelHelpers";
import type { OrchestrationCandidate } from "../orchestration";
import type { buildPairTechniqueContext } from "../pairContext";
import type { pairSourceOptions } from "../pairSources";
import type { UpstreamModelMetadata } from "../providerTelemetry";
import type { RelocationTarget } from "../RelocationTargetInput";
import type { SkillPack } from "../skillPacks";
import type { useAiPiTurn } from "../useAiPiTurn";
import type { CompactSummary } from "../utilityTasks";
import type { OracleAskPayload } from "../oracleBridge";
import type { PendingPlanState } from "../panel/useAiMultiTurnModes";

export interface PendingToolsState {
  goal: string;
  raw: string;
  source: PlanDataSource;
  signature: string;
  storageSnapshot: string;
  owner: string;
  generation: number;
  deniedTools: string[];
  model: string;
  mode: AiMode;
  config: CustomApiConfig;
  sampling: ChatSampling;
  route?: ModelRoute;
  contextBlocked: boolean;
  materialOptions: { enabled: boolean; budgetChars: number; maxMaterials: number };
}

export interface UseAiStreamTurnDeps {
  session?: Session | null;
  origin: number;
  currentChart?: Chart | null;
  activeChart: Chart | null;
  partnerChart: Chart | null;
  setActiveChart: Dispatch<SetStateAction<Chart | null>>;
  setPartnerChart: Dispatch<SetStateAction<Chart | null>>;
  calculationSelf: Chart | null;
  calculationPartner: Chart | null;
  requiredSourceSignature?: string;
  mountedCase?: CaseSource;
  localConversationScope: string;
  aiMode: AiMode;
  activeAskMode: AskMode;
  setAskMode: Dispatch<SetStateAction<AskMode>>;
  activeServerModel: string;
  serverModelUnavailable: boolean;
  serverModelUnavailableReason: string;
  trialActive: boolean;
  trialRequiresTurnstile?: boolean;
  trialTokenRef: MutableRefObject<string | null>;
  updateTrialToken: (value: string | null) => void;
  setTrialChallengeVersion: Dispatch<SetStateAction<number>>;
  providerRead: ReturnType<typeof loadCustomApiProfiles>;
  setProviderRead: Dispatch<SetStateAction<ReturnType<typeof loadCustomApiProfiles>>>;
  customConfig: CustomApiConfig;
  customSelection?: CustomModelSelection | null;
  customUnavailable: boolean;
  customUnavailableReason: string;
  modelRouting: ReturnType<typeof readModelRouting>;
  setModelRouting: Dispatch<SetStateAction<ReturnType<typeof readModelRouting>>>;
  configuredFinalRoute?: ModelRoute;
  modelLabel: (slot: ModelRouteSlot) => string;
  contextModel: string;
  activeModelMeta?: UpstreamModelMetadata;
  chatSampling: ChatSampling;
  advancedSettings: AiAdvancedSettings;
  safePlanSettings: ReturnType<typeof sanitizeAdvancedSettings>;
  comparisonSettings: ReturnType<typeof loadComparisonSettings>;
  comparisonSignature: string;
  selectedTechniques: string[];
  setSelectedTechniques: Dispatch<SetStateAction<string[]>>;
  techniqueSelection: string;
  techniqueContext: ReturnType<typeof buildPairTechniqueContext>;
  techniqueSource?: MountBudgetSource;
  previewLayers: TechniquePreviewLayer[];
  factsText: string;
  styleContext: Parameters<typeof composePersonalStyle>[2];
  effectiveStyleContext: Parameters<typeof composePersonalStyle>[2];
  personalizationDirective: string;
  memoryRead: ReturnType<typeof loadAiMemory>;
  memoryChartId: string;
  memoryChart: Chart | null;
  legacyLocalMemoryId: string;
  mutateMemory: (update: (current: AiMemoryState) => AiMemoryState) => boolean;
  mountedReferences: ReturnType<typeof resolveMountReferences>;
  mountReferenceIds: string[] | null;
  activeTemplate: AiPromptTemplate | null;
  bundlePrompt: { name: string; text: string } | null;
  sessionSystemPrompt: string;
  planDataSource: PlanDataSource;
  planMaterial: ReturnType<typeof buildMaterialContext>;
  planSignature: string;
  planAuthority: string;
  toolsSignature: string;
  piAuthority: string;
  piAuthorityRef: MutableRefObject<string>;
  piCurrentContextRef: MutableRefObject<string>;
  piScope: MutableRefObject<{ controller: AbortController; isCurrent: () => boolean; usesChart: boolean } | null>;
  piTurn: ReturnType<typeof useAiPiTurn>;
  commandContext: CommandContext & { skills: SkillPack[] };
  pairChoices: ReturnType<typeof pairSourceOptions>;
  pairCandidates: ReturnType<typeof pairSourceOptions>;
  relocationSelections: Partial<Record<"self" | "partner", { owner: string; target: RelocationTarget | null }>>;
  relocationDraftDirty: boolean;
  pairContextBlocked: boolean;
  contextBlocked: boolean;
  mountLoading: boolean;
  busy: boolean;
  pairCommandLoading: boolean;
  setPairCommandLoading: Dispatch<SetStateAction<boolean>>;
  setPendingPairCommand: Dispatch<
    SetStateAction<{ token: number; prompt: string; source: string; signature: string; chatId: string | null } | null>
  >;
  pairCommandEpoch: MutableRefObject<number>;
  pairLookup: MutableRefObject<{ question: string; source: string; techniques: string; chatId: string | null } | null>;
  pairLatest: MutableRefObject<{ question: string; source: string; techniques: string; chatId: string | null }>;
  annualLoading: boolean;
  setAnnualLoading: Dispatch<SetStateAction<boolean>>;
  activeAnnual: { token: number; prompt: string; source: string; chatId: string | null; text: string; year: number; auto: boolean } | null;
  setAnnualTurn: Dispatch<
    SetStateAction<{ token: number; prompt: string; source: string; chatId: string | null; text: string; year: number; auto: boolean } | null>
  >;
  annualEpoch: MutableRefObject<number>;
  annualLookup: MutableRefObject<{ question: string; source: string; chatId: string | null; controller: AbortController } | null>;
  skillSource: string;
  skillSourceFor: (self: Chart | null | undefined, partner: Chart | null | undefined) => string;
  pendingSkill: { name: string; text: string; source: string } | null;
  setPendingSkill: Dispatch<SetStateAction<{ name: string; text: string; source: string } | null>>;
  pendingComparison: { plans: ComparisonPlan[]; signature: string } | null;
  setPendingComparison: Dispatch<SetStateAction<{ plans: ComparisonPlan[]; signature: string } | null>>;
  pendingOrchestration: { candidates: OrchestrationCandidate[]; unavailable: string[]; signature: string } | null;
  setPendingOrchestration: Dispatch<
    SetStateAction<{ candidates: OrchestrationCandidate[]; unavailable: string[]; signature: string } | null>
  >;
  pendingPlan: PendingPlanState | null;
  setPendingPlan: Dispatch<SetStateAction<PendingPlanState | null>>;
  setPendingTools: Dispatch<SetStateAction<PendingToolsState | null>>;
  getOrchestrationSelection: () => { candidates: OrchestrationCandidate[]; unavailable: string[] };
  orchestrationSignature: (selection: { candidates: OrchestrationCandidate[]; unavailable: string[] }) => string;
  planScopeCurrent: (
    scope: Pick<PendingPlanState, "signature" | "authority" | "storageSnapshot" | "archiveVersion">,
    executionId?: string,
  ) => boolean;
  openingVisible: boolean;
  openingContextOff: boolean;
  openingChart: Chart | null;
  canFindOpeningCase: boolean;
  openingHelp?: string;
  setOpeningHelpDraft: Dispatch<SetStateAction<{ prompt: string; help: string } | null>>;
  openingClickScope: string;
  openingClickScopeRef: MutableRefObject<string>;
  suggestOpeningSource: () => void;
  composerInput: RefObject<HTMLTextAreaElement | null>;
  question: string;
  setQuestion: Dispatch<SetStateAction<string>>;
  outgoingQuestion: string;
  retryAnswer?: ChatMessage;
  retryUser?: ChatMessage;
  retryHistory: ChatMessage[] | null;
  setRetryAnswerId: Dispatch<SetStateAction<string | null>>;
  chatMessages: ChatMessage[];
  setChatMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  conversationMessages: ChatMessage[];
  validCompact: CompactSummary | null;
  setCompact: Dispatch<SetStateAction<CompactSummary | null>>;
  activeChatId: string | null;
  activeChatIdRef: MutableRefObject<string | null>;
  selectChatId: (id: string | null) => void;
  persistConversation: (id: string, messages: ChatMessage[], summary: CompactSummary | null, includeMountedChart?: boolean) => void;
  conversationForks: MutableRefObject<Map<string, string>>;
  conversationSync: AiConversationSync | null;
  setLocalSessions: Dispatch<SetStateAction<ChatSession[]>>;
  isStreaming: boolean;
  setIsStreaming: Dispatch<SetStateAction<boolean>>;
  setIsAutoCompacting?: Dispatch<SetStateAction<boolean>>;
  setStreamingText: Dispatch<SetStateAction<string>>;
  setStreamingReasoning: Dispatch<SetStateAction<string>>;
  onStreamMetaChange?: (meta: {
    startedAt: number;
    firstTokenAt?: number;
    modelInfo: ChatMessage["modelInfo"];
  } | null) => void;
  streamAbortRef: MutableRefObject<AbortController | null>;
  stopChatTurn: MutableRefObject<(() => void) | null>;
  setUnsentSteering: Dispatch<SetStateAction<string[]>>;
  setError: Dispatch<SetStateAction<string>>;
  setTurnError: Dispatch<SetStateAction<string>>;
  setServerUncertainty: Dispatch<SetStateAction<string>>;
  setLayerNotice: Dispatch<SetStateAction<string>>;
  setModelRouteNotice: Dispatch<SetStateAction<string>>;
  setCommandHelp: Dispatch<SetStateAction<string | null>>;
  setShowConversationStatus: Dispatch<SetStateAction<boolean>>;
  setIsDoctorOpen: Dispatch<SetStateAction<boolean>>;
  setIsTaskCenterOpen: Dispatch<SetStateAction<boolean>>;
  setGoalCommand: Dispatch<SetStateAction<{ text: string; raw: string; chatId: string | null } | null>>;
  setIsResumeOpen: Dispatch<SetStateAction<boolean>>;
  setSideQuestion: Dispatch<SetStateAction<string | null>>;
  setInitDraft: Dispatch<SetStateAction<string>>;
  setWorkspaceTab: Dispatch<SetStateAction<AiWorkspaceTab>>;
  startComparison: (
    plans: ComparisonPlan[],
    questionText: string,
    conversationId: string,
    previous: ChatMessage[],
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
    controller: AbortController,
  ) => void;
  startOrchestration: (
    candidates: OrchestrationCandidate[],
    questionText: string,
    conversationId: string,
    previous: ChatMessage[],
    controller: AbortController,
    routes?: ModelRoutes,
  ) => void;
  reviewAnswer: (messageId: string) => boolean;
  branchConversation: (messageId: string) => boolean;
  /** Active "✦ 追问此象" anchor preserved until turn commit so originAnchor is recorded in provenance. */
  activeOracleAnchor?: OracleAskPayload | null;
  clearActiveOracleAnchor?: () => void;
  isCurrent: () => boolean;
}
