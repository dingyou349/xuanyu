import "@/styles/modules/astro/astro-styles";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Scan, ZoomIn } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAstroWheelAppearance } from "./useAstroWheelAppearance";
import { useMobileWheelDensity } from "./astroWheelVisualStore";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { AstroWheelToolbar } from "./AstroWheelToolbar";
import type { SelectedAspectDetail } from "./AstrolabeWheelSvg";
import { AstroMobileAspectMatrix } from "./AstroMobileAspectMatrix";
import { AstroMobilePlanetModal } from "./AstroMobilePlanetModal";
import type { WheelArtType } from "./AstroWheelArtChart";
import type { ThemeId } from "../../theme/index";
import { astroWheelPalette } from "./astroWheelPresentation";
import { ReferenceSu27MobileList } from "./referenceSu27";
import { AstroWheelPopover } from "./AstroWheelPopover";
import { planetMeaning } from "./AstroMeaningTooltip";
import { useAstroMeaning } from "../astroSettings/astroMeaningStore";
import { ASTRO_ASPECT_CHOICES } from "../../direction/useAstroChartDisplay";
import { usePanZoomViewport } from "../../hooks/usePanZoomViewport";
import type { AstroRawObjectLike, AstroWheelSettings } from "./astroTypes";
import { buildAstroWheelModel, needsClassicalWheelOverlay } from "./astroWheelDataModel";
import { resolveWheelSkin } from "./astroWheelPointModel";
import {
  AstroWheelAspectLegend,
  AstroWheelMobileHudCorners,
  AstroWheelPanZoomFrame,
  AstroWheelSingleAspectBar,
  AstroWheelTelemetryHud,
} from "./AstroWheelChrome";
import { AstroWheelSurface } from "./AstroWheelSurface";
import { useAstroWheelHover } from "./useAstroWheelHover";

export interface AstroWheelProps {
  chartData: unknown;
  onSelectObject?: (obj: AstroRawObjectLike, trigger: HTMLElement | SVGElement) => unknown;
  theme?: ThemeId;
  settings?: AstroWheelSettings;
  onCycleWheelStyle?: (nextStyle: WheelArtType) => void;
  onToggleAspectLines?: (enabled: boolean) => void;
  showToolbar?: boolean;
  showLegend?: boolean;
  ariaLabel?: string;
  /** A glyph-first chart for the phone overview; detailed rendering remains available. */
  mobileCompact?: boolean;
  selectedId?: string | null;
  /** External hovered planet ID for bidirectional list -> wheel highlighting. */
  hoveredId?: string | null;
  /** External aspect pair [idA, idB] for bidirectional aspect -> wheel isolation. */
  highlightedAspectPair?: [string, string] | null;
  onSelectAspectPair?: (pair: [string, string] | null) => void;
  natalPresentation?: boolean;
  panZoomEnabled?: boolean;
  zoomHudMode?: "always" | "zoomed-only";
  toolbarActions?: React.ReactNode;
  /** Optional QuickAsk callback rendered inside corner CanvasFloatControls on phone. */
  onQuickAsk?: () => void;
  /** Optional presentation rotation; this does not change any chart coordinates. */
  orientationLon?: number;
  /** Stable chart identity; when unchanged across live time-stepping updates, keep aspect filter & selection intact. */
  preserveInteractionKey?: string;
}

export function AstroWheel({
  chartData,
  onSelectObject,
  theme,
  settings,
  onCycleWheelStyle,
  onToggleAspectLines,
  showToolbar = true,
  showLegend = true,
  ariaLabel,
  orientationLon,
  mobileCompact = false,
  selectedId,
  hoveredId = null,
  highlightedAspectPair = null,
  onSelectAspectPair,
  natalPresentation = false,
  panZoomEnabled = false,
  zoomHudMode = "zoomed-only",
  toolbarActions,
  onQuickAsk,
  preserveInteractionKey,
}: AstroWheelProps) {
  const compactViewport = useCompactViewport("(max-width: 767px)");
  const isPhoneWheel = Boolean(mobileCompact || compactViewport);
  const [mobileDensity, setMobileDensity] = useMobileWheelDensity();
  const [showMobileMatrix, setShowMobileMatrix] = useState(false);
  const [internalHighlightedPair, setInternalHighlightedPair] = useState<[string, string] | null>(null);
  const [internalMobilePlanetId, setInternalMobilePlanetId] = useState<string | null>(null);

  const {
    visualStyle: wheelVisualStyle,
    palette: astrolabePalette,
    isAstrolabe: isAstrolabeStyle,
  } = useAstroWheelAppearance(theme);
  const [selectedAspect, setSelectedAspect] = useState<SelectedAspectDetail | null>(null);
  const [activeAspectFilter, setActiveAspectFilter] = useState<number | null>(null);

  const resetKey = preserveInteractionKey ?? chartData;
  useEffect(() => {
    setSelectedAspect(null);
    setActiveAspectFilter(null);
    setShowMobileMatrix(false);
    setInternalHighlightedPair(null);
    setInternalMobilePlanetId(null);
  }, [resetKey]);

  useEffect(() => {
    if (highlightedAspectPair || selectedId) setShowMobileMatrix(false);
  }, [highlightedAspectPair, selectedId]);

  const chartTokens = astroWheelPalette(theme);
  const referencePalette = settings?.referencePalette === true;
  const useModernSkin = isAstrolabeStyle && (!referencePalette || wheelVisualStyle === "celestial_dark");
  const skin = resolveWheelSkin(useModernSkin, astrolabePalette, chartTokens);

  const showAstroMeaning = useAstroMeaning();
  const [sectOverride, setSectOverride] = useState<boolean | null>(null);
  const [showAspectLines, setShowAspectLines] = useState(true);

  const effectiveShowAspects = settings?.showAspectLines !== undefined ? settings.showAspectLines : showAspectLines;
  const effectiveShowPlanets = settings?.showPlanets !== undefined ? settings.showPlanets : true;
  const effectiveShowHouses = settings?.showHouses !== undefined ? settings.showHouses : true;
  const effectiveShowAngles = settings?.showAngles !== undefined ? settings.showAngles : true;

  const effectiveWheelStyle: WheelArtType =
    settings?.wheelStyle === "classical" || !settings?.wheelStyle ? "classic" : settings.wheelStyle;
  const isClassicWheel = effectiveWheelStyle === "classic";
  const panZoom = usePanZoomViewport(panZoomEnabled, effectiveWheelStyle);

  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [wheelSize, setWheelSize] = useState(0);

  const hover = useAstroWheelHover(containerRef);
  useEffect(() => {
    const node = viewportRef.current;
    if (!node || !isClassicWheel) return;
    const measure = () => { const r = node.getBoundingClientRect(); setWheelSize(Math.min(r.width, r.height)); };
    measure();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [isClassicWheel]);

  const model = useMemo(
    () =>
      buildAstroWheelModel({
        chartData,
        settings,
        orientationLon,
        sectOverride,
        wheelSize,
        isClassicWheel,
        effectiveShowPlanets,
      }),
    [chartData, settings, orientationLon, sectOverride, wheelSize, isClassicWheel, effectiveShowPlanets],
  );

  const natalLegend =
    natalPresentation && isClassicWheel
      ? ASTRO_ASPECT_CHOICES.filter(({ id }) => settings?.aspectSelection?.enabled.includes(id))
      : null;
  const effectiveHover = hoveredId || hover.activeHover;
  const effectiveHighlightedPair = highlightedAspectPair ?? internalHighlightedPair;
  const focusedPlanetId = hover.pinnedHudId || effectiveHover || selectedId || null;
  const focusedPlanet = useMemo(
    () => (focusedPlanetId ? model.sortedPlanets.find((item) => item.id === focusedPlanetId) ?? null : null),
    [focusedPlanetId, model.sortedPlanets],
  );
  const focusedAspects = useMemo(
    () =>
      focusedPlanet
        ? model.aspectsList.filter((asp) => asp.p1.id === focusedPlanet.id || asp.p2.id === focusedPlanet.id)
        : [],
    [focusedPlanet, model.aspectsList],
  );

  const zoomLabel = panZoom.zoomed ? "还原星盘" : "放大星盘";
  const zoomControl = panZoomEnabled && (
    <ShadcnButton
      size={isPhoneWheel ? "xs" : "icon-sm"}
      variant="outline"
      type="button"
      className={`${isPhoneWheel ? "rounded-full " : ""}${panZoom.zoomed ? "is-toolbar-active" : ""}`.trim() || undefined}
      aria-label={zoomLabel}
      aria-pressed={panZoom.zoomed}
      title={!mobileCompact && !panZoom.zoomed ? "放大星盘（也可滚轮缩放）" : zoomLabel}
      onClick={panZoom.toggleZoom}
    >
      {panZoom.zoomed ? <Scan size={14} aria-hidden="true" /> : <ZoomIn size={14} aria-hidden="true" />}
      {isPhoneWheel && <span>{panZoom.zoomed ? "还原" : "放大"}</span>}
    </ShadcnButton>
  );

  const sectTitle = model.isDiurnal ? "日生盘模式（点击切换夜生盘）" : "夜生盘模式（点击切换日生盘）";
  const toggleSect = () => setSectOverride((prev) => (prev === null ? !model.isDiurnal : !prev));
  const needsClassicalOverlay = needsClassicalWheelOverlay(settings);
  const useAstrolabeRenderer = Boolean(isClassicWheel && wheelVisualStyle !== "classical" && !needsClassicalOverlay);
  const effectiveMobileClean = Boolean(isPhoneWheel && mobileDensity === "clean" && !needsClassicalOverlay);

  const effectiveOnSelectObject = onSelectObject
    ? (obj: AstroRawObjectLike, trigger: HTMLElement | SVGElement) => {
        const id = obj?.id || obj?.name;
        if (id && !isPhoneWheel) {
          hover.clearHoverLeaveTimer();
          hover.setPinnedHudId((prev) => (prev === id ? null : id));
        }
        return onSelectObject(obj, trigger);
      }
    : isPhoneWheel
      ? (obj: AstroRawObjectLike) => {
          const id = obj?.id || obj?.name;
          if (!id) return false;
          setInternalMobilePlanetId(id);
          return true;
        }
      : undefined;

  const selectedAspectKey = selectedAspect
    ? `${selectedAspect.p1Id}:${selectedAspect.p2Id}:${selectedAspect.aspDeg}`
    : null;

  const rawWheel = (
    <AstroWheelSurface
      chartData={chartData}
      theme={theme}
      settings={settings}
      model={model}
      astrolabePalette={astrolabePalette}
      isAstrolabeStyle={isAstrolabeStyle}
      useAstrolabeRenderer={useAstrolabeRenderer}
      isClassicWheel={isClassicWheel}
      isPhoneWheel={isPhoneWheel}
      effectiveMobileClean={effectiveMobileClean}
      effectiveWheelStyle={effectiveWheelStyle}
      effectiveShowHouses={effectiveShowHouses}
      effectiveShowPlanets={effectiveShowPlanets}
      effectiveShowAspects={effectiveShowAspects}
      effectiveShowAngles={effectiveShowAngles}
      effectiveHover={effectiveHover}
      effectiveHighlightedPair={effectiveHighlightedPair}
      selectedId={selectedId ?? internalMobilePlanetId}
      activeAspectFilter={activeAspectFilter}
      selectedAspectKey={selectedAspectKey}
      wheelSize={wheelSize}
      referencePalette={referencePalette}
      natalPresentation={natalPresentation}
      ariaLabel={ariaLabel}
      {...skin}
      horizonAxisColor={chartTokens.horizonAxis}
      meridianAxisColor={chartTokens.meridianAxis}
      onPlanetMouseEnter={hover.handlePlanetMouseEnter}
      onPlanetMouseMove={hover.handlePlanetMouseMove}
      onPlanetMouseLeave={hover.handlePlanetMouseLeave}
      onPlanetClick={hover.handlePlanetClick}
      onSelectObject={effectiveOnSelectObject}
      onSelectAspect={setSelectedAspect}
    />
  );

  const wheelNode = panZoomEnabled ? (
    <AstroWheelPanZoomFrame
      panZoom={panZoom}
      isPhoneWheel={isPhoneWheel}
      zoomHudMode={zoomHudMode}
      onQuickAsk={onQuickAsk}
    >
      {rawWheel}
    </AstroWheelPanZoomFrame>
  ) : (
    rawWheel
  );

  const hoveredPlanetForMeaning = hover.activeHover
    ? model.sortedPlanets.find((p) => p.id === hover.activeHover)
    : undefined;
  const suppressPopoverForMeaning = Boolean(
    showAstroMeaning &&
      hover.activeHover &&
      hoveredPlanetForMeaning &&
      planetMeaning(hover.activeHover, hoveredPlanetForMeaning.lon),
  );

  return (
    <div
      className="pc-astro-wheel-container"
      data-natal-wheel={natalPresentation || undefined}
      data-wheel-art={effectiveWheelStyle}
      data-wheel-visual={wheelVisualStyle}
      data-astrolabe-palette={astrolabePalette.id}
      ref={containerRef}
    >
      {model.wantsSu27 && !model.su27Data && <p role="status">当前盘缺少完整二十七宿资料</p>}
      <div className={`wheel-svg-viewport${isPhoneWheel ? " is-phone-frame" : ""}`} ref={viewportRef}>
        {isPhoneWheel ? (
          <div className="astro-mobile-wheel-frame">
            {!showMobileMatrix && (
              <AstroWheelMobileHudCorners
                hudHouseLabel={model.hudHouseLabel}
                hudZodiacLabel={model.hudZodiacLabel}
                hasRealSect={model.hasRealSect}
                isDiurnal={model.isDiurnal}
                sectTitle={sectTitle}
                toggleSect={toggleSect}
                hudDayer={model.hudDayer}
                hudTimer={model.hudTimer}
              />
            )}
            <div className="astro-mobile-wheel-surface">
              {showMobileMatrix ? (
                <AstroMobileAspectMatrix
                  chartData={chartData}
                  palette={astrolabePalette}
                  visibleStars={settings?.visibleStars}
                  aspectSelection={settings?.aspectSelection}
                  activePair={effectiveHighlightedPair}
                  onFocusPairOnWheel={(pair) => {
                    setShowMobileMatrix(false);
                    if (onSelectAspectPair) onSelectAspectPair(pair);
                    else setInternalHighlightedPair(pair);
                  }}
                  onBackToWheel={() => setShowMobileMatrix(false)}
                />
              ) : (
                wheelNode
              )}
            </div>
          </div>
        ) : (
          wheelNode
        )}
      </div>

      {showToolbar && (
        <AstroWheelToolbar
          compact={isPhoneWheel}
          sect={isPhoneWheel && model.hasRealSect ? undefined : { isDiurnal: model.isDiurnal, title: sectTitle, onToggle: toggleSect }}
          aspects={
            natalPresentation
              ? undefined
              : {
                  enabled: effectiveShowAspects,
                  onToggle: () =>
                    onToggleAspectLines
                      ? onToggleAspectLines(!effectiveShowAspects)
                      : setShowAspectLines((v) => !v),
                }
          }
          wheelArt={onCycleWheelStyle ? { value: effectiveWheelStyle, onCycle: onCycleWheelStyle } : undefined}
          matrixToggle={
            isPhoneWheel
              ? { active: showMobileMatrix, onToggle: () => setShowMobileMatrix((prev) => !prev) }
              : undefined
          }
          mobileDensity={
            isPhoneWheel && isAstrolabeStyle ? { value: mobileDensity, onChange: setMobileDensity } : undefined
          }
          zoomControl={zoomControl}
          extraActions={toolbarActions}
        />
      )}

      {isPhoneWheel && !onSelectObject && (
        <AstroMobilePlanetModal
          key={internalMobilePlanetId ? "open" : "closed"}
          open={Boolean(internalMobilePlanetId)}
          planetId={internalMobilePlanetId}
          chartData={chartData}
          settings={settings}
          inspectableIds={model.standaloneInspectableIds}
          onStepPlanet={(delta) => {
            const ids = model.standaloneInspectableIds;
            if (!internalMobilePlanetId || ids.length <= 1) return;
            const idx = ids.indexOf(internalMobilePlanetId);
            if (idx < 0) return;
            setInternalMobilePlanetId(ids[(idx + delta + ids.length) % ids.length]);
          }}
          onSelectPlanetId={(id) => setInternalMobilePlanetId(id)}
          onSelectAspectPair={(pair) => {
            setInternalMobilePlanetId(null);
            setShowMobileMatrix(false);
            if (onSelectAspectPair) onSelectAspectPair(pair);
            else setInternalHighlightedPair(pair);
          }}
          onClose={() => setInternalMobilePlanetId(null)}
        />
      )}

      {model.su27Data && <ReferenceSu27MobileList data={model.su27Data} />}

      {focusedPlanet &&
        !mobileCompact &&
        !panZoom.viewportEvents["data-dragging"] &&
        (Boolean(hover.pinnedHudId) || !natalPresentation || Boolean(hover.activeHover)) && (
          <AstroWheelTelemetryHud
            focusedPlanet={focusedPlanet}
            focusedAspects={focusedAspects}
            pinnedHudId={hover.pinnedHudId}
            effectiveShowAspects={effectiveShowAspects}
            natalPresentation={natalPresentation}
            onMouseEnter={hover.clearHoverLeaveTimer}
            onMouseLeave={() => {
              if (!hover.pinnedHudId) hover.handlePlanetMouseLeave();
            }}
            onUnpin={() => hover.setPinnedHudId(null)}
            onDismiss={hover.dismissTelemetryHud}
          />
        )}

      {!natalPresentation && !panZoom.viewportEvents["data-dragging"] && !suppressPopoverForMeaning && (
        <AstroWheelPopover
          activeHover={hover.activeHover}
          hoverPos={hover.hoverPos}
          containerRef={containerRef}
          sortedPlanets={model.sortedPlanets}
          aspectsList={model.aspectsList}
        />
      )}

      {selectedAspect && useAstrolabeRenderer && (
        <AstroWheelSingleAspectBar selectedAspect={selectedAspect} onClose={() => setSelectedAspect(null)} />
      )}

      {showLegend && !effectiveMobileClean && (!natalPresentation || isClassicWheel) && (
        <AstroWheelAspectLegend
          natalLegend={natalLegend}
          effectiveShowAspects={effectiveShowAspects}
          useAstrolabeRenderer={useAstrolabeRenderer}
          astrolabePalette={astrolabePalette}
          activeAspectFilter={activeAspectFilter}
          onToggleFilter={(degree) => {
            setSelectedAspect(null);
            setActiveAspectFilter((prev) => (prev === degree ? null : degree));
          }}
        />
      )}
    </div>
  );
}
