import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { sourceSignature } from "../../ai/sourceIdentity";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { copyToClipboard, invokeChartRpc } from "../../platform/tauriBridge";
import { heluoSnapshotFromNative, saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { DEFAULT_HELUO_SETTINGS, readHeluoAdvancedOptions, type HeluoAdvancedOptions, type HeluoSettings } from "./HeluoOptions";
import { HeluoReferenceInspector, HeluoReferenceMain } from "./HeluoReferenceView";
import { validHeluoHuangdiOffset } from "../../ai/heluoMountNative";
import {
  HELUO_PILLAR_KEYS,
  buildHeluoLiveSummary,
  heluoErrText,
  heluoRecord,
  readHeluoFourPillars,
  validHeluoGz,
  validateHeluoNative,
  type FourPillars,
  type HeluoNativeEnvelope,
  type HeluoResult,
} from "./heluoNativeModel";
import { HeluoAdvancedSections, type HeluoTextLevel } from "./HeluoAdvancedSections";
import { HeluoBirthFormSection } from "./HeluoBirthFormSection";

export { readHeluoFourPillars };
export type { HeluoResult };

export interface HeluoNativePeriodPanelProps {
  chart: { params?: unknown; result?: unknown; id?: string; calculationId?: string; kind?: string; name?: string };
  dateStr: string;
  timeStr?: string;
  gender: "male" | "female";
  ziShuMode: string;
  referenceLayout?: boolean;
  snapshotEnabled?: boolean;
  settings?: HeluoSettings;
  setSettings?: React.Dispatch<React.SetStateAction<HeluoSettings>>;
  onAdvancedChange?: (options: HeluoAdvancedOptions) => void;
  onLiveSummary?: (summary: import("./shusuanPlainInsights").ShuSuanLivePlainSummary | null) => void;
}

export function HeluoNativePeriodPanel({
  chart,
  dateStr,
  timeStr,
  gender,
  ziShuMode,
  referenceLayout = false,
  snapshotEnabled = true,
  settings: controlledSettings,
  setSettings: controlledSetSettings,
  onAdvancedChange,
  onLiveSummary,
}: HeluoNativePeriodPanelProps) {
  const chartPillars = useMemo(() => readHeluoFourPillars(chart), [chart.params, chart.result]);
  const chartParams = heluoRecord(chart.params);
  const initialAdvanced = readHeluoAdvancedOptions(chartParams);
  const chartPillarsKey = JSON.stringify(chartPillars);
  const advancedSourceKey = JSON.stringify(initialAdvanced);
  const chartSourceKey = JSON.stringify([chart.id, chart.calculationId, chart.kind, chart.name, dateStr, timeStr, chartPillarsKey]);
  const storedPillars = (options: HeluoAdvancedOptions): FourPillars => ({
    year: options.heluoYearPillar,
    month: options.heluoMonthPillar,
    day: options.heluoDayPillar,
    hour: options.heluoHourPillar,
  });

  const [pillars, setPillars] = useState<FourPillars>(() =>
    initialAdvanced.heluoAdvanced && initialAdvanced.heluoSourceMode === "manual"
      ? storedPillars(initialAdvanced)
      : chartPillars,
  );
  const [inspectionDate, setInspectionDate] = useState(dateStr);
  const [sourceMode, setSourceMode] = useState<"birth" | "manual">(() =>
    initialAdvanced.heluoAdvanced
      ? initialAdvanced.heluoSourceMode
      : !referenceLayout && HELUO_PILLAR_KEYS.every((k) => validHeluoGz(chartPillars[k])) ? "manual" : "birth",
  );
  const [zone, setZone] = useState(initialAdvanced.heluoZone);
  const [solarMode, setSolarMode] = useState(initialAdvanced.heluoTimeAlg);
  const [longitude, setLongitude] = useState(initialAdvanced.heluoLongitude);
  const [latitude, setLatitude] = useState(initialAdvanced.heluoLatitude);
  const [after23, setAfter23] = useState(initialAdvanced.heluoAfter23NewDay);
  const [lateZi, setLateZi] = useState(initialAdvanced.heluoLateZiHourUseNextDay);
  const [southMonth, setSouthMonth] = useState(initialAdvanced.heluoSouthMonth);
  const [localSettings, setLocalSettings] = useState<HeluoSettings>(DEFAULT_HELUO_SETTINGS);
  const heluoSettings = controlledSettings || localSettings;
  const setHeluoSettings = controlledSetSettings || setLocalSettings;
  const { jiGongMode, zhiZunEnabled, pureGanKunVariant, liuNianStep2, huangdiOffset, liuYueMode, quHuaGong } = heluoSettings;
  const setOption = <K extends keyof HeluoSettings>(key: K, value: HeluoSettings[K]) =>
    setHeluoSettings((current) => ({ ...current, [key]: value }));

  const [yangLing, setYangLing] = useState(initialAdvanced.heluoYangLing);
  const [segmentIndex, setSegmentIndex] = useState(0);
  const [yearIndex, setYearIndex] = useState(0);
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(1);
  const [textLevel, setTextLevel] = useState<HeluoTextLevel>("day");
  const [activated, setActivated] = useState(referenceLayout);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setNative] = useState<{ key: string; result: HeluoResult } | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    setActivated(referenceLayout);
    setNative(null);
    setError("");
    setInspectionDate(dateStr);
    setSegmentIndex(0);
    setYearIndex(0);
    setMonth(1);
    setDay(1);
    setTextLevel("day");
  }, [chartSourceKey, referenceLayout]);

  useEffect(() => {
    const options = readHeluoAdvancedOptions(heluoRecord(chart.params));
    const manual = options.heluoAdvanced && options.heluoSourceMode === "manual";
    setPillars(manual ? storedPillars(options) : chartPillars);
    setSourceMode(options.heluoAdvanced
      ? options.heluoSourceMode
      : !referenceLayout && HELUO_PILLAR_KEYS.every((k) => validHeluoGz(chartPillars[k])) ? "manual" : "birth");
    setZone(options.heluoZone);
    setSolarMode(options.heluoTimeAlg);
    setLongitude(options.heluoLongitude);
    setLatitude(options.heluoLatitude);
    setAfter23(options.heluoAfter23NewDay);
    setLateZi(options.heluoLateZiHourUseNextDay);
    setSouthMonth(options.heluoSouthMonth);
    setYangLing(options.heluoYangLing);
  }, [advancedSourceKey, chartPillarsKey, referenceLayout]);

  const publishAdvanced = (patch: Partial<HeluoAdvancedOptions>) => onAdvancedChange?.({
    heluoAdvanced: true,
    heluoSourceMode: sourceMode,
    heluoTimeAlg: solarMode,
    heluoAfter23NewDay: after23,
    heluoLateZiHourUseNextDay: lateZi,
    heluoZone: zone,
    heluoLongitude: longitude,
    heluoLatitude: latitude,
    heluoSouthMonth: southMonth,
    heluoYangLing: yangLing,
    heluoYearPillar: pillars.year,
    heluoMonthPillar: pillars.month,
    heluoDayPillar: pillars.day,
    heluoHourPillar: pillars.hour,
    ...patch,
  });

  const bornYear = Number(dateStr.slice(0, 4));
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && Number.isInteger(bornYear) && bornYear >= 1 && bornYear <= 9999;
  const pillarsAreValid = HELUO_PILLAR_KEYS.every((key) => validHeluoGz(pillars[key]));
  const sourcePillars = HELUO_PILLAR_KEYS.map((k) => pillars[k]).join("|");
  const validTime = /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(timeStr || "");
  const validZone = /^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(zone.trim()) && !/^[+-]14:(?!00)/.test(zone);
  const validLongitude = longitude.trim() !== "" && Number.isFinite(Number(longitude)) && Math.abs(Number(longitude)) <= 180;
  const inspectionReady = /^\d{4}-\d{2}-\d{2}$/.test(inspectionDate);
  const birthReady = validDate && validTime && validZone && (solarMode === "1" || validLongitude);
  const manualReady = validDate && pillarsAreValid;
  const offsetReady = validHeluoHuangdiOffset(huangdiOffset);
  const canCalculate = (sourceMode === "birth" ? (birthReady && inspectionReady) : manualReady) && offsetReady;

  const nativeInput = useMemo(() => {
    if (!canCalculate) return null;
    const opts = {
      ziShuMode, jiGongMode, zhiZunEnabled, pureGanKunVariant, liuNianStep2,
      liunianStep2: liuNianStep2, huangdiOffset: Number(huangdiOffset), liuYueMode,
    };
    const period = { segmentIndex, yearIndex, month, day };
    if (sourceMode === "birth") {
      return {
        date: dateStr, time: timeStr, zone: zone.trim(), inspectionDate,
        gender: gender === "female" ? 0 : 1, timeAlg: Number(solarMode),
        ...(solarMode === "1" ? {} : { lon: Number(longitude) }),
        ...(latitude.trim() !== "" ? { lat: latitude.trim() } : {}),
        after23NewDay: Number(after23), lateZiHourUseNextDay: Number(lateZi),
        southMonth, quHuaGong,
        ...(yangLing === "auto" ? {} : { monthYangLing: yangLing === "yang" }),
        opts, period,
      };
    }
    return {
      fourPillars: { ...pillars }, birthYear: bornYear,
      gender: gender === "female" ? "女" : "男",
      hourZhi: pillars.hour[1], monthZhi: pillars.month[1],
      ...(yangLing === "auto" ? {} : { monthYangLing: yangLing === "yang" }),
      opts, period,
    };
  }, [
    canCalculate, sourceMode, dateStr, timeStr, inspectionDate, zone, gender, solarMode, longitude,
    latitude, after23, lateZi, southMonth, quHuaGong, sourcePillars, bornYear, yangLing,
    ziShuMode, jiGongMode, zhiZunEnabled, pureGanKunVariant, liuNianStep2, huangdiOffset, liuYueMode,
    segmentIndex, yearIndex, month, day,
  ]);

  const requestKey = JSON.stringify([chartSourceKey, advancedSourceKey, sourceMode, nativeInput]);
  const native = accepted?.key === requestKey ? accepted.result : null;
  const snapshotSourceKey = sourceSignature(chart);

  useEffect(() => {
    const current = ++seq.current;
    setNative(null);
    setError("");
    setBusy(false);
    invalidateTechniqueSnapshot("heluo");
    if (!activated) return;
    if (!nativeInput) {
      setError(offsetReady ? "出生时刻、时区、经度或手工四柱参数无效" : "黄帝纪元差须为0–16799的整数");
      return;
    }
    setBusy(true);
    void invokeChartRpc<HeluoNativeEnvelope>(sourceMode === "birth" ? "shusuan/heluo-from-birth" : "shusuan/heluo-select-period", { params: nativeInput })
      .then((res) => { if (seq.current === current) setNative({ key: requestKey, result: validateHeluoNative(res, sourceMode === "birth") }); })
      .catch((err) => { if (seq.current === current) setError(heluoErrText(err)); })
      .finally(() => { if (seq.current === current) setBusy(false); });
    return () => { seq.current += 1; };
  }, [activated, nativeInput, refresh, sourceMode, requestKey, offsetReady]);

  const actualPillars = native?.birth?.fourPillars || pillars;

  useEffect(() => {
    if (!snapshotEnabled) { invalidateTechniqueSnapshot("heluo"); return; }
    if (!native) return;
    try {
      const raw = heluoRecord(native);
      const text = heluoSnapshotFromNative(raw, (nativeInput || null) as Record<string, unknown> | null);
      if (text) {
        saveShusuanBSnapshot("heluo", text, {
          tab: "period", sourceSignature: snapshotSourceKey, ziShuMode, source: sourceMode,
          builder: "buildSnapshotText(heluoLocal)",
        });
      }
    } catch { /* 快照失败不阻断盘面 */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, snapshotEnabled, snapshotSourceKey]);

  const updateSegment = useCallback((n: number) => { setSegmentIndex(n); setYearIndex(0); setMonth(1); setDay(1); }, []);
  const updateYear = useCallback((n: number) => { setYearIndex(n); setMonth(1); setDay(1); }, []);
  const updateMonth = useCallback((n: number) => { setMonth(n); setDay(1); }, []);

  const doCopy = async () => {
    if (!native) return;
    const lines = [
      "河洛理数排盘",
      `先天：${native.reading.xian?.name}；后天：${native.reading.hou?.name}`,
      `天地数：${String(native.reading.tian ?? "")}/${String(native.reading.di ?? "")}`,
      ...(["segment", "year", "month", "day"] as const).flatMap((level) => {
        const t = native.texts[level];
        return [`${level}：${t.gua} 第${t.pos}爻`, String(t.source.guaci || ""), String(t.yao.yaoci || ""), String(t.yao.detail || "")];
      }),
    ];
    if (!(await copyToClipboard(lines.join("\n")))) setError("复制失败，请检查系统剪贴板权限");
  };

  const copyFullSnapshot = async () => {
    if (typeof native?.originalFullSnapshot !== "string" || native.analysisStatus !== "verified") {
      setError("此出生参数尚无可用的完整报告");
      return;
    }
    if (!(await copyToClipboard(native.originalFullSnapshot))) {
      setError("复制完整报告失败，请检查系统剪贴板权限");
    }
  };

  useEffect(() => {
    if (!onLiveSummary) return;
    if (!native) { onLiveSummary(null); return; }
    onLiveSummary(buildHeluoLiveSummary(native, dateStr));
  }, [native, dateStr, onLiveSummary]);

  return (
    <>
      <main
        className={`xuanyu-taixuan-board xuanyu-kinastro-board xuanyu-heluo-board${referenceLayout ? " nanji-board heluo-reference" : ""}`}
        aria-label="河洛理数排盘与选运"
        style={referenceLayout ? undefined : { gridColumn: "span 2", display: "grid", gap: 14, minWidth: 0 }}
      >
        {referenceLayout && (
          <HeluoReferenceMain
            key={chartSourceKey}
            native={native}
            busy={busy}
            error={error}
            showDays={heluoSettings.showDays}
            birthDate={dateStr}
            onRetry={() => setRefresh((v) => v + 1)}
            onSegment={updateSegment}
            onYear={updateYear}
            onMonth={updateMonth}
            onDay={setDay}
          />
        )}
        <details className="heluo-advanced" open={!referenceLayout}>
          {referenceLayout && <summary>高级选运与手工四柱</summary>}
          <div className="heluo-advanced-content">
            <header className="xuanyu-huangji-board-header">
              <h2 className="xuanyu-taixuan-title">河洛理数 · 排盘与选运</h2>
              <span className="xuanyu-huangji-board-time">{dateStr}</span>
            </header>
            <HeluoBirthFormSection
              dateStr={dateStr}
              timeStr={timeStr}
              referenceLayout={referenceLayout}
              sourceMode={sourceMode}
              zone={zone}
              solarMode={solarMode}
              longitude={longitude}
              latitude={latitude}
              after23={after23}
              lateZi={lateZi}
              southMonth={southMonth}
              yangLing={yangLing}
              pillars={pillars}
              actualPillars={actualPillars}
              birthReady={birthReady}
              pillarsAreValid={pillarsAreValid}
              canCalculate={canCalculate}
              busy={busy}
              error={error}
              native={native}
              heluoSettings={heluoSettings}
              onSourceModeChange={(mode) => {
                const nextPillars = mode === "manual" && native?.birth?.fourPillars ? native.birth.fourPillars : pillars;
                if (mode === "manual") setPillars(nextPillars);
                setSourceMode(mode);
                publishAdvanced({
                  heluoSourceMode: mode,
                  heluoYearPillar: nextPillars.year,
                  heluoMonthPillar: nextPillars.month,
                  heluoDayPillar: nextPillars.day,
                  heluoHourPillar: nextPillars.hour,
                });
              }}
              onZoneChange={(v) => { setZone(v); publishAdvanced({ heluoZone: v }); }}
              onSolarModeChange={(v) => { setSolarMode(v); publishAdvanced({ heluoTimeAlg: v }); }}
              onLongitudeChange={(v) => { setLongitude(v); publishAdvanced({ heluoLongitude: v }); }}
              onLatitudeChange={(v) => { setLatitude(v); publishAdvanced({ heluoLatitude: v }); }}
              onAfter23Change={(v) => { setAfter23(v); publishAdvanced({ heluoAfter23NewDay: v }); }}
              onLateZiChange={(v) => { setLateZi(v); publishAdvanced({ heluoLateZiHourUseNextDay: v }); }}
              onSouthMonthChange={(v) => { setSouthMonth(v); publishAdvanced({ heluoSouthMonth: v }); }}
              onYangLingChange={(v) => { setYangLing(v); publishAdvanced({ heluoYangLing: v }); }}
              onPillarChange={(key, value) => {
                setPillars((p) => ({ ...p, [key]: value }));
                const field = { year: "heluoYearPillar", month: "heluoMonthPillar", day: "heluoDayPillar", hour: "heluoHourPillar" }[key];
                publishAdvanced({ [field]: value });
              }}
              onSettingChange={setOption}
              onCalculate={() => { if (!activated) setActivated(true); else setRefresh((v) => v + 1); }}
            />
            <HeluoAdvancedSections
              sourceMode={sourceMode}
              native={native}
              busy={busy}
              segmentIndex={segmentIndex}
              yearIndex={yearIndex}
              month={month}
              day={day}
              inspectionDate={inspectionDate}
              textLevel={textLevel}
              onSegmentChange={updateSegment}
              onYearChange={updateYear}
              onMonthChange={updateMonth}
              onDayChange={setDay}
              onInspectionDateChange={setInspectionDate}
              onTextLevelChange={setTextLevel}
              onCopyExcerpt={() => { void doCopy(); }}
              onCopyFullSnapshot={() => { void copyFullSnapshot(); }}
            />
          </div>
        </details>
      </main>
      {referenceLayout && (
        <HeluoReferenceInspector native={native} manualPillars={native && sourceMode === "manual" ? pillars : undefined} />
      )}
    </>
  );
}
