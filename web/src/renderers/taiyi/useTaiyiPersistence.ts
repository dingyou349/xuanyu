import { useEffect, useRef, useState } from "react";
import type { Chart } from "../../types";
import { taiyiSnapshotMeta } from "../../platform/taiyi/case";
import { archiveRepository } from "../../archive/repository";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";
import { chartZoneCurrentCivil, shiftAstroCivilTime } from "../shared/civilTime";
import { buildTaiyiAiSnapshotLines, buildTaiyiFormattedSnapshot } from "./taiyiDerived";
import { isRecord, type TaiyiChartInput, type TaiyiDerivedSuccess, type TaiyiPanData } from "./taiyiTypes";

export interface UseTaiyiPersistenceArgs {
  chart?: TaiyiChartInput;
  sourceKey: string;
  zeriMode: boolean;
  pan: TaiyiPanData | null;
  computedNongli: unknown;
  derivedSuccess: TaiyiDerivedSuccess | null;
  schoolBasis: string | null | undefined;
  displaySource: "backend" | "local" | "none";
  effectiveParams: Record<string, unknown>;
  timePlace: TimePlaceValue;
  latitude?: number;
  longitude?: number;
  style: number;
  tn: number;
  yearBound: "pillar" | "lunar";
  dayConst: "sync" | "literal";
  sex: number;
  timeBasis: "direct" | "trueSolar";
  after23: number;
  lateZi: number;
  gameTheory: number;
  showBoardMark: boolean;
  school: Record<string, string>;
  gameLabel: string;
  juText: string | null;
  restoredCase: boolean;
  backendPending: boolean;
  currentCase: Chart | null;
  currentDraft: Chart;
  onWorkspaceChange?(current: Chart): void;
  onSetCastPlace: (value: TimePlaceValue) => void;
  onRecalculate: () => void;
}

export function useTaiyiPersistence({
  chart,
  sourceKey,
  zeriMode,
  pan,
  computedNongli,
  derivedSuccess,
  schoolBasis,
  displaySource,
  effectiveParams,
  timePlace,
  latitude,
  longitude,
  style,
  tn,
  yearBound,
  dayConst,
  sex,
  timeBasis,
  after23,
  lateZi,
  gameTheory,
  showBoardMark,
  school,
  gameLabel,
  juText,
  restoredCase,
  backendPending,
  currentCase,
  currentDraft,
  onWorkspaceChange,
  onSetCastPlace,
  onRecalculate,
}: UseTaiyiPersistenceArgs) {
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState("");
  const [quickError, setQuickError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const mounted = useRef(false);
  const activeSource = useRef(sourceKey);
  activeSource.current = sourceKey;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setCaseOpen(false);
    setCaseBusy(false);
    setCaseError("");
    setCaseMessage("");
    setQuickError("");
  }, [sourceKey]);

  useEffect(() => {
    const snapshotKey = zeriMode ? "taiyizeri" : "taiyi";
    if (!pan || (!zeriMode && !restoredCase && backendPending)) {
      invalidateTechniqueSnapshot(snapshotKey);
      return;
    }
    const lines = buildTaiyiAiSnapshotLines({
      pan,
      derived: derivedSuccess,
      schoolBasis,
      nongli: isRecord(computedNongli) ? computedNongli : null,
      displaySource,
      date: effectiveParams.date,
      time: effectiveParams.time,
      zone: effectiveParams.zone,
      cityName: timePlace.cityName,
      latitude: timePlace.latitude,
      longitude: timePlace.longitude,
      timeBasis,
      after23,
      gameLabel,
      juText,
    });
    const snapshot = buildTaiyiFormattedSnapshot({
      pan,
      dateStr: effectiveParams.date ? String(effectiveParams.date) : "",
      timeStr: effectiveParams.time ? String(effectiveParams.time) : "",
      style,
      tn,
      yearBound,
      dayConst,
      timeBasis,
      after23,
      displaySource,
      gameLabel,
      includeRealtimeMeta: true,
    });
    if (snapshot) {
      saveTechniqueSnapshot(snapshotKey, snapshot, {
        tab: "太乙盘",
        sourceSignature: sourceKey,
        zone: effectiveParams.zone,
        ...(!zeriMode ? taiyiSnapshotMeta(chart, currentCase) : {}),
      });
    } else {
      invalidateTechniqueSnapshot(snapshotKey);
    }
    return registerAiSnapshot("taiyi.pan", () => ({
      id: "taiyi.pan",
      title: "太乙神数十六宫",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [
    computedNongli,
    pan,
    juText,
    derivedSuccess,
    schoolBasis,
    effectiveParams.date,
    effectiveParams.time,
    effectiveParams.zone,
    timePlace.cityName,
    timePlace.latitude,
    timePlace.longitude,
    timeBasis,
    after23,
    displaySource,
    style,
    tn,
    yearBound,
    dayConst,
    sourceKey,
    gameLabel,
    zeriMode,
    chart,
    currentCase,
    restoredCase,
    backendPending,
  ]);

  useEffect(() => {
    if (!zeriMode) onWorkspaceChange?.(currentCase ?? currentDraft);
  }, [zeriMode, onWorkspaceChange, currentCase, currentDraft]);

  let validCaseMoment = latitude !== undefined && longitude !== undefined;
  try {
    shiftAstroCivilTime(timePlace.date, timePlace.time, "1m", 1);
    chartZoneCurrentCivil(new Date(), timePlace.zone);
  } catch {
    validCaseMoment = false;
  }
  const canSaveCase = Boolean(pan && validCaseMoment && (restoredCase || !backendPending) && (zeriMode || currentCase));

  const openCase = () => {
    setCaseName(`太乙 ${timePlace.date} ${timePlace.time}`);
    setCaseNotes("");
    setCaseError("");
    setCaseMessage("");
    setCaseOpen(true);
  };
  const plotNow = () => {
    try {
      const current = chartZoneCurrentCivil(new Date(), timePlace.zone);
      onSetCastPlace({ ...timePlace, ...current });
      setQuickError("");
      onRecalculate();
    } catch {
      setQuickError("时区无效，无法取此刻。请检查时区后重试。");
    }
  };
  const saveCase = async () => {
    if (!canSaveCase || caseBusy || latitude === undefined || longitude === undefined || !pan) return;
    const name = caseName.trim();
    if (!name || [...name].length > 80) {
      setCaseError("事盘名称须为 1 至 80 个字符。");
      return;
    }
    const savingSource = sourceKey;
    const snapshot = buildTaiyiFormattedSnapshot({
      pan,
      dateStr: timePlace.date,
      timeStr: timePlace.time,
      style,
      tn,
      yearBound,
      dayConst,
      timeBasis,
      after23,
      displaySource,
      gameLabel,
    });
    const caseSchema = zeriMode ? "zeri-taiyi-v1" : "taiyi-case-v1";
    const frozen = {
      kind: zeriMode ? "zeri" : "taiyi",
      name,
      coreVersion: caseSchema,
      calculatedAt: new Date().toISOString(),
      params: {
        date: timePlace.date,
        time: timePlace.time,
        zone: timePlace.zone,
        latitude,
        longitude,
        gender: sex === 0 ? "female" : "male",
        ...(timePlace.cityName ? { cityName: timePlace.cityName } : {}),
        options: { style, tn, yearBound, dayConst, sex, timeBasis, after23NewDay: after23, lateZiHourUseNextDay: lateZi, gameTheory, showBoardMark },
      },
      result: pan,
    };
    setCaseBusy(true);
    setCaseError("");
    setCaseMessage("");
    try {
      const saved = !zeriMode && currentCase ? { ...currentCase, name } : frozen;
      await archiveRepository.saveLocal(saved, {
        recordType: "case",
        name,
        notes: caseNotes,
        settings:
          !zeriMode && currentCase
            ? currentCase.settings
            : { schema: caseSchema, module: zeriMode ? "taiyizeri" : "taiyi", source: displaySource, school, aiSnapshot: snapshot },
      });
      if (mounted.current && activeSource.current === savingSource) {
        setCaseOpen(false);
        setCaseMessage("事盘已保存到本地档案。");
      }
    } catch (error) {
      if (mounted.current && activeSource.current === savingSource) {
        setCaseError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (mounted.current && activeSource.current === savingSource) setCaseBusy(false);
    }
  };

  return {
    canSaveCase,
    caseOpen,
    setCaseOpen,
    caseName,
    setCaseName,
    caseNotes,
    setCaseNotes,
    caseBusy,
    caseError,
    quickError,
    caseMessage,
    setCaseMessage,
    openCase,
    plotNow,
    saveCase,
  };
}
