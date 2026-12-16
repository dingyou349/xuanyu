import { chartZoneCurrentCivil } from "../components/time/civilZone";
import type { TechniqueUiCapabilities } from "./techniqueCapabilities";

export interface CivilMoment {
  date: string;
  time: string;
  zone: string;
}

/** 获取指定时区的当下民用时刻（无效时区自动回落 +08:00），供事占/择日/历法初始化使用。 */
export function safeZoneCurrentCivil(zone?: string): CivilMoment {
  const effZone = zone || "+08:00";
  try {
    const civil = chartZoneCurrentCivil(new Date(), effZone);
    return { date: civil.date, time: civil.time, zone: effZone };
  } catch {
    const civil = chartZoneCurrentCivil(new Date(), "+08:00");
    return { date: civil.date, time: civil.time, zone: "+08:00" };
  }
}

/** 按目标技法能力过滤跨技法切换时的表单草稿字段，阻断 hsys/zodiacal/gender 与生辰时刻互穿。 */
export function filterDraftCommonForCapabilities(
  formDraft: Record<string, string>,
  prevCaps: TechniqueUiCapabilities,
  nextCaps: TechniqueUiCapabilities,
): Record<string, string> {
  const preserveTime = prevCaps.defaultTimeSource === nextCaps.defaultTimeSource;
  return Object.fromEntries(
    Object.entries(formDraft).filter(([name]) => {
      if (name.startsWith("option.")) return false;
      if (!nextCaps.usesAstroHouseZodiac && (name === "hsys" || name === "zodiacal")) return false;
      if (!nextCaps.requiresGender && name === "gender") return false;
      if (!preserveTime && (name === "date" || name === "time" || name === "name")) return false;
      return true;
    }),
  );
}

/** 构造「新建空白盘面/起课」表单草稿（按技法能力选择默认名称并门控 gender）。 */
export function buildBlankDraftForCapabilities(caps: TechniqueUiCapabilities): Record<string, string> {
  const { date, time, zone } = safeZoneCurrentCivil("+08:00");
  const name = caps.timeKind === "date" ? "日期查询" : caps.timeKind === "event" ? "当下起课" : "临时命盘";
  return {
    name,
    date,
    time,
    cityName: "北京",
    place: "北京",
    latitude: "39.9",
    longitude: "116.4",
    zone,
    ...(caps.requiresGender ? { gender: "male" } : {}),
  };
}

/** 从分享链接载荷还原临时草稿与排盘请求参数，按目标技法能力门控 gender / hsys / zodiacal。 */
export function buildSharedChartRestorePayload(
  shared: {
    name?: string;
    date?: string;
    time?: string;
    zone?: string;
    cityName?: string;
    latitude?: number;
    longitude?: number;
    gender?: string;
    hsys?: number;
    zodiacal?: number;
  },
  activeProfile: {
    name: string;
    date: string;
    time: string;
    zone: string;
    latitude: number;
    longitude: number;
    gender: string;
    cityName?: string;
  },
  caps: TechniqueUiCapabilities,
): { draftPatch: Record<string, string>; params: Record<string, unknown>; title: string } {
  const draftPatch: Record<string, string> = {
    ...(shared.name ? { name: shared.name } : {}),
    ...(shared.date ? { date: shared.date } : {}),
    ...(shared.time ? { time: shared.time } : {}),
    ...(shared.zone ? { zone: shared.zone } : {}),
    ...(shared.cityName ? { cityName: shared.cityName, place: shared.cityName } : {}),
    ...(shared.latitude !== undefined ? { latitude: String(shared.latitude) } : {}),
    ...(shared.longitude !== undefined ? { longitude: String(shared.longitude) } : {}),
    ...(caps.requiresGender && shared.gender ? { gender: shared.gender } : {}),
  };
  const params: Record<string, unknown> = {
    date: shared.date ?? activeProfile.date,
    time: shared.time ?? activeProfile.time,
    zone: shared.zone ?? activeProfile.zone,
    latitude: shared.latitude ?? activeProfile.latitude,
    longitude: shared.longitude ?? activeProfile.longitude,
    ...(caps.requiresGender ? { gender: shared.gender ?? activeProfile.gender } : {}),
    cityName: shared.cityName ?? activeProfile.cityName,
    place: shared.cityName ?? activeProfile.cityName,
    ...(caps.usesAstroHouseZodiac && shared.hsys !== undefined ? { hsys: shared.hsys } : {}),
    ...(caps.usesAstroHouseZodiac && shared.zodiacal !== undefined ? { zodiacal: shared.zodiacal } : {}),
  };
  const title = shared.name || (caps.defaultTimeSource === "now" ? "" : activeProfile.name);
  return { draftPatch, params, title };
}

const FROZEN_CAST_OPTION_KEYS = new Set(["liurengFrozenCourse", "liurengBirth", "liuyaoFrozenCast"]);

/** 剥离跨技法切换或档案变更时不可继承的冻结课盘与西占分宫参数。 */
export function sanitizePriorAndOptions(
  priorParams: Record<string, unknown> | undefined,
  sameTechnique: boolean,
  allowAstroCalib: boolean,
  inheritedOptions: Record<string, unknown>,
  stripFrozenCast: boolean,
): { sanitizedPrior: Record<string, unknown>; sanitizedInheritedOptions: Record<string, unknown> } {
  const { hsys: _dropHsys, zodiacal: _dropZodiacal, ...priorNoAstro } = priorParams ?? {};
  const sanitizedPrior: Record<string, unknown> = sameTechnique
    ? allowAstroCalib
      ? (priorParams ? { ...priorParams } : {})
      : priorNoAstro
    : {};
  const sanitizedInheritedOptions = stripFrozenCast
    ? Object.fromEntries(Object.entries(inheritedOptions).filter(([k]) => !FROZEN_CAST_OPTION_KEYS.has(k)))
    : inheritedOptions;
  return { sanitizedPrior, sanitizedInheritedOptions };
}
