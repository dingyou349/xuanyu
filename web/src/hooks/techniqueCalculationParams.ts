import type { Chart, ModuleDefinition, OptionValue, Params } from "../types";
import type { UserProfile } from "../profile/profileManager";
import type { TechniqueUiCapabilities } from "../design/techniqueCapabilities";
import { safeZoneCurrentCivil, sanitizePriorAndOptions } from "../design/techniqueCapabilityParams";
import { SHUSUAN_KINDS, shusuanOptionDefaults } from "../platform/shusuan/shusuanPageSettings";
import { hasManticCastOptions, manticCastOptions } from "../platform/manticCastOptions";
import { indiaWorkspaceDefaults } from "../platform/india/indiaChartRequests";
import { isQizhengUnknownGender, qizhengKinDayBoundaryOptions } from "../platform/qizheng/qizhengDayBoundary";
import type { ComputeQimenParams } from "../platform/qimen/qimenFormat";
import {
  computeTechniqueCacheKey,
  isRecord,
  pickDefinedKeys,
  type TechniqueTriggerOptions,
} from "./techniqueCalculationCache";

export type MergedTechniqueParams = Params & Record<string, unknown>;

export interface ResolvedTechniqueCalculationPlan {
  effDate: string;
  effTime: string;
  effLat: number;
  effLon: number;
  effGender: "male" | "female";
  effName: string;
  effCityName: string | undefined;
  manticCast: boolean;
  mergedParams: MergedTechniqueParams;
  qimenParams: ComputeQimenParams;
  kinArchiveOptions: Record<string, OptionValue> | null;
  kinOptions: Record<string, unknown> | null;
  fullAstrology: boolean;
  cacheKey: string;
}

function readStringProp(record: Record<string, unknown> | null, key: string): string | undefined {
  const value = record?.[key];
  return typeof value === "string" && value ? value : undefined;
}

function readFormField<T extends HTMLInputElement | HTMLSelectElement>(
  form: HTMLFormElement | null,
  name: string,
): T | null {
  return (form?.elements.namedItem(name) as T | null) ?? null;
}

function canonicalShusuanKind(kind: string | undefined): string | undefined {
  return kind === "shusuan" ? "shaozi" : kind;
}

export function resolveTechniqueCalculationPlan(args: {
  targetKind: string;
  targetModule: ModuleDefinition;
  targetCaps: TechniqueUiCapabilities;
  chart: Chart | null;
  activeProfile: UserProfile;
  overrideParams?: Partial<Chart["params"]> | Record<string, unknown>;
  overrideName?: string;
  triggerOptions?: TechniqueTriggerOptions;
}): ResolvedTechniqueCalculationPlan {
  const { targetKind, targetModule, targetCaps, chart, activeProfile, overrideParams, overrideName, triggerOptions } = args;
  const rawForm = triggerOptions?.freshProfile
    ? null
    : document.querySelector<HTMLFormElement>(".input-card form, form");
  const formTechniqueKind = rawForm?.dataset.techniqueKind;
  const form = rawForm && (!formTechniqueKind || formTechniqueKind === targetKind) ? rawForm : null;
  const formDate = readFormField<HTMLInputElement>(form, "date");
  const formTime = readFormField<HTMLInputElement>(form, "time");
  const formZone = readFormField<HTMLSelectElement>(form, "zone");
  const formLat = readFormField<HTMLInputElement>(form, "latitude");
  const formLon = readFormField<HTMLInputElement>(form, "longitude");
  const formGender = readFormField<HTMLSelectElement>(form, "gender");
  const formName = readFormField<HTMLInputElement>(form, "name");
  const formCityName = readFormField<HTMLInputElement>(form, "cityName");
  const formPlace = readFormField<HTMLInputElement>(form, "place");

  const asRecord = (value: unknown): Record<string, unknown> | null => (isRecord(value) ? value : null);
  const overrideRecord = asRecord(overrideParams);
  const overrideOptionsRecord = asRecord(overrideRecord?.options);

  const sameTechnique =
    chart?.kind === targetKind ||
    (SHUSUAN_KINDS.has(targetKind) && canonicalShusuanKind(chart?.kind) === canonicalShusuanKind(targetKind));
  const priorParams = triggerOptions?.freshProfile || !sameTechnique ? undefined : chart?.params;
  const priorRecord = asRecord(priorParams);

  const effZone = readStringProp(overrideRecord, "zone") || formZone?.value || priorParams?.zone || activeProfile.zone || "+08:00";
  const defaultNowMoment =
    targetCaps.defaultTimeSource === "now" && typeof overrideRecord?.date !== "string" && !formDate?.value && !priorParams?.date
      ? safeZoneCurrentCivil(effZone)
      : null;
  const effDate = typeof overrideRecord?.date === "string"
    ? overrideRecord.date
    : (formDate?.value || priorParams?.date || defaultNowMoment?.date || activeProfile.date);
  let effTime = typeof overrideRecord?.time === "string"
    ? overrideRecord.time
    : (formTime?.value || priorParams?.time || defaultNowMoment?.time || activeProfile.time);
  if (effTime && effTime.length === 5) effTime = `${effTime}:00`;
  const effLat = typeof overrideRecord?.latitude === "number"
    ? overrideRecord.latitude
    : formLat?.value
      ? Number(formLat.value)
      : typeof priorParams?.latitude === "number"
        ? priorParams.latitude
        : activeProfile.latitude;
  const effLon = typeof overrideRecord?.longitude === "number"
    ? overrideRecord.longitude
    : formLon?.value
      ? Number(formLon.value)
      : typeof priorParams?.longitude === "number"
        ? priorParams.longitude
        : activeProfile.longitude;

  const overrideGender: unknown = overrideRecord?.gender;
  const rawGender: unknown =
    overrideGender !== undefined && overrideGender !== null && overrideGender !== ""
      ? overrideGender
      : formGender?.value || priorParams?.gender || activeProfile.gender || "male";
  const effGender: "male" | "female" =
    rawGender === 0 || rawGender === "0" || rawGender === "female" || rawGender === "Female" || rawGender === "女" || rawGender === "坤造"
      ? "female"
      : "male";
  const numGender = effGender === "female" ? 0 : 1;
  const storedGender = targetKind === "qizhengkin" && isQizhengUnknownGender(rawGender) ? "unknown" : effGender;
  const formNameValue = form && !form.closest("[hidden]") ? formName?.value?.trim() : "";
  const effName =
    overrideName ||
    readStringProp(overrideRecord, "name") ||
    formNameValue ||
    (sameTechnique ? chart?.name : undefined) ||
    (targetCaps.defaultTimeSource === "now" ? targetModule.label : activeProfile.name || targetModule.label);
  const effHsys = typeof overrideRecord?.hsys === "number"
    ? overrideRecord.hsys
    : typeof priorParams?.hsys === "number"
      ? priorParams.hsys
      : 1;
  const effZodiacal = typeof overrideRecord?.zodiacal === "number"
    ? overrideRecord.zodiacal
    : (priorParams?.zodiacal ?? 0);
  const effCityName =
    readStringProp(overrideRecord, "cityName") ||
    readStringProp(overrideRecord, "place") ||
    formCityName?.value ||
    formPlace?.value ||
    priorParams?.cityName ||
    priorParams?.place ||
    activeProfile.cityName;

  // The workbench starts with automatic 地分. The protocol still defaults
  // to 子 for older or third-party clients that omit the option.
  const optionDefaults = targetKind === "jinkou" ? { difen: "auto" } : shusuanOptionDefaults(targetKind);
  // The workbench sends a complete set, with cleared queries and overrides omitted.
  const inheritOptions = sameTechnique && (!SHUSUAN_KINDS.has(targetKind) || !triggerOptions?.updateShuSuan);
  const manticCast = hasManticCastOptions(targetKind);
  const inheritedOptions: Record<string, unknown> = inheritOptions ? (priorParams?.options || {}) : {};
  // 切换档案或改变起课核心时空参数时，严禁把旧档案的逐案冻结课盘（liurengFrozenCourse /
  // liuyaoFrozenCast）和旧卜卦人出生时间（liurengBirth）继承到新档案，否则会触发冻结签名冲突。
  const coreInputChanged = Boolean(
    priorParams && (
      effDate !== priorParams.date ||
      effTime !== priorParams.time ||
      effZone !== priorParams.zone ||
      effLat !== priorParams.latitude ||
      effLon !== priorParams.longitude ||
      (targetCaps.requiresGender && storedGender !== priorParams.gender) ||
      effCityName !== (priorParams.cityName || priorParams.place)
    ),
  );
  const allowAstroCalib = targetCaps.usesAstroHouseZodiac;
  const { sanitizedPrior, sanitizedInheritedOptions } = sanitizePriorAndOptions(
    priorRecord ?? undefined,
    sameTechnique,
    allowAstroCalib,
    inheritedOptions,
    coreInputChanged || Boolean(triggerOptions?.profileKey),
  );
  const priorHsys: unknown = priorRecord?.hsys;
  const overrideHsys: unknown = overrideRecord?.hsys;
  const astroCalibFields: Record<string, unknown> = allowAstroCalib
    ? {
        hsys: chart?.kind === "qizhengkin" && overrideHsys == null && typeof priorHsys === "string"
          ? effHsys
          : (overrideHsys ?? priorHsys ?? effHsys),
        zodiacal: effZodiacal,
      }
    : {
        ...(overrideHsys !== undefined ? { hsys: overrideHsys } : {}),
        ...(overrideRecord?.zodiacal !== undefined ? { zodiacal: overrideRecord.zodiacal } : {}),
      };

  const baziGenderOption =
    typeof overrideGender === "number"
      ? overrideGender
      : typeof overrideOptionsRecord?.gender === "number"
        ? overrideOptionsRecord.gender
        : numGender;

  const needsOptions = Boolean(
    manticCast ||
    targetModule.optionFields?.length ||
    targetKind === "bazi" ||
    targetKind === "qizhengkin" ||
    SHUSUAN_KINDS.has(targetKind),
  );
  const mergedOptions = needsOptions
    ? manticCastOptions(targetKind, {
        ...optionDefaults,
        ...sanitizedInheritedOptions,
        ...(overrideOptionsRecord || {}),
        ...(targetKind === "bazi" ? { gender: baziGenderOption } : {}),
      } as Record<string, OptionValue>)
    : undefined;

  const mergedParams: MergedTechniqueParams = {
    ...sanitizedPrior,
    ...(overrideRecord || {}),
    date: effDate,
    time: effTime,
    zone: effZone,
    latitude: effLat,
    longitude: effLon,
    lat: effLat,
    lon: effLon,
    // OpenAPI / 后端排盘与云存档协议要求 params.gender 为非空枚举；无需性别的技法统一传中性协议默认值，UI/导出/分享层按 requiresGender 隔离。
    gender: targetCaps.requiresGender ? storedGender : "male",
    ...astroCalibFields,
    cityName: effCityName,
    place: effCityName,
    ...(mergedOptions ? { options: mergedOptions } : {}),
  } as MergedTechniqueParams;
  if (targetKind === "india") Object.assign(mergedParams, indiaWorkspaceDefaults(mergedParams));

  const chartQimenRecord = chart?.kind === "qimen" ? asRecord(chart.params) : null;
  const chartQimenOptions = chart?.kind === "qimen" ? asRecord(chart.params?.options) : null;
  // 奇门专用参数重建
  const qimenParams: ComputeQimenParams = targetKind === "qimen"
    ? (JSON.parse(JSON.stringify({
        ...mergedParams,
        ...(overrideRecord || {}),
        paiPanType: overrideRecord?.paiPanType ?? overrideOptionsRecord?.paiPanType
          ?? chartQimenRecord?.paiPanType ?? chartQimenOptions?.paiPanType ?? 3,
        qijuMethod: overrideRecord?.qijuMethod ?? overrideOptionsRecord?.qijuMethod
          ?? chartQimenRecord?.qijuMethod ?? chartQimenOptions?.qijuMethod ?? "zhirun",
        options: {
          ...(chartQimenOptions || {}),
          ...(overrideOptionsRecord || {}),
        },
      })) as ComputeQimenParams)
    : (mergedParams as ComputeQimenParams);

  const kinArchiveOptions = targetKind === "qizhengkin"
    ? (Object.fromEntries(
        Object.entries(mergedParams.options || {}).filter(([, value]) => value !== undefined),
      ) as Record<string, OptionValue>)
    : null;
  const kinOptions = kinArchiveOptions ? { ...kinArchiveOptions, ...qizhengKinDayBoundaryOptions(mergedParams) } : null;
  const effectiveParamsForCache: Record<string, unknown> = targetKind === "qimen"
    ? (qimenParams as Record<string, unknown>)
    : kinOptions
      ? { ...mergedParams, options: kinOptions }
      : mergedParams;
  // Editing an existing natal chart must use the full endpoint: the narrow
  // calculate contract discards classical and sidereal settings.
  const fullAstrology = targetKind === "astrology" && Boolean(
    triggerOptions?.fullAstrology ||
      ((triggerOptions?.force || triggerOptions?.inPlace) && chart?.kind === "astrology"),
  );
  const cacheKey = computeTechniqueCacheKey(targetKind, effectiveParamsForCache, { fullAstrology });

  return {
    effDate, effTime, effLat, effLon, effGender, effName, effCityName, manticCast,
    mergedParams, qimenParams, kinArchiveOptions, kinOptions, fullAstrology, cacheKey,
  };
}

export function stripSecondPersonParams(mergedParams: MergedTechniqueParams): Record<string, unknown> {
  const singleParams = Object.fromEntries(
    Object.entries(mergedParams).filter(([key]) => !key.startsWith("second")),
  );
  if (isRecord(singleParams.options)) {
    singleParams.options = Object.fromEntries(
      Object.entries(singleParams.options).filter(([key]) => !key.startsWith("second")),
    );
  }
  return singleParams;
}

export function buildClientComputedChart(
  targetKind: string,
  effName: string,
  mergedParams: MergedTechniqueParams,
): Chart {
  // A calendar can open without a city. Omit absent optional JSON fields.
  const { cityName, place, ...clientParams } = mergedParams;
  return {
    kind: targetKind,
    name: effName,
    coreVersion: "client-interactive-1.0",
    calculatedAt: new Date().toISOString(),
    params: { ...clientParams, ...(cityName ? { cityName } : {}), ...(place ? { place } : {}) } as Chart["params"],
    result: {},
  };
}

export function buildEnrichedChart(
  mergedData: Chart,
  plan: Pick<ResolvedTechniqueCalculationPlan, "effName" | "effGender" | "effCityName" | "manticCast" | "mergedParams">,
  targetKind: string,
): Chart {
  const { effName, effGender, effCityName, manticCast, mergedParams } = plan;
  const mergedOptions = manticCast || ["chart3d", "shaozi", "shusuan", "tieban"].includes(targetKind)
    ? {
        options: Object.fromEntries(
          Object.entries({ ...mergedParams.options, ...mergedData.params?.options }).filter(
            ([, value]) => value !== undefined,
          ),
        ) as Record<string, OptionValue>,
      }
    : {};
  const gender =
    typeof mergedData.params?.gender === "string" &&
    (mergedData.params.gender === "male" || mergedData.params.gender === "female")
      ? mergedData.params.gender
      : effGender;
  const indiaExtras = targetKind === "india"
    ? pickDefinedKeys(mergedParams, [
        "indiaSchool", "indiaAspectParadigm", "indiaDirection", "indiaLagnaRef",
        "indiaLangLabel", "indiaNakScheme", "indiaNaisargikaMethod",
      ])
    : {};
  const synastryExtras = targetKind === "synastry"
    ? {
        name: effName,
        ...(mergedParams.secondName ? { secondName: mergedParams.secondName } : {}),
        ...(mergedParams.secondCityName ? { secondCityName: mergedParams.secondCityName } : {}),
        // These settings are used by the full relationship panels, but
        // the strict initial calculation response does not echo them.
        ...pickDefinedKeys(mergedParams, [
          "siderealAyanamsa", "userAyanT0", "userAyanDeg", "termsVariant", "triplicity",
          "lotReversal", "sectBuffer", "aspectModel", "lotsDocReverse",
        ]),
      }
    : {};

  return {
    ...mergedData,
    params: {
      // The narrow 3D endpoint consumes only its own options, while
      // its geocentric details also need the selected natal settings.
      ...(targetKind === "chart3d" ? mergedParams : {}),
      ...mergedData.params,
      ...mergedOptions,
      gender,
      ...(effCityName ? { cityName: effCityName, place: effCityName } : {}),
      // India display choices are not accepted by the calculation
      // contract, but belong to the workspace and its saved chart.
      ...indiaExtras,
      ...synastryExtras,
    } as Chart["params"],
  };
}
