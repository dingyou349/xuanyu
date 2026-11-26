import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { lazy, useEffect, useId, useState, type ReactNode } from "react";
import type { Chart } from "./types";
import type { LingQiWorkspace } from "./renderers/LingQiJingBoard";
import { ResultShell } from "./renderers/result-shell/ResultShell";
import { literal, object, type RecordData } from "./utils/resultValue";
import { DataView, LazyData } from "./components/result/DataView";
import { ManticResultSnapshotSink } from "./components/result/ManticResultSnapshotSink";
import { TechniqueQuickFunctions } from "./components/result/TechniqueQuickFunctions";
import { auxiliaryResultWorkspace, calendarResultWorkspace, derivedResultWorkspace, planetaryArcResultWorkspace,
  profectionResultWorkspace, progressionResultWorkspace, relativeResultWorkspace, shuSuanResultWorkspace,
  sanshiResultWorkspace, solarArcResultWorkspace, solarLunarReturnResultWorkspace, zeriResultWorkspace,
  cetianResultWorkspace, eastAsiaResultWorkspace, feiGongResultWorkspace, geoMancyResultWorkspace,
  guiceResultWorkspace, jinKouResultWorkspace, jingJueResultWorkspace, lingQiJingResultWorkspace,
  shenYiShuResultWorkspace, suZhanResultWorkspace, taiXuanResultWorkspace, tongSheFaResultWorkspace,
  wangJiResultWorkspace, wuZhaoResultWorkspace, xianQinResultWorkspace, xiaoChengTuResultWorkspace,
  xiaoLiuRenResultWorkspace, yiZhangJingResultWorkspace, zhufangResultWorkspace, zodiacalReleaseResultWorkspace,
  spaceChartResultWorkspace } from "./resultWorkspaceLoaders";
import { SHUSUAN_KINDS } from "./renderers/shusuan/shusuanPageSettings";
import { StandalonePredictiveRadix } from "./direction/StandalonePredictiveRadix";
import { submittedPredictiveTarget } from "./direction/submittedPredictiveTarget";
export { literal, object } from "./utils/resultValue";
export { DataView } from "./components/result/DataView";
export { ManticResultSnapshotSink } from "./components/result/ManticResultSnapshotSink";

// Each result activates only its own renderer. The enclosing workspace boundary
// tracks loading and failure so an unfinished result cannot be handed to AI.
const SpaceChartWorkspace = spaceChartResultWorkspace.Component;
const TaiYiNativeBoard = lazy(() => import("./renderers/taiyi/TaiYiNativeBoard").then(m => ({ default: m.TaiYiNativeBoard })));
const CalendarAlmanacBoard = calendarResultWorkspace.Component;
const AstroTrueSolarArcTransitPanel = solarArcResultWorkspace.Component;
const AstroPlanetaryArcNativePanel = planetaryArcResultWorkspace.Component;
const AstroSolarLunarReturnOriginalPanel = solarLunarReturnResultWorkspace.Component;
const AstroProfectionOriginalPanel = profectionResultWorkspace.Component;
const SwissProgressionPanel = progressionResultWorkspace.Component;
const AstroOriginalDerivedPanel = derivedResultWorkspace.Component;
const AstroZodiacalReleaseOriginalPanel = zodiacalReleaseResultWorkspace.Component;
const LiuRenWorkbench = lazy(() => import("./renderers/liureng/LiuRenWorkbench").then(m => ({ default: m.LiuRenWorkbench })));
const JinKouBoard = jinKouResultWorkspace.Component;
const QiMenNinePalaceBoard = lazy(() => import("./renderers/QiMenNinePalaceBoard").then(m => ({ default: m.QiMenNinePalaceBoard })));
const LiuYaoNativeBoard = lazy(() => import("./renderers/liuyao/LiuYaoNativeBoard").then(m => ({ default: m.LiuYaoNativeBoard })));
const TongSheFaPanel = tongSheFaResultWorkspace.Component;
const GuiceBoard = guiceResultWorkspace.Component;
const XiaoLiuRenBoard = xiaoLiuRenResultWorkspace.Component;
const FeiGongBoard = feiGongResultWorkspace.Component;
const XianQinWorkbench = xianQinResultWorkspace.Component;
const YiZhangJingPanel = yiZhangJingResultWorkspace.Component;
const CetianWorkbench = cetianResultWorkspace.Component;
const EastAsiaPanel = eastAsiaResultWorkspace.Component;
const ZhufangPanel = zhufangResultWorkspace.Component;
const SuZhanPanel = suZhanResultWorkspace.Component;
const SanShiUnitedPanel = sanshiResultWorkspace.Component;
const ZeriBoard = zeriResultWorkspace.Component;
const XiaoChengTuPanel = xiaoChengTuResultWorkspace.Component;
const TarotSpreadBoard = lazy(() => import("./renderers/TarotSpread").then(m => ({ default: m.TarotSpreadBoard })));
const LuoPanDial = lazy(() => import("./renderers/LuoPanDial").then(m => ({ default: m.LuoPanDial })));
const FenZhiJieQiBoard = lazy(() => import("./renderers/FenZhiJieQiBoard").then(m => ({ default: m.FenZhiJieQiBoard })));
const RelativeWorkbench = relativeResultWorkspace.Component;
const AstroWheel = lazy(() => import("./renderers/AstroWheel").then(m => ({ default: m.AstroWheel })));
const AuxiliaryChartBoard = auxiliaryResultWorkspace.Component;
const ShuSuanBoard = shuSuanResultWorkspace.Component;
const LingQiJingBoard = lingQiJingResultWorkspace.Component;
const GeoMancyBoard = geoMancyResultWorkspace.Component;
const WangJiBoard = wangJiResultWorkspace.Component;
const WuZhaoBoard = wuZhaoResultWorkspace.Component;
const TaiXuanBoard = taiXuanResultWorkspace.Component;
const JingJueBoard = jingJueResultWorkspace.Component;
const ShenYiShuBoard = shenYiShuResultWorkspace.Component;
const AstroAnalysisBoard = lazy(() => import("./renderers/astro/AstroAnalysisBoard").then(m => ({ default: m.AstroAnalysisBoard })));
const Gong12Board = lazy(() => import("./renderers/auxiliary/Gong12Board").then(m => ({ default: m.Gong12Board })));
const BaziPithyBoard = lazy(() => import("./renderers/auxiliary/BaziPithyBoard").then(m => ({ default: m.BaziPithyBoard })));
const GuaSymBoard = lazy(() => import("./renderers/auxiliary/GuaSymBoard").then(m => ({ default: m.GuaSymBoard })));
const PlanetariumMain = lazy(() => import("./planetarium/PlanetariumMain").then(m => ({ default: m.PlanetariumMain })));

const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
function Block({ title, value }: { title: string; value: unknown }) {
  const headingId = useId();
  return (
    <section className="result-block xy-result-block" aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      <DataView value={value} label={title} />
    </section>
  );
}

/**
 * Responsive density switch for generic field blocks.
 *
 * Desktop/tablet keep every block visible and use the CSS grid for 1–3 columns.
 * On phones (<768px) only the two core blocks stay open; remaining blocks are
 * still rendered (never dropped) behind an explicit, keyboard-reachable
 * “更多” button so no real result data becomes unreachable.
 */
function useCompactResult(): boolean { return useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone,false); }

type ResultBlockSpec = { title: string; value: unknown };

function ResultBlockGrid({
  blocks,
  compactLabel = "组字段",
}: {
  blocks: ResultBlockSpec[];
  compactLabel?: string;
}) {
  const compact = useCompactResult();
  const [expanded, setExpanded] = useState(false);
  const extraId = useId();
  if (!blocks.length) return null;
  const fold = compact && blocks.length > 2;
  const extra = fold ? blocks.slice(2) : [];
  return (
    <div
      className="xy-result-grid"
      data-result-grid={fold ? "compact" : "full"}
      data-result-density={compact ? "compact" : "full"}
    >
      {(fold ? blocks.slice(0, 2) : blocks).map((block, index) => (
        <Block key={`${block.title}-${index}`} title={block.title} value={block.value} />
      ))}
      {fold && (
        <>
          <div className="xy-result-more-row">
            <ShadcnButton unstyled
              type="button"
              className="xy-result-more-toggle"
              aria-expanded={expanded}
              aria-controls={extraId}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? "收起次要字段" : `更多 ${extra.length} ${compactLabel}`}
            </ShadcnButton>
          </div>
          <div
            id={extraId}
            className="xy-result-grid-extra"
            data-result-extra=""
            hidden={!expanded}
          >
            {extra.map((block, index) => (
              <Block key={`${block.title}-${index}`} title={block.title} value={block.value} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Sections({ value }: { value: unknown }) {
  const sections = array(value);
  return (
    <div className="result-sections xy-result-sections" role="group" aria-label="结果分栏">
      {sections.map((s, i) => {
        const section = object(s);
        const title = literal(section.title) || `分栏 ${i + 1}`;
        const content =
          section.rows !== undefined
            ? section.rows
            : section.content !== undefined
              ? section.content
              : section.text !== undefined
                ? section.text
                : Object.keys(section).length > 1
                  ? Object.fromEntries(
                      Object.entries(section).filter(([k]) => k !== "title"),
                    )
                  : section;
        return i < 2 ? (
          <Block key={i} title={title} value={content} />
        ) : (
          <LazyData key={i} title={title} value={content} />
        );
      })}
    </div>
  );
}
function positions(value: unknown): RecordData[] {
  const v = object(value),
    c = object(v.chart),
    cc = object(c.chart);
  return array(v.positions || v.objects || c.objects || cc.objects)
    .map(object)
    .filter((p) => typeof p.lon === "number" && Number.isFinite(p.lon));
}
function ChartView({ value, title }: { value: unknown; title: string }) {
  const points = positions(value),
    shown = points.slice(0, 40);
  const root = object(value), wrapped = object(root.chart), nested = object(wrapped.chart);
  const houses = array(nested.houses || wrapped.houses || root.houses);
  const wheelData = {result:{chart:{objects:shown,houses},aspects:root.aspects || wrapped.aspects || nested.aspects}};
  return (
    <section className="result-block">
      <h3>{title}</h3>
      {shown.length ? (
        <>
          <AstroWheel
            chartData={wheelData}
            ariaLabel={`${title}实际黄经`}
            orientationLon={180}
            settings={{showAngles:false,showBounds:false,includeAxisObjects:true}}
          />
          <DataView
            label={title}
            value={points.map((p) => ({
              id: p.id,
              lon: p.lon,
              sign: p.sign,
              house: p.house,
            }))}
          />
        </>
      ) : (
        <p className="meta">未提供可绘制的星体黄经。</p>
      )}
      {Boolean(object(value).aspects) && (
        <LazyData value={object(value).aspects} title="相位表" />
      )}
    </section>
  );
}
function Qimen({
  chart,
  onRecalculate,
  onSave,
  calculating,
  showMobileDrawer,
  setShowMobileDrawer,
}: {
  chart: Chart;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  onSave?: () => void;
  calculating?: boolean;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
}) {
  return (
    <QiMenNinePalaceBoard
      chart={chart}
      onRecalculate={onRecalculate}
      onSave={onSave}
      calculating={calculating}
      showMobileDrawer={showMobileDrawer}
      setShowMobileDrawer={setShowMobileDrawer}
    />
  );
}
function CalendarSourceRecord({ chart, result }: { chart: Chart; result: RecordData }) {
  const prev = array(result.prevDays), days = array(result.days), first = object(days[0]);
  const backendFacts: Array<[string, string]> = [];
  const pushFact = (label: string, value: unknown) => {
    const text = literal(value);
    if (text && text !== "未提供") backendFacts.push([label, text]);
  };
  pushFact("年纳音", result.yearNaying ?? first.yearNaying);
  pushFact("儒略日", first.jdn ?? result.jdn);
  pushFact("起运岁", object(result.direct).directAge);
  if (!days.length && !backendFacts.length) return null;

  const sourceDate = String(chart.params?.date || "未提供");
  const params = object(chart.params);
  const era = Number(params.ad ?? object(params.options).ad);
  const dateLabel = era < 0 && !sourceDate.startsWith("-") ? `公元前 ${sourceDate}` : sourceDate;
  const firstWeekDays = Number.isInteger(first.dayOfWeek) && Number(first.dayOfWeek) >= 0 && Number(first.dayOfWeek) <= 6
    ? prev.slice(0, Number(first.dayOfWeek)).reverse()
    : [];
  return (
    <details>
      <summary>原始盘返回的数据（来源日期：{dateLabel}）</summary>
      {backendFacts.length > 0 && (
        <p className="meta" role="note" data-testid="calendar-backend-facts">
          {backendFacts.map(([label, value]) => <span key={label}>{label}：{value}　</span>)}
        </p>
      )}
      {days.length > 0 && (
        <div className="table-scroll">
          <div role="grid" aria-label="原始盘返回月历" className="calendar-grid">
            {["日", "一", "二", "三", "四", "五", "六"].map((day) => <div role="columnheader" key={day}>{day}</div>)}
            {firstWeekDays.map((value, index) => {
              const day = object(value);
              return <div role="gridcell" className="calendar-muted" key={`prev-${index}`}>{literal(day.date).slice(-2)}</div>;
            })}
            {days.map((value, index) => {
              const day = object(value);
              return (
                <article key={index} role="gridcell" aria-label={literal(day.date)}>
                  <strong>{literal(day.date).slice(-2)}</strong>
                  <span>{literal(day.day)}</span>
                  <small>{literal(day.dayGanZi)}</small>
                  {day.jieqi ? <small>{literal(day.jieqi)}</small> : null}
                </article>
              );
            })}
          </div>
        </div>
      )}
      <LazyData title="原始月历日期字段" value={{ prevDays: prev, days }} />
    </details>
  );
}
const adapters: Record<string, [string, string][]> = {
  wangji: [
    ["卦象", "raw"],
    ["历史", "history"],
    ["卦象状态", "xinyi"],
  ],
  wuzhao: [["五兆位置", "positions"]],
  taixuan: [
    ["太玄结构", "taixuan"],
    ["干支与农历", "ganzhi"],
  ],
  jingjue: [["荆诀结构", "jingjue"]],
  shenyishu: [
    ["季节", "season"],
    ["出生信息", "birth"],
  ],
  shaozi: [
    ["四柱", "pillars"],
    ["基础", "basic"],
  ],
  tieban: [
    ["四柱", "pillars"],
    ["铁板条目", "tieban"],
  ],
  fendjing: [["分定经", "fendjing"]],
  beiji: [["北极神数", "beiji"]],
  nanji: [["南极神数", "nanji"]],
  chunzi: [["蠢子数", "chunzi"]],
  xianqin: [
    ["宫位卡片", "palaceCards"],
    ["规则", "rules"],
  ],
  qizhengkin: [["星曜与宫位", "qizheng"]],
  "liureng-gods": [["六壬神将基础", "liureng"]],
  analysis: [
    ["格局", "patterns"],
    ["分布", "distribution"],
    ["尊贵", "almutem"],
    ["主题主星", "topicAlmuten"],
  ],
  zodiacalrelease: [["黄道释放时间层级", "zr"]],
  nongli: [
    ["农历日期", "date"],
    ["农历月日", "month"],
    ["农历日", "day"],
    ["四柱", "bazi"],
    ["节气", "jieqi"],
    ["节气间隔", "jiedelta"],
    ["真太阳时", "solarTime"],
  ],
};
export function ModuleResults({
  chart,
  resultViewIdentity,
  theme,
  onRecalculate,
  calculating,
  onSave,
  onSanshiOptionsChange,
  onSanshiWorkspaceChange,
  onSanshiSnapshotChange,
  onTaiyiWorkspaceChange,
  onLiuyaoWorkspaceChange,
  onLiuyaoSaveParams,
  onLingqiWorkspaceChange,
  showMobileDrawer,
  setShowMobileDrawer,
  variant,
  onSelectCalendarView,
  workspaceView,
  onOpenSingle,
  onOpenMulti,
}: {
  chart: Chart;
  resultViewIdentity?: number;
  theme?: string;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  calculating?: boolean;
  onSave?: () => void;
  onSanshiOptionsChange?: (sourceChart: Chart, options: Record<string, string | number | boolean>) => void;
  onSanshiWorkspaceChange?: (sourceChart: Chart, params: Record<string, string | number>) => void;
  onSanshiSnapshotChange?: (sourceChart: Chart, snapshot: string) => void;
  onTaiyiWorkspaceChange?: (sourceChart: Chart, current: Chart) => void;
  onLiuyaoWorkspaceChange?: (sourceChart: Chart, params: Chart["params"]) => void;
  onLiuyaoSaveParams?: (sourceChart: Chart, params: Chart["params"] | null) => void;
  onLingqiWorkspaceChange?: (sourceChart: Chart, workspace: LingQiWorkspace | null) => void;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  /** Active sub-technique chosen by the workbench tab bar. */
  variant?: string;
  onSelectCalendarView?: (view: string) => void;
  workspaceView?: import("./design/techniqueMenu").QuantifiedView;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
  onOpenMulti?: (settings?: import("./platform/relative/relativeOrbSession").RelativeOrbSettings) => void;
}) {
  const r = object(chart.result);
  // E14：推运/派生 kind 的渲染出口在本组件（面板被 AstroResultStudio / AstroDirectBoard 复用，
  // 不能自带结果外壳，否则在星盘页里会嵌套两套面包屑）。统一在此包 ResultShell：
  // 面包屑 + 复制/导出/重算；面板自带 technique-sub-panel banner，故 title=false 不重复标题。
  const shelled = (node: ReactNode) => (
    <ResultShell
      kind={chart.kind}
      as="section"
      title={false}
      rootClassName="technique-sub-panel module-direction-shell"
      tools={{ kind: chart.kind, chart, onRecalculate }}
    >
      {node}
    </ResultShell>
  );
  if (["astrology", "bazi", "ziwei", "qizheng", "qizhengkin"].includes(chart.kind)) {
    // 这五个 kind 在 ResultPanel.tsx:598-650 已由专用面板接管（AstroResultStudio / BaZiResultSection /
    // ZiWeiStudio / QiZhengStudio），正常分发不会走到本组件；一旦走到说明分发条件失效。
    // E4a 第二批：原为静默 return null（整块空白，用户无法判断是「无数据」还是「面板崩了」），
    // 改成可见降级说明——正常路径下用户永远看不到它。
    return (
      <div role="status" style={{ padding: "12px 4px", fontSize: 12, opacity: 0.75 }}>
        该技法（{chart.kind}）的结果由专用面板渲染，当前分发未命中专用面板，故此处无内容可显示（ModuleResults 只承接其余 kind）。
      </div>
    );
  }
  if (chart.kind === "cetian-yiyu") return <CetianWorkbench chart={chart} onRecalculate={onRecalculate} calculating={calculating}
    onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "dongya") return <EastAsiaPanel chart={chart} onRecalculate={onRecalculate} />;
  if (chart.kind === "zhufang") return <ZhufangPanel chart={chart} onRecalculate={onRecalculate} />;
  if (chart.kind === "auxiliary-gong12") return <Gong12Board chart={chart} />;
  if (chart.kind === "auxiliary-pithy") return <BaziPithyBoard chart={chart} />;
  if (chart.kind === "auxiliary-guasym") return <GuaSymBoard chart={chart} />;
  // 推运/派生 kind 统一挂载原生富面板；桌面与网页均经 astro_predictive_native /
  // calculate_chart 双通道取真实结果，端点或服务不可用时由面板如实显示错误。
  const initialTarget = submittedPredictiveTarget(chart.params.options);
  const withPredictiveRadix = (render: (radix: Chart) => ReactNode) => (
    <StandalonePredictiveRadix key={resultViewIdentity} source={chart}>{render}</StandalonePredictiveRadix>
  );
  if (chart.kind === "solararc")
    return shelled(withPredictiveRadix(radix => <AstroTrueSolarArcTransitPanel chart={radix} chartParams={radix.params} method="solar_arc" initialTarget={initialTarget} />));
  if (chart.kind === "planetaryarc")
    return shelled(withPredictiveRadix(radix => <AstroPlanetaryArcNativePanel chart={radix} chartParams={radix.params} initialTarget={initialTarget} />));
  if (chart.kind === "solarreturn" || chart.kind === "lunarreturn") {
    const type = chart.kind === "solarreturn" ? "solar" : "lunar";
    return shelled(withPredictiveRadix(radix => <AstroSolarLunarReturnOriginalPanel type={type} chart={radix} chartParams={radix.params} initialTarget={initialTarget} />));
  }
  if (chart.kind === "profection")
    return shelled(withPredictiveRadix(radix => <AstroProfectionOriginalPanel chart={radix} initialTarget={initialTarget} />));
  if (chart.kind === "secondary")
    return withPredictiveRadix(radix => <SwissProgressionPanel chart={radix} chartParams={radix.params} exportChart={chart} initialTarget={initialTarget} />);
  if (chart.kind === "zodiacalrelease")
    return <AstroZodiacalReleaseOriginalPanel key={resultViewIdentity} chart={chart} standalone />;
  if (chart.kind === "harmonic" || chart.kind === "draconic" || chart.kind === "relocation")
    return shelled(
      <AstroOriginalDerivedPanel
        chart={chart}
        chartParams={chart.params as unknown as Record<string, unknown>}
        initialMethod={chart.kind as "harmonic" | "draconic" | "relocation"}
      />,
    );
  if (chart.kind === "qimen")
    return (
      <Qimen
        chart={chart}
        onRecalculate={onRecalculate}
        onSave={onSave}
        calculating={calculating}
        showMobileDrawer={showMobileDrawer}
        setShowMobileDrawer={setShowMobileDrawer}
      />
    );
  if (chart.kind === "chart3d") return <SpaceChartWorkspace chart={chart} onRecalculate={onRecalculate} calculating={calculating} />;
  if (chart.kind === "planetarium")
    return (
      <PlanetariumMain
        chartParams={chart.params}
        fields={object(r.fields || r.astronomicalState || r)}
        theme={theme}
        active={true}
      />
    );
  if (chart.kind === "calendar" || chart.kind === "nongli")
    return (
      <>
        <CalendarAlmanacBoard
          key={JSON.stringify([chart.kind, chart.id, chart.params?.date, chart.params?.time, object(chart.params).hour, object(chart.params).ad, object(chart.params?.options).ad])}
          chart={chart}
          initialView={variant}
          onSelectView={onSelectCalendarView}
        />
        <CalendarSourceRecord chart={chart} result={r} />
      </>
    );
  if (chart.kind === "taiyi") return <TaiYiNativeBoard chart={chart}
    onWorkspaceChange={onTaiyiWorkspaceChange ? current => onTaiyiWorkspaceChange(chart, current) : undefined} />;
  if (chart.kind === "jinkou")
    return (
      <>
        {array(r.rows).length > 0 && typeof (array(r.rows)[0] as any)?.ganZhi === "string" ? (
          <JinKouBoard chartParams={chart.params} result={r} sourceChart={chart} onRecalculate={onRecalculate} onSave={onSave}
            calculating={calculating} onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />
        ) : <>
        <ResultBlockGrid
          blocks={[
            { title: "四位", value: r.rows },
            { title: "天地神将盘", value: r.plates },
          ]}
        />
        <Sections value={r.sections} />
        </>}
      </>
    );
  if (chart.kind === "germany")
    return <><TechniqueQuickFunctions kind="germany" label="辅助盘" />
      <AuxiliaryChartBoard chart={chart} variant={variant} initialView={workspaceView} onRecalculate={onRecalculate} onOpenMulti={onOpenMulti} /></>;
  if (["harmonic", "draconic", "relocation", "composite"].includes(chart.kind))
    return (
      <>
        <AuxiliaryChartBoard chart={chart} onRecalculate={onRecalculate} />
        <ChartView title="实际星盘" value={r} />
        {r.positions && (
          <Block
            title={chart.kind === "harmonic" ? "谐波位置" : "转换位置"}
            value={r.positions}
          />
        )}
      </>
    );
  if (chart.kind === "secondary")
    return (
      <ResultBlockGrid
        blocks={[
          { title: "目标与年龄天数", value: { target: r.target, ageDays: r.ageDays } },
          { title: "进展方法", value: r.methods },
        ]}
      />
    );
  if (chart.kind === "synastry")
    return (
      <>
        <RelativeWorkbench chart={chart} theme={theme} variant={variant} onRecalculate={onRecalculate} onOpenSingle={onOpenSingle} />
        {!variant && <>
          <ChartView title="第一人星盘" value={r.inner} />
          <ChartView title="第二人星盘" value={r.outer} />
          <LazyData
            title="双盘相位"
            value={{
              inner: object(r.inner).aspects,
              outer: object(r.outer).aspects,
            }}
          />
        </>}
      </>
    );
  if (
    [
      "profection",
      "solararc",
      "solarreturn",
      "lunarreturn",
      "planetaryarc",
    ].includes(chart.kind)
  )
    return (
      <>
        <Block title="推运日期" value={r.date} />
        <ChartView title="推运星盘" value={r.chart} />
        {r.natalChart && <ChartView title="本命星盘" value={r.natalChart} />}
        <Block title="阿拉伯点" value={r.lots} />
      </>
    );
  if (chart.kind === "geomancy") return <GeoMancyBoard chart={chart} result={r} onRecalculate={onRecalculate} calculating={calculating} />;
  if (chart.kind === "tarot") return <TarotSpreadBoard chart={chart} />;
  if (chart.kind === "fengshui") return <LuoPanDial chart={chart} />;
  if (chart.kind === "fenzhi") return <FenZhiJieQiBoard result={r} source={chart.params} />;
  if (chart.kind === "guazhan") return <LiuYaoNativeBoard chart={chart}
    onWorkspaceChange={onLiuyaoWorkspaceChange ? params => onLiuyaoWorkspaceChange(chart, params) : undefined}
    onSaveParams={onLiuyaoSaveParams ? params => onLiuyaoSaveParams(chart, params) : undefined} />;
  if (chart.kind === "tongshefa") return <TongSheFaPanel chart={chart} />;
  if (chart.kind === "guice") return <GuiceBoard chart={chart} />;
  if (chart.kind === "xiaoliuren") return <XiaoLiuRenBoard chart={chart} />;
  if (chart.kind === "feigong") return <FeiGongBoard chart={chart} />;
  if (chart.kind === "sanshi") {
    const p: any = chart.params || {};
    return (
      <SanShiUnitedPanel
        chart={chart}
        onOptionsChange={onSanshiOptionsChange}
        onWorkspaceChange={onSanshiWorkspaceChange}
        onSnapshotChange={onSanshiSnapshotChange}
        onRecalculate={onRecalculate}
        calculating={calculating}
        dateStr={p.date}
        timeStr={p.time}
        zone={p.zone}
        lon={p.longitude ?? p.lon}
        lat={p.latitude ?? p.lat}
        question={p.question}
      />
    );
  }
  if (chart.kind === "zeri") {
    const p: any = chart.params || {};
    // 工作台二级页签（tianxing/qimen/…/indiazeri）必须落到对应分册；
    // 缺省才回天星。否则从「印度/紫微/六壬…」进入时仍会显示天星分册。
    return <ZeriBoard chart={chart} dateStr={p.date} timeStr={p.time} zone={p.zone}
      initialTab={variant} externalTabs onRecalculate={onRecalculate} />;
  }
  if (chart.kind === "suzhan") {
    const p: any = chart.params || {};
    const lon = p.longitude ?? p.lon;
    const lat = p.latitude ?? p.lat;
    const rawGender = p.options?.suzhanGender ?? p.gender;
    const gender: -1 | 0 | 1 = rawGender === 0 || rawGender === "0" || rawGender === "female" || rawGender === "女"
      ? 0 : rawGender === 1 || rawGender === "1" || rawGender === "male" || rawGender === "男" ? 1 : -1;
    const hasCoordinate = (value: unknown) => (typeof value === "number" && Number.isFinite(value))
      || (typeof value === "string" && value.trim().length > 0);
    // 保留原始方向坐标；时地不完整时不猜测时区或经纬度。
    const birth = p.date && p.time && typeof p.zone === "string" && p.zone.trim()
      && hasCoordinate(lon) && hasCoordinate(lat)
      ? {
          date: String(p.date), time: String(p.time), zone: p.zone,
          lon: lon as string | number, lat: lat as string | number,
          cityName: typeof (p.cityName ?? p.place) === "string" ? (p.cityName ?? p.place) : undefined,
          gender,
        }
      : null;
    const rawOptions = p.options && typeof p.options === "object" && !Array.isArray(p.options) ? p.options : {};
    const ayanNumber = (value: unknown): number =>
      (typeof value === "number" || (typeof value === "string" && value.trim() !== ""))
        ? Number(value) : Number.NaN;
    const initialOptions = {
      ...(rawOptions.szchart !== undefined ? { szchart: rawOptions.szchart } : {}),
      ...(rawOptions.szshape !== undefined ? { szshape: rawOptions.szshape } : {}),
      ...(rawOptions.doubingSu28 !== undefined ? { doubingSu28: rawOptions.doubingSu28 } : {}),
      ...(rawOptions.houseStartMode !== undefined ? { houseStartMode: rawOptions.houseStartMode } : {}),
      ...(rawOptions.ascRaMode === "improved" || rawOptions.ascRaMode === "classic" ? { ascRaMode: rawOptions.ascRaMode } : {}),
      ...((p.hsys ?? rawOptions.hsys) != null ? { hsys: p.hsys ?? rawOptions.hsys } : {}),
      ...((p.zodiacal ?? rawOptions.zodiacal) != null ? { zodiacal: p.zodiacal ?? rawOptions.zodiacal } : {}),
      ...((p.siderealAyanamsa ?? rawOptions.siderealAyanamsa) != null ? { siderealAyanamsa: p.siderealAyanamsa ?? rawOptions.siderealAyanamsa } : {}),
      ...((p.userAyanT0 ?? rawOptions.userAyanT0) != null ? { userAyanT0: ayanNumber(p.userAyanT0 ?? rawOptions.userAyanT0) } : {}),
      ...((p.userAyanDeg ?? rawOptions.userAyanDeg) != null ? { userAyanDeg: ayanNumber(p.userAyanDeg ?? rawOptions.userAyanDeg) } : {}),
    };
    return <SuZhanPanel birth={birth} standalone initialOptions={initialOptions}
      initialInfoTab={rawOptions.suzhanInfoTab} initialStep={rawOptions.suzhanStep}
      onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)}
      onRecalculate={onRecalculate ? (updated) => onRecalculate({
        ...updated, options: { ...rawOptions, ...(updated.options as Record<string, unknown>) },
      }) : undefined} />;
  }
  if (chart.kind === "xianqin") return <XianQinWorkbench chart={chart} onRecalculate={onRecalculate} calculating={calculating}
    onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "yizhangjing") return <YiZhangJingPanel chart={chart} onRecalculate={onRecalculate} calculating={calculating}
    onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "xiaochengtu") return <XiaoChengTuPanel chart={chart} />;
  if (SHUSUAN_KINDS.has(chart.kind) || chart.kind === "zhengguan") {
    return (
      <ShuSuanBoard
        chart={chart}
        resultViewIdentity={resultViewIdentity}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)}
        onSelectSchool={(school) => {
          if (onRecalculate) {
            onRecalculate({ technique: school });
          }
        }}
      />
    );
  }
  if (chart.kind === "lingqijing") {
    return <LingQiJingBoard chart={chart} result={r} onSave={onSave}
      onWorkspaceChange={onLingqiWorkspaceChange ? workspace => onLingqiWorkspaceChange(chart, workspace) : undefined} />;
  }
  if (chart.kind === "taixuan") return <TaiXuanBoard chart={chart} result={r} onRecalculate={onRecalculate} calculating={calculating}
    onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "jingjue") return <JingJueBoard chart={chart} result={r} onRecalculate={onRecalculate} calculating={calculating}
    onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "shenyishu") return <ShenYiShuBoard chart={chart} result={r} onRecalculate={onRecalculate} calculating={calculating}
    onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "wangji") return <WangJiBoard chart={chart} result={r} onRecalculate={onRecalculate} calculating={calculating} />;
  if (["liureng-gods", "liureng", "liuren"].includes(chart.kind)) return <LiuRenWorkbench chart={chart} onRecalculate={onRecalculate}
    onSave={onSave} calculating={calculating} onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "wuzhao") return <WuZhaoBoard chart={chart} result={r} onRecalculate={onRecalculate} calculating={calculating}
    onWorkspaceOptionsChange={options => onSanshiOptionsChange?.(chart, options)} />;
  if (chart.kind === "analysis") return <AstroAnalysisBoard chart={chart} result={r} />;
  const fields = adapters[chart.kind] || [];
  const fieldBlocks = fields
    .filter(([, key]) => r[key] !== undefined)
    .map(([title, key]) => ({ title, value: r[key] }));
  return (
    <>
      {/* 四家卜术（五兆/太玄/荆诀/神易数）：真实结果 → 原版逐字快照落库（无结果不写） */}
      {["wuzhao", "taixuan", "jingjue", "shenyishu"].includes(chart.kind) && (
        <ManticResultSnapshotSink kind={chart.kind} result={r} />
      )}
      {fieldBlocks.length > 0 && <ResultBlockGrid blocks={fieldBlocks} />}
      <Sections value={r.sections} />
      {!fieldBlocks.length && !array(r.sections).length && (
        <Block title="实际核心字段" value={r} />
      )}
    </>
  );
}
