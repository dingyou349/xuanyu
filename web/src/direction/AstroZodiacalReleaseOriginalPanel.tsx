import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Button as ShadcnButton } from "@/components/ui/button";
import {ResultFeedback} from '../components/shared/ResultFeedback';
import './ZodiacalReleaseV3132.css';
import {useEffect,useMemo,useState,type KeyboardEvent} from 'react';
import {buildZrL1List,buildZRAISnapshot,markZRSpecialFlags,nativeZrLevelCaller,nodeLine,
 resolveSelectedNodes,ZR_AI_MODES,ZR_BASE_POINTS,ZR_DEFAULT_OPTS,ZR_TOTAL_DAYS,zrNatalContext} from '../ai/original/predictive/zrSnapshot';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {calculateChartNative} from '../platform/tauriBridge';
import {AstroWheel} from '../renderers/AstroWheel';
import {XQSelect} from '../components/xq-ui/XQSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {useCompactViewport} from '../pages/home/useCompactViewport';
import {buildVerifiedAstroRadix} from '../renderers/astroOriginalRadixParams';
import {DISPLAY_ANGULAR_TRIAD,DISPLAY_ASPECTS,DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,DISPLAY_OUTER_ASPECTS,
 DISPLAY_SIGN_RULERS,DISPLAY_SU27,DISPLAY_SU28_TEXT,DISPLAY_TRIPLICITY,showChartDegrees,updateChartDisplay} from '../renderers/astroSettings/chartDisplayStore';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {ReturnMobilePositions} from './ReturnMobilePositions';
import {zrChartObjFrom} from './ZodiacalReleaseAiSnapshot';
// @ts-expect-error source glyph and label maps
import {AstroMsg,AstroTxtMsg} from '../renderers/astroClassical/astroText';

type ZrNode={sign:string;date:string;days:number;level:number;truncated?:boolean;isLB?:boolean;sublevel?:ZrNode[]};
type Result={requestKey:string;dataKey:string;natalKey:string;rows:ZrNode[];busy:boolean;error:string};
const SIGNS=ZR_BASE_POINTS.slice(-12);
const RELEASE_DEPTHS=[0,1,2,3].map(value=>({value,label:value===0?'L1':`L1–L${value+1}`}));
const label=(id:string)=>AstroTxtMsg[id]||id;
function validStandalonePeriods(rows:unknown,sign:string):rows is ZrNode[]{
 if(!Array.isArray(rows)||rows.length===0||rows.length>SIGNS.length)return false;
 const start=SIGNS.indexOf(sign);
 if(start<0)return false;
 return rows.every((row,index)=>row?.sign===SIGNS[(start+index)%SIGNS.length]&&row.level===1&&
  typeof row.date==='string'&&row.date.length>0&&Number.isFinite(row.days)&&row.days>0)&&
  rows.reduce((days,row)=>days+row.days,0)>=ZR_TOTAL_DAYS;
}
const findPointSign=(natal:ReturnType<typeof zrChartObjFrom>,id:string)=>{
 if(SIGNS.includes(id))return id;
 const objects=[...(Array.isArray(natal.chart.objects)?natal.chart.objects:[]),
  ...(Array.isArray(natal.lots)?natal.lots:[]),...(Array.isArray(natal.chart.angles)?natal.chart.angles:[])];
 const point=objects.find((p:any)=>p?.id===id);
 if(SIGNS.includes(point?.sign))return point.sign;
 if(typeof point?.lon==='number'&&Number.isFinite(point.lon))return SIGNS[Math.floor((((point.lon%360)+360)%360)/30)];
 return null;
};

/** Reference zodiacal releasing: a whole-sign wheel, full four-level tree and independent AI selection. */
export function AstroZodiacalReleaseOriginalPanel({chart,chartParams,sourceValid=true,active=true,standalone=false}:{
 chart?:any;chartParams?:Record<string,unknown>;sourceValid?:boolean;active?:boolean;standalone?:boolean;
}){
 const phone=useCompactViewport('(max-width: 767px)');
 const verified=useMemo(()=>buildVerifiedAstroRadix(chart,chartParams),[chart,chartParams]);
 const snapshotSource=useMemo(()=>chart?sourceSignature(chart):'', [chart]);
 // The independent calculation carries birth parameters and the release
 // tree. Its whole-sign wheel has to be calculated from those parameters.
 const wheelInputs=verified.params;
 const canCalculateWheel=standalone
  ? Boolean(wheelInputs.date&&wheelInputs.time&&wheelInputs.zone&&wheelInputs.lat!=null&&wheelInputs.lon!=null)
  : verified.hasBirth;
 const wsKey=canCalculateWheel?JSON.stringify([wheelInputs,snapshotSource]):'';
 const [whole,setWhole]=useState<{key:string;chart:any}|null>(null);
 const [wheelRetry,setWheelRetry]=useState(0);
 const wholeChart=whole?.key===wsKey?whole.chart:null;
 const natalSource=standalone&&wholeChart?wholeChart:chart;
 const natal=useMemo(()=>zrChartObjFrom(natalSource),[natalSource]);
 const natalCoords=useMemo(()=>buildVerifiedAstroRadix(natal).params,[natal]);
 const context=useMemo(()=>zrNatalContext(natal),[natal]);
 const submittedPoint=chart?.params?.options?.startSign;
 const submittedSign=SIGNS.includes(submittedPoint)?submittedPoint:'Aries';
 const submittedDepth=Number(chart?.params?.options?.stopLevelIdx??3);
 const savedDepth=RELEASE_DEPTHS.some(option=>option.value===submittedDepth)?submittedDepth:3;
 const [basePoint,setBasePoint]=useState<string>(standalone?submittedSign:ZR_DEFAULT_OPTS.basePoint);
 const [depth,setDepth]=useState(savedDepth);
 const [mode,setMode]=useState<string>(ZR_DEFAULT_OPTS.aiMode);
 const [aiL1Idx,setAiL1Idx]=useState(0),[aiL2Idx,setAiL2Idx]=useState(0),[aiL3Idx,setAiL3Idx]=useState(0);
 const [selection,setSelection]=useState<{dataKey:string;path:string}|null>(null);
 const [periodsOpen,setPeriodsOpen]=useState(false);
 const [expanded,setExpanded]=useState<Set<string>>(()=>new Set());
 const [result,setResult]=useState<Result|null>(null),[retry,setRetry]=useState(0);
 const display=useAstroChartDisplay();
 const startSign=useMemo(()=>findPointSign(natal,basePoint),[natal,basePoint]);
 const key=startSign?(standalone?JSON.stringify([snapshotSource,startSign,basePoint,depth]):
  context?JSON.stringify([context.jd,context.zone,startSign,basePoint,natal.params,snapshotSource]):''):'';
 // A changed technique setting may keep the old table visible, but a different
 // birth time or place must never expose the previous person's periods.
 const p=natal.params||{};
 const calculationId=typeof chart?.calculationId==='string'?chart.calculationId:'';
 const natalKey=standalone?snapshotSource:context?JSON.stringify([context.jd,context.zone,p.birth||[p.date,p.time],p.ad,natalCoords.lon,natalCoords.lat,calculationId]):'';
 const seed=chart?.result?.zr;
 const submitted=standalone&&startSign===submittedSign&&depth===savedDepth&&validStandalonePeriods(seed,submittedSign)?seed:null;
 const current=sourceValid&&key&&natalKey?(submitted?
  {requestKey:key,dataKey:key,natalKey,rows:submitted,busy:false,error:''}:result?.natalKey===natalKey?result:null):null;
 const updating=Boolean(key&&(!current||current.requestKey!==key||current.busy));
 const list=current?.rows||[];
 const initialLoading=updating&&!list.length&&!current?.error;
 const annotated=useMemo(()=>markZRSpecialFlags(list,-1) as ZrNode[],[list]);
 const selectedKey=selection?.dataKey===key&&current?.dataKey===key?selection.path:'';
 const selectedPath=useMemo(()=>{
  if(!selectedKey)return [];
  let rows=annotated;
  const nodes:ZrNode[]=[];
  for(const index of selectedKey.split('-').slice(1)){
   const node=rows[Number(index)];
   if(!node)return [];
   nodes.push(node);
   rows=node.sublevel||[];
  }
  return nodes;
 },[annotated,selectedKey]);
 const selectedSign=selectedPath.at(-1)?.sign??null;
 const selected=resolveSelectedNodes(annotated,{aiMode:mode,aiL1Idx,aiL2Idx,aiL3Idx});
 const params=useMemo(()=>{
  const p=natal.params||{},parts=String(p.birth||'').split(' ');
  return {...p,date:p.date||parts[0],time:p.time||parts[1],startSign,stopLevelIdx:standalone?depth:3};
 },[natal,startSign,standalone,depth]);
 useEffect(()=>{
  // Paths are indexes into a particular result; never reuse them for a new
  // birth chart, base point or calculation settings.
  setSelection(null);setExpanded(new Set());setAiL1Idx(0);setAiL2Idx(0);setAiL3Idx(0);
 },[key]);
 useEffect(()=>{
  let gone=false;
  if(!sourceValid||!wsKey)return()=>{gone=true;};
  calculateChartNative<any>({kind:'astrology',name:'黄道星释整宫盘',fullAstrology:true,
   params:{...verified.params,hsys:0}}).then(value=>{if(!gone)setWhole({key:wsKey,chart:value});})
   .catch(()=>{if(!gone)setWhole({key:wsKey,chart:null});});
  return()=>{gone=true;};
 },[sourceValid,wsKey,wheelRetry]);
 useEffect(()=>{
  let gone=false;
  if(!sourceValid||!key||!natalKey||!startSign||submitted||(!standalone&&!context))return;
  setResult(previous=>previous?.natalKey===natalKey
   ?{...previous,requestKey:key,busy:true,error:''}
   :{requestKey:key,dataKey:'',natalKey,rows:[],busy:true,error:''});
  const native=nativeZrLevelCaller();
  const call=async(args:Parameters<typeof native>[0])=>{
   if(gone)throw Error('request superseded');
   const value=await native(args);
   if(gone)throw Error('request superseded');
   return value;
  };
  (async()=>{
   try{
    if(standalone){
     const response=await calculateChartNative<{result?:{zr?:unknown}}>({kind:'zodiacalrelease',name:chart.name,
      params:{...chart.params,options:{...chart.params.options,startSign,stopLevelIdx:depth}}});
     if(gone)return;
     const rows=response.result?.zr;
     if(!validStandalonePeriods(rows,startSign))throw Error('本地计算没有返回完整的黄道星释运期。');
     setResult({requestKey:key,dataKey:key,natalKey,rows,busy:false,error:''});
     return;
    }
    if(!context)return;
    const quick=await buildZrL1List(call,{sign:startSign,jd:context.jd,zone:context.zone,stopLevelIdx:0});
    if(gone)return;
    setResult({requestKey:key,dataKey:key,natalKey,rows:quick,busy:true,error:''});
    const deep=await buildZrL1List(call,{sign:startSign,jd:context.jd,zone:context.zone,stopLevelIdx:3});
    if(!gone)setResult({requestKey:key,dataKey:key,natalKey,rows:deep,busy:false,error:''});
   }catch(error){
    const message=(error instanceof Error?error.message:String(error??'')).trim()||'黄道星释计算失败';
    if(!gone)setResult(previous=>previous?.requestKey===key&&previous.natalKey===natalKey
     ?{...previous,busy:false,error:message}:previous);
   }
  })();
  return()=>{gone=true;};
 },[sourceValid,key,retry,submitted]);
 useEffect(()=>{
  // A stale visible table is never exported under the newly selected base.
  const depthReady=mode==='l1_all'||(!current?.busy&&!current?.error);
  if(!sourceValid||!context||!list.length||current?.dataKey!==key||!snapshotSource||!depthReady){
   invalidateTechniqueSnapshot('zodialrelease',snapshotSource);
   return;
  }
  const save=()=>{
   const text=buildZRAISnapshot(natal,params,basePoint,list,{aiMode:mode,
    aiL1Idx:selected.l1Idx,aiL2Idx:selected.l2Idx,aiL3Idx:selected.l3Idx});
   const saved=saveTechniqueSnapshot('zodialrelease',text,{tab:'zodialrelease',mode,basePoint,
    l1:selected.l1Idx,l2:selected.l2Idx,l3:selected.l3Idx,sourceSignature:snapshotSource});
   return saved?text:'';
  };
  save();
  const refresh=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.module==='zodialrelease')detail.snapshotText=save();};
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[sourceValid,context,list,natal,params,basePoint,mode,selected.l1Idx,selected.l2Idx,selected.l3Idx,current?.dataKey,current?.busy,current?.error,key,snapshotSource]);
 const wheel=wholeChart??chart;
 const raw=wheel?.result?.chart||wheel?.chart;
 const hasWheel=Array.isArray(raw?.objects)&&raw.objects.some((p:any)=>typeof p?.lon==='number'&&Number.isFinite(p.lon))&&
  Array.isArray(raw?.houses)&&raw.houses.length>=12&&raw.houses.every((h:any)=>typeof h?.lon==='number'&&Number.isFinite(h.lon));
 const settings={referencePalette:true,showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,
  showCuspDegrees:display.flags.includes(32),referenceAngleLines:display.flags.includes(1)&&display.flags.includes(128),
  showBounds:display.flags.includes(1024),boundsColorWithSign:display.flags.includes(16),
  referencePointStyle:{colorWithSign:display.flags.includes(16),textForward:display.flags.includes(256)},
  zodiacBand:true,zodiacHighlightSign:selectedSign,zodiacBandRulers:display.flags.includes(DISPLAY_SIGN_RULERS),
  zodiacBandTriplicity:display.flags.includes(DISPLAY_TRIPLICITY),
  outerDegreeTicks:display.flags.includes(2048),innerDegreeTicks:display.flags.includes(1)&&display.flags.includes(4096),
  showDegrees:showChartDegrees(display.flags),showSu27:display.flags.includes(DISPLAY_SU27),
  showSu28Text:display.flags.includes(DISPLAY_SU28_TEXT),showAngularTriad:display.flags.includes(DISPLAY_ANGULAR_TRIAD),
  showCenterHours:display.flags.includes(DISPLAY_CENTER_HOURS),showCenterRamc:display.flags.includes(DISPLAY_CENTER_RAMC),
  showAspectLines:display.flags.includes(DISPLAY_ASPECTS),referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},
  visibleStars:display.planets,visibleLots:display.lots};
 const toggle=(path:string)=>setExpanded(previous=>{const next=new Set(previous);if(next.has(path))next.delete(path);else next.add(path);return next;});
 const navigateTree=(event:KeyboardEvent<HTMLUListElement>)=>{
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
  const target=event.target;
  if(!(target instanceof HTMLElement)||!target.matches('.zr-node,.zr-toggle'))return;
  const item=target.closest<HTMLLIElement>('li[role="treeitem"]');
  if(!item||!event.currentTarget.contains(item))return;
  const focus=(row:HTMLLIElement|null|undefined)=>row?.querySelector<HTMLButtonElement>(':scope > .zr-row > .zr-node')?.focus();
  const toggleButton=item.querySelector<HTMLButtonElement>(':scope > .zr-row > .zr-toggle');
  if(event.key==='ArrowUp'||event.key==='ArrowDown'){
   const visible=Array.from(event.currentTarget.querySelectorAll<HTMLLIElement>('li[role="treeitem"]'));
   const index=visible.indexOf(item),offset=event.key==='ArrowUp'?-1:1;
   if(index>=0&&visible.length)focus(visible[(index+offset+visible.length)%visible.length]);
  }else if(event.key==='ArrowRight'){
   if(toggleButton&&item.getAttribute('aria-expanded')==='false')toggleButton.click();
   else focus(item.querySelector<HTMLLIElement>(':scope > ul > li[role="treeitem"]'));
  }else if(toggleButton&&item.getAttribute('aria-expanded')==='true')toggleButton.click();
  else focus(item.parentElement?.closest<HTMLLIElement>('li[role="treeitem"]'));
  event.preventDefault();
 };
 const renderRows=(rows:ZrNode[],parent='zr',level=1,parentSign?:string)=><ul role={level===1?'tree':'group'} aria-label={level===1?'黄道星释运期':undefined} onKeyDown={level===1?navigateTree:undefined}>
  {rows.map((node,index)=>{
   const path=`${parent}-${index}`,children=node.sublevel||[],open=expanded.has(path);
   const signIndex=SIGNS.indexOf(node.sign),parentIndex=parentSign?SIGNS.indexOf(parentSign):-1;
   const colored=level===1||(signIndex>=0&&parentIndex>=0&&(signIndex+6)%12===parentIndex);
   return <li key={path} role="treeitem" aria-level={level} aria-expanded={children.length?open:undefined}
    aria-selected={selectedKey===path} data-zr-level={node.level} data-zr-sign={node.sign}>
    <div className={`zr-row zr-level-${node.level}${node.isLB?' is-lb':''}${selectedKey===path?' is-selected':''}`}>
     {children.length?<ShadcnButton unstyled type="button" className="zr-toggle" aria-label={`${open?'收起':'展开'} 第${level}层 第${index+1}段`}
      onClick={()=>toggle(path)}><svg className={open?'is-open':''} viewBox="0 0 1024 1024" aria-hidden="true"><path d="M840.4 300H183.6c-19.7 0-30.7 20.8-18.5 35l328.4 380.8c9.4 10.9 27.5 10.9 37 0L858.9 335c12.2-14.2 1.2-35-18.5-35z"/></svg></ShadcnButton>:<span className="zr-toggle-space"/>}
     <ShadcnButton unstyled type="button" className="zr-node" disabled={current?.dataKey!==key}
      aria-label={`选择 L${node.level} ${label(node.sign)} ${node.date}${node.isLB?' LB':''}${node.truncated?' 已截断':''}`}
      onClick={()=>{setSelection({dataKey:key,path});if(phone)setPeriodsOpen(false);}}>
      <span className={`zr-node-label${colored?' is-colored':''}`}>
       <span>L{node.level}{'\u00a0'}</span><span className="zr-glyph" aria-hidden="true">{AstroMsg[node.sign]||node.sign}{'\u00a0'}</span>
       {phone&&<span className="zr-sign-name" aria-hidden="true">{label(node.sign)}{'\u00a0'}</span>}
       <span>{node.date}{phone?' 起':'\u00a0'}</span>{node.isLB&&<span className="zr-flag"> LB</span>}{node.truncated&&<span className="zr-truncated" title="该子期超出所属上级期，已按上级期讫日截断">（截）</span>}
      </span>
     </ShadcnButton>
    </div>
    {open&&children.length>0&&renderRows(children,path,level+1,node.sign)}
   </li>;
  })}
 </ul>;
 const selectLevel=(level:number,items:ZrNode[],value:number,change:(v:number)=>void)=><div className="zr-select">
  <span>L{level}选择</span>
  <XQSelect ariaLabel={`黄道星释 AI L${level} 选择`} value={value} onChange={change}
   options={items.map((node,index)=>({value:index,label:`L${level}-${index+1} ${nodeLine(node)}`}))}/>
  {items[value]&&<span className="zr-selected-label" aria-hidden="true">{`L${level}-${value+1} ${nodeLine(items[value])}`}</span>}
 </div>;
 const choosePoint=(point:string)=>{setBasePoint(point);setExpanded(new Set());setSelection(null);setAiL1Idx(0);setAiL2Idx(0);setAiL3Idx(0);};
 const feedback=<>
   {!context&&!standalone?<p role="status">缺少真实本命盘儒略日或时区，请先排盘。</p>:
    !startSign?<p role="status">{standalone&&wsKey&&whole?.key!==wsKey?'正在准备本命基点…':`本命盘缺少${label(basePoint)}的位置，无法从该点起运。`}</p>:
    !list.length&&updating?<p role="status">正在计算黄道星释…</p>:null}
   {updating&&list.length>0&&<p role="status">{current?.dataKey===key?'正在加载更深层运期…':'正在更新运期，暂显示上次结果，暂不可选择…'}</p>}
   {current?.requestKey===key&&current.error&&<div role="alert">{current.dataKey!==key&&list.length>0?'上次结果未更新：':''}{current.error} <ShadcnButton unstyled type="button" onClick={()=>setRetry(n=>n+1)}>重试计算</ShadcnButton></div>}
  </>;
 const stage=<div className="zr-wheel">
   {phone&&<div aria-live="polite">{selectedPath.length>0&&<section className="zr-mobile-selection" aria-label="已选运期路径">
    <div className="zr-mobile-selection-heading"><strong>已选运期</strong><span>基点：{label(basePoint)}</span></div>
    <ol>{selectedPath.map((node,index)=><li key={index}><strong>L{node.level}</strong>{' '}{label(node.sign)}{' '}<time>{node.date}</time></li>)}</ol>
    <small>日期为起始日 · 盘面高亮末级星座</small>
   </section>}</div>}
   {hasWheel?<><div className="zr-chart" aria-label="黄道星释整宫盘"><AstroWheel chartData={wheel} settings={settings}
    onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)}/></div>
    <ReturnMobilePositions view="nautalchart" natal={wheel} returned={null} second={null} returnInside={false}
     showPlanets={settings.showPlanets} showDegrees={settings.showDegrees} showSu28Text={settings.showSu28Text}
     planets={display.planets} lots={display.lots}/></>:standalone&&wsKey&&whole?.key!==wsKey?
      <TechniqueSkeleton layout="wheel" scope="stage" label="整宫盘" action="计算" />:
      <ResultFeedback compact empty="缺少完整星体或宫位资料，无法显示星盘。" action={standalone&&wsKey&&
       <ShadcnButton variant="outline" size="sm" type="button" onClick={()=>{setWhole(null);setWheelRetry(n=>n+1);}}>重试整宫盘</ShadcnButton>} />}
   {phone&&feedback}
  </div>;
 const controls=<section data-workbench-settings="" className="zr-side-controls" aria-label="黄道星释参数区">
  <div className="zr-side-heading">
   <h2>黄道星释</h2>
   <span><span>基于{label(basePoint)}推运</span> · 整宫盘</span>
   <details><summary>口径说明</summary>
    <p>自基点所在星座起，按各座小年依次释放；L1 为大段，其下逐层细分。点选运期后，盘面高亮本座及其四、七、十座。</p>
   </details>
  </div>
  <div className="zr-settings">
   <h3>推运基点</h3>
   <div className="zr-select zr-point-select">
    <XQSelect ariaLabel="黄道星释推运基点" value={basePoint} onChange={choosePoint} groups={[
     {header:'福点 / 行星 / 四轴',options:ZR_BASE_POINTS.slice(0,11).map(point=>({value:point,label:label(point)}))},
     {header:'十二星座',options:SIGNS.map(point=>({value:point,label:label(point)}))},
    ]}/>
   </div>
   {standalone&&<div className="zr-select"><span>释放层级</span>
    <XQSelect ariaLabel="黄道星释释放层级" value={depth} options={RELEASE_DEPTHS} onChange={setDepth}/>
   </div>}
   <h3>AI输出选择</h3>
   <div className="zr-select"><span>输出范围</span>
    <XQSelect ariaLabel="黄道星释 AI 输出范围" value={mode} options={ZR_AI_MODES} onChange={value=>{
     setMode(value);setAiL1Idx(0);setAiL2Idx(0);setAiL3Idx(0);}}/>
    {mode!=='l1_all'&&<span className="zr-selected-label" aria-hidden="true">{ZR_AI_MODES.find(option=>option.value===mode)?.label}</span>}</div>
   {mode!=='l1_all'&&selectLevel(1,selected.l1List,selected.l1Idx,value=>{setAiL1Idx(value);setAiL2Idx(0);setAiL3Idx(0);})}
   {(mode==='l3_in_l2'||mode==='l4_in_l3')&&selectLevel(2,selected.l2List,selected.l2Idx,value=>{setAiL2Idx(value);setAiL3Idx(0);})}
   {mode==='l4_in_l3'&&selectLevel(3,selected.l3List,selected.l3Idx,setAiL3Idx)}
  </div>
  </section>;
 const periods=<section className="zr-periods" aria-label="黄道星释运期区">
   <h3>星释期 <small>点一段 = {phone?'盘面':'左图'}高亮该座 · 点箭头展开下一层</small></h3>
   {list.length>0&&<div className="zr-tree">{renderRows(annotated)}</div>}
   {feedback}
  </section>;
 return <div hidden={!sourceValid} data-zr-current={current?.dataKey===key&&!current.busy&&!current.error?true:undefined}><ResponsiveWorkbench loadingSkeleton={{ layout: "wheel" }} initialLoading={initialLoading} desktopColumns="chart-side" title="黄道星释" detailsLabel="运期" workspaceLabel="黄道星释"
  className="technique-sub-panel zr-panel zr-v3132" overlayClassName="zr-v3132 zr-mobile-overlay"
  stage={stage} settings={controls} details={periods} active={sourceValid&&active}
  desktopContent={<>{initialLoading?<TechniqueSkeleton layout="wheel" scope="stage" label="黄道星释" action="计算" />:stage}<aside className="zr-side" aria-label="黄道星释设置与运期">{controls}{periods}</aside></>}
  detailsOpen={periodsOpen} onDetailsOpenChange={setPeriodsOpen}/></div>;
}
