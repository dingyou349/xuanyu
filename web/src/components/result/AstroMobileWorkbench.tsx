import { Button as ShadcnButton } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import React, { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Chart } from "../../types";
import type { ThemeId } from "../../theme";
import { AstroWheel } from "../../renderers/AstroWheel";
import { ZODIAC_SIGNS } from "../../renderers/astro/astroConstants";
import { AstroInfoDeck } from "../../renderers/AstroInfoDeck";
import { AstroSettingsSidebar, type AstroSettings } from "../../renderers/AstroSettingsSidebar";
import { AstroChartSettingsActions, type OpenAstroChartSettings } from "../../renderers/astroSettings/AstroChartSettings";
import { ResponsiveWorkbench } from "../workbench/ResponsiveWorkbench";
import { XQTabs } from "../xq-ui";
import { TabNavigation } from "../ui/tab-navigation";
import { AstroMobileDataDeck, hasAstroDataPoint } from "./AstroMobileDataDeck";
import { AstroOriginalRelationsPanel } from "./AstroOriginalRelationsPanel";
import { AstroOriginalSurroundPanel } from "./AstroOriginalSurroundPanel";
import { AstroNotePanel } from "./AstroNotePanel";
import type { RelativeOrbSettings } from "../../platform/relative/relativeOrbSession";
import "./astro-mobile-workbench.css";

export type MobileAstroView = "wheel_deck" | "data_focus" | "pc_classic" | "more";

function formatMobilePosition(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const longitude = ((value % 360) + 360) % 360;
  const totalMinutes = Math.round(longitude * 60) % (360 * 60);
  const sign = ZODIAC_SIGNS[Math.floor(totalMinutes / (30 * 60))];
  const minutes = totalMinutes % (30 * 60);
  return `${sign.zh} ${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, "0")}′`;
}

interface Props {
  chart: Chart;
  theme?: ThemeId;
  settings: AstroSettings;
  wheelSettings: AstroSettings;
  onOpenChartSettings: OpenAstroChartSettings;
  setSettings: React.Dispatch<React.SetStateAction<AstroSettings>>;
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  settingsFinalFocus?: () => HTMLElement | null;
  onRecalculate?: (updatedParams?: any, updatedName?: string, updatedKind?: string) => void;
  onOpenMulti?: (settings?: RelativeOrbSettings) => void;
  shown: any[];
  planetSymbols: Record<string, string>;
  names: Record<string, string>;
  selectedPlanetName: string | null;
  onSelectPlanet: (name: string | null) => void;
  view: MobileAstroView;
  onViewChange: (view: MobileAstroView) => void;
  detailsHeader?: ReactNode;
}

/** Phone layout of the natal chart; the same chart and settings feed every sheet. */
export function AstroMobileWorkbench({
  chart, theme, settings, wheelSettings, onOpenChartSettings, setSettings, settingsOpen, onSettingsOpenChange, settingsFinalFocus, onRecalculate,
  onOpenMulti, shown, planetSymbols, names, selectedPlanetName, onSelectPlanet,
  view, onViewChange, detailsHeader,
}: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [stageView, setStageView] = useState<"wheel" | "data">("wheel");
  const [planetFocus, setPlanetFocus] = useState<string | null>(null);
  const readingTrigger = useRef<HTMLElement | SVGElement | null>(null);
  const readingCategories = useRef<HTMLDivElement>(null);
  const returnToCategories = useRef(false);
  const stageId = useId();
  const [selectedWheelPoint, setSelectedWheelPoint] = useState<any>(null);
  useEffect(() => {
    setSelectedWheelPoint(null);
    setPlanetFocus(null);
    readingTrigger.current = null;
  }, [chart]);
  useLayoutEffect(() => {
    if (planetFocus || !returnToCategories.current) return;
    returnToCategories.current = false;
    readingCategories.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus();
  }, [planetFocus]);
  const selected = shown.find((item) => item.name === selectedPlanetName) ||
    (selectedWheelPoint?.id === selectedPlanetName ? { ...selectedWheelPoint, name: selectedWheelPoint.id, longitude: selectedWheelPoint.lon } : null);
  const updateSettings = (next: AstroSettings) => {
    if (next.mode === "multi" && onOpenMulti) { onSettingsOpenChange(false); onOpenMulti(next); return; }
    setSettings(next);
  };
  const openReading = (id: string, trigger: HTMLElement | SVGElement) => {
    readingTrigger.current = trigger;
    setPlanetFocus(id);
    onViewChange("data_focus");
    setDetailsOpen(true);
  };
  const restoreReadingFocus = () => {
    const trigger = readingTrigger.current;
    readingTrigger.current = null;
    if (!trigger?.isConnected) return null;
    if (trigger instanceof HTMLElement) return trigger;
    requestAnimationFrame(() => { if (trigger.isConnected) trigger.focus({ preventScroll: true }); });
    return false;
  };

  const renderStage = (actions?: ReactNode) => <main className="astro-mobile-stage" aria-label="本命星盘">
      <div className="astro-mobile-stage-tools">
        <TabNavigation aria-label="占星盘面与数据" value={stageView} onValueChange={setStageView} items={[
          { value: "wheel", label: "盘面", id: `${stageId}-wheel-tab`, controlsId: `${stageId}-wheel` },
          { value: "data", label: "数据", id: `${stageId}-data-tab`, controlsId: `${stageId}-data` },
        ]} />
        {actions}
      </div>
      <div role="tabpanel" id={`${stageId}-wheel`} aria-labelledby={`${stageId}-wheel-tab`} hidden={stageView !== "wheel"}>
      <div className="pc-astro-wheel-stage">
        <AstroWheel chartData={chart} theme={theme} settings={wheelSettings} natalPresentation panZoomEnabled mobileCompact
          selectedId={selectedPlanetName} ariaLabel="本命星盘，点击星曜查看判读"
          toolbarActions={<AstroChartSettingsActions onOpen={onOpenChartSettings} />}
          onSelectObject={(obj, trigger) => {
            const id = obj?.id || obj?.name;
            if (!id) return false;
            setSelectedWheelPoint(obj);
            if (hasAstroDataPoint(chart, id)) {
              onSelectPlanet(id);
              openReading(id, trigger);
              return true;
            }
            onSelectPlanet(selectedPlanetName === id ? null : id);
            return false;
          }} />
      </div>
      {shown.some((point) => formatMobilePosition(point.longitude)) && <section className="astro-mobile-position-section" aria-label="主要星曜位置">
        <div className="astro-mobile-position-header">
          <h3>主要星曜位置</h3>
          <ShadcnButton unstyled type="button" onClick={() => { onViewChange("data_focus"); setStageView("data"); }}>全部数据</ShadcnButton>
        </div>
        <div className="astro-mobile-position-grid">
          {shown.filter((point) => formatMobilePosition(point.longitude)).map((point) => {
            const position = formatMobilePosition(point.longitude);
            const name = names[point.name] || point.name;
            return <ShadcnButton unstyled type="button" key={point.name} className="astro-mobile-position-card"
              aria-label={`${name} ${position}${point.movedir === "Retrograde" ? " 逆行" : ""}`}
              aria-pressed={selectedPlanetName === point.name} onClick={() => {
                setSelectedWheelPoint(null);
                onSelectPlanet(selectedPlanetName === point.name ? null : point.name);
              }}>
              <span className="astro-mobile-position-symbol" aria-hidden="true">{planetSymbols[point.name] || "✦"}</span>
              <span className="astro-mobile-position-copy"><strong>{name}{point.movedir === "Retrograde" ? " ℞" : ""}</strong><span>{position}</span></span>
            </ShadcnButton>;
          })}
        </div>
      </section>}
      </div>
      <div role="tabpanel" id={`${stageId}-data`} aria-labelledby={`${stageId}-data-tab`} hidden={stageView !== "data"}>
        {selected && <p className="astro-mobile-chart-context">当前选择：{names[selected.name] || selected.zh || selected.name}</p>}
        <AstroMobileDataDeck chartData={chart} settings={settings} />
      </div>
    </main>;

  return <ResponsiveWorkbench title="占星" className="astro-mobile-workbench"
    overlayClassName="astro-mobile-overlay"
    settingsOpen={settingsOpen} onSettingsOpenChange={onSettingsOpenChange} settingsFinalFocus={settingsFinalFocus}
    detailsOpen={detailsOpen} onDetailsOpenChange={(open) => {
      // Keep the selected reading visible while the sheet exits.
      if (open) setPlanetFocus(null);
      setDetailsOpen(open);
    }} detailsFinalFocus={restoreReadingFocus}
    settings={<AstroSettingsSidebar chartData={chart} settings={settings} isDrawerMode
      onOpenChartSettings={onOpenChartSettings}
      onUpdateSettings={updateSettings} onCloseDrawer={() => onSettingsOpenChange(false)}
      onRecalculate={(updatedParams, updatedName) => {
        onRecalculate?.(updatedParams, updatedName);
      }} />}
    stage={renderStage()} renderMobileStage={renderStage}
    details={<>
      {planetFocus && <div className="grid min-w-0 gap-2">
        <ShadcnButton type="button" size="sm" variant="ghost" className="justify-self-start text-xy-text-secondary"
          onClick={() => {
            returnToCategories.current = true;
            setPlanetFocus(null);
          }}><ArrowLeft data-icon="inline-start" aria-hidden="true" />全部星曜与数据</ShadcnButton>
        <AstroMobileDataDeck key={planetFocus} focusedPlanetId={planetFocus} chartData={chart} settings={settings} />
      </div>}
      <div ref={readingCategories} hidden={Boolean(planetFocus)}>
        <XQTabs aria-label="占星判读分类" className="astro-reading-categories" activeKey={view} animated
          onChange={(next) => onViewChange(next as MobileAstroView)} items={[
            { key: "wheel_deck", label: "概览", children: <div className="astro-mobile-overview">
              {detailsHeader}
              <div className="planet-telemetry-ribbon" role="region" aria-label="核心行星黄经">
                {shown.map((planet) => <ShadcnButton unstyled type="button" key={planet.name}
                  className={`planet-row-card${selectedPlanetName === planet.name ? " is-selected-planet" : ""}`}
                  aria-pressed={selectedPlanetName === planet.name}
                  onClick={() => { onSelectPlanet(selectedPlanetName === planet.name ? null : planet.name); setDetailsOpen(false); }}>
                  <span>{planetSymbols[planet.name] || "✦"} {names[planet.name] || planet.name}
                    {planet.movedir === "Retrograde" ? " ℞" : ""}
                    {planet.house ? ` · 第${String(planet.house).replace(/[^0-9]/g, "") || planet.house}宫` : ""}</span>
                  <strong>{planet.longitude.toFixed(2)}°</strong>
                </ShadcnButton>)}
              </div>
            </div> },
            { key: "data_focus", label: "数据", children: <AstroMobileDataDeck chartData={chart} settings={settings} /> },
            { key: "pc_classic", label: "原典", children: <AstroInfoDeck chartData={chart} settings={settings} natalLayout /> },
            { key: "more", label: "更多", children: <div className="astro-mobile-more">
              <AstroOriginalRelationsPanel chart={chart} />
              <AstroOriginalSurroundPanel chart={chart} />
              <AstroNotePanel chart={chart} />
            </div> },
          ]} />
      </div>
    </>}
  />;
}
