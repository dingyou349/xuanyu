import {civilLastDayOfMonth} from '../platform/calendar/civilCalendar';
import {chartZoneCurrentCivil} from '../renderers/astro/astroOriginalRadixParams';

export const RETURN_ORBS=[-1,0.5,1,1.5,2,2.5,3,4,5];
export function validLocationCoordinate(raw:string,limit:number){
 const v=raw.trim();
 if(v==="")return false;
 const m=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(v);
 if(m){
  const deg=Number(m[1])+Number(m[3])/60+Number(m[4]||0)/3600;
  return Number(m[3])<60&&Number(m[4]||0)<60&&deg<=limit;
 }
 const n=Number(v);
 return Number.isFinite(n)&&Math.abs(n)<=limit;
}
export function coordinateNumber(raw:unknown){
 const text=String(raw??"").trim();
 const m=/^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
 if(m){const n=Number(m[1])+Number(m[3])/60+Number(m[4]||0)/3600;return /[sw]/i.test(m[2])?-n:n;}
 return text!==""&&Number.isFinite(Number(text))?Number(text):0;
}
export function coordinateParts(raw:unknown,lat:boolean){
 const num=coordinateNumber(raw),seconds=Math.round(Math.abs(num)*3600);
 return {direction:(num<0||Object.is(num,-0))?(lat?"s":"w"):(lat?"n":"e"),degree:Math.floor(seconds/3600),minute:Math.floor(seconds/60)%60};
}
export function coordinateText(value:number,lat:boolean){
 const p=coordinateParts(value,lat);
 return `${p.degree}${p.direction}${String(p.minute).padStart(2,"0")}`;
}
export function validOffset(v:string){
 const m=/^([+-])(\d{2}):(\d{2})$/.exec(v.trim());
 if(!m)return false;
 const h=Number(m[2]),minute=Number(m[3]);
 return h<=14&&minute<60&&(h!==14||minute===0);
}

export function seedReturnDate(params:Record<string,unknown>){
 let today;try{today=chartZoneCurrentCivil(new Date(),String(params.zone||"+00:00"));}
 catch{today=chartZoneCurrentCivil(new Date(),"+00:00");}
 const [currentYear,currentMonth,currentDay]=today.date.split("-").map(Number);
 const birth=/^-?\d{1,5}[/-](\d{1,2})[/-](\d{1,2})$/.exec(String(params.date||""));
 let month=Number(birth?.[1]||currentMonth),day=Number(birth?.[2]||currentDay);
 if(month===2&&day===29&&civilLastDayOfMonth(currentYear,2)<29){month=3;day=1;}
 return `${currentYear}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
}
