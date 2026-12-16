import { computeBazi } from "../platform/offline/offlineBazi";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../platform/yizhangjing/dayBoundary.js";
import { coordinateMinutes, dateTimeParts } from "./mountSourceValidation";
import { natalTimingPageDefaults } from "./natalTimingSettings";
import { validateNatalMount } from "./natalMountValidation";
import { heluoAdvancedRequest, heluoAdvancedSnapshot, heluoSettingsForSource, validHeluoHuangdiOffset } from "./heluoMountNative";
import { suzhanMountAscRaMode, suzhanMountOptions } from "./suzhanMountSettings";
import {
  asChartResultRecord,
  asRecord,
  baziParamsForTechnique,
  sourceParams,
  type ChartSourceInput,
  type DataRecord,
  type PairCalculator,
} from "./pairComputationSources";

export async function computeNatalSnapshotBuilder(
  key: string,
  source: ChartSourceInput,
  natal: unknown,
  natalParams: DataRecord,
  signal?: AbortSignal,
): Promise<string> {
  const sourceRec = asRecord(source);
  const sourceSettings = asRecord(sourceRec.settings);
  const rawSettings: DataRecord =
    key === "zodiacalrelease" || key === "zodialrelease"
      ? {
          ...sourceParams(source, key === "zodiacalrelease" ? "zodialrelease" : "zodiacalrelease"),
          ...asRecord(sourceSettings[key]),
        }
      : sourceParams(source, key);
  const settings = natalTimingPageDefaults(key, rawSettings);
  validateNatalMount(asRecord(asChartResultRecord(natal).result), natalParams, "astrology");

  if (key === "profection" || key === "solararc" || key === "solarreturn" || key === "lunarreturn" || key === "givenyear") {
    const { computeTimedPredictiveSnapshot } = await import("./timedPredictiveComputation");
    return computeTimedPredictiveSnapshot(key, natal, settings, signal);
  }
  if (key === "ephemeris") {
    const { computeEphemerisSnapshot } = await import("./natalTimingComputation");
    return computeEphemerisSnapshot(asRecord(natal), signal);
  }
  if (key === "prenatalsyzygy") {
    const { computePrenatalSnapshot } = await import("./natalTimingComputation");
    return computePrenatalSnapshot(asRecord(natal), signal);
  }
  if (key === "returntimeline") {
    const { computeReturnTimelineSnapshot } = await import("./natalTimingComputation");
    return computeReturnTimelineSnapshot(asRecord(natal), signal);
  }
  if (key === "extrareturns") {
    const { computeExtraReturnsSnapshot } = await import("./natalTimingComputation");
    return computeExtraReturnsSnapshot(asRecord(natal), signal);
  }
  if (key === "planetaryarc") {
    const { computePlanetaryArcSnapshot } = await import("./planetaryArcComputation");
    return computePlanetaryArcSnapshot(asRecord(natal), settings, signal);
  }
  if (key === "prog" || key === "vedicprog" || key === "jaynesprog") {
    const { computeProgressionSnapshot } = await import("./progressionComputation");
    return computeProgressionSnapshot(key, asRecord(natal), settings, signal);
  }
  if (key === "agepoint" || key === "distributions") {
    const { computeNatalTimingSnapshot } = await import("./natalTimingComputation");
    return computeNatalTimingSnapshot(key, asRecord(natal), settings, signal);
  }
  if (key === "planetaryages") {
    const { buildPlanetaryAgesSnapshotText } = await import("./original/predictive/planetaryAgesSnapshot");
    const { minorChartObjectOf } = await import("./original/astro/minorSnapshotPersist");
    return buildPlanetaryAgesSnapshotText(minorChartObjectOf(natal));
  }
  if (key === "yearsystem129") {
    const { buildYearSystem129SnapshotText } = await import("./original/astro/yearSystem129");
    const { minorChartObjectOf } = await import("./original/astro/minorSnapshotPersist");
    const names = ["startPlanet", "order", "yearType", "subRule"];
    const opts = Object.fromEntries(
      names
        .map((name) => [name, settings[`ys129${name[0]!.toUpperCase()}${name.slice(1)}`]])
        .filter(([, value]) => value !== undefined && value !== null && value !== ""),
    );
    return buildYearSystem129SnapshotText(minorChartObjectOf(natal), opts);
  }
  if (key === "zodialrelease" || key === "zodiacalrelease") {
    const { buildZodialReleaseSnapshotText } = await import("./original/predictive/zrSnapshot");
    const { minorChartObjectOf } = await import("./original/astro/minorSnapshotPersist");
    const names = ["basePoint", "aiMode", "aiL1Idx", "aiL2Idx", "aiL3Idx"];
    const opts = Object.fromEntries(
      names
        .filter((name) => settings[name] !== undefined && settings[name] !== null && settings[name] !== "")
        .map((name) => [name, settings[name]]),
    );
    return buildZodialReleaseSnapshotText(minorChartObjectOf(natal), opts);
  }
  const { buildDecennialsSnapshotText } = await import("./original/predictive/decennialsSnapshot");
  const { minorChartObjectOf } = await import("./original/astro/minorSnapshotPersist");
  const opts = Object.fromEntries(
    ["startMode", "orderType", "dayMethod", "calendarType", "aiMode", "aiL1Idx", "aiL2Idx", "aiL3Idx"]
      .filter((name) => settings[name] !== undefined && settings[name] !== null && settings[name] !== "")
      .map((name) => [name, settings[name]]),
  );
  return buildDecennialsSnapshotText(minorChartObjectOf(natal), opts);
}

export async function computeYizhangjingSnapshot(source: ChartSourceInput, key: string): Promise<string> {
  const settings = sourceParams(source, key);
  const baziParams = baziParamsForTechnique(source, key);
  const names = [
    "shunniRule",
    "mingGongMethod",
    "dayunLength",
    "dayunStartAge",
    "xiaoxianStart",
    "xiaoxianDir",
    "annualMethod",
    "flowShenSet",
    "chongfanKou",
    "dingYue",
    "leapRule",
    "starNaming",
    "daoTerm",
    "gradeSet",
    "zaoZiAdjust",
    "tongxianShow",
    "shenshaLayer",
  ];
  const opts = Object.fromEntries(
    names
      .filter((name) => settings[name] !== undefined && settings[name] !== null && settings[name] !== "")
      .map((name) => [name, settings[name]]),
  );
  const { buildYizhangjingModel, buildYizhangjingSnapshotText } = await import("../platform/yizhangjing");
  const model = buildYizhangjingModel(computeBazi(baziParams).bazi, opts);
  const content = buildYizhangjingSnapshotText(model);
  if (!content?.trim()) throw Error("一掌经未取得完整的本命四柱");
  return content;
}

export async function computeCanpingSnapshot(source: ChartSourceInput, key: string): Promise<string> {
  const params = sourceParams(source, "bazi");
  const settings = sourceParams(source, key);
  const baziParams = baziParamsForTechnique(source, key);
  const bazi = asRecord(computeBazi(baziParams).bazi);
  const fc = asRecord(bazi.fourColumns);
  const gz = (pillar: unknown) => {
    const rec = asRecord(pillar);
    return String(rec.ganzi || rec.ganZhi || "");
  };
  const [yearGz, monthGz, dayGz, hourGz] = [fc.year, fc.month, fc.day, fc.time].map(gz);
  if ([yearGz, monthGz, dayGz, hourGz].some((pillar) => pillar.length < 2)) {
    throw Error("参评数缺少完整本命四柱");
  }
  const lunar = asRecord(bazi.lunar ?? bazi.nongli);
  const methodValue = ["gu", "ming"].includes(String(settings.method)) ? settings.method : settings.canpingMethod;
  const method = methodValue === "gu" ? "gu" : "ming";
  const dayunRule = ["mingGongQiyun", "mingGongOne", "baziStyle"].includes(String(settings.dayunRule))
    ? String(settings.dayunRule)
    : "mingGongQiyun";
  const yun =
    dayunRule === "baziStyle" && Array.isArray(bazi.direction)
      ? bazi.direction
          .map((item) => {
            const rec = asRecord(item);
            const mainDirect = asRecord(rec.mainDirect);
            const ganzi = String(mainDirect.ganzi || mainDirect.ganZhi || "");
            const age = Number(rec.age);
            return {
              branch: ganzi.charAt(1),
              ganzi,
              ageStart: age,
              ageEnd: age + 9,
              startYear: rec.startYear,
              endYear: rec.endYear,
            };
          })
          .filter((item) => item.branch)
      : null;
  const inputs = {
    yearGz,
    monthBranch: monthGz.charAt(1),
    dayBranch: dayGz.charAt(1),
    hourBranch: hourGz.charAt(1),
    gender: bazi.gender === "Female" ? "女" : "男",
    method,
    qiyunAge: 1,
    lunarMonth: Number(settings.lunarMonth ?? lunar.monthNum ?? lunar.month) || 0,
    lunarDay: Number(settings.lunarDay ?? lunar.dayNum ?? lunar.day) || 0,
    dayunRule,
    baziYun: yun?.length ? yun : null,
  };
  const [{ calculate: canpingCalculate, liunianSeries, buildSnapshotText }, { ganzhiYearBase }] = await Promise.all([
    import("./original/shusuan/canpingLocal.js"),
    import("./original/eastern/ziweiVerbatim/ganzhiYearBase"),
  ]);
  const birthYear = ganzhiYearBase(Number(/^(-?\d+)/.exec(params.date)?.[1]), yearGz);
  const result = canpingCalculate(inputs);
  const rows = liunianSeries({ ...inputs, birthYear, startAge: 1, endAge: 120 })?.rows;
  const content = buildSnapshotText(result, { liunianRows: rows });
  if (!content?.trim()) throw Error("参评数未取得完整盘面");
  return content;
}

export async function computeHeluoSnapshot(
  source: ChartSourceInput,
  key: string,
  calculate: PairCalculator,
  signal?: AbortSignal,
): Promise<string> {
  const params = sourceParams(source, "bazi");
  const settings = asRecord(heluoSettingsForSource(asRecord(source), sourceParams(source, key)));
  const baziParams: DataRecord = {
    ...baziParamsForTechnique(source, key),
    timeAlg: settings.heluoTimeAlg ?? settings.timeAlg ?? 1,
    after23NewDay: settings.heluoAfter23NewDay ?? settings.after23NewDay ?? defaultAfter23NewDay(),
    lateZiHourUseNextDay:
      settings.heluoLateZiHourUseNextDay ?? settings.lateZiHourUseNextDay ?? defaultLateZiHourUseNextDay(),
  };
  const offset = settings.huangdiOffset ?? 2697;
  if (!validHeluoHuangdiOffset(offset)) throw Error("黄帝纪元差须为0–16799的整数。");
  const disabledMarkers: readonly unknown[] = [0, false, "0"];
  const enabledMarkers: readonly unknown[] = [true, 1, "1"];
  const opts = {
    ziShuMode: String(settings.ziShuMode || "pair"),
    jiGongMode: String(settings.jiGongMode || "manualSanYuan"),
    zhiZunEnabled: !disabledMarkers.includes(settings.zhiZunEnabled),
    pureGanKunVariant: String(settings.pureGanKunVariant || "current"),
    liunianStep2: String(settings.liunianStep2 || settings.liuNianStep2 || "ying"),
    liuYueMode: String(settings.liuYueMode || "ying"),
    huangdiOffset: Number(offset),
  };
  if (
    enabledMarkers.includes(settings.heluoAdvanced) ||
    (settings.heluoSouthMonth ?? settings.southMonth) === "chong"
  ) {
    const request = heluoAdvancedRequest(baziParams, settings, { ...opts, liuNianStep2: opts.liunianStep2 });
    const response = await calculate(request.kind, request.input, signal);
    if (signal?.aborted) throw Error("计算已取消");
    return heluoAdvancedSnapshot(asRecord(response), request.input, request.kind === "heluo-native-birth");
  }
  const bazi = asRecord(computeBazi(baziParams).bazi);
  const fc = asRecord(bazi.fourColumns);
  const gz = (pillar: unknown) => {
    const rec = asRecord(pillar);
    return String(rec.ganzi || rec.ganZhi || "");
  };
  const fourPillars = { year: gz(fc.year), month: gz(fc.month), day: gz(fc.day), hour: gz(fc.time) };
  if (Object.values(fourPillars).some((pillar) => pillar.length < 2)) {
    throw Error("河洛理数缺少完整本命四柱");
  }
  const [{ calculate: heluoCalculate, daYun, judge, heluoSolarTermOfDate, buildSnapshotText }, { ganzhiYearBase }] =
    await Promise.all([
      import("./original/shusuan/heluoLocal.js"),
      import("./original/eastern/ziweiVerbatim/ganzhiYearBase"),
    ]);
  const birthYear = ganzhiYearBase(Number(/^(-?\d+)/.exec(params.date)?.[1]), fourPillars.year);
  const monthZhi = fourPillars.month.charAt(1);
  const chart = heluoCalculate({
    fourPillars,
    gender: bazi.gender === "Female" ? "女" : "男",
    hourZhi: fourPillars.hour.charAt(1),
    birthYear,
    monthZhi,
    opts,
  });
  if (!chart?.xian?.name || !chart?.hou?.name) throw Error("河洛理数缺少先后天卦");
  const dy = daYun(chart.xian, chart.hou, birthYear);
  const quHuaGong = ["tuWangKunGen", "siFangBoOnly"].includes(String(settings.quHuaGong))
    ? String(settings.quHuaGong)
    : "tuWangKunGen";
  const st = heluoSolarTermOfDate(params.date, params.zone, quHuaGong);
  const jg = judge(chart, fourPillars, monthZhi, st);
  const yearPillar = asRecord(fc.year);
  const detail = {
    fourPillars,
    monthZhi,
    st,
    nayin: String(yearPillar.naying || yearPillar.nayin || ""),
    birthYear,
  };
  const content = buildSnapshotText(chart, jg, dy, { monthZhi, opts, detail });
  if (!content?.trim()) throw Error("河洛理数未取得完整盘面");
  return content;
}

export async function computeSuzhanSnapshot(
  source: ChartSourceInput,
  key: string,
  signal?: AbortSignal,
): Promise<string> {
  const params = sourceParams(source, key);
  const { fetchSuzhanChart, SUZHAN_DEFAULT_OPTIONS, su28DataSupport } = await import("../platform/suzhan/adapters");
  const { buildSuzhanSnapshotForMode } = await import("../platform/suzhan/ascRaMode");
  const configured = asRecord(suzhanMountOptions(asRecord(source)));
  const optionKeys = [
    "szchart",
    "szshape",
    "doubingSu28",
    "houseStartMode",
    "hsys",
    "zodiacal",
    "siderealAyanamsa",
    "userAyanT0",
    "userAyanDeg",
    "after23NewDay",
    "lateZiHourUseNextDay",
  ];
  const chartOptions = {
    ...SUZHAN_DEFAULT_OPTIONS,
    ...Object.fromEntries(
      optionKeys
        .filter((name) => configured[name] !== undefined && configured[name] !== null)
        .map((name) => [name, configured[name]]),
    ),
  } as typeof SUZHAN_DEFAULT_OPTIONS & DataRecord;
  if (chartOptions.after23NewDay == null || chartOptions.after23NewDay === "") {
    chartOptions.after23NewDay = defaultAfter23NewDay();
  }
  if (chartOptions.lateZiHourUseNextDay == null || chartOptions.lateZiHourUseNextDay === "") {
    chartOptions.lateZiHourUseNextDay = defaultLateZiHourUseNextDay();
  }
  const birth = {
    date: params.date,
    time: params.time,
    zone: params.zone,
    lat: (configured.lat ?? params.lat) as number,
    lon: (configured.lon ?? params.lon) as number,
    gender: params.gender,
  };
  const bundle = await fetchSuzhanChart(birth, chartOptions, { includeDrawing: false });
  if (signal?.aborted) throw Error("计算已取消");
  const actual = asRecord(bundle.calculationParams);
  const expectedTime = dateTimeParts(`${params.date} ${params.time}`);
  const returnedTime = dateTimeParts(actual.birth);
  if (
    !expectedTime ||
    !returnedTime ||
    expectedTime.some((part, index) => part !== returnedTime[index]) ||
    actual.zone !== params.zone
  ) {
    throw Error("宿盘时间或时区与当前命盘不一致");
  }
  for (const axis of ["lat", "lon"] as const) {
    const expectedCoordinate = coordinateMinutes(params[axis], axis);
    const returnedCoordinate = coordinateMinutes(
      actual[axis === "lat" ? "gpsLat" : "gpsLon"] ?? actual[axis],
      axis,
    );
    if (
      expectedCoordinate === null ||
      returnedCoordinate === null ||
      Math.abs(expectedCoordinate - returnedCoordinate) > 1e-6
    ) {
      throw Error("宿盘经纬度与当前命盘不一致");
    }
  }
  const sidereal = (value: unknown) => value === 1 || value === "1" || String(value).toLowerCase() === "sidereal";
  const requestedSidereal = Number(chartOptions.doubingSu28) === 4 || sidereal(chartOptions.zodiacal);
  const boardChartRec = asRecord(bundle.boardChart);
  if (
    Number(actual.hsys) !== Number(chartOptions.hsys) ||
    Number(actual.doubingSu28) !== Number(chartOptions.doubingSu28) ||
    sidereal(actual.zodiacal ?? boardChartRec.zodiacal) !== requestedSidereal ||
    (requestedSidereal &&
      chartOptions.siderealAyanamsa &&
      String(actual.siderealAyanamsa || "").toLowerCase() !== String(chartOptions.siderealAyanamsa).toLowerCase())
  ) {
    throw Error("宿盘计算设置与当前命盘不一致");
  }
  const support = su28DataSupport(bundle.boardChart);
  if (!support.ok) throw Error(support.reason || "宿盘星曜与宿界不完整");
  const houses = bundle.boardChart?.houses;
  if (
    !Array.isArray(houses) ||
    houses.length !== 12 ||
    new Set(houses.map((house) => asRecord(house).id)).size !== 12 ||
    houses.some((house) => {
      const h = asRecord(house);
      return !/^House(?:[1-9]|1[0-2])$/.test(String(h.id)) || h.lon == null || !Number.isFinite(Number(h.lon));
    })
  ) {
    throw Error("宿盘缺少完整十二宫");
  }
  if (
    !["Sun", "Moon", "Asc"].every((id) =>
      bundle.boardChart.objects.some((object: unknown) => {
        const o = asRecord(object);
        return o.id === id && o.ra != null && Number.isFinite(Number(o.ra));
      }),
    )
  ) {
    throw Error("宿盘缺少太阳、太阴或上升点");
  }
  if (Number(chartOptions.houseStartMode) === 0 && !bundle.nongli?.bazi?.time?.branch?.cell) {
    throw Error("八字公式起盘缺少时柱，不能以其他起盘法代替");
  }
  const content = buildSuzhanSnapshotForMode(
    bundle.boardChart,
    bundle.nongli,
    bundle.fields,
    null,
    suzhanMountAscRaMode(configured),
  ).trim();
  if (!content.includes("[宿盘宫位与二十八宿星曜]") || !content.includes("| 宫位 |")) {
    throw Error("宿盘快照缺少宫宿表");
  }
  return content;
}
