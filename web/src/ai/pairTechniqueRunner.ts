import type { PairComputedResults } from "./pairContext";
import { isDirectedFigureKey } from "../direction/directedFigureSettings";
import { buildKinastroMountSnapshot, isKinastroMountKey, kinastroParams } from "./kinastroComputation";
import { buildXianqinMountSnapshot, xianqinNativeParams } from "./xianqinMountSnapshot";
import { buildCetianMountSnapshot, cetianNativeParams } from "./cetianMountSnapshot";
import { buildQizhengkinMountSnapshot, qizhengkinParams } from "./qizhengkinMountSnapshot";
import { babylonMountParams, buildBabylonMountSnapshot } from "../platform/babylon/mountSnapshot";
import { computeGermanyMount } from "./germanyMountComputation";
import { baziMountParams } from "./baziMountSettings";
import { computeDivisionalMount } from "./divisionalMountComputation";
import { computeRelocationMountResult } from "./relocationMountComputation";
import { computeTransformedMount } from "./transformedMountComputation";
import { relocationSessionOverride } from "./relocationSessionTarget";
import { validateNatalMount } from "./natalMountValidation";
import { purePredictiveMountOptions } from "./purePredictiveMountSettings";
import { computeAuxiliaryLabMount } from "./auxiliaryLabMountComputation";
import { computeArtsMount } from "./artsMountComputation";
import { calculateSkillChart, skillTextFromChart } from "../techniques/chartAdapter";
import { usesSkill } from "../techniques/settings";
import {
  asChartResultRecord,
  asRecord,
  sourceParams,
  type ComputationOptions,
  type DataRecord,
  type MountBody,
  type PairCalculator,
} from "./pairComputationSources";
import {
  computeCanpingSnapshot,
  computeHeluoSnapshot,
  computeNatalSnapshotBuilder,
  computeSuzhanSnapshot,
  computeYizhangjingSnapshot,
} from "./pairEasternComputation";
import { computeCoreChartTechniqueLayer } from "./pairCoreTechniqueLayers";
import { computePairRelationships, RELATIVE_KEYS } from "./pairRelationships";

export { computePairRelationships, RELATIVE_KEYS };

export const KIND_BY_KEY: Record<string, string> = {
  natal: "astrology",
  astrochart: "astrology",
  aspects: "astrology",
  dignities: "astrology",
  firdaria: "astrology",
  bazi: "bazi",
  dayun: "bazi",
  ziwei: "ziwei",
  sihua: "ziwei",
  vedic: "india",
  indiachart: "india",
  nakshatra: "india",
  dasha: "india",
  qizheng: "qizhengkin",
  guolao: "qizhengkin",
  huangji: "wangji",
  prog: "secondary",
  zodialrelease: "zodiacalrelease",
  zodiacalrelease: "zodiacalrelease",
};

const PURE_NATAL_PREDICTIVE_OPTIONS: Record<string, readonly string[]> = {
  balbillus: ["startPlanet", "yearType", "mode", "subRule"],
  triplicityrulers: ["system", "division", "lifespan"],
  keypoints: ["mode"],
  lunationphase: [],
  persiandirected: ["rateKey", "direction", "maxYears", "persianYear"],
};

const NATAL_SNAPSHOT_BUILDERS = new Set([
  "planetaryages",
  "yearsystem129",
  "decennials",
  "zodialrelease",
  "zodiacalrelease",
  "agepoint",
  "distributions",
  "prog",
  "vedicprog",
  "jaynesprog",
  "planetaryarc",
  "extrareturns",
  "returntimeline",
  "prenatalsyzygy",
  "ephemeris",
  "profection",
  "solararc",
  "solarreturn",
  "lunarreturn",
  "givenyear",
]);

export interface PairRunContext {
  selected: string[];
  options: ComputationOptions;
  calculate: PairCalculator;
  cache: Map<string, Promise<unknown>>[];
  localSnapshots: Map<string, Promise<string>>[];
  astroSnapshots: Array<Promise<{ content: string; complete: boolean }> | undefined>;
  incomplete: Set<string>[];
  cachedAstrology: (index: number, natalParams: DataRecord) => Promise<unknown>;
  ziweiChart: (source: DataRecord, index: number) => Promise<{ params: DataRecord; result: unknown }>;
}

function displayCoords(source: DataRecord) {
  const params = asRecord(source.params);
  const settings = asRecord(source.settings);
  const raw = { ...asRecord(params.options), ...params, ...settings, ...asRecord(settings.astrology) };
  return { lat: raw.latitude ?? raw.lat, lon: raw.longitude ?? raw.lon };
}

function scopedAstroSource(source: DataRecord, key: string, extra: DataRecord = {}): DataRecord {
  const natal = sourceParams(source, "astrology");
  const settings = asRecord(source.settings);
  const scoped = asRecord(settings[key]);
  return {
    ...source,
    settings: {
      ...settings,
      [key]: {
        ...asRecord(settings.astrology),
        ...scoped,
        ...extra,
        hsys: scoped.hsys ?? natal.hsys,
        zodiacal: scoped.zodiacal ?? natal.zodiacal,
      },
    },
  };
}

export async function computeSingleTechniqueLayer(
  ctx: PairRunContext,
  source: DataRecord,
  index: number,
  key: string,
): Promise<string | MountBody> {
  const { options, calculate, incomplete, cachedAstrology } = ctx;
  if (options.signal?.aborted) throw Error("计算已取消");
  if (["astrochart", "natal", "bazi"].includes(key) && usesSkill(key === "bazi" ? "bazi" : "astrochart")) {
    const params = key === "bazi" ? baziMountParams(sourceParams(source, "bazi")) : sourceParams(source, "astrology");
    const chart = await calculateSkillChart(
      { kind: key === "bazi" ? "bazi" : "astrology", name: String(source.name || "AI 重算"), params },
      options.signal,
    );
    if (!chart.techniqueResult?.complete) incomplete[index]!.add(key);
    return skillTextFromChart(chart)!;
  }
  if (key === "dongya" || key === "zhufang") return computeArtsMount(source, key, { signal: options.signal });
  const kind = KIND_BY_KEY[key] || key;
  if (key === "transformchart" || key === "zodiacsystems") {
    return computeAuxiliaryLabMount(source, sourceParams(source, "astrology"), key, { signal: options.signal });
  }
  if (key === "germany") {
    return computeGermanyMount(source, sourceParams(source, key), {
      signal: options.signal,
      archiveOnly: options.archiveOnly,
    });
  }
  if (key === "harmonic" || key === "draconic") {
    const settings = asRecord(source.settings);
    const scoped = asRecord(settings[key]);
    const srcParams = asRecord(source.params);
    const originalHarmonic = srcParams.harmonic ?? asRecord(srcParams.options).harmonic;
    const withHarmonic = scopedAstroSource(
      source,
      key,
      key === "harmonic" && !Object.hasOwn(scoped, "harmonic") && originalHarmonic !== undefined
        ? { harmonic: originalHarmonic }
        : {},
    );
    return computeTransformedMount(source, sourceParams(withHarmonic, key), key, { signal: options.signal });
  }
  if (key === "relocation") {
    const natalParams = sourceParams(source, "astrology");
    const scoped = asRecord(asRecord(source.settings).relocation);
    const resParams = asRecord(asRecord(source.result).params);
    const saved = { ...asRecord(resParams.options), ...resParams };
    const raw: DataRecord = { ...natalParams };
    for (const name of ["relocLat", "relocLon", "relocZone"]) {
      if (Object.hasOwn(scoped, name)) raw[name] = scoped[name];
      else if (!Object.hasOwn(raw, name) && Object.hasOwn(saved, name)) raw[name] = saved[name];
    }
    const override = relocationSessionOverride(source);
    if (override.active) {
      raw.relocLat = override.target?.relocLat;
      raw.relocLon = override.target?.relocLon;
      delete raw.relocZone;
    }
    const result = await computeRelocationMountResult(asRecord(await cachedAstrology(index, natalParams)), raw, {
      signal: options.signal,
      displayCoordinates: displayCoords(source),
    });
    if (!result.complete) incomplete[index]!.add(key);
    return result.content;
  }
  if (key === "hellenastro" || key === "dwadasamsa") {
    return computeDivisionalMount(source, sourceParams(scopedAstroSource(source, key), key), key, {
      signal: options.signal,
    });
  }
  if (key === "babylon") {
    const saved = asRecord(source.settings);
    const srcParams = asRecord(source.params);
    const explicit = { ...asRecord(srcParams.options), ...srcParams, ...saved, ...asRecord(saved.babylon) };
    const params = { ...sourceParams(source, key), hsys: (explicit.hsys ?? sourceParams(source, "astrology").hsys) as number };
    const chart = await calculate("astrology", babylonMountParams(params), options.signal);
    return buildBabylonMountSnapshot(asRecord(asChartResultRecord(chart).result), params, options.signal);
  }
  if (isKinastroMountKey(key)) {
    const params = kinastroParams(key, sourceParams(source, key));
    const chart = await calculate(key, params, options.signal);
    return buildKinastroMountSnapshot(key, asRecord(asChartResultRecord(chart).result), params);
  }
  if (key === "qizhengkin") {
    const params = qizhengkinParams(sourceParams(source, key));
    const chart = await calculate(key, params, options.signal);
    return buildQizhengkinMountSnapshot(asRecord(asChartResultRecord(chart).result), params);
  }
  if (key === "xianqin") {
    const params = sourceParams(source, key);
    const native = xianqinNativeParams(params);
    const { calendarMode, lunarYear: _ly, lunarMonth: _lm, lunarDay: _ld, ...autoParams } = native;
    const mainTask = calculate(key, native, options.signal);
    const autoTask = calendarMode && calendarMode !== "autoLunar" ? calculate(key, autoParams, options.signal) : mainTask;
    const [main, auto] = await Promise.all([mainTask, autoTask]);
    if (options.signal?.aborted) throw Error("计算已取消");
    return buildXianqinMountSnapshot(
      asRecord(asChartResultRecord(main).result),
      params,
      asRecord(asChartResultRecord(auto).result),
    );
  }
  if (key === "cetian") {
    const params = cetianNativeParams(sourceParams(source, key));
    const chart = await calculate(key, params, options.signal);
    if (options.signal?.aborted) throw Error("计算已取消");
    return buildCetianMountSnapshot(asRecord(asChartResultRecord(chart).result), params);
  }
  if (isDirectedFigureKey(key)) {
    const { computeDirectedFigureSnapshot } = await import("./directedFigureComputation");
    return computeDirectedFigureSnapshot(source, sourceParams(source, key), key, options.signal);
  }
  if (key === "primarydirect" || key === "primarydirchart") {
    const natalParams = sourceParams(source, "astrology");
    const settings = { ...natalParams, ...asRecord(asRecord(source.settings)[key]) };
    const natal = asRecord(await cachedAstrology(index, natalParams));
    const { computePrimaryDirectMount, computePrimaryDirChartMount } = await import("./primaryMountComputation");
    const opts = { signal: options.signal, displayCoordinates: displayCoords(source) };
    return key === "primarydirect"
      ? computePrimaryDirectMount(natal, settings, opts)
      : computePrimaryDirChartMount(natal, settings, opts);
  }
  if (Object.hasOwn(PURE_NATAL_PREDICTIVE_OPTIONS, key)) {
    const natalParams = sourceParams(source, "astrology");
    const settings = sourceParams(source, key);
    const natal = await cachedAstrology(index, natalParams);
    validateNatalMount(asRecord(asChartResultRecord(natal).result), natalParams, "astrology");
    const { buildMinorSnapshotText } = await import("./original/astro/minorSnapshotPersist");
    return buildMinorSnapshotText(
      key as "balbillus" | "triplicityrulers" | "keypoints" | "lunationphase" | "persiandirected",
      natal,
      purePredictiveMountOptions(key, settings),
    );
  }
  if (NATAL_SNAPSHOT_BUILDERS.has(key)) {
    const natalParams = sourceParams(source, "astrology");
    return computeNatalSnapshotBuilder(key, source, await cachedAstrology(index, natalParams), natalParams, options.signal);
  }
  if (key === "zhengchuan") {
    const { computeZhengchuanReferenceMount, zhengchuanSettingsForSource } = await import("./zhengchuanComputation");
    return computeZhengchuanReferenceMount(
      sourceParams(source, "bazi"),
      zhengchuanSettingsForSource(source, sourceParams(source, key)),
      options.signal,
    );
  }
  if (key === "yizhangjing") return computeYizhangjingSnapshot(source, key);
  if (key === "canping") return computeCanpingSnapshot(source, key);
  if (key === "heluo") return computeHeluoSnapshot(source, key, calculate, options.signal);
  if (key === "suzhan") return computeSuzhanSnapshot(source, key, options.signal);
  return computeCoreChartTechniqueLayer(ctx, source, index, key, kind);
}
