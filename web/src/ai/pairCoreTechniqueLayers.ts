import { computeBazi } from "../platform/offline/offlineBazi";
import { COMPLETE_MODULE_DIRECTORY } from "../components/module-form/completeModuleDirectory";
import { baziMountParams } from "./baziMountSettings";
import { guolaoMountTransitCivil, type GuolaoMountCivil } from "./guolaoMountClock";
import { readGuolaoGlobals } from "../renderers/qizheng/qizhengGlobalSettings";
import { indiaMountParams, validateNatalMount } from "./natalMountValidation";
import { validateFirdariaMount } from "./firdariaMountValidation";
import { indiaMountOptions } from "./indiaMountSettings";
import { buildHuangjiMountBody, huangjiMountParams } from "./huangjiMountSnapshot";
import { appendAstroChartDetails } from "./astroChartDetailsMount";
import type { AstroSnapshotChartLike } from "./original/astro/astroSnapshotPersist";
import {
  asChartResultRecord,
  asRecord,
  AutomaticTechniqueUnavailable,
  effectiveZiweiPerson,
  sourceParams,
  withZiweiScope,
  type ComputationOptions,
  type DataRecord,
  type MountBody,
  type PairCalculator,
} from "./pairComputationSources";

export interface CoreLayerContext {
  selected: string[];
  options: ComputationOptions;
  calculate: PairCalculator;
  cache: Map<string, Promise<unknown>>[];
  localSnapshots: Map<string, Promise<string>>[];
  astroSnapshots: Array<Promise<{ content: string; complete: boolean }> | undefined>;
  incomplete: Set<string>[];
  ziweiChart: (source: DataRecord, index: number) => Promise<{ params: DataRecord; result: unknown }>;
}

export async function computeCoreChartTechniqueLayer(
  ctx: CoreLayerContext,
  source: DataRecord,
  index: number,
  key: string,
  kind: string,
): Promise<string | MountBody> {
  const { selected, options, calculate, cache, localSnapshots, astroSnapshots, incomplete, ziweiChart } = ctx;
  if (!COMPLETE_MODULE_DIRECTORY.some((item) => item.kind === kind)) {
    throw new AutomaticTechniqueUnavailable("此技法尚未接入按命盘自动重算，请先在对应技法页取得本盘结果");
  }
  const sourceSettings = sourceParams(source, kind);
  const params = kind === "india" ? indiaMountOptions(indiaMountParams(sourceSettings)) : sourceSettings;
  if (key === "qizheng" || key === "guolao") {
    const { buildGuolaoChartParams } = await import("../renderers/qizheng/qizhengFullChart");
    const { readQizhengDisplay } = await import("../renderers/qizheng/qizhengDisplayStore");
    const globals = readGuolaoGlobals();
    const requestParams = buildGuolaoChartParams(params, {}, globals.sunrise, globals);
    const chart = await calculate("guolao-full", requestParams, options.signal);
    if (options.signal?.aborted) throw Error("计算已取消");
    const { buildGuolaoReferenceMount } = await import("./guolaoMountSnapshot");
    let transit: { result?: DataRecord; civil: GuolaoMountCivil } | undefined;
    try {
      const civil = guolaoMountTransitCivil({ ...params, zone: String(requestParams.zone) });
      transit = { civil };
      const currentChart = await calculate(
        "guolao-full",
        { ...requestParams, date: civil.date, time: civil.time, ad: 1 },
        options.signal,
      );
      const currentRes = asChartResultRecord(currentChart).result;
      transit.result = currentRes && typeof currentRes === "object" ? (currentRes as DataRecord) : undefined;
    } catch {
      if (options.signal?.aborted) throw Error("计算已取消");
    }
    const srcParams = asRecord(source.params);
    return buildGuolaoReferenceMount(
      asRecord(asChartResultRecord(chart).result),
      {
        guolaoAscRaMode: readQizhengDisplay().ascRaMode,
        ...params,
        ...requestParams,
        referenceLon: srcParams.lon ?? srcParams.longitude,
        referenceLat: srcParams.lat ?? srcParams.latitude,
      },
      transit,
    );
  }
  if (kind === "bazi") {
    let task = localSnapshots[index]!.get(kind);
    if (!task) {
      const baziParams = baziMountParams(params);
      task = import("./original/eastern").then(({ buildBaziSnapshotTextGuarded }) =>
        buildBaziSnapshotTextGuarded(baziParams, computeBazi(baziParams)),
      );
      localSnapshots[index]!.set(kind, task);
    }
    return { content: await task };
  }
  if (kind === "ziwei") {
    let task = localSnapshots[index]!.get(kind);
    if (!task) {
      task = Promise.all([
        import("./ziweiMountSnapshot"),
        import("./original/eastern/ziweiVerbatim/ZWConst"),
        import("./original/eastern/ziweiVerbatim/ziweiOptions"),
        ziweiChart(source, index),
      ]).then(([mount, snapshotConst, snapshotOptions, chart]) => {
        const person = effectiveZiweiPerson(source, chart.params);
        return withZiweiScope(person, () => {
          const scopedOptions = snapshotOptions.ZWEngineOptions as unknown as DataRecord;
          const scopedCustom = snapshotConst.ZWSihuaCustom as unknown as DataRecord;
          const previousOptions = { ...scopedOptions };
          const previousSchool = snapshotConst.ZWSchool.school;
          const previousCustom = scopedCustom.override;
          try {
            for (const optKey of Object.keys(scopedOptions)) {
              if (person.opts[optKey] !== undefined && person.opts[optKey] !== null) {
                scopedOptions[optKey] = person.opts[optKey];
              }
            }
            snapshotConst.ZWSchool.school = person.sihua.school;
            scopedCustom.override = snapshotConst.normalizeSihuaCustomTable(person.sihua.customTable);
            const text = mount.buildZiWeiAutomaticSnapshot(person.birth, chart.result);
            if (!text.trim()) throw Error("紫微盘无法生成完整正文");
            return text;
          } finally {
            Object.assign(scopedOptions, previousOptions);
            snapshotConst.ZWSchool.school = previousSchool;
            scopedCustom.override = previousCustom;
          }
        });
      });
      localSnapshots[index]!.set(kind, task);
    }
    return task;
  }
  if (kind !== "astrology" && kind !== "india" && key !== "qizhengkin" && kind !== "wangji") {
    throw new AutomaticTechniqueUnavailable("此技法尚未接入按命盘自动重算，请先在对应技法页取得本盘结果");
  }
  let task = cache[index]!.get(kind);
  if (!task) {
    task = calculate(kind, kind === "wangji" ? huangjiMountParams(params, source) : params, options.signal);
    cache[index]!.set(kind, task);
  }
  const chart = await task;
  const rawResult = asChartResultRecord(chart).result;
  if (!rawResult || typeof rawResult !== "object" || !Object.keys(rawResult as DataRecord).length) {
    throw Error("核心没有返回此技法的真实结果");
  }
  const chartResult = asRecord(rawResult);
  if (kind === "astrology") {
    validateNatalMount(chartResult, params, "astrology");
    if (key === "firdaria") {
      validateFirdariaMount(chartResult, params);
      const { buildFirdariaSnapshotText } = await import("./original/predictive/firdariaSnapshot");
      return buildFirdariaSnapshotText(chartResult);
    }
    const { buildAstroSnapshotTextForChart } = await import("./original/astro/astroSnapshotPersist");
    let snapshot = astroSnapshots[index];
    if (!snapshot) {
      const srcParams = asRecord(source.params);
      const srcSettings = asRecord(source.settings);
      const displaySource = { ...asRecord(srcParams.options), ...srcParams, ...srcSettings, ...asRecord(srcSettings.astrology) };
      const displayCoordinates = {
        lat: typeof displaySource.latitude === "string" ? displaySource.latitude : displaySource.lat,
        lon: typeof displaySource.longitude === "string" ? displaySource.longitude : displaySource.lon,
      };
      snapshot = import("./astroMountAnalysis").then(async ({ appendAstroClassicalAnalysis }) => {
        const classical = await appendAstroClassicalAnalysis(
          buildAstroSnapshotTextForChart(chart as AstroSnapshotChartLike | null | undefined, {}, displayCoordinates),
          params,
          options.signal,
        );
        const details = await appendAstroChartDetails(
          classical.content,
          { ...params, lat: displayCoordinates.lat ?? params.lat, lon: displayCoordinates.lon ?? params.lon },
          options.signal,
        );
        return {
          content: [
            details.content,
            ...(!classical.complete ? ["[古典格局未提供]\n分析暂不可用，请重试。"] : []),
            ...(!details.complete && !details.content.includes("[盘面细节]")
              ? ["[盘面细节未提供]\n细节计算暂不可用，请重试。"]
              : []),
          ].join("\n\n"),
          complete: classical.complete && details.complete,
        };
      });
      astroSnapshots[index] = snapshot;
    }
    const result = await snapshot;
    if (!result.complete) incomplete[index]!.add(key);
    return result.content;
  }
  if (kind === "india") {
    validateNatalMount(chartResult, params, "india");
    const [eastern, tables] = await Promise.all([import("./original/eastern"), import("./indiaTablesMount")]);
    const fields = tables.indiaReferenceSnapshotFields(params, source);
    let snapshot = localSnapshots[index]!.get(kind);
    if (!snapshot) {
      snapshot = import("./indiaExtraVargaMount").then(async (extras) => {
        const main = eastern.buildIndiaSnapshotTextGuarded(
          chartResult,
          fields,
          Number(params.chartnum ?? params.fractal ?? 1),
          true,
        );
        const withVargas = await extras.appendIndiaExtraVargas(
          main,
          params,
          fields,
          async (extra, signal) => {
            const res = asChartResultRecord(await calculate("india", extra, signal)).result;
            return { result: res && typeof res === "object" ? (res as DataRecord) : undefined };
          },
          options.signal,
        );
        const withTransit = await tables.appendIndiaTransitSnapshot(withVargas, params, { signal: options.signal });
        if (!withTransit.complete) {
          for (const alias of selected) {
            if (alias === "vedic" || alias === "indiachart" || alias === "nakshatra" || alias === "dasha") {
              incomplete[index]!.add(alias);
            }
          }
        }
        return withTransit.content;
      });
      localSnapshots[index]!.set(kind, snapshot);
    }
    return { content: await snapshot, sourceNote: eastern.indiaMountSourceNote(tables.indiaSnapshotFields(params)) };
  }
  return buildHuangjiMountBody(params, chartResult, source);
}
