import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useState} from 'react';
import {computeYearSystem129,buildYearSystem129SnapshotText,yearSystem129OptionsLine,
 YS129_START_OPTIONS,YS129_SECT_START,YS129_SECT_START_LABEL,YS129_ORDERS,YS129_YEAR_TYPES,YS129_SUB_RULES}
 from '../ai/original/astro/yearSystem129';
import {meaningLabel,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {usePlanetHouseInfo} from '../renderers/astroSettings/planetHouseInfoStore';
import {BALBILLUS_STARTS} from './balbillusSettings';
import {SIGNS} from './astroClassicalTimeLordsOriginal';
import {traditionalNatalWithPositions} from './directionPanelHelpers';
import {DirectionPlanetBadge,DirectionSelectField} from './DirectionSharedControls';
import {useDirectionSnapshotSync} from './useDirectionSnapshot';
import {loadYear129Settings,saveYear129Setting,type Year129Options} from './yearSystem129Settings';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import type {DirectionChartLike} from './directionTypes';
// @ts-expect-error reference JavaScript label maps
import {AstroTxtMsg} from '../renderers/astroClassical/astroText';

type Sub={subDirect:string;date:string;durYears:number};
type Main={mainDirect:string;startDate:string;durYears:number;subDirect:Sub[]};

/** The 3.13 source derives this two-level tree directly from the natal chart. */
export function AstroYearSystem129OriginalPanel({chart}:{chart?:DirectionChartLike}){
 const {natal,hasPositions}=useMemo(()=>traditionalNatalWithPositions(chart,BALBILLUS_STARTS,SIGNS),[chart]);
 const [opts,setOpts]=useState<Year129Options>(loadYear129Settings);
 const [expanded,setExpanded]=useState<Set<number>>(()=>new Set());
 const meaning=useAstroMeaningTooltip(),showHouse=usePlanetHouseInfo(),{close}=meaning;
 const result=useMemo(()=>hasPositions?computeYearSystem129(natal,opts):null,[natal,opts,hasPositions]);
 useEffect(()=>{setExpanded(new Set());close();},[chart,close]);
 useDirectionSnapshotSync({
  module:'yearsystem129',
  chart,
  ready:hasPositions,
  buildText:()=>buildYearSystem129SnapshotText(natal,opts),
 },[chart,natal,opts,hasPositions]);
 function change<K extends keyof Year129Options>(field:K,value:Year129Options[K]){
  saveYear129Setting(field,value);setOpts(previous=>({...previous,[field]:value}));setExpanded(new Set());close();
 }
 const planet=(id:string)=><DirectionPlanetBadge id={id} natal={natal} showHouse={showHouse} meaning={meaning}/>;
 const settings=<header data-workbench-settings="" className="balbillus-head">
   <h3>129 年系统 <small>七星小年 · 土 30 木 12 火 15 日 19 金 8 水 20 月 25</small></h3>
   <p>主限长度 = 该星小年 × 年长；七星按所选次序从起始星铺开，一轮 129 年后循环。子限从本主限星起按同一次序；点主限可展开子限。{result&&<>（当前：{yearSystem129OptionsLine(natal,opts)}）</>}</p>
   <div className="balbillus-controls">
    <DirectionSelectField label="起始星" ariaLabel="129年系统起始星" value={opts.startPlanet}
     options={YS129_START_OPTIONS.map((p:string)=>({value:p,label:p===YS129_SECT_START?YS129_SECT_START_LABEL:AstroTxtMsg[p]||p}))} onChange={value=>change('startPlanet',value as Year129Options['startPlanet'])}>
     {opts.startPlanet===YS129_SECT_START&&<span className="balbillus-choice-description balbillus-choice-description--narrow" aria-hidden="true">{YS129_SECT_START_LABEL}</span>}</DirectionSelectField>
    <DirectionSelectField label="次序" ariaLabel="129年系统次序" value={opts.order}
     options={Object.entries(YS129_ORDERS).map(([value,label])=>({value,label:String(label)}))} onChange={value=>change('order',value as Year129Options['order'])}>
     {opts.order==='chaldean'&&<span className="balbillus-choice-description balbillus-choice-description--narrow" aria-hidden="true">{String(YS129_ORDERS[opts.order])}</span>}</DirectionSelectField>
    <DirectionSelectField label="年制" ariaLabel="129年系统年制" value={opts.yearType}
     options={(Object.entries(YS129_YEAR_TYPES) as Array<[string,{label:string}]>).map(([value,v])=>({value,label:v.label}))} onChange={value=>change('yearType',value as Year129Options['yearType'])}>
     {YS129_YEAR_TYPES[opts.yearType].label.length>18&&<span className="balbillus-choice-description balbillus-choice-description--narrow" aria-hidden="true">{YS129_YEAR_TYPES[opts.yearType].label}</span>}</DirectionSelectField>
    <DirectionSelectField label="子限铺法" ariaLabel="129年系统子限铺法" value={opts.subRule}
     options={Object.entries(YS129_SUB_RULES).map(([value,label])=>({value,label:String(label)}))} onChange={value=>change('subRule',value as Year129Options['subRule'])}>
     {opts.subRule!=='equal'&&<span className="balbillus-choice-description" aria-hidden="true">{String(YS129_SUB_RULES[opts.subRule])}</span>}</DirectionSelectField>
   </div>
  </header>;
 const stage=<div className="balbillus-stage">
  <div className="balbillus-mobile-intro"><h3>129 年系统</h3><p>展开主限查看子限</p></div>
  {result?<>
   <div className="balbillus-column-head" aria-hidden="true"><span>主限星 / 子限星</span><span>起始日期</span><span>时长</span></div>
   <div className="balbillus-tree"><ul role="tree" aria-label="129 年系统运期">
    {(result.rows as Main[]).map((row,index)=>{
     const open=expanded.has(index),name=meaningLabel(row.mainDirect);
     return <li role="treeitem" aria-expanded={open} data-year129-level="1" key={`${index}-${row.mainDirect}`}>
      <div className="balbillus-row balbillus-row-level-1">
       <ShadcnButton unstyled type="button" className="balbillus-toggle" aria-expanded={open} aria-label={`${open?'收起':'展开'} 第${index+1}段 ${name}`}
        onClick={()=>setExpanded(previous=>{const next=new Set(previous);if(next.has(index))next.delete(index);else next.add(index);return next;})}><span aria-hidden="true">{open?'−':'+'}</span></ShadcnButton>
       {planet(row.mainDirect)}<span className="balbillus-date">{row.startDate||'-'}</span><span className="balbillus-duration">{row.durYears.toFixed(2)} 年</span>
      </div>
      {open&&<ul role="group">{row.subDirect.map((sub,i)=><li role="treeitem" data-year129-level="2" key={`${i}-${sub.subDirect}`}>
       <div className="balbillus-row"><span className="balbillus-toggle-space"/>{planet(sub.subDirect)}<span className="balbillus-date">{sub.date||'-'}</span><span className="balbillus-duration">{sub.durYears.toFixed(2)} 年</span></div>
      </li>)}</ul>}
     </li>;
    })}
   </ul></div>
  </>:<p role="status">缺少真实本命行星位置，无法生成运期。</p>}
 </div>;
 return <><ResponsiveWorkbench title="129年系统" workspaceLabel="129 年系统"
  className="technique-sub-panel balbillus-panel year129-panel" overlayClassName="balbillus-mobile-overlay"
  stage={stage} settings={settings} details={null} showDetails={false}
  desktopContent={<>{settings}{stage}</>}/>
  {meaning.tooltip}</>;
}
