import { BookmarkPlus, Compass, ListChecks, Plug, RefreshCw, Settings, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiAdvancedPanel } from "../ai/AiAdvancedPanel";
import { AiCustomConfigModal } from "../ai/AiCustomConfigModal";
import { AiModeSwitcherBar } from "../ai/AiModeSwitcherBar";
import { AiModelRoutesPanel } from "../ai/AiModelRoutesPanel";
import { AiSkillPackPanel } from "../ai/AiSkillPackPanel";
import { TrialChallenge } from "../ai/TrialChallenge";
import type { Session } from "../types";
import type { UnifiedSettingsHubContext } from "./ChatGptSettingsModal";
import { openUnifiedSettings } from "./settingsEvents";
import { useStandaloneAiSettings } from "./useStandaloneAiSettings";

export interface SettingsModelSectionProps {
  session?: Session | null;
  hubContext?: UnifiedSettingsHubContext;
  onLogin?: () => void;
  onOpenMcpTab?: () => void;
  onClose?: () => void;
}

export function SettingsModelSection({
  session = null,
  hubContext,
  onLogin,
  onOpenMcpTab,
  onClose,
}: SettingsModelSectionProps) {
  const standalone = useStandaloneAiSettings(session);
  const handleOpenMcp = () => {
    if (onOpenMcpTab) {
      onOpenMcpTab();
      return;
    }
    openUnifiedSettings({ tab: "mcp" });
  };

  if (hubContext) {
    const { runtime, prefs, hasCoordinator, onFocusStage, onSaveArchive, onOpenDoctor, onOpenTaskCenter } = hubContext;
    return (
      <div>
        <header className="xy-cgpt-settings-section-head">
          <h3 className="xy-cgpt-settings-section-title">模型与推演</h3>
          <p className="xy-cgpt-settings-section-desc">
            切换云端或自定义模型，并在下方按需调节思考深度、分层路由与技能包。
          </p>
        </header>

        <div className="flex flex-col gap-4 pt-3">
          <AiModeSwitcherBar
            aiMode={runtime.aiMode}
            onModeChange={runtime.setAiMode}
            customConfig={runtime.customConfig}
            onOpenConfigModal={() => {
              onClose?.();
              runtime.openCustomConfig();
            }}
            serverStatus={runtime.catalog.status}
            activeServerModel={runtime.catalog.activeServerModel}
            unlimited={runtime.catalog.isUnlimitedMode}
            trialAvailable={runtime.catalog.trialAvailable}
            session={session}
            onOpenAuth={() => {
              onClose?.();
              onLogin?.();
            }}
            onOpenSubscription={() => {
              onClose?.();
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

          <div className="xy-cgpt-row-list">
            {session && runtime.catalog.serverModels.length > 0 ? (
              <div className="xy-cgpt-row">
                <div className="xy-cgpt-row-copy">
                  <span className="xy-cgpt-row-label">云端模型</span>
                  <p className="xy-cgpt-row-hint">
                    点选即可切换当前可用的玄语云端模型{runtime.catalog.isUnlimitedMode ? "（当前不限次数）" : ""}
                  </p>
                </div>
                <div className="xy-cgpt-row-control flex-wrap justify-end gap-1.5">
                  {runtime.catalog.serverModels.map((modelId) => {
                    const active = runtime.aiMode === "server" && runtime.catalog.activeServerModel === modelId;
                    return (
                      <Button
                        key={modelId}
                        type="button"
                        variant={active ? "secondary" : "outline"}
                        size="xs"
                        aria-pressed={active}
                        onClick={() => runtime.selectServerModel(modelId)}
                      >
                        <span>{modelId}</span>
                      </Button>
                    );
                  })}
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    aria-label="刷新云端模型"
                    onClick={runtime.catalog.refreshServerCatalog}
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    <span>刷新</span>
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="xy-cgpt-row">
              <div className="xy-cgpt-row-copy">
                <span className="xy-cgpt-row-label">自定义模型服务</span>
                <p className="xy-cgpt-row-hint">接入你自己的大模型服务地址与密钥，配置仅保存在本机</p>
              </div>
              <div className="xy-cgpt-row-control">
                <Button type="button" variant="outline" size="xs" onClick={() => runtime.openCustomConfig()}>
                  <Settings className="size-3.5" aria-hidden="true" />
                  <span>配置模型</span>
                </Button>
              </div>
            </div>

            <div className="xy-cgpt-row">
              <div className="xy-cgpt-row-copy">
                <span className="xy-cgpt-row-label">接入本机 AI 工具</span>
                <p className="xy-cgpt-row-hint">
                  将玄语的离线排盘、典籍馆与档案一键配置给 Claude、Codex、Antigravity 等外部 AI 助手
                </p>
              </div>
              <div className="xy-cgpt-row-control">
                <Button type="button" variant="outline" size="xs" onClick={handleOpenMcp}>
                  <Plug className="size-3.5" aria-hidden="true" />
                  <span>前往配置</span>
                </Button>
              </div>
            </div>

            <div className="xy-cgpt-row">
              <div className="xy-cgpt-row-copy">
                <span className="xy-cgpt-row-label">连接诊断与定时任务</span>
                <p className="xy-cgpt-row-hint">检查模型连通性，或查看后台推演与定时任务状态</p>
              </div>
              <div className="xy-cgpt-row-control">
                <Button type="button" variant="outline" size="xs" onClick={onOpenDoctor}>
                  <Stethoscope className="size-3.5" aria-hidden="true" />
                  <span>连接与上下文诊断</span>
                </Button>
                <Button type="button" variant="outline" size="xs" onClick={onOpenTaskCenter}>
                  <ListChecks className="size-3.5" aria-hidden="true" />
                  <span>任务中心</span>
                </Button>
              </div>
            </div>

            {hasCoordinator && (onFocusStage || onSaveArchive) ? (
              <div className="xy-cgpt-row">
                <div className="xy-cgpt-row-copy">
                  <span className="xy-cgpt-row-label">盘面联动快捷操作</span>
                  <p className="xy-cgpt-row-hint">直接定位右侧实盘画布或保存当前命盘</p>
                </div>
                <div className="xy-cgpt-row-control">
                  {onFocusStage ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        onClose?.();
                        onFocusStage();
                      }}
                    >
                      <Compass className="size-3.5" aria-hidden="true" />
                      <span>查看右侧实盘</span>
                    </Button>
                  ) : null}
                  {onSaveArchive ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        onClose?.();
                        onSaveArchive();
                      }}
                    >
                      <BookmarkPlus className="size-3.5" aria-hidden="true" />
                      <span>存入档案</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <div className="border-t border-xy-hairline pt-2">
            <h4 className="xy-cgpt-subhead">进阶选项 · 思考参数、模型路由与技能包</h4>
            <div className="flex flex-col gap-4">
              <AiAdvancedPanel
                settings={prefs.advancedSettings}
                onChangeSettings={prefs.updateAdvancedSettings}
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
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Standalone full-capability model & reasoning view available from any page
  const {
    hostedAi,
    aiMode,
    setAiMode,
    providerRead,
    providerDraft,
    selection,
    resolvedConfig,
    activeProvider,
    activeModelLabel,
    openCustomConfig,
    closeCustomConfig,
    saveCustomDraft,
    prefs,
  } = standalone;

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">模型与推演</h3>
        <p className="xy-cgpt-settings-section-desc">
          在任意页面直接切换模型来源、配置自定义服务，并调节思考深度、分层路由与技能包。
        </p>
      </header>

      <div className="xy-cgpt-row-list">
        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">当前服务模式</span>
            <p className="xy-cgpt-row-hint">
              {aiMode === "custom"
                ? activeProvider
                  ? `自定义模型：${activeProvider.name} · ${selection?.modelId || activeProvider.config.model || "未选模型"}`
                  : "尚未添加自定义模型，点击下方按钮即可配置"
                : "玄语云端模型服务"}
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            {hostedAi ? (
              <div className="xy-cgpt-seg-group" role="group" aria-label="AI 服务模式">
                <Button
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${aiMode === "server" ? " is-active" : ""}`}
                  aria-pressed={aiMode === "server"}
                  onClick={() => setAiMode("server")}
                >
                  云端服务
                </Button>
                <Button
                  unstyled
                  type="button"
                  className={`xy-cgpt-seg-btn${aiMode === "custom" ? " is-active" : ""}`}
                  aria-pressed={aiMode === "custom"}
                  onClick={() => setAiMode("custom")}
                >
                  自定义模型
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">自定义模型接入</span>
            <p className="xy-cgpt-row-hint">
              已保存 {providerRead.state.profiles.length} 个服务配置，支持 OpenAI / DeepSeek / Claude / 本地模型
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            <Button type="button" variant="outline" size="xs" onClick={openCustomConfig}>
              <Settings className="size-3.5" aria-hidden="true" />
              <span>配置模型</span>
            </Button>
          </div>
        </div>

        <div className="xy-cgpt-row">
          <div className="xy-cgpt-row-copy">
            <span className="xy-cgpt-row-label">接入本机 AI 工具</span>
            <p className="xy-cgpt-row-hint">
              一键配置、检查或卸载 Claude、Codex、Antigravity 的玄语离线排盘与古籍能力
            </p>
          </div>
          <div className="xy-cgpt-row-control">
            <Button type="button" variant="outline" size="xs" onClick={handleOpenMcp}>
              <Plug className="size-3.5" aria-hidden="true" />
              <span>前往配置</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="border-t border-xy-hairline pt-2">
        <h4 className="xy-cgpt-subhead">进阶选项 · 思考参数、模型路由与技能包</h4>
        <div className="flex flex-col gap-4">
          <AiAdvancedPanel
            settings={prefs.advancedSettings}
            onChangeSettings={prefs.updateAdvancedSettings}
          />
          <AiModelRoutesPanel
            mode={aiMode}
            disabled={false}
            conversationModel={activeModelLabel}
          />
          <AiSkillPackPanel
            read={prefs.skillRead}
            onChange={prefs.setSkillRead}
            techniques={prefs.techniquesCatalog}
          />
        </div>
      </div>

      {providerDraft ? (
        <AiCustomConfigModal
          initial={providerDraft.state}
          compact={
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(max-width: 767px)").matches
          }
          currentSelection={selection}
          currentModel={resolvedConfig.model || activeProvider?.config.model || ""}
          onClose={closeCustomConfig}
          onSave={saveCustomDraft}
        />
      ) : null}
    </div>
  );
}
