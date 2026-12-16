import { getSessionGeneration } from "../../api";
import { streamChatCompletion, type CustomApiConfig } from "../../aiModelService";
import type { PlanDataSource, PlanToolData, ReadOnlyPlan } from "../actionPlan";
import { loadAdvancedSettings, loadMaterials, type AiAdvancedSettings } from "../aiWorkspaceStore";
import type { ComplexPlanChoice, ComplexPlanSource } from "../complexPlan";
import { goalTaskStore } from "../goalTaskStore";
import { readMaterialToolData } from "../materialReadTools";
import { readModelRouting } from "../modelRouting";
import { loadApprovedRecordTools, readToolStorageSnapshot } from "../oracle/aiPanelHelpers";
import type { ReadOnlyToolCall } from "../readOnlyTools";
import { scheduledTaskStore } from "../scheduledTaskStore";
import { subjectFactsSendText } from "../subjectFacts";
import { readTaskToolData } from "../taskReadTools";
import type { createTurnEvidence, TurnEvidenceEntry } from "../turnEvidence";
import { getStoredAiMode, getStoredCustomConfig, resolveDefaultAiMode } from "../../aiModelService";
import type { Chart } from "../../types";

export interface PendingHubPlan {
  goal: string;
  rawText: string;
  plan: ReadOnlyPlan;
  data: PlanToolData[];
  storageSnapshot: string;
  archiveVersion: string;
  thinkingLevel: string;
  modelLabel: string;
  materialText: string;
  factsText: string;
  chatId: string | null;
  complex?: {
    source: ComplexPlanSource;
    choice: ComplexPlanChoice;
    prepared: boolean;
    error: string;
  } | null;
}

export interface ActivePlanExec {
  controller: AbortController;
  userText: string;
  getPartial: () => string;
  evidence: ReturnType<typeof createTurnEvidence>;
  entries: TurnEvidenceEntry[];
  finalized: boolean;
}

export interface PendingHubTools {
  goal: string;
  rawText: string;
  source: PlanDataSource;
  storageSnapshot: string;
  owner: string;
  model: string;
  materialText: string;
  factsText: string;
  thinkingLevel: string;
  contextBlocked: boolean;
  materialBudgetChars: number;
  materialEnabled: boolean;
  maxMaterials: number;
  reviewToolResults: boolean;
  deniedTools: string[];
}

export function isPlanToolsScopeCurrent(
  snap: { storageSnapshot: string; thinkingLevel: string; materialText: string; factsText: string },
  current: {
    signedIn: boolean;
    aiMode: "custom" | "server";
    customConfig: CustomApiConfig;
    currentChart: Chart | null | undefined;
    partnerChart: Chart | null | undefined;
  },
): boolean {
  const latestStorage = readToolStorageSnapshot();
  const latestSettings = loadAdvancedSettings();
  const latestRouting = readModelRouting();
  const latestCustom = getStoredCustomConfig();
  const latestMode = getStoredAiMode(resolveDefaultAiMode(current.signedIn));
  if (latestStorage === null || latestStorage !== snap.storageSnapshot) return false;
  if (latestMode !== current.aiMode) return false;
  if (latestSettings.thinkingLevel !== snap.thinkingLevel) return false;
  if (!latestRouting.valid) return false;
  if (subjectFactsSendText(current.currentChart, current.partnerChart) !== snap.factsText) return false;
  if (current.aiMode === "custom" && JSON.stringify(latestCustom) !== JSON.stringify(current.customConfig)) return false;
  return true;
}

export function buildToolsDialogProps(params: {
  pendingTools: PendingHubTools;
  aiMode: "custom" | "server";
  serverModel: string;
  customConfig: CustomApiConfig;
  advancedSettings: AiAdvancedSettings;
  isCurrent: () => boolean;
  onComplete: (answerText: string) => void;
  onClose: () => void;
}) {
  const { pendingTools } = params;
  return {
    goal: pendingTools.goal,
    source: pendingTools.source,
    model: pendingTools.model,
    contextBlocked: pendingTools.contextBlocked,
    materialBudgetChars: pendingTools.materialBudgetChars,
    reviewToolResults: pendingTools.reviewToolResults,
    denyTool: (name: string) => pendingTools.deniedTools.includes(name),
    isCurrent: params.isCurrent,
    request: async (
      messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
      signal: AbortSignal,
      onChunk: (delta: string) => void,
    ) =>
      streamChatCompletion({
        mode: params.aiMode === "custom" ? "custom" : "server",
        serverModel: params.serverModel || undefined,
        customConfig: params.aiMode === "custom" ? params.customConfig : undefined,
        task: "final",
        sampling: {
          temperature: params.advancedSettings.temperature ?? null,
          topP: params.advancedSettings.topP ?? null,
          thinkingLevel: params.advancedSettings.thinkingLevel,
        },
        messages,
        signal,
        onChunk: (delta) => onChunk(delta),
      }),
    loadMaterialData: async (calls: ReadOnlyToolCall[], previousChars: number) =>
      readMaterialToolData(
        calls,
        loadMaterials(),
        { enabled: pendingTools.materialEnabled, budgetChars: pendingTools.materialBudgetChars, maxMaterials: pendingTools.maxMaterials },
        previousChars,
      ),
    loadRecordData: async (calls: ReadOnlyToolCall[], approvedIds: string[], signal: AbortSignal) =>
      loadApprovedRecordTools(calls, approvedIds, pendingTools.owner, params.isCurrent, signal),
    loadTaskData: async (calls: ReadOnlyToolCall[], approvedIds: string[]) => {
      void getSessionGeneration();
      return readTaskToolData(
        calls,
        pendingTools.owner,
        { listGoals: (o) => goalTaskStore.list(o), listScheduled: (o) => scheduledTaskStore.list(o) },
        approvedIds,
      );
    },
    onComplete: params.onComplete,
    onClose: params.onClose,
  };
}
