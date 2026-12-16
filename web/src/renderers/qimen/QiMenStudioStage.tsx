import React from "react";
import type { JianChuRing } from "../../platform/calendar/jianChu";
import { QiMenCompassWheel } from "./QiMenCompassWheel";
import { QiMenMasthead } from "./QiMenMasthead";
import { QiMenPalaceInspectorCard } from "./QiMenPalaceInspectorCard";
import { QiMenPalaceMatrix } from "./QiMenPalaceMatrix";
import { QiMenTimeStepper } from "./QiMenTimeStepper";
import { QiMenTopicBar } from "./QiMenTopicBar";
import type { PalaceEvaluation } from "./qimenEvaluator";
import type { QimenGlobalAlert, QimenTopicFocus, QimenTopicId, QimenTopicMeta } from "./qimenGuide";
import { asRecord, type QiMenChartParamsInput, type QimenPanData, type UnknownRecord } from "./qimenTypes";

export interface QiMenStudioStageProps {
  quickError: string;
  selected: UnknownRecord;
  zhiFuStarGong: unknown[];
  zhiShiMenGong: unknown[];
  xunKong: UnknownRecord;
  maXing: UnknownRecord;
  chartParams?: QiMenChartParamsInput;
  chartResult: UnknownRecord;
  wuxingTint: boolean;
  topic: QimenTopicId;
  activeTopicMeta: QimenTopicMeta;
  onTopicChange: (next: QimenTopicId) => void;
  topicFocus: QimenTopicFocus;
  reportNumber: string;
  onReportNumberChange: (next: string) => void;
  phone: boolean;
  boardFrameRef: React.RefObject<HTMLDivElement | null>;
  boardShape: "matrix" | "compass";
  palaceEvaluations: PalaceEvaluation[];
  selectedPalace: string;
  onSelectPalace: (pKey: string) => void;
  onInspectorSelectPalace: (pKey: string) => void;
  viewMode: "plain" | "pro";
  glyphMode: "full" | "short";
  showChangSheng: boolean;
  globalAlerts: QimenGlobalAlert[];
  juText: string;
  zhiFuText: string;
  zhiShiText: string;
  jiGongLabel: string;
  jianChu?: JianChuRing;
  paiPanType: number;
  dateTimeLabel: string;
  calculating: boolean;
  canRecalculate: boolean;
  onTimeStep: (direction: -1 | 1) => void;
  onPlotNow: () => void;
  onToggleJianChu?: () => void;
  inspectorOpen: boolean;
  onCloseInspector: () => void;
  activeEvaluation?: PalaceEvaluation;
  pan?: QimenPanData;
  showInterpretations: boolean;
  onAskAiPrompt: (prompt: string) => void;
}

export const QiMenStudioStage: React.FC<QiMenStudioStageProps> = ({
  quickError,
  selected,
  zhiFuStarGong,
  zhiShiMenGong,
  xunKong,
  maXing,
  chartParams,
  chartResult,
  wuxingTint,
  topic,
  activeTopicMeta,
  onTopicChange,
  topicFocus,
  reportNumber,
  onReportNumberChange,
  phone,
  boardFrameRef,
  boardShape,
  palaceEvaluations,
  selectedPalace,
  onSelectPalace,
  onInspectorSelectPalace,
  viewMode,
  glyphMode,
  showChangSheng,
  globalAlerts,
  juText,
  zhiFuText,
  zhiShiText,
  jiGongLabel,
  jianChu,
  paiPanType,
  dateTimeLabel,
  calculating,
  canRecalculate,
  onTimeStep,
  onPlotNow,
  onToggleJianChu,
  inspectorOpen,
  onCloseInspector,
  activeEvaluation,
  pan,
  showInterpretations,
  onAskAiPrompt,
}) => {
  const chartParamsRec = asRecord(chartParams);
  return (
    <div className="qimen-stage-inner">
      {quickError && (
        <p role="alert" className="qimen-quick-error">
          {quickError}
        </p>
      )}

      <QiMenMasthead
        selected={selected}
        zhiFuStarGong={zhiFuStarGong}
        zhiShiMenGong={zhiShiMenGong}
        xunKong={xunKong}
        maXing={maXing}
        chartParams={chartParams}
        chartResult={chartResult}
        wuxingTint={wuxingTint}
        boardTagTitle={`用户选择局法：${String(asRecord(chartParamsRec.options).qijuMethod ?? "")}　核心原始局法：${String(chartResult.qijuMethod ?? "")}　maoshan/wurun 在核心返回标签中仍归为 chaibu，算法按 option3/4 执行；此处保留原始标签与保存的输入。`}
      />

      <QiMenTopicBar
        topic={topic}
        onTopicChange={onTopicChange}
        topicFocus={topicFocus}
        reportDigits={reportNumber}
        onReportDigitsChange={onReportNumberChange}
        compact={phone}
        onAskTopicAi={() =>
          onAskAiPrompt(
            `请结合此奇门遁甲盘（${juText}）针对「${activeTopicMeta.label}」详解${activeTopicMeta.aiPromptFocus}，并结合主客宫生克（${topicFocus.relation?.headline || ""}）给出可执行建议。`,
          )
        }
      />

      <div ref={boardFrameRef} className="qimen-board-frame" data-capture-chart-only>
        {boardShape === "compass" ? (
          <QiMenCompassWheel
            palaceEvaluations={palaceEvaluations}
            selectedPalace={selectedPalace}
            onSelectPalace={onSelectPalace}
            viewMode={viewMode}
            glyphMode={glyphMode}
            topicFocus={topicFocus}
            globalAlerts={globalAlerts}
            juText={juText}
            zhiFuText={zhiFuText}
            zhiShiText={zhiShiText}
          />
        ) : (
          <QiMenPalaceMatrix
            palaceEvaluations={palaceEvaluations}
            selectedPalace={selectedPalace}
            onSelectPalace={onSelectPalace}
            viewMode={viewMode}
            glyphMode={glyphMode}
            wuxingTint={wuxingTint}
            showChangSheng={viewMode === "pro" && showChangSheng}
            topicFocus={topicFocus}
            globalAlerts={globalAlerts}
            juText={juText}
            jiGongLabel={jiGongLabel}
            jianChu={jianChu}
          />
        )}
      </div>

      <QiMenTimeStepper
        paiPanType={paiPanType}
        juText={juText}
        dateTimeLabel={dateTimeLabel}
        calculating={calculating}
        canStep={canRecalculate}
        onStep={onTimeStep}
        onPlotNow={onPlotNow}
        showJianChu={Boolean(jianChu)}
        onToggleJianChu={onToggleJianChu}
        showLegend={boardShape === "matrix"}
      />

      {phone && inspectorOpen && activeEvaluation && (
        <div className="qimen-mobile-inspector-dock">
          <QiMenPalaceInspectorCard
            evaluation={activeEvaluation}
            pan={pan}
            showInterpretations={showInterpretations}
            globalAlerts={globalAlerts}
            jiGongLabel={jiGongLabel}
            onSelectPalace={onInspectorSelectPalace}
            onClose={onCloseInspector}
            onAskAi={(ev: PalaceEvaluation) =>
              onAskAiPrompt(
                `请结合此奇门遁甲盘（${juText}）详细解读${ev.pm.name}（${ev.shen} · ${ev.xing} · ${ev.men} · 天${ev.tian}地${ev.di}）的格局与克应。`,
              )
            }
          />
        </div>
      )}
    </div>
  );
};
