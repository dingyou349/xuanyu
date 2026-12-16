import { useEffect, useMemo, useState } from "react";
import { object, literal } from "../../utils/resultValue";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { calculateChartNative } from "../../platform/tauriBridge";
import { buildJinKouData, normalizeKinjinkouData } from "../../platform/jinkou/JinKouCalc.js";
import { astroYear } from "../../platform/calendar/civilCalendar";
import { buildJinKouRunYear, type JinKouRunYear } from "../../platform/jinkou/runYear";
import { GanZiWuXing } from "../../platform/liureng/LRConst.js";
import { resolveZhangShengKey } from "../../platform/liureng/LRZhangSheng.js";
import { buildJinKouSnapshotText } from "../../ai/original/mantic/jinkouSnapshot";
import { parseCoordinateDegrees } from "../../components/time/TimePlaceControls";
import type { ChartAnchorRef } from "../../ai/provenanceContracts";
import type { OracleAskPayload } from "../../ai/oracleBridge";
import type { Chart } from "../../types";
import type { JinKouBirth } from "./JinKouBirthSection";
import {
  JINKOU_BRANCHES,
  schoolDefaults,
  type JinKouBirthContext,
  type JinKouContextState,
  type JinKouData,
  type JinKouDraft,
  type JinKouNativeAstroResponse,
  type JinKouNativeLiurengResponse,
  type JinKouRow,
  type JinKouSchools,
  type JinKouTopicSettings,
} from "./jinKouTypes";

interface UseJinKouCourseDataInput {
  sourceKey: string;
  result: Record<string, unknown>;
  chartParams?: unknown;
  initialDraft: JinKouDraft;
  schools: JinKouSchools;
  wuxingChoice: string;
  topic: JinKouTopicSettings;
  birth: JinKouBirth | null;
}

export function useJinKouCourseData({
  sourceKey,
  result,
  chartParams,
  initialDraft,
  schools,
  wuxingChoice,
  topic,
  birth,
}: UseJinKouCourseDataInput) {
  const [birthContext, setBirthContext] = useState<JinKouBirthContext | null>(null);
  const [birthRetry, setBirthRetry] = useState(0);
  const [context, setContext] = useState<JinKouContextState | null>(null);
  const [contextRetry, setContextRetry] = useState(0);

  useEffect(() => {
    let current = true;
    const params = object(chartParams);
    const latitude = parseCoordinateDegrees(params.latitude ?? params.lat, "latitude");
    const longitude = parseCoordinateDegrees(params.longitude ?? params.lon, "longitude");
    setContext({ key: sourceKey, status: "loading" });
    if (!params.date || !params.time || !params.zone || latitude === undefined || longitude === undefined) {
      setContext({ key: sourceKey, status: "error", error: "当前课缺少完整时地，无法取得同课六壬数据。" });
      return () => { current = false; };
    }
    const opts = object(params.options);
    const basis = { ...params, latitude, longitude, lat: latitude, lon: longitude };
    const godsParams = {
      ...basis,
      options: {
        timeAlg: opts.timeBasis === "trueSolar" ? 0 : 1,
        after23NewDay: initialDraft.after23NewDay,
        lateZiHourUseNextDay: initialDraft.lateZiHourUseNextDay,
      },
    };
    // The same event is used for the six-ren calendar and for the real horizon.
    // The latter is optional: the reference falls back to a labelled branch rule.
    Promise.allSettled([
      calculateChartNative<JinKouNativeLiurengResponse>({ kind: "liureng-gods", name: "金口诀同课", params: godsParams }),
      calculateChartNative<JinKouNativeAstroResponse>({ kind: "astrology", name: "金口诀同课", params: basis, fullAstrology: true }),
    ]).then(([gods, astro]) => {
      if (!current) return;
      if (gods.status === "rejected") throw gods.reason;
      const liureng = gods.value?.result?.liureng;
      if (!liureng?.nongli?.dayGanZi || !JINKOU_BRANCHES.some((branch) => String(liureng?.nongli?.time || "").includes(branch)))
        throw Error("同课六壬数据缺少日柱或时柱。");
      const astroChart = astro.status === "fulfilled" ? astro.value?.result?.chart ?? null : null;
      const diurnal = astroChart?.isDiurnal;
      setContext({
        key: sourceKey,
        status: "ready",
        liureng,
        astroChart,
        isDiurnal: typeof diurnal === "boolean" ? diurnal : null,
      });
    }).catch((cause) => {
      if (current) setContext({ key: sourceKey, status: "error", error: cause instanceof Error ? cause.message : String(cause) });
    });
    return () => { current = false; };
  }, [sourceKey, contextRetry]);

  const birthKey = birth ? canonicalSourceValue(birth) : "";
  useEffect(() => {
    if (!birth || !birthKey) { setBirthContext(null); return; }
    let current = true;
    setBirthContext({ sourceKey, birthKey, status: "loading" });
    calculateChartNative<JinKouNativeLiurengResponse>({
      kind: "liureng-gods",
      name: "金口诀问测人",
      params: {
        date: birth.date,
        time: birth.time,
        zone: birth.zone,
        latitude: birth.latitude,
        longitude: birth.longitude,
        gender: birth.gender === "female" ? "female" : "male",
        options: { after23NewDay: birth.after23NewDay, lateZiHourUseNextDay: birth.lateZiHourUseNextDay },
      },
    }).then((response) => {
      if (!current) return;
      const liureng = response?.result?.liureng;
      const raw = String(liureng?.fourColumns?.year?.ganzi || liureng?.nongli?.yearGanZi || liureng?.nongli?.yearJieqi || liureng?.nongli?.year || "");
      const ganzi = raw.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0];
      if (!ganzi) throw new Error("未返回问测人的生年干支。");
      setBirthContext({ sourceKey, birthKey, status: "ready", yearGanZi: ganzi });
    }).catch((cause) => {
      if (current) setBirthContext({ sourceKey, birthKey, status: "error", error: cause instanceof Error ? cause.message : String(cause) });
    });
    return () => { current = false; };
  }, [sourceKey, birthKey, birthRetry]);

  const currentBirth = birthContext?.sourceKey === sourceKey && birthContext.birthKey === birthKey ? birthContext : null;
  const eventYear = /^(-?\d{1,6})[-/]/.exec(String(object(chartParams).date || ""));
  const birthYear = birth && /^(-?\d{1,6})[-/]/.exec(birth.date);
  const ageDifference = eventYear && birthYear ? astroYear(Number(eventYear[1])) - astroYear(Number(birthYear[1])) : null;
  const xuSui = ageDifference !== null && ageDifference >= 0 ? ageDifference + 1 : null;
  const birthGanZi = currentBirth?.status === "ready" ? currentBirth.yearGanZi || "" : "";
  const benMing = birthGanZi && JINKOU_BRANCHES.includes(birthGanZi.charAt(1)) ? birthGanZi.charAt(1) : "";
  const currentContext = context?.key === sourceKey ? context : null;
  const eventLiureng = currentContext?.liureng;
  const eventGanZi = eventLiureng?.fourColumns?.year?.ganzi || eventLiureng?.nongli?.yearGanZi ||
    eventLiureng?.nongli?.yearJieqi || eventLiureng?.nongli?.year;
  const runyear: JinKouRunYear | null = birth && eventYear && birthYear ? buildJinKouRunYear({
    birthYear: astroYear(Number(birthYear[1])),
    eventYear: astroYear(Number(eventYear[1])),
    birthGanZi,
    eventGanZi,
    gender: birth.gender,
  }) : null;

  const calculated = useMemo(() => {
    if (currentContext?.status !== "ready" || !currentContext.liureng) return null;
    const liureng = currentContext.liureng;
    const dayGan = String(liureng.nongli?.dayGanZi || "").charAt(0);
    const wuxingMap = GanZiWuXing as Record<string, string | undefined>;
    const wuxing = String(resolveZhangShengKey(wuxingChoice, dayGan, wuxingMap[dayGan] || "土") || "");
    // Automatic 地分 follows the same calendar hour branch as the six-ren
    // reading, independently of a manually overridden 占时.
    const courseHour = Array.from(String(liureng.nongli?.time || "")).find((branch) => JINKOU_BRANCHES.includes(branch));
    const diFen = initialDraft.difen === "auto" ? courseHour : initialDraft.difen;
    const local = buildJinKouData(liureng, {
      ...schools,
      zone: initialDraft.place.zone,
      diFen,
      yueJiang: initialDraft.yuejiang,
      zhanShi: initialDraft.zhanshi,
      guirengType: 0,
      isDiurnal: currentContext.isDiurnal,
      wuxing,
      ...topic,
      benMing,
      birthGanZi,
      gender: birth?.gender === "female" ? 0 : birth?.gender === "male" ? 1 : -1,
      age: xuSui,
    }) as JinKouData;
    const panDay = object(result.ganzhi).day;
    const lrDay = liureng.nongli?.dayGanZi;
    const dayAligned = !panDay || !lrDay || String(panDay) === String(lrDay);
    const diFenAligned = !result.difen || !diFen || String(result.difen) === diFen;
    const display = (schoolDefaults(schools) && dayAligned && diFenAligned ? normalizeKinjinkouData(result, local) : local) as JinKouData;
    if (!dayAligned) display.daySourceNote = `换日处两种算法的日柱不同，当前按同课六壬的${lrDay}日统一推算。`;
    else if (!diFenAligned) display.daySourceNote = `两种算法的时支不同，当前按同课六壬的${diFen}时支确定自动地分。`;
    return { data: display, liureng, wuxing };
  }, [currentContext, result, schools, initialDraft, wuxingChoice, topic, benMing, birthGanZi, birth?.gender, xuSui]);

  const readyToDisplay = Boolean(calculated || schoolDefaults(schools));
  const data = calculated?.data;
  const storedYongYao = readyToDisplay && !data ? object(result.yongYao) : {};
  const rows: JinKouRow[] = data?.rows || (readyToDisplay && Array.isArray(result.rows) ? (result.rows as JinKouRow[]) : []);
  const difen = literal(data?.diFen ?? (readyToDisplay ? result.difen : undefined));
  const yuejiang = literal(data?.topInfo?.yuejiang ?? data?.yuejiang ?? (readyToDisplay ? result.yuejiang : undefined));
  const zhanshi = literal(data?.topInfo?.zhanshi ?? data?.timeZi ?? (readyToDisplay ? result.zhanshi : undefined));
  const xunKong = literal(data?.topInfo?.xunKong || (readyToDisplay ? result.xunKong : undefined));
  const siDaKong = literal(data?.topInfo?.siDaKong || (readyToDisplay ? result.siDaKong : undefined));

  const conclusionText = useMemo(() => {
    if (!readyToDisplay) return "";
    const p = object(chartParams);
    // A result without its cast time cannot be attributed to this case. Do
    // not persist it as context that a later AI conversation might reuse.
    if (![p.date, p.time, p.zone].every((value) => String(value ?? "").trim())) return "";
    if (calculated) {
      // The source chart's profile is not necessarily the questioner.
      const gender = birth?.gender === "female" ? 0 : birth?.gender === "male" ? 1 : -1;
      return String(buildJinKouSnapshotText(
        { ...p, lat: p.latitude ?? p.lat, lon: p.longitude ?? p.lon },
        calculated.liureng,
        runyear,
        calculated.data,
        calculated.wuxing,
        0,
        gender,
      ) || "");
    }
    // Backend rows remain usable while supplemental details load, but do not
    // synthesize a second set of four pillars or a school-dependent reading.
    const value = (item: unknown) => (typeof item === "string" || typeof item === "number" ? String(item).trim() : "");
    const columns = object(result.ganzhi);
    const pillars = [columns.year, columns.month, columns.day, columns.time].map(value);
    const yong = object(result.yongYao);
    const lines = rows.map((item) => {
      const row = object(item);
      return [row.label, row.ganZhi || row.content, row.shenjiang, row.element || row.elem, row.power, row.nayin].map(value).filter(Boolean).join(" · ");
    }).filter(Boolean);
    return lines.length ? [
      `【金口诀 · 四位格局】`,
      `起课：${value(p.date)} ${value(p.time)} ${value(p.zone)}`,
      ...(pillars.some(Boolean) ? [`四柱：${pillars.map((item) => item || "未提供").join(" ")}`] : []),
      `地分：${difen}；月将：${yuejiang}；占时：${zhanshi}`,
      ...lines,
      ...(value(yong.label) ? [`用神：${value(yong.label)}${value(yong.reason) ? `（${value(yong.reason)}）` : ""}`] : []),
      "同课补充数据尚未取得，本快照只包含已返回的盘面字段。",
    ].join("\n") : "";
  }, [calculated, readyToDisplay, rows, chartParams, difen, yuejiang, zhanshi, runyear?.year, runyear?.age, birthGanZi, birth?.gender]);

  return {
    currentBirth,
    currentContext,
    calculated,
    data,
    storedYongYao,
    rows,
    difen,
    yuejiang,
    zhanshi,
    xunKong,
    siDaKong,
    conclusionText,
    ageDifference,
    xuSui,
    birthGanZi,
    benMing,
    runyear,
    retryBirth: () => setBirthRetry((value) => value + 1),
    retryContext: () => setContextRetry((value) => value + 1),
  };
}

export function buildJinKouAskPayload(input: {
  rows: JinKouRow[];
  data: JinKouData | undefined;
  storedYongYao: Record<string, unknown>;
  difen: string;
  yuejiang: string;
  zhanshi: string;
  xunKong: string;
  siDaKong: string;
  conclusionText: string;
  sourceChart?: unknown;
}): OracleAskPayload {
  const { rows, data, storedYongYao, difen, yuejiang, zhanshi, xunKong, siDaKong, conclusionText, sourceChart } = input;
  const rowSummary = rows
    .map((item) => `${item?.label || ""}：${item?.ganZhi || item?.content || ""}${item?.shenjiang ? `（${item.shenjiang}）` : ""}`)
    .filter(Boolean)
    .join("；");
  const yongLabel = literal(data?.yongYao?.label ?? storedYongYao?.label);
  const anchorRef: ChartAnchorRef = {
    kind: "jinkou",
    menuId: "cnyibu",
    subtabId: "jinkou",
    techniqueKey: "jinkou",
    entityType: "technique",
    entityKey: "jinkou",
    label: `金口诀 · 地分${difen || "—"} 月将${yuejiang || "—"}`,
    highlightText: "金口诀",
  };
  const prompt = [
    `请结合当前大六壬金口诀课传，为我详解此课吉凶应期与决断建议：`,
    `地分 ${difen || "—"}、月将 ${yuejiang || "—"}、占时 ${zhanshi || "—"}`,
    xunKong ? `、旬空 ${xunKong}` : "",
    siDaKong ? `、四大空亡 ${siDaKong}` : "",
    yongLabel ? `、用神 ${yongLabel}` : "",
    rowSummary ? `\n四位课传：${rowSummary}` : "",
    conclusionText ? `\n课盘摘录：\n${conclusionText.slice(0, 1200)}` : "",
  ].join("");
  return {
    label: `金口诀 · 地分${difen || "—"} 月将${yuejiang || "—"}`,
    prompt,
    technique: "jinkou",
    anchor: `金口课传 ${difen || ""}${yuejiang || ""}${zhanshi || ""}`.trim(),
    anchorRef,
    chart: (sourceChart as Chart | null | undefined) ?? null,
  };
}
