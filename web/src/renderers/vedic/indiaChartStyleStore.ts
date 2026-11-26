import { useSyncExternalStore } from 'react';
import { GLOBAL_SETTINGS_EVENT, GLOBAL_SETUP_STORAGE_KEY, readRawGlobalSetup } from '../../shell/globalSettings';

export type IndiaChartStyle = 'south' | 'north' | 'east';

export function normalizeIndiaChartStyle(value: unknown): IndiaChartStyle {
  return value === 'north' || value === 'east' ? value : 'south';
}

let unavailableStorageStyle: IndiaChartStyle | null = null;
let fallbackStorageListener: ((event: StorageEvent) => void) | null = null;

function clearFallback() {
  unavailableStorageStyle = null;
  if (fallbackStorageListener && typeof window !== 'undefined') {
    window.removeEventListener('storage', fallbackStorageListener);
  }
  fallbackStorageListener = null;
}

function rememberFallback(style: IndiaChartStyle) {
  unavailableStorageStyle = style;
  // A different tab can update storage even when no India page is mounted.
  if (typeof window === 'undefined' || fallbackStorageListener) return;
  fallbackStorageListener = (event) => {
    if (event.key === GLOBAL_SETUP_STORAGE_KEY || event.key === null) clearFallback();
  };
  window.addEventListener('storage', fallbackStorageListener);
}

export function readIndiaChartStyle(): IndiaChartStyle | null {
  if (unavailableStorageStyle !== null) return unavailableStorageStyle;
  const value = readRawGlobalSetup().indiaChartStyle;
  return value === 'south' || value === 'north' || value === 'east' ? value : null;
}

export function writeIndiaChartStyle(value: unknown) {
  const indiaChartStyle = normalizeIndiaChartStyle(value);
  try {
    localStorage.setItem(GLOBAL_SETUP_STORAGE_KEY, JSON.stringify({ ...readRawGlobalSetup(), indiaChartStyle }));
    clearFallback();
  } catch {
    rememberFallback(indiaChartStyle);
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(GLOBAL_SETTINGS_EVENT));
}

function subscribe(update: () => void) {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === GLOBAL_SETUP_STORAGE_KEY || event.key === null) {
      clearFallback();
      update();
    }
  };
  window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
    window.removeEventListener('storage', onStorage);
  };
}

export function useIndiaChartStyle(): IndiaChartStyle | null {
  return useSyncExternalStore(subscribe, readIndiaChartStyle, () => null);
}
