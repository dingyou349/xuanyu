import { ZODIAC_SIGNS } from "./astro/astroConstants";
import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { object, literal } from "../utils/resultValue";
import { RelativeComparePanel, type RelativeCompareExport } from "./relative/RelativeComparePanel";
import { RelativeTimeSpacePanel } from "./relative/RelativeTimeSpacePanel";
import { RelativeMarksPanel } from "./relative/RelativeMarksPanel";
import { RelativeScorePanel } from "./relative/RelativeScorePanel";
import { RelativeAshtakootaPanel } from "./relative/RelativeAshtakootaPanel";
import { RelativeCompositePanel } from "./relative/RelativeCompositePanel";
import type { ReferenceWheelSettings } from "./relative/ReferenceSingleWheel";
import { RelativeInfluencePanel } from "./relative/RelativeInfluencePanel";
import { RelativeDerivedSinglePanels } from "./relative/RelativeDerivedSinglePanels";
import { RelativeInspectorTarget } from "./relative/RelativeInspector";
import { DualTabs, resolveRelativePartners, sanitizeText } from "./relative/relativePanelCommon";
import { relativeComparisonOptions } from "../platform/relative/relativeMobile";
import { AstroDualWheel } from "./AstroDualWheel";
import type { ThemeId } from "../theme";
import { ResultShell } from "./result-shell/ResultShell";
import { ResultToolbar } from "./result-shell/ResultToolbar";
import { ResponsiveWorkbench } from "../components/workbench/ResponsiveWorkbench";
import { Tabs, TabsContent } from "../components/ui/tabs";
import { TechniqueRail, TechniqueRailLayout, useTechniqueRail } from "../components/workbench/TechniqueRail";
import { menuById, workbenchTabs } from "../design/workbench";
import { useCompactViewport } from "../pages/home/useCompactViewport";
import { RelativeSettingsSidebar, useRelativeWorkbenchSettings, type RelativeSidebarSection, type RelativeSidebarSections } from "./relative/RelativeSettingsSidebar";
import { readStoredCollapseState } from "../components/xq-ui/XQSideSection";
import type { AstroInfoDeckTab } from "./deck/astroDeckConstants";
import type { EgyptPanelState } from "./astroEgypt/AstroEgyptDecanPanel";

export interface SynastryBoardProps {
  chart: {
    name?: string;
    result?: unknown;
    params?: {
      options?: Record<string, unknown>;
    };
  };
  theme?: ThemeId;
  /** Active relationship mode selected by the workbench tab bar. */
  variant?: string;
}

export type SynastrySubMode =
  | "synastry" // 比较盘
  | "composite" // 组合盘
  | "davison" // 影响盘（保留旧模式键）
  | "midpoint" // 时空中点盘
  | "marks" // 马克尼斯盘 (马克思盘)
  | "scoring" // 关系量化
  | "ashtakoota"; // 八重合

const PLANET_NAMES: Record<string, string> = {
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
  MC: "中天",
  Node: "北交点",
  Chiron: "凯龙星",
};

const PLANET_GLYPHS: Record<string, string> = {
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
  Node: "☊",
  Chiron: "⚷",
};

const RELATIVE_SUBTECHNIQUES = workbenchTabs(menuById("relativechart")).map(({ variant, label }) => ({
  value: variant as SynastrySubMode,
  label: variant === "marks" ? "马克尼斯盘" : label,
}));
const RELATIVE_MODES = RELATIVE_SUBTECHNIQUES.map(({ value }) => value);
const RELATIVE_MODE_TITLES: Record<SynastrySubMode, string> = {
  synastry: "比较盘", composite: "组合盘", davison: "影响盘", midpoint: "时空中点盘", marks: "马克斯盘", scoring: "关系量化", ashtakoota: "八重合",
};

export function SynastryBoard(props: SynastryBoardProps) {
  const relativeSettings = useRelativeWorkbenchSettings(props.chart);
  return <SynastryBoardContent {...props} relativeSettings={relativeSettings} />;
}

export function SynastryBoardContent({ chart, theme, variant, relativeSettings, onOpenSingle, onRecalculatePair, natalPending, mobilePairSelector }: SynastryBoardProps & {
  relativeSettings: ReturnType<typeof useRelativeWorkbenchSettings>;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
  onRecalculatePair?: () => void;
  /** The legacy entry retains navigation and settings while both natal charts are recomputed. */
  natalPending?: { error?: string } | null;
  mobilePairSelector?: React.ReactNode;
}) {
  const phone = useCompactViewport("(max-width: 767px)");
  const rail = useTechniqueRail(RELATIVE_SUBTECHNIQUES.length);
  const configuredChart = useMemo(() => ({ ...chart, params: relativeSettings.params }), [chart, relativeSettings.params]);
  const wheelSettings: ReferenceWheelSettings = { values: relativeSettings.values, onTermsSaved: table =>
    relativeSettings.patch({ termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night }) };
  const r = object(chart.result);
  const innerChart = object(r.inner);
  const outerChart = object(r.outer);

  const [subMode, setSubMode] = useState<SynastrySubMode>(
    variant && RELATIVE_MODES.includes(variant as SynastrySubMode)
      ? (variant as SynastrySubMode)
      : "synastry",
  );

  useEffect(() => {
    if (variant && RELATIVE_MODES.includes(variant as SynastrySubMode)) {
      setSubMode(variant as SynastrySubMode);
    }
  }, [variant]);
  const activeMode = variant && RELATIVE_MODES.includes(variant as SynastrySubMode) ? variant as SynastrySubMode : subMode;
  const [sideByMode, setSideByMode] = useState<{ davison: "A" | "B"; marks: "A" | "B" }>({ davison: "A", marks: "A" });
  const activeSide = activeMode === "davison" || activeMode === "marks" ? sideByMode[activeMode] : "A";
  const pair = resolveRelativePartners({ chart: configuredChart });
  const personNames: [string, string] = [pair?.a.name || chart.name || "星盘A", pair?.b.name || "星盘B"];
  const paneKey = `${activeMode}:${activeSide}`;
  const [inspectorTarget] = useState<HTMLElement | null>(() =>
    typeof document === "undefined" ? null : document.createElement("div"));
  const [detailsState, setDetailsState] = useState<{ key: string; available: boolean } | null>(null);
  const reportDetails = useCallback((available: boolean) => setDetailsState(previous =>
    previous?.key === paneKey && previous.available === available ? previous : { key: paneKey, available }), [paneKey]);
  const inspectorByPane = useRef<Partial<Record<string, AstroInfoDeckTab>>>({});
  const egyptByPane = useRef<Partial<Record<string, EgyptPanelState>>>({});
  const inspectorProps = {
    initialTab: inspectorByPane.current[paneKey] ?? "info" as AstroInfoDeckTab,
    onTabChange: (tab: AstroInfoDeckTab) => { inspectorByPane.current[paneKey] = tab; },
    initialEgyptState: egyptByPane.current[paneKey],
    onEgyptStateChange: (state: EgyptPanelState) => { egyptByPane.current[paneKey] = state; },
  };
  const changeSide = (side: "A" | "B") => {
    if (activeMode === "davison" || activeMode === "marks")
      setSideByMode(previous => ({ ...previous, [activeMode]: side }));
  };
  // The reference retains each visited pane, while newly opened panes read the
  // last saved global section state. Keep that distinction across mode changes.
  const sidebarByMode = useRef<Partial<Record<string, RelativeSidebarSections>>>({});
  const [, refreshSidebar] = useState(0);
  if (["composite", "davison", "midpoint", "marks"].includes(activeMode) && !sidebarByMode.current[paneKey]) {
    sidebarByMode.current[paneKey] = {
      system: readStoredCollapseState("astro.input.system") ?? true,
      style: readStoredCollapseState("astro.style") ?? true,
      display: readStoredCollapseState("astro.quick") ?? true,
    };
  }
  const changeSection = (section: RelativeSidebarSection, open: boolean) => {
    const previous = sidebarByMode.current[paneKey];
    if (!previous) return;
    sidebarByMode.current[paneKey] = { ...previous, [section]: open };
    refreshSidebar(value => value + 1);
  };
  const [activePartnerTab, setActivePartnerTab] = useState<"A" | "B">("A");
  const [partnerAName, setPartnerAName] = useState(pair?.a.name || "星盘A (内盘)");
  const [partnerBName, setPartnerBName] = useState(pair?.b.name || "星盘B (外盘)");
  const [comparisonExport, setComparisonExport] = useState<RelativeCompareExport | null>(null);
  const onComparisonExport = useCallback((value: RelativeCompareExport | null) => setComparisonExport(value), []);
  useEffect(() => {
    setPartnerAName(pair?.a.name || "星盘A (内盘)");
    setPartnerBName(pair?.b.name || "星盘B (外盘)");
  }, [pair?.a.name, pair?.b.name]);

  // Extract planet positions for Inner & Outer
  const extractPositions = (c: Record<string, unknown>) => {
    const list = Array.isArray(c.positions)
      ? c.positions
      : Array.isArray(object(c.chart).objects)
        ? (c.chart as Record<string, unknown>).objects as unknown[]
        : [];
    return list.map(item=>{
      const p=object(item);
      const id=typeof p.id==="string"?p.id:"";
      const lon=typeof p.lon==="number"&&Number.isFinite(p.lon)?p.lon:NaN;
      const sign=String(p.sign||(
        Number.isFinite(lon)?ZODIAC_SIGNS[Math.floor(((lon%360)+360)%360/30)]?.zh:""));
      return {id,lon,sign};
    }).filter(p=>p.id&&Number.isFinite(p.lon));
  };

  // Extract house cusps for Inner & Outer
  const extractHouses = (c: Record<string, unknown>) => {
    const list = Array.isArray(c.houses)
      ? c.houses
      : Array.isArray(object(c.chart).houses)
        ? (c.chart as Record<string, unknown>).houses as unknown[]
        : [];
    return list
      .map((item) => {
        const h = object(item);
        const id = typeof h.id === "string" ? h.id : "";
        const lon = typeof h.lon === "number" && Number.isFinite(h.lon) ? h.lon : NaN;
        return { id, lon };
      })
      .filter((h) => h.id && Number.isFinite(h.lon));
  };

  // Empty original chart is not a permit to substitute the old hard-coded
  // example Sun/Moon positions or an arbitrary 45-degree displaced partner.
  const posA=useMemo(()=>extractPositions(innerChart),[innerChart]);
  const posB=useMemo(()=>extractPositions(outerChart),[outerChart]);
  const housesA=useMemo(()=>extractHouses(innerChart),[innerChart]);
  const housesB=useMemo(()=>extractHouses(outerChart),[outerChart]);

  // Calculate cross-aspects between A and B
  const crossAspects = useMemo(() => {
    const aspects: Array<{
      pA: string;
      pB: string;
      degA: number;
      degB: number;
      orb: number;
      aspect: string;
      symbol: string;
      nature: "harmonic" | "tense" | "neutral";
    }> = [];

    const aspectDefs = [
      { deg: 0, name: "合相", sym: "☌", nature: "neutral" as const, maxOrb: 8 },
      { deg: 60, name: "六合", sym: "⚹", nature: "harmonic" as const, maxOrb: 5 },
      { deg: 90, name: "刑相", sym: "□", nature: "tense" as const, maxOrb: 7 },
      { deg: 120, name: "拱相", sym: "△", nature: "harmonic" as const, maxOrb: 8 },
      { deg: 180, name: "冲相", sym: "☍", nature: "tense" as const, maxOrb: 8 },
    ];

    posA.forEach((a) => {
      posB.forEach((b) => {
        let delta = Math.abs(a.lon - b.lon);
        if (delta > 180) delta = 360 - delta;
        for (const def of aspectDefs) {
          const orb = Math.abs(delta - def.deg);
          if (orb <= def.maxOrb) {
            aspects.push({
              pA: a.id,
              pB: b.id,
              degA: a.lon,
              degB: b.lon,
              orb: Math.round(orb * 10) / 10,
              aspect: def.name,
              symbol: def.sym,
              nature: def.nature,
            });
            break;
          }
        }
      });
    });

    return aspects.sort((x, y) => x.orb - y.orb);
  }, [posA, posB]);

  const comparisonKey = JSON.stringify({ pair, advanced: relativeComparisonOptions(configuredChart.params) });
  const comparisonText = !natalPending && !relativeSettings.error && comparisonExport?.key === comparisonKey &&
    comparisonExport.nameA === sanitizeText(partnerAName) && comparisonExport.nameB === sanitizeText(partnerBName)
    ? comparisonExport.text : "";
  const legacyComparisonText = activeMode === "synastry" && posA.length && posB.length ? [
    "【双盘比较】",
    `[${partnerAName}]`, ...posA.map(p => `${PLANET_NAMES[p.id] || p.id}：${p.sign} ${p.lon}°`),
    `[${partnerBName}]`, ...posB.map(p => `${PLANET_NAMES[p.id] || p.id}：${p.sign} ${p.lon}°`),
    "[交叉相位]", ...(crossAspects.length ? crossAspects.map(a =>
      `${PLANET_NAMES[a.pA] || a.pA} ${a.aspect} ${PLANET_NAMES[a.pB] || a.pB} · 容许度 ${a.orb}°`) : ["无接触"]),
  ].join("\n") : "";

  // Windows relationship-scoring formula is not independently ported or verified.
  // Do not retain the prior arbitrary 70/65/45-point heuristic.

  // Dual wheel rendering coordinates
  const R_OUTER_SIGNS = 180;
  const R_OUTER_PLANETS = 150;
  const R_DIVIDER = 130;
  const R_INNER_PLANETS = 105;
  const R_CENTER = 70;

  const legacyHeader = (
      <div
        className="synastry-header-bar"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "12px 16px",
          background: "var(--bg-surface-elevated)",
          border: "1px solid var(--border-gold, rgba(212, 175, 55, 0.3))",
          borderRadius: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>星盘A:</span>
            <ShadcnInput unstyled
              type="text"
              value={partnerAName}
              onChange={(e) => setPartnerAName(e.target.value)}
              style={{
                background: "var(--bg-input, rgba(0,0,0,0.3))",
                border: "1px solid var(--border-subtle)",
                borderRadius: 4,
                color: "var(--text-primary)",
                padding: "4px 8px",
                fontSize: 13,
                width: 140,
              }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>星盘B:</span>
            <ShadcnInput unstyled
              type="text"
              value={partnerBName}
              onChange={(e) => setPartnerBName(e.target.value)}
              style={{
                background: "var(--bg-input, rgba(0,0,0,0.3))",
                border: "1px solid var(--border-subtle)",
                borderRadius: 4,
                color: "var(--text-primary)",
                padding: "4px 8px",
                fontSize: 13,
                width: 140,
              }}
            />
          </div>
        </div>

      </div>

  );

  // Direct embeds own their navigation; routed workbenches use TechniquePage's root.
  const withModeNavigation = (content: React.ReactNode) => variant ? content : (
    <Tabs unstyled className="min-w-0" value={activeMode} orientation={rail.orientation}
      onValueChange={value => { if (typeof value === 'string') setSubMode(value as SynastrySubMode); }}>
      <TechniqueRailLayout placement={rail.placement} navigation={<TechniqueRail layout={rail}
        value={activeMode} label="合盘技法列表" pickerLabel="选择合盘子技法" items={RELATIVE_SUBTECHNIQUES} onSelect={setSubMode} />}>
        <TabsContent unstyled keepMounted value={activeMode} role={rail.picker ? "region" : "tabpanel"}
          aria-label={rail.picker ? RELATIVE_MODE_TITLES[activeMode] : undefined}>{content}</TabsContent>
      </TechniqueRailLayout>
    </Tabs>
  );

  const natalPendingMessage = natalPending
    ? natalPending.error ? <p role="alert">{natalPending.error}</p> : <p role="status">正在独立重排双方真实本命星盘…</p>
    : null;
  const fallbackSettings = variant ? mobilePairSelector : legacyHeader;
  const phoneFallback = (message: React.ReactNode) => <ResponsiveWorkbench title={RELATIVE_MODE_TITLES[activeMode]}
    className="relative-empty-workbench" settings={fallbackSettings} showSettings={Boolean(fallbackSettings)}
    stage={message} details={null} showDetails={false} />;
  if (activeMode === "ashtakoota") return withModeNavigation(
    <ResultShell kind="synastry" rootClassName="synastry-suite" tools={false}>
      {!variant && !phone && legacyHeader}
      <RelativeAshtakootaPanel chart={configuredChart} mobileSettings={variant ? mobilePairSelector : legacyHeader} />
    </ResultShell>
  );
  if ((posA.length === 0 || posB.length === 0) && !natalPending) {
    const message = <p role="status">缺少双方真实出生星盘，不能用固定行星或随意黄经偏移展示合盘。</p>;
    return phone && fallbackSettings ? phoneFallback(message) : message;
  }
  // A complete pair must always recalculate from the current shared settings.
  // Older saved results without birth details still use their recorded positions below.
  if (activeMode === "synastry" && (variant || pair)) return withModeNavigation(
    <ResultShell kind="synastry" rootClassName="synastry-suite" tools={variant || phone ? false : { kind: "synastry", conclusionText: comparisonText }}>
      {!variant && (!phone || natalPending || relativeSettings.error) && legacyHeader}
      {natalPending || relativeSettings.error ? (phone ? phoneFallback(natalPendingMessage || <p role="alert">{relativeSettings.error}</p>) : natalPendingMessage || <p role="alert">{relativeSettings.error}</p>) : <RelativeComparePanel chart={configuredChart} referenceLayout theme={theme}
        displayNames={variant ? undefined : [partnerAName, partnerBName]} onExportChange={variant ? undefined : onComparisonExport}
        mobileSettings={variant ? mobilePairSelector : <>{legacyHeader}<ResultToolbar kind="synastry" conclusionText={comparisonText} /></>} />}
    </ResultShell>
  );
  if (activeMode === "composite" || activeMode === "davison" || activeMode === "midpoint" || activeMode === "marks") return withModeNavigation(
    <ResultShell kind="synastry" rootClassName="synastry-suite" tools={false}>
      {!variant && !phone && legacyHeader}
      <RelativeInspectorTarget.Provider value={{ target: phone ? inspectorTarget : null, onAvailable: reportDetails }}>
      <ResponsiveWorkbench desktopColumns="split" preserveStage
        title={RELATIVE_MODE_TITLES[activeMode]}
        className="relative-single-workbench" overlayClassName="relative-single-mobile-overlay"
        showDetails={detailsState?.key === paneKey && detailsState.available}
        beforeSettings={(activeMode === "davison" || activeMode === "marks") && <DualTabs labels={personNames} active={activeSide} onChange={changeSide} reference />}
        settings={<>{mobilePairSelector}{!variant && phone && legacyHeader}<RelativeSettingsSidebar values={relativeSettings.values} patch={relativeSettings.patch}
          recalculate={onRecalculatePair || relativeSettings.recalculate}
          onOpenSingle={onOpenSingle ? () => onOpenSingle({
            ...relativeSettings.values,
            // The relationship requests intentionally omit orbs; the single
            // natal chart must still inherit the selected preset and table.
            ...(relativeSettings.params.userAyanT0 !== undefined ? { userAyanT0: relativeSettings.params.userAyanT0 } : {}),
            ...(relativeSettings.params.userAyanDeg !== undefined ? { userAyanDeg: relativeSettings.params.userAyanDeg } : {}),
          }) : undefined}
          sections={sidebarByMode.current[paneKey]} onSectionChange={changeSection} /></>}
        stage={<div className="relative-single-content">
          {natalPending ? natalPendingMessage : relativeSettings.error ? <p role="alert">{relativeSettings.error}</p> : activeMode === "composite"
            ? <RelativeCompositePanel chart={configuredChart} theme={theme} recalculateNonce={relativeSettings.generation} wheelSettings={wheelSettings} {...inspectorProps} />
            : activeMode === "davison"
              ? <RelativeInfluencePanel chart={configuredChart} theme={theme} recalculateNonce={relativeSettings.generation} wheelSettings={wheelSettings} side={activeSide} onSideChange={changeSide} showTabs={false} {...inspectorProps} fetchOnChange />
              : <RelativeDerivedSinglePanels chart={configuredChart} mode={activeMode === "midpoint" ? "timespace" : "marks"} theme={theme} recalculateNonce={relativeSettings.generation} wheelSettings={wheelSettings} side={activeSide} onSideChange={changeSide} showTabs={false} {...inspectorProps} />}
        </div>}
        details={phone ? <div ref={(node) => {
          if (node && inspectorTarget && inspectorTarget.parentNode !== node) node.appendChild(inspectorTarget);
        }} /> : null}
      />
      </RelativeInspectorTarget.Provider>
    </ResultShell>
  );
  if (activeMode === "scoring") return withModeNavigation(
    <ResultShell kind="synastry" rootClassName="synastry-suite" tools={variant || phone ? false : { kind: "synastry", conclusionText: legacyComparisonText }}>
      {!variant && !phone && legacyHeader}
      {natalPending ? (phone ? phoneFallback(natalPendingMessage) : natalPendingMessage) : <RelativeScorePanel chart={configuredChart} referenceLayout
        mobileSettings={variant ? mobilePairSelector : <>{legacyHeader}<ResultToolbar kind="synastry" conclusionText={legacyComparisonText} /></>} />}
    </ResultShell>
  );
  if (natalPending) return withModeNavigation(<ResultShell kind="synastry" rootClassName="synastry-suite" tools={{ kind: "synastry" }}>
    {legacyHeader}{natalPendingMessage}
  </ResultShell>);
  return withModeNavigation(
    <ResultShell
      kind="synastry"
      rootClassName="synastry-suite"
      style={{ display: "flex", flexDirection: "column", gap: 16 }}
      tools={{ kind: "synastry", conclusionText: legacyComparisonText }}
    >
      {legacyHeader}

      {/* Main Dual Layout: Wheel on Left, Data/Aspects/Scores on Right */}
      <div
        className="synastry-main-grid"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
          gap: 16,
          alignItems: "start",
        }}
      >
        {/* Left Wheel Container */}
        <div
          className="synastry-wheel-card"
          style={{
            background: "var(--bg-surface-elevated)",
            border: "1px solid var(--border-gold, rgba(212, 175, 55, 0.3))",
            borderRadius: 8,
            padding: 16,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: "bold", color: "var(--gold-primary)" }}>
              {subMode === "synastry" && "双盘合轴外环对照 (内:A / 外:B)"}
              {subMode === "midpoint" && "时空中点推进盘"}
              {subMode === "marks" && "马克思心理印记盘 (Marks)"}
              {subMode === "scoring" && "综合关系契合度六维量化模型"}
            </span>
            <span style={{ fontSize: 11, color: "#64748b" }}>
              {subMode === "synastry" ? "双圈交互模式" : "综合星图模式"}
            </span>
          </div>

          {subMode !== "synastry" && relativeSettings.error ? (
            <p role="alert">{relativeSettings.error}</p>
          ) : subMode === "midpoint" ? (
            <div style={{ width: "100%" }}>
              <RelativeTimeSpacePanel chart={configuredChart} />
            </div>
          ) : subMode === "marks" ? (
            <div style={{ width: "100%" }}>
              <RelativeMarksPanel chart={configuredChart} />
            </div>
          ) : subMode === "scoring" ? (
            <div style={{ width: "100%" }}>
              <RelativeScorePanel chart={configuredChart} />
            </div>
          ) : (
            <div style={{ width: "100%", maxWidth: 640 }}>
              <AstroDualWheel
                innerPoints={posA}
                outerPoints={posB}
                innerHouses={housesA}
                outerHouses={housesB}
                innerLabel={partnerAName}
                outerLabel={partnerBName}
                crossAspects={crossAspects}
                theme={theme}
                ariaLabel="合盘星图轮盘"
              />
            </div>
          )}
        </div>

        {/* Right Info & Aspects Panel */}
        <div
          className="synastry-info-card"
          style={{
            background: "var(--bg-surface-elevated)",
            border: "1px solid var(--border-gold, rgba(212, 175, 55, 0.3))",
            borderRadius: 8,
            padding: 16,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {/* Tabs: 星盘A vs 星盘B vs 相位列表 */}
          <div style={{ display: "flex", borderBottom: "1px solid var(--border-subtle)", paddingBottom: 8, gap: 12 }}>
            <ShadcnButton unstyled
              type="button"
              onClick={() => setActivePartnerTab("A")}
              style={{
                background: "none",
                border: "none",
                borderBottom: activePartnerTab === "A" ? "2px solid #f59e0b" : "none",
                color: activePartnerTab === "A" ? "#f59e0b" : "var(--text-secondary)",
                fontWeight: activePartnerTab === "A" ? "bold" : "normal",
                padding: "4px 8px",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              星盘A 行星列表
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              onClick={() => setActivePartnerTab("B")}
              style={{
                background: "none",
                border: "none",
                borderBottom: activePartnerTab === "B" ? "2px solid var(--starlight-cyan)" : "none",
                color: activePartnerTab === "B" ? "var(--starlight-cyan)" : "var(--text-secondary)",
                fontWeight: activePartnerTab === "B" ? "bold" : "normal",
                padding: "4px 8px",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              星盘B 行星列表
            </ShadcnButton>
          </div>

          {/* Planet Positions Table */}
          
            <SharedTable density="compact" containerProps={{"style":{ maxHeight: 180, overflowY: "auto" }}} style={{width: "100%"}}>
              <thead>
                <tr style={{color: "var(--text-tertiary)", textAlign: "left"}}>
                  <th >星体</th>
                  <th >星座</th>
                  <th >黄经度数</th>
                </tr>
              </thead>
              <tbody>
                {(activePartnerTab === "A" ? posA : posB).map((p, idx) => (
                  <tr key={idx} >
                    <td style={{color: activePartnerTab === "A" ? "#f59e0b" : "var(--starlight-cyan)", fontWeight: "bold"}}>
                      {PLANET_GLYPHS[p.id] || ""} {PLANET_NAMES[p.id] || p.id}
                    </td>
                    <td style={{color: "var(--text-primary)"}}>{p.sign}</td>
                    <td style={{color: "var(--text-secondary)"}}>
                      {Math.floor(p.lon % 30)}°{Math.floor(((p.lon % 30) % 1) * 60)}'
                    </td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          

          {/* Cross Aspects Table Header */}
          <div style={{ marginTop: 8, borderTop: "1px solid var(--border-subtle)", paddingTop: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ fontSize: 13, fontWeight: "bold", color: "var(--gold-primary)" }}>
                双盘交叉相位 ({crossAspects.length} 组)
              </span>
              <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>按容许度由小到大排列</span>
            </div>

            
              <SharedTable density="compact" containerProps={{"style":{ maxHeight: 200, overflowY: "auto" }}} style={{width: "100%"}}>
                <thead>
                  <tr style={{color: "var(--text-tertiary)", textAlign: "left"}}>
                    <th >A星体</th>
                    <th >相位</th>
                    <th >B星体</th>
                    <th >容许度</th>
                  </tr>
                </thead>
                <tbody>
                  {crossAspects.map((asp, idx) => {
                    const badgeColor =
                      asp.nature === "harmonic"
                        ? "var(--starlight-cyan)"
                        : asp.nature === "tense"
                          ? "#ef4444"
                          : "#eab308";
                    return (
                      <tr key={idx} >
                        <td style={{color: "#f59e0b"}}>
                          {PLANET_NAMES[asp.pA] || asp.pA}
                        </td>
                        <td >
                          <span
                            style={{
                              color: badgeColor,
                              border: `1px solid ${badgeColor}`,
                              borderRadius: 3,
                              padding: "1px 4px",
                              fontSize: 10,
                            }}
                          >
                            {asp.symbol} {asp.aspect}
                          </span>
                        </td>
                        <td style={{color: "var(--starlight-cyan)"}}>
                          {PLANET_NAMES[asp.pB] || asp.pB}
                        </td>
                        <td style={{color: "var(--text-secondary)"}}>
                          {asp.orb}°
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </SharedTable>
            
          </div>
        </div>
      </div>
    </ResultShell>
  );
}
