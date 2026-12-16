import { artsCalculationParams } from "./artsCalculation";
import { sourceSignature } from "../../ai/sourceIdentity";
import { eastAsiaSettingsStore, zhufangSettingsStore, readArtsFlowYear } from "../../platform/eastasia/settings";
import { eastAsiaClockBucket } from "../../platform/eastasia/artsClock";

export type ArtsModule = "dongya" | "zhufang";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export function artsSourceParams(source: UnknownRecord): UnknownRecord {
  const resultRec = asRecord(source.result);
  const p = asRecord(source.params ?? resultRec.params);
  const options = asRecord(p.options);
  const birth = String(p.birth ?? "").split(/[ T]/);
  return { ...options, ...p, date: p.date ?? birth[0], time: p.time ?? birth[1] };
}

export function artsFingerprintForParams(params: UnknownRecord, sourceKey: string, module: ArtsModule, now = Date.now()) {
  let calculation: UnknownRecord | null = null;
  try {
    calculation = artsCalculationParams(params);
  } catch {
    /* Local date calendars can remain available. */
  }
  if (module === "zhufang") {
    const { mayanCorrelation, hdTrueNode, spiritQuadrant } = zhufangSettingsStore.read();
    return { module, calculation, mayanCorrelation, hdTrueNode, spiritQuadrant };
  }
  const { fenyeVersion, ichingMerge } = eastAsiaSettingsStore.read();
  return { module, calculation, fenyeVersion, ichingMerge, flowYear: readArtsFlowYear(sourceKey), clock: eastAsiaClockBucket(params, now) };
}

export function artsSettingsFingerprint(source: UnknownRecord | null | undefined, keys: readonly string[], now = Date.now()) {
  if (!source) return null;
  const modules = keys.filter((key): key is ArtsModule => key === "dongya" || key === "zhufang");
  if (!modules.length) return null;
  const key = sourceSignature(source);
  const params = artsSourceParams(source);
  return modules.map((module) => artsFingerprintForParams(params, key, module, now));
}
