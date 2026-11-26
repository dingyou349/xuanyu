import {
 astroYear, displayYear, civilLastDayOfMonth, civilPartsFromWallMs,
 civilWallMs, civilYmdExists, formatCivilDate,
 parseCivilInputDate,
} from "../../platform/calendar/civilCalendar";

/** Birth-place civil clock using the upstream v3.12 historical calendar.
 * Seconds/days use an integer wall-clock axis, independent of host DST.
 * Month/year changes retain this input's existing end-of-month clamp.
 */
export type AstroCivilStep = "1m"|"4m"|"5m"|"10m"|"15m"|"30m"|"1h"|"2h"|"1d"|"1mo"|"1y";
export type AstroCivilTime={date:string;time:string};

/** Parse a complete editable civil timestamp without using the host time zone. */
export function parseAstroCivilTime(value:string):AstroCivilTime {
 const match=/^\s*([+-]?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?\s*$/.exec(value);
 const date=match&&parseCivilInputDate(match[1]);
 const hour=Number(match?.[2]),minute=Number(match?.[3]),second=Number(match?.[4]??0);
 if(!date||hour>23||minute>59||second>59)throw Error("日期或时间无效，请输入 YYYY-MM-DD HH:mm:ss");
 const pad=(n:number)=>String(n).padStart(2,"0");
 const year=(date.year<0?"-":"")+String(Math.abs(date.year)).padStart(4,"0");
 return {date:`${year}-${pad(date.month)}-${pad(date.day)}`,time:`${pad(hour)}:${pad(minute)}:${pad(second)}`};
}

export function shiftAstroCivilTime(date:string,time:string,step:AstroCivilStep,direction:1|-1):AstroCivilTime{
 const d=/^(-?\d{4,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(date.trim());
 const t=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
 if(!d||!t||direction!==1&&direction!==-1)throw Error("占星输入日期/时间格式无效");
 const year=Number(d[1]),month=Number(d[2]),day=Number(d[3]);
 const hour=Number(t[1]),minute=Number(t[2]),second=Number(t[3]||0);
 if(Math.abs(year)>999999||!civilYmdExists(year,month,day)||hour>23||minute>59||second>59)
  throw Error("占星输入日期/时间在民用历无效");
 let wall=civilWallMs(year,month,day,hour,minute,second);
 if(step==="1mo"||step==="1y"){
  let ay=astroYear(year),mm=month;
  if(step==="1mo"){
   const total=ay*12+(month-1)+direction;
   ay=Math.floor(total/12);mm=((total%12)+12)%12+1;
  }else{ay+=direction;}
  const yy=displayYear(ay);
  let dd=Math.min(day,civilLastDayOfMonth(yy,mm));
  if(yy===1582&&mm===10&&dd>=5&&dd<=14)dd=direction>0?dd+10:4;
  wall=civilWallMs(yy,mm,dd,hour,minute,second);
 }else{
  const units:{[key:string]:number}={"1m":1,"4m":4,"5m":5,"10m":10,"15m":15,"30m":30,"1h":60,"2h":120,"1d":1440};
  if(!(step in units))throw Error("不支持的占星时间微调步长");
  wall+=direction*units[step]*60000;
 }
 const result=civilPartsFromWallMs(wall);
 if(!result||Math.abs(result.year)>999999)throw Error("日期超出有效年份范围");
 const pad=(n:number)=>String(n).padStart(2,"0");
 return {date:formatCivilDate(astroYear(result.year),result.month,result.day),
  time:pad(result.hour)+":"+pad(result.minute)+":"+pad(result.second)};
}
