import type { Chart } from "../../types";
import { parseCoordinateDegrees } from "../../platform/coordinateDegrees";
import { asRecord } from "./tarotRecordHelpers";

/** Preserve the verified reading while exposing its applied event time and place to the archive. */
export function tarotCaseForArchive(chart: Chart): Chart {
  const result = asRecord(chart.result);
  const tarot = asRecord(result?.tarot);
  const snapshot = asRecord(tarot?.nativeSnapshot);
  const snapshotResult = asRecord(snapshot?.result);
  const reading = asRecord(snapshotResult?.reading);
  if (!snapshot?.request || !Array.isArray(reading?.draws)) {
    throw new Error("当前塔罗尚未完成抽牌，请等待计算成功后保存。");
  }
  const context = asRecord(snapshot.context);
  const moment = typeof context?.castTime === "string"
    ? /^(-?\d{4,6}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(context.castTime) : null;
  const latitude = parseCoordinateDegrees(context?.lat, "latitude");
  const longitude = parseCoordinateDegrees(context?.lon, "longitude");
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
