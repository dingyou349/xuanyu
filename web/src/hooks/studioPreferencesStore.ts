export type StudioViewMode = "plain" | "pro";
export type StudioTableDensity = "compact" | "dense";
export type StudioPreferenceKey =
  | "astro"
  | "bazi"
  | "ziwei"
  | "qizheng"
  | "vedic"
  | "liuren"
  | "qimen"
  | "tarot"
  | "liuyao"
  | "fenzhi"
  | "relative"
  | "auxiliary"
  | "shusuan"
  | "mingother"
  | "sanshi"
  | "taiyi"
  | "fengshui"
  | "cnyibu"
  | "calendar"
  | "zeri"
  | "cntradition"
  | "space";

export interface DefaultViewModeFeedback {
  mode: StudioViewMode;
  clearedOverrides: number;
  message: string;
}

export interface StudioPreferencesOptions {
  /** Lock the studio into pro mode without overwriting the user's persisted preference. */
  forcePro?: boolean;
  /** Lock the desktop sidebar pinned without overwriting the user's persisted preference. */
  forcePinnedSidebar?: boolean;
}

const DEFAULT_VIEW_MODE_KEY = "xuanyu.studio.defaultViewMode";
const PRO_TABLE_DENSITY_KEY = "xuanyu.studio.proTableDensity";

interface LegacyKeySpec {
  modeKeys: readonly string[];
  pinKeys: readonly string[];
}

const EMPTY_LEGACY: LegacyKeySpec = { modeKeys: [], pinKeys: [] };

const LEGACY_KEYS: Record<StudioPreferenceKey, LegacyKeySpec> = {
  astro: {
    modeKeys: ["xuanyu.astro.experienceMode.v1"],
    pinKeys: ["xuanyu.astro.pcPinnedSettings.v1"],
  },
  bazi: {
    modeKeys: ["xuanyu.bazi.experienceMode"],
    pinKeys: ["xuanyu.bazi.pcPinnedSettings"],
  },
  ziwei: {
    modeKeys: ["xuanyu:ziwei-view-mode"],
    pinKeys: ["xuanyu:ziwei-pin-settings"],
  },
  qizheng: {
    modeKeys: ["xuanyu:qizheng-view-mode"],
    pinKeys: ["xuanyu:qizheng-pin-settings"],
  },
  vedic: {
    modeKeys: ["xuanyu.vedic.viewMode"],
    pinKeys: ["xuanyu.vedic.pinnedSidebar"],
  },
  liuren: {
    modeKeys: ["xuanyu.liureng.viewMode"],
    pinKeys: ["xuanyu.liureng.pinnedSidebar"],
  },
  qimen: {
    modeKeys: ["xuanyu.qimen.viewMode"],
    pinKeys: ["xuanyu.qimen.pinnedSidebar"],
  },
  tarot: {
    modeKeys: ["xuanyu.tarot.viewMode"],
    pinKeys: ["xuanyu.tarot.pinnedSidebar"],
  },
  liuyao: {
    modeKeys: ["xuanyu.liuyao.viewMode"],
    pinKeys: ["xuanyu.liuyao.pinnedSidebar"],
  },
  fenzhi: {
    modeKeys: ["xuanyu.fenzhi.viewMode"],
    pinKeys: ["xuanyu.fenzhi.pinnedSidebar"],
  },
  relative: {
    modeKeys: ["xuanyu.relative.viewMode"],
    pinKeys: ["xuanyu.relative.pinnedSidebar"],
  },
  auxiliary: EMPTY_LEGACY,
  shusuan: EMPTY_LEGACY,
  mingother: EMPTY_LEGACY,
  sanshi: EMPTY_LEGACY,
  taiyi: EMPTY_LEGACY,
  fengshui: EMPTY_LEGACY,
  cnyibu: EMPTY_LEGACY,
  calendar: EMPTY_LEGACY,
  zeri: EMPTY_LEGACY,
  cntradition: EMPTY_LEGACY,
  space: EMPTY_LEGACY,
};

const STORE_EVENT = "xuanyu:studio-preferences-change";
const listeners = new Set<() => void>();
const memoryCache = new Map<string, string>();
let storageBound = false;

export function studioViewModeStorageKey(studio: StudioPreferenceKey): string {
  return `xuanyu.studio.${studio}.viewMode`;
}

export function studioPinnedSidebarStorageKey(studio: StudioPreferenceKey): string {
  return `xuanyu.studio.${studio}.pinnedSidebar`;
}

export function studioPreferenceStorageKey(studio: StudioPreferenceKey, flag: string): string {
  return `xuanyu.studio.${studio}.${flag}`;
}

function emitChange(): void {
  for (const listener of listeners) listener();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(STORE_EVENT));
  }
}

function ensureStorageListener(): void {
  if (storageBound || typeof window === "undefined") return;
  storageBound = true;
  window.addEventListener("storage", (event) => {
    if (!event.key || event.key.startsWith("xuanyu.")) {
      memoryCache.clear();
      for (const listener of listeners) listener();
    }
  });
}

export function subscribeStudioPreferences(listener: () => void): () => void {
  ensureStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readLocal(key: string): string | null {
  if (typeof window !== "undefined") {
    try {
      const value = window.localStorage.getItem(key);
      if (value !== null) return value;
      // Clear stale memory entry if localStorage was cleared externally (e.g. in tests).
      memoryCache.delete(key);
      return null;
    } catch {
      /* fallback to memory cache in restricted storage environments */
    }
  }
  return memoryCache.get(key) ?? null;
}

export function writeLocalPreference(key: string, value: string): void {
  memoryCache.set(key, value);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* ignore storage quota/privacy failures */
    }
  }
  emitChange();
}

function removeLocal(key: string): void {
  memoryCache.delete(key);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore storage failures */
    }
  }
}

function removeStudioViewModeKeys(studio: StudioPreferenceKey): void {
  removeLocal(studioViewModeStorageKey(studio));
  for (const legacyKey of LEGACY_KEYS[studio].modeKeys) removeLocal(legacyKey);
}

export function readLocalWithMigration<T>(
  canonicalKey: string,
  legacyKeys: readonly string[],
  parse: (raw: string | null) => T | null,
  encode: (value: T) => string,
): T | null {
  const direct = parse(readLocal(canonicalKey));
  if (direct !== null) {
    memoryCache.set(canonicalKey, encode(direct));
    return direct;
  }
  for (const legacyKey of legacyKeys) {
    const migrated = parse(readLocal(legacyKey));
    if (migrated !== null) {
      const encoded = encode(migrated);
      memoryCache.set(canonicalKey, encoded);
      if (typeof window !== "undefined") {
        try { window.localStorage.setItem(canonicalKey, encoded); } catch { /* ignore */ }
      }
      return migrated;
    }
  }
  return null;
}

function parseModeValue(raw: string | null): StudioViewMode | null {
  if (raw === "pro") return "pro";
  if (raw === "plain" || raw === "simple") return "plain";
  return null;
}

function parseDensityValue(raw: string | null): StudioTableDensity | null {
  if (raw === "dense") return "dense";
  if (raw === "compact") return "compact";
  return null;
}

export function parseBoolValue(raw: string | null): boolean | null {
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return null;
}

export function readDefaultStudioViewMode(): StudioViewMode {
  const direct = parseModeValue(readLocal(DEFAULT_VIEW_MODE_KEY));
  if (direct) {
    memoryCache.set(DEFAULT_VIEW_MODE_KEY, direct);
    return direct;
  }
  return "plain";
}

export function writeDefaultStudioViewMode(mode: StudioViewMode): void {
  writeLocalPreference(DEFAULT_VIEW_MODE_KEY, mode);
}

export function hasStudioViewModeOverride(studio: StudioPreferenceKey): boolean {
  const canonicalKey = studioViewModeStorageKey(studio);
  if (parseModeValue(readLocal(canonicalKey)) !== null) return true;
  for (const legacyKey of LEGACY_KEYS[studio].modeKeys) {
    if (parseModeValue(readLocal(legacyKey)) !== null) return true;
  }
  return false;
}

export function countStudioViewModeOverrides(): number {
  let count = 0;
  for (const studio of Object.keys(LEGACY_KEYS) as StudioPreferenceKey[]) {
    if (hasStudioViewModeOverride(studio)) count += 1;
  }
  return count;
}

export function clearStudioViewModeOverride(studio: StudioPreferenceKey): void {
  removeStudioViewModeKeys(studio);
  emitChange();
}

export function setDefaultViewModeAll(mode: StudioViewMode): DefaultViewModeFeedback {
  const clearedOverrides = countStudioViewModeOverrides();
  writeLocalPreference(DEFAULT_VIEW_MODE_KEY, mode);
  for (const studio of Object.keys(LEGACY_KEYS) as StudioPreferenceKey[]) {
    removeStudioViewModeKeys(studio);
  }
  emitChange();
  const modeLabel = mode === "pro" ? "专业研盘" : "简明解读";
  const message =
    clearedOverrides > 0
      ? `已将「${modeLabel}」设为全站默认，并同步 ${clearedOverrides} 项板块偏好`
      : `已将「${modeLabel}」设为全站默认`;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<DefaultViewModeFeedback>("xuanyu:default-view-mode-changed", {
        detail: { mode, clearedOverrides, message },
      }),
    );
  }
  return { mode, clearedOverrides, message };
}

export function resetAllStudioViewModeOverrides(): void {
  for (const studio of Object.keys(LEGACY_KEYS) as StudioPreferenceKey[]) {
    removeStudioViewModeKeys(studio);
  }
  emitChange();
}

export function readProTableDensity(): StudioTableDensity {
  const direct = parseDensityValue(readLocal(PRO_TABLE_DENSITY_KEY));
  if (direct) {
    memoryCache.set(PRO_TABLE_DENSITY_KEY, direct);
    return direct;
  }
  return "compact";
}

export function writeProTableDensity(density: StudioTableDensity): void {
  writeLocalPreference(PRO_TABLE_DENSITY_KEY, density);
}

export function readStudioViewMode(studio: StudioPreferenceKey): StudioViewMode {
  return readLocalWithMigration(
    studioViewModeStorageKey(studio),
    LEGACY_KEYS[studio].modeKeys,
    parseModeValue,
    (v) => v,
  ) ?? readDefaultStudioViewMode();
}

export function writeStudioViewMode(studio: StudioPreferenceKey, mode: StudioViewMode): void {
  const canonicalKey = studioViewModeStorageKey(studio);
  writeLocalPreference(canonicalKey, mode);
  writeLocalPreference(DEFAULT_VIEW_MODE_KEY, mode);
}

export function readStoredStudioPinnedSidebar(studio: StudioPreferenceKey): boolean | null {
  return readLocalWithMigration(
    studioPinnedSidebarStorageKey(studio),
    LEGACY_KEYS[studio].pinKeys,
    parseBoolValue,
    (v) => (v ? "1" : "0"),
  );
}

export function writeStudioPinnedSidebar(studio: StudioPreferenceKey, pinned: boolean): void {
  const canonicalKey = studioPinnedSidebarStorageKey(studio);
  writeLocalPreference(canonicalKey, pinned ? "1" : "0");
}

/** Deterministic test reset helper clearing cached studio preferences and storage keys. */
export function resetStudioPreferencesForTest(
  defaults?: Partial<Record<StudioPreferenceKey, { mode?: StudioViewMode; pinned?: boolean }>>,
  globalDefaultMode?: StudioViewMode,
): void {
  memoryCache.clear();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(DEFAULT_VIEW_MODE_KEY);
      window.localStorage.removeItem(PRO_TABLE_DENSITY_KEY);
      if (globalDefaultMode) {
        window.localStorage.setItem(DEFAULT_VIEW_MODE_KEY, globalDefaultMode);
      }
      for (const studio of Object.keys(LEGACY_KEYS) as StudioPreferenceKey[]) {
        window.localStorage.removeItem(studioViewModeStorageKey(studio));
        window.localStorage.removeItem(studioPinnedSidebarStorageKey(studio));
        for (const k of LEGACY_KEYS[studio].modeKeys) window.localStorage.removeItem(k);
        for (const k of LEGACY_KEYS[studio].pinKeys) window.localStorage.removeItem(k);
        const init = defaults?.[studio];
        if (init?.mode) {
          window.localStorage.setItem(studioViewModeStorageKey(studio), init.mode);
        }
        if (init?.pinned !== undefined) {
          window.localStorage.setItem(studioPinnedSidebarStorageKey(studio), init.pinned ? "1" : "0");
        }
      }
    } catch {
      /* ignore */
    }
  }
  emitChange();
}
