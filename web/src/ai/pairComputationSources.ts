import { publicApi, pcOperation } from "../api";
import { invokeAstroPredictiveNative } from "../direction/astroPredictiveNativeRpc";
import { allowedOptionKeysForKind } from "../platform/calculateContractParams";
import { ZWSchool, ZWSihuaCustom, normalizeSihuaCustomTable } from "../platform/zeri/ZWConst.js";
import type { PairComputedResults } from "./pairContext";
import { canonicalSourceValue, sourceSignature } from "./sourceIdentity";
import pcRegistry from "../../../pc-contract/operations.v1.json";
import { civilYmdExists } from "../platform/calendar/civilCalendar";
import { directedFigureSettingsFingerprint, isDirectedFigureKey } from "../direction/directedFigureSettings";
import { natalTimingSettingsFingerprint } from "./natalTimingSettings";
import { progressionDateFingerprint } from "./progressionSettings";
import { kinastroSettingsFingerprint } from "./kinastroComputation";
import { xianqinNativeParams, xianqinSettingsFingerprint } from "./xianqinMountSnapshot";
import { suzhanMountSettingsFingerprint } from "./suzhanMountSettings";
import { cetianSettingsFingerprint } from "./cetianMountSnapshot";
import { qizhengkinSettingsFingerprint } from "./qizhengkinMountSnapshot";
import { babylonSettingsFingerprint } from "../platform/babylon/mountSnapshot";
import { germanySettingsFingerprint, germanyUsesExternalPartner } from "./germanyMountComputation";
import { baziMountDayBoundaryFingerprint, baziMountParams, natalMountDayBoundaryParams } from "./baziMountSettings";
import { primaryMountSettingsFingerprint } from "./primaryMountComputation";
import { divisionalSettingsFingerprint } from "./divisionalMountComputation";
import { relocationMountSettingsFingerprint } from "./relocationMountComputation";
import { transformedMountSettingsFingerprint } from "./transformedMountComputation";
import { guolaoMountClockFingerprint } from "./guolaoMountClock";
import { astroMountSettingsFingerprint } from "./astroMountSettings";
import { predictiveMountClockFingerprint } from "./predictiveMountClock";
import { indiaMountClockFingerprint } from "./indiaMountSettings";
import { ziweiCustomSettingsFingerprint } from "../platform/zeri/ziweiCustomSettings";
import { huangjiSettingsFingerprint } from "./huangjiMountSnapshot";
import { purePredictiveSettingsFingerprint } from "./purePredictiveMountSettings";
import { auxiliaryLabMountFingerprint } from "./auxiliaryLabMountComputation";
import { artsSettingsFingerprint } from "../renderers/arts/artsFingerprint";
import { indiaTableCalculationFingerprint } from "./indiaTablesMount";
import { calculateSkillChart } from "../techniques/chartAdapter";
import { usesSkill, techniqueProviderFingerprint } from "../techniques/settings";

export type DataRecord = Record<string, unknown>;
export type ChartSourceInput = object;
export type PairCalculator = (kind: string, params: DataRecord, signal?: AbortSignal) => Promise<unknown>;
export type MountBody = Pick<PairComputedResults["self"][string], "content" | "sourceNote">;

export interface SourceParamsResult extends DataRecord {
  date: string;
  time: string;
  zone: string;
  lat: number;
  lon: number;
  latitude: number;
  longitude: number;
  hsys: number;
  zodiacal: number;
  gender: 0 | 1;
}

export class AutomaticTechniqueUnavailable extends Error {}

export interface TechniqueComputationCache {
  get(source: ChartSourceInput, key: string): string | undefined;
  read(source: ChartSourceInput, key: string): MountBody | undefined;
  set(source: ChartSourceInput, key: string, value: string | MountBody): void;
  clear(): void;
}

export type ComputationOptions = {
  calculate?: PairCalculator;
  signal?: AbortSignal;
  cache?: TechniqueComputationCache;
  onProgress?: (result: PairComputedResults) => void;
  archiveOnly?: boolean;
};

export function asRecord(value: unknown): DataRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as DataRecord) : {};
}

export function asChartResultRecord(value: unknown): { result?: unknown; params?: DataRecord } {
  const rec = asRecord(value);
  return {
    result: rec.result,
    params: rec.params && typeof rec.params === "object" ? (rec.params as DataRecord) : undefined,
  };
}

/** In-memory, source-bound successes only; never retain aborted or failed work. */
export function createTechniqueComputationCache(): TechniqueComputationCache {
  const values = new Map<string, MountBody>();
  let size = 0;
  const identity = (source: ChartSourceInput, key: string) => {
    const rec = asRecord(source);
    return canonicalSourceValue([
      techniqueProviderFingerprint(),
      sourceSignature(rec),
      rec.name,
      key,
      isDirectedFigureKey(key) ? directedFigureSettingsFingerprint([key]) : null,
      natalTimingSettingsFingerprint([key]),
      progressionDateFingerprint(rec, [key]),
      baziMountDayBoundaryFingerprint([key]),
      kinastroSettingsFingerprint([key]),
      xianqinSettingsFingerprint([key]),
      suzhanMountSettingsFingerprint(rec, [key]),
      cetianSettingsFingerprint([key]),
      qizhengkinSettingsFingerprint(rec, [key]),
      babylonSettingsFingerprint(rec, [key]),
      germanySettingsFingerprint(rec, [key]),
      primaryMountSettingsFingerprint(rec, [key]),
      divisionalSettingsFingerprint([key]),
      relocationMountSettingsFingerprint(rec, [key]),
      transformedMountSettingsFingerprint([key]),
      auxiliaryLabMountFingerprint([key]),
      artsSettingsFingerprint(rec, [key]),
      indiaTableCalculationFingerprint([key]),
      guolaoMountClockFingerprint([key]),
      astroMountSettingsFingerprint([key]),
      predictiveMountClockFingerprint([key]),
      indiaMountClockFingerprint([key]),
      ziweiCustomSettingsFingerprint([key]),
      huangjiSettingsFingerprint([key], rec),
      purePredictiveSettingsFingerprint([key]),
    ]);
  };
  const read: TechniqueComputationCache["read"] = (source, key) =>
    key === "germany" && germanyUsesExternalPartner(asRecord(source))
      ? undefined
      : values.get(identity(source, key));
  const lengthOf = (entry: MountBody) => entry.content.length + (entry.sourceNote?.length ?? 0);
  return {
    get: (source, key) => read(source, key)?.content,
    read,
    set: (source, key, value) => {
      if (key === "germany" && germanyUsesExternalPartner(asRecord(source))) return;
      const body = typeof value === "string" ? { content: value } : value;
      const length = lengthOf(body);
      const limit = 2_000_000;
      if (length > limit) return;
      const id = identity(source, key);
      const old = values.get(id);
      if (old !== undefined) {
        size -= lengthOf(old);
        values.delete(id);
      }
      while (values.size && (values.size >= 64 || size + length > limit)) {
        const first = values.keys().next().value as string;
        size -= lengthOf(values.get(first)!);
        values.delete(first);
      }
      values.set(id, body);
      size += length;
    },
    clear: () => {
      values.clear();
      size = 0;
    },
  };
}

const coreDate = (date: string) =>
  date.replace(/^(-?\d{4,5})-(\d{2})-(\d{2})$/, (_match, year, month, day) => `${Number(year)}/${month}/${day}`);

function parseGeo(raw: unknown, axis: "lat" | "lon"): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const value = String(raw ?? "").trim();
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return Number(value);
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(value);
  if (
    !match ||
    !(axis === "lat" ? /^[ns]$/i : /^[ew]$/i).test(match[2]!) ||
    Number(match[3]) >= 60 ||
    Number(match[4] || 0) >= 60
  ) {
    return NaN;
  }
  const result = Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600;
  return /[sw]/i.test(match[2]!) ? -result : result;
}

export function sourceParams(chart: ChartSourceInput, kind: string): SourceParamsResult {
  const chartRec = asRecord(chart);
  const base = asRecord(chartRec.params);
  const baseOptions = asRecord(base.options);
  const saved = asRecord(chartRec.settings);
  const scoped = asRecord(saved[kind]);
  const params: DataRecord = { ...baseOptions, ...base, ...saved, ...scoped };
  const birth = String(params.birth || "").split(/[ T]/);
  const sourceDate = String(params.date || birth[0] || "").replace(/\//g, "-");
  // PC records preserve source years without leading zeroes; AI uses display labels.
  const date = sourceDate.replace(
    /^(-?)(\d{1,5})-(\d{2})-(\d{2})$/,
    (_match, sign, year, month, day) => `${sign}${year.padStart(4, "0")}-${month}-${day}`,
  );
  const dateParts = /^(-?\d{4,5})-(\d{2})-(\d{2})$/.exec(date);
  const time = String(params.time || birth[1] || "");
  const zone = String(params.zone || "");
  const lat = parseGeo(params.latitude ?? params.lat, "lat");
  const lon = parseGeo(params.longitude ?? params.lon, "lon");
  if (
    !dateParts ||
    !civilYmdExists(Number(dateParts[1]), Number(dateParts[2]), Number(dateParts[3])) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time) ||
    !/^[+-]\d{2}:\d{2}$/.test(zone) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    throw Error("缺少此盘完整出生日期、时刻、时区或经纬度，不能自动重算");
  }
  const femaleMarkers: readonly unknown[] = ["female", "Female", "女", "坤造", "0", 0, false];
  return {
    ...params,
    ...(kind === "astrology" || kind === "india" ? natalMountDayBoundaryParams(scoped, saved, base, baseOptions) : {}),
    date,
    time: time.length === 5 ? `${time}:00` : time,
    zone,
    lat,
    lon,
    latitude: lat,
    longitude: lon,
    hsys: (params.hsys ?? (kind === "astrology" ? 1 : 0)) as number,
    zodiacal: (params.zodiacal ?? 0) as number,
    gender: femaleMarkers.includes(params.gender) ? 0 : 1,
  };
}

export function ziweiPerson(source: ChartSourceInput) {
  const params = baziMountParams(sourceParams(source, "ziwei"));
  const opts: DataRecord = {
    ...params,
    lateZi: params.lateZi || "global",
    yearBoundary: params.yearBoundary || "lunar_1_1",
  };
  return {
    birth: params,
    opts,
    sanPan: String(params.sanPan || "tian"),
    sihua: {
      school: String(params.sihuaSchool || params.ziweiSihuaSchool || "beipai"),
      customTable: params.sihuaCustomTable || params.sihuaCustom || params.ziweiSihuaCustom,
      source: params.sihuaSchool || params.ziweiSihuaSchool ? "record" : "default",
    },
  };
}

export function baziParamsForTechnique(source: ChartSourceInput, key: string): DataRecord {
  const base = sourceParams(source, "bazi");
  const settings = asRecord(asRecord(source).settings);
  const overrides = asRecord(settings[key]);
  const names = ["timeAlg", "after23NewDay", "lateZiHourUseNextDay", "phaseType"];
  return baziMountParams({
    ...base,
    ...Object.fromEntries(
      names
        .filter((name) => overrides[name] !== undefined && overrides[name] !== null && overrides[name] !== "")
        .map((name) => [name, overrides[name]]),
    ),
  });
}

export function effectiveZiweiPerson(source: ChartSourceInput, birth: DataRecord) {
  const person = ziweiPerson(source);
  return {
    ...person,
    birth,
    opts: { ...person.opts, ...birth },
    sanPan: String(birth.sanPan || person.sanPan),
    sihua: {
      ...person.sihua,
      school: String(birth.sihuaSchool || person.sihua.school),
      customTable: birth.sihuaCustomTable,
      localCustom: birth.sihuaSchool === "custom" && !person.sihua.customTable,
    },
  };
}

export function withZiweiScope<T>(person: ReturnType<typeof ziweiPerson>, fn: () => T): T {
  const school = ZWSchool.school;
  const custom = ZWSihuaCustom.override;
  try {
    ZWSchool.school = person.sihua.school;
    ZWSihuaCustom.override = normalizeSihuaCustomTable(person.sihua.customTable);
    return fn();
  } finally {
    ZWSchool.school = school;
    ZWSihuaCustom.override = custom;
  }
}

export async function defaultCalculate(kind: string, params: DataRecord, signal?: AbortSignal): Promise<unknown> {
  if (signal?.aborted) throw Error("计算已取消");
  if (kind === "heluo-native-birth" || kind === "heluo-native-manual") {
    const { invokeChartRpc } = await import("../platform/tauriBridge");
    const result = await invokeChartRpc(
      kind === "heluo-native-birth" ? "shusuan/heluo-from-birth" : "shusuan/heluo-select-period",
      { params },
    );
    if (signal?.aborted) throw Error("计算已取消");
    return result;
  }
  if (kind === "ziwei-contract") {
    const { calculateChartNative } = await import("../platform/tauriBridge");
    const chart = await calculateChartNative<DataRecord>({
      kind: String(params.kind ?? "ziwei"),
      name: String(params.name ?? "AI 紫微盘"),
      contractZiwei: Boolean(params.contractZiwei),
      params: params.params ?? params,
    });
    if (signal?.aborted) throw Error("计算已取消");
    return chart;
  }
  if (kind === "guolao-full") {
    const { calculateChartNative } = await import("../platform/tauriBridge");
    const chart = await calculateChartNative<DataRecord>({
      kind: "astrology",
      name: "AI 七政盘",
      params,
      fullAstrology: true,
    });
    if (signal?.aborted) throw Error("计算已取消");
    return chart;
  }
  if (kind === "astrology") {
    if (usesSkill("astrochart")) return calculateSkillChart({ kind, name: "AI 本命重算", params }, signal);
    const fields = pcRegistry.operations["astro.chart"].fields;
    const input = Object.fromEntries(
      Object.entries({
        ...params,
        date: coreDate(String(params.date ?? "")),
        lat: String(params.lat),
        lon: String(params.lon),
      }).filter(([key, value]) => Object.hasOwn(fields, key) && value !== undefined),
    );
    const { response, coreVersion, receivedAt } = await pcOperation(
      { version: 1, operation: "astro.chart", params: input },
      signal,
    );
    if (response?.ResultCode != null && Number(response.ResultCode) !== 0) throw Error("本命星盘计算失败");
    return { kind, params, result: response.Result || response, coreVersion, calculatedAt: receivedAt };
  }
  if (kind === "synastry") {
    const second = asRecord(params.options);
    const advanced = {
      hsys: params.hsys ?? 0,
      zodiacal: params.zodiacal ?? 0,
      ...(params.siderealAyanamsa ? { siderealAyanamsa: params.siderealAyanamsa } : {}),
    };
    const response = await invokeAstroPredictiveNative<DataRecord>("astro_predictive_native", {
      method: "relative_score_auto",
      params: {
        ...advanced,
        inner: { ...params, date: coreDate(String(params.date ?? "")), ...advanced },
        outer: {
          date: coreDate(String(second.secondDate ?? "")),
          time: second.secondTime,
          zone: second.secondZone,
          lat: second.secondLatitude,
          lon: second.secondLongitude,
          ...advanced,
        },
      },
    });
    const data = asRecord(response?.result ?? response);
    const raw = asRecord(data.raw ?? data);
    if (!Array.isArray(raw.inToOutAsp) && !Array.isArray(raw.outToInAsp)) {
      throw Error("比较盘核心未返回真实互摄相位");
    }
    return { kind, params, result: raw };
  }
  if (kind === "india") {
    const { invokeUniversalBackendRpc } = await import("../platform/tauriBridge");
    const response = await invokeUniversalBackendRpc<DataRecord>("india/chart", {
      ...params,
      date: coreDate(String(params.date ?? "")),
      gender: params.gender === 1,
      chartnum: params.chartnum ?? params.fractal ?? 1,
    });
    if (response?.ResultCode != null && Number(response.ResultCode) !== 0) {
      throw Error(String(response.ResultMessage || "印度占星计算失败"));
    }
    return { kind, params, result: response?.Result || response?.result || response };
  }
  if (kind === "xianqin") {
    const { invokeUniversalBackendRpc } = await import("../platform/tauriBridge");
    const response = await invokeUniversalBackendRpc<DataRecord>("mingother/xianqin/main", xianqinNativeParams(params));
    if (signal?.aborted) throw Error("计算已取消");
    if (response?.ResultCode !== 0 || !response.Result) {
      throw Error(String(response?.ResultMessage || "演禽计算失败"));
    }
    return { kind, params, result: response.Result };
  }
  if (kind === "cetian") {
    const { invokeUniversalBackendRpc } = await import("../platform/tauriBridge");
    const response = await invokeUniversalBackendRpc<DataRecord>("mingother/cetian/ai-mount", params);
    if (signal?.aborted) throw Error("计算已取消");
    if (response?.ResultCode !== 0 || !response.Result) {
      throw Error(String(response?.ResultMessage || "策天计算失败"));
    }
    return { kind, params, result: response.Result };
  }
  const allowed = allowedOptionKeysForKind(kind);
  const requestOptions: DataRecord = { ...asRecord(params.options) };
  for (const key of allowed) if (params[key] !== undefined) requestOptions[key] = params[key];
  return publicApi(
    "/charts/calculate",
    "POST",
    {
      kind,
      name: "AI 双盘重算",
      params: { ...params, options: requestOptions, gender: params.gender === 0 ? "female" : "male" },
    },
    signal,
  );
}
