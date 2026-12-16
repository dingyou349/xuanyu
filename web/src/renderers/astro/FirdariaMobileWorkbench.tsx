import { Button as ShadcnButton } from "@/components/ui/button";
import {useEffect,useMemo,useRef,useState} from 'react';
import {ResponsiveWorkbench} from '../../components/workbench/ResponsiveWorkbench';
import {meaningLabel} from './AstroMeaningTooltip';
import {chartZoneCurrentCivil} from './astroOriginalRadixParams';
import {FIRDARIA_EXPLANATION,FirdariaPeriods,type FirdariaPeriod} from './FirdariaPeriods';
import firdariaStyles from './FirdariaMobile.module.css';
import { AstroMsg } from './astroClassicalBridge';
import { asRecord } from './astroTypes';

/** Date-only results cannot establish which period is active on a transition day. */
export function boundedCurrentPeriod(periods:FirdariaPeriod[],today:string|null){
 if(!today)return -1;
 return periods.findIndex((period,index)=>{
  const start=period.subDirect[0]?.date,next=periods[index+1]?.subDirect[0]?.date;
  return typeof start==='string'&&typeof next==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(start)&&/^\d{4}-\d{2}-\d{2}$/.test(next)&&start<next&&start<today&&today<next;
 });
}

/** Desktop retains the reference tables; on a phone each main period opens its table. */
export function FirdariaMobileWorkbench({periods,chart,zone}:{periods:FirdariaPeriod[];chart:unknown;zone?:string}){
 const [clock,setClock]=useState(()=>Date.now());
 const [selected,setSelected]=useState<number|null>(null);
 const [detailsOpen,setDetailsOpen]=useState(false);
 const focusReturn=useRef<HTMLButtonElement|null>(null);
 useEffect(()=>{
  const timer=window.setInterval(()=>setClock(Date.now()),60000);
  return ()=>window.clearInterval(timer);
 },[]);
 let today:string|null=null;
 try{if(zone)today=chartZoneCurrentCivil(new Date(clock),zone).date;}catch{/* Do not substitute the browser time zone. */}
 const current=boundedCurrentPeriod(periods,today);
 const index=selected!==null&&selected<periods.length?selected:current>=0?current:0;
 const selectedPeriods=useMemo(()=>periods[index]?[periods[index]]:[],[periods,index]);
 const openPeriod=(i:number,button:HTMLButtonElement)=>{focusReturn.current=button;setSelected(i);setDetailsOpen(true);};
 const currentPeriod=current>=0?periods[current]:null;
 const chartRec=asRecord(chart);
 const innerChartRec=asRecord(chartRec.chart);
 const sectRaw=innerChartRec.isDiurnal??chartRec.isDiurnal;
 const sectLabel=typeof sectRaw==='boolean'?(sectRaw?'昼生':'夜生'):'';
 const stage=<div className="firdaria-mobile-stage">
  {currentPeriod&&<ShadcnButton unstyled type="button" className={`firdaria-current-period ${firdariaStyles.currentPeriod}`} aria-haspopup="dialog"
   onClick={event=>openPeriod(current,event.currentTarget)}>
   <span>当前主限</span><strong>{meaningLabel(currentPeriod.mainDirect)}</strong>
   <span>{currentPeriod.subDirect[0]?.date} 起{sectLabel?` · ${sectLabel}`:''} · {periods.length} 段</span><span>查看子限 ›</span>
  </ShadcnButton>}
  <ol className={`firdaria-main-periods ${firdariaStyles.mainPeriods}`} aria-label="法达主限列表">
  {periods.map((period,i)=>{
   const start=period.subDirect[0]?.date||'日期未提供';
   const next=periods[i+1]?.subDirect[0]?.date;
   const label=meaningLabel(period.mainDirect);
   return <li key={`${period.mainDirect}-${i}`}><ShadcnButton unstyled type="button" aria-haspopup="dialog" data-selected={i===index}
    onClick={event=>openPeriod(i,event.currentTarget)}>
    <span className={`firdaria-main-glyph ${firdariaStyles.mainGlyph}`} aria-hidden="true">{AstroMsg[period.mainDirect]||''}</span>
    <span className={`firdaria-main-copy ${firdariaStyles.mainCopy}`}><strong>{label}主限 {i===current&&<em>当前</em>}</strong>
     <span className={`firdaria-main-dates ${firdariaStyles.mainDates}`}><span>{start} 起</span>{next&&<span>至 {next} 前</span>}</span></span>
    <span className={`firdaria-main-count ${firdariaStyles.mainCount}`}>{period.subDirect.length} 段子限 ›</span>
   </ShadcnButton></li>;
  })}
  </ol>
 </div>;
 const details=<div className={`firdaria-mobile-details ${firdariaStyles.mobileDetails}`}>
  <p>{FIRDARIA_EXPLANATION}</p>
  <FirdariaPeriods periods={selectedPeriods} chart={chart} currentIndex={index===current?0:-1}/>
 </div>;
 return <ResponsiveWorkbench title="法达星限" className="firdaria-workbench" overlayClassName={`firdaria-mobile-overlay ${firdariaStyles.mobileOverlay}`}
  stage={stage} settings={null} details={details} detailsLabel="详情" showSettings={false}
  detailsOpen={detailsOpen} onDetailsOpenChange={open=>{if(open)focusReturn.current=null;setDetailsOpen(open);}}
  detailsFinalFocus={()=>focusReturn.current} desktopContent={<FirdariaPeriods periods={periods} chart={chart} currentIndex={current}/>}/>;
}
