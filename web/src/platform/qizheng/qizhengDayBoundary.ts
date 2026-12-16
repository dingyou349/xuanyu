import { readGlobalSettings } from "../settings/globalSettings";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../yizhangjing/dayBoundary.js";

export function isQizhengUnknownGender(value: unknown): boolean {
  return value === -1 || value === "-1" || value === "unknown";
}

export function qizhengKinDayBoundaryOptions(params: Record<string, unknown>) {
  const settings = readGlobalSettings();
  const defaultAfter23 = dayBoundaryToAfter23NewDay(settings.dayBoundary);
  const defaultLateZi = lateZiHourModeToBit(settings.lateZiHourMode);
  const options =
    params.options && typeof params.options === "object" && !Array.isArray(params.options)
      ? (params.options as Record<string, unknown>)
      : undefined;
  const bit = (value: unknown, fallback: number) => {
    if (value === true || value === 1 || value === "1" || value === "true") return true;
    if (value === false || value === 0 || value === "0" || value === "false") return false;
    return fallback === 1;
  };
  return {
    after23NewDay: bit(params.after23NewDay ?? options?.after23NewDay, defaultAfter23),
    lateZiHourUseNextDay: bit(params.lateZiHourUseNextDay ?? options?.lateZiHourUseNextDay, defaultLateZi),
  };
}
