import type {IndiaChartRequestCache} from './platform/india/indiaChartRequests';
import type { Chart, ResultProvenance, ModuleDefinition } from "./types";
import React, { useState, useEffect, useMemo } from "react";
import { ThemeId } from "./theme";
import { PC_RENDERER_UNAVAILABLE } from "./archive/types";
import { DEFAULT_ASTRO_SETTINGS, getInitialVisibleStars, type AstroSettings } from "./renderers/AstroSettingsSidebar";
import {DISPLAY_PLANETS,DISPLAY_ASPECTS,DISPLAY_ANGLE_LINES,DISPLAY_TERMS,DISPLAY_PLANET_DEGREES,DISPLAY_SU27,DISPLAY_SU28_TEXT,DISPLAY_ANGULAR_TRIAD,DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,DISPLAY_GLYPH_ONLY,useChartDisplayMask} from "./renderers/astroSettings/chartDisplayStore";
import {useRingStyle,useWheelArt} from "./renderers/astroSettings/wheelArtStore";
import { ResultCoordsDock } from "./components/result/ResultCoordsDock";
import { ResultShell } from "./renderers/result-shell/ResultShell";
import { notFetched } from "./renderers/degradeCopy";
import { restoreBaZiChartOptions } from "./renderers/baziSettings/baziChartRestore";
import {
  type BaZiOpt,
  loadSavedBaZiOpt,
} from "./renderers/BaZiSettingsSidebar";
import { CosmicEssenceBar } from "./components/result/CosmicEssenceBar";
import { useCompactViewport } from "./pages/home/useCompactViewport";
import type { RelativeOrbSettings } from "./platform/relative/relativeOrbSession";
import { TechniqueQuickFunctionsProvider } from "./components/result/TechniqueQuickFunctions";
import {
  astroResultWorkspace,
  baZiResultWorkspace,
  moduleResultsWorkspace,
  qiZhengResultWorkspace,
  tarotResultWorkspace,
  vedicResultWorkspace,
  ziWeiResultWorkspace,
} from "./resultWorkspaceLoaders";

const ModuleResults = moduleResultsWorkspace.Component;
const ZiWeiStudio = ziWeiResultWorkspace.Component;
const AstroResultStudio = astroResultWorkspace.Component;
const BaZiResultSection = baZiResultWorkspace.Component;
const QiZhengStudio = qiZhengResultWorkspace.Component;
const VedicStudio = vedicResultWorkspace.Component;
const TarotSpreadBoard = tarotResultWorkspace.Component;

export function getPresetPromptForChart(chart: Chart): string {
  switch (chart.kind) {
    case "bazi":
      return "请结合我当前这个四柱八字命盘，用通俗易懂的大白话帮我全面解读：我的五行格局与核心性格天赋；一生搞钱财运走势与最适合发展的行业；命中正缘伴侣的大致特征与婚恋窗口期；以及我最需要注意规避的雷区和开运调理建议。";
    case "astrology":
      return "请用大白话帮我解读当前这个本命星盘：我的太阳、月亮与上升星座特质是如何相互影响的？命盘中第十宫事业与第七宫感情有什么关键指引？近期有什么值得注意的星象行运？";
    case "ziwei":
      return "请用通俗大白话帮我详批这个紫微斗数命盘：命宫与身宫主星的格局特质是什么？官禄宫与财帛宫代表了怎样的财富机运？未来几年运势有什么关键转折？";
    case "tarot":
      return "请结合当前抽出的塔罗牌阵，用通俗温暖的大白话为我解读：这几张牌给我的核心现状指引是什么？牌面预示了什么发展趋势？我当下最该采取的行动是什么？";
    case "qimen":
      return "请用大白话解读当前奇门遁甲格局：值符、值使落宫吉凶如何？眼前所谋之事成算几何？有什么化解或趋吉避凶的建议？";
    case "guazhan":
      return "请用通俗大白话帮我解读此卦：世应生克与动爻吉凶如何？所问之事的大致走向与当下对策是什么？";
    default:
      return "请结合我当前排盘数据，用通俗易懂的大白话帮我深入研判核心格局、天赋机运与近期的行动建议。";
  }
}

// Re-export OptionInput for backwards compatibility (e.g. if anything imported OptionInput from ResultPanel)
export { OptionInput } from "./components/moduleForm/ModuleOptions";

const names: Record<string, string> = {
  Sun: "太阳",
  Moon: "月亮",
  Mercury: "水星",
  Venus: "金星",
  Mars: "火星",
  Jupiter: "木星",
  Saturn: "土星",
  Uranus: "天王星",
  Neptune: "海王星",
  Pluto: "冥王星",
  Asc: "上升",
  MC: "天顶",
};

const planetSymbols: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mercury: "☿",
  Venus: "♀",
  Mars: "♂",
  Jupiter: "♃",
  Saturn: "♄",
  Uranus: "♅",
  Neptune: "♆",
  Pluto: "♇",
  Asc: "AC",
  MC: "MC",
};

function entries(value: unknown): [string, any][] {
  return value && typeof value === "object" ? Object.entries(value) : [];
}

function angle(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (value && typeof value === "object") {
    const v = value as any;
    for (const key of ["longitude", "lon", "lng", "degree"])
      if (typeof v[key] === "number" && Number.isFinite(v[key])) return v[key];
  }
  return null;
}

function displaySettings(mask:number){
  return {
    showPlanets:!!(mask&DISPLAY_PLANETS),
    showAspectLines:!!(mask&DISPLAY_ASPECTS),
    showAngles:!!(mask&DISPLAY_ANGLE_LINES),
    showBounds:!!(mask&DISPLAY_TERMS),
    showDegrees:!!(mask&DISPLAY_PLANET_DEGREES)&&!(mask&DISPLAY_GLYPH_ONLY),
    showSu28Text:!!(mask&DISPLAY_SU28_TEXT),
    showSu27:!!(mask&DISPLAY_SU27),
    showAngularTriad:!!(mask&DISPLAY_ANGULAR_TRIAD),
    showCenterHours:!!(mask&DISPLAY_CENTER_HOURS),
    showCenterRamc:!!(mask&DISPLAY_CENTER_RAMC),
  };
}

export interface ResultPanelProps {
  chart: Chart;
  onSave: () => void;
  onLoad?: () => void;
  provenance?: ResultProvenance;
  isWide?: boolean;
  onToggleWide?: () => void;
  onEditCoordinates?: () => void;
  module?: ModuleDefinition;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  calculating?: boolean;
  indiaChartRequests?: IndiaChartRequestCache;
  onRecalculateCancel?: () => void;
  onSanshiOptionsChange?: (sourceChart: Chart, options: Record<string, string | number | boolean>) => void;
  onSanshiWorkspaceChange?: (sourceChart: Chart, params: Record<string, string | number>) => void;
  onSanshiSnapshotChange?: (sourceChart: Chart, snapshot: string) => void;
  onTaiyiWorkspaceChange?: (sourceChart: Chart, current: Chart) => void;
  onLiuyaoWorkspaceChange?: (sourceChart: Chart, params: Chart["params"]) => void;
  onLiuyaoSaveParams?: (sourceChart: Chart, params: Chart["params"] | null) => void;
  onTarotWorkspaceChange?: (sourceChart: Chart, result: Record<string, unknown> | null) => void;
  onLingqiWorkspaceChange?: (sourceChart: Chart, workspace: import("./renderers/LingQiJingBoard").LingQiWorkspace | null) => void;
  resultViewIdentity?: number;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
  onOpenMulti?: (settings?: RelativeOrbSettings) => void;
  onOpenDirection?: (technique?: string) => void;
  theme?: ThemeId;
  activeProfile?: any;
  onOpenAi?: (presetPrompt?: string) => void;
  /** Active sub-technique chosen by the workbench tab bar. */
  variant?: string;
  onSelectCalendarView?: (view: string) => void;
  workspaceView?: import("./design/techniqueMenu").QuantifiedView;
}

export function ResultPanel(props: ResultPanelProps) {
  return <TechniqueQuickFunctionsProvider kind={props.chart.kind} onSave={props.onSave} onLoad={props.onLoad}
    onOpenAi={props.onOpenAi} calculating={props.calculating}>
    <ResultPanelContent {...props} />
  </TechniqueQuickFunctionsProvider>;
}

function ResultPanelContent({
  chart,
  onSave,
  provenance,
  isWide,
  onToggleWide,
  module,
  onRecalculate,
  calculating,
  indiaChartRequests,
  onRecalculateCancel,
  onSanshiOptionsChange,
  onSanshiWorkspaceChange,
  onSanshiSnapshotChange,
  onTaiyiWorkspaceChange,
  onLiuyaoWorkspaceChange,
  onLiuyaoSaveParams,
  onTarotWorkspaceChange,
  onLingqiWorkspaceChange,
  resultViewIdentity,
  onOpenSingle,
  onOpenMulti,
  onOpenDirection,
  onOpenAi,
  theme = "ink",
  activeProfile,
  variant,
  onSelectCalendarView,
  workspaceView,
}: ResultPanelProps) {
  const phone = useCompactViewport("(max-width: 767px)");
  const [showCoordEditor, setShowCoordEditor] = useState(false);
  const [showMobileSettingsDrawer, setShowMobileSettingsDrawer] = useState(false);
  const [showMobileBaziDrawer, setShowMobileBaziDrawer] = useState(false);
  const [showMobileQiZhengDrawer, setShowMobileQiZhengDrawer] = useState(false);
  const [showMobileVedicDrawer, setShowMobileVedicDrawer] = useState(false);
  const [showMobileQiMenDrawer, setShowMobileQiMenDrawer] = useState(false);
  const [showMobileZiWeiDrawer, setShowMobileZiWeiDrawer] = useState(false);
  const [editDate, setEditDate] = useState(chart.params?.date || "");
  const [editTime, setEditTime] = useState(chart.params?.time || "");
  const [editZone, setEditZone] = useState(chart.params?.zone || "+08:00");
  const [editLat, setEditLat] = useState(chart.params?.latitude ?? 39.9);
  const [editLon, setEditLon] = useState(chart.params?.longitude ?? 116.4);
  const [editGender, setEditGender] = useState(chart.params?.gender || "male");
  const [editName, setEditName] = useState(chart.name || "");
  const displayMask=useChartDisplayMask();
  const wheelArt=useWheelArt();
  const ringStyle=useRingStyle();
  const settingsFromChart = (): Partial<AstroSettings> => {
    if (chart.kind !== "astrology") return {};
    const raw = chart.params as Record<string, any>;
    const params = { ...(raw.options && typeof raw.options === "object" ? raw.options : {}), ...raw };
    // A chart that omits a classical value uses the backend default. Do not
    // carry the previous chart's non-default setting into this one.
    const out: Record<string, unknown> = {
      hsys: DEFAULT_ASTRO_SETTINGS.hsys, zodiacal: DEFAULT_ASTRO_SETTINGS.zodiacal,
      siderealAyanamsa: DEFAULT_ASTRO_SETTINGS.siderealAyanamsa,
      userAyanT0: undefined, userAyanDeg: undefined,
      termsVariant: DEFAULT_ASTRO_SETTINGS.termsVariant, triplicity: DEFAULT_ASTRO_SETTINGS.triplicity,
      customTermsDay: undefined, customTermsNight: undefined,
      orbs: null, orbScale: null,
      lotReversal: DEFAULT_ASTRO_SETTINGS.lotReversal, sectBuffer: DEFAULT_ASTRO_SETTINGS.sectBuffer,
      lotsDocReverse: DEFAULT_ASTRO_SETTINGS.lotsDocReverse, aspectModel: DEFAULT_ASTRO_SETTINGS.aspectModel,
    };
    for (const key of ["hsys", "zodiacal", "userAyanT0", "userAyanDeg", "termsVariant", "lotReversal", "lotsDocReverse"]) {
      if (typeof params[key] === "number" && Number.isFinite(params[key])) out[key] = params[key];
    }
    for (const key of ["siderealAyanamsa", "triplicity", "sectBuffer"]) {
      if (typeof params[key] === "string" && params[key]) out[key] = params[key];
    }
    if (Array.isArray(params.customTermsDay)) out.customTermsDay = params.customTermsDay;
    if (Array.isArray(params.customTermsNight) || params.customTermsNight === null) out.customTermsNight = params.customTermsNight;
    if (params.orbs && typeof params.orbs === "object" && !Array.isArray(params.orbs)) out.orbs = params.orbs;
    if (typeof params.orbScale === "number" && Number.isFinite(params.orbScale)) out.orbScale = params.orbScale;
    if (["whole", "degree", "custom"].includes(params.aspectModel)) out.aspectModel = params.aspectModel;
    return out as Partial<AstroSettings>;
  };
  const [astroSettings, setAstroSettings] = useState<AstroSettings>(()=>({...DEFAULT_ASTRO_SETTINGS,visibleStars:getInitialVisibleStars(),wheelStyle:wheelArt,ringStyle,...displaySettings(displayMask),...settingsFromChart()}));

  useEffect(()=>{if(chart.kind === "astrology") setAstroSettings(prev=>({...prev,...settingsFromChart()}));},[chart]);
  useEffect(()=>{setAstroSettings(prev=>({...prev,...displaySettings(displayMask)}));},[displayMask]);
  useEffect(()=>{setAstroSettings(prev=>({...prev,wheelStyle:wheelArt}));},[wheelArt]);
  useEffect(()=>{setAstroSettings(prev=>({...prev,ringStyle}));},[ringStyle]);
  useEffect(()=>{
    const update=()=>setAstroSettings(prev=>({...prev,visibleStars:getInitialVisibleStars()}));
    window.addEventListener('storage',update);window.addEventListener('horosa:astro-visible-stars-changed',update);
    return()=>{window.removeEventListener('storage',update);window.removeEventListener('horosa:astro-visible-stars-changed',update);};
  },[]);

  useEffect(() => {
    setEditDate(chart.params?.date || "");
    setEditTime(chart.params?.time || "");
    setEditZone(chart.params?.zone || "+08:00");
    setEditLat(chart.params?.latitude ?? 39.9);
    setEditLon(chart.params?.longitude ?? 116.4);
    setEditGender(chart.params?.gender || "male");
    setEditName(chart.name || "");
  }, [chart]);

  // Defensive runtime boundary: no tagged bundle reaches normalized extraction or raw display.
  if (Object.prototype.hasOwnProperty.call(chart, "calculationFormat"))
    return <p role="alert">{PC_RENDERER_UNAVAILABLE}</p>;

  const r = chart.result as any;
  const candidates = r?.chart?.objects || r?.planets || {};
  const allObjects = entries(candidates)
    .map(([key, value]) => ({
      name: value?.id || value?.name || key,
      longitude: angle(value),
      house: value?.house,
      sign: value?.sign,
      movedir: value?.movedir,
    }))
    .filter((p) => p.longitude !== null);
  const planets = allObjects.filter((p) => names[p.name]);
  const shown = planets.length > 0 ? planets : allObjects;
  const baziData = r?.bazi || r;
  const columns = baziData?.fourColumns;
  const ziweiChart = r?.chart || r;
  const houses = ziweiChart?.houses || r?.houses || [];

  const [baziChartStyle, setBaziChartStyle] = useState<"fine" | "simple" | "ancient">(() => {
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem("baziChartStyle") : null;
      if (saved === "simple" || saved === "ancient" || saved === "fine") return saved;
    } catch {}
    // 原版 BaZi.js：未保存过盘式时默认「简盘」。
    return "simple";
  });

  const [baziOpt, setBaziOpt] = useState<BaZiOpt>(() =>
    restoreBaZiChartOptions(chart.kind === "bazi" ? chart.params : undefined, loadSavedBaZiOpt()));
  const baziSavedParamsSignature = chart.kind==="bazi" ? JSON.stringify(chart.params||{}) : "";
  useEffect(()=>{
    if(chart.kind==="bazi"){
      setBaziOpt(restoreBaZiChartOptions(chart.params,loadSavedBaZiOpt()));
    }
  },[baziSavedParamsSignature,chart.kind]);

  // Dynamic Astrological Workspace Dimensions
  const [windowDim, setWindowDim] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1440,
    h: typeof window !== "undefined" ? window.innerHeight : 900,
  }));

  useEffect(() => {
    const handleResize = () => {
      setWindowDim({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const astroWorkspaceDims = useMemo(() => {
    const vh = windowDim.h;
    // 在排盘结果页下自适应铺满全窗口高度（顶栏与元数据条约占用 130px）
    const vertReserve = 130;
    const panelHeight = Math.max(540, vh - vertReserve);
    const wheelSize = Math.max(460, Math.round(panelHeight - 56));

    return {
      wheelSize,
      panelHeight,
      wheelWidth: wheelSize + 20,
    };
  }, [windowDim.w, windowDim.h]);

  if (chart.kind === "qizhengkin" || chart.kind === "qizheng") {
    return (
      <ResultShell
        kind="qizhengkin"
        variant="fullscreen"
        className="qizheng-fullscreen-card"
        theme={theme}
        badge="七政四余 · 果老星宗"
        title={chart.name || activeProfile?.name || "命主"}
        state={{ empty: !r, emptyText: notFetched("七政四余果老星宗盘面结果") }}
      >
        <QiZhengStudio
          chart={chart}
          result={r}
          onRecalculate={onRecalculate}
          onRecalculateCancel={onRecalculateCancel}
          showMobileDrawer={showMobileQiZhengDrawer}
          setShowMobileDrawer={setShowMobileQiZhengDrawer}
        />
      </ResultShell>
    );
  }

  if (chart.kind === "india" || chart.kind === "vedic" || chart.kind === "jyotish") {
    return (
      <ResultShell
        kind="india"
        variant="fullscreen"
        className="vedic-fullscreen-card"
        theme={theme}
        badge="印度吠陀 · Jyotish"
        title={chart.name || activeProfile?.name || "命主"}
        state={{ empty: !r, emptyText: notFetched("印度吠陀 Jyotish 盘面结果") }}
      >
        <VedicStudio
          chart={chart}
          result={r}
          onRecalculate={onRecalculate}
          loading={calculating}
          indiaChartRequests={indiaChartRequests}
          showMobileDrawer={showMobileVedicDrawer}
          setShowMobileDrawer={setShowMobileVedicDrawer}
        />
      </ResultShell>
    );
  }

  if (chart.kind === "tarot") {
    return (
      <section className="card result tarot-fullscreen-card" data-theme={theme}>
        <TarotSpreadBoard key={resultViewIdentity} chart={chart} onUpdate={value => onTarotWorkspaceChange?.(chart, value)} onSaveCase={onSave} />
      </section>
    );
  }

  const handleQuickNow = () => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const hh = String(now.getHours()).padStart(2, "0");
    const min = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");
    const nextDate = `${yyyy}-${mm}-${dd}`;
    const nextTime = `${hh}:${min}:${ss}`;
    setEditDate(nextDate);
    setEditTime(nextTime);
    if (onRecalculate) {
      onRecalculate({ date: nextDate, time: nextTime });
    }
  };

  return (
    <section
      className={`card result ${chart.kind === "bazi" ? "is-studio-card bazi-studio-card" : ""} ${chart.kind === "qimen" ? "is-studio-card dunjia-studio-card" : ""} ${chart.kind === "ziwei" ? "is-studio-card ziwei-studio-card" : ""} ${["germany", "synastry"].includes(chart.kind) ? "is-aux-relative-workbench" : ""}`}
      data-theme={theme}
    >
      {/* 结果页顶部「命盘顶舱」已移除：案主名字与切换档案上移到面板顶栏（PanelFrame），
          开源致谢同移顶栏；AI 导师卡、时空参数、即时/微调时空/各技法设置入口与宽幅画布
          按钮随该区块一并去掉（2026-10-26 用户确认）。 */}

      <ResultCoordsDock
        showCoordEditor={showCoordEditor}
        setShowCoordEditor={setShowCoordEditor}
        editName={editName}
        setEditName={setEditName}
        editDate={editDate}
        setEditDate={setEditDate}
        editTime={editTime}
        setEditTime={setEditTime}
        editZone={editZone}
        setEditZone={setEditZone}
        editLat={editLat}
        setEditLat={setEditLat}
        editLon={editLon}
        setEditLon={setEditLon}
        editGender={editGender}
        setEditGender={setEditGender}
        onRecalculate={onRecalculate}
      />

      <div role="region" aria-label="结构化结果" className="result-structured-stage">
        {chart.kind === "astrology" && shown.length > 0 ? (
          <AstroResultStudio
            chart={chart}
            astroSettings={astroSettings}
            setAstroSettings={setAstroSettings}
            showMobileSettingsDrawer={showMobileSettingsDrawer}
            setShowMobileSettingsDrawer={setShowMobileSettingsDrawer}
            onRecalculate={onRecalculate}
            calculating={calculating}
            onOpenMulti={onOpenMulti}
            onOpenDirection={onOpenDirection}
            onOpenAi={onOpenAi}
            astroWorkspaceDims={astroWorkspaceDims}
            shown={shown}
            planetSymbols={planetSymbols}
            names={names}
            detailsHeader={phone ? <CosmicEssenceBar chart={chart} /> : undefined}
          />
        ) : null}

        {chart.kind === "bazi" && columns && (
          <BaZiResultSection
            baziResult={baziData}
            techniqueResult={chart.techniqueResult}
            columns={columns}
            chartName={chart.name}
            chartParams={chart.params}
            baziChartStyle={baziChartStyle}
            setBaziChartStyle={setBaziChartStyle}
            baziOpt={baziOpt}
            setBaziOpt={setBaziOpt}
            showMobileSettingsDrawer={showMobileBaziDrawer}
            setShowMobileSettingsDrawer={setShowMobileBaziDrawer}
            onRecalculate={onRecalculate}
          />
        )}

        {chart.kind === "ziwei" && (
          <ZiWeiStudio
            chart={chart}
            result={r}
            onRecalculate={onRecalculate}
            showMobileDrawer={showMobileZiWeiDrawer}
            setShowMobileDrawer={setShowMobileZiWeiDrawer}
          />
        )}

        {(chart.kind === "qizhengkin" || chart.kind === "qizheng") && (
          <QiZhengStudio
            chart={chart}
            result={r}
            onRecalculate={onRecalculate}
            onRecalculateCancel={onRecalculateCancel}
            showMobileDrawer={showMobileQiZhengDrawer}
            setShowMobileDrawer={setShowMobileQiZhengDrawer}
          />
        )}

        {chart.kind !== "astrology" && chart.kind !== "bazi" && chart.kind !== "ziwei" && chart.kind !== "qizhengkin" && chart.kind !== "qizheng" && chart.kind !== "india" && chart.kind !== "tarot" && (
          <ModuleResults
            key={chart.kind === "zeri" ? resultViewIdentity : undefined}
            chart={chart}
            resultViewIdentity={resultViewIdentity}
            onSanshiOptionsChange={onSanshiOptionsChange}
            onSanshiWorkspaceChange={onSanshiWorkspaceChange}
            onSanshiSnapshotChange={onSanshiSnapshotChange}
            onTaiyiWorkspaceChange={onTaiyiWorkspaceChange}
            onLiuyaoWorkspaceChange={onLiuyaoWorkspaceChange}
            onLiuyaoSaveParams={onLiuyaoSaveParams}
            onLingqiWorkspaceChange={onLingqiWorkspaceChange}
            theme={chart.kind === "planetarium" ? theme : undefined}
            onRecalculate={onRecalculate}
            calculating={calculating}
            onOpenSingle={onOpenSingle}
            onOpenMulti={onOpenMulti}
            onSave={onSave}
            showMobileDrawer={showMobileQiMenDrawer}
            setShowMobileDrawer={setShowMobileQiMenDrawer}
            variant={variant}
            onSelectCalendarView={onSelectCalendarView}
            workspaceView={workspaceView}
          />
        )}
      </div>

    </section>
  );
}
