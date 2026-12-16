import React from "react";
import type { QimenCorePan } from "../../platform/qimen/corePan";
import { QimenCoreFamiliesPanel } from "./QimenCoreFamiliesPanel";
import { QimenCoreSectionsPanel } from "./QimenCoreSectionsPanel";
import type { GlobalPattern, PalaceEvaluation } from "./qimenEvaluator";
import type { QimenGlobalAlert, QimenTopicFocus, QimenTopicId } from "./qimenGuide";
import { QiMenPalaceInspectorCard } from "./QiMenPalaceInspectorCard";
import { QiMenPlainDeck, type QimenPlainTab } from "./QiMenPlainDeck";
import { QiMenProDeck, type QimenProTab } from "./QiMenProDeck";
import type { QimenReadingTopic } from "./QiMenYongShenPanel";
import type { QiMenChartParamsInput, QimenPanData, UnknownRecord } from "./qimenTypes";

export interface QiMenStudioDeckProps {
  phone: boolean;
  viewMode: "plain" | "pro";
  inspectorOpen: boolean;
  onCloseInspector: () => void;
  plainTab: QimenPlainTab;
  onPlainTabChange: (tab: QimenPlainTab) => void;
  proTab: QimenProTab;
  onProTabChange: (tab: QimenProTab) => void;
  pan?: QimenPanData;
  corePan: QimenCorePan | null;
  chartCategory: unknown;
  palaceEvaluations: PalaceEvaluation[];
  activeEvaluation: PalaceEvaluation;
  globalPatterns: GlobalPattern[];
  globalAlerts: QimenGlobalAlert[];
  topic: QimenTopicId;
  onTopicChange: (next: QimenTopicId) => void;
  topicFocus: QimenTopicFocus;
  reportNumber: string;
  onReportNumberChange: (next: string) => void;
  readingTopic: QimenReadingTopic;
  onReadingTopicChange: (next: QimenReadingTopic) => void;
  showInterpretations: boolean;
  jiGongLabel: string;
  juText: string;
  onSelectPalace: (pKey: string) => void;
  onSwitchToPro: () => void;
  onAskAiPrompt: (prompt: string) => void;
  chartParams?: QiMenChartParamsInput;
  chartResult: UnknownRecord;
  selected: UnknownRecord;
  faSourceOpen: boolean;
  setFaSourceOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  settingsSourceOpen: boolean;
  setSettingsSourceOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  snapshotOpen: boolean;
  setSnapshotOpen: (open: boolean | ((v: boolean) => boolean)) => void;
  fullSnapshot: string;
  exportFullSnapshot: () => void;
}

export const QiMenStudioDeck: React.FC<QiMenStudioDeckProps> = ({
  phone,
  viewMode,
  inspectorOpen,
  onCloseInspector,
  plainTab,
  onPlainTabChange,
  proTab,
  onProTabChange,
  pan,
  corePan,
  chartCategory,
  palaceEvaluations,
  activeEvaluation,
  globalPatterns,
  globalAlerts,
  topic,
  onTopicChange,
  topicFocus,
  reportNumber,
  onReportNumberChange,
  readingTopic,
  onReadingTopicChange,
  showInterpretations,
  jiGongLabel,
  juText,
  onSelectPalace,
  onSwitchToPro,
  onAskAiPrompt,
  chartParams,
  chartResult,
  selected,
  faSourceOpen,
  setFaSourceOpen,
  settingsSourceOpen,
  setSettingsSourceOpen,
  snapshotOpen,
  setSnapshotOpen,
  fullSnapshot,
  exportFullSnapshot,
}) => {
  const showDesktopInspector =
    !phone &&
    inspectorOpen &&
    Boolean(activeEvaluation) &&
    !(viewMode === "plain" && plainTab === "palace") &&
    !(viewMode === "pro" && proTab === "bagong");

  const codexExtra = (
    <>
      {corePan && <QimenCoreSectionsPanel sections={corePan.sections} />}
      {corePan && corePan.mode === "overall" && (
        <QimenCoreFamiliesPanel families={corePan.families} primaryFamily={corePan.primaryFamily} />
      )}
    </>
  );

  return (
    <>
      {showDesktopInspector && activeEvaluation && (
        <QiMenPalaceInspectorCard
          evaluation={activeEvaluation}
          pan={pan}
          showInterpretations={showInterpretations}
          globalAlerts={globalAlerts}
          jiGongLabel={jiGongLabel}
          onSelectPalace={onSelectPalace}
          onClose={onCloseInspector}
          onAskAi={(ev: PalaceEvaluation) =>
            onAskAiPrompt(
              `请结合此奇门遁甲盘（${juText}）详细解读${ev.pm.name}（${ev.shen} · ${ev.xing} · ${ev.men} · 天${ev.tian}地${ev.di}）的格局与克应。`,
            )
          }
        />
      )}
      {viewMode === "plain" ? (
        <QiMenPlainDeck
          activeTab={plainTab}
          onTabChange={onPlainTabChange}
          pan={pan}
          chartCategory={chartCategory}
          palaceEvaluations={palaceEvaluations}
          activeEvaluation={activeEvaluation}
          globalPatterns={globalPatterns}
          globalAlerts={globalAlerts}
          topic={topic}
          onTopicChange={onTopicChange}
          topicFocus={topicFocus}
          reportDigits={reportNumber}
          onReportDigitsChange={onReportNumberChange}
          readingTopic={readingTopic}
          onReadingTopicChange={onReadingTopicChange}
          showInterpretations={showInterpretations}
          jiGongLabel={jiGongLabel}
          onSelectPalace={onSelectPalace}
          onSwitchToPro={onSwitchToPro}
          onAskAiPrompt={onAskAiPrompt}
        />
      ) : (
        <QiMenProDeck
          activeTab={proTab}
          onTabChange={onProTabChange}
          showInterpretations={showInterpretations}
          globalPatterns={globalPatterns}
          globalAlerts={globalAlerts}
          activeEvaluation={activeEvaluation}
          palaceEvaluations={palaceEvaluations}
          onSelectPalace={onSelectPalace}
          chartParams={chartParams}
          chartResult={chartResult}
          selected={selected}
          jiGongLabel={jiGongLabel}
          reportNumber={reportNumber}
          onReportNumberChange={onReportNumberChange}
          readingTopic={readingTopic}
          onReadingTopicChange={onReadingTopicChange}
          faSourceOpen={faSourceOpen}
          setFaSourceOpen={setFaSourceOpen}
          settingsSourceOpen={settingsSourceOpen}
          setSettingsSourceOpen={setSettingsSourceOpen}
          snapshotOpen={snapshotOpen}
          setSnapshotOpen={setSnapshotOpen}
          fullSnapshot={fullSnapshot}
          exportFullSnapshot={exportFullSnapshot}
          onAskAiPrompt={onAskAiPrompt}
          codexExtra={codexExtra}
        />
      )}
    </>
  );
};
