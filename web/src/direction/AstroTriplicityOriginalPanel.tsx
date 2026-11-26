import { Input as ShadcnInput } from "@/components/ui/input";
import './TimeLordHeadersV3132.css';
import {useEffect,useMemo,useRef,useState} from 'react';
import {buildTriplicityPeriods,buildTriplicityRulersSnapshotText,TRIPLICITY_SYSTEMS,TRIPLICITY_SYSTEM_HINTS,
 TRIPLICITY_DIVISIONS,TRIPLICITY_HOUSE_SIGS,PLANETARY_PERIOD_YEARS} from '../ai/original/astro/triplicityRulers';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {loadTriplicitySettings,saveTriplicitySetting,type TriplicityDivision,type TriplicitySystem} from './triplicitySettings';
import {XQSelect} from '../components/xq-ui/XQSelect';
import {XQSegmentedControl} from '../components/xq-ui/XQSegmentedControl';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
// @ts-expect-error reference JavaScript label maps
import {AstroMsg} from '../renderers/astroClassical/astroText';

const systems:TriplicitySystem[]=['Dorothean','Ptolemaic','PtolemaicWaterVariant'];
const validSystem=(value:unknown):value is TriplicitySystem=>systems.includes(value as TriplicitySystem);
const angularity:Record<string,string>={angular:'角宫·旺',succedent:'续宫·中',cadent:'果宫·衰'};

/** 三分主星的区间、品质与快照共用原版计算器。 */
export function AstroTriplicityOriginalPanel({chart,tripSystem}:{chart?:any;tripSystem?:string}){
 const natal=useMemo(()=>{
  const source=natalChatObjFrom(chart),p=source.params;
  return {...source,params:p.birth||!p.date?p:{...p,birth:`${p.date} ${p.time||''}`.trim()}};
 },[chart]);
 const chartSystem=natal.params.triplicity;
 const [system,setSystem]=useState<TriplicitySystem>(()=>validSystem(chartSystem)?chartSystem:validSystem(tripSystem)?tripSystem:'Dorothean');
 const [settings,setSettings]=useState(loadTriplicitySettings);
 const [lifeText,setLifeText]=useState(()=>String(settings.lifespan));
 const previous=useRef({chartSystem,tripSystem});
 const meaning=useAstroMeaningTooltip();
 const {close}=meaning;
 useEffect(()=>{
  const before=previous.current;
  if(before.chartSystem!==chartSystem&&validSystem(chartSystem))setSystem(chartSystem);
  else if(before.tripSystem!==tripSystem&&validSystem(tripSystem))setSystem(tripSystem);
  previous.current={chartSystem,tripSystem};
 },[chartSystem,tripSystem]);
 useEffect(()=>{close();},[chart,close]);
 const opts=useMemo(()=>({...settings,system}),[settings,system]);
 const hasSect=typeof natal.chart.isDiurnal==='boolean';
 const data=useMemo(()=>hasSect?buildTriplicityPeriods(natal,opts):null,[natal,opts,hasSect]);
 useEffect(()=>{
  if(!data?.periods?.length){invalidateTechniqueSnapshot('triplicityrulers',sourceSignature(chart));return;}
  const save=()=>{
   const value=buildTriplicityRulersSnapshotText(natal,opts);
   const saved=saveTechniqueSnapshot('triplicityrulers',value,{tab:'triplicityrulers',sourceSignature:sourceSignature(chart)});
   return saved?value:'';
  };
  save();
  const refresh=(event:Event)=>{
   const detail=(event as CustomEvent).detail;
   if(detail?.module==='triplicityrulers')detail.snapshotText=save();
  };
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[natal,opts,data]);
 const setDivision=(value:TriplicityDivision)=>{
  saveTriplicitySetting('division',value);setSettings(previous=>({...previous,division:value}));
 };
 const setLife=(value:number)=>{
  saveTriplicitySetting('lifespan',value);setSettings(previous=>({...previous,lifespan:value}));
 };
 const changeLife=(value:string)=>{
  setLifeText(value);
  const number=Number(value);
  if(value.trim()!==''&&Number.isFinite(number)&&number>=30&&number<=120)setLife(number);
 };
 const finishLife=()=>{
  const number=lifeText.trim()===''?settings.lifespan:Number(lifeText);
  const valid=Number.isFinite(number)?Math.min(120,Math.max(30,number)):settings.lifespan;
  setLife(valid);setLifeText(String(valid));
 };
 const panelSettings=<header data-workbench-settings="" className="triplicity-head balbillus-head">
   <h3>三分主星推运 <small>区间光体三分主星 · 人生阶段</small></h3>
   <p>昼生看太阳所在座、夜生看月亮所在座，取该座三颗三分主星按昼夜换序分掌人生各阶段；落角宫主鼎盛、果宫主衰减。</p>
  <div className="triplicity-systems">
   <span className="triplicity-label">三分体系</span>
   <XQSegmentedControl className="triplicity-system-options" ariaLabel="三分主星体系" value={system}
    options={systems.map(value=>({value,label:TRIPLICITY_SYSTEMS[value]}))} onChange={setSystem}/>
   <p>{TRIPLICITY_SYSTEM_HINTS[system]}</p>
  </div>
  <div className="triplicity-controls">
   <div className="triplicity-selection"><span>划分法</span><XQSelect ariaLabel="三分主星人生划分" selectClassName="direction-selection-trigger" value={settings.division}
    options={Object.entries(TRIPLICITY_DIVISIONS).map(([value,label])=>({value,label:String(label)}))} onChange={value=>setDivision(value as TriplicityDivision)}/>
    <span className="triplicity-choice-description" aria-hidden="true">{String(TRIPLICITY_DIVISIONS[settings.division])}</span></div>
   <label>寿命基准（岁）<ShadcnInput unstyled aria-label="三分主星年限" type="number" min={30} max={120} step="any" value={lifeText}
    onChange={e=>changeLife(e.target.value)} onBlur={finishLife}/></label>
  </div>
  </header>;
 const stage=<div className="triplicity-stage">
  <div className="triplicity-mobile-intro"><h3>三分主星推运</h3><p>区间光体三分主星 · 人生阶段</p></div>
  {data?.periods?.length?<>
   <p className="triplicity-sect">{data.isDiurnal?'昼':'夜'}生盘 · 区间光体 <b>{data.sectLightCn}</b>（{data.signCn}）</p>
   <div className="triplicity-periods">{data.periods.map((period:any,index:number)=>{
    const q=period.quality||{},name=meaningLabel(period.ruler),glyph=AstroMsg[period.ruler]||period.ruler;
    return <article className={`triplicity-period ${q.angularity||''}`} data-testid="triplicity-period" key={`${period.ruler}-${index}`}>
     <div className="triplicity-period-heading"><div className="triplicity-ruler">
      <span className="triplicity-glyph" role="img" aria-label={name} {...meaning.trigger<HTMLSpanElement>(bodyMeaning(period.ruler),name)}><span aria-hidden="true">{glyph}</span></span>
      <strong>{period.rulerCn}</strong><span className="triplicity-role">{period.role}</span>
     </div><strong className="triplicity-age">{period.fromAge.toFixed(0)}–{period.toAge.toFixed(0)} 岁</strong></div>
     <div className="triplicity-period-detail">
      {period.fromDate&&<span>{period.fromDate} ~ {period.toDate}</span>}
      {q.house&&<span className="triplicity-house">第{q.house}宫 · {angularity[q.angularity]}</span>}
      {q.dignity&&<span>{q.dignity}</span>}{q.retro&&<span className="triplicity-retro">逆行</span>}
      <span>行星期 {PLANETARY_PERIOD_YEARS[period.ruler]} 年</span>
     </div>
    </article>;
   })}</div>
  </>:<p role="status">{!hasSect?'缺少真实昼夜盘判定，无法切分。':'缺区间光体星座数据，无法切分。请确认本命盘已排出。'}</p>}
 </div>;
 const details=data?.periods?.length?<section className="triplicity-details">
  <h4>逐宫三分主星象征（古典应用）</h4>
  <div className="triplicity-house-significations">{Object.entries(TRIPLICITY_HOUSE_SIGS).map(([house,entry]:[string,any])=>
   <div data-testid="triplicity-house-signification" key={house}><strong>{house}宫</strong>
    <span>一主：{entry.first}{entry.second&&entry.second!=='—'?`；二主：${entry.second}`:''}{entry.third&&entry.third!=='—'?`；三主：${entry.third}`:''}</span></div>)}</div>
 </section>:null;
 return <><ResponsiveWorkbench title="三分主星" workspaceLabel="三分主星推运"
  className="technique-sub-panel triplicity-panel" overlayClassName="triplicity-mobile-overlay"
  stage={stage} settings={panelSettings} details={details} detailsLabel="逐宫说明" showDetails={Boolean(details)}
  desktopContent={<>{panelSettings}{stage}{details}</>}/>
  {meaning.tooltip}</>;
}
