import type { CompatibleProviderPreset } from './provider-templates';
import { domesticAndAggregatorPresets } from './provider-presets-domestic';
import { codingAndGlobalPresets } from './provider-presets-global';

export const compatibleProviderPresets: readonly CompatibleProviderPreset[] = [
  ...domesticAndAggregatorPresets,
  ...codingAndGlobalPresets,
];
