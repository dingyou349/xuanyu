import { buildEastAsiaModel as referenceModel, eastAsiaSnapshotLines as referenceSnapshotLines } from "./eastAsiaSnapshot.js";
import { artsBirthParams, type ArtsParams } from "./input";
export { tibetanDateText, EAST_ASIA_TABS } from "./eastAsiaSnapshot.js";

export type EastAsiaModel = NonNullable<ReturnType<typeof referenceModel>>;

/** Reference /chart returns its objects in longitude order; the native loader
 * keeps a display order, so reorder only a copy used for the AI snapshot. */
export function eastAsiaSnapshotLines(model: EastAsiaModel | null): string[] {
  if (!model) return referenceSnapshotLines(model);
  const rows = (model.iching.rows as Array<{ lon: number }>).slice().sort((a, b) => a.lon - b.lon);
  return referenceSnapshotLines({ ...model, iching: { ...model.iching, rows } });
}

export function buildEastAsiaModel(
  source: ArtsParams,
  chart: unknown,
  settings: ArtsParams = {},
  nowMs = Date.now(),
): EastAsiaModel | null {
  const params = artsBirthParams(source);
  if (!params || !Number.isFinite(nowMs)) return null;
  try {
    return referenceModel(params, chart, settings, nowMs);
  } catch {
    return null;
  }
}
