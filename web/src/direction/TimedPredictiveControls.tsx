import {DivinationTimeField} from '../renderers/horary/DivinationTimeField';
import type {AstroCivilStep} from '../renderers/astroSettings/astroCivilStep';
import {CivilTimeGroup,CivilTimeStepper} from '../components/time/CivilTimeControls';

type TimeProps = {
 name:string; date:string; time:string; zone:string; step:AstroCivilStep; valid:boolean;
 onMoment:(value:{date:string;time:string;zone:string})=>void;
 onStep:(value:AstroCivilStep)=>void; onMove:(direction:1|-1)=>void; onNow:()=>void; onConfirm:()=>void;
 nowLabel?:string; confirmLabel?:string; showZone?:boolean; showSeconds?:boolean; zoneCaption?:string;
 precision?:'year'|'month'|'second'; displayText?:string; stepOptions?:AstroCivilStep[]; stepAriaName?:string;
};

type Props = TimeProps & { title?:string; subtitle?:string; description?:string; showTime?:boolean };

/** Shared compact time control for timed predictive charts. */
export function TimedPredictiveControls({title,subtitle,description,showTime=true,...time}:Props){
 const {name}=time;
 return <>
  <div className="timed-predictive-heading"><h3>{title??(name==='小限'?'小限法':name)}{subtitle&&<small> {subtitle}</small>}</h3>
   <details className="relative text-xs text-xy-text-muted"><summary className="cursor-pointer list-none underline decoration-dotted">口径说明</summary><p className="absolute right-0 z-[5] mt-1.5 w-[min(300px,75vw)] rounded-lg border border-xy-hairline-strong bg-xy-surface-raised p-2.5 text-xy-text shadow-[var(--xy-shadow-floating)]">{description??(name==='小限'
    ?'每年一宫推进（上升每年 30°），外圈为小限盘位置。'
    :'真太阳弧以推运日太阳行度为弧，整盘各点在黄道上同推这段弧，外圈为向运位置。')}</p></details>
  </div>
  {showTime&&<div data-workbench-settings=""><TimedPredictiveTime {...time}/></div>}
  <div className="timed-predictive-caption">{name}设置</div>
 </>;
}

export function TimedPredictiveTime({name,date,time,zone,step,valid,onMoment,onStep,onMove,onNow,onConfirm,
 nowLabel,confirmLabel,showZone,showSeconds,zoneCaption,precision,displayText,stepOptions,stepAriaName,
 label=zoneCaption?`时间选择（${zoneCaption}）`:'时间选择'}:TimeProps & {label?:string}){
 const stepName=stepAriaName??name;
 return <CivilTimeGroup label={label} zone={zone}
  stepper={<CivilTimeStepper label={stepName} step={step} stepOptions={stepOptions} onStepChange={onStep} onShift={onMove}
   backwardLabel={`${stepName}向前一步`} forwardLabel={`${stepName}向后一步`} stepLabel={`${stepName}步长`}
   onNow={onNow} nowAriaLabel={nowLabel} onApply={onConfirm} applyAriaLabel={confirmLabel} applyDisabled={!valid}/>}>
  <DivinationTimeField label={name} triggerLabel={`${name}时间选择`} value={{date,time,zone}}
   onCommit={onMoment} step={step} onStepChange={onStep} onShift={onMove} onNow={onNow} showZone={showZone}
   showSeconds={showSeconds} precision={precision} displayText={displayText} stepOptions={stepOptions}/>
 </CivilTimeGroup>;
}
