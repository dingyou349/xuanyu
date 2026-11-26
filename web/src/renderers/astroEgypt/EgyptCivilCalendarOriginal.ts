/**
 * Windows Egyptian civil 365-day wandering calendar and Sothic cycle.
 * Original: divination/data/egyptianData.js:215–386 and
 * egyptianSchools.js:167–196. All dates are real chart-local civil days,
 * no synthetic default birthdays or extrapolated Sirius observations.
 */
export const EGYPT_CIVIL_SEASONS=[
 {cn:"泛滥季",translit:"Akhet",months:["Thoth","Phaophi","Athyr","Choiak"]},
 {cn:"生长季",translit:"Peret",months:["Tybi","Mechir","Phamenoth","Pharmuthi"]},
 {cn:"收获季",translit:"Shemu",months:["Pachon","Payni","Epiphi","Mesore"]},
] as const;
export const EGYPT_EPAGOMENAL=["Osiris","Horus","Seth","Isis","Nephthys"];
export const SOTHIC_CYCLE_YEARS=1460;
export function egyptJulianCalendarJDN(year:number,month:number,day:number){
 const a=Math.floor((14-month)/12),y=year+4800-a,m=month+12*a-3;
 return day+Math.floor((153*m+2)/5)+365*y+Math.floor(y/4)-32083;
}
export const EGYPT_CALENDAR_ANCHORS={
 ce139:{label:"公元139年重合点",jd:egyptJulianCalendarJDN(139,7,20)-.5},
 nabonassar:{label:"那波那萨尔纪元",jd:egyptJulianCalendarJDN(-746,2,26)-.5},
 philip:{label:"腓力纪元",jd:egyptJulianCalendarJDN(-323,11,12)-.5},
} as const;
export type EgyptCivilAnchor=keyof typeof EGYPT_CALENDAR_ANCHORS;
export function egyptGregorianJD(year:number,month:number,day:number){
 const a=Math.floor((14-month)/12),y=year+4800-a,m=month+12*a-3;
 return day+Math.floor((153*m+2)/5)+365*y+Math.floor(y/4)-Math.floor(y/100)+Math.floor(y/400)-32045-.5;
}
export function egyptGregorianFromJD(jd:number){
 const jdn=Math.floor(jd+.5),a=jdn+32044,b=Math.floor((4*a+3)/146097),
 c=a-Math.floor(146097*b/4),d=Math.floor((4*c+3)/1461),
 e=c-Math.floor(1461*d/4),m=Math.floor((5*e+2)/153);
 return {year:100*b+d-4800+Math.floor(m/10),month:m+3-12*Math.floor(m/10),
  day:e-Math.floor((153*m+2)/5)+1};
}
export function egyptBirthCivilJD(chartData:any){
 const chart=chartData?.result?.chart||chartData?.chart;
 const cd=chart?.date;
 if(cd&&cd.jd!=null&&Number.isFinite(Number(cd.jd))){
  const off=Number.isFinite(Number(cd.utcoffset?.value))?Number(cd.utcoffset.value):0;
  const jd=Math.floor(Number(cd.jd)+off/24+.5)-.5;
  return {jd,...egyptGregorianFromJD(jd)};
 }
 if(cd?.date?.jdn!=null&&Number.isFinite(Number(cd.date.jdn))){
  const jd=Number(cd.date.jdn)-.5;
  return {jd,...egyptGregorianFromJD(jd)};
 }
 const str=chartData?.params?.date||chartData?.birthDate||chartData?.dateText;
 const mat=String(str||"").match(/^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/);
 if(!mat)return null;
 const year=Number(mat[1]),month=Number(mat[2]),day=Number(mat[3]);
 if(month<1||month>12||day<1||day>31)return null;
 return {jd:egyptGregorianJD(year,month,day),year,month,day};
}
export function egyptCivilFromJD(jd:number,anchorJD:number=EGYPT_CALENDAR_ANCHORS.ce139.jd){
 if(!Number.isFinite(jd)||!Number.isFinite(anchorJD))return null;
 const days=Math.floor(jd-anchorJD),n=Math.floor(days/365),
 dayOfYear=days-n*365+1,year=n+1;
 if(dayOfYear>360){
  const e=dayOfYear-360,deity=EGYPT_EPAGOMENAL[e-1]||"";
  return {year,dayOfYear,isEpagomenal:true,epagomenal:e,season:"",
   seasonIndex:-1,month:"",monthIndex:-1,monthName:"",day:e,decade:null,
   deity,text:`${year} 年 闰余第 ${e} 日${deity?`(${deity} 诞)`:""}`};
 }
 const zero=dayOfYear-1,seasonIndex=Math.floor(zero/120),
 monthInSeason=Math.floor((zero%120)/30),day=(zero%30)+1,
 s=EGYPT_CIVIL_SEASONS[seasonIndex];
 const name=s?.months[monthInSeason]||"";
 return {year,dayOfYear,isEpagomenal:false,epagomenal:0,
  season:s?.cn||"",seasonIndex,month:monthInSeason+1,
  monthIndex:seasonIndex*4+monthInSeason+1,monthName:name,day,
  decade:Math.floor(zero/10),deity:"",
  text:`${year} 年 ${s?.cn||""}第 ${monthInSeason+1} 月(${name}) ${day} 日`};
}
export function egyptSothicPosition(jd:number,anchorJD:number=EGYPT_CALENDAR_ANCHORS.ce139.jd){
 if(!Number.isFinite(jd)||!Number.isFinite(anchorJD))return null;
 const julianYears=(jd-anchorJD)/365.25;
 const position=((julianYears%SOTHIC_CYCLE_YEARS)+SOTHIC_CYCLE_YEARS)%SOTHIC_CYCLE_YEARS;
 return {julianYears,position,percent:position/SOTHIC_CYCLE_YEARS*100,
  driftDays:julianYears/4,cycleIndex:Math.floor(julianYears/SOTHIC_CYCLE_YEARS)};
}
