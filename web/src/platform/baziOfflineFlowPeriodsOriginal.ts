import {Solar} from "lunar-javascript";

/** Exact Windows baziLunarLocal.js flow/year constructions:
 * safeSolarAtYearMD (526), buildFlowMonthsByYear (929),
 * buildDirection (971), buildMainDirection (997), buildSmallDirection (1012).
 * Source oracle fixes 2026 as current calendar year in its saved snapshots.
 */
type PillarBuilder=(ganzi:string,zhu:string)=>any;

export function baziYearBirthSolar(year:number,birthSolar:any):any {
  const month=birthSolar?.getMonth?.() ?? 7,day=birthSolar?.getDay?.() ?? 1;
  for(let d=day;d>=1;d--) {
    try {return Solar.fromYmd(year,month,d);} catch {/* leap-day fallback */}
  }
  return Solar.fromYmd(year,7,1);
}
export function baziYearStarCharger(solar:any):any {
  if(!solar?.getLunar)return null;
  try{
    const lunar=solar.getLunar();
    const name=lunar?.getXiu?.()||"";
    if(!name)return null;
    const luck=lunar.getXiuLuck?.()||"",song=lunar.getXiuSong?.()||"";
    return {name,luck,event:[luck?`${luck}宿`:"",song].filter(Boolean).join("。")};
  }catch{return null;}
}
/** Original returns null on non-current decades to keep flow computations lazy. */
export function baziOriginalFlowMonths(
  year:number,birthSolar:any,pillar:PillarBuilder,
):any[] {
  if(!Number.isFinite(year))return [];
  let indexes=Array.from({length:12},(_,i)=>i);
  if(birthSolar&&year===birthSolar.getYear())
    indexes=indexes.filter(i=>i+1>=birthSolar.getMonth());
  const seen=new Set<string>(),result:any[]=[];
  const pushTerm=(termYear:number,jie:any)=>{
    const term=jie.getName(),solar=jie.getSolar();
    const gz=solar.getLunar().getMonthInGanZhi();
    result.push({
      year:termYear,month:solar.getMonth(),day:solar.getDay(),term,
      date:solar.toYmd(),ganzi:gz,ganzhi:gz,
      ...pillar(gz,"月"),
    });
  };
  indexes.forEach((idx,i)=>{
    const jie=Solar.fromYmd(year,idx+1,1).getLunar().getNextJie(true);
    const term=jie.getName();
    if(idx===0&&term==="小寒")return;
    if(!seen.has(term)){seen.add(term);pushTerm(year,jie);}
    if(i===indexes.length-1&&term==="大雪"){
      const next=Solar.fromYmd(year+1,1,1).getLunar().getNextJie(true);
      pushTerm(year+1,next);
    }
  });
  return result;
}
export function baziOriginalLuckPeriods(
  daYunList:any[],dayGan:string,birthSolar:any,pillar:PillarBuilder,currentYear:number
) {
  const direction=daYunList.slice(1).map(d=>{
    const startYear=d.getStartYear(),endYear=d.getEndYear();
    const current=Number.isFinite(startYear)&&Number.isFinite(endYear) &&
      currentYear>=startYear&&currentYear<=endYear;
    return {
      age:d.getStartAge(),startYear,endYear,
      mainDirect:pillar(d.getGanZhi(),"运"),
      subDirect:d.getLiuNian().map((y:any)=>({
        year:y.getYear(),age:y.getAge(),index:y.getIndex(),
        flowMonths:current?baziOriginalFlowMonths(y.getYear(),birthSolar,pillar):null,
        starCharger:current?baziYearStarCharger(baziYearBirthSolar(y.getYear(),birthSolar)):null,
        ...pillar(y.getGanZhi(),"年"),
      })),
    };
  });
  const mainDirection=daYunList.map((d,i)=>{
    const gz=d.getGanZhi();
    return {age:d.getStartAge(),startYear:d.getStartYear(),year:d.getStartYear(),
      ganzi:gz,ganzhi:gz,index:i,...(gz?pillar(gz,"运"):{}),
    };
  });
  const smallDirection=daYunList.flatMap(d=>d.getXiaoYun()).map((item:any)=>{
    const year=item.getYear(),solar=baziYearBirthSolar(year,birthSolar);
    const solarLunar=solar.getLunar();
    const yearGz=solarLunar.getYearInGanZhiByLiChun?.() || solarLunar.getYearInGanZhi();
    const direct=pillar(item.getGanZhi(),"小");
    const yearPillar={
      year,age:item.getAge(),
      starCharger:year===currentYear?baziYearStarCharger(solar):null,
      ...pillar(yearGz,"年"),
    };
    return {
      year,age:item.getAge(),ganzi:item.getGanZhi(),ganzhi:item.getGanZhi(),
      direct,yearGanzi:yearPillar,...direct,
    };
  });
  return {direction,mainDirection,smallDirection};
}
