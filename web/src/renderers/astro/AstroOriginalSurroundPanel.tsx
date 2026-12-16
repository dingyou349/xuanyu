import { Table as SharedTable } from "@/components/ui/table";
/** Windows perchart.py surroundPlanets/surroundAttack/surroundHouses.
 * Display native results verbatim; never interpret missing arrays as an oracle. */
import React from "react";
type Obj = Record<string,unknown>;
const asObject=(v:unknown):Obj=>v&&typeof v==="object"&&!Array.isArray(v)?v as Obj:{};
const asList=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const name=(v:unknown)=>typeof v==="string"?v:"—";
const delta=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?`${v.toFixed(2)}°`:"—";
const PAIRS=[
 ["SunMoon","日月围耀"],
 ["VenusJupiter","金木围荣"],
 ["MarsSaturn","火土围攻"],
 ["MinDelta","最近相位点"],
] as const;
export function AstroOriginalSurroundPanel({chart}:{chart:unknown}){
 const chartObj=asObject(chart);
 const rawRes=asObject(chartObj.result);
 const result=asObject(rawRes.Result??rawRes);
 const s=asObject(result.surround);
 const complete=["planets","attacks","houses"].every(key=>
  Object.prototype.hasOwnProperty.call(s,key));
 const aroundPlanets=asObject(s.planets);
 const attacks=asObject(s.attacks);
 const houses=asObject(s.houses);
 const planetPairs=Object.entries(aroundPlanets).flatMap(([target,data])=>{
  if(target==="BySunMoon")return [];
  const list=Array.isArray(data)?data:asList(asObject(data).SunMoon);
  if(list.length!==2)return [];
  return [{target,type:Array.isArray(data)?"左右夹持":"日月夹持",
   before:asObject(list[0]),after:asObject(list[1])}];
 });
 const attackPairs=Object.entries(attacks).flatMap(([target,obj])=>
  PAIRS.flatMap(([key,label])=>{
   const items=asList(asObject(obj)[key]);
   return items.length===2?[{target,label,key,left:asObject(items[0]),
    right:asObject(items[1])}]:[];
  })
 );
 const housePairs=Object.entries(houses).flatMap(([target,items])=>{
  const pair=asList(items);
  return pair.length===2?[{target,left:asObject(pair[0]),
   right:asObject(pair[1])}]:[];
 });
 return <section aria-label="古典围攻与左右夹持"
  style={{padding:12,margin:"12px 0"}}>
   <details>
    <summary>古典围攻 · 行星夹持、相位夹攻与空宫夹持</summary>
    {!complete?<p role="status">当前本命盘暂未包含三类围攻数据。</p>:<>
     <h4>行星左右夹持</h4>
     {planetPairs.length===0?<p>本命七曜无满足90° 条件的左右夹持。</p>:
      <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="行星左右夹持表">
       <thead><tr><th>目标</th><th>类型</th><th>前方星体</th><th>前距</th>
        <th>后方星体</th><th>后距</th></tr></thead>
       <tbody>{planetPairs.map((x,i)=><tr key={x.target+i}>
        <td>{x.target}</td><td>{x.type}</td><td>{name(x.before.id)}</td>
        <td>{delta(x.before.delta)}</td><td>{name(x.after.id)}</td>
        <td>{delta(x.after.delta)}</td>
       </tr>)}</tbody></SharedTable>}
     <h4>行星相位围攻</h4>
     {attackPairs.length===0?<p>本命七曜无满足容许度的相位点围攻。</p>:
      <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="行星相位围攻表">
       <thead><tr><th>目标</th><th>类型</th><th>前方星体</th>
        <th>前方相位</th><th>前方误差</th><th>后方星体</th>
        <th>后方相位</th><th>后方误差</th></tr></thead>
       <tbody>{attackPairs.map((x,i)=><tr key={x.target+x.key+i}>
        <td>{x.target}</td><td>{x.label}</td><td>{name(x.left.id)}</td>
        <td>{delta(x.left.aspect)}</td><td>{delta(x.left.delta)}</td>
        <td>{name(x.right.id)}</td><td>{delta(x.right.aspect)}</td>
        <td>{delta(x.right.delta)}</td>
       </tr>)}</tbody></SharedTable>}
     <h4>空宫左右夹持</h4>
     {housePairs.length===0?<p>当前宫头没有满足前后宫宽条件的空宫夹持。</p>:
      <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="空宫左右夹持表">
       <thead><tr><th>宫位</th><th>前方星体</th><th>前距</th>
        <th>后方星体</th><th>后距（扣除本宫）</th></tr></thead>
       <tbody>{housePairs.map((x,i)=><tr key={x.target+i}>
        <td>{x.target}</td><td>{name(x.left.id)}</td>
        <td>{delta(x.left.delta)}</td><td>{name(x.right.id)}</td>
        <td>{delta(x.right.delta)}</td>
       </tr>)}</tbody></SharedTable>}
      <h4>围攻详断 · 三围 / 春秋势 / 协防与互容制约</h4>
      {!Array.isArray(s.besiegement)?
       <p role="status">当前本命盘暂未生成围攻详断。</p>:
       asList(s.besiegement).length===0?<p>七曜无符合围攻详断的命局。</p>:
       
        <SharedTable density="compact" containerProps={{"style":{overflowX:"auto",maxHeight:360,overflowY:"auto"}}} aria-label="围攻详断三围表">
         <thead><tr><th>受围星</th><th>围型</th><th>性质</th>
          <th>围者与季候</th><th>严重</th><th>协防</th></tr></thead>
         <tbody>{asList(s.besiegement).map((raw,i)=>{
          const item=asObject(raw);
          const attackers=asList(item.besiegers).map((x)=>{
           const p=asObject(x);return `${name(p.id)}${name(p.season)}${p.retro?"逆行":""}`;
          }).join("、");
          const defenders=asList(item.defense).map((x)=>{
           const p=asObject(x);
           return `${name(p.id)}→${name(p.against)} (${delta(p.orb)} / ${p.byBody?"以身":"遥光"} / ${p.strong?"强":"弱"})`;
          }).join("、");
          return <tr key={i}><td>{name(item.target)}</td>
           <td>{name(item.kind)}</td><td>{name(item.nature)}</td>
           <td>{attackers||"—"}</td>
           <td>{typeof item.severe==="boolean"?(item.severe?"是":"否"):"—"}</td>
           <td>{defenders||"—"}</td></tr>;
         })}</tbody>
        </SharedTable>
       }
      <small>围攻详断保留季候、反围、协防、强宫与日木互容字段；不以预测评分替代。</small>
    </>}
   </details>
  </section>;
}
