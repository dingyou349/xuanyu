import { loadSuzhanAscRaMode, type AscRaMode } from '../platform/suzhan/ascRaMode';

type SuzhanSource = {
  params?: Record<string, any>;
  settings?: Record<string, any>;
};

export function suzhanMountOptions(source: SuzhanSource) {
  return { ...source.params?.options, ...source.params, ...source.settings, ...source.settings?.suzhan };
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
