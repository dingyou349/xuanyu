import { tryReadDirectionSettings, writeDirectionSettings } from './directionSettingsStore';
type MinorVariant = 'synodic' | 'sidereal' | 'engine';
let memory: MinorVariant = 'synodic';

export function progressionToday(zone: unknown, now = new Date()): string {
 const match = /^([+-])(\d{2}):(\d{2})$/.exec(String(zone || ""));
 if (match) {
  const offset = (Number(match[2])*60 + Number(match[3])) * (match[1] === "-" ? -1 : 1);
  return new Date(now.getTime() + offset*60000).toISOString().slice(0,10);
 }
 return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
}

function valid(value: unknown): value is MinorVariant {
  return value === 'synodic' || value === 'sidereal' || value === 'engine';
}

export function loadMinorVariant(): MinorVariant {
  const { ok, values } = tryReadDirectionSettings();
  if (!ok) return memory;
  return valid(values.minorVariant) ? values.minorVariant : 'synodic';
}

export function saveMinorVariant(value: string): void {
  if (!valid(value)) return;
  memory = value;
  writeDirectionSettings({ minorVariant: value });
}
