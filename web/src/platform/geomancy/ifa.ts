import reference from "./ifaReference.json";
import { object } from "../../utils/resultValue";

type IfaColumn = { figure_int: number; figure: string; marks: ("I" | "II")[];
  odu_name: string; odu_alt_name: string | null; seniority: number };
type IfaEntry = { seniority: number; name: string; alt_name: string | null; marks: ("I" | "II")[];
  bits: string; figure: string; int: number };
export type IfaResult = { right: IfaColumn; left: IfaColumn; label: string; is_meji: boolean;
  cultural_notice: string; meji_reference: IfaEntry[] };
const sameArray = (a: unknown, b: unknown): boolean => Array.isArray(a) && Array.isArray(b)
  && a.length === b.length && a.every((value, i) => value === b[i]);

/** Validate the complete reference table and both columns before display, history or AI. */
export function readIfa(reading: unknown): IfaResult | null {
  const r = object(reading), value = object(r.ifa), settings = object(r.settings), technique = object(r.technique);
  if (r.profileId !== "ifa" || r.structuralOnly !== true || settings.chart_mode !== "ifa"
      || technique.structural_only !== true || r.culturalNotice !== reference.cultural_notice
      || value.cultural_notice !== reference.cultural_notice || value.cast_method !== "opele"
      || value.cast_method_note !== reference.cast_methods.opele || value.read_direction !== "RTL") return null;
  const structure = object(value.structure);
  if (!Object.entries(reference.structure).every(([key, expected]) => structure[key] === expected)) return null;
  const entries = value.meji_reference;
  if (!Array.isArray(entries) || entries.length !== reference.meji.length) return null;
  for (let i = 0; i < reference.meji.length; i++) {
    const actual = object(entries[i]), expected = object(reference.meji[i]);
    if (actual.seniority !== expected.seniority || actual.name !== expected.name
        || actual.alt_name !== (expected.alt_name ?? null) || actual.bits !== expected.bits
        || actual.figure !== expected.figure || actual.int !== expected.int || !sameArray(actual.marks, expected.marks)) return null;
  }
  const column = (raw: unknown, figureRaw: unknown): IfaColumn | null => {
    const c = object(raw), figure = object(figureRaw);
    const expected = reference.meji.map(object).find((entry) => entry.int === c.figure_int);
    if (!expected || c.figure !== expected.figure || c.odu_name !== expected.name
        || c.odu_alt_name !== (expected.alt_name ?? null) || c.seniority !== expected.seniority
        || !sameArray(c.marks, expected.marks) || figure.int !== expected.int || figure.latin !== expected.figure
        || !sameArray(figure.bits, String(expected.bits).split("").map(Number))) return null;
    return c as IfaColumn;
  };
  const right = column(value.right, value.figure_right), left = column(value.left, value.figure_left);
  if (!right || !left) return null;
  const isMeji = right.figure_int === left.figure_int;
  const label = isMeji ? right.odu_name : `${right.odu_name}-${left.odu_name}`;
  return value.is_meji === isMeji && value.label === label ? value as unknown as IfaResult : null;
}

/** An Ifa marker or requested Ifa profile must have a complete matching response. */
export function ifaResultMatches(reading: unknown, options: unknown): boolean {
  const r = object(reading), request = object(options), settings = object(r.settings);
  const marker = request.tradition === "ifa" || r.profileId === "ifa" || settings.chart_mode === "ifa"
    || r.ifa != null || r.structuralOnly === true;
  if (!marker) return true;
  const requestedSeed = typeof request.seed === "string" && /^\d+$/.test(request.seed) ? Number(request.seed) : request.seed;
  return (request.tradition == null || request.tradition === "ifa")
    && (requestedSeed == null || requestedSeed === r.seed) && readIfa(r) !== null;
}
