import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { REDUCED_MOTION } from "@/design/motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useMemo, useRef, useState } from "react";
import { calculateChartNative, invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { LINGQI_ENTROPY_BYTES, newEntropySeed } from "../../platform/castRandom";
import { LingQiTab, formatLingqiLunarDate, fromNativeLingqi, toSimplifiedLingqi } from "./lingqiConstants";
import { LingQiSettingsPanel, type LingQiSeedMode, type LingQiVisibility } from "./LingQiSettingsPanel";
import { LINGQI_TOSS_MS, LingQiChessBoard, type LingQiCoins } from "./LingQiChessBoard";
import { LingQiGuaDeck } from "./LingQiGuaDeck";
import { LINGQI_VISIBILITY_DEFAULTS, readLingQiPreferences, saveLingQiPreference, saveLingQiVisibility } from "./lingqiPreferences";
import { buildLingqiSnapshotText } from "../../ai/original/mantic/lingqiSnapshot";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { parseCoordinateDegrees, type TimePlaceValue } from "@/components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { CnyibuDualPersonaWrapper } from "../divination/CnyibuDualPersonaWrapper";

import "./lingqi-workspace.css";

export type { LingQiTab };
export type LingQiWorkspace = { params: Record<string, unknown>; result: Record<string, unknown> };

interface LingQiNativeCalendarResponse {
  result?: { liureng?: Record<string, unknown> };
}

interface LingQiPanRpcResponse {
  ResultCode?: number;
  Result?: Record<string, unknown>;
  message?: string;
}

interface LingQiLunarCalendar {
  year?: string;
  monthInt?: number;
  dayInt?: number;
  leap?: boolean;
}

const blankCoins = (): LingQiCoins => ({
  upper: [false, false, false, false],
  middle: [false, false, false, false],
  lower: [false, false, false, false],
});
const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const countsOf = (coins: LingQiCoins) => [coins.upper, coins.middle, coins.lower].map((row) => row.filter(Boolean).length);
const readSeedMode = (value: unknown, fallback: LingQiSeedMode): LingQiSeedMode =>
  value === "random" || value === "time" || value === "manual" ? value : fallback;
const readTextMode = (value: unknown, fallback: "simplified" | "original"): "simplified" | "original" =>
  value === "simplified" || value === "original" ? value : fallback;
const readActiveTab = (value: unknown): LingQiTab =>
  value === "overview" || value === "yaoci" || value === "annotations" || value === "keduan" || value === "yigui" ? value : "overview";

function facesOf(value: unknown): LingQiCoins | null {
  const raw = asObject(value).faces;
  if (!Array.isArray(raw) || raw.length !== 3 || !raw.every((row) => Array.isArray(row) && row.length === 4 && row.every((coin: unknown) => typeof coin === "boolean"))) return null;
  return { upper: [...raw[0]], middle: [...raw[1]], lower: [...raw[2]] };
}
function validReading(value: unknown): value is Record<string, unknown> {
  const parsed = fromNativeLingqi(value);
  const coins = facesOf(value);
  const raw = asObject(value);
  return (
    !!parsed &&
    !!coins &&
    Array.isArray(raw.counts) &&
    raw.counts.every((n: unknown) => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 4) &&
    raw.counts.join(",") === countsOf(coins).join(",")
  );
}
function momentOf(params: unknown, metadata: Record<string, unknown>): TimePlaceValue {
  const p = { ...asObject(params), ...asObject(metadata.moment) };
  return {
    date: String(p.date || ""),
    time: String(p.time || ""),
    zone: String(p.zone || ""),
    latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"),
    longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"),
    cityName: String(p.cityName || p.place || ""),
  };
}
function normalizedVisibility(value: unknown, fallback: LingQiVisibility): LingQiVisibility {
  const raw = asObject(value);
  const out = { ...fallback };
  for (const key of Object.keys(out) as (keyof LingQiVisibility)[]) if (typeof raw[key] === "boolean") out[key] = raw[key];
  return out;
}
function preferencesForSource(original: unknown): ReturnType<typeof readLingQiPreferences> {
  const workspace = asObject(original).lingqiWorkspace;
  if (validReading(original) || (workspace && typeof workspace === "object" && !Array.isArray(workspace))) {
    return { seedMode: "random", textMode: "simplified", category: "general", visible: { ...LINGQI_VISIBILITY_DEFAULTS } };
  }
  return readLingQiPreferences();
}

export interface LingQiJingBoardProps {
  chart?: { kind?: string; result?: unknown; params?: unknown };
  result?: Record<string, unknown>;
  onSave?: () => void;
  onWorkspaceChange?: (workspace: LingQiWorkspace | null) => void;
}
export function LingQiJingBoard({ chart, result, onSave, onWorkspaceChange }: LingQiJingBoardProps) {
  const original = chart?.result ?? result;
  const sourceKey = chart ? sourceSignature(chart) : "";
  const metadata = asObject(asObject(original).lingqiWorkspace);
  const preferences = preferencesForSource(original);
  const initialReading = validReading(original) ? original : null;
  const [loadedSource, setLoadedSource] = useState(() => ({ original, sourceKey }));
  const sameSource = loadedSource.original === original && loadedSource.sourceKey === sourceKey;
  const [raw, setRaw] = useState<Record<string, unknown> | null>(initialReading);
  const [coins, setCoins] = useState<LingQiCoins>(() => facesOf(initialReading) || blankCoins());
  const coinsRef = useRef(coins); coinsRef.current = coins;
  const [moment, setMoment] = useState(() => momentOf(chart?.params, metadata));
  const momentRef = useRef(moment); momentRef.current = moment;
  const [seedMode, setSeedMode] = useState<LingQiSeedMode>(() => readSeedMode(metadata.seedMode, preferences.seedMode));
  const [manualSeed, setManualSeed] = useState(() => (typeof metadata.manualSeed === "string" ? metadata.manualSeed : ""));
  const [lastSeed, setLastSeed] = useState(() => (typeof metadata.lastSeed === "string" ? metadata.lastSeed : typeof asObject(initialReading).seed === "string" ? String(asObject(initialReading).seed) : ""));
  const [manualMode, setManualMode] = useState(() => metadata.manualMode === true);
  const [textMode, setTextMode] = useState<"simplified" | "original">(() => readTextMode(metadata.textMode, preferences.textMode));
  const [activeTab, setActiveTab] = useState<LingQiTab>(() => readActiveTab(metadata.activeTab));
  const [visible, setVisible] = useState<LingQiVisibility>(() => normalizedVisibility(metadata.visible, preferences.visible));
  const [question, setQuestion] = useState(() => (typeof metadata.question === "string" ? metadata.question : ""));
  const [category, setCategory] = useState(() => (typeof metadata.category === "string" ? metadata.category : preferences.category));
  const [pending, setPending] = useState(false);
  const [animateToss, setAnimateToss] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  const tossing = sameSource && animateToss && !reducedMotion;
  const busy = pending || tossing;
  const [error, setError] = useState("");
  const [calendar, setCalendar] = useState<{ key: string; nongli: Record<string, unknown>; lunarDate: string; pillars: string[] } | null>(null);
  const sequence = useRef(0);
  const callback = useRef(onWorkspaceChange); callback.current = onWorkspaceChange;

  useEffect(() => {
    sequence.current++;
    const data = validReading(original) ? original : null;
    const restored = asObject(asObject(original).lingqiWorkspace);
    const savedPreferences = preferencesForSource(original);
    const nextCoins = facesOf(data) || blankCoins();
    const nextMoment = momentOf(chart?.params, restored);
    coinsRef.current = nextCoins; momentRef.current = nextMoment;
    setRaw(data); setCoins(nextCoins); setMoment(nextMoment);
    setSeedMode(readSeedMode(restored.seedMode, savedPreferences.seedMode));
    setManualSeed(typeof restored.manualSeed === "string" ? restored.manualSeed : "");
    const dataSeed = asObject(data).seed;
    setLastSeed(typeof restored.lastSeed === "string" ? restored.lastSeed : typeof dataSeed === "string" ? dataSeed : "");
    setManualMode(restored.manualMode === true);
    setTextMode(readTextMode(restored.textMode, savedPreferences.textMode));
    setActiveTab(readActiveTab(restored.activeTab));
    setVisible(normalizedVisibility(restored.visible, savedPreferences.visible));
    setQuestion(typeof restored.question === "string" ? restored.question : "");
    setCategory(typeof restored.category === "string" ? restored.category : savedPreferences.category);
    setPending(false); setError(""); setAnimateToss(false);
    setLoadedSource({ original, sourceKey });
    invalidateTechniqueSnapshot("lingqi");
    return () => { sequence.current++; };
  }, [original, sourceKey]);

  useEffect(() => {
    if (!animateToss) return;
    if (reducedMotion) { setAnimateToss(false); return; }
    const timer = setTimeout(() => setAnimateToss(false), LINGQI_TOSS_MS);
    return () => clearTimeout(timer);
  }, [animateToss, reducedMotion]);

  const calendarOptions = asObject(asObject(chart?.params).options);
  const calendarKey = JSON.stringify([moment, calendarOptions.timeAlg, calendarOptions.after23NewDay, calendarOptions.lateZiHourUseNextDay]);
  useEffect(() => {
    let live = true;
    const latitude = parseCoordinateDegrees(moment.latitude, "latitude");
    const longitude = parseCoordinateDegrees(moment.longitude, "longitude");
    if (!moment.date || !moment.time || !moment.zone || latitude === undefined || longitude === undefined) return () => { live = false; };
    const options: Record<string, unknown> = {};
    for (const name of ["timeAlg", "after23NewDay", "lateZiHourUseNextDay"]) if (calendarOptions[name] !== undefined) options[name] = calendarOptions[name];
    calculateChartNative<LingQiNativeCalendarResponse>({ kind: "liureng-gods", name: "灵棋占时", params: { ...asObject(chart?.params), ...moment, latitude, longitude, options } })
      .then((response) => {
        if (!live) return;
        const liureng = asObject(response?.result?.liureng);
        const nongli = asObject(liureng.nongli);
        const cols = asObject(liureng.fourColumns);
        const full = (key: string, fallback: unknown) => String(asObject(cols[key]).ganzi || fallback || "");
        const pillars = [full("year", nongli.yearJieqi || nongli.year), full("month", nongli.monthGanZi), full("day", nongli.dayGanZi), full("time", nongli.time)];
        if (pillars.every((value) => /^.{2}$/u.test(value))) {
          const lunarDate = formatLingqiLunarDate(nongli as LingQiLunarCalendar, { ...moment, timeAlg: 0, ...options, lon: longitude });
          setCalendar({ key: calendarKey, nongli, lunarDate, pillars });
        }
      }).catch(() => { if (live) setCalendar(null); });
    return () => { live = false; };
  }, [calendarKey]);

  const counts = useMemo(() => countsOf(coins), [coins]);
  const gua = useMemo(() => {
    const rawCounts = asObject(raw).counts;
    if (tossing || !sameSource || !raw || !validReading(raw) || !Array.isArray(rawCounts) || rawCounts.join(",") !== counts.join(",")) return null;
    const parsed = fromNativeLingqi(raw)!;
    return textMode === "simplified" ? toSimplifiedLingqi(parsed) : parsed;
  }, [raw, counts, textMode, sameSource, tossing]);
  const currentCalendar = calendar?.key === calendarKey ? calendar : null;
  const timeRows = useMemo(() => {
    const rows = moment.date ? [{ label: "起卦时间", value: `${moment.date}${moment.time ? ` ${moment.time}` : ""}${moment.zone ? `(${moment.zone})` : ""}` }] : [];
    if (currentCalendar) {
      if (currentCalendar.lunarDate) rows.push({ label: "农历", value: currentCalendar.lunarDate });
      rows.push({ label: "四柱", value: currentCalendar.pillars.map((value, i) => `${value}${["年", "月", "日", "时"][i]}`).join(" ") });
    }
    return rows;
  }, [moment.date, moment.time, moment.zone, currentCalendar]);
  const wuDay = !!currentCalendar?.pillars[2].startsWith("戊");
  const snapshot = useMemo(() => (gua ? buildLingqiSnapshotText({ counts, question, category,
    zhuVisible: visible, wuDay, timeLines: timeRows.map(({ label, value }) => `${label}:${value}`) }) : ""),
  [gua, counts, question, category, visible, wuDay, timeRows]);
  useEffect(() => {
    if (!snapshot || busy) { invalidateTechniqueSnapshot("lingqi"); return; }
    saveTechniqueSnapshot("lingqi", snapshot, { tab: "lingqi", builder: "buildLingqiSnapshotText", source: "ai/original/mantic/lingqiSnapshot",
      ...(sourceKey ? { sourceSignature: sourceKey } : {}) });
  }, [snapshot, sourceKey, busy]);

  useEffect(() => {
    if (!gua || !raw || busy) { callback.current?.(null); return; }
    const base = asObject(chart?.params);
    const params = { ...base, ...moment };
    const workspace = { moment, seedMode, manualSeed, lastSeed, manualMode, textMode, activeTab, visible, question, category };
    callback.current?.({ params, result: { ...raw, lingqiWorkspace: workspace } });
  }, [gua, raw, busy, moment, seedMode, manualSeed, lastSeed, manualMode, textMode, activeTab, visible, question, category, sourceKey]);

  const request = async (input: Record<string, unknown>) => {
    const ticket = ++sequence.current;
    invalidateTechniqueSnapshot("lingqi"); callback.current?.(null);
    setRaw(null); setPending(true); setError("");
    const base: Record<string, unknown> = { ...asObject(chart?.params), ...momentRef.current };
    for (const key of ["seed", "seedMode", "manualSeed", "counts", "faces"]) delete base[key];
    try {
      const response = await invokeUniversalBackendRpc<LingQiPanRpcResponse>("lingqijing/pan", {
        ...base,
        ...(currentCalendar ? { nongli: currentCalendar.nongli } : {}),
        ...input,
      });
      if (ticket !== sequence.current) return;
      if (response?.ResultCode !== 0 || !validReading(response.Result)) throw new Error(response?.message || "未返回完整的灵棋卦象与棋面。");
      if (Array.isArray(input.faces) && JSON.stringify(response.Result.faces) !== JSON.stringify(input.faces)) throw new Error("返回棋面与手动摆棋不一致，请重试。");
      const next = facesOf(response.Result)!;
      coinsRef.current = next; setCoins(next); setRaw(response.Result);
      setLastSeed(typeof response.Result.seed === "string" ? response.Result.seed : "");
    } catch (cause) {
      if (ticket === sequence.current) {
        setAnimateToss(false);
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    } finally {
      if (ticket === sequence.current) setPending(false);
    }
  };
  const cast = () => {
    if (manualMode || busy) return;
    setSettingsOpen(false);
    if (!reducedMotion) setAnimateToss(true);
    if (seedMode === "manual") void request({ seed: manualSeed.trim() ? manualSeed : "0" });
    else if (seedMode === "time") void request({ seedMode: "time_seed" });
    else try { void request({ seed: newEntropySeed(LINGQI_ENTROPY_BYTES) }); }
    catch (cause) {
      setAnimateToss(false);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  const place = (next: LingQiCoins) => {
    coinsRef.current = next; setCoins(next);
    void request({ counts: countsOf(next), faces: [next.upper, next.middle, next.lower] });
  };
  const toggleCoin = (group: keyof LingQiCoins, index: number) => {
    if (!manualMode) return;
    const next = { upper: [...coinsRef.current.upper], middle: [...coinsRef.current.middle], lower: [...coinsRef.current.lower] };
    next[group][index] = !next[group][index]; place(next);
  };
  const setCount = (index: number, value: number) => {
    if (!manualMode || !Number.isFinite(value)) return;
    const n = Math.min(4, Math.max(0, Math.floor(value)));
    const key = (["upper", "middle", "lower"] as const)[index];
    if (!key) return;
    place({ ...coinsRef.current, [key]: [0, 1, 2, 3].map((i) => i < n) });
  };
  const changeManual = (value: boolean) => {
    if (busy && !manualMode) return;
    setManualMode(value);
    if (value && !gua && !pending) place(blankCoins());
  };
  const status = tossing ? "十二棋抛掷中…" : pending ? "正在起卦…" : !error && !gua ? "尚未起卦，请先掷棋或手动摆棋。" : "";
  const settings = <LingQiSettingsPanel moment={moment} onMomentChange={(value) => { momentRef.current = value; setMoment(value); }}
    seedMode={seedMode} setSeedMode={(value) => { setSeedMode(value); if (value !== "manual") saveLingQiPreference({ seedMode: value === "time" ? "time_seed" : "random" }); }} manualSeed={manualSeed} setManualSeed={setManualSeed} lastSeed={lastSeed}
    cast={cast} lock={() => { setSeedMode("manual"); setManualSeed(lastSeed); }} onSave={onSave} pending={busy} hasReading={!!gua}
    manualMode={manualMode} setManualMode={changeManual} counts={counts} setCount={setCount}
    textMode={textMode} setTextMode={(value) => { setTextMode(value); saveLingQiPreference({ display: value === "original" ? "orig" : "simp" }); }} visible={visible} setVisible={(value) => {
      for (const key of Object.keys(visible) as (keyof LingQiVisibility)[]) if (value[key] !== visible[key]) saveLingQiVisibility(key, value[key]);
      setVisible(value);
    }}
    question={question} setQuestion={setQuestion} category={category} setCategory={(value) => { setCategory(value); saveLingQiPreference({ category: value }); }} />;
  const board = <LingQiChessBoard coins={coins} counts={{ u: counts[0], m: counts[1], l: counts[2] }} toggleCoin={toggleCoin}
    manualMode={manualMode} gua={gua} busy={busy} tossing={tossing} status={status} onCast={phone ? cast : undefined} onEmptyCast={!phone && !gua ? cast : undefined} />;
  const deck = <LingQiGuaDeck guaData={gua} activeTab={activeTab} setActiveTab={setActiveTab} counts={counts} visible={visible}
    textMode={textMode} category={category} timeRows={timeRows} wuDay={wuDay} conclusionText={snapshot} />;
  const lingqiPlainResult = gua ? { guaName: gua.name, counts } : undefined;
  return (
    <CnyibuDualPersonaWrapper kind="lingqijing" title="灵棋经" result={lingqiPlainResult} getSummaryText={() => snapshot || undefined}>
      <ResultShell kind="lingqijing" rootClassName="lingqijing-studio-container xy-workbench-frame" state={{ error: error || null, alertClassName: "lingqi-cast-error" }}>
        <TechniqueQuickFunctions kind="lingqijing" label="灵棋经" save hasResult={Boolean(gua) && !busy} onSave={onSave}
          actions={[{ label: "掷棋", desktopOnly: true, onClick: cast, disabled: manualMode || busy }]} />
        <ResponsiveWorkbench desktopColumns="standard" desktopFill title="灵棋经" className="lingqi-workbench-grid"
          settings={settings} settingsOpen={settingsOpen} onSettingsOpenChange={setSettingsOpen} stage={board} details={deck} />
      </ResultShell>
    </CnyibuDualPersonaWrapper>
  );
}
