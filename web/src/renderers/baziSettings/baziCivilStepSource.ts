/**
 * Source-safe civil time stepping for the original Windows Bazi page.
 * dateStrSafe.js uses signed display years (no year zero); lunar-javascript
 * Solar is astronomical-year based (year zero = display BCE year -1).
 * Julian dates through 1582-10-04, then Gregorian dates from 1582-10-15.
 */
import {Solar} from "lunar-javascript";

export type BaZiStepUnit="4m"|"1h"|"1d"|"1mo"|"1y";
const YEAR=/^(-?)(\d{1,5})-(\d{1,2})-(\d{1,2})$/;
const TIME=/^(\d{2}):(\d{2})(?::(\d{2}))?$/;
const astro=(display:number)=>display<0?display+1:display;
const display=(a:number)=>a<=0?a-1:a;
const fmt=(y:number,m:number,d:number,t:number,min:number,sec:number)=>({
  date:(y<0?"-":"")+String(Math.abs(y)).padStart(4,"0")+
       "-"+String(m).padStart(2,"0")+"-"+String(d).padStart(2,"0"),
  time:[t,min,sec].map(x=>String(x).padStart(2,"0")).join(":"),
});
function validDate(y:number,m:number,d:number){
  const greg=y>1582 || (y===1582&&(m>10||(m===10&&d>=15)));
  const leap=y%4===0&&(!greg||y%100!==0||y%400===0);
  const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
  return m>=1&&m<=12&&d>=1&&d<=days[m-1]&&
    !(y===1582&&m===10&&d>=5&&d<=14);
}
function parse(date:string,time:string) {
  const m=YEAR.exec(date),t=TIME.exec(time);
  if(!m||!t)throw Error("八字日期或时间格式无效");
  const y=(m[1]==="-"?-1:1)*Number(m[2]),mon=Number(m[3]),day=Number(m[4]);
  const h=Number(t[1]),min=Number(t[2]),sec=Number(t[3]||0);
  if(y===0||!validDate(astro(y),mon,day)||h>23||min>59||sec>59)
    throw Error("八字日期或时间超出历法范围");
  const s=Solar.fromYmdHms(astro(y),mon,day,h,min,sec);
  return {s,ay:astro(y),mon,day,h,min,sec};
}
export function shiftBaZiSourceCivilTime(date:string,time:string,unit:BaZiStepUnit,step:1|-1){
  const {s,ay,mon,day,h,min,sec}=parse(date,time);
  if(unit==="4m"||unit==="1h"||unit==="1d"){
    const delta=step*(unit==="4m"?4/1440:unit==="1h"?1/24:1);
    const target=Solar.fromJulianDay(s.getJulianDay()+delta);
    return fmt(display(target.getYear()),target.getMonth(),target.getDay(),
      target.getHour(),target.getMinute(),target.getSecond());
  }
  let year=ay,month=mon;
  if(unit==="1y")year+=step;
  else if(unit==="1mo"){
    const serial=ay*12+mon-1+step;
    year=Math.floor(serial/12);
    month=((serial%12)+12)%12+1;
  }else throw Error("未支持的八字时间步长");
  let clamped=day;
  while(clamped>0&&!validDate(year,month,clamped))clamped--;
  if(clamped<1)throw Error("八字目标日期无有效历法日");
  return fmt(display(year),month,clamped,h,min,sec);
}
