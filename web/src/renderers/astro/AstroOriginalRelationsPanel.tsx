import { Table as SharedTable } from "@/components/ui/table";
/** Faithful presentation of Windows /chart getChartObj's genuine classical
 * relationships; no client-side mock inference from house/sign shortcuts. */
import React from "react";
import { asArray, asNullableRecord, asRecord, type AstroRecord } from "./astroTypes";

function chartResult(chart: unknown): AstroRecord {
  const envelope = asRecord(chart);
  const rawResult = asRecord(envelope.result);
  return asNullableRecord(rawResult.Result) ?? rawResult;
}
function validList(v: unknown): unknown[] {
  return asArray(v);
}
const textNames = (ids: unknown) =>
  validList(ids)
    .filter((s): s is string => typeof s === "string")
    .join("、") || "—";

export function AstroOriginalRelationsPanel({ chart }: { chart: unknown }) {
  const result = chartResult(chart);
  const rx = asRecord(result.receptions);
  const mut = asRecord(result.mutuals);
  const para = asRecord(result.declParallel);
  const guoStarSect = asRecord(result.guoStarSect);
  const guostar = validList(guoStarSect.houses).map(asRecord);
  const isRx = Array.isArray(rx.normal) && Array.isArray(rx.abnormal);
  const isMut = Array.isArray(mut.normal) && Array.isArray(mut.abnormal);
  const isPara =
    Array.isArray(para.parallel) &&
    Boolean(para.contraParallel) &&
    typeof para.contraParallel === "object";
  const pairs = [
    ...validList(rx.normal).map((x) => ({ x: asRecord(x), kind: "正常" })),
    ...validList(rx.abnormal).map((x) => ({ x: asRecord(x), kind: "失势" })),
  ];
  const mutuals = [
    ...validList(mut.normal).map((x) => ({ x: asRecord(x), kind: "正常" })),
    ...validList(mut.abnormal).map((x) => ({ x: asRecord(x), kind: "失势" })),
  ];
  const parallel = validList(para.parallel);
  const contras = Object.entries(asRecord(para.contraParallel)).filter(([, v]) => Array.isArray(v));
  return <section aria-label="本命古典接纳互容及赤纬平行"
   style={{padding:12,margin:"12px 0"}}>
   <details>
    <summary>古典接纳、互容与赤纬平行</summary>
    <h4>接纳 Receptions</h4>
    {!isRx?<p role="status">当前本命盘暂未包含接纳关系数据。</p>:
     pairs.length===0?<p>当前本命盘无满足筛选条件的接纳。</p>:
     <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="接纳表">
      <thead><tr><th>接受者</th><th>给予者</th><th>落入尊贵</th><th>接受者本身尊贵</th><th>状态</th></tr></thead>
      <tbody>{pairs.map(({x,kind},i)=><tr key={i}>
       <td>{String(x.beneficiary??"—")}</td>
       <td>{String(x.supplier??"—")}</td>
       <td>{textNames(x.supplierRulerShip)}</td>
       <td>{textNames(x.beneficiaryDignity)}</td><td>{kind}</td>
      </tr>)}</tbody>
     </SharedTable>}
    <h4>互容 Mutual Receptions</h4>
    {!isMut?<p role="status">当前本命盘暂未包含互容关系数据。</p>:
     mutuals.length===0?<p>当前本命盘无满足筛选条件的互容。</p>:
     <SharedTable density="compact" containerProps={{"style":{overflowX:"auto"}}} aria-label="互容表">
      <thead><tr><th>星体甲</th><th>甲方尊贵</th><th>星体乙</th><th>乙方尊贵</th><th>状态</th></tr></thead>
      <tbody>{mutuals.map(({x,kind},i)=>{
       const planetA=asRecord(x.planetA);
       const planetB=asRecord(x.planetB);
       return <tr key={i}>
       <td>{String(planetA.id??"—")}</td>
       <td>{textNames(planetA.rulerShip)}</td>
       <td>{String(planetB.id??"—")}</td>
       <td>{textNames(planetB.rulerShip)}</td><td>{kind}</td>
      </tr>;})}</tbody>
     </SharedTable>}
    <h4>赤纬平行 Declination Parallel</h4>
    {!isPara?<p role="status">当前本命盘暂未包含赤纬平行数据。</p>:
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
    {guostar.length!==27?<p role="status">郭氏二十七宿数据暂未完整生成。</p>:
     
      <SharedTable density="compact" containerProps={{"style":{overflowX:"auto",maxHeight:330,overflowY:"auto"}}} aria-label="郭氏二十七宿命宿关系表">
       <thead><tr><th>宿</th><th>所属</th><th>类别</th><th>落宿星体</th><th>六宫</th></tr></thead>
       <tbody>{guostar.map((x,i)=><tr key={String(x.id)+i}>
        <td>{String(x.id)}</td><td>{String(x.relation||"—")}</td>
        <td>{String(x.category||"—")}</td><td>{textNames(x.planets)}</td>
        <td>{String(x.sixhouse||"—")}</td>
       </tr>)}</tbody>
      </SharedTable>
     }
    <small>以上数据均基于当前本命盘精准计算；缺项不作估算补全。</small>
   </details>
  </section>;
}
