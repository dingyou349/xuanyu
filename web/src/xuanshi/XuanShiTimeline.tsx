import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FieldSelect } from "@/components/shared/FieldSelect";
import { ResultFeedback } from "@/components/ui/feedback";
import { MotionContentSwap } from "@/components/motion/MotionPrimitives";
import { ArrowDown, ArrowLeftRight, CalendarRange, ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { gregYearShort, resolveChartDate } from "./xuanshiDate";
import { dynClass } from "./xuanshiDynClass";
import { convertEventToProfile, fetchTimeline, type TimelineData, type XuanxueEventItem } from "./dataService";
import type { UserProfile } from "../profile/profileManager";
import { useXuanShiMobile } from "./XuanShiMobileShell";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import { XuanShiTimelineMobile } from "./XuanShiTimelineMobile";

const TECHNIQUE_COLORS = [
  "var(--xs-chart-1)", "var(--xs-chart-2)", "var(--xs-chart-3)", "var(--xs-chart-4)",
  "var(--xs-chart-5)", "var(--xs-chart-6)", "var(--xs-chart-7)", "var(--xs-chart-8)",
  "var(--xs-chart-9)", "var(--xs-chart-10)", "var(--xs-chart-11)", "var(--xs-chart-12)",
];
const TICKS = [-1000, -500, 0, 500, 1000, 1500];
const RULER_WIDTH_REM = 50;
const ERA_TARGET_REM = 3.5;
const ERA_GAP_REM = 0.375;
const SAMPLE_PREVIEW_COUNT = 6;
const TIMELINE_QUICK_ERAS = ["唐", "北宋", "南宋", "东汉", "西汉", "明"] as const;

type Era = TimelineData["series"][number];

function yearRange(start: number, end: number): string {
  return `${gregYearShort(start)}—${gregYearShort(end)}`;
}

function layoutChronology(series: Era[]) {
  const sorted = series.toSorted((a, b) => a.span_start - b.span_start);
  const firstYear = sorted[0]?.span_start ?? 0;
  const lastYear = series.length ? Math.max(...series.map(era => era.span_end)) : 1;
  const span = Math.max(1, lastYear - firstYear);
  const maxEvents = Math.max(1, ...series.map(era => era.total));
  const laneEnds: number[] = [];
  const eras = sorted.map(era => {
    const start = (era.span_start - firstYear) / span;
    const duration = (era.span_end - era.span_start) / span;
    const center = start + duration / 2;
    // Pack the true interval and its label's minimum hit area together.
    const halfTarget = (Math.max(duration, ERA_TARGET_REM / RULER_WIDTH_REM)
      + ERA_GAP_REM / RULER_WIDTH_REM) / 2;
    const availableLane = laneEnds.findIndex(end => end <= center - halfTarget);
    const lane = availableLane < 0 ? laneEnds.length : availableLane;
    laneEnds[lane] = center + halfTarget;
    return {
      ...era,
      style: {
        "--xs-era-start": `${start * 100}%`,
        "--xs-era-center": `${center * 100}%`,
        "--xs-era-duration": `${duration * 100}%`,
        "--xs-era-density": era.total / maxEvents,
        "--xs-era-lane": lane,
        "--xs-era-tone": `var(--dyn-${dynClass(era.macro === "新莽" ? "新" : era.macro)})`,
      } as CSSProperties,
    };
  });
  return { eras, firstYear, lastYear, span, laneCount: laneEnds.length };
}

export interface XuanShiTimelineProps {
  onHome?: () => void;
  onOpenEvent?: (eventId: string) => void;
  onImportProfile?: (profile: UserProfile, label?: string) => void;
  initialMacro?: string | null;
  onPersist?: (key: string, patch: Record<string, unknown>) => void;
}

function TimelineEventList({ events, onOpenEvent, onImportProfile }: {
  events: XuanxueEventItem[];
} & Pick<XuanShiTimelineProps, "onOpenEvent" | "onImportProfile">) {
  return (
    <ul className="xuanshi-timeline-event-list">
      {events.map(event => {
        const title = event.title || (event as XuanxueEventItem & { title_field?: string }).title_field || "—";
        const volume = event.volume_no && (String(event.volume_no).startsWith("卷") ? event.volume_no : `卷${event.volume_no}`);
        const technique = event.techniques?.split(/[;,、，]/)[0];
        const canImport = onImportProfile && resolveChartDate(event);
        return (
          <li key={event.event_id} data-slot="glass-card" className="xy-ios-glass-card xuanshi-evrow xuanshi-timeline-event" data-openable={Boolean(onOpenEvent)}
            onClick={onOpenEvent ? () => onOpenEvent(event.event_id) : undefined}>
            <h3 className="xuanshi-timeline-event-title">
              {onOpenEvent ? (
                <Button type="button" variant="ghost" size="field" motionPreset="none" className="xuanshi-timeline-event-action w-full justify-between px-0 text-left hover:border-transparent hover:bg-transparent"
                  onClick={click => { click.stopPropagation(); onOpenEvent(event.event_id); }}>
                  <span>{title}</span><ChevronRight aria-hidden="true" />
                </Button>
              ) : title}
            </h3>
            <div className="xuanshi-timeline-event-meta">
              {event.period && <span className="xuanshi-timeline-period">{event.period}</span>}
              {event.history && <span>《{event.history}》{volume}</span>}
              {event.tradition && <span className="xuanshi-chip is-jade">{event.tradition}</span>}
              {event.evidence && <span className={`xuanshi-chip ${event.evidence === "高" ? "is-gold" : "is-ink"}`}>证 {event.evidence}</span>}
              {technique && <span>{technique}</span>}
            </div>
            {event.original_text && <p className="xuanshi-timeline-excerpt">{event.original_text}</p>}
            {canImport && (
              <Button type="button" size="xs" variant="link" className="xuanshi-timeline-import"
                onClick={click => {
                  click.stopPropagation();
                  const profile = convertEventToProfile(event);
                  if (profile) onImportProfile?.(profile, `玄学事件·${event.title?.slice(0, 8)}`);
                }}>
                以此事件排盘 ↗
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function XuanShiTimeline({
  onHome, onOpenEvent, onImportProfile, initialMacro = null, onPersist,
}: XuanShiTimelineProps) {
  const { phone } = useXuanShiMobile();
  const [data, setData] = useState<TimelineData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [macro, setMacro] = useState<string | null>(initialMacro);
  const [mobileView, setMobileView] = useState<"samples" | "overview">("samples");
  const [drill, setDrill] = useState<XuanxueEventItem[]>([]);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState(false);
  const loadSeq = useRef(0);
  const drillSeq = useRef(0);
  const autoPickedRef = useRef(false);
  const chartRef = useRef<HTMLDivElement>(null);
  const activeEraRef = useRef<HTMLButtonElement>(null);
  const sampleHeadingRef = useRef<HTMLHeadingElement>(null);
  const samplesId = useId();

  const selectMacro = async (next: string, force = false) => {
    const request = ++drillSeq.current;
    const selected = next && (force || macro !== next) ? next : null;
    setMacro(selected);
    setDrill([]);
    setDrillError(false);
    setDrillLoading(Boolean(selected));
    onPersist?.("timeline", { macro: selected });
    if (!selected) return;
    try {
      const result = await fetchTimeline({ macro: selected });
      if (request === drillSeq.current) setDrill(result.drilldown || []);
    } catch {
      if (request === drillSeq.current) setDrillError(true);
    } finally {
      if (request === drillSeq.current) setDrillLoading(false);
    }
  };

  const load = async () => {
    const request = ++loadSeq.current;
    setLoading(true);
    setErr("");
    try {
      const result = await fetchTimeline({});
      if (request !== loadSeq.current) return;
      if ("series" in result) {
        setData(result);
      }
      if (initialMacro) void selectMacro(initialMacro, true);
    } catch (error) {
      if (request === loadSeq.current) setErr(error instanceof Error ? error.message : String(error));
    } finally {
      if (request === loadSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    return () => { loadSeq.current += 1; drillSeq.current += 1; };
  }, []);

  // 移动端初次进入若未指定朝代，自动选中史料最丰富的朝代（如唐），避免首屏出现空白占位卡
  useEffect(() => {
    if (!phone || initialMacro || macro || autoPickedRef.current || !data?.series?.length) return;
    autoPickedRef.current = true;
    const preferred =
      data.series.find((item) => item.macro === "唐") ??
      data.series.reduce((best, item) => (item.total > best.total ? item : best), data.series[0]);
    if (preferred?.macro) {
      void selectMacro(preferred.macro, true);
    }
  }, [phone, initialMacro, macro, data]);

  useEffect(() => {
    const chart = chartRef.current;
    const activeEra = activeEraRef.current;
    if (!chart || !activeEra) return;
    const reveal = () => {
      const { left, right, width } = activeEra.getBoundingClientRect();
      const chartLeft = chart.getBoundingClientRect().left + chart.clientLeft;
      if (left < chartLeft || right > chartLeft + chart.clientWidth) {
        chart.scrollLeft += left + width / 2 - (chartLeft + chart.clientWidth / 2);
      }
    };
    reveal();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(chart);
    return () => observer.disconnect();
  }, [data, macro, loading]);

  const series = data?.series || [];
  const { eras, firstYear, lastYear, span, laneCount } = layoutChronology(series);
  const selectedEra = eras.find(era => era.macro === macro);
  const matrix = data?.matrix || [];
  const columns = [
    ...(data?.top_techs || []).filter(name => name !== "其他").map((name, index) => ({
      name, color: TECHNIQUE_COLORS[index % TECHNIQUE_COLORS.length],
    })),
    { name: "其他", color: "color-mix(in srgb, var(--xy-text-muted) 26%, var(--xy-surface-sunken))" },
  ];
  const remainingSamples = drill.length - SAMPLE_PREVIEW_COUNT;
  const quickPickEras = TIMELINE_QUICK_ERAS
    .map(name => eras.find(item => item.macro === name))
    .filter((item): item is (typeof eras)[number] => Boolean(item));

  const renderMatrixCard = (compactNote: boolean) => (
    <Card as="section" className="xuanshi-timeline-matrix" aria-label="朝代 × 术类">
      <header className="xuanshi-timeline-panel-header">
        <div>
          <h2 className="xuanshi-timeline-panel-title">朝代 × 术类</h2>
          <p className="xuanshi-timeline-meta">{compactNote ? "点击任一朝代即刻查看样本" : "同一事件可涉及多种术类"}</p>
        </div>
      </header>
      {!!matrix.length && (
        <ul className="xuanshi-timeline-legend" aria-label="术类图例">
          {columns.map(({ name, color }) => <li key={name}><span style={{ "--xs-seg-color": color } as CSSProperties} />{name}</li>)}
        </ul>
      )}
      <ul className="xuanshi-timeline-matrix-rows" aria-label="各朝代的术类分布">
        {matrix.map(row => {
          const rowMacro = String(row.macro || "");
          const segments = columns.map(column => ({ ...column, count: Number(row[column.name]) || 0 })).filter(item => item.count > 0);
          const total = segments.reduce((sum, item) => sum + item.count, 0);
          if (total === 0) return null;
          return (
            <li key={rowMacro}>
              <Button type="button" variant="ghost" size="field" motionPreset="press"
                className="xuanshi-timeline-matrix-row grid h-auto w-full grid-cols-[3.5rem_2.85rem_minmax(0,1fr)] items-center gap-x-2 rounded-xl px-2 py-2 text-start hover:border-transparent"
                aria-pressed={macro === rowMacro} aria-label={`${rowMacro}，术类 ${total.toLocaleString()} 次`}
                onClick={() => { void selectMacro(rowMacro, compactNote); if (compactNote) setMobileView("samples"); }}>
                <span className="whitespace-nowrap font-semibold">{rowMacro}</span>
                <span className="xuanshi-timeline-matrix-count text-right">{total.toLocaleString()}</span>
                <span className="xuanshi-timeline-composition" aria-hidden="true">
                  {segments.map(({ name, color, count }) => (
                    <span key={name} title={`${name} · ${count}`} style={{ flexGrow: count, "--xs-seg-color": color } as CSSProperties} />
                  ))}
                </span>
              </Button>
              {!compactNote && macro === rowMacro && (
                <p className="xuanshi-timeline-breakdown">
                  {segments.map(({ name, color, count }) => (
                    <span key={name} className="inline-flex items-center gap-1">
                      <i className="xuanshi-tl-dot" style={{ "--xs-seg-color": color } as CSSProperties} aria-hidden="true" />
                      {name} {count.toLocaleString()}
                    </span>
                  ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {!matrix.length && <ResultFeedback compact empty="暂无术类分布。" />}
    </Card>
  );

  const chronologyOverviewCards = (
    <>
      <Card as="section" className="xuanshi-timeline-card" aria-label="朝代编年">
        <div className="xuanshi-timeline-card-head">
          <div className="xuanshi-timeline-chart-heading">
            <span className="xuanshi-timeline-chart-icon"><CalendarRange aria-hidden="true" /></span>
            <div>
              <h2 className="xuanshi-timeline-panel-title">公历编年</h2>
              <p className="xuanshi-timeline-meta">{yearRange(firstYear, lastYear)} 年</p>
            </div>
          </div>
          <div className="w-[168px] max-w-full shrink-0">
            <FieldSelect
              ariaLabel="查看朝代样本"
              density="compact"
              value={selectedEra?.macro || ""}
              onChange={next => {
                void selectMacro(next);
                if (phone && next) setMobileView("samples");
              }}
              options={[
                { value: "", label: "选择朝代" },
                ...eras.map(era => ({ value: era.macro, label: era.macro })),
              ]}
            />
          </div>
        </div>

        <div ref={chartRef} className="xuanshi-timeline-window xuanshi-thin-scroll" role="region" aria-label="可横向滚动的公历编年" tabIndex={0}>
          <div className="xuanshi-timeline-ruler" style={{
            "--xs-ruler-width": `${RULER_WIDTH_REM}rem`, "--xs-era-target": `${ERA_TARGET_REM}rem`,
            "--xs-lane-count": laneCount,
          } as CSSProperties}>
            <div className="xuanshi-timeline-plot">
              {TICKS.filter(tick => tick >= firstYear && tick <= lastYear).map(tick => (
                <div className="xuanshi-timeline-tick" key={tick} style={{ left: `${(tick - firstYear) / span * 100}%` }}>
                  <span>{gregYearShort(tick)}</span>
                </div>
              ))}
              <div className="xuanshi-timeline-lanes">
                {eras.map(era => (
                  <div className="xuanshi-era" key={era.macro} style={era.style}>
                    <Button type="button" variant="ghost" size="field" motionPreset="press"
                      className="xuanshi-era-bar items-start justify-center px-1 pt-1.5 pb-5 whitespace-nowrap hover:border-transparent"
                      ref={macro === era.macro ? activeEraRef : undefined}
                      title={`${era.macro}(${yearRange(era.span_start, era.span_end)}) ${era.total} 条`}
                      aria-label={`${era.macro} ${era.total} 条`} aria-pressed={macro === era.macro}
                      onClick={() => {
                        void selectMacro(era.macro);
                        if (phone) setMobileView("samples");
                      }}>
                      <span>{era.macro}</span>
                    </Button>
                    <span className="xuanshi-era-span" aria-hidden="true" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="xuanshi-timeline-chart-footer">
          <p className="xuanshi-timeline-caption">
            条宽为年代跨度，条高为事件数。
            <span className="xuanshi-timeline-pan-hint"><ArrowLeftRight aria-hidden="true" />横滑浏览</span>
          </p>
          {macro && !phone && <Button type="button" variant="secondary" size="xs" motionPreset="press" className="rounded-full px-3" aria-controls={samplesId}
            onClick={() => {
              sampleHeadingRef.current?.focus({ preventScroll: true });
              sampleHeadingRef.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
            }}>
            查看样本 <ArrowDown className="size-3.5" aria-hidden="true" />
          </Button>}
        </div>
      </Card>
      {phone && renderMatrixCard(true)}
    </>
  );

  return (
    <div className="xuanshi-timeline">
      <XuanShiPageHeader title="朝代时间轴" group="图谱" onHome={onHome}>
        {data && <><strong>{(data.total || 0).toLocaleString()}</strong> 条事件，<strong>{(data.classified || 0).toLocaleString()}</strong> 条已归入 {series.length} 个朝代，{(data.unclassified || 0).toLocaleString()} 条时间线索不足。</>}
      </XuanShiPageHeader>

      {loading ? <ResultFeedback className="xuanshi-timeline-status" loading loadingText="载入朝代时间轴…" />
        : err ? <ResultFeedback error="朝代时间轴载入失败，请稍后重试。"
          action={<Button type="button" size="sm" variant="outline" onClick={() => void load()}>重试</Button>} />
        : !eras.length ? <ResultFeedback empty="暂无时间轴数据" />
        : phone ? (
          <XuanShiTimelineMobile
            eras={eras}
            macro={macro}
            selectedEra={selectedEra}
            drill={drill}
            drillLoading={drillLoading}
            drillError={drillError}
            matrix={matrix}
            columns={columns}
            samplePreviewCount={SAMPLE_PREVIEW_COUNT}
            mobileView={mobileView}
            onChangeMobileView={setMobileView}
            onSelectMacro={(next, force) => void selectMacro(next, force)}
            renderEventList={(events) => <TimelineEventList events={events} onOpenEvent={onOpenEvent} onImportProfile={onImportProfile} />}
            overviewContent={chronologyOverviewCards}
          />
        ) : <>
          {chronologyOverviewCards}

          <div className="xuanshi-tl-grid">
            <Card as="section" className="xuanshi-timeline-samples" aria-label="朝代事件样本" id={samplesId}>
              <header className="xuanshi-timeline-panel-header">
                <div>
                  <h2 ref={sampleHeadingRef} tabIndex={-1} className="xuanshi-timeline-panel-title xuanshi-sample-heading">
                    {macro ? `${macro} · 事件样本` : "事件样本"}
                  </h2>
                  {selectedEra && <p className="xuanshi-timeline-meta">
                    {yearRange(selectedEra.span_start, selectedEra.span_end)} 年 · {selectedEra.total.toLocaleString()} 条事件
                  </p>}
                </div>
                {drill.length > 0 && <span className="xuanshi-timeline-sample-count">{drill.length.toLocaleString()} 条样本</span>}
              </header>

              <div aria-busy={drillLoading} className="xuanshi-timeline-sample-body">
                {!macro ? (
                  <div className="xuanshi-timeline-empty-box">
                    <ResultFeedback compact empty="选择朝代后查看事件样本。" />
                    {quickPickEras.length > 0 && (
                      <div className="xuanshi-timeline-empty-picks" role="group" aria-label="快捷查看朝代样本">
                        {quickPickEras.map(item => (
                          <Button key={item.macro} type="button" variant="pill" size="xs" motionPreset="press"
                            className="rounded-full" onClick={() => void selectMacro(item.macro, true)}>
                            {item.macro} · {item.total.toLocaleString()}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                )
                  : drillLoading ? <ResultFeedback className="xuanshi-timeline-status" loading loadingText="载入事件样本…" />
                  : drillError ? <ResultFeedback error="事件样本载入失败"
                    action={<Button type="button" size="sm" variant="outline" onClick={() => void selectMacro(macro, true)}>重试</Button>} />
                  : !drill.length ? <ResultFeedback compact empty="该朝代暂无可查阅的事件样本。" />
                  : (
                    <MotionContentSwap contentKey={macro} offsetY={4} className="grid gap-2.5">
                      <TimelineEventList events={drill.slice(0, SAMPLE_PREVIEW_COUNT)} {...{ onOpenEvent, onImportProfile }} />
                      {remainingSamples > 0 && (
                        <Collapsible key={macro}>
                          <CollapsibleTrigger render={<Button type="button" size="field" variant="secondary" motionPreset="press" className="xuanshi-timeline-more rounded-xl" />}>
                            其余 {remainingSamples} 条样本 <ChevronDown aria-hidden="true" />
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            <TimelineEventList events={drill.slice(SAMPLE_PREVIEW_COUNT)} {...{ onOpenEvent, onImportProfile }} />
                          </CollapsibleContent>
                        </Collapsible>
                      )}
                    </MotionContentSwap>
                  )}
              </div>
            </Card>
            {renderMatrixCard(false)}
          </div>
        </>}
    </div>
  );
}

export default XuanShiTimeline;
