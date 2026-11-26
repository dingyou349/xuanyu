import { DIRECT_TRUE_TIME_OPTIONS } from "../components/time/civilTimeOptions";
import { Button } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../components/result/TechniqueQuickFunctions";
import { chartZoneCurrentCivil } from "./astroOriginalRadixParams";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { object, literal } from "../utils/resultValue";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { canonicalSourceValue, sourceSignature } from "../ai/sourceIdentity";
import { calculateChartNative } from "../platform/tauriBridge";
import { buildJinKouData, normalizeKinjinkouData, resolveDiFenBySource, JINKOU_HEZHAN_FOCUS, JINKOU_HEZHAN_TIME } from "../platform/jinkou/JinKouCalc.js";
import { XQInput, XQSelect, XQSideSection } from "../components/xq-ui";
import { JinKouInfoDeck } from "./jinkou/JinKouInfoDeck";
import { JinKouPan } from "./jinkou/JinKouPan";
import { JinKouBirthSection, readJinKouBirth, type JinKouBirth } from "./jinkou/JinKouBirthSection";
import { astroYear } from "../platform/calendar/civilCalendar";
import { buildJinKouRunYear } from "../platform/jinkou/runYear";
import { GanZiWuXing } from "../platform/liureng/LRConst.js";
import { buildJinKouSnapshotText } from "../ai/original/mantic/jinkouSnapshot";
import { ResultShell } from "./result-shell/ResultShell";
import { notFetched } from "./degradeCopy";
import { LiuYaoTimePlace, liuyaoCoordinate, type LiuYaoTimePlaceValue } from "./liuyao/LiuYaoTimePlace";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../platform/yizhangjing/dayBoundary.js";
import { readGlobalSettings } from "../shell/globalSettings";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../pages/home/useCompactViewport";

interface JinKouBoardProps {
  result: Record<string, unknown>;
  /**
   * 起课参数（date/time/zone/guirengType/gender/runyear/wuxing…）；缺省时回落到 result.params/result.fields。
   * 类型放宽为 unknown：调用方可能传 `chart.params`（Params 类型）等不同形状，由映射层取所需字段。
   */
  chartParams?: unknown;
  sourceChart?: unknown;
  onRecalculate?: (params: Record<string, unknown>) => void;
  calculating?: boolean;
  onSave?: () => void;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}

const BRANCHES = Array.from("子丑寅卯辰巳午未申酉戌亥");
type JinkouDraft = {
  place: LiuYaoTimePlaceValue;
  difen: string;
  yuejiang: string;
  zhanshi: string;
  timeBasis: "direct" | "trueSolar";
  after23NewDay: boolean;
  lateZiHourUseNextDay: boolean;
};

function jinkouDraft(chartParams: unknown, result: Record<string, unknown>): JinkouDraft {
  const params = object(chartParams);
  const options = object(params.options);
  const global = readGlobalSettings();
  const branch = (value: unknown, fallback: string) =>
    value === "auto" || (typeof value === "string" && BRANCHES.includes(value)) ? String(value) : fallback;
  const bit = (value: unknown, fallback: boolean) =>
    value === true || value === 1 || value === "1" ? true : value === false || value === 0 || value === "0" ? false : fallback;
  return {
    place: {
      date: String(params.date || ""), time: String(params.time || ""), zone: String(params.zone || ""),
      latitude: liuyaoCoordinate(params.latitude ?? params.lat, "latitude"),
      longitude: liuyaoCoordinate(params.longitude ?? params.lon, "longitude"),
      cityName: String(params.cityName || params.place || ""),
    },
    difen: branch(options.difen, branch(result.difen, "auto")),
    yuejiang: branch(options.yuejiang, "auto"),
    zhanshi: branch(options.zhanshi, "auto"),
    timeBasis: options.timeBasis === "trueSolar" ? "trueSolar" : "direct",
    after23NewDay: bit(options.after23NewDay, dayBoundaryToAfter23NewDay(global.dayBoundary) === 1),
    lateZiHourUseNextDay: bit(options.lateZiHourUseNextDay, lateZiHourModeToBit(global.lateZiHourMode) === 1),
  };
}

type Schools = { schoolYueJiang: string; schoolGuiTable: string; schoolGuiPan: string; panShi: string; soilChangSheng: string };
const SCHOOL_CHOICES: { key: keyof Schools; label: string; choices: [string, string][] }[] = [
  { key: "schoolYueJiang", label: "月将换将", choices: [["zhongqi", "中气换将"], ["jiaojie", "交节即换"]] },
  { key: "schoolGuiTable", label: "贵人昼夜表", choices: [["shiwu", "实务派"], ["liuren", "六壬古法"]] },
  { key: "schoolGuiPan", label: "起贵神盘", choices: [["di", "地盘法"], ["tian", "天盘法"]] },
  { key: "panShi", label: "盘式", choices: [["yang", "传统阳盘"], ["yin", "阴盘·旺衰"]] },
  { key: "soilChangSheng", label: "土长生", choices: [["shen", "水土同宫·申"], ["yin", "火土同宫·寅"]] },
];
const DEFAULT_SCHOOLS: Schools = { schoolYueJiang: "zhongqi", schoolGuiTable: "shiwu", schoolGuiPan: "di", panShi: "yang", soilChangSheng: "shen" };
const SCHOOL_SETTINGS_KEY = "horosa.jinkou.settings.v1";
function schoolsFrom(params: unknown): Schools {
  const options = object(object(params).options);
  let saved: Record<string, unknown> = {};
  try { saved = object(JSON.parse(localStorage.getItem(SCHOOL_SETTINGS_KEY) || "{}")); } catch { /* storage can be unavailable */ }
  const next = { ...DEFAULT_SCHOOLS };
  for (const { key, choices } of SCHOOL_CHOICES) {
    const value = options[key] ?? saved[key];
    if (typeof value === "string" && choices.some(([choice]) => choice === value)) next[key] = value;
  }
  return next;
}
function saveSchools(schools: Schools) {
  try {
    const prior = object(JSON.parse(localStorage.getItem(SCHOOL_SETTINGS_KEY) || "{}"));
    localStorage.setItem(SCHOOL_SETTINGS_KEY, JSON.stringify({ ...prior, ...schools }));
  } catch { /* the selected settings still apply in this session */ }
}
function schoolDefaults(schools: Schools) {
  return SCHOOL_CHOICES.every(({ key }) => schools[key] === DEFAULT_SCHOOLS[key]);
}

type ContextState = { key: string; status: "loading" | "error" | "ready"; liureng?: any; astroChart?: any; isDiurnal?: boolean | null; error?: string };
type TopicSettings = { topicKey: string; askKey: string; timeScope: string; shiJianKind: string };
const TOPIC_OPTIONS = [
  { value: "", label: "不用" }, { value: "yunyu", label: "测孕育" }, { value: "xuntiangang", label: "寻天罡 · 失物" },
  { value: "jiazhai", label: "测家宅" }, { value: "guijian", label: "测贵贱" }, { value: "banzhi", label: "测瘢痣" },
  { value: "dajing", label: "测打井" }, { value: "fujiashi", label: "复加时 · 十二方位" },
];
const DI_FEN_SOURCES = ["zhi", "number", "stroke", "color", "shengxiao", "book"];
function topicSettingsFrom(params: unknown): TopicSettings {
  const options = object(object(params).options);
  return {
    topicKey: TOPIC_OPTIONS.some(option => option.value === options.topicKey) ? String(options.topicKey) : "",
    askKey: typeof options.askKey === "string" && Object.hasOwn(JINKOU_HEZHAN_FOCUS, options.askKey) ? options.askKey : "",
    timeScope: typeof options.timeScope === "string" && Object.hasOwn(JINKOU_HEZHAN_TIME, options.timeScope) ? options.timeScope : "default",
    shiJianKind: ["year", "month", "day"].includes(String(options.shiJianKind)) ? String(options.shiJianKind) : "",
  };
}
const INFO_TABS = ["overview", "gods", "analysis", "aux", "topic", "ref"] as const;
type InfoTab = typeof INFO_TABS[number];
function infoTabFrom(params: unknown): InfoTab {
  const tab = object(object(params).options).jinkouInfoTab;
  return typeof tab === "string" && INFO_TABS.includes(tab as InfoTab) ? tab as InfoTab : "overview";
}
type BirthContext = { sourceKey: string; birthKey: string; status: "loading" | "ready" | "error"; yearGanZi?: string; error?: string };

export function JinKouBoard({ result, chartParams, sourceChart, onRecalculate, calculating = false, onSave, onWorkspaceOptionsChange }: JinKouBoardProps): ReactNode {
  const phone = useCompactViewport("(max-width: 767px)");
  const [zoomed, setZoomed] = useState(false);
  const sourceKey = sourceChart ? sourceSignature(sourceChart) : canonicalSourceValue({ chartParams, ganzhi: result.ganzhi });
  const [draft, setDraft] = useState<JinkouDraft>(() => jinkouDraft(chartParams, result));
  const [schools, setSchools] = useState<Schools>(() => schoolsFrom(chartParams));
  const [draftError, setDraftError] = useState("");
  const [wuxingChoice, setWuxingChoice] = useState(() => String(object(object(chartParams).options).wuxingChoice || "auto"));
  const [diFenSource, setDiFenSource] = useState(() => {
    const value = String(object(object(chartParams).options).diFenSource || "zhi");
    return DI_FEN_SOURCES.includes(value) ? value : "zhi";
  });
  const [diFenInput, setDiFenInput] = useState(() => String(object(object(chartParams).options).diFenInput || ""));
  const [topic, setTopic] = useState<TopicSettings>(() => topicSettingsFrom(chartParams));
  const [infoTab, setInfoTab] = useState<InfoTab>(() => infoTabFrom(chartParams));
  const [birth, setBirth] = useState<JinKouBirth | null>(() => readJinKouBirth(object(object(chartParams).options).jinkouBirth));
  const [birthContext, setBirthContext] = useState<BirthContext | null>(null);
  const [birthRetry, setBirthRetry] = useState(0);
  const [context, setContext] = useState<ContextState | null>(null);
  const [contextRetry, setContextRetry] = useState(0);
  const initialDraft = useMemo(() => jinkouDraft(chartParams, result), [sourceKey]);
  useEffect(() => {
    setDraft(jinkouDraft(chartParams, result));
    setSchools(schoolsFrom(chartParams));
    setWuxingChoice(String(object(object(chartParams).options).wuxingChoice || "auto"));
    const options = object(object(chartParams).options);
    const source = String(options.diFenSource || "zhi");
    setDiFenSource(DI_FEN_SOURCES.includes(source) ? source : "zhi");
    setDiFenInput(String(options.diFenInput || ""));
    setTopic(topicSettingsFrom(chartParams));
    setInfoTab(infoTabFrom(chartParams));
    setBirth(readJinKouBirth(options.jinkouBirth));
    setDraftError("");
  }, [sourceKey]);

  useEffect(() => {
    let current = true;
    const params = object(chartParams);
    const latitude = liuyaoCoordinate(params.latitude ?? params.lat, "latitude");
    const longitude = liuyaoCoordinate(params.longitude ?? params.lon, "longitude");
    setContext({ key: sourceKey, status: "loading" });
    if (!params.date || !params.time || !params.zone || latitude === undefined || longitude === undefined) {
      setContext({ key: sourceKey, status: "error", error: "当前课缺少完整时地，无法取得同课六壬数据。" });
      return () => { current = false; };
    }
    const opts = object(params.options);
    const basis = { ...params, latitude, longitude, lat: latitude, lon: longitude };
    const godsParams = { ...basis, options: {
      timeAlg: opts.timeBasis === "trueSolar" ? 0 : 1,
      after23NewDay: initialDraft.after23NewDay, lateZiHourUseNextDay: initialDraft.lateZiHourUseNextDay,
    } };
    // The same event is used for the six-ren calendar and for the real horizon.
    // The latter is optional: the reference falls back to a labelled branch rule.
    Promise.allSettled([
      calculateChartNative<any>({ kind: "liureng-gods", name: "金口诀同课", params: godsParams }),
      calculateChartNative<any>({ kind: "astrology", name: "金口诀同课", params: basis, fullAstrology: true }),
    ]).then(([gods, astro]) => {
      if (!current) return;
      if (gods.status === "rejected") throw gods.reason;
      const liureng = gods.value?.result?.liureng;
      if (!liureng?.nongli?.dayGanZi || !BRANCHES.some(branch => String(liureng?.nongli?.time || "").includes(branch)))
        throw Error("同课六壬数据缺少日柱或时柱。");
      const astroChart = astro.status === "fulfilled" ? astro.value?.result?.chart : null;
      const diurnal = astroChart?.isDiurnal;
      setContext({ key: sourceKey, status: "ready", liureng, astroChart,
        isDiurnal: typeof diurnal === "boolean" ? diurnal : null });
    }).catch(cause => {
      if (current) setContext({ key: sourceKey, status: "error", error: cause instanceof Error ? cause.message : String(cause) });
    });
    return () => { current = false; };
  }, [sourceKey, contextRetry]);

  const birthKey = birth ? canonicalSourceValue(birth) : "";
  useEffect(() => {
    if (!birth || !birthKey) { setBirthContext(null); return; }
    let current = true;
    setBirthContext({ sourceKey, birthKey, status: "loading" });
    calculateChartNative<any>({ kind: "liureng-gods", name: "金口诀问测人", params: {
      date: birth.date, time: birth.time, zone: birth.zone, latitude: birth.latitude, longitude: birth.longitude,
      gender: birth.gender === "female" ? "female" : "male",
      options: { after23NewDay: birth.after23NewDay, lateZiHourUseNextDay: birth.lateZiHourUseNextDay },
    } }).then(response => {
      if (!current) return;
      const liureng = response?.result?.liureng;
      const raw = String(liureng?.fourColumns?.year?.ganzi || liureng?.nongli?.yearGanZi || liureng?.nongli?.yearJieqi || liureng?.nongli?.year || "");
      const ganzi = raw.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0];
      if (!ganzi) throw new Error("未返回问测人的生年干支。");
      setBirthContext({ sourceKey, birthKey, status: "ready", yearGanZi: ganzi });
    }).catch(cause => {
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
  const benMing = birthGanZi && BRANCHES.includes(birthGanZi.charAt(1)) ? birthGanZi.charAt(1) : "";
  const currentContext = context?.key === sourceKey ? context : null;
  const eventLiureng = currentContext?.liureng;
  const eventGanZi = eventLiureng?.fourColumns?.year?.ganzi || eventLiureng?.nongli?.yearGanZi ||
    eventLiureng?.nongli?.yearJieqi || eventLiureng?.nongli?.year;
  const runyear = birth && eventYear && birthYear ? buildJinKouRunYear({
    birthYear: astroYear(Number(birthYear[1])), eventYear: astroYear(Number(eventYear[1])),
    birthGanZi, eventGanZi, gender: birth.gender,
  }) : null;
  const calculated = useMemo(() => {
    if (currentContext?.status !== "ready") return null;
    const liureng = currentContext.liureng;
    const wuxing = "金木水火土".includes(wuxingChoice) && wuxingChoice.length === 1 ? wuxingChoice : GanZiWuXing[String(liureng.nongli.dayGanZi).charAt(0)] || "土";
    // Automatic 地分 follows the same calendar hour branch as the six-ren
    // reading, independently of a manually overridden 占时.
    const courseHour = Array.from(String(liureng.nongli.time)).find(branch => BRANCHES.includes(branch));
    const diFen = initialDraft.difen === "auto" ? courseHour : initialDraft.difen;
    const local = buildJinKouData(liureng, {
      ...schools, diFen, yueJiang: initialDraft.yuejiang, zhanShi: initialDraft.zhanshi,
      guirengType: 0, isDiurnal: currentContext.isDiurnal, wuxing, ...topic,
      benMing, birthGanZi, gender: birth?.gender === "female" ? 0 : birth?.gender === "male" ? 1 : -1, age: xuSui,
    });
    const panDay = object(result.ganzhi).day;
    const lrDay = liureng.nongli.dayGanZi;
    const dayAligned = !panDay || !lrDay || String(panDay) === String(lrDay);
    const diFenAligned = !result.difen || !diFen || String(result.difen) === diFen;
    const display = schoolDefaults(schools) && dayAligned && diFenAligned ? normalizeKinjinkouData(result, local) : local;
    if (!dayAligned) display.daySourceNote = `换日处两种算法的日柱不同，当前按同课六壬的${lrDay}日统一推算。`;
    else if (!diFenAligned) display.daySourceNote = `两种算法的时支不同，当前按同课六壬的${diFen}时支确定自动地分。`;
    return { data: display, liureng, wuxing };
  }, [currentContext, result, schools, initialDraft, wuxingChoice, topic, benMing, birthGanZi, birth?.gender, xuSui]);

  const readyToDisplay = Boolean(calculated || schoolDefaults(schools));
  const data = calculated?.data;
  const storedYongYao = readyToDisplay && !data ? object(result.yongYao) : {};
  const rows: any[] = data?.rows || (readyToDisplay && Array.isArray(result.rows) ? result.rows : []);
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
    if (![p.date, p.time, p.zone].every(value => String(value ?? "").trim())) return "";
    if (calculated) {
      // The source chart's profile is not necessarily the questioner.
      const gender = birth?.gender === "female" ? 0 : birth?.gender === "male" ? 1 : -1;
      return String(buildJinKouSnapshotText({ ...p, lat: p.latitude ?? p.lat, lon: p.longitude ?? p.lon },
        calculated.liureng, runyear, calculated.data, calculated.wuxing, 0, gender) || "");
    }
    // Backend rows remain usable while supplemental details load, but do not
    // synthesize a second set of four pillars or a school-dependent reading.
    const value = (item: unknown) => typeof item === "string" || typeof item === "number" ? String(item).trim() : "";
    const columns = object(result.ganzhi);
    const pillars = [columns.year, columns.month, columns.day, columns.time].map(value);
    const yong = object(result.yongYao);
    const lines = rows.map((item: unknown) => { const row = object(item); return [row.label, row.ganZhi || row.content,
      row.shenjiang, row.element || row.elem, row.power, row.nayin].map(value).filter(Boolean).join(" · "); }).filter(Boolean);
    return lines.length ? [`【金口诀 · 四位格局】`, `起课：${value(p.date)} ${value(p.time)} ${value(p.zone)}`,
      ...(pillars.some(Boolean) ? [`四柱：${pillars.map(item => item || "未提供").join(" ")}`] : []),
      `地分：${difen}；月将：${yuejiang}；占时：${zhanshi}`, ...lines,
      ...(value(yong.label) ? [`用神：${value(yong.label)}${value(yong.reason) ? `（${value(yong.reason)}）` : ""}`] : []),
      "同课补充数据尚未取得，本快照只包含已返回的盘面字段。"].join("\n") : "";
  }, [calculated, readyToDisplay, rows, chartParams, difen, yuejiang, zhanshi, runyear?.year, runyear?.age, birthGanZi, birth?.gender]);
  const changed = JSON.stringify(draft) !== JSON.stringify(initialDraft);
  const syncOptions = (patch: Record<string, string | number | boolean>) => onWorkspaceOptionsChange?.({
    ...schools, wuxingChoice, ...topic, diFenSource, diFenInput, jinkouInfoTab: infoTab,
    jinkouBirth: birth ? JSON.stringify(birth) : "", ...patch,
  });
  const changeSchool = (key: keyof Schools, value: string) => {
    const next = { ...schools, [key]: value };
    setSchools(next); saveSchools(next); syncOptions(next);
  };
  const changeTopic = (key: keyof TopicSettings, value: string) => {
    setTopic(current => ({ ...current, [key]: value })); syncOptions({ [key]: value });
  };
  const cast = (place = draft.place) => {
    const latitude = liuyaoCoordinate(place.latitude, "latitude");
    const longitude = liuyaoCoordinate(place.longitude, "longitude");
    if (!place.date || !place.time || !place.zone || latitude === undefined || longitude === undefined) {
      setDraftError("请先选择完整的起课时间、时区和地点。"); return;
    }
    const derivedDiFen = diFenSource === "zhi" ? draft.difen : resolveDiFenBySource(diFenSource, diFenInput);
    if (!derivedDiFen) { setDraftError("请填写有效的地分取法输入。"); return; }
    setDraftError("");
    onRecalculate?.({
      ...object(chartParams), technique: "jinkou", ...place, latitude, longitude,
      options: { ...object(object(chartParams).options), ...schools, wuxingChoice, ...topic, diFenSource, diFenInput,
        jinkouBirth: birth ? JSON.stringify(birth) : "", jinkouInfoTab: infoTab, difen: derivedDiFen, yuejiang: draft.yuejiang,
        zhanshi: draft.zhanshi, timeBasis: draft.timeBasis, after23NewDay: draft.after23NewDay,
        lateZiHourUseNextDay: draft.lateZiHourUseNextDay },
    });
  };

  const nowCast = () => {
    try {
      const place = { ...draft.place, ...chartZoneCurrentCivil(new Date(), draft.place.zone) };
      setDraft(current => ({ ...current, place })); cast(place);
    } catch { setDraftError("时区无效，无法取此刻。请检查时区后重试。"); }
  };

  useEffect(() => {
    invalidateTechniqueSnapshot("jinkou");
    if (!conclusionText) return;
    saveTechniqueSnapshot("jinkou", conclusionText, { tab: "四位格局", ...(sourceKey ? { sourceSignature: sourceKey } : {}) });
  }, [conclusionText, sourceKey]);

  return (
    <ResultShell
      kind="jinkou"
      rootClassName="result-block jinkou-section xy-workbench-frame"
      tools={false}
      state={{ empty: !result, emptyText: notFetched("金口四位格局结果") }}
    >
      <TechniqueQuickFunctions kind="jinkou" label="金口诀" save hasResult={Boolean(conclusionText) && !changed && !calculating}
        onSave={onSave} actions={[
          { label: "起课", onClick: () => cast(), disabled: !onRecalculate || calculating },
          { label: "此刻起课", onClick: nowCast, disabled: !onRecalculate || calculating },
        ]} />
      <ResponsiveWorkbench desktopColumns="standard" desktopFill title="金口诀" className="jinkou-workspace" overlayClassName="jinkou-mobile-overlay"
        settings={<aside data-workbench-settings="" className="jinkou-rail" aria-label="金口参数">
          <h3 className="jinkou-column-title">金口诀设置</h3>
          {onRecalculate && <fieldset className="jinkou-input-group" aria-label="金口诀起课设置">
            <LiuYaoTimePlace label="金口诀" value={draft.place} referenceView heading="起课时间与地点" onApply={place => cast(place)}
              onChange={(place, action) => {
                setDraft(current => ({ ...current, place })); setDraftError("");
                if (action === "quick" || action === "step" || action === "now" || action === "location" || action === "confirm") cast(place);
              }}
              className="jinkou-card jinkou-time-place" />
            <fieldset disabled={calculating} className="jinkou-input-group">
            <XQSideSection title="流派 / 盘法" storageKey="jinkou.schools">
              <div className="jinkou-controls">
              {SCHOOL_CHOICES.map(({ key, label, choices }) => <XQSelect key={key} label={label} ariaLabel={`金口诀${label}`}
                value={schools[key]} onChange={value => changeSchool(key, value)}
                options={choices.map(([value, text]) => ({ value, label: text }))} />)}
              </div>
            </XQSideSection>
            <XQSideSection title="地分与课式" storageKey="jinkou.course">
              <div className="jinkou-controls">
              {([ ["difen", "地分"], ["yuejiang", "月将"], ["zhanshi", "占时"] ] as const).map(([key, label]) =>
                <XQSelect key={key} label={label} ariaLabel={`金口诀${label}`} value={draft[key]}
                  onChange={value => setDraft(current => ({ ...current, [key]: value }))}
                  options={[{ value: "auto", label: key === "difen" ? "自动（按占时支）" : "自动" },
                    ...BRANCHES.map(branch => ({ value: branch, label: branch }))]} />)}
              <XQSelect label="时间基准" ariaLabel="金口诀时间基准" value={draft.timeBasis}
                onChange={value => setDraft(current => ({ ...current, timeBasis: value as JinkouDraft["timeBasis"] }))}
                options={DIRECT_TRUE_TIME_OPTIONS} />
              <XQSelect label="日界" ariaLabel="金口诀日界" value={draft.after23NewDay ? "1" : "0"}
                onChange={value => setDraft(current => ({ ...current, after23NewDay: value === "1" }))}
                options={[{ value: "1", label: "23 时换日" }, { value: "0", label: "0 时换日" }]} />
              <XQSelect label="晚子时起干" ariaLabel="金口诀晚子时起干" value={draft.lateZiHourUseNextDay ? "1" : "0"}
                onChange={value => setDraft(current => ({ ...current, lateZiHourUseNextDay: value === "1" }))}
                options={[{ value: "1", label: "次日干" }, { value: "0", label: "当日干" }]} />
              <XQSelect label="十二长生五行" ariaLabel="金口诀十二长生五行" value={wuxingChoice}
                onChange={value => { setWuxingChoice(value); syncOptions({ wuxingChoice: value }); }}
                options={[{ value: "auto", label: "自动（随日干五行）" }, ...Array.from("金木水火土", value => ({ value, label: value }))]} />
              <XQSelect label="地分取法" ariaLabel="金口诀地分取法" value={diFenSource} onChange={value => { setDiFenSource(value); syncOptions({ diFenSource: value }); }}
                options={[{ value: "zhi", label: "直接选支" }, { value: "number", label: "报数" },
                  { value: "stroke", label: "笔画" }, { value: "color", label: "颜色" },
                  { value: "shengxiao", label: "属相" }, { value: "book", label: "翻书页数" }]} />
              {diFenSource !== "zhi" && <label>取法输入<XQInput aria-label="金口诀取法输入" value={diFenInput}
                placeholder={diFenSource === "color" ? "如 青/红/白" : diFenSource === "shengxiao" ? "如 兔" : "如 27"}
                onChange={event => { const value = event.target.value; setDiFenInput(value); syncOptions({ diFenInput: value });
                  const branch = resolveDiFenBySource(diFenSource, value);
                  if (branch) setDraft(current => ({ ...current, difen: branch })); }} /></label>}
              {changed && <p className="jinkou-draft-note">参数已变更，当前显示上一课。</p>}
              {draftError && <p role="alert">{draftError}</p>}
              </div>
            </XQSideSection>
            <XQSideSection title="专题起式" storageKey="jinkou.topic">
              <div className="jinkou-topic-controls">
                <XQSelect label="专题" value={topic.topicKey} onChange={value => changeTopic("topicKey", value)} options={TOPIC_OPTIONS} />
                <XQSelect label="所问类别" value={topic.askKey} onChange={value => changeTopic("askKey", value)} options={[
                  { value: "", label: "未限定" }, ...Object.entries(JINKOU_HEZHAN_FOCUS as Record<string, { label: string }>).map(([value, item]) => ({ value, label: item.label })),
                ]} />
                <XQSelect label="问事时段" value={topic.timeScope} onChange={value => changeTopic("timeScope", value)} options={
                  Object.entries(JINKOU_HEZHAN_TIME as Record<string, { label: string }>).map(([value, item]) => ({ value, label: item.label }))} />
                <XQSelect label="测年月日" value={topic.shiJianKind} onChange={value => changeTopic("shiJianKind", value)} options={[
                  { value: "", label: "不用" }, { value: "year", label: "测一年" }, { value: "month", label: "测一月" }, { value: "day", label: "测一日" },
                ]} />
              </div>
              <p className="jinkou-draft-note">{birthGanZi ? `问测人生年 ${birthGanZi}，本命 ${benMing || "—"}，虚岁 ${xuSui ?? "—"}。` : "本命属相和虚岁由确认的问测人出生资料派生。"}</p>
              {currentBirth?.status === "loading" && <p role="status">正在取得问测人生年干支…</p>}
              {currentBirth?.status === "error" && <p role="alert">{currentBirth.error} <Button size="sm" onClick={() => setBirthRetry(value => value + 1)} variant="outline" type="button">重试</Button></p>}
              {ageDifference !== null && ageDifference < 0 && <p role="alert">出生年份晚于起课年份，请检查出生资料。</p>}
            </XQSideSection>
            <JinKouBirthSection key={sourceKey} value={birth} defaultPlace={draft.place}
              defaultBoundary={{ after23NewDay: draft.after23NewDay, lateZiHourUseNextDay: draft.lateZiHourUseNextDay }} onConfirm={value => {
              setBirth(value); syncOptions({ jinkouBirth: value ? JSON.stringify(value) : "" });
            }} />
            <div className="jinkou-actions"><Button variant="default" disabled={calculating} onClick={() => cast()} type="button">{calculating ? "起课中…" : "起课"}</Button>
              {onSave && <Button disabled={calculating || changed} onClick={onSave} variant="outline" type="button">保存</Button>}</div>
            </fieldset>
          </fieldset>}
        </aside>}

        stage={<main className="jinkou-stage" aria-label="金口排盘舞台">
          {phone && <div className="jinkou-stage-actions"><Button size="sm" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)} variant="outline" type="button">{zoomed ? "适合屏幕" : "放大盘面"}</Button></div>}
          {currentContext?.status === "loading" && <p role="status">正在读取同课六壬数据…</p>}
          {currentContext?.status === "error" && <p role="alert">{currentContext.error} <Button size="sm" onClick={() => setContextRetry(value => value + 1)} variant="outline" type="button">重试同课数据</Button></p>}
          {typeof storedYongYao.label === "string" && storedYongYao.label.trim() && (
            <p data-testid="jinkou-yongyao">用神：{storedYongYao.label}{storedYongYao.reason ? `（${literal(storedYongYao.reason)}）` : ""}</p>
          )}
          {data?.daySourceNote && <p role="note">{data.daySourceNote}</p>}
          {data?.dayBasis === "branch" && <p role="note">昼夜按时支粗判；真实地平数据未取到。</p>}
          <div className={`jinkou-chart-viewport${zoomed && phone ? " is-zoomed" : ""}`}>
            <JinKouPan data={data} liureng={currentContext?.liureng} astroChart={currentContext?.astroChart} rows={rows} difen={difen} yuejiang={yuejiang}
              zhanshi={zhanshi} xunKong={xunKong} siDaKong={siDaKong} runyear={runyear} birthGender={birth?.gender} />
          </div>
        </main>}

        details={<aside className="jinkou-deck" aria-label="金口诀信息">
          <h3 className="jinkou-column-title">金口诀信息</h3>
          <JinKouInfoDeck data={data} liureng={currentContext?.liureng} params={object(chartParams)}
            wuxing={calculated?.wuxing || ""} birthGanZi={birthGanZi} birthGender={birth?.gender} xuSui={xuSui} runyear={runyear}
            activeKey={infoTab} onTabChange={value => {
              if (!INFO_TABS.includes(value as InfoTab)) return;
              setInfoTab(value as InfoTab); syncOptions({ jinkouInfoTab: value });
            }} />
        </aside>}
      />
    </ResultShell>
  );
}
