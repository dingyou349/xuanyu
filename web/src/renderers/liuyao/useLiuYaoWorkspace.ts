import { useEffect, useMemo, useRef, useState } from "react";
import type { Params } from "../../types";
import type { TimePlaceValue } from "../../components/time/TimePlaceControls";
import type { LiuyaoCastInput } from "../../platform/liuyao/adapter";
import { computeLiuyaoCase, resolveLiuyaoNongli, type LiuyaoComputeResult } from "../../platform/liuyao/compute";
import { randYao } from "../../platform/liuyao/GuaConst.js";
import { yarrowYaoFromRoll } from "../../platform/liuyao/LiuYaoConst.js";
import {
  liuyaoCastSignature,
  liuyaoGender,
  readLiuyaoCastFields,
  type LIUYAO_GENDER_LABELS,
  type LiuyaoCastFields,
} from "../../platform/liuyao/castFields";
import { applyPreset } from "../../platform/liuyao/liuyaoSchools.js";
import * as liuyaoSchoolsModule from "../../platform/liuyao/liuyaoSchools.js";
import { readLiuyaoCaseSettings } from "../../platform/liuyao/caseSettings";
import { randomInt } from "../../platform/castRandom";
import { invalidateTechniqueSnapshot, loadTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { getTechniqueAliasList } from "../../ai/originalTechniqueRegistry";
import { isLiuYaoCastConsistent, isLiuYaoCoreConsistent, sameLiuYaoTimeSources } from "../../platform/liuyao/duanJueResult";
import type { ManualLiuYaoCast } from "../../platform/liuyao/moreCast";
import { liuyaoMovingPreferences } from "./LiuYaoCastControls";
import type { LiuYaoCastPreview, LiuYaoRandomCastHandle } from "./LiuYaoRandomCastPad";
import {
  buildUpdatedWorkspaceParams,
  EMPTY_PARAMS,
  loadPersistedSettings,
  mirrorCoinFacesForConvention,
  readFrozenCast,
  RELATED_CARDS,
  resolveSchoolOptions,
  savePersistedSettings,
  sourceTimePlace,
  type FrozenCastState,
} from "./liuyaoBoardHelpers";
import {
  asRecord,
  isRecord,
  type LiuYaoAnalysis,
  type LiuYaoBoardChart,
  type LiuYaoSettings,
} from "./liuyaoTypes";
import { useDoctrineCache, useGlobalDayBoundary, useLiuYaoYaoHotkeys, useParamState } from "./useLiuYaoAuxHooks";

export type LiuYaoWorkspaceCallbackParams<P extends object> = P & Params & Record<string, unknown>;

export interface UseLiuYaoWorkspaceOptions<P extends object> {
  chart?: LiuYaoBoardChart<P>;
  onWorkspaceChange?: (updatedParams: LiuYaoWorkspaceCallbackParams<P>) => void;
  onSaveParams?: (updatedParams: LiuYaoWorkspaceCallbackParams<P> | null) => void;
  workspacePhase: "reading" | "ritual";
  resetForSource: string | null;
  shenshaForSource: string | null;
}

export function useLiuYaoWorkspace<P extends object>({
  chart,
  onWorkspaceChange,
  onSaveParams,
  workspacePhase,
  resetForSource,
  shenshaForSource,
}: UseLiuYaoWorkspaceOptions<P>) {
  const params = isRecord(chart?.params) ? (chart.params as Record<string, unknown>) : EMPTY_PARAMS;
  const options = isRecord(params.options) ? (params.options as Record<string, unknown>) : EMPTY_PARAMS;
  const paramOf = (key: string): unknown => (options[key] !== undefined ? options[key] : params[key]);
  const source = sourceTimePlace(params, options);
  const sourceKeyFor = (value: Record<string, unknown>) => JSON.stringify([
    chart?.id ?? null, chart?.calculationId ?? null, chart?.calculatedAt ?? null, chart?.revision ?? null, chart?.name ?? null, value,
  ]);
  const rawSourceKey = sourceKeyFor(params);

  const [sourceState, setSourceState] = useState(() => ({
    key: `0:${rawSourceKey}`,
    seen: rawSourceKey,
    generation: 0,
    pending: null as null | { params: Record<string, unknown>; signature: string },
  }));
  const ownUpdateEcho = sourceState.pending?.params === params && sourceState.pending?.signature === rawSourceKey;
  const awaitingParent = Boolean(sourceState.pending && rawSourceKey === sourceState.seen && !ownUpdateEcho);
  const aiSourceSignature = isRecord(chart?.params) ? sourceSignature(chart) : null;
  const aiResultSignature = aiSourceSignature && awaitingParent && sourceState.pending
    ? sourceSignature({ ...chart, params: sourceState.pending.params }) : aiSourceSignature;
  const aiEditGeneration = useRef(0);
  const renderAiGeneration = aiEditGeneration.current;
  const mountedAiSignature = useRef<string | null>(null);
  const lastPublishedAiSignature = useRef<string | null>(null);

  let sourceKey = sourceState.key;
  if (rawSourceKey !== sourceState.seen) {
    const echo = ownUpdateEcho;
    const generation = sourceState.generation + (echo ? 0 : 1);
    sourceKey = echo ? sourceState.key : `${generation}:${rawSourceKey}`;
    setSourceState({ key: sourceKey, seen: rawSourceKey, generation, pending: null });
  } else if (sourceState.pending?.params === params) {
    setSourceState({ ...sourceState, pending: null });
  }

  const initialWorkspace = () => ({ sourceKey, draft: source, edited: false, frozen: readFrozenCast(options.liuyaoFrozenCast) });
  const [workspace, setWorkspace] = useState(initialWorkspace);
  const current = workspace.sourceKey === sourceKey ? workspace : initialWorkspace();
  useEffect(() => {
    setWorkspace((previous) => (previous.sourceKey === sourceKey ? previous : initialWorkspace()));
  }, [sourceKey]);

  const [gender, setGender] = useParamState<keyof typeof LIUYAO_GENDER_LABELS>(liuyaoGender(paramOf("gender")), sourceKey);
  const effectiveParams = useMemo<Record<string, unknown>>(() => {
    if (!current.edited) return { ...params, gender };
    const { nongli: _oldNongli, hourZhi: _oldHourZhi, ...rest } = params;
    const { date, time, zone, longitude, latitude, cityName } = current.draft;
    return { ...rest, gender, date, time, zone, lon: longitude, lat: latitude, longitude, latitude, cityName };
  }, [params, gender, current.edited, current.draft]);

  const globalBoundary = useGlobalDayBoundary();
  const doctrine = useDoctrineCache();

  const initialSettings = () => {
    const stored = readLiuyaoCaseSettings(paramOf("liuyaoSettings"));
    const fallback = (loadPersistedSettings() || applyPreset("default", null)) as LiuYaoSettings;
    return {
      sourceKey,
      value: stored.status === "valid" ? (stored.settings as LiuYaoSettings) : fallback,
      fromCase: stored.status !== "absent",
      invalid: stored.status === "invalid",
      raw: stored.status === "invalid" ? stored.raw : undefined,
    };
  };
  const [settingsState, setSettingsState] = useState(initialSettings);
  const currentSettings = settingsState.sourceKey === sourceKey ? settingsState : initialSettings();
  const settings = currentSettings.value;
  useEffect(() => {
    setSettingsState((previous) => (previous.sourceKey === sourceKey ? previous : initialSettings()));
  }, [sourceKey]);

  const [castError, setCastError] = useState("");
  const savedInputs = useMemo(() => readLiuyaoCastFields(paramOf), [params]);
  const [editedCast, setEditedCast] = useState<{ sourceKey: string; input: LiuyaoCastFields } | null>(null);
  const castInputs = editedCast?.sourceKey === sourceKey ? editedCast.input : savedInputs;
  const { castMode, coinFaces: coinsText } = castInputs;
  const preferences = useMemo(() => liuyaoMovingPreferences.read(), [sourceKey]);
  const [numberDraft, setNumberDraft] = useParamState(savedInputs.numberValue || (["empty", "number"].includes(savedInputs.castMode) ? "" : "0"), sourceKey);
  const [directNumberInput, setDirectNumberInput] = useParamState(savedInputs.castMode === "number" && savedInputs.numberMovingLine === undefined, sourceKey);
  const legacyNumberMethod = savedInputs.castMode === "number" && savedInputs.movingLine > 0 ? savedInputs.movingLine : -1;
  const [numberMethod, setNumberMethod] = useParamState(savedInputs.numberMovingLine ?? (savedInputs.castMode === "number" ? legacyNumberMethod : preferences.number), sourceKey);
  const [upTrigram, setUpTrigram] = useParamState(paramOf("upTrigram") !== undefined || savedInputs.castMode === "custom" ? savedInputs.upTrigram : -1, sourceKey);
  const [downTrigram, setDownTrigram] = useParamState(paramOf("downTrigram") !== undefined || savedInputs.castMode === "custom" ? savedInputs.downTrigram : -1, sourceKey);
  const [movingLine, setMovingLine] = useParamState(paramOf("movingLine") !== undefined ? savedInputs.movingLine : preferences.custom, sourceKey);

  const randomCastRef = useRef<LiuYaoRandomCastHandle>(null);
  const [randomPreview, setRandomPreview] = useState<LiuYaoCastPreview | null>(null);
  const randomTarget = randomPreview?.target ?? null;
  const randomRunning = randomTarget !== null;

  const castSignature = liuyaoCastSignature(castInputs);
  const calendarParams = useMemo(() => {
    const { options: _ignored, ...rest } = effectiveParams;
    return {
      ...rest,
      timeAlg: paramOf("timeAlg") as number | undefined,
      after23NewDay: (paramOf("after23NewDay") ?? globalBoundary.day) as number | boolean,
      lateZiHourUseNextDay: (paramOf("lateZiHourUseNextDay") ?? globalBoundary.hour) as number | boolean,
      lon: current.draft.longitude,
      lat: current.draft.latitude,
    };
  }, [effectiveParams, current.draft.longitude, current.draft.latitude, globalBoundary]);

  const computed = useMemo<LiuyaoComputeResult>(() => {
    if (castMode === "empty") return { ok: false, engine: "liuyao-original-source", error: "请选择本卦或使用快捷起卦。" };
    if (currentSettings.invalid) return { ok: false, engine: "liuyao-original-source", error: "事盘设置无效，请重新选择流派或修改设置。" };
    if (castMode !== "time" && current.frozen?.status === "invalid") {
      return { ok: false, engine: "liuyao-original-source", error: "已保存卦象无效，请重新选择起卦方式或修改输入。" };
    }
    const frozen = castMode !== "time" && current.frozen?.status === "valid" && current.frozen.cast.signature === castSignature
      ? current.frozen.cast : null;
    const result = computeLiuyaoCase({
      ...calendarParams,
      ...castInputs,
      castMode: (frozen ? "manual" : castMode) as LiuyaoCastInput["mode"],
      ...(frozen ? { lines: frozen.lines, moving: frozen.moving } : {}),
      liuyaoSettings: settings,
    });
    const calculated = frozen && result.cast ? { ...result, cast: { ...result.cast, mode: castMode } } : result;
    if (calculated.ok && (!calculated.context || !calculated.nongli || !calculated.cast ||
        !isLiuYaoCastConsistent(calculated.analysis, calculated.cast) ||
        !sameLiuYaoTimeSources(calculated.analysis, calculated.context, calculated.nongli) ||
        !isLiuYaoCoreConsistent(calculated.analysis, calculated.context))) {
      return { ok: false, engine: "liuyao-original-source", error: "起卦或时间信息暂无数据，或与本盘不一致。" };
    }
    return calculated;
  }, [calendarParams, current.frozen, castSignature, settings, currentSettings.invalid]);

  const previewLines = randomPreview?.lines;
  const previewComplete = previewLines?.every((line) => line !== null) ?? false;
  const previewCalendar = useMemo(() => (previewComplete && !currentSettings.invalid
    ? computed.nongli ?? resolveLiuyaoNongli(calendarParams)
    : null), [previewComplete, computed.nongli, calendarParams, currentSettings.invalid]);
  const previewMoving = useMemo(() => previewLines?.flatMap((line, index) => (line?.change ? [index + 1] : [])), [previewLines]);
  const shown = useMemo<LiuyaoComputeResult>(() => {
    if (!previewLines || currentSettings.invalid) return computed;
    const lines = previewLines.map((line) => line?.value);
    if (!lines.every((value): value is 0 | 1 => value !== undefined) || !previewCalendar) {
      return { ok: false, engine: "liuyao-original-source", error: previewComplete ? "起卦时间暂无数据。" : "六爻齐备后显示判读。" };
    }
    return computeLiuyaoCase({ nongli: previewCalendar, castMode: "manual", lines, moving: previewMoving, liuyaoSettings: settings });
  }, [previewLines, previewMoving, previewComplete, previewCalendar, computed, settings, currentSettings.invalid]);

  const invalidateOwnAiSnapshot = () => {
    for (const alias of getTechniqueAliasList("sixyao")) {
      const record = loadTechniqueSnapshot(alias);
      const signature = record?.meta?.sourceSignature;
      if (record && (signature === undefined || signature === aiSourceSignature ||
          (lastPublishedAiSignature.current && signature === lastPublishedAiSignature.current))) {
        invalidateTechniqueSnapshot(alias);
      }
    }
  };

  const makeWorkspaceParams = (
    draft: TimePlaceValue,
    input: LiuyaoCastFields,
    frozen: FrozenCastState,
    timeChanged = true,
    settingsOverride?: LiuYaoSettings,
    nextGender: keyof typeof LIUYAO_GENDER_LABELS = gender,
  ) => buildUpdatedWorkspaceParams({
    params, options, draft, castInput: input, frozen, timeChanged, currentSettings, settingsOverride, nextGender,
  });

  const publishWorkspace = (next: Record<string, unknown>) => {
    aiEditGeneration.current++;
    mountedAiSignature.current = null;
    invalidateOwnAiSnapshot();
    const signature = sourceKeyFor(next);
    setSourceState((previous) => ({ ...previous, pending: { params: next, signature } }));
    onWorkspaceChange?.(next as unknown as LiuYaoWorkspaceCallbackParams<P>);
  };

  const setSettingsByUser = (updater: (value: LiuYaoSettings) => LiuYaoSettings) => {
    const next = updater(settings);
    const remembered = currentSettings.fromCase
      ? (loadPersistedSettings() || (applyPreset("default", null) as LiuYaoSettings))
      : settings;
    savePersistedSettings(updater(remembered));
    let nextInputs = castInputs;
    let frozen = current.frozen;
    if (next.coinFace !== settings.coinFace && castMode === "coins" && computed.ok && computed.cast) {
      const mirrored = mirrorCoinFacesForConvention({
        nextCoinFace: next.coinFace, prevCoinFace: settings.coinFace, coinsText, castInputs, cast: computed.cast,
      });
      nextInputs = mirrored.nextInputs;
      frozen = mirrored.frozen;
      setEditedCast({ sourceKey, input: nextInputs });
      setWorkspace({ ...current, sourceKey, frozen });
    }
    setSettingsState({ sourceKey, value: next, fromCase: currentSettings.fromCase, invalid: false, raw: undefined });
    publishWorkspace(makeWorkspaceParams(current.draft, nextInputs, frozen, current.edited, next));
  };

  const setOption = (key: string, value: unknown) =>
    setSettingsByUser((previous) => liuyaoSchoolsModule.setOption(previous, key, value) as LiuYaoSettings);

  const setShenShaMember = (key: "shensha" | "shenshaEx", name: string, checked: boolean, all: string[]) => {
    setSettingsByUser((previous) => {
      const group = previous[key];
      const selected = new Set<string>(Array.isArray(group?.set) ? group.set : all);
      if (checked) selected.add(name); else selected.delete(name);
      const ordered = all.filter((item) => selected.delete(item));
      return liuyaoSchoolsModule.setOption(previous, key, { set: [...ordered, ...selected] }) as LiuYaoSettings;
    });
  };

  const setRelatedMember = (key: string, checked: boolean) => {
    setSettingsByUser((previous) => {
      const all = RELATED_CARDS.map((item) => item.key as string);
      const selected = new Set<string>(Array.isArray(previous.relatedCards) ? previous.relatedCards : all);
      if (checked) selected.add(key); else selected.delete(key);
      const ordered = all.filter((item) => selected.delete(item));
      const next = [...ordered, ...selected];
      return liuyaoSchoolsModule.setOption(previous, "relatedCards", next.length === all.length && selected.size === 0 ? null : next) as LiuYaoSettings;
    });
  };

  const changeTimePlace = (draft: TimePlaceValue) => {
    randomCastRef.current?.cancel();
    const frozen: FrozenCastState = castMode === "time" ? null : computed.ok && computed.cast
      ? { status: "valid", cast: { version: 1, signature: castSignature, lines: [...computed.cast.lines], moving: [...computed.cast.moving] } }
      : current.frozen;
    setWorkspace({ sourceKey, draft, edited: true, frozen });
    publishWorkspace(makeWorkspaceParams(draft, castInputs, frozen));
  };

  const changeGender = (value: keyof typeof LIUYAO_GENDER_LABELS) => {
    setGender(value);
    publishWorkspace(makeWorkspaceParams(current.draft, castInputs, current.frozen, current.edited, undefined, value));
  };

  const changeCastInputs = (patch: Partial<LiuyaoCastFields>) => {
    randomCastRef.current?.cancel();
    const input = { ...castInputs, ...patch };
    setEditedCast({ sourceKey, input });
    setWorkspace({ ...current, sourceKey, frozen: null });
    publishWorkspace(makeWorkspaceParams(current.draft, input, null, current.edited));
  };

  useEffect(() => {
    if (!onSaveParams) return;
    if (!computed.ok || !computed.cast || currentSettings.invalid || randomRunning) { onSaveParams(null); return; }
    const frozen: FrozenCastState = castMode === "time" ? null : {
      status: "valid", cast: { version: 1, signature: castSignature, lines: [...computed.cast.lines], moving: [...computed.cast.moving] },
    };
    const snapshot = makeWorkspaceParams(current.draft, castInputs, frozen, current.edited, settings);
    onSaveParams({
      ...snapshot,
      options: {
        ...asRecord(snapshot.options),
        timeAlg: paramOf("timeAlg") ?? 0,
        after23NewDay: paramOf("after23NewDay") ?? globalBoundary.day,
        lateZiHourUseNextDay: paramOf("lateZiHourUseNextDay") ?? globalBoundary.hour,
      },
    } as unknown as LiuYaoWorkspaceCallbackParams<P>);
  }, [onSaveParams, computed, current.draft, current.edited, currentSettings.invalid, settings, castSignature, params, globalBoundary, randomRunning, gender]);

  const schoolOptions = useMemo(() => resolveSchoolOptions(settings?.school), [settings?.school]);
  const castCoinDraft = (value: string) => changeCastInputs({ castMode: "coins", coinFaces: value });
  const castManualDraft = ({ lines, moving }: ManualLiuYaoCast) => {
    changeCastInputs({ castMode: "manual", lines: lines.join(","), moving: moving.join(",") });
  };
  const toggleMovingLine = (position: number) => {
    if (!computed.ok || !computed.cast || randomRunning) return;
    const currentMoving = computed.cast.moving;
    const moving = currentMoving.includes(position) ? currentMoving.filter((item) => item !== position)
      : [...currentMoving, position].sort((a, b) => a - b);
    castManualDraft({ lines: computed.cast.lines, moving });
  };

  useLiuYaoYaoHotkeys({
    enabled: Boolean(settings?.yaoHotkeys),
    blocked: workspacePhase === "ritual" || !computed.ok || !computed.cast || randomRunning || resetForSource === sourceKey || shenshaForSource === sourceKey,
    onToggle: toggleMovingLine,
  });

  const canCastNumber = /^\d+$/.test(numberDraft.trim());
  const canCastCustom = upTrigram >= 0 && downTrigram >= 0;
  const applyCast = (prepare: () => Partial<LiuyaoCastFields>) => {
    setCastError("");
    try { changeCastInputs(prepare()); }
    catch (cause) { setCastError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const castNumber = (numberValue: string, numberMovingLine: number) => applyCast(() => ({
    castMode: "number", numberValue, numberMovingLine,
    numberRandomSeed: numberMovingLine === -2 && /^\d+$/.test(numberValue.trim()) ? randomInt(6) : null,
  }));
  const castCustom = (up: number, down: number, method: number) => applyCast(() => ({
    castMode: "custom", upTrigram: up, downTrigram: down, movingLine: method || -1,
    customRandomSeed: method === -2 ? randomInt(6) : null,
  }));
  const quickCast = (mode: "time" | "number" | "custom" | "yarrow") => {
    if (mode === "number") { if (canCastNumber) { setDirectNumberInput(false); castNumber(numberDraft, numberMethod); } return; }
    if (mode === "custom") { if (canCastCustom) castCustom(upTrigram, downTrigram, movingLine); return; }
    if (mode === "yarrow") { applyCast(() => ({ castMode: mode, yarrowRolls: Array.from({ length: 6 }, () => randomInt(16)).join(",") })); return; }
    applyCast(() => ({ castMode: mode }));
  };
  const chooseDirectCast = (mode: string) => {
    if (mode === "number") { setDirectNumberInput(true); castNumber(numberDraft, numberMethod); }
    else if (mode === "custom") { castCustom(upTrigram, downTrigram, movingLine); }
    else { changeCastInputs({ castMode: mode }); }
  };
  const clearCast = () => {
    setNumberDraft(""); setUpTrigram(-1); setDownTrigram(-1);
    changeCastInputs({ castMode: "empty", lines: "", moving: "", numberValue: "", upTrigram: -1, downTrigram: -1 });
  };
  const toggleRandom = () => {
    if (randomCastRef.current) { randomCastRef.current.toggleAll(); return; }
    const algo = settings?.randomAlgo === "yarrow" ? "yarrow" : "coins";
    const rolled = Array.from({ length: 6 }, () => (algo === "yarrow" ? yarrowYaoFromRoll(randomInt(16)) : randYao()));
    castManualDraft({
      lines: rolled.map((item) => (item.value ? 1 : 0)),
      moving: rolled.flatMap((item, idx) => (item.change ? [idx + 1] : [])),
    });
  };

  return {
    params, options, sourceKey, current, gender, effectiveParams, currentSettings, settings,
    castError, castInputs, castMode, castSignature, schoolOptions,
    numberDraft, setNumberDraft, directNumberInput, setDirectNumberInput, numberMethod, setNumberMethod, canCastNumber,
    upTrigram, setUpTrigram, downTrigram, setDownTrigram, movingLine, setMovingLine, canCastCustom,
    randomCastRef, randomPreview, setRandomPreview, randomTarget, randomRunning, previewMoving,
    computed, shown, doctrine,
    result: isRecord(computed.analysis) ? (computed.analysis as LiuYaoAnalysis) : null,
    analysis: isRecord(shown.analysis) ? (shown.analysis as LiuYaoAnalysis) : null,
    aiSourceSignature, aiResultSignature, aiEditGeneration, renderAiGeneration, mountedAiSignature, lastPublishedAiSignature,
    invalidateOwnAiSnapshot,
    setSettingsByUser, setOption, setShenShaMember, setRelatedMember,
    changeTimePlace, changeGender, changeCastInputs,
    castCoinDraft, castManualDraft, toggleMovingLine, castNumber, castCustom, quickCast, chooseDirectCast, clearCast, toggleRandom,
  };
}

export type LiuYaoWorkspaceState = ReturnType<typeof useLiuYaoWorkspace>;
