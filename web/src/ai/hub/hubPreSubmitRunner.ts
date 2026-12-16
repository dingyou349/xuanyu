import type { Dispatch, SetStateAction } from "react";
import type { UserProfile } from "../../profile/profileManager";
import type { Chart } from "../../types";
import type { AgentConversationTurn } from "../agent/types";
import type { SkillPack } from "../skillPacks";
import { sourceSignature } from "../sourceIdentity";
import { countCompactableMessages, messagesAfterCompact } from "../utilityTasks";
import { executeAnnualSlashCommand, executePairSlashCommand } from "./hubAnnualPairCommands";
import { turnsFromChatSession } from "./hubChartAndGuide";
import {
  buildSlashHelpEntries,
  evaluateHubPreSubmitCommand,
  runHubUtilitySlashCommand,
  type SlashHelpEntry,
} from "./hubSlashCommands";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";

export type HubPreSubmitRunResult =
  | { handled: true }
  | {
      handled: false;
      rawOrRewritten: string;
      overrideChartContextText?: string;
      overrideSubjectName?: string;
      overridePartnerName?: string;
      omitPartnerInTurn: boolean;
    };

export async function runHubPreSubmitCommands(params: {
  raw: string;
  explicitText?: string;
  questionSnapshot: string;
  latestQuestionRef: { current: string };
  setQuestion: Dispatch<SetStateAction<string>>;
  setActionFeedback?: Dispatch<SetStateAction<string>>;
  setErrorAlert: Dispatch<SetStateAction<string>>;
  setCommandNotice: Dispatch<SetStateAction<string>>;
  setHelpEntries?: Dispatch<SetStateAction<SlashHelpEntry[] | null>>;
  setInitStyleDraft?: Dispatch<SetStateAction<string | null>>;
  isStreaming: boolean;
  pendingSkill: { pack: SkillPack; sourceSig: string } | null;
  setPendingSkill: Dispatch<SetStateAction<{ pack: SkillPack; sourceSig: string } | null>>;
  setRestoredTurns: Dispatch<SetStateAction<AgentConversationTurn[]>>;
  sharedCoordinator: boolean;
  effectiveSelfProfile: UserProfile | null;
  currentChart: Chart | null | undefined;
  rawCurrentChart: Chart | null | undefined;
  requiredSourceSignature?: string;
  partnerProfile: UserProfile | null;
  techCompute?: ReturnType<typeof useHubTechniqueComputation>;
  currentSourceSig: string;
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
}): Promise<HubPreSubmitRunResult> {
  const {
    raw,
    explicitText,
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
    sharedCoordinator,
    effectiveSelfProfile,
    currentChart,
    rawCurrentChart,
    requiredSourceSignature,
    partnerProfile,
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
  } = params;

  if (!raw.startsWith("/") && onExecutePendingMulti && (await onExecutePendingMulti(raw))) {
    return { handled: true };
  }

  const pre = evaluateHubPreSubmitCommand({
    raw,
    skillPacks: prefs.skillRead.packs,
    currentChart,
    selfProfile: effectiveSelfProfile,
    partnerProfile,
    pendingSkill,
    currentSourceSig,
  });

  if (pre.kind === "help_command") {
    const sess = runtime.activeChatSession;
    const msgCount = countCompactableMessages(messagesAfterCompact(sess?.messages ?? [], sess?.compact ?? null));
    const entries = buildSlashHelpEntries(pre.argsText, {
      hasChart: Boolean(currentChart),
      hasSource: Boolean(currentChart || (effectiveSelfProfile && effectiveSelfProfile.date)),
      hasPartner: Boolean(techCompute?.effectivePartnerChart || partnerProfile?.date),
      custom: runtime.aiMode === "custom",
      server: runtime.aiMode === "server",
      messageCount: msgCount,
      isStreaming,
      skills: prefs.skillRead.packs,
    });
    setHelpEntries?.(entries);
    if (!explicitText) setQuestion("");
    return { handled: true };
  }

  if (pre.kind === "compact_command" || pre.kind === "init_command") {
    const sess = runtime.activeChatSession ?? runtime.localSessions[0];
    try {
      const outcome = await runHubUtilitySlashCommand({
        kind: pre.kind === "compact_command" ? "compact" : "init",
        argsText: pre.argsText,
        messages: sess?.messages ?? [],
        previousCompact: sess?.compact ?? null,
        aiMode: runtime.aiMode === "custom" ? "custom" : "server",
        serverModel: runtime.catalog.activeServerModel,
        customConfig: runtime.customConfig,
        activeModelId: runtime.activeModelId,
      });
      if (!outcome.ok) {
        setErrorAlert(outcome.error);
        return { handled: true };
      }
      if (outcome.kind === "compact") {
        runtime.updateSessionMeta({ compact: outcome.compact });
        setActionFeedback?.("已压缩对话摘要");
      } else {
        setInitStyleDraft?.(outcome.draft);
      }
      if (!explicitText) setQuestion("");
    } catch (err) {
      setErrorAlert(err instanceof Error ? err.message : "辅助任务失败，原会话已保留");
    }
    return { handled: true };
  }

  if (pre.kind === "fork_command") {
    const res = runtime.forkActiveSession();
    if (!res.ok) {
      setErrorAlert(res.error);
      return { handled: true };
    }
    setRestoredTurns(turnsFromChatSession(res.branch, effectiveSelfProfile?.id || "branch"));
    setActionFeedback?.("已从当前对话创建分支");
    if (!explicitText) setQuestion("");
    return { handled: true };
  }
  if (pre.kind === "resume_command") {
    runtime.setIsResumeOpen(true);
    if (!explicitText) setQuestion("");
    return { handled: true };
  }
  if (pre.kind === "side_command") {
    runtime.setSideDraft(pre.query);
    if (!explicitText) setQuestion("");
    return { handled: true };
  }
  if (pre.kind === "open_doctor") {
    if (!explicitText) setQuestion("");
    runtime.setIsDoctorOpen(true);
    return { handled: true };
  }
  if (pre.kind === "open_task_center") {
    runtime.setTaskCenterGoalDraft(pre.goalDraft);
    runtime.setIsTaskCenterOpen(true);
    return { handled: true };
  }
  if (pre.kind === "plan_command") {
    await onPlanCommand?.(pre.goal, raw);
    return { handled: true };
  }
  if (pre.kind === "tools_command") {
    onToolsCommand?.(pre.goal, raw);
    return { handled: true };
  }
  if (pre.kind === "profile_command") {
    onProfileCommand?.(pre.argsText);
    return { handled: true };
  }
  if (pre.kind === "review_command") {
    await onReviewCommand?.();
    return { handled: true };
  }
  if (pre.kind === "compare_command") {
    onCompareCommand?.(pre.question);
    return { handled: true };
  }
  if (pre.kind === "orchestrate_command") {
    onOrchestrateCommand?.(pre.question);
    return { handled: true };
  }
  if (pre.kind === "status_command") {
    runtime.setIsDoctorOpen(true);
    if (!explicitText) setQuestion("");
    return { handled: true };
  }
  if (pre.kind === "command_notice") {
    setCommandNotice(pre.message);
    return { handled: true };
  }
  if (pre.kind === "error") {
    if (pendingSkill && pendingSkill.sourceSig !== currentSourceSig) setPendingSkill(null);
    setErrorAlert(pre.message);
    return { handled: true };
  }
  if (pre.kind === "prepare_skill") {
    if (pre.pack.skill.techniqueKeys.length > 0) onApplyPolicyKeys(pre.pack.skill.techniqueKeys);
    setPendingSkill({ pack: pre.pack, sourceSig: currentSourceSig });
    setQuestion(pre.rendered);
    return { handled: true };
  }

  let rawOrRewritten = pre.kind === "send_prompt" ? pre.prompt : raw;
  let overrideChartContextText: string | undefined;
  let overrideSubjectName: string | undefined;
  let overridePartnerName: string | undefined;
  let omitPartnerInTurn = false;

  if (pre.kind === "annual_command" && techCompute) {
    const res = await executeAnnualSlashCommand({
      raw,
      argsText: pre.argsText,
      sourceContextEnabled: prefs.advancedSettings.sourceContextInjectionEnabled,
      requiredSourceSignature,
      currentChart: rawCurrentChart ?? currentChart,
      activeSelfChart: currentChart,
      partnerChart: techCompute.effectivePartnerChart,
      choices: techCompute.choices,
      isStillCurrent: () => explicitText !== undefined || latestQuestionRef.current.trim() === raw,
      onSelectSelfChart: techCompute.applyQuickChart,
      onClearPartner: () => techCompute.setPartnerChartDirect(null),
    });
    if (res.kind === "aborted") return { handled: true };
    if (res.kind === "error") {
      setErrorAlert(res.message);
      return { handled: true };
    }
    rawOrRewritten = res.turn.query;
    overrideChartContextText = res.turn.overrideChartContextText;
    overrideSubjectName = res.turn.subjectName;
    omitPartnerInTurn = true;
    if (res.turn.feedback) setActionFeedback?.(res.turn.feedback);
  } else if (
    !sharedCoordinator &&
    requiredSourceSignature !== undefined &&
    currentChart &&
    !techCompute?.selfOverrideSet &&
    requiredSourceSignature !== sourceSignature(currentChart)
  ) {
    setErrorAlert("当前盘面不可用，请在设置中重新选择案例或返回工作台刷新。");
    return { handled: true };
  }

  if (pre.kind === "pair_command" && techCompute) {
    const res = await executePairSlashCommand({
      argsText: pre.argsText,
      sourceContextEnabled: prefs.advancedSettings.sourceContextInjectionEnabled,
      currentChart: rawCurrentChart ?? currentChart,
      activeSelfChart: currentChart,
      partnerChart: techCompute.effectivePartnerChart,
      choices: techCompute.choices,
      effectiveKeys: techCompute.effectiveKeys,
      isStillCurrent: () => explicitText !== undefined || latestQuestionRef.current.trim() === raw,
      onSelectPartnerChart: techCompute.setPartnerChartDirect,
    });
    if (res.kind === "aborted") return { handled: true };
    if (res.kind === "error") {
      if (res.draftQuery) setQuestion(res.draftQuery);
      if (res.isPairComputeError) techCompute.markPairError();
      setErrorAlert(res.message);
      return { handled: true };
    }
    rawOrRewritten = res.turn.query;
    overrideChartContextText = res.turn.overrideChartContextText;
    overrideSubjectName = res.turn.subjectName;
    overridePartnerName = res.turn.partnerName;
  }

  return {
    handled: false,
    rawOrRewritten,
    overrideChartContextText,
    overrideSubjectName,
    overridePartnerName,
    omitPartnerInTurn,
  };
}
