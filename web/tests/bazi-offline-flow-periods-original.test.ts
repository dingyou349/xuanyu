import {describe,it,expect,vi} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {computeBazi} from "../src/platform/offlineCalculationEngine";
// Full 192-case golden matrix takes longer than Vitest default 5s case timeout.
vi.setConfig({testTimeout:120000});

const gold=JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function node(i:number,seen=new Map<number,any>()):any {
  if(seen.has(i))return seen.get(i);
  const x=gold.nodes[i];
  if(Object.prototype.hasOwnProperty.call(x,"atom"))return x.atom;
  const result:any=x.array?[]:{};seen.set(i,result);
  if(x.array)for(const c of x.array)result.push(node(c,seen));
  else for(const [k,v] of x.object)result[k]=node(v,seen);
  return result;
}
const sampleCases=gold.cases.filter((c:any)=>c.expectedRef!=null &&
  (c.id==="baseline" || c.id==="south" || c.id.startsWith("option-")));
function comparePillar(actual:any,expected:any,ctx:string) {
  for(const key of ["zhu","ganzi","ganZhi","naying","nayingPhase","ganziPhase","xunEmpty",
                    "goodGods","neutralGods","badGods","taisuiGods"]) {
    expect(actual?.[key],`${ctx}.${key}`).toEqual(expected?.[key]);
  }
  for(const key of ["stem","branch"]){
    for(const attr of ["cell","relative","element","polar"])
      expect(actual?.[key]?.[attr],`${ctx}.${key}.${attr}`).toEqual(expected?.[key]?.[attr]);
  }
  expect(actual?.stemInBranch,`${ctx}.hidden`).toEqual(expected?.stemInBranch);
  for(const key of ["gua64","huGua","tongGua","huGuaUp","huGuaDown"]){
    expect(actual?.[key]?.yao,`${ctx}.${key}`).toEqual(expected?.[key]?.yao);
  }
}
function compareFlow(c:any,complete:boolean) {
  const source=node(c.expectedRef).bazi;
  const result=computeBazi(c.params).bazi;
  expect(result.direction.length,`${c.id}.direction.length`).toBe(source.direction.length);
  expect(result.mainDirection.length,`${c.id}.mainDirection.length`).toBe(source.mainDirection.length);
  expect(result.smallDirection.length,`${c.id}.smallDirection.length`).toBe(source.smallDirection.length);
  for(let i=0;i<source.direction.length;i++){
    const d=source.direction[i],a=result.direction[i],ctx=`${c.id}.direction[${i}]`;
    for(const key of ["age","startYear","endYear"])
      expect(a[key],`${ctx}.${key}`).toBe(d[key]);
    comparePillar(a.mainDirect,d.mainDirect,`${ctx}.mainDirect`);
    expect(a.subDirect.length,`${ctx}.subDirect.length`).toBe(d.subDirect.length);
    for(const j of complete?Array.from({length:d.subDirect.length},(_,i)=>i):[0,d.subDirect.length-1]){
      const yy=d.subDirect[j],actual=a.subDirect[j];
      for(const key of ["year","age","index","starCharger"])
        expect(actual[key],`${ctx}.subDirect[${j}].${key}`).toEqual(yy[key]);
      comparePillar(actual,yy,`${ctx}.subDirect[${j}]`);
      expect(actual.flowMonths?.length??null,`${ctx}.subDirect[${j}].flowMonths.length`)
        .toEqual(yy.flowMonths?.length??null);
      if(complete&&yy.flowMonths){
        for(let m=0;m<yy.flowMonths.length;m++){
          const exp=yy.flowMonths[m],got=actual.flowMonths[m];
          for(const key of ["year","month","day","date","term"])
            expect(got[key],`${ctx}.flowMonths[${m}].${key}`).toEqual(exp[key]);
          comparePillar(got,exp,`${ctx}.flowMonths[${m}]`);
        }
      }
    }
  }
  for(let i=0;i<source.mainDirection.length;i++){
    const exp=source.mainDirection[i],act=result.mainDirection[i];
    for(const k of ["age","startYear","year","index","ganzi","ganzhi"])
      expect(act[k],`${c.id}.mainDirection[${i}].${k}`).toEqual(exp[k]);
    if(exp.ganzi)comparePillar(act,exp,`${c.id}.mainDirection[${i}]`);
  }
  for(const i of complete?Array.from({length:source.smallDirection.length},(_,i)=>i):[0,1,source.smallDirection.length-1]){
    const exp=source.smallDirection[i],act=result.smallDirection[i];
    for(const k of ["age","year","ganzi","ganzhi"])
      expect(act[k],`${c.id}.smallDirection[${i}].${k}`).toEqual(exp[k]);
    comparePillar(act.direct,exp.direct,`${c.id}.smallDirection[${i}].direct`);
    comparePillar(act.yearGanzi,exp.yearGanzi,`${c.id}.smallDirection[${i}].yearGanzi`);
    expect(act.yearGanzi.starCharger,`${c.id}.smallDirection[${i}].star`)
      .toEqual(exp.yearGanzi.starCharger);
  }
}
describe("Windows 原版全量大运/流年/小运及起运架构",()=>{
  it("基准金标逐个核对所有大运流年、小运96年与当前运的流月",()=>{
    const c=sampleCases.find((x:any)=>x.id==="baseline");
    compareFlow(c,true);
  });
  it("四时间算法×三长生×两性别/流派选项各期首尾/最后小运，原版192组全部核对",()=>{
    expect(sampleCases.filter((x:any)=>x.id.startsWith("option-")).length).toBe(192);
    for(const c of sampleCases.filter((x:any)=>x.id.startsWith("option-")))compareFlow(c,false);
  });
  it("南纬偏时区金标的整运干支和96年流运长度一致",()=>{
    const c=sampleCases.find((x:any)=>x.id==="south");
    compareFlow(c,true);
  });
});
