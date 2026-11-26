/** Windows astro3d/pdTimelineMath.js math, isolated from Three and UI.
 * All events are sourced from genuine PD rows. Never infer missing dates.
 */
import type {PdEventRow} from "./primaryDirectionEngine";
import {parsePrimaryStarPoint} from './primaryStarPoint';
// @ts-expect-error source JavaScript translation tables
import {AstroMsg,AstroTxtMsg,AstroMsgCN} from '../renderers/astroClassical/astroText';
export const TL_ZOOM_MIN=2;
export const TL_ZOOM_MAX=4000;
export const TL_CHIP_MODE_MIN=7;
export const TL_PAD_X=26;
export const TL_YEAR_OPTIONS=[50,80,100,120,150,200,300,360] as const;
/** Windows AstroPDSphere.getAxisYears: an explicit timeline override
 * takes precedence over the shared Primary Directions pdYears setting.
 * The resulting number MUST be used for the Rust query as well as the SVG.
 */
export function originalPrimaryAxisYears(
 override:number|null|undefined,pdYears:number
):number{
 if(typeof override==="number"&&Number.isFinite(override)&&override>0)
  return override;
 const years=Math.round(Number(pdYears));
 return Number.isFinite(years)&&years>0?years:100;
}
/** Windows constructor clamps persisted horosa.pdsphere.axisYears 20..360. */
export function readOriginalPrimaryAxisOverride():number|null{
 try{
  const raw=localStorage.getItem("horosa.pdsphere.axisYears");
  if(raw===null||!raw.trim())return null;
  const years=parseInt(raw,10);
  return Number.isFinite(years)&&years>0?
   Math.min(360,Math.max(20,years)):null;
 }catch{return null;}
}

export const TL_DIRECT_HEX="#ffd700";
export const TL_CONVERSE_HEX="#00e0e0";
export type TimelineEvent={x:number;w:number;lane?:number;overflow?:boolean};
export function clampZoom(value:number):number{
 const n=Number(value);
 if(!Number.isFinite(n))return TL_ZOOM_MIN;
 return Math.max(TL_ZOOM_MIN,Math.min(TL_ZOOM_MAX,n));
}
export function fitPxPerYear(plotW:number,axisYears:number):number{
 const w=Math.max(80,Number(plotW)||0);
 const y=Math.max(1,Number(axisYears)||0);
 return Math.max(.8,w/y);
}
export function niceTickStep(pxPerYear:number,minGapPx=44):number{
 for(const step of [1,2,5,10,20,50,100])
  if(step*pxPerYear>=minGapPx)return step;
 return 100;
}
/** As in original: sort by x, first non-colliding lane; overflow is a
 * dot and does not advance the lane's end (prevents a dense cascade).
 */
export function packLanes<T extends TimelineEvent>(
 events:ReadonlyArray<T>,laneCount=3,gapPx=3
):Array<T & {lane:number;overflow:boolean}>{
 const n=Math.max(1,laneCount);
 const ends=new Array<number>(n).fill(-Infinity);
 const out:Array<T&{lane:number;overflow:boolean}>=[];
 [...events].sort((a,b)=>a.x-b.x).forEach(ev=>{
  const left=ev.x-ev.w/2;
  let lane=-1;
  for(let i=0;i<n;i++){
   if(left>=ends[i]+gapPx){lane=i;break;}
  }
  if(lane<0){
   let best=0;
   for(let i=1;i<n;i++)if(ends[i]<ends[best])best=i;
   out.push({...ev,lane:best,overflow:true});return;
  }
  ends[lane]=ev.x+ev.w/2;
  out.push({...ev,lane,overflow:false});
 });
 return out;
}
export function chipModeOf(pxPerYear:number,axisYears:number,
 laneEventCount:number,avgChipW=46,laneCount=3):boolean{
 if(pxPerYear<TL_CHIP_MODE_MIN)return false;
 const n=Math.max(1,Number(laneEventCount)||0);
 const spacing=pxPerYear*Math.max(1,axisYears)/n;
 return spacing>=(avgChipW/Math.max(1,laneCount))+2;
}
export type GlyphSegment={t:string;astro:boolean};
// The shared source table provides ywastrochart font slots, not Unicode.
const ASPECT_SYMBOL:Record<string,string>={
 "0":"M","60":"P","90":"R","120":"S","180":"W",
 "45":"O","135":"T","30":"N","150":"V"
};
export function primaryTimelinePointSegments(id:string):GlyphSegment[]{
 const star=parsePrimaryStarPoint(id);
 if(star){
  const out:GlyphSegment[]=[{t:'★'+star.name,astro:false}];
  if(star.degree)out.push({t:ASPECT_SYMBOL[String(star.degree)]||star.degree+'°',
   astro:Boolean(ASPECT_SYMBOL[String(star.degree)])});
  return out;
 }
 const parts=String(id||"").split("_");
 const seg=(base:string):GlyphSegment=>{
  const text=String(base||"");
  if(/^House\d+$/.test(text))return {t:text.slice(5)+"宫",astro:false};
  const glyph=(AstroMsg as Record<string,string>)[text];
  return glyph!==undefined&&glyph!==null&&String(glyph).length<=2?
   {t:String(glyph),astro:true}:
   {t:(AstroTxtMsg as Record<string,string>)[text]||
    (AstroMsgCN as Record<string,string>)[text]||text,astro:false};
 };
 if(parts.length<2)return [seg(id)];
 const head=parts[0],body=parts[1],last=parts.at(-1)||"0";
 if(head==="T")return [seg(body),{t:"界",astro:false}];
 if(head==="A"||head==="C")return [seg(body),{
  t:head==="A"?"映":"反映",astro:false}];
 if(head==="PD"||head==="PC")return [seg(body),{
  t:head==="PD"?"平行":"反平行",astro:false}];
 if(head==="MP"||head==="RP")return [seg(body),{
  t:(head==="MP"?"世平":"急动")+
   ({'0':'MC','90':'ASC','180':'IC','270':'DSC'}[last]||''),
  astro:false}];
 if(head==="LT")return [{t:body.replace(/^Pars /,"")+"点",astro:false}];
 if(head==="HC"){
  const m=/^Cusp(\d+)$/.exec(body);
  return [{t:m?m[1]+"宫头":body,astro:false}];
 }
 if(["D","S","N"].includes(head)){
  const base=parts.slice(1,-1).join("_");
  const segs=[seg(base)];
  if(last!=="0")segs.push({t:ASPECT_SYMBOL[last]||last+"°",
   astro:Boolean(ASPECT_SYMBOL[last])});
  return segs;
 }
 return [seg(id)];
}
export function rowGlyphSegs(row:Pick<PdEventRow,
 "promittorId"|"significatorId">):GlyphSegment[]{
 return [...primaryTimelinePointSegments(row.promittorId),
  {t:"→",astro:false},
  ...primaryTimelinePointSegments(row.significatorId)];
}
export function estSegsWidth(segs:GlyphSegment[],
 fontPx=11,padPx=10):number{
 let w=0;
 for(const s of segs||[])w+=String(s?.t).length*fontPx*
  (s?.astro ? .72 : 1);
 return Math.ceil(w+padPx);
}
export function dotSpecOf(id:string){
 const prefix=String(id||"");
 if(/^[TACDS]_/.test(prefix))return {r:2.4,op:.42};
 const base=prefix.includes("_")?prefix.split("_")[1]:prefix;
 if(base==="Sun"||base==="Moon")return {r:5,op:.95};
 if(["Mercury","Venus","Mars"].includes(base))return {r:4.2,op:.85};
 if(["Jupiter","Saturn"].includes(base))return {r:3.6,op:.8};
 return {r:3,op:.6};
}
export type PlacedPdEvent={
 row:PdEventRow;age:number;x:number;y:number;
 lane:number;overflow:boolean;conv:boolean;
 segs:GlyphSegment[];w:number;r:number;op:number;
};
export function layoutPrimaryTimeline(rows:PdEventRow[],birthMs:number,
 axisYears:number,ppy:number,ageOf:(r:PdEventRow,birthMs:number)=>number
):{events:PlacedPdEvent[];chipMode:boolean;contentW:number;tickStep:number;
 axisY:number;directTop:number;converseTop:number;laneH:number}{
 const plotW=Math.max(1,axisYears*ppy);
 const events=rows.map(row=>({
  row,age:ageOf(row,birthMs),conv:row.degree<0
 })).filter(v=>Number.isFinite(v.age)&&v.age>=0&&v.age<=axisYears)
 .map(v=>({...v,x:TL_PAD_X+Math.max(0,Math.min(1,
  v.age/axisYears))*plotW}));
 const cntD=events.filter(e=>!e.conv).length;
 const chipMode=chipModeOf(ppy,axisYears,
  Math.max(cntD,events.length-cntD));
 const SUB=chipMode?22:11;
 const directTop=chipMode?16:20;
 const converseTop=chipMode?92:98;
 const axisY=chipMode?84:78;
 const laneH=SUB*2+(chipMode?18:9);
 const sized=events.map(e=>({...e,
  segs:rowGlyphSegs(e.row),
  w:chipMode?estSegsWidth(rowGlyphSegs(e.row),12.5,14):0,
  ...dotSpecOf(e.row.promittorId)
 }));
 let placed:PlacedPdEvent[]=[];
 if(chipMode){
  const lay=(conv:boolean,top:number)=>packLanes(
   sized.filter(e=>e.conv===conv),3,3).map(e=>({
    ...e,y:top+e.lane*SUB
   }));
  placed=[...lay(false,directTop),...lay(true,converseTop)];
 }else{
  const laneRows:{d:Array<Array<typeof sized[number]>>;
   c:Array<Array<typeof sized[number]>>}={
   d:[[],[],[]],c:[[],[],[]]
  };
  [...sized].sort((a,b)=>b.r-a.r).forEach(ev=>{
   const lanes=laneRows[ev.conv?"c":"d"];
   let lane=lanes.length-1;
   for(let i=0;i<lanes.length;i++){
    if(!lanes[i].some(other=>Math.abs(other.x-ev.x)<
     other.r+ev.r+1.2)){lane=i;break;}
   }
   lanes[lane].push(ev);
   placed.push({...ev,lane,overflow:false,
    y:(ev.conv?converseTop:directTop)+lane*SUB});
  });
 }
 return {events:placed,chipMode,contentW:plotW+TL_PAD_X*2,
  tickStep:niceTickStep(ppy),axisY,directTop,converseTop,laneH};
}
