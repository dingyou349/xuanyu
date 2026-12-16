import { studioPreferenceStorageKey } from "@/hooks/useStudioPreferences";
import { parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { castByCoins } from "../../platform/liuyao/adapter";
import { writeLiuyaoCaseSettings } from "../../platform/liuyao/caseSettings";
import { LIUYAO_GENDER_LABELS, liuyaoCastSignature, type LiuyaoCastFields } from "../../platform/liuyao/castFields";
import { parseCoinFaces, type LiuyaoComputeResult } from "../../platform/liuyao/compute";
import { LIUYAO_PRESETS, LIUYAO_SCHOOL_OPTIONS } from "../../platform/liuyao/liuyaoSchools.js";
import * as liuyaoSchoolsModule from "../../platform/liuyao/liuyaoSchools.js";
import { YONGSHEN_CATEGORIES } from "../../platform/liuyao/liuyaoYongShen.js";
import { describeGuazhanGtRead, readGuazhanGtSnapshot } from "../../ai/original/mantic/guazhanGtSnapshot";
import { buildLiuYaoExportText, liuyaoExportFileName } from "./liuyaoExport";
import { isRecord, type LiuYaoAnalysis, type LiuYaoSettings, type LiuYaoYongShenCategory } from "./liuyaoTypes";

export const LIUYAO_YAO_ANCHOR_POS: Record<string, number> = {
  初九: 1, 初六: 1, 初爻: 1, yao_1: 1, "1爻": 1,
  九二: 2, 六二: 2, 二爻: 2, yao_2: 2, "2爻": 2,
  九三: 3, 六三: 3, 三爻: 3, yao_3: 3, "3爻": 3,
  九四: 4, 六四: 4, 四爻: 4, yao_4: 4, "4爻": 4,
  九五: 5, 六五: 5, 五爻: 5, yao_5: 5, "5爻": 5,
  上九: 6, 上六: 6, 上爻: 6, yao_6: 6, "6爻": 6,
};

export const LIUYAO_WUXING_TINT_KEY = studioPreferenceStorageKey("liuyao", "wuxingTint");
export const LIUYAO_HIGHLIGHT_YONGSHEN_KEY = studioPreferenceStorageKey("liuyao", "highlightYongShen");

export const GENDER_OPTIONS = (Object.keys(LIUYAO_GENDER_LABELS) as Array<keyof typeof LIUYAO_GENDER_LABELS>)
  .map((value) => ({ value, label: LIUYAO_GENDER_LABELS[value] }));

export const RELATED_CARDS = [
  { key: "bian", label: "之卦" }, { key: "hu", label: "互卦" },
  { key: "fu", label: "伏神" }, { key: "zong", label: "综卦" }, { key: "cuo", label: "错卦" },
] as const;

export const PANEL_TABS = [
  { key: "overview", label: "概览" },
  { key: "zhuang", label: "装卦" },
  { key: "duanjue", label: "断诀" },
  { key: "zhanlei", label: "占类" },
  { key: "ref", label: "参考" },
  { key: "gua", label: "卦辞" },
] as const;

export type PanelTabKey = (typeof PANEL_TABS)[number]["key"];
export type LiuYaoSchoolOption = { value: string; label: string };
export type LiuYaoGtStatus = { tone: "good" | "muted" | "bad"; text: string };
export type FrozenCast = { version: 1; signature: string; lines: number[]; moving: number[] };
export type FrozenCastState = { status: "valid"; cast: FrozenCast } | { status: "invalid"; raw: unknown } | null;

export const EMPTY_PARAMS: Record<string, unknown> = {};
export const YONGSHEN_LIST = YONGSHEN_CATEGORIES as LiuYaoYongShenCategory[];

export function loadPersistedSettings(): LiuYaoSettings | null {
  try {
    const load = liuyaoSchoolsModule.loadPersistedLiuyaoSettings;
    if (typeof load !== "function") return null;
    const loaded: unknown = load();
    return isRecord(loaded) ? (loaded as LiuYaoSettings) : null;
  } catch {
    return null;
  }
}

export function savePersistedSettings(settings: LiuYaoSettings): void {
  try {
    const save = liuyaoSchoolsModule.persistLiuyaoSettings;
    if (typeof save === "function") save(settings);
  } catch {
    /* 配额满或隐私模式下静默降级 */
  }
}

export function readFrozenCast(raw: unknown): FrozenCastState {
  if (raw === undefined || raw === null) return null;
  try {
    if (typeof raw !== "string") throw new Error("invalid");
    const cast = JSON.parse(raw) as FrozenCast;
    if (cast?.version !== 1 || typeof cast.signature !== "string" || !cast.signature ||
        !Array.isArray(cast.lines) || cast.lines.length !== 6 || !cast.lines.every((line) => line === 0 || line === 1) ||
        !Array.isArray(cast.moving) || !cast.moving.every((line) => Number.isInteger(line) && line >= 1 && line <= 6) ||
        new Set(cast.moving).size !== cast.moving.length) throw new Error("invalid");
    return { status: "valid", cast };
  } catch {
    return { status: "invalid", raw };
  }
}

export function sourceTimePlace(params: Record<string, unknown>, options: Record<string, unknown>): TimePlaceValue {
  const pick = (key: string) => (options[key] !== undefined ? options[key] : params[key]);
  const coord = (value: unknown) => (typeof value === "string" || typeof value === "number" ? value : undefined);
  return {
    date: String(params.date ?? ""),
    time: String(params.time ?? ""),
    zone: String(params.zone ?? ""),
    longitude: coord(pick("lon") ?? pick("longitude")),
    latitude: coord(pick("lat") ?? pick("latitude")),
    cityName: String(params.cityName ?? params.place ?? ""),
  };
}

export function resolveSchoolOptions(currentSchool: string | undefined): LiuYaoSchoolOption[] {
  const base = LIUYAO_SCHOOL_OPTIONS as LiuYaoSchoolOption[];
  if (!currentSchool || base.some((option) => option.value === currentSchool)) return base;
  const presets = LIUYAO_PRESETS as Record<string, { label?: string } | undefined>;
  const preset = presets[currentSchool];
  const label = preset?.label || (currentSchool === "custom" ? "自定义" : String(currentSchool));
  return [...base, { value: String(currentSchool), label }];
}

export function mirrorCoinFacesForConvention(input: {
  nextCoinFace: string | undefined;
  prevCoinFace: string | undefined;
  coinsText: string;
  castInputs: LiuyaoCastFields;
  cast: NonNullable<LiuyaoComputeResult["cast"]>;
}): { nextInputs: LiuyaoCastFields; frozen: FrozenCastState } {
  const { nextCoinFace, prevCoinFace, coinsText, castInputs, cast } = input;
  const moving = new Set(cast.moving);
  const face = nextCoinFace === "alt" ? "alt" : "standard";
  const oldRows = parseCoinFaces(coinsText);
  const inputCast = oldRows ? castByCoins(oldRows, prevCoinFace === "alt" ? "alt" : "standard") : null;
  const inputMatchesCast = inputCast?.ok && inputCast.lines.every((line, index) => line === cast.lines[index]) &&
    inputCast.moving.length === moving.size && inputCast.moving.every((line) => moving.has(line));
  const mirrored = inputMatchesCast && oldRows
    ? oldRows.map((row) => row.map((coin) => (coin ? "0" : "1")).join("")).join(",")
    : cast.lines.map((line, index) => {
        const standard = moving.has(index + 1) ? (line === 1 ? 3 : 0) : (line === 1 ? 1 : 2);
        const backs = face === "alt" ? 3 - standard : standard;
        return "1".repeat(backs) + "0".repeat(3 - backs);
      }).join(",");
  const nextInputs: LiuyaoCastFields = { ...castInputs, coinFaces: mirrored };
  const frozen: FrozenCastState = {
    status: "valid",
    cast: { version: 1, signature: liuyaoCastSignature(nextInputs), lines: [...cast.lines], moving: [...cast.moving] },
  };
  return { nextInputs, frozen };
}

export function buildUpdatedWorkspaceParams(input: {
  params: Record<string, unknown>;
  options: Record<string, unknown>;
  draft: TimePlaceValue;
  castInput: LiuyaoCastFields;
  frozen: FrozenCastState;
  timeChanged: boolean;
  currentSettings: { value: LiuYaoSettings; invalid: boolean; raw: unknown };
  settingsOverride?: LiuYaoSettings;
  nextGender: keyof typeof LIUYAO_GENDER_LABELS;
}): Record<string, unknown> {
  const { params, options, draft, castInput, frozen, timeChanged, currentSettings, settingsOverride, nextGender } = input;
  const { nongli: _oldNongli, hourZhi: _oldHourZhi, ...withoutCalendar } = params;
  const { liuyaoFrozenCast: _oldFrozen, gender: _oldOptionGender, ...withoutFrozen } = options;
  const { hourZhi: _oldOptionHour, ...withoutOptionHour } = withoutFrozen;
  const rest = timeChanged ? withoutCalendar : params;
  const otherOptions = timeChanged ? withoutOptionHour : withoutFrozen;
  const latitude = parseCoordinateDegrees(draft.latitude, "latitude");
  const longitude = parseCoordinateDegrees(draft.longitude, "longitude");
  const coordinates = {
    ...(latitude === undefined ? {} : { latitude, lat: latitude }),
    ...(longitude === undefined ? {} : { longitude, lon: longitude }),
  };
  const frozenValue = frozen?.status === "valid" ? JSON.stringify(frozen.cast) : frozen?.status === "invalid" ? frozen.raw : undefined;
  const { numberMovingLine, ...castFields } = castInput;
  const storedSettings = settingsOverride !== undefined
    ? writeLiuyaoCaseSettings(settingsOverride)
    : currentSettings.invalid
      ? currentSettings.raw
      : writeLiuyaoCaseSettings(currentSettings.value);
  return {
    ...rest, ...coordinates, date: draft.date, time: draft.time, zone: draft.zone,
    cityName: draft.cityName, place: draft.cityName, gender: nextGender,
    options: {
      ...otherOptions, ...coordinates, ...castFields, liuyaoSettings: storedSettings,
      ...(numberMovingLine === undefined ? {} : { numberMovingLine }),
      ...(frozenValue === undefined ? {} : { liuyaoFrozenCast: frozenValue }),
    },
  };
}

export function downloadLiuYaoExportTxt(input: {
  result: LiuYaoAnalysis;
  cast: LiuyaoComputeResult["cast"];
  nongli: LiuyaoComputeResult["nongli"];
  context: LiuyaoComputeResult["context"];
  effectiveParams: Record<string, unknown>;
  settings: LiuYaoSettings;
}): void {
  const gtRead = readGuazhanGtSnapshot();
  const text = buildLiuYaoExportText({
    result: input.result,
    cast: input.cast,
    nongli: input.nongli,
    context: input.context,
    params: input.effectiveParams,
    settings: input.settings,
    guazhanGt: gtRead.status === "ready" ? gtRead.structuredGT : null,
    guazhanGtStatus: describeGuazhanGtRead(gtRead).text,
  });
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    throw new Error("当前环境不支持 Blob 下载");
  }
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const uri = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = uri;
  link.download = liuyaoExportFileName(input.result, input.effectiveParams);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => {
    try { URL.revokeObjectURL(uri); } catch { /* 浏览器回收失败不影响已触发的下载 */ }
  }, 1000);
}
