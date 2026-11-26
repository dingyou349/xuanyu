import { definePageSettings } from "../acg/pageSettingsStore.js";
import { buildSuzhanSnapshotText } from "./suzhanCore.js";

export type AscRaMode = "improved" | "classic";
export const ASC_RA_OPTIONS: { value: AscRaMode; label: string }[] = [
  { value: "improved", label: "改进（真赤经）" },
  { value: "classic", label: "经典（东点黄经）" },
];

const SUZHAN_SETTINGS_KEY = "horosa.suzhan.settings.v1";
const SUZHAN_ASC_RA_CHANGED = "horosa:suzhan-asc-ra-changed";
const settings = definePageSettings(SUZHAN_SETTINGS_KEY, {
  ascRaMode: { label: "上升取法", def: "improved", oneOf: ["improved", "classic"] },
});

export function normalizeAscRaMode(value: unknown): AscRaMode {
  return value === "classic" ? "classic" : "improved";
}

export function loadSuzhanAscRaMode(): AscRaMode {
  return normalizeAscRaMode(settings.load().ascRaMode);
}

export function saveSuzhanAscRaMode(mode: AscRaMode): void {
  const previous = loadSuzhanAscRaMode();
  settings.save({ ascRaMode: mode });
  if (typeof window !== "undefined" && loadSuzhanAscRaMode() !== previous) {
    window.dispatchEvent(new Event(SUZHAN_ASC_RA_CHANGED));
  }
}

export function subscribeSuzhanAscRaMode(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const storage = (event: StorageEvent) => {
    if (event.key === SUZHAN_SETTINGS_KEY || event.key === null) listener();
  };
  window.addEventListener(SUZHAN_ASC_RA_CHANGED, listener);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(SUZHAN_ASC_RA_CHANGED, listener);
    window.removeEventListener("storage", storage);
  };
}

function finiteNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function chartHasEastPoint(chart: any): boolean {
  const asc = Array.isArray(chart?.objects) ? chart.objects.find((object: any) => object?.id === "Asc") : null;
  return Boolean(asc && finiteNumber(asc.eastPointLon) !== null);
}

// 经典口径只替换上升点；旧盘缺少东点时保持原来的真赤经。
export function withAscRaMode<T>(chart: T, mode: AscRaMode): T {
  if (!chart || typeof chart !== "object" || mode !== "classic") return chart;
  const value = chart as any;
  const index = Array.isArray(value.objects) ? value.objects.findIndex((object: any) => object?.id === "Asc") : -1;
  if (index < 0) return chart;
  const asc = value.objects[index];
  const east = finiteNumber(asc.eastPointLon);
  if (east === null || east === finiteNumber(asc.ra)) return chart;
  const objects = value.objects.slice();
  objects[index] = { ...asc, ra: east };
  const { objectMap: _staleObjectMap, ...rest } = value;
  return { ...rest, objects } as T;
}

/** Reference text for the selected ascendant mode, including a missing east point. */
export function ascRaModeSnapshotLine(mode: unknown, chart: any): string {
  return normalizeAscRaMode(mode) === "classic"
    ? `上升取法：经典(东点黄经,旧版口径)${chartHasEastPoint(chart) ? "" : ";本盘未带东点黄经,实际按真赤经"}`
    : "上升取法：改进(上升点真赤经,与行星、宫头同一坐标)";
}

/** 未指定模式表示旧档案，按当时的快照格式校验。 */
export function buildSuzhanSnapshotForMode(chart: any, nongli: any, fields: any,
  planetDisplay: string[] | null, mode?: AscRaMode): string {
  const usesAsc = Number(fields?.houseStartMode?.value) === 1;
  const selected = usesAsc && mode ? withAscRaMode(chart, mode) : chart;
  const text = `${buildSuzhanSnapshotText({ chart: selected, nongli }, fields, planetDisplay) || ""}`;
  if (!usesAsc || !mode) return text;
  const line = ascRaModeSnapshotLine(mode, chart);
  const marker = /(人事十二宫起盘：[^\n]*\n)/;
  return marker.test(text) ? text.replace(marker, `$1${line}\n`) : `${line}\n${text}`;
}
