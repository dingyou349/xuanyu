/** Reference KinAstroMain page schema: preferences only; birth/query inputs stay with their chart. */
import { readJsonStorage, writeJsonStorage } from "../storage/jsonStorage";

const SHUSUAN_PAGE_SETTINGS_KEY = "xuanyu.shusuan.settings.v1";
type Value = string | number | boolean;
export type ShuSuanPageSettings = Record<string, Value>;

const choices: Record<string, readonly Value[]> = {
  useKey: [true, false],
  tiebanMethod: ["kunji", "suanpan"],
  tiebanSchool: ["south", "north"],
  tiebanKeSystem: ["qing8", "ming100", "dou12"],
  chunziResultLimit: [10, 20, 30, 50],
  canpingMethod: ["ming", "gu"],
  canpingDayun: ["mingGongQiyun", "mingGongOne", "baziStyle"],
  heluoQuHuaGong: ["tuWangKunGen", "siFangBoOnly"],
  heluoZiShu: ["pair", "single"],
  heluoJiGong: ["manualSanYuan", "legacy"],
  heluoZhiZun: [true, false],
  heluoPureGanKun: ["current", "alt"],
  heluoLiunianStep2: ["ying", "sequential"],
  heluoLiuYueMode: ["ying", "legacy"],
  heluoShowLiuRi: [true, false],
  zhengchuanSchool: ["tieban", "shaozi", "dading", "liuqin", "xinyi"],
};

function normalize(candidate: unknown): ShuSuanPageSettings {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return {};
  const clean: ShuSuanPageSettings = {};
  for (const [key, value] of Object.entries(candidate)) {
    if (Object.hasOwn(choices, key) && choices[key]!.includes(value)) clean[key] = value;
    else if (key === "tiebanDayunSteps" && typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 12) clean[key] = value;
    else if (key === "heluoHuangdiOffset" && typeof value === "string" && value.length <= 6 && /^-?\d+$/.test(value)) clean[key] = value;
  }
  return clean;
}

export function readShuSuanPageSettings(): ShuSuanPageSettings {
  const stored = readJsonStorage<{ version?: number; values?: unknown } | null>(SHUSUAN_PAGE_SETTINGS_KEY, null);
  return stored?.version === 1 ? normalize(stored.values) : {};
}

export function writeShuSuanPageSettings(patch: Record<string, unknown>): boolean {
  return writeJsonStorage(SHUSUAN_PAGE_SETTINGS_KEY, { version: 1, values: { ...readShuSuanPageSettings(), ...normalize(patch) } });
}

export const SHUSUAN_KINDS = new Set([
  "shusuan", "shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "canping", "heluo", "zhengchuan",
]);

export function shusuanOptionDefaults(kind: string, prefs = readShuSuanPageSettings()): Record<string, Value> {
  const mapping: Record<string, string> =
    kind === "shaozi" || kind === "shusuan" ? { useKey: "useKey" }
      : kind === "tieban" ? { method: "tiebanMethod", dayunSteps: "tiebanDayunSteps", tiebanSchool: "tiebanSchool", tiebanKeSystem: "tiebanKeSystem" }
        : kind === "chunzi" ? { chunziResultLimit: "chunziResultLimit" }
          : kind === "canping" ? { canpingMethod: "canpingMethod", dayunRule: "canpingDayun" }
            : kind === "zhengchuan" ? { zhengchuanSchool: "zhengchuanSchool" }
              : kind === "heluo" ? {
                  quHuaGong: "heluoQuHuaGong", ziShuMode: "heluoZiShu", jiGongMode: "heluoJiGong", zhiZunEnabled: "heluoZhiZun",
                  pureGanKunVariant: "heluoPureGanKun", liuNianStep2: "heluoLiunianStep2", liuYueMode: "heluoLiuYueMode",
                  huangdiOffset: "heluoHuangdiOffset", showDays: "heluoShowLiuRi",
                }
                : {};
  return Object.fromEntries(Object.entries(mapping).filter(([, pref]) => prefs[pref] !== undefined).map(([option, pref]) => [option, prefs[pref]!]));
}
