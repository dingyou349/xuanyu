import './TimeLordHeadersV3132.css';
import {useEffect,useMemo,useState} from 'react';
import {buildKeypoints,buildKeypointsSnapshotText,RELEASE_MODES} from '../ai/original/astro/keypoints120';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {civilBirthLocalDate,civilMomentYearDiff} from '../platform/calendar/civilBirthMoment';
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {loadKeypointsMode,saveKeypointsMode,type KeypointsMode} from './keypointsSettings';
import {XQSelect} from '../components/xq-ui/XQSelect';
import {XQSegmentedControl} from '../components/xq-ui/XQSegmentedControl';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {useCompactViewport} from '../pages/home/useCompactViewport';
// @ts-expect-error reference JavaScript label maps
import {AstroMsg} from '../renderers/astroClassical/astroText';

const numeric=(v:any)=>v!==undefined&&v!==null&&String(v).trim()!==''&&Number.isFinite(Number(v));

/** 数字相位从真实本命星位计算固定的 120 年表。 */
export function AstroKeypointsOriginalPanel({chart}:{chart?:any}){
 const natal=useMemo(()=>{
  const source=natalChatObjFrom(chart),p=source.params,c=source.chart;
  const params=p.birth||!p.date?p:{...p,birth:`${p.date} ${p.time||''}`.trim()};
  const objects=Array.isArray(c.objects)?c.objects:[];
  const asc=objects.find((o:any)=>o?.id==='Asc'&&numeric(o.lon));
  const house1=c.houseMap?.House1;
  const angle=Array.isArray(c.angles)?c.angles.find((o:any)=>o?.id==='Asc'&&numeric(o.lon)):null;
  const first=Array.isArray(c.houses)?c.houses.find((o:any)=>o?.id==='House1'&&numeric(o.lon)):null;
  // Native charts may carry the same real ascendant in angles or houses rather than objects/houseMap.
  const adapted=!asc&&!numeric(house1?.lon)&&angle?
   {...c,objects:[...objects.filter((o:any)=>o?.id!=='Asc'),angle]}:
   !asc&&!numeric(house1?.lon)&&first?{...c,houseMap:{...c.houseMap,House1:first}}:c;
  return {params,chart:adapted};
 },[chart]);
 const [mode,setMode]=useState<KeypointsMode>(loadKeypointsMode);
 const phone=useCompactViewport('(max-width: 767px)');
 const [range,setRange]=useState('0');
 const opts=useMemo(()=>({mode,maxAge:120}),[mode]);
 const data=useMemo(()=>buildKeypoints(natal,opts),[natal,opts]);
 const meaning=useAstroMeaningTooltip(),{close}=meaning;
 useEffect(()=>{close();},[chart,close]);
 useEffect(()=>{
  if(!data?.rows?.length){invalidateTechniqueSnapshot('keypoints',sourceSignature(chart));return;}
  const save=()=>{
   const value=buildKeypointsSnapshotText(natal,opts);
   const saved=saveTechniqueSnapshot('keypoints',value,{tab:'keypoints',sourceSignature:sourceSignature(chart)});
   return saved?value:'';
  };
  save();
  const refresh=(event:Event)=>{
   const detail=(event as CustomEvent).detail;
   if(detail?.module==='keypoints')detail.snapshotText=save();
  };
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[natal,opts,data]);
 const birth=civilBirthLocalDate(natal);
 const currentAge=birth?Math.trunc(civilMomentYearDiff(birth,new Date())):null;
 const change=(value:KeypointsMode)=>{saveKeypointsMode(value);setMode(value);close();};
 const panelSettings=<header data-workbench-settings="" className="keypoints-head balbillus-head">
   <h3>数字相位推运 <small>120 年关键点 · 小年因数激活</small></h3>
   <p>各星与「自释放点起第 k 个星座」挂钩数字 k；凡年龄为 k 或其小年之倍数即激活（过运传递：释放点 → 该星），两端星体组合于该年被引动。</p>
  <div className="keypoints-mode"><span>释放点</span><XQSelect ariaLabel="数字相位释放点" selectClassName="direction-selection-trigger" value={mode}
   options={Object.entries(RELEASE_MODES).map(([value,label])=>({value,label:String(label)}))} onChange={value=>change(value as KeypointsMode)}/></div>
  </header>;
 const positions=data && data.positions.length>0?<div className="keypoints-positions"><strong>星位挂钩</strong><div>
   {data.positions.map((item:any)=>{
    const name=meaningLabel(item.planet),glyph=AstroMsg[item.planet]||item.planet;
    return <span key={item.planet} data-testid="keypoints-position"><span className="keypoints-glyph" role="img" aria-label={name}
     {...meaning.trigger<HTMLSpanElement>(bodyMeaning(item.planet),name)}><span aria-hidden="true">{glyph}</span></span> 第{item.k}座·小年{item.period}</span>;
   })}
  </div></div>:null;
 const rangeStart=Number(range)*30+1;
 const rows=phone?data?.rows.filter((row:any)=>row.age>=rangeStart&&row.age<rangeStart+30):data?.rows;
 const stage=<div className="keypoints-stage">
  <div className="keypoints-mobile-intro"><h3>数字相位推运</h3><p>120 年关键点 · 小年因数激活</p></div>
  {data && data.rows.length>0&&<XQSegmentedControl className="keypoints-ranges" ariaLabel="数字相位年龄段" value={range}
   options={['1–30','31–60','61–90','91–120'].map((label,index)=>({value:String(index),label,ariaLabel:`${label}岁`}))} onChange={setRange}/>}
  {data && data.rows.length>0?<div className="keypoints-table" role="table" aria-label="数字相位 120 年激活">
   <div className="keypoints-row keypoints-columns" role="row"><span role="columnheader">年龄</span><span role="columnheader">因数</span><span role="columnheader">位置激活</span><span role="columnheader">小年激活</span></div>
   {rows?.map((row:any)=><div role="row" data-testid="keypoints-row" data-age={row.age} className={`keypoints-row${row.age===currentAge?' is-current':''}`} key={row.age}>
    <span role="cell">{row.age}</span><span role="cell">{row.factors.length?row.factors.map((pair:number[])=>pair.join('×')).join(' '):'质'}</span>
    <span role="cell">{row.posActive.map((x:any)=>x.planetCn).join('·')||'-'}</span><span role="cell">{row.tableActive.map((x:any)=>x.planetCn).join('·')||'-'}</span>
   </div>)}
  </div>:<p role="status">缺释放点数据，无法计算。请确认本命盘已排出。</p>}
 </div>;
 return <><ResponsiveWorkbench title="数字相位" workspaceLabel="120年数字相位关键点"
  className="technique-sub-panel keypoints-panel" overlayClassName="keypoints-mobile-overlay"
  stage={stage} settings={panelSettings} details={positions} detailsLabel="星位" showDetails={Boolean(positions)}
  desktopContent={<>{panelSettings}{positions}{stage}</>}/>
  {meaning.tooltip}</>;
}
