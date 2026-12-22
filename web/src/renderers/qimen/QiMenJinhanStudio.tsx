import "@/styles/modules/qimen/qimen-studio.css";
import "@/styles/modules/qimen/qimen-ios27.css";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { buildDunJiaSnapshotText } from "../../platform/qimen/DunJiaCalc";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { buildCoreJinhanSnapshotText, isQimenCoreResult, normalizeQimenCoreResult } from "../../platform/qimen/corePan";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import { ResultShell } from "../result-shell/ResultShell";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import { chartZoneCurrentCivil } from "../../components/time/civilZone";
import { shiftAstroCivilTime } from "../shared/civilTime";
import { evaluateGlobalPatterns } from "./qimenEvaluator";
import {
  buildJinhanAiSnapshotLines,
  buildJinhanPalaceEvaluations,
  jinhanPalaceKey,
  QiMenJinhanBoard,
  QiMenJinhanCommandBar,
  QiMenJinhanOverview,
  QiMenJinhanPalaceDetail,
  QiMenJinhanResolution,
} from "./QiMenJinhanBoard";
import { QiMenJinhanCasePanel, useQiMenJinhanCases } from "./QiMenJinhanCasePanel";
import { QiMenMasthead } from "./QiMenMasthead";
import { QiMenTimeStepper } from "./QiMenTimeStepper";
import { QiMenProDeck, type QimenProTab } from "./QiMenProDeck";
import { QiMenSettingsSidebar } from "./QiMenSettingsSidebar";
import { useQiMenQuickFunctions } from "./QiMenQuickFunctions";
import { readQimenReadingTopic, type QimenReadingTopic } from "./QiMenYongShenPanel";
import type { QiMenStudioProps } from "./QiMenStudio";
import {
  asQimenPan,
  asRecord,
  isRecord,
  type QiMenRecalculateParams,
  type QimenJinhanCell,
  type QimenJinhanInfo,
  type UnknownRecord,
} from "./qimenTypes";

function toJinhanCells(rawCells: unknown): QimenJinhanCell[] {
  if (!Array.isArray(rawCells)) return [];
  return rawCells.filter((entry): entry is QimenJinhanCell => isRecord(entry));
}

export const QiMenJinhanStudio: React.FC<QiMenStudioProps> = ({
  chart,
  onRecalculate,
  onSave,
  calculating = false,
  sidebarExtra,
  showMobileDrawer: propShowDrawer,
  setShowMobileDrawer: propSetShowDrawer,
}) => {
  const result = asRecord(chart.result);
  const pan = asQimenPan(result.pan);
  const corePan = isQimenCoreResult(result) ? normalizeQimenCoreResult(result, { params: asRecord(chart.params) }) : null;
  const effectivePan = pan ?? (corePan ? asQimenPan(corePan) : undefined);
  const jinhan: QimenJinhanInfo = effectivePan?.jinhan ?? {};

  const [selected, setSelected] = useState("坎");
  const [proTab, setProTab] = useState<QimenProTab>("overview");
  const [internalDrawer, setInternalDrawer] = useState(false);
  const showDrawer = propShowDrawer ?? internalDrawer;
  const setShowDrawer = propSetShowDrawer ?? setInternalDrawer;
  const phone = useCompactViewport("(max-width: 767px)");
  const compactLayout = useCompactViewport("(max-width: 1023px)");
  const { pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("qimen", { forcePro: true });

  const latestParamsRef = useRef<UnknownRecord>(asRecord(chart.params));
  useEffect(() => {
    if (chart.params) latestParamsRef.current = asRecord(chart.params);
  }, [chart.params]);

  const handleRecalculate = useCallback(
    (updatedParams?: QiMenRecalculateParams, updatedName?: string) => {
      if (updatedParams) latestParamsRef.current = updatedParams;
      if (updatedName !== undefined) onRecalculate?.(updatedParams, updatedName);
      else onRecalculate?.(updatedParams);
    },
    [onRecalculate],
  );

  const fallbackPlot = useCallback(() => {
    if (!onRecalculate) return;
    handleRecalculate({ ...latestParamsRef.current });
  }, [onRecalculate, handleRecalculate]);

  const fallbackPlotNow = useCallback((): string | undefined => {
    if (!onRecalculate) return undefined;
    const base = latestParamsRef.current || asRecord(chart.params);
    const zone = String(base.zone || "+08:00");
    try {
      const now = chartZoneCurrentCivil(new Date(), zone);
      handleRecalculate({ ...base, date: now.date, time: now.time, zone });
      return undefined;
    } catch {
      return "时区无效，无法取此刻。请检查时区后重试。";
    }
  }, [onRecalculate, chart.params, handleRecalculate]);

  const quick = useQiMenQuickFunctions({
    hasResult: Boolean(chart.result && onSave),
    canPlot: Boolean(onRecalculate),
    calculating,
    onFallbackPlot: fallbackPlot,
    onFallbackPlotNow: fallbackPlotNow,
    onFallbackSave: onSave,
  });

  const cells = toJinhanCells(effectivePan?.cells);
  const detail = cells.find((c) => jinhanPalaceKey(c.palaceName) === selected);
  const provenance =
    result.snapshotEngine === "rust-original-windows-jinhan"
      ? "金函全文"
      : corePan
        ? corePan.provenance
        : pan?.algorithmProvenance || "标准排盘";
  const hasJinhanPan = Boolean(effectivePan?.jinhan && cells.length === 9 && provenance);

  useEffect(() => {
    if (!hasJinhanPan) return;
    const lines = buildJinhanAiSnapshotLines({
      params: asRecord(chart.params),
      provenance,
      jinhan,
      effectivePan,
      cells,
    });
    return registerAiSnapshot("qimen.jinhan", () => ({
      id: "qimen.jinhan",
      title: "奇门金函日家（六十甲子）",
      text: lines.join("\n"),
    }));
  }, [result, cells, chart.params, hasJinhanPan, provenance, effectivePan, jinhan]);

  const snapshot = hasJinhanPan
    ? typeof result.snapshotText === "string" && result.snapshotEngine === "rust-original-windows-jinhan"
      ? result.snapshotText
      : pan?.jinhan
        ? buildDunJiaSnapshotText(pan)
        : buildCoreJinhanSnapshotText(corePan)
    : "";
  const menPai = String(effectivePan?.options?.jinhanMenPai || jinhan.menPai || (corePan ? "" : "book"));

  const cases = useQiMenJinhanCases({
    chartParams: chart.params,
    jinhan,
    menPai,
    snapshot,
    effectivePan,
    canRecalculate: Boolean(onRecalculate),
    onRecalculate: handleRecalculate,
    onSave,
  });

  const [reportNumber, setReportNumber] = useState("");
  const [readingTopic, setReadingTopic] = useState<QimenReadingTopic>(readQimenReadingTopic);
  const [faSourceOpen, setFaSourceOpen] = useState(false);
  const [settingsSourceOpen, setSettingsSourceOpen] = useState(false);

  if (!hasJinhanPan) {
    return <p role="alert">金函盘数据暂未完整生成，请重新起局。</p>;
  }

  const changeMenPai = (value: string) => {
    if (!onRecalculate) {
      cases.setNotice("当前暂无法切换排法，请稍后重试。");
      return;
    }
    if (value !== "book" && value !== "shun") return;
    cases.setNotice("按当前原始日期和时间重新排金函盘。");
    handleRecalculate({
      ...latestParamsRef.current,
      options: { ...asRecord(latestParamsRef.current.options), paiPanType: 6, jinhanMenPai: value },
      paiPanType: 6,
    });
  };

  const handleDayStep = (direction: -1 | 1) => {
    if (!onRecalculate) return;
    const base = latestParamsRef.current || asRecord(chart.params);
    const dateStr = String(base.date || result.dateStr || "");
    const timeStr = String(base.time || result.timeStr || "12:00:00");
    if (!dateStr) return;
    try {
      const next = shiftAstroCivilTime(dateStr, timeStr, "1d", direction);
      handleRecalculate({ ...base, date: next.date, time: next.time, paiPanType: 6 });
    } catch {
      /* ignore invalid timestamp */
    }
  };

  const handleToggleJianChu = () => {
    if (!onRecalculate) return;
    if (quick.settingsRef.current) {
      quick.settingsRef.current.setJianChu(!effectivePan?.jianChu);
      return;
    }
    const base = latestParamsRef.current || asRecord(chart.params);
    handleRecalculate({
      ...base,
      options: { ...asRecord(base.options), showJianChu: !effectivePan?.jianChu },
    });
  };

  const handleQuickPaiPanChange = (nextType: number) => {
    if (!onRecalculate) return;
    if (quick.settingsRef.current) {
      quick.settingsRef.current.setPaiPanType(nextType);
      return;
    }
    const base = latestParamsRef.current || asRecord(chart.params);
    const nextOpts = { ...asRecord(base.options), paiPanType: nextType };
    handleRecalculate({ ...base, paiPanType: nextType, options: nextOpts });
  };

  const evaluations = buildJinhanPalaceEvaluations(cells);
  const activeEvaluation = evaluations.find((e) => e.pKey === selected) || evaluations[0];
  const selectedFields = asRecord(result.selected);
  const isPinnedLeft = !compactLayout && pinnedSidebar;

  const casePanel = (
    <QiMenJinhanCasePanel
      provenance={provenance}
      menPai={menPai}
      onChangeMenPai={changeMenPai}
      caseName={cases.caseName}
      onCaseNameChange={cases.setCaseName}
      savedCases={cases.savedCases}
      caseId={cases.caseId}
      onCaseIdChange={cases.setCaseId}
      hasSelectedCase={Boolean(cases.selectedCase)}
      notice={cases.notice}
      onNoticeConsumed={() => cases.setNotice("")}
      showSnapshot={cases.showSnapshot}
      onToggleSnapshot={() => cases.setShowSnapshot((x) => !x)}
      snapshot={snapshot}
      onSaveCase={cases.saveCase}
      onRestoreCase={cases.restoreCase}
      onDeleteCase={cases.deleteCase}
      onExportSnapshot={cases.exportSnapshot}
    />
  );

  const dateTimeLabel = [
    String(latestParamsRef.current?.date || result.dateStr || ""),
    String(latestParamsRef.current?.time || result.timeStr || "").slice(0, 5),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <ResultShell
      kind="qimen"
      as="main"
      title={false}
      tools={false}
      rootClassName={`qimen-studio qimen-jinhan-studio${phone ? " is-phone" : " is-desktop"}`}
      ariaLabel="金函日家奇门盘"
    >
      <StudioWorkspaceShell
        className="qimen-workspace-shell"
        bodyClassName="qimen-studio-body"
        stageClassName="qimen-stage-col"
        deckClassName="qimen-deck-col"
        dataMode="pro"
        commandBar={
          <QiMenJinhanCommandBar
            jinhan={jinhan}
            phone={phone}
            compactLayout={compactLayout}
            canRecalculate={Boolean(onRecalculate)}
            menPai={menPai}
            onChangeMenPai={changeMenPai}
            onQuickPaiPanChange={handleQuickPaiPanChange}
            quickFunctions={quick.quickFunctions}
            onAskAi={() =>
              requestQuickAsk({
                origin: "workbench",
                prompt: `请解读此金函日家奇门盘（${jinhan.dayGz || ""}日 ${jinhan.pantype || ""}盘）的${selected}宫与当日喜神/大吉方位。`,
              })
            }
            isPinnedLeft={isPinnedLeft}
            onTogglePin={togglePinnedSidebar}
            drawerOpen={showDrawer}
            onOpenDrawer={() => setShowDrawer(true)}
          />
        }
        stage={
          <div className="qimen-stage-inner">
            <QiMenMasthead
              selected={selectedFields}
              zhiFuStarGong={[]}
              zhiShiMenGong={[]}
              xunKong={{}}
              maXing={{}}
              chartParams={chart.params}
              chartResult={{ ...result, pan: effectivePan, modeLabel: "日家·古籍金函系" }}
            />
            <QiMenJinhanBoard
              cells={cells}
              selected={selected}
              onSelect={setSelected}
              jianChu={effectivePan?.jianChu}
            />
            <QiMenTimeStepper
              paiPanType={6}
              juText={`${jinhan.dayGz || "—"}日 · ${jinhan.pantype || "—"}盘`}
              dateTimeLabel={dateTimeLabel}
              calculating={calculating}
              canStep={Boolean(onRecalculate)}
              onStep={handleDayStep}
              onPlotNow={quick.plotNow}
              showJianChu={Boolean(effectivePan?.jianChu)}
              onToggleJianChu={onRecalculate ? handleToggleJianChu : undefined}
              showLegend={false}
            />
          </div>
        }
        deck={
          <QiMenProDeck
            activeTab={proTab}
            onTabChange={setProTab}
            showInterpretations
            globalPatterns={evaluateGlobalPatterns(evaluations)}
            globalAlerts={[]}
            activeEvaluation={activeEvaluation}
            palaceEvaluations={evaluations}
            onSelectPalace={setSelected}
            chartParams={chart.params}
            chartResult={{ ...result, pan: effectivePan }}
            selected={selectedFields}
            reportNumber={reportNumber}
            onReportNumberChange={setReportNumber}
            readingTopic={readingTopic}
            onReadingTopicChange={setReadingTopic}
            faSourceOpen={faSourceOpen}
            setFaSourceOpen={setFaSourceOpen}
            settingsSourceOpen={settingsSourceOpen}
            setSettingsSourceOpen={setSettingsSourceOpen}
            snapshotOpen={cases.showSnapshot}
            setSnapshotOpen={cases.setShowSnapshot}
            fullSnapshot={snapshot}
            exportFullSnapshot={cases.exportSnapshot}
            overviewContent={
              <QiMenJinhanOverview
                selected={selected}
                detail={detail}
                jinhan={jinhan}
                effectivePan={effectivePan}
                casePanel={casePanel}
              />
            }
            palaceDetailContent={
              <QiMenJinhanPalaceDetail detail={detail} activeEvaluation={activeEvaluation} />
            }
            resolutionContent={<QiMenJinhanResolution />}
            hideExtensions
            codexExtra={casePanel}
          />
        }
        settings={
          <QiMenSettingsSidebar
            ref={quick.settingsRef}
            onSavePendingChange={quick.setSavePending}
            isDrawerMode={!isPinnedLeft}
            chartParams={latestParamsRef.current}
            chartResult={result}
            onRecalculate={handleRecalculate}
            onSave={onSave}
            extra={sidebarExtra}
            viewMode="pro"
            onCloseDrawer={!isPinnedLeft ? () => setShowDrawer(false) : undefined}
          />
        }
        pinnedSidebar={isPinnedLeft}
        pinnedAriaLabel="金函固定参数栏"
        stageAriaLabel="金函日家盘面"
        deckAriaLabel="金函判读舱"
        settingsDrawerOpen={showDrawer && !isPinnedLeft}
        onSettingsDrawerClose={() => setShowDrawer(false)}
        settingsDrawerTitle="遁甲设置"
        settingsDrawerAriaLabel="遁甲设置抽屉"
        settingsDrawerPlacement={phone ? "bottom" : "left"}
        settingsDrawerClassName="xy-workbench-side qimen-settings-drawer"
      />
    </ResultShell>
  );
};
