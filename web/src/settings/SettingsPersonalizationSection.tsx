import { navigateAppPath } from "../routes/router";
import { useState, useSyncExternalStore } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SUPPORTED_TECHNIQUES } from "../aiTechniqueContext";
import { AiBundlePanel } from "../ai/AiBundlePanel";
import { AiMemoryPanel } from "../ai/AiMemoryPanel";
import { AiTemplatesPanel } from "../ai/AiTemplatesPanel";
import { AgentPersonalStylePanel } from "../ai/hub/AgentPersonalStylePanel";
import { styleSubjectKey } from "../ai/personalStyleLayers";
import {
  isAiPageControlEnabled,
  setAiPageControlEnabled,
  subscribeAiPageControlPref,
} from "../ai/v317/pageControlPrefs";
import type { Session } from "../types";
import type { UnifiedSettingsHubContext } from "./ChatGptSettingsModal";
import { STANDALONE_PREVIEW_VARIABLES, useStandaloneAiSettings } from "./useStandaloneAiSettings";

export interface SettingsPersonalizationSectionProps {
  session?: Session | null;
  hubContext?: UnifiedSettingsHubContext;
  onClose?: () => void;
}

export function SettingsPersonalizationSection({
  session = null,
  hubContext,
  onClose,
}: SettingsPersonalizationSectionProps) {
  const [templateSearch, setTemplateSearch] = useState("");
  const pageControlEnabled = useSyncExternalStore(
    subscribeAiPageControlPref,
    isAiPageControlEnabled,
    () => true,
  );
  const standalone = useStandaloneAiSettings(session);

  const prefs = hubContext ? hubContext.prefs : standalone.prefs;
  const aiMode = hubContext ? hubContext.runtime.aiMode : standalone.aiMode;
  const setAiMode = hubContext ? hubContext.runtime.setAiMode : standalone.setAiMode;
  const currentChart = hubContext?.currentChart ?? null;
  const activeSess = hubContext
    ? (hubContext.runtime.activeChatId
        ? hubContext.runtime.localSessions.find((s) => s.id === hubContext.runtime.activeChatId)
        : undefined) ?? hubContext.runtime.localSessions.find((s) => !s.archived)
    : undefined;

  const subjectId = currentChart?.id || prefs.chartIdentity?.id || standalone.activeProfile?.id || "";
  const subjectKind = currentChart?.recordType === "case" ? "case" : "chart";
  const subjectKey = subjectId ? styleSubjectKey(subjectId, subjectKind) : "";
  const subjectLabel = currentChart?.name || prefs.chartIdentity?.name || standalone.activeProfile?.name || "";
  const techKeys =
    prefs.selectedTechniqueKeys.length > 0
      ? prefs.selectedTechniqueKeys
      : [SUPPORTED_TECHNIQUES[0]?.key || "natal"];

  const extractSourceMessages = hubContext
    ? hubContext.activeMessages && hubContext.activeMessages.length > 0
      ? hubContext.activeMessages
      : (hubContext.runtime.activeChatId
          ? hubContext.runtime.localSessions.find((s) => s.id === hubContext.runtime.activeChatId)?.messages
          : hubContext.runtime.localSessions[0]?.messages) || []
    : [];
  const hasUtilityOrChatModel = hubContext
    ? hubContext.runtime.aiMode === "custom"
      ? Boolean(
          hubContext.runtime.customConfig.endpoint &&
            (hubContext.runtime.customConfig.utility?.model || hubContext.runtime.customConfig.model),
        )
      : Boolean(hubContext.runtime.catalog.activeServerModel || hubContext.runtime.activeModelLabel)
    : false;
  const canExtractMemory = Boolean(hubContext && extractSourceMessages.length > 0 && hasUtilityOrChatModel);

  const previewVariables = hubContext ? hubContext.previewVariables : STANDALONE_PREVIEW_VARIABLES;

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">个性化</h3>
        <p className="xy-cgpt-settings-section-desc">
          设定你喜欢的表达风格与回答口径，全站随时管理长期记忆、常用提问模版与配置组合。
        </p>
      </header>

      <div className="flex flex-col gap-5 pt-3">
        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">AI 照话操作当前页</span>
            <p className="xy-cgpt-row-hint">
              开启后，AI 可自动切换视图或技法页；改动排盘参数、起局或表单前会弹出确认卡片，由你核对后再执行。删除、导出、账号与支付类按钮永远不会向 AI 开放。
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            <Switch
              aria-label="AI 照话操作当前页"
              checked={pageControlEnabled}
              onCheckedChange={(checked) => setAiPageControlEnabled(Boolean(checked))}
            />
          </div>
        </div>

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
          sessionId={activeSess?.id ?? hubContext?.runtime.activeChatId ?? null}
          sessionPersona={activeSess?.persona || ""}
          onSaveSessionPersona={
            hubContext ? hubContext.runtime.saveSessionPersona : () => ({ ok: false })
          }
        />

        <div className="border-t border-xy-hairline pt-4">
          {prefs.memoryError ? (
            <p className="mb-2 text-xs text-xy-danger" role="alert">
              {prefs.memoryError}
            </p>
          ) : null}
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
              if (!hubContext) return;
              void prefs.handleExtractMemory({
                messages: extractSourceMessages,
                config: hubContext.runtime.customConfig,
                mode: hubContext.runtime.aiMode === "custom" ? "custom" : "server",
                serverModel: hubContext.runtime.catalog.activeServerModel,
              });
            }}
            onCancelExtract={prefs.handleCancelExtractMemory}
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-xy-hairline pt-4">
          <h4 className="xy-cgpt-subhead m-0">常用提问模版与配置组合</h4>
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
              if (hubContext) {
                hubContext.onInsertIntoComposer(text);
                onClose?.();
                return;
              }
              try {
                window.localStorage.setItem("xuanyu-pending-ai-prompt", text);
                navigateAppPath("/home");
              } catch {
                /* ignore */
              }
              onClose?.();
            }}
          />
          <AiBundlePanel
            query={templateSearch}
            snapshot={{
              materialIds: prefs.materials.filter((m) => m.enabled).map((m) => m.id),
              templateId: prefs.activeTemplateId,
              techniqueKeys: prefs.selectedTechniqueKeys,
              mode: aiMode === "custom" ? "custom" : "server",
              settings: prefs.advancedSettings,
            }}
            materials={prefs.materials}
            templates={prefs.templates}
            techniques={prefs.techniquesCatalog}
            onApply={(bundle) => prefs.applyBundle(bundle, setAiMode)}
          />
        </div>
      </div>
    </div>
  );
}
