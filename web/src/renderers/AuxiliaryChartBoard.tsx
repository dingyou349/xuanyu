import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import React, { Suspense, useState, useMemo, useEffect } from "react";
import { auxiliaryWorkspaces } from "./auxiliary/auxiliaryWorkspaces";
import "./auxiliary/auxiliary-suite.css";
import { AuxiliaryMidpointPanel } from "./auxiliary/AuxiliaryMidpointPanel";
import { AstroWheel } from "./AstroWheel";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "./relative/useRelativeWheelSettings";
import { object, literal } from "../utils/resultValue";
import { calculateChartNative } from "../platform/tauriBridge";
import { ResultShell } from "./result-shell/ResultShell";
import { notFetched } from "./degradeCopy";
import { UranianGraphicEphemeris } from "./germany/UranianGraphicEphemeris";
import { UranianDialPanel } from "./germany/UranianDialPanel";
import { getStoredUranianDisplay, URANIAN_DISPLAY_EVENT } from "../ai/original/astro/UranianDialStyle";
import { tnpGlyph } from "./germany/uranian/UranianGlyphs.jsx";
import { SixHouseLongitude, SixHouseWheel, sixHousePointLabel, sixHousePointName } from "./auxiliary/SixHouseWheel";
import { XQSwitch, XQTabs } from "../components/xq-ui";
import { Tabs, TabsContent } from "../components/ui/tabs";
import { TechniqueTabList } from "../components/workbench/TechniqueTabList";
import { TechniqueRail, TechniqueRailLayout, useTechniqueRail } from "../components/workbench/TechniqueRail";
import { menuById, workbenchTabs } from "../design/workbench";
import { AuxiliarySixHousePanel } from "./auxiliary/AuxiliarySixHousePanel";
import { QUANTIFIED_VIEWS, type QuantifiedView } from "../design/techniqueMenu";
import type { Params } from "../types";
import {
  SIX_HOUSE_FRAMES,
  ZODIAC_SIGNS,
  computeSixHouseFrames,
  planetHouse,
  type SixHouseFrameKey,
  type SixHousesResult,
} from "../platform/auxiliary/sixHouses";

const AcgPanel = auxiliaryWorkspaces.acg.Component;
const AuxiliaryHoraryPanel = auxiliaryWorkspaces.horary.Component;
const AuxiliaryDicePanel = auxiliaryWorkspaces.dice.Component;
const MundanePanel = auxiliaryWorkspaces.mundane.Component;
const ElectionPanel = auxiliaryWorkspaces.electional.Component;
const BabylonPanel = auxiliaryWorkspaces.babylonian.Component;
const AuxiliaryDerivedLabs = auxiliaryWorkspaces.harmonics.Component;
const AuxiliaryDerivedChartPanel = auxiliaryWorkspaces.thirteen.Component;
const TransformChartPanel = auxiliaryWorkspaces.transformchart.Component;
const ZodiacSystemsPanel = auxiliaryWorkspaces.zodiacsystems.Component;
const loadingAuxiliaryPanel = <p role="status">正在加载辅盘…</p>;

export interface AuxiliaryChartBoardProps {
  chart: {
    kind: string;
    result?: unknown;
    params?: Partial<Params> | Record<string, unknown>;
  };
  /** Active sub-chart selected by the workbench tab bar. */
  variant?: string;
  initialView?: QuantifiedView;
  onRecalculate?: (updatedParams: Record<string, any>) => void;
  onOpenMulti?: () => void;
}

export type TopAuxToolTab = QuantifiedView;
const TOP_AUX_TABS = QUANTIFIED_VIEWS;
const TOP_AUX_TAB_KEY = "horosa.auxiliary.topTab";

export type RightAuxSubChart =
  | "quant" // 量化盘
  | "thirteen" // 十三分盘
  | "twelve" // 十二分盘 (Duodecima)
  | "acg" // 占星地图
  | "relocation" // 重置盘
  | "harmonics" // 调波盘
  | "draconic" // 龙盘
  | "dice" // 骰子
  | "horary" // 卜卦盘
  | "electional" // 择日盘
  | "mundane" // 世俗盘
  | "babylonian" // 巴比伦
  | "transformchart"
  | "zodiacsystems";

const TNP_LIST = [
  { id: "Cupido", name: "丘比特", symbol: "⚵", desc: "婚姻家庭社群" },
  { id: "Hades", name: "哈迪斯", symbol: "⚶", desc: "古代衰退阴暗" },
  { id: "Zeus", name: "宙斯", symbol: "⚷", desc: "创造目标导火索" },
  { id: "Kronos", name: "克洛诺斯", symbol: "⚸", desc: "权威国家顶峰" },
  { id: "Apollon", name: "阿波罗", symbol: "⚹", desc: "繁荣扩张多能" },
  { id: "Admetos", name: "阿德墨托斯", symbol: "⚺", desc: "深度凝固基石" },
  { id: "Vulkanus", name: "伏尔甘", symbol: "⚻", desc: "强力不可阻挡" },
  { id: "Poseidon", name: "波塞冬", symbol: "⚼", desc: "精神启蒙灵光" },
];

/** 无真实数据时的统一提示（严禁以示意数据冒充计算） */
const EMPTY_NOTICE_STYLE: React.CSSProperties = {
  padding: "14px 16px",
  borderRadius: 6,
  background: "var(--xy-surface-sunken)",
  border: "1px dashed var(--xy-border-strong)",
  color: "var(--xy-text-secondary)",
  fontSize: 12,
  lineHeight: 1.7,
};

const AUX_SUB_CHARTS = workbenchTabs(menuById("auxchart"))
  .map(({ variant, label }) => ({ value: variant as RightAuxSubChart, label }));

const AUX_SUB_CHART_STATUS: Partial<Record<RightAuxSubChart, string>> = {
  quant: "汉堡量化盘请在「辅盘 → 量化盘」查看。",
  thirteen: "十三分盘请在「西占派生盘」工作台查看；本页不重复绘制近似盘。",
  twelve: "十二分盘请在「西占派生盘」工作台查看；本页不重复绘制近似盘。",
  relocation: "重定位盘按新经纬重算宫头与角点，星体黄经保持不变。",
  harmonics: "谐波盘按谐波数对真实黄经取模并重算合相。",
  draconic: "龙首盘以真实北交点归零重算盘面与合相。",
  dice: "骰子盘请在「骰子」面板查看；本页不重复绘制近似盘。",
  horary: "卜卦盘请在「卜卦」面板查看；缺失数据会显示「未取数」。",
};

/** 缩略盘按中列空间自适应，沿用原版的两列三行尺寸规则。 */
function SixHouseOverview({ result }: { result: SixHousesResult }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [wheelSize, setWheelSize] = useState(200);
  useEffect(() => {
    if (!container) return;
    const update = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      setWheelSize(Math.max(200, Math.min(width / 2 - 16, (height - 84) / 3, 420)));
    };
    const initial = container.getBoundingClientRect();
    update(initial.width, initial.height);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries.find((item) => item.target === container);
      if (entry) update(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);
  return <div ref={setContainer} className="aux-six-house-overview">
    {SIX_HOUSE_FRAMES.map(({ key, label }) => {
      const frame = result.frames[key];
      return <div key={key} className="aux-six-house-overview-item">
        <div>{label}</div>
        {frame ? <SixHouseWheel frame={frame} points={result.points} size={wheelSize} showLabel={false} /> :
          <p role="status">{result.unavailable[key] || "未取数"}</p>}
      </div>;
    })}
  </div>;
}

export function AuxiliaryChartBoard({ chart, variant, initialView, onRecalculate, onOpenMulti }: AuxiliaryChartBoardProps) {
  const rail = useTechniqueRail(AUX_SUB_CHARTS.length);
  const r = object(chart.result);
  const wheelSettings = useRelativeWheelSettings();
  // 宿主星盘参数（辅盘子技法复用；缺则各面板自行显式未取数，不传默认值）
  const hostParams: any = (chart as any)?.params || {};

  // germany/harmonic 等宿主结果不是本命盘：辅盘子技法（世俗/卜卦/择日/巴比伦/
  // 重置/调波/龙盘/占星地图）需要真实黄道盘。用同一组出生参数向原生引擎另取一张
  // 本命盘，绝不把量化中点或空壳结果冒充成本命盘。
  const hostHasNatalChart = !!object(r.chart).objects || !!object(r.chart).planets;
  const [natalState, setNatalState] = useState<{ key: string; chart?: any; error?: string } | null>(null);
  const [natalRevision, setNatalRevision] = useState(0);
  // cityName/place 只用于展示，契约校验不接受；剥掉后再向引擎取本命盘。
  const auxParamsKey = useMemo(() => JSON.stringify(hostParams || {}), [hostParams]);
  const natalParams = useMemo(() => {
    const rest = { ...(hostParams || {}) } as any;
    delete rest.cityName;
    delete rest.place;
    return rest;
  }, [auxParamsKey]);
  const needNatal = variant !== "dice" && !hostHasNatalChart && !!natalParams.date;
  const currentNatal = natalState?.key === auxParamsKey ? natalState : null;
  const natalLoading = needNatal && !currentNatal;
  const natalError = currentNatal?.error || "";
  useEffect(() => {
    if (!needNatal || currentNatal?.chart) return;
    let cancelled = false;
    // Keep the same birth coordinates for the host and its derived charts.
    // The main astrology workbench's minute rounding changes decimal profiles.
    calculateChartNative({ kind: "astrology", name: "辅盘宿主", params: natalParams,
      fullAstrology: true, preserveCoordinates: true })
      .then((res) => { if (!cancelled) setNatalState({ key: auxParamsKey, chart: res }); })
      .catch((error) => { if (!cancelled) setNatalState({ key: auxParamsKey, error: error instanceof Error ? error.message : String(error) }); });
    return () => { cancelled = true; };
  }, [needNatal, auxParamsKey, natalRevision, currentNatal?.chart]);
  const subChartHost = hostHasNatalChart ? chart : (currentNatal?.chart || chart);

  // —— 六宫框（定局法）：真实 chart/经纬度 → 六框宫头与落宫 ——
  // 宿主若非本命盘（germany/harmonic 等），subChartHost 已向原生引擎另取真实本命盘；
  // 取数未完成或字段不足时 computeSixHouseFrames 只返回可算框，UI 对缺失项显式「未取数」。
  const [sixFrame, setSixFrame] = useState<SixHouseFrameKey>("meridian");
  const [sixOverview, setSixOverview] = useState(false);
  const sixHouses = useMemo(
    () =>
      variant ? undefined : computeSixHouseFrames(subChartHost, {
        latitude: hostParams.latitude ?? hostParams.lat,
        longitude: hostParams.longitude ?? hostParams.lon,
        tnp: r.tnp,
      }),
    [variant, subChartHost, auxParamsKey, chart.result],
  );
  // 所选框不可用（或换盘后失效）时，自动切到第一个真实可算框；没有任何框则保持原选择。
  useEffect(() => {
    if (natalLoading || !sixHouses) return;
    if (sixHouses.frames[sixFrame]) return;
    const first = SIX_HOUSE_FRAMES.find((item) => sixHouses.frames[item.key]);
    if (first) setSixFrame(first.key);
  }, [sixHouses, sixFrame, natalLoading]);
  const sixHouseReady =
    sixHouses?.available &&
    sixHouses.meta.mc !== null &&
    sixHouses.meta.eastPoint !== null &&
    sixHouses.meta.asc !== null;
  const activeSixFrame = sixHouses?.frames[sixFrame] ?? null;
  const activeSixDef = SIX_HOUSE_FRAMES.find((item) => item.key === sixFrame);
  const sixMissingAnchors = [
    sixHouses?.meta.mc === null ? "MC" : null,
    sixHouses?.meta.eastPoint === null ? "东点" : null,
    sixHouses?.meta.asc === null ? "Asc" : null,
  ].filter((item): item is string => !!item);
  const sixHouseRows = activeSixFrame && sixHouses
    ? sixHouses.points
        .map((point) => ({
          point,
          house:
            activeSixFrame.placements[point.id] ??
            planetHouse(point.lon, activeSixFrame.cusps),
        }))
        .sort((a, b) => a.house - b.house || a.point.lon - b.point.lon)
    : [];
  // Match the reference's standard chart: retain natal bodies/aspects but
  // replace the twelve houses with the currently selected framework.
  const natalResult = object((subChartHost as any)?.result);
  const natalChart = object(natalResult.chart);
  const frameChart = activeSixFrame && Array.isArray(natalChart.objects)
    ? {
        ...subChartHost,
        result: {
          ...natalResult,
          chart: {
            ...natalChart,
            objects: natalChart.objects.map((point: any) => typeof point?.lon === "number" && Number.isFinite(point.lon)
              ? { ...point, house: planetHouse(point.lon, activeSixFrame.cusps) } : point),
            houses: activeSixFrame.cusps.map((cusp, index, cusps) => {
              const lon = ((cusp % 360) + 360) % 360;
              return { id: `House${index + 1}`, lon, size: ((cusps[(index + 1) % 12] - lon) % 360 + 360) % 360 || 30,
                sign: ZODIAC_SIGNS[Math.floor(lon / 30)].name, signlon: lon % 30 };
            }),
          },
        },
      }
    : null;

  const [showSixHouses, setShowSixHouses] = useState(() => !!getStoredUranianDisplay().showHouseFrames);
  useEffect(() => {
    const update = (event: Event) => {
      const display = (event as CustomEvent).detail || getStoredUranianDisplay();
      setShowSixHouses(!!display.showHouseFrames);
    };
    window.addEventListener(URANIAN_DISPLAY_EVENT, update);
    return () => window.removeEventListener(URANIAN_DISPLAY_EVENT, update);
  }, []);

  const targetView = variant === "quant" ? initialView : undefined;
  const allowSixHouses = showSixHouses || targetView === "sixhouses";
  const [topTab, setTopTab] = useState<TopAuxToolTab>(() => {
    if (targetView) return targetView;
    try {
      const saved = sessionStorage.getItem(TOP_AUX_TAB_KEY);
      if (saved === "sixhouses" && !showSixHouses) sessionStorage.setItem(TOP_AUX_TAB_KEY, "midpoints");
      else return TOP_AUX_TABS.find(tab => tab.id === saved)?.id ?? "midpoints";
    } catch { /* storage is optional */ }
    return "midpoints";
  });
  const selectTopTab = (tab: TopAuxToolTab) => {
    setTopTab(tab);
    try { sessionStorage.setItem(TOP_AUX_TAB_KEY, tab); } catch { /* keep the in-memory selection */ }
  };
  useEffect(() => {
    if (targetView) setTopTab(targetView);
  }, [targetView]);
  useEffect(() => {
    if (!allowSixHouses && topTab === "sixhouses") selectTopTab("midpoints");
  }, [allowSixHouses, topTab]);
  const initialVariant = AUX_SUB_CHARTS.some((item) => item.value === variant)
    ? (variant as RightAuxSubChart)
    : "harmonics";
  const [subChart, setSubChart] = useState<RightAuxSubChart>(initialVariant);
  const [quantVisited, setQuantVisited] = useState(initialVariant === "quant");
  useEffect(() => { if (subChart === "quant") setQuantVisited(true); }, [subChart]);
  const [midpointVisited, setMidpointVisited] = useState(topTab === "midpoints" && initialVariant === "quant");
  useEffect(() => { if (topTab === "midpoints" && subChart === "quant") setMidpointVisited(true); }, [topTab, subChart]);
  const [dialVisited, setDialVisited] = useState(topTab === "dial90" && initialVariant === "quant");
  useEffect(() => { if (topTab === "dial90" && subChart === "quant") setDialVisited(true); }, [topTab, subChart]);
  const [ephemerisVisited, setEphemerisVisited] = useState(topTab === "ephemeris" && initialVariant === "quant");
  useEffect(() => { if (topTab === "ephemeris" && subChart === "quant") setEphemerisVisited(true); }, [topTab, subChart]);
  const [sixVisited, setSixVisited] = useState(topTab === "sixhouses" && initialVariant === "quant");
  useEffect(() => { if (topTab === "sixhouses" && subChart === "quant") setSixVisited(true); }, [topTab, subChart]);
  const [diceVisited, setDiceVisited] = useState(initialVariant === "dice");
  const [horaryVisited, setHoraryVisited] = useState(initialVariant === "horary");
  const [electionVisited, setElectionVisited] = useState(initialVariant === "electional");
  const [mundaneVisited, setMundaneVisited] = useState(initialVariant === "mundane");
  const [babylonVisited, setBabylonVisited] = useState(initialVariant === "babylonian");
  const [acgVisited, setAcgVisited] = useState(initialVariant === "acg");
  const [labVisited, setLabVisited] = useState<RightAuxSubChart[]>([initialVariant]);
  const [divisionalVisited, setDivisionalVisited] = useState<RightAuxSubChart[]>([initialVariant]);
  useEffect(() => { if (["relocation", "harmonics", "draconic"].includes(subChart)) setLabVisited(previous => previous.includes(subChart) ? previous : [...previous, subChart]); }, [subChart]);
  useEffect(() => { if (["thirteen", "twelve"].includes(subChart)) setDivisionalVisited(previous => previous.includes(subChart) ? previous : [...previous, subChart]); }, [subChart]);
  useEffect(() => { if (subChart === "dice") setDiceVisited(true); if (subChart === "horary") setHoraryVisited(true); if (subChart === "electional") setElectionVisited(true); if (subChart === "mundane") setMundaneVisited(true); if (subChart === "babylonian") setBabylonVisited(true); if (subChart === "acg") setAcgVisited(true); }, [subChart]);

  // The new workbench keeps the 12 sub-techniques in its own tab bar; keep the
  // internal stage in sync when the user switches tabs without a recalculation.
  useEffect(() => {
    if (variant && AUX_SUB_CHARTS.some((item) => item.value === variant)) {
      setSubChart(variant as RightAuxSubChart);
    }
  }, [variant]);

  // The new workbench tab bar is the single source of truth for which of the
  // Direct embeds own their navigation. Routed pages supply the active variant.
  const showWorkspace = !variant || subChart === "quant";
  const activeSubLabel =
    AUX_SUB_CHARTS.find((item) => item.value === subChart)?.label ?? "辅盘";
  const ephemerisContent = !hostHasNatalChart && !currentNatal?.chart ? (
    <p role={natalError ? "alert" : "status"}>
      {natalError ? `本命基准盘计算失败：${natalError}` : natalLoading ? "正在计算本命基准盘…" : "缺少真实本命盘，无法绘制参考线。"}
    </p>
  ) : <UranianGraphicEphemeris key={`ephemeris:${auxParamsKey}`} chart={subChartHost.result} hostParams={hostParams}
      desktopFill active={subChart === "quant" && topTab === "ephemeris"} />;

  const renderSubChart = () =>
    ["relocation", "harmonics", "draconic"].includes(subChart) && !hostHasNatalChart && !currentNatal?.chart ? (
      <p role={natalLoading || !natalError ? "status" : "alert"}>
        {natalError ? <>本命基准盘计算失败：{natalError} <ShadcnButton unstyled type="button" onClick={() => { setNatalState(null); setNatalRevision(value => value + 1); }}>重试</ShadcnButton></> : "正在计算本命基准盘…"}
      </p>
    ) : subChart === "acg" ? (
      variant ? null : <AcgPanel chart={subChartHost} sourceChart={chart} dateStr={hostParams.date} timeStr={hostParams.time}
        zone={hostParams.zone} lon={hostParams.longitude ?? hostParams.lon} lat={hostParams.latitude ?? hostParams.lat} />
    ) : subChart === "horary" ? (
      null
    ) : subChart === "mundane" ? (
      null
    ) : subChart === "electional" ? (
      null
    ) : subChart === "babylonian" ? (
      null
    ) : subChart === "relocation" ? (
      <AuxiliaryDerivedLabs key="relocation" method="relocation" chart={subChartHost} chartParams={hostParams} sourceChart={chart} />
    ) : subChart === "harmonics" ? (
      <AuxiliaryDerivedLabs key="harmonic" method="harmonic" chart={subChartHost} chartParams={hostParams} sourceChart={chart} />
    ) : subChart === "draconic" ? (
      <AuxiliaryDerivedLabs key="draconic" method="draconic" chart={subChartHost} chartParams={hostParams} sourceChart={chart} />
    ) : subChart === "twelve" || subChart === "thirteen" ? (
      <AuxiliaryDerivedChartPanel key={subChart} method={subChart === "thirteen" ? "chart13" : "chart12"}
        chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate} onOpenMulti={onOpenMulti}
        natalLoading={natalLoading} natalError={natalError} onRetryNatal={() => { setNatalState(null); setNatalRevision(value => value + 1); }} />
    ) : subChart === "transformchart" || subChart === "zodiacsystems" ? (
      subChart === "transformchart" ?
        <TransformChartPanel chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate}
          desktopFill={!!variant} natalLoading={natalLoading} natalError={natalError} onRetryNatal={() => { setNatalState(null); setNatalRevision(value => value + 1); }} /> :
        <ZodiacSystemsPanel chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate}
          desktopFill={!!variant} natalLoading={natalLoading} natalError={natalError} onRetryNatal={() => { setNatalState(null); setNatalRevision(value => value + 1); }} />
    ) : subChart === "quant" ? (
      <div className="aux-quant-legend">
        <span className="aux-quant-legend-title">汉堡量化占星 · 八虚星 (TNP) 能量</span>
        <div className="aux-quant-grid">
          {TNP_LIST.map((t) => (
            <div key={t.id} className="aux-quant-card">
              <div className="aux-quant-card-head">
                <span>{t.symbol} {t.name}</span>
                <span>{t.id}</span>
              </div>
              <div className="aux-quant-card-desc">{t.desc}</div>
            </div>
          ))}
        </div>
        <div className="aux-quant-note">
          八虚星的定义和星位来自量化盘计算结果；星位缺失时不会使用固定数值替代。
        </div>
      </div>
    ) : (
      <div style={{ ...EMPTY_NOTICE_STYLE, alignSelf: "flex-start", maxWidth: 320 }}>
        {AUX_SUB_CHART_STATUS[subChart] ?? "该子页暂无状态说明。"}
      </div>
    );

  const content = (
    <ResultShell
      kind={chart.kind}
      rootClassName="auxiliary-suite"
      className={variant ? "auxiliary-suite--routed" : undefined}
      style={{ display: "flex", flexDirection: "column", gap: subChart === "horary" || subChart === "dice" || subChart === "electional" || subChart === "mundane" || subChart === "babylonian" || (variant && subChart === "acg") ? 0 : 16 }}
      tools={subChart === "horary" || subChart === "dice" || subChart === "electional" || subChart === "mundane" || subChart === "babylonian" || (variant && subChart === "acg") || ["relocation", "harmonics", "draconic", "thirteen", "twelve", "transformchart", "zodiacsystems"].includes(subChart) || showWorkspace ? false : { kind: chart.kind }}
      state={{ empty: !chart, emptyText: notFetched("辅助盘（德国汉堡／复合盘）计算结果") }}
    >
      {/* Top Bar with 4 Advanced Astrology Tool Tabs */}
      {variant && (quantVisited || subChart === "quant") && <section className="aux-subchart-stage aux-subchart-stage--quant" hidden={subChart !== "quant"}>
        <XQTabs aria-label="量化盘视图" activeKey={topTab} animated
          onChange={key => selectTopTab(key as TopAuxToolTab)}
          items={[
            { key: "midpoints", label: "行星中点", children: midpointVisited || (subChart === "quant" && topTab === "midpoints") ?
              <AuxiliaryMidpointPanel key={`midpoints:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
                desktopFill natalLoading={natalLoading} natalError={natalError} active={subChart === "quant" && topTab === "midpoints"} /> : null },
            { key: "dial90", label: "90°中点盘", children: dialVisited || (subChart === "quant" && topTab === "dial90") ?
              <UranianDialPanel key={`dial:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
                desktopFill loading={natalLoading} error={natalError} active={subChart === "quant" && topTab === "dial90"} /> : null },
            { key: "ephemeris", label: "图形星历", children: ephemerisVisited || (subChart === "quant" && topTab === "ephemeris") ?
              <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label="图形星历图表">
                {ephemerisContent}
              </section> : null },
            ...(allowSixHouses ? [{ key: "sixhouses", label: "六宫框", children:
              sixVisited || (subChart === "quant" && topTab === "sixhouses") ?
                <AuxiliarySixHousePanel desktopFill natal={subChartHost} params={hostParams} active={subChart === "quant" && topTab === "sixhouses"} /> : null }] : []),
          ]} />
      </section>}
      {!variant && showWorkspace ? (
      <div className="aux-main-layout">
        {topTab === "midpoints" ? (
          <AuxiliaryMidpointPanel key={`midpoints:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
            natalLoading={natalLoading} natalError={natalError} />
        ) : topTab === "dial90" ? (
          <UranianDialPanel key={`dial:${auxParamsKey}`} natal={subChartHost} quant={r} params={hostParams}
            loading={natalLoading} error={natalError} />
        ) : <>
        {/* Center Main Stage Area */}
        <div
          className={`aux-center-stage${topTab === "ephemeris" ? " aux-center-stage--ephemeris" : ""}`}
          style={{
            background: "var(--card-bg)",
            border: "1px solid var(--border-gold, rgba(212, 175, 55, 0.3))",
            borderRadius: 8,
            padding: 16,
            minHeight: 480,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {topTab === "ephemeris" && (
            <div style={{ width: "100%" }}>
              {/* 图形星历必须使用与量化转盘相同的真实本命盘；量化结果本身没有 chart.objects。 */}
              {!hostHasNatalChart && !currentNatal?.chart ? (
                <p role={natalError ? "alert" : "status"}>
                  {natalError ? `本命基准盘计算失败：${natalError}` : natalLoading ? "正在计算本命基准盘…" : "缺少真实本命盘，无法绘制参考线。"}
                </p>
              ) : (
                <UranianGraphicEphemeris chart={subChartHost.result} hostParams={hostParams} />
              )}
            </div>
          )}

          {topTab === "sixhouses" && sixHouses && (
            <section className="aux-six-house-layout" aria-label="六宫框">
              <aside className="aux-six-house-controls">
                <ShadcnNativeSelect unstyled aria-label="六宫框选择" value={sixFrame} onChange={event => setSixFrame(event.target.value as SixHouseFrameKey)}>
                  {SIX_HOUSE_FRAMES.map(item => <option key={item.key} value={item.key} disabled={!sixHouses.frames[item.key]}>
                    {item.label}{sixHouses.frames[item.key] ? "" : "（未取数）"}
                  </option>)}
                </ShadcnNativeSelect>
                <p>{activeSixDef?.desc}</p>
                <XQSwitch className="aux-six-house-switch" size="sm" label="缩略全览（六框小轮）" checked={sixOverview} onChange={setSixOverview} />
                {sixHouseReady && activeSixFrame && <details className="aux-six-house-cusps">
                  <summary>十二宫头真实黄经</summary>
                  {activeSixFrame.cusps.map((cusp, index) => <div key={index}>{index + 1} 宫头：<SixHouseLongitude lon={cusp} /></div>)}
                </details>}
              </aside>
              {natalLoading ? <div role="status" style={EMPTY_NOTICE_STYLE}>正在计算本命盘…</div> :
                natalError ? <div role="alert" style={EMPTY_NOTICE_STYLE}>本命盘计算失败：{natalError}</div> :
                !sixHouses.available ? <div style={EMPTY_NOTICE_STYLE}>{sixHouses.reason ?? "六宫框未取数：缺少真实星盘输入。"}</div> :
                !sixHouseReady ? <div style={EMPTY_NOTICE_STYLE}>六宫框未取数：缺少 {sixMissingAnchors.join("、") || "真实 Asc/MC/东点"}。</div> :
                !activeSixFrame ? <div style={EMPTY_NOTICE_STYLE}>{sixHouses.unavailable[sixFrame] ?? `${activeSixDef?.label ?? "该框"}未取数。`}</div> : <>
                  <div className="aux-six-house-chart">
                    {sixOverview ? <SixHouseOverview result={sixHouses} /> : frameChart ? <AstroWheel onToggleAspectLines={toggleRelativeAspectLines} chartData={frameChart} settings={wheelSettings} ariaLabel={`${activeSixFrame.label}六宫框轮盘`} /> :
                      <SixHouseWheel frame={activeSixFrame} points={sixHouses.points} />}
                  </div>
                  <aside className="aux-six-house-table" aria-label="六宫框落宫表">
                    <div className="aux-six-house-table-title"><strong>{activeSixFrame.label} · 落宫表</strong>
                      <span>{sixHouseRows.length}</span><small>● 角宫</small>
                    </div>
                    <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}}>
                      <thead><tr><th>点</th><th>黄经</th><th>落宫</th></tr></thead>
                      <tbody>{sixHouseRows.map(({ point, house }) => {
                        const angular = house === 1 || house === 4 || house === 7 || house === 10;
                        return <tr key={point.id}>
                          <td><span className="aux-six-house-point">{tnpGlyph(point.id, 14) || <span className="aux-six-house-glyph">{sixHousePointLabel(point)}</span>}{sixHousePointName(point.id)}</span></td>
                          <td><SixHouseLongitude lon={point.lon} /></td>
                          <td><span className={angular ? "aux-six-house-angular" : "aux-six-house-house"} title={angular ? "角宫（1/4/7/10）" : undefined}>{house}</span></td>
                        </tr>;
                      })}</tbody>
                    </SharedTable>
                  </aside>
                </>}
            </section>
          )}

        </div>

        </>}

        {/* Legacy embedding shows the selected sub-chart alongside any tool. */}
        {subChart !== "quant" && subChart !== "dice" && subChart !== "electional" && subChart !== "mundane" && subChart !== "babylonian" &&
          <Suspense fallback={loadingAuxiliaryPanel}>{renderSubChart()}</Suspense>}

      </div>
      ) : subChart !== "quant" && subChart !== "dice" && subChart !== "horary" && subChart !== "electional" && subChart !== "mundane" && subChart !== "babylonian" && subChart !== "acg" && !["relocation", "harmonics", "draconic", "thirteen", "twelve"].includes(subChart) ? (
        <section className="aux-subchart-stage" aria-label={activeSubLabel}>
          {!["relocation", "harmonics", "draconic", "thirteen", "twelve", "transformchart", "zodiacsystems"].includes(subChart) && <header className="aux-subchart-head">
            <span className="aux-subchart-title">{activeSubLabel}</span>
            <span className="aux-subchart-note">辅盘 · 原生结果</span>
          </header>}
          <Suspense fallback={loadingAuxiliaryPanel}>{renderSubChart()}</Suspense>
        </section>
      ) : null}
      {variant && (["thirteen", "twelve"] as const).filter(item => divisionalVisited.includes(item)).map(item => <section key={item} className="aux-subchart-stage aux-subchart-stage--divisional" aria-label={AUX_SUB_CHARTS.find(entry => entry.value === item)?.label} hidden={subChart !== item}>
        <Suspense fallback={loadingAuxiliaryPanel}>
          <AuxiliaryDerivedChartPanel method={item === "thirteen" ? "chart13" : "chart12"}
            desktopFill chart={subChartHost} chartParams={hostParams} sourceChart={chart} onRecalculate={onRecalculate} onOpenMulti={onOpenMulti}
            natalLoading={natalLoading} natalError={natalError} onRetryNatal={() => { setNatalState(null); setNatalRevision(value => value + 1); }} active={subChart === item} />
        </Suspense>
      </section>)}
      {variant && (["relocation", "harmonics", "draconic"] as const).filter(item => labVisited.includes(item)).map(item => <section key={item} className="aux-subchart-stage aux-subchart-stage--lab" aria-label={AUX_SUB_CHARTS.find(entry => entry.value === item)?.label} hidden={subChart !== item}>
        {hostHasNatalChart || currentNatal?.chart ?
          <Suspense fallback={loadingAuxiliaryPanel}>
            <AuxiliaryDerivedLabs desktopFill method={item === "harmonics" ? "harmonic" : item} chart={subChartHost} chartParams={hostParams} sourceChart={chart} active={subChart === item} />
          </Suspense> :
          <p role={natalError ? "alert" : "status"}>{natalError ? <>本命基准盘计算失败：{natalError} <ShadcnButton unstyled type="button" onClick={() => { setNatalState(null); setNatalRevision(value => value + 1); }}>重试</ShadcnButton></> : "正在计算本命基准盘…"}</p>}
      </section>)}
      {variant && acgVisited && <section className="aux-subchart-stage aux-subchart-stage--acg" aria-label="占星地图" hidden={subChart !== "acg"}>
        <Suspense fallback={<p role="status">正在加载地图…</p>}>
          <AcgPanel key={`acg:${auxParamsKey}`} referenceLayout active={subChart === "acg"} chart={subChartHost} sourceChart={chart}
            dateStr={hostParams.date} timeStr={hostParams.time} zone={hostParams.zone}
            lon={hostParams.longitude ?? hostParams.lon} lat={hostParams.latitude ?? hostParams.lat} />
        </Suspense>
      </section>}
      {babylonVisited && <section className="aux-subchart-stage aux-subchart-stage--babylon" aria-label="巴比伦" hidden={subChart !== "babylonian"}>
        <Suspense fallback={loadingAuxiliaryPanel}>
          <BabylonPanel key={`babylon:${auxParamsKey}`} referenceLayout active={subChart === "babylonian"} chart={subChartHost} sourceChart={chart}
            dateStr={hostParams.date} timeStr={hostParams.time} zone={hostParams.zone}
            lon={hostParams.longitude ?? hostParams.lon} lat={hostParams.latitude ?? hostParams.lat} />
        </Suspense>
      </section>}
      {diceVisited && <section className="aux-subchart-stage aux-subchart-stage--dice" aria-label="骰子" hidden={subChart !== "dice"}>
        <Suspense fallback={loadingAuxiliaryPanel}>
          <AuxiliaryDicePanel key={`dice:${auxParamsKey}`} desktopFill={!!variant} params={hostParams} active={subChart === "dice"} />
        </Suspense>
      </section>}
      {horaryVisited && <section className="aux-subchart-stage aux-subchart-stage--horary" aria-label="卜卦盘" hidden={subChart !== "horary"}>
        <Suspense fallback={loadingAuxiliaryPanel}>
          <AuxiliaryHoraryPanel key={`horary:${auxParamsKey}:${JSON.stringify([(chart as any).recordType, (chart as any).settings, (chart as any).name, (chart as any).calculatedAt])}`} params={hostParams} chart={chart} active={subChart === "horary"} />
        </Suspense>
      </section>}
      {mundaneVisited && <section className="aux-subchart-stage aux-subchart-stage--mundane" aria-label="世俗盘" hidden={subChart !== "mundane"}>
        <Suspense fallback={loadingAuxiliaryPanel}>
          <MundanePanel key={`mundane:${auxParamsKey}:${JSON.stringify([(chart as any).recordType, (chart as any).settings, (chart as any).name, (chart as any).calculatedAt])}`} referenceLayout active={subChart === "mundane"} chart={subChartHost} year={Number(String(hostParams.date || "").slice(0, 4)) || undefined}
            zone={hostParams.zone} lon={hostParams.longitude ?? hostParams.lon} lat={hostParams.latitude ?? hostParams.lat} />
        </Suspense>
      </section>}
      {electionVisited && <section className="aux-subchart-stage aux-subchart-stage--election" aria-label="择日盘" hidden={subChart !== "electional"}>
        <Suspense fallback={loadingAuxiliaryPanel}>
          <ElectionPanel key={`election:${auxParamsKey}:${JSON.stringify([(chart as any).recordType, (chart as any).settings, (chart as any).name, (chart as any).calculatedAt])}`} referenceLayout active={subChart === "electional"} chart={subChartHost} dateStr={hostParams.date} timeStr={hostParams.time} zone={hostParams.zone}
            lon={hostParams.longitude ?? hostParams.lon} lat={hostParams.latitude ?? hostParams.lat} />
        </Suspense>
      </section>}
    </ResultShell>
  );
  if (variant) return content;
  return <Tabs unstyled className="min-w-0" value={subChart} orientation={rail.orientation}
    onValueChange={value => { if (typeof value === 'string') setSubChart(value as RightAuxSubChart); }}>
    <TechniqueRailLayout placement={rail.placement} navigation={<TechniqueRail layout={rail}
      value={subChart} label="辅盘技法列表" navigationLabel="辅盘技法导航" pickerLabel="选择辅盘子技法"
      items={AUX_SUB_CHARTS} onSelect={setSubChart} />}>
    <TabsContent unstyled keepMounted value={subChart} className="min-w-0" role={rail.picker ? "region" : "tabpanel"}
      aria-label={rail.picker ? activeSubLabel : undefined}>
      <Tabs unstyled value={topTab} onValueChange={value => { if (typeof value === 'string') selectTopTab(value as TopAuxToolTab); }}>
        <TechniqueTabList value={topTab} label="辅盘工具"
          items={TOP_AUX_TABS.filter(tab => tab.id !== 'sixhouses' || showSixHouses)
            .map(tab => ({ value: tab.id, label: tab.label }))} />
        <TabsContent unstyled keepMounted value={topTab}>{content}</TabsContent>
      </Tabs>
    </TabsContent>
    </TechniqueRailLayout>
  </Tabs>;
}
