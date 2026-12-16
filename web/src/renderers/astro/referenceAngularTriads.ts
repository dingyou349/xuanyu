import { resolveTripletForSign } from "../../ai/original/astro/triplicityRulers";
import { AstroMsg } from "./astroClassicalBridge";
import { asRecord, asString } from "./astroTypes";

export type AngularTriad = { house: string; lon: number; rulers: string[]; glyphs: string[] };

/** Use the real angular cusps and the same triplicity resolver as the reference. */
export function referenceAngularTriads(
  houses: readonly unknown[],
  params: unknown,
  isDiurnal: boolean,
): AngularTriad[] {
  if (!Array.isArray(houses) || houses.length < 12) return [];
  const triplicity = asString(asRecord(params).triplicity) || "Dorothean";
  return ["House1", "House10", "House7", "House4"].flatMap((house) => {
    const cuspEntry = houses.find((h) => asRecord(h).id === house);
    const cusp = asRecord(cuspEntry);
    if (cusp.lon == null || !Number.isFinite(Number(cusp.lon))) return [];
    const rulers = (resolveTripletForSign(asString(cusp.sign), triplicity, isDiurnal) as string[])
      .filter((id) => Boolean(AstroMsg[id]));
    if (!rulers.length) return [];
    return [{ house, lon: Number(cusp.lon), rulers, glyphs: rulers.map((id) => AstroMsg[id]) }];
  });
}
