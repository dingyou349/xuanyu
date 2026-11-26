import {describe,it,expect,vi} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {Solar} from "lunar-javascript";
import {computeBazi} from "../src/platform/offline/offlineBazi";
import {calcFourPillarShenSha} from "../src/platform/baziOfflineShenShaOriginal";
import {buildStemBranchRelations} from "../src/platform/baziOfflineRelationsOriginal";
import {computeWuxingStrength} from "../src/platform/baziOfflineWuxingOriginal";
import {computeFenYe} from "../src/platform/baziOfflineFenYeOriginal";
import {computeGejuYongShen} from "../src/platform/baziOfflineGejuYongShenOriginal";
import {computeMangPai} from "../src/platform/baziOfflineMangPaiOriginal";
import {baziAbsoluteTimeLunar,baziBeijingShiftMinutes,isBaziSouthernLatitude,shiftBaziSolarMinutes} from "../src/platform/baziOfflineBeijingJieqiSource";
import {memoizeOracle} from "./helpers/memoizedOracle";

// All original cases and field assertions below are retained. The three
// projections share a real calculation for identical JSON fixture inputs.
const baziOracleFixture=JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
const oracleFields=["fourColumns","directTime","fenYe","wuxingStat","gejuYongShen","mangpai","gong12God","tiaohou","source"];
const oracleBazi=memoizeOracle((params:any)=>{
  const result=computeBazi(params).bazi;
  // Avoid retaining unused 100-year flow trees. The engine still calculates
  // its complete result; only the assertion projections are shared/frozen.
  return {bazi:Object.fromEntries(oracleFields.map(key=>[key,result[key]]))};
});

// Preserved section from bazi-offline-beijing-jieqi-original.test.ts
{
// The source-exact full-period port raises the 192/120 golden loop above the default 5s case timeout.
vi.setConfig({testTimeout:120000});


const original=baziOracleFixture;
function expand(i:number,seen=new Map<number,any>()):any{
  if(seen.has(i))return seen.get(i);
  const n=original.nodes[i];if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
  const v:any=n.array?[]:{};seen.set(i,v);
  if(n.array)for(const idx of n.array)v.push(expand(idx,seen));
  else for(const [key,idx] of n.object)v[key]=expand(idx,seen);
  return v;
}

describe("Windows baziLunarLocal.absoluteTimeLunar 非东八区节气与南半球月令",()=>{
  it("原版北京时间转换必须双向保持1582年以前儒略历和零经度",()=>{
    const sample=[
      Solar.fromYmdHms(1,1,1,22,45,16),
      Solar.fromYmdHms(1582,10,4,23,59,50),
      Solar.fromYmdHms(1990,5,18,2,0,1),
      Solar.fromYmdHms(2026,2,4,21,50,30),
    ];
    expect(baziBeijingShiftMinutes("-05:00")).toBe(780);
    expect(baziBeijingShiftMinutes("+05:45")).toBe(135);
    expect(baziBeijingShiftMinutes("+08:00")).toBe(0);
    expect(isBaziSouthernLatitude({lat:"33s52"})).toBe(true);
    expect(isBaziSouthernLatitude({lat:"31n38"})).toBe(false);
    for(const date of sample){
      const out=shiftBaziSolarMinutes(shiftBaziSolarMinutes(date,780),-780);
      expect(out.toYmdHms()).toBe(date.toYmdHms());
    }
  });
  it("原版 golden 15 个非东八区历史日期（AD1 至 AD9999）四柱逐字段相等",()=>{
    const cases=original.cases.filter((c:any)=>c.id.startsWith("historical-")&&c.expectedRef!==undefined);
    expect(cases.length).toBeGreaterThanOrEqual(14);
    for(const c of cases){
      const expectedResult=expand(c.expectedRef).bazi;
      const actualResult=oracleBazi(c.params).bazi;
      for(const part of ["year","month","day","time"]){
        const expected=expectedResult.fourColumns[part],actual=actualResult.fourColumns[part];
        for(const field of ["ganzi","naying","nayingPhase","ganziPhase","xunEmpty"]){
          expect(actual[field],`${c.id} ${part}.${field}`).toBe(expected[field]);
        }
      }
      expect(actualResult.directTime,`${c.id} directTime`).toBe(expectedResult.directTime);
    }
  });
  it("原版非整小时区南纬对冲项：年、月、日、时由独立真实golden校验",()=>{
    const c=original.cases.find((c:any)=>c.id==="south");
    expect(c?.params?.zone).toBe("+05:45");
    const expected=expand(c.expectedRef).bazi.fourColumns;
    const actual=oracleBazi(c.params).bazi.fourColumns;
    for(const part of ["year","month","day","time"]){
      expect(actual[part].ganzi,part).toBe(expected[part].ganzi);
    }
  });
  it("历史儒略历1500闰年合法，但公历1700闰日和1582跳历非法",()=>{
    expect(()=>computeBazi({date:"1500-02-29",time:"23:30:00",zone:"-05:00",timeAlg:1})).not.toThrow();
    expect(()=>computeBazi({date:"1700-02-29",time:"23:30:00",zone:"-05:00",timeAlg:1})).toThrow(/civil date/);
    expect(()=>computeBazi({date:"1582-10-10",time:"12:00:00",zone:"-05:00",timeAlg:1})).toThrow(/wrong solar year 1582 month 10 day 10/);
  });
  it("三档星运与纳音长生逐格来自原版真值, 年月日时均一致",()=>{
    const samples=original.cases.filter((c:any)=>c.expectedRef!=null &&
      c.params?.timeAlg===1 && c.params?.date==="1990-05-18" &&
      typeof c.params?.phaseType==="number" && c.params?.minggongMethod==="tongxing" &&
      c.params?.gender===1 && c.params?.after23NewDay===0 && c.params?.lateZiHourUseNextDay===1);
    const byType=new Map<number,any>();for(const c of samples)byType.set(c.params.phaseType,c);
    expect(byType.size).toBe(3);
    for(const [pt,c] of byType){
      const expected=expand(c.expectedRef).bazi.fourColumns;
      const actual=oracleBazi(c.params).bazi.fourColumns;
      for(const name of ["year","month","day","time"]){
        expect(actual[name].ganziPhase,`${pt} ${name}星运`).toBe(expected[name].ganziPhase);
        expect(actual[name].nayingPhase,`${pt} ${name}纳音长生`).toBe(expected[name].nayingPhase);
      }
    }
  });
  it("192组 Windows 原版选项全矩阵：四柱五字段与真实起运时间逐项金标校验",()=>{
    const matrix=original.cases.filter((c:any)=>c.id.startsWith("option-")&&c.expectedRef!=null);
    expect(matrix.length).toBe(192);
    for(const c of matrix){
      const gold=expand(c.expectedRef).bazi;
      const actual=oracleBazi(c.params).bazi;
      for(const part of ["year","month","day","time"]){
        for(const field of ["ganzi","naying","nayingPhase","ganziPhase","xunEmpty"]){
          expect(actual.fourColumns[part][field],`${c.id}.${part}.${field}`)
            .toBe(gold.fourColumns[part][field]);
        }
      }
      for(const part of ["tai","ming","shen"]){
        for(const field of ["ganzi","naying","nayingPhase","ganziPhase","xunEmpty"]){
          expect(actual.fourColumns[part]?.[field],`${c.id}.${part}.${field}`)
            .toBe(gold.fourColumns[part][field]);
        }
      }
      for(const part of ["year","month","day","time","tai","ming","shen"]){
        for(const gua of ["gua64","huGua","tongGua","huGuaUp","huGuaDown"]){
          expect(actual.fourColumns[part]?.[gua]?.name,`${c.id}.${part}.${gua}.name`)
            .toBe(gold.fourColumns[part]?.[gua]?.name);
          expect(actual.fourColumns[part]?.[gua]?.yao,`${c.id}.${part}.${gua}.yao`)
            .toEqual(gold.fourColumns[part]?.[gua]?.yao);
        }
      }
      expect(actual.directTime,`${c.id}.directTime`).toBe(gold.directTime);
    }
  });
  it("120组源生派生选项不应变更原始年月日时与长生",()=>{
    const matrix=original.cases.filter((c:any)=>c.id.startsWith("derived-")&&c.expectedRef!=null);
    expect(matrix.length).toBe(120);
    for(const c of matrix){
      const gold=expand(c.expectedRef).bazi;
      const actual=oracleBazi(c.params).bazi;
      for(const part of ["year","month","day","time"]){
        expect(actual.fourColumns[part].ganzi,`${c.id}.${part}`).toBe(gold.fourColumns[part].ganzi);
      }
    }
  });
  it("跨北京与当地交节边界时，年/月随绝对时刻而日/时仍随当地民用时",()=>{
    const solar=Solar.fromYmdHms(2026,2,4,4,30,0);
    const bj=baziAbsoluteTimeLunar(solar,{zone:"+08:00"});
    const la=baziAbsoluteTimeLunar(solar,{zone:"-08:00"});
    const shifted=shiftBaziSolarMinutes(solar,960);
    const shiftedLunar=shifted.getLunar();
    expect(la.getYearInGanZhiExact()).toBe(shiftedLunar.getYearInGanZhiExact());
    expect(la.getMonthInGanZhiExact()).toBe(shiftedLunar.getMonthInGanZhiExact());
    expect(la.getDayInGanZhiExact2()).toBe(solar.getLunar().getDayInGanZhiExact2());
    expect(bj.getYearInGanZhiExact()).toBe(solar.getLunar().getYearInGanZhiExact());
    const reprojected=la.getPrevJieQi(false).getSolar();
    const bjPrevious=shiftedLunar.getPrevJieQi(false).getSolar();
    expect(shiftBaziSolarMinutes(reprojected,960).toYmdHms()).toBe(bjPrevious.toYmdHms());
  });
});
}

// Preserved section from bazi-offline-derived-schools-original.test.ts
{
// Self-standing fixtures independently generated by the Windows JS source.
const oracle=baziOracleFixture;
function node(i:number,cache=new Map<number,any>()):any {
  if(cache.has(i))return cache.get(i);
  const n=oracle.nodes[i];
  if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
  const x:any=n.array?[]:{};cache.set(i,x);
  if(n.array)for(const k of n.array)x.push(node(k,cache));
  else for(const [key,k] of n.object)x[key]=node(k,cache);
  return x;
}
function getCase(id:string) {
  const c=oracle.cases.find((c:any)=>c.id===id&&c.expectedRef!=null);
  expect(c,`missing golden ${id}`).toBeTruthy();
  return c;
}
function assertDerived(c:any) {
  const ref=node(c.expectedRef).bazi;
  const actual=oracleBazi(c.params).bazi;
  for(const field of ["fenYe","wuxingStat","gejuYongShen","mangpai","gong12God","tiaohou","source"]) {
    expect(actual[field],`${c.id}.bazi.${field}`).toEqual(ref[field]);
  }
}
describe("星阙 Windows 八字月律分野/五行加权/变杂格/病药通关/盲派源输出",()=>{
  vi.setConfig({testTimeout:120000});
  it("本命原版完整派生结果逐字段对拍",()=>assertDerived(getCase("baseline")));
  it("南纬+05:45原版完整派生结果逐字段对拍",()=>assertDerived(getCase("south")));
  it("192组原版四种时间算法、三长生、神煞选项及命宫流派源结果",()=>{
    const cases=oracle.cases.filter((c:any)=>c.id.startsWith("option-")&&c.expectedRef!=null);
    expect(cases.length).toBe(192);
    for(const c of cases)assertDerived(c);
  },120000);
  it("120组原版派生选项验证分野法诀与分野加权确实生效",()=>{
    const cases=oracle.cases.filter((c:any)=>c.id.startsWith("derived-")&&c.expectedRef!=null);
    expect(cases.length).toBe(120);
    for(const c of cases)assertDerived(c);
  },120000);
  it("15组跨境历史年月含旧历与节气边界派生结果不退化",()=>{
    const cases=oracle.cases.filter((c:any)=>c.id.startsWith("historical-")&&c.expectedRef!=null);
    expect(cases.length).toBe(15);
    for(const c of cases)assertDerived(c);
  },120000);
  it("同一金标四柱的分野司令和加权结果与权威真实算法吻合",()=>{
    const b=node(getCase("baseline").expectedRef).bazi;
    const type=computeFenYe(b.fourColumns.month.branch.cell,b.fenYe.daysAfterJie,b.fenYe.version);
    expect(type).toEqual(b.fenYe);
    const strength=computeWuxingStrength(b.fourColumns,{
      cangVersion:"common",siLingGan:b.fenYe.ruler.gan,
    });
    expect(strength).toEqual(b.wuxingStat);
    expect(computeGejuYongShen(b.fourColumns,b.wuxingStat)).toEqual(b.gejuYongShen);
    expect(computeMangPai(b.fourColumns)).toEqual(b.mangpai);
  });
});
}

// Preserved section from bazi-offline-gods-relations-original.test.ts
{
// Hundreds of oracle comparisons must not be cut off by the per-test 5s default.
vi.setConfig({testTimeout:120000});

const golden=baziOracleFixture;
// Independently generated by executing the tagged 3.13.2 upstream god function
// against each original case. All other historical fields remain unchanged.
const v3132=JSON.parse(readFileSync(resolve(process.cwd(),
  "../rust/horosa-bazi/test-data/bazi-natal-gods-v3132.json"),"utf8"));
function expand(i:number,cache=new Map<number,any>()):any{
  if(cache.has(i))return cache.get(i);
  const n=golden.nodes[i];
  if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
  const o:any=n.array?[]:{};cache.set(i,o);
  if(n.array)for(const k of n.array)o.push(expand(k,cache));
  else for(const [k,v] of n.object)o[k]=expand(v,cache);
  return o;
}
const PILLARS=["year","month","day","time","tai","ming","shen"] as const;
const RELATIONS=["ganHe","ganCong","ziHe6","ziHe3","ziHui","ziXing","ziCong","ziCuan","ziPo"] as const;
const CORE_FIELDS=["zhu","ganzi","ganZhi","naying","nayingPhase",
  "ganziPhase","xunEmpty","goodGods","neutralGods","badGods","taisuiGods"] as const;
const NODE_FIELDS=["cell","element","polar","relative","goodGods","neutralGods","badGods","taisuiGods"] as const;
function assertGolden(c:any,aux:boolean,shenSha:boolean,relations:boolean) {
  const source=expand(c.expectedRef).bazi.fourColumns;
  const actual=oracleBazi(c.params).bazi.fourColumns;
  const revisedGods=v3132.cases[c.id];
  expect(revisedGods,c.id+" 3.13.2 source gods").toBeDefined();
  for(const key of PILLARS){
    if(!aux && ["tai","ming","shen"].includes(key))continue;
    const left=actual[key],original=source[key];
    const right=original && ["year","month","day","time"].includes(key)
      ? {...original,neutralGods:revisedGods[key],shenSha:revisedGods[key]} : original;
    expect(!!left,`${c.id} ${key}.presence`).toBe(!!right);
    if(!right)continue;
    for(const field of CORE_FIELDS){
      if(field==="neutralGods" && !shenSha)continue;
      expect(left[field],`${c.id} ${key}.${field}`).toEqual(right[field]);
    }
    for(const name of ["stem","branch"]){
      for(const field of NODE_FIELDS)
        expect(left[name]?.[field],`${c.id} ${key}.${name}.${field}`)
          .toEqual(right[name]?.[field]);
      expect(left[name]?.gua?.yao,`${c.id} ${key}.${name}.gua.yao`)
        .toEqual(right[name]?.gua?.yao);
    }
    expect(left.stemInBranch?.length,`${c.id} ${key}.hidden.len`).toBe(right.stemInBranch?.length);
    for(let j=0;j<(right.stemInBranch?.length||0);j++){
      for(const field of NODE_FIELDS)
        expect(left.stemInBranch[j]?.[field],`${c.id} ${key}.hidden[${j}].${field}`)
          .toEqual(right.stemInBranch[j]?.[field]);
    }
    if(shenSha && ["year","month","day","time"].includes(key))
      expect(left.shenSha,`${c.id} ${key}.shenSha`).toEqual(right.shenSha);
  }
  if(relations){
    for(const key of RELATIONS)
      expect(actual[key],`${c.id}.${key}`).toEqual(source[key]);
    expect(actual.ming12,`${c.id}.ming12`).toEqual(source.ming12);
  }
}
describe("原版八字全七柱神煞/天干地支关系 Web 离线后备实算法",()=>{
  it("保留原版十种神煞主位、柱合冲关系规则，不是静态展示",()=>{
    const b=expand(golden.cases.find((c:any)=>c.id==="baseline").expectedRef).bazi.fourColumns;
    for(const mode of ["年","日","年日"]){
      const result=calcFourPillarShenSha(b,mode);
      expect(Object.keys(result).sort()).toEqual(["day","month","time","year"]);
      expect(result.time).toContain("词馆");
    }
    expect(buildStemBranchRelations(b)).toEqual(Object.fromEntries(
      RELATIONS.map(key=>[key,b[key]])
    ));
  });
  it("192组原版多轴设置：七柱字段、三基神煞、所有关系子条目逐字段核销",()=>{
    const cases=golden.cases.filter((c:any)=>c.id.startsWith("option-")&&c.expectedRef!=null);
    expect(cases.length).toBe(192);
    for(const c of cases)assertGolden(c,true,true,true);
  });
  it("120组派生配置全量核验神煞与七柱十神一致",()=>{
    const cases=golden.cases.filter((c:any)=>c.id.startsWith("derived-")&&c.expectedRef!=null);
    expect(cases.length).toBe(120);
    for(const c of cases)assertGolden(c,true,true,true);
  });
  it("非东八区历史、南纬、默认及特殊输入的神煞关系不因历法修复退化",()=>{
    const cases=golden.cases.filter((c:any)=>c.expectedRef!=null &&
      (c.id.startsWith("historical-") || ["south","baseline","defaults","gps"].includes(c.id)));
    expect(cases.length).toBeGreaterThan(16);
    for(const c of cases)assertGolden(c,true,true,true);
  });
});
}
