import { useEffect, useRef, useState } from "react";
import type { Chart } from "../../types";
import type { ChartRecalculateHandler } from "../../results/resultTypes";
import type { ScrubberUnit } from "./ChronometerScrubber";
import type { AstroSettings } from "./AstroSettingsSidebar";
import { parseAstroCivilTime } from "../shared/civilTime";
import {
  buildAstroOriginalRecalculateParams,
  chartZoneCurrentCivil,
} from "./astroOriginalRadixParams";
import { getActiveProfile, saveProfile } from "../../profile/profileManager";
import {
  SCRUBBER_MAX,
  SCRUBBER_MIN,
  UNIT_SHORT,
  normalizeMomentKey,
  stepCivilMomentByUnit,
  type NatalRequestParams,
} from "./astroStudioHelpers";

export function useAstroChronometer({
  chart,
  params,
  astroSettings,
  calculating,
  isVisible,
  onRecalculate,
}: {
  chart: Chart;
  params: NatalRequestParams;
  astroSettings: AstroSettings;
  calculating?: boolean;
  isVisible: boolean;
  onRecalculate?: ChartRecalculateHandler;
}) {
  const paramsRec = params as Record<string, unknown>;
  const currentDate = String(params.date || "");
  const currentTime = String(params.time || "");
  const currentZone = String(params.zone || "+08:00");
  const currentPlace = String(paramsRec.cityName || paramsRec.place || "");

  const [scrubberUnit, setScrubberUnit] = useState<ScrubberUnit>("day");
  const [scrubOffset, setScrubOffset] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [savingToProfile, setSavingToProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [originMoment, setOriginMoment] = useState<{ date: string; time: string; zone: string }>(() => ({
    date: currentDate,
    time: currentTime,
    zone: currentZone,
  }));
  const [sliderAnchor, setSliderAnchor] = useState<{ date: string; time: string }>(() => ({
    date: currentDate,
    time: currentTime,
  }));
  const [previewMoment, setPreviewMoment] = useState<{ date: string; time: string }>(() => ({
    date: currentDate,
    time: currentTime,
  }));

  const selfInitiatedMomentsRef = useRef<Set<string>>(new Set());
  const pendingMomentRef = useRef<{
    target: { date: string; time: string };
    deferSessionPersist: boolean;
  } | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDispatchedAtRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    const key = normalizeMomentKey(currentDate, currentTime);
    if (selfInitiatedMomentsRef.current.has(key)) {
      selfInitiatedMomentsRef.current.delete(key);
      inFlightRef.current = false;
      if (inFlightFallbackRef.current) {
        clearTimeout(inFlightFallbackRef.current);
        inFlightFallbackRef.current = null;
      }
      return;
    }
    selfInitiatedMomentsRef.current.clear();
    pendingMomentRef.current = null;
    inFlightRef.current = false;
    setIsPlaying(false);
    setOriginMoment({ date: currentDate, time: currentTime, zone: currentZone });
    setSliderAnchor({ date: currentDate, time: currentTime });
    setPreviewMoment({ date: currentDate, time: currentTime });
    setScrubOffset(0);
  }, [currentDate, currentTime, currentZone]);

  useEffect(() => {
    return () => {
      if (throttleTimerRef.current) clearTimeout(throttleTimerRef.current);
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
      if (savedNoticeTimerRef.current) clearTimeout(savedNoticeTimerRef.current);
      if (inFlightFallbackRef.current) clearTimeout(inFlightFallbackRef.current);
    };
  }, []);

  const dispatchScrubMoment = (
    target: { date: string; time: string },
    commitOptions?: { deferSessionPersist?: boolean },
  ) => {
    if (!onRecalculate) return;
    const lat = Number(params.latitude ?? paramsRec.lat ?? 39.9);
    const lon = Number(params.longitude ?? paramsRec.lon ?? 116.4);
    try {
      const recalc = buildAstroOriginalRecalculateParams(
        paramsRec,
        {
          date: target.date,
          time: target.time,
          latitude: lat,
          longitude: lon,
          zone: currentZone,
          cityName: currentPlace,
        },
        astroSettings,
      );
      selfInitiatedMomentsRef.current.add(normalizeMomentKey(target.date, target.time));
      if (selfInitiatedMomentsRef.current.size > 16) {
        const first = selfInitiatedMomentsRef.current.values().next().value;
        if (first) selfInitiatedMomentsRef.current.delete(first);
      }
      lastDispatchedAtRef.current = Date.now();
      inFlightRef.current = true;
      if (inFlightFallbackRef.current) clearTimeout(inFlightFallbackRef.current);
      inFlightFallbackRef.current = setTimeout(() => {
        inFlightRef.current = false;
        const queued = pendingMomentRef.current;
        if (queued) {
          pendingMomentRef.current = null;
          dispatchScrubMoment(queued.target, { deferSessionPersist: queued.deferSessionPersist });
        }
      }, 1200);
      onRecalculate(recalc, undefined, {
        inPlace: true,
        allowCache: true,
        deferSessionPersist: Boolean(commitOptions?.deferSessionPersist),
      });
    } catch {
      inFlightRef.current = false;
    }
  };

  const scheduleScrubCommit = (
    target: { date: string; time: string },
    immediate = false,
    commitOptions?: { deferSessionPersist?: boolean },
  ) => {
    setPreviewMoment(target);
    if (!onRecalculate) return;
    const deferSessionPersist = Boolean(commitOptions?.deferSessionPersist);
    pendingMomentRef.current = { target, deferSessionPersist };
    if (throttleTimerRef.current) {
      clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }
    if (inFlightRef.current || calculating) return;
    const elapsed = Date.now() - lastDispatchedAtRef.current;
    const waitMs = immediate ? 0 : Math.max(0, 80 - elapsed);
    if (waitMs === 0) {
      const next = pendingMomentRef.current;
      pendingMomentRef.current = null;
      if (next) dispatchScrubMoment(next.target, { deferSessionPersist: next.deferSessionPersist });
    } else {
      throttleTimerRef.current = setTimeout(() => {
        throttleTimerRef.current = null;
        if (inFlightRef.current) return;
        const next = pendingMomentRef.current;
        pendingMomentRef.current = null;
        if (next) dispatchScrubMoment(next.target, { deferSessionPersist: next.deferSessionPersist });
      }, waitMs);
    }
  };

  useEffect(() => {
    if (calculating) return;
    inFlightRef.current = false;
    if (inFlightFallbackRef.current) {
      clearTimeout(inFlightFallbackRef.current);
      inFlightFallbackRef.current = null;
    }
    const queued = pendingMomentRef.current;
    if (queued) {
      pendingMomentRef.current = null;
      dispatchScrubMoment(queued.target, { deferSessionPersist: queued.deferSessionPersist });
    }
  }, [calculating, chart]);

  const activeMoment =
    previewMoment.date && previewMoment.time ? previewMoment : { date: currentDate, time: currentTime };

  const isMomentModified = Boolean(
    originMoment.date &&
      originMoment.time &&
      activeMoment.date &&
      activeMoment.time &&
      normalizeMomentKey(activeMoment.date, activeMoment.time) !==
        normalizeMomentKey(originMoment.date, originMoment.time),
  );

  const handleChronometerStep = (
    delta: number,
    unit: ScrubberUnit,
    options?: { deferSessionPersist?: boolean },
  ) => {
    if (!onRecalculate || !activeMoment.date || !activeMoment.time) return;
    try {
      const next = stepCivilMomentByUnit(activeMoment.date, activeMoment.time, delta, unit);
      if (unit === scrubberUnit) {
        const nextOffset = scrubOffset + delta;
        if (nextOffset > SCRUBBER_MAX || nextOffset < SCRUBBER_MIN) {
          setSliderAnchor(next);
          setScrubOffset(0);
        } else {
          setScrubOffset(nextOffset);
        }
      } else {
        setSliderAnchor(next);
        setScrubOffset(0);
      }
      scheduleScrubCommit(next, true, options);
    } catch {
      /* Ignore invalid civil dates */
    }
  };

  const handleChronometerScrub = (nextOffset: number) => {
    if (!onRecalculate || !sliderAnchor.date || !sliderAnchor.time) return;
    setIsPlaying(false);
    const clamped = Math.max(SCRUBBER_MIN, Math.min(SCRUBBER_MAX, Math.round(nextOffset)));
    setScrubOffset(clamped);
    try {
      const next = stepCivilMomentByUnit(sliderAnchor.date, sliderAnchor.time, clamped, scrubberUnit);
      scheduleScrubCommit(next, false, { deferSessionPersist: true });
    } catch {
      /* Ignore invalid civil dates */
    }
  };

  const handleChronometerScrubEnd = (nextOffset: number) => {
    if (!onRecalculate || !sliderAnchor.date || !sliderAnchor.time) return;
    const clamped = Math.max(SCRUBBER_MIN, Math.min(SCRUBBER_MAX, Math.round(nextOffset)));
    setScrubOffset(clamped);
    try {
      const next = stepCivilMomentByUnit(sliderAnchor.date, sliderAnchor.time, clamped, scrubberUnit);
      scheduleScrubCommit(next, true);
    } catch {
      /* Ignore invalid civil dates */
    }
  };

  const handleChronometerReset = () => {
    if (!onRecalculate || !originMoment.date || !originMoment.time) return;
    setIsPlaying(false);
    setSliderAnchor({ date: originMoment.date, time: originMoment.time });
    setScrubOffset(0);
    scheduleScrubCommit({ date: originMoment.date, time: originMoment.time }, true);
  };

  const handleChronometerNow = () => {
    if (!onRecalculate) return;
    setIsPlaying(false);
    try {
      const now = chartZoneCurrentCivil(new Date(), currentZone);
      setSliderAnchor(now);
      setScrubOffset(0);
      scheduleScrubCommit(now, true);
    } catch {
      /* Ignore invalid zone */
    }
  };

  const handleScrubberUnitChange = (nextUnit: ScrubberUnit) => {
    setScrubberUnit(nextUnit);
    setSliderAnchor({ date: activeMoment.date, time: activeMoment.time });
    setScrubOffset(0);
  };

  const handleSaveChronometerToProfile = async () => {
    if (!activeMoment.date || !activeMoment.time || savingToProfile) return;
    setIsPlaying(false);
    setSavingToProfile(true);
    try {
      const parsed = parseAstroCivilTime(`${activeMoment.date} ${activeMoment.time}`);
      const activeProfile = getActiveProfile();
      await saveProfile(
        {
          ...activeProfile,
          date: parsed.date,
          time: parsed.time,
          zone: currentZone || activeProfile.zone,
        },
        activeProfile,
      );
      setOriginMoment({ date: parsed.date, time: parsed.time, zone: currentZone });
      setSliderAnchor({ date: parsed.date, time: parsed.time });
      setScrubOffset(0);
      setSavedNotice(true);
      if (savedNoticeTimerRef.current) clearTimeout(savedNoticeTimerRef.current);
      savedNoticeTimerRef.current = setTimeout(() => setSavedNotice(false), 2400);
    } catch {
      /* Preserve current state if storage lock fails */
    } finally {
      setSavingToProfile(false);
    }
  };

  useEffect(() => {
    if (!isPlaying) return;
    if (!isVisible) {
      setIsPlaying(false);
      return;
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") setIsPlaying(false);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [isPlaying, isVisible]);

  useEffect(() => {
    if (!isPlaying || !isVisible || !onRecalculate) return;
    if (calculating || inFlightRef.current) return;
    const elapsed = Date.now() - lastDispatchedAtRef.current;
    const delayMs = Math.max(160, 320 - elapsed);
    playTimerRef.current = setTimeout(() => {
      handleChronometerStep(1, scrubberUnit, { deferSessionPersist: true });
    }, delayMs);
    return () => {
      if (playTimerRef.current) {
        clearTimeout(playTimerRef.current);
        playTimerRef.current = null;
      }
    };
  }, [isPlaying, isVisible, calculating, chart, activeMoment.date, activeMoment.time, scrubberUnit]);

  useEffect(() => {
    if (!isVisible) return;
    const onRecalcEvent = () => {
      if (isMomentModified) {
        handleChronometerReset();
      } else {
        onRecalculate?.();
      }
    };
    window.addEventListener("xuanyu:recalculate-chart", onRecalcEvent);
    return () => window.removeEventListener("xuanyu:recalculate-chart", onRecalcEvent);
  }, [isVisible, isMomentModified, onRecalculate]);

  const scrubberDeltaBadge = isPlaying
    ? `推演中 · 按${UNIT_SHORT[scrubberUnit]}`
    : scrubOffset !== 0
      ? `${scrubOffset > 0 ? "+" : ""}${scrubOffset}${UNIT_SHORT[scrubberUnit]}`
      : isMomentModified
        ? "已偏移"
        : null;

  const scrubberLabel =
    activeMoment.date && activeMoment.time
      ? `${activeMoment.date} ${scrubberUnit === "minute" ? activeMoment.time : activeMoment.time.slice(0, 5)}`
      : chart.name || "本命时刻";
  const scrubberSubLabel = [currentZone, currentPlace].filter(Boolean).join(" · ") || undefined;

  return {
    currentDate,
    currentTime,
    scrubberUnit,
    scrubOffset,
    isPlaying,
    setIsPlaying,
    savingToProfile,
    savedNotice,
    isMomentModified,
    scrubberDeltaBadge,
    scrubberLabel,
    scrubberSubLabel,
    handleChronometerStep,
    handleChronometerScrub,
    handleChronometerScrubEnd,
    handleChronometerReset,
    handleChronometerNow,
    handleScrubberUnitChange,
    handleSaveChronometerToProfile,
  };
}
