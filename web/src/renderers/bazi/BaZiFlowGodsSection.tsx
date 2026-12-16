import React,{useEffect,useMemo,useRef,useState} from "react";
import {invokeChartRpc} from "../../platform/tauriBridge";
import {filterBaziShenShaByGroups,type BaZiShenShaGroups}
 from "./baziShenShaGroupsSource";
import type {FlowSelection} from "./BaZiLuckFlowPanel";
import {
  getBranchCell,
  getBranchNode,
  getStemCell,
  getStemNode,
  isRecord,
  type BaZiFourColumns,
  type BaZiPillarLike,
  type BaZiPillarNode,
} from "./baziTypes";

export interface BaZiFlowGodsProps {
 four:BaZiFourColumns|null|undefined;
 flowSelection?:FlowSelection|null;
 groups?:BaZiShenShaGroups;
 tianyiSchool?:"xieji"|"ziping";
}
type SourceRow={label:string;gan:string;zhi:string;names:string[];error?:string};

function pair(p:BaZiPillarLike){
 const node=isRecord(p)?(p as BaZiPillarNode):undefined;
 const gan=getStemCell(node);
 const zhi=getBranchCell(node);
 return {gan,zhi};
}
const stems=new Set(["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"]);
const branches=new Set(["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"]);
function validGanZhi(gan:string,zhi:string){return stems.has(gan)&&branches.has(zhi)}
// The native flow-gods endpoint validates all four pillars but only reads
// their stem/branch cells and the school. Do not serialize the much larger
// natal chart (including its explanatory texts) for every selected flow.
function flowColumns(four:BaZiFourColumns|null|undefined,school:string){
 const pillar=(key:"year"|"month"|"day"|"time")=>({
  stem:{cell:getStemNode(four?.[key])?.cell},
  branch:{cell:getBranchNode(four?.[key])?.cell}
 });
 return {year:pillar("year"),month:pillar("month"),day:pillar("day"),time:pillar("time"),tianyiSchool:school};
}
/** A memoizable flow-only component: current-day selection never recomputes
 * the natal 五行/格局/纳音/分野 static DOM sections. */
export const BaZiFlowGodsSection:React.FC<BaZiFlowGodsProps>=React.memo(({
 four,flowSelection,groups,tianyiSchool
})=>{
 const selection=useMemo(()=>[
  {label:"大运",p:flowSelection?.luckPillar},
  {label:"流年",p:flowSelection?.yearPillar},
  {label:"流月",p:flowSelection?.monthPillar},
  {label:"流日",p:flowSelection?.dayPillar}
 ],[flowSelection]);
 const identity=selection.map(({label,p})=>{
  const {gan,zhi}=pair(p);return label+"-"+gan+zhi
 }).join("|");
 const school=tianyiSchool??(four?.tianyiSchool==="ziping"?"ziping":"xieji");
 // Reuse both in-flight and successful requests while this panel is mounted.
 // Flow selection is initialized in stages and otherwise asks for the same
 // luck/year repeatedly; include all four pillars and the school in the key.
 const results=useRef(new Map<string,Promise<string[]>>());
 const [state,setState]=useState<{id:string;four:BaZiFourColumns|null|undefined;school:string;rows:SourceRow[];error?:string}|null>(null);
 const hasSelection=selection.some(({p})=>{const {gan,zhi}=pair(p);return !!gan||!!zhi;});
 useEffect(()=>{
  if(!four)return;
  let alive=true;
  const columns=flowColumns(four,school);
  const work=selection.map(async({label,p}):Promise<SourceRow|null>=>{
    const {gan,zhi}=pair(p);
    if(!gan&&!zhi)return null;
    if(!validGanZhi(gan,zhi))throw Error("流运干支格式无效");
    const key=JSON.stringify([columns,gan,zhi]);
    let request=results.current.get(key);
    if(!request){
     request=invokeChartRpc<{ResultCode:number;Result:string[];engine:string}>(
       "bazi/flow-gods",{params:{fourColumns:columns,gan,zhi}}
     ).then(result=>{
      if(result.ResultCode!==0||result.engine!=="rust-bazi-original-ui"||
        !Array.isArray(result.Result)||result.Result.some(name=>typeof name!=="string"))
       throw Error("流神煞结果无效");
      return result.Result;
     }).catch(error=>{
      if(results.current.get(key)===request)results.current.delete(key);
      throw error;
     });
     if(results.current.size>=128){
      const oldest=results.current.keys().next().value;
      if(oldest!==undefined)results.current.delete(oldest);
     }
     results.current.set(key,request);
    }
    return {label,gan,zhi,names:await request};
  });
  void Promise.all(work).then(rows=>{
    if(alive)setState({id:identity,four,school,rows:rows.filter((v):v is SourceRow=>v!==null)});
  }).catch(e=>{
    if(alive)setState({id:identity,four,school,rows:[],error:String(e)});
  });
  return ()=>{alive=false};
 },[four,identity,school]);
 const current=state?.id===identity&&state.four===four&&state.school===school;
 const rows=current&&!state?.error?state?.rows||[]:[];
 const waiting=hasSelection&&!current;
 return <section className="xuanyu-bazi-info-card" aria-label="八字流运神煞">
  <h3>神煞 <em className="xuanyu-bazi-flow-tag">所选大运/流年/流月/流日</em></h3>
  <div className="xuanyu-bazi-info-lines xuanyu-bazi-flow-lines">
   {rows.length?rows.map(row=><p key={row.label}>
    <span className="xuanyu-bazi-flow-key">{row.label}
      <b>{row.gan}{row.zhi}</b></span>
    <span className="xuanyu-bazi-flow-gods">
      {filterBaziShenShaByGroups(row.names,groups).join("、")||"—"}
    </span>
   </p>):<p className="xuanyu-bazi-flow-empty">
    {!hasSelection?"在下方大运/流年/流月/流日栏点选，查看其神煞。":
     waiting?"推算流运神煞中…":state?.error?
      "流运神煞计算暂未完成，请重新选盘":
      "在下方大运/流年/流月/流日栏点选，查看其神煞。"}
   </p>}
  </div>
 </section>;
});
