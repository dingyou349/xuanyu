/** Native-only return/natal overlay. Every ecliptic point and house cusp is sourced
 * from the independently calculated chart. Unlike relationship-scoring panels,
 * there are no synthetic bodies, house axes, scores or inferred birth positions. */
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {AstroWheelZoom} from './components/AstroWheelZoom';
import {aspectMeaning,houseMeaning,meaningLabel,planetMeaning,signMeaning,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {ASP_COLORS, ASTRO_GLYPHS, ZODIAC_SIGNS} from '../renderers/astro/astroConstants';
import {astroWheelPalette, astroWheelPlanetGlyph, ASTRO_WHEEL_GLYPH_FONT, ASTRO_WHEEL_TEXT_FONT} from '../renderers/astro/astroWheelPresentation';
// Original chart font uses a custom ASCII-to-glyph encoding.
// @ts-expect-error source JS module
import {AstroMsg} from "../renderers/astroClassical/astroText";
// @ts-expect-error source JS module
import {LOTS,EGYPTIAN_TERMS,LIST_SIGNS,SignsProp,HouseSys,zodiacalDisplayText} from "../renderers/astroClassical/astroConst";

const PLANETS:Record<string,string>={
 Sun:"☉",Moon:"☽",Mercury:"☿",Venus:"♀",Mars:"♂",
 Jupiter:"♃",Saturn:"♄",Uranus:"♅",Neptune:"♆",Pluto:"♇",
 "North Node":"☊","South Node":"☋",Chiron:"⚷",
 Asc:"AC",MC:"MC",Desc:"DC",IC:"IC","Pars Fortuna":"⊗"
};
const SIGNS = ZODIAC_SIGNS.map(sign => sign.sym);
const ZODIAC_SIGN_NAMES = ZODIAC_SIGNS.map(sign => sign.zh);
// Original solararc.compute rotates all 31 natal objects. In particular,
// Chiron/asteroids, orbital virtual points and midpoint triads are not
// optional astronomical substitutions. Render their *actual* supplied
// longitudes on demand; never infer an omitted point or cusp.
const DERIVED_SYMBOLS:Record<string,string>={
 Syzygy:"SY", "Dark Moon":"DM", "Purple Clouds":"紫", Pholus:"PH",
 Ceres:"CE",Pallas:"PA",Juno:"JU",Vesta:"VE",
 Intp_Apog:"Ap",Intp_Perg:"Pe",MoonSun:"M/S",
 SaturnMars:"S/M",JupiterVenus:"J/V"
};

const SIGN_ELEMENT_COLORS = ZODIAC_SIGNS.map(sign=>sign.color);
type Point={id:string;lon:number;house?:string;sign?:string;signlon?:number;lonspeed?:number;stationState?:string};
type House={id:string;lon:number;sign?:string;signlon?:number;size?:number};
type AspectMap=Record<string,{Exact?:any[];Separative?:any[];Applicative?:any[]}>;
type ChartData={objects?:Point[];houses?:House[];isDiurnal?:boolean};
export type ReturnComparisonChart={result?:{chart?:ChartData;aspects?:{normalAsp?:AspectMap};lots?:Point[]};chart?:ChartData;aspects?:{normalAsp?:AspectMap};lots?:Point[]};
type ReferenceChartInfo={params:Record<string,any>;date:string;position?:{lat?:number;lon?:number}};
const wrap=(a:number)=>((a%360)+360)%360;
function infoCoordinate(raw:unknown,isLatitude:boolean):string|null{
 if(typeof raw==='string'&&/^\d{1,3}[nsew]\d{1,2}(?::\d{1,2}(?:\.\d+)?)?$/i.test(raw.trim()))return raw.trim().toLowerCase();
 if(raw===null||raw===undefined||String(raw).trim()==='')return null;
 const n=Number(raw);
 if(!Number.isFinite(n))return null;
 const seconds=Math.round(Math.abs(n)*3600),degrees=Math.floor(seconds/3600),minutes=Math.floor(seconds/60)%60;
 const dir=n<0?(isLatitude?'s':'w'):(isLatitude?'n':'e');
 return `${degrees}${dir}${String(minutes).padStart(2,'0')}`;
}
function referenceChartInfo(info:ReferenceChartInfo,isDiurnal:boolean|undefined,returnInside:boolean){
 const p=info.params||{},birth:string[]=[],target:string[]=[];
 if(p.name)birth.push(String(p.name));
 if(p.pos||p.cityName)birth.push(String(p.pos||p.cityName));
 const lon=infoCoordinate(p.lon??p.longitude,false),lat=infoCoordinate(p.lat??p.latitude,true);
 if(lon!==null&&lat!==null)birth.push(`经度：${lon}， 纬度：${lat}`);
 const birthDate=p.birth||[p.date?String(p.date).replaceAll('/','-'):null,p.time].filter(Boolean).join(' ');
 if(birthDate)birth.push(String(birthDate));
 if(p.zone)birth.push(`时区：${p.zone} ${typeof isDiurnal==='boolean'?(isDiurnal?'，日生盘':'，夜生盘'):''}`.trimEnd());
 const zodiac=p.zodiacal===undefined||p.zodiacal===null||p.zodiacal===''?'':zodiacalDisplayText(p.zodiacal,p.siderealAyanamsa);
 const hsys=p.hsys===undefined||p.hsys===null||p.hsys===''?'':(HouseSys[String(p.hsys)]||String(p.hsys));
 const mode=[zodiac,hsys].filter(Boolean).join('，');if(mode)birth.push(mode);
 if(returnInside)birth.push('外盘');
 const targetLat=infoCoordinate(info.position?.lat,true),targetLon=infoCoordinate(info.position?.lon,false);
 if(targetLat!==null&&targetLon!==null)target.push(`行运经度：${targetLon}， 纬度：${targetLat}`);
 if(info.date)target.push(`行运时间：${info.date}`);
 if(returnInside)target.push('内盘');
 return {birth,target};
}
/** Reference double-chart sizing, normalized to this SVG's 224-unit sign rim. */
export function referenceDoubleWheelGeometry(size:number,showPlanets:boolean,showTerms=false){
 const canvas=Number.isFinite(size)?Math.max(680,size):856;
 const signRadius=canvas/2-45;
 const planetOuter=signRadius-38-(showTerms?20:0);
 const outerBand=Math.max(88,Math.min(118,planetOuter*.28));
 const innerRadius=planetOuter-outerBand;
 // Reserve the complete label stack before allocating the house/aspect disc.
 const innerBand=Math.max(90,Math.min(128,innerRadius*.5));
 const houseOuter=showPlanets?innerRadius-innerBand:innerRadius;
 const scale=224/signRadius;
 return {signRadius,innerRadius:innerRadius*scale,houseOuter:houseOuter*scale,houseInner:(houseOuter-27)*scale,scale};
}
/** Display-only glyph spacing; all coordinate anchors remain true. */
function spacedLabels(objects:Point[],minGap=12,balanced=false):number[]{
 if(objects.length<2)return objects.map(p=>wrap(p.lon));
 const points=objects.map((p,index)=>({index,angle:wrap(p.lon)}))
  .sort((a,b)=>a.angle-b.angle);
 let largestGap=-1,start=0;
 for(let i=0;i<points.length;i++){
  const j=(i+1)%points.length;
  const gap=wrap(points[j].angle-points[i].angle);
  if(gap>largestGap){largestGap=gap;start=j;}
 }
 // 31 original solar-arc objects cannot all have 12-degree label gaps
 // (31 × 12 > a full circle). Cap the *text-only* gap below the angular
 // circumference so wrapped labels do not overlap the starting label.
 // Real point marks and house cusps remain at their exact natal longitude.
 const textGap=Math.min(minGap,345/objects.length);
 const assigned=new Array<number>(objects.length);
 if(balanced){
  const ordered=points.map((_,i)=>points[(start+i)%points.length]);
  const angles=ordered.map(p=>p.angle+(p.angle<points[start].angle?360:0));
  // Isotonic regression centres each cluster around its true longitudes.
  // A bounded range also enforces the final gap across 0°/360°.
  const blocks:{sum:number;count:number}[]=[];
  angles.forEach((angle,i)=>{
   blocks.push({sum:angle-i*textGap,count:1});
   while(blocks.length>1){
    const a=blocks[blocks.length-2],b=blocks[blocks.length-1];
    if(a.sum/a.count<=b.sum/b.count)break;
    a.sum+=b.sum;a.count+=b.count;blocks.pop();
   }
  });
  const values=blocks.flatMap(b=>Array(b.count).fill(b.sum/b.count) as number[]);
  const slack=360-objects.length*textGap;
  let low=values[0]-slack,high=values[values.length-1];
  if(high-values[0]>slack){
   for(let pass=0;pass<50;pass++){
    const mid=(low+high)/2;
    const derivative=values.reduce((sum,v)=>sum+(v<mid?mid-v:v>mid+slack?mid+slack-v:0),0);
    if(derivative<0)low=mid;else high=mid;
   }
   const base=(low+high)/2;
   values.forEach((v,i)=>{values[i]=Math.max(base,Math.min(base+slack,v));});
  }
  ordered.forEach((p,i)=>{assigned[p.index]=wrap(values[i]+i*textGap);});
  return assigned;
 }
 let last=points[start].angle;
 for(let j=0;j<points.length;j++){
  const p=points[(start+j)%points.length];
  const actual=p.angle+(p.angle<points[start].angle?360:0);
  const label=j===0?actual:Math.max(actual,last+textGap);
  assigned[p.index]=wrap(label);last=label;
 }
 return assigned;
}
export function returnComparisonSource(chart:ReturnComparisonChart|undefined,showDerivedPoints:boolean,includeLots:boolean){
 const inner=chart?.result?.chart||chart?.chart;
 const lots=chart?.result?.lots||chart?.lots;
 const combined=[...(Array.isArray(inner?.objects)?inner.objects:[]),...(includeLots&&Array.isArray(lots)?lots.filter(p=>LOTS.includes(p?.id)):[])];
 const seen=new Set<string>();
 const objects=combined
  .filter(p=>p&&typeof p.id==="string"&&typeof p.lon==="number"&&Number.isFinite(p.lon))
  .filter(p=>Object.prototype.hasOwnProperty.call(PLANETS,p.id)||
    (showDerivedPoints&&(Object.prototype.hasOwnProperty.call(DERIVED_SYMBOLS,p.id)||includeLots&&!!AstroMsg[p.id])))
  .filter(p=>!seen.has(p.id)&&!!seen.add(p.id));
 const houses=(Array.isArray(inner?.houses)?inner.houses:[])
  .filter(h=>h&&/^House(?:[1-9]|1[0-2])$/.test(h.id)
    &&typeof h.lon==="number"&&Number.isFinite(h.lon));
 // Do not infer missing house cusps from Asc or any arbitrary zodiac divisions.
 return {objects,houses,isDiurnal:!!inner?.isDiurnal};
}
export function AstroReturnComparisonWheel({
 natal,returned,returnedOuter,returnInside=true,insideLabel="返照",outsideLabel="本命",title="返照/原命双盘",termHighlight,
 showDerivedPoints=false,visibleObjects,showPointDegrees=false,showNatalAspects=false,includeLots=false,
 referenceGlyphs=false,showAspectLines=true,includeOuterAspects=false,referenceLayout=false,fillDesktopCanvas=false,chartFlags=[1,2,16,32,128,8192,256],chartInfo,frameChart
}:{natal:ReturnComparisonChart;returned:ReturnComparisonChart;returnedOuter?:ReturnComparisonChart;returnInside?:boolean;
 insideLabel?:string;outsideLabel?:string;title?:string;showDerivedPoints?:boolean;
 visibleObjects?:readonly string[];showPointDegrees?:boolean;showNatalAspects?:boolean;includeLots?:boolean;
 referenceGlyphs?:boolean;showAspectLines?:boolean;includeOuterAspects?:boolean;
 referenceLayout?:boolean;fillDesktopCanvas?:boolean;
 chartFlags?:readonly number[];
 chartInfo?:ReferenceChartInfo;
 frameChart?:ReturnComparisonChart;
 termHighlight?:{start:number;end:number;degree:number;owner:string;ownerId:string}}){
 const palette=astroWheelPalette();
 const meaning=useAstroMeaningTooltip();
 useEffect(()=>meaning.close(),[natal,returned,returnedOuter,returnInside,frameChart,meaning.close]);
 const natalData=useMemo(()=>returnComparisonSource(natal,showDerivedPoints,includeLots),[natal,showDerivedPoints,includeLots]);
 const returnData=useMemo(()=>returnComparisonSource(returned,showDerivedPoints,includeLots),[returned,showDerivedPoints,includeLots]);
 const returnOuterData=useMemo(()=>returnedOuter?returnComparisonSource(returnedOuter,showDerivedPoints,includeLots):returnData,[returnedOuter,returnData,showDerivedPoints,includeLots]);
 const frameData=useMemo(()=>frameChart?returnComparisonSource(frameChart,showDerivedPoints,includeLots):null,[frameChart,showDerivedPoints,includeLots]);
 const svgRef=useRef<SVGSVGElement>(null);
 const [canvas,setCanvas]=useState({width:856,height:856});
 useEffect(()=>{
  const svg=svgRef.current;
  if(!referenceLayout||!svg)return;
  const measure=()=>{const {width,height}=svg.getBoundingClientRect();if(width>0&&height>0)setCanvas(previous=>previous.width===width&&previous.height===height?previous:{width,height});};
  measure();
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
  observer?.observe(svg);
  window.addEventListener('resize',measure);
  return ()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
 },[referenceLayout,natalData.objects.length,returnData.objects.length]);
 const inside=returnInside?returnData:natalData;
 const outside=returnInside?natalData:returnOuterData;
 const frame=frameData||inside;
 // On compact screens retain the scaled layout so fixed-size labels stay usable.
 const canvasSize=Math.min(canvas.width,canvas.height);
 const referenceGeometry=referenceDoubleWheelGeometry(canvasSize,chartFlags.includes(1),chartFlags.includes(1024));
 const measuredReference=referenceLayout&&canvasSize>=480;
 const viewportScale=measuredReference?224/(canvasSize/2-45):referenceGeometry.scale;
 const referenceViewWidth=measuredReference?canvas.width*viewportScale:480;
 const referenceViewHeight=measuredReference?canvas.height*viewportScale:480;
 const referenceViewX=240-referenceViewWidth/2;
 const referenceViewY=240-referenceViewHeight/2+(measuredReference?10*viewportScale:0);
 const info=referenceLayout&&chartInfo?referenceChartInfo(chartInfo,(frameChart?.result?.chart||frameChart?.chart||natal?.result?.chart||natal?.chart)?.isDiurnal,returnInside):null;
 const referenceInnerRadius=referenceGeometry.innerRadius;
 const referenceHouseOuter=referenceGeometry.houseOuter;
 const referenceHouseInner=referenceGeometry.houseInner;
 const showReferenceTerms=referenceLayout&&chartFlags.includes(1024);
 const referenceInnerIsWide=referenceInnerRadius/referenceGeometry.scale>=100;
 const referenceOuterIsWide=referenceGeometry.signRadius-38-(showReferenceTerms?20:0)>=100;
 const referenceLabelGap=(isOuter:boolean)=>{
  const radius=isOuter?referenceGeometry.signRadius-38-(showReferenceTerms?20:0):referenceInnerRadius/referenceGeometry.scale;
  return Math.max(11,Math.max(38/(radius-20),22/(radius-80))*180/Math.PI);
 };
 const zodiacInnerRadius=referenceLayout?224-38*referenceGeometry.scale:200;
  const innerLabel=returnInside?insideLabel:outsideLabel;
  const outerLabel=returnInside?outsideLabel:insideLabel;
 // Reference drawing rotates the actual inner first cusp to the left.
 const house1=inside.houses.find(h=>h.id==="House1")?.lon;
 const ascendant=inside.objects.find(p=>p.id==="Asc")?.lon;
 const orientation=referenceLayout ? house1??ascendant : ascendant??house1;
 const coords=(lon:number,r:number)=>{
  const angle=orientation===undefined?-wrap(lon)-90:180-wrap(lon-orientation);
  const rad=angle*Math.PI/180;
  return {x:240+Math.cos(rad)*r,y:240+Math.sin(rad)*r};
 };
 const houseSpan=(house:House,index:number,houses=inside.houses)=>{
  if(typeof house.size==='number'&&Number.isFinite(house.size)&&house.size>=0&&house.size<360)return house.size;
  const next=houses[(index+1)%houses.length];
  return next?wrap(next.lon-house.lon):0;
 };
 const sectorPath=(lon:number,span:number,outer:number,inner:number)=>{
  const a=coords(lon,outer),b=coords(lon+span,outer),large=span>180?1:0;
  if(inner<=0)return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L 240 240 Z`;
  const c=coords(lon+span,inner),d=coords(lon,inner);
  return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 1 ${d.x} ${d.y} Z`;
 };
 if(!natalData.objects.length||!returnData.objects.length)
  return <p role="status">缺少真实本命或外圈星体，不能绘制对比双盘。</p>;
 const natalAspects=()=>{
  if(!showNatalAspects||!showAspectLines)return null;
  const innerChart=returnInside?returned:natal;
  const normal=innerChart.result?.aspects?.normalAsp||innerChart.aspects?.normalAsp;
  if(!normal||typeof normal!=='object')return null;
  let enabled=['Asp0','Asp60','Asp90','Asp120','Asp180'];
  try{const raw=localStorage.getItem('aspects');if(raw!==null){const parsed=JSON.parse(raw);if(Array.isArray(parsed))enabled=parsed;}}catch{}
  const shown=visibleObjects?inside.objects.filter(p=>visibleObjects.includes(p.id)):inside.objects;
  const positions=new Map(shown.map(p=>[p.id,p.lon]));
  const seen=new Set<string>(),lines:ReactNode[]=[];
  const outer=new Set(['Uranus','Neptune','Pluto','Chiron']);
  for(const [id,groups] of Object.entries(normal)){
   if(!groups||!positions.has(id))continue;
   const entries=[...(Array.isArray(groups.Exact)?groups.Exact:[]),...(Array.isArray(groups.Separative)?groups.Separative:[]),...(Array.isArray(groups.Applicative)?groups.Applicative:[])];
   for(const item of entries){
    const other=item?.id,degree=Number(item?.asp),key=[id,other].sort().join('|')+'|'+degree;
    if(typeof other!=='string'||!positions.has(other)||!enabled.includes('Asp'+degree)||(!referenceLayout&&seen.has(key))||!includeOuterAspects&&outer.has(id)&&outer.has(other))continue;
    seen.add(key);
    const aspectRadius=referenceLayout?referenceHouseInner:44;
    const a=coords(positions.get(id)!,aspectRadius),b=coords(positions.get(other)!,aspectRadius),color=ASP_COLORS[degree]||palette.ringStroke;
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    lines.push(<g key={`${key}:${lines.length}`} data-natal-aspect={`${id}:${other}:${degree}`} data-inner-aspect={`${id}:${other}:${degree}`} {...meaning.trigger(aspectMeaning(degree,id,other),`${meaningLabel(id)}与${meaningLabel(other)}相位`)}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={referenceLayout?referenceGeometry.scale:0.8}/><text x={x} y={y} transform={referenceLayout?`rotate(${(orientation??90)-90} ${x} ${y})`:undefined} fontSize={referenceLayout?10*referenceGeometry.scale:7} textAnchor="middle" dominantBaseline="central" fontFamily={ASTRO_WHEEL_GLYPH_FONT} fill={color} stroke={referenceLayout?'none':undefined} strokeWidth={referenceLayout?0:undefined}>{ASTRO_GLYPHS.aspects[degree]||AstroMsg['Asp'+degree]||''}</text></g>);
   }
  }
  return lines;
 };
 const printObjects=(objects:Point[],radius:number,label:string,isOuter:boolean)=>{
  const shown=visibleObjects?objects.filter(obj=>visibleObjects.includes(obj.id)):objects;
  const isWide=isOuter?referenceOuterIsWide:referenceInnerIsWide;
  const positions=spacedLabels(shown,referenceLayout?referenceLabelGap(isOuter):12,referenceLayout);
  return shown.map((obj,i)=>{
   const mark=coords(obj.lon,radius);
   const tag=coords(positions[i],radius+(referenceLayout?5:showPointDegrees?10:(radius<145?-20:19)));
   const degTag=coords(positions[i],radius-(referenceLayout?11:3));
   const suppliedSign=LIST_SIGNS.indexOf(obj.sign),signIndex=suppliedSign>=0?suppliedSign:Math.floor(wrap(obj.lon)/30);
   const signLon=typeof obj.signlon==='number'&&Number.isFinite(obj.signlon)?obj.signlon:wrap(obj.lon)%30;
   const seconds=Math.round(signLon*3600),degrees=Math.floor(seconds/3600),minutes=Math.floor(seconds/60)%60;
   const motion=obj.stationState==='S'||obj.stationState==='D'?obj.stationState:typeof obj.lonspeed==='number'&&obj.lonspeed<0?'℞':'';
   const pointColor=!referenceLayout||chartFlags.includes(16)?SIGN_ELEMENT_COLORS[signIndex]:palette.degText;
   const pointTip=planetMeaning(obj.id,obj.lon);
   if(referenceLayout){
    const rawRadius=isOuter?referenceGeometry.signRadius-38-(showReferenceTerms?20:0):referenceInnerRadius/referenceGeometry.scale;
    const glyphRadius=(rawRadius-20)*referenceGeometry.scale;
    const at=(offset:number)=>coords(positions[i],glyphRadius-offset*referenceGeometry.scale);
    const station=obj.stationState==='S'||obj.stationState==='D'?obj.stationState:null;
    const g=at(0),degree=at(25),sign=at(44),minute=at(60);
    const tangent=coords(positions[i]+90,18*referenceGeometry.scale);
    const retro={x:g.x+tangent.x-240,y:g.y+tangent.y-240};
    const anchor=coords(obj.lon,rawRadius*referenceGeometry.scale),leader=at(-16);
    const rotation=chartFlags.includes(256)?0:(orientation??90)-90-positions[i];
    const transform=(p:{x:number;y:number})=>`rotate(${rotation} ${p.x} ${p.y})`;
    const motionColor=station==='S'?'#c9973a':station==='D'?'#4fae72':palette.retroColor;
    return <g key={label+obj.id+i} data-chart={label} data-body={obj.id} data-meaning-planet={obj.id} data-longitude={obj.lon.toFixed(6)} data-display-angle={positions[i].toFixed(6)} {...meaning.trigger(pointTip,`${label}${meaningLabel(obj.id)}`)}>
     {(!meaning.enabled||!pointTip)&&<title>{label} {obj.id} · {wrap(obj.lon).toFixed(6)}° {obj.house||""}</title>}
     <line data-label-leader x1={anchor.x} y1={anchor.y} x2={leader.x} y2={leader.y} stroke={pointColor} strokeWidth={.7*referenceGeometry.scale} opacity={.55}/>
     <circle data-point-anchor cx={anchor.x} cy={anchor.y} r={1.7*referenceGeometry.scale} fill={pointColor}/>
     <text data-point-glyph x={g.x} y={g.y} transform={transform(g)} fontSize={(showPointDegrees?(isWide?30:25):(isWide?43:36))*referenceGeometry.scale} fontFamily={ASTRO_WHEEL_GLYPH_FONT} textAnchor="middle" dominantBaseline="central" fill={pointColor}>{astroWheelPlanetGlyph(obj.id,AstroMsg[obj.id]||DERIVED_SYMBOLS[obj.id])}</text>
     {showPointDegrees&&<g data-point-position={`${degrees}° ${SIGNS[signIndex]} ${minutes}′`}>
      <text x={degree.x} y={degree.y} transform={transform(degree)} fontSize={(isWide?14:12)*referenceGeometry.scale} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight={520} textAnchor="middle" dominantBaseline="central" fill={pointColor}>{degrees}º</text>
      <text data-meaning-sign={LIST_SIGNS[signIndex]} {...meaning.trigger(signMeaning(LIST_SIGNS[signIndex]),`${ZODIAC_SIGN_NAMES[signIndex]}座`)} x={sign.x} y={sign.y} transform={transform(sign)} fontSize={(isWide?18:15)*referenceGeometry.scale} fontFamily="ywastrochart" fontWeight={520} textAnchor="middle" dominantBaseline="central" fill={pointColor}>{ZODIAC_SIGNS[signIndex].glyph}</text>
      <text x={minute.x} y={minute.y} transform={transform(minute)} fontSize={11*referenceGeometry.scale} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight={400} textAnchor="middle" dominantBaseline="central" fill={palette.minText}>{minutes}'</text>
     </g>}
     {motion&&<text data-point-motion x={retro.x} y={retro.y} transform={transform(retro)} fontSize={(isWide?15:13)*referenceGeometry.scale} fontFamily={station?'Helvetica Light, sans-serif':'ywastrochart'} textAnchor="middle" dominantBaseline="central" fill={motionColor}>{station||AstroMsg.Retrograde||'℞'}</text>}
    </g>;
   }
   return <g key={label+obj.id+i} data-chart={label} data-body={obj.id} data-meaning-planet={obj.id}
    data-longitude={obj.lon.toFixed(6)} data-display-angle={positions[i].toFixed(6)} {...meaning.trigger(pointTip,`${label}${meaningLabel(obj.id)}`)}>
    {(!meaning.enabled||!pointTip)&&<title>{label} {obj.id} · {wrap(obj.lon).toFixed(6)}° {obj.house||""}</title>}
    <line x1={mark.x} y1={mark.y} x2={tag.x} y2={tag.y} stroke={pointColor}
     opacity={0.65} strokeWidth={0.8}/>
    <circle cx={mark.x} cy={mark.y} r={referenceLayout?1:2.4} fill={pointColor}/>
    <text data-point-glyph x={tag.x} y={tag.y} fontSize={referenceLayout?17:13} fontWeight={600}
     fontFamily={ASTRO_WHEEL_GLYPH_FONT}
     textAnchor="middle" dominantBaseline="central" fill={pointColor}>{astroWheelPlanetGlyph(obj.id,AstroMsg[obj.id]||DERIVED_SYMBOLS[obj.id])}</text>
    {showPointDegrees&&(referenceLayout?(()=>{
     const degree=coords(positions[i],radius-14),sign=coords(positions[i],radius-25),minute=coords(positions[i],radius-35),retro=coords(positions[i],radius-44);
     return <g data-point-position={`${degrees}° ${SIGNS[signIndex]} ${minutes}′`}>
      <text x={degree.x} y={degree.y} fontSize={9} fontFamily="Arial, sans-serif" textAnchor="middle" dominantBaseline="central" fill={pointColor}>{degrees}°</text>
      <text x={sign.x} y={sign.y} fontSize={10} fontFamily="ywastrochart" textAnchor="middle" dominantBaseline="central" fill={pointColor}>{ZODIAC_SIGNS[signIndex].glyph}</text>
      <text x={minute.x} y={minute.y} fontSize={7} fontFamily="Arial, sans-serif" textAnchor="middle" dominantBaseline="central" fill="#b9bec7">{minutes}′</text>
      {motion&&<text x={retro.x} y={retro.y} fontSize={8} textAnchor="middle" dominantBaseline="central" fill="#ef6657">{motion}</text>}
     </g>;
    })():<text x={degTag.x} y={degTag.y} fontSize={8} fontFamily="Arial, sans-serif" textAnchor="middle" dominantBaseline="central" fill={pointColor} data-point-position={`${degrees}° ${SIGNS[signIndex]} ${minutes}′`}>{degrees}°<tspan fontFamily="ywastrochart">{ZODIAC_SIGNS[signIndex].glyph}</tspan>{minutes}′{motion}</text>)}
   </g>;
  });
 };
 return <figure className="pc-astro-wheel-container" style={{
  margin:"0 auto",
  maxWidth:fillDesktopCanvas?'100%':showPointDegrees||referenceGlyphs?800:560,
  background:palette.wheelBg,
  border:referenceLayout?"none":"1px solid var(--border-gold, rgba(212, 175, 55, 0.35))",
  borderRadius:12,
  padding:referenceLayout?0:16,
  boxShadow:referenceLayout?"none":"0 8px 32px rgba(0,0,0,0.35)",
  display:"flex",
  flexDirection:"column",
  alignItems:"center"
 }}>
  {/* Top Wheel Toolbar */}
  {!referenceLayout&&<div className="wheel-toolbar" style={{
   width: "100%",
   display: "flex",
   justifyContent: "space-between",
   alignItems: "center",
   marginBottom: 8,
  }}>
   <span className="wheel-art-badge-btn" style={{ fontSize: 11, cursor: "default" }}>
    ☉ {title} · 内圈: {innerLabel} / 外圈: {outerLabel}
   </span>
   <span style={{ fontSize: 11, color: "var(--text-tertiary)" }}>
    双圈黄经对照
   </span>
  </div>}

  <AstroWheelZoom title={`${title} · 内圈${innerLabel} / 外圈${outerLabel}`}><svg ref={svgRef} className={fillDesktopCanvas?'reference-fill-desktop-canvas':undefined} viewBox={`${referenceViewX} ${referenceViewY} ${referenceViewWidth} ${referenceViewHeight}`} width="100%" role="img"
   aria-label={`${title==='返照/原命双盘'?'返照原命双盘':title}：内圈${innerLabel}，外圈${outerLabel}`}
   style={{display:"block",borderRadius:12,overflow:"visible",width:"100%",maxWidth:fillDesktopCanvas?'100%':showPointDegrees||referenceGlyphs?760:480}}>
   {/* Outermost rim */}
   <circle cx={240} cy={240} r={224} fill="none"
    stroke={palette.ringStroke} strokeWidth={1.5} opacity={0.85}/>
   {referenceLayout&&chartFlags.includes(2048)&&Array.from({length:360},(_,i)=>{
    const length=(i%10===0?9:i%5===0?6:3)*referenceGeometry.scale,a=coords(i,224),b=coords(i,224+length);
    return <line key={`outer-${i}`} data-degree-tick="outer" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}/>;
   })}
   {!referenceLayout&&<circle cx={240} cy={240} r={221} fill="none"
    stroke="var(--border-subtle, rgba(212, 175, 55, 0.35))" strokeWidth={0.6} strokeDasharray="1 3"/>
   }
   
   {/* Inner zodiac boundary */}
   <circle cx={240} cy={240} r={zodiacInnerRadius} fill="none"
    stroke={palette.ringStroke} strokeWidth={1.2} opacity={0.75}/>
   {!referenceLayout&&termHighlight&&(()=>{const a=coords(termHighlight.start,195),b=coords(termHighlight.end,195);
    return <path aria-label={`当前上升界 ${termHighlight.owner}`} d={`M ${a.x} ${a.y} A 195 195 0 0 0 ${b.x} ${b.y}`}
     fill="none" stroke="var(--gold-primary)" strokeWidth={7}/>;})()}
   {showReferenceTerms&&LIST_SIGNS.flatMap((sign:string,i:number)=>
    EGYPTIAN_TERMS[sign].map(([owner,start,end]:[string,number,number])=>{
     const outer=zodiacInnerRadius,inner=outer-20*referenceGeometry.scale;
     const from=i*30+start,to=i*30+end,mid=(from+to)/2;
     const a=coords(from,outer),b=coords(to,outer),c=coords(to,inner),d=coords(from,inner),label=coords(mid,(outer+inner)/2);
     const color=chartFlags.includes(16)?SIGN_ELEMENT_COLORS[i]:palette.degText;
     const highlighted=!!termHighlight&&((Math.abs(termHighlight.start-from)<1e-9&&Math.abs(termHighlight.end-to)<1e-9)||(termHighlight.degree>=from&&termHighlight.degree<to));
     const accent=highlighted?SIGN_ELEMENT_COLORS[i]:color;
     const markerStart=highlighted?coords(termHighlight!.degree,inner+1.5*referenceGeometry.scale):null;
     const markerEnd=highlighted?coords(termHighlight!.degree,outer-1.5*referenceGeometry.scale):null;
     const markerDot=highlighted?coords(termHighlight!.degree,outer-4.5*referenceGeometry.scale):null;
     const ia=coords(from,outer-1.5*referenceGeometry.scale),ib=coords(to,outer-1.5*referenceGeometry.scale),ic=coords(to,inner+1.5*referenceGeometry.scale),id=coords(from,inner+1.5*referenceGeometry.scale);
     return <g key={`${sign}:${start}`} data-term-sign={sign} data-term-owner={owner} data-term-start={start} data-term-end={end} data-highlight-marker={highlighted?'Asc':undefined} data-highlight-owner={highlighted?termHighlight!.ownerId:undefined}>
      <path d={`M ${a.x} ${a.y} A ${outer} ${outer} 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 0 1 ${d.x} ${d.y} Z`} fill={highlighted?accent:'transparent'} fillOpacity={highlighted?0.26:undefined} stroke={highlighted?accent:palette.ringStroke} strokeWidth={(highlighted?2.25:1)*referenceGeometry.scale}/>
      {highlighted&&<><path d={`M ${ia.x} ${ia.y} A ${outer-1.5*referenceGeometry.scale} ${outer-1.5*referenceGeometry.scale} 0 0 0 ${ib.x} ${ib.y} L ${ic.x} ${ic.y} A ${inner+1.5*referenceGeometry.scale} ${inner+1.5*referenceGeometry.scale} 0 0 1 ${id.x} ${id.y} Z`} fill={accent} fillOpacity={0.12} stroke={accent} strokeWidth={3.5*referenceGeometry.scale} strokeLinejoin="round"/><line data-term-marker={String(termHighlight!.degree)} x1={markerStart!.x} y1={markerStart!.y} x2={markerEnd!.x} y2={markerEnd!.y} stroke={accent} strokeWidth={2.5*referenceGeometry.scale} strokeLinecap="round" opacity={0.96}/><circle cx={markerDot!.x} cy={markerDot!.y} r={4.5*referenceGeometry.scale} fill={accent} fillOpacity={0.92} stroke="var(--horosa-surface-solid)" strokeWidth={1.4*referenceGeometry.scale}/></>}
      <text x={label.x} y={label.y} transform={`rotate(${(orientation??90)-90-mid} ${label.x} ${label.y})`} textAnchor="middle" dominantBaseline="central" fontFamily="ywastrochart" fontSize={(highlighted?15:13)*referenceGeometry.scale} fontWeight={highlighted?700:400} fill={accent}>{AstroMsg[owner]}</text>
     </g>;
    }))}
   
   {/* Outer / Inner Planet Dividers */}
   <circle cx={240} cy={240} r={referenceLayout?referenceInnerRadius:145} fill="none"
    stroke={palette.ringStrokeSubtle} strokeWidth={1}/>
   <circle cx={240} cy={240} r={referenceLayout?referenceHouseOuter:86} fill="none"
    stroke={palette.ringStrokeSubtle} strokeWidth={0.8}/>
   {referenceLayout&&chartFlags.includes(1)&&chartFlags.includes(4096)&&Array.from({length:360},(_,i)=>{
    const length=(i%10===0?9:i%5===0?6:3)*referenceGeometry.scale,a=coords(i,referenceHouseOuter),b=coords(i,referenceHouseOuter-length);
    return <line key={`inner-${i}`} data-degree-tick="inner" x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}/>;
   })}
   
   {/* Center circle */}
   <circle cx={240} cy={240} r={referenceLayout?referenceHouseInner:45} fill={palette.centerDisc}
    stroke={palette.ringStroke} strokeWidth={1} opacity={0.9}/>
   {natalAspects()}
   {referenceLayout?LIST_SIGNS.map((sign:string,i:number)=>{
    const a=coords(i*30,224),b=coords((i+1)*30,224);
    const c=coords((i+1)*30,zodiacInnerRadius),d=coords(i*30,zodiacInnerRadius);
    const prop=SignsProp[sign],showRuler=chartFlags.includes(512),showTrip=chartFlags.includes(8);
    const labels:string[]=showRuler?[prop.Ruler,sign,...(prop.Exalt?[prop.Exalt]:[])]:[sign];
    if(showTrip){
     const [day,night,participating]=prop.Trip;
     labels.push('三',...(frame.isDiurnal?[day,night,participating]:[night,day,participating]));
    }
    const signIndex=labels.indexOf(sign),tripIndex=labels.indexOf('三');
    const labelRadius=224-19*referenceGeometry.scale;
    return <g key={sign} data-reference-zodiac={sign} {...meaning.trigger(signMeaning(sign),`${ZODIAC_SIGN_NAMES[i]}座`)}>
     <path d={`M ${a.x} ${a.y} A 224 224 0 0 0 ${b.x} ${b.y} L ${c.x} ${c.y} A ${zodiacInnerRadius} ${zodiacInnerRadius} 0 0 1 ${d.x} ${d.y} Z`} fill={SIGN_ELEMENT_COLORS[i]} fillOpacity={0.16} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}/>
     {labels.map((id,index)=>{
      const delta=signIndex-index;
      let angle=i*30+15+(tripIndex>0?5:0);
      if(index!==signIndex)angle+=tripIndex>0&&index>=tripIndex?-2+delta*3:delta*4;
      const position=coords(angle,labelRadius);
      const color=id===sign||chartFlags.includes(16)?SIGN_ELEMENT_COLORS[i]:palette.degText;
      return <text key={`${id}:${index}`} x={position.x} y={position.y} transform={`rotate(${(orientation??90)-90-angle} ${position.x} ${position.y})`} fontSize={(id===sign?24:12)*referenceGeometry.scale} fill={color} fontFamily={ASTRO_WHEEL_GLYPH_FONT} textAnchor="middle" dominantBaseline="central">{AstroMsg[id]||''}</text>;
     })}
    </g>;
   }):SIGNS.map((s,i)=>{
    const a=coords(i*30,zodiacInnerRadius),b=coords(i*30,224),t=coords(i*30+15,(zodiacInnerRadius+224)/2);
    const col=SIGN_ELEMENT_COLORS[i];
    return <g key={s} data-meaning-sign={LIST_SIGNS[i]} {...meaning.trigger(signMeaning(LIST_SIGNS[i]),`${ZODIAC_SIGN_NAMES[i]}座`)}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}
       stroke={palette.ringStrokeSubtle} strokeWidth={0.8}/>
      {[10, 20].map(sub => {
       const subA = coords(i*30 + sub, zodiacInnerRadius);
       const subB = coords(i*30 + sub, zodiacInnerRadius+5);
       return <line key={sub} x1={subA.x} y1={subA.y} x2={subB.x} y2={subB.y}
        stroke={palette.ringStrokeSubtle} strokeWidth={0.5}/>;
      })}
      <text x={t.x} y={t.y} fontSize={17} fill={col} fontWeight="bold"
        fontFamily={ASTRO_WHEEL_GLYPH_FONT}
        textAnchor="middle" dominantBaseline="central">{ZODIAC_SIGNS[i].glyph}</text>
    </g>;
   })}
   {referenceLayout&&frame.houses.map((h,index)=>{
    const span=houseSpan(h,index,frame.houses),outer=zodiacInnerRadius-(showReferenceTerms?20*referenceGeometry.scale:0);
    return <path key={`outer-sector-${h.id}`} data-planet-sector="outer" data-house-sector={h.id}
     d={sectorPath(h.lon,span,outer,referenceInnerRadius)} fill="transparent" stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}/>;
   })}
   {referenceLayout&&chartFlags.includes(1)&&inside.houses.map((h,index)=>{
    const rawInner=referenceInnerRadius/referenceGeometry.scale;
    const step=Math.max(50,rawInner-referenceHouseOuter/referenceGeometry.scale);
    return <path key={`inner-sector-${h.id}`} data-planet-sector="inner" data-house-sector={h.id}
     d={sectorPath(h.lon,houseSpan(h,index),referenceInnerRadius,Math.max(0,referenceInnerRadius-step*referenceGeometry.scale))} fill="transparent" stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}/>;
   })}
   {inside.houses.map((h,index)=>{
    const next=inside.houses[(index+1)%inside.houses.length];
    const midpoint=h.lon+(referenceLayout?houseSpan(h,index):wrap((next?.lon??h.lon+30)-h.lon))/2;
    const a=coords(h.lon,referenceLayout?referenceHouseInner:45),b=coords(h.lon,referenceLayout?referenceHouseOuter:85),t=coords(referenceLayout?midpoint:h.lon+4,referenceLayout?(referenceHouseInner+referenceHouseOuter)/2:71);
    const isAxis = h.id === "House1" || h.id === "House10";
    return <g key={h.id} data-house={h.id} data-cusp-longitude={h.lon.toFixed(6)}>
     <title>{innerLabel}{h.id} 宫头 {wrap(h.lon).toFixed(6)}°</title>
     {referenceLayout&&<path d={sectorPath(h.lon,houseSpan(h,index),referenceHouseOuter,referenceHouseInner)} fill={palette.centerDisc} fillOpacity={0.36} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale}/>}
     <line x1={a.x} y1={a.y} x2={b.x} y2={b.y}
       stroke={isAxis ? palette.ringStroke : palette.ringStrokeSubtle}
       strokeWidth={referenceLayout?referenceGeometry.scale:isAxis ? 1.5 : 0.9}
       strokeDasharray={referenceLayout||isAxis ? undefined : "3 2"}
     />
     <text data-meaning-house={h.id} {...meaning.trigger(houseMeaning(h.id),`第${h.id.slice(5)}宫`)} x={t.x} y={t.y} fontSize={referenceLayout?17*referenceGeometry.scale:9} fontWeight={referenceLayout?"normal":isAxis ? "bold" : "normal"}
       textAnchor="middle" dominantBaseline={referenceLayout?"central":undefined} fill={isAxis ? palette.degText : palette.houseNum}>{h.id.slice(5)}</text>
    </g>;
   })}
   {referenceLayout&&chartFlags.includes(1)&&chartFlags.includes(128)&&inside.objects.filter(p=>['Asc','Desc','MC','IC'].includes(p.id)).map(p=>{
    const a=coords(p.lon,referenceHouseInner),b=coords(p.lon,referenceInnerRadius);
    return <line key={p.id} data-angle-line={p.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={2*referenceGeometry.scale}/>;
   })}
   {referenceLayout&&chartFlags.includes(32)&&frame.houses.map(h=>{
    const suppliedSign=LIST_SIGNS.indexOf(h.sign),signIndex=suppliedSign>=0?suppliedSign:Math.floor(wrap(h.lon)/30);
    const signLon=typeof h.signlon==='number'&&Number.isFinite(h.signlon)?h.signlon:wrap(h.lon)%30;
    const seconds=Math.round(signLon*3600),degrees=Math.floor(seconds/3600),minutes=Math.floor(seconds/60)%60;
    const radius=224+20*referenceGeometry.scale;
    const a=coords(h.lon,radius),b=coords(h.lon,224-50*referenceGeometry.scale);
    return <g key={h.id} data-cusp-label={h.id}>
     <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.ringStroke} strokeWidth={referenceGeometry.scale} strokeDasharray={`${3*referenceGeometry.scale} ${3*referenceGeometry.scale}`}/>
     {[`${degrees}º`,AstroMsg[LIST_SIGNS[signIndex]],`${minutes}'`].map((label,index)=>{
      const angle=h.lon+(1-index)*3,position=coords(angle,radius);
      return <text key={index} data-meaning-sign={index===1?LIST_SIGNS[signIndex]:undefined} {...(index===1?meaning.trigger(signMeaning(LIST_SIGNS[signIndex]),`${ZODIAC_SIGN_NAMES[signIndex]}座`):{})} x={position.x} y={position.y} transform={`rotate(${(orientation??90)-90-angle} ${position.x} ${position.y})`} textAnchor="middle" dominantBaseline="central" fontSize={12*referenceGeometry.scale} fontFamily={index===1?'ywastrochart':'Helvetica Light, sans-serif'} fontWeight={index===1?400:600} fill={SIGN_ELEMENT_COLORS[signIndex]}>{label}</text>;
     })}
    </g>;
   })}
   {printObjects(outside.objects,171,outerLabel,true)}
   {(!referenceLayout||chartFlags.includes(1))&&printObjects(inside.objects,121,innerLabel,false)}
   {info&&canvasSize>=480&&([['natal',info.birth,20],['return',info.target,canvas.width-220]] as const).map(([side,rows,x])=>
    <g key={side} data-reference-chart-info={side}>{rows.map((row,index)=><text key={index}
     x={referenceViewX+x*viewportScale} y={referenceViewY+(20+20*index)*viewportScale}
     fill={palette.degText} fontFamily={ASTRO_WHEEL_TEXT_FONT} fontWeight={100} fontSize={14*referenceGeometry.scale}>{row}</text>)}</g>)}
   {!showNatalAspects&&<><circle cx={240} cy={240} r={16} fill="rgba(212, 175, 55, 0.12)" stroke="var(--gold-primary)" strokeWidth="0.8" />
   <text x={240} y={235} textAnchor="middle" fontSize={11} fontWeight={600}
     fill="var(--gold-primary)">内圈 {innerLabel}</text>
   <text x={240} y={250} textAnchor="middle" fontSize={10}
     fill="var(--text-secondary)">外圈 {outerLabel}</text></>}
  </svg></AstroWheelZoom>
  {info&&canvasSize<480&&<details className="return-comparison-mobile-info" aria-label="双盘资料" style={{alignSelf:'stretch',fontSize:14,color:palette.degText}}>
   <summary>查看双盘资料</summary>
   <div className="return-comparison-mobile-info-rows">{[info.birth,info.target].map((rows,i)=><div key={i}>{rows.map((row,j)=><div key={j}>{row}</div>)}</div>)}</div>
  </details>}
  {meaning.tooltip}
  {!referenceLayout&&<div className="wheel-aspect-legend" style={{ marginTop: 10, width: "100%", justifyContent: "center" }}>
    <span className="legend-item">
      <i className="legend-dot" style={{ background: ASP_COLORS[120] }} />
      <span style={{ marginRight: 2 }}>△</span> 拱 120°
    </span>
    <span className="legend-item">
      <i className="legend-dot" style={{ background: ASP_COLORS[60] }} />
      <span style={{ marginRight: 2 }}>⚹</span> 六合 60°
    </span>
    <span className="legend-item">
      <i className="legend-dot" style={{ background: ASP_COLORS[90] }} />
      <span style={{ marginRight: 2 }}>□</span> 刑 90°
    </span>
    <span className="legend-item">
      <i className="legend-dot" style={{ background: ASP_COLORS[180] }} />
      <span style={{ marginRight: 2 }}>☍</span> 冲 180°
    </span>
    <span className="legend-item">
      <i className="legend-dot" style={{ background: ASP_COLORS[0] }} />
      <span style={{ marginRight: 2 }}>☌</span> 合 0°
    </span>
  </div>}
  {!referenceLayout&&<figcaption style={{textAlign:"center",fontSize:12,color:"var(--text-secondary)",marginTop:8}}>
   内圈：{innerLabel} · 外圈：{outerLabel}；星体定位点和宫头均来自真实排盘黄经，密集文字经引线避让。
   {inside.houses.length!==12?" 内圈原盘未提供全部12宫宫头，不绘制缺失宫位。":""}
  </figcaption>}
 </figure>;
}
