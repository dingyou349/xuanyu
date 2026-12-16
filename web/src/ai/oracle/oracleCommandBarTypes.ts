import type { ReactNode, RefObject } from "react";
import type { AiMode, ThinkingLevel } from "../../aiModelService";
import type { ObservationPreferences } from "../../pages/home/observation/observationPrefs";
import type { Chart } from "../../types";
import type { AskMode } from "../AiAgentModeMenu";
import type { AiNoModelPreview } from "../AiChatStreamView";
import type { AiSendContextResult } from "../aiSendContext";
import type { CommandContext } from "../commandSupport";
import type { MentionSourceContext } from "../composerMentions";
import type { IntentTechniqueSuggestion } from "../intentTechniqueAdvisor";
import type { OracleAskPayload } from "../oracleBridge";
import type { PairSourceOption } from "../pairSources";
import type { ContextLayerSummary } from "../provenanceContracts";
import type { ModelReasoningSupport } from "../providerTelemetry";
import type {
  OracleContextMeterData,
  OracleQuotaMeterData,
} from "../stream/OracleCommandTelemetry";
import type { WenceTechniqueChipInfo } from "../wenceTechniquePresets";

export type { OracleContextMeterData, OracleQuotaMeterData };

export interface OracleLiveStreamStats {
  tokensPerSecond?: number;
  outputTokens?: number;
}

export interface OracleContextCapsulesMeta {
  /** 已注入本机资料份数 */
  materialCount?: number;
  /** 已确认记忆条数 */
  memoryCount?: number;
  /** 是否包含已确认记忆 */
  hasMemory?: boolean;
  /** 是否开启个人口径 */
  hasPersonalStyle?: boolean;
  /** 是否有此前对话压缩摘要 */
  hasSummary?: boolean;
  /** 已启用模版或组合指令份数 */
  promptCount?: number;
}

export interface OracleCommandBarProps {
  placement: "centered" | "docked";
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  question: string;
  onSetQuestion: (q: string) => void;
  onInputInteract?: () => void;
  isStreaming: boolean;
  isAutoCompacting?: boolean;
  onSend: () => void;
  onStopStream?: () => void;
  enterSends?: boolean;
  sendDisabled?: boolean;
  sendDisabledReason?: string;
  commandContext?: CommandContext;
  mentionContext?: MentionSourceContext;
  steering?: { pending: boolean; onSubmit: (text: string) => void };
  activeAnchor?: OracleAskPayload | null;
  onClearAnchor?: () => void;

  activeChart: Chart | null;
  partnerChart?: Chart | null;
  activeProfileName?: string;
  sourceLocked?: boolean;
  quickMounting?: boolean;
  mountChoices?: readonly PairSourceOption[];
  onQuickMountProfile: () => void;
  onSelectMountChoice?: (choiceKey: string) => void;
  onClearMount?: () => void;
  onOpenFullMountSheet: () => void;
  mountPreviewSlot?: ReactNode;

  selectedTechniques: readonly string[];
  techniqueChips: readonly WenceTechniqueChipInfo[];
  contextCalculating?: boolean;
  sourceContextEnabled?: boolean;
  onApplyPreset: (keys: readonly string[]) => void;
  onToggleTechnique: (key: string) => void;

  prefs: ObservationPreferences;
  onUpdatePrefs: (next: ObservationPreferences) => void;
  thinkingLevel: ThinkingLevel;
  thinkingAvailable: boolean;
  reasoningSupport?: ModelReasoningSupport | null;
  reasoningModel?: string;
  onThinkingChange: (level: ThinkingLevel) => void;

  aiMode: AiMode;
  engineLabel: string;
  askMode: AskMode;
  piToolsAvailable: boolean;
  onAskModeChange: (mode: AskMode) => void;
  onModeChange: (mode: AiMode) => void;
  onOpenCustomConfig: () => void;
  modelSelectorSlot?: ReactNode;
  contextMeter?: OracleContextMeterData | null;
  quotaMeter?: OracleQuotaMeterData | null;
  liveStreamStats?: OracleLiveStreamStats | null;
  activeContextLayers?: readonly ContextLayerSummary[];
  contextCapsules?: OracleContextCapsulesMeta | null;
  sendContext?: AiSendContextResult | null;
  onOpenContextInspector?: () => void;
  inspectorSamplingSummary?: string;
  intentSuggestion?: IntentTechniqueSuggestion | null;
  onAcceptIntentSuggestion?: (suggestion: IntentTechniqueSuggestion) => void;
  onDismissIntentSuggestion?: (suggestion: IntentTechniqueSuggestion) => void;
  intentAdvisorMode?: "suggest" | "auto" | "off";
  noModelPreview?: AiNoModelPreview | null;
}
