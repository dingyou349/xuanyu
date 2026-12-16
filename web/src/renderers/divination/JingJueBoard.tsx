import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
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
import { parseCastSeed, seedDisplayText } from "../../platform/castRandom";
import { object } from "../../utils/resultValue";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import { asRecordList } from "./divinationTypes";
import "./wang-ji-board.css";
import "./tai-xuan-board.css";

type Tab = "overview" | "cast" | "gua";
type Draft = { moment: TimePlaceValue; seed: string; tab: Tab };
const tabs: { value: Tab; label: string }[] = [
  { value: "overview", label: "概览" }, { value: "cast", label: "起课" }, { value: "gua", label: "十六卦" },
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
  const value = result.seed ?? object(result.jingjue).seed ?? object(chart.params.options).seed;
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
function signature(moment: TimePlaceValue, seed: string) {
  return JSON.stringify([moment.date, moment.time, moment.zone, moment.latitude, moment.longitude, seed]);
}
function Rows({ sections }: { sections: Record<string, unknown>[] }) {
  return <div className="wangji-info-cards">{sections.length ? sections.map((section, i) =>
    <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`} key={`${String(section.title ?? "")}-${i}`}><SectionHeader title={<>{fmt(section.title)}</>} titleAs="h4" />
      {list(section.rows).map((row, j) => <KeyValueRow className="wangji-info-row" key={`${String(row.label ?? "")}-${j}`} label={<>{fmt(row.label)}</>} value={<>{fmt(row.value)}</>} />)}
    </SharedCard>) : <p className="wangji-empty">暂无数据</p>}</div>;
}

export function JingJueBoard({ chart, result, onRecalculate, calculating = false, onWorkspaceOptionsChange }: {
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

  const source = signature(momentFrom(chart), seedFrom(chart, result));
  const applied = useRef(source);
  const submitted = useRef<string | null>(null);
  useEffect(() => {
    if (applied.current === source) return;
    applied.current = source;
    if (submitted.current !== source) {
      setMoment(momentFrom(chart)); setSeed(seedFrom(chart, result)); setError("");
    }
    submitted.current = null;
  }, [source]);

  const request = (at = moment, seedText = seed) => {
    const latitude = parseCoordinateDegrees(at.latitude, "latitude"), longitude = parseCoordinateDegrees(at.longitude, "longitude");
    const parsed = parseCastSeed(seedText, 999999999);
    if (!at.date || !at.time || !at.zone || latitude === undefined || longitude === undefined) {
      setError("请先填写完整的起课时间、时区和地点。"); return;
    }
    if (parsed === null) {
      setError("请输入 0 至 999999999 的整数或真随机记录。"); return;
    }
    setError("");
    if (!onRecalculate) return;
    submitted.current = signature({ ...at, latitude, longitude }, String(parsed));
    onRecalculate({ ...object(chart.params), technique: "jingjue", ...at, latitude, longitude,
      options: { ...object(chart.params.options), seed: parsed, rightPanelTab: tab } });
  };
  const changeMoment = (next: TimePlaceValue) => { setMoment(next); request(next, seed); };
  const changeSeed = (value: string) => { setSeed(value); request(moment, value); };
  const reseed = () => {
    try { const next = newManticSeed(); setSeed(next); request(moment, next); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  const jj = object(result.jingjue), gua = object(jj.gua), sections = list(result.sections);
  const changed = signature(moment, seed) !== source;
  const hasResult = Boolean(jj.key && jj.gua);

  const settings = <aside data-workbench-settings="" className="wangji-settings" aria-label="荆诀设置"><h3>荆诀设置</h3>
      <TimePlaceControls label="荆诀" value={moment} onChange={changeMoment} referenceView heading={null} className="wangji-time-place" />
      <SidebarSection title="荆诀选项" storageKey="jingjue.opts">
        <label className="wangji-field"><span>起筮种子</span><TextInput type="text" aria-label="荆诀起筮种子" value={seed}
          onChange={event => changeSeed(event.currentTarget.value)} /></label>
        <p className="taixuan-note">荆诀本为随机三十算起课。本页用种子固定本课，同一种子再起结果相同；点击“重起”会换一组新三分。</p>
      </SidebarSection>
      <div className="wangji-actions mt-2.5"><Button variant="default" disabled={!onRecalculate || calculating} onClick={() => request()} type="button">起课</Button>
        <Button disabled={!onRecalculate || calculating} onClick={reseed} variant="outline" type="button">重起</Button></div>
      {error && <p role="alert" className="wangji-error">{error}</p>}
      {calculating ? <p role="status">正在起课，当前显示上一次结果。</p> : changed && <p role="status">当前显示上一次起课结果。</p>}
    </aside>;
  const stage = <main className="wangji-center" aria-label="荆诀盘面">{hasResult ? <article className="wangji-board jingjue-board" data-testid="jingjue-conclusion">
      <header><h2>荆诀</h2><span>{fmt(result.dateStr)} {fmt(result.timeStr)}</span></header>
      <div className="wangji-meta-grid jingjue-meta">
        {jj.method != null && <div><span>起算方式</span><strong>{fmt(jj.method)}</strong></div>}
        {jj.divider != null && <div><span>除数</span><strong>{fmt(jj.divider)}</strong></div>}
        <div><span>干卦</span><strong>{fmt(gua.name)}</strong></div><div><span>吉凶</span><strong>{fmt(gua.verdict)}</strong></div>
        <div><span>卦键</span><strong>{fmt(jj.key)}</strong></div><div><span>三分余数</span><strong>{fmt(jj.remainders)}</strong></div>
        <div><span>关键词</span><strong>{fmt(gua.keyword)}</strong></div><div><span>祟提示</span><strong>{fmt(gua.spirit)}</strong></div>
        <div><span>起筮种子</span><strong title={String(result.seed ?? jj.seed ?? "")}>{seedDisplayText(typeof (result.seed ?? jj.seed) === "string" || typeof (result.seed ?? jj.seed) === "number" ? (result.seed ?? jj.seed) as string | number : null) || "—"}</strong></div>
      </div>
      <div className="taixuan-main-grid"><section className="taixuan-symbol-card"><div className="taixuan-symbol-head"><span>三十算</span><strong>{fmt(jj.key)}</strong></div>
        {list(jj.groups).map((item, i) => <div className="taixuan-line jingjue-group" key={String(item.key || i)}><span>{fmt(item.key)}</span><strong className="text-[16px]">{fmt(item.count)} 算</strong><small className="whitespace-nowrap text-[11px] text-xy-text-muted">{item.label != null ? fmt(item.label) : `余 ${fmt(item.remainder)}`}</small></div>)}
      </section><section className="taixuan-text-card"><span>卦义</span><strong>{fmt(gua.text)}</strong></section></div>
    </article> : <p role="status" className="wangji-empty">暂无荆诀数据，请起课。</p>}</main>;
  const details = <aside className="wangji-information" aria-label="荆诀信息"><h3>荆诀信息</h3>
      <WorkbenchInfoTabs label="荆诀信息" value={tab} items={tabs} onChange={next => { setTab(next); onWorkspaceOptionsChange?.({ rightPanelTab: next }); }}>
        {tab === "overview" && <Rows sections={sections.slice(0, 2)} />}
        {tab === "cast" && <Rows sections={sections.slice(0, 3)} />}
        {tab === "gua" && <div className="wangji-info-cards">{list(jj.allGua).length ? list(jj.allGua).map((item, i) =>
          <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card jingjue-gua`} key={String(item.key || i)}><SectionHeader title={<>{fmt(item.name)} · {fmt(item.key)} · {fmt(item.verdict)}</>} titleAs="h4" /><span className="text-xs text-xy-text-muted">{fmt(item.keyword)}</span><p className="mt-1.5 mb-0 text-xs leading-[1.7] whitespace-pre-wrap">{fmt(item.text)}</p></SharedCard>) : <p className="wangji-empty">暂无十六卦</p>}</div>}
      </WorkbenchInfoTabs>
    </aside>;
  return <CnyibuDualPersonaWrapper kind="jingjue" title="荆诀" chart={chart} result={hasResult ? result : undefined}>
  <ResultShell kind="jingjue" rootClassName="jingjue-shell xy-workbench-frame" ariaLabel="荆诀结果">
    <TechniqueQuickFunctions kind="jingjue" label="荆诀" save hasResult={hasResult && !changed && !calculating}
      actions={[{ label: "重起", desktopOnly: true, onClick: reseed, disabled: !onRecalculate || calculating }]} />
    <ManticResultSnapshotSink kind="jingjue" result={result} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="荆诀" className="wangji-workspace jingjue-workspace mundane-mobile-workbench"
      overlayClassName="mundane-mobile-overlay" settings={settings} details={details}
      desktopContent={<>{settings}{stage}{details}</>}
      stage={<div className="mundane-mobile-stage">
        <div className="mundane-mobile-actions">
          <Button variant="default" disabled={!onRecalculate || calculating} onClick={() => request()} type="button">起课</Button>
          <Button disabled={!onRecalculate || calculating} onClick={reseed} variant="outline" type="button">重起</Button>
        </div>
        {error ? <p role="alert" className="wangji-error">{error}</p> : calculating ? <p role="status">正在起课，当前显示上一次结果。</p> : changed && <p role="status">当前显示上一次起课结果。</p>}
        {stage}
      </div>} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}
