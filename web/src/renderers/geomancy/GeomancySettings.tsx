import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "@/components/time/CivilTimeControls";
import { Button } from "@/components/ui/button";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { CheckboxField, TextInput, FieldSelect, SidebarSection, TextAreaField } from "../../components/shared/index";
import { CityPickerModal } from "../../components/CityPickerModal";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { GEOMANCY_CAST_MODES, geomancyMode, geomancyMomentInZone, geomancyTimeSeed, type GeomancyCastMode } from "../../platform/geomancy/casting";
import { object } from "../../utils/resultValue";
import { GEOMANCY_ENTROPY_BYTES, newEntropySeed, parseCastSeed, seedDisplayText } from "../../platform/castRandom";
import {
  GEOMANCY_GRANULAR, GEOMANCY_QUESTION_HOUSES, GEOMANCY_QUESTION_TYPES, GEOMANCY_SCOPES, GEOMANCY_TRADITIONS,
  GEOMANCY_ZODIACS, type GeomancyChoice, type GeomancyGranularField,
} from "../../platform/geomancy/options";
import { haptic } from "../../mobile/mobileHaptics";

type SettingsProps = {
  chart?: unknown;
  reading: Record<string, unknown>;
  calculating?: boolean;
  replayRevision?: number;
  replayStartRevision?: number;
  onRecalculate: (params: Record<string, unknown>) => void;
  showUnicodeGlyph?: boolean;
  onShowUnicodeGlyphChange?: (value: boolean) => void;
  /** A new source makes the displayed result stale until a fresh response arrives. */
  onSourceChange?: () => void;
  onSourceQueuedChange?: (queued: boolean) => void;
};

type GeoDraft = DivinationMoment & { latitude?: number; longitude?: number; cityName: string };
function sourceDraft(value: unknown): GeoDraft {
  const params = object(object(value).params);
  const number = (input: unknown) => typeof input === "number" && Number.isFinite(input) ? input : undefined;
  return { date:String(params.date || ""), time:String(params.time || ""), zone:String(params.zone || ""),
    latitude:number(params.latitude), longitude:number(params.longitude), cityName:String(params.cityName || params.place || "") };
}
function draftParams(draft: GeoDraft): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  if (draft.date && draft.time && draft.zone) Object.assign(result, {date:draft.date, time:draft.time, zone:draft.zone});
  if (draft.latitude !== undefined) result.latitude = draft.latitude;
  if (draft.longitude !== undefined) result.longitude = draft.longitude;
  if (draft.cityName) result.cityName = draft.cityName;
  return result;
}

function available(options: GeomancyChoice[], value: string): GeomancyChoice[] {
  return options.some((option) => option.value === value)
    ? options : [...options, { value, label: `未支持：${value}`, disabled: true }];
}

function presetValue(field: GeomancyGranularField, raw: unknown): GeomancyChoice | undefined {
  if (raw == null) return undefined;
  const value = raw === "bindu_rekha" ? "bindu" : String(raw);
  return field.options.find((option) => option.value === value);
}

function validNumbers(text: string): boolean {
  const tokens = text.trim().split(/[\s,，、]+/).filter(Boolean);
  return tokens.length === 16 && tokens.every((token) => {
    if (!/^\d+$/.test(token)) return false;
    try { const value = BigInt(token); return value >= 1n && value <= 9223372036854775807n; }
    catch { return false; }
  });
}

const SEED_MAX = 2147483647;
type RecastPatch = Record<string, string | number | boolean | undefined>;
export type GeoMancySettingsHandle = { recast: (patch: RecastPatch) => void; cast: () => string | undefined };

function pinnedSource(reading: Record<string, unknown>, options: Record<string, unknown>): RecastPatch | null {
  const settings = object(reading.settings);
  const method = typeof settings.cast_method === "string" ? settings.cast_method : "";
  const source: RecastPatch = {};
  if (method && (method !== "manual" || options.castMethod !== undefined)) source.castMethod = method;
  if (method === "numbers") {
    // Prefer original decimal text; large JSON numbers may already have lost parity.
    const original = typeof options.castNumbers === "string" ? options.castNumbers : "";
    const returned = Array.isArray(settings.cast_numbers)
      && settings.cast_numbers.every((value: unknown) => Number.isSafeInteger(value) && Number(value) > 0)
      ? settings.cast_numbers.join(" ") : "";
    const values = validNumbers(original) ? original : returned;
    if (!validNumbers(values)) return null;
    source.castNumbers = values;
  }
  return source;
}

export function geomancyCanRecast(reading: Record<string, unknown>, options: Record<string, unknown>, calculating: boolean): boolean {
  return !calculating && parseCastSeed(reading.seed, SEED_MAX) !== null && !!pinnedSource(reading, options);
}

export const GeoMancySettings = forwardRef<GeoMancySettingsHandle, SettingsProps>(function GeoMancySettings({ chart, reading, calculating = false, replayRevision = 0, replayStartRevision = 0, onRecalculate, onSourceChange, onSourceQueuedChange, showUnicodeGlyph = false, onShowUnicodeGlyphChange }, ref) {
  const params = object(object(chart).params);
  const options = object(params.options);
  const settings = object(reading.settings);
  const profile = String(reading.profileId || options.tradition || "european_classical");
  const seed = parseCastSeed(reading.seed, SEED_MAX);
  const disabled = calculating || seed === null;
  const presetCache = useRef<{ profile: string; values: Record<string, unknown> }>({ profile, values: {} });
  const [question, setQuestion] = useState(String(reading.question || ""));
  const questionRef = useRef(question);
  const [numbers, setNumbers] = useState(typeof options.castNumbers === "string" ? options.castNumbers : "");
  const [numbersError, setNumbersError] = useState("");
  const [castMode, setCastMode] = useState<GeomancyCastMode>(() => geomancyMode(settings.cast_method));
  const [manualSeed, setManualSeed] = useState(() => String(seed ?? 0));
  const [draft, setDraft] = useState<GeoDraft>(() => sourceDraft(chart));
  const draftRef = useRef(draft);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [timeError, setTimeError] = useState("");
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const questionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queuedDraft = useRef<GeoDraft | null>(null);
  const lastSubmittedDraft = useRef<GeoDraft | null>(null);
  const inFlightReading = useRef<Record<string, unknown> | null>(null);
  const queuedAgainst = useRef<Record<string, unknown> | null>(null);
  const flushQueued = useRef<() => void>(() => {});
  const busyRef = useRef(calculating); busyRef.current = calculating;

  useEffect(() => {
    const next = sourceDraft(chart);
    if (queuedDraft.current) {
      // The response for the request we sent is allowed to arrive while the
      // user has already edited a later time. Do not replace that newer draft.
      if (lastSubmittedDraft.current && JSON.stringify(next) === JSON.stringify(lastSubmittedDraft.current)) return;
      clearPending(); queuedDraft.current = null; queuedAgainst.current = null; onSourceQueuedChange?.(false);
    }
    draftRef.current = next; setDraft(next);
  }, [params.date, params.time, params.zone, params.latitude, params.longitude, params.cityName, params.place]);
  useEffect(() => () => {
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    if (questionTimer.current) clearTimeout(questionTimer.current);
  }, []);
  useEffect(() => {
    // Sync the ref before flushing an action queued during a replay. State
    // updates alone are not visible to another effect in the same commit.
    const next = String(reading.question || "");
    questionRef.current = next;
    setQuestion(next);
  }, [reading.question]);
  useEffect(() => {
    if (calculating && !inFlightReading.current) inFlightReading.current = reading;
    if (!calculating && queuedDraft.current && !pendingTimer.current) flushQueued.current();
    if (!calculating && !queuedDraft.current) inFlightReading.current = null;
  }, [calculating]);
  useEffect(() => {
    if (presetCache.current.profile !== profile) presetCache.current = { profile, values: {} };
    for (const field of GEOMANCY_GRANULAR) {
      if (options[field.key] == null && settings[field.backendKey] != null) {
        presetCache.current.values[field.key] = settings[field.backendKey];
      }
    }
  }, [profile, options, settings]);
  useEffect(() => {
    if (!replayStartRevision) return;
    lastSubmittedDraft.current = draftRef.current;
    inFlightReading.current = reading;
  }, [replayStartRevision]);
  useEffect(() => {
    if (!replayRevision) return;
    setCastMode(geomancyMode(settings.cast_method));
    setManualSeed(String(seed ?? 0));
    setNumbers(typeof options.castNumbers === "string" ? options.castNumbers : "");
    setNumbersError("");
  }, [replayRevision]);
  useEffect(() => {
    setNumbers(typeof options.castNumbers === "string" ? options.castNumbers : "");
    setNumbersError("");
  }, [options.castNumbers]);

  function clearPending() {
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    pendingTimer.current = null;
  }
  function clearQuestionPending() {
    if (questionTimer.current) clearTimeout(questionTimer.current);
    questionTimer.current = null;
  }
  function recast(patch: RecastPatch, currentDraft = draftRef.current, markSource = false) {
    const source = pinnedSource(reading, options);
    if (busyRef.current || disabled || !source) return;
    clearQuestionPending();
    if (markSource) onSourceChange?.();
    clearPending();
    if (queuedDraft.current) {
      queuedDraft.current = null; onSourceQueuedChange?.(false); onSourceChange?.();
    }
    lastSubmittedDraft.current = currentDraft;
    queuedAgainst.current = null;
    inFlightReading.current = reading;
    onRecalculate({ ...draftParams(currentDraft), options: { ...options, seed, ...source, question: questionRef.current, ...patch } });
  }
  flushQueued.current = () => {
    if (!queuedDraft.current || busyRef.current) return;
    // A failed request leaves the previous reading in place. Reusing its seed
    // here would silently turn a failed new cast into an old-cast success.
    if (queuedAgainst.current && queuedAgainst.current === reading) {
      setTimeError("上次起盘未完成，请重新起盘以应用当前时间和地点。");
      return;
    }
    recast({}, queuedDraft.current);
  };
  function updateDraft(next: GeoDraft) {
    if (JSON.stringify(next) === JSON.stringify(draftRef.current)) return;
    draftRef.current = next; setDraft(next); setTimeError(""); clearPending();
    if (busyRef.current || geomancyCanRecast(reading, options, false)) {
      queuedDraft.current = next;
      if (busyRef.current) queuedAgainst.current = inFlightReading.current || reading;
      onSourceQueuedChange?.(true); onSourceChange?.();
      pendingTimer.current = setTimeout(() => { pendingTimer.current = null; flushQueued.current(); }, 350);
    }
  }
  function shiftTime(direction: 1 | -1) {
    try { updateDraft({ ...draftRef.current, ...shiftAstroCivilTime(draftRef.current.date, draftRef.current.time, step, direction) }); }
    catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
  }
  function useCurrentTime() {
    try { updateDraft({ ...draftRef.current, ...chartZoneCurrentCivil(new Date(), draftRef.current.zone) }); }
    catch (error) { setTimeError(error instanceof Error ? error.message : String(error)); }
  }
  function confirmTime() {
    clearPending();
    flushQueued.current();
  }
  function commitQuestion() {
    clearQuestionPending();
    if (questionRef.current === String(reading.question || "")) return;
    questionTimer.current = setTimeout(() => { questionTimer.current = null; recast({ question: questionRef.current }); }, 0);
  }
  function newCast(): string | undefined {
    if (busyRef.current) return "正在重算，请稍候。";
    setNumbersError(""); setTimeError("");
    let nextSeed: number | string;
    if (castMode === "manual" || castMode === "numbers") {
      const value = parseCastSeed(manualSeed, SEED_MAX);
      if (value === null) {
        const message = "请输入 0 至 2147483647 的整数或真随机记录。"; setNumbersError(message); return message;
      }
      nextSeed = value;
    } else if (castMode === "time_seed") {
      const value = geomancyTimeSeed(draftRef.current);
      if (value === null) { const message = "时间起卦需要有效的公元日期和时刻。"; setTimeError(message); return message; }
      nextSeed = value;
    } else {
      try { nextSeed = newEntropySeed(GEOMANCY_ENTROPY_BYTES); }
      catch (cause) { const message = cause instanceof Error ? cause.message : String(cause); setNumbersError(message); return message; }
    }
    if (castMode === "numbers" && !validNumbers(numbers)) { const message = "请输入十六个有效的正整数。"; setNumbersError(message); return message; }
    const method = castMode === "random" ? "rng" : castMode === "time_seed" ? "time" : castMode;
    clearPending(); clearQuestionPending(); queuedDraft.current = null; queuedAgainst.current = null; onSourceQueuedChange?.(false); onSourceChange?.();
    lastSubmittedDraft.current = draftRef.current;
    inFlightReading.current = reading;
    haptic("medium");
    onRecalculate({ ...draftParams(draftRef.current), options: { ...options, seed:nextSeed, castMethod:method,
      castNumbers:castMode === "numbers" ? numbers.trim() : undefined, question: questionRef.current } });
  }
  function select(field: GeomancyGranularField) {
    const override = options[field.key];
    const current = override == null ? "__profile__" : String(override);
    // A returned effective value represents the preset only if this field was
    // not overridden. Never label an override as the value of the preset.
    const raw = override == null ? settings[field.backendKey]
      : presetCache.current.profile === profile ? presetCache.current.values[field.key] : undefined;
    const preset = presetValue(field, raw);
    const fieldOptions = [{ value: "__profile__", label: preset ? `跟随预设（现为：${preset.label}）` : "跟随预设", shortLabel: preset ? `随·${preset.shortLabel || preset.label}` : "跟随预设" }, ...field.options];
    return <FieldSelect key={field.key} label={field.label} value={current} disabled={disabled} wrapValue
      options={available(fieldOptions, current)} title={fieldOptions.find((option) => option.value === current)?.label} onChange={(value) => recast({
        [field.key]: value === "__profile__" ? undefined : field.boolean ? value === "true" : value,
      }, draftRef.current, ["houseProjection", "ascSource", "houseSystem"].includes(field.key))} />;
  }
  useImperativeHandle(ref, () => ({ recast, cast: newCast }));
  const qType = String(reading.questionType || options.questionType || "custom");
  const house = String(settings.quesited_house || reading.primaryHouse || options.quesitedHouse || 1);
  const scope = String(reading.readingScope || options.readingScope || "L3");
  const zodiac = String(reading.zodiacSystem || options.zodiacSystem || "classical");
  const planetary = { planetaryChart: settings.planetary_chart === true,
    planetaryChartZodiac: settings.planetary_chart_zodiac === "planetary_alt" ? "planetary_alt" : "classical",
    planetaryChartNodes: settings.planetary_chart_nodes === true, planetaryChartExtras: settings.planetary_chart_extras === true };
  const changePlanetary = (patch: RecastPatch) => recast({ ...planetary, ...patch }, draftRef.current, true);

  return (
    <aside data-workbench-settings="" className="xy-geomancy-settings" aria-label="地占设置">
      <SidebarSection title="时间与地点" collapsible={false}>
        <CivilTimeGroup label="当地时间" zone={draft.zone} error={timeError} stepper={
          <CivilTimeStepper label="地占" step={step} onStepChange={setStep} onShift={shiftTime}
            disabled={!draft.date || !draft.time || !draft.zone} nowDisabled={!draft.zone} onNow={useCurrentTime} onApply={confirmTime} />
        }>
          {draft.date && draft.time && draft.zone
            ? <DivinationTimeField label="地占" value={draft} step={step} onStepChange={setStep}
                onCommit={moment => updateDraft({ ...draftRef.current, ...moment })}
                onShift={shiftTime} onNow={useCurrentTime} />
            : <p>当前盘未提供完整起卦时间。</p>}
        </CivilTimeGroup>
        <CivilPlaceField aria-label="选择地点" cityName={draft.cityName} latitude={draft.latitude} longitude={draft.longitude}
          onClick={() => setPickerOpen(true)} />
        <CityPickerModal staged isOpen={pickerOpen} resetOnReopen applySelectedZone timeZoneDate={draft.date} initialCityName={draft.cityName || "当前坐标"}
          initialLatitude={draft.latitude} initialLongitude={draft.longitude} initialZone={draft.zone}
          onCancel={() => setPickerOpen(false)} onConfirm={location => {
            setPickerOpen(false);
            const shifted = geomancyMomentInZone(draftRef.current, location.zone);
            if (!shifted) { setTimeError("无法换算当前时刻和地点时区。"); return; }
            updateDraft({ ...draftRef.current, ...shifted, latitude:location.latitude, longitude:location.longitude, cityName:location.fullName || location.city });
          }} />
      </SidebarSection>
      <SidebarSection title="问题" storageKey="geomancy.question">
        <label className="xy-geomancy-text-field">所问
          <TextAreaField value={question} maxLength={200} disabled={disabled} onChange={(event) => { questionRef.current = event.target.value; setQuestion(event.target.value); }}
            onBlur={commitQuestion} placeholder="输入所问之事（可留空）" />
        </label>
      </SidebarSection>
      <SidebarSection title="起卦选项" storageKey="geomancy.cast">
        <div className="xy-workbench-settings-grid">
          <FieldSelect label="问题类型" value={qType} disabled={disabled} options={available(GEOMANCY_QUESTION_TYPES, qType)}
            onChange={(value) => recast({ questionType: value, quesitedHouse: GEOMANCY_QUESTION_HOUSES[value] ?? 1 })} />
          <FieldSelect label="所问宫" value={house} disabled={disabled}
            options={Array.from({ length: 12 }, (_, index) => ({ value: String(index + 1), label: `第 ${index + 1} 宫` }))}
            onChange={(value) => recast({ quesitedHouse: Number(value),
              questionType: GEOMANCY_QUESTION_HOUSES[qType] === Number(value) ? qType : "custom" })} />
          <FieldSelect label="起卦法" value={castMode} disabled={calculating} options={GEOMANCY_CAST_MODES}
            onChange={(value: GeomancyCastMode) => { setCastMode(value); setNumbersError(""); }} />
          {(castMode === "manual" || castMode === "numbers") && <label className="xy-geomancy-text-field">手工种子
            <TextInput type="text" value={manualSeed} disabled={calculating}
              onChange={event => { setManualSeed(event.target.value); setNumbersError(""); }} />
          </label>}
        </div>
        {castMode === "numbers" && <label className="xy-geomancy-text-field">报数（十六个）
          <TextAreaField value={numbers} disabled={calculating} maxLength={512} onChange={event => { setNumbers(event.target.value); setNumbersError(""); }}
            placeholder="输入十六个正整数，奇数为单点，偶数为双点" />
        </label>}
        {typeof seed === "string" && <p title={seed}>{seedDisplayText(seed)}</p>}
        {numbersError && <p role="alert">{numbersError}</p>}
        <div className="xy-geomancy-cast-actions">
          <Button size="sm" disabled={calculating} onClick={() => { newCast(); }} variant="outline" type="button">起盘</Button>
          <Button size="sm" disabled={disabled} onClick={() => { setManualSeed(String(seed)); setCastMode("manual"); setNumbersError(""); }} variant="outline" type="button">锁定本盘种子</Button>
        </div>
      </SidebarSection>
      <SidebarSection title="流派 · 传本设置" storageKey="geomancy.school">
        <div className="xy-workbench-settings-grid">
          <FieldSelect label="流派预设" className="col-span-full" wrapValue value={profile} disabled={disabled} options={available(GEOMANCY_TRADITIONS, profile)}
            onChange={(value) => recast({ tradition: value, ...Object.fromEntries(GEOMANCY_GRANULAR.map((field) => [field.key, undefined])) }, draftRef.current, true)} />
          <FieldSelect label="读取范围" value={scope} disabled={disabled} options={available(GEOMANCY_SCOPES, scope)} onChange={(value) => recast({ readingScope: value })} />
          <FieldSelect label="黄道体系" value={zodiac} disabled={disabled} options={available(GEOMANCY_ZODIACS, zodiac)} onChange={(value) => recast({ zodiacSystem: value })} />
        </div>
      </SidebarSection>
      <SidebarSection title="高级传本" storageKey="geomancy.granular">
        <div className="xy-workbench-settings-grid">{GEOMANCY_GRANULAR.map(select)}</div>
        {onShowUnicodeGlyphChange && <CheckboxField label="并显 Unicode 码位" checked={showUnicodeGlyph}
          onChange={onShowUnicodeGlyphChange} />}
        <p>未改动的项跟随流派预设；更换预设会清除逐项改写。重算沿用本盘种子和报数。</p>
      </SidebarSection>
      <SidebarSection title={<span aria-label="行星地占盘设置">行星地占盘</span>} storageKey="geomancy.planetary" className="xy-geomancy-planetary-settings">
        <CheckboxField label="另起行星地占盘" checked={planetary.planetaryChart} disabled={disabled}
          onChange={(value) => changePlanetary({ planetaryChart: value })} />
        {planetary.planetaryChart && <>
          <FieldSelect label="星座对应表" value={planetary.planetaryChartZodiac} disabled={disabled}
            options={[{ value: "classical", label: "古典行星地占表" }, { value: "planetary_alt", label: "另一传本对应表" }]}
            onChange={(value) => changePlanetary({ planetaryChartZodiac: value })} />
          <CheckboxField label="加北交·南交" checked={planetary.planetaryChartNodes} disabled={disabled}
            onChange={(value) => changePlanetary({ planetaryChartNodes: value })} />
          <CheckboxField label="加月孛·三王星" checked={planetary.planetaryChartExtras} disabled={disabled}
            onChange={(value) => changePlanetary({ planetaryChartExtras: value })} />
        </>}
        <p>另起一盘，按抽数落宫；不改变护盾盘的占星落星。</p>
      </SidebarSection>
      {seed === null && <p>本盘没有可复现的种子，无法更改设置。</p>}
      {settings.cast_method === "numbers" && !pinnedSource(reading, options) && <p>本盘报数无法精确还原，请重新输入十六个数后起盘。</p>}
    </aside>
  );
});
