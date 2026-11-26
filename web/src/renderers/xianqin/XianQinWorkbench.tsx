import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Chart } from "../../types";
import { XQSelect, XQSideSection } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { getYanqinSettings, subscribeYanqin } from "../../platform/yanqin/yanqinStore.js";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { deriveShuSuanLocalCalendar } from "../shusuan/shusuanLocalCalendar";
import { LiuYaoTimePlace, liuyaoCoordinate, type LiuYaoTimePlaceValue } from "../liuyao/LiuYaoTimePlace";
import { XianQinPanel, YanfaControls } from "./XianQinPanel";
import type { XianQinCaseSnapshot } from "./xianqinCase";
import "../cetian/cetian-workbench.css";
import "./xianqin-workbench.css";

const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const GRID_BRANCHES = [5, 6, 7, 8, 4, 9, 3, 10, 2, 1, 0, 11];
const GRID_POSITIONS = ["1 / 1", "1 / 2", "1 / 3", "1 / 4", "2 / 1", "2 / 4", "3 / 1", "3 / 4", "4 / 1", "4 / 2", "4 / 3", "4 / 4"];
const STORE = "horosa.xianqin.center.v1";
type Sex = "male" | "female";
type Center = "clean" | "bazi" | "full";
type CalendarMode = "autoLunar" | "manualLunar" | "solarAsLunar";
type LunarDraft = { year: string; month: string; day: string };
type Row = { label: string; value: string };
type Section = { title: string; rows: Row[] };
type Palace = { branch: string; name: string; stars: string[] };
type MainResult = { dateStr: string; timeStr: string; lunar: { year: number; month: number; day: number; isLeap?: boolean }; palaceCards: Palace[];
  xianqin: { stars: Record<string, string>; basic_info: Record<string, string>; palaces: Record<string, { branch: string }> }; sections: Section[]; snapshot?: string };
type LoadState = { key: string; status: "loading" | "ready" | "error"; result?: MainResult; error?: string };

const TAB_SECTIONS: Record<string, string[]> = {
  overview: ["起盘", "三宫", "三星·元辰", "情性与格局"], palaces: ["十二宫", "十二宫顺序"],
  stars: ["三星·元辰", "衍生星", "二十八宿禽"], swallow: ["吞啖合战", "吞啖合战规则"],
  fortune: ["大限", "流年小限", "神煞·待校"],
};
function sexOf(value: unknown): Sex | null {
  const raw = value && typeof value === "object" && "value" in value ? (value as { value: unknown }).value : value;
  if (raw === true || raw === 1 || ["1", "男", "male", "Male", "M"].includes(String(raw))) return "male";
  if (raw === false || raw === 0 || ["0", "女", "female", "Female", "F"].includes(String(raw))) return "female";
  return null;
}
const starLabel = (name?: string) => name?.replaceAll("馬", "马").replaceAll("雞", "鸡") || "—";
function centerOf(chart: Chart): Center {
  let value = chart.params?.options?.xianqinCenterContent;
  if (value == null) { try { value = localStorage.getItem(STORE) || undefined; } catch { /* use default */ } }
  return value === "clean" || value === "full" || value === "bazi" ? value : "bazi";
}
function placeOf(chart: Chart): LiuYaoTimePlaceValue {
  const p = chart.params || {} as Chart["params"];
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""),
    latitude: liuyaoCoordinate(p.latitude ?? p.lat, "latitude"), longitude: liuyaoCoordinate(p.longitude ?? p.lon, "longitude"), cityName: String(p.cityName || p.place || "") };
}
function calendarModeOf(chart: Chart): CalendarMode {
  const value = chart.params?.options?.calendarMode ?? (chart.params as any)?.calendarMode;
  return value === "manualLunar" || value === "solarAsLunar" ? value : "autoLunar";
}
function lunarDraftOf(chart: Chart): LunarDraft {
  const params = chart.params as any;
  const field = (key: string) => String(params?.options?.[key] ?? params?.[key] ?? "");
  return { year: field("lunarYear"), month: field("lunarMonth"), day: field("lunarDay") };
}
function lunarDraftValid(draft: LunarDraft): boolean {
  return ([ [draft.year, -99999, 99999], [draft.month, 1, 12], [draft.day, 1, 30] ] as const)
    .every(([value, min, max], index) => value.trim() === "" ||
      (/^-?\d+$/.test(value.trim()) && Number(value) >= min && Number(value) <= max && (index !== 0 || Number(value) !== 0)));
}
function workspaceOf(chart: Chart) {
  return { source: chart, place: placeOf(chart), gender: sexOf(chart.params?.gender) || "male" as Sex,
    center: centerOf(chart), calendarMode: calendarModeOf(chart), lunar: lunarDraftOf(chart) };
}
function validatedResult(response: any): MainResult {
  const value = response?.Result;
  if (response?.ResultCode !== 0 || !value || !Array.isArray(value.palaceCards) || value.palaceCards.length !== 12 ||
      new Set(value.palaceCards.map((p: Palace) => p.branch)).size !== 12 ||
      !value.palaceCards.every((p: Palace) => BRANCHES.includes(p.branch) && typeof p.name === "string" && Array.isArray(p.stars)) ||
      !Array.isArray(value.sections) || !value.xianqin?.stars || !value.xianqin?.palaces || !value.xianqin?.basic_info || !value.lunar) {
    throw new Error("主命盘返回的数据不完整");
  }
  return value;
}
function SectionCards({ sections }: { sections: Section[] }) {
  if (!sections.length) return <p role="status">主命盘未返回此页的数据。</p>;
  return <>{sections.map((section, index) => <SharedCard as="section" size="sm" className={`${INFO_CARD} cetian-card`} key={`${section.title}-${index}`}>
    <SharedSectionHeader title={<>{section.title}</>} titleAs="h4" />{section.rows.map((row, i) => <div className="cetian-kv" key={`${row.label}-${i}`}><span>{row.label}</span><strong>{row.value || "—"}</strong></div>)}
  </SharedCard>)}</>;
}

export function XianQinWorkbench({ chart, onRecalculate, onWorkspaceOptionsChange, calculating = false }: {
  chart: Chart; onRecalculate?: (params: Record<string, unknown>) => void;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void; calculating?: boolean;
}) {
  const [workspaceState, setWorkspaceState] = useState(() => workspaceOf(chart));
  const workspace = workspaceState.source === chart ? workspaceState : workspaceOf(chart);
  const { place, gender, center, calendarMode, lunar } = workspace;
  const [tab, setTab] = useState("overview");
  const [quickDetailsOpen, setQuickDetailsOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [loadedCase, setLoadedCase] = useState<XianQinCaseSnapshot | null>(null);
  const [placeError, setPlaceError] = useState("");
  const [state, setState] = useState<LoadState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const settings: any = useSyncExternalStore(subscribeYanqin, getYanqinSettings as () => any);
  useEffect(() => { setLoadedCase(null); }, [chart]);
  const p = chart.params || {} as Chart["params"];
  const rawTime = String(p.time || "");
  const time = /^\d{2}:\d{2}$/.test(rawTime) ? `${rawTime}:00` : rawTime;
  const appliedSex = sexOf(p.gender);
  const savedMode = calendarModeOf(chart), savedLunar = lunarDraftOf(chart);
  const calendarOptions = p.options as Record<string, unknown> | undefined;
  const explicitMode = calendarOptions?.calendarMode ?? (p as any).calendarMode;
  const invalidSavedLunar = savedMode === "manualLunar" && !lunarDraftValid(savedLunar);
  const request = p.date && time && p.zone && appliedSex && !invalidSavedLunar ? {
    date: String(p.date), time, zone: String(p.zone), gender: appliedSex,
    ...(explicitMode ? { calendarMode: savedMode } : {}),
    ...(savedMode === "manualLunar" ? Object.fromEntries(
      ([ ["lunarYear", savedLunar.year], ["lunarMonth", savedLunar.month], ["lunarDay", savedLunar.day] ] as const)
        .filter(([, value]) => value.trim() !== "").map(([key, value]) => [key, Number(value)])) : {}),
  } : null;
  const requestKey = request ? JSON.stringify(request) : "";
  useEffect(() => {
    if (!requestKey) return;
    let active = true;
    setState({ key: requestKey, status: "loading" });
    invokeUniversalBackendRpc<any>("mingother/xianqin/main", JSON.parse(requestKey))
      .then(response => { const result = validatedResult(response); if (active) setState({ key: requestKey, status: "ready", result }); })
      .catch(reason => { if (active) setState({ key: requestKey, status: "error", error: reason instanceof Error ? reason.message : String(reason) }); });
    return () => { active = false; };
  }, [requestKey, attempt]);
  const current = state?.key === requestKey ? state : null;
  const result = current?.status === "ready" ? current.result : undefined;
  const snapshot = typeof result?.snapshot === "string" ? result.snapshot.trim() : "";
  useEffect(() => snapshot ? registerAiSnapshot("xianqin.main", () => ({ id: "xianqin.main", title: "万化仙禽主命盘", text: snapshot })) : undefined, [snapshot]);
  const calendar = useMemo(() => deriveShuSuanLocalCalendar(p), [p]);
  const pending = JSON.stringify(place) !== JSON.stringify(placeOf(chart)) || gender !== appliedSex ||
    calendarMode !== savedMode || (calendarMode === "manualLunar" && JSON.stringify(lunar) !== JSON.stringify(savedLunar));
  const applyPlace = (place = workspace.place) => {
    const latitude = liuyaoCoordinate(place.latitude, "latitude"), longitude = liuyaoCoordinate(place.longitude, "longitude");
    const hm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(place.time);
    if (!parseDateParts(place.date) || !hm || Number(hm[1]) > 23 || Number(hm[2]) > 59 || Number(hm[3] || 0) > 59 || !place.zone || latitude === undefined || longitude === undefined) {
      setPlaceError("请选择有效的日期、时间、时区和地点。"); return;
    }
    try { chartZoneCurrentCivil(new Date(), place.zone); } catch { setPlaceError("请选择有效的时区。"); return; }
    if (calendarMode === "manualLunar" && !lunarDraftValid(lunar)) {
      setPlaceError("农历年须为非零整数，月为 1–12，日为 1–30；留空按自动农历计算。"); return;
    }
    setPlaceError("");
    const lunarOptions = { lunarYear: lunar.year.trim() === "" ? "" : Number(lunar.year),
      lunarMonth: lunar.month.trim() === "" ? "" : Number(lunar.month), lunarDay: lunar.day.trim() === "" ? "" : Number(lunar.day) };
    onRecalculate?.({ date: place.date, time: place.time, zone: place.zone, latitude, longitude, lat: latitude, lon: longitude,
      cityName: place.cityName, place: place.cityName, gender, calendarMode,
      ...lunarOptions,
      options: { ...p.options, xianqinCenterContent: center, sex: gender === "male" ? 1 : 0, calendarMode, ...lunarOptions } });
  };
  const setCenter = (value: Center) => {
    setWorkspaceState({ ...workspace, center: value });
    try { localStorage.setItem(STORE, value); } catch { /* session still works */ }
    onWorkspaceOptionsChange?.({ xianqinCenterContent: value });
  };
  const sections = (result?.sections || []).filter(section => TAB_SECTIONS[tab]?.includes(section.title) && Array.isArray(section.rows));
  const stars = result?.xianqin.stars;
  const palaces = result?.xianqin.palaces;
  const tabs = [["overview", "概览"], ["palaces", "宫位"], ["stars", "星禽"], ["swallow", "吞啖"], ["fortune", "运限"], ["yanfa", "演法"]];

  return <><TechniqueQuickFunctions kind="xianqin" label="演禽" ai={false} actions={[
    { label: "起盘", onClick: () => applyPlace(), disabled: calculating || !onRecalculate },
    ...tabs.map(([value, label]) => ({ label, active: tab === value, onClick: () => { setTab(value); setQuickDetailsOpen(true); } })),
  ]} /><ResponsiveWorkbench desktopColumns="standard" desktopFill title="演禽" className="cetian-workspace xianqin-workspace" workspaceLabel="演禽工作台"
    detailsOpen={quickDetailsOpen} onDetailsOpenChange={setQuickDetailsOpen}
    settings={<aside data-workbench-settings="" className="cetian-sidebar" aria-label="演禽设置">
      <XQSideSection title="时间与地点" storageKey="xianqin.time">
        <LiuYaoTimePlace label="演禽" heading={null} referenceView className="cetian-time" value={place}
          showLocation={false} showZone
          onChange={next => { setWorkspaceState({ ...workspace, place: next }); setPlaceError(""); applyPlace(next); }} />
        {pending && <p role="status">{onRecalculate ? "输入已提交，等待盘面更新。" : "输入已修改，当前显示原盘。"}</p>}{placeError && <p role="alert">{placeError}</p>}
      </XQSideSection>
      <XQSideSection title="万化仙禽选项" storageKey="xianqin.options">
        <div className="cetian-settings-grid">
          <XQSelect label="性别" value={gender} disabled={calculating} onChange={value => setWorkspaceState({ ...workspace, gender: value })} options={[{ value: "male", label: "男" }, { value: "female", label: "女" }]} />
          <XQSelect label="入式历法" value={calendarMode} onChange={(value: CalendarMode) => {
            const nextLunar = value === "manualLunar" ? {
              year: lunar.year || String(result?.lunar.year ?? ""), month: lunar.month || String(result?.lunar.month ?? ""),
              day: lunar.day || String(result?.lunar.day ?? ""),
            } : lunar;
            setWorkspaceState({ ...workspace, calendarMode: value, lunar: nextLunar }); setPlaceError("");
          }} options={[{ value: "autoLunar", label: "自动换算农历", shortLabel: "自动农历" }, { value: "manualLunar", label: "手动农历" }, { value: "solarAsLunar", label: "公历数值入式" }]} />
          <div className="xianqin-lunar-fields cetian-wide">{([['农历年', 'year', -99999, 99999], ['农历月', 'month', 1, 12], ['农历日', 'day', 1, 30]] as const).map(([label, key, min, max]) =>
            <label key={label}><span>{label}</span><ShadcnInput aria-label={label} type="number" min={min} max={max}
              value={calendarMode === "manualLunar" ? lunar[key] : result?.lunar[key] ?? ""} disabled={calendarMode !== "manualLunar"}
              onChange={event => { setWorkspaceState({ ...workspace, lunar: { ...lunar, [key]: event.target.value } }); setPlaceError(""); }} /></label>)}</div>
          <div className="cetian-wide"><XQSelect label="中宫内容" value={center} onChange={setCenter} options={[{ value: "clean", label: "清爽留白" }, { value: "bazi", label: "四柱要素" }, { value: "full", label: "全量信息" }]} /></div>
          <p className="cetian-wide">手动农历留空时使用自动换算值；修改后点击起盘应用。演法仍使用出生日期对应的真实农历。</p>
        </div>
        <YanfaControls settings={loadedCase?.settings || settings} disabled={!!loadedCase} />
      </XQSideSection>
      <ShadcnButton className="cetian-calculate" variant="default" disabled={calculating || !onRecalculate} onClick={() => applyPlace()} type="button">{calculating ? "起盘中…" : "起盘"}</ShadcnButton>
    </aside>}
    stage={<main className="cetian-main">
      {!requestKey ? <p role="status">{invalidSavedLunar ? "已保存的手动农历无效，请在参数中修正后起盘。" : "未取数：主命盘需要日期、时间、时区和性别。"}</p> : !current || current.status === "loading" ? <p role="status">正在计算主命盘…</p> : current.status === "error" ? <div role="alert"><p>主命盘计算失败：{current.error}</p><ShadcnButton onClick={() => setAttempt(value => value + 1)} variant="outline" type="button">重试主命盘</ShadcnButton></div> : result && <>
      <div className="cetian-mobile-toolbar"><ShadcnButton unstyled type="button" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}>{zoomed ? "适合屏幕" : "放大盘面"}</ShadcnButton></div>
      <div className={`cetian-chart-viewport${zoomed ? " is-zoomed" : ""}`} role={zoomed ? "region" : undefined} aria-label={zoomed ? "演禽盘面横向滚动" : undefined} tabIndex={zoomed ? 0 : undefined}>
      <section className="cetian-grid xianqin-grid" aria-label="演禽十二宫">
        {GRID_BRANCHES.map((index, position) => {
          const branch = BRANCHES[index], row = result.palaceCards.find(item => item.branch === branch)!;
          const marks = [palaces?.tai_gong?.branch === branch ? "胎" : "", palaces?.shen_gong?.branch === branch ? "身" : ""].filter(Boolean).join("/");
          return <article key={branch} data-testid="xianqin-palace" className="cetian-palace" style={{ gridArea: GRID_POSITIONS[position] }} aria-label={`${row.name} ${branch}`}>
            <div className="cetian-stars">{row.stars.map((star, i) => <span key={`${star}-${i}`}>{star.replace(/^.*?[：:]/, "")}</span>)}</div>
            <footer><span>{marks}</span><span>{index * 10 + 1} ~ {index * 10 + 10}</span><strong>{row.name.replace(/[宫宮]$/, "")}<small>{branch}</small></strong></footer>
          </article>;
        })}
        <div className="cetian-center" style={{ gridArea: "2 / 2 / 4 / 4" }}>{center !== "clean" && <>
          <div className="cetian-pillars">{([['年', calendar.pillars.year], ['月', calendar.pillars.month], ['日', calendar.pillars.day], ['时', calendar.pillars.hour]] as const).map(([label, value]) => <div key={label}><small>{label}</small><strong>{value || "—"}</strong></div>)}</div>
          <div className="cetian-center-summary">命星：{starLabel(stars?.ming_xing)}　身星：{starLabel(stars?.shen_xing)}　胎星：{starLabel(stars?.tai_xing)}　三元：{result.xianqin.basic_info.san_yuan || "—"}</div>
          {center === "full" && <div>{result.lunar.year}年 {result.lunar.isLeap ? "闰" : ""}{result.lunar.month}月{result.lunar.day}日 · {result.xianqin.basic_info.gender}</div>}
        </>}</div>
      </section></div></>}
    </main>}
    details={<aside className="cetian-info" aria-label="演禽信息"><h3>演禽信息</h3>
      <Tabs unstyled value={tab} onValueChange={value => { if (typeof value === "string") setTab(value); }}>
        <TabsList unstyled fill aria-label="演禽信息" className="cetian-tabs">{tabs.map(([value, label]) => <TabsTrigger unstyled key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
        {tab !== "yanfa" && <TabsContent unstyled value={tab} className="cetian-tab-content">{result ? <SectionCards sections={sections} /> : <p>等待主命盘结果。</p>}</TabsContent>}
      </Tabs>
      <div hidden={tab !== "yanfa"} className="cetian-tab-content"><XianQinPanel chart={chart} embedded onCaseChange={setLoadedCase} /></div>
    </aside>}
  /></>;
}
