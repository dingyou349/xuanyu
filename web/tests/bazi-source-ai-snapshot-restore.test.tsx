import React from "react";
import {describe,it,expect} from "vitest";
import {render,screen} from "@testing-library/react";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {extractChartTechniqueContext} from "../src/aiTechniqueContext";
import {baziGenderLabel,baziOriginalContextLines,baziOriginalLuckLines}
 from "../src/renderers/baziOriginalContext";
import {restoreBaZiChartOptions} from "../src/renderers/baziSettings/baziChartRestore";
import {DEFAULT_BAZI_OPT} from "../src/renderers/baziSettings/baziSettingsConstants";
import {BaZiAppInfoPanel} from "../src/renderers/BaZiAppInfoPanel";
import {buildBaZiFullSourceText,baziExportFileName} from "../src/renderers/baziFullSourceExport";
import {getBaZiLuckList} from "../src/renderers/BaZiLuckFlowPanel";

// TRUE original Windows baziLunarLocal.run output (not a simulated result)
const frozen=JSON.parse(readFileSync(resolve(process.cwd(),
 "src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function decode(i:number,m=new Map<number,any>()):any{
 if(m.has(i))return m.get(i);const n=frozen.nodes[i];
 if("atom"in n)return n.atom;
 const v:any=n.array?[]:{};m.set(i,v);
 if(n.array)n.array.forEach((j:number)=>v.push(decode(j,m)));
 else n.object.forEach(([key,j]:[string,number])=>v[key]=decode(j,m));
 return v;
}
function caseChart(id:string){
 const c=frozen.cases.find((item:any)=>item.id===id);
 if(!c||typeof c.expectedRef!=="number")throw Error("Missing original Windows case "+id);
 return {kind:"bazi",name:"原典八字",params:c.params,result:decode(c.expectedRef)};
}
const male=caseChart("baseline"),female=caseChart("option-0-0-0-0-0-shufa");

describe("八字源盘AI上下文：不把已有原盘标成待推算",()=>{
 it("男命原版四柱、胎命身宫、分野、五行、格局用神逐项来自 source pan",()=>{
  const ctx=extractChartTechniqueContext(male,["bazi","dayun"]);
  const b=male.result.bazi;
  expect(ctx.techniquesUsed).toEqual(["八字四柱与十神","大运交运与流年"]);
  for(const key of ["year","month","day","time","tai","ming","shen"]){
   const gz=b.fourColumns[key].ganzi;
   expect(ctx.fullText).toContain(gz);
  }
  expect(ctx.fullText).toContain(b.fenYe.ruler.gan+"（");
  expect(ctx.fullText).toContain(b.gejuYongShen.geju.name);
  expect(ctx.fullText).toContain(b.wuxingStat.dayMaster.verdict);
  expect(ctx.fullText).toContain(b.direction[0].mainDirect.ganzi);
  expect(ctx.fullText).toContain(b.directInfo);
  expect(ctx.fullText).toContain(b.directTime);
  expect(ctx.fullText).not.toContain("待推算");
  expect(ctx.fullText).not.toContain("按万年历农历精确推衍");
 });
 it("坤造数字0和原版大写Female，展示、AI基础生辰和原生正文均为女",()=>{
  const ctx=extractChartTechniqueContext(female,["bazi","dayun"]);
  expect(female.result.bazi.gender).toBe("Female");
  expect(ctx.fullText).toContain("女命 (坤造)");
  expect(ctx.fullText).toContain("· 命造：坤造");
  expect(ctx.fullText).not.toContain("男命 (乾造)");
  render(<BaZiAppInfoPanel baziResult={female.result.bazi}/>);
  expect(screen.getByText(/坤造/)).toBeTruthy();
 });
 it("原版男女、旧字符串与未知值规范化，不臆造未知性别",()=>{
  for(const x of [0,"0","Female","female","坤造","女"])
   expect(baziGenderLabel(x)).toBe("坤造");
  for(const x of [1,"1","Male","male","乾造","男"])
   expect(baziGenderLabel(x)).toBe("乾造");
  for(const x of [-1,null,undefined,"未定"])
   expect(baziGenderLabel(x)).toBe("未知");
 });
 it("正式结论以真实原版数据为来源，顶层遗留格式仍可提取",()=>{
  expect(baziOriginalContextLines(male.result).length).toBeGreaterThan(12);
  expect(baziOriginalLuckLines(male.result).length).toBeGreaterThan(6);
  const legacy={kind:"bazi",name:"旧八字",params:{gender:"female"},
   result:{fourColumns:male.result.bazi.fourColumns,
    direction:male.result.bazi.direction}};
  const ctx=extractChartTechniqueContext(legacy,["bazi","dayun"]);
  expect(ctx.fullText).toContain(male.result.bazi.fourColumns.day.ganzi);
  expect(ctx.fullText).toContain("女命 (坤造)");
 });
 it("未有原生排盘时AI不得编造大运顺逆和起运年龄",()=>{
  const empty={kind:"bazi",name:"待计算",params:{gender:0},result:{bazi:{}}};
  const ctx=extractChartTechniqueContext(empty,["dayun"]);
  expect(ctx.fullText).toContain("未提供经原版历法计算的大运");
  expect(ctx.fullText).not.toContain("判定起运岁数与顺逆行大运");
 });
});

describe("八字原版完整排盘全文原生字段无损导出",()=>{
 it("真实 Windows 源盘文本同时含7个宫柱、五行断命、大运并嵌入全字段可恢复JSON",()=>{
  const txt=buildBaZiFullSourceText({name:male.name,params:male.params,result:male.result});
  expect(txt).toContain("【原生排盘全部字段｜逐字段无损JSON】");
  expect(txt).toContain(male.result.bazi.fourColumns.tai.ganzi);
  expect(txt).toContain(male.result.bazi.fenYe.ruler.gan+"（");
  expect(txt).toContain(male.result.bazi.gejuYongShen.geju.name);
  expect(txt).toContain(male.result.bazi.direction[0].mainDirect.ganzi);
  expect(txt).toContain(male.result.bazi.mangpai.note);
  const json=JSON.parse(txt.split("【原生排盘全部字段｜逐字段无损JSON】\n")[1]);
  expect(json).toEqual({params:male.params,bazi:male.result.bazi});
 });
 it("非原生旧盘不能标记为已经具备可导出源数据，文件名安全处理",()=>{
  expect(()=>buildBaZiFullSourceText({result:{bazi:{}}})).toThrow();
  expect(baziExportFileName("../命:主","2026/10/13")).toBe("八字原典-.._命_主-2026_10_13.txt");
 });
});


describe("异常原典小运/大运不能生成伪甲子、伪年龄或无来源童限",()=>{
 it("小运缺实际历年柱或大运缺起运年时不产生假十年干支",()=>{
  const invalid={nongli:{year:1990,clockTime:"1990-05-18 23:30:00"},
   fourColumns:male.result.bazi.fourColumns,
   direction:[{mainDirect:{},startYear:null,age:null}],
   smallDirection:[{year:1990,direct:{ganzi:"甲子"}}]};
  expect(getBaZiLuckList(invalid)).toEqual([]);
 });
 it("完整未修改的Windows原版大运与童限仍可完整正常显示",()=>{
  const list=getBaZiLuckList(male.result.bazi);
  expect(list.length).toBeGreaterThan(1);
  const dirs=list.filter((x:any)=>x.type!=="small");
  expect(dirs[0].ganzi).toBe(male.result.bazi.direction[0].mainDirect.ganzi);
  expect(dirs[0].startYear).toBe(male.result.bazi.direction[0].startYear);
  expect(list[0].subYears.some((x:any)=>x.ganzi===male.result.bazi.smallDirection[0].direct.ganzi))
   .toBe(true);
 });
});

describe("八字已存档原典算法参数优先于其他盘的全局设置",()=>{
 it("实际源 options覆盖全局过期的计算口径，保持显示偏好",()=>{
  const pref={...DEFAULT_BAZI_OPT,gender:1,timeAlg:0,
   cangVersion:"common" as const,school:"nayin" as const,
   showShenSha:false,showXiaoyun:false};
  const result=restoreBaZiChartOptions(female.params,pref);
  expect(result.gender).toBe(0);
  expect(result.timeAlg).toBe(0);
  expect(result.minggongMethod).toBe("shufa");
  expect(result.school).toBe("nayin");
  expect(result.showShenSha).toBe(false);
  expect(result.showXiaoyun).toBe(false);
 });
 it("旧档男女字符串、子时双标志和根级与嵌套选项优先级",()=>{
  const result=restoreBaZiChartOptions({
   gender:"female",timeAlg:3,after23NewDay:0,lateZiHourUseNextDay:1,
   options:{gender:1,timeAlg:1,cangVersion:"fenye",godKeyPos:"年日",
    minggongMethod:"shufa",dayunPrecision:"integer",unknownOption:"noise"}
  },DEFAULT_BAZI_OPT);
  expect(result).toMatchObject({gender:0,timeAlg:3,ziHourMode:"yezi",
   cangVersion:"fenye",godKeyPos:"年日",
   minggongMethod:"shufa",dayunPrecision:"integer"});
  expect((result as any).unknownOption).toBeUndefined();
 });
 it("畸形档案不污染本地合法设置；若不存在原典字段，保持默认",()=>{
  const pref={...DEFAULT_BAZI_OPT,gender:0,timeAlg:3,
   ziHourMode:"zizheng" as const,showRelations:false};
  const result=restoreBaZiChartOptions({
   gender:"other",timeAlg:999,cangVersion:"fake",options:{phaseType:99}
  },pref);
  expect(result).toMatchObject(pref);
  expect(restoreBaZiChartOptions(undefined,pref)).toEqual(pref);
 });
});
