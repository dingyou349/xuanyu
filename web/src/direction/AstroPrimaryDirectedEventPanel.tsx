import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
/** Native Swiss primary-direction wheel: real selected arc -> RA rotation
 * -> houses_armc. Independent natal remains inner chart; never use a transit
 * or a shifted calendar date as if it were an original directed event. */
import React,{useEffect,useMemo,useState} from "react";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {buildVerifiedAstroRadix} from "../renderers/astro/astroOriginalRadixParams";
import {AstroReturnComparisonWheel,type ReturnComparisonChart} from "./AstroReturnComparisonWheel";
import {AstroOriginalPrimaryEventSky} from "./AstroOriginalPrimaryEventSky";
import {AstroOriginalPrimaryEvent3DSphere} from "./AstroOriginalPrimaryEvent3DSphere";
import {readPrimaryEvent,primaryNatalKey,PRIMARY_EVENT_CHANGED,type PrimarySelectedEvent}
 from "./primaryEventSelection";
// [AI 挂载 task-19] 主限法盘 'primarydirchart' 模块快照（AstroPrimaryDirectionChart.js:1111
// saveModuleAISnapshot('primarydirchart')）；正文由本地实现的 buildSnapshotText 产出。
import {savePrimaryDirChartSnapshotFor} from "../ai/original/astro/primaryDirChartPersist";
import {invalidateTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {asOptionalRecord,type AstroHouseCusp,type AstroPointObject,type DirectionChartLike,type DirectionParamsLike} from "./directionTypes";
type Props={chart:DirectionChartLike;chartParams?:DirectionParamsLike;showEventSky?:boolean;
 autoPlayToken?:number;sourcePointIds?:string[];
 onPickSource?:(sourceId:string)=>boolean;
 tabbed?:boolean;onClose?:()=>void};
export type DirectedEventMarker={id:string;role:"promittor"|"significator";
 kind:string;natal:{lon:number;lat:number;ra:number;decl:number;raZ:number;declZ:number};
 directed:{lon:number;lat:number;ra:number;decl:number;raZ:number;declZ:number;lonZ:number}};

type DirectedPoint={id:string;lon:number;lat?:number;ra:number;decl:number;sign?:string;signlon?:number;speed?:number;lonspeed?:number;house?:string|number;[key:string]:unknown};
type DirectedHouse=AstroHouseCusp&{id:string;lon:number;ra?:number;decl?:number};
type DirectedResult={arc:number;directedArc:number;directedRamc:number;
 eventCategory?:string;sampledSignificatorLatitudeMode?:string;
 natalRamc:number;obliquity?:number;obliquityMean?:number;
 converse:boolean;date:string;frame:string;
 chart:{objects:DirectedPoint[];houses:DirectedHouse[]};natal:{chart:{objects:DirectedPoint[];houses:DirectedHouse[]}};
 lots:DirectedPoint[];eventPoints?:DirectedEventMarker[];
 sourcePoints?:Array<{id:string;kind:string;lon:number;lat:number;
 ra:number;decl:number;raZ:number;declZ:number}>;
 unavailableSourcePointIds?:string[];
 truncatedSourcePointIds?:string[];sourcePointLimit?:number;
 unavailableEventMarkers?:Array<{id:string;role:"promittor"|"significator";reason:string}>;
 sampledCircles?:Array<Array<{ra:number;decl:number}>>;
 pos?:{lat:number;lon:number};};
export function AstroPrimaryDirectedEventPanel({chart,chartParams,
 showEventSky=false,autoPlayToken=0,sourcePointIds,onPickSource,tabbed=false,onClose}:Props){
 const [activeTab,setActiveTab]=useState<"wheel"|"sky"|"coords">("wheel");
 const verified=useMemo(()=>buildVerifiedAstroRadix(chart,asOptionalRecord(chartParams)),[chart,chartParams]);
 const params=verified.params;
 const [storedSelected,setSelected]=useState<PrimarySelectedEvent|null>(
  ()=>readPrimaryEvent(params));
 const selected=storedSelected?.natalKey===primaryNatalKey(params)?storedSelected:null;
 const requestKey=JSON.stringify([sourceSignature(chart),params,verified.hasBirth,selected,showEventSky,sourcePointIds]);
 const [response,setResponse]=useState<{key:string;data:DirectedResult}|null>(null);
 const result=response?.key===requestKey?response.data:null;
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [showLots,setShowLots]=useState(false);
 useEffect(()=>{
  const update=()=>setSelected(previous=>{
   const next=readPrimaryEvent(params);
   return JSON.stringify(previous)===JSON.stringify(next)?previous:next;
  });
  update();
  if(typeof window!=="undefined")
   window.addEventListener(PRIMARY_EVENT_CHANGED,update);
  return()=>{if(typeof window!=="undefined")
   window.removeEventListener(PRIMARY_EVENT_CHANGED,update);};
 },[params]);
 useEffect(()=>{
  let cancelled=false;setResponse(null);setError("");
  if(!verified.hasBirth||!selected){setBusy(false);return()=>{cancelled=true};}
  if([2,3].includes(Number(selected.pdOptions?.pdtype))){
    setError('界限顺逆向运采用上升时值弧，不能转换为赤经主限事件法盘；本端无对应三维事件盘。');
    setBusy(false);
    return()=>{cancelled=true};
  }
  setBusy(true);
  invokeAstroPredictiveNative<DirectedResult>("astro_predictive_native",{
   method:"primary_directed_chart",
   params:{...params,...(selected.pdOptions||{}),
    eventArc:selected.degree,eventDate:selected.date,
    pdFrame:selected.frame,pdProjection:selected.projection,
     pdTimeKey:selected.timeKey,
     eventPromittorId:selected.promittorId,
     eventSignificatorId:selected.significatorId,
     eventCategory:selected.category||"Z",
     spherePointIds:showEventSky?sourcePointIds:undefined}
  }).then(data=>{
   if(!data?.chart||!data?.natal?.chart||
     !Array.isArray(data.chart.objects)||!Array.isArray(data.chart.houses)||
     data.chart.houses.length!==12)
    throw Error("原生主限法盘缺少真实12宫或星体，拒绝使用替代盘");
   for(const [id,role] of [[selected.promittorId,"promittor"],
     [selected.significatorId,"significator"]] as const){
    const matching=(data.eventPoints||[]).filter(p=>
     p.id===id&&p.role===role);
    const unsupported=/^(?:MP|RP)_/.test(id)&&
      data.unavailableEventMarkers?.some(p=>p.id===id&&p.role===role);
    if(showEventSky&&(matching.length>1||(matching.length&&unsupported)))
     throw Error("原生主限三维事件角色重复或可用性冲突："+id);
    const available=matching.length===1;
    if(!available&&!unsupported&&
      (showEventSky||/^(?:FS|LT|HC|D|S|A|C|PD|PC|T|MP|RP)_/.test(id)))
     throw Error("原生主限特殊迫星／应星缺少真实坐标及限制说明："+id);
   }
   if(showEventSky){
    // An original MP/RP parallel with an explicit unsupported marker
    // retains its genuine Swiss wheel; it has no 3D event category to infer.
    if(!data.unavailableEventMarkers?.length&&
       (data.eventCategory??"Z")!==(selected.category||"Z"))
     throw Error("原生主限事件类别与所选年表不一致，拒绝跨类别三维动画");
    if(data.sampledCircles?.some(part=>!Array.isArray(part)||
      part.some(pt=>typeof pt?.ra!=="number"||!Number.isFinite(pt.ra)||
       typeof pt?.decl!=="number"||!Number.isFinite(pt.decl))))
     throw Error("原生主限采样位置圈含无效坐标，拒绝伪造交点");
    if(data.sourcePoints?.some(point=>
      typeof point.id!=="string"||!point.id||
      typeof point.kind!=="string"||
      !["lon","lat","ra","decl","raZ","declZ"].every(k=>
       typeof point[k as keyof typeof point]==="number"&&
        Number.isFinite(point[k as keyof typeof point]))))
     throw Error("主限三维全量原生点池含非有限坐标，拒绝假点");
    if(data.sourcePoints){
     const ids=new Set<string>(),requested=sourcePointIds?
      new Set(sourcePointIds):null;
     for(const point of data.sourcePoints){
      if(ids.has(point.id)||(requested&&!requested.has(point.id)))
       throw Error("主限三维点池返回未请求或重复的事件编号："+point.id);
      ids.add(point.id);
      for(const selectedMarker of data.eventPoints||[]){
       if(selectedMarker.id!==point.id)continue;
       const nat=selectedMarker.natal;
       const raDifference=Math.abs((point.ra-nat.ra+540)%360-180);
       if(raDifference>1e-7||Math.abs(point.decl-nat.decl)>1e-7||
          Math.abs((point.lon-nat.lon+540)%360-180)>1e-7||
          Math.abs(point.lat-nat.lat)>1e-7)
        throw Error("主限三维点池与选中真实事件本命坐标矛盾："+point.id);
      }
     }
    }
    // Truncation is a separately declared rendering budget, never a
    // computed event failure. Refuse duplicate/forged omissions and points
    // reported as both drawable and dropped by the Rust source resolver.
    if(data.truncatedSourcePointIds!==undefined){
     if(!Array.isArray(data.truncatedSourcePointIds)||
       !Number.isInteger(data.sourcePointLimit)||
       (data.sourcePointLimit??0)<1||
       (data.sourcePoints?.length??0)>(data.sourcePointLimit??0))
      throw Error("主限三维点池渲染安全上限或截断列表无效");
     const requested=sourcePointIds?new Set(sourcePointIds):null;
     const used=new Set((data.sourcePoints||[]).map(p=>p.id));
     for(const id of data.unavailableSourcePointIds||[])used.add(id);
     for(const id of data.truncatedSourcePointIds){
      if(typeof id!=="string"||!id||used.has(id)||
         (requested&&!requested.has(id)))
       throw Error("主限三维超限点池存在重复或非请求事件编号："+id);
      used.add(id);
     }
    }
    // A selected N_ event must be as complete as the special-point families.
    // Never draw a generic star field and imply that missing natal/directed
    // promissor/significator rays have a real original 3D encounter.
    for(const marker of data.eventPoints||[]){
     for(const phase of ["natal","directed"] as const){
      if(!["lon","lat","ra","decl","raZ","declZ"].every(k=>{
       const raw=marker[phase]?.[k as keyof typeof marker.natal];
       return typeof raw==="number"&&Number.isFinite(raw);
      }))
       throw Error("原生主限三维选中事件点含非有限坐标："+marker.id+" "+phase);
     }
    }
    if(!Number.isFinite(data.directedArc)||
       Math.abs(data.directedArc-selected.degree)>1e-8||
       !Number.isFinite(data.natalRamc)||
       !Number.isFinite(data.directedRamc)||
       Math.abs(((data.directedRamc-data.natalRamc-selected.degree+180)%360+360)%360-180)>1e-6)
     throw Error("原生主限事件弧／RAMC与所选年表事件不一致，拒绝跨事件三维动画");
   }
   if(!cancelled)setResponse({key:requestKey,data});
  }).catch(e=>{if(!cancelled)setError(String(e instanceof Error?e.message:e))})
   .finally(()=>{if(!cancelled)setBusy(false)});
  return()=>{cancelled=true};
 },[requestKey]);

 // [AI 挂载 task-19] 主限法盘拿到真实原生事件结果后「出盘即存」'primarydirchart' 快照：
 // AstroPrimaryDirectionChart.js:1111 saveModuleAISnapshot('primarydirchart',
 // buildSnapshotText(chartObj, currentDt, currentArc, dirChart)) → 本仓 saveTechniqueSnapshot('primarydirchart')；
 // currentArc/currentDt/dirChart 全部取自本原生结果；缺 dirChart 时按语义写「无」。
 // 请求切换或失败时保留原记录但停止向 AI 提供旧结果。
 useEffect(()=>{
  if(!result){invalidateTechniqueSnapshot('primarydirchart',sourceSignature(chart));return;}
  savePrimaryDirChartSnapshotFor({
   chart,
   chartParams:params,
   pdOptions:(selected&&selected.pdOptions)?selected.pdOptions:undefined,
   arc:result.arc,
   dateText:result.date,
   dirChart:result.chart?{chart:result.chart,lots:result.lots}:null,
  });
 },[result,chart,params,selected]);
 const showSkySection=showEventSky&&!result?.unavailableEventMarkers?.length;
 const resolvedTab=activeTab==="sky"&&!showSkySection?"wheel":activeTab;
 const wheelBlock=result&&selected&&<div className="primary-event-wheel"><AstroReturnComparisonWheel natal={{chart:result.natal.chart} as ReturnComparisonChart}
     returned={{chart:result.chart} as ReturnComparisonChart} insideLabel="主限" outsideLabel="本命" fillDesktopCanvas/></div>;
 const skyBlock=result&&selected&&showSkySection&&<>
   <AstroOriginalPrimaryEventSky objects={result.chart.objects}
    ramc={result.directedRamc} latitude={result.pos?.lat??Number(params.lat)}
    markers={result.eventPoints??[]}
    arc={result.directedArc} category={result.eventCategory||"Z"}
    significatorId={selected.significatorId}/>
   {Number.isFinite(result.obliquity)&&<AstroOriginalPrimaryEvent3DSphere
    ramc={result.directedRamc} natalRamc={result.natalRamc}
    latitude={result.pos?.lat??Number(params.lat)}
    obliquity={result.obliquity!}
    eventObliquity={result.obliquityMean??result.obliquity!}
    pdFrame={result.frame}
    arc={result.directedArc}
    projection={selected.projection} category={result.eventCategory||"Z"}
    significatorId={selected.significatorId}
    objects={result.natal.chart.objects}
    markers={result.eventPoints??[]}
     sampled={result.sampledCircles} autoPlayToken={autoPlayToken}
     sampledSignificatorLatitudeMode={result.sampledSignificatorLatitudeMode}
     sourcePoints={result.sourcePoints} onPickSource={onPickSource}/>}
 </>;
 const coordsBlock=result&&selected&&<div className="pd-event-coords-stack">
    <SharedTable density="compact" containerProps={{"className":"direction-long-table-scroll pd-event-table-scroll","tabIndex":0}} aria-label="主限事件推进星体及宫头">
     <thead><tr><th>来源</th><th>对象</th><th>推进黄经</th><th>赤经</th><th>赤纬</th></tr></thead>
     <tbody>{[
       ...result.chart.objects.map(o=>({...o,_kind:"星体"})),
       ...result.chart.houses.map(o=>({...o,_kind:"宫头"}))
      ].map((o,i)=><tr key={o.id+i}><td>{o._kind}</td><td>{o.id}</td>
       <td className="xy-telemetry-num">{Number(o.lon).toFixed(6)}°</td>
       <td className="xy-telemetry-num">{Number(o.ra).toFixed(6)}°</td>
       <td className="xy-telemetry-num">{Number(o.decl).toFixed(6)}°</td>
      </tr>)}</tbody>
    </SharedTable>
   
   {!!result.eventPoints?.length&&
    <SharedTable density="compact" containerProps={{"className":"direction-table-scroll pd-event-table-scroll","tabIndex":0}} aria-label="主限选中事件迫星应星真实坐标">
     <thead><tr><th>角色</th><th>事件编号</th><th>点位类型</th>
      <th>本命黄经</th><th>本命黄纬</th><th>本命赤经</th>
      <th>推进黄经</th><th>推进赤经</th><th>推进赤纬</th>
     </tr></thead>
     <tbody>{result.eventPoints.map(p=><tr key={p.role+p.id}
      data-event-source={p.id} data-event-role={p.role}>
      <td>{p.role==="promittor"?"迫星":"应星"}</td>
      <td>{p.id}</td><td>{p.kind}</td>
      <td className="xy-telemetry-num">{p.natal.lon.toFixed(6)}°</td>
      <td className="xy-telemetry-num">{p.natal.lat.toFixed(6)}°</td>
      <td className="xy-telemetry-num">{p.natal.ra.toFixed(6)}°</td>
      <td className="xy-telemetry-num">{p.directed.lon.toFixed(6)}°</td>
      <td className="xy-telemetry-num">{p.directed.ra.toFixed(6)}°</td>
      <td className="xy-telemetry-num">{p.directed.decl.toFixed(6)}°</td>
     </tr>)}</tbody>
    </SharedTable>
   }
   {result.lots.length>0&&<div className="pd-event-lots-section">
    <ShadcnButton variant="outline" size="compact" type="button" aria-label="显示主限阿拉伯点" aria-expanded={showLots}
     onClick={()=>setShowLots(v=>!v)}>
     {showLots?"收起":"展开"}真实主限阿拉伯点（{result.lots.length}）
    </ShadcnButton>
    {showLots&&
     <SharedTable density="compact" containerProps={{"className":"direction-long-table-scroll pd-event-table-scroll","tabIndex":0}} aria-label="主限阿拉伯点原生位置">
      <thead><tr><th>阿拉伯点</th><th>黄经</th><th>赤经</th><th>赤纬</th></tr></thead>
      <tbody>{result.lots.filter(o=>o&&typeof o.lon==="number"&&
       Number.isFinite(o.lon)&&typeof o.ra==="number"&&Number.isFinite(o.ra)&&
       typeof o.decl==="number"&&Number.isFinite(o.decl))
       .map((o,i)=><tr key={o.id+i}><th>{o.id}</th>
        <td className="xy-telemetry-num">{o.lon.toFixed(6)}°</td><td className="xy-telemetry-num">{o.ra.toFixed(6)}°</td>
        <td className="xy-telemetry-num">{o.decl.toFixed(6)}°</td></tr>)}
      </tbody>
     </SharedTable>
    }
   </div>}
 </div>;
 return <section aria-label="原生主限事件推进法盘" className={`technique-sub-panel pd-event-panel${tabbed?" is-tabbed":""}`}>
  <div className="pd-event-panel-header">
   <h4>主限事件法盘 · 瑞士星历赤经推进／重算宫头</h4>
   {onClose&&<ShadcnButton variant="ghost" size="icon-sm" type="button" className="pd-event-panel-close" aria-label="关闭事件法盘" onClick={onClose}>✕</ShadcnButton>}
  </div>
  {!verified.hasBirth&&<p role="status" className="pd-event-status">{verified.reason||"本命尚未核验"}</p>}
  {verified.hasBirth&&!selected&&<p role="status" className="pd-event-status">
   请先在「主限法」真实计算的事件列表中点击「查看事件法盘」；不以任意固定主限弧代替事件。
  </p>}
  {busy&&<p role="status" className="pd-event-status">正在按所选真实主限弧计算赤经、分宫及双盘…</p>}
  {error&&<p role="alert" className="pd-event-error">{error}</p>}
  {result&&selected&&<>
   <p aria-label="主限事件弧参数" className="pd-event-arc-telemetry xy-telemetry-num">
    {selected.date} · {selected.promittorId} → {selected.significatorId} ·
    {result.converse?"逆向":"顺向"}主限弧 {result.directedArc.toFixed(6)}° ·
    本命RAMC {result.natalRamc.toFixed(6)}° → 推进RAMC {result.directedRamc.toFixed(6)}° ·
    定局 {result.frame}
   </p>
   {!!result.unavailableEventMarkers?.length&&<div role="status"
     aria-label="主限平行事件三维标记限制" className="pd-event-notice-card">
    {result.unavailableEventMarkers.map(p=><p key={p.role+p.id}>
     {p.role==="promittor"?"迫星":"应星"} {p.id}：{p.reason}
    </p>)}
    <p>保留 Swiss 真实主限推进双圈与宫头；不显示缺少独立事件点的二维／三维相遇动画。</p>
   </div>}
   {showEventSky&&result.unavailableSourcePointIds?.length?
    <p role="status" aria-label="主限三维点池缺失" className="pd-event-status">
     本端未提供独立实体位置的事件编号 {result.unavailableSourcePointIds.length} 个：
     {result.unavailableSourcePointIds.slice(0,12).join("、")}
     {result.unavailableSourcePointIds.length>12?" 等":""}，均跳过不造点。</p>:null}
   {showEventSky&&result.truncatedSourcePointIds?.length?
    <p role="status" aria-label="主限三维超大点池截断说明" className="pd-event-status">
     本次真实主限事件编号超过球面单次渲染安全上限 {result.sourcePointLimit||4096} 个。
     已保留前 {result.sourcePointLimit||4096} 个唯一点位，另有
     {result.truncatedSourcePointIds.length} 个仅省略三维环境显示；
     已选事件的原始弧、事件坐标和双盘均正常计算，不虚构省略点位。
    </p>:null}
   {tabbed ? (
    <Tabs value={resolvedTab} onValueChange={v=>setActiveTab(v as "wheel"|"sky"|"coords")} className="pd-event-tabs">
     <TabsList aria-label="主限事件法盘视图切换" className="pd-event-tabs-list">
      <TabsTrigger value="wheel">双盘</TabsTrigger>
      {showSkySection&&<TabsTrigger value="sky">天球 2D·3D</TabsTrigger>}
      <TabsTrigger value="coords">坐标明细</TabsTrigger>
     </TabsList>
     <TabsContent value="wheel" className="pd-event-tab-panel">{wheelBlock}</TabsContent>
     {showSkySection&&<TabsContent value="sky" className="pd-event-tab-panel">{skyBlock}</TabsContent>}
     <TabsContent value="coords" className="pd-event-tab-panel">{coordsBlock}</TabsContent>
    </Tabs>
   ) : (
    <>
     {wheelBlock}
     {skyBlock}
     {coordsBlock}
    </>
   )}
   <small className="pd-event-footnote">主限星体和宫头均由所用 Swiss 赤经推进公式与 houses_armc 求得；主限法盘的全部流派及三维天球动画仍需样本校验终验。</small>
  </>}
 </section>;
}

