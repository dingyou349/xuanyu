import { DIRECTED_FIGURES_SETTINGS_EVENT } from './directedFigureSettings';
type MinorVariant = 'synodic' | 'sidereal' | 'engine';
const storageKey = 'horosa.direction.settings.v1';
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
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return 'synodic';
    const value = JSON.parse(raw)?.values?.minorVariant;
    return valid(value) ? value : 'synodic';
  } catch { return memory; }
}

export function saveMinorVariant(value: string): void {
  if (!valid(value)) return;
  memory = value;
  try {
    const raw = localStorage.getItem(storageKey);
    let values: Record<string, unknown> = {};
    try {
      const existing = raw ? JSON.parse(raw)?.values : null;
      if (existing && typeof existing === 'object' && !Array.isArray(existing)) values = existing;
    } catch { /* Invalid settings are replaced on the next explicit choice. */ }
    localStorage.setItem(storageKey, JSON.stringify({ v: 1, values: { ...values, minorVariant: value } }));
    window.dispatchEvent(new Event(DIRECTED_FIGURES_SETTINGS_EVENT));
  } catch { /* Keep the current choice in memory when storage is unavailable. */ }
}
