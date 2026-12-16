import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { buildMundaneCaseBody, mundaneCycleSourceKey } from "../../ai/mundaneMountComputation";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { normalizeDateText, normalizeTimeText } from "../../platform/election";
import { buildMundaneCycleRequest, mundaneCycleRequestKey, type MundaneCycleRequest } from "../../platform/mundane/mundaneCycleData";
import {
  readMundaneCycleYears,
  subscribeMundaneCycleYears,
  type MundaneCyclePreferences,
  type MundaneCycleYears,
} from "../../platform/mundane/mundaneCycleSettings";
import { loadMundaneCycle } from "../../platform/mundane/mundaneCycleStore";
import { buildMundaneCycleText } from "../../platform/mundane/mundaneCycleText";
import { MUNDANE_TYPES, mundanePatternMeaning } from "../../platform/mundane/index";
import { useNativeTable } from "../shared/useNativeTable";
import type {
  MundaneChartResult,
  MundaneFacts,
  MundanePatternsResult,
  MundaneRecord,
  MundaneRulesetConfig,
  MundaneTypeItem,
} from "./mundaneTypes";

export interface UseMundaneCycleAndSnapshotArgs {
  referenceLayout: boolean;
  calculationVisible: boolean;
  currentEventMatches: boolean;
  value: MundaneChartResult | null;
  facts: MundaneFacts | null;
  chartRec: MundaneRecord | null;
  type: string;
  cfg: MundaneRulesetConfig;
  yearNow: number;
  rulesetKey: string;
  eventDate: string;
  eventTime: string;
  eventZone: string;
  eventLat: string;
  eventLon: string;
  eventGpsLat: number | null;
  eventGpsLon: number | null;
  houseSystem: number;
  tradition: number;
  backendOverrides: Record<string, unknown>;
  caseCycleSettings: MundaneCyclePreferences | null;
  cycleSettings: MundaneCyclePreferences;
  caseCycleYears: Record<string, MundaneCycleYears> | null;
  visiblePatterns: MundanePatternsResult | null;
}

export function useMundaneCycleAndSnapshot(args: UseMundaneCycleAndSnapshotArgs) {
  const {
    referenceLayout, calculationVisible, currentEventMatches, value, facts, chartRec,
    type, cfg, yearNow, rulesetKey, eventDate, eventTime, eventZone, eventLat, eventLon,
    eventGpsLat, eventGpsLon, houseSystem, tradition, backendOverrides, caseCycleSettings,
    cycleSettings, caseCycleYears, visiblePatterns,
  } = args;

  const cycleParams = currentEventMatches && value ? {
    ...value.params,
    ...backendOverrides,
    ...(referenceLayout ? {
      date: normalizeDateText(eventDate), time: normalizeTimeText(eventTime), zone: eventZone,
      lat: eventLat, lon: eventLon, hsys: houseSystem,
      gpsLat: eventGpsLat ?? undefined, gpsLon: eventGpsLon ?? undefined, tradition,
    } : {}),
  } : null;

  let cycleSource = "";
  try { if (cycleParams) cycleSource = mundaneCycleSourceKey(cycleParams); } catch { /* Invalid inputs remain unavailable. */ }
  const cycleYearsKey = useSyncExternalStore(subscribeMundaneCycleYears, () => JSON.stringify(readMundaneCycleYears(cycleSource)), () => "{}");
  const cycleYears = useMemo<MundaneCycleYears>(
    () => caseCycleYears ? (caseCycleYears[cycleSource] ?? {}) : (JSON.parse(cycleYearsKey) as MundaneCycleYears),
    [caseCycleYears, cycleSource, cycleYearsKey],
  );
  let cycleRequest: MundaneCycleRequest | null = null;
  try { if (cycleParams) cycleRequest = buildMundaneCycleRequest(cycleParams, cycleSettings, cycleYears); } catch { /* UI explains missing source. */ }
  const cycleKey = cycleRequest ? mundaneCycleRequestKey(cycleRequest) : "";
  const currentCycleKey = useRef(cycleKey);
  useEffect(() => { currentCycleKey.current = cycleKey; }, [cycleKey]);
  const cycleRemote = useNativeTable(cycleKey, calculationVisible && type === "cycles", force => loadMundaneCycle(cycleRequest!, force));
  const cycleText = cycleRemote.result ? buildMundaneCycleText(cycleRemote.result.result, cycleRemote.result.request) : "";

  useEffect(() => {
    if (!calculationVisible || !cycleParams || !value || !facts || (type === "cycles" && !cycleRemote.result)) {
      invalidateTechniqueSnapshot("mundane");
      return;
    }
    const label = (MUNDANE_TYPES as MundaneTypeItem[]).find(t => t.key === type)?.label || type;
    const snapshotSource = referenceLayout
      ? { kind: "germany", params: cycleParams, ...(caseCycleSettings ? { settings: { module: "mundane", extra: { cycleSettings, cycleYears } } } : {}) }
      : { kind: chartRec?.kind, params: chartRec?.params, settings: chartRec?.settings, coreVersion: chartRec?.coreVersion, ...(chartRec?.calculationId ? { calculationId: chartRec.calculationId } : {}) };
    const signature = sourceSignature(snapshotSource);
    const patternRows = Array.isArray(visiblePatterns?.patterns)
      ? { patterns: visiblePatterns.patterns.map(p => ({ ...p, cn: mundanePatternMeaning(p.type)?.cn })) }
      : null;
    const text = buildMundaneCaseBody(
      { ...value, params: { ...cycleParams, ...value.params } },
      { type, rulesetKey, eventYear: yearNow },
      type === "cycles" ? cycleText : "",
      patternRows,
    );
    const meta = {
      sourceSignature: signature, mundaneSource: snapshotSource, mundaneParams: cycleParams,
      ...(cycleKey ? { mundaneCycleFingerprint: cycleKey } : {}),
      ...(caseCycleSettings ? { mundaneCycleSettings: cycleSettings, mundaneCycleYears: cycleYears } : {}),
      tab: type, ruleset: rulesetKey, year: yearNow, producer: "MundanePanel.mundane.pan",
    };
    saveMiscSnapshot("mundane", text, meta);
    return registerAiSnapshot("mundane.pan", () => ({ id: "mundane.pan", title: `世俗占星 · ${label}`, text, sourceSignature: signature }));
  }, [value, facts, type, cfg, yearNow, rulesetKey, visiblePatterns, calculationVisible, cycleKey, cycleText, cycleRemote.result, referenceLayout, chartRec, cycleParams, caseCycleSettings, cycleSettings, cycleYears]);

  return {
    cycleParams,
    cycleSource,
    cycleYears,
    cycleKey,
    getCurrentCycleKey: () => currentCycleKey.current,
  };
}
