import "@/styles/modules/qimen/qimen-studio.css";
import "@/styles/modules/qimen/qimen-ios27.css";
import React from "react";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import { PAIPAN_UI_OPTIONS } from "../../platform/qimen/route";
import { notFetched } from "../degradeCopy";
import { ResultShell } from "../result-shell/ResultShell";
import { QIMEN_TOPICS } from "./qimenGuide";
import { QiMenCommandBar } from "./QiMenCommandBar";
import { QiMenJinhanStudio } from "./QiMenJinhanStudio";
import { QiMenSettingsSidebar } from "./QiMenSettingsSidebar";
import { QiMenStudioDeck } from "./QiMenStudioDeck";
import { QiMenStudioStage } from "./QiMenStudioStage";
import type { QiMenRecalculateHandler, QiMenStudioChart } from "./qimenTypes";
import { useQiMenStudioController } from "./useQiMenStudioController";

export interface QiMenStudioProps {
  chart: QiMenStudioChart;
  onRecalculate?: QiMenRecalculateHandler;
  onSave?: () => void;
  calculating?: boolean;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  sidebarExtra?: React.ReactNode;
  /** True when embedded inside QimenZeriWorkspace so snapshot slots do not overwrite standalone QiMen. */
  zeriMode?: boolean;
}

export const QiMenStudio: React.FC<QiMenStudioProps> = ({
  chart,
  onRecalculate,
  onSave,
  calculating = false,
  showMobileDrawer: propShowDrawer,
  setShowMobileDrawer: propSetShowDrawer,
  sidebarExtra,
  zeriMode = false,
}) => {
  const ctrl = useQiMenStudioController({
    chart,
    onRecalculate,
    onSave,
    calculating,
    propShowDrawer,
    propSetShowDrawer,
    zeriMode,
  });

  const {
    r,
    s,
    pan,
    jianChu,
    zhiFuStarGong,
    zhiShiMenGong,
    xunKong,
    maXing,
    juText,
    zhiFuText,
    zhiShiText,
    jiGongLabel,
    dateTimeLabel,
  } = ctrl.board;

  // 金函日家走独立专业工作室
  if (pan?.isJinhan || ctrl.corePan?.isJinhan) {
    return (
      <QiMenJinhanStudio
        chart={chart}
        onRecalculate={ctrl.handleRecalculate}
        onSave={onSave}
        calculating={calculating}
        sidebarExtra={sidebarExtra}
        showMobileDrawer={ctrl.showDrawer}
        setShowMobileDrawer={ctrl.setShowDrawer}
      />
    );
  }

  const activePaiPanLabel =
    PAIPAN_UI_OPTIONS.find((opt) => Number(opt.value) === ctrl.paiPanType)?.label || "时家";
  const canPinSidebar = !ctrl.compactLayout && (ctrl.viewMode === "pro" || ctrl.isWideDesktop);
  const isPinnedLeft = canPinSidebar && ctrl.pinnedSidebar;
  const activeTopicMeta = QIMEN_TOPICS.find((t) => t.id === ctrl.topic) || QIMEN_TOPICS[0];
  const handleAskAiPrompt = (prompt: string) => requestQuickAsk({ origin: "workbench", prompt });

  return (
    <ResultShell
      kind="qimen"
      as="main"
      title={false}
      rootClassName={`qimen-studio is-mode-${ctrl.viewMode}${ctrl.phone ? " is-phone" : " is-desktop"}`}
      tools={false}
      state={{ empty: !chart?.result, emptyText: notFetched("奇门九宫盘面结果") }}
    >
      <StudioWorkspaceShell
        className="qimen-workspace-shell"
        bodyClassName="qimen-studio-body"
        stageClassName="qimen-stage-col"
        deckClassName="qimen-deck-col"
        dataMode={ctrl.viewMode}
        commandBar={
          <QiMenCommandBar
            viewMode={ctrl.viewMode}
            onViewModeChange={ctrl.setViewMode}
            phone={ctrl.phone}
            boardShape={ctrl.boardShape}
            onBoardShapeChange={ctrl.setBoardShape}
            canRecalculate={Boolean(onRecalculate)}
            paiPanType={ctrl.paiPanType}
            activePaiPanLabel={activePaiPanLabel}
            onQuickPaiPanChange={ctrl.handleQuickPaiPanChange}
            glyphMode={ctrl.glyphMode}
            onGlyphModeChange={ctrl.setGlyphMode}
            wuxingTint={ctrl.wuxingTint}
            onToggleWuxingTint={() => ctrl.setWuxingTint(!ctrl.wuxingTint)}
            showChangSheng={ctrl.showChangSheng}
            onToggleShowChangSheng={() => ctrl.setShowChangSheng(!ctrl.showChangSheng)}
            quickFunctions={ctrl.quick.quickFunctions}
            onAskAi={() =>
              handleAskAiPrompt(
                `请结合此奇门遁甲盘（${juText}，聚焦：${activeTopicMeta.label}）解析${ctrl.activeEvaluation?.pm?.name || `${ctrl.selectedPalace}宫`}与全局要点。`,
              )
            }
            canPinSidebar={canPinSidebar}
            isPinnedLeft={isPinnedLeft}
            onTogglePin={ctrl.togglePinnedSidebar}
            drawerOpen={ctrl.showDrawer}
            onOpenDrawer={() => ctrl.setShowDrawer(true)}
          />
        }
        stage={
          <QiMenStudioStage
            quickError={ctrl.quick.quickError}
            selected={s}
            zhiFuStarGong={zhiFuStarGong}
            zhiShiMenGong={zhiShiMenGong}
            xunKong={xunKong}
            maXing={maXing}
            chartParams={chart.params}
            chartResult={r}
            wuxingTint={ctrl.wuxingTint}
            topic={ctrl.topic}
            activeTopicMeta={activeTopicMeta}
            onTopicChange={ctrl.handleTopicChange}
            topicFocus={ctrl.topicFocus}
            reportNumber={ctrl.reportNumber}
            onReportNumberChange={ctrl.setReportNumber}
            phone={ctrl.phone}
            boardFrameRef={ctrl.boardFrameRef}
            boardShape={ctrl.boardShape}
            palaceEvaluations={ctrl.palaceEvaluations}
            selectedPalace={ctrl.selectedPalace}
            onSelectPalace={ctrl.handleSelectPalace}
            onInspectorSelectPalace={ctrl.setSelectedPalace}
            viewMode={ctrl.viewMode}
            glyphMode={ctrl.glyphMode}
            showChangSheng={ctrl.showChangSheng}
            globalAlerts={ctrl.globalAlerts}
            juText={juText}
            zhiFuText={zhiFuText}
            zhiShiText={zhiShiText}
            jiGongLabel={jiGongLabel}
            jianChu={jianChu}
            paiPanType={ctrl.paiPanType}
            dateTimeLabel={dateTimeLabel}
            calculating={calculating}
            canRecalculate={Boolean(onRecalculate)}
            onTimeStep={ctrl.handleTimeStep}
            onPlotNow={ctrl.quick.plotNow}
            onToggleJianChu={onRecalculate ? ctrl.handleToggleJianChu : undefined}
            inspectorOpen={ctrl.inspectorOpen}
            onCloseInspector={() => ctrl.setInspectorOpen(false)}
            activeEvaluation={ctrl.activeEvaluation}
            pan={pan}
            showInterpretations={ctrl.showInterpretations}
            onAskAiPrompt={handleAskAiPrompt}
          />
        }
        deck={
          <QiMenStudioDeck
            phone={ctrl.phone}
            viewMode={ctrl.viewMode}
            inspectorOpen={ctrl.inspectorOpen}
            onCloseInspector={() => ctrl.setInspectorOpen(false)}
            plainTab={ctrl.plainTab}
            onPlainTabChange={ctrl.handlePlainTabChange}
            proTab={ctrl.proTab}
            onProTabChange={ctrl.handleProTabChange}
            pan={pan}
            corePan={ctrl.corePan}
            chartCategory={ctrl.effectiveOpts.chartCategory}
            palaceEvaluations={ctrl.palaceEvaluations}
            activeEvaluation={ctrl.activeEvaluation}
            globalPatterns={ctrl.globalPatterns}
            globalAlerts={ctrl.globalAlerts}
            topic={ctrl.topic}
            onTopicChange={ctrl.handleTopicChange}
            topicFocus={ctrl.topicFocus}
            reportNumber={ctrl.reportNumber}
            onReportNumberChange={ctrl.setReportNumber}
            readingTopic={ctrl.readingTopic}
            onReadingTopicChange={ctrl.setReadingTopic}
            showInterpretations={ctrl.showInterpretations}
            jiGongLabel={jiGongLabel}
            juText={juText}
            onSelectPalace={ctrl.setSelectedPalace}
            onSwitchToPro={() => ctrl.setViewMode("pro")}
            onAskAiPrompt={handleAskAiPrompt}
            chartParams={chart.params}
            chartResult={r}
            selected={s}
            faSourceOpen={ctrl.faSourceOpen}
            setFaSourceOpen={ctrl.setFaSourceOpen}
            settingsSourceOpen={ctrl.settingsSourceOpen}
            setSettingsSourceOpen={ctrl.setSettingsSourceOpen}
            snapshotOpen={ctrl.snapshotOpen}
            setSnapshotOpen={ctrl.setSnapshotOpen}
            fullSnapshot={ctrl.fullSnapshot}
            exportFullSnapshot={ctrl.exportFullSnapshot}
          />
        }
        settings={
          <QiMenSettingsSidebar
            ref={ctrl.quick.settingsRef}
            onSavePendingChange={ctrl.quick.setSavePending}
            isDrawerMode={!isPinnedLeft}
            chartParams={ctrl.effectiveParams}
            chartResult={r}
            showInterpretations={ctrl.showInterpretations}
            onInterpretationsChange={ctrl.changeInterpretations}
            onRecalculate={ctrl.handleRecalculate}
            onSave={onSave}
            extra={sidebarExtra}
            viewMode={ctrl.viewMode}
            onSwitchToPro={() => ctrl.setViewMode("pro")}
            onCloseDrawer={!isPinnedLeft ? () => ctrl.setShowDrawer(false) : undefined}
          />
        }
        pinnedSidebar={isPinnedLeft}
        pinnedAriaLabel="奇门固定参数栏"
        stageAriaLabel="奇门主盘舞台"
        deckAriaLabel="奇门判读舱"
        settingsDrawerOpen={ctrl.showDrawer && !isPinnedLeft}
        onSettingsDrawerClose={() => ctrl.setShowDrawer(false)}
        settingsDrawerTitle="遁甲设置"
        settingsDrawerAriaLabel="遁甲设置抽屉"
        settingsDrawerPlacement={ctrl.phone ? "bottom" : "left"}
        settingsDrawerClassName="xy-workbench-side qimen-settings-drawer"
      />
    </ResultShell>
  );
};
