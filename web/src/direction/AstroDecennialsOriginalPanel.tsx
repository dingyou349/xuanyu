import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useState} from 'react';
import {buildDecennialTimeline,DECENNIAL_START_MODE_SECT_LIGHT,DECENNIAL_ORDER_ZODIACAL,
 DECENNIAL_TRADITIONAL_PLANETS,getDecennialDisplayText,getDecennialNominalHint,
 getDecennialPlanetLongName,getDecennialPlanetShortName} from './decennialsOriginalSource';
import {DECENNIALS_START_MODES,DECENNIALS_ORDER_TYPES,DECENNIALS_DAY_METHODS,DECENNIALS_CALENDAR_TYPES,
 DECENNIALS_AI_MODES,buildDecennialsSnapshotText} from '../ai/original/predictive/decennialsSnapshot';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {AstroWheel} from '../renderers/AstroWheel';
import {XQSelect} from '../components/xq-ui/XQSelect';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,DISPLAY_SU27,DISPLAY_SU28_TEXT,DISPLAY_ANGULAR_TRIAD,
 DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,showChartDegrees,updateChartDisplay} from '../renderers/astroSettings/chartDisplayStore';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {ReturnMobilePositions} from './ReturnMobilePositions';
import {useWheelArt,writeWheelArt} from '../renderers/astroSettings/wheelArtStore';
import {SIGNS} from './astroClassicalTimeLordsOriginal';
import {loadDecennialSettings,saveDecennialSetting,type DecennialOptions} from './decennialsSettings';
import './DecennialsV3132.css';
// @ts-expect-error reference JavaScript glyph map
import {AstroMsg} from '../renderers/astroClassical/astroText';

type Node={key:string;level:number;planet:string;date:string;nominal:string;active:boolean;sublevel:Node[]};
const numeric=(v:unknown)=>v!==undefined&&v!==null&&String(v).trim()!==''&&Number.isFinite(Number(v));
const safeIndex=(value:number,rows:Node[])=>Math.max(0,Math.min(value,Math.max(0,rows.length-1)));
const nodeLine=(node:Node,calendar:string)=>{
 const hint=getDecennialNominalHint(node,calendar);
 return `${getDecennialPlanetLongName(node.planet)}-${node.date||getDecennialDisplayText(node,calendar)}${hint?`（名义：${hint}）`:''}${node.active?'-当前':''}`;
};

/** Reference four-level tree, independently configurable AI output and persisted calculation settings. */
export function AstroDecennialsOriginalPanel({chart,chartParams}:{chart?:any;chartParams?:Record<string,unknown>}){
 const natal=useMemo<{params:Record<string,any>;chart:Record<string,any>}>(()=>{
  const source=natalChatObjFrom(chart);
  const params=Object.keys(source.params).length?source.params:(chartParams||{});
  const raw=Array.isArray(source.chart.objects)?source.chart.objects:[];
  const objects=raw.map((item:any)=>{
   if(!DECENNIAL_TRADITIONAL_PLANETS.includes(item?.id)||numeric(item.lon))return item;
   const index=SIGNS.indexOf(item.sign);
   const lon=index>=0&&numeric(item.signlon)&&Number(item.signlon)>=0&&Number(item.signlon)<30?
    index*30+Number(item.signlon):undefined;
   return {...item,lon};
  });
  return {params,chart:{...source.chart,objects}};
 },[chart,chartParams]);
 const [settings,setSettings]=useState<DecennialOptions>(loadDecennialSettings);
 const [aiMode,setAiMode]=useState('l1_all');
 const [aiL1Idx,setAiL1Idx]=useState(0),[aiL2Idx,setAiL2Idx]=useState(0),[aiL3Idx,setAiL3Idx]=useState(0);
 const [expanded,setExpanded]=useState<Set<string>>(()=>new Set());
 const meaning=useAstroMeaningTooltip(),{close}=meaning;
 const display=useAstroChartDisplay();
 const wheelArt=useWheelArt();
 const hasChart=Boolean(chart&&(chart.result?.chart||chart.chart));
 const hasBirth=Boolean(natal.params.birth||natal.params.date);
 const hasSect=typeof natal.chart.isDiurnal==='boolean';
 const canCalculate=hasChart&&hasBirth&&(settings.startMode!==DECENNIAL_START_MODE_SECT_LIGHT||hasSect);
 const hasPositions=DECENNIAL_TRADITIONAL_PLANETS.every((id:string)=>natal.chart.objects.some((o:any)=>o?.id===id&&numeric(o.lon)));
 const data=useMemo(()=>canCalculate?buildDecennialTimeline(natal,settings):null,[natal,settings,canCalculate]);
 const list:Node[]=data?.list||[];
 const l1=safeIndex(aiL1Idx,list),l2Rows=list[l1]?.sublevel||[],l2=safeIndex(aiL2Idx,l2Rows),
  l3Rows=l2Rows[l2]?.sublevel||[],l3=safeIndex(aiL3Idx,l3Rows);
 useEffect(()=>{setExpanded(new Set(list.map(node=>node.key)));close();},[data,close]);
 useEffect(()=>{
  if(!data?.list?.length){invalidateTechniqueSnapshot('decennials',sourceSignature(chart));return;}
  const save=()=>{
   const content=buildDecennialsSnapshotText(natal,{...settings,aiMode,aiL1Idx:l1,aiL2Idx:l2,aiL3Idx:l3});
   const saved=saveTechniqueSnapshot('decennials',content,{tab:'decennials',...settings,mode:aiMode,l1,l2,l3,sourceSignature:sourceSignature(chart)});
   return saved?content:'';
  };
  save();
  const refresh=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.module==='decennials')detail.snapshotText=save();};
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[natal,settings,aiMode,l1,l2,l3,data]);
 function change(field:keyof DecennialOptions,value:string){
  saveDecennialSetting(field,value);setSettings(previous=>({...previous,[field]:value}));
  if(field!=='calendarType'){setAiL1Idx(0);setAiL2Idx(0);setAiL3Idx(0);}
 }
 function toggle(key:string){setExpanded(previous=>{const next=new Set(previous);if(next.has(key))next.delete(key);else next.add(key);return next;});}
 const rows=(nodes:Node[],nested=false)=><ul role={nested?'group':'tree'} aria-label={nested?undefined:'十年大运运期'}>
  {nodes.map((node,index)=>{
   const open=expanded.has(node.key),hasChildren=node.sublevel.length>0,name=meaningLabel(node.planet);
   const hint=getDecennialNominalHint(node,settings.calendarType);
   return <li role="treeitem" aria-expanded={hasChildren?open:undefined} data-decennial-level={node.level}
    data-decennial-planet={node.planet} data-active={node.active?'true':'false'} key={node.key}>
    <div className={`decennials-row decennials-level-${node.level}${node.active?' is-active':''}`}>
     {hasChildren?<ShadcnButton unstyled className="decennials-toggle" type="button" aria-expanded={open}
      aria-label={`${open?'收起':'展开'} 第${node.level}层 第${index+1}段 ${name}`} onClick={()=>toggle(node.key)}>{open?'▾':'▸'}</ShadcnButton>:<span className="decennials-toggle-space"/>}
     <div className="decennials-node"><div><span>L{node.level} </span><span className="decennials-glyph" role="img" aria-label={name}
       {...meaning.trigger<HTMLSpanElement>(bodyMeaning(node.planet),name)}><span aria-hidden="true">{AstroMsg[node.planet]||node.planet}</span></span>
       {' '}{getDecennialPlanetShortName(node.planet)}{node.active?' 当前':''} <span>{node.date||getDecennialDisplayText(node,settings.calendarType)}</span></div>
      {hint&&<div className="decennials-nominal">名义：{hint}</div>}
     </div>
    </div>
    {open&&hasChildren&&rows(node.sublevel,true)}
   </li>;
  })}
 </ul>;
 const objects=natal.chart.objects,houses=Array.isArray(natal.chart.houses)?natal.chart.houses:[];
 const hasWheel=objects.some((o:any)=>typeof o?.lon==='number'&&Number.isFinite(o.lon))&&houses.length>=12&&houses.every((h:any)=>typeof h?.lon==='number'&&Number.isFinite(h.lon));
 const wheel=chart?.result?.chart?chart:{...chart,params:natal.params,result:{...chart?.result,chart:natal.chart,lots:chart?.lots}};
 const chartSettings={wheelStyle:wheelArt,referencePalette:wheelArt!=='classic',showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,
  showCuspDegrees:display.flags.includes(32),referenceAngleLines:display.flags.includes(1)&&display.flags.includes(128),
  showBounds:display.flags.includes(1024),boundsColorWithSign:display.flags.includes(16),
  referencePointStyle:{colorWithSign:display.flags.includes(16),textForward:display.flags.includes(256)},
  outerDegreeTicks:display.flags.includes(2048),innerDegreeTicks:display.flags.includes(1)&&display.flags.includes(4096),
  showDegrees:showChartDegrees(display.flags),showSu27:display.flags.includes(DISPLAY_SU27),
  showSu28Text:display.flags.includes(DISPLAY_SU28_TEXT),showAngularTriad:display.flags.includes(DISPLAY_ANGULAR_TRIAD),
  showCenterHours:display.flags.includes(DISPLAY_CENTER_HOURS),showCenterRamc:display.flags.includes(DISPLAY_CENTER_RAMC),
  showAspectLines:display.flags.includes(DISPLAY_ASPECTS),referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},
  visibleStars:display.planets,visibleLots:display.lots};
 const selection=(level:number,items:Node[],index:number,onChange:(value:number)=>void)=><div className="decennials-select">
  <span>L{level}选择</span>
  <XQSelect ariaLabel={`十年大运 AI L${level} 选择`} value={index} onChange={onChange}
   options={items.map((item,i)=>({value:i,label:`L${level}-${i+1} ${nodeLine(item,settings.calendarType)}`}))}/>
  {items[index]&&<span className="decennials-selected-label" aria-hidden="true">{`L${level}-${index+1} ${nodeLine(items[index],settings.calendarType)}`}</span>}
 </div>;
 const stage=<div className="decennials-wheel">
   {hasWheel?<><div className="decennials-chart" aria-label="十年大运本命盘"><AstroWheel chartData={wheel} settings={chartSettings}
    onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/></div>
    <ReturnMobilePositions view="nautalchart" natal={wheel} returned={null} second={null} returnInside={false} referenceSquare={wheelArt!=='classic'}
     showPlanets={wheelArt!=='classic'||chartSettings.showPlanets} showDegrees={wheelArt!=='classic'||chartSettings.showDegrees} showSu28Text={wheelArt==='classic'&&chartSettings.showSu28Text}
     planets={display.planets} lots={display.lots}/></>:<p role="status">缺少完整本命盘星体或宫位数据，无法显示本命盘。</p>}
  </div>;
 const controls=<section data-workbench-settings="" className="decennials-side-controls" aria-label="十年大运参数区">
   <div className="decennials-side-heading">
    <h2>十年大运</h2>
    {data&&<span><span>当前实际起运：{getDecennialPlanetLongName(data.resolvedStartPlanet)}</span> · {settings.calendarType==='calendar_360'?'显示具体日期（下附文档名义区间）':`显示：${DECENNIALS_CALENDAR_TYPES.find((o:any)=>o.value===settings.calendarType)?.label}`}</span>}
    <details className="decennials-description"><summary>口径说明</summary>
     <p>自起运主星起，七星依次掌管一级运期；每段再细分至二、三、四级。默认按昼生太阳、夜生月亮起运。</p>
    </details>
   </div>
  <div className="decennials-settings">
   <h3>十年大运设置</h3>
   <div className="decennials-primary-options">
   <div className="decennials-select"><span>起运主星</span>
    <XQSelect ariaLabel="十年大运起始主星" value={settings.startMode} options={DECENNIALS_START_MODES} onChange={value=>change('startMode',value)}/></div>
   <div className="decennials-select"><span>分配次序</span>
    <XQSelect ariaLabel="十年大运主星排列" value={settings.orderType} options={DECENNIALS_ORDER_TYPES} onChange={value=>change('orderType',value)}/></div>
   </div>
   <div className="decennials-select"><span>日限体系</span>
    <XQSelect ariaLabel="十年大运日数算法" value={settings.dayMethod} options={DECENNIALS_DAY_METHODS} onChange={value=>change('dayMethod',value)}/></div>
   <div className="decennials-select"><span>时间口径</span>
    <XQSelect ariaLabel="十年大运历法长度" value={settings.calendarType} options={DECENNIALS_CALENDAR_TYPES} onChange={value=>change('calendarType',value)}/>
    {settings.calendarType==='calendar_365_25'&&<span className="decennials-selected-label" aria-hidden="true">{DECENNIALS_CALENDAR_TYPES.find((o:any)=>o.value===settings.calendarType)?.label}</span>}</div>
   <h3>AI输出选择</h3>
   <div className="decennials-select"><span>输出范围</span>
    <XQSelect ariaLabel="十年大运 AI 输出范围" value={aiMode} options={DECENNIALS_AI_MODES} onChange={value=>{setAiMode(value);setAiL1Idx(0);setAiL2Idx(0);setAiL3Idx(0);}}/>
    {aiMode!=='l1_all'&&<span className="decennials-selected-label" aria-hidden="true">{DECENNIALS_AI_MODES.find((o:any)=>o.value===aiMode)?.label}</span>}</div>
   {aiMode!=='l1_all'&&selection(1,list,l1,value=>{setAiL1Idx(value);setAiL2Idx(0);setAiL3Idx(0);})}
   {(aiMode==='l3_in_l2'||aiMode==='l4_in_l3')&&selection(2,l2Rows,l2,value=>{setAiL2Idx(value);setAiL3Idx(0);})}
   {aiMode==='l4_in_l3'&&selection(3,l3Rows,l3,setAiL3Idx)}
  </div>
  </section>;
 const periods=<section className="decennials-periods" aria-label="十年大运运期区">
   <h3>大运树 <small>基于{data?getDecennialPlanetShortName(data.resolvedStartPlanet):'—'}起运 · 点箭头展开下一层</small></h3>
   {!hasChart||!hasBirth?<p role="status">当前没有真实本命星盘及出生时间，无法推算十年大运。请先排出本命盘。</p>:
    !hasSect&&settings.startMode===DECENNIAL_START_MODE_SECT_LIGHT?<p role="status">缺少真实昼夜盘判定，无法确定得时光体。可手动选择起运主星。</p>:
    !list.length?<p role="status">出生日期或时区无效，无法计算大运。</p>:
    <>{settings.orderType===DECENNIAL_ORDER_ZODIACAL&&!hasPositions&&<p role="status">本命七行星黄经不完整：按参考算法回退迦勒底星序，请核实本命星盘。</p>}
     <div className="decennials-tree">{rows(list)}</div></>}
  </section>;
 return <><ResponsiveWorkbench desktopColumns="chart-side" title="十年大运" detailsLabel="运期" workspaceLabel="瓦伦斯十年大运四级系统"
  className="technique-sub-panel decennials-panel decennials-v3132" overlayClassName="decennials-v3132 decennials-mobile-overlay"
  stage={stage} settings={controls} details={periods}
  desktopContent={<>{stage}<aside className="decennials-side" aria-label="十年大运设置与运期">{controls}{periods}</aside></>}/>
  {meaning.tooltip}</>;
}
