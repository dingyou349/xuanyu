export const GEOMANCY_SETTINGS_KEY = "horosa.geomancy.settings.v1";
export type TriangleSchool = "recent" | "renaissance";
export type GeomancyDisplayPreferences = { showUnicodeGlyph: boolean; triangleSchool: TriangleSchool };

const defaults: GeomancyDisplayPreferences = { showUnicodeGlyph: false, triangleSchool: "recent" };

function storedEnvelope(): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(GEOMANCY_SETTINGS_KEY);
    if (raw === null) return { v: 1, values: {} };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const envelope = parsed as Record<string, unknown>;
    if (envelope.v !== 1 || !envelope.values || typeof envelope.values !== "object" || Array.isArray(envelope.values)) return null;
    return envelope;
  } catch { return null; }
}

export function readGeomancyDisplayPreferences(): GeomancyDisplayPreferences {
  const values = storedEnvelope()?.values as Record<string, unknown> | undefined;
  return {
    showUnicodeGlyph: typeof values?.showUnicodeGlyph === "boolean" ? values.showUnicodeGlyph : defaults.showUnicodeGlyph,
    triangleSchool: values?.triangleSchool === "renaissance" ? "renaissance" : defaults.triangleSchool,
  };
}

/** Preserve unrelated settings and never overwrite a corrupt or unknown envelope. */
export function writeGeomancyDisplayPreferences(patch: Partial<GeomancyDisplayPreferences>): boolean {
  const envelope = storedEnvelope();
  if (!envelope) return false;
  try {
    localStorage.setItem(GEOMANCY_SETTINGS_KEY, JSON.stringify({ ...envelope, values: { ...envelope.values as object, ...patch } }));
    return true;
  } catch { return false; }
}
