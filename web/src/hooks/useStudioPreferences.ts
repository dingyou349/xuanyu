import { useCallback, useSyncExternalStore } from "react";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { useMediaQuery } from "./useMediaQuery";
import {
  clearStudioViewModeOverride,
  countStudioViewModeOverrides,
  hasStudioViewModeOverride,
  parseBoolValue,
  readDefaultStudioViewMode,
  readLocalWithMigration,
  readProTableDensity,
  readStoredStudioPinnedSidebar,
  readStudioViewMode,
  resetAllStudioViewModeOverrides,
  resetStudioPreferencesForTest,
  setDefaultViewModeAll,
  studioPinnedSidebarStorageKey,
  studioPreferenceStorageKey,
  studioViewModeStorageKey,
  subscribeStudioPreferences,
  writeDefaultStudioViewMode,
  writeLocalPreference,
  writeProTableDensity,
  writeStudioPinnedSidebar,
  writeStudioViewMode,
  type DefaultViewModeFeedback,
  type StudioPreferenceKey,
  type StudioPreferencesOptions,
  type StudioTableDensity,
  type StudioViewMode,
} from "./studioPreferencesStore";

export {
  countStudioViewModeOverrides,
  readDefaultStudioViewMode,
  readProTableDensity,
  readStudioViewMode,
  resetAllStudioViewModeOverrides,
  resetStudioPreferencesForTest,
  setDefaultViewModeAll,
  studioPinnedSidebarStorageKey,
  studioPreferenceStorageKey,
  studioViewModeStorageKey,
  writeDefaultStudioViewMode,
  writeProTableDensity,
  writeStudioPinnedSidebar,
  writeStudioViewMode,
  type DefaultViewModeFeedback,
  type StudioPreferenceKey,
  type StudioPreferencesOptions,
  type StudioTableDensity,
  type StudioViewMode,
};

/**
 * Shared studio preference hook unifying view mode ("plain" | "pro") and desktop
 * pinned-sidebar state across all six flagship studios, with one-time migration
 * from legacy per-technique localStorage keys.
 */
export function useStudioPreferences(
  studio: StudioPreferenceKey,
  options?: StudioPreferencesOptions,
) {
  const forcePro = Boolean(options?.forcePro);
  const forcePinnedSidebar = Boolean(options?.forcePinnedSidebar);
  const isWideDesktop = useMediaQuery(RESPONSIVE_QUERIES.studioWide, false);

  const storedMode = useSyncExternalStore<StudioViewMode>(
    subscribeStudioPreferences,
    () => readStudioViewMode(studio),
    () => "plain",
  );
  const storedPinned = useSyncExternalStore<boolean | null>(
    subscribeStudioPreferences,
    () => readStoredStudioPinnedSidebar(studio),
    () => null,
  );
  const storedOverride = useSyncExternalStore<boolean>(
    subscribeStudioPreferences,
    () => hasStudioViewModeOverride(studio),
    () => false,
  );

  const viewMode: StudioViewMode = forcePro ? "pro" : storedMode;
  const pinnedSidebar: boolean = forcePinnedSidebar ? true : (storedPinned ?? isWideDesktop);

  const setViewMode = useCallback(
    (next: StudioViewMode) => {
      if (forcePro) return;
      writeStudioViewMode(studio, next);
    },
    [studio, forcePro],
  );

  const resetViewModeToDefault = useCallback(() => {
    if (forcePro) return;
    clearStudioViewModeOverride(studio);
  }, [studio, forcePro]);

  const setPinnedSidebar = useCallback(
    (next: boolean) => {
      if (forcePinnedSidebar) return;
      writeStudioPinnedSidebar(studio, next);
    },
    [studio, forcePinnedSidebar],
  );

  const togglePinnedSidebar = useCallback(() => {
    if (forcePinnedSidebar) return;
    const current = readStoredStudioPinnedSidebar(studio) ?? isWideDesktop;
    writeStudioPinnedSidebar(studio, !current);
  }, [studio, forcePinnedSidebar, isWideDesktop]);

  const setDefaultAll = useCallback((next: StudioViewMode): DefaultViewModeFeedback => {
    return setDefaultViewModeAll(next);
  }, []);

  return {
    viewMode,
    setViewMode,
    hasOverride: !forcePro && storedOverride,
    resetViewModeToDefault,
    setDefaultViewModeAll: setDefaultAll,
    pinnedSidebar,
    setPinnedSidebar,
    togglePinnedSidebar,
    isWideDesktop,
  };
}

/** Reactive hook for the site-wide default studio identity ("plain" | "pro") and per-module override count. */
export function useDefaultStudioViewMode() {
  const defaultViewMode = useSyncExternalStore<StudioViewMode>(
    subscribeStudioPreferences,
    readDefaultStudioViewMode,
    () => "plain",
  );
  const overrideCount = useSyncExternalStore<number>(
    subscribeStudioPreferences,
    countStudioViewModeOverrides,
    () => 0,
  );
  const setDefaultViewMode = useCallback((next: StudioViewMode) => {
    writeDefaultStudioViewMode(next);
  }, []);
  const setDefaultAll = useCallback((next: StudioViewMode): DefaultViewModeFeedback => {
    return setDefaultViewModeAll(next);
  }, []);
  const resetOverrides = useCallback(() => {
    resetAllStudioViewModeOverrides();
  }, []);
  return {
    defaultViewMode,
    setDefaultViewMode,
    setDefaultViewModeAll: setDefaultAll,
    overrideCount,
    resetOverrides,
  };
}

/** Reactive hook for shared pro-table density ("compact" | "dense"). */
export function useProTableDensity(): [StudioTableDensity, (next: StudioTableDensity) => void] {
  const density = useSyncExternalStore<StudioTableDensity>(
    subscribeStudioPreferences,
    readProTableDensity,
    () => "compact",
  );
  const setDensity = useCallback((next: StudioTableDensity) => {
    writeProTableDensity(next);
  }, []);
  return [density, setDensity];
}

/** Shared persisted boolean flag for technique-specific studio toggles (with legacy key fallback). */
export function useStudioBooleanPreference(
  canonicalKey: string,
  defaultValue: boolean,
  legacyKeys: readonly string[] = [],
): [boolean, (next: boolean) => void] {
  const getSnapshot = useCallback(
    () => readLocalWithMigration(canonicalKey, legacyKeys, parseBoolValue, (v) => (v ? "1" : "0")) ?? defaultValue,
    [canonicalKey, defaultValue, legacyKeys],
  );

  const value = useSyncExternalStore<boolean>(subscribeStudioPreferences, getSnapshot, () => defaultValue);
  const setValue = useCallback((next: boolean) => writeLocalPreference(canonicalKey, next ? "1" : "0"), [canonicalKey]);
  return [value, setValue];
}

/** Shared persisted enum/string preference for technique-specific studio toggles. */
export function useStudioStringPreference<T extends string>(
  canonicalKey: string,
  defaultValue: T,
  allowedValues: readonly T[],
  legacyKeys: readonly string[] = [],
): [T, (next: T) => void] {
  const parseAllowed = useCallback(
    (raw: string | null): T | null => (raw !== null && (allowedValues as readonly string[]).includes(raw) ? (raw as T) : null),
    [allowedValues],
  );
  const getSnapshot = useCallback(
    () => readLocalWithMigration(canonicalKey, legacyKeys, parseAllowed, (v) => v) ?? defaultValue,
    [canonicalKey, defaultValue, parseAllowed, legacyKeys],
  );

  const value = useSyncExternalStore<T>(subscribeStudioPreferences, getSnapshot, () => defaultValue);
  const setValue = useCallback((next: T) => writeLocalPreference(canonicalKey, next), [canonicalKey]);
  return [value, setValue];
}
