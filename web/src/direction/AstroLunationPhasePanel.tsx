import {useEffect,useMemo} from 'react';
import {buildLunationPhases,buildLunationPhaseSnapshotText,progressedElongAtAge,computeLunationPhase,PHASES_8,LUNATION_DEFAULT_OPTS} from '../ai/original/astro/lunationPhase';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {civilBirthLocalDate,civilMomentDayDiff} from '../platform/calendar/civilBirthMoment';
import {ResponsiveWorkbench} from '../components/workbench/ResponsiveWorkbench';

/** 使用 3.13 次限星历模型，UI 与 AI 共用计算。 */
export function AstroLunationPhasePanel({chart,active=true}:{chart?:any;active?:boolean}){
 const natal=useMemo(()=>{
  const source=natalChatObjFrom(chart),p=source.params;
  return {...source,params:p.birth||!p.date?p:{...p,birth:`${p.date} ${p.time||''}`.trim()}};
 },[chart]);
 const data=useMemo(()=>buildLunationPhases(natal,LUNATION_DEFAULT_OPTS),[natal]);
 const birth=civilBirthLocalDate(natal);
 const currentAge=birth?civilMomentDayDiff(birth,new Date())/365.2422:null;
 const currentElong=currentAge===null?null:progressedElongAtAge(natal,currentAge);
 const currentPhase=currentElong===null?null:computeLunationPhase(currentElong);
 useEffect(()=>{
  if(!active)return;
  if(!data?.natalPhase){invalidateTechniqueSnapshot('lunationphase',sourceSignature(chart));return;}
  const save=()=>{
   const value=buildLunationPhaseSnapshotText(natal,LUNATION_DEFAULT_OPTS,data);
   const saved=saveTechniqueSnapshot('lunationphase',value,{tab:'lunationphase',sourceSignature:sourceSignature(chart)});
   return saved?value:'';
  };
  save();
  const refresh=(event:Event)=>{
   const detail=(event as CustomEvent).detail;
   if(detail?.module==='lunationphase')detail.snapshotText=save();
  };
  window.addEventListener('horosa:refresh-module-snapshot',refresh);
  return()=>window.removeEventListener('horosa:refresh-module-snapshot',refresh);
 },[chart,natal,data,active]);
 const description=<header className="lunation-head balbillus-head"><h3>月相推运<small>次限日月八相 · 约 29.5 年一轮</small></h3>
   <p>次限「一日为一年」:N 岁的推运日月差 = 出生后第 N 天真实的月日黄经差(按星历逐日精算,月亮快慢都算进去);八相各 45°,主导人生节律的「萌发—显化—释放」循环阶段。</p>
  </header>;
 const cards=data.natalPhase?<>
   <div className="lunation-cards">
    <div className="lunation-card" data-testid="lunation-natal"><span>本命月相</span><strong>{data.natalPhase.name}</strong><span>日月差 {data.natalElong.toFixed(1)}°</span></div>
   {currentPhase&&currentAge!==null&&currentElong!==null&&<div className="lunation-card is-current" data-testid="lunation-current"><span>当前推运月相（{currentAge.toFixed(1)} 岁）</span><strong>{currentPhase.name}</strong><span>{currentPhase.keyword} · 推运日月差 {(((currentElong%360)+360)%360).toFixed(1)}°</span></div>}
   </div>
   {!data.exact&&<p role="status">出生时刻或时区无法解析，当前结果按平均速率推算。</p>}
  </>:<p role="status">缺日月黄经数据，无法推算。请确认本命盘已排出。</p>;
 const phases=data.natalPhase?<section className="lunation-phases"><h4>八相循环</h4>
   <div role="table" aria-label="八相循环" className="lunation-list">{PHASES_8.map((phase:any)=>
    <div role="row" data-testid="lunation-phase" key={phase.key} className={`lunation-phase-row${phase.key===currentPhase?.key?' is-current':''}`}>
     <span role="cell">{phase.name}</span><span role="cell">{phase.lo}–{phase.hi}°</span><span role="cell">{phase.keyword}</span>
    </div>)}</div></section>:null;
 const timeline=data.natalPhase?<section className="lunation-timeline"><h4>推运相位时间轴</h4>
   <div role="table" aria-label="推运相位时间轴" className="lunation-list">{data.timeline.map((item:any,index:number)=>{
    const on=currentPhase&&currentAge!==null&&index<data.timeline.length-1&&currentAge>=item.age&&currentAge<data.timeline[index+1].age;
    return <div role="row" data-testid="lunation-timeline" key={index} className={`lunation-time-row${on?' is-current':''}`}>
     <span role="cell">{item.age.toFixed(2)} 岁{item.isStart?'·本命':''}</span><span role="cell">{item.date||'-'}</span><span role="cell">{item.phase.name}</span>
    </div>;
   })}</div></section>:null;
 const stage=<div className="lunation-stage"><div className="lunation-mobile-intro"><h3>月相推运</h3><p>次限日月八相 · 约 29.5 年一轮</p></div>{cards}{timeline}</div>;
 return <ResponsiveWorkbench title="月相推运" workspaceLabel="月相推运" className="technique-sub-panel lunation-panel"
  overlayClassName="lunation-mobile-overlay" settings={null} showSettings={false} stage={stage}
  details={<>{description}{phases}</>} detailsLabel="八相说明" showDetails={Boolean(phases)}
  desktopContent={<>{description}{cards}{phases}{timeline}</>}/>;
}
