import { classicalBackendOverrides, classicalGlobalValue } from "../renderers/astroClassical/classicalChartGlobals";
import { resolveBabylonSettings } from "../platform/babylon/babylonPageSettings";

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => value && typeof value === "object" && !Array.isArray(value) ? (value as Data) : {};

function classicalOverrides(params: Data): Data {
  return classicalBackendOverrides((key: string) => params[key] ?? classicalGlobalValue(key));
}

/** Changes in the current classical settings must invalidate a Babylon automatic snapshot. */
export function babylonSettingsFingerprint(source: Data | null, keys?: string[]): string | null {
  if (!source || (keys && !keys.includes("babylon"))) return null;
  const base = asRec(source.params || source);
  const saved = asRec(source.settings);
  const params = { ...asRec(base.options), ...base, ...saved, ...asRec(saved.babylon) };
  return JSON.stringify([classicalOverrides(params), resolveBabylonSettings(params)]);
}
