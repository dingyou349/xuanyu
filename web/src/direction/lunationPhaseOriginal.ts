/** Compatibility entry for callers with native chart shapes; the UI and AI share one engine. */
import * as lunar from '../ai/original/astro/lunationPhase';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {civilBirthLocalDate,civilMomentDayDiff} from '../platform/calendar/civilBirthMoment';

function source(chart:any){
 const adapted=natalChatObjFrom(chart);
 const p=adapted.params;
 return {...adapted,params:p.birth||!p.date?p:{...p,birth:`${p.date} ${p.time||''}`.trim()}};
}
export const {PHASES_8,PROG_ELONG_RATE,LUNATION_DEFAULT_OPTS,computeLunationPhase}=lunar;
export const SYNODIC_YEARS=360/PROG_ELONG_RATE;
export const norm360=(v:number)=>((v%360)+360)%360;
export function westernSourceSunMoon(chart:any):{sun:number;moon:number}|null{
 const objects=source(chart).chart?.objects||[];
 const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
 const lon=(id:string)=>{
  const o=objects.find((item:any)=>item?.id===id);
  if(!o)return null;
  if(o.lon!==undefined&&o.lon!==null&&String(o.lon).trim()!==''&&Number.isFinite(Number(o.lon)))return Number(o.lon);
  const sign=signs.indexOf(o.sign);
  return sign>=0&&o.signlon!==undefined&&o.signlon!==null&&String(o.signlon).trim()!==''&&Number.isFinite(Number(o.signlon))?sign*30+Number(o.signlon):null;
 };
 const sun=lon('Sun'),moon=lon('Moon');
 return sun===null||moon===null?null:{sun,moon};
}
export const buildLunationPhases=(chart:any,opts?:{maxAge?:number})=>lunar.buildLunationPhases(source(chart),opts);
export const phaseAtAge=(chart:any,age:number|null)=>lunar.phaseAtAge(source(chart),age);
export function lunationCurrentAge(chart:any,now=new Date()):number|null{
 const birth=civilBirthLocalDate(source(chart));
 return birth?civilMomentDayDiff(birth,now)/365.2422:null;
}
