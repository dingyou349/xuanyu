import "@/styles/modules/relative/relative-studio.css";
import "@/styles/modules/relative/relative-cards.css";
import "@/styles/modules/relative/relative-apple-hig.css";
import "@/styles/modules/relative/relative-ios27.css";
import { MobileSheetScopeProvider } from "../../components/shared/MobileSheetScope";
import { formatRelativeBodyName, pickCoreCrossAspects } from "./relativeCoreAspectLabels";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import type { ChartAnchorRef } from "../../ai/provenanceContracts";
import { pulseAnchorElement, useChartAnchorFocus } from "../../components/workbench/useChartAnchorFocus";
import { object } from "../../utils/resultValue";
import { RelativeComparePanel, type RelativeCompareExport } from "./RelativeComparePanel";
import { RelativeScorePanel } from "./RelativeScorePanel";
import { RelativeAshtakootaPanel } from "./RelativeAshtakootaPanel";
import { RelativeCompositePanel } from "./RelativeCompositePanel";
import type { ReferenceWheelSettings } from "./ReferenceSingleWheel";
import { RelativeInfluencePanel } from "./RelativeInfluencePanel";
import { RelativeDerivedSinglePanels } from "./RelativeDerivedSinglePanels";
import { resolveRelativePartners, sanitizeText, type RelativeStudioRenderSlots } from "./relativePanelCommon";
import { relativeComparisonOptions } from "../../platform/relative/relativeMobile";
import { ResultToolbar } from "../result-shell/ResultToolbar";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { Tabs, TabsContent } from "../../components/ui/tabs";
import { TechniqueRail, TechniqueRailLayout, useTechniqueRail } from "../../components/workbench/TechniqueRail";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { AshtakootaSettingsSidebar } from "./AshtakootaSettingsSidebar";
import {
  RelativeSettingsSidebar,
  useRelativeWorkbenchSettings,
  type RelativeSidebarSection,
  type RelativeSidebarSections,
} from "./RelativeSettingsSidebar";
import { readStoredCollapseState } from "../../components/workbench/SidebarSection";
import type { AstroInfoDeckTab } from "../deck/astroDeckConstants";
import type { EgyptPanelState } from "../astroEgypt/AstroEgyptDecanPanel";
import {
  RELATIVE_MODES,
  RELATIVE_MODE_SUBTAB,
  RELATIVE_MODE_TITLES,
  RELATIVE_SUBTECHNIQUES,
  WHEELED_MODES,
  buildLegacyComparisonText,
  computeCrossAspects,
  extractHouses,
  extractPositions,
  type SynastryBoardProps,
  type SynastrySubMode,
} from "./synastryBoardModel";
import { buildSynastryLegacySlots } from "./SynastryLegacyFallback";
import { SynastryCoreAspectsStrip, SynastryStudioWorkspace } from "./SynastryStudioFrame";

export type { SynastryBoardProps, SynastrySubMode };

export function SynastryBoard(props: SynastryBoardProps) {
  const relativeSettings = useRelativeWorkbenchSettings(props.chart);
  return <SynastryBoardContent {...props} relativeSettings={relativeSettings} />;
}

export function SynastryBoardContent({
  chart,
  theme,
  variant,
  relativeSettings,
  onOpenSingle,
  onRecalculatePair,
  natalPending,
  mobilePairSelector,
  compactPairSelector,
  fullPairSelector,
}: SynastryBoardProps & {
  relativeSettings: ReturnType<typeof useRelativeWorkbenchSettings>;
  onOpenSingle?: (settings: Record<string, unknown>) => void;
  onRecalculatePair?: () => void;
  natalPending?: { error?: string } | null;
  mobilePairSelector?: React.ReactNode;
  compactPairSelector?: React.ReactNode;
  fullPairSelector?: React.ReactNode;
}) {
  const phone = useCompactViewport("(max-width: 767px)");
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar, isWideDesktop } = useStudioPreferences("relative");
  const isProMode = viewMode === "pro";
  const canPinSidebar = !phone && (isProMode || isWideDesktop);
  const showPinnedSidebar = canPinSidebar && pinnedSidebar;

  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const settingsTriggerRef = useRef<HTMLElement | null>(null);

  const [selectedCrossPair, setSelectedCrossPair] = useState<[string, string] | null>(null);
  const [hoveredCrossPair, setHoveredCrossPair] = useState<[string, string] | null>(null);
  const activeCrossPair = hoveredCrossPair ?? selectedCrossPair;
  const rail = useTechniqueRail(RELATIVE_SUBTECHNIQUES.length);

  const configuredChart = useMemo(() => ({ ...chart, params: relativeSettings.params }), [chart, relativeSettings.params]);
  const wheelSettings: ReferenceWheelSettings = {
    values: relativeSettings.values,
    onTermsSaved: (table) => relativeSettings.patch({ termsVariant: 4, customTermsDay: table.day, customTermsNight: table.night }),
  };

  const r = object(chart.result);
  const innerChart = object(r.inner);
  const outerChart = object(r.outer);

  const [subMode, setSubMode] = useState<SynastrySubMode>(
    variant && RELATIVE_MODES.includes(variant as SynastrySubMode) ? (variant as SynastrySubMode) : "synastry",
  );
  useEffect(() => {
    if (variant && RELATIVE_MODES.includes(variant as SynastrySubMode)) {
      setSubMode(variant as SynastrySubMode);
    }
  }, [variant]);

  const activeMode = variant && RELATIVE_MODES.includes(variant as SynastrySubMode) ? (variant as SynastrySubMode) : subMode;
  const modeTitle = RELATIVE_MODE_TITLES[activeMode];
  const isWheeledMode = WHEELED_MODES.has(activeMode);

  const [sideByMode, setSideByMode] = useState<{ davison: "A" | "B"; marks: "A" | "B" }>({ davison: "A", marks: "A" });
  const activeSide = activeMode === "davison" || activeMode === "marks" ? sideByMode[activeMode] : "A";
  const pair = resolveRelativePartners({ chart: configuredChart });
  const personNames: [string, string] = [pair?.a.name || chart.name || "星盘A", pair?.b.name || "星盘B"];
  const paneKey = `${activeMode}:${activeSide}`;

  const inspectorByPane = useRef<Partial<Record<string, AstroInfoDeckTab>>>({});
  const egyptByPane = useRef<Partial<Record<string, EgyptPanelState>>>({});
  const inspectorProps = {
    initialTab: inspectorByPane.current[paneKey] ?? ("info" as AstroInfoDeckTab),
    onTabChange: (tab: AstroInfoDeckTab) => { inspectorByPane.current[paneKey] = tab; },
    initialEgyptState: egyptByPane.current[paneKey],
    onEgyptStateChange: (state: EgyptPanelState) => { egyptByPane.current[paneKey] = state; },
  };
  const changeSide = (side: "A" | "B") => {
    if (activeMode === "davison" || activeMode === "marks") {
      setSideByMode((previous) => ({ ...previous, [activeMode]: side }));
    }
  };

  const sidebarByMode = useRef<Partial<Record<string, RelativeSidebarSections>>>({});
  const [, refreshSidebar] = useState(0);
  if (!sidebarByMode.current[paneKey]) {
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
    refreshSidebar((value) => value + 1);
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

  const posA = useMemo(() => extractPositions(innerChart), [innerChart]);
  const posB = useMemo(() => extractPositions(outerChart), [outerChart]);
  const housesA = useMemo(() => extractHouses(innerChart), [innerChart]);
  const housesB = useMemo(() => extractHouses(outerChart), [outerChart]);
  const crossAspects = useMemo(() => computeCrossAspects(posA, posB), [posA, posB]);

  const comparisonKey = JSON.stringify({ pair, advanced: relativeComparisonOptions(configuredChart.params) });
  const comparisonText =
    !natalPending && !relativeSettings.error &&
    comparisonExport?.key === comparisonKey &&
    comparisonExport.nameA === sanitizeText(partnerAName) &&
    comparisonExport.nameB === sanitizeText(partnerBName)
      ? comparisonExport.text : "";

  const legacyComparisonText = activeMode === "synastry" && posA.length && posB.length
    ? buildLegacyComparisonText(partnerAName, partnerBName, posA, posB, crossAspects) : "";

  useChartAnchorFocus(
    ["relative", "relativechart", "synastry", "Comp", "Composite", "Synastry", "TimeSpace", "Marks", "Score", "Ashtakoota"],
    (anchor) => {
      const subtabMatch = (Object.entries(RELATIVE_MODE_SUBTAB) as Array<[SynastrySubMode, string]>).find(
        ([modeKey, sub]) => sub === anchor.subtabId || modeKey === anchor.entityKey || sub === anchor.entityKey,
      );
      if (subtabMatch && !variant) setSubMode(subtabMatch[0]);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = document.querySelector(".relative-studio-stage-inner, .relative-studio-host");
          pulseAnchorElement(el);
        });
      });
    },
  );

  const askRelationPrompt = useCallback((customPrompt?: string) => {
    const prompt = customPrompt ||
      `请用通俗易懂的语言解读「${personNames[0]}」与「${personNames[1]}」的${modeTitle}：重点分析双方的情感默契、互动牵引与相处磨合建议。`;
    const anchorRef: ChartAnchorRef = {
      kind: "synastry", menuId: "relativechart", subtabId: RELATIVE_MODE_SUBTAB[activeMode],
      techniqueKey: "relative", entityType: "technique", entityKey: RELATIVE_MODE_SUBTAB[activeMode],
      label: `${modeTitle} · ${personNames[0]} × ${personNames[1]}`, highlightText: modeTitle,
    };
    dispatchOracleAsk({
      label: `${modeTitle} · ${personNames[0]} × ${personNames[1]}`, prompt, technique: "relative",
      anchor: `${personNames[0]}×${personNames[1]}`, ...({ anchorRef, chart: configuredChart } as object),
    });
  }, [modeTitle, personNames, activeMode, configuredChart]);

  const askCrossAspect = useCallback((asp: { pA: string; pB: string; aspect: string; orb: number }) => {
    const nameA = formatRelativeBodyName(asp.pA);
    const nameB = formatRelativeBodyName(asp.pB);
    const labelText = `${personNames[0]} ${nameA} ${asp.aspect} ${personNames[1]} ${nameB}`;
    const anchorRef: ChartAnchorRef = {
      kind: "synastry", menuId: "relativechart", subtabId: "Comp", techniqueKey: "relative",
      entityType: "aspect", entityKey: `${asp.pA}-${asp.pB}`,
      label: `合盘相位 · ${labelText}`, highlightText: `${nameA}${asp.aspect}${nameB}`,
    };
    const prompt = [
      `请结合「${personNames[0]}」与「${personNames[1]}」的合盘双盘（${modeTitle}）上下文，`,
      `深度解析跨盘核心相位：【${personNames[0]}的${nameA} ${asp.aspect} ${personNames[1]}的${nameB}】（容许度 ${asp.orb}°）。`,
      `请说明该相位在情感吸引、心理投射、沟通摩擦与长期关系中的实际表现和相处建议。`,
    ].join("");
    dispatchOracleAsk({
      label: `合盘相位 · ${nameA}${asp.aspect}${nameB}`, prompt, technique: "relative",
      anchor: labelText, ...({ anchorRef, chart: configuredChart } as object),
    });
  }, [personNames, modeTitle, configuredChart]);

  const coreAspectsList = useMemo(() => pickCoreCrossAspects(crossAspects, 4), [crossAspects]);
  const coreCrossAspectsStrip = (
    <SynastryCoreAspectsStrip activeMode={activeMode} coreAspectsList={coreAspectsList} personNames={personNames} askCrossAspect={askCrossAspect} />
  );

  const resolvedFullPairSelector = fullPairSelector ?? mobilePairSelector;
  const legacyNameInputs = (
    <div className="relative-legacy-names" role="group" aria-label="双盘自定义名称">
      <label className="relative-legacy-name-field">
        <span className="relative-pair-badge is-a">A</span>
        <ShadcnInput unstyled type="text" aria-label="星盘A名称" value={partnerAName}
          onChange={(e) => setPartnerAName(e.target.value)} className="relative-legacy-name-input" />
      </label>
      <label className="relative-legacy-name-field">
        <span className="relative-pair-badge is-b">B</span>
        <ShadcnInput unstyled type="text" aria-label="星盘B名称" value={partnerBName}
          onChange={(e) => setPartnerBName(e.target.value)} className="relative-legacy-name-input" />
      </label>
    </div>
  );

  const settingsSidebarNode = activeMode === "ashtakoota" ? (
    <AshtakootaSettingsSidebar
      siderealAyanamsa={relativeSettings.values.siderealAyanamsa}
      onChangeAyanamsa={(siderealAyanamsa) => relativeSettings.patch({ zodiacal: 1, siderealAyanamsa })}
      onRecalculate={onRecalculatePair || relativeSettings.recalculate}
    />
  ) : (
    <RelativeSettingsSidebar
      values={relativeSettings.values}
      patch={relativeSettings.patch}
      recalculate={onRecalculatePair || relativeSettings.recalculate}
      hideWheelStyle={activeMode === "scoring"}
      onOpenSingle={onOpenSingle ? () => onOpenSingle({
        ...relativeSettings.values,
        ...(relativeSettings.params.userAyanT0 !== undefined ? { userAyanT0: relativeSettings.params.userAyanT0 } : {}),
        ...(relativeSettings.params.userAyanDeg !== undefined ? { userAyanDeg: relativeSettings.params.userAyanDeg } : {}),
      }) : undefined}
      sections={sidebarByMode.current[paneKey]}
      onSectionChange={changeSection}
    />
  );

  const desktopSettingsContent = <div className="relative-studio-settings-stack">{settingsSidebarNode}</div>;
  const mobileSettingsContent = (
    <div className="relative-studio-settings-stack">
      {resolvedFullPairSelector}
      {!resolvedFullPairSelector && !variant && legacyNameInputs}
      {settingsSidebarNode}
      {!variant && activeMode === "synastry" && comparisonText && <ResultToolbar kind="synastry" conclusionText={comparisonText} />}
    </div>
  );

  const partnerReadoutPill = (
    <div className="relative-command-pair-pill" aria-label="当前合盘双方">
      <span className="relative-pair-badge is-a" aria-hidden="true">A</span>
      <span className="relative-command-pair-name">{personNames[0]}</span>
      <span className="relative-command-pair-x" aria-hidden="true">×</span>
      <span className="relative-pair-badge is-b" aria-hidden="true">B</span>
      <span className="relative-command-pair-name">{personNames[1]}</span>
    </div>
  );

  const withEmbeddedModeRail = (content: React.ReactNode) => (
    <MobileSheetScopeProvider minimalWorkbenchSheet nativeMobileSelect>
      {variant ? (
        <div className="relative-studio-host">{content}</div>
      ) : (
        <div className="relative-studio-host">
          <Tabs unstyled className="relative-studio-tabs-root min-w-0" value={activeMode} orientation={rail.orientation}
            onValueChange={(value) => { if (typeof value === "string") setSubMode(value as SynastrySubMode); }}>
            <TechniqueRailLayout
              placement={rail.placement}
              navigation={
                <TechniqueRail layout={rail} value={activeMode} label="合盘技法列表" pickerLabel="选择合盘子技法"
                  items={RELATIVE_SUBTECHNIQUES} onSelect={setSubMode} />
              }
            >
              <TabsContent unstyled keepMounted value={activeMode} className="relative-studio-tab-panel"
                role={rail.picker ? "region" : "tabpanel"} aria-label={rail.picker ? modeTitle : undefined}>
                {content}
              </TabsContent>
            </TechniqueRailLayout>
          </Tabs>
        </div>
      )}
    </MobileSheetScopeProvider>
  );

  const renderStudioWorkspace = (slots: RelativeStudioRenderSlots) => (
    <SynastryStudioWorkspace
      slots={slots} phone={phone} variant={variant} activeMode={activeMode} modeTitle={modeTitle}
      isWheeledMode={isWheeledMode} viewMode={viewMode} setViewMode={setViewMode}
      canPinSidebar={canPinSidebar} showPinnedSidebar={showPinnedSidebar} togglePinnedSidebar={togglePinnedSidebar}
      settingsDrawerOpen={settingsDrawerOpen} setSettingsDrawerOpen={setSettingsDrawerOpen}
      settingsTriggerRef={settingsTriggerRef} mobileSettingsOpen={mobileSettingsOpen}
      setMobileSettingsOpen={setMobileSettingsOpen} mobileDetailsOpen={mobileDetailsOpen}
      setMobileDetailsOpen={setMobileDetailsOpen} compactPairSelector={compactPairSelector}
      legacyNameInputs={legacyNameInputs} partnerReadoutPill={partnerReadoutPill}
      desktopSettingsContent={desktopSettingsContent} mobileSettingsContent={mobileSettingsContent}
      coreCrossAspectsStrip={coreCrossAspectsStrip} comparisonText={comparisonText}
      legacyComparisonText={legacyComparisonText} askRelationPrompt={askRelationPrompt}
    />
  );

  const natalPendingMessage = natalPending ? (
    natalPending.error
      ? <p role="alert" className="relative-studio-alert">{natalPending.error}</p>
      : <p role="status" className="relative-studio-status">正在独立重排双方真实本命星盘…</p>
  ) : null;

  const fallbackSettings = variant ? resolvedFullPairSelector : legacyNameInputs;
  const phoneFallback = (message: React.ReactNode) => (
    <ResponsiveWorkbench title={modeTitle} className="relative-empty-workbench" settings={fallbackSettings}
      showSettings={Boolean(fallbackSettings)} stage={message} details={null} showDetails={false} />
  );

  const sharedStudioProps = {
    renderStudio: renderStudioWorkspace, viewMode,
    onSwitchPro: () => setViewMode("pro"), onAskPrompt: askRelationPrompt,
    onOpenMobileDetails: () => setMobileDetailsOpen(true),
  };

  if (activeMode === "ashtakoota") {
    return withEmbeddedModeRail(<RelativeAshtakootaPanel chart={configuredChart} {...sharedStudioProps} />);
  }
  if ((posA.length === 0 || posB.length === 0) && !natalPending) {
    const message = <p role="status">缺少双方真实出生星盘，不能用固定行星或随意黄经偏移展示合盘。</p>;
    return phone && fallbackSettings ? phoneFallback(message) : message;
  }
  if (natalPending || relativeSettings.error) {
    const notice = natalPendingMessage || <p role="alert" className="relative-studio-alert">{relativeSettings.error}</p>;
    return withEmbeddedModeRail(renderStudioWorkspace({ stage: <div className="relative-studio-empty-stage">{notice}</div>, deck: null, hasResult: false }));
  }
  if (activeMode === "synastry" && (variant || pair)) {
    return withEmbeddedModeRail(
      <RelativeComparePanel chart={configuredChart} referenceLayout theme={theme}
        displayNames={variant ? undefined : [partnerAName, partnerBName]}
        onExportChange={variant ? undefined : onComparisonExport} {...sharedStudioProps} />,
    );
  }
  if (activeMode === "composite") {
    return withEmbeddedModeRail(
      <RelativeCompositePanel chart={configuredChart} theme={theme} recalculateNonce={relativeSettings.generation}
        wheelSettings={wheelSettings} {...inspectorProps} {...sharedStudioProps} />,
    );
  }
  if (activeMode === "davison") {
    return withEmbeddedModeRail(
      <RelativeInfluencePanel chart={configuredChart} theme={theme} recalculateNonce={relativeSettings.generation}
        wheelSettings={wheelSettings} side={activeSide} onSideChange={changeSide} showTabs={false} fetchOnChange
        {...inspectorProps} {...sharedStudioProps} />,
    );
  }
  if (activeMode === "midpoint" || activeMode === "marks") {
    return withEmbeddedModeRail(
      <RelativeDerivedSinglePanels chart={configuredChart} mode={activeMode === "midpoint" ? "timespace" : "marks"}
        theme={theme} recalculateNonce={relativeSettings.generation} wheelSettings={wheelSettings}
        side={activeSide} onSideChange={changeSide} showTabs={false} {...inspectorProps} {...sharedStudioProps} />,
    );
  }
  if (activeMode === "scoring") {
    return withEmbeddedModeRail(<RelativeScorePanel chart={configuredChart} referenceLayout {...sharedStudioProps} />);
  }

  return withEmbeddedModeRail(
    renderStudioWorkspace(buildSynastryLegacySlots({
      posA, posB, housesA, housesB, partnerAName, partnerBName, crossAspects, activeCrossPair,
      selectedCrossPair, activePartnerTab, setActivePartnerTab, setSelectedCrossPair,
      setHoveredCrossPair, askCrossAspect, theme,
    })),
  );
}
