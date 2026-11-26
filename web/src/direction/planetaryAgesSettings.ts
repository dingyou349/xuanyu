export type YearBand = 'least' | 'mean' | 'greater' | 'greatest';
const key = 'horosa.direction.settings.v1';
let memory: YearBand = 'least';
const valid = (value: unknown): value is YearBand =>
 value === 'least' || value === 'mean' || value === 'greater' || value === 'greatest';

export function loadYearBand(): YearBand {
 try {
  const raw = localStorage.getItem(key);
  if (!raw) return 'least';
  let value: unknown;
  try { value = JSON.parse(raw)?.values?.yearBand; } catch { return 'least'; }
  return valid(value) ? value : 'least';
 } catch { return memory; }
}

export function saveYearBand(value: YearBand): void {
 if (!valid(value)) return;
 memory = value;
 try {
  let values: Record<string, unknown> = {};
  try {
   const raw = localStorage.getItem(key);
   const previous = raw ? JSON.parse(raw)?.values : null;
   if (previous && typeof previous === 'object' && !Array.isArray(previous)) values = previous;
  } catch { /* A malformed record is repaired by the next explicit choice. */ }
  localStorage.setItem(key, JSON.stringify({v:1,values:{...values,yearBand:value}}));
 } catch { /* Keep the choice for this session when storage is unavailable. */ }
}
