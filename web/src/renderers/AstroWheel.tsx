import { Button as ShadcnButton } from "@/components/ui/button";
import { Moon, Scan, Sun, ZoomIn } from "lucide-react";
import React, { useState, useRef, useMemo, useEffect, useLayoutEffect } from "react";
import { AstroWheelArtChart, WheelArtType } from "./AstroWheelArtChart";
import { isStarSelected } from "./AstroSettingsSidebar";
import { ThemeId } from "../theme";
import {astroWheelHouseNumber, astroWheelPalette} from './astro/astroWheelPresentation';
import {
  ASTRO_GLYPHS,
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  PLANET_ZH,
  HOUSE_ZH_NAMES,
  DIGNITY_ZH,
  ASP_COLORS,
  formatRulership,
  getPlanetHouse,
  splitDeg,
  splitReferenceDegree,
} from "./astro/astroConstants";
import {
  declusterPlanets,
  synthesizeHouses,
  calculateAspectLines,
  referenceHiddenPlanetRadii,
  referenceSingleWheelGeometry,
  R_ASPECT,
} from "./astro/astroWheelMath";
import { AstroWheelSvg } from "./astro/AstroWheelSvg";
import { MobileAstroWheelSvg } from "./astro/MobileAstroWheelSvg";
import {referenceCenterExtras} from "./astro/referenceCenterExtras";
import {referenceAngularTriads} from "./astro/referenceAngularTriads";
import {referenceSu27Data,ReferenceSu27MobileList} from "./astro/referenceSu27";
import { AstroWheelPopover } from "./astro/AstroWheelPopover";
import {planetMeaning} from './astro/AstroMeaningTooltip';
import {useAstroMeaning} from './astroSettings/astroMeaningStore';
// @ts-expect-error source JS module
import {AstroMsg} from "./astroClassical/astroText";
// @ts-expect-error source JS module
import {EGYPTIAN_TERMS,TERMS_TABLES_BY_VARIANT} from "./astroClassical/astroConst";
// @ts-expect-error source JS module
import {termsTableForVariant} from "./astroClassical/hellenisticData";
import {parsePdCustomTerms,PD_CUSTOM_TERMS_STORAGE} from "../direction/pdOriginalCustomTerms";
import { ASTRO_ASPECT_CHOICES } from "../direction/useAstroChartDisplay";
import { usePanZoomViewport } from "../hooks/usePanZoomViewport";

// Re-export constants, helper functions, and types for backwards compatibility
export {
  ASTRO_GLYPHS,
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  PLANET_ZH,
  HOUSE_ZH_NAMES,
  DIGNITY_ZH,
  ASP_COLORS,
  formatRulership,
  getPlanetHouse,
  splitDeg,
};

export interface AstroWheelProps {
  chartData: any;
  onSelectObject?: (obj: any, trigger: HTMLElement | SVGElement) => boolean | void;
  theme?: ThemeId;
  settings?: any;
  onCycleWheelStyle?: (nextStyle: WheelArtType) => void;
  onToggleAspectLines?: (enabled: boolean) => void;
  showToolbar?: boolean;
  showLegend?: boolean;
  ariaLabel?: string;
  /** A glyph-first chart for the phone overview; detailed rendering remains available. */
  mobileCompact?: boolean;
  selectedId?: string | null;
  natalPresentation?: boolean;
  panZoomEnabled?: boolean;
  toolbarActions?: React.ReactNode;
  /** Optional presentation rotation; this does not change any chart coordinates. */
  orientationLon?: number;
}

/** Overlays requiring the full geometry stay visible in the detailed phone view. */
export function mobileWheelNeedsDetailed(settings: any): boolean {
  return ["showBounds", "showSu28Text", "showSu27", "showAngularTriad", "showCenterHours", "showCenterRamc",
    "outerDegreeTicks", "innerDegreeTicks", "zodiacBandRulers", "zodiacBandTriplicity"]
    .some((key) => settings?.[key] === true);
}

const WHEEL_STYLE_CYCLE: WheelArtType[] = [
  "classic",
  "hellenistic",
  "medieval",
  "northIndian",
  "southIndian",
];

function singleWheelBounds(params:any,isDiurnal:boolean){
  if(Number(params.termsVariant)===4){
    try{
      const saved=params.customTermsDay?JSON.stringify({day:params.customTermsDay,night:params.customTermsNight??null}):localStorage.getItem(PD_CUSTOM_TERMS_STORAGE);
      if(saved){
        const custom=parsePdCustomTerms(saved);
        const rows=(isDiurnal?custom.day:custom.night||custom.day) as [string,number][][];
        return Object.fromEntries(ZODIAC_SIGNS.map((sign,i)=>{
          let start=0;
          return [sign.id,rows[i].map(([owner,width])=>{const end=start+Number(width);const item=[owner[0].toUpperCase()+owner.slice(1).toLowerCase(),start,end];start=end;return item;})];
        }));
      }
    }catch{/* Invalid custom input falls back to the default bounds. */}
  }
  return termsTableForVariant(params.termsVariant,isDiurnal,TERMS_TABLES_BY_VARIANT,EGYPTIAN_TERMS,params);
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
  natalPresentation = false,
  panZoomEnabled = false,
  toolbarActions,
}: AstroWheelProps) {
  // Palette tokens directly from unified theme configuration SSOT
  const chartTokens = astroWheelPalette(theme);
  const referencePalette = settings?.referencePalette === true;
  const strokeColor = chartTokens.ringStroke;
  const strokeSubtle = chartTokens.ringStrokeSubtle;
  const backgroundGradient = chartTokens.wheelBg;
  const houseNumColor = chartTokens.houseNum;
  const minuteTextColor = chartTokens.minText;
  const degTextColor = chartTokens.degText;
  const retroColor = chartTokens.retroColor;
  const centerDiscFill = chartTokens.centerDisc;

  const [activeHover, setActiveHover] = useState<string | null>(null);
  const showAstroMeaning=useAstroMeaning();
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [sectOverride, setSectOverride] = useState<boolean | null>(null);
  const [showAspectLines, setShowAspectLines] = useState(true);

  const effectiveShowAspects = settings?.showAspectLines !== undefined ? settings.showAspectLines : showAspectLines;
  const effectiveShowPlanets = settings?.showPlanets !== undefined ? settings.showPlanets : true;
  const effectiveShowHouses = settings?.showHouses !== undefined ? settings.showHouses : true;
  const effectiveShowAngles = settings?.showAngles !== undefined ? settings.showAngles : true;

  const effectiveWheelStyle: WheelArtType =
    settings?.wheelStyle === "classical" || !settings?.wheelStyle
      ? "classic"
      : settings.wheelStyle;
  const isClassicWheel = effectiveWheelStyle === "classic";
  const desktopPanZoom = panZoomEnabled && !mobileCompact;
  const mobilePanZoom = panZoomEnabled && mobileCompact;
  const panZoom = usePanZoomViewport(desktopPanZoom, effectiveWheelStyle);
  const [mobileZoomed, setMobileZoomed] = useState(false);
  const mobileViewportRef = useRef<HTMLDivElement>(null);
  const zoomed = mobilePanZoom ? mobileZoomed : panZoom.zoomed;
  const toggleZoom = mobilePanZoom ? () => setMobileZoomed((value) => !value) : panZoom.toggleZoom;
  useLayoutEffect(() => {
    const viewport = mobileViewportRef.current;
    if (!mobileZoomed || !viewport) return;
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
    viewport.scrollTop = (viewport.scrollHeight - viewport.clientHeight) / 2;
  }, [mobileZoomed, mobilePanZoom]);

  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [wheelSize,setWheelSize]=useState(0);
  useEffect(()=>{
    const node=viewportRef.current;
    if(!node || !isClassicWheel) return;
    const measure=()=>{const rect=node.getBoundingClientRect();setWheelSize(Math.min(rect.width,rect.height));};
    measure();
    if(typeof ResizeObserver==='undefined'){
      window.addEventListener('resize',measure);
      return ()=>window.removeEventListener('resize',measure);
    }
    const observer=new ResizeObserver(measure);
    observer.observe(node);
    return ()=>observer.disconnect();
  },[isClassicWheel]);

  const handlePlanetMouseEnter = (planetId: string, e: React.MouseEvent) => {
    setActiveHover(planetId);
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setHoverPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  const handlePlanetMouseMove = (e: React.MouseEvent) => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setHoverPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  const handlePlanetMouseLeave = () => {
    setActiveHover(null);
    setHoverPos(null);
  };

  // Chart Data Extraction
  const r = chartData?.result || {};
  const c = r.chart || {};
  const rawHouseList: any[] = Array.isArray(c.houses) && c.houses.length > 0
    ? c.houses
    : Array.isArray(r.houses) && r.houses.length > 0
    ? r.houses
    : [];

  const rawObjects: any[] = Array.isArray(c.objects)
    ? c.objects
    : typeof r.planets === "object" && r.planets
    ? Object.values(r.planets)
    : [];

  // 1. Precise Cardinal Angles extraction (Ascendant, Descendant, Midheaven MC, Imum Coeli IC)
  const rawAscObj = rawObjects.find(
    (o: any) => o && (o.id === "Asc" || o.name === "Asc" || o.id === "ASC" || o.name === "ASC" || o.id === "Ascendant" || o.name === "Ascendant")
  );

  const rawHouse1 = rawHouseList.find(
    (h: any) => h && (h.id === "House1" || h.id === "house1" || h.id === "1" || h.house === 1 || h.num === 1)
  ) || rawHouseList[0];

  const axisAscLon =
    typeof c.axes?.Asc?.lon === "number" ? c.axes.Asc.lon :
    typeof r.axes?.Asc?.lon === "number" ? r.axes.Asc.lon :
    typeof c.asc?.lon === "number" ? c.asc.lon :
    typeof r.asc?.lon === "number" ? r.asc.lon :
    typeof r.asc === "number" ? r.asc : undefined;
  const suppliedAxis = (id: string, ...values: unknown[]) => {
    const value = values.find((item) => typeof item === "number" && Number.isFinite(item));
    return typeof value === "number" ? { id, lon: ((value % 360) + 360) % 360 } : null;
  };
  const suppliedAsc = suppliedAxis("Asc", rawAscObj?.lon, axisAscLon);
  const suppliedMc = suppliedAxis("MC", rawObjects.find((o: any) => o?.id === "MC" || o?.name === "MC")?.lon,
    c.axes?.MC?.lon, r.axes?.MC?.lon);
  const suppliedDesc = suppliedAxis("Desc", rawObjects.find((o: any) => o?.id === "Desc" || o?.name === "Desc")?.lon,
    c.axes?.Desc?.lon, r.axes?.Desc?.lon, suppliedAsc ? suppliedAsc.lon + 180 : undefined);
  const suppliedIc = suppliedAxis("IC", rawObjects.find((o: any) => o?.id === "IC" || o?.name === "IC")?.lon,
    c.axes?.IC?.lon, r.axes?.IC?.lon, suppliedMc ? suppliedMc.lon + 180 : undefined);

  // Reference charts rotate the first house cusp to the left, even when it differs from Asc.
  const ascLon: number =
    typeof orientationLon === 'number' && Number.isFinite(orientationLon)
      ? orientationLon
      : settings?.referenceAspects && typeof rawHouse1?.lon === "number"
      ? rawHouse1.lon
      : typeof rawAscObj?.lon === "number"
      ? rawAscObj.lon
      : typeof rawHouse1?.lon === "number"
      ? rawHouse1.lon
      : typeof axisAscLon === "number"
      ? axisAscLon
      : 0;

  // Ascendant details
  const ascSignIdx = Math.floor(((ascLon % 360) + 360) % 360 / 30);
  const ascSignObj = ZODIAC_SIGNS[ascSignIdx] || ZODIAC_SIGNS[0];
  const [ascDeg, ascMin] = splitDeg(rawAscObj?.signlon ?? (ascLon % 30));

  // Descendant details (opposite 180° on horizon)
  const descLon = (ascLon + 180) % 360;
  const descSignIdx = Math.floor(((descLon % 360) + 360) % 360 / 30);
  const descSignObj = ZODIAC_SIGNS[descSignIdx] || ZODIAC_SIGNS[0];
  const [descDeg, descMin] = splitDeg(descLon % 30);

  // MC details
  const rawMcObj = rawObjects.find(
    (o: any) => o && (o.id === "MC" || o.name === "MC" || o.id === "Midheaven")
  );
  const rawHouse10 = rawHouseList.find(
    (h: any) => h && (h.id === "House10" || h.id === "house10" || h.id === "10" || h.house === 10 || h.num === 10)
  );
  const mcLon: number =
    typeof rawMcObj?.lon === "number"
      ? rawMcObj.lon
      : typeof rawHouse10?.lon === "number"
      ? rawHouse10.lon
      : typeof c.axes?.MC?.lon === "number"
      ? c.axes.MC.lon
      : (ascLon + 270) % 360;

  const mcSignIdx = Math.floor(((mcLon % 360) + 360) % 360 / 30);
  const mcSignObj = ZODIAC_SIGNS[mcSignIdx] || ZODIAC_SIGNS[0];
  const [mcDeg, mcMin] = splitDeg(rawMcObj?.signlon ?? (mcLon % 30));

  // IC details
  const icLon = (mcLon + 180) % 360;
  const icSignIdx = Math.floor(((icLon % 360) + 360) % 360 / 30);
  const icSignObj = ZODIAC_SIGNS[icSignIdx] || ZODIAC_SIGNS[0];
  const [icDeg, icMin] = splitDeg(icLon % 30);

  // 12 Houses
  const houses: any[] = useMemo(() => {
    return synthesizeHouses(rawHouseList, ascLon);
  }, [rawHouseList, ascLon]);

  // The dice wheel spotlights the house of its rolled object. Trust the
  // backend's house assignment first: it includes the cusp-advance rule.
  const keyHouseIds = useMemo(() => {
    if (!Array.isArray(settings?.keyPlanets) || houses.length !== 12) return [];
    const selected = new Set<string>();
    for (const id of settings.keyPlanets) {
      const point = rawObjects.find((object: any) => object?.id === id);
      if (!point) continue;
      const assigned = typeof point.house === "number" ? `House${point.house}` : point.house;
      const house = houses.find((item: any) => item?.id === assigned);
      if (house) { selected.add(house.id); continue; }
      if (typeof point.lon !== "number" || !Number.isFinite(point.lon)) continue;
      const fallback = houses.find((item: any, index: number) => {
        if (typeof item?.lon !== "number" || !Number.isFinite(item.lon)) return false;
        const next = houses[(index + 1) % houses.length];
        const size = typeof item.size === "number" && Number.isFinite(item.size)
          ? item.size : ((next?.lon - item.lon + 360) % 360);
        return Number.isFinite(size) && ((point.lon - item.lon + 360) % 360) <= size;
      });
      if (fallback?.id) selected.add(fallback.id);
    }
    return [...selected];
  }, [settings?.keyPlanets, rawObjects, houses]);

  const isDiurnal = sectOverride !== null ? sectOverride : (c.isDiurnal ?? true);
  const boundsParams = chartData?.params || r.params || {};
  const centerExtras=referenceCenterExtras(c,boundsParams,!!settings?.showCenterHours,!!settings?.showCenterRamc);
  const angularTriads=settings?.showAngularTriad&&wheelSize/2-45>=240
    ? referenceAngularTriads(rawHouseList,boundsParams,!!c.isDiurnal) : [];
  const boundsTable = settings?.showBounds ? singleWheelBounds(boundsParams,isDiurnal) : undefined;
  const wantsSu27=isClassicWheel&&!!settings?.showSu27;
  const su27Data=wantsSu27?referenceSu27Data(r.guoStarSect):null;
  const referenceGeometry=settings?.referenceAspects ? referenceSingleWheelGeometry(wheelSize,effectiveShowPlanets,!!boundsTable,!!settings?.showSu28Text,settings?.showDegrees??true,!!su27Data) : null;

  const effectiveVisibleStars = settings?.visibleStars;
  const effectiveVisibleLots = settings?.visibleLots;
  const drawAspectsWithoutPlanets = Boolean(settings?.referenceAspects || settings?.aspectSelection);
  const mobileAxes = [suppliedAsc, suppliedDesc, suppliedMc, suppliedIc].filter((axis): axis is {id:string;lon:number} =>
    !!axis && (!effectiveVisibleStars || isStarSelected(axis.id, effectiveVisibleStars)));
  const CARDINAL_AXIS_IDS = useMemo(() => new Set(["Asc", "Desc", "MC", "IC", "ASC", "DSC"]), []);

  // Reference wheels render actual cardinal objects in the same band as planets.
  const planets = useMemo(() => {
    const lots: any[] = Array.isArray(effectiveVisibleLots)&&Array.isArray(r.lots)
      ? r.lots.filter((o:any)=>effectiveVisibleLots.includes(o?.id)&&!rawObjects.some((p:any)=>p?.id===o?.id)) : [];
    return [...rawObjects,...lots]
      .filter((o: any) => typeof o?.lon === "number" && !isNaN(o.lon))
      .filter((o: any) => {
        const id = o.id || o.name || "";
        if (CARDINAL_AXIS_IDS.has(id) && !settings?.referenceAspects && !settings?.includeAxisObjects) return false;
        if (!effectiveShowPlanets && !drawAspectsWithoutPlanets) return false;
        if (Array.isArray(effectiveVisibleLots)&&effectiveVisibleLots.includes(id)) return true;
        if (!effectiveVisibleStars || !Array.isArray(effectiveVisibleStars)) return true;
        return isStarSelected(id, effectiveVisibleStars);
      })
      .map((o: any) => {
        const id = o.id || o.name || "";
        const signIdx = Math.floor(((o.lon % 360) + 360) % 360 / 30);
        const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
        const signDeg = typeof o.signlon === "number" ? o.signlon : o.lon % 30;
        const [deg, min] = settings?.referenceAspects ? splitReferenceDegree(signDeg) : splitDeg(signDeg);
        const isRetrograde = o.movedir === "Retrograde" || (typeof o.lonspeed === "number" && o.lonspeed < 0);
        const customGlyph = ASTRO_GLYPHS.planets[id] || (Array.isArray(effectiveVisibleLots)&&effectiveVisibleLots.includes(id) ? AstroMsg[id] : undefined);
        const glyph = customGlyph || UNICODE_FALLBACK.planets[id] || id;
        const motionState = isRetrograde ? "retrograde" : o.movedir === "Direct" || (typeof o.lonspeed === "number" && Number.isFinite(o.lonspeed) && o.lonspeed > 0) ? "direct" : (typeof o.lonspeed === "number" && Number.isFinite(o.lonspeed) && o.lonspeed === 0) ? "stationary" : "unknown";
        const zh = PLANET_ZH[id] || id;
        const signZh = (signObj.zh || "") + "座";
        const houseNum = astroWheelHouseNumber(o.house, o.lon, houses);

        return {
          ...o,
          id,
          zh,
          glyph,
          glyphIsLabel:!customGlyph,
          sign: signObj.id,
          signZh,
          signGlyph: signObj.glyph,
          signSym: signObj.sym,
          signColor: signObj.color,
          deg,
          min,
          isRetrograde,
          motionState,
          house: houseNum,
        };
      });
  }, [rawObjects, r.lots, houses, effectiveShowPlanets, effectiveVisibleStars, effectiveVisibleLots, CARDINAL_AXIS_IDS, settings?.referenceAspects, settings?.includeAxisObjects, drawAspectsWithoutPlanets]);

  // Anti-collision De-clustering for Planets
  const positionedPoints = useMemo(() => {
    let minAngle = 7.5;
    if (referenceGeometry && planets.length > 1) {
      // Reference labels have a fixed pixel size. A smaller wheel needs more
      // angular room to keep those glyphs apart; wide wheels retain 7.5°.
      const glyphWidth = ((settings?.showDegrees ?? true) ? 30 : 43) + 2;
      const ratio = Math.min(1, glyphWidth * referenceGeometry.scale / (2 * referenceGeometry.planetText));
      const needed = 2 * Math.asin(ratio) * 180 / Math.PI;
      minAngle = Math.max(7.5, Math.min(needed, Math.max(7.5, 360 / planets.length)));
    }
    return declusterPlanets([...planets], minAngle);
  }, [planets, referenceGeometry?.planetText, referenceGeometry?.scale, settings?.showDegrees]);
  const sortedPlanets = useMemo(()=>settings?.referenceAspects||settings?.includeAxisObjects ? positionedPoints : positionedPoints.filter(p=>!CARDINAL_AXIS_IDS.has(p.id)),[positionedPoints,CARDINAL_AXIS_IDS,settings?.referenceAspects,settings?.includeAxisObjects]);

  // Calculate Aspect Lines & Midpoint Symbols
  const aspectsList = useMemo(() => {
    const aspectRadius=referenceGeometry?.aspect ?? (settings?.referenceAspects ? (effectiveShowPlanets?R_ASPECT:referenceHiddenPlanetRadii(!!boundsTable).aspect)-(su27Data?90:0) : su27Data?R_ASPECT-90:undefined);
    return calculateAspectLines(r.aspects?.normalAsp, settings?.referenceAspects?positionedPoints:sortedPlanets, ascLon,aspectRadius,settings?.referenceAspects, settings?.aspectSelection);
  }, [r.aspects, sortedPlanets, positionedPoints, ascLon,settings?.referenceAspects,settings?.aspectSelection,effectiveShowPlanets,boundsTable,referenceGeometry?.aspect,!!su27Data]);

  // Major Angle Objects: ASC, DSC, MC, IC
  const ascObj = useMemo(() => {
    return { lon: ascLon, deg: ascDeg, min: ascMin, sign: ascSignObj };
  }, [ascLon, ascDeg, ascMin, ascSignObj]);

  const descObj = useMemo(() => {
    return { lon: descLon, deg: descDeg, min: descMin, sign: descSignObj };
  }, [descLon, descDeg, descMin, descSignObj]);

  const mcObj = useMemo(() => {
    return { lon: mcLon, deg: mcDeg, min: mcMin, sign: mcSignObj };
  }, [mcLon, mcDeg, mcMin, mcSignObj]);

  const icObj = useMemo(() => {
    return { lon: icLon, deg: icDeg, min: icMin, sign: icSignObj };
  }, [icLon, icDeg, icMin, icSignObj]);

  const natalLegend = natalPresentation && isClassicWheel
    ? ASTRO_ASPECT_CHOICES.filter(({ id }) => settings?.aspectSelection?.enabled.includes(id))
    : null;
  const wrapWheel = (wheel: React.ReactNode) => desktopPanZoom ? (
    <div className="astro-wheel-pan-zoom" ref={panZoom.viewportRef} role="group"
      aria-label="星盘缩放与拖动" aria-description="加减键缩放，方向键移动，数字 0 还原"
      tabIndex={0} {...panZoom.viewportEvents}>
      <div className="astro-wheel-pan-zoom-content" ref={panZoom.contentRef}>{wheel}</div>
    </div>
  ) : wheel;
  const zoomLabel = zoomed ? "还原星盘" : "放大星盘";
  const zoomControl = panZoomEnabled && <ShadcnButton size="icon-sm" variant="outline" type="button"
    aria-label={zoomLabel} aria-pressed={zoomed} title={desktopPanZoom && !zoomed ? "放大星盘（也可滚轮缩放）" : zoomLabel}
    onClick={toggleZoom}>
    {zoomed ? <Scan aria-hidden="true" /> : <ZoomIn aria-hidden="true" />}
  </ShadcnButton>;
  const sectTitle = isDiurnal ? "日生盘模式（点击切换夜生盘）" : "夜生盘模式（点击切换日生盘）";
  const toggleSect = () => setSectOverride((prev) => (prev === null ? !isDiurnal : !prev));
  const wheelViewport = (
    <div className="wheel-svg-viewport" ref={viewportRef}>
      {wrapWheel(isClassicWheel && mobileCompact && !mobileZoomed && !mobileWheelNeedsDetailed(settings) ? (
        <MobileAstroWheelSvg background={backgroundGradient} surface={centerDiscFill} line={strokeColor}
          subtleLine={strokeSubtle} text={degTextColor} houseText={houseNumColor} retroColor={retroColor}
          ascLon={ascLon} houses={houses} points={sortedPlanets.filter((point) => Number.isFinite(point.lon))}
          aspects={aspectsList} showHouses={effectiveShowHouses} showPlanets={effectiveShowPlanets}
          showAspects={effectiveShowAspects} showAngles={effectiveShowAngles} axes={mobileAxes}
          colorWithSign={settings?.referencePointStyle?.colorWithSign}
          selectedId={selectedId} onSelectObject={onSelectObject} ariaLabel={ariaLabel} />
      ) : isClassicWheel ? (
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
          houses={houses}
          effectiveShowAngles={effectiveShowAngles}
          showCuspDegrees={settings?.showCuspDegrees}
          referenceAngleLines={settings?.referenceAngleLines}
          referenceAxisPoints={rawObjects.filter((p:any)=>['Asc','Desc','MC','IC'].includes(p?.id)&&typeof p.lon==='number'&&Number.isFinite(p.lon))}
          boundsTable={boundsTable}
          boundsColorWithSign={settings?.boundsColorWithSign}
          outerDegreeTicks={settings?.outerDegreeTicks}
          innerDegreeTicks={settings?.innerDegreeTicks}
          ascObj={ascObj}
          descObj={descObj}
          mcObj={mcObj}
          effectiveShowAspects={effectiveShowAspects}
          referenceAspectStyle={!!settings?.referenceAspects}
          referencePalette={referencePalette}
          referenceGeometry={referenceGeometry}
          centerExtras={centerExtras}
          centerExtrasScale={wheelSize>0?800/wheelSize:1}
          angularTriads={angularTriads}
          angularTriadScale={wheelSize>0?800/wheelSize:1}
          showSu28Text={!!settings?.showSu28Text}
          fixedStarSu28={c.fixedStarSu28}
          su27Data={su27Data}
          aspectsList={aspectsList}
          effectiveShowPlanets={effectiveShowPlanets}
          effectiveShowDegrees={settings?.showDegrees ?? true}
          referencePointStyle={settings?.referencePointStyle}
          zodiacBand={settings?.zodiacBand ?? (settings?.ringStyle === "original" || settings?.ringStyle === "double")}
          zodiacHighlightSign={settings?.zodiacHighlightSign}
          zodiacBandRulers={settings?.zodiacBandRulers}
          zodiacBandTriplicity={settings?.zodiacBandTriplicity}
          zodiacBandTriplicitySystem={boundsParams.triplicity}
          zodiacBandDiurnal={!!c.isDiurnal}
          keyHouseIds={keyHouseIds}
          horaryOverlay={settings?.horaryOverlay}
          horaryObjects={rawObjects}
          sortedPlanets={sortedPlanets}
          activeHover={activeHover}
          effectiveVisibleStars={effectiveVisibleStars}
          ascLon={ascLon}
          onPlanetMouseEnter={handlePlanetMouseEnter}
          onPlanetMouseMove={handlePlanetMouseMove}
          onPlanetMouseLeave={handlePlanetMouseLeave}
          onSelectObject={onSelectObject}
          selectedId={selectedId}
          ariaLabel={ariaLabel}
          natalPresentation={natalPresentation}
        />
      ) : (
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
            onPlanetHover={handlePlanetMouseEnter}
            onPlanetMove={handlePlanetMouseMove}
            onPlanetLeave={handlePlanetMouseLeave}
            onSelectObject={onSelectObject}
            selectedId={selectedId}
          />
        </div>
      ))}
    </div>
  );
  return (
    <div className="pc-astro-wheel-container" data-natal-wheel={natalPresentation || undefined}
      data-wheel-art={natalPresentation ? effectiveWheelStyle : undefined} ref={containerRef}>
      {showToolbar && (natalPresentation ? (
        <div className="astro-natal-wheel-tools" role="group" aria-label="星盘视图控制">
          <ShadcnButton size="icon-sm" variant="outline" type="button" aria-label="日夜盘切换"
            aria-pressed={!isDiurnal} title={sectTitle} onClick={toggleSect}>
            {isDiurnal ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </ShadcnButton>
          {zoomControl}
          {toolbarActions}
        </div>
      ) : <div className="wheel-toolbar" role="toolbar" aria-label="星盘视图控制">
        {/* Day / Night Sect Mode Toggle */}
        <ShadcnButton unstyled
          type="button"
          className="wheel-tool-btn"
          onClick={toggleSect}
          title={sectTitle}
          aria-label="日夜盘切换"
        >
          {isDiurnal ? "日盘" : "夜盘"}
        </ShadcnButton>

        {/* Aspect Lines Toggle */}
        <ShadcnButton unstyled
          type="button"
          className={`wheel-tool-btn ${effectiveShowAspects ? "active" : ""}`}
          aria-pressed={effectiveShowAspects}
          onClick={() => onToggleAspectLines ? onToggleAspectLines(!effectiveShowAspects) : setShowAspectLines((v) => !v)}
          title="切换相位线显示"
          aria-label="相位线切换"
        >
          {effectiveShowAspects ? "相位: 开" : "相位: 关"}
        </ShadcnButton>

        <span className="toolbar-separator" />

        {/* Style Badge / Quick Switcher */}
        {onCycleWheelStyle ? (
          <ShadcnButton unstyled
            type="button"
            className="wheel-tool-btn wheel-art-badge-btn"
            onClick={() => {
              const idx = WHEEL_STYLE_CYCLE.indexOf(effectiveWheelStyle);
              const next = WHEEL_STYLE_CYCLE[(idx + 1) % WHEEL_STYLE_CYCLE.length];
              onCycleWheelStyle(next);
            }}
            title="点击一键切换盘面美术形态（经典圆盘 / 希腊盘 / 中世纪盘 / 北印盘 / 南印盘）"
            aria-label="切换星盘美术样式"
          >
            {effectiveWheelStyle === "classic"
              ? "经典圆盘 ⟳"
              : effectiveWheelStyle === "hellenistic"
              ? "希腊盘 ⟳"
              : effectiveWheelStyle === "medieval"
              ? "中世纪盘 ⟳"
              : effectiveWheelStyle === "northIndian"
              ? "北印度盘 ⟳"
              : "▦ 南印度盘 ⟳"}
          </ShadcnButton>
        ) : (
          <span className="wheel-art-badge" title="当前星盘盘面美术形态">
            {effectiveWheelStyle === "classic"
              ? "经典圆盘"
              : effectiveWheelStyle === "hellenistic"
              ? "希腊盘"
              : effectiveWheelStyle === "medieval"
              ? "中世纪盘"
              : effectiveWheelStyle === "northIndian"
              ? "北印度盘"
              : "▦ 南印度盘"}
          </span>
        )}
        {zoomControl}
        {toolbarActions}
      </div>)}

      {wantsSu27&&!su27Data&&<p role="status">当前盘缺少完整二十七宿资料</p>}
      {mobilePanZoom ? <>
        {mobileZoomed && <p className="astro-mobile-zoom-hint">上下左右滑动查看</p>}
        <div className="astro-mobile-wheel-viewport" ref={mobileViewportRef} data-zoomed={mobileZoomed || undefined}
          role={mobileZoomed ? "region" : undefined} tabIndex={mobileZoomed ? 0 : undefined}
          aria-label={mobileZoomed ? "放大星盘，可上下左右滑动" : undefined}>
          <div className="astro-mobile-wheel-content">{wheelViewport}</div>
        </div>
      </> : wheelViewport}
      {su27Data&&<ReferenceSu27MobileList data={su27Data}/>}

      {/* Floating Active Planet Card */}
      {!panZoom.viewportEvents["data-dragging"] && !(showAstroMeaning&&activeHover&&planetMeaning(activeHover,sortedPlanets.find(p=>p.id===activeHover)?.lon))&&<AstroWheelPopover
        activeHover={activeHover}
        hoverPos={hoverPos}
        containerRef={containerRef}
        sortedPlanets={sortedPlanets}
        aspectsList={aspectsList}
      />}

      {/* Classical Aspect Legend aligned with PC */}
      {showLegend && (!natalPresentation || isClassicWheel) && (natalLegend ? effectiveShowAspects && natalLegend.length > 0 && <div className="wheel-aspect-legend" aria-label="盘面相位图例">
        {natalLegend.map(({ id, degree, name, glyph }) => <span className="legend-item" key={id}>
          <i aria-hidden="true" style={{ color: `var(--xy-natal-aspect-${degree}, ${ASP_COLORS[degree] ?? "#d7a94f"})` }}>{glyph}</i>
          {name} {degree}°
        </span>)}
      </div> : <div className="wheel-aspect-legend">
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[120] }} />
          <span style={{ fontFamily: "ywastrochart", marginRight: 2 }}>S</span> 拱 120°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[60] }} />
          <span style={{ fontFamily: "ywastrochart", marginRight: 2 }}>P</span> 六合 60°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[90] }} />
          <span style={{ fontFamily: "ywastrochart", marginRight: 2 }}>R</span> 刑 90°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[180] }} />
          <span style={{ fontFamily: "ywastrochart", marginRight: 2 }}>W</span> 冲 180°
        </span>
        <span className="legend-item">
          <i className="legend-dot" style={{ background: ASP_COLORS[0] }} />
          <span style={{ fontFamily: "ywastrochart", marginRight: 2 }}>M</span> 合 0°
        </span>
      </div>)}
    </div>
  );
}
