import { useEffect, useMemo, useRef, type ReactNode } from "react";
import "../ai-chat-layout.css";
import { AppModal } from "@/components/ui/adaptive-dialog";
import { applicationApiBase, getSessionGeneration } from "../../api";
import type { ChatMessage, ChatSession } from "../../aiModelService";
import { isTauri } from "../../platform/tauriBridge";
import {
  clearLiveSettingsHubBridge,
  isGlobalSettingsHostMounted,
  isGlobalSettingsOpen,
  openUnifiedSettings,
  setLiveSettingsHubBridge,
} from "../../settings/settingsEvents";
import type { Chart, Session } from "../../types";
import type { AiWorkspaceBundle } from "../aiWorkspaceStore";
import { AiConversationDrawer } from "../AiConversationHistory";
import { AiCustomConfigModal } from "../AiCustomConfigModal";
import { AiDoctorDialog } from "../AiDoctorDialog";
import { AiReadOnlyToolsDialog } from "../AiReadOnlyToolsDialog";
import { AiResumeDialog } from "../AiResumeDialog";
import { AiSubscriptionDialog } from "../AiSubscriptionDialog";
import { AiTaskCenter } from "../AiTaskCenter";
import type { AiSendContextResult, AiTemplateVariable } from "../aiSendContext";
import { saveGoalConversation } from "../goalConversation";
import { saveScheduledConversation } from "../scheduledConversation";
import { scheduledOwner } from "../scheduledTaskRuntime";
import { AgentHubPlanDialog } from "./AgentHubPlanDialog";
import { AgentHubRewindDialog } from "./AgentHubRewindDialog";
import { AgentHubSideDialog } from "./AgentHubSideDialog";
import type { AgentTechniquePolicy } from "../agent/types";
import { AgentHubTechniqueDialog } from "./AgentHubTechniqueDialog";
import { MobileModelQuickSheet } from "./MobileModelQuickSheet";
import { useHubServerJobs } from "./useHubServerJobs";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";
import type { UserProfile } from "../../profile/profileManager";

export interface AgentHubDialogsProps {
  session?: Session | null;
  currentChart?: Chart | null;
  requiredSourceSignature?: string;
  onApplyTechniques?: (keys: string[]) => void;
  techniquePolicy?: AgentTechniquePolicy;
  onChangeTechniquePolicy?: (policy: AgentTechniquePolicy) => void;
  techCompute?: ReturnType<typeof import("./useHubTechniqueComputation").useHubTechniqueComputation>;
  bundles?: AiWorkspaceBundle[];
  selectedRefs?: Set<string>;
  missingRefs?: string[];
  sessionSystemPrompt?: string;
  onChangeRefs?: (ids: string[]) => void;
  onChangeSessionPrompt?: (text: string) => void;
  onBlurSessionPrompt?: () => void;
  sendPreviewNode?: ReactNode;
  runtime: ReturnType<typeof useHubModelRuntime>;
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  previewVariables: Record<AiTemplateVariable, string>;
  activeMessages?: ChatMessage[];
  sendContext?: AiSendContextResult | null;
  autoResume?: boolean;
  resumeNotice?: string;
  onAutoResumeChange?: (enabled: boolean) => void;
  onPromoteSideToMain?: (prompt: string) => Promise<boolean> | boolean;
  planTools?: ReturnType<typeof import("./useHubPlanAndTools").useHubPlanAndTools>;
  rewindState?: {
    open: boolean;
    removedCount: number;
    willDropCompact: boolean;
    error: string;
    onConfirm: () => void;
    onCancel: () => void;
  };
  messageCount: number;
  hasCoordinator: boolean;
  streaming?: boolean;
  orchestrationRunning?: boolean;
  onStopOrchestration?: () => void;
  onLogin?: () => void;
  onNewChat: () => void;
  onRestoreSession: (session: ChatSession) => void;
  onInsertIntoComposer: (text: string) => void;
  onFocusStage?: () => void;
  onSaveArchive?: () => void;
  onGoalCreated?: () => void;
  mobileModelSheet?: {
    open: boolean;
    onClose: () => void;
    selfProfile?: UserProfile | null;
    partnerProfile?: UserProfile | null;
    onSelectSelfProfile?: (profile: UserProfile) => void;
    onOpenProfileModal?: () => void;
  };
}

export function AgentHubDialogs({
  session,
  currentChart,
  requiredSourceSignature,
  onApplyTechniques,
  techniquePolicy,
  onChangeTechniquePolicy,
  techCompute,
  bundles = [],
  selectedRefs,
  missingRefs = [],
  sessionSystemPrompt = "",
  onChangeRefs,
  onChangeSessionPrompt,
  onBlurSessionPrompt,
  sendPreviewNode,
  runtime,
  prefs,
  previewVariables,
  activeMessages = [],
  sendContext = null,
  autoResume = false,
  resumeNotice = "",
  onAutoResumeChange,
  onPromoteSideToMain,
  planTools,
  rewindState,
  messageCount,
  hasCoordinator,
  streaming = false,
  orchestrationRunning = false,
  onStopOrchestration,
  onLogin,
  onNewChat,
  onRestoreSession,
  onInsertIntoComposer,
  onFocusStage,
  onSaveArchive,
  onGoalCreated,
  mobileModelSheet,
}: AgentHubDialogsProps) {
  const serverJobs = useHubServerJobs(session, runtime.isTaskCenterOpen);
  const bridgeOwnerRef = useRef<symbol>(Symbol("AgentHubDialogs"));

  const liveHubContext = useMemo(
    () => ({
      runtime,
      prefs,
      currentChart,
      hasCoordinator,
      activeMessages,
      previewVariables,
      onFocusStage,
      onSaveArchive,
      onInsertIntoComposer,
      onOpenDoctor: () => {
        runtime.setIsSettingsOpen(false);
        runtime.setIsDoctorOpen(true);
      },
      onOpenTaskCenter: () => {
        runtime.setIsSettingsOpen(false);
        runtime.setIsTaskCenterOpen(true);
      },
    }),
    [
      runtime,
      prefs,
      currentChart,
      hasCoordinator,
      activeMessages,
      previewVariables,
      onFocusStage,
      onSaveArchive,
      onInsertIntoComposer,
    ],
  );

  useEffect(() => {
    setLiveSettingsHubBridge(bridgeOwnerRef.current, {
      hubContext: liveHubContext,
      onOpenSubscription: () => {
        runtime.setIsSettingsOpen(false);
        runtime.setIsSubscriptionOpen(true);
      },
      onOpenExternal: () => runtime.setIsSettingsOpen(true),
      onCloseExternal: () => runtime.setIsSettingsOpen(false),
    });
  }, [liveHubContext, runtime]);

  useEffect(() => {
    const owner = bridgeOwnerRef.current;
    return () => clearLiveSettingsHubBridge(owner);
  }, []);

  useEffect(() => {
    if (!runtime.isSettingsOpen) return;
    if (isGlobalSettingsHostMounted() && !isGlobalSettingsOpen()) {
      openUnifiedSettings({ tab: "model" });
    }
  }, [runtime.isSettingsOpen]);

  return (
    <>
      <AiConversationDrawer
        open={runtime.isHistoryOpen}
        onClose={() => runtime.setIsHistoryOpen(false)}
        sessions={runtime.localSessions}
        activeId={runtime.activeChatId}
        sync={runtime.syncSnapshot}
        anonymousCount={runtime.anonymousCount}
        onRetry={runtime.retrySync}
        onImport={runtime.importAnonymous}
        onNew={() => {
          onNewChat();
          runtime.setActiveChatId(null);
        }}
        onSelect={(saved) => {
          runtime.setActiveChatId(saved.id);
          onRestoreSession(saved);
        }}
        onSetFlags={runtime.setConversationFlags}
        onExport={(ids, format) =>
          prefs.exportSessions(runtime.localSessions, ids, format, runtime.getLatestSessions)
        }
      />

      {runtime.isTaskCenterOpen && (
        <AiTaskCenter
          sessions={runtime.localSessions}
          currentId={runtime.activeChatId}
          currentMessages={activeMessages}
          streaming={streaming}
          orchestrationRunning={orchestrationRunning}
          signedIn={Boolean(session)}
          accessToken={session?.accessToken || ""}
          owner={scheduledOwner(session ?? null)}
          generation={getSessionGeneration()}
          initialGoal={runtime.taskCenterGoalDraft || undefined}
          onGoalCreated={onGoalCreated}
          onSaveScheduledResult={(task) => {
            const saved = saveScheduledConversation(task, runtime.getLatestSessions(), runtime.saveConversationSession);
            return saved.existing ? "该定时结果已保存为对话" : "已将定时结果保存为新对话";
          }}
          onSaveGoalResult={(task) => {
            const saved = saveGoalConversation(task, runtime.getLatestSessions(), runtime.saveConversationSession);
            return saved.existing ? "该目标结果已保存为对话" : "已将目标结果保存为新对话";
          }}
          jobs={serverJobs.jobs}
          jobsState={serverJobs.jobsState}
          onClose={() => runtime.setIsTaskCenterOpen(false)}
          onRefresh={serverJobs.refresh}
          onOpenConversation={(id) => {
            const target = runtime.localSessions.find((item) => item.id === id);
            if (target) {
              runtime.setActiveChatId(target.id);
              onRestoreSession(target);
            }
            runtime.setIsTaskCenterOpen(false);
          }}
          onOpenJob={serverJobs.openJob}
          onStop={() => onStopOrchestration?.()}
        />
      )}

      {serverJobs.selectedJob && (
        <AppModal open={Boolean(serverJobs.selectedJob)} title="技法与排盘设置" onClose={serverJobs.closeJob}>
          <div className="flex flex-col gap-2 text-xs text-xy-text">
            <p className="font-semibold">任务详情：{serverJobs.selectedJob.question}</p>
            <pre className="whitespace-pre-wrap text-xy-text-secondary">{serverJobs.selectedJob.output || "暂无输出"}</pre>
          </div>
        </AppModal>
      )}

      {runtime.isDoctorOpen && (
        <AiDoctorDialog
          mode={runtime.aiMode}
          custom={runtime.customConfig}
          model={runtime.activeModelLabel}
          status={runtime.catalog.status}
          apiBase={applicationApiBase}
          desktop={isTauri()}
          sessionSecrets={[]}
          signedIn={Boolean(session)}
          sync={null}
          sessionCount={runtime.localSessions.length}
          messageCount={messageCount}
          compacted={false}
          sourceEnabled={prefs.advancedSettings.sourceContextInjectionEnabled}
          selectedCount={prefs.materials.filter((m) => m.enabled).length}
          routeValid={prefs.routingRead.valid}
          routeCount={Object.keys(prefs.routingRead.state.routes).length}
          profileActive={Boolean(prefs.routingRead.state.active)}
          onClose={() => runtime.setIsDoctorOpen(false)}
        />
      )}

      {runtime.providerDraft && (
        <AiCustomConfigModal
          initial={runtime.providerDraft.state}
          compact={
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(max-width: 767px)").matches
          }
          currentSelection={runtime.aiMode === "custom" ? runtime.customSelection : null}
          currentModel={runtime.customConfig.model}
          onClose={() => runtime.setProviderDraft(null)}
          onSave={runtime.saveProfileDraft}
        />
      )}

      <AiSubscriptionDialog
        open={runtime.isSubscriptionOpen}
        session={session}
        onClose={() => runtime.setIsSubscriptionOpen(false)}
        onLogin={onLogin}
        onSubscriptionChanged={runtime.catalog.refreshServerCatalog}
      />

      {runtime.isTechniqueModalOpen && onApplyTechniques && (
        <AgentHubTechniqueDialog
          open={runtime.isTechniqueModalOpen}
          currentChart={currentChart}
          requiredSourceSignature={requiredSourceSignature}
          selectedTechniques={techCompute?.effectiveKeys ?? prefs.selectedTechniqueKeys}
          onApplyTechniques={onApplyTechniques}
          techniquePolicy={techniquePolicy}
          onChangeTechniquePolicy={onChangeTechniquePolicy}
          techCompute={techCompute}
          materials={prefs.materials}
          bundles={bundles}
          selectedRefs={selectedRefs}
          missingRefs={missingRefs}
          sessionSystemPrompt={sessionSystemPrompt}
          onChangeRefs={onChangeRefs}
          onChangeSessionPrompt={onChangeSessionPrompt}
          onBlurSessionPrompt={onBlurSessionPrompt}
          onOpenLibrary={() => {
            runtime.setIsTechniqueModalOpen(false);
            runtime.setIsSettingsOpen(true);
          }}
          sendPreviewNode={sendPreviewNode}
          onClose={() => runtime.setIsTechniqueModalOpen(false)}
        />
      )}

      <AiResumeDialog
        open={runtime.isResumeOpen}
        sessions={runtime.localSessions}
        activeId={runtime.activeChatId}
        autoResume={autoResume}
        notice={resumeNotice}
        onAutoResumeChange={(next) => onAutoResumeChange?.(next)}
        onClose={() => runtime.setIsResumeOpen(false)}
        onSelect={(saved) => {
          runtime.setActiveChatId(saved.id);
          onRestoreSession(saved);
          runtime.setIsResumeOpen(false);
        }}
      />

      <AgentHubSideDialog
        open={runtime.sideDraft !== null}
        draft={runtime.sideDraft ?? ""}
        onDraftChange={(next) => runtime.setSideDraft(next)}
        baseMessages={activeMessages}
        sendContext={sendContext}
        aiMode={runtime.aiMode}
        customConfig={runtime.customConfig}
        serverModel={runtime.catalog.activeServerModel}
        thinkingLevel={prefs.advancedSettings.thinkingLevel}
        onPromoteToMain={onPromoteSideToMain}
        onClose={() => runtime.setSideDraft(null)}
      />

      {rewindState?.open && (
        <AgentHubRewindDialog
          open={rewindState.open}
          removedCount={rewindState.removedCount}
          willDropCompact={rewindState.willDropCompact}
          error={rewindState.error}
          onConfirm={rewindState.onConfirm}
          onCancel={rewindState.onCancel}
        />
      )}

      {planTools?.pendingPlan && (
        <AgentHubPlanDialog
          open={Boolean(planTools.pendingPlan)}
          goal={planTools.pendingPlan.goal}
          plan={planTools.pendingPlan.plan}
          data={planTools.pendingPlan.data}
          busy={planTools.planBusy}
          complex={planTools.complexPlanProps}
          onApprove={() => void planTools.approvePlan()}
          onCancel={planTools.cancelPlan}
        />
      )}

      {planTools?.toolsDialogProps && <AiReadOnlyToolsDialog {...planTools.toolsDialogProps} />}

      {mobileModelSheet ? (
        <MobileModelQuickSheet
          open={mobileModelSheet.open}
          onClose={mobileModelSheet.onClose}
          aiMode={runtime.aiMode}
          activeModelId={runtime.activeModelId}
          activeModelLabel={runtime.activeModelLabel}
          serverModels={runtime.catalog.serverModels}
          serverModelMeta={runtime.catalog.serverModelMeta}
          activeServerModel={runtime.catalog.activeServerModel}
          isSyncingServerCatalog={runtime.catalog.isSyncingServerCatalog}
          customProfiles={runtime.providerRead.state.profiles}
          customSelection={runtime.customSelection}
          thinkingLevel={prefs.advancedSettings.thinkingLevel}
          onThinkingChange={(level) =>
            prefs.updateAdvancedSettings({ ...prefs.advancedSettings, thinkingLevel: level })
          }
          signedIn={Boolean(session)}
          unlimited={runtime.catalog.isUnlimitedMode}
          selfProfile={mobileModelSheet.selfProfile}
          partnerProfile={mobileModelSheet.partnerProfile}
          onSelectServerModel={runtime.selectServerModel}
          onSelectCustomModel={runtime.selectCustomModel}
          onRefreshServerModels={runtime.catalog.refreshServerCatalog}
          onOpenModelConfig={runtime.openCustomConfig}
          onSelectSelfProfile={mobileModelSheet.onSelectSelfProfile}
          onOpenProfileModal={mobileModelSheet.onOpenProfileModal}
        />
      ) : null}
    </>
  );
}
