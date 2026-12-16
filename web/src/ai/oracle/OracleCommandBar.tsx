import { useCompactViewport } from "@/hooks/useCompactViewport";
import { useMemo, useState } from "react";
import {
  OBSERVATION_READING_TONES,
  type ObservationFocusTopic,
  type ObservationReadingTone,
} from "../../pages/home/observation/observationPrefs";
import { AiCommandTextarea } from "../AiCommandTextarea";
import { AiContextInspectorDrawer, deriveContextInspection } from "../AiContextInspectorDrawer";
import { findCommand, parseSlashInput } from "../commandSupport";
import { OracleAttachMenu } from "../stream/OracleCommandAttach";
import { OracleEngineMenu, OracleReasoningMenu } from "../stream/OracleCommandEngine";
import { OracleCommandTelemetry } from "../stream/OracleCommandTelemetry";
import { AiVoiceMicButton } from "../voice/AiVoiceMicButton";
import {
  WENCE_CASE_PRESETS,
  WENCE_CHART_PRESETS,
  resolveActivePresetId,
} from "../wenceTechniquePresets";
import {
  deriveImplicitLayerBadges,
  OracleCommandBanners,
  OracleCommandContextStrip,
  OracleCommandStreamingStatus,
  OracleCommandSubmitButtons,
} from "./OracleCommandContextStrip";
import type {
  OracleCommandBarProps,
  OracleContextCapsulesMeta,
  OracleContextMeterData,
  OracleLiveStreamStats,
  OracleQuotaMeterData,
} from "./oracleCommandBarTypes";
import "./oracle-command-bar.css";

export type {
  OracleCommandBarProps,
  OracleContextCapsulesMeta,
  OracleContextMeterData,
  OracleLiveStreamStats,
  OracleQuotaMeterData,
};

export function OracleCommandBar({
  placement,
  inputRef,
  question,
  onSetQuestion,
  onInputInteract,
  isStreaming,
  isAutoCompacting = false,
  onSend,
  onStopStream,
  enterSends = true,
  sendDisabled = false,
  sendDisabledReason,
  commandContext = {},
  mentionContext,
  steering,
  activeAnchor,
  onClearAnchor,
  activeChart,
  partnerChart,
  activeProfileName,
  sourceLocked = false,
  quickMounting = false,
  mountChoices = [],
  onQuickMountProfile,
  onSelectMountChoice,
  onClearMount,
  onOpenFullMountSheet,
  mountPreviewSlot,
  selectedTechniques,
  techniqueChips,
  contextCalculating = false,
  sourceContextEnabled = true,
  onApplyPreset,
  onToggleTechnique,
  prefs,
  onUpdatePrefs,
  thinkingLevel,
  thinkingAvailable,
  reasoningSupport,
  reasoningModel,
  onThinkingChange,
  aiMode,
  engineLabel,
  askMode,
  piToolsAvailable,
  onAskModeChange,
  onModeChange,
  onOpenCustomConfig,
  modelSelectorSlot,
  contextMeter,
  quotaMeter,
  liveStreamStats,
  activeContextLayers,
  contextCapsules,
  sendContext,
  onOpenContextInspector,
  inspectorSamplingSummary,
  intentSuggestion,
  onAcceptIntentSuggestion,
  onDismissIntentSuggestion,
  intentAdvisorMode = "suggest",
  noModelPreview,
}: OracleCommandBarProps) {
  const compactDrawer = useCompactViewport("(max-width: 767px)");
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [contextTab, setContextTab] = useState<"mount" | "techniques" | "tone">("mount");
  const [engineOpen, setEngineOpen] = useState(false);
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const openContextTab = (tab: "mount" | "techniques" | "tone") => {
    setContextTab(tab);
    setContextMenuOpen(true);
  };

  const canInspectContext = Boolean(onOpenContextInspector || sendContext);
  const handleInspectContext = (fallbackTab: "mount" | "techniques" = "mount") => {
    if (onOpenContextInspector) {
      onOpenContextInspector();
      return;
    }
    if (sendContext) {
      setInspectorOpen(true);
      return;
    }
    openContextTab(fallbackTab);
  };

  const parsed = parseSlashInput(question);
  const readOnlyCommand = Boolean(parsed && findCommand(parsed.name)?.allowWhileSending);
  const isCommand = Boolean(parsed) || question === "/";
  const canSteer = isStreaming && steering && !isCommand;
  const blocked = canSteer ? steering.pending : !readOnlyCommand && (sendDisabled || isStreaming);
  const sendLabel = canSteer ? "提交补充" : "发送消息";

  const submitMessage = () => {
    onInputInteract?.();
    if (!question.trim() || blocked) return;
    inputRef?.current?.focus({ preventScroll: true });
    if (canSteer) steering.onSubmit(question);
    else onSend();
  };

  const modeKind: "chart" | "case" = activeChart?.recordType === "case" ? "case" : "chart";
  const presets = modeKind === "case" ? WENCE_CASE_PRESETS : WENCE_CHART_PRESETS;
  const activePresetId = resolveActivePresetId(selectedTechniques, modeKind);
  const activePreset = presets.find((p) => p.id === activePresetId);
  const readyCount = techniqueChips.filter((c) => c.status === "ready").length;
  const toneDef = OBSERVATION_READING_TONES.find((t) => t.id === prefs.readingTone) ?? OBSERVATION_READING_TONES[0];

  const mountDisplayName = activeChart
    ? `${activeChart.name || "当前命盘"}${partnerChart ? ` × ${partnerChart.name || "对方"}` : ""}`
    : activeProfileName
      ? `关联「${activeProfileName}」`
      : "关联命盘";

  const mountReady = Boolean(activeChart && sourceContextEnabled);

  const selectTone = (readingTone: ObservationReadingTone) => {
    onUpdatePrefs({ ...prefs, readingTone, updatedAt: Date.now() });
  };

  const toggleTopic = (topic: ObservationFocusTopic) => {
    const exists = prefs.focusTopics.includes(topic);
    if (exists && prefs.focusTopics.length <= 1) return;
    const focusTopics = exists
      ? prefs.focusTopics.filter((item) => item !== topic)
      : [...prefs.focusTopics, topic];
    onUpdatePrefs({ ...prefs, focusTopics, updatedAt: Date.now() });
  };

  const derivedInspection = useMemo(
    () =>
      sendContext || activeContextLayers?.length
        ? deriveContextInspection(sendContext ?? null, { externalLayers: activeContextLayers })
        : null,
    [sendContext, activeContextLayers],
  );

  const implicitLayerBadges = useMemo(
    () =>
      deriveImplicitLayerBadges({
        contextCapsules,
        activeContextLayers,
        derivedInspection,
        sendContext,
      }),
    [contextCapsules, activeContextLayers, derivedInspection, sendContext],
  );

  const hasTopContextChips = Boolean(activeAnchor || activeChart || implicitLayerBadges.length > 0);
  const hasCustomPrefs = prefs.readingTone !== OBSERVATION_READING_TONES[0]?.id;
  const showIntentSuggestion = Boolean(intentSuggestion && intentAdvisorMode !== "off" && !isStreaming);

  return (
    <div
      className={`xy-oracle-cmd-shell is-${placement}${isStreaming ? " is-streaming" : ""}`}
      data-oracle-placement={placement}
    >
      <OracleCommandBanners
        noModelPreview={noModelPreview}
        intentSuggestion={intentSuggestion}
        showIntentSuggestion={showIntentSuggestion}
        onAcceptIntentSuggestion={onAcceptIntentSuggestion}
        onDismissIntentSuggestion={onDismissIntentSuggestion}
      />

      <div className="xy-oracle-cmd-capsule" data-liquid-glass="floating">
        {hasTopContextChips && (
          <OracleCommandContextStrip
            activeChart={activeChart}
            mountReady={mountReady}
            mountDisplayName={mountDisplayName}
            sourceLocked={sourceLocked}
            canInspectContext={canInspectContext}
            contextCalculating={contextCalculating}
            selectedTechniques={selectedTechniques}
            techniqueChips={techniqueChips}
            activePreset={activePreset}
            readyCount={readyCount}
            implicitLayerBadges={implicitLayerBadges}
            activeAnchor={activeAnchor}
            onInspectContext={handleInspectContext}
            onClearMount={onClearMount}
            onClearAnchor={onClearAnchor}
          />
        )}

        <div className="xy-oracle-cmd-editor" onFocusCapture={() => onInputInteract?.()}>
          <AiCommandTextarea
            inputRef={inputRef}
            value={question}
            onChange={(next) => {
              onInputInteract?.();
              onSetQuestion(next);
            }}
            onSend={submitMessage}
            disabled={blocked}
            context={commandContext}
            mentionContext={mentionContext}
            enterSends={enterSends}
            submitWithModifier={Boolean(canSteer)}
            label={steering ? "补充要求" : undefined}
            placeholder={
              steering
                ? "补充本轮要求…"
                : activeChart
                  ? `围绕「${activeChart.name || "当前命盘"}」提问…`
                  : "问星盘、八字、流年或择吉…"
            }
          />
        </div>

        <div className="xy-oracle-cmd-bar">
          {isStreaming ? (
            <OracleCommandStreamingStatus
              isAutoCompacting={isAutoCompacting}
              steering={steering}
              liveStreamStats={liveStreamStats}
            />
          ) : (
            <div className="xy-oracle-pill-rail" role="toolbar" aria-label="问策资料与设置">
              <div className="xy-oracle-bar-left">
                <OracleAttachMenu
                  compactDrawer={compactDrawer}
                  open={contextMenuOpen}
                  onOpenChange={setContextMenuOpen}
                  contextTab={contextTab}
                  onContextTabChange={setContextTab}
                  activeChart={activeChart}
                  mountDisplayName={mountDisplayName}
                  activeProfileName={activeProfileName}
                  sourceLocked={sourceLocked}
                  quickMounting={quickMounting}
                  mountChoices={mountChoices}
                  mountPreviewSlot={mountPreviewSlot}
                  selectedTechniques={selectedTechniques}
                  techniqueChips={techniqueChips}
                  presets={presets}
                  activePreset={activePreset}
                  activePresetId={activePresetId ?? undefined}
                  prefs={prefs}
                  toneDef={toneDef}
                  hasCustomPrefs={hasCustomPrefs}
                  onQuickMountProfile={onQuickMountProfile}
                  onSelectMountChoice={onSelectMountChoice}
                  onClearMount={onClearMount}
                  onOpenFullMountSheet={onOpenFullMountSheet}
                  onApplyPreset={onApplyPreset}
                  onToggleTechnique={onToggleTechnique}
                  onSelectTone={selectTone}
                  onToggleTopic={toggleTopic}
                />

                {modelSelectorSlot ?? (
                  <OracleEngineMenu
                    compactDrawer={compactDrawer}
                    open={engineOpen}
                    onOpenChange={setEngineOpen}
                    aiMode={aiMode}
                    engineLabel={engineLabel}
                    askMode={askMode}
                    piToolsAvailable={piToolsAvailable}
                    onAskModeChange={onAskModeChange}
                    onModeChange={onModeChange}
                    onOpenCustomConfig={onOpenCustomConfig}
                  />
                )}

                {thinkingAvailable && (
                  <OracleReasoningMenu
                    compactDrawer={compactDrawer}
                    open={reasoningOpen}
                    onOpenChange={setReasoningOpen}
                    thinkingLevel={thinkingLevel}
                    reasoningSupport={reasoningSupport}
                    reasoningModel={reasoningModel}
                    onThinkingChange={onThinkingChange}
                  />
                )}
              </div>

              <div className="xy-oracle-bar-right">
                <AiVoiceMicButton
                  disabled={blocked}
                  onAppendText={(spoken) => {
                    onInputInteract?.();
                    onSetQuestion(question.trim() ? `${question.trim()} ${spoken}` : spoken);
                  }}
                />
                <OracleCommandTelemetry
                  compactDrawer={compactDrawer}
                  open={contextOpen}
                  onOpenChange={setContextOpen}
                  contextMeter={contextMeter}
                  quotaMeter={quotaMeter}
                  activeChart={activeChart}
                  partnerChart={partnerChart}
                  sourceContextEnabled={sourceContextEnabled}
                  techniqueChips={techniqueChips}
                  derivedInspection={derivedInspection}
                  activeAnchor={activeAnchor}
                  toneDef={toneDef}
                  sendContext={sendContext}
                  canInspectContext={canInspectContext}
                  onInspectContext={handleInspectContext}
                />
              </div>
            </div>
          )}

          <OracleCommandSubmitButtons
            isStreaming={isStreaming}
            steering={steering}
            readOnlyCommand={readOnlyCommand}
            hasQuestion={Boolean(question.trim())}
            blocked={blocked}
            sendLabel={sendLabel}
            sendDisabledReason={sendDisabledReason}
            inputRef={inputRef}
            onStopStream={onStopStream}
            onSubmit={submitMessage}
          />
        </div>
      </div>
      {!onOpenContextInspector && sendContext && (
        <AiContextInspectorDrawer
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          context={sendContext}
          contextLayers={activeContextLayers}
          modelLabel={engineLabel}
          aiMode={aiMode}
          askMode={askMode}
          thinkingLevel={thinkingLevel}
          samplingSummary={inspectorSamplingSummary}
          activeChart={activeChart}
          partnerChart={partnerChart}
          activeProfileName={activeProfileName}
          sourceLocked={sourceLocked}
          quickMounting={quickMounting}
          selectedTechniques={selectedTechniques}
          techniqueChips={techniqueChips}
          contextCalculating={contextCalculating}
          sourceContextEnabled={sourceContextEnabled}
          onQuickMountProfile={onQuickMountProfile}
          onOpenTechniqueModal={onOpenFullMountSheet}
          onToggleTechnique={onToggleTechnique}
          onApplyPreset={onApplyPreset}
        />
      )}
    </div>
  );
}
