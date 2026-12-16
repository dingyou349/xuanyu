import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildManticVerbatimSnapshot, saveManticSnapshot } from "../../ai/original/mantic/index";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { chartZoneCurrentCivil } from "../../components/time/civilZone";
import { pulseAnchorElement, useChartAnchorFocus } from "../../components/workbench/useChartAnchorFocus";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import {
  studioPreferenceStorageKey,
  useStudioBooleanPreference,
  useStudioPreferences,
  useStudioStringPreference,
} from "../../hooks/useStudioPreferences";
import { haptic } from "../../mobile/mobileHaptics";
import { isQimenCoreResult, normalizeQimenCoreResult } from "../../platform/qimen/corePan";
import { readQimenPatternInterpretation, writeQimenPatternInterpretation } from "../../platform/qimen/readingPreferences";
import { shiftAstroCivilTime } from "../shared/civilTime";
import { evaluateGlobalPatterns, evaluatePalaces } from "./qimenEvaluator";
import { detectQimenGlobalAlerts, resolveQimenTopicFocus, type QimenTopicId } from "./qimenGuide";
import type { QimenPlainTab } from "./QiMenPlainDeck";
import type { QimenProTab } from "./QiMenProDeck";
import { useQiMenQuickFunctions } from "./QiMenQuickFunctions";
import { qimenStepSpecForPaiPan } from "./QiMenTimeStepper";
import { readQimenReadingTopic, type QimenReadingTopic } from "./QiMenYongShenPanel";
import {
  buildQimenAiSnapshotLines,
  buildQimenFullSnapshotText,
  exportQimenSnapshotFile,
  extractQimenBoardData,
  resolveQimenAnchorPalace,
} from "./qimenStudioData";
import {
  asRecord,
  type QiMenRecalculateHandler,
  type QiMenRecalculateParams,
  type QiMenStudioChart,
  type UnknownRecord,
} from "./qimenTypes";

const BOARD_SHAPES = ["matrix", "compass"] as const;
const GLYPH_MODES = ["full", "short"] as const;
const QIMEN_BOARD_SHAPE_KEY = studioPreferenceStorageKey("qimen", "boardShape");
const QIMEN_GLYPH_MODE_KEY = studioPreferenceStorageKey("qimen", "glyphMode");
const QIMEN_WUXING_TINT_KEY = studioPreferenceStorageKey("qimen", "wuxingTint");
const QIMEN_CHANGSHENG_KEY = studioPreferenceStorageKey("qimen", "showChangSheng");

export interface UseQiMenStudioControllerArgs {
  chart: QiMenStudioChart;
  onRecalculate?: QiMenRecalculateHandler;
  onSave?: () => void;
  calculating: boolean;
  propShowDrawer?: boolean;
  propSetShowDrawer?: (show: boolean) => void;
  zeriMode: boolean;
}

export function useQiMenStudioController({
  chart,
  onRecalculate,
  onSave,
  calculating,
  propShowDrawer,
  propSetShowDrawer,
  zeriMode,
}: UseQiMenStudioControllerArgs) {
  const [internalDrawer, setInternalDrawer] = useState(false);
  const showDrawer = propShowDrawer ?? internalDrawer;
  const setShowDrawer = propSetShowDrawer ?? setInternalDrawer;
  const phone = useCompactViewport("(max-width: 767px)");
  const compactLayout = useCompactViewport("(max-width: 1023px)");

  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar, isWideDesktop } = useStudioPreferences("qimen");
  const [boardShape, setBoardShape] = useStudioStringPreference<"matrix" | "compass">(
    QIMEN_BOARD_SHAPE_KEY,
    "matrix",
    BOARD_SHAPES,
  );
  const [glyphMode, setGlyphMode] = useStudioStringPreference<"full" | "short">(
    QIMEN_GLYPH_MODE_KEY,
    "full",
    GLYPH_MODES,
  );
  const [wuxingTint, setWuxingTint] = useStudioBooleanPreference(QIMEN_WUXING_TINT_KEY, false);
  const [showChangSheng, setShowChangSheng] = useStudioBooleanPreference(QIMEN_CHANGSHENG_KEY, true);

  // 缓存最近一次经由参数面板/步进条发出的参数，防止抽屉关闭卸载后再点「起局/此刻起局」丢失修改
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

  const chartParamsRec = asRecord(chart.params);
  const effectiveParams = latestParamsRef.current || chartParamsRec;
  const effectiveOpts = asRecord(effectiveParams.options);
  const paiPanType = Number(effectiveParams.paiPanType ?? effectiveOpts.paiPanType ?? 3);

  const board = extractQimenBoardData(chart.result, effectiveParams);
  const {
    r, s, pan, jianChu, zhiFuStarGong, zhiShiMenGong, zhiFuPalace, zhiShiPalace,
    tianChangSheng, diChangSheng, xunKong, maXing, shenMap, xingMap, menMap,
    tianMap, diMap, monthBranch, dayGan, timeGan,
  } = board;

  const corePan = useMemo(
    () => (isQimenCoreResult(chart.result) ? normalizeQimenCoreResult(chart.result, { params: asRecord(chart.params) }) : null),
    [chart.result, chart.params],
  );

  const boardCells = pan?.cells;
  const palaceEvaluations = useMemo(
    () =>
      evaluatePalaces({
        tianMap, diMap, menMap, xingMap, shenMap, zhiFuPalace, zhiShiPalace,
        xunKong, maXing, cells: boardCells, tianChangSheng, diChangSheng,
        monthBranch, dayGan, timeGan,
      }),
    [tianMap, diMap, menMap, xingMap, shenMap, zhiFuPalace, zhiShiPalace, xunKong, maXing, boardCells, tianChangSheng, diChangSheng, monthBranch, dayGan, timeGan],
  );

  const globalPatterns = useMemo(() => evaluateGlobalPatterns(palaceEvaluations), [palaceEvaluations]);
  const globalAlerts = useMemo(() => detectQimenGlobalAlerts(pan, palaceEvaluations), [pan, palaceEvaluations]);

  const [selectedPalace, setSelectedPalace] = useState<string>("巽");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [topic, setTopic] = useState<QimenTopicId>("all");
  const [reportNumber, setReportNumber] = useState("");
  const [readingTopic, setReadingTopic] = useState<QimenReadingTopic>(readQimenReadingTopic);
  const [plainTab, setPlainTab] = useState<QimenPlainTab>("verdict");
  const [proTab, setProTab] = useState<QimenProTab>("overview");
  const [faSourceOpen, setFaSourceOpen] = useState(false);
  const [settingsSourceOpen, setSettingsSourceOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);

  const savedInterpretations = asRecord(chartParamsRec.options).showPatternInterpretation;
  const [showInterpretations, setShowInterpretations] = useState(() =>
    typeof savedInterpretations === "boolean" ? savedInterpretations : readQimenPatternInterpretation(),
  );
  useEffect(() => {
    if (typeof savedInterpretations === "boolean") setShowInterpretations(savedInterpretations);
  }, [savedInterpretations]);

  const changeInterpretations = (show: boolean) => {
    setShowInterpretations(show);
    writeQimenPatternInterpretation(show);
  };

  const topicFocus = useMemo(
    () =>
      resolveQimenTopicFocus({
        topic,
        pan,
        evaluations: palaceEvaluations,
        chartCategory: effectiveOpts.chartCategory,
        reportDigits: reportNumber,
      }),
    [topic, pan, palaceEvaluations, effectiveOpts.chartCategory, reportNumber],
  );

  const activeEvaluation =
    palaceEvaluations.find((e) => e.pKey === selectedPalace) || palaceEvaluations[0];

  const handleSelectPalace = (pKey: string) => {
    haptic("selection");
    setSelectedPalace(pKey);
    if (phone || !((viewMode === "plain" && plainTab === "palace") || (viewMode === "pro" && proTab === "bagong"))) {
      setInspectorOpen(true);
    } else {
      setInspectorOpen(false);
    }
  };

  const handlePlainTabChange = (next: QimenPlainTab) => {
    setPlainTab(next);
    if (next === "palace") setInspectorOpen(false);
  };

  const handleProTabChange = (next: QimenProTab) => {
    setProTab(next);
    if (next === "bagong") setInspectorOpen(false);
  };

  const handleTopicChange = (next: QimenTopicId) => {
    setTopic(next);
    if (next === "wealth" || next === "career" || next === "romance") setReadingTopic(next);
    else if (next === "general") setReadingTopic("shexin");
  };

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

  const handleTimeStep = useCallback(
    (direction: -1 | 1) => {
      if (!onRecalculate) return;
      const base = latestParamsRef.current || asRecord(chart.params);
      const dateStr = String(base.date || r.dateStr || "");
      const timeStr = String(base.time || r.timeStr || "12:00:00");
      if (!dateStr) return;
      try {
        const { step } = qimenStepSpecForPaiPan(paiPanType);
        const next = shiftAstroCivilTime(dateStr, timeStr, step, direction);
        handleRecalculate({ ...base, date: next.date, time: next.time });
      } catch {
        /* invalid timestamp ignored gracefully */
      }
    },
    [onRecalculate, chart.params, r.dateStr, r.timeStr, paiPanType, handleRecalculate],
  );

  const quick = useQiMenQuickFunctions({
    hasResult: Boolean(chart.result && onSave),
    canPlot: Boolean(onRecalculate),
    calculating,
    onFallbackPlot: fallbackPlot,
    onFallbackPlotNow: fallbackPlotNow,
    onFallbackSave: onSave,
  });

  const handleToggleJianChu = useCallback(() => {
    if (!onRecalculate) return;
    if (quick.settingsRef.current) {
      quick.settingsRef.current.setJianChu(!jianChu);
      return;
    }
    const base = latestParamsRef.current || asRecord(chart.params);
    handleRecalculate({ ...base, options: { ...asRecord(base.options), showJianChu: !jianChu } });
  }, [onRecalculate, quick.settingsRef, jianChu, chart.params, handleRecalculate]);

  const handleQuickPaiPanChange = useCallback(
    (nextType: number) => {
      if (!onRecalculate) return;
      if (quick.settingsRef.current) {
        quick.settingsRef.current.setPaiPanType(nextType);
        return;
      }
      const base = latestParamsRef.current || asRecord(chart.params);
      handleRecalculate({ ...base, paiPanType: nextType, options: { ...asRecord(base.options), paiPanType: nextType } });
    },
    [onRecalculate, quick.settingsRef, chart.params, handleRecalculate],
  );

  const fullSnapshot = useMemo(
    () => buildQimenFullSnapshotText(r, pan),
    [
      pan,
      r.snapshotNativeSections,
      r.snapshotSectionsEngine,
      r.nativeOriginalSource,
      r.fullQimenModuleAvailable,
      r.snapshotText,
      r.snapshotEngine,
    ],
  );

  const exportFullSnapshot = () =>
    exportQimenSnapshotFile(fullSnapshot, String(chartParamsRec.date || "排盘"), String(pan?.options?.paiPanLabel || "九宫"));

  useEffect(() => {
    if (!chart?.result || pan?.isJinhan) return;
    const lines = buildQimenAiSnapshotLines({
      r, s, pan, chartParams: asRecord(chart.params),
      shenMap, xingMap, menMap, tianMap, diMap,
      zhiFuStarGong, zhiShiMenGong, xunKong, maXing,
    });
    if (!lines) return;
    const snapshotId = zeriMode ? "zeri.qimen.pan" : "qimen.pan";
    if (!zeriMode) saveManticSnapshot("qimen", () => buildManticVerbatimSnapshot("qimen", pan), "九宫盘");
    return registerAiSnapshot(snapshotId, () => ({
      id: snapshotId,
      title: zeriMode ? "奇门择日九宫格局" : "奇门遁甲九宫格局",
      text: lines.join("\n"),
    }));
  }, [r, s, pan, chart.result, chart.params, shenMap, xingMap, menMap, tianMap, diMap, zhiFuStarGong, zhiShiMenGong, xunKong, maXing, zeriMode]);

  const boardFrameRef = useRef<HTMLDivElement>(null);

  useChartAnchorFocus(["qimen", "dunjia"], (anchor) => {
    const matchedKey = resolveQimenAnchorPalace(anchor, palaceEvaluations);
    if (matchedKey) {
      setSelectedPalace(matchedKey);
      if (!((viewMode === "plain" && plainTab === "palace") || (viewMode === "pro" && proTab === "bagong"))) {
        setInspectorOpen(true);
      }
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const frame = boardFrameRef.current;
        const selectedEl = frame?.querySelector(".qimen-cell.is-selected, .is-selected");
        pulseAnchorElement(selectedEl || frame);
      });
    });
  });

  return {
    showDrawer, setShowDrawer, phone, compactLayout,
    viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar, isWideDesktop,
    boardShape, setBoardShape, glyphMode, setGlyphMode,
    wuxingTint, setWuxingTint, showChangSheng, setShowChangSheng,
    handleRecalculate, effectiveParams, effectiveOpts, paiPanType,
    board, corePan, palaceEvaluations, globalPatterns, globalAlerts,
    selectedPalace, setSelectedPalace, inspectorOpen, setInspectorOpen,
    topic, reportNumber, setReportNumber, readingTopic, setReadingTopic,
    plainTab, proTab, faSourceOpen, setFaSourceOpen,
    settingsSourceOpen, setSettingsSourceOpen, snapshotOpen, setSnapshotOpen,
    showInterpretations, changeInterpretations, topicFocus, activeEvaluation,
    handleSelectPalace, handlePlainTabChange, handleProTabChange, handleTopicChange,
    handleTimeStep, quick, handleToggleJianChu, handleQuickPaiPanChange,
    fullSnapshot, exportFullSnapshot, boardFrameRef,
  };
}
