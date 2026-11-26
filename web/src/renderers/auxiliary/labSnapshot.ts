import { buildAstroSnapshotContent } from "../../ai/original/astro/astroAiSnapshot";
import { astroChartObjectOf } from "../../ai/original/astro/astroSnapshotPersist";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import type { TransformResult, ZodiacResult } from "./labResults";
import { transformSnapshotChart, transformSnapshotLines } from "./transform/transformText";
import type { TransformSettings } from "./transform/transformSettings";
import { zodiacSnapshotLines } from "./zodiac/zodiacText";
import { auxiliaryLabSettingsFingerprint } from "./labCalculationSettings";

export function buildTransformSnapshotContent(result:TransformResult,settings:TransformSettings,request:Record<string,unknown>):string {
  if (!result.chart || result.momentFailed) return "";
  const fields=Object.fromEntries(Object.entries(request).map(([key,value])=>[key,{value}]));
  const chart = astroChartObjectOf({ result: transformSnapshotChart(result) });
  const base=String(buildAstroSnapshotContent(chart,fields)||"").trim();
  return [base,transformSnapshotLines(result,settings).join("\n")].filter(Boolean).join("\n\n");
}
export const buildZodiacSnapshotContent = (result:ZodiacResult) => zodiacSnapshotLines(result).join("\n");

export function saveLabSnapshot(module:"transformchart"|"zodiacsystems",content:string,request:Record<string,unknown>,sourceKey:string) {
  if (!content.trim()) {invalidateTechniqueSnapshot(module);return;}
  saveTechniqueSnapshot(module,content,{tab:module,sourceSignature:sourceKey,settingsSignature:JSON.stringify(request),
    labSettingsFingerprint:JSON.stringify(auxiliaryLabSettingsFingerprint([module])),
    date:request.date,time:request.time,zone:request.zone,lat:request.lat,lon:request.lon});
}
