import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NEW_ORACLE_CHAT_EVENT } from "../../shell/QuietStudySidebar";
import { useAgentObservatoryCoordinatorContext } from "./coordinatorContext";
import { getActiveProfile, type UserProfile } from "../../profile/profileManager";
import type { Chart, ResultProvenance, Session } from "../../types";
import { cloudConversationSyncEnabled } from "../../cloudCapabilities";
import { createAgentContextStore } from "../agent/agentContextStore";
import type { AgentConversationTurn, SynthesisCard } from "../agent/types";
import { AiSendContextPreview } from "../AiSendContextPreview";
import { skillDirective, type SkillPack } from "../skillPacks";
import { MobileVoiceOrbModal } from "../voice/MobileVoiceOrbModal";
import { AgentComposer, type AttachedTextNote } from "./AgentComposer";
import { AgentContextBar } from "./AgentContextBar";
import { AgentModelSelector } from "./AgentModelSelector";
import { AgentHubBanners } from "./AgentHubBanners";
import { AgentHubDialogs } from "./AgentHubDialogs";
import { AgentOpeningStage } from "./AgentOpeningStage";
import { AgentTurnList } from "./AgentTurnList";
import { exportSynthesisCardMarkdown, turnsFromChatSession } from "./hubChartAndGuide";
import { readAutoResumePref, type SlashHelpEntry } from "./hubSlashCommands";
import { useHubMobileShell } from "./useHubMobileShell";
import { useComposerDraft } from "./useComposerDraft";
import { useHubModelRuntime } from "./useHubModelRuntime";
import { useHubMultiModes } from "./useHubMultiModes";
import { useHubPiMode } from "./useHubPiMode";
import { useHubPlanAndTools } from "./useHubPlanAndTools";
import { useHubSubmitHandler } from "./useHubSubmitHandler";
import { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import { useHubWorkspaceContext } from "./useHubWorkspaceContext";
import { useHubWorkspaceEvents } from "./useHubWorkspaceEvents";
import { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";
import styles from "./agent-hub.module.css";

export interface AgentHubWorkspaceProps {
  session?: Session | null;
  currentChart?: Chart | null;
  currentProvenance?: ResultProvenance;
  sourceLaunchId?: number;
  requiredSourceSignature?: string;
  visible?: boolean;
  embedded?: boolean;
  quickHandoff?: { id: string; chatId?: string | null; draft?: string } | null;
  onLogin?: () => void;
  onExit?: () => void;
  onOpenFullScreen?: () => void;
  onOpenProfileModal?: () => void;
  onLaunchTechnique?: (kind: string, menu?: string, subtab?: string) => void;
}

export function AgentHubWorkspace({
  session,
  currentChart,
  sourceLaunchId,
  requiredSourceSignature,
  visible = true,
  embedded = false,
  quickHandoff = null,
  onLogin,
  onExit,
  onOpenFullScreen,
  onOpenProfileModal,
  onLaunchTechnique,
}: AgentHubWorkspaceProps) {
  const sharedCoordinator = useAgentObservatoryCoordinatorContext();
  const [fallbackStore] = useState(() => createAgentContextStore({ selfProfile: getActiveProfile() }));
  const [fallbackSnap, setFallbackSnap] = useState(() => fallbackStore.getSnapshot());
  useEffect(() => (sharedCoordinator ? undefined : fallbackStore.subscribe(() => setFallbackSnap(fallbackStore.getSnapshot()))), [fallbackStore, sharedCoordinator]);
  const [manualSelfSelected, setManualSelfSelected] = useState(false);
  const snapshot = sharedCoordinator ? sharedCoordinator.snapshot : fallbackSnap;
  const runtime = useHubModelRuntime({ session, visible });
  const [userClearedChat, setUserClearedChat] = useState(false);
  const [restoredTurns, setRestoredTurns] = useState<AgentConversationTurn[]>(() => {
    if (sharedCoordinator || (session?.user?.id && cloudConversationSyncEnabled())) return [];
    const resumePref = readAutoResumePref(session?.user?.id || "");
    const target = runtime.activeChatId ? runtime.localSessions.find((s) => s.id === runtime.activeChatId && !s.archived) : resumePref.enabled && resumePref.lastId ? runtime.localSessions.find((s) => s.id === resumePref.lastId && !s.archived) : runtime.localSessions.find((s) => !s.archived);
    return target ? turnsFromChatSession(target, "restored") : [];
  });
  const suppressEpochClearRef = useRef(false);
  const turns = useMemo(() => {
    if (restoredTurns.length === 0) return snapshot.turns;
    if (snapshot.turns.length === 0) return restoredTurns;
    const merged = new Map<string, AgentConversationTurn>();
    for (const item of restoredTurns) merged.set(item.id, item);
    for (const item of snapshot.turns) merged.set(item.id, item);
    return Array.from(merged.values());
  }, [restoredTurns, snapshot.turns]);

  const [question, setQuestion] = useComposerDraft(quickHandoff?.draft);
  const [attachment, setAttachment] = useState<AttachedTextNote | null>(null);
  const [actionFeedback, setActionFeedback] = useState("");
  const [errorAlert, setErrorAlert] = useState("");
  const [commandNotice, setCommandNotice] = useState("");
  const [helpEntries, setHelpEntries] = useState<SlashHelpEntry[] | null>(null);
  const [initStyleDraft, setInitStyleDraft] = useState<string | null>(null);
  const [autoCompacting, setAutoCompacting] = useState(false);
  const [compactNotice, setCompactNotice] = useState("");
  const compactAbortRef = useRef<AbortController | null>(null);
  const [pendingSkill, setPendingSkill] = useState<{ pack: SkillPack; sourceSig: string } | null>(null);
  const streamScrollRef = useRef<HTMLDivElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);

  const handleApplyPolicyKeys = useCallback(
    (customKeys: string[]) => {
      if (sharedCoordinator) sharedCoordinator.setTechniquePolicy({ mode: "custom", customKeys });
      else fallbackStore.setTechniquePolicy({ mode: "custom", customKeys });
    },
    [fallbackStore, sharedCoordinator],
  );

  const prefs = useHubWorkspacePrefs({
    selfProfile: snapshot.selfProfile,
    partnerProfile: snapshot.partnerProfile,
    selectedTechniqueKeys: snapshot.techniquePolicy.customKeys,
    onApplyTechniqueKeys: handleApplyPolicyKeys,
  });

  const techCompute = useHubTechniqueComputation({
    currentChart,
    sourceLaunchId,
    selectedTechniqueKeys: snapshot.techniquePolicy.customKeys,
    hasCustomPolicy: snapshot.techniquePolicy.mode === "custom",
    enabled: visible && !sharedCoordinator,
    hasCoordinator: Boolean(sharedCoordinator),
    requiredSourceSignature,
  });

  const evidenceOwner = session?.user?.id || "guest";
  const {
    bundlesState, effectiveSelfProfile, activeChartForHub, effectiveSubjectProfile,
    sourceMatchesSignature, currentSourceSig, chartContextText, activeStoredSession,
    sessionPromptDraft, setSessionPromptDraft, commitSessionPrompt, effectivePersonalStyle,
    sendPreview, autoResume, resumeNotice, handleAutoResumeChange,
    compactReminder, handleDismissCompactReminder, handleManualCompact,
    prepareEditRewind, handleForkTurn, openRewindForTurn, rewindState,
  } = useHubWorkspaceContext({
    sharedCoordinator: Boolean(sharedCoordinator), manualSelfSelected, currentChart,
    requiredSourceSignature, snapshot, runtime, prefs, techCompute, turns, question,
    pendingSkill, accountOwner: session?.user?.id || "", setRestoredTurns, setActionFeedback, setErrorAlert,
  });

  const planTools = useHubPlanAndTools({
    session, runtime, prefs, techCompute, currentChart: activeChartForHub, activeStoredSession,
    bundles: bundlesState, setQuestion, setRestoredTurns, setActionFeedback, setErrorAlert,
  });
  const multiModes = useHubMultiModes({
    runtime, prefs, techCompute, currentChart: activeChartForHub, activeStoredSession,
    effectivePersonalStyle, setQuestion, setRestoredTurns, setActionFeedback, setErrorAlert,
  });
  const piMode = useHubPiMode({
    session, runtime, prefs, techCompute, currentChart: activeChartForHub, requiredSourceSignature,
    activeStoredSession, evidenceOwner, question, setQuestion, setRestoredTurns, setErrorAlert,
  });

  const handleSubmit = useHubSubmitHandler({
    question, setQuestion, attachment, setAttachment, setActionFeedback, setErrorAlert,
    setCommandNotice, setHelpEntries, setInitStyleDraft, setAutoCompacting, setCompactNotice,
    compactAbortRef, isStreaming: snapshot.busy || planTools.planBusy || multiModes.multiBusy || piMode.piBusy,
    pendingSkill, setPendingSkill, setRestoredTurns, sharedCoordinator, fallbackStore, snapshot,
    effectiveSelfProfile, currentChart: activeChartForHub, rawCurrentChart: currentChart,
    requiredSourceSignature, evidenceOwner, techCompute, currentSourceSig, chartContextText,
    sessionPromptDraft, sendPreview, effectivePersonalStyle, prefs, runtime,
    onApplyPolicyKeys: handleApplyPolicyKeys,
    onPlanCommand: planTools.startPlan, onToolsCommand: planTools.startTools,
    onProfileCommand: multiModes.handleProfileCommand, onReviewCommand: () => multiModes.reviewAnswer(),
    onCompareCommand: multiModes.prepareCompare, onOrchestrateCommand: multiModes.prepareOrchestrate,
    onExecutePendingMulti: multiModes.executePendingIfAny,
    onPiTurn: piMode.askMode !== "chat" ? piMode.startPiTurn : undefined,
  });

  const { handleFocusAnchor, handleActionChip, activeMessages } = useHubWorkspaceEvents({
    session, visible, embedded, quickHandoff, sharedCoordinator, fallbackStore, runtime,
    userClearedChat, setUserClearedChat, restoredTurns, setRestoredTurns, turns,
    subjectEpoch: snapshot.subjectEpoch, suppressEpochClearRef, selfProfileId: snapshot.selfProfile?.id,
    question, setQuestion, setActionFeedback, handleSubmit, streamScrollRef, onLaunchTechnique, onOpenProfileModal,
  });

  const handleExportSummary = useCallback((card: SynthesisCard, turn: AgentConversationTurn) => {
    exportSynthesisCardMarkdown(card, turn);
    setActionFeedback("已导出本次多维合参摘要");
  }, []);

  const isSlash = question.trim().startsWith("/");
  const hasMountSource = Boolean(activeChartForHub || effectiveSelfProfile?.date);
  const isModelSlash = isSlash && (/^\/(compact|压缩|init|口径|多模型|bestof|审阅|review|编排|orchestrate|plan|计划|tools|只读工具|流年|liunian|合盘|hepan|synastry)(?:\s|$)/i.test(question.trim()) || (hasMountSource && /^\/(简报|brief)(?:\s|$)/i.test(question.trim())));
  const sourceInvalid = Boolean(!sharedCoordinator && activeChartForHub && !sourceMatchesSignature);
  const serverUnavailableBlocked = !sourceInvalid && runtime.aiMode === "server" && (!isSlash || isModelSlash) && (Boolean(session) || runtime.catalog.trialActive) && runtime.catalog.serverModelUnavailable;
  const loginBlockedAfterSidePromote = !isSlash && runtime.aiMode === "server" && !session && !runtime.catalog.trialActive && errorAlert === "请先登录后使用服务端模型";
  const sendBlockedReason = techCompute.sourcePending ? "正在读取所选档案…" : techCompute.relocDirty ? "请先应用或取消重置地点修改" : techCompute.computing && !isSlash ? "正在计算所选命盘技法，完成后可发送" : serverUnavailableBlocked ? runtime.catalog.serverModelUnavailableReason || "当前云端模型不可用" : loginBlockedAfterSidePromote ? errorAlert : undefined;
  const activeTechCount = techCompute.effectiveKeys.length;
  const handleSelectSelf = (p: UserProfile) => { setManualSelfSelected(true); if (sharedCoordinator) sharedCoordinator.setSelfProfile(p); else fallbackStore.setSelfProfile(p); };
  const handleSelectPartner = (p: UserProfile | null) => (sharedCoordinator ? sharedCoordinator.setPartnerProfile(p) : fallbackStore.setPartnerProfile(p));
  const handleChangePolicy = (pol: typeof snapshot.techniquePolicy) => (sharedCoordinator ? sharedCoordinator.setTechniquePolicy(pol) : fallbackStore.setTechniquePolicy(pol));
  const resetTurnsForChat = (cleared: boolean, suppressEpoch = false) => {
    if (suppressEpoch) suppressEpochClearRef.current = true;
    setUserClearedChat(cleared);
    runtime.catalog.setServerUncertainty("");
    if (cleared) { multiModes.abortMulti(); multiModes.clearConfirmNotice(); planTools.abortPlan(); piMode.abortPiTurn(); }
    if (sharedCoordinator) sharedCoordinator.resetConversation(); else fallbackStore.resetConversation();
  };

  const newChatRef = useRef(() => {});
  newChatRef.current = () => { resetTurnsForChat(true); setRestoredTurns([]); runtime.setActiveChatId(null); setQuestion(""); };
  useEffect(() => {
    const onNew = () => newChatRef.current();
    window.addEventListener(NEW_ORACLE_CHAT_EVENT, onNew);
    return () => window.removeEventListener(NEW_ORACLE_CHAT_EVENT, onNew);
  }, []);
  const compactUnavailable = runtime.executionMode === "offline" || (runtime.aiMode === "server" && runtime.catalog.serverModelUnavailable);
  const handlePromoteSideToMain = (prompt: string) => {
    const blocked = runtime.aiMode === "server" && !session && !runtime.catalog.trialActive ? "请先登录后使用服务端模型" : sendBlockedReason;
    if (blocked) { setQuestion(prompt); setErrorAlert(blocked); runtime.setSideDraft(null); return false; }
    runtime.setSideDraft(null);
    void handleSubmit(prompt);
    return true;
  };
  const handleRestoreSavedSession = useCallback(
    (saved: Parameters<typeof turnsFromChatSession>[0]) => {
      resetTurnsForChat(false, true);
      runtime.setActiveChatId(saved.id);
      setRestoredTurns(turnsFromChatSession(saved, snapshot.selfProfile?.id || "restored"));
      setActionFeedback(`已调阅历史卷宗「${saved.title}」`);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot.selfProfile?.id],
  );
  const mobileShell = useHubMobileShell({
    streamScrollRef, localSessions: runtime.localSessions, activeChatId: runtime.activeChatId,
    activeModelLabel: runtime.activeModelLabel, thinkingLevel: prefs.advancedSettings.thinkingLevel,
    onRestoreSession: handleRestoreSavedSession, onSetConversationFlags: runtime.setConversationFlags,
    onSaveConversationSession: runtime.saveConversationSession, onNewChat: () => newChatRef.current(),
    onPrepareEditRewind: prepareEditRewind, onResetLiveTurns: () => resetTurnsForChat(false, true),
    onSubmitPrompt: (nextPrompt) => void handleSubmit(nextPrompt), onActionFeedback: setActionFeedback,
  });
  const handleStopAll = useCallback(() => {
    compactAbortRef.current?.abort(); planTools.abortPlan(); multiModes.abortMulti(); piMode.abortPiTurn();
    if (sharedCoordinator) sharedCoordinator.abortActiveTurn(); else fallbackStore.abortActiveTurn();
  }, [fallbackStore, multiModes, piMode, planTools, sharedCoordinator]);
  const composerBusy = snapshot.busy || autoCompacting || planTools.planBusy || multiModes.multiBusy || piMode.piBusy;
  const composerElement = (
    <AgentComposer
      value={question} onChange={(next) => { setQuestion(next); if (errorAlert === "请先登录后使用服务端模型") setErrorAlert(""); }} busy={composerBusy} sendBlockedReason={sendBlockedReason}
      executionMode={runtime.executionMode} aiMode={runtime.aiMode} activeModelLabel={runtime.activeModelLabel}
      serverModels={runtime.catalog.serverModels} activeServerModel={runtime.catalog.activeServerModel}
      serverProviderLabel={runtime.catalog.status?.providerLabel} serverCatalogMessage={runtime.catalog.serverModelUnavailableReason}
      onFollowServerDefault={() => runtime.catalog.setServerModelPreference("")} onRefreshServerModels={runtime.catalog.refreshServerCatalog}
      customProfiles={runtime.providerRead.state.profiles} customSelection={runtime.customSelection} activeModelId={runtime.activeModelId}
      thinkingLevel={prefs.advancedSettings.thinkingLevel}
      onThinkingChange={(level) => prefs.updateAdvancedSettings({ ...prefs.advancedSettings, thinkingLevel: level })}
      signedIn={Boolean(session)} trialAvailable={runtime.catalog.trialAvailable} unlimited={runtime.catalog.isUnlimitedMode}
      askMode={piMode.askMode} onAskModeChange={piMode.setAskMode} onOpenCommandHelp={() => void handleSubmit("/help")}
      onNewChat={() => { resetTurnsForChat(true); setRestoredTurns([]); runtime.setActiveChatId(null); }} onOpenTaskCenter={() => runtime.setIsTaskCenterOpen(true)}
      steering={piMode.piBusy ? { active: true, pending: piMode.steeringPending, onSubmit: piMode.submitSteering } : undefined}
      openingMinimal={Boolean(embedded && turns.length === 0)} inputRef={composerInputRef}
      trialProps={{ active: runtime.catalog.trialActive, requiresTurnstile: runtime.catalog.trialRequiresTurnstile, siteKey: runtime.catalog.trialSiteKey, dailyLimit: runtime.catalog.trialDailyLimit, challengeVersion: runtime.catalog.trialChallengeVersion, onToken: runtime.catalog.updateTrialToken }}
      hasSource={Boolean(snapshot.selfProfile || activeChartForHub)} mountedTechniques={snapshot.techniquePolicy.customKeys}
      pairChoices={techCompute.choices} activeChartName={activeChartForHub?.name} attachment={attachment} onAttachmentChange={setAttachment}
      onSelectServerModel={runtime.selectServerModel} onSelectCustomModel={runtime.selectCustomModel}
      onOpenModelConfig={runtime.openCustomConfig} onOpenAuth={() => onLogin?.()} onSubmit={(text) => void handleSubmit(text)} onStop={handleStopAll}
      mobileExtras={{ selfProfile: effectiveSubjectProfile, partnerProfile: snapshot.partnerProfile, activeTechniqueCount: activeTechCount, techniquePolicyMode: snapshot.techniquePolicy.mode, hasLiveChart: Boolean(activeChartForHub || snapshot.orchestration), onOpenProfileModal: () => (sharedCoordinator ? sharedCoordinator.openProfileModal() : onOpenProfileModal?.()), onOpenTechniqueModal: () => runtime.setIsTechniqueModalOpen(true), onOpenSettings: () => runtime.setIsSettingsOpen(true), onOpenVoiceOrb: () => mobileShell.setVoiceOrbOpen(true) }}
    />
  );

  const rawServerReason = runtime.aiMode === "server" && (Boolean(session) || runtime.catalog.trialActive) && runtime.catalog.serverModelUnavailable ? runtime.catalog.serverModelUnavailableReason : "";
  const rawServerUnavailable = rawServerReason.startsWith("正在检查") || rawServerReason.startsWith("正在获取服务端模型") ? "" : rawServerReason;
  const isOpeningView = turns.length === 0 && !piMode.piBusy && !piMode.piActivity && !piMode.piLive?.text;
  const showOpeningOfflineCard = runtime.executionMode === "offline" && !runtime.catalog.trialActive;
  const showSendPreviewBar = !(embedded && isOpeningView);

  const modelSelectorElement = (
    <AgentModelSelector
      aiMode={runtime.aiMode} activeModelLabel={runtime.activeModelLabel}
      serverModels={runtime.catalog.serverModels} serverModelMeta={runtime.catalog.serverModelMeta}
      isSyncingServerCatalog={runtime.catalog.isSyncingServerCatalog}
      activeServerModel={runtime.catalog.activeServerModel}
      serverProviderLabel={runtime.catalog.status?.providerLabel} serverCatalogMessage={runtime.catalog.serverModelUnavailableReason}
      onFollowServerDefault={() => runtime.catalog.setServerModelPreference("")} onRefreshServerModels={runtime.catalog.refreshServerCatalog}
      customProfiles={runtime.providerRead.state.profiles} customSelection={runtime.customSelection} activeModelId={runtime.activeModelId}
      thinkingLevel={prefs.advancedSettings.thinkingLevel}
      onThinkingChange={(level) => prefs.updateAdvancedSettings({ ...prefs.advancedSettings, thinkingLevel: level })}
      signedIn={Boolean(session)} trialAvailable={runtime.catalog.trialAvailable} unlimited={runtime.catalog.isUnlimitedMode}
      onSelectServerModel={runtime.selectServerModel} onSelectCustomModel={runtime.selectCustomModel}
      onOpenModelConfig={runtime.openCustomConfig} onOpenAuth={() => onLogin?.()}
    />
  );

  return (
    <section className={styles.hubRoot} aria-label="灵枢智能体中枢">
      <AgentContextBar
        modelSelector={modelSelectorElement}
        selfProfile={effectiveSubjectProfile} partnerProfile={snapshot.partnerProfile}
        techniquePolicy={snapshot.techniquePolicy} activeTechniqueCount={activeTechCount}
        hasTurns={turns.length > 0} busy={snapshot.busy} embedded={embedded}
        onSelectSelfProfile={handleSelectSelf} onSelectPartnerProfile={handleSelectPartner}
        onChangeTechniquePolicy={handleChangePolicy}
        onOpenProfileModal={() => (sharedCoordinator ? sharedCoordinator.openProfileModal() : onOpenProfileModal?.())}
        onOpenHistory={() => runtime.setIsHistoryOpen(true)}
        onNewChat={() => { resetTurnsForChat(true); setRestoredTurns([]); runtime.setActiveChatId(null); }}
        onOpenSettings={() => runtime.setIsSettingsOpen(true)}
        onOpenMoreTechniques={() => runtime.setIsTechniqueModalOpen(true)}
        onOpenFullScreen={onOpenFullScreen} onExit={onExit}
      />

      <AgentHubBanners
        switchNotification={snapshot.switchNotification}
        actionFeedback={multiModes.confirmNotice || actionFeedback}
        errorAlert={errorAlert}
        commandNotice={commandNotice}
        onConsumeCommandNotice={() => setCommandNotice("")}
        helpEntries={helpEntries} onCloseHelp={() => setHelpEntries(null)}
        onPickCommand={(cmd) => { setQuestion(cmd); setHelpEntries(null); composerInputRef.current?.focus(); }}
        unsentDraftRecovery={piMode.unsentDraftRecovery} onRecoverUnsentDraft={piMode.recoverUnsentDraft}
        retryPreview={piMode.retryPreview} onConfirmRetry={piMode.confirmRetryTurn} onCancelRetry={piMode.cancelRetryTurn}
        initStyleDraft={initStyleDraft}
        initServerModelNote={runtime.aiMode === "server" ? "短调用使用服务端配置的当前模型" : ""}
        onAdoptStyleDraft={(draft) => {
          prefs.updatePersonalStyle({ ...prefs.personalStyle, enabled: true, text: draft });
          setInitStyleDraft(null);
          setActionFeedback("已采用个人口径草稿");
        }}
        onDismissStyleDraft={() => setInitStyleDraft(null)}
        autoCompacting={autoCompacting}
        onCancelAutoCompact={() => compactAbortRef.current?.abort()}
        compactNotice={compactNotice}
        onDismissCompactNotice={() => setCompactNotice("")}
        compactReminder={compactReminder}
        compactDisabled={compactUnavailable}
        onCompactNow={() => void handleManualCompact()}
        onDismissCompactReminder={handleDismissCompactReminder}
        serverModelUnavailableReason={isOpeningView && showOpeningOfflineCard ? "" : rawServerUnavailable}
        serverUncertainty={runtime.catalog.serverUncertainty}
        onDismissServerUncertainty={() => runtime.catalog.setServerUncertainty("")}
        bundlePrompt={prefs.bundlePrompt}
        pendingSkill={pendingSkill}
        needsModelReselect={runtime.aiMode === "custom" && runtime.providerRead.state.profiles.length > 0 && !runtime.customSelection}
        singleStatus={techCompute.singleStatus}
        pairStatus={techCompute.pairStatus}
        directedError={techCompute.directedError}
        sourceError={techCompute.sourceError}
        onStopSingle={techCompute.stopSingle}
        onRetrySingle={techCompute.retrySingle}
        onStopPair={techCompute.stopPair}
        onRetryPair={techCompute.retryPair}
        onRetryDirected={techCompute.retryDirected}
        onOpenSettings={() => runtime.setIsSettingsOpen(true)}
        onDismissSwitch={() =>
          sharedCoordinator ? sharedCoordinator.dismissSwitchNotification() : fallbackStore.dismissSwitchNotification()
        }
        onDismissAction={() => { setActionFeedback(""); multiModes.clearConfirmNotice(); }}
        onDismissError={() => { setErrorAlert(""); composerInputRef.current?.focus(); }}
        onClearBundle={prefs.clearBundlePrompt}
        onCancelSkill={() => setPendingSkill(null)}
      />

      <div ref={streamScrollRef} className={`${styles.streamScroll}${isOpeningView ? ` ${styles.streamScrollOpening}` : ""}`} role="log" aria-live="polite">
        <div className={styles.streamColumn}>
          {isOpeningView ? (
            <AgentOpeningStage
              selfProfile={effectiveSubjectProfile} partnerProfile={snapshot.partnerProfile}
              noModelPreview={showOpeningOfflineCard} offlineReason={rawServerUnavailable}
              isGuestTrial={Boolean(runtime.catalog.trialActive)} aiMode={runtime.aiMode}
              activeModelId={runtime.activeModelId} serverModel={runtime.catalog.activeServerModel}
              customConfig={runtime.customConfig} turnCount={turns.length} busy={snapshot.busy}
              composerSlot={mobileShell.isPhone ? undefined : composerElement}
              onOpenSettings={() => runtime.setIsSettingsOpen(true)}
              onOpenProfileModal={onOpenProfileModal}
              onSelectPrompt={(prompt) => void handleSubmit(prompt)}
            />
          ) : (
            <AgentTurnList
              turns={turns} selfProfile={effectiveSubjectProfile} partnerProfile={snapshot.partnerProfile}
              liveOrchestration={snapshot.orchestration} mountedTechniques={snapshot.techniquePolicy.customKeys}
              evidenceOwner={evidenceOwner} busy={snapshot.busy || multiModes.multiBusy || piMode.piBusy}
              onFocusAnchor={handleFocusAnchor} onRetryTurn={(turnId, q) => mobileShell.handleEditAndResend(turnId, q)}
              onEditAndResend={mobileShell.handleEditAndResend} onCompareTurn={multiModes.prepareCompare}
              onOpenSettings={() => runtime.setIsSettingsOpen(true)} onLogin={onLogin}
              onSaveArchive={() => sharedCoordinator?.saveChartToArchive()} onExportSummary={handleExportSummary}
              onActionChip={handleActionChip} onSelectFollowup={(nextQ) => void handleSubmit(nextQ)}
              onQuoteSnippet={(snippet) => { setQuestion((prev) => `${prev.trim() ? `${prev.trim()}\n` : ""}> 「${snippet.slice(0, 90)}」\n请结合这段解读展开说说：`); composerInputRef.current?.focus(); }}
              onActionFeedback={setActionFeedback}
              onForkFromTurn={handleForkTurn} onRewindTurn={openRewindForTurn} sessionMessages={activeStoredSession?.messages}
              reviewingId={multiModes.reviewingId} onReviewMessage={(id) => void multiModes.reviewAnswer(id)}
              onRewriteMessage={(id) => void multiModes.rewriteAnswer(id)} onComparisonAdopt={multiModes.adoptComparison}
              onComparisonJudge={(id) => void multiModes.followupComparison(id, "judge")} onComparisonMerge={(id) => void multiModes.followupComparison(id, "merge")}
              piActivity={piMode.piActivity} piLive={piMode.piLive} onPiDecision={piMode.decidePiTool} onPiRetryTurn={piMode.requestRetryTurn}
            />
          )}
        </div>
      </div>

      {!isOpeningView && mobileShell.showScrollToBottom ? (
        <div className={styles.scrollToBottomAnchor}>
          <Button type="button" variant="outline" size={composerBusy ? "xs" : "icon"} motionPreset="none" className={composerBusy ? styles.scrollToBottomPill : `${styles.scrollToBottomBtn} absolute bottom-2.5 size-8.5 min-h-8.5 min-w-8.5 rounded-full`} aria-label={composerBusy ? "回到底部查看新内容" : "滚动到最新回答"} onClick={mobileShell.scrollToBottom}>
            <ArrowDown className={composerBusy ? "size-3.5" : "size-4"} aria-hidden="true" />
            {composerBusy ? <span>新内容</span> : null}
          </Button>
        </div>
      ) : null}

      {(!isOpeningView || mobileShell.isPhone) && composerElement}

      {showSendPreviewBar && (
        <div className={styles.sendPreviewBar}>
          <AiSendContextPreview
            context={sendPreview.context} error={sendPreview.error} samplingSummary={sendPreview.samplingSummary}
            pending={techCompute.computing} compact sourceAvailable={Boolean(snapshot.orchestration || sourceMatchesSignature)}
            toolStatus={piMode.askMode !== "chat" ? (prefs.advancedSettings.reviewToolResults ? "工具资料经确认后发送" : "按需自动发送已启用的工具资料") : undefined}
            onOpenMountSettings={() => runtime.setIsTechniqueModalOpen(true)}
          />
        </div>
      )}

      <AgentHubDialogs
        session={session} currentChart={activeChartForHub} requiredSourceSignature={requiredSourceSignature}
        onApplyTechniques={handleApplyPolicyKeys} techniquePolicy={snapshot.techniquePolicy} onChangeTechniquePolicy={handleChangePolicy} techCompute={techCompute} bundles={bundlesState}
        selectedRefs={sendPreview.resolvedReferences.selected} missingRefs={sendPreview.resolvedReferences.missing}
        sessionSystemPrompt={sessionPromptDraft}
        onChangeRefs={(ids) => runtime.updateSessionMeta({ mountReferenceIds: ids })}
        onChangeSessionPrompt={setSessionPromptDraft} onBlurSessionPrompt={commitSessionPrompt}
        sendPreviewNode={<AiSendContextPreview context={sendPreview.context} error={sendPreview.error} samplingSummary={sendPreview.samplingSummary} pending={techCompute.computing} compact={false} sourceAvailable={Boolean(snapshot.orchestration || sourceMatchesSignature)} />}
        runtime={runtime} prefs={prefs} previewVariables={sendPreview.previewVariables}
        activeMessages={activeStoredSession?.messages?.length ? activeStoredSession.messages : activeMessages}
        sendContext={sendPreview.context} autoResume={autoResume} resumeNotice={resumeNotice}
        onAutoResumeChange={handleAutoResumeChange} onPromoteSideToMain={handlePromoteSideToMain}
        planTools={planTools}
        rewindState={rewindState} messageCount={turns.length * 2} hasCoordinator={Boolean(sharedCoordinator)}
        streaming={snapshot.busy || multiModes.multiBusy || planTools.planBusy}
        orchestrationRunning={multiModes.multiBusy}
        onStopOrchestration={multiModes.abortMulti}
        onLogin={onLogin}
        onGoalCreated={() => { setQuestion(""); runtime.setTaskCenterGoalDraft(""); runtime.setIsTaskCenterOpen(false); }}
        onNewChat={() => { resetTurnsForChat(true); setRestoredTurns([]); }}
        onRestoreSession={handleRestoreSavedSession}
        onInsertIntoComposer={(text) => setQuestion((prev) => (prev.trim() ? `${prev}\n${text}` : text))}
        onFocusStage={sharedCoordinator ? () => sharedCoordinator.focusStageTarget({ switchToChart: true }) : undefined}
        onSaveArchive={sharedCoordinator ? () => sharedCoordinator.saveChartToArchive() : undefined}
        mobileModelSheet={{ open: mobileShell.modelSheetOpen, onClose: () => mobileShell.setModelSheetOpen(false), selfProfile: effectiveSubjectProfile, partnerProfile: snapshot.partnerProfile, onSelectSelfProfile: handleSelectSelf, onOpenProfileModal: () => (sharedCoordinator ? sharedCoordinator.openProfileModal() : onOpenProfileModal?.()) }}
      />

      <MobileVoiceOrbModal open={mobileShell.voiceOrbOpen} busy={composerBusy} latestTurn={turns.length > 0 ? turns[turns.length - 1] : null} onSubmitVoice={(spoken) => void handleSubmit(spoken)} onStopGeneration={handleStopAll} onClose={() => mobileShell.setVoiceOrbOpen(false)} />
    </section>
  );
}
