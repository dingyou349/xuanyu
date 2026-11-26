import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
/** StarQue 3.13 distributions: real natal source, forward bounds and partners. */
import {useEffect,useMemo,useRef,useState} from "react";
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from "../ai/techniqueSnapshots";
import {sourceSignature} from "../ai/sourceIdentity";
import {buildDistributionsSnapshotText,distributionRowAt} from "../ai/original/predictive/distributionsSnapshot";
import {natalChatObjFrom} from "../ai/original/predictive/panelAdapters";
import {invokeAstroPredictiveNative} from "./astroPredictiveNativeRpc";
import {loadDirectionCalculation} from "./directionCalculationCache";
import {CELESTIAL_NAMES_CN} from "./directionConstants";
import {primaryNatalKey} from './primaryEventSelection';
import {buildVerifiedAstroRadix} from '../renderers/astroOriginalRadixParams';
import {ayanamsaParamOf} from '../renderers/astroSettings/astroCustomAyanamsa';
import {parsePdCustomTerms,readSavedPdCustomTerms,savePdCustomTerms} from './pdOriginalCustomTerms';
import {XQSelect} from '../components/xq-ui/XQSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {DIST_RELEASERS,DIST_METHODS,DIST_YEARS,DIST_SPANS,distReleaserLabel,distSettingsLine,
 fmtDistYears,loadDistSettings,partnerAspectText,saveDistSettings,type DistOptions} from './distributionsOptions';
// @ts-expect-error Reference labels and glyphs are provided by JavaScript.
import {AstroMsg,AstroTxtMsg} from '../renderers/astroClassical/astroText';

interface Props{chartParams?:any;chart?:any;}
interface Partner {planet:string;aspect:number;side:string;lon:number;startYears:number;years:number;startDate:string;endDate:string;}
interface DistRow{startArc:number;endArc:number;startYears:number;years:number;distributor:string;sign:string;
 startDate:string;endDate:string;participants:string[];partnerDetail?:Partner[];}
interface DistResponse{dist:DistRow[];distPartners?:Partner[];distSettings?:DistOptions & {releaserLon:number};}
const SIGN_CN:Record<string,string>={Aries:"白羊",Taurus:"金牛",Gemini:"双子",Cancer:"巨蟹",
 Leo:"狮子",Virgo:"处女",Libra:"天秤",Scorpio:"天蝎",Sagittarius:"射手",Capricorn:"摩羯",
 Aquarius:"水瓶",Pisces:"双鱼"};
const TERM_VARIANTS=[{v:0,label:"埃及界"},{v:1,label:"托勒密界·校勘本"},{v:2,label:"托勒密界·经典传本"},
 {v:3,label:"迦勒底界（昼夜不同·推演慎用）"},{v:4,label:"自定义界表（昼夜）"}];
export function AstroTermDistributionsPanel(props:Props){
 const source=props.chart?.params||props.chart?.result?.params||props.chartParams;
 const settings={...source?.options,...source,...props.chartParams?.options,...props.chartParams};
 const key=JSON.stringify([primaryNatalKey(source),settings.termsVariant,settings.terms_variant,
   settings.customTermsDay,settings.customTermsNight]);
 return <AstroTermDistributionsBody key={key} {...props}/>;
}
function AstroTermDistributionsBody({chart,chartParams}:Props){
 const res=chart?.result||chart||{};
 const base=res.params||chart?.params||{};
 const objects:Array<{id:string;lon:number}>=useMemo(()=>{
  const c=res.chart||{};
  return [...(Array.isArray(c.objects)?c.objects:[]),...(Array.isArray(c.angles)?c.angles:[])]
   .filter((o:any)=>o&&o.id&&o.lon!==null&&o.lon!==undefined&&Number.isFinite(Number(o.lon)))
   .map((o:any)=>({id:o.id,lon:Number(o.lon)}));
 },[res.chart]);
 const ascObj=objects.find(o=>o.id==="Asc"||o.id==="Ascendant"||o.id==="ASC");
 const asc=typeof ascObj?.lon==="number"?ascObj.lon:undefined;
 const verified=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const verifiedResult=useMemo(()=>{
  const p=chart?.params,r=chart?.result?.params;
  if(!p||!r)return verified;
  const [date,time]=String(r.birth||'').trim().split(/[ T]/),o=r.options||{},po=p.options||{};
  const zodiac=(v:any)=>String(v).trim().toLowerCase()==='sidereal'||Number(v)===1?1:0;
  const birthZodiac=zodiac(p.zodiacal??po.zodiacal??0);
  const resultZodiac=r.zodiacal??o.zodiacal;
  // Match the native chart's omitted-parameter defaults before comparing a
  // returned value; an omitted response field itself remains unknown.
  const source={...p,hsys:p.hsys??po.hsys??0,zodiacal:birthZodiac,
   siderealAyanamsa:ayanamsaParamOf(p)??'lahiri'};
  return buildVerifiedAstroRadix({...chart,params:source},{
   date:r.date||date,time:r.time||time,zone:r.zone,
   lat:r.lat??r.latitude,lon:r.lon??r.longitude,
   hsys:r.hsys??o.hsys,zodiacal:resultZodiac===undefined?undefined:zodiac(resultZodiac),
   siderealAyanamsa:birthZodiac===1?ayanamsaParamOf(r):undefined,
   userAyanT0:r.userAyanT0??o.userAyanT0,userAyanDeg:r.userAyanDeg??o.userAyanDeg,
  });
 },[chart,verified]);
 const [variant,setVariant]=useState<number>(()=>{
  const v=Number(chartParams?.termsVariant??chartParams?.options?.termsVariant??base.termsVariant??base.options?.termsVariant??base.terms_variant??0);
  return [0,1,2,3,4].includes(v)?v:0;});
 const [customTermsDraft,setCustomTermsDraft]=useState(()=>readSavedPdCustomTerms(chart,chartParams));
 const custom=useMemo(()=>{
  if(variant!==4)return {table:null,error:''};
  try{return {table:parsePdCustomTerms(customTermsDraft),error:''};}
  catch(e){return {table:null,error:e instanceof Error?e.message:String(e)};}
 },[variant,customTermsDraft]);
 const [opts,setOpts]=useState<DistOptions>(loadDistSettings);
 const [stored,setStored]=useState<{key:string;data:DistResponse}|null>(null);
 const [retry,setRetry]=useState(0);
 const lastRetry=useRef(retry);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const params=useMemo<Record<string,any>>(()=>{
  return {...verified.params,
   asc,objects,termsVariant:variant,...opts,
   ...(variant===4&&custom.table?{
    customTermsDay:custom.table.day,
    customTermsNight:custom.table.night,
   }:{}),
  };
 },[variant,asc,custom,opts,verified,objects]);
 const valid=verified.hasBirth&&verifiedResult.hasBirth&&!!res.chart&&!!params.date&&!!params.time&&!!String(params.zone||"").trim()
  &&params.lat!==undefined&&params.lon!==undefined&&String(params.lat).trim()!==""
  &&typeof asc==="number"&&objects.length>0;
 const signature=sourceSignature(chart),requestKey=JSON.stringify([params,signature,chart?.calculationId,retry]);
 const data=valid&&!custom.error&&stored?.key===requestKey?stored.data:null;
 const natal=useMemo(()=>{
  const result=natalChatObjFrom(chart),p=result.params;
  return p.birth||!p.date?result:{...result,params:{...p,birth:`${p.date.replace(/\//g,'-')} ${p.time||''}`.trim()}};
 },[chart]);
 useEffect(()=>{
  let gone=false;const bypass=retry!==lastRetry.current;lastRetry.current=retry;
  invalidateTechniqueSnapshot('distributions',signature);setStored(null);setError(custom.error);
  if(!valid||custom.error){
   setBusy(false);return()=>{gone=true};
  }
  if(variant===4&&custom.table)savePdCustomTerms(custom.table);
  setBusy(true);
  const request={method:"term_distributions",params};
  loadDirectionCalculation(chart?.calculationId,"predictive:term_distributions",request,
   ()=>invokeAstroPredictiveNative<DistResponse>("astro_predictive_native",request),
   {bypass,cacheable:value=>Array.isArray(value?.dist)&&value.dist.length>0})
   .then(r=>{if(!gone)setStored({key:requestKey,data:r});})
   .catch(e=>{if(!gone)setError(e instanceof Error?e.message:String(e));})
   .finally(()=>{if(!gone)setBusy(false);});
  return()=>{gone=true};
 },[valid,requestKey]);
 useEffect(()=>{
  if(!data||!Array.isArray(data.dist)||data.dist.length===0) return;
  const save=()=>{
   const text=buildDistributionsSnapshotText(natal,data,opts);
   const saved=saveTechniqueSnapshot('distributions',text,{tab:'distributions',sourceSignature:signature});
   return saved?text:'';
  };
  save();
  const refresh=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.module==='distributions')detail.snapshotText=save();};
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[data,natal,opts,signature]);
 function change<K extends keyof DistOptions>(key:K,value:DistOptions[K]){
  setOpts(previous=>{const next={...previous,[key]:value};saveDistSettings(next);return next;});
 }
 const symbol=(id:string,fullName=CELESTIAL_NAMES_CN[id]||id)=><>
  <span className="direction-distributions-glyph" title={AstroTxtMsg[id]||fullName} aria-label={fullName} data-full-name={fullName}>{AstroMsg[id]||id}</span>
  <span className="direction-distributions-mobile-name" aria-hidden="true">{fullName}</span>
 </>;
 const details=(row:DistRow)=>row.partnerDetail?.length
  ?row.partnerDetail.map((p,i)=><span className="direction-distributions-partner" key={i}>{symbol(p.planet)}<span className="direction-distributions-aspect">{partnerAspectText(p.aspect,p.side)}</span></span>)
  :row.participants.length?row.participants.map((p,i)=><span className="direction-distributions-participant" key={i}>{symbol(p)}</span>):'—';
 const now=Date.now(),currentDist=distributionRowAt(data?.dist||[],now),
  currentPartner=distributionRowAt(data?.distPartners||[],now);
 const settingsPanel=<header data-workbench-settings="" className="balbillus-head"><h3>界推运 <small>分配法 · 分配星（界主）与伙伴星</small></h3>
   <p>发放点随周日运动顺黄道依次经过其后各界：每一界一期，界主为分配星；发放点每遇一颗行星的本体或相位点（左右 60° / 90° / 120°、180°），换一位伙伴星，管到下一点为止。界表随全局界系设置。</p>
   <div className="balbillus-controls">
    <div className="direction-selection-control"><span>发放点</span><XQSelect ariaLabel="界推运发放点" selectClassName="direction-selection-trigger" value={opts.distReleaser} options={[...DIST_RELEASERS]} onChange={value=>change('distReleaser',value)}/></div>
    <div className="direction-selection-control"><span>时间算法</span><XQSelect ariaLabel="界推运时间算法" selectClassName="direction-selection-trigger" value={opts.distMethod} options={[...DIST_METHODS]} onChange={value=>change('distMethod',value)}/></div>
    <div className="direction-selection-control"><span>年长</span><XQSelect ariaLabel="界推运年长" selectClassName="direction-selection-trigger" value={opts.distYear} options={[...DIST_YEARS]} onChange={value=>change('distYear',value)}/></div>
    <div className="direction-selection-control"><span>年限</span><XQSelect ariaLabel="界推运年限" selectClassName="direction-selection-trigger" value={opts.distYears} options={DIST_SPANS.map(n=>({value:n,label:`${n} 年`}))} onChange={value=>change('distYears',value)}/></div>
   </div>
   <details className="direction-distributions-terms">
    <summary>界系：{TERM_VARIANTS.find(t=>t.v===variant)?.label}</summary>
    <div className="direction-distributions-terms-content">
     <RadioGroup<number> className="filter-pill-bar flex" aria-label="界表流派" value={variant} onValueChange={setVariant}>
      {TERM_VARIANTS.map(t=><RadioGroupItem variant="segment" nativeButton render={<button type="button" />} key={t.v} value={t.v}
       className={`filter-chip ${variant===t.v?"active":""}`}
       >{t.label}</RadioGroupItem>)}
     </RadioGroup>
     {variant===4&&<div className="direction-distributions-custom-terms">
      <label htmlFor="dist-custom-terms-json">自定义界表 JSON（12 星座 × 5 界；夜表可省略）</label>
      <ShadcnTextarea unstyled id="dist-custom-terms-json" aria-label="界推运自定义界表JSON"
       rows={5} value={customTermsDraft} onChange={e=>setCustomTermsDraft(e.target.value)}/>
      <small>严格校验星名及每星座 30°；不允许无效界表生成伪分配星。</small>
      {custom.error&&<small role="alert">{custom.error}</small>}
     </div>}
    </div>
   </details>
  </header>;
 const status=<>
  {!valid&&<p role="status">{verified.reason||verifiedResult.reason||'缺少本命上升点、出生时刻、时区或经纬度，拒绝用静态界表冒充计算结果。'}</p>}
  {busy&&!data&&<TechniqueSkeleton layout="table" scope="stage" label="界推运" action="计算" />}
  {custom.error&&<p role="status">自定义界表有误，请在参数中修改。</p>}
  {error&&!custom.error&&<p role="alert">{error} <ShadcnButton unstyled type="button" onClick={()=>setRetry(n=>n+1)}>重试</ShadcnButton></p>}
 </>;
 const desktopResults=data&&<><div className="direction-distributions-card"><h4>分配星期</h4>
   <SharedTable density="compact" containerProps={{"className":"table-responsive direction-distributions-table"}} className="horosa-pd-pixel-table" aria-label="界推运分配表">
    <thead><tr><th>分配星</th><th>界(座)</th><th>起始岁</th><th>时长(年)</th><th>起</th><th>止</th><th>期内伙伴星</th></tr></thead>
    <tbody>{data.dist.map((r,i)=><tr key={i} data-current={r===currentDist}>
     <td>{symbol(r.distributor)}</td>
     <td>{symbol(r.sign,SIGN_CN[r.sign]||r.sign)}</td>
     <td>{fmtDistYears(r.startYears)}</td><td>{fmtDistYears(r.years)}</td>
     <td>{r.startDate||'-'}</td><td>{r.endDate||'-'}</td><td>{details(r)}</td>
    </tr>)}</tbody></SharedTable></div>
    {!!data.distPartners?.length&&<div className="direction-distributions-card"><h4>伙伴星期</h4>
     <SharedTable density="compact" containerProps={{"className":"table-responsive direction-distributions-table"}} className="horosa-pd-pixel-table" aria-label="界推运伙伴星期"><thead><tr><th>伙伴星</th><th>相位点</th><th>起始岁</th><th>时长(年)</th><th>起</th><th>止</th></tr></thead>
      <tbody>{data.distPartners.map((p,i)=><tr key={i} data-current={p===currentPartner}><td>{symbol(p.planet)}</td>
       <td>{partnerAspectText(p.aspect,p.side)}（{Number(p.lon).toFixed(2)}°）</td>
       <td>{fmtDistYears(p.startYears)}</td><td>{fmtDistYears(p.years)}</td><td>{p.startDate||'-'}</td><td>{p.endDate||'-'}</td></tr>)}</tbody></SharedTable>
    </div>}
    <p className="direction-distributions-note">{data.distSettings?`${distSettingsLine(data.distSettings)}；${distReleaserLabel(data.distSettings.distReleaser)}黄经 ${Number(data.distSettings.releaserLon).toFixed(2)}°。底色行 = 今日所在期。`:''}</p>
   </>;
 const mobileResults=<>
  <div className="direction-distributions-mobile-summary">
   <h3>界推运</h3><p>{distReleaserLabel(opts.distReleaser)} · {opts.distYears} 年 · {TERM_VARIANTS.find(t=>t.v===variant)?.label}</p>
  </div>
  {status}
  {data&&<section className="direction-distributions-mobile-list" aria-label="界推运分配星期">
   <h4>分配星期 <small>{data.dist.length} 期</small></h4>
   {data.dist.length===0&&<p>暂无分配星期。</p>}
   {data.dist.map((r,i)=><article className="direction-distributions-mobile-row" key={i} data-current={r===currentDist}>
    <div className="direction-distributions-mobile-row-heading">
     <strong>{symbol(r.distributor)}</strong><span>{symbol(r.sign,SIGN_CN[r.sign]||r.sign)}</span>
     {r===currentDist&&<span className="direction-distributions-current">当前</span>}
    </div>
    <p>起始 {fmtDistYears(r.startYears)} 岁 · 时长 {fmtDistYears(r.years)} 年</p>
    <dl><SharedKeyValueRow as="div" label={<>起</>} value={<>{r.startDate||'-'}</>} /><SharedKeyValueRow as="div" label={<>止</>} value={<>{r.endDate||'-'}</>} /></dl>
    <p>期内伙伴星：{details(r)}</p>
   </article>)}
   {data.distSettings&&<p className="direction-distributions-note">{distSettingsLine(data.distSettings)}；{distReleaserLabel(data.distSettings.distReleaser)}黄经 {Number(data.distSettings.releaserLon).toFixed(2)}°。</p>}
  </section>}
 </>;
 const mobilePartners=<section className="direction-distributions-mobile-list" aria-label="界推运伙伴星期列表">
  {!data?.distPartners?.length&&<p>暂无伙伴星期。</p>}
  {data?.distPartners?.map((p,i)=><article className="direction-distributions-mobile-row" key={i} data-current={p===currentPartner}>
   <div className="direction-distributions-mobile-row-heading"><strong>{symbol(p.planet)}</strong>
    {p===currentPartner&&<span className="direction-distributions-current">当前</span>}</div>
   <p>{partnerAspectText(p.aspect,p.side)}（{Number(p.lon).toFixed(2)}°）</p>
   <p>起始 {fmtDistYears(p.startYears)} 岁 · 时长 {fmtDistYears(p.years)} 年</p>
   <dl><SharedKeyValueRow as="div" label={<>起</>} value={<>{p.startDate||'-'}</>} /><SharedKeyValueRow as="div" label={<>止</>} value={<>{p.endDate||'-'}</>} /></dl>
  </article>)}
 </section>;
 return <ResponsiveWorkbench loadingSkeleton={{ layout: "table" }} initialLoading={valid&&!custom.error&&!data&&!error} title="界推运" workspaceLabel="界推运"
  className="technique-sub-panel direction-distributions" overlayClassName="direction-distributions-mobile-overlay"
  settings={settingsPanel} stage={mobileResults} details={mobilePartners} detailsLabel="伙伴星期" showDetails={!!data}
  desktopContent={<>{settingsPanel}{status}{desktopResults}</>}/>;
}
