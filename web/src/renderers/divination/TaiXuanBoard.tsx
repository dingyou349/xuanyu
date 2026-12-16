import { InspectorSection } from "@/components/workbench/InspectorSection";
import { Button } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useRef, useState } from "react";
import type { Chart } from "../../types";
import { getSession, getSessionGeneration } from "../../api";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { TextInput, SidebarSection } from "../../components/shared/index";
import { ManticResultSnapshotSink } from "../../components/result/ManticResultSnapshotSink";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { newManticSeed } from "../../platform/manticCastOptions";
import { parseCastSeed } from "../../platform/castRandom";
import { object } from "../../utils/resultValue";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import { ManticReadingSections } from "./ManticReadingSections";
import { asRecordList, type ChartWithAiSource } from "./divinationTypes";
import "./wang-ji-board.css";
import "./tai-xuan-board.css";

type Tab = "overview" | "head" | "lines" | "fulltext";
type Draft = { moment: TimePlaceValue; seed: string; tab: Tab };
const tabs: { value: Tab; label: string }[] = [
  { value: "overview", label: "概览" }, { value: "head", label: "玄首" },
  { value: "lines", label: "表" }, { value: "fulltext", label: "全文" },
];
const drafts = new Map<string, Draft>();
const list = (value: unknown): Record<string, unknown>[] => asRecordList(value);
const fmt = (value: unknown): string => value == null || value === "" ? "—" : Array.isArray(value) ? value.map(fmt).join("、") : String(value);
function momentFrom(chart: Chart): TimePlaceValue {
  const p = object(chart.params);
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""),
    latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"), longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"),
    cityName: String(p.cityName || p.place || "") };
}
function seedFrom(chart: Chart, result: Record<string, unknown>): string {
  const value = object(chart.params.options).seed ?? result.seed;
  return String(parseCastSeed(value, 999999999) ?? 0);
}
function draftKey(chart: Chart) {
  return canonicalSourceValue({ account: getSession()?.user?.id || "", generation: getSessionGeneration(), name: chart.name,
    params: chart.params, calculatedAt: chart.calculatedAt, id: chart.id });
}
function remember(key: string, draft: Draft) {
  drafts.delete(key); drafts.set(key, draft);
  while (drafts.size > 4) drafts.delete(drafts.keys().next().value!);
}
function XuanLine({ label, symbol }: { label: string; symbol: string }) {
  const pieces = symbol.trim().split(/\s+/u);
  return <div className="taixuan-line">
    <span>{label}</span>
    {pieces.every(piece => /^▅+$/u.test(piece)) ? <span className="taixuan-stroke" aria-hidden="true">
      {pieces.map((_, index) => <i key={index} />)}
    </span> : <strong>{symbol}</strong>}
  </div>;
}

export function TaiXuanBoard({ chart, result, onRecalculate, calculating = false, onWorkspaceOptionsChange }: {
  chart: Chart; result: Record<string, unknown>; onRecalculate?: (params: Record<string, unknown>) => void; calculating?: boolean;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}) {
  const key = draftKey(chart), saved = drafts.get(key), options = object(chart.params.options);
  const [moment, setMoment] = useState(() => saved?.moment || momentFrom(chart));
  const [seed, setSeed] = useState(() => saved?.seed ?? seedFrom(chart, result));
  const [tab, setTab] = useState<Tab>(() => saved?.tab || tabs.find(item => item.value === options.rightPanelTab)?.value || "overview");
  const [error, setError] = useState("");
  const live = useRef<Draft>({ moment, seed, tab });
  live.current = { moment, seed, tab };
  useEffect(() => () => remember(key, live.current), [key]);
  const source = JSON.stringify([chart.id, chart.name, chart.params.date, chart.params.time, chart.params.zone,
    chart.params.latitude, chart.params.longitude, options.seed, result.seed]);
  const applied = useRef(source);
  useEffect(() => {
    if (applied.current !== source) {
      applied.current = source; setMoment(momentFrom(chart)); setSeed(seedFrom(chart, result)); setError("");
    }
  }, [source]);
  const request = (at = moment, seedText = seed) => {
    const latitude = parseCoordinateDegrees(at.latitude, "latitude"), longitude = parseCoordinateDegrees(at.longitude, "longitude");
    const parsed = parseCastSeed(seedText, 999999999);
    if (!at.date || !at.time || !at.zone || latitude === undefined || longitude === undefined) {
      setError("请先填写完整的起盘时间、时区和地点。"); return;
    }
    if (parsed === null) {
      setError("请输入 0 至 999999999 的整数或真随机记录。"); return;
    }
    setError("");
    onRecalculate?.({ ...object(chart.params), technique: "taixuan", ...at, latitude, longitude,
      options: { ...object(chart.params.options), seed: parsed, rightPanelTab: tab } });
  };
  const changeTimePlace = (at: TimePlaceValue) => {
    setMoment(at);
    const frozen = chart.recordType === "case" && (chart as ChartWithAiSource).aiSource?.namespace !== "quick" &&
      (chart.kind === "taixuan" || chart.settings?.module === "taixuan");
    if (!frozen) request(at);
  };
  const reseed = () => {
    try { const next = newManticSeed(); setSeed(next); request(moment, next); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const tx = object(result.taixuan), gua = object(tx.gua), xh = object(tx.xuanHead), winter = object(result.winterSolstice);
  const ganzhi = object(result.ganzhi), sections = list(result.sections), places = list(tx.fourPlaces);
  const changed = JSON.stringify(moment) !== JSON.stringify(momentFrom(chart)) || seed !== seedFrom(chart, result);
  const hasResult = Boolean(tx.gua || tx.zhou);
  const settings = <aside data-workbench-settings="" className="wangji-settings" aria-label="太玄设置">
      <h3>太玄设置</h3>
      <SidebarSection title="时间与地点" storageKey="taixuan.moment">
        <TimePlaceControls label="太玄" value={moment} onChange={changeTimePlace} heading={null} className="" onApply={changeTimePlace} />
      </SidebarSection>
      <SidebarSection title="太玄选项" storageKey="taixuan.opts">
        <label className="wangji-field"><span>起筮种子</span><TextInput type="text" aria-label="起筮种子" value={seed}
          onChange={event => setSeed(event.currentTarget.value)} onBlur={event => {
            if (event.relatedTarget instanceof Element && event.relatedTarget.closest(".wangji-actions")) return;
            if (seed !== seedFrom(chart, result)) request();
          }} /></label>
        <p className="taixuan-note">太玄筮法本为随机揲筮。本页用种子固定本盘，同一种子再起结果相同；点击“重起”会换一组新筮数。</p>
      </SidebarSection>
      <div className="wangji-actions"><Button variant="default" disabled={!onRecalculate || calculating} onClick={() => request()} type="button">起盘</Button>
        <Button disabled={!onRecalculate || calculating} onClick={reseed} variant="outline" type="button">重起</Button></div>
      {error && <p role="alert" className="wangji-error">{error}</p>}
      {calculating ? <p role="status">正在起盘，当前显示上一次结果。</p> : changed && <p role="status">时间、地点或种子已修改，请起盘更新结果。</p>}
    </aside>;
  const stage = <main className="wangji-center" aria-label="太玄盘面">{hasResult ? <article className="wangji-board taixuan-board">
      <header className="classical-mantic-header"><h2>太玄筮法</h2><span>{fmt(result.dateStr)} {fmt(result.hour)}时</span></header>
      <div className="taixuan-main-grid">
        <section className="taixuan-symbol-card" aria-label="太玄四重">
          <div className="taixuan-symbol-head"><span>筮得</span><strong>{fmt(tx.zhou ?? tx.guaNumber)}</strong><b>{fmt(gua.name)}</b></div>
          {places.map((item, i) => <XuanLine key={String(item.key || i)} label={fmt(item.label)} symbol={fmt(item.symbol)} />)}
        </section>
        <section className="taixuan-text-card" aria-label="首辞与赞辞"><h3>首辞</h3><strong>{fmt(gua.text)}</strong>
          {list(tx.selectedLines).map((item, i) => <div className="taixuan-line-text" key={String(item.name || i)}><span>{fmt(item.name)}</span><p>{fmt(item.content)}</p></div>)}
        </section>
      </div>
      <div className="wangji-meta-grid taixuan-meta classical-mantic-meta" aria-label="历法与筮法资料">
        <div><span>起筮时段</span><strong>{fmt(tx.period)}</strong></div>
        <div><span>玄首</span><strong>{fmt(xh.number)}，{fmt(xh.relation)}</strong></div>
        <div><span>星宿</span><strong>{fmt(object(tx.starLodge).text)}</strong></div><div><span>方州部家</span><strong>{fmt(tx.head)}</strong></div>
        <div><span>休咎</span><strong>{fmt(xh.judgment)}</strong></div><div><span>占 / 玄赞</span><strong>{fmt(tx.zhanNumber)} / {fmt(xh.xuanZan)}</strong></div>
        <div><span>冬至起算</span><strong>{winter.date ? `${fmt(winter.date)}，${fmt(winter.days)}日` : "—"}</strong></div>
        <div className="wangji-ganzhi"><span>干支</span><div>{[["年柱",ganzhi.year],["月柱",ganzhi.month],["日柱",ganzhi.day],["时柱",ganzhi.hour]].map(([label,value]) =>
          <div key={String(label)}><small>{fmt(label)}</small><strong>{fmt(value)}</strong></div>)}</div></div>
      </div>
    </article> : <p role="status" className="wangji-empty">暂无太玄数据，请起盘。</p>}</main>;
  const details = <aside className="wangji-information" data-workbench-inspector="pane" aria-label="太玄信息"><h3>太玄信息</h3>
      <WorkbenchInfoTabs label="太玄信息" value={tab} items={tabs} onChange={next => { setTab(next); onWorkspaceOptionsChange?.({ rightPanelTab: next }); }} panelClassName="classical-mantic-reading">
        {tab === "overview" && <ManticReadingSections format={fmt} sections={sections.slice(0,1)} />}
        {tab === "head" && <ManticReadingSections format={fmt} sections={sections.slice(1,3)} />}
        {tab === "lines" && <ManticReadingSections format={fmt} sections={sections.slice(3,4)} />}
        {tab === "fulltext" && <div className="wangji-info-cards">{list(tx.allLines).length ? list(tx.allLines).map((item, i) =>
          <InspectorSection className="taixuan-fulltext" key={String(item.name || i)} title={fmt(item.name)}><p>{fmt(item.content)}</p></InspectorSection>) : <p className="wangji-empty">暂无全文</p>}</div>}
      </WorkbenchInfoTabs>
    </aside>;
  return <CnyibuDualPersonaWrapper kind="taixuan" title="太玄数" chart={chart} result={hasResult ? result : undefined}>
  <ResultShell kind="taixuan" rootClassName="taixuan-shell xy-workbench-frame" ariaLabel="太玄结果">
    <TechniqueQuickFunctions kind="taixuan" label="太玄" save hasResult={hasResult && !changed && !calculating}
      actions={[{ label: "起筮", desktopOnly: true, onClick: reseed, disabled: !onRecalculate || calculating }]} />
    <ManticResultSnapshotSink kind="taixuan" result={result} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="太玄" className="wangji-workspace taixuan-workspace mundane-mobile-workbench classical-mantic"
      overlayClassName="mundane-mobile-overlay classical-mantic-overlay" settings={settings} details={details}
      desktopContent={<>{settings}{stage}{details}</>}
      stage={<div className="mundane-mobile-stage">
        <div className="mundane-mobile-actions">
          <Button variant="default" disabled={!onRecalculate || calculating} onClick={() => request()} type="button">起盘</Button>
          <Button disabled={!onRecalculate || calculating} onClick={reseed} variant="outline" type="button">重起</Button>
        </div>
        {error ? <p role="alert" className="wangji-error">{error}</p> : calculating ? <p role="status">正在起盘，当前显示上一次结果。</p> : changed && <p role="status">时间、地点或种子已修改，请起盘更新结果。</p>}
        {stage}
      </div>} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}
