import { useState } from "react";
import { Compass, BookmarkPlus, ListChecks, Settings, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ChatMessage } from "../../aiModelService";
import { SUPPORTED_TECHNIQUES } from "../../aiTechniqueContext";
import type { Chart, Session } from "../../types";
import { AiAdvancedPanel } from "../AiAdvancedPanel";
import { AiBundlePanel } from "../AiBundlePanel";
import { AiMaterialsPanel } from "../AiMaterialsPanel";
import { AiMemoryPanel } from "../AiMemoryPanel";
import { AiModeSwitcherBar } from "../AiModeSwitcherBar";
import { AiModelRoutesPanel } from "../AiModelRoutesPanel";
import { AiSkillPackPanel } from "../AiSkillPackPanel";
import { AiTemplatesPanel } from "../AiTemplatesPanel";
import { TrialChallenge } from "../TrialChallenge";
import type { AiTemplateVariable } from "../aiSendContext";
import { styleSubjectKey } from "../personalStyleLayers";
import { AgentPersonalStylePanel } from "./AgentPersonalStylePanel";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";

export interface AgentHubSettingsTabsProps {
  runtime: ReturnType<typeof useHubModelRuntime>;
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  session: Session | null;
  currentChart?: Chart | null;
  hasCoordinator: boolean;
  activeMessages?: ChatMessage[];
  previewVariables: Record<AiTemplateVariable, string>;
  onLogin?: () => void;
  onFocusStage?: () => void;
  onSaveArchive?: () => void;
  onOpenDoctor: () => void;
  onOpenTaskCenter: () => void;
  onInsertIntoComposer: (text: string) => void;
}

export function AgentHubSettingsTabs({
  runtime,
  prefs,
  session,
  currentChart,
  hasCoordinator,
  activeMessages = [],
  previewVariables,
  onLogin,
  onFocusStage,
  onSaveArchive,
  onOpenDoctor,
  onOpenTaskCenter,
  onInsertIntoComposer,
}: AgentHubSettingsTabsProps) {
  const [templateSearch, setTemplateSearch] = useState("");
  const extractSourceMessages =
    activeMessages.length > 0
      ? activeMessages
      : (runtime.activeChatId
          ? runtime.localSessions.find((s) => s.id === runtime.activeChatId)?.messages
          : runtime.localSessions[0]?.messages) || [];
  const hasUtilityOrChatModel =
    runtime.aiMode === "custom"
      ? Boolean(runtime.customConfig.endpoint && (runtime.customConfig.utility?.model || runtime.customConfig.model))
      : Boolean(runtime.catalog.activeServerModel || runtime.activeModelLabel);
  const canExtractMemory = extractSourceMessages.length > 0 && hasUtilityOrChatModel;

  return (
    <Tabs defaultValue="model" className="flex flex-col gap-3">
      <TabsList variant="segmented" shape="rounded" fill className="w-full" aria-label="灵枢设置分类">
        <TabsTrigger value="model">模型与额度</TabsTrigger>
        <TabsTrigger value="advanced">思考与路由</TabsTrigger>
        <TabsTrigger value="materials">资料与记忆</TabsTrigger>
        <TabsTrigger value="templates">口径与模版</TabsTrigger>
      </TabsList>

      <TabsContent value="model" className="flex flex-col gap-4">
        <AiModeSwitcherBar
          aiMode={runtime.aiMode}
          onModeChange={runtime.setAiMode}
          customConfig={runtime.customConfig}
          onOpenConfigModal={() => {
            runtime.setIsSettingsOpen(false);
            runtime.openCustomConfig();
          }}
          serverStatus={runtime.catalog.status}
          session={session}
          onOpenAuth={() => {
            runtime.setIsSettingsOpen(false);
            onLogin?.();
          }}
          onOpenSubscription={() => {
            runtime.setIsSettingsOpen(false);
            runtime.setIsSubscriptionOpen(true);
          }}
        />
        {runtime.catalog.trialActive &&
          runtime.catalog.trialRequiresTurnstile &&
          runtime.catalog.trialSiteKey && (
            <TrialChallenge
              key={runtime.catalog.trialChallengeVersion}
              siteKey={runtime.catalog.trialSiteKey}
              dailyLimit={runtime.catalog.trialDailyLimit}
              onToken={runtime.catalog.updateTrialToken}
            />
          )}
        <div className="flex flex-wrap gap-2 text-xs text-xy-text-secondary">
          <Button type="button" variant="outline" size="xs" onClick={() => runtime.openCustomConfig()}>
            <Settings className="size-3.5" aria-hidden="true" />
            <span>配置模型</span>
          </Button>
          <Button type="button" variant="outline" size="xs" onClick={onOpenDoctor}>
            <Stethoscope className="size-3.5" aria-hidden="true" />
            <span>连接与上下文诊断</span>
          </Button>
          <Button type="button" variant="outline" size="xs" onClick={onOpenTaskCenter}>
            <ListChecks className="size-3.5" aria-hidden="true" />
            <span>任务中心</span>
          </Button>
          {hasCoordinator && onFocusStage && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                runtime.setIsSettingsOpen(false);
                onFocusStage();
              }}
            >
              <Compass className="size-3.5" aria-hidden="true" />
              <span>查看右侧实盘</span>
            </Button>
          )}
          {hasCoordinator && onSaveArchive && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => {
                runtime.setIsSettingsOpen(false);
                onSaveArchive();
              }}
            >
              <BookmarkPlus className="size-3.5" aria-hidden="true" />
              <span>存入档案</span>
            </Button>
          )}
        </div>
      </TabsContent>

      <TabsContent value="advanced" className="flex flex-col gap-4">
        <AiAdvancedPanel
          settings={prefs.advancedSettings}
          onChangeSettings={prefs.updateAdvancedSettings}
          personalStyle={(() => {
            const activeSess =
              (runtime.activeChatId
                ? runtime.localSessions.find((s) => s.id === runtime.activeChatId)
                : undefined) ?? runtime.localSessions.find((s) => !s.archived);
            const subjectId = currentChart?.id || prefs.chartIdentity?.id || "";
            const subjectKind = currentChart?.recordType === "case" ? "case" : "chart";
            const subjectKey = subjectId ? styleSubjectKey(subjectId, subjectKind) : "";
            const subjectLabel = currentChart?.name || prefs.chartIdentity?.name || "";
            const techKeys =
              prefs.selectedTechniqueKeys.length > 0
                ? prefs.selectedTechniqueKeys
                : [SUPPORTED_TECHNIQUES[0]?.key || "natal"];
            return (
              <AgentPersonalStylePanel
                enabled={prefs.personalStyle.enabled}
                onToggleEnabled={(enabled) =>
                  prefs.updatePersonalStyle({ ...prefs.personalStyle, enabled })
                }
                globalSavedText={prefs.personalStyle.text}
                globalDraft={prefs.personalStyleDraft}
                onChangeGlobalDraft={prefs.setPersonalStyleDraft}
                onSaveGlobalDraft={prefs.savePersonalStyleDraft}
                globalError={prefs.personalStyleError}
                layersRead={prefs.personalStyleLayersRead}
                subjectKey={subjectKey}
                subjectLabel={subjectLabel}
                selectedTechniqueKeys={techKeys}
                sessionId={activeSess?.id ?? runtime.activeChatId ?? null}
                sessionPersona={activeSess?.persona || ""}
                onSaveSessionPersona={runtime.saveSessionPersona}
              />
            );
          })()}
        />
        <AiModelRoutesPanel
          mode={runtime.aiMode}
          disabled={false}
          conversationModel={runtime.activeModelLabel}
        />
        <AiSkillPackPanel
          read={prefs.skillRead}
          onChange={prefs.setSkillRead}
          techniques={prefs.techniquesCatalog}
        />
      </TabsContent>

      <TabsContent value="materials" className="flex flex-col gap-4">
        <AiMaterialsPanel
          materials={prefs.materials}
          folders={prefs.folders}
          importing={prefs.materialImportState.importing}
          importError={prefs.materialImportState.error}
          importNotice={prefs.materialImportState.notice}
          onImportFiles={prefs.importMaterialFiles}
          onClearImportNotice={prefs.clearMaterialImportNotice}
          onChangeMaterials={prefs.updateMaterials}
          onChangeFolders={prefs.updateFolders}
        />
        {prefs.memoryError && (
          <p className="text-xs text-xy-danger" role="alert">
            {prefs.memoryError}
          </p>
        )}
        <AiMemoryPanel
          memory={prefs.memoryRead}
          chart={prefs.chartIdentity}
          onSetInject={prefs.handleSetMemoryInject}
          onSetCapture={prefs.handleSetMemoryCapture}
          onAdd={prefs.handleAddMemory}
          onConfirm={prefs.handleConfirmMemory}
          onToggle={prefs.handleToggleMemory}
          onRemove={prefs.handleRemoveMemory}
          canExtract={canExtractMemory}
          extracting={prefs.memoryExtracting}
          onExtract={() => {
            void prefs.handleExtractMemory({
              messages: extractSourceMessages,
              config: runtime.customConfig,
              mode: runtime.aiMode === "custom" ? "custom" : "server",
              serverModel: runtime.catalog.activeServerModel,
            });
          }}
          onCancelExtract={prefs.handleCancelExtractMemory}
        />
      </TabsContent>

      <TabsContent value="templates" className="flex flex-col gap-4">
        <Input
          type="search"
          aria-label="搜索模版与组合"
          placeholder="搜索模版与组合"
          value={templateSearch}
          onChange={(e) => setTemplateSearch(e.target.value)}
        />
        <AiTemplatesPanel
          templates={prefs.templates}
          query={templateSearch}
          activeTemplateId={prefs.activeTemplateId}
          onChangeTemplates={prefs.updateTemplates}
          onChangeActiveTemplateId={prefs.updateActiveTemplateId}
          previewVariables={previewVariables}
          onInsertIntoComposer={(text) => {
            onInsertIntoComposer(text);
            runtime.setIsSettingsOpen(false);
          }}
        />
        <AiBundlePanel
          query={templateSearch}
          snapshot={{
            materialIds: prefs.materials.filter((m) => m.enabled).map((m) => m.id),
            templateId: prefs.activeTemplateId,
            techniqueKeys: prefs.selectedTechniqueKeys,
            mode: runtime.aiMode === "custom" ? "custom" : "server",
            settings: prefs.advancedSettings,
          }}
          materials={prefs.materials}
          templates={prefs.templates}
          techniques={prefs.techniquesCatalog}
          onApply={(bundle) => prefs.applyBundle(bundle, runtime.setAiMode)}
        />
      </TabsContent>
    </Tabs>
  );
}
