import {
  AiOutcomeUncertainError,
  type AiMode,
  type ChatMessage,
  type CustomApiConfig,
} from "../../aiModelService";
import { SUPPORTED_TECHNIQUES } from "../../aiTechniqueContext";
import type { Chart } from "../../types";
import type { AskMode } from "../AiAgentModeMenu";
import { buildMemoryDirective, loadAiMemory } from "../aiMemory";
import type { buildMaterialContext } from "../aiSendContext";
import { createAiWorkspaceId } from "../aiWorkspaceStore";
import { caseSourceFromChart, caseSourceFromTool, isSameCase, type CaseSource, type CaseTurn } from "../caseConversation";
import { BUILTIN_BRIEF_PROMPT } from "../commands";
import type { resolvePromptMentions } from "../composerMentions";
import type { ModelRoute } from "../modelRouting";
import { savedAgentSteps } from "../oracle/aiPanelHelpers";
import { loadPersonalStyle } from "../personalStyle";
import { composePersonalStyle, loadPersonalStyleLayers } from "../personalStyleLayers";

export type TurnInterruptionState = NonNullable<ChatMessage["interruption"]>["state"];

export interface RetryGuardInput {
  retryAnswer?: ChatMessage;
  retryUser?: ChatMessage;
  confirmedRetry?: string;
  question: string;
  hasActiveAnnual: boolean;
}

export type RetryGuardOutcome =
  | { ok: true }
  | { ok: false; error?: string };

/**
 * Pure retry guard checks executed before dispatching a stream turn.
 */
export function validateRetrySendGuard({
  retryAnswer,
  retryUser,
  confirmedRetry,
  question,
  hasActiveAnnual,
}: RetryGuardInput): RetryGuardOutcome {
  if (retryAnswer && (confirmedRetry !== retryAnswer.id || !retryUser || retryAnswer.interruption?.state === "uncertain")) {
    return { ok: false, error: "请核对发送预览并确认重试，或取消本轮重试。" };
  }
  if (confirmedRetry && (!retryAnswer || !retryUser)) return { ok: false };
  if (confirmedRetry && !question.trim()) return { ok: false };
  if (confirmedRetry && (question.trim() !== retryUser?.content || question.startsWith("/"))) {
    return { ok: false, error: "本轮重试沿用原问题。可取消重试后另发新问题。" };
  }
  if (confirmedRetry && retryAnswer?.interruption?.annualYear && !hasActiveAnnual) {
    return { ok: false, error: "请先重新准备该年的流年结果。" };
  }
  return { ok: true };
}

/**
 * Formats user text with resolved `@[...]` prompt mentions or falls back to brief command prompt.
 */
export function formatMentionFocusedPrompt(
  rawText: string,
  mentionResolution: ReturnType<typeof resolvePromptMentions> | null,
  isSlashCommand: boolean,
): string {
  if (isSlashCommand) return BUILTIN_BRIEF_PROMPT;
  if (!mentionResolution) return rawText.trim();
  const cleaned = mentionResolution.cleanedPrompt.trim();
  if (!mentionResolution.focusedSections.length) return cleaned;
  const focused = mentionResolution.focusedSections
    .map((item) =>
      item.excerpt
        ? `— ${item.techniqueLabel} / ${item.section}\n${item.excerpt}`
        : `— ${item.techniqueLabel} / ${item.section}`,
    )
    .join("\n\n");
  return `${cleaned}\n\n【本轮指定重点分段】\n${focused}`;
}

/**
 * Resolves the display/telemetry model identifier for a chat turn.
 */
export function resolveRequestedModelName(
  aiMode: AiMode,
  activeServerModel: string,
  finalRoute: ModelRoute | undefined,
  customConfig: Pick<CustomApiConfig, "model">,
): string {
  if (aiMode === "platform") return "本机规则引擎";
  if (aiMode === "server") return activeServerModel;
  return finalRoute?.model || customConfig.model?.trim() || "deepseek-chat";
}

/**
 * Maps stream abort/error conditions onto the canonical ChatMessage interruption state machine.
 */
export function resolveTurnInterruptionState(params: {
  error?: unknown;
  aborted: boolean;
  remotePending: boolean;
  stopped: boolean;
  partialText: string;
}): { uncertain: boolean; state: TurnInterruptionState } {
  const isUncertainErr = params.error instanceof AiOutcomeUncertainError;
  const uncertain = isUncertainErr || (params.aborted && params.remotePending);
  const errorName =
    params.error && typeof params.error === "object" && "name" in params.error
      ? String((params.error as { name?: unknown }).name ?? "")
      : "";
  const state: TurnInterruptionState = uncertain
    ? "uncertain"
    : params.stopped
      ? "stopped"
      : params.aborted || errorName === "AbortError"
        ? "invalidated"
        : params.partialText.trim()
          ? "partial"
          : "failed";
  return { uncertain, state };
}

/**
 * Pure helper recording mounted charts & techniques referenced by injected text into `caseTurn`.
 */
export function recordMountedCaseFromText(
  caseTurn: CaseTurn,
  text: string,
  params: {
    activeChart: Chart | null;
    partnerChart: Chart | null;
    mountedCase?: CaseSource;
    annualForSend: boolean;
    selectedTechniques: string[];
    techniqueSource?: { layers?: Array<{ key: string; title: string }> };
    techniquesUsed: string[];
  },
): boolean {
  if (!params.activeChart || !text.trim()) return false;
  const source = caseSourceFromChart(params.partnerChart);
  for (const item of [params.mountedCase, params.annualForSend ? undefined : source]) {
    if (item && caseTurn.sources.length < 2 && !caseTurn.sources.some((previous) => isSameCase(previous, item))) {
      caseTurn.sources.push(item);
    }
  }
  if (!params.annualForSend && params.mountedCase && source) caseTurn.paired = true;
  const keys = params.annualForSend
    ? ["bazi", "ziwei"].filter((_, index) => text.includes(index === 0 ? "【八字】\n" : "【紫微斗数】\n"))
    : (params.techniqueSource?.layers ?? [])
        .filter(
          (layer) =>
            params.selectedTechniques.includes(layer.key) &&
            text.includes(`【${layer.title}】\n`) &&
            params.techniquesUsed.includes(layer.title),
        )
        .map((layer) => layer.key);
  caseTurn.techniques = [...new Set([...caseTurn.techniques, ...keys])];
  return true;
}

/**
 * Applies a single Pi Agent tool completion payload onto `caseTurn` (sources + materialIds).
 */
export function applyToolDispatchToCaseTurn(
  caseTurn: CaseTurn,
  name: string,
  content: string,
  params: {
    planMaterialItems: ReturnType<typeof buildMaterialContext>["items"];
    recordMounted: (text: string) => boolean;
  },
): boolean {
  let usedChart = false;
  if (name === "get_current_context" || name === "calculate_technique") {
    usedChart = params.recordMounted(content);
  }
  if (name === "get_record_detail") {
    const item = caseSourceFromTool(content);
    if (item && caseTurn.sources.length < 2 && !caseTurn.sources.some((previous) => isSameCase(previous, item))) {
      caseTurn.sources.push(item);
    }
  }
  if (name === "read_enabled_materials") {
    caseTurn.materialIds.push(
      ...params.planMaterialItems
        .filter((item) => item.injectedChars > 0 && content.includes(`【本机资料 · ${item.name}】\n`))
        .map((item) => item.id),
    );
  }
  if (name === "search_materials") {
    try {
      const parsedResult: unknown = JSON.parse(content);
      const hits = (parsedResult as { hits?: { materialId?: unknown }[] } | null)?.hits;
      if (Array.isArray(hits)) {
        for (const hit of hits) {
          if (typeof hit.materialId === "string") caseTurn.materialIds.push(hit.materialId);
        }
      }
    } catch {
      /* A clipped or unavailable result has no material identity. */
    }
  }
  caseTurn.materialIds = [...new Set(caseTurn.materialIds)];
  return usedChart;
}

/**
 * Constructs a new outgoing user ChatMessage (or reuses `retryUser` on confirmed retry).
 */
export function buildUserTurnMessage(params: {
  retryUser?: ChatMessage;
  confirmedRetry?: string;
  textToSend: string;
  structuredMode: boolean;
  activeChart: Chart | null;
  partnerChart: Chart | null;
  annualForSend: boolean;
  sourceContextInjectionEnabled: boolean;
  now?: number;
  createId?: () => string;
}): ChatMessage {
  if (params.retryUser && params.confirmedRetry) return params.retryUser;
  return {
    id: (params.createId ?? (() => createAiWorkspaceId("message")))(),
    role: "user",
    content: params.textToSend,
    createdAt: params.now ?? Date.now(),
    ...(!params.structuredMode && params.activeChart && params.sourceContextInjectionEnabled
      ? {
          mountedSources: {
            self: params.activeChart.name || "本人",
            ...(!params.annualForSend && params.partnerChart ? { partner: params.partnerChart.name || "对方" } : {}),
          },
        }
      : {}),
  };
}

/**
 * Constructs the persisted assistant ChatMessage with evidence text, turnContext, and optional interruption metadata.
 */
export function buildAssistantTurnMessage(params: {
  answerId: string;
  content: string;
  reasoning?: string;
  modelInfo: ChatMessage["modelInfo"];
  steps: Parameters<typeof savedAgentSteps>[0];
  softwareHelp?: string;
  usedChart: boolean;
  activeChart: Chart | null;
  caseTurn: CaseTurn;
  annualYear?: number;
  userMsgId: string;
  piMode: AskMode;
  interruption?: TurnInterruptionState;
  errorDetail?: string;
  now?: number;
}): ChatMessage {
  return {
    id: params.answerId,
    role: "assistant",
    content: params.content,
    reasoning: params.reasoning || undefined,
    createdAt: params.now ?? Date.now(),
    modelInfo: params.modelInfo,
    agentSteps: savedAgentSteps(params.steps),
    turnContext: {
      kind: params.softwareHelp
        ? "software"
        : params.usedChart
          ? params.activeChart?.recordType === "case"
            ? "case"
            : "chart"
          : (params.caseTurn.sources[0]?.kind ?? "general"),
      techniques: params.caseTurn.techniques.map(
        (key) => SUPPORTED_TECHNIQUES.find((item) => item.key === key)?.name || key,
      ),
      ...(params.annualYear !== undefined ? { annualYear: params.annualYear } : {}),
    },
    ...(params.interruption
      ? {
          partial: true,
          ...(params.errorDetail ? { errorDetail: params.errorDetail.slice(0, 500) } : {}),
          interruption: {
            userId: params.userMsgId,
            state: params.interruption,
            askMode: params.piMode,
            ...(params.annualYear !== undefined ? { annualYear: params.annualYear } : {}),
          },
        }
      : {}),
  };
}

export function resolveLatestPersonalStyle(
  annualForSend: boolean,
  effectiveStyleContext: Parameters<typeof composePersonalStyle>[2],
  styleContext: Parameters<typeof composePersonalStyle>[2],
): string {
  const latestStyle = loadPersonalStyle();
  const latestLayers = loadPersonalStyleLayers();
  return latestStyle.enabled
    ? composePersonalStyle(
        latestStyle.text,
        latestLayers.valid ? latestLayers.layers : { bySubject: {}, byTechnique: {} },
        annualForSend ? effectiveStyleContext : styleContext,
      )
    : "";
}

export function resolveLatestMemoryDirective(
  memoryChartId: string,
  memoryChart: Chart | null,
  legacyLocalMemoryId: string,
): string {
  const latest = loadAiMemory();
  return latest.valid
    ? buildMemoryDirective(
        latest.state,
        memoryChartId,
        memoryChart?.recordType === "case" ? "case" : "chart",
        legacyLocalMemoryId,
      )
    : "";
}
