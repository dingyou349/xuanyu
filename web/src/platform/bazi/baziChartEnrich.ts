/** Single entry for a raw `/charts/calculate` bazi chart: align core ages to
 * the original frontend convention, then fill desktop-only derived sections.
 * Both the form-submit path (App.calculate) and the technique-switch path must
 * use this so the same input always renders the same board.
 */
import { alignJavaBaziAges } from "./baziAgeAlign";
import { mergeBaziLocalDerived } from "./baziLocalDerived";

export function enrichBaziChart(chart: any, params: any): any {
  if (!chart || typeof chart !== "object") return chart;
  if (!chart.result) return chart;
  // Skill and the original workbench engine already return complete results,
  // including nominal ages and derived interpretations.
  if (chart.techniqueResult?.technique === "bazi" || chart.result.local === true) return chart;
  const aligned = { ...chart, result: alignJavaBaziAges(chart.result) };
  return mergeBaziLocalDerived(aligned, params);
}
