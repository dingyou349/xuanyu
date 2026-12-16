import { loadSuzhanAscRaMode, type AscRaMode } from '../platform/suzhan/ascRaMode';

type SuzhanSource = {
  params?: Record<string, unknown>;
  settings?: Record<string, unknown>;
};

const asRec = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export function suzhanMountOptions(source: SuzhanSource): Record<string, unknown> {
  const params = asRec(source.params);
  const settings = asRec(source.settings);
  return { ...asRec(params.options), ...params, ...settings, ...asRec(settings.suzhan) };
}

export function suzhanMountAscRaMode(options: ReturnType<typeof suzhanMountOptions>): AscRaMode {
  const mode = options.ascRaMode;
  return mode === 'classic' || mode === 'improved' ? mode : loadSuzhanAscRaMode();
}

export function suzhanMountSettingsFingerprint(source: SuzhanSource | null | undefined, keys: string[]): AscRaMode | null {
  if (!source || !keys.includes('suzhan')) return null;
  const options = suzhanMountOptions(source);
  return Number(options.houseStartMode) === 1 ? suzhanMountAscRaMode(options) : null;
}
