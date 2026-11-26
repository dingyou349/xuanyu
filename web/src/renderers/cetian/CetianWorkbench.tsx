import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Chart } from "../../types";
import { XQCheckbox, XQSelect, XQSideSection } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { LiuYaoTimePlace, liuyaoCoordinate, type LiuYaoTimePlaceValue } from "../liuyao/LiuYaoTimePlace";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { deriveShuSuanLocalCalendar } from "../shusuan/shusuanLocalCalendar";
import type { CetianFullChart, CetianPalace } from "../CetianNatalPanel";
import { invokeCnyibuNativeResult } from "../cnyibuNativeRpc";
import { cetianXiu } from "./cetianXiu";
import { CETIAN_SETTINGS_EVENT, CETIAN_SETTINGS_KEY } from "../../ai/cetianMountSnapshot";
import "./cetian-workbench.css";

const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const MONK_NAMES = ["命宮", "衣鉢宮", "徒弟宮", "本師宮", "小師宮", "人刀宮", "僧道宮", "疾厄宮", "遊行宮", "師號宮", "福德宮", "相品宮"];
const GRID_BRANCHES = [5, 6, 7, 8, 4, 9, 3, 10, 2, 1, 0, 11];
const GRID_POSITIONS = ["1 / 1", "1 / 2", "1 / 3", "1 / 4", "2 / 1", "2 / 4", "3 / 1", "3 / 4", "4 / 1", "4 / 2", "4 / 3", "4 / 4"];
const STORE = CETIAN_SETTINGS_KEY;
const currentYear = new Date().getFullYear();
const yearOptions = Array.from({ length: 241 }, (_, i) => ({ value: currentYear - 120 + i, label: `${currentYear - 120 + i}年` }));
const bookToggles = [["cetianShowBrightness", "庙旺标注"], ["cetianShowLiunian", "流年飞星"], ["cetianShowShensha", "神煞四表"], ["cetianShowZaYao", "杂曜"], ["cetianShowDuanjue", "断诀"], ["cetianShowXiu", "廿八宿"], ["cetianShowBianyao", "十干变曜"], ["cetianShowSolarTerm", "节气"]] as const;
const originalToggles = [["cetianShowBrightness", "庙旺标注"], ["cetianShowWuXingJu", "五行局"], ["cetianShowSihua", "四化"], ["cetianShowFlying", "飞星格局"], ["cetianShowSolarTerm", "节气"]] as const;

type Settings = {
  cetianGender: "male" | "female"; cetianMethod: "book" | "kentang";
  cetianLunarMode: "sxtwl" | "classic"; cetianStarOrder: "reverse" | "forward";
  cetianBrightnessSchool: "yiyu" | "quanji"; cetianShenGongMode: "yizheng" | "literal";
  cetianDaxianMode: "yiyu" | "legacy"; cetianTianluoMode: "benshu" | "zhongtian";
  cetianPalaceNameMode: "common" | "monk"; cetianLiunianQishaMode: "shengshi" | "suishu";
  cetianLiunianYear: number; cetianCenterContent: "clean" | "bazi" | "full";
  cetianShowBrightness: boolean; cetianShowLiunian: boolean; cetianShowShensha: boolean;
  cetianShowZaYao: boolean; cetianShowDuanjue: boolean; cetianShowXiu: boolean;
  cetianShowBianyao: boolean; cetianShowSolarTerm: boolean; cetianShowWuXingJu: boolean;
  cetianShowSihua: boolean; cetianShowFlying: boolean;
};
type Aux = Record<string, any>;
const stringChoices: Record<string, readonly string[]> = {
  cetianGender: ["male", "female"], cetianMethod: ["book", "kentang"], cetianLunarMode: ["sxtwl", "classic"], cetianStarOrder: ["reverse", "forward"],
  cetianBrightnessSchool: ["yiyu", "quanji"], cetianShenGongMode: ["yizheng", "literal"], cetianDaxianMode: ["yiyu", "legacy"],
  cetianTianluoMode: ["benshu", "zhongtian"], cetianPalaceNameMode: ["common", "monk"], cetianLiunianQishaMode: ["shengshi", "suishu"],
  cetianCenterContent: ["clean", "bazi", "full"],
};
const defaults = (gender: unknown): Settings => ({
  cetianGender: ["female", "女", "0", 0].includes(gender as never) ? "female" : "male", cetianMethod: "book", cetianLunarMode: "sxtwl", cetianStarOrder: "reverse",
  cetianBrightnessSchool: "yiyu", cetianShenGongMode: "yizheng", cetianDaxianMode: "yiyu", cetianTianluoMode: "benshu",
  cetianPalaceNameMode: "common", cetianLiunianQishaMode: "shengshi", cetianLiunianYear: currentYear, cetianCenterContent: "bazi",
  cetianShowBrightness: true, cetianShowLiunian: true, cetianShowShensha: true, cetianShowZaYao: true, cetianShowDuanjue: true,
  cetianShowXiu: true, cetianShowBianyao: true, cetianShowSolarTerm: true, cetianShowWuXingJu: true, cetianShowSihua: true, cetianShowFlying: true,
});
function readSettings(chart: Chart): Settings {
  const own = chart.params?.options || {};
  let saved: Record<string, unknown> = {};
  try { saved = JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { /* use defaults */ }
  const source = Object.keys(own).some(key => key.startsWith("cetian")) ? own : saved;
  const next = defaults(chart.params?.gender);
  for (const [key, allowed] of Object.entries(stringChoices)) {
    if (typeof source[key] === "string" && allowed.includes(source[key] as string)) (next as any)[key] = source[key];
  }
  for (const [key] of [...bookToggles, ...originalToggles]) {
    if (typeof source[key] === "boolean") (next as any)[key] = source[key];
    else if (source[key] === 0 || source[key] === 1) (next as any)[key] = !!source[key];
  }
  const year = Number(source.cetianLiunianYear);
  if (Number.isInteger(year) && year >= currentYear - 120 && year <= currentYear + 120) next.cetianLiunianYear = year;
  return next;
}
function placeFromChart(chart: Chart): LiuYaoTimePlaceValue {
  const p = chart.params || {} as Chart["params"];
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""),
    latitude: liuyaoCoordinate(p.latitude ?? p.lat, "latitude"), longitude: liuyaoCoordinate(p.longitude ?? p.lon, "longitude"),
    cityName: String(p.cityName || p.place || "") };
}
const branch = (index: number | undefined) => index == null ? "—" : BRANCHES[((index % 12) + 12) % 12] || "—";
const palaceName = (p: CetianPalace, settings: Settings) => settings.cetianMethod === "book" && settings.cetianPalaceNameMode === "monk" ? MONK_NAMES[p.index] || p.name : p.name;
const entriesAt = (map: Record<string, number> | undefined, index: number) => Object.entries(map || {}).filter(([, b]) => b === index).map(([name]) => name);
function annualAt(annual: any, index: number): string[] {
  if (!annual) return [];
  const result = [...entriesAt(annual.zhuxu, index), ...entriesAt(annual.qisha, index)];
  if (annual.feiku === index) result.push("飛哭");
  if (annual.xiaoku === index) result.push("小哭");
  return result;
}

async function loadAux(chart: CetianFullChart, settings: Settings): Promise<{ data: Aux; errors: string[] }> {
  const year = settings.cetianLiunianYear;
  const lyBranch = ((year - 4) % 12 + 12) % 12, lyStem = ((year - 4) % 10 + 10) % 10;
  const common = { year_stem: chart.lunar_year_stem, year_branch: chart.lunar_year_branch, lunar_month: chart.lunar_month, lunar_day: chart.lunar_day,
    hour_branch: chart.hour_branch, ming_gong_branch: chart.ming_gong_branch, shen_gong_branch: chart.shen_gong_branch, palaces: chart.palaces };
  const isShun = (chart.yin_yang === "陽" && chart.gender === "男") || (chart.yin_yang === "陰" && chart.gender === "女");
  const startBranch = chart.daxian_mode === "legacy" ? (isShun ? chart.ming_gong_branch : chart.shen_gong_branch)
    : (chart.yin_yang === "陽" ? chart.ming_gong_branch : chart.shen_gong_branch);
  const calls: [string, string, Record<string, unknown>][] = [
    ["zayao", "compute_zayao", { ...common, tianluo_mode: settings.cetianTianluoMode }],
    ["liunian", "compute_liunian", { ...common, liunian_year: year, birth_lunar_year: chart.lunar_year, qisha_mode: settings.cetianLiunianQishaMode }],
    ["shensha", "compute_shensha", { ...common, liunian_branch: lyBranch, liunian_stem: lyStem }],
    ["huizhao", "compute_huizhao", common],
    ["yunxian", "compute_yunxian", { ...common, is_shun: isShun, start_branch: startBranch }],
    ["bianyao", "compute_bianyao", { ...common, liunian_stem: lyStem }],
    ["yinyang", "compute_yinyang_gong", common], ["nayin", "compute_nayin", common],
    ["xingge", "collect_xingge_verses", common], ["ruyuan", "ruyuan_month_row", common],
  ];
  const invoke = (method: string, params: Record<string, unknown>) => invokeCnyibuNativeResult("mingother/cetian/yiyu", { ...params, method }, { label: "策天移语" });
  const results = await Promise.allSettled(calls.map(([, method, params]) => invoke(method, params)));
  const data: Aux = {}, errors: string[] = [];
  results.forEach((result, i) => {
    const [key] = calls[i];
    if (result.status === "fulfilled") data[key] = result.value;
    else errors.push(`${key}：${result.reason instanceof Error ? result.reason.message : String(result.reason)}`);
  });
  if (Array.isArray(data.zayao)) {
    data.zayaoNotes = data.zayao[1]; data.zayao = data.zayao[0];
    try { data.duanjue = await invoke("match_duanjue", { ...common, zayao: data.zayao }); }
    catch (error) { errors.push(`断诀：${error instanceof Error ? error.message : String(error)}`); }
  }
  return { data, errors };
}

function Card({ title, children }: { title: string; children: ReactNode }) { return <SharedCard as="section" size="sm" className={`${INFO_CARD} cetian-card`}><SharedSectionHeader title={<>{title}</>} titleAs="h4" />{children}</SharedCard>; }
function Kv({ label, children }: { label: string; children: ReactNode }) { return <KeyValueRow className="cetian-kv" label={label} value={children || "—"} />; }
function StarRows({ title, values }: { title: string; values: Record<string, number> | undefined }) {
  return <Card title={title}><div className="cetian-chips">{Object.entries(values || {}).map(([name, b]) => <span key={name}>{name} · {branch(b)}</span>)}</div>{!values && <p>未取数</p>}</Card>;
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
  const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [core, setCore] = useState<CetianFullChart | null>(null);
  const hourLabel = core?.hour_branch_name?.replace("時", "时");
  const [coreError, setCoreError] = useState("");
  const [busy, setBusy] = useState(false);
  const [aux, setAux] = useState<Aux>({});
  const [auxErrors, setAuxErrors] = useState<string[]>([]);
  const [auxBusy, setAuxBusy] = useState(false);
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    const next = { ...settings, [key]: value };
    setState({ ...workspace, settings: next });
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* session still works */ }
    window.dispatchEvent(new Event(CETIAN_SETTINGS_EVENT));
    onWorkspaceOptionsChange?.({ ...next, sex: next.cetianGender === "male" ? 1 : 0 });
  };
  const applyPlace = (place = workspace.place) => {
    const latitude = liuyaoCoordinate(place.latitude, "latitude"), longitude = liuyaoCoordinate(place.longitude, "longitude");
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
  const coreParams = { date: p.date, time: p.time, zone: p.zone, latitude: liuyaoCoordinate(p.latitude ?? p.lat, "latitude"), longitude: liuyaoCoordinate(p.longitude ?? p.lon, "longitude"),
    location_name: p.cityName || p.place || "", gender: settings.cetianGender === "male" ? "男" : "女", method: settings.cetianMethod,
    lunar_mode: settings.cetianLunarMode, star_order: settings.cetianStarOrder, shen_gong_mode: settings.cetianShenGongMode,
    daxian_mode: settings.cetianDaxianMode, brightness_school: settings.cetianBrightnessSchool };
  const coreKey = JSON.stringify(coreParams);
  useEffect(() => {
    let active = true;
    setCore(null); setAux({}); setCoreError(""); setAuxErrors([]); setBusy(true);
    invokeCnyibuNativeResult<CetianFullChart>("mingother/cetian/full-chart", JSON.parse(coreKey), { label: "策天完整命盘" })
      .then(result => {
        if (!active) return;
        if (!result?.coreChartAvailable || !Array.isArray(result.palaces) || result.palaces.length !== 12 || new Set(result.palaces.map(row => row.branch)).size !== 12) {
          setCoreError((result?.missing_sections || []).map(item => `${item.section}：${item.reason}`).join("；") || "核心十二宫未取数"); return;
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
    <XQSelect label={label} value={settings[key] as T} disabled={calculating} searchable={searchable}
      onChange={value => update(key, value as never)} options={choices.map(([value, label, shortLabel]) => ({ value, label, shortLabel }))} />;
  const toggles = settings.cetianMethod === "book" ? bookToggles : originalToggles;
  const title = (row: CetianPalace) => palaceName(row, settings);
  const xian = (b: number) => (aux.yunxian?.daxian || []).find((v: any) => v.branch === b);
  const xiu = core ? cetianXiu((core as CetianFullChart & { sun_longitude_used?: number }).sun_longitude_used, core.ming_gong_branch, core.shen_gong_branch) : null;
  const tabs = settings.cetianMethod === "book" ? [["overview", "概览"], ["palaces", "宫位"], ["annual", "流年"], ["fortune", "运限"], ["judgment", "断诀"], ["texts", "典籍"]] : [["overview", "概览"], ["palaces", "宫位"], ["fortune", "运限"], ["judgment", "格局"]];
  const activeTab = tabs.some(([value]) => value === tab) ? tab : "overview";

  return <><TechniqueQuickFunctions kind="cetian-yiyu" label="策天" ai={false} actions={[
    { label: "起盘", onClick: () => applyPlace(), disabled: calculating || !onRecalculate },
    ...tabs.map(([value, label]) => ({ label, active: activeTab === value, onClick: () => { setTab(value); setQuickDetailsOpen(true); } })),
  ]} /><ResponsiveWorkbench desktopColumns="standard" desktopFill title="策天" className="cetian-workspace" workspaceLabel="策天飞星工作台"
    detailsOpen={quickDetailsOpen} onDetailsOpenChange={setQuickDetailsOpen}
    settings={<aside data-workbench-settings="" className="cetian-sidebar" aria-label="策天飞星设置">
      <XQSideSection title="时间与地点" storageKey="cetian.time">
        <LiuYaoTimePlace label="策天" heading={null} referenceView className="cetian-time" value={place}
          onChange={next => { setState({ ...workspace, place: next }); setError(""); applyPlace(next); }} />
        {pendingPlace && <p role="status">{onRecalculate ? "时地已提交，等待盘面更新。" : "时间或地点已修改，当前显示原盘。"}</p>}{error && <p role="alert">{error}</p>}
      </XQSideSection>
      <XQSideSection title="策天飞星选项" storageKey="cetian.options">
        <div className="cetian-settings-grid">
          {options("性别", "cetianGender", [["male", "男"], ["female", "女"]])}
          {options("算法", "cetianMethod", [["book", "书法·策天本法", "书法"], ["kentang", "原法·标准紫微", "原法"]])}
          {settings.cetianMethod === "book" ? <>
            {options("庙旺", "cetianBrightnessSchool", [["yiyu", "移语本·诸星格", "移语本"], ["quanji", "全集本·诗诀", "全集本"]])}
            {options("身宫", "cetianShenGongMode", [["yizheng", "引证图口径", "引证图"], ["literal", "正文直读"]])}
            {options("大限", "cetianDaxianMode", [["yiyu", "阳年从命·阴年从身", "阳命阴身"], ["legacy", "顺从命·逆从身(旧)", "旧口径"]])}
            {options("罗网", "cetianTianluoMode", [["benshu", "本书·月日法", "本书月日"], ["zhongtian", "中天太极·月时法", "中天太极"]])}
            {options("宫名", "cetianPalaceNameMode", [["common", "通行十二宫", "通行"], ["monk", "僧道起法", "僧道"]])}
            <XQSelect label="流年" value={settings.cetianLiunianYear} onChange={year => update("cetianLiunianYear", year)} searchable options={yearOptions} />
            {options("七煞", "cetianLiunianQishaMode", [["shengshi", "生时法"], ["suishu", "岁数法"]])}
          </> : <>
            {options("农历", "cetianLunarMode", [["sxtwl", "天文历算(修正)"], ["classic", "原(闰月旧法)"]])}
            {options("正曜", "cetianStarOrder", [["reverse", "逆布(书)"], ["forward", "顺布(原)"]])}
          </>}
          <div className="cetian-toggles">{toggles.map(([key, label]) => <XQCheckbox key={key} label={label} checked={settings[key]} onChange={value => update(key, value)} />)}</div>
          <div className="cetian-wide">{options("中宫内容", "cetianCenterContent", [["clean", "清爽留白"], ["bazi", "四柱要素"], ["full", "全量信息"]])}</div>
        </div>
      </XQSideSection>
      <ShadcnButton className="cetian-calculate" variant="default" disabled={calculating} onClick={() => applyPlace()} type="button">{calculating ? "起盘中…" : "起盘"}</ShadcnButton>
    </aside>}
    stage={<main className="cetian-main">
      {busy ? <p role="status">正在起盘…</p> : coreError ? <p role="alert">策天盘未取数：{coreError}</p> : core ? <>
        <div className="cetian-mobile-toolbar"><ShadcnButton unstyled type="button" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton></div>
        <div className={`cetian-chart-viewport${zoomed ? " is-zoomed" : ""}`} role={zoomed ? "region" : undefined} aria-label={zoomed ? "策天盘面横向滚动" : undefined} tabIndex={zoomed ? 0 : undefined}>
        <section className="cetian-grid" aria-label="策天十二宫">
          {GRID_BRANCHES.map((b, index) => {
            const row = core.palaces.find(item => item.branch === b)!;
            const yearly = settings.cetianShowLiunian ? annualAt(aux.liunian, b) : [];
            const miscellaneous = settings.cetianShowZaYao ? entriesAt(aux.zayao, b) : [];
            const limit = xian(b);
            return <article key={b} data-testid="cetian-palace" className="cetian-palace" style={{ gridArea: GRID_POSITIONS[index] }} aria-label={`${title(row)} ${row.branch_name}`}>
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
        {auxBusy && <p role="status">正在加载辅助信息…</p>}{auxErrors.length > 0 && <p role="alert">部分辅助信息未取数：{auxErrors.join("；")}</p>}
      </> : <p role="status">尚无策天盘面。</p>}
    </main>}
    details={<aside className="cetian-info" aria-label="策天其他信息">
      <h3>其他信息</h3>
      <Tabs unstyled value={activeTab} onValueChange={value => { if (typeof value === "string") setTab(value); }}>
        <TabsList unstyled fill aria-label="策天信息" className="cetian-tabs">{tabs.map(([value, label]) => <TabsTrigger unstyled key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
        <TabsContent unstyled value={activeTab} className="cetian-tab-content">
          {!core ? <p>等待盘面结果。</p> : activeTab === "overview" ? <>
            <Card title="起盘"><Kv label="起盘时间">{p.date} {p.time}</Kv><Kv label="时区">{p.zone}</Kv><Kv label="经度">{core.longitude}</Kv><Kv label="纬度">{core.latitude}</Kv><Kv label="性别">{core.gender}</Kv><Kv label="阴阳">{core.yin_yang}</Kv><Kv label="算法">{settings.cetianMethod === "book" ? "书法·策天本法" : "原法·标准紫微"}</Kv></Card>
            <Card title="农历与命身"><Kv label="农历">{core.lunar_year}年{core.lunar_year_ganzhi}年 {core.is_leap_month ? "闰" : ""}{core.lunar_month_name}{core.lunar_day_name}</Kv><Kv label="纳音">{aux.nayin ? `${aux.nayin.ganzhi}·${aux.nayin.wuxing}` : "未取数"}</Kv><Kv label="时辰">{core.hour_branch_name}</Kv><Kv label="命宫">{branch(core.ming_gong_branch)}宫</Kv><Kv label="身宫">{branch(core.shen_gong_branch)}宫</Kv><Kv label="紫微">{branch(core.ziwei_branch)}宫</Kv>{settings.cetianShowSolarTerm && <Kv label="节气">{core.solar_term_influence || "未取数"}</Kv>}{settings.cetianMethod === "kentang" && settings.cetianShowWuXingJu && <Kv label="五行局">{core.wu_xing_ju_name}</Kv>}</Card>
            <Card title="运限">{aux.yunxian?.daxian ? <div className="cetian-limit-list">{aux.yunxian.daxian.map((row: any) => <div key={row.branch}><b>{row.range}</b><span>{branch(row.branch)} {row.palace}</span><span>{row.xian_name} {row.buwei}{row.ji ? " · 忌限" : ""}</span></div>)}</div> : <p>{settings.cetianMethod === "book" ? "辅助运限未取数" : core.palaces.map(row => `${row.name} ${row.da_xian}`).join("；")}</p>}</Card>
          </> : activeTab === "palaces" ? <>
            {settings.cetianMethod === "book" && aux.yinyang?.items && <Card title="阴阳宫">{aux.yinyang.items.map((item: any) => <Kv key={`${item.star}-${item.branch}`} label={`${item.star}(${item.yinyang}星·${item.branch_name}${item.gong_yinyang}宫)`}>{item.verdict}</Kv>)}</Card>}
            {settings.cetianMethod === "book" && settings.cetianShowXiu && <Card title="三日宫">{xiu ? <>
              <Kv label="太阳躔">{xiu.current}</Kv><Kv label="前三日宫 · 前四十五年">{branch(xiu.frontBranch)} · {xiu.front}</Kv><Kv label="后三日宫 · 后四十五年">{branch(xiu.backBranch)} · {xiu.back}</Kv>
              <p>{xiu.note}</p><Kv label="命宫分野">{xiu.mingFenye}</Kv><Kv label="身宫分野">{xiu.shenFenye}</Kv>
            </> : <p>缺少太阳黄经，未取数。</p>}</Card>}
            {core.palaces.map(row => <Card key={row.branch} title={title(row)}><Kv label="地支">{row.branch_name}</Kv><Kv label="正曜">{row.stars.join("、")}</Kv><Kv label="副曜">{row.aux_stars.join("、")}</Kv>{settings.cetianShowBrightness && <Kv label="亮度">{Object.entries(row.brightness || {}).map(([star, light]) => `${star}：${light}`).join("；")}</Kv>}{settings.cetianMethod === "book" && settings.cetianShowZaYao && <Kv label="杂曜">{entriesAt(aux.zayao, row.branch).join("、")}</Kv>}<Kv label="大限">{row.da_xian}{xian(row.branch)?.xian_name ? ` · ${xian(row.branch).xian_name}` : ""}</Kv>{settings.cetianMethod === "book" && settings.cetianShowLiunian && <Kv label="流年">{annualAt(aux.liunian, row.branch).join("、")}</Kv>}{settings.cetianMethod === "book" && aux.huizhao?.per_palace?.[String(row.branch)]?.length > 0 && <Kv label="会照">{aux.huizhao.per_palace[String(row.branch)].join("；")}</Kv>}</Card>)}
          </> : activeTab === "annual" ? <>
            {settings.cetianShowLiunian && <><StarRows title={`${settings.cetianLiunianYear}年流年飞星`} values={aux.liunian?.zhuxu} /><StarRows title="流年七煞" values={aux.liunian?.qisha} /><Card title="十七飞星">{(aux.liunian?.shiqi || []).map((row: any, i: number) => <p key={`${row.star}-${i}`}><strong>{row.star} · {branch(row.branch)}</strong> {row.text}</p>)}</Card></>}
            {settings.cetianShowShensha && ["suiqian", "suihou", "niangan_benming", "niangan_liunian", "yuesha"].map((key, i) => <Card key={key} title={["神煞·岁前", "神煞·岁后", "神煞·本命年干", "神煞·流年年干", "神煞·月煞"][i]}><div className="cetian-chips">{(aux.shensha?.[key] || []).map((row: any) => <span key={row.name}>{row.name} · {branch(row.branch)}</span>)}</div></Card>)}
            {settings.cetianShowBianyao && <Card title="十干变曜">{["benming", "liunian"].map(key => <div key={key}><strong>{key === "benming" ? "本命" : "流年"}</strong><div className="cetian-chips">{(aux.bianyao?.[key] || []).map((row: any) => <span key={row.bianyao}>{row.bianyao} · {row.yao}</span>)}</div></div>)}</Card>}
          </> : activeTab === "fortune" ? <>
            <Card title="大限"><div className="cetian-limit-list">{(aux.yunxian?.daxian || []).map((row: any) => <div key={row.branch}><b>{row.range}</b><span>{row.branch_name} {row.palace}</span><span>{row.xian_name} {row.buwei}</span></div>)}</div>{!aux.yunxian && core.palaces.map(row => <p key={row.branch}>{row.name} · {row.da_xian}</p>)}</Card>
            {aux.yunxian && <Card title="童限">{(aux.yunxian.tongxian || []).map((row: any) => <span key={row.age} className="cetian-inline">{row.age}岁 {row.palace}·{row.branch_name}</span>)}</Card>}
            {aux.yunxian?.xiongxian?.length > 0 && <Card title="凶限提示">{aux.yunxian.xiongxian.map((row: any, i: number) => <p key={i}><strong>{(row.stars || []).join("、")} · {row.hit}</strong><br />{Array.isArray(row.ages) ? row.ages.join("、") : row.ages} {row.text}</p>)}</Card>}
            {aux.huizhao && <Card title="会照"><Kv label="四正">{(aux.huizhao.sizheng || []).map(branch).join("、")}</Kv><Kv label="三合夹照">{(aux.huizhao.sanhe || []).map(branch).join("、")}</Kv><Kv label="对照">{branch(aux.huizhao.duizhao)}</Kv><p>{aux.huizhao.note}</p></Card>}
          </> : activeTab === "judgment" ? <Card title={settings.cetianMethod === "book" ? "断诀" : "古法格局"}>
            {settings.cetianMethod === "book" ? settings.cetianShowDuanjue ? (aux.duanjue || []).map((row: any, i: number) => <p key={i}><strong>{row.group} · {row.title}</strong><br />{row.text}</p>) : <p>已关闭断诀。</p> : settings.cetianShowFlying ? <>
              {(core.active_patterns || []).map((row, i) => <p key={i}><strong>{row.name}</strong> {row.meaning}</p>)}
              {Object.entries(core.star_flight || {}).map(([star, flight]) => <p key={star}><strong>{star} {branch(flight.from_branch)} → {branch(flight.to_branch)}</strong> {flight.nature}</p>)}
            </> : <p>已关闭飞星格局。</p>}
          </Card> : <Card title="诸星格"><p>当前显示已接入的星解与运限歌；典籍全文尚未接入。</p>{(aux.xingge || []).map((row: any) => <p key={row.star}><strong>{row.star} · {row.branch_name}</strong><br />{row.jie}<br />{row.yunxian}</p>)}</Card>}
        </TabsContent>
      </Tabs>
    </aside>}
  /></>;
}
