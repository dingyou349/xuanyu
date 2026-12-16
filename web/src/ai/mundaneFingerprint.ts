import { buildMundaneCycleRequest, mundaneCycleRequestKey } from "../platform/mundane/mundaneCycleData";
import {
  normalizeMundaneCycleSettings,
  readMundaneCycleYears,
  resolveMundaneCycleSettings,
  type MundaneCyclePreferences,
  type MundaneCycleYears,
} from "../platform/mundane/mundaneCycleSettings";
import { tableSourceKey } from "../platform/mundane/tableValidation";

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => value && typeof value === "object" && !Array.isArray(value) ? (value as Data) : {};

export const mundaneCycleSourceKey = tableSourceKey;

export function mundaneCycleFingerprint(
  params: Data,
  settings?: Partial<MundaneCyclePreferences>,
  years?: MundaneCycleYears,
): string {
  return mundaneCycleRequestKey(
    buildMundaneCycleRequest(params, settings, years ?? readMundaneCycleYears(mundaneCycleSourceKey(params))),
  );
}

export function mundaneSourceChoices(source: Data): {
  settings: MundaneCyclePreferences;
  years: MundaneCycleYears;
} {
  const settingsNode = asRec(source.settings);
  const extra = settingsNode.module === "mundane" ? asRec(settingsNode.extra) : {};
  const params = asRec(source.params);
  return {
    settings: extra.cycleSettings
      ? normalizeMundaneCycleSettings(asRec(extra.cycleSettings))
      : resolveMundaneCycleSettings(),
    years: (extra.cycleYears as MundaneCycleYears | undefined) || readMundaneCycleYears(mundaneCycleSourceKey(params)),
  };
}

export function mundaneSettingsFingerprint(source: Data | null, keys: string[]): string | null {
  if (!source || !keys.includes("mundane")) return null;
  try {
    const { settings, years } = mundaneSourceChoices(source);
    return mundaneCycleFingerprint(asRec(source.params), settings, years);
  } catch {
    return "invalid-mundane-source";
  }
}
