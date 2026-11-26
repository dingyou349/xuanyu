import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {computeBazi} from "../src/platform/offlineCalculationEngine";
import {
  parseBaziDisplayDate,parseBaziCivilTime,parseBaziLongitude,parseBaziZoneHours,
  makeBaziUtcDate,adjustBaziSolarParts,
} from "../src/platform/baziOfflineCivilOriginal";

const oracle=JSON.parse(readFileSync(
  resolve(process.cwd(),"src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function node(index:number,cache=new Map<number,any>()):any{
  if(cache.has(index))return cache.get(index);
  const n=oracle.nodes[index];
  if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
  const v:any=n.array?[]:{};cache.set(index,v);
  if(n.array)for(const i of n.array)v.push(node(i,cache));
  else for(const [key,i] of n.object)v[key]=node(i,cache);
  return v;
}
describe("八字 Web 离线备用引擎：原版民用时、零点及历史纪年",()=>{
  it("00:00、00:30 不再被读取为12时，缺省时间依Windows为午夜",()=>{
    expect(parseBaziCivilTime({date:"2026-10-13",time:"00:30:20"})).toMatchObject({hour:0,minute:30,second:20});
    expect(parseBaziCivilTime({date:"2026-10-13"}).hour).toBe(0);
    const r=computeBazi({date:"2026-10-13",time:"00:30:20",zone:"+08:00",timeAlg:1,gender:1});
    expect(r.bazi.nongli.clockTime).toBe("2026-10-13 00:30:20");
    expect(r.fourColumns.time.branch.cell).toBe("子");
  });
  it("全年份显示年安全读取、AD 1-99按原字面年代处理，不可偷偷映射到1900年",()=>{
    expect(parseBaziDisplayDate("-7040-07-19")).toEqual({year:-7040,month:7,day:19});
    expect(parseBaziDisplayDate("16799/07/19")).toEqual({year:16799,month:7,day:19});
    const early=parseBaziCivilTime({date:"0001-03-21",time:"23:44:12"});
    expect(makeBaziUtcDate(early).getUTCFullYear()).toBe(1);
    expect(makeBaziUtcDate(early).getUTCMinutes()).toBe(44);
    const fallback=computeBazi({date:"0009-03-21",time:"00:00:00",timeAlg:3,lon:120,zone:"+08:00"});
    // Windows Solar.toYmdHms pads a one-digit AD year to four digits.
    expect(/^0*9-03-21 00:00:00$/.test(fallback.bazi.nongli.clockTime)).toBe(true);
    expect(()=>computeBazi({date:"-0044-03-15",time:"12:00:00"})).toThrow(/公元 1~9999/);
    expect(()=>computeBazi({date:"10000-03-15",time:"12:00:00"})).toThrow(/公元 1~9999/);
    expect(()=>parseBaziCivilTime({date:"1500-02-29"})).not.toThrow();
    expect(()=>parseBaziCivilTime({date:"2000-02-30"})).toThrow(/civil date/);
    expect(()=>parseBaziCivilTime({date:"2001-02-29"})).toThrow(/civil date/);
    expect(()=>parseBaziCivilTime({date:"2026-10-13",time:"24:01:00"})).toThrow(/wrong hour 24/);
  });
  it("经度零点、空经度、gpsLon 回退及 UTC±0 的星阙真实输入语义",()=>{
    expect(parseBaziLongitude(0)).toBe(0);
    expect(parseBaziLongitude("0")).toBe(0);
    expect(parseBaziLongitude("118e27")).toBe(118.45);
    expect(parseBaziLongitude("74w30")).toBe(-74.5);
    expect(parseBaziLongitude(undefined)).toBeNull();
    expect(parseBaziLongitude("bad")).toBeNull();
    expect(parseBaziZoneHours("+00:00")).toBe(0);
    expect(parseBaziZoneHours("-07:30")).toBe(-7.5);
    const input=parseBaziCivilTime({date:"2026-10-13",time:"23:55:00"});
    expect(adjustBaziSolarParts(input,{timeAlg:0,zone:"+08:00"},()=>25)).toEqual(input);
    expect(adjustBaziSolarParts(input,{timeAlg:3,zone:"+08:00",gpsLon:120},()=>25)).toEqual(input);
    const west=adjustBaziSolarParts(input,{timeAlg:3,zone:"+08:00",lon:0},()=>0);
    expect(west.day).toBe(13);
    expect(west.hour).toBe(15);
    expect(west.minute).toBe(55);
  });
  it("四种时刻算法×两日柱×两时干选项，16组独立Windows金标四柱核销",()=>{
    const cases=oracle.cases.filter((c:any)=>
      c.expectedRef !== undefined && [0,1,2,3].includes(c.params?.timeAlg) &&
      c.params?.date==="1990-05-18" &&
      typeof c.params?.after23NewDay==="number" &&
      typeof c.params?.lateZiHourUseNextDay==="number"
    );
    const chosen=new Map<string,any>();
    for(const c of cases){
      const key=`${c.params.timeAlg}-${c.params.after23NewDay}-${c.params.lateZiHourUseNextDay}`;
      if(!chosen.has(key))chosen.set(key,c);
    }
    expect(chosen.size).toBe(16);
    for(const [key,c] of chosen){
      const expected=node(c.expectedRef).bazi.fourColumns;
      const actual=computeBazi(c.params).bazi.fourColumns;
      for(const p of ["year","month","day","time"]){
        expect(actual[p].ganzi,`${key} ${p}`).toBe(expected[p].ganzi);
      }
    }
  });
  it("性别大运方向来自输入而非恒男性，固定格局与用神不得瞎编",()=>{
    const input={date:"1990-05-18",time:"12:30:00",zone:"+08:00",timeAlg:1};
    const male=computeBazi({...input,gender:1});
    const female=computeBazi({...input,gender:0});
    expect(male.bazi.gender).toBe("Male");
    expect(female.bazi.gender).toBe("Female");
    expect(male.bazi.direction[0]?.mainDirect.ganzi).not.toBe(female.bazi.direction[0]?.mainDirect.ganzi);
    expect(male.usefulGod).not.toBe("木");
    expect(male.seasonStrength).toBe(male.wuxingStat?.dayMaster?.verdict||"");
  });
});
