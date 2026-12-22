import { useEffect, useMemo, useRef, useState } from "react";
import type { Chart } from "../../types";
import { canonicalSourceValue, sourceSignature } from "../../ai/sourceIdentity";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { scheduleDeferredSideEffect } from "../../platform/deferredIdleWork";
import { haptic } from "../../mobile/mobileHaptics";
import { calculateChartNative } from "../../platform/tauriBridge";
import { buildLiurenWorkbenchPan, type LiurenOptions } from "../../platform/liureng/workbench";
import type { JinKouBirth } from "../../platform/jinkou/birth";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import {
  birthFrom,
  consumePrefetchedLiurenAstro,
  liurenBirthRequest,
  liurenBirthYear,
  liurenEventRequests,
  liurenSnapshotText,
  optionsFrom,
  placeFrom,
  readLiurengFrozenCourse,
  serializeLiurengFrozenCourse,
  validPlace,
} from "./liurenSource";
import {
  asRecord,
  type LiurenAstroChartPayload,
  type LiurenAstroResponse,
  type LiurenBackendPayload,
  type LiurenCalendarResponse,
  type LiurenCourse,
} from "./liurenTypes";

export interface LiuRenCourseContext {
  key: string;
  status: "loading" | "ready" | "error";
  liureng?: LiurenBackendPayload;
  astro?: LiurenAstroChartPayload;
  course?: LiurenCourse;
  error?: string;
}

export interface LiuRenBirthContext {
  key: string;
  status: "loading" | "ready" | "error";
  yearGanZi?: string;
  error?: string;
}

export interface UseLiuRenCourseStateArgs {
  chart: Chart;
  onRecalculate?: (params: Record<string, unknown>) => void;
  onSave?: () => void;
  calculating: boolean;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}

export function useLiuRenCourseState({
  chart,
  onRecalculate,
  onSave,
  calculating,
  onWorkspaceOptionsChange,
}: UseLiuRenCourseStateArgs) {
  const params = asRecord(chart.params);
  const source = sourceSignature(chart);

  const [place, setPlace] = useState<TimePlaceValue>(() => placeFrom(params));
  const [gender, setGender] = useState<"male" | "female">(() =>
    params.gender === "female" ? "female" : "male",
  );
  const [optionsState, setOptionsState] = useState(() => ({
    source,
    value: optionsFrom(params),
  }));
  const options = optionsState.source === source ? optionsState.value : optionsFrom(params);
  const [bypassFrozen, setBypassFrozen] = useState(false);
  const [birth, setBirth] = useState<JinKouBirth | null>(() =>
    birthFrom(params, placeFrom(params)),
  );
  const [style, setStyle] = useState<"square" | "circle">(() =>
    asRecord(params.options).liurengStyle === "circle" ? "circle" : "square",
  );

  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [birthRetry, setBirthRetry] = useState(0);
  const publishedFrozenKey = useRef<string | null>(null);

  const [context, setContext] = useState<LiuRenCourseContext | null>(null);
  const [birthContext, setBirthContext] = useState<LiuRenBirthContext | null>(null);

  useEffect(() => {
    setPlace(placeFrom(params));
    setGender(params.gender === "female" ? "female" : "male");
    setOptionsState({ source, value: optionsFrom(params) });
    setBypassFrozen(false);
    setBirth(birthFrom(params, placeFrom(params)));
    setStyle(asRecord(params.options).liurengStyle === "circle" ? "circle" : "square");
    setError("");
    publishedFrozenKey.current = null;
  }, [source]);

  const appliedPlace = placeFrom(params);
  const contextKey = canonicalSourceValue({
    source,
    timeAlg: options.timeAlg,
    after23NewDay: options.after23NewDay,
    lateZiHourUseNextDay: options.lateZiHourUseNextDay,
    retry,
  });

  const frozenRead = useMemo(() => {
    if (bypassFrozen) return { status: "none" as const };
    const raw = asRecord(params.options).liurengFrozenCourse;
    if (raw === undefined || raw === null || raw === "") return { status: "none" as const };
    return readLiurengFrozenCourse(params, options);
  }, [source, options, bypassFrozen]);

  const baseOptions = useMemo(() => optionsFrom(params), [source]);
  const reusableChartLiureng = useMemo((): LiurenBackendPayload | null => {
    if (
      retry > 0 ||
      options.timeAlg !== baseOptions.timeAlg ||
      options.after23NewDay !== baseOptions.after23NewDay ||
      options.lateZiHourUseNextDay !== baseOptions.lateZiHourUseNextDay
    ) return null;
    const cand = asRecord(asRecord(chart.result).liureng) as LiurenBackendPayload;
    const fc = asRecord(cand.fourColumns), nl = asRecord(cand.nongli);
    return (asRecord(fc.year).ganzi || nl.yearJieqi) && (asRecord(fc.day).ganzi || nl.dayGanZi) && (asRecord(fc.time).ganzi || nl.time)
      ? cand
      : null;
  }, [chart.result, retry, options.timeAlg, options.after23NewDay, options.lateZiHourUseNextDay, baseOptions]);

  useEffect(() => {
    let current = true;
    if (frozenRead.status === "invalid") {
      setContext({
        key: contextKey,
        status: "error",
        error: frozenRead.error || "保存的六壬冻结课盘无法恢复，请重新起课。",
      });
      return () => {
        current = false;
      };
    }
    if (frozenRead.status === "valid" && frozenRead.course) {
      setContext({
        key: contextKey,
        status: "ready",
        course: frozenRead.course,
        liureng: frozenRead.course.lrGods,
        astro: frozenRead.course.chartLite,
      });
      return () => {
        current = false;
      };
    }
    setContext({ key: contextKey, status: "loading" });
    if (!validPlace(appliedPlace)) {
      setContext({
        key: contextKey,
        status: "error",
        error: "请先填写完整、有效的起课时间和地点。",
      });
      return () => {
        current = false;
      };
    }
    const requests = liurenEventRequests(params, options);
    const calendarPromise: Promise<LiurenCalendarResponse> = reusableChartLiureng
      ? Promise.resolve({ result: { liureng: reusableChartLiureng } })
      : calculateChartNative<LiurenCalendarResponse>(requests.calendar);
    const astroPromise = (retry === 0 ? consumePrefetchedLiurenAstro<LiurenAstroResponse>(requests.astro) : null)
      ?? calculateChartNative<LiurenAstroResponse>(requests.astro);
    Promise.all([calendarPromise, astroPromise])
      .then(([calendar, astro]) => {
        if (!current) return;
        if (!calendar?.result?.liureng || !astro?.result?.chart) {
          throw new Error("未取得同课四柱或星历。");
        }
        setContext({
          key: contextKey,
          status: "ready",
          liureng: calendar.result.liureng,
          astro: astro.result.chart,
        });
      })
      .catch((cause) => {
        if (current) {
          setContext({
            key: contextKey,
            status: "error",
            error: cause instanceof Error ? cause.message : String(cause),
          });
        }
      });
    return () => {
      current = false;
    };
  }, [contextKey, frozenRead.status, frozenRead.course, frozenRead.error, reusableChartLiureng]);

  const current = context?.key === contextKey ? context : null;
  const birthKey = birth ? canonicalSourceValue(birth) : "";
  const birthMatchesEvent = Boolean(
    birth &&
    birthRetry === 0 &&
    birth.date === appliedPlace.date &&
    birth.time === appliedPlace.time &&
    birth.zone === appliedPlace.zone &&
    birth.latitude === appliedPlace.latitude &&
    birth.longitude === appliedPlace.longitude &&
    birth.after23NewDay === options.after23NewDay &&
    birth.lateZiHourUseNextDay === options.lateZiHourUseNextDay,
  );
  const reusedBirthLiureng = birthMatchesEvent ? (current?.liureng ?? reusableChartLiureng) : null;

  useEffect(() => {
    if (frozenRead.status !== "none") {
      setBirthContext(null);
      return;
    }
    if (!birth || !birthKey) {
      setBirthContext(null);
      return;
    }
    if (reusedBirthLiureng) {
      try {
        const yearGanZi = liurenBirthYear(reusedBirthLiureng);
        setBirthContext({ key: birthKey, status: "ready", yearGanZi });
        return;
      } catch {
        /* Fallback to dedicated birth request if reused payload lacks year pillar. */
      }
    }
    if (birthMatchesEvent && validPlace(appliedPlace) && (!current || current.status === "loading")) {
      setBirthContext({ key: birthKey, status: "loading" });
      return;
    }
    let active = true;
    setBirthContext({ key: birthKey, status: "loading" });
    calculateChartNative<LiurenCalendarResponse>(liurenBirthRequest(birth))
      .then((response) => {
        if (!active) return;
        const yearGanZi = liurenBirthYear(response?.result?.liureng);
        setBirthContext({ key: birthKey, status: "ready", yearGanZi });
      })
      .catch((cause) => {
        if (active) {
          setBirthContext({
            key: birthKey,
            status: "error",
            error: cause instanceof Error ? cause.message : String(cause),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [birthKey, birthRetry, frozenRead.status, birthMatchesEvent, reusedBirthLiureng, current?.status]);

  const currentBirth = birthContext?.key === birthKey ? birthContext : null;

  const result = useMemo((): { course?: LiurenCourse; error?: string } => {
    if (current?.status !== "ready") return {};
    if (current.course) return { course: current.course };
    if (
      birth &&
      currentBirth?.status !== "ready" &&
      ["bake9", "bake10", "bake11", "bake12", "bmjs", "xnjs"].includes(options.castMethod)
    ) {
      return {
        error:
          currentBirth?.status === "error"
            ? "卜卦人生年未取到，请重试。"
            : "正在取得卜卦人生年干支…",
      };
    }
    try {
      return {
        course: buildLiurenWorkbenchPan(
          current.liureng,
          current.astro,
          options,
          { date: appliedPlace.date },
          birth,
          currentBirth?.yearGanZi,
        ),
      };
    } catch (cause) {
      return { error: cause instanceof Error ? cause.message : String(cause) };
    }
  }, [current, currentBirth, options, birth, appliedPlace.date]);

  const course = result.course;

  // 100% 保留原有 AI 快照契约与内容（首帧绘制后空闲落盘，读取时按需实时构建）
  useEffect(() => {
    invalidateTechniqueSnapshot("liureng");
    if (!course) return;
    const g = chart.params.gender === "female" ? 0 : chart.params.gender === "male" ? 1 : -1;
    const buildText = () => liurenSnapshotText(course, appliedPlace, options, g);
    const cancelDeferred = scheduleDeferredSideEffect(() => {
      try {
        saveTechniqueSnapshot("liureng", buildText(), { tab: "天地盘", sourceSignature: source });
      } catch {
        /* 快照失败不影响主盘 */
      }
    });
    const unregister = registerAiSnapshot("liureng.course", () => ({
      id: "liureng.course",
      title: "六壬天地盘、四课与三传",
      text: buildText(),
    }));
    return () => {
      cancelDeferred();
      unregister();
    };
  }, [course, appliedPlace, options, chart.params.gender, source]);

  const syncedOptions = (next: LiurenOptions, nextBirth = birth, nextStyle = style) => ({
    ...next,
    liurengBirth: nextBirth ? JSON.stringify(nextBirth) : "",
    liurengStyle: nextStyle,
  });

  const updateOption = <K extends keyof LiurenOptions>(key: K, value: LiurenOptions[K]) => {
    const next = { ...options, [key]: value };
    setOptionsState({ source, value: next });
    setBypassFrozen(true);
    publishedFrozenKey.current = null;
    onWorkspaceOptionsChange?.({ ...syncedOptions(next), liurengFrozenCourse: "" });
  };

  const changeStyle = (nextStyle: "square" | "circle") => {
    haptic("selection");
    setStyle(nextStyle);
    onWorkspaceOptionsChange?.(syncedOptions(options, birth, nextStyle));
  };

  const cast = (nextPlace = place) => {
    if (!validPlace(nextPlace)) {
      setError("请填写有效的起课时间、时区和地点。");
      return;
    }
    setError("");
    const { liurengFrozenCourse: _frozen, ...savedOptions } = asRecord(params.options);
    onRecalculate?.({
      ...params,
      ...nextPlace,
      latitude: parseCoordinateDegrees(nextPlace.latitude, "latitude"),
      longitude: parseCoordinateDegrees(nextPlace.longitude, "longitude"),
      cityName: nextPlace.cityName || "未命名地点",
      place: nextPlace.cityName || "未命名地点",
      gender,
      options: { ...savedOptions, ...syncedOptions(options) },
    });
  };

  const nowCast = () => {
    try {
      haptic("light");
      const next = { ...place, ...chartZoneCurrentCivil(new Date(), place.zone) };
      setPlace(next);
      cast(next);
    } catch {
      setError("请选择有效的时区。");
    }
  };

  const dirty =
    canonicalSourceValue(place) !== canonicalSourceValue(appliedPlace) ||
    gender !== (params.gender === "female" ? "female" : "male");

  useEffect(() => {
    if (!course || frozenRead.status !== "none" || dirty || !onWorkspaceOptionsChange) return;
    const nextOptions = syncedOptions(options);
    const frozenParams = { ...params, options: { ...asRecord(params.options), ...nextOptions } };
    const frozen = serializeLiurengFrozenCourse(frozenParams, options, course);
    const key = canonicalSourceValue({ source, frozen });
    if (publishedFrozenKey.current === key) return;
    publishedFrozenKey.current = key;
    onWorkspaceOptionsChange({ ...nextOptions, liurengFrozenCourse: frozen });
  }, [course, frozenRead.status, dirty, onWorkspaceOptionsChange, options, source]);

  const save = () => {
    if (course && !dirty && !calculating) onSave?.();
  };

  const confirmBirth = (next: JinKouBirth | null) => {
    setBirth(next);
    setBypassFrozen(true);
    publishedFrozenKey.current = null;
    onWorkspaceOptionsChange?.({ ...syncedOptions(options, next), liurengFrozenCourse: "" });
  };

  const retryCourse = () => {
    if (frozenRead.status === "invalid") setBypassFrozen(true);
    setRetry((v) => v + 1);
  };

  const retryBirth = () => setBirthRetry((v) => v + 1);

  const jiangToBranch = useMemo<Record<string, string>>(() => {
    if (!course?.layout) return {};
    const map: Record<string, string> = {};
    const jiangs: string[] = course.layout.houseTianJiang || [];
    const ups: string[] = course.layout.upZi || [];
    jiangs.forEach((j, i) => {
      if (j && ups[i]) map[j] = ups[i];
    });
    return map;
  }, [course]);

  const displayTime =
    options.timeAlg === 0
      ? String(current?.liureng?.nongli?.solarTime || current?.liureng?.nongli?.birth || "暂无数据")
      : `${appliedPlace.date} ${appliedPlace.time}`;

  return {
    source,
    place,
    setPlace,
    gender,
    setGender,
    options,
    birth,
    style,
    error,
    frozenStatus: frozenRead.status,
    current,
    currentBirth,
    result,
    course,
    dirty,
    displayTime,
    jiangToBranch,
    updateOption,
    changeStyle,
    cast,
    nowCast,
    save,
    confirmBirth,
    retryCourse,
    retryBirth,
  };
}
