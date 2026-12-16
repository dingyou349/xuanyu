/** Single entry for a raw `/charts/calculate` bazi chart: align core ages to
 * the original frontend convention, then fill desktop-only derived sections.
 * Both the form-submit path (App.calculate) and the technique-switch path must
 * use this so the same input always renders the same board.
 */
import { alignJavaBaziAges } from "./baziAgeAlign";
import { mergeBaziLocalDerived } from "./baziLocalDerived";

interface BaziChartLike {
  result?: { local?: boolean; [key: string]: unknown } | unknown;
  techniqueResult?: { technique?: string };
  [key: string]: unknown;
}

export function enrichBaziChart<T>(chart: T, params: unknown): T {
  if (!chart || typeof chart !== "object") return chart;
  const record = chart as unknown as BaziChartLike;
  if (!record.result) return chart;
  const resultObj = typeof record.result === "object" ? (record.result as { local?: boolean }) : null;
  // Skill and the original workbench engine already return complete results,
  // including nominal ages and derived interpretations.
  if (record.techniqueResult?.technique === "bazi" || resultObj?.local === true) return chart;
  const aligned = { ...chart, result: alignJavaBaziAges(record.result) };
  return mergeBaziLocalDerived(aligned, params);
}
