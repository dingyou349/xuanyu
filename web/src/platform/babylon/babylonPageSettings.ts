import { createSharedPageSettingsStore } from '../sharedPageSettingsStore';
import { BABYLON_PARAM_SPEC, SCHEME_ORDER, judgeOpts, schemeOf } from './babylonSchools.js';

type Data = Record<string, unknown>;
type ParamOption = { value: string | number };
type ParamSpec = { key: string; options: ParamOption[] };

export type BabylonPageSettings = { schemeId: string; overrides: Record<string, string | number> };

const paramSpecs = BABYLON_PARAM_SPEC as ParamSpec[];
const schemeOrder = SCHEME_ORDER as string[];

const BABYLON_PAGE_SCHEMA = {
  schemeId: { label: '巴比伦派系', def: 'swissA10', oneOf: schemeOrder },
  overrides: {
    label: '巴比伦逐项口径',
    def: {} as Record<string, string | number>,
    type: 'map' as const,
    sparse: true,
    keys: paramSpecs.reduce<Record<string, { def: string | number; oneOf: Array<string | number> }>>((keys, param) => {
      const values = param.options.map((o) => o.value);
      keys[param.key] = { def: values[0]!, oneOf: values };
      return keys;
    }, {}),
  },
};

export const babylonPageSettingsStore = createSharedPageSettingsStore<BabylonPageSettings>(
  'horosa.babylon.settings.v1',
  BABYLON_PAGE_SCHEMA,
);

function asRecord(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
}

export function resolveBabylonSettings(params: Data = {}): BabylonPageSettings {
  const saved = babylonPageSettingsStore.read();
  const babylonScheme = typeof params.babylonScheme === 'string' ? params.babylonScheme : '';
  const paramSchemeId = typeof params.schemeId === 'string' ? params.schemeId : '';
  const explicit = schemeOrder.includes(babylonScheme) || schemeOrder.includes(paramSchemeId);
  const schemeId = explicit ? (babylonScheme || paramSchemeId) : saved.schemeId;
  const overrides: Record<string, string | number> = { ...(!explicit ? saved.overrides : {}) };
  const given: Data = {
    ...asRecord(params.babylonOverrides),
    ...asRecord(params.overrides),
    ...(params.babylonEra ? { era: params.babylonEra } : {}),
  };
  for (const spec of paramSpecs) {
    const val = given[spec.key];
    if ((typeof val === 'string' || typeof val === 'number') && spec.options.some((o) => o.value === val)) {
      overrides[spec.key] = val;
    }
  }
  return { schemeId, overrides };
}

export function resolveBabylonOptions(params: Data = {}): Data {
  const { schemeId, overrides } = resolveBabylonSettings(params);
  const sc = schemeOf(schemeId) as { backend: { ephemerisSource: unknown; solstice: unknown }; cn: string };
  return {
    ...(judgeOpts(schemeId, overrides) as Data),
    ephemerisSource: overrides.ephemerisSource ?? sc.backend.ephemerisSource,
    solstice: overrides.solstice ?? sc.backend.solstice,
    schemeCn: sc.cn,
  };
}
