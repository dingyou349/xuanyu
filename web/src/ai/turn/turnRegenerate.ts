import { getSession } from "../../api";
import {
  AiOutcomeUncertainError,
  streamChatCompletion,
  type ChatMessage,
  type ChatMessageVariant,
  type CustomModelSelection,
  type StreamUsageTelemetry,
} from "../../aiModelService";
import { estimateHistoryTokens } from "../aiHistoryWindow";
import { computeTokensPerSecond, recordLocalProviderUsage } from "../providerTelemetry";
import { createAiWorkspaceId } from "../aiWorkspaceStore";
import { appendMessageVariant } from "../messageVariants";
import { buildAskContext, buildTurnProvenanceRecord } from "../oracle/aiPanelHelpers";
import { scheduledOwner } from "../scheduledTaskRuntime";
import { addEvidenceGuide, createTurnEvidence, saveTurnEvidence, saveTurnEvidenceBundle } from "../turnEvidence";
import { messagesAfterCompact } from "../utilityTasks";
import {
  resolveLatestMemoryDirective,
  resolveLatestPersonalStyle,
  resolveTurnInterruptionState,
} from "./turnPreparation";
import { locateRegeneratePair, resolveRegenerateModel } from "./turnRegenerateHelpers";
import type { UseAiStreamTurnDeps } from "./turnTypes";

export type RegenerateModelTarget =
  | { kind: "current" }
  | { kind: "server"; model?: string }
  | { kind: "custom"; providerId: string; modelId: string };

/**
 * Regenerates a specific assistant answer in-place, either with the current model
 * or by switching to another configured custom/cloud model, preserving prior replies
 * as `< 1/2 >` variants on the same ChatMessage.
 */
export async function executeRegenerateTurn(
  deps: UseAiStreamTurnDeps,
  messageId: string,
  target: RegenerateModelTarget = { kind: "current" },
  onApplyTargetSelection?: (selection: string | CustomModelSelection) => void,
): Promise<void> {
  const {
    session,
    chatMessages,
    setChatMessages,
    validCompact,
    activeChatId,
    activeChatIdRef,
    persistConversation,
    conversationForks,
    conversationSync,
    localConversationScope,
    chatSampling,
    advancedSettings,
    techniqueContext,
    techniqueSource,
    factsText,
    mountedReferences,
    activeTemplate,
    bundlePrompt,
    sessionSystemPrompt,
    styleContext,
    effectiveStyleContext,
    personalizationDirective,
    memoryChartId,
    memoryChart,
    legacyLocalMemoryId,
    piTurn,
    isStreaming,
    setIsStreaming,
    setStreamingText,
    setStreamingReasoning,
    onStreamMetaChange,
    streamAbortRef,
    stopChatTurn,
    setError,
    setTurnError,
    setServerUncertainty,
    isCurrent,
  } = deps;

  if (isStreaming || streamAbortRef.current) return;

  const located = locateRegeneratePair(chatMessages, messageId);
  if (!located) return;
  if ("error" in located) {
    setError(located.error);
    return;
  }
  const { targetAnswer, userMessage, userIndex } = located;

  const modelResolved = resolveRegenerateModel(deps, target, onApplyTargetSelection);
  if ("error" in modelResolved) {
    setError(modelResolved.error);
    return;
  }
  const {
    effectiveMode,
    effectiveServerModel,
    effectiveCustomConfig,
    finalRoute,
    requestedModel,
    baseModelInfo,
  } = modelResolved;

  const historyBeforeUser = messagesAfterCompact(chatMessages.slice(0, userIndex), validCompact);
  const latestStyleText = resolveLatestPersonalStyle(false, effectiveStyleContext, styleContext);
  const latestMemoryText = resolveLatestMemoryDirective(
    memoryChartId,
    memoryChart,
    legacyLocalMemoryId,
  );

  let sendContext: ReturnType<typeof buildAskContext>;
  try {
    sendContext = buildAskContext(
      {
        userPrompt: userMessage.content,
        techniqueText: techniqueContext.fullText,
        techniqueSource,
        materials: mountedReferences.materials,
        template: activeTemplate,
        referenceTemplates: mountedReferences.templates,
        conversationMessages: historyBeforeUser,
        subjectFactsText: factsText,
        conversationSummary: validCompact?.summary,
        personalStyle: latestStyleText,
        personalizationDirective,
        memoryText: latestMemoryText,
        bundlePrompt,
        referenceBundlePrompts: mountedReferences.prompts,
        sessionSystemPrompt,
        settings: advancedSettings,
        model: requestedModel,
      },
      false,
    );
  } catch (err) {
    setError(err instanceof Error ? err.message : "重答上下文构建失败");
    return;
  }

  const conversationId = activeChatId || createAiWorkspaceId("conversation");
  const owner = scheduledOwner(session);
  const controller = new AbortController();
  streamAbortRef.current = controller;
  let stopped = false;
  let remotePending = false;
  const turnStartedAt = Date.now();
  let firstTokenAt: number | null = null;
  let firstAnswerAt: number | null = null;
  let latestUsage: StreamUsageTelemetry | null = null;

  piTurn.clearActivity();
  setError("");
  setTurnError("");
  setIsStreaming(true);
  setStreamingText("");
  setStreamingReasoning("");
  onStreamMetaChange?.({ startedAt: turnStartedAt, modelInfo: baseModelInfo });

  const selectedConversation = () =>
    conversationForks.current.get(conversationId) ||
    conversationSync?.resolveId(conversationId) ||
    conversationId;
  const canWrite = () =>
    isCurrent() &&
    scheduledOwner(getSession()) === owner &&
    activeChatIdRef.current === selectedConversation() &&
    streamAbortRef.current === controller;

  stopChatTurn.current = () => {
    stopped = true;
    controller.abort();
  };

  const evidence = createTurnEvidence();
  const initialEvidence = evidence.addContext(sendContext);
  const messagesPayload = addEvidenceGuide(sendContext.messages, initialEvidence);
  const estimatedPromptTokens = messagesPayload.reduce(
    (sum, item) => sum + estimateHistoryTokens(item.content),
    0,
  );

  const commitVariant = (
    output: string,
    reasoning: string | undefined,
    interruption?: NonNullable<ChatMessage["interruption"]>["state"],
    errorDetail?: string,
  ) => {
    if (!canWrite()) return;
    const finishedAt = Date.now();
    const cited = evidence.finish(output);
    const variantId = createAiWorkspaceId("message");
    const durationMs = Math.max(0, finishedAt - turnStartedAt);
    const firstTokenMs = firstTokenAt !== null ? Math.max(0, firstTokenAt - turnStartedAt) : undefined;
    const reasoningDurationMs =
      firstAnswerAt !== null && Boolean(reasoning?.trim())
        ? Math.max(0, firstAnswerAt - turnStartedAt)
        : undefined;
    const estimatedOut = estimateHistoryTokens(`${output || ""}\n${reasoning || ""}`);
    const promptTokens = latestUsage?.promptTokens ?? (estimatedPromptTokens > 0 ? estimatedPromptTokens : undefined);
    const completionTokens = latestUsage?.completionTokens ?? (estimatedOut > 0 ? estimatedOut : undefined);
    const usageEstimated = latestUsage?.completionTokens === undefined;
    const genElapsedMs = firstTokenAt !== null ? Math.max(120, finishedAt - firstTokenAt) : durationMs;
    const tokensPerSecond = completionTokens ? computeTokensPerSecond(completionTokens, genElapsedMs) : undefined;
    const provenance = buildTurnProvenanceRecord({
      evidenceBundleId: variantId,
      createdAt: finishedAt,
      activeChart: deps.activeChart,
      partnerChart: deps.partnerChart,
      mountedTechniques: deps.selectedTechniques,
      missingTechniques: techniqueContext.missingTechniques,
      sendContext,
      askMode: "chat",
      templateName: activeTemplate?.name,
      hasSubjectFacts: Boolean(factsText),
      hasPersonalStyle: Boolean(latestStyleText),
      hasMemory: Boolean(latestMemoryText),
      hasCompactSummary: Boolean(validCompact?.summary),
      temperature: chatSampling.temperature,
      topP: chatSampling.topP,
      thinkingLevel: chatSampling.thinkingLevel,
      evidenceEntries: cited.entries.length ? cited.entries : evidence.entries(),
    });
    const variant: ChatMessageVariant = {
      id: variantId,
      content: cited.text,
      ...(reasoning ? { reasoning } : {}),
      createdAt: finishedAt,
      modelInfo: {
        ...baseModelInfo,
        durationMs,
        ...(firstTokenMs !== undefined ? { firstTokenMs } : {}),
        ...(reasoningDurationMs !== undefined ? { reasoningDurationMs } : {}),
        ...(promptTokens !== undefined ? { promptTokens } : {}),
        ...(completionTokens !== undefined ? { completionTokens } : {}),
        ...(latestUsage?.reasoningTokens !== undefined ? { reasoningTokens: latestUsage.reasoningTokens } : {}),
        ...(tokensPerSecond !== undefined ? { tokensPerSecond } : {}),
        ...(usageEstimated && completionTokens !== undefined ? { usageEstimated: true } : {}),
      },
      provenance,
      ...(interruption
        ? {
            partial: true,
            ...(errorDetail ? { errorDetail: errorDetail.slice(0, 500) } : {}),
            interruption: {
              userId: userMessage.id,
              state: interruption,
              askMode: "chat",
            },
          }
        : {}),
    };
    saveTurnEvidence(localConversationScope, variantId, cited.entries);
    void saveTurnEvidenceBundle(
      localConversationScope,
      variantId,
      evidence.entries(),
      undefined,
      sendContext.systemPrompt,
    );
    if (effectiveMode === "custom" && baseModelInfo.providerId && !interruption) {
      recordLocalProviderUsage(baseModelInfo.providerId, { promptTokens, completionTokens });
    }
    const updated = chatMessages.map((msg) => {
      if (msg.id !== targetAnswer.id) return msg;
      const nextMsg = appendMessageVariant(msg, variant);
      const nextVariants = nextMsg.variants?.map((item, idx) =>
        idx === 0 && msg.provenance && !item.provenance ? { ...item, provenance: msg.provenance } : item,
      );
      return {
        ...nextMsg,
        ...(nextVariants ? { variants: nextVariants } : {}),
        provenance: variant.provenance,
      };
    });
    setChatMessages(updated);
    persistConversation(conversationId, updated, validCompact || null, true);
  };

  let streamedText = "";
  let streamedReasoning = "";
  try {
    const result = await piTurn.send(userMessage, controller.signal, (signal, onChunk) =>
      streamChatCompletion({
        mode: effectiveMode,
        serverModel: effectiveMode === "server" ? effectiveServerModel || undefined : undefined,
        task: "final",
        routeOverride: finalRoute,
        customConfig: effectiveMode === "custom" ? effectiveCustomConfig : undefined,
        sampling: chatSampling,
        messages: messagesPayload,
        signal,
        onChunk: (delta, reasoningDelta) => {
          if (firstTokenAt === null && ((delta && delta.length > 0) || (reasoningDelta && reasoningDelta.length > 0))) {
            firstTokenAt = Date.now();
            onStreamMetaChange?.({ startedAt: turnStartedAt, firstTokenAt, modelInfo: baseModelInfo });
          }
          if (firstAnswerAt === null && delta && delta.trim()) {
            firstAnswerAt = Date.now();
          }
          if (delta) streamedText += delta;
          if (reasoningDelta) streamedReasoning += reasoningDelta;
          onChunk(delta, reasoningDelta);
        },
        onUsage: (usage) => {
          latestUsage = { ...latestUsage, ...usage };
        },
        beforeDispatch: () => {
          if (!canWrite()) throw new DOMException("会话已变化", "AbortError");
          remotePending = effectiveMode === "server";
          evidence.markDispatched(initialEvidence);
        },
      }),
    );

    if (!canWrite()) return;
    if (controller.signal.aborted || result.status === "aborted") {
      const uncertainty = remotePending;
      if (uncertainty) {
        setServerUncertainty("已停止等待，模型请求结果可能未知。请先查看用量记录。");
      }
      commitVariant(
        result.text || streamedText,
        result.reasoning || streamedReasoning || undefined,
        uncertainty ? "uncertain" : stopped ? "stopped" : "invalidated",
      );
      return;
    }
    if (result.status === "failed") throw result.error;
    if (!result.text.trim()) throw new Error("模型没有返回正文，请检查模型服务后重试");
    commitVariant(result.text, result.reasoning || streamedReasoning || undefined);
  } catch (err: unknown) {
    if (canWrite()) {
      const { uncertain, state } = resolveTurnInterruptionState({
        error: err,
        aborted: controller.signal.aborted,
        remotePending,
        stopped,
        partialText: streamedText,
      });
      if (uncertain) {
        setServerUncertainty(
          err instanceof AiOutcomeUncertainError
            ? err.message
            : "模型请求结果未知。请先查看用量记录。",
        );
      } else if (!controller.signal.aborted && (err as { name?: string })?.name !== "AbortError") {
        setTurnError(err instanceof Error ? err.message : "重新生成失败，请重试");
      }
      commitVariant(
        streamedText,
        streamedReasoning || undefined,
        state,
        err instanceof Error ? err.message : typeof err === "string" ? err : undefined,
      );
    }
  } finally {
    if (streamAbortRef.current === controller) {
      stopChatTurn.current = null;
      piTurn.clearActivity();
      streamAbortRef.current = null;
      if (isCurrent()) {
        onStreamMetaChange?.(null);
        setIsStreaming(false);
        setStreamingText("");
        setStreamingReasoning("");
      }
    }
  }
}
