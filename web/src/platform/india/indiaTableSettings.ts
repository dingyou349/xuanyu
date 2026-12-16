import { createSharedPageSettingsStore } from '../sharedPageSettingsStore';

const TRANSIT_PLANET_VALUES = ['all', 'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
const TRANSIT_KIND_VALUES = ['sign', 'nakshatra', 'pada', 'kakshya'] as const;
const TRANSIT_DAY_VALUES = [30, 90, 180, 366] as const;

export type IndiaTablePreferences = {
  yogaTableVariant: 'improved' | 'classic';
  yogaTableScope: 'hit' | 'all';
  dirahVariant: 'improved' | 'classic';
  indiaNakshatraCount: 27 | 28;
  indiaStageMode: 'single' | 'sbc' | 'tripataki';
  indiaOverlayBB: boolean;
  transitPlanet: (typeof TRANSIT_PLANET_VALUES)[number];
  transitKind: (typeof TRANSIT_KIND_VALUES)[number];
  transitDays: (typeof TRANSIT_DAY_VALUES)[number];
};

export type IndiaTransitSelection = Pick<IndiaTablePreferences, 'transitPlanet' | 'transitKind' | 'transitDays'>;

const INDIA_TABLE_SCHEMA = {
  yogaTableVariant: { label: 'Yoga 判定表口径', def: 'improved', oneOf: ['improved', 'classic'] },
  yogaTableScope: { label: 'Yoga 判定表显示', def: 'hit', oneOf: ['hit', 'all'] },
  dirahVariant: { label: 'Dirah 口径', def: 'improved', oneOf: ['improved', 'classic'] },
  indiaNakshatraCount: { label: '宿数口径', def: 27, oneOf: [27, 28] },
  indiaStageMode: { label: '中栏盘面', def: 'single', oneOf: ['single', 'sbc', 'tripataki'] },
  indiaOverlayBB: { label: '盘面叠加福德点', def: false },
  transitPlanet: { label: '穿界表·星', def: 'all', oneOf: [...TRANSIT_PLANET_VALUES] },
  transitKind: { label: '穿界表·事件', def: 'sign', oneOf: [...TRANSIT_KIND_VALUES] },
  transitDays: { label: '穿界表·范围', def: 90, oneOf: [...TRANSIT_DAY_VALUES] },
};

export const indiaTableSettingsStore = createSharedPageSettingsStore<IndiaTablePreferences>(
  'horosa.india.tables.settings.v1',
  INDIA_TABLE_SCHEMA,
);
export const readIndiaTableSettings = indiaTableSettingsStore.read;

/** The gear may explicitly override calculation choices; views never do. */
export function resolveIndiaTransitSelection(input: Record<string, unknown> = {}): IndiaTransitSelection {
  const options = input.options && typeof input.options === 'object' && !Array.isArray(input.options)
    ? (input.options as Record<string, unknown>)
    : {};
  const p: Record<string, unknown> = { ...options, ...input };
  const saved = readIndiaTableSettings();
  const pick = <K extends keyof IndiaTransitSelection>(key: K, alias: string): IndiaTransitSelection[K] => {
    const given = p[alias] ?? p[key];
    return (INDIA_TABLE_SCHEMA[key].oneOf as readonly unknown[]).includes(given)
      ? (given as IndiaTransitSelection[K])
      : saved[key];
  };
  return {
    transitPlanet: pick('transitPlanet', 'indiaTransitPlanet'),
    transitKind: pick('transitKind', 'indiaTransitKind'),
    transitDays: pick('transitDays', 'indiaTransitDays'),
  };
}
