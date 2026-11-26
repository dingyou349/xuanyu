import { HORARY_PARAM_SPEC, HORARY_SCHOOLS, horaryBackendFields } from "./horarySchools.js";

const KEY = "horosa.horary.settings.v1";
const questionKeys = new Set(["personScope", "querentGender"]);

function rawValues(): Record<string, any> {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "{}");
    return value?.values && typeof value.values === "object" && !Array.isArray(value.values) ? value.values : {};
  } catch { return {}; }
}

function validOverride(spec: any, value: unknown) {
  return spec?.scope === "horary" && !questionKeys.has(spec.key)
    && (spec.type === "switch" ? typeof value === "boolean" : spec.options?.some((item: any) => item.value === value));
}

/** Per-page preferences only; question-specific inputs belong to an event case. */
export function readHoraryPageSettings() {
  const raw = rawValues();
  const school = typeof raw.horarySchool === "string" && HORARY_SCHOOLS[raw.horarySchool] ? raw.horarySchool : "classical";
  const overrides: Record<string, unknown> = {};
  if (raw.horaryOverrides && typeof raw.horaryOverrides === "object" && !Array.isArray(raw.horaryOverrides)) {
    for (const spec of HORARY_PARAM_SPEC) {
      const value = raw.horaryOverrides[spec.key];
      if (validOverride(spec, value)) overrides[spec.key] = value;
    }
  }
  return { horarySchool: school, horaryOverrides: overrides,
    hsys: Number.isInteger(raw.hsys) && raw.hsys >= 0 && raw.hsys <= 24 ? raw.hsys : horaryBackendFields(school).hsys ?? 2,
    zodiacal: raw.zodiacal === 1 ? 1 : 0,
    siderealAyanamsa: typeof raw.siderealAyanamsa === "string" ? raw.siderealAyanamsa : "lahiri",
    chartFocus: raw.chartFocus !== false, overlayPerfection: raw.overlayPerfection !== false,
    overlayAntiscia: raw.overlayAntiscia !== false, overlayTerms: raw.overlayTerms !== false, overlayStars: raw.overlayStars !== false };
}

/** Called only for a deliberate control change, never when opening an archive. */
export function writeHoraryPageSettings(patch: Record<string, unknown>) {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, values: { ...rawValues(), ...patch } })); } catch { /* keep in-memory settings */ }
}

export function writeHoraryOverride(key: string, value: unknown) {
  const spec = HORARY_PARAM_SPEC.find((item: any) => item.key === key);
  if (!validOverride(spec, value)) return;
  const saved = readHoraryPageSettings(), school = HORARY_SCHOOLS[saved.horarySchool];
  const preset = school.backend?.[key] ?? school.judge?.[key] ?? spec.default;
  const overrides = { ...saved.horaryOverrides };
  if (value === preset) delete overrides[key]; else overrides[key] = value;
  writeHoraryPageSettings({ horaryOverrides: overrides });
}
