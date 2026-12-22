import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import { customFinalRoute } from "../../aiModelService";
import { buildExpertSystemPrompt } from "../../aiTechniqueContext";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import type { createAgentContextStore } from "../agent/agentContextStore";
import type { AgentContextSnapshot, AgentConversationTurn } from "../agent/types";
import { loadOpeningHelp, openingHelpTopic } from "../aiOpeningPrompts";
import type { AiSendContextResult, AiTemplateVariable } from "../aiSendContext";
import { resolvePromptMentions } from "../composerMentions";
import { MODEL_ROUTING_KEY } from "../modelRouting";
import { skillDirective, type SkillPack } from "../skillPacks";
import { sourceSignature } from "../sourceIdentity";
import { addEvidenceGuide, createTurnEvidence, saveTurnEvidence } from "../turnEvidence";
import { subjectFactsSendText } from "../subjectFacts";
import type { AttachedTextNote } from "./AgentComposer";
import type { AgentObservatoryCoordinator } from "./coordinatorContext";
import { createOfflineGuideTurn } from "./hubChartAndGuide";
import { runHubPreSubmitCommands } from "./hubPreSubmitRunner";
import { buildHubExtraSystemPrompt, computeHubSendContextPreview } from "./hubSendContext";
import { runAutoCompactIfNeeded, type SlashHelpEntry } from "./hubSlashCommands";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";

export function useHubSubmitHandler(params: {
  question: string;
  setQuestion: Dispatch<SetStateAction<string>>;
  attachment: AttachedTextNote | null;
  setAttachment: Dispatch<SetStateAction<AttachedTextNote | null>>;
  setActionFeedback?: Dispatch<SetStateAction<string>>;
  setErrorAlert: Dispatch<SetStateAction<string>>;
  setCommandNotice: Dispatch<SetStateAction<string>>;
  setHelpEntries?: Dispatch<SetStateAction<SlashHelpEntry[] | null>>;
  setInitStyleDraft?: Dispatch<SetStateAction<string | null>>;
  setAutoCompacting?: Dispatch<SetStateAction<boolean>>;
  setCompactNotice?: Dispatch<SetStateAction<string>>;
  compactAbortRef?: { current: AbortController | null };
  isStreaming?: boolean;
  pendingSkill: { pack: SkillPack; sourceSig: string } | null;
  setPendingSkill: Dispatch<SetStateAction<{ pack: SkillPack; sourceSig: string } | null>>;
  setRestoredTurns: Dispatch<SetStateAction<AgentConversationTurn[]>>;
  sharedCoordinator: AgentObservatoryCoordinator | null;
  fallbackStore: ReturnType<typeof createAgentContextStore>;
  snapshot: AgentContextSnapshot;
  effectiveSelfProfile: UserProfile | null;
  currentChart: Chart | null | undefined;
  rawCurrentChart?: Chart | null | undefined;
  requiredSourceSignature?: string;
  evidenceOwner?: string;
  techCompute?: ReturnType<typeof useHubTechniqueComputation>;
  currentSourceSig: string;
  chartContextText: string;
  sessionPromptDraft?: string;
  sendPreview: {
    context: AiSendContextResult | null;
    previewVariables: Record<AiTemplateVariable, string>;
    resolvedReferences?: {
      prompts: { name: string; text: string }[];
      templates: import("../aiWorkspaceStore").AiPromptTemplate[];
    };
  };
  effectivePersonalStyle: { text: string; enabled: boolean };
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  runtime: ReturnType<typeof useHubModelRuntime>;
  onApplyPolicyKeys: (keys: string[]) => void;
  onPlanCommand?: (goal: string, rawText: string) => Promise<void> | void;
  onToolsCommand?: (goal: string, rawText: string) => void;
  onProfileCommand?: (argsText: string) => void;
  onReviewCommand?: () => Promise<void> | void;
  onCompareCommand?: (q: string) => void;
  onOrchestrateCommand?: (q: string) => void;
  onExecutePendingMulti?: (raw: string) => Promise<boolean>;
  onPiTurn?: (query: string) => Promise<void>;
}) {
  const {
    question,
    setQuestion,
    attachment,
    setAttachment,
    setActionFeedback,
    setErrorAlert,
    setCommandNotice,
    setHelpEntries,
    setInitStyleDraft,
    setAutoCompacting,
    setCompactNotice,
    compactAbortRef,
    isStreaming = false,
    pendingSkill,
    setPendingSkill,
    setRestoredTurns,
    sharedCoordinator,
    fallbackStore,
    snapshot,
    effectiveSelfProfile,
    currentChart,
    rawCurrentChart,
    requiredSourceSignature,
    evidenceOwner = "guest",
    techCompute,
    currentSourceSig,
    chartContextText,
    sessionPromptDraft,
    sendPreview,
    effectivePersonalStyle,
    prefs,
    runtime,
    onApplyPolicyKeys,
    onPlanCommand,
    onToolsCommand,
    onProfileCommand,
    onReviewCommand,
    onCompareCommand,
    onOrchestrateCommand,
    onExecutePendingMulti,
    onPiTurn,
  } = params;

  const latestQuestionRef = useRef(question);
  latestQuestionRef.current = question;

  return useCallback(
    async (explicitText?: string) => {
      const raw = (explicitText ?? question).trim();
      if (!raw) return;
      setErrorAlert("");
      runtime.catalog.setServerUncertainty("");

      if (!prefs.routingRead.valid) {
        setErrorAlert("模型方案数据损坏，请检查本机存储后重试。");
        return;
      }
      let currentRoutingRaw = "";
      try {
        currentRoutingRaw = localStorage.getItem(MODEL_ROUTING_KEY) ?? "";
      } catch {
        currentRoutingRaw = "";
      }
      if (prefs.routingStaleNotice || currentRoutingRaw !== prefs.routingBaselineRaw) {
        prefs.ackRoutingStale();
        setErrorAlert("模型方案已变化，请核对发送预览后重试。");
        return;
      }
      if (
        !raw.startsWith("/") &&
        !sharedCoordinator &&
        requiredSourceSignature !== undefined &&
        currentChart &&
        !techCompute?.selfOverrideSet &&
        requiredSourceSignature !== sourceSignature(currentChart)
      ) {
        setErrorAlert("当前盘面不可用，请在设置中重新选择案例或返回工作台刷新。");
        return;
      }

      const preResult = await runHubPreSubmitCommands({
        raw,
        explicitText,
        questionSnapshot: question,
        latestQuestionRef,
        setQuestion,
        setActionFeedback,
        setErrorAlert,
        setCommandNotice,
        setHelpEntries,
        setInitStyleDraft,
        isStreaming,
        pendingSkill,
        setPendingSkill,
        setRestoredTurns,
        sharedCoordinator: Boolean(sharedCoordinator),
        effectiveSelfProfile,
        currentChart,
        rawCurrentChart,
        requiredSourceSignature,
        partnerProfile: snapshot.partnerProfile,
        techCompute,
        currentSourceSig,
        prefs,
        runtime,
        onApplyPolicyKeys,
        onPlanCommand,
        onToolsCommand,
        onProfileCommand,
        onReviewCommand,
        onCompareCommand,
        onOrchestrateCommand,
        onExecutePendingMulti,
      });
      if (preResult.handled) return;
      const {
        rawOrRewritten,
        overrideChartContextText,
        overrideSubjectName,
        overridePartnerName,
        omitPartnerInTurn,
      } = preResult;
      const mentioned = resolvePromptMentions(rawOrRewritten, { hasSource: Boolean(effectiveSelfProfile || currentChart) });
      const effectiveQuery = mentioned.cleanedPrompt.trim() || rawOrRewritten;
      if (runtime.catalog.trialActive && effectiveQuery.length > 64_000) {
        setErrorAlert("试用单次发送内容不能超过 64000 个字符，请精简后再试。");
        return;
      }
      const activeSkillDirective = pendingSkill ? skillDirective(pendingSkill.pack) : undefined;
      prefs.captureMemoryFromPrompt(effectiveQuery);
      if (!explicitText) {
        setQuestion("");
        setAttachment(null);
        setPendingSkill(null);
      }

      if (onPiTurn) {
        await onPiTurn(effectiveQuery);
        return;
      }

      if (runtime.executionMode === "offline") {
        const helpTopic = openingHelpTopic(effectiveQuery);
        if (helpTopic) {
          const offlineTurn = createOfflineGuideTurn(
            effectiveQuery,
            helpTopic,
            snapshot.orchestration?.subjectSignature || "offline-guide",
          );
          setRestoredTurns((prev) => {
            const next = [...prev, offlineTurn];
            runtime.persistTurnsToHistory(next, {
              subjectName: effectiveSelfProfile?.name ?? snapshot.selfProfile?.name,
              partnerName: snapshot.partnerProfile?.name,
              modelInfo: { provider: "platform", providerName: "本地指南", model: "本地指南 · 无需联网" },
            });
            return next;
          });
          return;
        }
      }

      if (mentioned.techniqueKeysToMount.length > 0) {
        onApplyPolicyKeys([...new Set([...snapshot.techniquePolicy.customKeys, ...mentioned.techniqueKeysToMount])]);
      }

      const baseSessionId = runtime.activeChatId;
      const baseSession = baseSessionId
        ? runtime.getLatestSessions().find((s) => s.id === baseSessionId)
        : undefined;
      const baseMessageIds = baseSession ? baseSession.messages.map((m) => m.id) : undefined;

      if (runtime.executionMode === "server" && runtime.catalog.serverModelUnavailable) {
        setErrorAlert(runtime.catalog.serverModelUnavailableReason || "当前云端模型不可用");
        return;
      }

      const execParams = runtime.buildTurnExecutionParams();
      const rawFinalRoute = prefs.routingRead.valid ? prefs.routingRead.state.routes.final : undefined;
      const finalRoute = customFinalRoute(rawFinalRoute, runtime.customSelection);
      const thinkingLevel = finalRoute?.thinkingLevel || prefs.advancedSettings.thinkingLevel;
      const effectiveChartContextText = overrideChartContextText ?? chartContextText;
      let sessMeta = runtime.activeChatSession;
      let effectiveSendContext = sendPreview.context;
      if (
        sessMeta &&
        prefs.advancedSettings.autoCompactEnabled &&
        runtime.executionMode !== "offline"
      ) {
        const compactController = new AbortController();
        if (compactAbortRef) compactAbortRef.current = compactController;
        setAutoCompacting?.(true);
        const compactRes = await runAutoCompactIfNeeded({
          session: sessMeta,
          draftText: effectiveQuery,
          sendContext: sendPreview.context,
          aiMode: runtime.aiMode === "custom" ? "custom" : "server",
          serverModel: runtime.catalog.activeServerModel,
          customConfig: runtime.customConfig,
          activeModelId: runtime.activeModelId,
          autoCompactEnabled: prefs.advancedSettings.autoCompactEnabled,
          autoCompactThresholdPercent: prefs.advancedSettings.autoCompactThresholdPercent,
          signal: compactController.signal,
        });
        if (compactAbortRef?.current === compactController) compactAbortRef.current = null;
        setAutoCompacting?.(false);
        if (compactRes.status === "aborted") {
          if (!explicitText) setQuestion(raw);
          setCompactNotice?.("已取消自动精简，本次消息未发送。");
          return;
        }
        if (compactRes.status === "compacted") {
          runtime.updateSessionMeta({ compact: compactRes.compact });
          sessMeta = { ...sessMeta, compact: compactRes.compact };
          effectiveSendContext = computeHubSendContextPreview({
            userPrompt: effectiveQuery,
            orchestration: snapshot.orchestration,
            chartContextText: effectiveChartContextText,
            budgetSource: !snapshot.orchestration ? techCompute?.techniqueContext?.budgetSource : undefined,
            turns: [],
            storedMessages: sessMeta?.messages,
            modelLabel: runtime.activeModelId || runtime.activeModelLabel,
            aiMode: runtime.aiMode,
            extraDirectiveText: activeSkillDirective,
            advancedSettings: prefs.advancedSettings,
            routingRead: prefs.routingRead,
            materials: prefs.materials,
            bundles: [],
            templates: prefs.templates,
            mountReferenceIds: sessMeta.mountReferenceIds ?? null,
            sessionSystemPrompt: sessionPromptDraft || sessMeta.sessionSystemPrompt,
            compact: compactRes.compact,
            subjectFactsSelf: currentChart ?? null,
            subjectFactsPartner: techCompute?.effectivePartnerChart ?? null,
            activeTemplate: prefs.activeTemplate,
            memoryPromptText: prefs.memoryPromptText,
            personalStyle: effectivePersonalStyle,
            bundlePrompt: prefs.bundlePrompt,
          }).context;
          setCompactNotice?.("已自动精简较早对话并继续发送");
        } else if (compactRes.status === "failed") {
          setCompactNotice?.(`${compactRes.error}（本次将按裁剪历史继续发送）`);
        }
      }
      const effectiveSessionPrompt = (sessionPromptDraft ?? sessMeta?.sessionSystemPrompt ?? "").trim();
      if (sessionPromptDraft !== undefined && sessionPromptDraft !== (sessMeta?.sessionSystemPrompt ?? "")) {
        runtime.updateSessionMeta({ sessionSystemPrompt: sessionPromptDraft });
      }
      const buildExtraPrompt = () =>
        buildHubExtraSystemPrompt({
          attachment,
          personalStyle: effectivePersonalStyle,
          memoryPromptText: prefs.memoryPromptText,
          bundlePrompt: prefs.bundlePrompt,
          referenceBundlePrompts: sendPreview.resolvedReferences?.prompts,
          referenceTemplates: sendPreview.resolvedReferences?.templates,
          sessionSystemPrompt: effectiveSessionPrompt || undefined,
          conversationSummary: sessMeta?.compact?.summary,
          subjectFactsText: subjectFactsSendText(currentChart, techCompute?.effectivePartnerChart),
          activeTemplate: prefs.activeTemplate,
          previewVariables: sendPreview.previewVariables,
          materialText: effectiveSendContext?.material.text,
          chartContextText: effectiveChartContextText,
          skillDirectiveText: activeSkillDirective,
        });
      const baseHelpTopic = openingHelpTopic(effectiveQuery);
      const helpManual = baseHelpTopic ? await loadOpeningHelp(baseHelpTopic) : "";
      const extraSystemPrompt =
        sharedCoordinator || runtime.executionMode === "server"
          ? [buildExtraPrompt(), helpManual ? `【玄语软件帮助】依据以下本机操作手册回答软件用法，勿编造功能。\n${helpManual}` : ""].filter(Boolean).join("\n\n") || undefined
          : [attachment ? `【用户附带参考文本：${attachment.name}】\n${attachment.content.slice(0, 6000)}` : "", helpManual ? `【玄语软件帮助】依据以下本机操作手册回答软件用法，勿编造功能。\n${helpManual}` : ""].filter(Boolean).join("\n\n") || undefined;
      const evidenceRegistry = createTurnEvidence();
      const evidenceEntries = overrideChartContextText
        ? evidenceRegistry.addContext({
            ...(effectiveSendContext ?? ({ material: { text: "" } } as AiSendContextResult)),
            sourceText: overrideChartContextText,
          })
        : effectiveSendContext
          ? evidenceRegistry.addContext(effectiveSendContext)
          : [];
      const baseSystemOverride =
        !sharedCoordinator && runtime.executionMode !== "server"
          ? [
              overrideChartContextText ? buildExpertSystemPrompt(overrideChartContextText) : effectiveSendContext?.systemPrompt,
              helpManual ? `【玄语软件帮助】依据以下本机操作手册回答软件用法，勿编造功能。\n${helpManual}` : "",
            ].filter(Boolean).join("\n\n") || undefined
          : undefined;
      const systemPromptOverride =
        baseSystemOverride && evidenceEntries.length > 0
          ? addEvidenceGuide([{ role: "system", content: baseSystemOverride }], evidenceEntries)[0]?.content
          : baseSystemOverride;
      if (evidenceEntries.length > 0) evidenceRegistry.markDispatched(evidenceEntries);
      const historyOverride =
        effectiveSendContext && effectiveSendContext.messages.length >= 2
          ? effectiveSendContext.messages
              .slice(1, -1)
              .filter((m): m is { role: "user" | "assistant"; content: string } => m.role === "user" || m.role === "assistant")
          : undefined;
      const payload = {
        query: effectiveQuery,
        activeChartKind: sharedCoordinator ? sharedCoordinator.activeStageKind : currentChart?.kind || "bazi",
        ...execParams,
        ...(historyOverride ? { historyOverride } : {}),
        temperature: finalRoute?.temperature ?? prefs.advancedSettings.temperature ?? execParams.temperature,
        topP: prefs.advancedSettings.topP ?? undefined,
        thinkingLevel,
        routeOverride: finalRoute,
        systemPromptOverride,
        extraSystemPrompt,
      };
      if (execParams.trial && runtime.catalog.trialRequiresTurnstile) {
        runtime.catalog.setTrialChallengeVersion((v) => v + 1);
        runtime.catalog.updateTrialToken(null);
      }
      const completed = sharedCoordinator
        ? await sharedCoordinator.submitTurn(payload)
        : await fallbackStore.submitTurn(payload);
      if (completed) {
        if (completed.status === "done") runtime.catalog.setServerUncertainty("");
        else if (runtime.executionMode === "server" && (completed.status === "partial" || completed.status === "aborted") && completed.errorMessage !== "已开启新对话" && completed.errorMessage !== "已开始新一轮推演") {
          const stopped = completed.status === "aborted" || completed.errorMessage === "已停止生成";
          runtime.catalog.setServerUncertainty(stopped ? "已停止等待，模型请求结果可能未知。请先查看用量记录，勿重复发送。" : "模型请求结果未知。请先查看用量记录。");
        }
        const baseTurns = sharedCoordinator ? sharedCoordinator.snapshot.turns : fallbackStore.getSnapshot().turns;
        const latestTurns = baseTurns.some((t) => t.id === completed.id)
          ? baseTurns.map((t) => (t.id === completed.id ? completed : t))
          : [...baseTurns, completed];
        const newest = latestTurns[latestTurns.length - 1];
        if (newest?.markdown && evidenceEntries.length > 0) {
          const finished = evidenceRegistry.finish(newest.markdown);
          saveTurnEvidence(evidenceOwner, `${newest.id}-a`, finished.entries.length ? finished.entries : evidenceEntries);
        }
        const profName =
          runtime.providerRead.state.profiles.find((p) => p.id === runtime.customSelection?.providerId)?.name ||
          "自定义模型";
        runtime.persistTurnsToHistory(latestTurns, {
          subjectName: overrideSubjectName ?? effectiveSelfProfile?.name ?? snapshot.selfProfile?.name,
          partnerName: omitPartnerInTurn
            ? undefined
            : (overridePartnerName ?? techCompute?.effectivePartnerChart?.name ?? snapshot.partnerProfile?.name),
          baseSessionId,
          baseMessageIds,
          modelInfo:
            runtime.executionMode === "custom"
              ? {
                  provider: "custom",
                  providerId: runtime.customSelection?.providerId,
                  providerName: profName,
                  model: runtime.activeModelId || runtime.customConfig.model,
                }
              : {
                  provider: "server",
                  providerName: "云端模型",
                  model: runtime.activeModelId || runtime.catalog.activeServerModel,
                },
        });
      }
    },
    [
      attachment, chartContextText, currentChart, currentSourceSig, effectivePersonalStyle,
      effectiveSelfProfile, evidenceOwner, fallbackStore, onApplyPolicyKeys, onPlanCommand,
      onToolsCommand, onProfileCommand, onReviewCommand, onCompareCommand, onOrchestrateCommand,
      onExecutePendingMulti, onPiTurn, pendingSkill, prefs, question, rawCurrentChart, requiredSourceSignature,
      runtime, sendPreview.context, sendPreview.previewVariables, sendPreview.resolvedReferences,
      sessionPromptDraft, setActionFeedback, setAttachment, setCommandNotice, setErrorAlert,
      setHelpEntries, setInitStyleDraft, setAutoCompacting, setCompactNotice, compactAbortRef,
      isStreaming, setPendingSkill, setQuestion, setRestoredTurns, sharedCoordinator,
      snapshot.orchestration?.subjectSignature, snapshot.partnerProfile, snapshot.selfProfile?.name,
      snapshot.techniquePolicy.customKeys, techCompute,
    ],
  );
}
