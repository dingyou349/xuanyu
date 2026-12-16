import type { TechniqueUiCapabilities } from "../../design/techniqueCapabilities";

const TEMP_BIRTH_DRAFT_KEY = "xuanyu.workbench.temp-birth-draft.v1";
const TEMP_BIRTH_FIELDS = [
  "name",
  "date",
  "time",
  "cityName",
  "place",
  "latitude",
  "longitude",
  "zone",
  "gender",
  "hsys",
  "zodiacal",
] as const;

let memoryTemporaryBirthDraft: Record<string, string> = {};

export function pickTemporaryBirthFields(
  values?: Record<string, string>,
  caps?: Pick<TechniqueUiCapabilities, "defaultTimeSource" | "requiresGender" | "usesAstroHouseZodiac">,
): Record<string, string> {
  if (!values) return {};
  const picked: Record<string, string> = {};
  for (const field of TEMP_BIRTH_FIELDS) {
    if (caps) {
      if (caps.defaultTimeSource === "now" && (field === "name" || field === "date" || field === "time")) continue;
      if (!caps.requiresGender && field === "gender") continue;
      if (!caps.usesAstroHouseZodiac && (field === "hsys" || field === "zodiacal")) continue;
    }
    const val = values[field];
    if (typeof val === "string" && val !== "") {
      picked[field] = val;
    }
  }
  return picked;
}

export function readSharedTemporaryBirthDraft(): Record<string, string> {
  if (typeof window !== "undefined") {
    try {
      const parsed = JSON.parse(window.sessionStorage.getItem(TEMP_BIRTH_DRAFT_KEY) || "null") as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return (memoryTemporaryBirthDraft = pickTemporaryBirthFields(parsed as Record<string, string>));
      }
    } catch { /* ignore unavailable sessionStorage */ }
  }
  return { ...memoryTemporaryBirthDraft };
}

export function writeSharedTemporaryBirthDraft(values: Record<string, string>): void {
  const next = { ...readSharedTemporaryBirthDraft(), ...pickTemporaryBirthFields(values) };
  if (Object.keys(next).length === 0) return;
  memoryTemporaryBirthDraft = next;
  try { window.sessionStorage.setItem(TEMP_BIRTH_DRAFT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

export function clearSharedTemporaryBirthDraft(): void {
  memoryTemporaryBirthDraft = {};
  try { window.sessionStorage.removeItem(TEMP_BIRTH_DRAFT_KEY); } catch { /* ignore */ }
}
