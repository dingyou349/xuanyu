import type {ReturnComparisonChart} from './AstroReturnComparisonWheel';

/** The original outer ring consumes the response's positions, not its full inner chart. */
export function predictiveComparisonOuter(side:ReturnComparisonChart|null|undefined):ReturnComparisonChart|undefined{
 if(!Array.isArray(side?.chart?.objects))return undefined;
 return {chart:side.chart,lots:side.lots};
}

/** Windows perpredict.getAspects mirror for return-to-radix cross-aspects.
 * Source: astrostudy/perpredict.py getAspects and flatlib-ctrad2/flatlib/props.py.
 * Do not mix this with a scoring heuristic or the intra-chart aspects engine. */
export type OriginalAstroPoint={
 id:string;lon:number;sign?:string;signlon?:number;house?:string;
};
export type OriginalReturnAspect={
 a:string;b:string;degree:number;label:string;error:number;
};
export const ORIGINAL_RETURN_ASPECTS=[
 {degree:0,label:"☌ 合"},{degree:60,label:"✶ 六合"},
 {degree:90,label:"□ 刑"},{degree:120,label:"△ 拱"},
 {degree:180,label:"☍ 冲"}
] as const;
/** Reference LIST_OBJECTS (24 objects) and four angles. Supplementary
 * getPars lots are a separate array; they are not inputs to getAspects. */
const RETURN_ASPECT_IDS=new Set([
 "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus",
 "Neptune","Pluto","Chiron","North Node","South Node","Syzygy","Pars Fortuna",
 "Dark Moon","Purple Clouds","Pholus","Ceres","Pallas","Juno","Vesta",
 "Intp_Apog","Intp_Perg","Asc","Desc","MC","IC"
]);
/** Original props.object.orb; angle and virtual point orbs are zero. */
const SOURCE_ORBS:Record<string,number>={
 Sun:15,Moon:12,Mercury:7,Venus:8,Mars:8,Jupiter:9,Saturn:9,
 Uranus:5,Neptune:5,Pluto:5,Chiron:5,
 "North Node":12,"South Node":12,
 Pholus:3,Ceres:3,Pallas:3,Juno:3,Vesta:3
};
export function originalChartRoot(source:any):any{
 return source?.result?.chart||source?.Result?.chart||
  source?.result?.Result?.chart||source?.chart||null;
}
export function originalChartPoints(source:any):OriginalAstroPoint[]{
 const chart=originalChartRoot(source);
 return (Array.isArray(chart?.objects)?chart.objects:[])
  .filter((o:any)=>o&&RETURN_ASPECT_IDS.has(o.id)&&
   typeof o.lon==="number"&&Number.isFinite(o.lon));
}
export function originalChartLots(source:any):OriginalAstroPoint[]{
 const array=source?.result?.lots||source?.Result?.lots||
  source?.result?.Result?.lots||source?.lots;
 return (Array.isArray(array)?array:[]).filter((p:any)=>p&&
  typeof p.id==="string"&&p.id.startsWith("Pars ")&&
  typeof p.lon==="number"&&Number.isFinite(p.lon));
}
const shortestAngle=(a:number,b:number)=>{
 const delta=Math.abs(a-b)%360;
 return delta>180?360-delta:delta;
};
/** asporb>0: use configured absolute orb; <=0: source mean object orbs.
 * Tests use strict < (not <=), including the order 0,60,90,120,180.
 * Every actual aspect is returned; no arbitrary top-N truncation. */
export function originalReturnCrossAspects(
 returned:OriginalAstroPoint[],natal:OriginalAstroPoint[],asporb:number
):OriginalReturnAspect[]{
 const out:OriginalReturnAspect[]=[];
 for(const obj of returned){
  for(const nat of natal){
   const orb=Number.isFinite(asporb)&&asporb>0?asporb:
    ((SOURCE_ORBS[obj.id]??0)+(SOURCE_ORBS[nat.id]??0))/2;
   const delta=shortestAngle(obj.lon,nat.lon);
   for(const asp of ORIGINAL_RETURN_ASPECTS){
    const error=Math.abs(delta-asp.degree);
    if(error<orb){
     out.push({a:obj.id,b:nat.id,degree:asp.degree,label:asp.label,error});
     break; // the reference uses elif: at most one aspect per pair
    }
   }
  }
 }
 return out;
}
