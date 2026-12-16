import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Button as ShadcnButton } from "@/components/ui/button";
import { randomInt } from "../../platform/castRandom";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Chart } from "../../types";
import { getSession, getSessionGeneration } from "../../api";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { TextInput, FieldSelect, SidebarSection } from "../../components/shared/index";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import { ManticReadingSections } from "./ManticReadingSections";
import { asRecordList } from "./divinationTypes";
import { ResultShell } from "../result-shell/ResultShell";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { literal, object } from "../../utils/resultValue";
import { buildHuangJiSnapshotText } from "../../ai/original/eastern/huangjiSnapshot";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { huangjiCaseSourceKey, huangjiCaseSnapshotText, huangjiSnapshotMeta, isOwnHuangjiCase, readHuangjiWorkspace } from "../../platform/huangjiCase";
import "./wang-ji-board.css";

type Method = "datetime" | "number" | "direction" | "character";
type InfoTab = "overview" | "gua" | "xinyi" | "classics" | "history";
type NumericKey = "upperNum" | "lowerNum" | "upperStrokes" | "lowerStrokes";
type NumericInputs = Record<NumericKey, string>;
type Options = { historyYear: number; classicKey: string; xinyiMethod: Method; upperNum: number; lowerNum: number;
  upperStrokes: number; lowerStrokes: number; objectGua: string; direction: string };
const METHODS: { value: Method; label: string }[] = [
  { value: "number", label: "先天数起卦" }, { value: "datetime", label: "年月日時起卦" },
  { value: "direction", label: "后天方位起卦" }, { value: "character", label: "字数起卦" },
];
const TABS: { value: InfoTab; label: string }[] = [
  { value: "overview", label: "概览" }, { value: "gua", label: "卦象" }, { value: "xinyi", label: "心易" },
  { value: "classics", label: "经典" }, { value: "history", label: "年表" },
];
const TRIGRAMS = ["乾", "兌", "離", "震", "巽", "坎", "艮", "坤"];
const DIRECTIONS = ["北", "西南", "東", "東南", "南", "中", "西北", "西", "東北"];
const DEFAULT_CLASSIC = "huangji_jingshi_shu";
const optionList = (values: string[]) => values.map(value => ({ value, label: value }));
const text = (value: unknown) => value == null || value === "" ? "—" : literal(value);
const list = (value: unknown): Record<string, unknown>[] => asRecordList(value);
const rawList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

type Draft = { moment: TimePlaceValue; options: Options; historyInput: string; section: number;
  numberInputs: NumericInputs; classicView: "section" | "catalog"; tab: InfoTab };
const drafts = new Map<string, Draft>();
function draftKey(chart?: Chart) {
  return chart ? canonicalSourceValue({ account: getSession()?.user?.id || "", generation: getSessionGeneration(),
    source: huangjiCaseSourceKey(chart) }) : null;
}
function rememberDraft(key: string | null, draft: Draft) {
  if (!key) return;
  drafts.delete(key);
  drafts.set(key, draft);
  while (drafts.size > 4) drafts.delete(drafts.keys().next().value!);
}

function momentFrom(chart?: Chart): TimePlaceValue {
  const p = object(chart?.params);
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""),
    latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"), longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"),
    cityName: String(p.cityName || p.place || "") };
}
function optionsFrom(chart: Chart | undefined, result: Record<string, unknown>): Options {
  const p = object(chart?.params?.options);
  const num = (key: string, fallback: number) => Number.isInteger(Number(p[key])) ? Number(p[key]) : fallback;
  const method = METHODS.find(item => item.value === p.xinyiMethod)?.value || "datetime";
  return { historyYear: num("historyYear", Number(result.historyYear) || new Date().getFullYear()),
    classicKey: String(p.classicKey || object(result.classics).selectedKey || DEFAULT_CLASSIC), xinyiMethod: method,
    upperNum: num("upperNum", 5), lowerNum: num("lowerNum", 10), upperStrokes: num("upperStrokes", 5),
    lowerStrokes: num("lowerStrokes", 8), objectGua: String(p.objectGua || "離"), direction: String(p.direction || "南") };
}
function numberInputsFrom(options: Options): NumericInputs {
  return { upperNum: String(options.upperNum), lowerNum: String(options.lowerNum),
    upperStrokes: String(options.upperStrokes), lowerStrokes: String(options.lowerStrokes) };
}
function validNumberInput(value: string) {
  const n = Number(value);
  return value.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= 1000000000;
}
function numberPosition(value: unknown, length: number) {
  const number = Number(value);
  return Number.isFinite(number) ? ((number - 1) % length + length) % length + 1 : "—";
}
function HexCards({ raw, glyphs, definitions }: { raw: Record<string, unknown>; glyphs: Record<string, unknown>; definitions: Array<[string, string, string?]> }) {
  return <div className={`wangji-hex-grid ${definitions.length === 4 ? "is-macro" : ""}`}>
    {definitions.map(([key, label, moving]) => <div className={`wangji-hex${key === "正卦" ? " is-primary" : ""}`} key={key}>
      <span className="wangji-glyph" aria-hidden="true">{String(glyphs[String(raw[key] ?? "")] || "")}</span>
      <strong>{text(raw[key])}</strong><small>{label}{moving && raw[moving] != null ? ` · 动爻${String(raw[moving])}` : ""}</small>
    </div>)}
  </div>;
}

function FullTextDisclosure({ value }: { value: string }) {
  const [open, setOpen] = useState(false);
  return <details className="wangji-full-text" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>皇极经世全文</summary>
    {open && <p className="wangji-classic-content">{value}</p>}
  </details>;
}

export function WangJiBoard({ chart, result, onRecalculate, calculating = false }: {
  chart?: Chart; result: Record<string, unknown>; onRecalculate?: (params: Record<string, unknown>) => void; calculating?: boolean;
}) {
  const raw = object(result.raw), classics = object(result.classics), xinyi = object(result.xinyi);
  const key = draftKey(chart);
  const saved = useMemo(() => readHuangjiWorkspace(chart), [key]);
  const initial = key ? drafts.get(key) : undefined;
  const [moment, setMoment] = useState(() => saved ? momentFrom(chart) : initial?.moment || momentFrom(chart));
  const [options, setOptions] = useState(() => saved ? optionsFrom(chart, result) : initial?.options || optionsFrom(chart, result));
  const [historyInput, setHistoryInput] = useState(() => saved ? String(options.historyYear) : initial?.historyInput ?? String(options.historyYear));
  const [numberInputs, setNumberInputs] = useState(() => saved ? numberInputsFrom(options) : initial?.numberInputs || numberInputsFrom(options));
  const [section, setSection] = useState(() => saved?.state.classicSectionIndex ?? initial?.section ?? 0);
  const [classicView, setClassicView] = useState<"section" | "catalog">(() => saved?.state.classicView || initial?.classicView || "section");
  const [tab, setTab] = useState<InfoTab>(() => saved?.state.tab || initial?.tab || "overview");
  const [error, setError] = useState("");
  // A new result can change the source time or restored chart; never label the old result with draft fields.
  const sourceKey = key || JSON.stringify(result);
  const [liveSource, setLiveSource] = useState(sourceKey);
  const appliedSource = useRef(sourceKey);
  const appliedChart = useRef(chart);
  const liveDraft = useRef<Draft>({ moment, options, historyInput, numberInputs, section, classicView, tab });
  liveDraft.current = { moment, options, historyInput, numberInputs, section, classicView, tab };
  useEffect(() => {
    if (appliedSource.current === sourceKey) return;
    const previous = appliedChart.current;
    appliedChart.current = chart;
    appliedSource.current = sourceKey;
    setLiveSource(sourceKey);
    const nextOptions = optionsFrom(chart, result);
    setMoment(momentFrom(chart)); setOptions(nextOptions);
    setHistoryInput(String(nextOptions.historyYear)); setNumberInputs(numberInputsFrom(nextOptions)); setError("");
    if (saved || previous?.id !== chart?.id) {
      setSection(saved?.state.classicSectionIndex ?? 0); setClassicView(saved?.state.classicView || "section");
      setTab(saved?.state.tab || "overview");
    } else if (object(previous?.params.options).classicKey !== object(chart?.params.options).classicKey) setSection(0);
  }, [sourceKey]);
  useEffect(() => () => rememberDraft(key, liveDraft.current), [key]);
  const sectionList = list(classics.sections);
  const meta = list(classics.meta);
  const selectedClassic = meta.find(item => item.key === classics.selectedKey);
  const classicOptions = meta.length ? meta.map(item => ({ value: String(item.key), label: String(item.title) }))
    : [{ value: DEFAULT_CLASSIC, label: "皇極經世書" }];
  const safeSection = Math.max(0, Math.min(section, Math.max(0, sectionList.length - 1)));
  const resultSections = list(result.sections);
  const isChanged = JSON.stringify(moment) !== JSON.stringify(momentFrom(chart)) ||
    JSON.stringify(options) !== JSON.stringify(optionsFrom(chart, result)) || historyInput !== String(options.historyYear) ||
    JSON.stringify(numberInputs) !== JSON.stringify(numberInputsFrom(options));
  const hasResult = Object.keys(raw).length > 0;
  const snapshot = useMemo(() => {
    if (!hasResult || calculating || isChanged || liveSource !== sourceKey || (result.huangjiWorkspace && !saved)) return "";
    try { return chart ? huangjiCaseSnapshotText(chart, { classicSectionIndex: safeSection, classicView, tab })
      : buildHuangJiSnapshotText(result, xinyi, { classicSectionIndex: safeSection }); } catch { return ""; }
  }, [result, hasResult, calculating, isChanged, liveSource, sourceKey, safeSection, classicView, tab, saved]);
  useEffect(() => {
    invalidateTechniqueSnapshot("huangji");
    if (snapshot) saveTechniqueSnapshot("huangji", snapshot, chart
      ? huangjiSnapshotMeta(chart, { classicSectionIndex: safeSection, classicView, tab }, snapshot) : { tab: "皇极经世" });
  }, [snapshot, sourceKey, safeSection, classicView, tab]);

  const request = (next: Options, at = moment, numbers = numberInputs, history = historyInput) => {
    const latitude = parseCoordinateDegrees(at.latitude, "latitude"), longitude = parseCoordinateDegrees(at.longitude, "longitude");
    if (!at.date || !at.time || !at.zone || latitude === undefined || longitude === undefined) {
      setError("请先填写完整的起盘时间、时区和地点。"); return;
    }
    const historyYear = Number(history);
    if (!history.trim() || !Number.isInteger(historyYear) || historyYear < -4712 || historyYear > 9999 || historyYear !== next.historyYear) {
      setError("历史年须在 -4712 至 9999 之间。"); return;
    }
    const activeNumbers: NumericKey[] = next.xinyiMethod === "number" ? ["upperNum", "lowerNum"]
      : next.xinyiMethod === "character" ? ["upperStrokes", "lowerStrokes"] : [];
    if (activeNumbers.some(key => !validNumberInput(numbers[key]))) {
      setError("卦数和笔画须为 1 至 1000000000 的整数。"); return;
    }
    setError("");
    onRecalculate?.({ ...object(chart?.params), technique: "wangji", ...at, latitude, longitude,
      options: { ...object(chart?.params?.options), ...next } });
  };
  const changeTimePlace = (at: TimePlaceValue) => {
    setMoment(at);
    if (!isOwnHuangjiCase(chart)) request(options, at);
  };
  const updateOption = <K extends keyof Options>(key: K, value: Options[K]) => {
    const next = { ...options, [key]: value }; setOptions(next); request(next);
  };
  const commitHistory = () => {
    const value = Number(historyInput);
    if (!historyInput.trim() || !Number.isInteger(value) || value < -4712 || value > 9999) { setError("历史年须在 -4712 至 9999 之间。"); return; }
    if (value !== options.historyYear) updateOption("historyYear", value);
  };
  const numeric = (label: string, key: NumericKey) =>
    <label className="wangji-field"><span>{label}</span><TextInput type="number" min={1} max={1000000000} value={numberInputs[key]}
      onChange={event => {
        const value = event.currentTarget.value;
        const inputs = { ...numberInputs, [key]: value };
        setNumberInputs(inputs);
        if (!validNumberInput(value)) return;
        const next = { ...options, [key]: Number(value) };
        setOptions(next); request(next, moment, inputs);
      }}
      onBlur={() => { if (!validNumberInput(numberInputs[key])) setError("卦数和笔画须为 1 至 1000000000 的整数。"); }} aria-label={label} /></label>;
  const glyphs = object(result.guaUnicode), gz = rawList(raw["干支"]), wangxiang = object(rawList(result.wangxiang)[1]);
  const overview = resultSections.filter(item => ["起盘", "元会运世"].includes(String(item.title ?? "")));
  const guaSections = resultSections.filter(item => ["天道卦", "人事卦"].includes(String(item.title ?? "")));
  const history = list(result.history);
  const settings = <aside data-workbench-settings="" className="wangji-settings" aria-label="皇极经世设置">
      <h3>皇极经世设置</h3>
      <SidebarSection title="时间与地点" storageKey="huangji.moment">
        <TimePlaceControls label="皇极经世" value={moment} onChange={changeTimePlace} heading={null} className="" onApply={changeTimePlace} />
      </SidebarSection>
      <SidebarSection title="皇极选项" storageKey="huangji.s0"><div className="wangji-form-grid">
        <label className="wangji-field"><span>历史年</span><TextInput type="number" min={-4712} max={9999} aria-label="历史年"
          value={historyInput} onChange={event => {
            const value = event.currentTarget.value;
            setHistoryInput(value);
            const year = Number(value);
            if (value.trim() && Number.isInteger(year) && year >= -4712 && year <= 9999) {
              const next = { ...options, historyYear: year };
              setOptions(next); request(next, moment, numberInputs, value);
            }
          }} onBlur={commitHistory}
          onKeyDown={event => { if (event.nativeEvent.isComposing || event.keyCode === 229) return; if (event.key === "Enter") { event.currentTarget.blur(); } }} /></label>
        <FieldSelect label="经典" value={options.classicKey} options={classicOptions} onChange={value => { setSection(0); updateOption("classicKey", value); }} />
        <FieldSelect className="wangji-wide" label="典籍章节" value={String(safeSection)} onChange={value => setSection(Number(value))}
          options={sectionList.length ? sectionList.map((item, i) => ({ value: String(i), label: String(item.title || `第${i + 1}节`) })) : [{ value: "0", label: "暂无章节" }]} />
        <FieldSelect label="典籍显示" value={classicView} onChange={setClassicView} options={[{ value:"section", label:"选中章节" }, { value:"catalog", label:"章节目录" }]} />
        <div className="wangji-field"><span>历史抽取</span><ShadcnButton onClick={() => {
          try {
            const year = 1900 + randomInt(201), next = { ...options, historyYear: year };
            setHistoryInput(String(year)); setOptions(next); request(next, moment, numberInputs, String(year));
          } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
        }} variant="outline" type="button">随机历史年</ShadcnButton></div>
      </div></SidebarSection>
      <SidebarSection title="心易发微" storageKey="huangji.s1"><div className="wangji-form-grid">
        <FieldSelect className="wangji-wide" label="起卦法" value={options.xinyiMethod} options={METHODS} onChange={value => updateOption("xinyiMethod", value)} />
        {options.xinyiMethod === "number" && <>{numeric("上卦数", "upperNum")}{numeric("下卦数", "lowerNum")}</>}
        {options.xinyiMethod === "character" && <>{numeric("上/左笔画", "upperStrokes")}{numeric("下/右笔画", "lowerStrokes")}</>}
        {options.xinyiMethod === "direction" && <><FieldSelect label="物象" value={options.objectGua} options={optionList(TRIGRAMS)} onChange={value => updateOption("objectGua", value)} />
          <FieldSelect label="方位" value={options.direction} options={optionList(DIRECTIONS)} onChange={value => updateOption("direction", value)} /></>}
      </div></SidebarSection>
      <div className="wangji-actions"><ShadcnButton variant="default" disabled={!onRecalculate || calculating} onClick={() => request(options)} type="button">起盘</ShadcnButton>
        <ShadcnButton disabled={!onRecalculate || calculating} onClick={() => request(options)} variant="outline" type="button">起心易</ShadcnButton></div>
      {error && <p role="alert" className="wangji-error">{error}</p>}
      {calculating && <p role="status">正在起盘，当前显示上一次结果。</p>}
      {!calculating && isChanged && <p role="status">时间、地点或选项已修改，请起盘更新结果。</p>}
    </aside>;
  const stage = <main className="wangji-center" aria-label="皇极经世盘面">
      {!hasResult ? <p role="status">当前没有皇极经世结果，请起盘。</p> : <article className="wangji-board huangji-chart" data-testid="wangji-conclusion" aria-label="皇极经世结论">
        <header className="classical-mantic-header"><h2>皇极经世</h2><span>{text(raw["日期"])}</span></header>
        <div className="wangji-cycles" aria-label="会运世">{[["会", "會", 12, "一元十二会"], ["运", "運", 30, "一会三十运"], ["世", "世", 12, "一运十二世"]].map(([label,key,len,note]) => <div key={String(key)}><span>{label}</span><strong>{numberPosition(raw[String(key)], Number(len))}</strong><small>{note}</small></div>)}</div>
        <div className="huangji-hexagrams">
          <section aria-label="天道卦"><h4>天道卦</h4><HexCards raw={raw} glyphs={glyphs} definitions={[["正卦","正卦"],["運卦","运卦","運卦動爻"],["世卦","世卦","世卦動爻"],["旬卦","旬卦","旬卦動爻"]]} /></section>
          <section aria-label="人事卦"><h4>人事卦</h4><HexCards raw={raw} glyphs={glyphs} definitions={[["年卦","年卦"],["月卦","月卦"],["日卦","日卦"],["時卦","时卦"],["分卦","分卦"]]} /></section>
        </div>
        <div className="wangji-meta-grid classical-mantic-meta" aria-label="历法资料"><div><span>节气</span><strong>{text(result.solarTerm)}</strong></div>
          <div><span>旺相</span><strong>旺{text(wangxiang["旺"])} · 相{text(wangxiang["相"])}</strong></div>
          <div><span>农历</span><strong>{text(object(result.lunarDate).text)}</strong></div>
          <div className="wangji-ganzhi"><span>干支</span><div>{["年柱", "月柱", "日柱", "时柱", "分柱"].map((label,i) => <div key={label}><small>{label}</small><strong>{text(gz[i])}</strong></div>)}</div></div>
        </div>
      </article>}
    </main>;
  const details = <aside className="wangji-information" data-workbench-inspector="pane" aria-label="皇极信息"><h3>皇极信息</h3><WorkbenchInfoTabs label="皇极信息" value={tab} items={TABS} onChange={setTab} panelClassName="classical-mantic-reading">
        {tab === "overview" && <ManticReadingSections sections={overview} format={text} />}{tab === "gua" && <ManticReadingSections sections={guaSections} format={text} />}
        {tab === "xinyi" && <><HexCards raw={object(xinyi.result)} glyphs={glyphs} definitions={[["本卦","本卦"],["變卦","变卦"],["互卦","互卦"]]} /><ManticReadingSections sections={list(xinyi.sections)} format={text} /></>}
        {tab === "classics" && <>{sectionList.length ? <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}>
          {selectedClassic && <div className="wangji-classic-meta"><h4>{text(selectedClassic.title)}</h4>
            <KeyValueRow className="wangji-info-row"  label={<>作者</>} value={<>{text(selectedClassic.author)}</>} />
            <KeyValueRow className="wangji-info-row"  label={<>说明</>} value={<>{text(selectedClassic.description)}</>} />
          </div>}
          <SectionHeader title={<>{classicView === "catalog" ? "章节目录" : text(sectionList[safeSection]?.title)}</>} titleAs="h4" />
          {classicView === "catalog" ? sectionList.map((item,i) => <ShadcnButton unstyled type="button" key={i} className="wangji-classic-link" onClick={() => { setSection(i); setClassicView("section"); }}>{text(item.title)}</ShadcnButton>) : <p className="wangji-classic-content">{text(sectionList[safeSection]?.content)}</p>}</SharedCard> : <p className="wangji-empty">暂无典籍数据</p>}
          {typeof result.fullText === "string" && result.fullText.trim() && <FullTextDisclosure value={result.fullText} />}</>}
        {tab === "history" && (history.length ? <ManticReadingSections format={text} sections={[{ title: `${text(result.historyYear)}年历史对照`, rows: history.flatMap((item,i) => [
          { label: `记录${i+1}`, value: [item.dynasty,item.title,item.name,item.era].map(text).join(" ") },
          { label: "范围", value: `${text(item.start_year)}起，${text(item.duration)}年` }]) }]} /> : <p className="wangji-empty">暂无历史年表</p>)}
      </WorkbenchInfoTabs></aside>;
  return <CnyibuDualPersonaWrapper kind="wangji" title="皇极经世" chart={chart} result={hasResult ? result : undefined}>
  <ResultShell kind="wangji" rootClassName="wangji-shell xy-workbench-frame" ariaLabel="皇极经世结果" testId={!hasResult ? "wangji-degrade" : undefined}>
    <TechniqueQuickFunctions kind="wangji" label="皇极经世" save hasResult={hasResult && !calculating}
      actions={[{ label: "起盘", desktopOnly: true, onClick: () => request(options), disabled: !onRecalculate || calculating }]} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="皇极经世" className="wangji-workspace mundane-mobile-workbench classical-mantic"
      overlayClassName="mundane-mobile-overlay classical-mantic-overlay" settings={settings} details={details}
      desktopContent={<>{settings}{stage}{details}</>}
      stage={<div className="mundane-mobile-stage">
        <div className="mundane-mobile-actions">
          <ShadcnButton variant="default" disabled={!onRecalculate || calculating} onClick={() => request(options)} type="button">起盘</ShadcnButton>
          <ShadcnButton disabled={!onRecalculate || calculating} onClick={() => request(options)} variant="outline" type="button">起心易</ShadcnButton>
        </div>
        {error ? <p role="alert" className="wangji-error">{error}</p> : calculating ? <p role="status">正在起盘，当前显示上一次结果。</p> : isChanged && <p role="status">时间、地点或选项已修改，请起盘更新结果。</p>}
        {stage}
      </div>} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}
