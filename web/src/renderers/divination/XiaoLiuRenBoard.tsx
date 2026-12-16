import { Button } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useRef, useState } from "react";
import type { Chart } from "../../types";
import { getSession, getSessionGeneration } from "../../api";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { readSmallDivinationWorkspace, smallDivinationSourceKey, smallDivinationSnapshotMeta } from "../../platform/smallDivinationCase";
import { buildXiaoLiuRenSnapshotText } from "../../ai/original/mantic/xiaoliurenSnapshot";
import {
  ACROSS_NOTE, BAI_JIE, BING_FU_DISCREPANCY_NOTE, DAO_FA_TEXT, DAO_NINE,
  DAO_RING, DAO_YI, MAIN_FA_TEXT, MAIN_PALM, MAIN_RING, SAN_JIE_TEXT, STAGE_ROLES,
  TONG_SHEN_NOTE,
} from "../../ai/original/mantic/xiaoliuren/xiaoliurenConst.js";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { TextInput, RadioSegmentedControl, SidebarSection, SwitchField } from "../../components/shared/index";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { calculateChartNative } from "../../platform/tauriBridge";
import { object } from "../../utils/resultValue";
import { invokeCnyibuNativeResult } from "../cnyibuNativeRpc";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { haptic } from "../../mobile/mobileHaptics";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import type { NativeLiurengChartResponse, XiaoLiuRenAnalysis, XiaoLiuRenNativeResult } from "./divinationTypes";
import "./wang-ji-board.css";
import "./xiao-liu-ren-board.css";

type School = "main" | "dao";
type Tab = "duan" | "shengke" | "huajie" | "jiushen" | "fa";
type Settings = { school: School; showOneThree: boolean };
type Inputs = { useTime: boolean; m: string; d: string; h: string; askEvent: string };
type Course = { lunarMonth: number; lunarDay: number; hourZhi: string; hourNum: number; key: string };
type Ke = { school: School; nums: number[]; chuan: string[]; analysis: XiaoLiuRenAnalysis; numsFrom: "time" | "manual"; momentKey: string };
type Draft = { moment: TimePlaceValue; settings: Settings; inputs: Inputs; ke: Ke | null; tab: Tab; course?: Course | null };
const settingsKey = "horosa.xiaoliuren.settings.v1";
const defaultSettings: Settings = { school: "main", showOneThree: true };
const defaultInputs: Inputs = { useTime: true, m: "", d: "", h: "", askEvent: "" };
const tabs: { value: Tab; label: string }[] = [
  { value: "duan", label: "直断" }, { value: "shengke", label: "生克" },
  { value: "huajie", label: "化解" }, { value: "jiushen", label: "九神" }, { value: "fa", label: "法诀" },
];
const mainAreas: Record<string, string> = { 留连: "1 / 1", 速喜: "1 / 2", 赤口: "1 / 3", 大安: "2 / 1", 空亡: "2 / 2", 小吉: "2 / 3" };
const daoAreas: Record<string, string> = { 留连: "1 / 1", 速喜: "1 / 2", 病符: "1 / 3", 大安: "2 / 1", 空亡: "2 / 2", 赤口: "2 / 3", 桃花: "3 / 1", 小吉: "3 / 2", 天德: "3 / 3" };
const tone: Record<string, string> = { 大安: "ji", 速喜: "ji", 小吉: "ji", 天德: "ji", 留连: "ping", 桃花: "ping", 赤口: "xiong", 空亡: "xiong", 病符: "xiong" };
const nine = DAO_NINE as Record<string, { num: number; deity: string; gua: string; wuxing: string; fangwei: string; keys: string; palm: { finger: string; jie: number } }>;
const palms = MAIN_PALM as Record<string, { finger: string; jie: number }>;
const meanings = DAO_YI as Record<string, string>;
const baiJie = BAI_JIE as Record<string, string>;
const drafts = new Map<string, Draft>();
function remember(key: string, value: Draft) {
  drafts.delete(key); drafts.set(key, value);
  while (drafts.size > 4) drafts.delete(drafts.keys().next().value!);
}
function readSettings(): Settings {
  try {
    const value = JSON.parse(localStorage.getItem(settingsKey) || "{}");
    return { school: value.school === "dao" ? "dao" : "main", showOneThree: value.showOneThree !== false };
  } catch { return defaultSettings; }
}
function sourceKey(chart: Chart) {
  return canonicalSourceValue({ account: getSession()?.user?.id || "", generation: getSessionGeneration(), workspace: smallDivinationSourceKey(chart) });
}
function initialMoment(chart: Chart): TimePlaceValue {
  const p = object(chart.params);
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""), latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"), longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"), cityName: String(p.cityName || p.place || "") };
}
function courseFrom(liureng: unknown, key: string): Course {
  const lr = object(liureng);
  const nl = object(lr.nongli), columns = object(lr.fourColumns);
  const time = String(object(columns.time).ganzi || nl.time || "");
  const hourZhi = Array.from(time)[1] || "";
  const hourNum = Array.from("子丑寅卯辰巳午未申酉戌亥").indexOf(hourZhi) + 1;
  const lunarMonth = Number(nl.monthInt), lunarDay = Number(nl.dayInt);
  if (!Number.isInteger(lunarMonth) || lunarMonth < 1 || !Number.isInteger(lunarDay) || lunarDay < 1 || !hourNum) {
    throw Error("同课历法缺少农历月日或时支，请检查时间地点。");
  }
  return { lunarMonth, lunarDay, hourZhi, hourNum, key };
}
function chips(keys: string) { return <div className="xlr-chips">{keys.split("、").map(k => <span key={k}>{k}</span>)}</div>; }
function palace(name: string, school: School, seq?: number) {
  const info = nine[name], lines = (meanings[name] || "").split("\n").filter(Boolean);
  return <article className={`xlr-reading is-${tone[name] || "ping"}`} key={`${name}-${seq || 0}`}>
    <div className="xlr-reading-head">{seq && <b className="xlr-seq">{["一", "二", "三"][seq - 1]}传</b>}<strong>{name}</strong>
      {info && <small>{school === "dao" ? `${info.gua === "中" ? "中宫" : `${info.gua}宫`} · ` : ""}{info.wuxing} · {info.fangwei}</small>}
      {seq && <em>{STAGE_ROLES[seq - 1]}</em>}</div>
    {info && chips(info.keys)}{lines.slice(2, -1).map((line, i) => <p key={i}>{line}</p>)}
    {lines.length > 2 && <footer>{lines[lines.length - 1]}</footer>}
  </article>;
}

export function XiaoLiuRenBoard({ chart }: { chart: Chart }) {
  const key = sourceKey(chart);
  return <XiaoLiuRenWorkspace key={key} chart={chart} source={key} />;
}
function XiaoLiuRenWorkspace({ chart, source }: { chart: Chart; source: string }) {
  const stored = (readSmallDivinationWorkspace(chart)?.state || drafts.get(source)) as Draft | undefined;
  const [moment, setMoment] = useState(() => stored?.moment || initialMoment(chart));
  const [settings, setSettings] = useState<Settings>(() => stored?.settings || readSettings());
  const [inputs, setInputs] = useState<Inputs>(() => stored?.inputs || defaultInputs);
  const [ke, setKe] = useState<Ke | null>(() => stored?.ke || null);
  const [tab, setTab] = useState<Tab>(() => stored?.tab || "duan");
  const [course, setCourse] = useState<Course | null>(() => stored?.course || null);
  const [calendarError, setCalendarError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [recastMoment, setRecastMoment] = useState<string | null>(null);
  const [castSeq, setCastSeq] = useState(0);
  const [selectedPalace, setSelectedPalace] = useState<string | null>(null);
  const requestId = useRef(0);
  const draft = useRef<Draft>({ moment, settings, inputs, ke, tab, course });
  draft.current = { moment, settings, inputs, ke, tab, course };
  const momentKey = JSON.stringify(moment);
  const waitingForCalendar = inputs.useTime && course?.key !== momentKey;
  const castDisabled = loading || waitingForCalendar;
  useEffect(() => () => { requestId.current++; remember(source, draft.current); }, [source]);
  useEffect(() => { try { localStorage.setItem(settingsKey, JSON.stringify(settings)); } catch { /* session only */ } }, [settings]);
  useEffect(() => {
    if (stored?.course?.key === momentKey && retry === 0) return;
    let live = true;
    setCourse(null); setCalendarError("");
    const latitude = parseCoordinateDegrees(moment.latitude, "latitude"), longitude = parseCoordinateDegrees(moment.longitude, "longitude");
    if (!moment.date || !moment.time || !moment.zone || latitude === undefined || longitude === undefined) {
      setCalendarError("请填写完整的起课时间和地点。"); return () => { live = false; };
    }
    const p = object(chart.params), options = object(p.options), calendarOptions: Record<string, unknown> = {};
    for (const name of ["timeAlg", "after23NewDay", "lateZiHourUseNextDay"]) if (options[name] !== undefined) calendarOptions[name] = options[name];
    calculateChartNative<NativeLiurengChartResponse>({ kind: "liureng-gods", name: "小六壬同课", params: { ...p, ...moment, latitude, longitude, options: calendarOptions } })
      .then(value => { if (live) setCourse(courseFrom(value?.result?.liureng, momentKey)); })
      .catch(cause => { if (live) setCalendarError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { live = false; };
  }, [momentKey, retry]);

  const cast = async (nums: number[], school: School, numsFrom: Ke["numsFrom"], usedMoment: string) => {
    const id = ++requestId.current;
    if (nums.length !== 3 || nums.some(v => !Number.isInteger(v) || v < 1 || v > 100000)) {
      setKe(null); setLoading(false); setError("请录入有效三数（月／日／时，均为 1–100000 的整数）。");
      invalidateTechniqueSnapshot("xiaoliuren"); return;
    }
    setLoading(true); setError(""); invalidateTechniqueSnapshot("xiaoliuren");
    try {
      const result = await invokeCnyibuNativeResult<XiaoLiuRenNativeResult | null>("cnyibu/interpretation-history", { family: "xiaoliuren", method: "qiKe", args: [{ m: nums[0], d: nums[1], h: nums[2], school }] }, { requireFalse: ["completeModuleAvailable"], label: "小六壬" });
      const chuan = Array.isArray(result?.chuan) ? result.chuan : result?.analysis?.chuan;
      const ring = school === "dao" ? DAO_RING : MAIN_RING;
      if (!Array.isArray(chuan) || chuan.length !== 3 || chuan.some((name: string) => !ring.includes(name)) || !result?.analysis) throw Error("起课结果缺少完整三传或判读。");
      if (id !== requestId.current) return;
      setKe({ school, nums: [...nums], chuan, analysis: result.analysis, numsFrom, momentKey: usedMoment });
      setCastSeq(seq => seq + 1);
      setSelectedPalace(null);
      setLoading(false);
      haptic("medium");
    } catch (cause) {
      if (id === requestId.current) { setKe(null); setLoading(false); setError(cause instanceof Error ? cause.message : String(cause)); }
    }
  };
  // A time/place edit triggers a new course only when clock-based input was active.
  useEffect(() => {
    if (course && recastMoment === course.key && ke && inputs.useTime) {
      setRecastMoment(null);
      void cast([course.lunarMonth, course.lunarDay, course.hourNum], settings.school, "time", course.key);
    }
  }, [course?.key, recastMoment]);
  const pendingTime = Boolean(recastMoment);
  const shown = !loading && !pendingTime && ke?.school === settings.school ? ke : null;
  useEffect(() => {
    if (!shown) { invalidateTechniqueSnapshot("xiaoliuren"); return; }
    const timeLines = [`时间:${moment.date} ${moment.time} ${moment.zone}`, `地点:${moment.cityName || "未命名地点"} ${String(moment.longitude ?? "")} ${String(moment.latitude ?? "")}`];
    if (course?.key === momentKey) timeLines.push(`农历:${course.lunarMonth}月${course.lunarDay}日 · ${course.hourZhi}时`);
    const text = buildXiaoLiuRenSnapshotText(shown, inputs.askEvent, { timeLines, showOneThree: settings.showOneThree, numsFrom: shown.numsFrom });
    if (text) saveTechniqueSnapshot("xiaoliuren", text, { tab: "xiaoliuren", builder: "buildXiaoLiuRenSnapshotText", source: "ai/original/mantic/xiaoliurenSnapshot", school: shown.school, ...smallDivinationSnapshotMeta(chart, { moment, settings, inputs, ke: shown, tab, course }, text) });
  }, [chart, shown, inputs, settings, tab, momentKey, course]);
  const changeMoment = (next: TimePlaceValue) => {
    const nextKey = JSON.stringify(next);
    if (inputs.useTime && nextKey !== momentKey) {
      requestId.current++; setLoading(false); invalidateTechniqueSnapshot("xiaoliuren");
      setRecastMoment(ke ? nextKey : null);
    }
    setMoment(next);
  };
  const selectSchool = (school: School) => {
    haptic("selection");
    requestId.current++; setLoading(false); setSettings(old => ({ ...old, school }));
    if (ke && !recastMoment) void cast(ke.nums, school, ke.numsFrom, ke.momentKey);
  };
  const start = () => {
    setRecastMoment(null);
    if (inputs.useTime) {
      if (!course || course.key !== momentKey) { setError(calendarError || "请等待占时农历，或改用手动三数。"); return; }
      void cast([course.lunarMonth, course.lunarDay, course.hourNum], settings.school, "time", course.key);
    } else void cast([inputs.m, inputs.d, inputs.h].map(Number), settings.school, "manual", momentKey);
  };
  const analysis: XiaoLiuRenAnalysis = shown?.analysis || {};
  const ring: string[] = shown?.school === "dao" ? DAO_RING : MAIN_RING;
  const body = () => {
    if (tab === "fa") return <><pre className="xlr-rule">{settings.school === "dao" ? DAO_FA_TEXT : MAIN_FA_TEXT}</pre><pre className="xlr-rule">{SAN_JIE_TEXT}</pre></>;
    if (tab === "huajie") return <><div className="xlr-info-list">{!shown ? "起课后显示被克之传与拜解。" : analysis.baiJie?.length ? analysis.baiJie.map((row, i) => <div key={i}><span>{row.victim}被{row.aggressor}克</span><b>拜 {row.bai} 化解</b></div>) : "本课无被克之传，无需拜解。"}</div><h4>五行受克 · 拜解一览</h4><div className="xlr-bai">{Object.entries(baiJie).map(([name, deity]) => <div key={name}><span>{name}</span><small>拜</small><b>{deity}</b></div>)}</div></>;
    if (!shown) return <p className="wangji-empty">{tab === "duan" ? "左栏起课后显示三传断语。" : tab === "shengke" ? "起课后显示相邻两传生克。" : "起课后显示九神／六宫。"}</p>;
    if (tab === "duan") return <div className="xlr-readings">{shown.chuan.map((name, i) => palace(name, shown.school, i + 1))}{(analysis.teLi || []).map((row, i) => <article className="xlr-reading" key={i}><strong>特例</strong><p>{row.text}</p></article>)}</div>;
    if (tab === "shengke") return shown.school === "main" ? <p className="xlr-note">主流六宫不调取五行生克（以各宫吉凶直断）。</p> : <div className="xlr-info-list">{(analysis.pairs || []).map((row, i) => <div key={i}><span>{row.relText}</span><b>{row.duan || row.rel}</b></div>)}{analysis.across && settings.showOneThree && <div><span>一↔三</span><b>{analysis.across.rel} —— {ACROSS_NOTE}</b></div>}<p className="xlr-note">{TONG_SHEN_NOTE}</p></div>;
    return <div className="xlr-readings">{ring.map(name => palace(name, shown.school))}{shown.school === "dao" && <p className="xlr-note">{BING_FU_DISCREPANCY_NOTE}</p>}</div>;
  };
  const settingsPanel = <aside data-workbench-settings="" className="wangji-settings" aria-label="小六壬设置"><h3>小六壬设置</h3>
      <SidebarSection title="时间与地点" collapsible={false}><TimePlaceControls label="小六壬" value={moment} onChange={changeMoment} referenceView heading={null} className="wangji-time-place" onApply={next => { changeMoment(next); setRetry(x => x + 1); }} /></SidebarSection>
      <SidebarSection title="起课参数" storageKey="xlr.controls"><div className="xlr-controls">
        <div className="wangji-field"><span>流派</span><RadioSegmentedControl ariaLabel="小六壬流派" size="sm" value={settings.school} onChange={selectSchool} options={[{ value: "main", label: "主流六宫" }, { value: "dao", label: "道门九宫" }]} /></div>
        {settings.school === "dao" && <SwitchField size="sm" label="一↔三" subtitle="跨传关系行（文档无定论，仅列关系）" checked={settings.showOneThree} onChange={showOneThree => setSettings(old => ({ ...old, showOneThree }))} />}
        <SwitchField size="sm" label="取数" subtitle={inputs.useTime ? `按占时（农历${course?.key === momentKey ? course.lunarMonth : "?"}月${course?.key === momentKey ? course.lunarDay : "?"}日·${course?.key === momentKey ? course.hourZhi : "?"}时）` : "手动三数"} checked={inputs.useTime} onChange={useTime => { if (!useTime) setRecastMoment(null); setInputs(old => ({ ...old, useTime })); }} />
        {!inputs.useTime && <label className="wangji-field"><span>三数</span><div className="xlr-numbers">{(["m", "d", "h"] as const).map((name, i) => <TextInput key={name} aria-label={["月数", "日数", "时数"][i]} type="number" min={1} max={100000} placeholder={["月", "日", "时"][i]} value={inputs[name]} onChange={event => { const value = event.currentTarget.value; setInputs(old => ({ ...old, [name]: value })); }} />)}</div></label>}
        <label className="wangji-field"><span>问事</span><TextInput aria-label="问事" placeholder="所占何事" value={inputs.askEvent} onChange={event => { const value = event.currentTarget.value; setInputs(old => ({ ...old, askEvent: value })); }} /></label>
        <Button className="xlr-cast" onClick={start} disabled={castDisabled} variant="outline" type="button">起课</Button>
        {error && <p role="alert" className="wangji-error">{error}</p>}{calendarError && inputs.useTime && <p role="alert" className="wangji-error">{calendarError} <Button size="sm" onClick={() => setRetry(x => x + 1)} variant="outline" type="button">重试</Button></p>}{loading && <p role="status">正在起课…</p>}
      </div></SidebarSection>
    </aside>;
  const stage = <main className="wangji-center" aria-label="小六壬盘面">{shown ? <article className="wangji-board xlr-board">
      <header><div><h2>{shown.school === "dao" ? "道门九宫" : "主流六宫"}</h2><span>三数 {shown.nums.join("、")} · 自大安作一顺数</span></div><span className="xlr-summary">{shown.chuan.map((name, i) => `${["一", "二", "三"][i]}传${name}`).join(" · ")}</span></header>
      <div className="xlr-grid" key={`xlr-grid-${castSeq}`}>{ring.map(name => { const info = nine[name], palm = shown.school === "dao" ? info?.palm : palms[name]; const hits = shown.chuan.flatMap((v, i) => v === name ? [i + 1] : []); const area = (shown.school === "dao" ? daoAreas : mainAreas)[name]?.split(" / ");
        const isSelected = selectedPalace === name;
        const togglePalace = () => { haptic("selection"); setSelectedPalace(prev => prev === name ? null : name); };
        return <div key={name} role="button" tabIndex={0} aria-pressed={isSelected}
          aria-label={`${name}宫${hits.length ? ` ${hits.map(i => `${["一", "二", "三"][i - 1]}传`).join("、")}` : ""}`}
          data-chuan-step={hits[0] || undefined}
          data-selected={isSelected || undefined}
          onClick={togglePalace}
          onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePalace(); } }}
          className={`xlr-cell is-${tone[name] || "ping"}${hits.length ? " is-active" : ""}${isSelected ? " is-selected" : ""}`}
          style={area ? { gridRow: area[0], gridColumn: area[1] } : undefined}>
          <div className="xlr-cell-seqs">{hits.map(i => <span key={i} className="xlr-seq">{["一", "二", "三"][i - 1]}传</span>)}</div>
          {palm && <small>{palm.finger}·第{["一", "二", "三"][palm.jie - 1]}节</small>}<strong>{name}{shown.school === "dao" && <sup>{info?.num}</sup>}</strong>
          {shown.school === "dao" && <small>{info?.deity}</small>}{info && <span>{shown.school === "dao" ? `${info.gua === "中" ? "中宫" : info.gua} · ` : ""}{info.wuxing} · {info.fangwei}</span>}{info && <small>{info.keys}</small>}
        </div>; })}</div>
      {selectedPalace && nine[selectedPalace] && (
        <div className="xlr-inspect" role="status" aria-label={`已选${selectedPalace}宫详解`}>
          <strong>{selectedPalace}</strong>
          <span>{nine[selectedPalace].wuxing} · {nine[selectedPalace].fangwei} · {nine[selectedPalace].keys}</span>
        </div>
      )}
      <div className="xlr-flow" key={`xlr-flow-${castSeq}`}>{shown.chuan.map((name, i) => <div className="xlr-flow-step" data-chuan-step={i + 1} key={i}><em>{["一", "二", "三"][i]}传 · {STAGE_ROLES[i]}</em><div><strong>{name}</strong> <small>{nine[name]?.wuxing} · {nine[name]?.fangwei}</small></div>{nine[name] && chips(nine[name].keys)}</div>)}</div>
    </article> : <div className="wangji-empty flex flex-col items-center gap-3">
      <p className="m-0">{loading || (pendingTime && !calendarError) ? "正在按当前占时起课…" : calendarError && pendingTime ? calendarError : error || "请录三数或按当前占时起课。"}</p>
      {waitingForCalendar && !calendarError && !pendingTime && <p role="status" className="m-0">正在准备占时农历…</p>}
      {!loading && !pendingTime && (
        <Button variant="default" size="sm" onClick={start} disabled={castDisabled} type="button">
          立即起课
        </Button>
      )}
    </div>}</main>;
  const details = <aside className="wangji-information" aria-label="课传判读"><h3>课传判读</h3><WorkbenchInfoTabs label="课传判读" items={tabs} value={tab} onChange={setTab}>{body()}</WorkbenchInfoTabs></aside>;
  const xlrPlainResult = shown
    ? {
        title: shown.chuan.join(" → "),
        subBadge: shown.school === "dao" ? "道门九宫" : "主流六宫",
        detailNote: `三数 ${shown.nums.join("、")} · 初传起因「${shown.chuan[0]}」、中传经过「${shown.chuan[1]}」、末传结局「${shown.chuan[2]}」。`,
      }
    : undefined;
  return <CnyibuDualPersonaWrapper kind="xiaoliuren" title="小六壬" chart={chart} result={xlrPlainResult}>
  <ResultShell kind="xiaoliuren" rootClassName="xlr-shell xy-workbench-frame" ariaLabel="小六壬结果">
    <TechniqueQuickFunctions kind="xiaoliuren" label="小六壬" save hasResult={Boolean(shown)}
      actions={[{ label: "起课", desktopOnly: true, onClick: start, disabled: castDisabled }]} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="小六壬" className="wangji-workspace xlr-workspace mundane-mobile-workbench"
      overlayClassName="mundane-mobile-overlay" settings={settingsPanel} details={details}
      desktopContent={<>{settingsPanel}{stage}{details}</>}
      stage={<div className="mundane-mobile-stage">
        <div className="mundane-mobile-actions"><Button variant="default" onClick={start} disabled={castDisabled} type="button">起课</Button></div>
        {error && <p role="alert" className="wangji-error">{error}</p>}
        {calendarError && inputs.useTime && <p role="alert" className="wangji-error">{calendarError} <Button size="sm" onClick={() => setRetry(x => x + 1)} variant="outline" type="button">重试</Button></p>}
        {loading && <p role="status">正在起课…</p>}
        {shown ? <div className="xlr-mobile-chart-scroll" role="region" aria-label="小六壬盘面放大查看" tabIndex={0}>{stage}</div> : stage}
      </div>} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}
