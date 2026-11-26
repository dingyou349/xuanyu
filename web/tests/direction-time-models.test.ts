/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, afterEach, vi } from "vitest";
import { formatPdOrbRange, formatPdRawRow } from "../src/direction/primaryDirectionEngine";
import { civilInputMomentWallMs } from "../src/platform/calendar/civilCalendar";
import { buildPersianHits } from "../src/direction/persianSymbolicOriginal";
import { buildPersianDirectedSnapshotText } from "../src/ai/original/astro/persianDirectedSnapshot";
import { progressionToday } from "../src/direction/progressionSettings";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { calculatePrenatalChart } from "../src/direction/prenatalChart";

describe("direction-pd-age-v312-parity", () => {
describe("主限年龄与星阙显示口径", () => {
  it("显示一位小数，同时保留完整年龄供事件定位", () => {
    const birth = civilInputMomentWallMs("1990-01-01 12:00:00");
    const row = formatPdRawRow([-0.218533, "S_Pluto_90", "N_North Node_0", "Z", "1990-03-21 22:20:48"], 0, birth);
    expect(row.age).toBe("0.2");
    expect(row.ageNum).toBeGreaterThan(0.21);
    expect(row.ageNum).toBeLessThan(0.23);
  });
  it("跨 1582 年改历时按民用历的连续天数计算年龄", () => {
    const birth = civilInputMomentWallMs("1582-10-04 12:00:00");
    const row = formatPdRawRow([1, "N_Sun_0", "N_Moon_0", "Z", "1583-10-04 12:00:00"], 0, birth);
    expect(row.ageNum).toBeCloseTo(355 / 365.25, 10);
    expect(row.age).toBe("1.0");
  });
  it("跨公元前后计算影响期，不产生零年", () => {
    expect(formatPdOrbRange("-0001-12-31 12:00:00", 1 / 365.25)).toBe("-0001-12 ~ 0001-01");
  });
});
});

describe("direction-persian-v314", () => {
const chart={params:{birth:'2000-01-01 12:00:00'},chart:{objects:[
 {id:'Sun',lon:0},{id:'Moon',lon:90},{id:'Pluto',lon:180},
],houses:[]}};

describe('3.14 波斯周期律',()=>{
 it('按每颗星的周期列出多次应期，并用选定年长换算日期',()=>{
  const opts={rateKey:'periodic',maxYears:200,direction:'direct',persianYear:'hellenistic'} as any;
  const hits=buildPersianHits(chart,opts);
  const sunMoon=hits.filter(h=>h.promittor==='Sun'&&h.significator==='Moon'&&h.aspect===0);
  expect(sunMoon.slice(0,3).map(h=>h.age)).toEqual([4.75,23.75,42.75]);
  expect(sunMoon[0].date).toBe('2004-09-06');
  expect(hits.some(h=>h.promittor==='Pluto'&&h.significator==='Sun'&&h.aspect===0&&h.age===124)).toBe(true);
  const solar=buildPersianHits(chart,{...opts,persianYear:'solar'});
  expect(solar.find(h=>h.promittor==='Sun'&&h.significator==='Moon'&&h.aspect===0)?.date).toBe('2004-10-01');
 });
 it('AI 快照标明周期律与选定年长，并包含相同的应期',()=>{
  const text=buildPersianDirectedSnapshotText(chart,{rateKey:'periodic',direction:'direct',maxYears:50,persianYear:'hellenistic',datetime:'2020-01-01 12:00:00'});
  expect(text).toContain('周期律');
  expect(text).toContain('年长：');
  expect(text).toContain('2004-09-06');
 });
});
});

describe("direction-progression-chart-zone", () => {
it("推运默认日期按命盘时区取今日", () => {
  const instant = new Date("2026-10-29T01:00:00Z");
  expect(progressionToday("-07:00", instant)).toBe("2026-10-28");
  expect(progressionToday("+08:00", instant)).toBe("2026-10-29");
  expect(progressionToday("+00:00", instant)).toBe("2026-10-29");
});
});

describe("direction-prenatal-chart-request", () => {
describe('产前朔望衍生盘与本命盘的请求默认值',()=>{
 afterEach(()=>vi.unstubAllGlobals());
 it('衍生盘保留后端命度默认值，本命盘仍发送 asc',async()=>{
  const requests:any[]=[];
  vi.stubGlobal('fetch',vi.fn(async (_url:any,options:any)=>{
   requests.push(JSON.parse(options.body));
   return {ok:true,json:async()=>({response:{ResultCode:0,Result:{params:{zodiacal:0},chart:{objects:[{id:'Sun'}]}}}})};
  }));
  const payload={kind:'astrology',name:'test',fullAstrology:true,params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',zodiacal:0}};
  await calculateChartNative({...payload,chartDefaults:'derived'} as any);
  await calculateChartNative(payload);
  expect(requests[0].params).not.toHaveProperty('guolaoLifeMode');
  expect(requests[1].params.guolaoLifeMode).toBe('asc');
 });
 it('产前朔望盘保留非整分出生地，普通本命盘仍按原规则转换',async()=>{
  const requests:any[]=[];
  vi.stubGlobal('fetch',vi.fn(async (_url:any,options:any)=>{
   requests.push(JSON.parse(options.body));
   return {ok:true,json:async()=>({response:{ResultCode:0,Result:{params:{zodiacal:0},chart:{objects:[{id:'Sun'}]}}}})};
  }));
  const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'26.0764',lon:'119.3152',zodiacal:0};
  const derived:any=await calculatePrenatalChart(params,{date:'1989/12/25',time:'10:20:30'});
  const natal:any=await calculateChartNative({kind:'astrology',name:'test',fullAstrology:true,params});
  expect(requests[0].params).toMatchObject({lat:'26.0764',lon:'119.3152'});
  expect(derived.params).toMatchObject({lat:'26.0764',lon:'119.3152',latitude:26.0764,longitude:119.3152});
  expect(requests[1].params).toMatchObject({lat:'26n05',lon:'119e19'});
  expect(natal.params).toMatchObject({lat:'26n05',lon:'119e19'});
 });
});
});
