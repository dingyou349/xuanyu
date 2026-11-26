import type { Chart } from "../../types";
import { liuyaoCoordinate } from "../../platform/coordinateDegrees";

/** Preserve the verified reading while exposing its applied event time and place to the archive. */
export function tarotCaseForArchive(chart: Chart): Chart {
  const result = chart.result as any;
  const snapshot = result?.tarot?.nativeSnapshot;
  if (!snapshot?.request || !Array.isArray(snapshot?.result?.reading?.draws)) {
    throw new Error("当前塔罗尚未完成抽牌，请等待计算成功后保存。");
  }
  const context = snapshot.context;
  const moment = typeof context?.castTime === "string"
    ? /^(-?\d{4,6}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(context.castTime) : null;
  const latitude = liuyaoCoordinate(context?.lat, "latitude");
  const longitude = liuyaoCoordinate(context?.lon, "longitude");
  if (!moment || latitude === undefined || longitude === undefined ||
      typeof context?.zone !== "string" || !context.zone.trim() || typeof context?.cityName !== "string") {
    throw new Error("请先确认完整的塔罗时地，再保存事盘。");
  }
  return {
    ...chart, recordType: "case",
    params: { ...chart.params, date: moment[1], time: moment[2], zone: context.zone,
      latitude, longitude, lat: latitude, lon: longitude, cityName: context.cityName, place: context.cityName },
  };
}
