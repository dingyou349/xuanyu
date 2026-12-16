import { DEFAULT_LIUYAO_SETTINGS, LIUYAO_PRESETS, normalizeLiuyaoSettings } from "./liuyaoSchools.js";
import { YONG_MANUAL_OPTIONS, YONGSHEN_CATEGORIES } from "./liuyaoYongShen.js";
import { SHENSHA_META } from "./liuyaoShenSha.js";
import { SHENSHA_EX, yueLingNames } from "./liuyaoShenShaEx.js";
import { DIZHI } from "./LiuYaoConst.js";

type Settings = Record<string, unknown>;
export type LiuyaoCaseSettings =
  | { status: "absent" }
  | { status: "valid"; settings: Settings }
  | { status: "invalid"; raw: unknown };

const record = (value: unknown): value is Settings =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const strings = (value: unknown): value is string[] => Array.isArray(value) && Array.from(value).every(item => typeof item === "string");

/** Reject corrupt or future envelopes instead of silently saving different settings. */
export function readLiuyaoCaseSettings(raw: unknown): LiuyaoCaseSettings {
  if (raw === undefined || raw === null) return { status: "absent" };
  try {
    const decoded: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!record(decoded)) throw new Error("invalid settings");
    const settings: unknown = "version" in decoded
      ? decoded.version === 1 ? decoded.settings : null
      : decoded; // Older records may contain the settings object directly.
    if (!record(settings)) throw new Error("invalid settings");
    for (const [key, value] of Object.entries(settings)) {
      if (!(key in DEFAULT_LIUYAO_SETTINGS)) continue;
      const fallback = (DEFAULT_LIUYAO_SETTINGS as Settings)[key];
      if (key === "shensha" || key === "shenshaEx") {
        if (value === null) continue;
        if (!record(value) || (value.on !== undefined && typeof value.on !== "boolean") ||
          (value.set !== undefined && value.set !== null && !strings(value.set)) ||
          (key === "shensha" && value.base !== undefined && typeof value.base !== "string")) throw new Error("invalid shensha");
      } else if (key === "relatedCards") {
        if (value !== null && (!strings(value) || value.some((item: string) => !["bian", "hu", "fu", "zong", "cuo"].includes(item)))) throw new Error("invalid cards");
      } else if (typeof value !== typeof fallback) throw new Error("invalid setting type");
    }
    if (settings.school !== undefined && settings.school !== "custom" &&
        (typeof settings.school !== "string" || !Object.prototype.hasOwnProperty.call(LIUYAO_PRESETS, settings.school))) throw new Error("unknown school");
    if (settings.askType !== undefined && !YONGSHEN_CATEGORIES.some((item: {key:string}) => item.key === settings.askType)) throw new Error("unknown question type");
    if (settings.yearBoundary !== undefined && (typeof settings.yearBoundary !== "string" || !["lichun", "lunar"].includes(settings.yearBoundary))) throw new Error("unknown year boundary");
    if (settings.tuChangsheng !== undefined && (typeof settings.tuChangsheng !== "string" || !["water", "fire", "off"].includes(settings.tuChangsheng))) throw new Error("unknown soil setting");
    const shensha = record(settings.shensha) ? settings.shensha : null;
    const shenshaEx = record(settings.shenshaEx) ? settings.shenshaEx : null;
    if (shensha?.base !== undefined && (typeof shensha.base !== "string" || !["day", "year"].includes(shensha.base))) throw new Error("unknown shensha base");
    const knownBasic = new Set<string>(SHENSHA_META.map((item: { name: string }) => item.name));
    const knownExtra = new Set<string>((SHENSHA_EX as Array<{ name: string }>).map(item => item.name).concat(yueLingNames()));
    if (Array.isArray(shensha?.set) && shensha.set.some((name: unknown) => typeof name !== "string" || !knownBasic.has(name))) throw new Error("unknown shensha");
    if (Array.isArray(shenshaEx?.set) && shenshaEx.set.some((name: unknown) => typeof name !== "string" || !knownExtra.has(name))) throw new Error("unknown extended shensha");
    const supportedRules: Record<string, string[]> = {
      yongOverride: ["", ...YONG_MANUAL_OPTIONS],
      fushen: ["missing", "all"], bianyaoScope: ["traditional", "blind"], biangua: ["full", "movingOnly"],
      yuepoMode: ["inMonth", "always"], shishen: ["off", "standard", "lichunfeng"], guirenFa: ["standard", "geng_ma_hu"],
      changshengUse: ["full12", "four"], changshengYinYang: ["ziping", "classic"],
      tianshiSchool: ["fumu", "ancient"], coinFace: ["standard", "alt"], randomAlgo: ["coins", "yarrow"],
      benming: ["", ...(DIZHI as string[])], defaultYaoState: ["shaoyang", "shaoyin"],
      writeDir: ["bottomUp", "topDown"], titleAlign: ["center", "right"],
      jinTuiTu: ["chain", "break"],
    };
    for (const [key, values] of Object.entries(supportedRules)) {
      const ruleVal = settings[key];
      if (ruleVal !== undefined && (typeof ruleVal !== "string" || !values.includes(ruleVal))) throw new Error(`unknown rule: ${key}`);
    }
    return { status: "valid", settings: normalizeLiuyaoSettings(settings) as Settings };
  } catch {
    return { status: "invalid", raw };
  }
}

export function writeLiuyaoCaseSettings(settings: Settings | object): string {
  return JSON.stringify({ version: 1, settings: normalizeLiuyaoSettings(settings) });
}
