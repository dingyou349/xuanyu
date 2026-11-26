import { Table as SharedTable } from "@/components/ui/table";
import {useEffect,useMemo,useState} from 'react';
import {buildPlanetaryAges,buildPlanetaryAgesSnapshotText} from '../ai/original/predictive/planetaryAgesSnapshot';
import {PLANETARY_YEARS} from '../ai/original/predictive/hellenisticYears';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {AstroWheel} from '../renderers/AstroWheel';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';
import {XQSegmentedControl} from '../components/xq-ui/XQSegmentedControl';
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from '../renderers/astro/AstroMeaningTooltip';
import {DISPLAY_ASPECTS,DISPLAY_OUTER_ASPECTS,DISPLAY_SU27,DISPLAY_SU28_TEXT,DISPLAY_ANGULAR_TRIAD,DISPLAY_CENTER_HOURS,DISPLAY_CENTER_RAMC,showChartDegrees,updateChartDisplay} from '../renderers/astroSettings/chartDisplayStore';
import {useAstroChartDisplay} from './useAstroChartDisplay';
import {ReturnMobilePositions} from './ReturnMobilePositions';
import {useWheelArt,writeWheelArt} from '../renderers/astroSettings/wheelArtStore';
import {loadYearBand,saveYearBand,type YearBand} from './planetaryAgesSettings';
import './PlanetaryAgesV3132.css';
// @ts-expect-error source JavaScript label maps
import {AstroMsg,AstroTxtMsg} from '../renderers/astroClassical/astroText';

const order=['Saturn','Jupiter','Mars','Sun','Venus','Mercury','Moon'];
const options: Array<{value:YearBand;label:string;heading:string}>=[
 {value:'least',label:'小年',heading:'小年'},
 {value:'mean',label:'中年',heading:'中年'},
 {value:'greater',label:'大年',heading:'大年'},
 {value:'greatest',label:'极大',heading:'极大年'},
];

const AGE_STAGE_THEME: Record<string,string> = {
 Moon:'婴幼：身心未定、随境而变，生长与适应为主',
 Mercury:'童年求学：心智开启，学习、模仿与语言能力成形',
 Venus:'少年：情感与欲望萌发，审美、恋慕与享乐倾向',
 Sun:'青壮：立身成名，志向、荣誉与主导一生事业的阶段',
 Mars:'中年：辛劳与严峻，担当、奋争并察觉盛年将过',
 Jupiter:'老成：持重节制，声望、体面与退守之年',
 Saturn:'暮年：精力衰退、迟缓内收，总结与安顿',
};

/** 行星年龄的七阶段和四档年数均来自原版，盘面使用当前本命数据。 */
export function AstroPlanetaryAgesOriginalPanel({chart}:{chart?:any}){
 const natal=useMemo(()=>{
  const adapted=natalChatObjFrom(chart);
  // Mobile profiles may expose the same birth as separate date and time fields.
  const p=adapted.params;
  return {...adapted,params:p.birth||!p.date?p:{...p,birth:`${p.date} ${p.time||''}`.trim()}};
 },[chart]);
 // Age depends on the current clock as well as the birth chart. Recalculate on
 // each render so an interaction after a birthday updates the active band.
 const data=buildPlanetaryAges(natal);
 const [yearBand,setYearBand]=useState<YearBand>(loadYearBand);
 const display=useAstroChartDisplay();
 const wheelArt=useWheelArt();
 const meaning=useAstroMeaningTooltip();
 const {close}=meaning;
 useEffect(()=>{close();},[chart,close]);
 const objects=Array.isArray(natal.chart.objects)?natal.chart.objects:[];
 const houses=Array.isArray(natal.chart.houses)?natal.chart.houses:[];
 const hasWheel=objects.some((o:any)=>typeof o?.lon==='number'&&Number.isFinite(o.lon))&&
  houses.length>=12&&houses.every((h:any)=>typeof h?.lon==='number'&&Number.isFinite(h.lon));
 const wheel=chart?.result?.chart?chart:{...chart,params:natal.params,result:{...chart?.result,chart:natal.chart,lots:chart?.lots}};
 const chartSettings={referencePalette:true,wheelStyle:wheelArt,showPlanets:display.flags.includes(1),showHouses:true,showAngles:true,
  showCuspDegrees:display.flags.includes(32),referenceAngleLines:display.flags.includes(1)&&display.flags.includes(128),
  showBounds:display.flags.includes(1024),boundsColorWithSign:display.flags.includes(16),
  referencePointStyle:{colorWithSign:display.flags.includes(16),textForward:display.flags.includes(256)},
  outerDegreeTicks:display.flags.includes(2048),innerDegreeTicks:display.flags.includes(1)&&display.flags.includes(4096),
  showDegrees:showChartDegrees(display.flags),showSu27:display.flags.includes(DISPLAY_SU27),
  showSu28Text:display.flags.includes(DISPLAY_SU28_TEXT),showAngularTriad:display.flags.includes(DISPLAY_ANGULAR_TRIAD),
  showCenterHours:display.flags.includes(DISPLAY_CENTER_HOURS),showCenterRamc:display.flags.includes(DISPLAY_CENTER_RAMC),
  showAspectLines:display.flags.includes(DISPLAY_ASPECTS),
  referenceAspects:{enabled:display.aspects,includeOuter:display.flags.includes(DISPLAY_OUTER_ASPECTS)},
  visibleStars:display.planets,visibleLots:display.lots};
 useEffect(()=>{
  if(!objects.length){invalidateTechniqueSnapshot('planetaryages',sourceSignature(chart));return;}
  const save=()=>{
   const text=buildPlanetaryAgesSnapshotText(natal);
   const saved=saveTechniqueSnapshot('planetaryages',text,{tab:'planetaryages',sourceSignature:sourceSignature(chart)});
   return saved?text:'';
  };
  save();
  const refresh=(event:Event)=>{
   const detail=(event as CustomEvent).detail;
   if(detail?.module==='planetaryages')detail.snapshotText=save();
  };
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[natal,objects]);
 const choose=(value:YearBand)=>{saveYearBand(value);setYearBand(value);};
 const glyph=(id:string)=>AstroMsg[id]||id;
 const cn=(id:string)=>AstroTxtMsg[id]||id;
 const currentStage=data.bands.find(b=>b.active);
 const stage=<div className="planetary-ages-wheel">
   {hasWheel?<>
    <div aria-label="行星年龄本命盘" className="planetary-ages-chart">
     <AstroWheel chartData={wheel} settings={chartSettings} onToggleAspectLines={enabled=>updateChartDisplay(DISPLAY_ASPECTS,enabled)} onCycleWheelStyle={writeWheelArt}/>
    </div>
    <ReturnMobilePositions view="nautalchart" natal={wheel} returned={null} second={null} returnInside={false} referenceSquare={wheelArt!=='classic'}
     showPlanets={wheelArt!=='classic'||chartSettings.showPlanets} showDegrees={wheelArt!=='classic'||chartSettings.showDegrees} showSu28Text={wheelArt==='classic'&&chartSettings.showSu28Text}
     planets={display.planets} lots={display.lots}/>
   </>:<p role="status">缺少完整本命盘星体或宫位数据，无法显示本命盘。</p>}
   {data.curAge!==null&&currentStage&&<p className="planetary-ages-mobile-summary">当前约 {Math.floor(data.curAge)} 岁 · {cn(currentStage.planet)}主政</p>}
  </div>;
 const details=<section className="planetary-ages-details" aria-label="行星年龄设置与阶段">
   <div className="planetary-ages-heading">
    <h2>行星年龄</h2><span>托勒密人生七阶</span>
    {data.curAge!==null&&<span className="planetary-ages-current">当前年龄：约 {Math.floor(data.curAge)} 岁</span>}
    <details><summary>口径说明</summary><p>七政各有四档通用年数：小年为传统定数（七政小年之和为 129），中年为小年与大年之平均，大年为五星各自所辖界度数之和（日取 120、月取 108），极大年为传统极数。</p></details>
   </div>
   <div className="planetary-ages-caption">行星年四档</div>
   <XQSegmentedControl className="planetary-year-options" ariaLabel="行星年数档" value={yearBand} options={options} onChange={choose}/>
   <section className="planetary-ages-card" aria-label="人生七阶">
    <h3>人生七阶 <small>底色行 = 当前所在一阶</small></h3>
    <div className="planetary-ages-card-scroll">
   <ul className="planetary-ages-bands" aria-label="人生七阶段">
    {data.bands.map(b=><li key={b.planet} className={b.active?'is-active':''} data-age-planet={b.planet}>
     <span className="planetary-age-range">{b.to===Infinity?`${b.from}+ 岁`:`${b.from}–${b.to} 岁`}</span>
     <span className="planetary-age-glyph" role="img" aria-label={meaningLabel(b.planet)}
      {...meaning.trigger<HTMLSpanElement>(bodyMeaning(b.planet),meaningLabel(b.planet))}>
      <span aria-hidden="true">{glyph(b.planet)}</span>
     </span>
     <span>{cn(b.planet)}{b.active?' · 当前':''}</span>
     {b.sign&&<span className="planetary-age-position">本命 {cn(b.sign)}{b.signlon!==null?` ${Math.floor(b.signlon)}°`:''}</span>}
     {AGE_STAGE_THEME[b.planet]&&<div className="planetary-age-theme">{AGE_STAGE_THEME[b.planet]}</div>}
    </li>)}
   </ul>
    </div>
   </section>
   <section className="planetary-ages-card" aria-label="行星年数表">
    <h3>行星年四档 <small>高亮列 = 上方所选档</small></h3>
   <SharedTable density="compact" containerProps={{"className":"planetary-year-table"}} className="horosa-pd-pixel-table" aria-label="行星年四档">
    <thead><tr><th scope="col">七政</th>{options.map(option=><th scope="col" key={option.value}>{option.heading}</th>)}</tr></thead>
    <tbody>{order.map(id=><tr key={id}><th scope="row"><span className="planetary-year-glyph" aria-hidden="true">{glyph(id)}</span>{cn(id)}</th>
     {options.map(option=><td key={option.value} data-active={yearBand===option.value}>{PLANETARY_YEARS[id]?.[option.value]??'-'}</td>)}
    </tr>)}</tbody>
   </SharedTable>
   </section>
  </section>;
 return <><ResponsiveWorkbench desktopColumns="chart-side" title="行星年龄" detailsLabel="阶段" workspaceLabel="托勒密七行星人生阶段"
  className="technique-sub-panel planetary-ages planetary-ages-v3132" overlayClassName="planetary-ages-v3132 planetary-ages-mobile-overlay"
  stage={stage} settings={null} details={details} showSettings={false}
  desktopContent={<>{stage}{details}</>}/>
  {meaning.tooltip}</>;
}
