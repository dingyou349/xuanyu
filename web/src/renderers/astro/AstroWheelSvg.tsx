import React from "react";
import {
  ZODIAC_SIGNS,
  ZODIAC_GLYPH_FONT,
  HOUSE_ZH_NAMES,
  splitDeg,
  splitReferenceDegree,
} from "./astroConstants";
import { ZodiacSvgGlyph } from "./ZodiacGlyph";
import {
  CX,
  CY,
  R_OUTER,
  R_CUSP_DEG,
  R_CUSP_IN,
  R_HOUSE_DIV,
  R_ASPECT,
  R_HOUSE_NUM,
  referenceHiddenPlanetRadii,
  referenceSingleWheelGeometry,
  toCoord,
  type AspectLineItem,
} from "./astroWheelMath";
import { isStarSelected } from "../AstroSettingsSidebar";
import type {CenterExtra} from './referenceCenterExtras';
import type {AngularTriad} from './referenceAngularTriads';
import {referenceSu28Text} from './referenceSu28';
import {ReferenceSu27Rings,type Su27Data} from './referenceSu27';
import {aspectMeaning,houseMeaning,meaningLabel,planetMeaning,signMeaning,useAstroMeaningTooltip} from './AstroMeaningTooltip';
import {resolveTripletForSign} from '../../ai/original/astro/triplicityRulers';
import {ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT} from './astroWheelPresentation';
// @ts-expect-error source JS module
import {AstroMsg} from "../astroClassical/astroText";
// @ts-expect-error source JS module
import {SignsProp} from "../astroClassical/astroConst";
// @ts-expect-error source JS module
import {AstroColor as DARK_REFERENCE_COLORS} from "../astroClassical/astroColor8";

export interface AstroWheelSvgProps {
  backgroundGradient: string;
  strokeColor: string;
  strokeSubtle: string;
  houseNumColor: string;
  minuteTextColor: string;
  degTextColor: string;
  retroColor: string;
  centerDiscFill: string;
  effectiveShowHouses: boolean;
  houses: any[];
  effectiveShowAngles: boolean;
  showCuspDegrees?: boolean;
  referenceAngleLines?: boolean;
  referenceAxisPoints?: Array<{id:string;lon:number}>;
  boundsTable?: Record<string,Array<[string,number,number]>>;
  boundsColorWithSign?: boolean;
  outerDegreeTicks?: boolean;
  innerDegreeTicks?: boolean;
  ascObj: any;
  descObj?: any;
  mcObj: any;
  effectiveShowAspects: boolean;
  referenceAspectStyle?: boolean;
  natalPresentation?: boolean;
  referencePalette?: boolean;
  referenceGeometry?: ReturnType<typeof referenceSingleWheelGeometry>;
  centerExtras?: CenterExtra[];
  centerExtrasScale?: number;
  angularTriads?: AngularTriad[];
  angularTriadScale?: number;
  showSu28Text?: boolean;
  fixedStarSu28?: any[];
  su27Data?: Su27Data|null;
  aspectsList: AspectLineItem[];
  effectiveShowPlanets: boolean;
  effectiveShowDegrees?: boolean;
  referencePointStyle?: {colorWithSign:boolean;textForward:boolean};
  zodiacBand?: boolean;
  zodiacHighlightSign?: string|null;
  zodiacBandRulers?: boolean;
  zodiacBandTriplicity?: boolean;
  zodiacBandTriplicitySystem?: string;
  zodiacBandDiurnal?: boolean;
  keyHouseIds?: string[];
  horaryOverlay?: any;
  horaryObjects?: any[];
  sortedPlanets: any[];
  activeHover: string | null;
  effectiveVisibleStars: any;
  ascLon: number;
  onPlanetMouseEnter: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMouseMove: (e: React.MouseEvent) => void;
  onPlanetMouseLeave: () => void;
  onSelectObject?: (obj: any, trigger: SVGElement) => boolean | void;
  selectedId?: string | null;
  ariaLabel?: string;
}

export function AstroWheelSvg({
  backgroundGradient,
  strokeColor,
  strokeSubtle,
  houseNumColor,
  minuteTextColor,
  degTextColor,
  retroColor,
  centerDiscFill,
  effectiveShowHouses,
  houses,
  effectiveShowAngles,
  showCuspDegrees = true,
  referenceAngleLines,
  referenceAxisPoints = [],
  boundsTable,
  boundsColorWithSign = true,
  outerDegreeTicks = false,
  innerDegreeTicks = false,
  ascObj,
  mcObj,
  effectiveShowAspects,
  referenceAspectStyle = false,
  natalPresentation = false,
  referencePalette = false,
  referenceGeometry,
  centerExtras = [],
  centerExtrasScale = 1,
  angularTriads = [],
  angularTriadScale = 1,
  showSu28Text = false,
  fixedStarSu28,
  su27Data,
  aspectsList,
  effectiveShowPlanets,
  effectiveShowDegrees = true,
  referencePointStyle,
  zodiacBand = false,
  zodiacHighlightSign,
  zodiacBandRulers = false,
  zodiacBandTriplicity = false,
  zodiacBandTriplicitySystem = 'Dorothean',
  zodiacBandDiurnal = true,
  keyHouseIds = [],
  horaryOverlay,
  horaryObjects = [],
  sortedPlanets,
  activeHover,
  effectiveVisibleStars,
  ascLon,
  onPlanetMouseEnter,
  onPlanetMouseMove,
  onPlanetMouseLeave,
  onSelectObject,
  selectedId,
  ariaLabel = "PC端高精度古典占星盘 · 实际行星黄经",
}: AstroWheelSvgProps) {
  const meaning=useAstroMeaningTooltip();
  React.useEffect(()=>meaning.close(),[sortedPlanets,houses,aspectsList,meaning.close]);
  const coord = (lon: number, radius: number) => toCoord(lon, radius, ascLon);
  const hiddenPlanetRadii=referenceAngleLines!==undefined&&!effectiveShowPlanets ? referenceHiddenPlanetRadii(!!boundsTable) : null;
  const outerRadius=referenceGeometry?.outer??R_OUTER;
  const cuspInner=referenceGeometry?.cuspInner??R_CUSP_IN;
  const cuspText=referenceGeometry?.cuspText??R_CUSP_DEG;
  const scale=referenceGeometry?.scale??1;
  const planetOuter=referenceGeometry?.planetOuter??(R_CUSP_IN-(boundsTable?20:0));
  const houseOuter=referenceGeometry?.houseOuter??hiddenPlanetRadii?.houseOuter??R_HOUSE_DIV;
  const houseInner=referenceGeometry?.houseInner??hiddenPlanetRadii?.aspect??R_ASPECT;
  const houseNumberRadius=referenceGeometry?.houseNumber??(hiddenPlanetRadii ? (houseOuter+houseInner)/2 : R_HOUSE_NUM);
  const aspectRadius=referenceGeometry?.aspect ?? (houseInner - (su27Data ? 90 : 0));
  const referenceSectors=referencePalette&&!!referenceGeometry&&referenceAngleLines!==undefined;
  const sectorPath=(from:number,to:number,outer:number,inner:number)=>{
    const a=coord(from,outer),b=coord(to,outer),c=coord(to,inner),d=coord(from,inner);
    const large=((to-from+360)%360)>180?1:0;
    return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 1 ${d.x} ${d.y} Z`;
  };
  const signPaint=(_id:string,fallback:string)=>natalPresentation
    ? `color-mix(in srgb, ${fallback} 52%, var(--xy-text))`
    : fallback;
  const planetPaint=(_fallback:string)=>degTextColor;

  return (<>
    <svg
      data-reference-palette={referencePalette ? 'true' : undefined}
      viewBox="0 0 800 800"
      className="pc-astro-svg"
      style={{
        width: natalPresentation ? undefined : "100%",
        height: natalPresentation ? undefined : "100%",
        aspectRatio: "1 / 1",
        background: natalPresentation ? undefined : backgroundGradient,
        borderRadius: "50%",
      }}
      role={natalPresentation && onSelectObject ? "group" : "img"}
      aria-label={ariaLabel}
    >
      <defs>
        {/* Subtle glow filter for active objects */}
        <filter id="planet-hover-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {natalPresentation && <circle cx={CX} cy={CY} r={outerRadius} className="natal-wheel-backplate" />}
      {/* ================================================================
          CONCENTRIC BOUNDARY RINGS
          ================================================================ */}
      {/* Outermost rim */}
      {!(referenceSectors&&zodiacBand)&&<circle cx={CX} cy={CY} r={outerRadius} fill="none" stroke={strokeColor} strokeWidth={referenceSectors?1.35*scale:1.2} />}
      {outerDegreeTicks && Array.from({length:360},(_,i)=>{
        const length=(i%10===0?9:i%5===0?6:3)*scale;
        const a=coord(i,outerRadius),b=coord(i,outerRadius+length);
        return <line key={`outer-${i}`} data-degree-tick="outer" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth={scale}/>;
      })}

      {/* Outer House Cusp degree band inner ring */}
      {!(referenceSectors&&zodiacBand)&&<circle cx={CX} cy={CY} r={cuspInner} fill="none" stroke={strokeColor} strokeWidth={referenceSectors?1.1*scale:1} opacity={referenceSectors?1:0.8} />}
      {!zodiacBand && referenceAngleLines!==undefined && !showCuspDegrees && houses.map((house,idx)=>{
        const a=coord(house.lon,outerRadius),b=coord(house.lon,cuspInner);
        return <line key={`cusp-sector-${house.id||idx}`} data-reference-cusp-sector={house.id||idx+1} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth={referenceGeometry?scale:1}/>;
      })}

      {zodiacBand && ZODIAC_SIGNS.map((sign,index)=>{
        const from=index*30,to=from+30;
        const a=coord(from,outerRadius),b=coord(to,outerRadius),c=coord(to,cuspInner),d=coord(from,cuspInner);
        const selected=ZODIAC_SIGNS.findIndex(s=>s.id===zodiacHighlightSign);
        const offset=(index-selected+12)%12;
        const highlight=selected>=0?(offset===0?'primary':[3,6,9].includes(offset)?'angular':null):null;
        const info=SignsProp[sign.id]||{};
        const labels:string[]=zodiacBandRulers?[info.Ruler,sign.id,...(info.Exalt?[info.Exalt]:[])]:[sign.id];
        if(zodiacBandTriplicity){
          labels.push('三');
          const trip=zodiacBandTriplicitySystem!=='Dorothean'?
            resolveTripletForSign(sign.id,zodiacBandTriplicitySystem,zodiacBandDiurnal):null;
          const original=info.Trip||[];
          labels.push(...(trip||[original[zodiacBandDiurnal?0:1],original[zodiacBandDiurnal?1:0],original[2]]).filter(Boolean));
        }
        const signIndex=labels.indexOf(sign.id),tripIndex=labels.indexOf('三');
        const glyphScale=referenceGeometry?.scale??centerExtrasScale;
        const path=`M ${a.x} ${a.y} A ${outerRadius} ${outerRadius} 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${cuspInner} ${cuspInner} 0 0 1 ${d.x} ${d.y} Z`;
        return <g key={`zodiac-${sign.id}`} data-zodiac-band={sign.id}>
          <path d={path} fill={sign.color} fillOpacity="0.16" stroke={strokeColor} strokeWidth={glyphScale}/>
          {highlight&&<path data-zr-highlight={highlight} data-zr-sign={sign.id} d={path}
            fill={highlight==='primary'?'var(--horosa-accent)':'var(--horosa-direction-level-2)'}
            fillOpacity={highlight==='primary'?0.26:0.13} stroke={highlight==='primary'?'var(--horosa-accent)':'var(--horosa-direction-level-2)'}
            strokeWidth={(highlight==='primary'?2.4:1.6)*glyphScale} pointerEvents="none"/>}
          <g {...meaning.trigger(signMeaning(sign.id),`${sign.zh}座`)}>
            {labels.map((id,idx)=>{
              let angle=from+15+(tripIndex>0?5:0);
              if(idx!==signIndex){const delta=signIndex-idx;angle+=tripIndex>0&&idx>=tripIndex?-2+delta*3:delta*4;}
              const position=coord(angle,cuspText),rotation=referencePointStyle?.textForward?0:ascLon-90-angle;
              const color=id===sign.id||referencePointStyle?.colorWithSign
                ?signPaint(sign.id,sign.color):planetPaint(DARK_REFERENCE_COLORS[id]||sign.color);
              const positionProps = {
                x: position.x, y: position.y, transform: `rotate(${rotation} ${position.x} ${position.y})`,
                textAnchor: "middle" as const, dominantBaseline: "central" as const, fill: color,
              };
              return id === sign.id
                ? <ZodiacSvgGlyph key={`${id}-${idx}`} data-zodiac-label={id} {...positionProps} fontSize={24*glyphScale} sign={sign}/>
                : <text key={`${id}-${idx}`} data-zodiac-label={id} {...positionProps}
                    fontFamily={ASTRO_WHEEL_GLYPH_FONT} fontSize={12*glyphScale}>{id==='三'?'':AstroMsg[id]||id}</text>;
            })}
          </g>
        </g>;
      })}

      {boundsTable && ZODIAC_SIGNS.flatMap((sign, i)=>(boundsTable[sign.id]||[]).map(([owner,start,end])=>{
        const outer=cuspInner,inner=outer-20*scale,from=i*30+start,to=i*30+end,mid=(from+to)/2;
        const a=coord(from,outer),b=coord(to,outer),c=coord(to,inner),d=coord(from,inner),label=coord(mid,(outer+inner)/2);
        const color=boundsColorWithSign?signPaint(sign.id,sign.color):planetPaint(DARK_REFERENCE_COLORS[owner]||(referencePalette?strokeColor:degTextColor));
        return <g key={`${sign.id}:${start}`} data-single-term-sign={sign.id} data-term-owner={owner} data-term-start={start} data-term-end={end}>
          <path d={`M ${a.x} ${a.y} A ${outer} ${outer} 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 0 1 ${d.x} ${d.y} Z`} fill="none" stroke={strokeColor} strokeWidth={referenceGeometry?scale:1}/>
          <text x={label.x} y={label.y} transform={`rotate(${ascLon-90-mid} ${label.x} ${label.y})`} textAnchor="middle" dominantBaseline="central" fontFamily="ywastrochart" fontSize={referenceGeometry?13*scale:13} fill={color}>{AstroMsg[owner]}</text>
        </g>;
      }))}

      {/* House numbers outer boundary ring */}
      {!referenceSectors&&<circle cx={CX} cy={CY} r={houseOuter} fill="none" stroke={strokeColor} strokeWidth="1" opacity="0.85" />}
      {innerDegreeTicks && Array.from({length:360},(_,i)=>{
        const length=(i%10===0?9:i%5===0?6:3)*scale;
        const a=coord(i,houseOuter),b=coord(i,houseOuter-length);
        return <line key={`inner-${i}`} data-degree-tick="inner" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth={scale}/>;
      })}

      {/* Central Aspect Circle */}
      {!referenceSectors&&<circle cx={CX} cy={CY} r={houseInner} fill="none" stroke={strokeColor} strokeWidth="1.2" />}

      {referenceSectors&&effectiveShowPlanets&&effectiveShowHouses&&houses.map((house,idx)=>{
        const next=houses[(idx+1)%houses.length];
        return <path key={`planet-sector-${house.id||idx}`} data-reference-planet-sector={house.id||idx+1}
          data-reference-planet-outer={planetOuter}
          d={sectorPath(house.lon,next.lon,planetOuter,houseOuter)} fill="none" stroke={strokeColor} strokeWidth={scale}/>;
      })}

      {/* ================================================================
          12 HOUSES: RADIAL LINES & HOUSE NUMBERS
          ================================================================ */}
      {effectiveShowHouses &&
        houses.map((house, idx) => {
          const nextHouse = houses[(idx + 1) % houses.length];
          const pAsp = coord(house.lon, houseInner);
          const pOuter = coord(house.lon, referenceAngleLines===undefined?R_OUTER:houseOuter);
          const isAngle = idx === 0 || idx === 3 || idx === 6 || idx === 9;

          // Midpoint of house sector for House Number
          let houseSpan = nextHouse ? (nextHouse.lon - house.lon + 360) % 360 : 30;
          const midHouseLon = (house.lon + houseSpan / 2) % 360;
          const pNum = coord(midHouseLon, houseNumberRadius);

          return (
            <g key={`house-${house.id || idx}`} className="house-radial-sector">
              {/* House Radial Boundary Line extending from R_ASPECT to R_OUTER */}
              {referenceSectors?<path data-reference-house-sector={house.id||idx+1}
                d={sectorPath(house.lon,nextHouse.lon,houseOuter,houseInner)}
                fill={centerDiscFill} fillOpacity="0.36" stroke={strokeColor} strokeWidth={scale}/>:<line
                x1={pAsp.x}
                y1={pAsp.y}
                x2={pOuter.x}
                y2={pOuter.y}
                stroke={isAngle ? strokeColor : strokeSubtle}
                strokeWidth={isAngle ? 1.5 : 0.8}
              />}

              {/* House Number (1-12) */}
              <text
                data-meaning-house={house.id||`House${idx+1}`}
                {...meaning.trigger(houseMeaning(house.id||`House${idx+1}`),`第${idx+1}宫`)}
                x={pNum.x}
                y={pNum.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill={referenceGeometry ? strokeColor : (isAngle ? degTextColor : houseNumColor)}
                stroke={referenceGeometry ? 'none' : undefined}
                fontSize={referenceGeometry ? 17 * scale : 15}
                fontFamily={referenceGeometry ? '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif' : "'Helvetica Light', -apple-system, sans-serif"}
                fontWeight={referenceGeometry ? 400 : 300}
              >
                {idx + 1}
              </text>
            </g>
          );
        })}

      {/* ================================================================
          OUTER HOUSE CUSP DEGREE LABELS (PC EXACT ALIGNMENT)
          Degree + Sign Glyph in ywastrochart + Minutes along outer rim
          ================================================================ */}
      {!zodiacBand && showCuspDegrees && houses.map((house, idx) => {
        const [cDeg, cMin] = (referenceAngleLines!==undefined?splitReferenceDegree:splitDeg)(house.signlon ?? (house.lon % 30));
        const signIdx = Math.floor(((house.lon % 360) + 360) % 360 / 30);
        const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];

        // Position components along the cusp angle
        // At radius R_CUSP_DEG:
        // The reference offsets degree and minute labels by 3.6° from the cusp.
        const pSign = coord(house.lon, cuspText);
        const offset = referenceGeometry ? 3.6 : 2.8;
        const pDeg = coord(house.lon + offset, cuspText);
        const pMin = coord(house.lon - offset, cuspText);
        return (
          <g key={`cusp-label-${idx}`} className="cusp-outer-label" data-cusp-degree={house.id || idx+1}>
            {/* Degree Number (Gold) */}
            <text
              x={pDeg.x}
              y={pDeg.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill={referenceGeometry ? strokeColor : degTextColor}
              stroke={referenceGeometry ? 'none' : undefined}
              fontSize={referenceGeometry ? 15 * scale : 12.5}
              fontFamily={referenceGeometry ? "'Helvetica Light'" : "'Helvetica Light', -apple-system, sans-serif"}
              fontWeight={referenceGeometry ? 600 : 400}
            >
              {cDeg}{referenceAngleLines!==undefined?'º':'°'}
            </text>

            {/* Zodiac Sign Glyph (ywastrochart font, colored by Element) */}
            <ZodiacSvgGlyph
              data-meaning-sign={signObj.id}
              {...meaning.trigger(signMeaning(signObj.id),`${signObj.zh}座`)}
              x={pSign.x}
              y={pSign.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill={signPaint(signObj.id,signObj.color)}
              stroke={referenceGeometry ? 'none' : undefined}
              fontSize={referenceGeometry ? 24 * scale : natalPresentation ? 22 : 16}
              sign={signObj}
            />

            {/* Minute (Muted) */}
            <text
              x={pMin.x}
              y={pMin.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill={minuteTextColor}
              stroke={referenceGeometry ? 'none' : undefined}
              fontSize={referenceGeometry ? 11 * scale : 9.5}
              fontFamily={referenceGeometry ? "'Helvetica Light'" : "'Helvetica Light', -apple-system, sans-serif"}
              fontWeight={referenceGeometry ? 340 : 300}
            >
              {cMin}'
            </text>
          </g>
        );
      })}

      {referenceAngleLines && referenceAxisPoints.map(p=>{
        const a=coord(p.lon,houseInner),b=coord(p.lon,planetOuter);
        return <line key={p.id} data-reference-angle-line={p.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth={referenceGeometry?2*scale:1.2}/>;
      })}
      {!referenceSectors && referenceAngleLines!==undefined && effectiveShowPlanets && effectiveShowHouses && houses.map((house,idx)=>{
        const a=coord(house.lon,houseOuter),b=coord(house.lon,planetOuter);
        return <line key={`planet-sector-${house.id||idx}`} data-reference-planet-sector={house.id||idx+1} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={strokeColor} strokeWidth="1"/>;
      })}

      {/* ================================================================
          PROMINENT HORIZON AXIS (ASC - DESC) & MIDHEAVEN (MC)
          Left Horizontal Line is strictly anchored at Ascendant (180° / 9 o'clock)
          ================================================================ */}
      {effectiveShowAngles && referenceAngleLines===undefined && ascObj && (
        <g className="asc-dsc-horizon-axis">
          {/* Left Horizon Line (Ascendant 9 o'clock horizontal line) */}
          {referenceAngleLines===undefined && <line
            x1={CX - R_OUTER}
            y1={CY}
            x2={CX - R_ASPECT}
            y2={CY}
            stroke={strokeColor}
            strokeWidth="1.8"
          />}

          {/* Right Horizon Line (Descendant 3 o'clock horizontal line) */}
          {referenceAngleLines===undefined && <line
            x1={CX + R_ASPECT}
            y1={CY}
            x2={CX + R_OUTER}
            y2={CY}
            stroke={strokeColor}
            strokeWidth="1.8"
          />}

          {/* ASC Label inside House 1 along the Left Horizontal Line */}
          {(!effectiveVisibleStars || isStarSelected("Asc", effectiveVisibleStars)) && (
            <g className="asc-horizon-label" transform={`translate(${CX - (referenceGeometry?.planetText??235)}, ${CY - 7})`}>
              <text
                x="0"
                y="0"
                fill="#d5b052"
                fontSize="13"
                fontWeight="600"
                fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
              >
                Asc
              </text>
              <text
                x="28"
                y="0"
                fill={degTextColor}
                fontSize="12.5"
                fontFamily="'Helvetica Light', -apple-system, sans-serif"
                fontWeight="400"
              >
                {ascObj.deg}°
              </text>
              <ZodiacSvgGlyph
                x="52"
                y="1"
                fill={ascObj.sign.color}
                fontSize="15"
                sign={ascObj.sign}
              />
              <text
                x="70"
                y="0"
                fill={minuteTextColor}
                fontSize="10"
                fontFamily="'Helvetica Light', -apple-system, sans-serif"
                fontWeight="300"
              >
                {ascObj.min}'
              </text>
            </g>
          )}
        </g>
      )}

      {/* MC Line and Label inside House 10 */}
      {effectiveShowAngles && referenceAngleLines===undefined && mcObj && (!effectiveVisibleStars || isStarSelected("MC", effectiveVisibleStars)) && (
        <g className="mc-axis">
          {(() => {
            const pMcIn = coord(mcObj.lon, referenceGeometry?.planetText??(R_HOUSE_DIV + 12));
            return (
              <g transform={`translate(${pMcIn.x - 10}, ${pMcIn.y - 14})`}>
                <text
                  x="0"
                  y="0"
                  fill="#5bc5e8"
                  fontSize="12.5"
                  fontWeight="600"
                  fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
                >
                  MC
                </text>
                <text
                  x="0"
                  y="14"
                  fill={degTextColor}
                  fontSize="11"
                  fontFamily="'Helvetica Light', -apple-system, sans-serif"
                >
                  {mcObj.deg}°
                </text>
                <ZodiacSvgGlyph
                  x="0"
                  y="28"
                  fill={mcObj.sign.color}
                  fontSize="13"
                  sign={mcObj.sign}
                />
                <text
                  x="0"
                  y="40"
                  fill={minuteTextColor}
                  fontSize="9"
                  fontFamily="'Helvetica Light', -apple-system, sans-serif"
                >
                  {mcObj.min}'
                </text>
              </g>
            );
          })()}
        </g>
      )}

      {su27Data&&<ReferenceSu27Rings data={su27Data} houseInner={houseInner} scale={scale} ascLon={ascLon} strokeColor={strokeColor} highlightColor="var(--horosa-accent)" outerDegreeTicks={outerDegreeTicks}/>}

      {/* ================================================================
          CENTRAL ASPECT CHORDS WITH DIRECT SYMBOL GLYPH MARKERS
          ================================================================ */}
      {effectiveShowAspects &&
        aspectsList.map((asp, i) => {
          const focus = activeHover || (natalPresentation ? selectedId : null);
          const isHovered = focus && (asp.p1.id === focus || asp.p2.id === focus);
          const opacity = focus ? (isHovered ? 1 : 0.15) : natalPresentation ? 0.77 : referenceAspectStyle ? 1 : 0.85;
          const aspectColor = natalPresentation ? `var(--xy-natal-aspect-${asp.aspDeg}, ${asp.color})` : asp.color;

          return (
            <g key={`aspect-chord-${i}`} className="aspect-chord-group" data-single-aspect={`${asp.p1.id}:${asp.p2.id}:${asp.aspDeg}`} opacity={opacity}
              {...meaning.trigger(aspectMeaning(asp.aspDeg,asp.p1.id,asp.p2.id),`${meaningLabel(asp.p1.id)}与${meaningLabel(asp.p2.id)}相位`)}>
              {/* Aspect Chord Line */}
              <line
                x1={asp.c1.x}
                y1={asp.c1.y}
                x2={asp.c2.x}
                y2={asp.c2.y}
                stroke={aspectColor}
                strokeWidth={isHovered ? 1.8 : referenceAspectStyle ? scale : natalPresentation ? 1.45 : 0.9}
                strokeLinecap={natalPresentation ? "round" : undefined}
                strokeDasharray={natalPresentation && [45, 90, 180].includes(asp.aspDeg) ? "4 2.5" : undefined}
              />

              {/* Aspect Symbol Marker at Midpoint */}
              <g transform={`translate(${asp.mid.x}, ${asp.mid.y})`}>
                {!referenceAspectStyle && <circle cx="0" cy="0" r="6" fill={centerDiscFill} opacity="0.9" />}
                <text
                  x="0"
                  y="0"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={aspectColor}
                  fontSize={referenceAspectStyle?10*scale:11.5}
                  stroke={referenceAspectStyle?'none':undefined}
                  transform={referenceAspectStyle?`rotate(${ascLon-90})`:undefined}
                  fontFamily="ywastrochart, Morinus, serif"
                >
                  {asp.glyph}
                </text>
              </g>
            </g>
          );
        })}

      {/* ================================================================
          PLANETARY NODES: CLASSICAL TYPOGRAPHY COLUMNS
          ================================================================ */}
      {effectiveShowPlanets && sortedPlanets.map((p) => {
        const isHovered = activeHover === p.id || selectedId === p.id;
        const drawLon = p.poslon !== undefined ? p.poslon : p.lon;
        const houseLabel = p.house == null ? "宫位未提供" : (HOUSE_ZH_NAMES[p.house] || `第${p.house}宫`);

        const pGlyphCoord = coord(drawLon, referenceGeometry?.planetText??308);
        const pDegCoord = coord(drawLon, referenceGeometry ? referenceGeometry.planetText-35*scale : 282);
        const pSignCoord = coord(drawLon, referenceGeometry ? referenceGeometry.planetText-58*scale : 260);
        const pMinCoord = coord(drawLon, referenceGeometry ? referenceGeometry.planetText-80*scale : 240);
        const pRetroCoord = referencePointStyle ? coord(drawLon,referenceGeometry ? referenceGeometry.planetText-(effectiveShowDegrees?96:67)*scale : effectiveShowDegrees?222:241) : coord(drawLon + 2.5, 296);
        const pointColor=referencePointStyle&&!referencePointStyle.colorWithSign ? planetPaint(DARK_REFERENCE_COLORS[p.id]||(referencePalette?strokeColor:degTextColor)) : signPaint(p.sign,p.signColor);
        const rotation=(point:{x:number;y:number})=>referencePointStyle&&!referencePointStyle.textForward ? `rotate(${ascLon-90-drawLon} ${point.x} ${point.y})` : undefined;
        const station=p.stationState==='S'||p.stationState==='D'?p.stationState:null;
        const su28=showSu28Text?referenceSu28Text(p,fixedStarSu28):null;
        const speedRetro=typeof p.lonspeed==='number'&&p.lonspeed<0;
        const referenceStation=p.stationState==='S'||p.stationState==='D';
        const hasRetro=speedRetro&&!referenceStation;
        const suStart=(effectiveShowDegrees?7:2)+((referenceStation||hasRetro)?1:0);
        const suItems=su28?[su28.degree,su28.name,su28.minute].map((text,i)=>({text,index:suStart+i+(speedRetro?0:1)})):[];
        const planetTip=planetMeaning(p.id,p.lon);
        const planetTrigger=meaning.trigger(planetTip,meaningLabel(p.id));

        return (
          <g
            key={`planet-col-${p.id}`}
            data-natal-point={p.id}
            className={`planet-column-node ${isHovered ? "active" : ""}`}
            {...planetTrigger}
            role={onSelectObject ? "button" : planetTrigger.role}
            tabIndex={onSelectObject ? 0 : planetTrigger.tabIndex}
            aria-label={onSelectObject ? `${p.zh}，${p.signZh || p.sign} ${p.deg}°${p.min}′，${houseLabel}` : planetTrigger["aria-label"]}
            aria-pressed={onSelectObject ? selectedId === p.id : undefined}
            onMouseEnter={(e) => onPlanetMouseEnter(p.id, e)}
            onMouseMove={onPlanetMouseMove}
            onMouseLeave={onPlanetMouseLeave}
            onClick={(event) => {
              if (onSelectObject?.(p, event.currentTarget)) meaning.close();
              else planetTrigger.onClick?.(event);
            }}
            onKeyDown={(event) => {
              if ((event.key === "Enter" || event.key === " ") && onSelectObject?.(p, event.currentTarget)) {
                event.preventDefault();
                event.stopPropagation();
                meaning.close();
              } else planetTrigger.onKeyDown?.(event);
            }}
            style={{ cursor: "pointer" }}
            filter={isHovered && !natalPresentation ? "url(#planet-hover-glow)" : undefined}
          >
            {(!meaning.enabled||!planetTip)&&<title>{`${p.zh} (${p.id}): ${p.signZh || p.sign} ${p.deg}°${p.min}', ${houseLabel}, 黄经 ${p.lon.toFixed(2)}°${p.isRetrograde ? " (逆行)" : ""}`}</title>}
            {natalPresentation && <circle className="natal-wheel-point-focus" cx={pGlyphCoord.x} cy={pGlyphCoord.y} r={19} />}
            {/* 1. Planet Glyph */}
            <text
              data-natal-glyph={p.id}
              x={pGlyphCoord.x}
              y={pGlyphCoord.y}
              transform={rotation(pGlyphCoord)}
              textAnchor="middle"
              dominantBaseline="central"
              fill={pointColor}
              fontSize={p.glyphIsLabel ? (referenceGeometry ? 14 * scale : natalPresentation ? 15 : 12)
                : referenceGeometry ? (effectiveShowDegrees ? 30 : 43) * scale : natalPresentation ? 34 : 24}
              fontFamily={p.glyphIsLabel?ASTRO_WHEEL_TEXT_FONT:ASTRO_WHEEL_GLYPH_FONT}
              fontWeight="normal"
            >
              {p.glyph}
            </text>

            {effectiveShowDegrees && <g data-natal-planet-degree={p.id}>
            {/* 2. Degree */}
            <text
              x={pDegCoord.x}
              y={pDegCoord.y}
              transform={rotation(pDegCoord)}
              textAnchor="middle"
              dominantBaseline="central"
              fill={pointColor}
              fontSize={referenceGeometry ? 14 * scale : natalPresentation ? 18 : 13}
              fontFamily={ASTRO_WHEEL_TEXT_FONT}
              fontWeight={natalPresentation ? 600 : referencePointStyle ? 520 : 400}
            >
              {p.deg}{referencePointStyle?'º':'°'}
            </text>

            {/* 3. Sign Glyph */}
            <text
              data-meaning-sign={p.sign}
              {...meaning.trigger(signMeaning(p.sign),p.signZh)}
              x={pSignCoord.x}
              y={pSignCoord.y}
              transform={rotation(pSignCoord)}
              textAnchor="middle"
              dominantBaseline="central"
              fill={pointColor}
              fontSize={referenceGeometry?18*scale:16}
              fontFamily={ZODIAC_GLYPH_FONT}
              data-zodiac-sign={p.sign}
              fontWeight={referencePointStyle?520:'normal'}
            >
              {p.signGlyph}
            </text>

            {/* 4. Minute */}
            <text
              x={pMinCoord.x}
              y={pMinCoord.y}
              transform={rotation(pMinCoord)}
              textAnchor="middle"
              dominantBaseline="central"
              fill={minuteTextColor}
              fontSize={referenceGeometry ? 9 * scale : natalPresentation ? 14 : 10}
              fontFamily="'Helvetica Light', -apple-system, sans-serif"
              fontWeight={referencePointStyle?340:300}
            >
              {p.min}'
            </text>

            </g>}
            {/* Reference keeps station or retrograde markers in glyph-only mode. */}
            {(station || p.isRetrograde) && (effectiveShowDegrees || !!referencePointStyle) && (
              <text
                data-natal-motion={p.id}
                x={pRetroCoord.x}
                y={pRetroCoord.y}
                transform={rotation(pRetroCoord)}
                textAnchor="middle"
                dominantBaseline="central"
                fill={station==='S'?'#c9973a':station==='D'?'#3f9a5f':retroColor}
                fontSize={referenceGeometry?15*scale:12}
                fontFamily={station?"Arial, sans-serif":"ywastrochart, Morinus, serif"}
                fontWeight={referencePointStyle?400:'bold'}
              >
                {station||"Z"}
              </text>
            )}
            {suItems.map(({text,index})=>{
              const offset=effectiveShowDegrees
                ? 112+Math.max(0,index-(hasRetro?8:7))*16
                : 35+index*16;
              const point=coord(drawLon,(referenceGeometry?.planetText??308)-offset*scale);
              const fontSize=index===1||index===3||index===5?1:12;
              return <text key={index} data-su28={p.id} x={point.x} y={point.y} transform={rotation(point)}
                textAnchor="middle" dominantBaseline="central" fill={pointColor}
                fontSize={fontSize*scale} fontFamily={index===4?'ywastrochart':'Helvetica Light'} fontWeight="400">{text}</text>;
            })}
          </g>
        );
      })}
      {keyHouseIds.length > 0 && houses.map((house, index) => {
        const next = houses[(index + 1) % houses.length];
        if (typeof house?.lon !== "number" || typeof next?.lon !== "number") return null;
        const isKey = keyHouseIds.includes(house.id);
        const size = typeof house.size === "number" && Number.isFinite(house.size)
          ? house.size : (next.lon - house.lon + 360) % 360;
        return <path key={`dice-mask-${house.id}`} data-dice-house-mask={isKey ? "key" : "other"}
          data-house-id={house.id} d={sectorPath(house.lon, house.lon + size, planetOuter, houseInner)}
          fill={isKey ? "var(--ref-wheel-key-house)" : "var(--ref-wheel-house-mask)"}
          fillOpacity={isKey ? 0.18 : 0.08} stroke={strokeColor} strokeWidth={scale} pointerEvents="none" />;
      })}
      {horaryOverlay && <g data-horary-overlay="true" pointerEvents="none" fill="none">
        {horaryOverlay.terms && boundsTable && ZODIAC_SIGNS.flatMap((sign, i) => (boundsTable[sign.id] || []).map(([owner, start, end]) =>
          <path key={`${sign.id}:${start}`} data-horary-term={owner} d={sectorPath(i * 30 + start, i * 30 + end, cuspInner - 14 * scale, cuspInner - 20 * scale)} fill={DARK_REFERENCE_COLORS[owner] || strokeColor} fillOpacity="0.55" />))}
        {(horaryOverlay.perfection?.lines || []).map((line: any, index: number) => {
          const point = (id: string) => { const obj = horaryObjects.find((o: any) => o.id === id); return typeof obj?.lon === "number" ? coord(obj.lon, aspectRadius - 2 * scale) : null; };
          const a = point(line.from), b = point(line.to), via = line.via ? point(line.via) : null;
          if (!a || !b) return null;
          const color = line.kind === "broken" ? "#c0392b" : line.kind === "relay" ? "#d9a441" : "#3f9d4f";
          const dash = ({ relay: "6,4", antiscion: "2,4", broken: "4,3", parallel: "3,5" } as Record<string, string>)[line.kind];
          return <g key={index} data-horary-line={line.kind}><path d={`M ${a.x},${a.y} ${via ? `L ${via.x},${via.y}` : ""} L ${b.x},${b.y}`} stroke={color} strokeWidth={2 * scale} strokeDasharray={dash} />
            {via && <circle cx={via.x} cy={via.y} r={5 * scale} stroke={color} />}
            {line.kind === "broken" && <path d={`M ${(a.x+b.x)/2-5*scale},${(a.y+b.y)/2-5*scale} l ${10*scale},${10*scale} m ${-10*scale},0 l ${10*scale},${-10*scale}`} stroke={color} strokeWidth={2*scale} />}</g>;
        })}
        {(horaryOverlay.perfection?.marks || []).map((mark: any, index: number) => { const obj = horaryObjects.find((o: any) => o.id === mark.id); if (typeof obj?.lon !== "number") return null; const p = coord(obj.lon, aspectRadius - 2 * scale); return <circle key={index} data-horary-mark={mark.id} cx={p.x} cy={p.y} r={6.5 * scale} stroke="#c0392b" strokeWidth={1.8 * scale} />; })}
        {(horaryOverlay.antiscia || []).map((item: any) => { const p = coord(item.alon, aspectRadius); const w=(item.onCusp?5.5:3.5)*scale,h=(item.onCusp?9:6)*scale; return <path key={item.id} data-horary-antiscion={item.id} d={`M 0,${-h} L ${w},${h/2} L ${-w},${h/2} Z`} transform={`translate(${p.x},${p.y}) rotate(${ascLon-90-item.alon})`} fill={DARK_REFERENCE_COLORS[item.id] || strokeColor} stroke={item.onCusp ? strokeColor : "none"}/>; })}
        {(horaryOverlay.stars || []).map((star: any, index: number) => { const p=coord(star.lon,outerRadius+4*scale), label=coord(star.lon,outerRadius+9*scale), color=star.royal?"#d9a441":star.caution?"#c0392b":strokeColor; return <g key={index} data-horary-star={star.name}><circle cx={p.x} cy={p.y} r={(star.royal?3:2.4)*scale} fill={color}/><text x={label.x} y={label.y} textAnchor={label.x>=CX?"start":"end"} dominantBaseline="central" fontSize={10*scale} fill={color}>{star.name}</text></g>; })}
      </g>}
      {centerExtras.map((item,index)=><text key={item.key} data-center-extra={item.key}
        x={CX} y={CY+(-7+15*index)*centerExtrasScale} textAnchor="middle" dominantBaseline="central"
        fontFamily={ASTRO_WHEEL_TEXT_FONT} fontSize={11*centerExtrasScale} fill={strokeColor}
        stroke="none" opacity={0.85}>{item.text}</text>)}
      {angularTriads.map(item=>{
        const point=coord(item.lon,outerRadius+27*angularTriadScale);
        // Preserve the reference renderer's local-angle calculation before its
        // global rotation; simplifying it changes the flip at the ±90° boundary.
        const radius=400/angularTriadScale-18;
        const lon=item.lon*Math.PI/180;
        const localRotation=Math.atan2(-radius*Math.cos(lon),-radius*Math.sin(lon))*180/Math.PI+90;
        let rotation=localRotation+(ascLon-90);
        const screenAngle=((rotation%360)+360)%360;
        if(screenAngle>90&&screenAngle<270)rotation+=180;
        const width=(item.glyphs.length*13+10)*angularTriadScale;
        const color=strokeColor;
        return <g key={item.house} data-angular-triad={item.house} data-rulers={item.rulers.join(',')}
          transform={`translate(${point.x} ${point.y}) rotate(${rotation})`}>
          <rect x={-width/2} y={-9*angularTriadScale} width={width} height={18*angularTriadScale}
            rx={9*angularTriadScale} ry={9*angularTriadScale} fill="rgba(199,163,98,.10)"
            stroke={color} strokeWidth={0.6*angularTriadScale} opacity={0.9}/>
          {item.glyphs.map((glyph,index)=><text key={index} x={(index-(item.glyphs.length-1)/2)*13*angularTriadScale} y={0}
            textAnchor="middle" dominantBaseline="central" fontFamily="ywastrochart" fontSize={11*angularTriadScale}
            fill={color} stroke="none" opacity={0.95}>{glyph}</text>)}
        </g>;
      })}
    </svg>
    {meaning.tooltip}
    </>
  );
}
