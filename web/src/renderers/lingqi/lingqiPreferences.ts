import { definePageSettings, validateSettingValue } from "../../platform/acg/pageSettingsStore.js";
import { safeLocalStorageGet } from "../../platform/acg/safeStorage.js";
import { LINGQI_CATEGORY_OPTIONS } from "../../ai/original/mantic/lingqiSnapshot";
import type { LingQiSeedMode, LingQiVisibility } from "./LingQiSettingsPanel";

const key = "horosa.lingqi.settings.v1";
export const LINGQI_VISIBILITY_DEFAULTS: LingQiVisibility = { yan: true, he: true, chen: true, liu: true, ke: true, shi: true };
const schema = {
  seedMode: { def: "random", oneOf: ["random", "time_seed"] },
  display: { def: "simp", oneOf: ["simp", "orig"] },
  category: { def: "general", oneOf: LINGQI_CATEGORY_OPTIONS.map(option => option.value) },
  zhuVisible: { type: "map", keys: Object.fromEntries(Object.keys(LINGQI_VISIBILITY_DEFAULTS).map(name => [name, { def: true }])) },
};
const settings = definePageSettings(key, schema);
type Stored = { seedMode: "random" | "time_seed"; display: "simp" | "orig"; category: string; zhuVisible: LingQiVisibility };

// The reference stores a plain object at this registered key. Read older
// backups as well as the shared store's envelope, and migrate on user edits.
function legacyPreferences(): Partial<Stored> | null {
  try {
    const raw = JSON.parse(safeLocalStorageGet(key) || "null");
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.values) return null;
    const result: Record<string, unknown> = {};
    for (const [name, spec] of Object.entries(schema)) {
      const checked = validateSettingValue(spec, raw[name]);
      if (checked.ok) result[name] = checked.value;
    }
    return result as Partial<Stored>;
  } catch { return null; }
}

function migrateLegacy() {
  const old = legacyPreferences();
  if (old) settings.save(old);
}

export function readLingQiPreferences(): { seedMode: LingQiSeedMode; textMode: "simplified" | "original"; category: string; visible: LingQiVisibility } {
  const stored = { ...settings.load(), ...legacyPreferences() } as Stored;
  return { seedMode: stored.seedMode === "time_seed" ? "time" : "random", textMode: stored.display === "orig" ? "original" : "simplified",
    category: stored.category, visible: { ...stored.zhuVisible } };
}

export function saveLingQiPreference(patch: Partial<Pick<Stored, "seedMode" | "display" | "category">>) {
  migrateLegacy();
  settings.save(patch);
}

export function saveLingQiVisibility(key: keyof LingQiVisibility, value: boolean) {
  migrateLegacy();
  settings.saveMapEntry("zhuVisible", key, value);
}
