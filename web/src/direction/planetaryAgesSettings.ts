import { tryReadDirectionSettings, writeDirectionSettings } from './directionSettingsStore';
export type YearBand = 'least' | 'mean' | 'greater' | 'greatest';
let memory: YearBand = 'least';
const valid = (value: unknown): value is YearBand =>
 value === 'least' || value === 'mean' || value === 'greater' || value === 'greatest';

export function loadYearBand(): YearBand {
 const { ok, values } = tryReadDirectionSettings();
 if (!ok) return memory;
 return valid(values.yearBand) ? values.yearBand : 'least';
}

export function saveYearBand(value: YearBand): void {
 if (!valid(value)) return;
 memory = value;
 writeDirectionSettings({ yearBand: value }, false);
}
