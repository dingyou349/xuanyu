import { archiveRepository } from "../../archive/repository";
import { buildMundaneCaseBody } from "../../ai/mundaneMountComputation";
import { normalizeDateText, normalizeTimeText } from "../../platform/election";
import { buildMundaneCycleRequest, mundaneCycleRequestKey } from "../../platform/mundane/mundaneCycleData";
import type { MundaneCyclePreferences, MundaneCycleYears } from "../../platform/mundane/mundaneCycleSettings";
import { loadMundaneCycle } from "../../platform/mundane/mundaneCycleStore";
import { buildMundaneCycleText } from "../../platform/mundane/mundaneCycleText";
import { currentYear } from "../../platform/mundane/index";
import type { CustomAyanamsa } from "../astroSettings/astroCustomAyanamsa";
import { stripDivinationClassical } from "../horary/useDivinationClassical";
import { coordinateValue, type MundaneChartResult, type MundaneRegionRecord } from "./mundaneTypes";

export interface SaveMundaneCaseInput {
  value: MundaneChartResult;
  caseName: string;
  caseNotes: string;
  eventDate: string;
  eventTime: string;
  eventZone: string;
  eventLat: string;
  eventLon: string;
  eventGpsLat: number | null;
  eventGpsLon: number | null;
  cityName: string;
  houseSystem: number;
  zodiacal: number;
  ayanamsa: string;
  tradition: number;
  customAyanamsa: CustomAyanamsa | null;
  classicalCaseValues: Record<string, unknown>;
  type: string;
  activeTab: string;
  rulesetKey: string;
  orbScheme: string;
  ingressRule: string;
  eventYear: number;
  solunarYear: number;
  vedicYear: number;
  ingressTerm: string;
  ingressMoment: string;
  solunarTypeKey: string;
  solunarWeights: string;
  solunarOrb: number;
  vedicYearLen: number;
  mhKind: string;
  regionKey: string;
  regionCandidate: string;
  regionRecord: MundaneRegionRecord | null;
  foundingYear: number | null;
  regionTargetYear: number;
  garbhaDate: string;
  selectedMoment: string;
  sarosFirstDate: string;
  cycleSettings: MundaneCyclePreferences;
  cycleYears: MundaneCycleYears;
  cycleKey: string;
  getCurrentCycleKey: () => string;
  currentEventMatchesInput: () => boolean;
}

export async function saveMundaneEventCase(input: SaveMundaneCaseInput): Promise<void> {
  const name = input.caseName.trim();
  const latitude = coordinateValue(input.eventLat, "lat");
  const longitude = coordinateValue(input.eventLon, "lon");
  if (!name || [...name].length > 80) throw new Error("事件名称须为 1 至 80 个字符。");
  if (latitude === null || longitude === null) throw new Error("地点经纬度无效。");

  const normDate = normalizeDateText(input.eventDate);
  const normTime = normalizeTimeText(input.eventTime);
  const baseParams = stripDivinationClassical(input.value.params);
  const siderealAyanamsa = input.zodiacal ? input.ayanamsa : "";

  const eventChart = {
    kind: "germany" as const,
    name,
    coreVersion: "mundane-v1",
    calculatedAt: new Date().toISOString(),
    params: {
      ...baseParams,
      ...input.classicalCaseValues,
      date: normDate,
      time: normTime,
      zone: input.eventZone,
      lat: latitude,
      lon: longitude,
      latitude,
      longitude,
      gpsLat: input.eventGpsLat ?? latitude,
      gpsLon: input.eventGpsLon ?? longitude,
      hsys: input.houseSystem,
      zodiacal: input.zodiacal,
      siderealAyanamsa,
      tradition: input.tradition,
      ...(input.zodiacal === 1 && input.ayanamsa === "user" && input.customAyanamsa ? input.customAyanamsa : {}),
      gender: "unknown",
      ...(input.cityName ? { cityName: input.cityName } : {}),
    },
    result: {
      ...input.value,
      params: {
        ...baseParams,
        ...input.classicalCaseValues,
        date: normDate,
        time: normTime,
        zone: input.eventZone,
        lat: input.eventLat,
        lon: input.eventLon,
        latitude,
        longitude,
        gpsLat: input.eventGpsLat ?? latitude,
        gpsLon: input.eventGpsLon ?? longitude,
        hsys: input.houseSystem,
        zodiacal: input.zodiacal,
        siderealAyanamsa,
        tradition: input.tradition,
      },
    },
  };

  let savedCycle = "";
  if (input.type === "cycles") {
    const request = buildMundaneCycleRequest(eventChart.params, input.cycleSettings, input.cycleYears);
    const entry = await loadMundaneCycle(request);
    if (!input.currentEventMatchesInput() || input.getCurrentCycleKey() !== input.cycleKey || mundaneCycleRequestKey(request) !== input.cycleKey) {
      throw new Error("事件盘或周期表选项已改变，请重新保存。");
    }
    savedCycle = buildMundaneCycleText(entry.result, entry.request);
  }

  const snapshotYear = currentYear();
  await archiveRepository.saveLocal(eventChart, {
    recordType: "case",
    name,
    notes: input.caseNotes,
    settings: {
      schema: "divination-mundane-v1",
      module: "mundane",
      aiSnapshot: buildMundaneCaseBody(
        { ...input.value, params: { ...eventChart.params, ...input.value.params } },
        { type: input.type, rulesetKey: input.rulesetKey, eventYear: input.eventYear, snapshotYear },
        savedCycle,
      ),
      extra: {
        type: input.type,
        tab: input.activeTab,
        rulesetKey: input.rulesetKey,
        orbScheme: input.orbScheme,
        ingressRule: input.ingressRule,
        snapshotYear,
        ...(input.type === "cycles" ? { cycleSettings: input.cycleSettings, cycleYears: input.cycleYears } : {}),
        eventYear: input.eventYear,
        solunarYear: input.solunarYear,
        vedicYear: input.vedicYear,
        ingressTerm: input.ingressTerm,
        ingressMoment: input.ingressMoment,
        solunarTypeKey: input.solunarTypeKey,
        solunarWeights: input.solunarWeights,
        solunarOrb: input.solunarOrb,
        vedicYearLen: input.vedicYearLen,
        mhKind: input.mhKind,
        regionKey: input.regionKey,
        regionCandidate: input.regionCandidate,
        regionRecord: input.regionRecord,
        foundingYear: input.foundingYear,
        regionTargetYear: input.regionTargetYear,
        garbhaDate: input.garbhaDate,
        selectedMoment: input.selectedMoment,
        sarosFirstDate: input.sarosFirstDate,
      },
    },
  });
}
