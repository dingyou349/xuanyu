/** Exact Windows BaZi.js alignJavaBaziAges: the Java core reports 0-based
 * direction/smallDirection ages, while the board displays nominal ages
 * (birth = 1). Align at the fetch boundary so every downstream consumer
 * (flow panel, fine board, right deck, AI snapshot) shares one age source.
 */
import { displayYearDiff, parseYearFromDateStr } from "../../ai/original/eastern/dateStrSafe";

interface BaziDirectionLike {
  startYear?: unknown;
  age?: unknown;
}

interface BaziPayloadLike {
  nongli?: { clockTime?: unknown; birth?: unknown };
  direction?: unknown;
  smallDirection?: unknown;
}

function extractBazi(result: unknown): BaziPayloadLike | null {
  if (!result || typeof result !== "object") return null;
  const bazi = (result as { bazi?: unknown }).bazi;
  return bazi && typeof bazi === "object" ? (bazi as BaziPayloadLike) : null;
}

export function alignJavaBaziAges<T>(result: T): T {
  const bazi = extractBazi(result);
  if (!bazi) return result;
  const nongli = bazi.nongli || {};
  const birthYear = parseYearFromDateStr(String(nongli.clockTime || nongli.birth || ""));
  const dirs = Array.isArray(bazi.direction) ? bazi.direction : [];
  dirs.forEach((raw) => {
    const d = raw && typeof raw === "object" ? (raw as BaziDirectionLike) : null;
    if (!d) return;
    const startYear = Number(d.startYear);
    if (
      Number.isFinite(startYear)
      && Number.isFinite(birthYear)
      && d.startYear !== null
      && d.startYear !== ""
    ) {
      d.age = displayYearDiff(birthYear, startYear) + 1;
    } else if (d.age !== undefined && d.age !== null && Number.isFinite(Number(d.age))) {
      d.age = Number(d.age) + 1;
    }
  });
  const small = Array.isArray(bazi.smallDirection) ? bazi.smallDirection : [];
  small.forEach((raw) => {
    const d = raw && typeof raw === "object" ? (raw as BaziDirectionLike) : null;
    if (d && d.age !== undefined && d.age !== null && Number.isFinite(Number(d.age))) {
      d.age = Number(d.age) + 1;
    }
  });
  return result;
}

/** Saved charts written before the alignment fix still carry Java 0-based
 * ages. Detect that shape (age === startYear - birthYear) so restored
 * archives can be aligned once without double-aligning nominal charts.
 */
export function isJavaRawBaziAges(result: unknown): boolean {
  const bazi = extractBazi(result);
  if (!bazi) return false;
  const nongli = bazi.nongli || {};
  const birthYear = parseYearFromDateStr(String(nongli.clockTime || nongli.birth || ""));
  if (!Number.isFinite(birthYear)) return false;
  const dirs = Array.isArray(bazi.direction) ? bazi.direction : [];
  return dirs.some((raw) => {
    const d = raw && typeof raw === "object" ? (raw as BaziDirectionLike) : null;
    if (!d || d.startYear === null || d.startYear === "" || d.age === undefined) return false;
    const startYear = Number(d.startYear);
    return Number.isInteger(startYear) && Number(d.age) === displayYearDiff(birthYear, startYear);
  });
}

export function alignBaziChartIfRaw<T extends { result?: unknown }>(chart: T): T {
  if (!chart?.result || !isJavaRawBaziAges(chart.result)) return chart;
  return { ...chart, result: alignJavaBaziAges(chart.result) };
}
