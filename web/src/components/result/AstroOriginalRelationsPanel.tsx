import { Table as SharedTable } from "@/components/ui/table";
/** Faithful presentation of Windows /chart getChartObj's genuine classical
 * relationships; no client-side mock inference from house/sign shortcuts. */
import React from "react";
type Obj=Record<string,any>;
function chartResult(chart:any):Obj{
 const r=chart?.result?.Result??chart?.result;
 return (r&&typeof r==="object"?r:{}) as Obj;
}
function validList(v:any):any[]{return Array.isArray(v)?v:[];}
const textNames=(ids:any)=>validList(ids).filter(s=>typeof s==="string").join("、")||"—";
export function AstroOriginalRelationsPanel({chart}:{chart:any}){
 const result=chartResult(chart);
 const rx=result.receptions,mut=result.mutuals,para=result.declParallel;
 const guostar=validList(result?.guoStarSect?.houses);
 const isRx=Array.isArray(rx?.normal)&&Array.isArray(rx?.abnormal);
 const isMut=Array.isArray(mut?.normal)&&Array.isArray(mut?.abnormal);
 const isPara=Array.isArray(para?.parallel)&&para?.contraParallel
  &&typeof para.contraParallel==="object";
 const pairs=[
  ...validList(rx?.normal).map(x=>({x,kind:"正常"})),
  ...validList(rx?.abnormal).map(x=>({x,kind:"失势"}))
 ];
 const mutuals=[
  ...validList(mut?.normal).map(x=>({x,kind:"正常"})),
  ...validList(mut?.abnormal).map(x=>({x,kind:"失势"}))
 ];
 const parallel=validList(para?.parallel);
 const contras=Object.entries(para?.contraParallel||{}).filter(([,v])=>Array.isArray(v));
 return <section aria-label="本命古典接纳互容及赤纬平行"
  style={{padding:12,margin:"12px 0"}}>
  <details>
   <summary>古典接纳、互容与赤纬平行 · 原生计算</summary>
   <h4>接纳 Receptions</h4>
   {!isRx?<p role="status">本命排盘尚未返回可验证的接纳结构。</p>:
    pairs.length===0?<p>当前原生盘无满足筛选的接纳。</p>:
    <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="接纳表">
     <thead><tr><th>接受者</th><th>给予者</th><th>落入尊贵</th><th>接受者本身尊贵</th><th>状态</th></tr></thead>
     <tbody>{pairs.map(({x,kind},i)=><tr key={i}>
      <td>{String(x?.beneficiary??"—")}</td>
      <td>{String(x?.supplier??"—")}</td>
      <td>{textNames(x?.supplierRulerShip)}</td>
      <td>{textNames(x?.beneficiaryDignity)}</td><td>{kind}</td>
     </tr>)}</tbody>
    </SharedTable>}
   <h4>互容 Mutual Receptions</h4>
   {!isMut?<p role="status">本命排盘尚未返回可验证的互容结构。</p>:
    mutuals.length===0?<p>当前原生盘无满足筛选的互容。</p>:
    <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="互容表">
     <thead><tr><th>星体甲</th><th>甲方尊贵</th><th>星体乙</th><th>乙方尊贵</th><th>状态</th></tr></thead>
     <tbody>{mutuals.map(({x,kind},i)=><tr key={i}>
      <td>{String(x?.planetA?.id??"—")}</td>
      <td>{textNames(x?.planetA?.rulerShip)}</td>
      <td>{String(x?.planetB?.id??"—")}</td>
      <td>{textNames(x?.planetB?.rulerShip)}</td><td>{kind}</td>
     </tr>)}</tbody>
    </SharedTable>}
   <h4>赤纬平行 Declination Parallel</h4>
   {!isPara?<p role="status">本命排盘尚未返回可验证的赤纬平行结构。</p>:
    parallel.length===0&&contras.length===0?<p>本命盘不存在1° 范围内的平行或反平行。</p>:
    <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="赤纬平行反平行表">
     <thead><tr><th>类别</th><th>星体或分组</th><th>配对星体</th></tr></thead>
     <tbody>{parallel.map((ids,i)=><tr key={"p"+i}>
      <td>平行</td><td>{textNames(ids)}</td><td>分组</td></tr>)}
      {contras.map(([id,ids])=><tr key={"c"+id}>
       <td>反平行</td><td>{id}</td><td>{textNames(ids)}</td>
      </tr>)}</tbody>
    </SharedTable>}
   <h4>郭氏二十七宿 GuoStarSect</h4>
   {guostar.length!==27?<p role="status">原生计算尚未返回全部27宿与月亮命宿，不以二十八宿等分模拟。</p>:
    
     <SharedTable density="compact" containerProps={{"style":{overflowX:"auto",maxHeight:330,overflowY:"auto"}}} aria-label="郭氏二十七宿命宿关系表">
      <thead><tr><th>宿</th><th>所属</th><th>类别</th><th>落宿星体</th><th>六宫</th></tr></thead>
      <tbody>{guostar.map((x,i)=><tr key={String(x.id)+i}>
       <td>{String(x.id)}</td><td>{String(x.relation||"—")}</td>
       <td>{String(x.category||"—")}</td><td>{textNames(x.planets)}</td>
       <td>{String(x.sixhouse||"—")}</td>
      </tr>)}</tbody>
     </SharedTable>
    }
   <small>数据直接来自原生本命星盘；缺失结构不使用前端估算补齐。</small>
  </details>
 </section>;
}
