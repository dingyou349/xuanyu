import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { cn } from "@/design/cn";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useId, useRef, useState } from "react";
import type { Chart } from "../../types";
import { getSession, getSessionGeneration } from "../../api";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { isShenyishuSeason, parseShenyishuHour as parseHour, SHENYISHU_SEASONS as seasons, type ShenyishuSeason as Season } from "../../platform/shenyishuOptions";
import { FormField, FieldSelect, SidebarSection } from "../../components/shared/index";
import { ManticResultSnapshotSink } from "../../components/result/ManticResultSnapshotSink";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { object } from "../../utils/resultValue";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import { asRecordList } from "./divinationTypes";

type Tab = "overview" | "pillars" | "wuxing" | "military" | "shensha";
type Choice = "auto" | "manual";
type Options = { hourSource: Choice; manualHour: string; seasonSource: Choice; manualSeason: Season };
type Draft = { moment: TimePlaceValue; options: Options; tab: Tab };
const tabs: { value: Tab; label: string }[] = [
  { value: "overview", label: "概览" }, { value: "pillars", label: "干支" },
  { value: "wuxing", label: "五行" }, { value: "military", label: "兵占" }, { value: "shensha", label: "神煞" },
];
const drafts = new Map<string, Draft>();
const list = (value: unknown): Record<string, unknown>[] => asRecordList(value);
const rawList = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const fmt = (value: unknown): string => value == null || value === "" ? "—" : Array.isArray(value) ? value.map(fmt).join("、") : String(value);
const clockHour = (time: string) => String(Number(time.split(":")[0]) || 0);

function momentFrom(chart: Chart): TimePlaceValue {
  const p = object(chart.params);
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""),
    latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"), longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"),
    cityName: String(p.cityName || p.place || "") };
}
function optionsFrom(chart: Chart, result: Record<string, unknown>): Options {
  const p = object(chart.params.options);
  const rawHour = p.manualHour ?? (p.hourSource === "manual" ? result.hour : clockHour(String(chart.params.time || "")));
  return { hourSource: (p.hourSource ?? result.hourSource) === "manual" ? "manual" : "auto",
    manualHour: String(parseHour(rawHour) ?? 0),
    seasonSource: (p.seasonSource ?? result.seasonSource) === "manual" ? "manual" : "auto",
    manualSeason: isShenyishuSeason(p.manualSeason) ? p.manualSeason : "夏" };
}
function draftKey(chart: Chart) {
  return canonicalSourceValue({ account: getSession()?.user?.id || "", generation: getSessionGeneration(), name: chart.name,
    params: chart.params, calculatedAt: chart.calculatedAt, id: chart.id });
}
function remember(key: string, draft: Draft) {
  drafts.delete(key); drafts.set(key, draft);
  while (drafts.size > 4) drafts.delete(drafts.keys().next().value!);
}
function signature(moment: TimePlaceValue, options: Options) {
  return JSON.stringify([moment.date, moment.time, moment.zone, parseCoordinateDegrees(moment.latitude, "latitude"),
    parseCoordinateDegrees(moment.longitude, "longitude"), options.hourSource, options.manualHour, options.seasonSource, options.manualSeason]);
}
function ReadingSections({ sections }: { sections: Record<string, unknown>[] }) {
  if (!sections.length) return <ResultFeedback compact empty="暂无数据" />;
  return sections.map((section, index) => <InspectorSection title={fmt(section.title)} key={`${String(section.title ?? "")}-${index}`}>
    <div>{list(section.rows).map((row, rowIndex) => {
      const value = fmt(row.value);
      return <KeyValueRow key={`${String(row.label ?? "")}-${rowIndex}`} layout={value.length > 20 ? "stacked" : "inline"}
        label={fmt(row.label)} value={value} />;
    })}</div>
  </InspectorSection>);
}

function ReadingGrid({ title, items, compact = false }: { title: string; items: Record<string, unknown>[]; compact?: boolean }) {
  return <InspectorSection title={title}>
    {items.length ? <dl className={cn("m-0 grid min-w-0", compact ? "grid-cols-5 text-center" : "grid-cols-2 gap-x-3")}>
      {items.map((item, index) => <div key={`${String(item.label ?? "")}-${index}`} className={cn("min-w-0 py-1.5", !compact && "border-b border-xy-border/60")}>
        <dt className="text-xs text-xy-text-muted">{fmt(item.label)}</dt>
        <dd className="m-0 font-semibold wrap-anywhere text-xy-text">{fmt(item.value)}</dd>
      </div>)}
    </dl> : <p className="m-0 text-xs text-xy-text-muted">暂无{title}</p>}
  </InspectorSection>;
}

export function ShenYiShuBoard({ chart, result, onRecalculate, calculating = false, onWorkspaceOptionsChange }: {
  chart: Chart; result: Record<string, unknown>; onRecalculate?: (params: Record<string, unknown>) => void; calculating?: boolean;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const id = useId();
  const key = draftKey(chart), saved = drafts.get(key), paramsOptions = object(chart.params.options);
  const [moment, setMoment] = useState(() => saved?.moment || momentFrom(chart));
  const [options, setOptions] = useState(() => saved?.options || optionsFrom(chart, result));
  const [tab, setTab] = useState<Tab>(() => saved?.tab || tabs.find(item => item.value === paramsOptions.rightPanelTab)?.value || "overview");
  const [error, setError] = useState("");
  const live = useRef<Draft>({ moment, options, tab });
  live.current = { moment, options, tab };
  useEffect(() => () => remember(key, live.current), [key]);

  const source = signature(momentFrom(chart), optionsFrom(chart, result));
  const applied = useRef(source);
  const submitted = useRef<string | null>(null);
  useEffect(() => {
    if (applied.current === source) return;
    applied.current = source;
    if (submitted.current !== source) {
      setMoment(momentFrom(chart)); setOptions(optionsFrom(chart, result)); setError("");
    }
    submitted.current = null;
  }, [source]);

  const request = (next = options, at = moment) => {
    const latitude = parseCoordinateDegrees(at.latitude, "latitude"), longitude = parseCoordinateDegrees(at.longitude, "longitude");
    if (!at.date || !at.time || !at.zone || latitude === undefined || longitude === undefined) {
      setError("请先填写完整的起盘时间、时区和地点。"); return;
    }
    const manualHour = parseHour(next.manualHour);
    if (manualHour === null && next.hourSource === "manual") {
      setError("手动小时须为 0 至 23 的整数。"); return;
    }
    const hour = manualHour ?? Number(clockHour(at.time));
    const confirmed = { ...next, manualHour: String(hour) };
    if (manualHour === null) setOptions(confirmed);
    setError("");
    if (!onRecalculate) return;
    submitted.current = signature({ ...at, latitude, longitude }, confirmed);
    onRecalculate({ ...object(chart.params), technique: "shenyishu", ...at, latitude, longitude,
      options: { ...object(chart.params.options), ...next, manualHour: hour, rightPanelTab: tab } });
  };
  const changeOption = <K extends keyof Options>(field: K, value: Options[K]) => {
    const next = { ...options, [field]: value }; setOptions(next); request(next);
  };
  const changeMoment = (at: TimePlaceValue) => {
    const next = options.hourSource === "auto" ? { ...options, manualHour: clockHour(at.time) } : options;
    setMoment(at); setOptions(next); request(next, at);
  };
  const ss = object(result.shenyishu), jixiong = object(ss.jixiong), zhuke = object(ss.zhuke), rules = object(ss.wuxingRules);
  const sections = list(result.sections), changed = signature(moment, options) !== source;
  const hasResult = ss.total != null;
  const pillars = list(ss.pillars), roles = list(ss.roles);
  const level = fmt(jixiong.level);
  const stamp = [result.dateStr, result.timeStr].filter(Boolean).map(fmt).join(" ");
  const context = [result.hour != null && `入式 ${fmt(result.hour)}时`, result.season && `季令 ${fmt(result.season)}`].filter(Boolean).join(" · ");
  const readings = [
    { title: "主客判断", text: zhuke.結論, reasons: rawList(zhuke.分析) },
    { title: "吉凶依据", text: null, reasons: rawList(jixiong.reasons) },
  ].filter(item => item.text || item.reasons.length);
  const feedback = <ResultFeedback error={error} status={!error && (calculating
    ? "正在起盘，当前显示上一次结果。"
    : changed && hasResult && "当前显示上一次起盘结果。")} className="m-0 text-xs text-xy-text-secondary" />;
  const cast = () => request();
  const castDisabled = !onRecalculate || calculating;
  const sideSurface = "rounded-(--xy-radius-md) border border-xy-border bg-xy-surface p-3";

  const settings = <aside data-workbench-settings="" className={cn("xy-workbench-side flex min-w-0 flex-col gap-1.5 *:shrink-0", !phone && sideSurface)} aria-label="神易数设置">
    {!phone && <h3 className="m-0 text-sm font-semibold">神易数设置</h3>}
    <SidebarSection title="时间与地点" collapsible={false}>
      <TimePlaceControls label="神易数" value={moment} onChange={changeMoment} heading={null} className="grid min-w-0 gap-2" />
    </SidebarSection>
    <SidebarSection title="兵占选项" storageKey="shenyishu.opts">
      <div className="xy-workbench-settings-stack">
        <FieldSelect label="入式小时" value={options.hourSource} onChange={value => changeOption("hourSource", value)} options={[
          { value: "auto", label: "自动取时间小时" }, { value: "manual", label: "手动指定小时" },
        ]} />
        {options.hourSource === "manual" && <FormField label="手动小时" id={`${id}-hour`} name="manualHour" type="number" min={0} max={23} step={1}
          value={options.manualHour} hint="0 至 23 时" aria-invalid={parseHour(options.manualHour) === null}
          onChange={event => changeOption("manualHour", event.currentTarget.value)} />}
        <FieldSelect label="五行季令" value={options.seasonSource} hint={options.seasonSource === "auto" ? "公历每三个月为一季" : undefined}
          onChange={value => changeOption("seasonSource", value)} options={[
          { value: "auto", label: "自动按公历月份" }, { value: "manual", label: "手动指定季令" },
        ]} />
        {options.seasonSource === "manual" && <FieldSelect label="手动季令" value={options.manualSeason}
          options={seasons.map(value => ({ value, label: value }))} onChange={value => changeOption("manualSeason", value)} />}
      </div>
    </SidebarSection>
    <Button className="w-full max-md:min-h-(--xy-touch)" disabled={castDisabled} onClick={cast} type="button">起盘</Button>
    {feedback}
  </aside>;

  const stage = <main className={cn("shenyishu-stage grid min-w-0 content-start gap-3", sideSurface)} aria-label="神易数盘面" aria-busy={calculating}>
    <header className="flex min-w-0 flex-wrap items-start justify-between gap-2">
      <div className="min-w-0 flex-1">
        <h2 className="m-0 font-[family-name:var(--xy-font-display)] text-lg leading-snug font-semibold text-xy-text">神易数盘面</h2>
        {(stamp || context) && <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs text-xy-text-secondary">
          {stamp && <p className="m-0 font-mono tabular-nums">{stamp}</p>}
          {context && <p className="m-0">{context}</p>}
        </div>}
      </div>
      {phone && <Button className="min-h-(--xy-touch) shrink-0" disabled={castDisabled} onClick={cast} type="button">起盘</Button>}
    </header>
    {phone && feedback}
    {hasResult ? <article className="grid min-w-0 gap-3.5" data-testid="shenyishu-conclusion">
      <Card as="section" aria-label="盘面摘要" size="sm" variant="default" className="shenyishu-summary gap-0 border-xy-accent/35 py-0">
        <div className="shenyishu-summary-opening grid min-w-0 grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)] items-center gap-(--xy-space-3) p-(--xy-space-3)">
          <dl className="m-0 min-w-0 border-e border-xy-accent/25 pe-3">
            <dt className="text-xs font-semibold text-xy-text-secondary">总数</dt>
            <dd className="m-0 text-[clamp(1.875rem,3vw,2.625rem)] leading-none font-semibold tabular-nums wrap-anywhere text-xy-accent">{fmt(ss.total)}</dd>
          </dl>
          <div className="grid min-w-0 gap-0.5">
            <h3 className="m-0 text-xs font-medium text-xy-text-secondary">吉凶结论</h3>
            <p className="m-0 text-base leading-snug font-semibold wrap-anywhere">{fmt(jixiong.detail)}</p>
            <p className="m-0 text-xs tabular-nums text-xy-text-secondary"><strong className={cn(
              level.endsWith("凶") && "text-(--xy-danger)", level.endsWith("吉") && "text-(--xy-success)",
            )}>{level}</strong> · 评分 {fmt(jixiong.score)}</p>
          </div>
        </div>
        <dl className="m-0 grid grid-cols-3 divide-x divide-xy-border border-t border-xy-border/70 bg-xy-surface/65">
          {([["连山卦", ss.lianshan], ["归藏卦", ss.guicang], ["八卦", ss.bagua]] as const).map(([label, value]) =>
            <div key={label} className="min-w-0 px-2.5 py-2">
              <dt className="text-xs text-xy-text-secondary">{label}</dt>
              <dd className="m-0 mt-0.5 text-sm font-semibold wrap-anywhere">{fmt(value)}</dd>
            </div>)}
        </dl>
      </Card>

      {(pillars.length > 0 || ss.totalFormula != null) && <section aria-labelledby={`${id}-pillars`} className="grid min-w-0 gap-1.5">
        <SectionHeader title="四柱与数码" titleAs="h3" titleId={`${id}-pillars`} titleClassName="text-sm" />
        {pillars.length > 0 && <dl className="m-0 grid grid-cols-4 divide-x divide-xy-border rounded-(--xy-radius-md) bg-xy-surface-sunken/75">
          {pillars.map((pillar, index) => <div key={String(pillar.key || index)} className="min-w-0 px-2 py-1.5 text-center">
            <dt className="text-xs text-xy-text-secondary">{fmt(pillar.label)}</dt>
            <dd className="m-0 text-lg leading-snug font-semibold wrap-anywhere">{fmt(pillar.ganzhi)}</dd>
            <dd className="m-0 flex flex-wrap justify-center gap-x-1.5 text-xs tabular-nums text-xy-text-secondary">
              <span>{fmt(pillar.wuxing)}</span>{pillar.code != null && <span>数码 {fmt(pillar.code)}</span>}
            </dd>
          </div>)}
        </dl>}
        {ss.totalFormula != null && <p className="m-0 text-xs leading-relaxed tabular-nums wrap-anywhere text-xy-text-secondary">{fmt(ss.totalFormula)}</p>}
      </section>}

      {roles.length > 0 && <section aria-labelledby={`${id}-roles`} className="grid min-w-0 gap-1.5">
        <SectionHeader title="兵占三位" titleAs="h3" titleId={`${id}-roles`} titleClassName="text-sm" />
        <dl className="m-0 grid grid-cols-3 divide-x divide-xy-border rounded-(--xy-radius-md) bg-xy-surface-sunken/75">
          {roles.map((role, index) => <div key={String(role.key || index)} className="grid min-w-0 gap-0.5 px-2 py-1.5 text-center">
            <dt className="flex flex-wrap justify-center gap-x-1 text-xs"><strong>{fmt(role.role)}</strong><span className="text-xy-text-secondary">{fmt(role.key)}</span></dt>
            <dd className="m-0 text-base font-semibold tabular-nums wrap-anywhere text-xy-accent">{fmt(role.number)} → {fmt(role.gua)}</dd>
            {Boolean(role.yinyang) && <dd className="m-0 text-xs text-xy-text-secondary">{fmt(role.yinyang)}数</dd>}
          </div>)}
        </dl>
      </section>}

      {readings.length > 0 && <div className="shenyishu-reading grid min-w-0 gap-3 border-t border-xy-border pt-3">
        {readings.map(({ title, text, reasons }) => <section key={title} className="min-w-0">
          <h3 className="m-0 text-sm font-semibold">{title}</h3>
          {text != null && text !== "" && <p className="m-0 mt-1 text-sm leading-relaxed font-medium wrap-anywhere text-xy-text">{fmt(text)}</p>}
          {reasons.length > 0 && <ul className="m-0 mt-1 grid list-disc gap-0.5 ps-4 text-sm leading-relaxed wrap-anywhere text-xy-text-secondary">
            {reasons.map((line, index) => <li key={index}>{fmt(line)}</li>)}
          </ul>}
        </section>)}
      </div>}
    </article> : <ResultFeedback compact empty="暂无神易数数据，请起盘。" />}
  </main>;

  const details = <aside className={cn("shenyishu-inspector flex min-h-0 min-w-0 flex-col gap-1.5 [--xy-tab-padding:var(--xy-space-1)] md:max-lg:col-start-2", !phone && sideSurface)} aria-label="神易数信息">
    {!phone && <h3 data-inspector-title="">神易数信息</h3>}
    <WorkbenchInfoTabs label="神易数信息" value={tab} items={tabs} panelClassName="shenyishu-inspector-content mt-0 min-h-0 flex-1"
      onChange={next => { setTab(next); onWorkspaceOptionsChange?.({ rightPanelTab: next }); }}>
      <div className="grid min-w-0 gap-2">
        {!hasResult ? <p className="m-0 py-2 text-xs text-xy-text-muted">起盘后显示判读。</p> : <>
          {tab === "overview" && <ReadingSections sections={sections.slice(0, 6)} />}
          {tab === "pillars" && <ReadingSections sections={sections.slice(1, 3)} />}
          {tab === "military" && <ReadingSections sections={sections.slice(4, 6)} />}
          {tab === "wuxing" && <>
            <InspectorSection title="五行生克">
              <div>
                {([["相生", rules.sheng], ["相克", rules.ke]] as const).map(([label, value]) =>
                  <KeyValueRow key={label} layout="stacked" label={label} value={Array.isArray(value) && value.length
                    ? <span className="flex flex-wrap gap-x-1.5 gap-y-0.5">{value.map((term, index) => <span key={index} className="whitespace-nowrap">{fmt(term)}</span>)}</span>
                    : fmt(value)} />)}
                <KeyValueRow label="季令" value={`${fmt(rules.season)}（${rules.seasonSource === "manual" ? "手动" : "自动"}）`} />
              </div>
            </InspectorSection>
            <ReadingGrid compact title="季令旺衰" items={list(rules.seasonStrength)} />
          </>}
          {tab === "shensha" && <>
            <ReadingGrid title="神煞" items={list(ss.shensha)} />
            <ReadingSections sections={sections.slice(7, 8)} />
          </>}
        </>}
      </div>
    </WorkbenchInfoTabs>
  </aside>;

  return <CnyibuDualPersonaWrapper kind="shenyishu" title="神易数" chart={chart} result={hasResult ? result : undefined}>
  <ResultShell kind="shenyishu" rootClassName="shenyishu-shell xy-workbench-frame" ariaLabel="神易数结果">
    <TechniqueQuickFunctions kind="shenyishu" label="神易数" save hasResult={hasResult && !changed && !calculating}
      actions={[{ label: "起盘", desktopOnly: true, onClick: cast, disabled: castDisabled }]} />
    <ManticResultSnapshotSink kind="shenyishu" result={result} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill preserveStage title="神易数"
      className="shenyishu-workspace grid gap-(--xy-workbench-gap) md:grid-cols-[var(--xy-workbench-settings)_minmax(0,1fr)]"
      settings={settings} details={details} stage={stage} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}
