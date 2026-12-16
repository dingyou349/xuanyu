import { HORARY_PARAM_SPEC, HORARY_SCHOOLS, horaryBackendFields } from "./horarySchools.js";

const KEY = "horosa.horary.settings.v1";
const questionKeys = new Set(["personScope", "querentGender"]);

type UnknownRecord = Record<string, unknown>;

interface HoraryParamSpecItem {
  key: string;
  scope?: string;
  type?: string;
  default?: unknown;
  options?: Array<{ value: unknown }>;
}

const paramSpecs = HORARY_PARAM_SPEC as HoraryParamSpecItem[];
const schools = HORARY_SCHOOLS as Record<string, { backend?: UnknownRecord; judge?: UnknownRecord }>;

function rawValues(): UnknownRecord {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "{}") as { values?: unknown };
    return value?.values && typeof value.values === "object" && !Array.isArray(value.values)
      ? (value.values as UnknownRecord)
      : {};
  } catch {
    return {};
  }
}

function validOverride(spec: HoraryParamSpecItem | undefined, value: unknown): boolean {
  return Boolean(
    spec
    && spec.scope === "horary"
    && !questionKeys.has(spec.key)
    && (spec.type === "switch" ? typeof value === "boolean" : spec.options?.some((item) => item.value === value)),
  );
}

/** Per-page preferences only; question-specific inputs belong to an event case. */
export function readHoraryPageSettings() {
  const raw = rawValues();
  const school = typeof raw.horarySchool === "string" && schools[raw.horarySchool] ? raw.horarySchool : "classical";
  const overrides: UnknownRecord = {};
  if (raw.horaryOverrides && typeof raw.horaryOverrides === "object" && !Array.isArray(raw.horaryOverrides)) {
    const rawOverrides = raw.horaryOverrides as UnknownRecord;
    for (const spec of paramSpecs) {
      const value = rawOverrides[spec.key];
      if (validOverride(spec, value)) overrides[spec.key] = value;
    }
  }
  const hsysRaw = raw.hsys;
  const hsys = typeof hsysRaw === "number" && Number.isInteger(hsysRaw) && hsysRaw >= 0 && hsysRaw <= 24
    ? hsysRaw
    : (horaryBackendFields(school).hsys as number | undefined) ?? 2;
  return {
    horarySchool: school,
    horaryOverrides: overrides,
    hsys,
    zodiacal: raw.zodiacal === 1 ? 1 : 0,
    siderealAyanamsa: typeof raw.siderealAyanamsa === "string" ? raw.siderealAyanamsa : "lahiri",
    chartFocus: raw.chartFocus !== false,
    overlayPerfection: raw.overlayPerfection !== false,
    overlayAntiscia: raw.overlayAntiscia !== false,
    overlayTerms: raw.overlayTerms !== false,
    overlayStars: raw.overlayStars !== false,
  };
}

/** Called only for a deliberate control change, never when opening an archive. */
export function writeHoraryPageSettings(patch: UnknownRecord) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, values: { ...rawValues(), ...patch } }));
  } catch {
    /* keep in-memory settings */
  }
}

export function writeHoraryOverride(key: string, value: unknown) {
  const spec = paramSpecs.find((item) => item.key === key);
  if (!spec || !validOverride(spec, value)) return;
  const saved = readHoraryPageSettings();
  const school = schools[saved.horarySchool];
  const preset = school?.backend?.[key] ?? school?.judge?.[key] ?? spec.default;
  const overrides = { ...saved.horaryOverrides };
  if (value === preset) delete overrides[key];
  else overrides[key] = value;
  writeHoraryPageSettings({ horaryOverrides: overrides });
}
