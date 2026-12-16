import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Chart } from "../../types";
import { CheckboxField, FieldSelect, SidebarSection } from "../../components/shared";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildCetianPlainModel } from "../mingother/mingOtherPlainInsights";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { deriveShuSuanLocalCalendar } from "../shusuan/shusuanLocalCalendar";
import {
  cetianPalaceRelation,
  cetianSanfangSizheng,
  type CetianAux,
  type CetianBianyaoKey,
  type CetianClassicChapter,
  type CetianClassicsState,
  type CetianDuanjueRow,
  type CetianFullChart,
  type CetianLiunian,
  type CetianPalace,
  type CetianSettings,
  type CetianShenshaKey,
} from "./cetianTypes";
import { invokeCnyibuNativeResult } from "../cnyibuNativeRpc";
import { cetianXiu } from "./cetianXiu";
import { CETIAN_SETTINGS_EVENT, CETIAN_SETTINGS_KEY } from "../../ai/cetianMountSnapshot";
import "../shared/palace-workbench.css";

const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const GRID_BRANCHES = [5, 6, 7, 8, 4, 9, 3, 10, 2, 1, 0, 11];
const GRID_POSITIONS = ["1 / 1", "1 / 2", "1 / 3", "1 / 4", "2 / 1", "2 / 4", "3 / 1", "3 / 4", "4 / 1", "4 / 2", "4 / 3", "4 / 4"];
const STORE = CETIAN_SETTINGS_KEY;
const currentYear = new Date().getFullYear();
const yearOptions = Array.from({ length: 241 }, (_, i) => ({ value: currentYear - 120 + i, label: `${currentYear - 120 + i}年` }));
const bookToggles = [["cetianShowBrightness", "庙旺标注"], ["cetianShowLiunian", "流年飞星"], ["cetianShowShensha", "神煞四表"], ["cetianShowZaYao", "杂曜"], ["cetianShowDuanjue", "断诀"], ["cetianShowXiu", "廿八宿"], ["cetianShowBianyao", "十干变曜"], ["cetianShowSolarTerm", "节气"]] as const;
const originalToggles = [["cetianShowBrightness", "庙旺标注"], ["cetianShowWuXingJu", "五行局"], ["cetianShowSihua", "四化"], ["cetianShowFlying", "飞星格局"], ["cetianShowSolarTerm", "节气"]] as const;

type Settings = CetianSettings;
type StringSettingKey =
  | "cetianGender" | "cetianMethod" | "cetianLunarMode" | "cetianStarOrder"
  | "cetianBrightnessSchool" | "cetianShenGongMode" | "cetianDaxianMode"
  | "cetianTianluoMode" | "cetianPalaceNameMode" | "cetianLiunianQishaMode"
  | "cetianCenterContent";
type BoolSettingKey = (typeof bookToggles)[number][0] | (typeof originalToggles)[number][0];

const stringChoices: { [K in StringSettingKey]: readonly Settings[K][] } = {
  cetianGender: ["male", "female"], cetianMethod: ["book", "kentang"], cetianLunarMode: ["sxtwl", "classic"], cetianStarOrder: ["reverse", "forward"],
  cetianBrightnessSchool: ["yiyu", "quanji"], cetianShenGongMode: ["yizheng", "literal"], cetianDaxianMode: ["yiyu", "legacy"],
  cetianTianluoMode: ["benshu", "zhongtian"], cetianPalaceNameMode: ["common", "monk"], cetianLiunianQishaMode: ["shengshi", "suishu"],
  cetianCenterContent: ["clean", "bazi", "full"],
};
const SHENSHA_SECTIONS: readonly [CetianShenshaKey, string][] = [
  ["suiqian", "神煞·岁前"], ["suihou", "神煞·岁后"], ["niangan_benming", "神煞·本命年干"],
  ["niangan_liunian", "神煞·流年年干"], ["yuesha", "神煞·月煞"],
];
const BIANYAO_KEYS: readonly CetianBianyaoKey[] = ["benming", "liunian"];
const defaults = (gender: unknown): Settings => ({
  cetianGender: ["female", "女", "0", 0].includes(gender as never) ? "female" : "male", cetianMethod: "book", cetianLunarMode: "sxtwl", cetianStarOrder: "reverse",
  cetianBrightnessSchool: "yiyu", cetianShenGongMode: "yizheng", cetianDaxianMode: "yiyu", cetianTianluoMode: "benshu",
  cetianPalaceNameMode: "common", cetianLiunianQishaMode: "shengshi", cetianLiunianYear: currentYear, cetianCenterContent: "bazi",
  cetianShowBrightness: true, cetianShowLiunian: true, cetianShowShensha: true, cetianShowZaYao: true, cetianShowDuanjue: true,
  cetianShowXiu: true, cetianShowBianyao: true, cetianShowSolarTerm: true, cetianShowWuXingJu: true, cetianShowSihua: true, cetianShowFlying: true,
});
function assignStringChoice<K extends StringSettingKey>(target: Settings, key: K, raw: unknown) {
  const allowed = stringChoices[key] as readonly string[];
  if (typeof raw === "string" && allowed.includes(raw)) target[key] = raw as Settings[K];
}
function assignBoolChoice<K extends BoolSettingKey>(target: Settings, key: K, raw: unknown) {
  if (typeof raw === "boolean") target[key] = raw;
  else if (raw === 0 || raw === 1) target[key] = Boolean(raw);
}
function readSettings(chart: Chart): Settings {
  const own: Record<string, unknown> = chart.params?.options || {};
  let saved: Record<string, unknown> = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { /* use defaults */ }
  const source = Object.keys(own).some(key => key.startsWith("cetian")) ? own : saved;
  const next = defaults(chart.params?.gender);
  for (const key of Object.keys(stringChoices) as StringSettingKey[]) {
    assignStringChoice(next, key, source[key]);
  }
  for (const [key] of [...bookToggles, ...originalToggles]) {
    assignBoolChoice(next, key, source[key]);
  }
  const year = Number(source.cetianLiunianYear);
  if (Number.isInteger(year) && year >= currentYear - 120 && year <= currentYear + 120) next.cetianLiunianYear = year;
  return next;
}
function placeFromChart(chart: Chart): TimePlaceValue {
  const p = chart.params || {} as Chart["params"];
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""),
    latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"), longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"),
    cityName: String(p.cityName || p.place || "") };
}
const branch = (index: number | undefined) => index == null ? "—" : BRANCHES[((index % 12) + 12) % 12] || "—";
const entriesAt = (map: Record<string, number> | undefined, index: number) => Object.entries(map || {}).filter(([, b]) => b === index).map(([name]) => name);
function annualAt(annual: CetianLiunian | undefined, index: number): string[] {
  if (!annual) return [];
  const result = [...entriesAt(annual.zhuxu, index), ...entriesAt(annual.qisha, index)];
  if (annual.feiku === index) result.push("飛哭");
  if (annual.xiaoku === index) result.push("小哭");
  return result;
}

async function loadAux(chart: CetianFullChart, settings: Settings): Promise<{ data: CetianAux; errors: string[] }> {
  const year = settings.cetianLiunianYear;
  const lyBranch = ((year - 4) % 12 + 12) % 12, lyStem = ((year - 4) % 10 + 10) % 10;
  const common = { year_stem: chart.lunar_year_stem, year_branch: chart.lunar_year_branch, lunar_month: chart.lunar_month, lunar_day: chart.lunar_day,
    hour_branch: chart.hour_branch, ming_gong_branch: chart.ming_gong_branch, shen_gong_branch: chart.shen_gong_branch, palaces: chart.palaces };
  const isShun = (chart.yin_yang === "陽" && chart.gender === "男") || (chart.yin_yang === "陰" && chart.gender === "女");
  const startBranch = chart.daxian_mode === "legacy" ? (isShun ? chart.ming_gong_branch : chart.shen_gong_branch)
    : (chart.yin_yang === "陽" ? chart.ming_gong_branch : chart.shen_gong_branch);
  const calls: [keyof CetianAux, string, Record<string, unknown>][] = [
    ["zayao", "compute_zayao", { ...common, tianluo_mode: settings.cetianTianluoMode }],
    ["liunian", "compute_liunian", { ...common, liunian_year: year, birth_lunar_year: chart.lunar_year, qisha_mode: settings.cetianLiunianQishaMode }],
    ["shensha", "compute_shensha", { ...common, liunian_branch: lyBranch, liunian_stem: lyStem }],
    ["huizhao", "compute_huizhao", common],
    ["yunxian", "compute_yunxian", { ...common, is_shun: isShun, start_branch: startBranch }],
    ["bianyao", "compute_bianyao", { ...common, liunian_stem: lyStem }],
    ["yinyang", "compute_yinyang_gong", common], ["nayin", "compute_nayin", common],
    ["xingge", "collect_xingge_verses", common], ["ruyuan", "ruyuan_month_row", common],
  ];
  const invoke = <T = unknown>(method: string, params: Record<string, unknown>) =>
    invokeCnyibuNativeResult<T>("mingother/cetian/yiyu", { ...params, method }, { label: "策天移语" });
  const results = await Promise.allSettled(calls.map(([, method, params]) => invoke(method, params)));
  const rawData: Record<string, unknown> = {}, errors: string[] = [];
  results.forEach((result, i) => {
    const [key] = calls[i];
    if (result.status === "fulfilled") rawData[key] = result.value;
    else errors.push(`${key}：${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
  });
  const data = rawData as CetianAux;
  if (Array.isArray(rawData.zayao)) {
    data.zayaoNotes = rawData.zayao[1];
    data.zayao = rawData.zayao[0] as Record<string, number> | undefined;
    try { data.duanjue = await invoke<CetianDuanjueRow[]>("match_duanjue", { ...common, zayao: data.zayao }); }
    catch (error) { errors.push(`断诀：${error instanceof Error ? error.message : String(error)}`); }
  }
  return { data, errors };
}

function Card({ title, children }: { title: string; children: ReactNode }) { return <SharedCard as="section" size="sm" className={`${INFO_CARD} cetian-card`}><SharedSectionHeader title={<>{title}</>} titleAs="h4" />{children}</SharedCard>; }
function Kv({ label, children }: { label: string; children: ReactNode }) { return <KeyValueRow className="cetian-kv" label={label} value={children || "—"} />; }
function StarRows({ title, values }: { title: string; values: Record<string, number> | undefined }) {
  return <Card title={title}><div className="cetian-chips">{Object.entries(values || {}).map(([name, b]) => <span key={name}>{name} · {branch(b)}</span>)}</div>{!values && <p>暂无数据</p>}</Card>;
}

export function CetianWorkbench({ chart, onRecalculate, onWorkspaceOptionsChange, calculating = false }: {
  chart: Chart; onRecalculate?: (params: Record<string, unknown>) => void;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void; calculating?: boolean;
}) {
  const [state, setState] = useState(() => ({ source: chart, settings: readSettings(chart), place: placeFromChart(chart) }));
  const workspace = state.source === chart ? state : { source: chart, settings: readSettings(chart), place: placeFromChart(chart) };
  const { settings, place } = workspace;
  const [error, setError] = useState("");
  const [tab, setTab] = useState("overview");
  const [selectedBranch, setSelectedBranch] = useState<number | null>(null);
  const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [core, setCore] = useState<CetianFullChart | null>(null);
  const hourLabel = core?.hour_branch_name?.replace("時", "时");
  const [coreError, setCoreError] = useState("");
  const [busy, setBusy] = useState(false);
  const [aux, setAux] = useState<CetianAux>({});
  const [auxErrors, setAuxErrors] = useState<string[]>([]);
  const [auxBusy, setAuxBusy] = useState(false);
  const [classics, setClassics] = useState<CetianClassicsState>({ status: "idle" });
  const loadClassics = async () => {
    if (classics.status === "loading" || classics.status === "ready") return;
    setClassics({ status: "loading" });
    try {
      const result = await invokeCnyibuNativeResult<{ texts: Record<string, CetianClassicChapter> }>("cetian/texts", {}, { label: "策天典籍" });
      const chapters = Object.entries(result?.texts ?? {});
      if (!chapters.length || chapters.some(([, chapter]) => !chapter?.title || !Array.isArray(chapter.sections) ||
        !chapter.sections.length || chapter.sections.some(section => typeof section?.body !== "string"))) {
        throw new Error("典籍篇目或正文缺失");
      }
      setClassics({ status: "ready", chapters });
    } catch (error) {
      setClassics({ status: "error", message: error instanceof Error ? error.message : String(error) });
    }
  };
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    const next = { ...settings, [key]: value };
    setState({ ...workspace, settings: next });
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* session still works */ }
    window.dispatchEvent(new Event(CETIAN_SETTINGS_EVENT));
    onWorkspaceOptionsChange?.({ ...next, sex: next.cetianGender === "male" ? 1 : 0 });
  };
  const applyPlace = (place = workspace.place) => {
    const latitude = parseCoordinateDegrees(place.latitude, "latitude"), longitude = parseCoordinateDegrees(place.longitude, "longitude");
    const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(place.time);
    if (!parseDateParts(place.date) || !time || Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] || 0) > 59 || !place.zone || latitude === undefined || longitude === undefined) {
      setError("请选择有效的日期、时间、时区和地点。"); return;
    }
    try { chartZoneCurrentCivil(new Date(), place.zone); } catch { setError("请选择有效的时区。"); return; }
    setError("");
    onRecalculate?.({ date: place.date, time: place.time, zone: place.zone, latitude, longitude, lat: latitude, lon: longitude,
      cityName: place.cityName, place: place.cityName, gender: settings.cetianGender, options: { ...chart.params?.options, ...settings, sex: settings.cetianGender === "male" ? 1 : 0 } });
  };
  const p = chart.params || {} as Chart["params"];
  const coreParams = { date: p.date, time: p.time, zone: p.zone, latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"), longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"),
    location_name: p.cityName || p.place || "", gender: settings.cetianGender === "male" ? "男" : "女", method: settings.cetianMethod,
    lunar_mode: settings.cetianLunarMode, star_order: settings.cetianStarOrder, shen_gong_mode: settings.cetianShenGongMode,
    daxian_mode: settings.cetianDaxianMode, brightness_school: settings.cetianBrightnessSchool,
    showBrightness: settings.cetianShowBrightness, palaceNameMode: settings.cetianPalaceNameMode };
  const coreKey = JSON.stringify(coreParams);
  useEffect(() => {
    let active = true;
    setCore(null); setAux({}); setCoreError(""); setAuxErrors([]); setBusy(true);
    invokeCnyibuNativeResult<CetianFullChart>("mingother/cetian/full-chart", JSON.parse(coreKey), { label: "策天完整命盘" })
      .then(result => {
        if (!active) return;
        if (!result?.coreChartAvailable || !Array.isArray(result.palaces) || result.palaces.length !== 12 || new Set(result.palaces.map(row => row.branch)).size !== 12) {
          setCoreError((result?.missing_sections || []).map(item => `${item.section}：${item.reason}`).join("；") || "核心十二宫暂缺"); return;
        }
        setCore(result);
      }).catch(reason => { if (active) setCoreError(reason instanceof Error ? reason.message : String(reason)); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [coreKey]);
  const auxKey = JSON.stringify([settings.cetianTianluoMode, settings.cetianLiunianYear, settings.cetianLiunianQishaMode]);
  useEffect(() => {
    let active = true;
    setAux({}); setAuxErrors([]);
    if (!core || settings.cetianMethod !== "book") { setAuxBusy(false); return () => { active = false; }; }
    setAuxBusy(true);
    loadAux(core, settings).then(result => { if (active) { setAux(result.data); setAuxErrors(result.errors); } })
      .finally(() => { if (active) setAuxBusy(false); });
    return () => { active = false; };
  }, [core, auxKey, settings.cetianMethod]);
  const calendar = useMemo(() => deriveShuSuanLocalCalendar(p), [p]);
  const pendingPlace = JSON.stringify(place) !== JSON.stringify(placeFromChart(chart));
  const options = <T extends string | number>(label: string, key: keyof Settings, choices: [T, string, string?][], searchable = false) =>
    <FieldSelect label={label} value={settings[key] as T} disabled={calculating} searchable={searchable}
      onChange={value => update(key, value as never)} options={choices.map(([value, label, shortLabel]) => ({ value, label, shortLabel }))} />;
  const toggles = settings.cetianMethod === "book" ? bookToggles : originalToggles;
  const title = (row: CetianPalace) => row.name;
  const xian = (b: number) => (aux.yunxian?.daxian || []).find(v => v.branch === b);
  const xiu = core ? cetianXiu((core as CetianFullChart & { sun_longitude_used?: number }).sun_longitude_used, core.ming_gong_branch, core.shen_gong_branch) : null;
  const tabs = settings.cetianMethod === "book" ? [["overview", "概览"], ["palaces", "宫位"], ["annual", "流年"], ["fortune", "运限"], ["judgment", "断诀"], ["texts", "典籍"]] : [["overview", "概览"], ["palaces", "宫位"], ["fortune", "运限"], ["judgment", "格局"]];
  const activeTab = tabs.some(([value]) => value === tab) ? tab : "overview";
  const selectedPalace = core && selectedBranch !== null
    ? core.palaces.find(item => item.branch === selectedBranch) ?? null
    : null;
  const selectedSanfang = selectedBranch !== null ? cetianSanfangSizheng(selectedBranch) : null;
  const togglePalace = (b: number) => {
    setSelectedBranch(prev => {
      const next = prev === b ? null : b;
      if (next !== null) setTab("palaces");
      return next;
    });
  };
  const cetianPlainModel = useMemo(
    () =>
      buildCetianPlainModel({
        core,
        method: settings.cetianMethod,
        liunianYear: settings.cetianLiunianYear,
        branchFn: branch,
      }),
    [core, settings.cetianMethod, settings.cetianLiunianYear],
  );

  return <DualPersonaStudioFrame
    studio="mingother"
    title="策天飞星"
    testId="cetian-dual-studio"
    guideSummary={cetianPlainModel.guideLine}
    commandCenter={
      <span className="xy-telemetry-num text-xs text-xy-text-secondary">
        {core ? `命宫 ${branch(core.ming_gong_branch)} · 紫微 ${branch(core.ziwei_branch)} · ${settings.cetianLiunianYear}年` : "策天十八飞星"}
      </span>
    }
    getSummaryText={() =>
      core
        ? `【策天十八飞星】命宫：${branch(core.ming_gong_branch)}宫 · 身宫：${branch(core.shen_gong_branch)}宫 · 紫微：${branch(core.ziwei_branch)}宫 · ${settings.cetianMethod === "book" ? "策天本法" : "标准紫微"} · 流年 ${settings.cetianLiunianYear}年`
        : undefined
    }
    aiPrompt={cetianPlainModel.aiPrompts[0]?.prompt}
    plainDeck={({ setViewMode }) => (
      <StudioPlainInsightDeck model={cetianPlainModel} onSwitchToPro={() => setViewMode("pro")} testId="cetian-plain-deck" />
    )}
  ><TechniqueQuickFunctions kind="cetian-yiyu" label="策天" ai={false} actions={[
    { label: "起盘", onClick: () => applyPlace(), disabled: calculating || !onRecalculate },
    ...tabs.map(([value, label]) => ({ label, active: activeTab === value, mobileOnly: true, onClick: () => { setTab(value); setQuickDetailsOpen(true); } })),
  ]} /><ResponsiveWorkbench desktopColumns="standard" desktopFill title="策天" className="cetian-workspace" workspaceLabel="策天飞星工作台"
    detailsOpen={quickDetailsOpen} onDetailsOpenChange={setQuickDetailsOpen}
    settings={<aside data-workbench-settings="" className="cetian-sidebar" aria-label="策天飞星设置">
      <SidebarSection title="时间与地点" storageKey="cetian.time">
        <TimePlaceControls label="策天" heading={null} referenceView className="cetian-time" value={place}
          onChange={next => { setState({ ...workspace, place: next }); setError(""); applyPlace(next); }} />
        {pendingPlace && <p role="status">{onRecalculate ? "时地已提交，等待盘面更新。" : "时间或地点已修改，当前显示原盘。"}</p>}{error && <p role="alert">{error}</p>}
      </SidebarSection>
      <SidebarSection title="策天飞星选项" storageKey="cetian.options">
        <div className="cetian-settings-grid">
          {options("性别", "cetianGender", [["male", "男"], ["female", "女"]])}
          {options("算法", "cetianMethod", [["book", "书法·策天本法", "书法"], ["kentang", "原法·标准紫微", "原法"]])}
          {settings.cetianMethod === "book" ? <>
            {options("庙旺", "cetianBrightnessSchool", [["yiyu", "移语本·诸星格", "移语本"], ["quanji", "全集本·诗诀", "全集本"]])}
            {options("身宫", "cetianShenGongMode", [["yizheng", "引证图口径", "引证图"], ["literal", "正文直读"]])}
            {options("大限", "cetianDaxianMode", [["yiyu", "阳年从命·阴年从身", "阳命阴身"], ["legacy", "顺从命·逆从身(旧)", "旧口径"]])}
            {options("罗网", "cetianTianluoMode", [["benshu", "本书·月日法", "本书月日"], ["zhongtian", "中天太极·月时法", "中天太极"]])}
            {options("宫名", "cetianPalaceNameMode", [["common", "通行十二宫", "通行"], ["monk", "僧道起法", "僧道"]])}
            <FieldSelect label="流年" value={settings.cetianLiunianYear} onChange={year => update("cetianLiunianYear", year)} searchable options={yearOptions} />
            {options("七煞", "cetianLiunianQishaMode", [["shengshi", "生时法"], ["suishu", "岁数法"]])}
          </> : <>
            {options("农历", "cetianLunarMode", [["sxtwl", "天文历算(修正)"], ["classic", "原(闰月旧法)"]])}
            {options("正曜", "cetianStarOrder", [["reverse", "逆布(书)"], ["forward", "顺布(原)"]])}
          </>}
          <div className="cetian-toggles">{toggles.map(([key, label]) => <CheckboxField key={key} label={label} checked={settings[key]} onChange={value => update(key, value)} />)}</div>
          <div className="cetian-wide">{options("中宫内容", "cetianCenterContent", [["clean", "清爽留白"], ["bazi", "四柱要素"], ["full", "全量信息"]])}</div>
        </div>
      </SidebarSection>
      <ShadcnButton className="cetian-calculate" variant="default" disabled={calculating} onClick={() => applyPlace()} type="button">{calculating ? "起盘中…" : "起盘"}</ShadcnButton>
    </aside>}
    stage={<main className="cetian-main">
      {busy ? <p role="status">正在起盘…</p> : coreError ? <p role="alert">策天盘暂无数据：{coreError}</p> : core ? <>
        <div className="cetian-mobile-toolbar"><ShadcnButton unstyled type="button" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton></div>
        <div className={`cetian-chart-viewport${zoomed ? " is-zoomed" : ""}`} role={zoomed ? "region" : undefined} aria-label={zoomed ? "策天盘面横向滚动" : undefined} tabIndex={zoomed ? 0 : undefined}>
        <section className="cetian-grid" aria-label="策天十二宫">
          {GRID_BRANCHES.map((b, index) => {
            const row = core.palaces.find(item => item.branch === b)!;
            const yearly = settings.cetianShowLiunian ? annualAt(aux.liunian, b) : [];
            const miscellaneous = settings.cetianShowZaYao ? entriesAt(aux.zayao, b) : [];
            const limit = xian(b);
            const relation = cetianPalaceRelation(b, selectedBranch);
            const isSelected = relation === "selected";
            return <article
              key={b}
              data-testid="cetian-palace"
              data-branch={b}
              data-palace-state={relation}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              className={`cetian-palace${relation !== "none" ? ` is-${relation}` : ""}`}
              style={{ gridArea: GRID_POSITIONS[index] }}
              aria-label={`${title(row)} ${row.branch_name}`}
              onClick={() => togglePalace(b)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  togglePalace(b);
                }
              }}
            >
              <div className="cetian-stars">{[...row.stars, ...row.aux_stars, ...miscellaneous].map((star, i) => <span key={`${star}-${i}`} className={i < row.stars.length ? "main-star" : i < row.stars.length + row.aux_stars.length ? "aux-star" : "misc-star"}>
                {star}{settings.cetianShowBrightness && row.brightness?.[star] && <small>{row.brightness[star]}</small>}
                {settings.cetianShowSihua && row.sihua?.[star] && <small>化{row.sihua[star]}</small>}
                {settings.cetianMethod === "kentang" && settings.cetianShowFlying && row.flying_stars?.[star] && <small>飞{row.flying_stars[star]}</small>}
              </span>)}</div>
              {yearly.length > 0 && <div className="cetian-annual">流 {yearly.join(" ")}</div>}
              <footer><span>{b === core.shen_gong_branch ? "身" : ""}</span><span>{limit?.xian_name || ""}<small>{row.da_xian}</small></span><strong>{title(row).replace(/[宫宮]$/, "")}<small>{row.stem_name}{row.branch_name}</small></strong></footer>
            </article>;
          })}
          <div className="cetian-center" style={{ gridArea: "2 / 2 / 4 / 4" }}>
            {settings.cetianCenterContent !== "clean" && <>
              <div className="cetian-pillars">{([['年', calendar.pillars.year], ['月', calendar.pillars.month], ['日', calendar.pillars.day], ['时', calendar.pillars.hour]] as const).map(([label, value]) => <div key={label}><small>{label}</small><strong>{value || "—"}</strong></div>)}</div>
              <div className="cetian-center-summary">命宫：{branch(core.ming_gong_branch)}　身宫：{branch(core.shen_gong_branch)}　紫微：{branch(core.ziwei_branch)}　{hourLabel || `${branch(core.hour_branch)}时`}</div>
              {settings.cetianCenterContent === "full" && <div>{core.lunar_year_ganzhi}年 {core.is_leap_month ? "闰" : ""}{core.lunar_month_name}{core.lunar_day_name} · {core.gender} · {core.yin_yang}命</div>}
            </>}
          </div>
        </section>
        </div>
        {auxBusy && <p role="status">正在加载辅助信息…</p>}{auxErrors.length > 0 && <p role="alert">部分辅助信息暂缺：{auxErrors.join("；")}</p>}
      </> : <p role="status">尚无策天盘面。</p>}
    </main>}
    details={<aside className="cetian-info" aria-label="策天其他信息">
      <h3>其他信息</h3>
      <Tabs unstyled value={activeTab} onValueChange={value => { if (typeof value === "string") setTab(value); }}>
        <TabsList variant={tabs.length <= 5 ? "segmented" : "line"} shape="rounded" fill aria-label="策天信息" className="cetian-tabs">{tabs.map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
        <TabsContent unstyled value={activeTab} className="cetian-tab-content">
          {!core ? <p>等待盘面结果。</p> : activeTab === "overview" ? <>
            <Card title="起盘"><Kv label="起盘时间">{p.date} {p.time}</Kv><Kv label="时区">{p.zone}</Kv><Kv label="经度">{core.longitude}</Kv><Kv label="纬度">{core.latitude}</Kv><Kv label="性别">{core.gender}</Kv><Kv label="阴阳">{core.yin_yang}</Kv><Kv label="算法">{settings.cetianMethod === "book" ? "书法·策天本法" : "原法·标准紫微"}</Kv></Card>
            <Card title="农历与命身"><Kv label="农历">{core.lunar_year}年{core.lunar_year_ganzhi}年 {core.is_leap_month ? "闰" : ""}{core.lunar_month_name}{core.lunar_day_name}</Kv><Kv label="纳音">{aux.nayin ? `${aux.nayin.ganzhi}·${aux.nayin.wuxing}` : "暂无数据"}</Kv><Kv label="时辰">{core.hour_branch_name}</Kv><Kv label="命宫">{branch(core.ming_gong_branch)}宫</Kv><Kv label="身宫">{branch(core.shen_gong_branch)}宫</Kv><Kv label="紫微">{branch(core.ziwei_branch)}宫</Kv>{settings.cetianShowSolarTerm && <Kv label="节气">{core.solar_term_influence || "暂无数据"}</Kv>}{settings.cetianMethod === "kentang" && settings.cetianShowWuXingJu && <Kv label="五行局">{core.wu_xing_ju_name}</Kv>}</Card>
            <Card title="运限">{aux.yunxian?.daxian ? <div className="cetian-limit-list">{aux.yunxian.daxian.map(row => <div key={row.branch}><b>{row.range}</b><span>{branch(row.branch)} {row.palace}</span><span>{row.xian_name} {row.buwei}{row.ji ? " · 忌限" : ""}</span></div>)}</div> : <p>{settings.cetianMethod === "book" ? "辅助运限暂无数据" : core.palaces.map(row => `${row.name} ${row.da_xian}`).join("；")}</p>}</Card>
          </> : activeTab === "palaces" ? <>
            {selectedPalace && selectedSanfang && (
              <div className="cetian-selected-callout" data-testid="cetian-selected-palace">
                <Card title={`已选宫位 · ${title(selectedPalace)}（${selectedPalace.stem_name}${selectedPalace.branch_name}）`}>
                  <Kv label="三方四正">{`对宫 ${branch(selectedSanfang.opposite)} · 三合 ${branch(selectedSanfang.trines[0])}、${branch(selectedSanfang.trines[1])}`}</Kv>
                  <Kv label="正曜">{selectedPalace.stars.join("、") || "空宫"}</Kv>
                  <Kv label="副曜">{selectedPalace.aux_stars.join("、") || "无"}</Kv>
                  <Kv label="大限">{selectedPalace.da_xian}{xian(selectedPalace.branch)?.xian_name ? ` · ${xian(selectedPalace.branch)?.xian_name}` : ""}</Kv>
                  <ShadcnButton type="button" size="sm" variant="ghost" onClick={() => setSelectedBranch(null)}>清除选中</ShadcnButton>
                </Card>
              </div>
            )}
            {settings.cetianMethod === "book" && aux.yinyang?.items && <Card title="阴阳宫">{aux.yinyang.items.map(item => <Kv key={`${item.star}-${item.branch}`} label={`${item.star}(${item.yinyang}星·${item.branch_name}${item.gong_yinyang}宫)`}>{item.verdict}</Kv>)}</Card>}
            {settings.cetianMethod === "book" && settings.cetianShowXiu && <Card title="三日宫">{xiu ? <>
              <Kv label="太阳躔">{xiu.current}</Kv><Kv label="前三日宫 · 前四十五年">{branch(xiu.frontBranch)} · {xiu.front}</Kv><Kv label="后三日宫 · 后四十五年">{branch(xiu.backBranch)} · {xiu.back}</Kv>
              <p>{xiu.note}</p><Kv label="命宫分野">{xiu.mingFenye}</Kv><Kv label="身宫分野">{xiu.shenFenye}</Kv>
            </> : <p>缺少太阳黄经，暂无数据。</p>}</Card>}
            {core.palaces.map(row => <div key={row.branch} className={row.branch === selectedBranch ? "cetian-palace-card-selected" : undefined}><Card title={title(row)}><Kv label="地支">{row.branch_name}</Kv><Kv label="正曜">{row.stars.join("、")}</Kv><Kv label="副曜">{row.aux_stars.join("、")}</Kv>{settings.cetianShowBrightness && <Kv label="亮度">{Object.entries(row.brightness || {}).map(([star, light]) => `${star}：${light}`).join("；")}</Kv>}{settings.cetianMethod === "book" && settings.cetianShowZaYao && <Kv label="杂曜">{entriesAt(aux.zayao, row.branch).join("、")}</Kv>}<Kv label="大限">{row.da_xian}{xian(row.branch)?.xian_name ? ` · ${xian(row.branch)?.xian_name}` : ""}</Kv>{settings.cetianMethod === "book" && settings.cetianShowLiunian && <Kv label="流年">{annualAt(aux.liunian, row.branch).join("、")}</Kv>}{settings.cetianMethod === "book" && (aux.huizhao?.per_palace?.[String(row.branch)]?.length ?? 0) > 0 && <Kv label="会照">{aux.huizhao?.per_palace?.[String(row.branch)]?.join("；")}</Kv>}</Card></div>)}
          </> : activeTab === "annual" ? <>
            {settings.cetianShowLiunian && <><StarRows title={`${settings.cetianLiunianYear}年流年飞星`} values={aux.liunian?.zhuxu} /><StarRows title="流年七煞" values={aux.liunian?.qisha} /><Card title="十七飞星">{(aux.liunian?.shiqi || []).map((row, i) => <p key={`${row.star}-${i}`}><strong>{row.star} · {branch(row.branch)}</strong> {row.text}</p>)}</Card></>}
            {settings.cetianShowShensha && SHENSHA_SECTIONS.map(([key, label]) => <Card key={key} title={label}><div className="cetian-chips">{(aux.shensha?.[key] || []).map(row => <span key={row.name}>{row.name} · {branch(row.branch)}</span>)}</div></Card>)}
            {settings.cetianShowBianyao && <Card title="十干变曜">{BIANYAO_KEYS.map(key => <div key={key}><strong>{key === "benming" ? "本命" : "流年"}</strong><div className="cetian-chips">{(aux.bianyao?.[key] || []).map(row => <span key={row.bianyao}>{row.bianyao} · {row.yao}</span>)}</div></div>)}</Card>}
          </> : activeTab === "fortune" ? <>
            <Card title="大限"><div className="cetian-limit-list">{(aux.yunxian?.daxian || []).map(row => <div key={row.branch}><b>{row.range}</b><span>{row.branch_name} {row.palace}</span><span>{row.xian_name} {row.buwei}</span></div>)}</div>{!aux.yunxian && core.palaces.map(row => <p key={row.branch}>{row.name} · {row.da_xian}</p>)}</Card>
            {aux.yunxian && <Card title="童限">{(aux.yunxian.tongxian || []).map(row => <span key={row.age} className="cetian-inline">{row.age}岁 {row.palace}·{row.branch_name}</span>)}</Card>}
            {(aux.yunxian?.xiongxian?.length ?? 0) > 0 && <Card title="凶限提示">{(aux.yunxian?.xiongxian || []).map((row, i) => <p key={i}><strong>{(row.stars || []).join("、")} · {row.hit}</strong><br />{Array.isArray(row.ages) ? row.ages.join("、") : row.ages} {row.text}</p>)}</Card>}
            {aux.huizhao && <Card title="会照"><Kv label="四正">{(aux.huizhao.sizheng || []).map(branch).join("、")}</Kv><Kv label="三合夹照">{(aux.huizhao.sanhe || []).map(branch).join("、")}</Kv><Kv label="对照">{branch(aux.huizhao.duizhao)}</Kv><p>{aux.huizhao.note}</p></Card>}
          </> : activeTab === "judgment" ? <Card title={settings.cetianMethod === "book" ? "断诀" : "古法格局"}>
            {settings.cetianMethod === "book" ? settings.cetianShowDuanjue ? (aux.duanjue || []).map((row, i) => <p key={i}><strong>{row.group} · {row.title}</strong><br />{row.text}</p>) : <p>已关闭断诀。</p> : settings.cetianShowFlying ? <>
              {(core.active_patterns || []).map((row, i) => <p key={i}><strong>{row.name}</strong> {row.meaning}</p>)}
              {Object.entries(core.star_flight || {}).map(([star, flight]) => <p key={star}><strong>{star} {branch(flight.from_branch)} → {branch(flight.to_branch)}</strong> {flight.nature}</p>)}
            </> : <p>已关闭飞星格局。</p>}
          </Card> : <>
            <Card title="诸星格">{(aux.xingge || []).map(row => <p key={row.star}><strong>{row.star} · {row.branch_name}</strong><br />{row.jie}<br />{row.yunxian}</p>)}</Card>
            <Card title="《正命二十八宿移语》">
              <p>道藏系策天古籍整理本，按篇目阅读正文。</p>
              {classics.status === "ready" ? classics.chapters.map(([key, chapter]) => <Collapsible key={key}>
                <CollapsibleTrigger render={<ShadcnButton type="button" variant="ghost" />} className="cetian-classic-title">
                  {chapter.title}
                </CollapsibleTrigger>
                <CollapsibleContent className="cetian-classic-text">
                  {chapter.sections.map((section, index) => <div key={index}>
                    {section.subtitle && <h5>{section.subtitle}</h5>}
                    <p>{section.body}</p>
                  </div>)}
                </CollapsibleContent>
              </Collapsible>) : <>
                {classics.status === "error" && <p role="alert">典籍加载失败。{classics.message}</p>}
                <ShadcnButton type="button" variant="outline" disabled={classics.status === "loading"} onClick={loadClassics}>
                  {classics.status === "loading" ? "加载中…" : classics.status === "error" ? "重试" : "加载典籍全文"}
                </ShadcnButton>
              </>}
            </Card>
          </>}
        </TabsContent>
      </Tabs>
    </aside>}
  /></DualPersonaStudioFrame>;
}
