import { Solar } from "lunar-javascript";
import { isLunarJsYearReliable } from "./zeri/lunarDomainGuard.js";

type SolarInstance = ReturnType<typeof Solar.fromYmd>;
type LunarInstance = ReturnType<SolarInstance["getLunar"]>;
type JieQiInstance = ReturnType<LunarInstance["getNextJie"]>;

/** Exact Windows baziLunarLocal.js flow/year constructions:
 * safeSolarAtYearMD (526), buildFlowMonthsByYear (929),
 * buildDirection (971), buildMainDirection (997), buildSmallDirection (1012).
 * Source oracle fixes 2026 as current calendar year in its saved snapshots.
 */
type PillarBuilder<TPillar extends Record<string, unknown>> = (ganzi: string, zhu: string) => TPillar;

export type BaziOriginalFlowMonthRow<TPillar extends Record<string, unknown> = Record<string, unknown>> = TPillar & {
  year: number;
  month: number;
  day: number;
  term: string;
  date: string;
  ganzi: string;
  ganzhi: string;
};

/** Original returns null on non-current decades to keep flow computations lazy. */
export function baziOriginalFlowMonths<TPillar extends Record<string, unknown>>(
  year: number,
  birthSolar: SolarInstance | null | undefined,
  pillar: PillarBuilder<TPillar>,
): Array<BaziOriginalFlowMonthRow<TPillar>> {
  if (!Number.isFinite(year) || !isLunarJsYearReliable(year) || !isLunarJsYearReliable(year + 1)) return [];
  let indexes = Array.from({ length: 12 }, (_, i) => i);
  if (birthSolar && year === birthSolar.getYear()) {
    indexes = indexes.filter((i) => i + 1 >= birthSolar.getMonth());
  }
  const seen = new Set<string>();
  const result: Array<BaziOriginalFlowMonthRow<TPillar>> = [];
  const pushTerm = (termYear: number, jie: JieQiInstance) => {
    const term = jie.getName();
    const solar = jie.getSolar();
    const gz = solar.getLunar().getMonthInGanZhi();
    result.push({
      ...pillar(gz, "月"),
      year: termYear,
      month: solar.getMonth(),
      day: solar.getDay(),
      term,
      date: solar.toYmd(),
      ganzi: gz,
      ganzhi: gz,
    });
  };
  indexes.forEach((idx, i) => {
    const jie = Solar.fromYmd(year, idx + 1, 1).getLunar().getNextJie(true);
    const term = jie.getName();
    if (idx === 0 && term === "小寒") return;
    if (!seen.has(term)) {
      seen.add(term);
      pushTerm(year, jie);
    }
    if (i === indexes.length - 1 && term === "大雪") {
      const next = Solar.fromYmd(year + 1, 1, 1).getLunar().getNextJie(true);
      pushTerm(year + 1, next);
    }
  });
  return result;
}
