import {useEffect,useMemo,useState} from 'react';
import {buildKeypoints,buildKeypointsSnapshotText,RELEASE_MODES} from '../ai/original/astro/keypoints120';
import {civilBirthLocalDate,civilMomentYearDiff} from '../platform/calendar/civilBirthMoment';
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {natalWithBirthFallback,numericValue} from './directionPanelHelpers';
import {useDirectionSnapshotSync} from './useDirectionSnapshot';
import {loadKeypointsMode,saveKeypointsMode,type KeypointsMode} from './keypointsSettings';
import {FieldSelect} from '../components/shared/FieldSelect';
import {RadioSegmentedControl} from '../components/ui/segmented-control';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {useCompactViewport} from '../hooks/useCompactViewport';
import {asOptionalRecord,asRecord,asRecordArray,type DirectionChartLike} from './directionTypes';
// @ts-expect-error reference JavaScript label maps
import {AstroMsg} from '../renderers/astroClassical/astroText';

interface KeypointsPositionItem {
 planet: string;
 k: number;
 period: number;
}
interface KeypointsRowItem {
 age: number;
 factors: number[][];
 posActive: Array<{ planetCn: string }>;
 tableActive: Array<{ planetCn: string }>;
}

/** 数字相位从真实本命星位计算固定的 120 年表。 */
export function AstroKeypointsOriginalPanel({chart}:{chart?:DirectionChartLike}){
 const natal=useMemo(()=>{
  const source=natalWithBirthFallback(chart),c=source.chart;
  const objects=asRecordArray(c.objects);
  const asc=objects.find((o)=>o.id==='Asc'&&numericValue(o.lon));
  const houseMap=asRecord(c.houseMap);
  const house1=asOptionalRecord(houseMap.House1);
  const angle=asRecordArray(c.angles).find((o)=>o.id==='Asc'&&numericValue(o.lon))??null;
  const first=asRecordArray(c.houses).find((o)=>o.id==='House1'&&numericValue(o.lon))??null;
  // Native charts may carry the same real ascendant in angles or houses rather than objects/houseMap.
  const adapted=!asc&&!numericValue(house1?.lon)&&angle?
   {...c,objects:[...objects.filter((o)=>o.id!=='Asc'),angle]}:
   !asc&&!numericValue(house1?.lon)&&first?{...c,houseMap:{...houseMap,House1:first}}:c;
  return {params:source.params,chart:adapted};
 },[chart]);
 const [mode,setMode]=useState<KeypointsMode>(loadKeypointsMode);
 const phone=useCompactViewport('(max-width: 767px)');
 const [range,setRange]=useState('0');
 const opts=useMemo(()=>({mode,maxAge:120}),[mode]);
 const data=useMemo(()=>buildKeypoints(natal,opts),[natal,opts]);
 const meaning=useAstroMeaningTooltip(),{close}=meaning;
 useEffect(()=>{close();},[chart,close]);
 useDirectionSnapshotSync({
  module:'keypoints',
  chart,
  ready:Boolean(data?.rows?.length),
  buildText:()=>buildKeypointsSnapshotText(natal,opts),
 },[natal,opts,data]);
 const birth=civilBirthLocalDate(natal);
 const currentAge=birth?Math.trunc(civilMomentYearDiff(birth,new Date())):null;
 const change=(value:KeypointsMode)=>{saveKeypointsMode(value);setMode(value);close();};
 const panelSettings=<header data-workbench-settings="" className="keypoints-head balbillus-head">
   <h3>数字相位推运 <small>120 年关键点 · 小年因数激活</small></h3>
   <p>各星与「自释放点起第 k 个星座」挂钩数字 k；凡年龄为 k 或其小年之倍数即激活（过运传递：释放点 → 该星），两端星体组合于该年被引动。</p>
  <div className="keypoints-mode"><span>释放点</span><FieldSelect ariaLabel="数字相位释放点" selectClassName="direction-selection-trigger" value={mode}
   options={Object.entries(RELEASE_MODES).map(([value,label])=>({value,label:String(label)}))} onChange={value=>change(value as KeypointsMode)}/></div>
  </header>;
 const positions=data && data.positions.length>0?<div className="keypoints-positions"><strong>星位挂钩</strong><div>
   {(data.positions as KeypointsPositionItem[]).map((item)=>{
    const name=meaningLabel(item.planet),glyph=AstroMsg[item.planet]||item.planet;
    return <span key={item.planet} data-testid="keypoints-position"><span className="keypoints-glyph" role="img" aria-label={name}
     {...meaning.trigger<HTMLSpanElement>(bodyMeaning(item.planet),name)}><span aria-hidden="true">{glyph}</span></span> 第{item.k}座·小年{item.period}</span>;
   })}
  </div></div>:null;
 const rangeStart=Number(range)*30+1;
 const dataRows=(data?.rows??[]) as KeypointsRowItem[];
 const rows=phone?dataRows.filter((row)=>row.age>=rangeStart&&row.age<rangeStart+30):dataRows;
 const stage=<div className="keypoints-stage">
  <div className="keypoints-mobile-intro"><h3>数字相位推运</h3><p>120 年关键点 · 小年因数激活</p></div>
  {data && data.rows.length>0&&<RadioSegmentedControl className="keypoints-ranges" ariaLabel="数字相位年龄段" value={range}
   options={['1–30','31–60','61–90','91–120'].map((label,index)=>({value:String(index),label,ariaLabel:`${label}岁`}))} onChange={setRange}/>}
  {data && data.rows.length>0?<div className="keypoints-table" role="table" aria-label="数字相位 120 年激活">
   <div className="keypoints-row keypoints-columns" role="row"><span role="columnheader">年龄</span><span role="columnheader">因数</span><span role="columnheader">位置激活</span><span role="columnheader">小年激活</span></div>
   {rows.map((row)=><div role="row" data-testid="keypoints-row" data-age={row.age} className={`keypoints-row${row.age===currentAge?' is-current':''}`} key={row.age}>
    <span role="cell">{row.age}</span><span role="cell">{row.factors.length?row.factors.map((pair:number[])=>pair.join('×')).join(' '):'质'}</span>
    <span role="cell">{row.posActive.map((x)=>x.planetCn).join('·')||'-'}</span><span role="cell">{row.tableActive.map((x)=>x.planetCn).join('·')||'-'}</span>
   </div>)}
  </div>:<p role="status">缺释放点数据，无法计算。请确认本命盘已排出。</p>}
 </div>;
 return <><ResponsiveWorkbench title="数字相位" workspaceLabel="120年数字相位关键点"
  className="technique-sub-panel keypoints-panel" overlayClassName="keypoints-mobile-overlay"
  stage={stage} settings={panelSettings} details={positions} detailsLabel="星位" showDetails={Boolean(positions)}
  desktopContent={<>{panelSettings}{positions}{stage}</>}/>
  {meaning.tooltip}</>;
}
