import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useState} from 'react';
import {buildBalbillusContext,buildBalbillusRoots,buildBalbillusChildren,BALBILLUS_MODES,BALBILLUS_YEAR_TYPES,BALBILLUS_SUB_RULES} from '../ai/original/astro/balbillus';
import {buildMinorSnapshotText} from '../ai/original/astro/minorSnapshotPersist';
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {usePlanetHouseInfo} from '../renderers/astroSettings/planetHouseInfoStore';
import {SIGNS} from './astroClassicalTimeLordsOriginal';
import {BALBILLUS_STARTS,loadBalbillusSettings,saveBalbillusSetting,type BalbillusOptions,type BalbillusStart} from './balbillusSettings';
import {traditionalNatalWithPositions} from './directionPanelHelpers';
import {DirectionPlanetBadge,DirectionSelectField} from './DirectionSharedControls';
import {useDirectionSnapshotSync} from './useDirectionSnapshot';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import type {DirectionChartLike} from './directionTypes';
// @ts-expect-error reference JavaScript label maps
import {AstroTxtMsg} from '../renderers/astroClassical/astroText';

type Period={key:string;planet:BalbillusStart;level:number;startDate:string;durYears:number;isLeaf:boolean};

/** Reference Balbillus uses a lazily expandable five-level tree, with four saved options. */
export function AstroBalbillusOriginalPanel({chart}:{chart?:DirectionChartLike}){
 const {natal,hasPositions}=useMemo(()=>traditionalNatalWithPositions(chart,BALBILLUS_STARTS,SIGNS),[chart]);
 const snapshotChart=useMemo(()=>({params:natal.params,result:{chart:natal.chart}}),[natal]);
 const [opts,setOpts]=useState<BalbillusOptions>(loadBalbillusSettings);
 const [expanded,setExpanded]=useState<Set<string>>(()=>new Set());
 const meaning=useAstroMeaningTooltip();
 const showHouse=usePlanetHouseInfo();
 const {close}=meaning;
 const context=useMemo(()=>hasPositions?buildBalbillusContext(natal,opts):null,[natal,opts,hasPositions]);
 const roots:Period[]=useMemo(()=>context?buildBalbillusRoots(context):[],[context]);
 useEffect(()=>{setExpanded(new Set());close();},[chart,close]);
 useDirectionSnapshotSync({
  module:'balbillus',
  chart,
  ready:hasPositions,
  buildText:()=>buildMinorSnapshotText('balbillus',snapshotChart,opts),
 },[chart,snapshotChart,opts,hasPositions]);
 function change<K extends keyof BalbillusOptions>(field:K,value:BalbillusOptions[K]){
  saveBalbillusSetting(field,value);
  setOpts(previous=>({...previous,[field]:value}));
  setExpanded(new Set());close();
 }
 function toggle(key:string){
  setExpanded(previous=>{const next=new Set(previous);if(next.has(key))next.delete(key);else next.add(key);return next;});
 }
 const rows=(nodes:Period[],nested=false)=><ul role={nested?'group':'tree'} aria-label={nested?undefined:'Balbillus 运期'}>
  {nodes.map((node,index)=>{
   const open=expanded.has(node.key),children=open?buildBalbillusChildren(context,node):[];
   const name=meaningLabel(node.planet);
   return <li role="treeitem" aria-expanded={node.isLeaf?undefined:open} data-balbillus-level={node.level} data-balbillus-planet={node.planet} key={node.key}>
    <div className={`balbillus-row balbillus-row-level-${node.level}`}>
     {node.isLeaf?<span className="balbillus-toggle-space"/>:<ShadcnButton unstyled type="button" className="balbillus-toggle" aria-expanded={open}
      aria-label={`${open?'收起':'展开'} 第${node.level}层 第${index+1}段 ${name}`} onClick={()=>toggle(node.key)}><span aria-hidden="true">{open?'−':'+'}</span></ShadcnButton>}
     <DirectionPlanetBadge id={node.planet} natal={natal} showHouse={showHouse} meaning={meaning}/>
     <span className="balbillus-date">{node.startDate||'-'}</span><span className="balbillus-duration">{node.durYears.toFixed(2)} 年</span>
    </div>
    {open&&children.length>0&&rows(children,true)}
   </li>;
  })}
 </ul>;
 const settings=<header data-workbench-settings="" className="balbillus-head">
   <h3>Balbillus 法 <small>129 年系统 · 旺距削减</small></h3>
   <p>主限长度 = N′ ×（360 − d）⁄ 360 年：d 为本命星所在度（黄经取整加一）离其擢升度的整度角距，N′ = 水 20 / 金 8 / 木 12 / 土 30 / 日 18 / 月 24 / 火 14。七星按本命黄经序从起始星铺开。子限从父期主星起按同一次序，每颗 = 该星上一层时长 ÷ 12；点节点可展开下一层。</p>
   <div className="balbillus-controls">
    <DirectionSelectField label="起始星" ariaLabel="巴尔比卢斯起运星" value={opts.startPlanet}
     options={BALBILLUS_STARTS.map(value=>({value,label:AstroTxtMsg[value]||value}))} onChange={value=>change('startPlanet',value as BalbillusStart)}/>
    <DirectionSelectField label="年制" ariaLabel="巴尔比卢斯年制" value={opts.yearType}
     options={(Object.entries(BALBILLUS_YEAR_TYPES) as Array<[string,{label:string}]>).map(([value,v])=>({value,label:v.label}))} onChange={value=>change('yearType',value as BalbillusOptions['yearType'])}>
     {BALBILLUS_YEAR_TYPES[opts.yearType].label.length>18&&<span className="balbillus-choice-description balbillus-choice-description--narrow" aria-hidden="true">{BALBILLUS_YEAR_TYPES[opts.yearType].label}</span>}</DirectionSelectField>
    <DirectionSelectField label="距离口径" ariaLabel="巴尔比卢斯擢升距算法" value={opts.mode}
     options={Object.entries(BALBILLUS_MODES).map(([value,label])=>({value,label:String(label)}))} onChange={value=>change('mode',value as BalbillusOptions['mode'])}/>
    <DirectionSelectField label="子限铺法" ariaLabel="巴尔比卢斯子限铺法" value={opts.subRule}
     options={Object.entries(BALBILLUS_SUB_RULES).map(([value,label])=>({value,label:String(label)}))} onChange={value=>change('subRule',value as BalbillusOptions['subRule'])}>
     <span className={`balbillus-choice-description${opts.subRule==='once'?'':' balbillus-choice-description--narrow'}`} aria-hidden="true">{String(BALBILLUS_SUB_RULES[opts.subRule])}</span></DirectionSelectField>
   </div>
  </header>;
 const stage=<div className="balbillus-stage">
  <div className="balbillus-mobile-intro"><h3>Balbillus 法</h3><p>展开运期查看下一层</p></div>
  {context?<>
   <div className="balbillus-column-head" aria-hidden="true"><span>主限星 / 子限星</span><span>起始日期</span><span>时长</span></div>
   <div className="balbillus-tree">{rows(roots)}</div>
  </>:<p role="status">缺少真实本命行星位置，无法生成运期。</p>}
 </div>;
 return <><ResponsiveWorkbench title="Balbillus" workspaceLabel="巴尔比卢斯五级大运"
  className="technique-sub-panel balbillus-panel" overlayClassName="balbillus-mobile-overlay"
  stage={stage} settings={settings} details={null} showDetails={false}
  desktopContent={<>{settings}{stage}</>}/>
  {meaning.tooltip}</>;
}
