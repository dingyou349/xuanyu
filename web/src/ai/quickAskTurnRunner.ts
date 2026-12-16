import {
  getChatSessions,
  upsertChatSession,
  type AiMode,
  type ChatMessage,
  type ChatSession,
} from "../aiModelService";
import type { Chart } from "../types";
import { buildAiSendContext, type AiSendContextResult } from "./aiSendContext";
import { createAiWorkspaceId, loadAdvancedSettings, type AiAdvancedSettings } from "./aiWorkspaceStore";
import {
  filterQuickAskSnapshots,
  resolveQuickAskTechniques,
} from "./quickAskHelpers";
import { buildTurnProvenanceRecord } from "./oracle/aiPanelHelpers";
import { buildPairTechniqueContext, buildSingleTechniqueContext } from "./pairContext";
import { collectAiSnapshots, renderAiSnapshots } from "./snapshotRegistry";
import {
  addEvidenceGuide,
  createTurnEvidence,
  saveTurnEvidence,
  saveTurnEvidenceBundle,
} from "./turnEvidence";

export function findBoundQuickAskSession(sourceSignature: string | undefined): ChatSession | null {
  if (!sourceSignature) return null;
  return (
    getChatSessions().find(
      (item) => !item.archived && item.sourceSignature === sourceSignature,
    ) ?? null
  );
}

export interface PreparedQuickAskTurn {
  resolvedSessionId: string;
  existingSession: ChatSession | undefined;
  techniqueKeys: string[];
  chartInfo: ChatSession["chartInfo"];
  missingTechniques: string[] | undefined;
  settings: AiAdvancedSettings;
  sendContext: AiSendContextResult;
  evidence: ReturnType<typeof createTurnEvidence>;
  messagesPayload: ReturnType<typeof addEvidenceGuide>;
}

export function prepareQuickAskTurn(args: {
  text: string;
  activeChatId: string | null;
  currentChart: Chart | null;
  effectivePartnerChart: Chart | null;
  technique?: string;
  contextLabel: string;
  badgeText: string;
  messages: ChatMessage[];
  aiMode: AiMode;
  activeModelName?: string;
}): PreparedQuickAskTurn {
  const {
    text,
    activeChatId,
    currentChart,
    effectivePartnerChart,
    technique,
    contextLabel,
    badgeText,
    messages,
    aiMode,
    activeModelName,
  } = args;

  const resolvedSessionId = activeChatId || createAiWorkspaceId("conversation");
  const existingSession = getChatSessions().find((item) => item.id === resolvedSessionId);
  const rawSnapshots = currentChart ? collectAiSnapshots(currentChart) : [];
  const techniqueKeys = resolveQuickAskTechniques(currentChart, effectivePartnerChart, technique, rawSnapshots);
  const snapshots = filterQuickAskSnapshots(rawSnapshots, currentChart, techniqueKeys);
  const chartInfo = currentChart
    ? {
        name: currentChart.name || contextLabel,
        kind: currentChart.kind || "astrology",
        techniques: techniqueKeys,
      }
    : existingSession?.chartInfo;

  const builtContext = currentChart
    ? effectivePartnerChart
      ? buildPairTechniqueContext(currentChart, effectivePartnerChart, techniqueKeys)
      : buildSingleTechniqueContext(currentChart, techniqueKeys)
    : null;

  const extraSnapshots = builtContext
    ? snapshots.filter((snap) => !builtContext.fullText.includes(snap.text.trim().slice(0, 60)))
    : snapshots;
  const extraSnapshotText = extraSnapshots.length ? renderAiSnapshots(extraSnapshots) : "";
  const techniqueText = builtContext
    ? [builtContext.fullText, extraSnapshotText].filter(Boolean).join("\n\n")
    : extraSnapshotText || `【灵枢问策上下文】${badgeText}。未挂载具体生辰盘面，请结合当下语境简明作答。`;
  const techniqueSource = builtContext?.budgetSource
    ? {
        prefix: builtContext.budgetSource.prefix,
        layers: [
          ...builtContext.budgetSource.layers,
          ...extraSnapshots.map((snap) => ({ key: snap.id, title: snap.title, content: snap.text })),
        ],
      }
    : undefined;

  const settings = loadAdvancedSettings();
  const sendContext = buildAiSendContext({
    userPrompt: text,
    techniqueText,
    techniqueSource,
    materials: [],
    conversationMessages: messages,
    settings,
    model: activeModelName,
    template: null,
  });

  const evidence = createTurnEvidence();
  const initialEvidence = aiMode !== "platform" ? evidence.addContext(sendContext) : [];
  const messagesPayload = addEvidenceGuide(sendContext.messages, initialEvidence);
  evidence.markDispatched(initialEvidence);

  return {
    resolvedSessionId,
    existingSession,
    techniqueKeys,
    chartInfo,
    missingTechniques: builtContext?.missingTechniques,
    settings,
    sendContext,
    evidence,
    messagesPayload,
  };
}

export function persistQuickAskTurn(args: {
  prepared: PreparedQuickAskTurn;
  rawContent: string;
  reasoning?: string;
  partial: boolean;
  text: string;
  now: number;
  nextMessages: ChatMessage[];
  currentChart: Chart | null;
  effectivePartnerChart: Chart | null;
  sourceSignature?: string;
  evidenceOwner: string;
}): ChatMessage[] {
  const {
    prepared,
    rawContent,
    reasoning,
    partial,
    text,
    now,
    nextMessages,
    currentChart,
    effectivePartnerChart,
    sourceSignature,
    evidenceOwner,
  } = args;

  const answerId = createAiWorkspaceId("message");
  const finishedAt = Date.now();
  const cited = prepared.evidence.finish(rawContent);
  const provenance = buildTurnProvenanceRecord({
    evidenceBundleId: answerId,
    createdAt: finishedAt,
    activeChart: currentChart,
    partnerChart: effectivePartnerChart,
    mountedTechniques: prepared.techniqueKeys,
    missingTechniques: prepared.missingTechniques,
    sendContext: prepared.sendContext,
    askMode: "quick-ask",
    temperature: prepared.settings.temperature,
    topP: prepared.settings.topP,
    thinkingLevel: prepared.settings.thinkingLevel,
    evidenceEntries: cited.entries,
  });
  const assistantMsg: ChatMessage = {
    id: answerId,
    role: "assistant",
    content: cited.text,
    reasoning: reasoning || undefined,
    ...(partial ? { partial: true } : {}),
    createdAt: finishedAt,
    turnContext: {
      kind: currentChart?.recordType === "case" ? "case" : currentChart ? "chart" : "general",
      techniques: prepared.techniqueKeys,
    },
    provenance,
  };
  saveTurnEvidence(evidenceOwner, answerId, cited.entries);
  void saveTurnEvidenceBundle(
    evidenceOwner,
    answerId,
    prepared.evidence.entries(),
    undefined,
    prepared.sendContext.systemPrompt,
  );
  const savedMessages = [...nextMessages, assistantMsg];
  upsertChatSession({
    ...(prepared.existingSession ?? {
      id: prepared.resolvedSessionId,
      title: text.slice(0, 28) || "灵枢问策",
      createdAt: now,
    }),
    updatedAt: finishedAt,
    sourceSignature: sourceSignature ?? prepared.existingSession?.sourceSignature,
    chartInfo: prepared.chartInfo,
    messages: savedMessages,
  });
  return savedMessages;
}
