import {astroYear,civilJdnOfYmd,civilYmdOfJdn,formatCivilDate,gregJdnOfYmd,gregYmdOfJdn} from './civilCalendar';

/** Match the reference civilMoment.birthMomentOfChart: civil day → local proleptic Gregorian moment. */
export function civilBirthLocalDate(chartObj: unknown): Date | null {
 const root = chartObj && typeof chartObj === 'object' ? (chartObj as { params?: { birth?: unknown; ad?: unknown; options?: { ad?: unknown } } }) : null;
 const rawBirth=`${root?.params?.birth||''}`.trim();
 const era=root?.params?.ad??root?.params?.options?.ad;
 const birth=rawBirth && !rawBirth.startsWith('-') && Number(era)<0 ? `-${rawBirth.replace(/^\+/, '')}` : rawBirth;
 // The source dateTimeParse accepts mixed separators, partial dates, and
 // normalizes a civil reform-gap date or non-leap February 29 through JDN.
 const match=/^([+-]?\d{1,6})(?:([-/])(\d{1,2})(?:([-/])(\d{1,2}))?)?(?:(?:T|\s+)(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:[.,](\d+))?)?)?\s*(Z|z|[+-]\d{2}(?::?\d{2})?)?$/.exec(birth);
 if(!match)return null;
 const [,ys,separator,monthText,,dayText,hourText,minuteText,secondText,fraction,zone]=match;
 if(separator===undefined&&!/^(?:\d{4}|[+-]\d{4,6})$/.test(ys))return null;
 const year=Number(ys),month=Number(monthText||1),day=Number(dayText||1);
 const hour=Number(hourText||0),minute=Number(minuteText||0),second=Number(secondText||0);
 const zoneMatch=zone&&zone.toLowerCase()!=='z'?/^([+-])(\d{2}):?(\d{2})?$/.exec(zone):null;
 if(!year||month<1||month>12||day<1||hour>24||minute>59||second>59||
  (hour===24&&(minute||second||Number(fraction||0)))||
  (zoneMatch&&(Number(zoneMatch[2])>23||Number(zoneMatch[3]||0)>59)))return null;
 const last=new Date(0);
 last.setUTCFullYear(year,month,0);
 if(day>last.getUTCDate()&&!(month===2&&day===29))return null;
 const jdn=civilJdnOfYmd(year,month,day);
 if(!Number.isFinite(jdn))return null;
 const greg=gregYmdOfJdn(jdn),local=new Date(0);
 local.setFullYear(greg.astroYear,greg.month-1,greg.day);
 local.setHours(hour,minute,second,0);
 return Number.isFinite(local.getTime())?local:null;
}

/** Reference moment.add(days,'days') rounds to a whole local day; display in civil calendar. */
export function civilDateAfterLocalDays(birthMs:number,days:number):string {
 const date=new Date(birthMs);
 if(!Number.isFinite(date.getTime())||!Number.isFinite(days))return '';
 date.setDate(date.getDate()+Math.round(days));
 const jdn=gregJdnOfYmd(date.getFullYear(),date.getMonth()+1,date.getDate());
 const p=civilYmdOfJdn(jdn);
 return formatCivilDate(astroYear(p.year),p.month,p.day);
}

/** Reference civilDateAfterDays adds rounded days to the civil day number. */
export function civilDateAfterBirthDays(birth:Date,days:number):string {
 if(!Number.isFinite(birth.getTime())||!Number.isFinite(days))return '';
 const jdn=gregJdnOfYmd(birth.getFullYear(),birth.getMonth()+1,birth.getDate())+Math.round(days);
 const p=civilYmdOfJdn(jdn);
 return formatCivilDate(astroYear(p.year),p.month,p.day);
}

// moment.add(n,'months') preserves local wall time and clamps the day at month end.
function addMonths(date:Date,months:number):Date {
 const targetMonth=date.getMonth()+months,end=new Date(0);
 end.setUTCFullYear(date.getFullYear(),targetMonth+1,0);
 const result=new Date(date);
 result.setMonth(targetMonth,Math.min(date.getDate(),end.getUTCDate()));
 return result;
}

/** Match moment(now).diff(birth,'years',true), including fractional months. */
export function civilMomentYearDiff(birth:Date,now:Date):number {
 const monthDiff=(a:Date,b:Date):number=>{
  if(a.getDate()<b.getDate())return -monthDiff(b,a);
  const whole=(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth();
  const anchor=addMonths(a,whole),distance=b.getTime()-anchor.getTime();
  const other=addMonths(a,whole+(distance<0?-1:1));
  const adjust=distance/(distance<0?anchor.getTime()-other.getTime():other.getTime()-anchor.getTime());
  return -(whole+adjust)||0;
 };
 return monthDiff(now,birth)/12;
}

/** Match moment(now).diff(birth,'days',true), including local DST offset changes. */
export function civilMomentDayDiff(birth:Date,now:Date):number {
 return (now.getTime()-birth.getTime()-(now.getTimezoneOffset()-birth.getTimezoneOffset())*60000)/86400000;
}
