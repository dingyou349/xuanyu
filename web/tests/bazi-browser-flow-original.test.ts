import {describe,it,expect} from "vitest";
import {computeBaziBrowserSourceFlow,baziBrowserSourceFlowPillar} from "../src/platform/baziOfflineFlowOnDemandOriginal";
import {fetchBaziNativeFlow,formatNativeFlowMonths,formatNativeFlowDays} from "../src/renderers/bazi/baziNativeFlowBridge";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";

// Goldens from independently EXECUTED Windows original baziLunarLocal.js
// buildFlowMonthsByYear / buildFlowDays / buildFlowHours in a Node VM,
// with lunar-javascript 1.7.7; not calculated from the functions under test.
describe("星阙原版四级流月/流日/流时在 Web 离线可用",()=>{
 it("2026与2024年原版 12 节月的起始日、节气、干支逐项相符",async()=>{
  const expected2026=[
   ["立春","2026-02-04","庚寅"],["惊蛰","2026-03-05","辛卯"],
   ["清明","2026-04-05","壬辰"],["立夏","2026-05-05","癸巳"],
   ["芒种","2026-06-05","甲午"],["小暑","2026-07-07","乙未"],
   ["立秋","2026-08-07","丙申"],["白露","2026-09-07","丁酉"],
   ["寒露","2026-10-08","戊戌"],["立冬","2026-11-07","己亥"],
   ["大雪","2026-12-07","庚子"],["小寒","2027-01-05","辛丑"],
  ];
  const expected2024=[
   "丙寅","丁卯","戊辰","己巳","庚午","辛未",
   "壬申","癸酉","甲戌","乙亥","丙子","丁丑",
  ];
  const rows=await fetchBaziNativeFlow("months",{year:2026,dayGan:"甲"});
  expect(rows?.map(r=>[r.term,r.date,r.ganzi])).toEqual(expected2026);
  expect(formatNativeFlowMonths(rows||[]).length).toBe(12);
  const y24=computeBaziBrowserSourceFlow("months",{year:2024,dayGan:"甲"});
  expect(y24.map(r=>r.ganzi)).toEqual(expected2024);
 });
 it("1990出生年流月只从出生当月开始，不虚构出生前月份",()=>{
  const rows=computeBaziBrowserSourceFlow("months",{
   year:1990,dayGan:"甲",birthParts:{year:1990,month:5,day:18}
  });
  expect(rows.map(r=>r.ganzi)).toEqual(
   ["辛巳","壬午","癸未","甲申","乙酉","丙戌","丁亥","戊子","己丑"]);
  expect(rows[0].term).toBe("立夏");
  expect(rows.at(-1)?.date).toBe("1991-01-06");
 });
 it("2024 闰年、2026 平年流日逐日真实历法干支，自动归零末日",async()=>{
  const leap=await fetchBaziNativeFlow("days",{year:2024,month:2,dayGan:"甲"});
  const normal=await fetchBaziNativeFlow("days",{year:2026,month:2,dayGan:"甲"});
  expect(leap).toHaveLength(29);
  expect(normal).toHaveLength(28);
  expect(leap?.map(x=>x.ganzi)).toEqual(
   "乙未 丙申 丁酉 戊戌 己亥 庚子 辛丑 壬寅 癸卯 甲辰 乙巳 丙午 丁未 戊申 己酉 庚戌 辛亥 壬子 癸丑 甲寅 乙卯 丙辰 丁巳 戊午 己未 庚申 辛酉 壬戌 癸亥".split(" "));
  expect(normal?.map(x=>x.ganzi)).toEqual(
   "丙午 丁未 戊申 己酉 庚戌 辛亥 壬子 癸丑 甲寅 乙卯 丙辰 丁巳 戊午 己未 庚申 辛酉 壬戌 癸亥 甲子 乙丑 丙寅 丁卯 戊辰 己巳 庚午 辛未 壬申 癸酉".split(" "));
  expect(formatNativeFlowDays(leap||[])[0].id).toBe("day-2024-2-1");
 });
 it("1582 儒略/格里高利切历只生成真实存在的日期",()=>{
  const rows=computeBaziBrowserSourceFlow("days",{year:1582,month:10,dayGan:"甲"});
  expect(rows).toHaveLength(21);
  expect(rows.map(r=>r.day)).toEqual([1,2,3,4,...Array.from({length:17},(_,i)=>i+15)]);
  expect(rows.map(r=>r.ganzi).join(" ")).toBe(
   "庚午 辛未 壬申 癸酉 甲戌 乙亥 丙子 丁丑 戊寅 己卯 庚辰 辛巳 壬午 癸未 甲申 乙酉 丙戌 丁亥 戊子 己丑 庚寅");
 });
 it("子丑至戌亥 12 时辰由原版 2 小时中点算法获得并附带完整十神",async()=>{
  const rows=await fetchBaziNativeFlow("hours",{year:2026,month:10,day:13,dayGan:"甲"});
  expect(rows).toHaveLength(12);
  expect(rows?.map(r=>r.ganzi).join(" ")).toBe(
   "丙子 丁丑 戊寅 己卯 庚辰 辛巳 壬午 癸未 甲申 乙酉 丙戌 丁亥");
  expect((rows?.[0] as any).stem.relative).toBe("食");
  expect((rows?.[0] as any).naying).toBeTruthy();
  expect((rows?.[0] as any).gua64.yao).toHaveLength(6);
  const pillar=baziBrowserSourceFlowPillar("甲子","年","甲");
  expect(pillar.stem.relative).toBe("比");
  expect(pillar.branch.relative).toBe("印");
 });
 it("Windows 35 组流运原始 helper 金标完整对象核销",()=>{
  const data=JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-current-source-oracle.json"),"utf8"));
  const cache=new Map<number,any>();
  const decode=(index:number):any=>{
   if(cache.has(index))return cache.get(index);
   const node=data.nodes[index];
   if(Object.prototype.hasOwnProperty.call(node,"atom"))return node.atom;
   const obj:any=node.array?[]:{};cache.set(index,obj);
   if(node.array)for(const r of node.array)obj.push(decode(r));
   else for(const [key,r] of node.object)obj[key]=decode(r);
   return obj;
  };
  let count=0;
  for(const c of data.helperCases){
   if(!["flowDays","flowHours","flowMonths"].includes(c.method))continue;
   const p=c.params;
   if(c.method==="flowDays"&&!(p.month>=1&&p.month<=12))continue;
   const kind=c.method==="flowDays"?"days":c.method==="flowHours"?"hours":"months";
   const actual=computeBaziBrowserSourceFlow(kind,{
    year:p.year,month:p.month,day:p.day,dayGan:p.dayGan,
    birthParts:p.birthMonth?{year:p.year,month:p.birthMonth,day:p.birthDay}:undefined,
   });
   expect(actual,c.id).toEqual(decode(c.expectedRef));count++;
  }
  expect(count).toBe(35);
 });
 it("不符合原版历法可靠域与无效时辰的请求严格拒绝",async()=>{  await expect(fetchBaziNativeFlow("days",{year:10000,month:2,dayGan:"甲"})).rejects.toThrow();
  await expect(fetchBaziNativeFlow("hours",{year:2026,month:13,day:1,dayGan:"甲"})).rejects.toThrow();
  await expect(fetchBaziNativeFlow("hours",{year:2026,month:2,day:32,dayGan:"甲"})).rejects.toThrow();
 });
});
