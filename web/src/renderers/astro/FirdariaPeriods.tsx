import { Table as SharedTable } from "@/components/ui/table";
import {useEffect} from 'react';
import {getFirdariaInterp} from '../../ai/original/predictive/firdariaInterp';
import {appendPlanetHouseInfoById,splitPlanetHouseInfoText} from '../../ai/original/astro/planetHouseInfo';
import {usePlanetHouseInfo} from '../astroSettings/planetHouseInfoStore';
import {bodyMeaning,meaningLabel,useAstroMeaningTooltip} from './AstroMeaningTooltip';
import { PlanetIcon } from '../../components/shared/PlanetIcon';
import { AstroMsg } from './astroClassicalBridge';

export type FirdariaPeriod={mainDirect:string;subDirect:{subDirect:string;date:string}[]};
type Period=FirdariaPeriod;

export const FIRDARIA_EXPLANATION='按昼夜生定起始星：昼生自太阳、夜生自月亮，依迦勒底序轮掌人生各期（另含南北交两段）；每段主限再按同序七分为子限；每张表是一段主限。';

export function FirdariaHeader({count}:{count:number}){
 return <header className="balbillus-head">
   <h3>法达星限 <small>Firdaria · 主限 · 子限{count?` · 共 ${count} 段主限`:''}</small></h3>
   <p style={{marginBottom:0}}>{FIRDARIA_EXPLANATION}</p>
  </header>;
}

/** The reference renders one table, with its own theme, for each main period. */
export function FirdariaPeriods({periods,chart,currentIndex=-1}:{periods:Period[];chart:unknown;currentIndex?:number}){
 return <PlanetPeriods periods={periods} chart={chart} kind="firdaria" currentIndex={currentIndex}/>;
}

/** The 129-year system uses the same period cells without Firdaria themes. */
function YearSystem129Periods({periods,chart}:{periods:Period[];chart:unknown}){
 return <><h3>129 年系统（七曜小年序列）</h3><PlanetPeriods periods={periods} chart={chart} kind="year129" currentIndex={-1}/></>;
}

function PlanetPeriods({periods,chart,kind,currentIndex=-1}:{periods:Period[];chart:unknown;kind:'firdaria'|'year129';currentIndex?:number}){
 const showHouse=usePlanetHouseInfo();
 const meaning=useAstroMeaningTooltip();
 const {close}=meaning;
 useEffect(()=>{close();},[periods,chart,close]);
 const planet=(id:string)=>{
  const label=AstroMsg[id]||id;
  const {info}=splitPlanetHouseInfoText(appendPlanetHouseInfoById(label,chart,id,showHouse));
  return <span role="img" aria-label={meaningLabel(id)}
   {...(kind==='firdaria'?{'data-firdaria-planet':id}:{'data-year129-planet':id})}
   {...meaning.trigger<HTMLSpanElement>(bodyMeaning(id),meaningLabel(id))}>
   <PlanetIcon planet={id} size={15} fallback={<span style={{fontFamily:'ywastrochart'}} aria-hidden="true">{label}</span>} />{info&&<span>({info})</span>}
  </span>;
 };
 return <div className={`time-lord-periods ${kind==='firdaria'?'firdaria-periods':'year129-periods'}`} aria-label={kind==='firdaria'?'法达星限周期':'129 年系统周期'}>
  {periods.map((period,index)=>{
   const interp=kind==='firdaria'?getFirdariaInterp(period.mainDirect):null;
   const isCurrent=kind==='firdaria'&&index===currentIndex;
   return <section className={`time-lord-period${isCurrent?' is-current':''}`} key={`${period.mainDirect}-${index}`}>
    {interp&&<div className="firdaria-theme"><span><b>{interp.mainShort}主限</b> · {interp.mainTheme}</span>{isCurrent&&<span className="firdaria-current-pill">当前</span>}</div>}
    <SharedTable density="compact" containerProps={{"className":"time-lord-table-scroll"}} className="xuanyu-pd-pixel-table" aria-label={`${meaningLabel(period.mainDirect)}主限周期`}>
     <colgroup><col/><col/><col/></colgroup>
     <thead><tr><th>主限</th><th>子限</th><th>日期</th></tr></thead>
     <tbody>{period.subDirect.map((sub,i)=><tr key={`${i}-${sub.date}`}>
      <td>{planet(period.mainDirect)}</td><td>{planet(sub.subDirect)}</td><td className="xy-telemetry-num">{sub.date}</td>
     </tr>)}</tbody>
    </SharedTable>
   </section>;
  })}
  {meaning.tooltip}
 </div>;
}
