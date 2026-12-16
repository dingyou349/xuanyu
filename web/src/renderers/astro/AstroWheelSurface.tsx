import React from "react";
import { AstrolabeWheelSvg, type SelectedAspectDetail } from "./AstrolabeWheelSvg";
import { AstroWheelArtChart, type WheelArtType } from "./AstroWheelArtChart";
import { AstroWheelSvg } from "./AstroWheelSvg";
import { MobileAstroWheelSvg } from "./MobileAstroWheelSvg";
import type { ThemeId } from "../../theme/index";
import type { AstrolabePalette } from "./astroWheelPalettes";
import type { AstroRawObjectLike, AstroWheelSettings } from "./astroTypes";
import { mobileWheelNeedsDetailed, type AstroWheelComputedModel } from "./astroWheelDataModel";

export function AstroWheelSurface({
  chartData,
  theme,
  settings,
  model,
  astrolabePalette,
  isAstrolabeStyle,
  useAstrolabeRenderer,
  isClassicWheel,
  isPhoneWheel,
  effectiveMobileClean,
  effectiveWheelStyle,
  effectiveShowHouses,
  effectiveShowPlanets,
  effectiveShowAspects,
  effectiveShowAngles,
  effectiveHover,
  effectiveHighlightedPair,
  selectedId,
  activeAspectFilter,
  selectedAspectKey,
  wheelSize,
  referencePalette,
  natalPresentation,
  ariaLabel,
  backgroundGradient,
  strokeColor,
  strokeSubtle,
  houseNumColor,
  minuteTextColor,
  degTextColor,
  retroColor,
  centerDiscFill,
  horizonAxisColor,
  meridianAxisColor,
  onPlanetMouseEnter,
  onPlanetMouseMove,
  onPlanetMouseLeave,
  onPlanetClick,
  onSelectObject,
  onSelectAspect,
}: {
  chartData: unknown;
  theme?: ThemeId;
  settings?: AstroWheelSettings;
  model: AstroWheelComputedModel;
  astrolabePalette: AstrolabePalette;
  isAstrolabeStyle: boolean;
  useAstrolabeRenderer: boolean;
  isClassicWheel: boolean;
  isPhoneWheel: boolean;
  effectiveMobileClean: boolean;
  effectiveWheelStyle: WheelArtType;
  effectiveShowHouses: boolean;
  effectiveShowPlanets: boolean;
  effectiveShowAspects: boolean;
  effectiveShowAngles: boolean;
  effectiveHover: string | null;
  effectiveHighlightedPair: [string, string] | null;
  selectedId: string | null;
  activeAspectFilter: number | null;
  selectedAspectKey: string | null;
  wheelSize: number;
  referencePalette: boolean;
  natalPresentation: boolean;
  ariaLabel?: string;
  backgroundGradient: string;
  strokeColor: string;
  strokeSubtle: string;
  houseNumColor: string;
  minuteTextColor: string;
  degTextColor: string;
  retroColor: string;
  centerDiscFill: string;
  horizonAxisColor: string;
  meridianAxisColor: string;
  onPlanetMouseEnter: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMouseMove: (e: React.MouseEvent) => void;
  onPlanetMouseLeave: () => void;
  onPlanetClick: (planetId: string, e: React.MouseEvent) => void;
  onSelectObject?: (obj: AstroRawObjectLike, trigger: HTMLElement | SVGElement) => unknown;
  onSelectAspect: (aspect: SelectedAspectDetail | null) => void;
}) {
  const effectiveVisibleStars = settings?.visibleStars;
  const referencePointStyle = settings?.referencePointStyle;

  if (useAstrolabeRenderer) {
    return (
      <AstrolabeWheelSvg
        palette={astrolabePalette}
        ascLon={model.ascLon}
        houses={model.houses}
        sortedPlanets={model.astrolabePlanets}
        aspectsList={model.aspectsList}
        ascObj={model.ascObj}
        descObj={model.descObj}
        mcObj={model.mcObj}
        icObj={model.icObj}
        effectiveShowHouses={effectiveShowHouses}
        effectiveShowPlanets={effectiveShowPlanets}
        effectiveShowAspects={effectiveShowAspects}
        effectiveShowAngles={effectiveShowAngles}
        effectiveShowDegrees={settings?.showDegrees ?? true}
        showCuspDegrees={settings?.showCuspDegrees ?? true}
        colorWithSign={referencePointStyle?.colorWithSign ?? true}
        effectiveVisibleStars={effectiveVisibleStars}
        compact={isPhoneWheel}
        mobileClean={effectiveMobileClean}
        selectedId={selectedId}
        activeHover={effectiveHover}
        highlightedAspectPair={effectiveHighlightedPair}
        activeAspectFilter={activeAspectFilter}
        onPlanetMouseEnter={onPlanetMouseEnter}
        onPlanetMouseMove={onPlanetMouseMove}
        onPlanetMouseLeave={onPlanetMouseLeave}
        onPlanetClick={onPlanetClick}
        onSelectObject={onSelectObject}
        onSelectAspect={onSelectAspect}
        selectedAspectKey={selectedAspectKey}
        keyHouseIds={model.keyHouseIds}
        ariaLabel={ariaLabel}
        natalPresentation={natalPresentation}
      />
    );
  }

  if (isClassicWheel && isPhoneWheel && !mobileWheelNeedsDetailed(settings)) {
    return (
      <MobileAstroWheelSvg
        background={backgroundGradient}
        surface={centerDiscFill}
        line={strokeColor}
        subtleLine={strokeSubtle}
        text={degTextColor}
        houseText={houseNumColor}
        retroColor={retroColor}
        horizonColor={horizonAxisColor}
        meridianColor={meridianAxisColor}
        darkWheel={theme ? undefined : true}
        ascLon={model.ascLon}
        houses={model.houses}
        points={model.sortedPlanets.filter((point) => Number.isFinite(point.lon))}
        aspects={model.aspectsList}
        showHouses={effectiveShowHouses}
        showPlanets={effectiveShowPlanets}
        showAspects={effectiveShowAspects}
        showAngles={effectiveShowAngles}
        axes={model.mobileAxes}
        colorWithSign={referencePointStyle?.colorWithSign}
        selectedId={selectedId}
        highlightedAspectPair={effectiveHighlightedPair}
        astrolabeStyle={isAstrolabeStyle}
        onSelectObject={onSelectObject}
        ariaLabel={ariaLabel}
      />
    );
  }

  if (isClassicWheel) {
    return (
      <AstroWheelSvg
        backgroundGradient={backgroundGradient}
        strokeColor={strokeColor}
        strokeSubtle={strokeSubtle}
        houseNumColor={houseNumColor}
        minuteTextColor={minuteTextColor}
        degTextColor={degTextColor}
        retroColor={retroColor}
        centerDiscFill={centerDiscFill}
        effectiveShowHouses={effectiveShowHouses}
        houses={model.houses}
        effectiveShowAngles={effectiveShowAngles}
        showCuspDegrees={settings?.showCuspDegrees}
        referenceAngleLines={settings?.referenceAngleLines}
        referenceAxisPoints={model.referenceAxisPoints}
        boundsTable={model.boundsTable}
        boundsColorWithSign={settings?.boundsColorWithSign}
        outerDegreeTicks={settings?.outerDegreeTicks}
        innerDegreeTicks={settings?.innerDegreeTicks}
        ascObj={model.ascObj}
        descObj={model.descObj}
        mcObj={model.mcObj}
        effectiveShowAspects={effectiveShowAspects}
        referenceAspectStyle={Boolean(settings?.referenceAspects)}
        referencePalette={referencePalette}
        referenceGeometry={model.referenceGeometry}
        centerExtras={model.centerExtras}
        centerExtrasScale={wheelSize > 0 ? 800 / wheelSize : 1}
        angularTriads={model.angularTriads}
        angularTriadScale={wheelSize > 0 ? 800 / wheelSize : 1}
        showSu28Text={Boolean(settings?.showSu28Text)}
        fixedStarSu28={model.fixedStarSu28}
        su27Data={model.su27Data}
        aspectsList={model.aspectsList}
        effectiveShowPlanets={effectiveShowPlanets}
        effectiveShowDegrees={settings?.showDegrees ?? true}
        referencePointStyle={referencePointStyle}
        zodiacBand={
          settings?.zodiacBand ?? (settings?.ringStyle === "original" || settings?.ringStyle === "double")
        }
        zodiacHighlightSign={settings?.zodiacHighlightSign}
        zodiacBandRulers={settings?.zodiacBandRulers}
        zodiacBandTriplicity={settings?.zodiacBandTriplicity}
        zodiacBandTriplicitySystem={model.zodiacBandTriplicitySystem}
        zodiacBandDiurnal={model.zodiacBandDiurnal}
        keyHouseIds={model.keyHouseIds}
        horaryOverlay={settings?.horaryOverlay}
        horaryObjects={model.rawObjects}
        sortedPlanets={model.sortedPlanets}
        activeHover={effectiveHover}
        effectiveVisibleStars={effectiveVisibleStars}
        ascLon={model.ascLon}
        onPlanetMouseEnter={onPlanetMouseEnter}
        onPlanetMouseMove={onPlanetMouseMove}
        onPlanetMouseLeave={onPlanetMouseLeave}
        onPlanetClick={onPlanetClick}
        onSelectObject={onSelectObject}
        selectedId={selectedId}
        highlightedAspectPair={effectiveHighlightedPair}
        astrolabeStyle={isAstrolabeStyle}
        ariaLabel={ariaLabel}
        natalPresentation={natalPresentation}
      />
    );
  }

  return (
    <div
      className="wheelart-viewport-wrapper"
      style={{
        width: "100%",
        height: "100%",
        aspectRatio: "1 / 1",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <AstroWheelArtChart
        chartData={chartData}
        wheelArt={effectiveWheelStyle}
        theme={theme}
        settings={settings}
        onPlanetHover={onPlanetMouseEnter}
        onPlanetMove={onPlanetMouseMove}
        onPlanetLeave={onPlanetMouseLeave}
        onPlanetClick={onPlanetClick}
        onSelectObject={onSelectObject}
        selectedId={selectedId}
      />
    </div>
  );
}
