import { useEffect, useMemo, useRef, useState } from "react";
import {
  astroYear,
  civilLastDayOfMonth,
  parseCivilInputDate,
  civilInputDateToSlash,
  formatCivilDate,
} from "../platform/calendar/civilCalendar";
import { invokeAstroPredictiveNative } from "./astroPredictiveNativeRpc";
import { loadDirectionCalculation } from "./directionCalculationCache";
import { coordinateToNearestMinute } from "../platform/coordinateDegrees";
import type { SubmittedPredictiveTarget } from "./submittedPredictiveTarget";
import {
  buildVerifiedAstroRadix,
  chartZoneCurrentCivil,
  predictiveNatalZodiacal,
} from "../renderers/astro/astroOriginalRadixParams";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { sourceSignature } from "../ai/sourceIdentity";
import { buildPredictiveSnapshotText } from "../ai/original/predictive/predictiveAiSnapshot";
import { natalChatObjFrom } from "../ai/original/predictive/panelAdapters";
import {
  CLASSICAL_GLOBALS_EVENT,
  classicalGlobalValue,
  classicalBackendOverridesFromPlain,
} from "../renderers/astroClassical/classicalChartGlobals.js";
import { shiftDirectionCivilTime, stepLocationCoordinate } from "./directionPanelHelpers";
import { primaryNatalKey } from "./primaryEventSelection";
import { useDirectionPickerCoordinates } from "./useDirectionPickerCoordinates";
import { transitOrbDefault, useTransitOrb } from "./transitOrbFollow";
import { projectTechniqueText } from "../techniques/client";
import { techniqueSnapshotMeta } from "../techniques/chartAdapter";
import { coordinateNumber, seedReturnDate, validLocationCoordinate, validOffset } from "./returnInputs";
import {
  asOptionalRecord,
  asRecord,
  asString,
  extractRawChart,
  type DirectionChartLike,
  type DirectionParamsLike,
} from "./directionTypes";
import type { ReturnComparisonChart } from "./AstroReturnComparisonWheel";
import {
  readReturnInverse,
  retainedReturnLocation,
  validReturnResult,
  wheelOfReturnSide,
  type ReturnKind,
  type ReturnPanelSession,
  type ReturnSide,
  type ReturnStep,
  type ReturnView,
  type ReturnWheelEnvelope,
} from "./solarLunarReturnModel";

export {
  readReturnInverse,
  retainedReturnLocation,
  saveReturnInverse,
  wheelOfReturnSide,
  type ReturnKind,
  type ReturnPoint,
  type ReturnSide,
  type ReturnWheelEnvelope,
  type ReturnView,
  type ReturnStep,
  type ReturnPanelSession,
} from "./solarLunarReturnModel";

export interface UseSolarLunarReturnParams {
  type: ReturnKind;
  chart?: DirectionChartLike;
  chartParams?: DirectionParamsLike;
  savedSession?: ReturnPanelSession;
  onSessionChange?: (session: ReturnPanelSession) => void;
  initialTarget?: SubmittedPredictiveTarget;
}

export function useSolarLunarReturnState({
  type,
  chart,
  chartParams,
  savedSession,
  onSessionChange,
  initialTarget,
}: UseSolarLunarReturnParams) {
  const { params, hasBirth, reason } = useMemo(() => buildVerifiedAstroRadix(chart, asOptionalRecord(chartParams)), [chart, chartParams]);
  const locationSource = JSON.stringify([params.returnZone ?? params.zone ?? "", params.lat ?? params.latitude ?? "", params.lon ?? params.longitude ?? ""]);
  const locationSeed = JSON.stringify([locationSource, params.gpsLat, params.gpsLon]);
  const natalSeed = JSON.stringify([primaryNatalKey(params), locationSeed]);
  const initialMoment = savedSession?.natalSeed === natalSeed ? savedSession : undefined;
  const natalLat = String(params.lat ?? params.latitude ?? "");
  const natalLon = String(params.lon ?? params.longitude ?? "");
  const initialLocation =
    initialTarget && (initialTarget.latitude !== undefined || initialTarget.longitude !== undefined)
      ? {
          useOtherLocation: true,
          returnLat: initialTarget.latitude === undefined ? natalLat : coordinateToNearestMinute(initialTarget.latitude, "n", "s"),
          returnLon: initialTarget.longitude === undefined ? natalLon : coordinateToNearestMinute(initialTarget.longitude, "e", "w"),
        }
      : retainedReturnLocation(savedSession, natalLat, natalLon);

  const [selectedDate, setSelectedDate] = useState(() =>
    initialMoment?.selectedDate && parseCivilInputDate(initialMoment.selectedDate)
      ? initialMoment.selectedDate
      : initialTarget?.date ?? seedReturnDate(params),
  );
  const savedTime = initialMoment?.selectedTime;
  const savedTimeValid =
    Boolean(savedTime) &&
    /^\d{2}:\d{2}(?::\d{2})?$/.test(savedTime!) &&
    Number(savedTime!.slice(0, 2)) < 24 &&
    Number(savedTime!.slice(3, 5)) < 60 &&
    Number(savedTime!.slice(6, 8) || 0) < 60;
  const [selectedTime, setSelectedTime] = useState(() =>
    savedTimeValid ? savedTime! : initialTarget?.time ?? String(params.time || "00:00:00"),
  );
  const [step, setStep] = useState<ReturnStep>(() => (type === "solar" ? "1y" : savedSession?.step ?? "1mo"));
  const parsedDate = parseCivilInputDate(selectedDate);
  const year = parsedDate?.year ?? 0;
  const month = parsedDate?.month ?? 0;
  const [variant, setVariant] = useState(
    (params.solarReturnVariant ?? params.options?.solarReturnVariant ?? classicalGlobalValue("solarReturnVariant")) === "hellenistic"
      ? "hellenistic"
      : "precise",
  );
  const [latitudeMode, setLatitudeMode] = useState(
    (params.returnLatitudeMode ?? params.options?.returnLatitudeMode ?? classicalGlobalValue("returnLatitudeMode")) === "withLatitude"
      ? "withLatitude"
      : "ecliptic",
  );
  const [returnZone, setReturnZone] = useState(() =>
    initialMoment?.returnZone && validOffset(initialMoment.returnZone)
      ? initialMoment.returnZone
      : initialTarget?.zone ?? String(params.returnZone ?? params.zone ?? ""),
  );
  const [orb, setOrb, onOrbFollow] = useTransitOrb(type === "solar" ? "solarreturn" : "lunarreturn", () => {
    const raw = savedSession?.orb ?? (params.asporb == null ? transitOrbDefault() : Number(params.asporb));
    return Number.isFinite(raw) && (raw > 0 || raw === -1) ? raw : 1;
  });
  const [showLots, setShowLots] = useState(false);
  const [useOtherLocation, setUseOtherLocation] = useState(() => initialLocation.useOtherLocation);
  const [returnLat, setReturnLat] = useState(() => initialLocation.returnLat);
  const [returnLon, setReturnLon] = useState(() => initialLocation.returnLon);
  const hostLocation = useRef({ useOtherLocation, returnLat, returnLon });
  const picker = useDirectionPickerCoordinates({
    latitude: coordinateNumber(params.gpsLat ?? params.lat ?? params.latitude),
    longitude: coordinateNumber(params.gpsLon ?? params.lon ?? params.longitude),
  });
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const commitPicker = () => {
    if (picker.pending) hostLocation.current = { useOtherLocation, returnLat, returnLon };
    picker.commit();
  };
  const previousNatal = useRef({ seed: natalSeed, locationSource });
  const setCoordinate = (lat: boolean, patch: Partial<{ direction: string; degree: number; minute: number }>) => {
    const value = stepLocationCoordinate(lat ? returnLat : returnLon, lat, patch);
    hostLocation.current = { ...hostLocation.current, [lat ? "returnLat" : "returnLon"]: value, useOtherLocation: true };
    (lat ? setReturnLat : setReturnLon)(value);
    setUseOtherLocation(true);
  };

  const [applied, setApplied] = useState(() => ({
    orb,
    useOtherLocation,
    returnLat: useOtherLocation ? returnLat : "",
    returnLon: useOtherLocation ? returnLon : "",
    revision: 0,
    locationSource,
    natalSeed,
  }));
  const previousAppliedRevision = useRef(applied.revision);
  onOrbFollow.current = (value) =>
    setApplied((prev) => ({ ...prev, ...hostLocation.current, orb: value, revision: prev.revision + 1 }));
  const applyDraft = () => {
    hostLocation.current = { useOtherLocation, returnLat, returnLon };
    picker.discard();
    setApplied((prev) => ({ orb, useOtherLocation, returnLat, returnLon, revision: prev.revision + 1, locationSource, natalSeed }));
  };

  const [committed, setCommitted] = useState<{
    params: typeof params;
    chart: DirectionChartLike;
    sourceKey: string;
    moment: ReturnSide;
    wheel: ReturnWheelEnvelope;
    secondWheel: ReturnWheelEnvelope | null;
    orb: number;
    variant: string;
    zone: string;
    requestKey: string;
  } | null>(null);
  const [view, setView] = useState<ReturnView>(() => savedSession?.view ?? "singlechart");
  const previousType = useRef(type);
  const onSessionChangeRef = useRef(onSessionChange);
  onSessionChangeRef.current = onSessionChange;

  useEffect(() => {
    if (!picker.pending && applied.natalSeed === natalSeed) {
      onSessionChangeRef.current?.({
        view, step, orb, useOtherLocation, returnLat, returnLon, locationSource,
        natalSeed, selectedDate, selectedTime, returnZone,
      });
    }
  }, [view, step, orb, useOtherLocation, returnLat, returnLon, locationSource, picker.pending, applied.natalSeed, natalSeed, selectedDate, selectedTime, returnZone]);

  useEffect(() => {
    if (previousType.current === type) return;
    previousType.current = type;
    setStep(type === "lunar" ? "1mo" : "1y");
    setView("singlechart");
  }, [type]);

  const [returnInside, setReturnInside] = useState(() => readReturnInverse(type));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ key: string; chart: DirectionChartLike; params: typeof params; message: string } | null>(null);
  const targetDate = civilInputDateToSlash(selectedDate);
  const validYear =
    Boolean(parsedDate) &&
    /^\d{2}:\d{2}(?::\d{2})?$/.test(selectedTime) &&
    Number(selectedTime.slice(0, 2)) < 24 &&
    Number(selectedTime.slice(3, 5)) < 60 &&
    Number(selectedTime.slice(6, 8) || 0) < 60;

  const changeYear = (next: number) => {
    if (!parsedDate || !Number.isInteger(next) || next === 0) return;
    let m = parsedDate.month;
    let d = parsedDate.day;
    if (d > civilLastDayOfMonth(next, m)) { m++; d = 1; }
    setSelectedDate(formatCivilDate(astroYear(next), m, d));
    applyDraft();
  };
  const changeMonth = (next: number) => {
    if (!parsedDate) return;
    setSelectedDate(formatCivilDate(astroYear(year), next, Math.min(parsedDate.day, civilLastDayOfMonth(year, next))));
    applyDraft();
  };
  const changeDay = (next: number) => {
    if (!parsedDate) return;
    setSelectedDate(formatCivilDate(astroYear(year), month, next));
    applyDraft();
  };
  const changeTimePart = (index: number, value: number) => {
    const parts = selectedTime.split(":").map(Number);
    if (parts.length < 2 || parts.some((n) => !Number.isInteger(n))) return;
    while (parts.length < 3) parts.push(0);
    parts[index] = value;
    setSelectedTime(parts.map((n) => String(n).padStart(2, "0")).join(":"));
    applyDraft();
  };
  const move = (direction: 1 | -1) => {
    try {
      const value = shiftDirectionCivilTime(selectedDate, selectedTime, step, direction);
      setSelectedDate(value.date);
      setSelectedTime(value.time);
      applyDraft();
    } catch { /* keep invalid input editable */ }
  };
  const now = () => {
    try {
      const value = chartZoneCurrentCivil(new Date(), returnZone);
      setSelectedDate(value.date);
      setSelectedTime(value.time);
      applyDraft();
    } catch { /* keep invalid zone editable */ }
  };

  const validLocation = !useOtherLocation || (validLocationCoordinate(returnLat, 90) && validLocationCoordinate(returnLon, 180));
  const appliedLocationValid = !applied.useOtherLocation || (validLocationCoordinate(applied.returnLat, 90) && validLocationCoordinate(applied.returnLon, 180));
  const validZone = validOffset(returnZone);
  const calcId = asString(asRecord(chart).calculationId) || undefined;
  const sourceKey = JSON.stringify([calcId ?? null, type, params.date, params.time, params.zone, params.lat ?? params.latitude, params.lon ?? params.longitude, params.gpsLat, params.gpsLon]);
  const requestKey = JSON.stringify([type, targetDate, selectedTime, variant, latitudeMode, returnZone, applied]);
  const visible = committed && hasBirth && validYear && validZone && appliedLocationValid && committed.sourceKey === sourceKey ? committed : null;
  const shownNatal = (visible?.chart ?? chart) as ReturnComparisonChart;
  const moment = visible?.moment ?? null;
  const wheel = visible?.wheel ?? null;
  const secondWheel = visible?.secondWheel ?? null;
  const current = Boolean(visible) && visible!.chart === chart && visible!.params === params && visible!.requestKey === requestKey && applied.natalSeed === natalSeed;
  const currentError = error && error.key === requestKey && error.chart === chart && error.params === params ? error.message : "";
  const updating = hasBirth && validYear && validZone && appliedLocationValid && !currentError && (busy || !current);

  useEffect(() => {
    if (previousNatal.current.seed === natalSeed) return;
    const oldSource = previousNatal.current.locationSource;
    previousNatal.current = { seed: natalSeed, locationSource };
    const location = retainedReturnLocation(
      { useOtherLocation, returnLat, returnLon, locationSource: oldSource },
      String(params.lat ?? params.latitude ?? ""),
      String(params.lon ?? params.longitude ?? ""),
    );
    setSelectedDate(seedReturnDate(params));
    setSelectedTime(String(params.time || "00:00:00"));
    setReturnZone(String(params.returnZone ?? params.zone ?? ""));
    hostLocation.current = location;
    setReturnLat(location.returnLat);
    setReturnLon(location.returnLon);
    setUseOtherLocation(location.useOtherLocation);
    picker.reset({
      latitude: coordinateNumber(params.gpsLat ?? params.lat ?? params.latitude),
      longitude: coordinateNumber(params.gpsLon ?? params.lon ?? params.longitude),
    });
    setApplied((prev) => ({ ...prev, ...location, orb, revision: prev.revision + 1, locationSource, natalSeed }));
  }, [natalSeed]);

  useEffect(() => {
    setLatitudeMode((params.returnLatitudeMode ?? params.options?.returnLatitudeMode ?? classicalGlobalValue("returnLatitudeMode")) === "withLatitude" ? "withLatitude" : "ecliptic");
    setVariant((params.solarReturnVariant ?? params.options?.solarReturnVariant ?? classicalGlobalValue("solarReturnVariant")) === "hellenistic" ? "hellenistic" : "precise");
  }, [params.returnLatitudeMode, params.solarReturnVariant, params.options?.returnLatitudeMode, params.options?.solarReturnVariant]);

  useEffect(() => {
    const change = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (key === "solarReturnVariant" || key === "*") setVariant(classicalGlobalValue("solarReturnVariant") === "hellenistic" ? "hellenistic" : "precise");
      if (key === "returnLatitudeMode" || key === "*") setLatitudeMode(classicalGlobalValue("returnLatitudeMode") === "withLatitude" ? "withLatitude" : "ecliptic");
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, change);
    return () => window.removeEventListener(CLASSICAL_GLOBALS_EVENT, change);
  }, []);

  useEffect(() => {
    let gone = false;
    setError(null);
    if (!hasBirth || !validYear || !appliedLocationValid || !validZone || applied.natalSeed !== natalSeed) {
      setBusy(false);
      return () => { gone = true; };
    }
    setBusy(true);
    (async () => {
      const location = applied.useOtherLocation ? { returnLat: applied.returnLat, returnLon: applied.returnLon } : {};
      const classical = classicalBackendOverridesFromPlain({
        ...params.options,
        ...Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined)),
      });
      const bypass = applied.revision !== previousAppliedRevision.current;
      previousAppliedRevision.current = applied.revision;
      const request = {
        method: "solar_lunar_return",
        params: {
          ...params, ...classical, zodiacal: predictiveNatalZodiacal(chart, params.zodiacal),
          ...location, returnType: type, targetDate, targetTime: selectedTime, asporb: applied.orb,
          solarReturnVariant: type === "solar" ? variant : "precise",
          returnLatitudeMode: type === "solar" ? latitudeMode : "ecliptic", returnZone,
        },
      };
      const result = await loadDirectionCalculation(
        calcId, `predictive:solar_lunar_return:${type}`, request,
        () => invokeAstroPredictiveNative<ReturnSide>("astro_predictive_native", request),
        { bypass, cacheable: validReturnResult },
      );
      if (gone) return;
      if (!validReturnResult(result)) throw Error("返照计算暂未返回可解析的返照时刻与完整星盘");
      const main = wheelOfReturnSide(result);
      if (!main) throw Error("返照计算暂未返回完整星盘");
      const second = type === "lunar" ? wheelOfReturnSide(result.secLuneReturn) : null;
      setCommitted({ params, chart, sourceKey, moment: result, wheel: main, secondWheel: second, orb: applied.orb, variant, zone: returnZone, requestKey });
      if (!second) setView((prev) => (prev === "secsinglechart" || prev === "secdoublechart" ? "singlechart" : prev));
    })()
      .catch((e) => { if (!gone) setError({ key: requestKey, chart, params, message: e instanceof Error ? e.message : String(e) }); })
      .finally(() => { if (!gone) setBusy(false); });
    return () => { gone = true; };
  }, [params, chart, hasBirth, type, targetDate, selectedTime, variant, latitudeMode, returnZone, applied, validYear, appliedLocationValid, validZone, natalSeed]);

  useEffect(() => {
    const key = type === "solar" ? "solarreturn" : "lunarreturn";
    if (!chart || !moment || !wheel || !hasBirth || !validYear || !validZone || !appliedLocationValid || !current) {
      invalidateTechniqueSnapshot(key, sourceSignature(chart));
      return;
    }
    const rc = extractRawChart(wheel);
    if (!rc || !Array.isArray(rc.objects) || rc.objects.length === 0) {
      invalidateTechniqueSnapshot(key, sourceSignature(chart));
      return;
    }
    saveTechniqueSnapshot(
      key,
      moment.techniqueResult
        ? projectTechniqueText(moment.techniqueResult)
        : buildPredictiveSnapshotText(
            natalChatObjFrom(chart),
            {
              ...params, datetime: String(moment.date || ""),
              dirZone: moment.dirParams?.zone || visible!.zone,
              dirLon: moment.pos?.lon, dirLat: moment.pos?.lat, asporb: visible!.orb, tmType: key,
            },
            moment,
            key,
          ),
      {
        tab: key, sourceSignature: sourceSignature(chart), variant: visible!.variant,
        latitudeMode, target: targetDate,
        ...(moment.techniqueResult ? techniqueSnapshotMeta(moment.techniqueResult) : {}),
      },
    );
  }, [wheel, moment, chart, type, params, visible, current, hasBirth, validYear, validZone, appliedLocationValid, latitudeMode, targetDate]);

  return {
    params, hasBirth, reason, locationSource, natalSeed,
    selectedDate, setSelectedDate, selectedTime, setSelectedTime,
    step, setStep, parsedDate, year, month, variant, latitudeMode,
    returnZone, setReturnZone, orb, setOrb, showLots, setShowLots,
    useOtherLocation, setUseOtherLocation, returnLat, setReturnLat, returnLon, setReturnLon,
    hostLocation, picker, locationPickerOpen, setLocationPickerOpen, commitPicker, setCoordinate,
    setApplied, applyDraft, view, setView, returnInside, setReturnInside,
    validYear, validLocation, validZone, visible, shownNatal, moment, wheel, secondWheel,
    currentError, updating, changeYear, changeMonth, changeDay, changeTimePart, move, now,
  };
}
